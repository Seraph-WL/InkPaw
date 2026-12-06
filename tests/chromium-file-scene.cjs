// Stock Chromium gives file: pages opaque origins. This test adapter serves
// the fixture's single GLB to its local scene, including settings iframes.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const fs = require('node:fs');
const {fileURLToPath} = require('node:url');

const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname, '../companion/web');
const model = path.resolve(web, 'pet-art/inkpaw-full.glb');
const realModel = fs.realpathSync(model);
const isModelURL = url => url.protocol === 'file:' && url.pathname.endsWith('/pet-art/inkpaw-full.glb')
  && fs.existsSync(fileURLToPath(url)) && fs.realpathSync(fileURLToPath(url)) === realModel;
const launch = chromium.launch.bind(chromium);
chromium.launch = async function(options) {
  const browser = await launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async function(options) {
    const context = await newContext(options);
    await context.route(isModelURL, route => route.fulfill({
      path: model,
      headers: {'Access-Control-Allow-Origin': 'null', 'Content-Type': 'model/gltf-binary'}
    }));
    return context;
  };
  return browser;
};

module.exports = {chromium};
