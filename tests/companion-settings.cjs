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
    await p.evaluate(()=>initCare({isMac:false,tune:{},musicDisplay:'unknown'}));
    assert.equal(await p.textContent('#shortcut-note'),'Ctrl + Alt + F12');
    assert(await p.locator('[name=musicDisplay][value=title]').isChecked());
    assert.equal(await p.evaluate(()=>decodeProfile({type:'inkpaw-profile',version:1,settings:{coat:'inkpaw',musicDisplay:'lyrics',musicEnabled:true}}).musicDisplay),undefined);
    await init('zh');
    assert.equal(await p.textContent('#shortcut-note'),'⌃ ⌥ F12');
    await p.click('[data-tab="系统"]');
    const panel=p.locator('#settings-main');
    await p.locator('#companion-privacy').evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('privacy');
    const privacy=p.locator('#companion-privacy [data-field=privacy] input');
    for(const m of ['exact','paused','rhythm']){
      await p.click('[data-input-mode="'+m+'"]');
      assert.equal(await privacy.isEnabled(),m==='exact');
      assert.equal(await privacy.isVisible(),m==='exact');
      assert.equal(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.inputMode),m);
    }
    await p.locator('#search').fill('隐藏按键提示');
    await p.locator('#search-results button').click();
    assert(await p.locator('[data-input-mode=exact]:focus').count());
    assert.equal(await p.evaluate(()=>care.inputMode),'rhythm');
    await p.keyboard.press('Enter');
    await p.locator('#search').fill('隐藏按键提示');
    await p.locator('#search-results button').click();
    assert(await privacy.evaluate(el=>document.activeElement===el));
    await privacy.check();
    assert(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.privacy));
    await p.click('[data-tab="习性"]');
    await p.fill('#focusGoal','完成登录页面');
    await p.press('#focusGoal','Enter');
    assert.equal(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.focusGoal),'完成登录页面');
    await p.locator('#companion-music').evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('focus-music');
    const modes=p.locator('[name=musicDisplay]');
    assert.equal(await modes.count(),3);
    assert(await p.locator('#netease-access').isHidden());
    await p.evaluate(()=>initCare({isMac:true,musicEnabled:true,netEaseAccessNeeded:true,tune:{}}));
    await p.locator('#music-access').click();
    assert.equal(await p.evaluate(()=>messages.at(-1).systemAction),'musicAccess');
    assert(await modes.nth(1).isChecked());
    for(const mode of ['notes','title','lyrics']){
      await p.locator('[value="'+mode+'"][name=musicDisplay]').check();
      assert.equal(await p.evaluate(()=>messages.filter(m=>m.prefs).at(-1).prefs.musicDisplay),mode);
      assert.equal(await p.locator('#lyrics-note').isVisible(),mode==='lyrics');
    }
    await p.locator('#musicEnabled').click();
    assert(await p.locator('#netease-access').isHidden());
    for(const el of [p.locator('#musicPhones'),p.locator('#demo-music'),...await modes.all()])assert(await el.isDisabled());
    await p.locator('#musicEnabled').click();
    assert(await modes.last().isChecked() && await p.locator('#demo-music').isEnabled());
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
    assert((await p.evaluate(()=>messages.filter(m=>m.toolAction==='inspect'))).length>=1);
    assert(!await p.locator('#agent-clients').isVisible());
    await p.locator('#tool-manual summary').click();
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
