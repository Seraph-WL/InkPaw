// Run with the same PLAYWRIGHT_MODULE / CHROME_PATH as the scene checks, and ffmpeg on PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');
const web = process.env.INKPAW_TEST_WEB || path.resolve(__dirname, '../companion/web');
const url = name => pathToFileURL(path.join(web, name)).href;

function decoded(bytes) {
  return execFileSync('ffmpeg', ['-v','error','-ignore_loop','1','-i','pipe:0','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgba','pipe:1'],
    {input:Buffer.from(bytes), maxBuffer:48 * 1024 * 1024});
}
function frame(w, h, pixel) {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) rgba.set(pixel(i), i * 4);
  return rgba;
}
function checkGIF() {
  const env = {K:{}};
  vm.runInNewContext(fs.readFileSync(path.join(web,'gif.js'),'utf8'), env);
  const {encode} = env.K.gif;
  let seed = 73097;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed >>> 24; };
  function roundTrip(frames, w, h, tolerant = false) {
    const bytes = encode(frames, w, h, 9);
    assert.equal(Buffer.from(bytes).subarray(0,6).toString(),'GIF89a');
    const pixels = decoded(bytes), stride = w * h * 4;
    assert.equal(pixels.length, stride * frames.length);
    let error = 0, channels = 0;
    for (const [j, source] of frames.entries()) {
      for (let i = 0; i < source.length; i += 4) {
        const p = j * stride + i, a = source[i + 3] >= 128 ? 255 : 0;
        assert.equal(pixels[p + 3], a);
        if (!a) continue;
        for (let ch = 0; ch < 3; ch++) {
          error += Math.abs(pixels[p + ch] - source[i + ch]); channels++;
        }
      }
    }
    const mean = error / Math.max(1, channels);
    assert(tolerant ? mean < 12 : mean === 0, 'Mean color error ' + mean);
    return mean;
  }
  // The third and fourth codes reach the first LZW width change for a two-color table.
  for (const bits of [[0], [0,1,0], [0,1,0,1], [0,0,1,0,1,1,1,0]]) {
    roundTrip([frame(bits.length,1,i => [255 * bits[i],0,0,255])], bits.length, 1);
  }
  const transparent = [10,20,30,0], opaque = [0,0,0,255];
  roundTrip([frame(4,1,() => transparent), frame(4,1,i => i === 1 ? opaque : transparent),
    frame(4,1,i => i === 3 ? [1,2,3,128] : [1,2,3,127])], 4, 1);
  const random = frame(240,160,() => { const n = next(); return [n,255-n,n^85,255]; });
  roundTrip([random,random],240,160); // Random 256-color data fills and resets the dictionary many times.
  const photo = frame(190,130,i => [next(),next(),next(),i % 5 ? 255 : 0]);
  const mean = roundTrip([photo],190,130,true);
  assert.throws(() => encode([],1,1,9));
  assert.throws(() => encode([photo],1,1,9));
  console.log('FFmpeg decoded exact 1–256-color GIFs, dictionary resets, transparent motion and adaptive RGB. Mean RGB error',mean.toFixed(2));
}

