"""Aggregate InkPaw package transfers. No client identifiers or raw logs are saved."""
import argparse
import fcntl
import gzip
from http.client import HTTPException
from urllib.error import HTTPError
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import Request, urlopen

API = 'https://api.github.com/repos/Seraph-WL/InkPaw/releases'
PUBLIC = 'download-stats.json'
ASSETS = {'InkPaw-macOS.dmg', 'InkPaw-macOS.zip', 'InkPaw-Windows-x64-setup.exe', 'InkPaw-Windows-x64.zip'}
PACKAGE = re.compile(r'InkPaw-(?:\d+\.\d+\.\d+(?:\.dmg|-mac\.zip)|(?:Setup|Portable)-\d+\.\d+\.\d+-x64\.(?:exe|zip))')
# The gateway's combined access log contains request, status, body size, referrer and agent.
TRANSFER = re.compile(r'"GET /downloads/(InkPaw-[\w.-]+)(?:\?[^" ]*)? HTTP/[\d.]+" 200 (\d+) "([^"]*)" "([^"]*)"')
ROBOT = re.compile(r'curl/|wget/|python-|bot\b|crawler|spider|headless|playwright|uptimerobot|httpclient', re.I)
UPDATER = re.compile(r'InkPaw|Sparkle|tauri-updater|墨爪|%E5%A2%A8%E7%88%AA', re.I)


def sizes(base):
    result = set()
    for folder in [base/'sites/inkpaw/downloads', *(base/'releases/inkpaw').glob('*/standby/downloads')]:
        if folder.is_dir():
            for file in folder.iterdir():
                if file.name in ASSETS or PACKAGE.fullmatch(file.name):
                    result.add((file.name, file.stat().st_size))
    if not result:
        raise ValueError('No signed distribution files found')
    return result


def classify(line, known):
    match = TRANSFER.search(line)
    if not match:
        return
    name, size, referer, agent = match.groups()
    if (name, int(size)) not in known or ROBOT.search(agent):
        return
    if UPDATER.search(agent):
        return 'updater'
    if referer.startswith('https://inkpaw.wgpstudio.site/'):
        return 'website'
    return 'other'


def transfers(base, start, end):
    known = sizes(base)
    counts = dict(website=0, updater=0, other=0)
    # A half-open time window and an atomic cursor allow safe retries.
    command = ['docker', 'compose', 'logs', '--no-color', '--no-log-prefix', '--since', str(start),
               '--until', str(end), 'nginx']
    with subprocess.Popen(command, cwd=base, stdout=subprocess.PIPE, text=True, errors='replace') as proc:
        for line in proc.stdout:
            if '/downloads/InkPaw-' in line:
                group = classify(line, known)
                if group:
                    counts[group] += 1
        if proc.wait():
            raise RuntimeError('Could not read gateway logs')
    return counts


def gh_page(page, tags):
    key = str(page)
    headers = {'User-Agent':'InkPaw-download-stats', 'Accept-Encoding':'gzip'}
    if key in tags:
        headers['If-None-Match'] = tags[key]['etag']
    request = Request(f'{API}?per_page=100&page={page}', headers=headers)
    try:
        response = urlopen(request, timeout=12)
    except HTTPError as error:
        if error.code != 304 or key not in tags:
            raise
        error.close()
        print('GitHub', page, '304')
        return None, tags[key]['more']
    with response:
        data = response.read()
        print('GitHub', page, response.status, len(data), 'bytes')
        if response.headers.get('Content-Encoding') == 'gzip':
            data = gzip.decompress(data)
        releases = json.loads(data)
        if not isinstance(releases, list):
            raise ValueError('Unexpected GitHub response')
        more = len(releases) == 100
        if response.headers.get('ETag'):
            tags[key] = dict(etag=response.headers['ETag'], more=more)
        else:
            tags.pop(key, None)
        return releases, more


def github(previous, tags, fetch=gh_page):
    # Each Release asset has its own cumulative count. Keep the maximum by ID
    # so page refreshes, an API outage or an archived release cannot erase history.
    counts = previous.copy()
    page = 1
    while True:
        releases, more = fetch(page, tags)
        for release in releases or []:
            if release['draft'] or release['prerelease']:
                continue
            for item in release['assets']:
                if item['state'] != 'uploaded' or item['name'] not in ASSETS:
                    continue
                key = str(int(item['id']))
                counts[key] = max(counts.get(key, 0), int(item['download_count']))
        if not more:
            return counts
        page += 1


def save(path, data, mode, tmp):
    with tempfile.NamedTemporaryFile(dir=tmp, delete=False, mode='w') as output:
        json.dump(data, output, sort_keys=True)
        output.write('\n')
        output.flush()
        os.fsync(output.fileno())
    os.chmod(output.name, mode)
    os.replace(output.name, path)


def public_count(state):
    total = sum(state['server'].values()) + sum(state['github'].values())
    return {'total': total if total >= 100 else None}


def run(base, directory):
    state_file = directory/'counts.json'
    state = json.loads(state_file.read_text()) if state_file.exists() else {
        'since': 0, 'server': {}, 'github': {}}
    end = int(time.time()) - 30
    if end > state['since']:
        counts = transfers(base, state['since'], end)
        for key, value in counts.items():
            state['server'][key] = state['server'].get(key, 0) + value
        state['since'] = end
    try:
        # Commit validators only alongside the counters of a successful sync.
        refresh = end - state.get('last_full', 0) >= 86400
        tags = {} if refresh else state.get('etags', {}).copy()
        state['github'] = github(state['github'], tags)
        state['etags'] = tags
        if refresh:
            state['last_full'] = end
        state['github_at'] = int(time.time())
    except (OSError, HTTPException, EOFError, KeyError, TypeError, ValueError) as error:
        print('GitHub unavailable, retaining saved counts:', type(error).__name__, file=sys.stderr)
    save(state_file, state, 0o600, directory)
    history = base/'releases/inkpaw'
    with (history/'deploy.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        output = base/'sites/inkpaw'/PUBLIC
        data = public_count(state)
        if not output.exists() or output.read_text().strip() != json.dumps(data):
            save(output, data, 0o644, history)
    print('server', state['server'], 'github', sum(state['github'].values()), 'public', data['total'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path, required=True)
    parser.add_argument('--state', type=Path, required=True)
    args = parser.parse_args()
    args.state.mkdir(exist_ok=True, mode=0o700)
    with (args.state/'collect.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        run(args.base, args.state)
