"""Exercise the bundled bridge with a disposable home, listener and example hooks.
No actual coding tools, user settings, projects or external network are used.
"""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from queue import Queue
import re
import secrets
import shutil
import stat
import subprocess
import tempfile
import threading
import tomllib

ROOT=Path(__file__).resolve().parents[1]
APP=ROOT/'build/package/墨爪键盘猫.app/Contents/MacOS/inkpaw-connect'
IDS='codex claude cursor copilot gemini kimi qwen qoder codebuddy trae traecn droid opencode devin zcode antigravity grok vibe pi'.split()
# Each adapter uses its own path, event spelling, nesting and session field.
CASES={
    'codex':('PermissionRequest','waiting'), 'claude':('PostToolUseFailure','error'),
    'cursor':('stop','done'), 'copilot':('userPromptSubmitted','thinking'),
    'gemini':('Notification','waiting'), 'kimi':('PreToolUse','coding'),
    'qwen':('Notification','waiting'), 'qoder':('StopFailure','error'),
    'codebuddy':('PermissionRequest','waiting'), 'trae':('Interrupt','idle'),
    'traecn':('UserPromptSubmit','thinking'), 'droid':('PreToolUse','coding'),
    'antigravity':('PreInvocation','thinking'),'devin':('PermissionRequest','waiting'),
    'zcode':('PostToolUseFailure','error'),'grok':('StopFailure','error'),'vibe':('pre_agent','thinking'),
}
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args): pass
    def do_POST(self):
        assert self.client_address[0]=='127.0.0.1'
        assert self.path=='/agent/status' and self.headers.get('Authorization')=='Bearer '+self.server.key
        msg=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.queue.put(msg)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{}')

