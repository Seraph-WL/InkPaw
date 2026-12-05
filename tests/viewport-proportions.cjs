const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname, '../companion/web/index.html')).href + '?dev&nopointer');
    for (const [width, height] of [[360,368],[270,276],[540,552],[660,360],[300,520]]) {
      await page.setViewportSize({width,height});
      const ratio = await page.evaluate(() => {
        K.resize(); K.camera.updateMatrixWorld();
        // Project a square parallel to the camera sensor into actual CSS pixels.
        const center = K.V(0,1,0), origin = center.clone().project(K.camera);
        const extents = [K.V(1,0,0), K.V(0,1,0)].map(axis => {
          const p = center.clone().add(axis.applyQuaternion(K.camera.quaternion)).project(K.camera);
          return Math.hypot((p.x-origin.x)*innerWidth/2,(p.y-origin.y)*innerHeight/2);
        });
        return extents[0] / extents[1];
      });
      assert.ok(Math.abs(ratio-1)<0.001, `${width}×${height} distorted the scene by ${ratio}`);
    }
    console.log('五种桌宠与预览窗口尺寸均按原始宽高比显示。');
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
