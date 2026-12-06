// Measure navigation to the first submitted frame that contains InkPaw.
// Pass a checkout root to compare different revisions with the same harness.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const web = path.resolve(process.argv[2] || '.', 'companion/web');
function bytes(directory) {
  return fs.readdirSync(directory, {withFileTypes: true}).reduce((sum, entry) => {
    const file = path.join(directory, entry.name);
    return sum + (entry.isDirectory() ? bytes(file) : fs.statSync(file).size);
  }, 0);
}

async function firstFrame() {
  // Both checkouts use the same isolated local-file reader, without routing
  // model requests through Playwright. Each sample gets a fresh browser profile.
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH,
    args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport: {width: 380, height: 390}, deviceScaleFactor: 1});
    await page.addInitScript(() => {
      window.addEventListener('inkpaw-desk-art', () => {
        if (K.cat.art?.mesh?.name !== 'InkPawFullFigure' || window.firstFigureFrame) return;
        const {scene, renderer} = K;
        const {info} = renderer;
        const before = scene.onBeforeRender, after = scene.onAfterRender;
        scene.onBeforeRender = function(...args) {
          before?.apply(this, args);
          info.autoReset = false;
          info.reset();
        };
        scene.onAfterRender = function(...args) {
          after?.apply(this, args);
          if (args[1] !== scene || args[2] !== K.camera || renderer.getRenderTarget()) return;
          window.firstFigureFrame = {timeMs: performance.now(), triangles: info.render.triangles, calls: info.render.calls};
          scene.onBeforeRender = before;
          scene.onAfterRender = after;
          info.autoReset = true;
        };
      });
    });
    await page.goto(pathToFileURL(path.join(web, 'index.html')).href + '?dev&nopointer');
    await page.waitForFunction(() => window.firstFigureFrame);
    return await page.evaluate(() => window.firstFigureFrame);
  } finally {
    await browser.close();
  }
}

(async () => {
  const runs = [];
  for (let i = 0; i < 3; ++i) runs.push(await firstFrame());
  console.log(JSON.stringify({runs, petArtBytes: bytes(path.join(web, 'pet-art'))}, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
