// Use the same initCare messages as the desktop hosts. No real credentials or clipboard writes.
const assert=require('node:assert/strict');
const {chromium}=require('./chromium-file-scene.cjs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({locale:'zh-CN',viewport:{width:1080,height:720}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.messages=[];
      window.webkit={messageHandlers:{settings:{postMessage:m=>window.messages.push(m)}}};
      Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>window.config=s}});
    });
    await p.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/settings.html')).href);
    const shot=async name=>{
      if(!process.env.PACK_SCREENSHOTS)return;
      fs.mkdirSync(process.env.PACK_SCREENSHOTS,{recursive:true});
      await p.waitForTimeout(650);
      await p.screenshot({path:path.join(process.env.PACK_SCREENSHOTS,name+'.png')});
    };
    const init=(language,agentEnabled=false)=>p.evaluate(({language,agentEnabled})=>initCare({
      coat:'inkpaw',language,keyboardAccess:true,appVersion:'1.0',tune:{},scale:1,isMac:true,
      musicEnabled:true,agentEnabled,agentPath:'/Applications/InkPaw.app/Contents/Resources/inkpaw-mcp/cli.js',
      agentInfo:agentEnabled?{port:35921,token:'a'.repeat(32)}:null
    }),{language,agentEnabled});
    await init('zh');
    await p.click('[data-tab="系统"]');
    const panel=p.locator('#settings-main');
    await p.locator('#companion-privacy').evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('privacy');
    for(const m of ['exact','paused','rhythm']){
      await p.click('[data-input-mode="'+m+'"]');
      assert.equal(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.inputMode),m);
    }
    await p.click('[data-tab="习性"]');
    await p.fill('#focusGoal','完成登录页面');
    await p.press('#focusGoal','Enter');
    assert.equal(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.focusGoal),'完成登录页面');
    await p.locator('#companion-music').evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('focus-music');
    await p.locator('#musicEnabled').click();
    assert(await p.locator('#musicTitles').isDisabled());
    await p.click('[data-tab="系统"]');
    await p.click('[data-segment="ai"]');
    assert(!await p.locator('#agent-connection').isVisible());
    await p.locator('#agentEnabled').click();
    assert(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.agentEnabled));
    for(const lang of ['zh','en','ja','zh-TW','ko']){
      await init(lang,true);
      await p.waitForFunction(lang=>document.documentElement.lang===(lang==='zh'?'zh-CN':lang),lang);
      assert(await panel.evaluate(elem=>elem.scrollWidth<=elem.clientWidth+1));
      const label=await p.locator('#companion-agent h2').innerText();
      if(lang!=='zh')assert.notEqual(label,'编程伴侣');
      if(lang==='ko'||lang==='zh')await shot('agent-'+lang);
    }
    const buttons=p.locator('#agent-clients button');
    assert.equal(await buttons.count(),6);
    for(let i=0;i<6;i++){
      await p.evaluate(()=>window.config='');
      await buttons.nth(i).click();
      assert(await p.evaluate(()=>config.includes('cli.js')&&config.includes('a'.repeat(32))&&config.includes('35921')&&!config.includes('npx')));
    }
    assert(await p.evaluate(()=>!JSON.stringify(care).includes('a'.repeat(32))&&!document.body.innerText.includes('a'.repeat(32))));
    await p.locator('#agentEnabled').click();
    assert(!await p.locator('#agent-connection').isVisible());
    assert.deepEqual(errors,[]);
    console.log('Input modes, focus, music, six local configurations and all five languages passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
