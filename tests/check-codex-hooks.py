"""Optional offline smoke test against a locally installed Codex CLI on macOS.

Only the public hooks/list operation runs. Does not create a turn, grant trust
or read or modify a developer's real Codex configuration.
"""
import argparse
from pathlib import Path
import json
import os
import secrets
import shutil
import subprocess
import tempfile
import threading

ROOT=Path(__file__).resolve().parents[1]
DEFAULT=ROOT/'build/package/墨爪键盘猫.app/Contents/MacOS/inkpaw-connect'
EVENTS={'preToolUse','permissionRequest','postToolUse','sessionEnd','userPromptSubmit','stop','interrupt'}

def exercise(binary,home):
    env={'HOME':str(home),'PATH':os.environ['PATH'],'CODEX_HOME':str(home/'.codex'),
         'TMPDIR':str(home),'GIT_CONFIG_NOSYSTEM':'1','NO_COLOR':'1'}
    (home/'.codex').mkdir()
    def configure(action,**args):
        return json.loads(subprocess.check_output([binary,'--manage'],env=env,cwd=home,timeout=10,
                          input=json.dumps({'action':action,**args}).encode()))
    token={'port':65522,'token':secrets.token_hex(16)}
    assert configure('enable',endpoint=token)['ready']
    item=next(p for p in configure('link',clients=['codex'])['profiles'] if p['id']=='codex')
    assert item['status']=='linked'
    assert not configure('pause',endpoint=token)['ready']
    codex=shutil.which('codex')
    if not codex: raise SystemExit('Codex CLI is not installed')
    cmd=['/usr/bin/sandbox-exec','-p','(version 1)(allow default)(deny network*)',
         codex,'app-server','--listen','stdio://']
    with subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                          cwd=home,env=env,text=True) as proc:
        watchdog=threading.Timer(28,proc.kill)
        watchdog.start()
        def rpc(method,params,number=None):
            body=dict(method=method,params=params)
            if number:body['id']=number
            print(json.dumps(body),file=proc.stdin,flush=True)
            if not number:return
            for line in proc.stdout:
                reply=json.loads(line)
                if reply.get('id')!=number:continue
                assert 'result' in reply,'CLI did not accept '+method
                return reply['result']
            raise RuntimeError('No response from Codex')
        try:
            rpc('initialize',{'clientInfo':{'name':'inkpaw_qa','title':'InkPaw QA','version':'1.0.0'},
                              'capabilities':{'experimentalApi':True}},1)
            rpc('initialized',{})
            entry=rpc('hooks/list',{'cwds':[str(home)]},2)['data'][0]
            hooks=[h for h in entry['hooks'] if 'inkpaw-connect' in str(h)]
            assert len(hooks)==7 and {h['eventName'] for h in hooks}==EVENTS
            assert all(h['trustStatus']=='untrusted' for h in hooks)
            assert not entry['errors'] and not entry['warnings']
            print('PASS · Codex recognized all seven hooks offline, all still awaiting user trust')
        finally:
            watchdog.cancel()
            proc.stdin.close()
            try:proc.wait(timeout=4)
            except subprocess.TimeoutExpired:proc.kill()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--helper',type=Path,default=DEFAULT)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='inkpaw-codex-') as tmp:
        exercise(args.helper.resolve(),Path(tmp).resolve())
