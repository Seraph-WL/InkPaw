// Exercise the actual settings page. The mock cannot open a browser, update
// the running copy, or contact a release service.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({
    executablePath:process.env.CHROME_PATH, args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({locale:'zh-CN',viewport:{width:1080,height:720}});
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => { external.push(route.request().url()); return route.abort(); });
    await page.addInitScript(() => {
      window.events = [];
      window.webkit = {messageHandlers:{settings:{postMessage:msg => events.push(msg)}}};
    });
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
    const version=require('../companion/win/package.json').version;
    const init = (prefs={}) => page.evaluate(({appVersion,extra}) => initCare({
      appVersion,language:'zh',coat:'inkpaw',scale:.9,tune:{},keyboardAccess:true,...extra
    }),{appVersion:version,extra:prefs});
    const report = data => page.evaluate(result => inkUpdateResult(result),data);
    const messages = () => page.evaluate(() => events.filter(e => e.systemAction || 'autoUpdate' in e));
    const check = page.locator('#check-update'), install = page.locator('#install-update');
    const status = page.locator('#update-status'), enabled = page.locator('#auto-update');
    const meter = page.locator('#update-progress'), card = page.locator('#about-inkpaw');
    const standalone = page.locator('#download-installer');
    const capture = async name => {
      if (!process.env.UPDATE_SHOTS) return;
      await card.evaluate(node=>node.scrollIntoView({block:'end'}));
      await page.screenshot({path:path.join(process.env.UPDATE_SHOTS,name+'.png')});
    };
    await init();
    await page.locator('[data-tab=系统]').click();
    await init({isMac:true,login:{on:false,approval:true,status:'等待系统批准'}});
    assert(await page.locator('#login-switch').evaluate(e=>e.indeterminate));
    assert(await page.locator('#login-settings').isVisible());
    await page.locator('#login-switch').click();
    assert.deepEqual(await page.evaluate(()=>events.filter(e=>'loginSwitch' in e)),[{loginSwitch:false}]);
    await init({isMac:true,login:{on:false,approval:false}});
    assert(await page.locator('#login-settings').isHidden());
    await page.locator('[data-segment=ai]').click();
    for (const [label,id] of [['关于墨爪',''],['当前版本',''],['自动下载并安装更新','auto-update'],['问题反馈','report-issue'],['检查更新','check-update']]) {
      await page.fill('#search',label);
      await page.locator('#search-results button').first().click();
      assert(await card.isVisible() && await page.locator('#panel-general').isVisible(),label);
      if (id) assert.equal(await page.evaluate(()=>document.activeElement.id),id);
    }
    assert.deepEqual(await messages(),[]);
    assert.equal(await page.textContent('#about-version'),version);
    assert(await enabled.isChecked() && await install.isHidden() && await check.isEnabled());
    await capture('about-windows');
    await enabled.uncheck();
    assert.deepEqual(await messages(),[{autoUpdate:false}]);
    await init({autoUpdate:false});
    assert.match(await page.textContent('#update-note'),/确认后才下载/);
    await check.click();
    assert(await check.isEnabled());
    assert.equal((await messages()).at(-1).systemAction,'checkUpdate');
    assert.match(await status.textContent(),/正在检查/);
    await report({status:'downloading',version:'1.0.0',progress:43});
    assert(await meter.isVisible() && await check.isEnabled() && await install.isHidden() && await standalone.isHidden());
    assert.equal(await meter.getAttribute('value'),'43');
    await page.evaluate(()=>paintCare());
    assert.match(await status.textContent(),/1\.0\.0/);
    await capture('about-downloading');
    await report({status:'downloading',version:'1.0.0'});
    assert(await meter.isHidden());
    for (const state of ['invalid','current','timeout','unpublished','offline','error','unsupported']) {
      await report({status:state});
      assert(await status.isVisible() && await install.isHidden() && await check.isEnabled(),state);
    }
    assert.deepEqual(await messages(),[{autoUpdate:false},{systemAction:'checkUpdate'}]);
    await report({status:'ready',version:'file:///tmp/not-an-update'});
    assert(await standalone.isHidden());
    await report({status:'ready',version:'1.0.0',portable:true});
    assert(await install.isHidden() && await page.locator('#update-portable').isVisible());
    await capture('about-portable');
    assert(await standalone.isVisible());
    await standalone.click();
    assert.deepEqual((await messages()).at(-1),{systemAction:'downloadInstaller'});
    await check.click();
    await report({status:'ready',version:'1.0.0',autoUpdate:true});
    assert(await enabled.isChecked(),'dialog preference updates settings');
    await report({status:'ready',version:'1.0.0',autoUpdate:false});
    assert(!await enabled.isChecked());
    await page.locator('#report-issue').click();
    assert.deepEqual(await messages(),[{autoUpdate:false},{systemAction:'checkUpdate'},
      {systemAction:'downloadInstaller'},{systemAction:'checkUpdate'},{systemAction:'reportIssue'}]);
    for (const language of ['zh','en','ja','zh-TW','ko']) {
      await init({language,isMac:true,autoUpdate:true,update:{status:'ready',version:'1.0.0'}});
      assert(await check.isEnabled() && await page.locator('#update-portable').isHidden());
      assert.match(await status.textContent(),/1\.0\.0/);
      if (language==='zh') {
        assert.match(await page.textContent('#update-note'),/退出应用时安装/);
        await capture('about-mac');
      } else {
        assert.notEqual(await check.textContent(),'检查更新');
        assert.notEqual(await standalone.textContent(),'下载独立安装包');
      }
      await page.setViewportSize({width:420,height:360});
      assert(await page.locator('#settings-main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),language);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log('PASS update card, search, no automatic WebView requests, both hosts and five languages');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