def exercise(sandbox, helper, server):
    home=sandbox/'Temporary Home'
    home.mkdir()
    env={'HOME':str(home),'USERPROFILE':str(home),'LOCALAPPDATA':str(home/'Local'),
         'APPDATA':str(home/'Roaming'),'PATH':str(sandbox)}
    if os.name=='nt': env['SystemRoot']=os.environ['SystemRoot']
    tool=sandbox/'带空格 App'/helper.name
    tool.parent.mkdir()
    shutil.copy2(helper,tool)
    port=server.server_address[1]
    endpoint={'token':server.key,'port':port}
    def cli(cmd,raw):
        run=subprocess.run(cmd,env=env,cwd=sandbox,input=raw,capture_output=True,timeout=6,check=True)
        assert not run.stderr and server.key.encode() not in run.stdout
        return run.stdout
    def manage(action,ids=(),**extra):
        return json.loads(cli([tool,'--manage'],json.dumps(dict(action=action,clients=ids,**extra)).encode()))
    def scan(action='inspect',ids=()):
        result=manage(action,ids)
        assert result.get('ready') and len(result['profiles'])==len(IDS),result
        return {p['id']:p for p in result['profiles']}
    assert manage('inspect').get('error')=='offline'
    assert manage('enable',endpoint=endpoint)=={'ready':True}
    first=scan()
    assert set(first)==set(IDS)
    paths={k:home/p['path'][2:] for k,p in first.items()}
    assert paths['codex']==home/'.codex/hooks.json' and paths['cursor']==home/'.cursor/hooks.json'
    assert not any(f.exists() for f in paths.values())
    for p in paths.values():p.parent.mkdir(parents=True,exist_ok=True)
    other={'hooks':[{'type':'command','command':'echo other'}],'matcher':'Edit'}
    seed={'keep':{'n':3,'permissions':['no changes']},'hooks':{'PreToolUse':[other]}}
    paths['claude'].write_text(json.dumps(seed))
    paths['qoder'].write_text('{\n // retain this note\n "color": "sea",\n "hooks": {},\n}\n')
    paths['kimi'].write_text('# 留下原注释\n[model]\nname = "sea"\n[[hooks]]\nevent = "Stop"\ncommand = "echo keep"\n')
    assert all(p['status']=='available' for p in scan().values())
    assert manage('link',['codex','../../external']).get('error')=='invalid'
    assert manage('link',['codex'],path='/other').get('error')=='invalid'
    assert not paths['codex'].exists()
    result=scan('link',IDS)
    assert all(x['enabled'] and x['status']=='linked' for x in result.values()),result
    contents={k:p.read_bytes() for k,p in paths.items()}
    assert all(server.key.encode() not in b and str(port).encode() not in b for b in contents.values())
    assert json.loads(contents['claude'])['hooks']['PreToolUse'][0]==other
    assert b'retain this note' in contents['qoder']
    assert b'echo keep' in contents['kimi']
    assert tomllib.loads(contents['kimi'].decode())['model']['name']=='sea'
    assert all(x['status']=='linked' for x in scan('link',IDS).values())
    assert contents=={k:p.read_bytes() for k,p in paths.items()}
    private=home/('Local' if os.name=='nt' else 'Library/Application Support')/'InkPaw/Connections'
    if os.name!='nt':assert stat.S_IMODE((private/'live.json').stat().st_mode)==0o600
    secret='private-session-abc'
    payload=dict(session_id=secret,cwd='never/report/this',prompt='never send',tool_input={'command':'private'},
                 transcript_path='/test/ignore',tool_response={'output':'no'},last_assistant_message='private')
    def event(k,name,data=None):
        raw=data if isinstance(data,bytes) else json.dumps(data if data is not None else payload).encode()
        answer=cli([tool,'--inkpaw-event',k,name],raw)
        assert answer==(b'{}\n' if k=='gemini' else b''),answer
    def take(k,expected):
        msg=server.queue.get(timeout=3)
        assert set(msg)=={'source','state','session'} and msg['state']==expected and msg['source']==k,msg
        assert re.fullmatch('[0-9a-f]{24}',msg['session'])
        assert secret not in str(msg)
        return msg['session']
    sessions=set()
    for k,(name,expected) in CASES.items():
        text=contents[k].decode()
        if k in ('kimi','vibe'):
            row=next(h for h in tomllib.loads(text)['hooks'] if h['type' if k=='vibe' else 'event']==name)
        else:
            if k=='qoder':text=text.replace('// retain this note','').replace(',\n}', '\n}')
            conf=json.loads(text)
            hooks=conf if k=='droid' else conf['InkPaw'] if k=='antigravity' else conf['hooks']
            if k=='zcode':hooks=hooks['events']
            row=hooks[name][-1]
            if k not in ('cursor','copilot','antigravity'):row=row['hooks'][0]
        if k=='copilot':
            assert row['exec']==str(tool) and row['args']==['--inkpaw-event',k,name]
        elif k=='zcode':
            assert row['type']=='process' and row['command']==str(tool) and row['args']==['--inkpaw-event',k,name]
        else:assert row['command']==f'"{tool}" --inkpaw-event {k} {name}'
        data=payload.copy()
        if k=='cursor':data={'conversation_id':secret,'status':'completed'}
        if k in ('grok','copilot'):data={'sessionId':secret}
        if k=='antigravity':data={'conversationId':secret}
        if k in ['qwen','gemini']:data['notification_type']='ToolPermission' if k=='gemini' else 'permission_prompt'
        event(k,name,data)
        s=take(k,expected)
        assert s not in sessions
        sessions.add(s)
        if k=='codex':codex_session=s
    event('codex','Stop')
    assert take('codex','done')==codex_session
    event('codex','Stop',dict(session_id='different'))
    assert take('codex','done')!=codex_session
    for raw,state in [({'terminationReason':'ERROR'},'error'),({'fullyIdle':False},'working'),
                      ({'terminationReason':'USER_CANCELED'},'idle'),({'fullyIdle':True},'done')]:
        event('antigravity','Stop',raw);take('antigravity',state)
    event('vibe','notification',{'notification_type':'approval_requested'});take('vibe','waiting')
    event('vibe','post_tool',{'tool_status':'failure'});take('vibe','error')
    env['GROK_HOOK_EVENT']='test';event('cursor','stop');del env['GROK_HOOK_EVENT']
    env['DEVIN_PROJECT_DIR']='isolated';event('claude','PreToolUse');del env['DEVIN_PROJECT_DIR']
    assert server.queue.empty()
    event('gemini','AfterTool',dict(tool_response={'error':'private-error'}))
    take('gemini','error')
    event('cursor','stop',dict(conversation_id='two',status='aborted'))
    take('cursor','idle')
    event('claude','Stop',dict(agent_id='child',session_id=secret))
    event('copilot','agentStop',dict(parentSessionId=secret))
    event('gemini','Notification',dict(notification_type='other'))
    event('codex','desk')
    event('codex','Stop',b'not JSON')
    event('claude','PreToolUse',b' '*1100000)
    assert server.queue.empty()
    # Run both OpenCode entrypoints without installing a plugin or accessing SDK data.
    program=sandbox/'plugin.mjs'
    program.write_bytes(contents['opencode'])
    run=r"""
    import plugin from './plugin.mjs';
    const one=await plugin.server();
    await one.event({event:{type:'session.status',properties:{sessionID:'a',status:{type:'busy'}}}});
    const end=plugin.setup({event:{subscribe:async function*({signal,types}){
      if(!types.includes('permission.asked')||signal.aborted)throw Error();
      yield {type:'permission.asked',data:{sessionID:'b'}};
    }}});
    setTimeout(end,350);
    """
    cli([shutil.which('node'),'--input-type=module','-e',run],b'')
    messages=[server.queue.get(timeout=3) for _ in range(2)]
    assert {m['state'] for m in messages}=={'thinking','waiting'} and all(m['source']=='opencode' for m in messages)
    program.write_bytes(contents['pi'])
    cli([shutil.which('node'),'--input-type=module','-e',"""
    import attach from './plugin.mjs';
    const events={}, ctx={sessionManager:{getSessionId:()=>'private'}};
    attach({on:(name,fn)=>events[name]=fn});
    events.agent_start({},ctx);events.tool_execution_start({},ctx);
    events.tool_execution_end({isError:true},ctx);events.agent_settled({aborted:true},ctx);
    """],b'')
    for kind in ('thinking','coding','error','idle'):take('pi',kind)
    # A partial configuration needs explicit repair. Do not rewrite it during a scan.
    stale=json.loads(contents['codex'])
    del stale['hooks']['Stop']
    paths['codex'].write_text(json.dumps(stale))
    assert scan()['codex']['status']=='repair' and json.loads(paths['codex'].read_text())==stale
    assert scan('link',['codex'])['codex']['status']=='linked'
    assert 'Stop' in json.loads(paths['codex'].read_text())['hooks']
    assert manage('pause',endpoint=endpoint)=={'ready':False}
    assert not (private/'live.json').exists()
    event('codex','Stop')
    assert server.queue.empty()
    previous=endpoint
    server.key=secrets.token_hex(16)
    endpoint={'port':port,'token':server.key}
    manage('enable',endpoint=endpoint)
    manage('pause',endpoint=previous)
    event('codex','Stop')
    assert take('codex','done')!=codex_session
    result=scan('unlink',IDS)
    assert not any(x['enabled'] or x['failed'] for x in result.values()),result
    event('codex','Stop')
    assert server.queue.empty()
    assert json.loads(paths['claude'].read_text())==seed
    assert 'retain this note' in paths['qoder'].read_text()
    assert tomllib.loads(paths['kimi'].read_text())['hooks']==[{'event':'Stop','command':'echo keep'}]
    assert '# 留下原注释' in paths['kimi'].read_text()
    assert not any(p.exists() for k,p in paths.items() if k not in ('claude','qoder','kimi'))
    # Existing integrations, manual disable flags, malformed files and aliases are not targets.
    bad={'cursor':'{"version":2}', 'droid':'{"Stop":42}', 'claude':'{"disableAllHooks":true}',
         'gemini':'{"hooks":{ "BeforeAgent": [],"BeforeAgent":[] }}','opencode':'// user file',
         'qoder':'{"other":2 "hooks":{}}','kimi':'[invalid',
         'codebuddy':'{"hooks":{"Stop":[{"hooks":[{"command":"inkpaw-mcp --hook done"}]}]}}'}
    for k,v in bad.items():paths[k].write_text(v)
    paths['trae'].with_name('traecli.toml').write_text('[hooks]\n')
    if os.name!='nt':
        paths['codex'].symlink_to(paths['cursor'])
        assert scan('link',['codex'])['codex']['status']=='unsafe'
    result=scan('link',[*bad,'trae'])
    assert all(p['failed'] for k,p in result.items() if k in bad or k=='trae'),result
    assert not paths['trae'].exists()
    assert all(paths[k].read_text()==v for k,v in bad.items())
    assert not any(f.is_file() for f in private.iterdir() if f.name!='live.json')
    manage('pause',endpoint=endpoint)
    print('PASS · 19 per-user integrations, isolated sessions, status-only payloads, opt-out, preservation and repair')

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--helper',type=Path,default=APP)
    source=args.parse_args().helper.resolve()
    with tempfile.TemporaryDirectory(prefix='inkpaw-test-') as temp, ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
        server.key=secrets.token_hex(16)
        server.queue=Queue()
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:exercise(Path(temp).resolve(),source,server)
        finally:server.shutdown()
