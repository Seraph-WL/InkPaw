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
      for(const locale of ['zh','en','ja']){
        await page.evaluate(lang=>InkLocale.set(lang),locale);
        for(const tab of ['猫咪','衣柜','桌面','习性','相册','系统']){
          await page.locator('[data-tab="'+tab+'"]').click();
          assert(await main.evaluate(el => el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth),
            tab+' '+locale+' overflows at '+width);
        }
      }
    }
    await page.setViewportSize({width:836,height:590});
    await page.emulateMedia({colorScheme:'dark'});
    await page.evaluate(()=>InkLocale.set('zh'));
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
    console.log('7 种窗口尺寸、3 种界面语言、所有页面、预览收放与恢复、深色下拉菜单及键盘操作通过');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
