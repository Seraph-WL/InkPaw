// No network access outside the local test server. Fixture totals never enter the site build.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const server=require('./site-server.cjs');
const dir='build/site-review/count-fixtures';
async function run(){
  fs.mkdirSync(dir,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const base='http://127.0.0.1:'+server.address().port+'/InkPaw/';
  try {
    for(const width of [1360,390]){
      const p=await browser.newPage({viewport:{width,height:880},locale:'zh-CN'});
      await p.addInitScript(mobile=>{
        Object.defineProperty(navigator,'platform',{value:mobile?'iPhone':'MacIntel'});
        Object.defineProperty(navigator,'userAgentData',{value:{platform:mobile?'iOS':'macOS'}});
      },width===390);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      let total=99;
      await p.route('**/*',r=>{
        if(!r.request().url().startsWith(base))return r.abort();
        if(r.request().url()===base+'download-stats.json')return r.fulfill({json:{total}});
        return r.continue();
      });
      await p.goto(base);
      const counter=p.locator('#download-count');
      assert(await counter.isHidden());
      total=100;
      await p.reload();
      await counter.waitFor({state:'visible',timeout:8000});
      assert.match(await counter.innerText(),/100/);
      await p.waitForSelector('#play-card.webgl-live');
      await p.evaluate(()=>document.fonts.ready);
      for(const theme of ['light','dark']){
        await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
        for(const lang of ['en','ja','ko','zh-TW','zh-CN']){
          await p.evaluate(l=>setLang(l),lang);
          assert.match(await counter.innerText(),/100/);
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lang);
        }
        await p.screenshot({path:dir+'/'+width+'-'+theme+'.png'});
      }
      assert.deepEqual(errors,[]);
      await p.close();
    }
  } finally {await browser.close();server.close()}
}
run().then(()=>console.log('PASS 99 hidden, 100 shown, desktop/mobile, 5 languages and 2 themes')).catch(e=>{console.error(e);process.exitCode=1});
