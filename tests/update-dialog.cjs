'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const pw=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const output=process.argv[2];
const notes=[
  '## 安装更简单了',
  '- 在悬浮条点 **一键移入应用程序**，安装后自动打开墨爪。',
  '- 输入监控列表里没有墨爪时，仍可拖入左侧的应用图标。',
  '',
  '## 更新由你安排',
  '- 下载时可以查看进度，随时取消。',
  '- 忙的时候，选 **退出应用时安装**，下次打开就是新版本。',
  '- 菜单里的「检查更新」也能找回跳过的版本。'
].join('\n');
async function test() {
  const engine=process.env.DIALOG_ENGINE||'chromium';
  const browser=await pw[engine].launch({executablePath:engine==='chromium'?process.env.CHROME_PATH:process.env.WEBKIT_PATH});
  if(output)fs.mkdirSync(output,{recursive:true});
  try {
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:626,height:484}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
    await page.addInitScript(()=>{
      window.commands=[];
      window.webkit={messageHandlers:{update:{postMessage:b=>window.commands.push(b)}}};
    });
    await page.goto(pathToFileURL(path.join(__dirname,'../companion/web/update-dialog.html')).href);
    const last=()=>page.evaluate(()=>commands.filter(x=>x.action!=='fit').at(-1));
    assert.deepEqual(await last(),{action:'init'});
    const model={version:require('../companion/win/package.json').version,current:'1.0.1',notes,language:'zh',autoUpdate:true,
      progress:46,received:30292377,total:65852994};
    const draw=async(status,props={})=>{
      await page.evaluate(m=>window.inkUpdateDialog(m),{...model,status,...props});
      const fit=()=>page.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return commands.filter(x=>x.action==='fit').at(-1);
      });
      let size=await fit();
      const width=size.compact?476:626;
      await page.setViewportSize({width,height:size.height});
      size=await fit();
      await page.setViewportSize({width,height:size.height});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        document.documentElement.scrollHeight<=innerHeight &&
        Math.abs(document.querySelector('main').getBoundingClientRect().height-innerHeight)<2),status+' sizing');
      return size;
    };
    const click=async(id,action)=>{
      await page.locator('#'+id).click();
      assert.equal((await last()).action,action);
    };
    for(const tone of ['light','dark']){
      await page.emulateMedia({colorScheme:tone});
      for(const language of ['zh','zh-TW','en','ja','ko']){
        for(const status of ['checking','current','offline','installing','cancelled']){
          const size=await draw(status,{language});
          assert(size.compact && size.height>=140 && size.height<=235,language+' '+status+' '+size.height);
          if(output&&language==='zh')await page.screenshot({path:path.join(output,'update-dialog-'+status+'-'+tone+'.png')});
        }
        for(const status of ['available','downloading','ready']){
          await draw(status,{language,autoUpdate:status!=='available'});
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
            document.documentElement.scrollHeight<=innerHeight && document.querySelector('#notes').clientHeight>60),language+status);
          const title=await page.textContent('h1');
          if(language==='en'||language==='ko')assert.doesNotMatch(title,/[一-鿿]/);
          assert.equal(await page.locator('#notes h3').count(),2);
          assert.equal(await page.locator('#notes li').count(),5);
          assert.equal(await page.locator('#notes strong').count(),2);
          assert.doesNotMatch(await page.textContent('#notes'),/\*\*|##/);
          assert(!/[{}]/.test(await page.textContent('#summary')));
          if(status==='downloading'){
            assert.equal(await page.textContent('#percent'),'46%');
            assert.match(await page.textContent('#amount'),/MB \/ .*MB/);
            assert(await page.isHidden('#primary'));
          }
          if(output&&language==='zh')await page.screenshot({path:path.join(output,'update-dialog-'+status+'-'+tone+'.png')});
        }
      }
    }
    await draw('available',{autoUpdate:false});
    await page.check('#auto');
    assert.deepEqual(await last(),{action:'auto',enabled:true});
    await click('skip','skip');await click('later','close');await click('primary','download');
    await draw('downloading');await click('later','cancel');
    await draw('downloading',{verifying:true});assert(await page.isHidden('#later'));
    await draw('ready');await click('later','quitInstall');await click('primary','install');
    await draw('ready',{pendingInstallOnQuit:true});assert.match(await page.textContent('#summary'),/将在退出时安装/);
    await draw('available',{notes:'### Safe\n1. [Guide](https://example.org)\n2. <img src=x onerror=alert(1)>\n- \x60code\x60\n'+'- line\n'.repeat(100)});
    assert.equal(await page.locator('#notes img,#notes a,#notes script').count(),0);
    assert.equal(await page.locator('#notes ol li').count(),2);
    assert.equal(await page.locator('#notes code').count(),1);
    assert(await page.locator('#notes').evaluate(e=>e.scrollHeight>e.clientHeight));
    for(const state of ['invalid','unpublished','timeout','error','offline','unsupported','cancelled']){
      await draw(state);await click('primary','check');
    }
    await draw('current');
    assert.match(await page.textContent('h1'),/已是最新版本（v1\.0\.1）/);
    await page.keyboard.press('Escape');assert.equal((await last()).action,'close');
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,'· 5 languages × 2 themes × 3 offers, progress, safe Markdown, controls and errors');
  } finally {await browser.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1});
