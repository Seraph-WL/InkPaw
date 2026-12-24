// Only expose the packaged GLBs and optional paint masks to the file-based Chromium fixture.
// Do not relax web security or allow arbitrary files through the adapter.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const fs = require('node:fs');
const {fileURLToPath} = require('node:url');

const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname, '../companion/web');
function modelPath(url,art) {
  if (url.protocol !== 'file:' || !/\.(?:glb|coat\.png)$/.test(url.pathname)) return;
  const file = fileURLToPath(url);
  if (!fs.existsSync(file)) return;
  const real = fs.realpathSync(file);
  const relative = path.relative(art,real).split(path.sep).join('/');
  if (/^(?:inkpaw-full\.glb|figures\/[a-zA-Z0-9]+\.(?:glb|coat\.png))$/.test(relative)) return real;
}
const launch = chromium.launch.bind(chromium);
chromium.launch = async function(options) {
  const browser = await launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async function(options) {
    const context = await newContext(options);
    await serveFigures(context,web);
    return context;
  };
  return browser;
};
function serveFigures(context,root) {
  const art=fs.realpathSync(path.join(root,'pet-art'));
  return context.route(url=>!!modelPath(url,art), route => route.fulfill({
    path:modelPath(new URL(route.request().url()),art),
    headers:{'Access-Control-Allow-Origin':'null','Content-Type':route.request().url().endsWith('.png')?'image/png':'model/gltf-binary'}
  }));
}
module.exports = {chromium,serveFigures};