async function checkRecap(browser) {
  const page = await browser.newPage({locale:'en', timezoneId:'America/New_York', viewport:{width:380,height:720}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.requests = [];
    window.webkit = {messageHandlers:{stats:{postMessage:m => window.requests.push(m)}}};
  });
  await page.goto(url('stats.html'));
  assert(await page.locator('#save').isDisabled());
  await page.evaluate(() => {
    const date = dayKey(new Date());
    initStats({firstMet:date, bond:36, wardrobe:{totalKeys:602}, days:{
      [date]:{keys:4,pets:2,napSec:89,pushes:0,breaks:1,focus:1,goals:['修完登录页样式'],blinks:1,tileFlags:7,glyphs:[{ch:"墨",source:"keys"},{ch:"锦",source:"focus"},{ch:"茶",source:"keys"}]}
    }}, 'en','en',{coat:'spaniel'});
  });
  assert.equal(await page.locator('#today-stamp').innerText(),'锦');
  assert.equal(await page.locator('#reward-count').innerText(),'5');
  assert.equal(await page.locator('#reward-unit').innerText(),'Tiles');
  assert.equal(await page.locator('#level').innerText(),'Friends');
  assert.equal(await page.locator('#chart li').count(),7);
  assert.equal(await page.locator('#grid div').count(),6);
  assert.match(await page.locator('#grid').innerText(),/Keystrokes/);
  assert.equal(await page.locator('#meter').evaluate(p => p.value),.6);
  await page.locator('#chart li').last().focus();
  assert.match(await page.locator('#tip').innerText(),/· 4$/);
  await page.locator('#refresh').click();
  const dst = await page.evaluate(() =>
    summary({firstMet:'2025-03-08',days:{}},new Date(2025,2,10,0,2)).together);
  assert.equal(dst,3);
  await page.evaluate(() => initStats(data,'ja','en',{coat:'deepseekChan'}));
  assert.equal(await page.locator('h1').innerText(),'今日の手帳');
  assert.equal(await page.locator('#reward-unit').innerText(),'個');
  await page.evaluate(() => initStats(data,'zh','en'));
  assert.equal(await page.locator('h1').innerText(),'今日陪伴手账');
  assert.equal(await page.locator('#sessions').innerText(),'1');
  const expanded = await page.evaluate(() => {
    const day = data.days[dayKey(new Date())], height = drawCard().height;
    day.goals.push('A long private goal '.repeat(6),'<strong>literal</strong>');
    initStats(data,'ko','ko');
    const before = drawCard(), literal = document.querySelector('#goals li:last-child span').textContent;
    day.goals.splice(1);
    initStats(data,'zh','zh');
    return before.height > height && literal === '<strong>literal</strong>';
  });
  assert(expanded);
  assert.equal(await page.locator('#goals span').innerText(),'修完登录页样式');
  assert.deepEqual(await page.locator('#tiles .glyph-tile').allTextContents(),['墨','锦','茶']);
  assert.equal(await page.locator('#tiles .rare').count(),2);
  assert.equal(await page.locator('#tiles .tile-more').innerText(),'+2');
  const saved = await page.evaluate(async () => {
    const dot = document.createElement('canvas'); dot.width = dot.height = 4;
    const g = dot.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0,0,4,4);
    showPortrait(dot.toDataURL());
    await document.getElementById('portrait').decode();
    document.getElementById('save').click();
    const blob = requests.find(m => m.save).save;
    const img = new Image(); img.src = 'data:image/png;base64,' + blob.base64; await img.decode();
    const probe = document.createElement('canvas'); probe.width = img.width; probe.height = img.height;
    const ctx = probe.getContext('2d'); ctx.drawImage(img,0,0);
    const card=document.getElementById('journal').getBoundingClientRect();
    const portrait=document.getElementById('portrait').getBoundingClientRect();
    const x=2*(portrait.x+portrait.width/2-card.x),y=2*(portrait.y+portrait.height/2-card.y);
    return {name:blob.name, expected:[720,Math.ceil(card.height*2)], dimensions:[img.width,img.height], pixel:[...ctx.getImageData(x,y,1,1).data],
      refresh: requests.some(m => m.refresh)};
  });
  assert.match(saved.name,/墨爪键盘猫-小结-\d{4}-\d{2}-\d{2}\.png$/);
  assert.deepEqual(saved.dimensions,saved.expected); assert.deepEqual(saved.pixel,[255,0,255,255]);
  assert(saved.refresh); assert.deepEqual(errors,[]);
  console.log('Daily recap metrics, DST, multiline goals, translations, portrait PNG and native refresh/save verified', saved.dimensions.join('×'));
  await page.close();
}

async function checkRecording(browser) {
  const page = await browser.newPage({viewport:{width:210,height:218}});
  await page.addInitScript(() => {
    window.webkit = {messageHandlers:{cat:{postMessage:m => { if (m.saveFile) window.clip = m.saveFile; }}}};
  });
  await page.goto(url('index.html') + '?dev&nopointer');
  await page.waitForFunction(() => window.cat?.freeze && !K.cat.art?.pending);
  assert(await page.evaluate(() => K.cat.art.mesh?.visible && !K.cat.art.error), 'Missing pet in recording');
  await page.evaluate(() => {
    cat.freeze(); cat.options({privacy:true,sound:false});
    cat.record(3);
    cat.step(.4);
    cat.key('KeyA',true); cat.step(.15); cat.key('KeyA',false);
    cat.step(2.6);
  });
  await page.waitForFunction(() => window.clip?.base64);
  const clip = await page.evaluate(() => window.clip);
  assert.match(clip.name,/\.gif$/);
  const bytes = Buffer.from(clip.base64,'base64'), rgba = decoded(bytes);
  const stride = 210 * 218 * 4, count = rgba.length / stride;
  assert(count >= 44 && count <= 47, 'Recorded frames ' + count);
  assert.notDeepEqual(rgba.subarray(0,stride), rgba.subarray(8*stride,9*stride));
  assert(bytes.includes(Buffer.from('NETSCAPE2.0')));
  // Some ffprobe GIF readers seek back to the header for frame timing.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkpaw-recording-'));
  try {
    const file = path.join(dir, 'desk.gif');
    fs.writeFileSync(file, bytes);
    const metadata = JSON.parse(execFileSync('ffprobe', ['-v','error','-ignore_loop','1','-i',file,
      '-show_entries','frame=pkt_duration_time,duration_time','-of','json'], {encoding:'utf8'}));
    assert.equal(metadata.frames.length,count);
    for (const f of metadata.frames) assert.equal(Number(f.duration_time ?? f.pkt_duration_time),.07);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  console.log('Native save bridge returned a playable three-second scene recording', count, 'frames at 70 ms,', bytes.length, 'bytes');
  await page.close();
}

(async () => {
  checkGIF();
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try { await checkRecap(browser); await checkRecording(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
