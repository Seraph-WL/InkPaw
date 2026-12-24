// Real settings UI, tool helper, loopback payloads and animated WebGL companion.
// HOME is a new fixture. No vendor app or developer profile is touched.
'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
  const helper=process.env.INKPAW_HELPER||path.resolve(__dirname,'../build/package/墨爪键盘猫.app/Contents/MacOS/inkpaw-connect');
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-ui-')));
  const env={HOME:home,USERPROFILE:home,LOCALAPPDATA:home,PATH:home};
  if(process.platform==='win32')env.SystemRoot=process.env.SystemRoot;
  const token=randomBytes(16).toString('hex'), packets=[], errors=[];
  const server=http.createServer((req,res)=>{
    let body='';
    req.on('data',chunk=>body+=chunk).on('end',()=>{
      assert.equal(req.headers.authorization,'Bearer '+token);
      assert.equal(req.url,'/agent/status');
      packets.push(JSON.parse(body));
      res.end('{}');
    });
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const endpoint={token,port:server.address().port};
  const call=payload=>JSON.parse(execFileSync(helper,['--manage'],{env,cwd:home,input:JSON.stringify(payload)}));
  const output=process.env.INKPAW_TOOLS_REVIEW;
  if(output)fs.mkdirSync(output,{recursive:true});
  let browser;
  try{
    for(const dir of ['.codex','.claude','.cursor'])fs.mkdirSync(path.join(home,dir));
    assert(call({action:'enable',endpoint}).ready);
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
      args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:1110,height:860}});
    const pet=await browser.newPage({viewport:{width:450,height:460}});
    for(const p of [page,pet])p.on('pageerror',e=>errors.push(e.message));
    function open(p,file){return p.goto(pathToFileURL(path.join(web,file)).href+(p===pet?'?dev&nopointer':''));}
    const requests=[];
    await page.exposeFunction('toolBridge',data=>{
      if(!data.toolAction)return;
      requests.push(data);
      const reply=call({action:data.toolAction,clients:data.clients});
      return reply;
    });
    await page.addInitScript(()=>{
      window.webkit={messageHandlers:{settings:{postMessage:async data=>{
        if(data.toolAction)window.inkToolResult(await toolBridge(data));
      }}}};
    });
    await open(page,'settings.html');
    await open(pet,'index.html');
    await pet.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await pet.evaluate(()=>{
      cat.freeze();cat.options({language:'zh',persist:false,festival:false,cup:true,musicEnabled:true,sleepAfter:0,tune:{nightOn:false}});
      cat.reset();cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;cat.step(.42);
    });
    const init=language=>page.evaluate(({language,version})=>initCare({
      language,appVersion:version,coat:'inkpaw',scale:1,keyboardAccess:true,agentEnabled:true,inputMode:'rhythm',
      agentInfo:{port:41868,token:'5'.repeat(32)},isMac:true,cup:true,tune:{},festival:false,
    }),{language,version:require('../companion/win/package.json').version});
    await init('zh');
    await page.click('[data-tab="系统"]');
    assert.deepEqual(requests,[]);
    await page.click('[data-segment="ai"]');
    await page.waitForSelector('[data-tool=codex]');
    const item=id=>page.locator('[data-tool="'+id+'"]');
    assert.deepEqual(requests,[{toolAction:'inspect',clients:[]}]);
    assert.equal(await page.locator('.tool-name').count(),19);
    assert(!fs.existsSync(path.join(home,'.codex/hooks.json')));
    await item('codex').locator('input').check();
    await page.waitForSelector('[data-tool=codex][data-linked=true]');
    assert(!await item('cursor').locator('input').isChecked());
    await page.click('#tool-all');
    await page.waitForFunction(()=>document.querySelectorAll('[data-linked=true]').length===3);
    assert.deepEqual(requests.at(-1),{toolAction:'link',clients:['claude','cursor']});
    assert(!await page.locator('#tool-trust').isHidden());
    const send=async(source,event,session)=>{
      const input={session_id:session,prompt:'do not forward',transcript_path:'private'};
      const payload=await new Promise((resolve,reject)=>{
        const cp=require('node:child_process').execFile(helper,['--inkpaw-event',source,event],{env,cwd:home,timeout:3500},
          err=>err?reject(err):resolve(packets.shift()));
        cp.stdin.end(JSON.stringify(input));
      });
      assert.deepEqual(Object.keys(payload).sort(),['session','source','state']);
      await page.evaluate(value=>window.inkToolSeen(value),payload);
      return pet.evaluate(value=>{cat.setAgent(value);cat.step(.44);return cat.inspect().links;},payload);
    };
    const check=(value,source,kind,count)=>{
      assert.deepEqual([value.agentSource,value.agent,value.agentSessions],[source,kind,count]);
    };
    check(await send('codex','UserPromptSubmit','A'),'codex','thinking',1);
    check(await send('claude','PermissionRequest','B'),'claude','waiting',2);
    check(await send('codex','PreToolUse','C'),'claude','waiting',3);
    check(await send('cursor','stop','D'),'claude','waiting',4);
    await pet.evaluate(()=>cat.step(5.1));
    check(await pet.evaluate(()=>cat.inspect().links),'claude','waiting',3);
    assert.match(await item('codex').locator('small').textContent(),/× 2/);
    assert.equal(await item('claude').locator('small').textContent(),'等你确认');
    assert(await page.locator('#tool-trust').isHidden());
    assert(!JSON.stringify(requests).includes('token'));
    assert(!JSON.stringify(requests).includes('.codex'));
    for(const lang of ['zh','zh-TW','en','ja','ko']){
      await init(lang);
      await page.waitForFunction(l=>document.documentElement.lang===(l==='zh'?'zh-CN':l),lang);
      assert(await page.locator('#settings-main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert(!await page.locator('#agent-clients').isVisible());
      if(output){
        for(const colorScheme of ['light','dark']){
          await page.emulateMedia({colorScheme});
          // Use the visible preview buttons, separate from the live session queue.
          const wait=colorScheme==='dark';
          await page.click('[data-agent-preview='+(wait?'waiting':'thinking')+']');
          const stage=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
          await stage.waitForFunction(()=>window.K?.scene?.getObjectByName('readingGlasses')?.visible ||
            typeof K!=='undefined' && K.scene?.getObjectByName('readingGlasses')?.visible);
          if(wait)await stage.waitForFunction(()=>{
            const hand=K.V();K.cat.art.playPad('L',hand);
            return Math.abs(hand.x-K.cup.group.position.x)<K.cup.radius+.062;
          });
          else await page.waitForTimeout(720);
          await page.mouse.move(12,12);
          await page.screenshot({path:path.join(output,'tools-'+lang+'-'+colorScheme+'.png')});
        }
      }
    }
    await init('zh');
    check(await send('claude','PostToolUse','B'),'claude','working',3);
    check(await send('codex','Stop','A'),'claude','working',3);
    check(await send('cursor','postToolUseFailure','D'),'cursor','error',4);
    check(await send('codex','SessionEnd','C'),'cursor','error',3);
    check(await pet.evaluate(()=>{cat.step(4.7);return cat.inspect().links;}),'claude','working',1);
    check(await send('claude','Stop','B'),'claude','done',1);
    check(await pet.evaluate(()=>{cat.step(5);return cat.inspect().links;}),'','idle',0);
    // Stale tasks expire and an input storm never allocates an unbounded list.
    const summary=await pet.evaluate(()=>{
      const s=window.InkToolSessions(), post=(id,state,t=0)=>s.update({source:'codex',state,session:id.toString(16).padStart(24,'0')},t);
      post(1,'waiting');for(let i=2;i<=600;i++)post(i,'working');
      const limit=s.size, top=s.choose(8)?.state, active=s.choose(901)?.state;
      s.choose(1801);
      return [limit,top,active,s.size];
    });
    assert.deepEqual(summary,[32,'waiting','working',0]);
    await item('codex').locator('input').uncheck();
    await page.waitForSelector('[data-tool=codex][data-linked=false]');
    assert(!fs.existsSync(path.join(home,'.codex/hooks.json')));
    assert(fs.existsSync(path.join(home,'.cursor/hooks.json')));
    await page.click('#agentEnabled');
    assert(await page.locator('#tool-panel').isHidden());
    assert(!await page.locator('#tool-manual').isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS · settings ⇄ native helper ⇄ 3D stage, 5 locales, 3 simultaneous clients, 4 sessions, bounded expiry');
  } finally {
    if(browser)await browser.close();
    await new Promise(r=>server.close(r));
    fs.rmSync(home,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
