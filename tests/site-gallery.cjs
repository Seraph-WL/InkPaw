// Offline, no native host and no account or private journal content.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const build=path.resolve(process.argv[2]||path.join(__dirname,'../build'));
const file=(...parts)=>pathToFileURL(path.join(build,...parts)).href;
async function verify(page,width){
  const review=path.join(build,'beta-review');
  const viewport=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  const painted=()=>page.waitForFunction(()=>[...document.images].every(img=>img.complete&&img.naturalWidth>0));
  const output=process.env.INKPAW_GALLERY_PREVIEW;
  if(output)fs.mkdirSync(output,{recursive:true});
  await page.goto(file('beta-review','index.html'));
  for(const theme of ['light','dark']){
    await page.click('#'+theme);
    await painted();
    assert(await viewport());
    for(const href of await page.locator('a').evaluateAll(as=>as.map(a=>a.href))){
      assert(href.startsWith('file:')&&fs.existsSync(fileURLToPath(href)),href);
    }
    assert.equal(await page.locator('.faces img').count(),5);
    assert.equal(await page.locator('.palette a').count(),5);
    for(const id of ['plain','mixed']){
      await page.click('#'+id);
      assert.equal(await page.locator('tbody tr').count(),19);
      assert(await page.locator('tbody tr').evaluateAll(rows=>rows.every(r=>r.cells.length===4 &&
        [2,3].every(index=>r.cells[index].textContent.split(' / ').every((n,i)=>+n<=+r.cells[1].textContent.split(' / ')[i])))));
      assert(await viewport());
    }
    if(output)await page.screenshot({path:path.join(output,'overview-'+width+'-'+theme+'.png'),fullPage:true});
  }
  await page.goto(file('beta-review','voices.html'));
  const scenes=page.locator('nav button');
  assert.equal(await scenes.count(),6);
  for(const btn of await scenes.all()){
    await btn.click();
    await painted();
    assert.equal(await page.locator('article img').count(),5);
    assert(await viewport());
    if(output && width===1360 && await btn.getAttribute('data-choice')==='phones'){
      await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:path.join(output,'voice-overview.png')});
    }
  }
  for(let i=0;i<5;i++){
    await page.locator('select').selectOption({index:i});
    const rows=await page.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent)));
    assert.equal(rows.length,17);
    const phrases=rows.slice(0,16).flat();
    assert.equal(new Set(phrases).size,80);
    assert(phrases.every(x=>Array.from(x).length<=14));
    assert.equal(new Set(rows.at(-1)).size,5);
    assert(await viewport());
  }
  for(const part of ['site-review','settings-review']){
    await page.goto(file(part,'index.html'));
    await painted();
    const links=await page.locator('nav button').all();
    assert(links.length>=15,part);
    for(const button of links){
      await button.click();await painted();
      assert(await viewport(),part+' overflow at '+width);
    }
  }
  console.log('PASS',width,'offline galleries, language, theme and role data, working local links');
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    for(const width of [1360,390]){
      const p=await b.newPage({viewport:{width,height:900},locale:'zh-CN',offline:true});
      const failures=[];
      p.on('pageerror',e=>failures.push(e.message));
      p.on('request',r=>{if(/^https?:/.test(r.url()))failures.push(r.url());});
      await verify(p,width);
      assert.deepEqual(failures,[]);
      await p.close();
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
