// Run after node tools/build-site.cjs --local-packages. Check actual browser
// downloads against the local archives on disk. Never contacts GitHub.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const playwright=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const server=require('./site-server.cjs');
const root=path.resolve(__dirname,'..');
const version=require('../companion/win/package.json').version;
const prefix=execFileSync('python3',['tools/package-name.py'],{encoding:'utf8',cwd:root}).trim();
const content=fs.readFileSync(path.join(root,'build/site/downloads/SHA256SUMS'),'utf8');
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const dmg=`InkPaw-${version}.dmg`, macZip=`InkPaw-${version}-mac.zip`;
const setup=`InkPaw-Setup-${version}-x64.exe`, portable=`InkPaw-Portable-${version}-x64.zip`;
const originals=new Map([[dmg,'-macOS.dmg'],[macZip,'-macOS.zip'],[setup,'-Windows-x64-setup.exe'],[portable,'-Windows-x64.zip']]);
const sums=new Map(content.trim().split('\n').map(row=>{
  const [hash,name]=row.split('  ');
  assert.match(hash,/^[0-9a-f]{64}$/);
  assert(originals.has(name),name);
  const suffix=originals.get(name);
  assert.equal(hash,sha(path.join(root,prefix+suffix)));
  assert(!fs.existsSync(path.join(root,'build/site/downloads/InkPaw'+suffix)));
  return [name,hash];
}));
assert.equal(sums.size,4);
const output=process.env.INKPAW_INSTALL_REVIEW;
async function check(engine,base){
  const binary={chromium:process.env.CHROME_PATH,webkit:process.env.WEBKIT_PATH,firefox:process.env.FIREFOX_PATH}[engine];
  const opts={executablePath:binary};
  if(engine==='chromium')opts.args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  const browser=await playwright[engine].launch(opts);
  try {
    const cases=[
      ['mac','MacIntel',1360,'light',dmg,macZip],
      ['win','Win32',1360,'dark',setup,portable],
      ['phone','iPhone',390,'light']
    ];
    for(const [os,platform,width,colorScheme,primary,zip] of cases){
      const page=await browser.newPage({acceptDownloads:true,colorScheme,locale:'zh-CN',viewport:{width,height:900}});
      const issues=[];
      page.on('pageerror',e=>issues.push(String(e)));
      // Let the browser handle real attachments (interception changes WebKit's
      // download behavior). All navigation targets below must be local.
      page.on('request',request=>{
        const url=new URL(request.url());
        if(!['blob:','data:'].includes(url.protocol)&&url.origin!==new URL(base).origin)issues.push('unexpected external navigation to '+url.origin);
      });
      await page.addInitScript(({platform,colorScheme,render})=>{
        if(window===window.top)localStorage.setItem('inkpaw.theme',colorScheme);
        Object.defineProperties(navigator,{platform:{value:platform},userAgentData:{value:null}});
        if(!render)HTMLCanvasElement.prototype.getContext=()=>null;
      },{colorScheme,platform,render:!!output && engine==='chromium'});
      await page.goto(base);
      await page.waitForSelector('.os-picker');
      assert.equal(await page.textContent('.build-id'),version);
      const main=page.locator('#hero-download');
      const installer=page.locator('#packages .dl-primary');
      const guide=page.locator('#install-guide');
      if(output && engine==='chromium'){
        fs.mkdirSync(output,{recursive:true});
        await page.waitForSelector('#live-frame',{state:'attached'});
        await page.waitForTimeout(850);
        await page.screenshot({path:path.join(output,'hero-'+os+'.png')});
      }
      if(os==='phone'){
        assert.equal(await main.getAttribute('href'),'#install');
        assert.equal(await main.getAttribute('download'),null);
        assert(await page.locator('.os-badge').isHidden());
        await page.click('#hero-other');
        assert.equal(await installer.getAttribute('download'),setup);
        await page.click('[data-os=mac]');
        assert.equal(await installer.getAttribute('download'),dmg);
      }else{
        assert(await page.isVisible('[data-os='+os+'] .os-badge'));
        const pos=await main.boundingBox();
        assert(pos && pos.y>0 && pos.y+pos.height<=900);
        for(const [selector,name] of [['#hero-download',primary],['#install .dl-primary',primary],['.archive-link',zip],['#checksums','SHA256SUMS']]){
          const link=page.locator(selector);
          assert.equal(await link.getAttribute('href'),'downloads/'+name);
          const [download]=await Promise.all([page.waitForEvent('download',{timeout:14000}),link.click()]);
          assert.equal(download.suggestedFilename(),name);
          const file=await download.path();
          if(name==='SHA256SUMS')assert.equal(fs.readFileSync(file,'utf8'),content);
          else {
            assert.equal(sha(file),sums.get(name));
            assert.equal(await page.locator('#packages .package-name').textContent(),name);
          }
          if(selector==='#hero-download'){
            assert.equal(page.url(),base);
            assert.equal(await page.evaluate(()=>scrollY),0);
            await page.click('#download-notice a');
            // Let the smooth anchor scroll settle before clicking the next link.
            await page.waitForFunction(()=>{
              const card=document.querySelector('.install-card').getBoundingClientRect();
              return location.hash==='#install' && card.top>=0 && card.bottom<=innerHeight &&
                (document.querySelector('#install').getBoundingClientRect().top<=86 ||
                  scrollY+innerHeight>=document.documentElement.scrollHeight-1);
            });
          }
          assert(await guide.isVisible());
          assert(await page.locator('[data-t=noPackage]').isHidden());
          if(output && engine==='chromium' && selector==='#install .dl-primary'){
            await page.screenshot({path:path.join(output,'guide-'+os+'.png')});
          }
          await download.delete();
          assert.equal(page.url(),base+'#install');
        }
      }
      assert.deepEqual(issues,[]);
      await page.close();
    }
    console.log('PASS ·',engine,version,'· OS recommendation, mobile selector, 4 archive downloads, SHA-256 and standalone instructions');
  } finally {await browser.close();}
}
(async()=>{
  const preview=process.env.INKPAW_INSTALL_URL;
  if(preview)assert.equal(new URL(preview).hostname,'127.0.0.1');
  if(!preview)await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try {
    const base=preview||'http://127.0.0.1:'+server.address().port+'/InkPaw/';
    for(const engine of (process.env.INKPAW_BROWSERS||'chromium').split(','))await check(engine,base);
  }finally{if(!preview)server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
