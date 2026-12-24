// Exercise the actual settings window, including the control that reopens a collapsed preview.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page = await browser.newPage({locale:'zh-CN'});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/settings.html')).href);
    const toggle=page.locator('#preview-toggle'),main=page.locator('#settings-main');
    await page.setViewportSize({width:1080,height:720});
    await page.evaluate(()=>initCare({isMac:true,coat:'inkpaw',catCount:1,tune:{}}));
    const appearance=()=>page.locator('#cat-style [data-field]').evaluateAll(rows=>rows.map(row=>row.dataset.field));
    assert.deepEqual(await appearance(),['eye','collar','festival']);
    assert.deepEqual(await page.locator('[data-field=catCount] option').allTextContents(),['1 只','2 只','3 只']);
    const cards=await page.locator('.pet-grid [data-coat]').evaluateAll(buttons=>{
      const tag=document.querySelector('#stage-tag');
      const result=buttons.map(button=>{
        button.click();
        return [button.dataset.coat,care.coat,getComputedStyle(button,'::before').content,
          tag.textContent,tag.offsetWidth>0];
      });
      applyPrefs({coat:'inkpaw'});
      return result;
    });
    assert.equal(new Set(cards.map(([id])=>id)).size,19);
    for(const [id,selected,badge,label,visible] of cards){
      assert.equal(selected,id);
      assert(!badge.includes('3D'),id);
      assert.equal(label,'3D 骨骼',id);
      assert(visible,id);
    }
    assert.deepEqual(await page.locator('[data-section=习性] h2').allTextContents(),
      ['性格','睡眠与番茄钟','听歌陪伴','照顾你','日常互动偏好']);
    assert.equal(await page.locator('[data-section=习性] .surface-card').count(),5);
    assert.equal(await page.locator('#habit-demos,#demo-heading,.tune-group,[data-section=习性] [data-test]').count(),0);
    assert.equal(await page.locator('#presets button').count(),5);
    assert.equal(await page.locator('#habit-clockSize').count(),1);
    assert.equal(await page.locator('#desk-sound [data-field=sound] + .row #habit-purrVolume').count(),1);
    const keys=selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>n.id||n.dataset.care));
    assert.deepEqual(await keys('#sleep-settings :is(input,button[data-care])'),
      ['habit-sprawlAfter','habit-pomoFocus','habit-pomoBreak','habit-clockSize','focusGoal','pomodoro']);
    assert.deepEqual(await keys('#care-reminders input'),['habit-breakAfter','habit-nightOn','habit-nightAt']);
    assert.deepEqual(await keys('#daily-interactions input[type=checkbox]'),['habit-annoyOn','habit-curiousOn','habit-needyAfter']);
    assert.equal(await page.locator('[data-section=习性] input[type=range]').count(),6);
    assert.equal(await page.locator('.surface-card:has(#pose):has(#photo):has([data-care=gif]) > .hint').count(),1);
    assert.equal(await page.locator('.journal-guide.surface-card:has(h2):has(.hint) > [data-care=stats]').count(),1);
    assert.equal(await page.locator('.surface-card.form-list:has(#record-shortcut):has(#reset-shortcut) .action-line kbd#shortcut-note').count(),1);
    assert.equal(await page.locator('#panel-theme .desk-clock-grid,.shop-looks,[data-coat=custom]').count(),0);
    assert.equal(await page.locator('.preview-content > .preview-reactions button:visible').count(),4);
    await page.locator('[data-coat=orange]').click();
    assert.deepEqual(await appearance(),['eye','collar','festival']);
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
      assert(await page.locator('#stage-tag').isVisible(),'3D rig label at '+width);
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
            if(tab==='桌面'&&i===0)await page.locator('#desk-mix').evaluate(el=>el.open=true);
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
    await page.locator('#desk-mix').evaluate(el=>el.open=false);
    await page.keyboard.press('Meta+f');
    assert.equal(await page.locator('#search:focus').count(),1);
    await page.locator('#search').fill('手柄模式');
    await page.locator('#search-results button').click();
    assert(await page.locator('#desk-mix[open] #desk-controller:focus').isVisible());
    await page.locator('#search').fill('番茄钟');
    await page.locator('#search').press('Enter');
    assert(await page.locator('#sleep-heading:focus').isVisible());
    for(const [query,target] of [['键盘音量','sound'],['启用本机直播源','obs'],['杯子款式','objects'],['省电模式','general']]){
      await page.locator('#search').fill(query);
      await page.locator('#search-results button').first().click();
      assert(await page.locator('[data-panel='+target+'] :focus').isVisible(),query);
    }
    await page.locator('[data-tab=相册]').click();
    for(const primary of await page.locator('[data-section=相册] .primary').all()){
      assert(await primary.evaluate(button=>{
        const css=getComputedStyle(button);
        return parseInt(css.backgroundColor.match(/\d+/)[0])<100 && parseInt(css.color.match(/\d+/)[0])>210;
      }),'dark primary keeps light lettering on charcoal');
    }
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
