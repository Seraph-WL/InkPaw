// Exercise the actual settings window, including the control that reopens a collapsed preview.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page = await browser.newPage({locale:'zh-CN'});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/settings.html')).href);
    const toggle=page.locator('#preview-toggle'),main=page.locator('#settings-main');
    await page.setViewportSize({width:1080,height:720});
    await page.evaluate(()=>initCare({isMac:true,coat:'inkpaw',tune:{},hair:'long',pattern:'tabby'}));
    for(const field of ['style','hair','shine','pattern'])
      assert(await page.locator('[data-field='+field+']').isHidden(),field);
    assert(await page.evaluate(()=>CatProfiles.usesInkPaw(care)));
    assert.equal(await page.locator('#panel-theme .desk-clock-grid,.shop-looks,[data-coat=custom]').count(),0);
    assert.equal(await page.locator('.preview-content > .preview-reactions button:visible').count(),4);
    await page.locator('[data-coat=orange]').click();
    for(const field of ['style','hair','shine','pattern'])
      assert(await page.locator('[data-field='+field+']').isVisible(),field);
    assert.deepEqual(await page.evaluate(()=>[care.hair,care.pattern]),['long','tabby']);
    await page.locator('[data-coat=inkpaw]').click();
    for(const lang of ['zh','ja','en','ko','zh-TW']){
      await page.evaluate(lang=>InkLocale.set(lang),lang);
      for(const id of ['quick-scale','quick-through']){
        const control=page.locator('#'+id);
        assert(await control.isVisible());
        assert(await control.evaluate(e=>{
          const r=e.getBoundingClientRect();
          return r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;
        }),id+' clipped in '+lang);
      }
    }
    await page.locator('[data-bg=night]').first().click();
    await page.reload();
    assert.equal(await page.locator('.scene-stage').getAttribute('data-bg'),'night');
    await page.locator('#more-actions').click();
    assert(await page.locator('#preview-motion').isVisible());
    await page.keyboard.press('Escape');
    assert(await page.locator('#preview-motion').isHidden());
    for(const [width,height] of [[1280,800],[1024,683],[860,620],[850,620],[640,520],[420,360],[375,600]]){
      await page.setViewportSize({width,height});
      await page.locator('[data-tab=衣柜]').click();
      if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
      assert(await page.locator('#desk-preview').isVisible());
      await toggle.click();
      assert(await page.locator('#desk-preview').isHidden());
      assert.equal(await page.locator('#scene-mount iframe').count(),0);
      assert.equal(await toggle.getAttribute('aria-controls'),'desk-preview');
      const fits=await main.evaluate(el=>{
        const w=el.parentElement.getBoundingClientRect(),m=el.getBoundingClientRect();
        return Math.abs(m.width-w.width)<1.1 && Math.abs(m.height-w.height)<1.1;
      });
      assert(fits,'editor does not reclaim the full pane at '+width);
      assert(await toggle.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.width>=32 && r.x>=0 && r.right<=innerWidth && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),'toggle not clickable at '+width);
      await toggle.click();
      assert(await page.locator('#desk-preview').isVisible());
      await toggle.click();
      for(const locale of ['zh','en','ja','ko','zh-TW']){
        await page.evaluate(lang=>InkLocale.set(lang),locale);
        for(const tab of ['猫咪','衣柜','桌面','习性','相册','系统']){
          await page.locator('[data-tab="'+tab+'"]').click();
          const segments=page.locator('[data-section="'+tab+'"] [data-segment]');
          const count=await segments.count();
          if(tab==='系统'||tab==='桌面')assert.equal(count,4);
          for(let i=0;i<Math.max(1,count);i++){
            if(count)await segments.nth(i).click();
            assert(await main.evaluate(el => el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth),
              tab+' '+i+' '+locale+' overflows at '+width);
          }
        }
      }
    }
    await page.setViewportSize({width:836,height:590});
    await page.emulateMedia({colorScheme:'dark'});
    await page.evaluate(()=>InkLocale.set('zh'));
    for(const segment of await page.locator('[data-segment]').all()){
      const name=await segment.textContent(),key=await segment.getAttribute('data-segment');
      await page.locator('#search').fill(name);
      const matches=page.locator('#search-results button').filter({hasText:name});
      assert.equal(await matches.count(),1,name);
      await matches.click();
      assert(await page.locator('[data-panel="'+key+'"]').isVisible(),name);
      assert(await segment.evaluate(b=>b===document.activeElement && b.getAttribute('aria-pressed')==='true'),name);
    }
    for(const [query,target] of [['键盘音量','sound'],['启用本机直播源','obs'],['杯子款式','objects'],['省电模式','general']]){
      await page.locator('#search').fill(query);
      await page.locator('#search-results button').first().click();
      assert(await page.locator('[data-panel='+target+'] :focus').isVisible(),query);
    }
    await page.locator('[data-tab=相册]').click();
    const pose=page.locator('#pose'),popup=page.locator('#settings-options');
    await pose.click();
    assert(await popup.isVisible());
    const box=await popup.boundingBox();
    assert(box.x>=0 && box.y>=0 && box.y+box.height<=590);
    await popup.getByRole('option',{name:'打哈欠'}).click();
    assert.equal(await pose.inputValue(),'yawn');
    assert(await popup.isHidden());
    await pose.press('Enter'); await page.keyboard.press('End'); await page.keyboard.press('Enter');
    assert.equal(await pose.inputValue(),'annoy');
    await pose.press('Space'); await page.keyboard.press('Home'); await page.keyboard.press('Escape');
    assert.equal(await pose.inputValue(),'annoy');
    await pose.click(); await page.locator('[data-tab=系统]').click();
    assert(await popup.isHidden());
    await page.reload();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    await toggle.click();assert(await page.locator('#desk-preview').isVisible());
    console.log('7 种窗口尺寸、5 种界面语言、所有页面、预览收放与恢复、深色下拉菜单及键盘操作通过');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
