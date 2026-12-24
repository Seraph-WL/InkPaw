// Website -> packaged settings, using actual DOM actions and each language.
// The settings window runs from a file URL and never contacts a remote site.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs'),server=require('./site-server.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const palettes=require('../plaza/index.json'),desk=require('../companion/web/inkdesk.js');
const out=process.argv[2];
if(out)fs.mkdirSync(out,{recursive:true});
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port+'/InkPaw/';
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const errors=[];
    const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1360,height:880},permissions:['clipboard-read','clipboard-write']});
    const site=await ctx.newPage(),app=await ctx.newPage();
    for(const p of [app,site]){
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      await p.route(/^https?:/,r=>{
        if(r.request().url().startsWith(base))return r.continue();
        errors.push(r.request().url());return r.abort();
      });
    }
    await app.goto(pathToFileURL(path.join(web,'settings.html')).href);
    await app.evaluate(()=>{
      initCare({language:'zh',coat:'inkpaw',catCount:1,wardrobe:'none',scale:1,opacity:1,cup:true,tune:{},deskKit:{},board:'cream'});
      inkPreview.setOpen(true);
    });
    await app.click('[data-tab=桌面]');
    await app.click('[data-segment=theme]');
    const live=await (await app.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await live.waitForFunction(()=>typeof K!=='undefined'&&K.cat?.art?.mesh);
    await site.bringToFront();
    await site.goto(base);
    await site.addStyleTag({content:'html{scroll-behavior:auto!important}'});
    await site.waitForSelector('.p-work');
    const cards=site.locator('.p-work');
    // The install guide stays visible at all widths.
    await site.click('[data-os=mac]');
    const languages=['zh-CN','zh-TW','en','ja','ko'];
    let imports=0;
    for(const lang of languages){
      await site.evaluate(lang=>setLang(lang),lang);
      assert.equal(await site.locator('html').getAttribute('lang'),lang);
      for(const width of [320,390,768,961,1024,1360]){
        await site.setViewportSize({width,height:880});
        const clipped=await site.evaluate(()=>{
          const issues=[];
          for(const el of document.querySelectorAll('body button,header a,.kit-btn strong,.kit-btn small,.p-body,.story-block,#install a,.install-steps li,#install-tip,#hero-download,#hero-other,.download-pill,.fact,.hero-copy,.studio-top')){
            if(!el.offsetWidth || el.closest('.portrait-stage'))continue;
            const r=el.getBoundingClientRect();
            // The active navigation lozenge deliberately extends past the label.
            // Measure its real text and require it to clear the next link.
            const range=document.createRange();range.selectNodeContents(el);
            const text=range.getBoundingClientRect();
            const overflow=el.closest('#nav')?
              text.right>r.right+1 || text.left<r.left-1 ||
              (el.nextElementSibling&&r.right>el.nextElementSibling.getBoundingClientRect().left&&r.top===el.nextElementSibling.getBoundingClientRect().top):
              el.scrollWidth>el.clientWidth+2;
            if(r.left<-.5 || r.right>innerWidth+1 || overflow)issues.push(el.outerHTML.slice(0,90));
          }
          if(document.documentElement.scrollWidth>innerWidth)issues.push('page scroll');
          return issues;
        });
        assert.deepEqual(clipped,[],lang+' '+width+'px '+clipped.join('\n'));
      }
      const labels=await site.evaluate(()=>[...document.querySelectorAll('#cast-board span,#phone-pick option,#editions strong')].map(n=>n.textContent));
      assert.equal(labels.length,39);
      if(lang==='en'||lang==='ko')assert(!/\p{Script=Han}/u.test(labels.join('')),lang+' missing catalog label');
      for(const [i,palette] of palettes.entries()){
        const card=cards.nth(i);
        await card.locator('.code-copy').click();
        const code=await site.evaluate(()=>navigator.clipboard.readText());
        assert(code.startsWith('IPD1-'));
        const parsed=desk.parse(code);
        assert.deepEqual(parsed.desk,palette.desk);
        assert.equal(parsed.name,palette.title[lang]);
        await app.evaluate(raw=>importDesk(raw),code);
        assert.deepEqual(await app.evaluate(()=>care.deskColors),parsed.desk.colors);
        const [download]=await Promise.all([site.waitForEvent('download'),card.locator('[data-t=deskFile]').click()]);
        const data=fs.readFileSync(await download.path(),'utf8');
        assert.deepEqual(desk.parse(data).desk,parsed.desk);
        assert.equal(download.suggestedFilename(),parsed.name+'.inkdesk.json');
        if(out&&lang==='zh-CN')fs.writeFileSync(path.join(out,download.suggestedFilename()),data);
        await app.evaluate(({data,name})=>{
          applyPrefs({board:'cream',deskKit:{},deskColors:{}});
          const transfer=new DataTransfer();
          transfer.items.add(new File([data],name,{type:'application/json'}));
          document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
        },{data,name:download.suggestedFilename()});
        await app.waitForFunction(top=>care.board==='custom'&&care.deskColors?.top===top,parsed.desk.colors.top);
        assert.deepEqual(await app.evaluate(()=>care.deskColors),parsed.desk.colors);
        if(lang==='zh-CN'){
          await app.bringToFront();
          await live.waitForFunction(({colors,kit})=>K.keyboard.resolve('KeyA').base.getHexString()===colors.top.slice(1)
            && K.cup.model.name==='drink-'+kit && K.cup.group.userData.glaze.body.color.getHexString()===colors.cup.slice(1)
            && K.mouseProp.hitMeshes[0].material.color.getHexString()===colors.mouse.slice(1),parsed.desk);
          await site.bringToFront();
        }
        imports+=2;
      }
      console.log(lang,imports,'imports, 6 widths');
    }
    assert.equal(imports,50);assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
