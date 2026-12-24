"""Run the desktop JavaScript regressions, with optional extended contact samples.

Use --web to test a packaged scene. Benchmarks, captures, native and site
checks have dedicated commands because they use different hosts or fixtures.
"""
import argparse
import concurrent.futures
import json
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
TESTS = ROOT/'tests'
SUPPORT = {'chromium-file-scene', 'desk-perf', 'install-review', 'settings-review', 'voice-review'}
CONTACTS = {
    'inkpaw-form': ('inkpaw-form', '--all', '--by-action', '--all-taps'),
    'inkpaw-tail-contact': ('inkpaw-tail-contact', '--all', '--sizes'),
    'inkpaw-sleep-motion': ('inkpaw-sleep-motion', '--all', '--sizes'),
    'space-chords': ('space-chords', '--all', '--sizes'),
    'roll-rates': ('inkpaw-sleep-motion', '--all', '--sizes', '--roll-rates'),
}

def cases(extended):
    if extended:
        for name, (file,*options) in CONTACTS.items():
            yield name, TESTS/(file+'.cjs'), options
        return
    for file in sorted([*TESTS.glob('*.cjs'),*TESTS.glob('*-3d/*.cjs')]):
        if file.stem in CONTACTS or file.stem in SUPPORT or file.stem.startswith('site-'):
            continue
        source = file.read_text(encoding='utf-8')
        options = ['--all'] if '--all' in source and 'process.argv' in source else []
        yield '-'.join(file.relative_to(TESTS).with_suffix('').parts), file, options

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web',type=Path,default=Path(os.environ.get('INKPAW_TEST_WEB',ROOT/'companion/web')))
    parser.add_argument('--output',type=Path,default=ROOT/'build/scene-tests')
    parser.add_argument('--jobs',type=int,default=1)
    parser.add_argument('--contacts',action='store_true',help='run the five extended pose and contact sweeps separately')
    parser.add_argument('names',nargs='*',help='optional test names, without .cjs')
    args=parser.parse_args()
    web=args.web.resolve()
    if not (web/'index.html').is_file():parser.error('Missing web/index.html')
    if args.jobs<1:parser.error('--jobs must be positive')
    selected=list(cases(args.contacts))
    if args.names:
        unknown=set(args.names)-{row[0] for row in selected}
        if unknown:parser.error('Unknown tests for this group: '+', '.join(sorted(unknown)))
        selected=[row for row in selected if row[0] in args.names]
    folder=args.output/('contacts' if args.contacts else 'desktop')
    folder.mkdir(parents=True,exist_ok=True)
    def run(job):
        name,path,options=job
        env=dict(os.environ)
        source=path.read_text(encoding='utf-8')
        # The browser fixture and its document must agree on the only
        # permitted model root, including older PET_WEB-based cases.
        if 'INKPAW_TEST_WEB' in source or 'process.env.PET_WEB' in source:
            env['PET_WEB']=env['INKPAW_TEST_WEB']=str(web)
        else:
            env.pop('INKPAW_TEST_WEB',None)
            env.pop('PET_WEB',None)
        start=time.monotonic()
        with (folder/(name+'.log')).open('wb') as log:
            result=subprocess.run(['node',path,*options],cwd=ROOT,env=env,stdout=log,stderr=subprocess.STDOUT)
        elapsed=round(time.monotonic()-start,2)
        print('PASS' if result.returncode==0 else 'FAIL',name,elapsed,flush=True)
        return name,{'exit':result.returncode,'seconds':elapsed}
    # Pairing opens two independent browsers. Keep timing probes and physical
    # desktop focus out of the parallel renderer batch.
    alone={'partners_chromium','soul-desktop','peek-cadence'}
    print('Running',len(selected),'checks',flush=True)
    summary=dict(run(job) for job in selected if job[0] in alone)
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        summary.update(pool.map(run,[job for job in selected if job[0] not in alone]))
    assert len(summary)==len(selected)
    (folder/'results.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf-8')
    failed=[key for key,row in summary.items() if row['exit']]
    print('Passed',len(summary)-len(failed),'of',len(summary),flush=True)
    if failed:print('Failed:',', '.join(failed))
    return int(bool(failed))

if __name__=='__main__':
    sys.exit(main())
