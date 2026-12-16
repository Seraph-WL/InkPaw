// Run with an optional output directory to refresh the client comparison shots.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');
const web = name => pathToFileURL(path.resolve(__dirname, '../companion/web', name)).href;
const output = process.argv[2];

async function main() {
  if (output) fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const settings = await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
    const stats = await browser.newPage({viewport:{width:396,height:720},deviceScaleFactor:2,locale:'zh-CN'});
    const errors = [];
    for (const page of [settings,stats]) page.on('pageerror',e=>errors.push(e.message));
    await settings.bringToFront();
    await settings.goto(web('settings.html'));
    await settings.evaluate(()=>initCare({isMac:true,keyboardAccess:true,coat:'inkpaw',board:'radio',
      scale:1,wardrobe:'none',tune:{},hair:'long',pattern:'tabby'}));
    const preview = await (await settings.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await preview.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure');
    await stats.goto(web('stats.html')+'?demo');
    for (const colorScheme of ['light','dark']) {
      const dark = colorScheme==='dark';
      await settings.bringToFront();
      await settings.emulateMedia({colorScheme});
      const selected = settings.locator('nav [aria-pressed=true]');
      await selected.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
      assert.equal(await selected.evaluate(el=>getComputedStyle(el).backgroundColor),
        dark ? 'rgba(244, 192, 82, 0.16)' : 'rgb(247, 202, 69)');
      const light = await settings.locator('.scene-stage').evaluate(el=>getComputedStyle(el).backgroundImage);
      assert(light.includes(dark ? '50% 18%' : '50% 42%'),light);
      if (output) await settings.screenshot({path:path.join(output,'settings-'+colorScheme+'.png')});

      await stats.bringToFront();
      await stats.emulateMedia({colorScheme});
      for (const lang of ['zh','en','ja','ko','zh-TW']) {
        const shot = await stats.evaluate(async language=>{
          initStats(data,language);
          await document.fonts.ready;
          const card = document.querySelector('#journal');
          const canvas = drawCard(), ctx = canvas.getContext('2d');
          const box = card.getBoundingClientRect();
          // Compare solid areas in the real PNG renderer against the DOM.
          for (const selector of ['dl div','.bond','#chart li:last-child i']) {
            const el = card.querySelector(selector), r = el.getBoundingClientRect();
            const x = 2*(r.x-box.x + (el.tagName==='I' ? r.width/2 : 6));
            const y = 2*(r.y-box.y + (el.tagName==='I' ? r.height/2 : 8));
            const pixel = ctx.getImageData(x,y,1,1).data;
            if (getComputedStyle(el).backgroundColor!=='rgb('+pixel.slice(0,3).join(', ')+')')
              throw Error(language+' export colour mismatch at '+selector);
          }
          if (card.scrollWidth>card.clientWidth || canvas.width!==720 || canvas.height!==Math.ceil(box.height*2))
            throw Error(language+' journal overflow or export size mismatch');
          return canvas.toDataURL().split(',')[1];
        },lang);
        if (output) {
          const stem = path.join(output,'stats-'+colorScheme+'-'+lang);
          await stats.screenshot({path:stem+'.png',fullPage:true});
          fs.writeFileSync(stem+'-export.png',Buffer.from(shot,'base64'));
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Both client themes and ten localised journal exports passed');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
