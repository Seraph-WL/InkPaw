// Exercise the WebRTC option using a local STUN responder and two real Chromium peers.
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../companion/web');

(async () => {
  const web = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', {'.html':'text/html', '.js':'text/javascript', '.css':'text/css'}[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => web.listen(0, '127.0.0.1', resolve));
  const stun = dgram.createSocket('udp4');
  stun.on('message', (packet, remote) => {
    if (packet.length < 20 || packet.readUInt16BE() !== 1 || packet.readUInt32BE(4) !== 0x2112a442) return;
    const reply = Buffer.alloc(32);
    reply.writeUInt16BE(0x101); reply.writeUInt16BE(12, 2); packet.copy(reply, 4, 4, 20);
    reply.writeUInt16BE(0x20, 20); reply.writeUInt16BE(8, 22); reply[25] = 1;
    reply.writeUInt16BE(remote.port ^ 0x2112, 26);
    remote.address.split('.').forEach((part, i) => reply[28 + i] = Number(part) ^ packet[4 + i]);
    stun.send(reply, remote.port, remote.address);
  });
  await new Promise(resolve => stun.bind(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || process.env.CHROME_BIN});
  try {
    async function room() {
      const context = await browser.newContext();
      await context.addInitScript(() => {
        window.motions = [];
        window.webkit = {messageHandlers:{settings:{postMessage: value => {
          if (Object.hasOwn(value,'partnerMotion')) motions.push(value.partnerMotion);
        }}}};
      });
      const page = await context.newPage();
      await page.goto('http://127.0.0.1:' + web.address().port + '/settings.html');
      await page.waitForFunction(() => !!window.inkPartners);
      await page.locator('[data-tab="系统"]').click();
      await page.locator('[data-field=language] select').selectOption('ja');
      await page.locator('[data-segment="friends"]').click();
      await page.locator('#peer-room details:has(#peer-ice-url) > summary').click();
      await page.locator('#peer-ice-url').fill('stun:127.0.0.1:' + stun.address().port);
      await page.waitForFunction(() => document.querySelector('#peer-room h2').textContent === '友だちとつなぐ');
      return page;
    }
    const [a, b] = await Promise.all([room(), room()]);
    const click = (p, id) => p.locator('#' + id).click();
    const code = async p => {
      await p.waitForFunction(() => document.getElementById('peer-output').value.startsWith('inkpaw1.'), null, {timeout:20000});
      return p.locator('#peer-output').inputValue();
    };
    const paste = (p, s) => p.locator('#peer-input').fill(s);
    await click(a, 'peer-invite'); const offer = await code(a);
    const desc = JSON.parse(Buffer.from(offer.slice(8), 'base64').toString());
    assert.deepEqual(desc.sdp.match(/^m=[a-z]+/gm), ['m=application']);
    await paste(b, offer); await click(b,'peer-join');
    await paste(a, await code(b)); await click(a,'peer-confirm');
    for (const p of [a,b]) await p.waitForFunction(() => !document.getElementById('peer-motion-2').parentElement.parentElement.hidden);
    await click(a, 'peer-motion-2'); await b.waitForFunction(() => motions.join() === '2');
    await click(b, 'peer-motion-1'); await a.waitForFunction(() => motions.join() === '1');
    await click(a, 'peer-leave');
    await b.waitForFunction(() => document.getElementById('peer-motion-2').parentElement.parentElement.hidden);
    console.log('PASS two Chromium WebRTC peers, Japanese localization, application-only SDP, encrypted data-channel actions and disconnect');
  } finally { await browser.close(); stun.close(); web.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
