// Optional output directory receives the real 380×720 WebView and PNG for each view.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');
const root = path.resolve(__dirname,'../companion/web');
const web = process.env.INKPAW_TEST_WEB || root, out = process.argv[2];
const read = file => fs.readFileSync(path.join(web,file),'utf8');
const rewards = vm.runInNewContext(read('pet-rewards.js')+'\nPetRewards');
const plain = obj => JSON.parse(JSON.stringify(obj));

// HKO annual conversion tables. Each block lists both dates in a month.
const dates = {
  2026: '0520 0418 0520 0520 0521 0521 0723 0723 0723 0823 0722 0722',
  2027: '0520 0419 0621 0520 0621 0621 0723 0823 0823 0823 0722 0722',
  2028: '0620 0419 0520 0419 0520 0521 0622 0722 0722 0823 0722 0621',
  2029: '0520 0318 0520 0420 0521 0521 0722 0723 0723 0823 0722 0721',
  2030: '0520 0418 0520 0520 0521 0521 0723 0723 0723 0823 0722 0722',
};
const terms = '小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至'.split(' ');
for (let year=2025; year<=2031; year++) {
  const expected = dates[year]?.replaceAll(' ','').match(/../g).map(Number) || [];
  for (let d=new Date(year,0,1,0,1); d.getFullYear()===year; d.setDate(d.getDate()+1)) {
    const index=2*d.getMonth()+(d.getDate()>15?1:0);
    const term=expected[index]===d.getDate() ? terms[index] : '';
    assert.equal(rewards.solarTerm(d),term,d.toString());
    assert.equal(rewards.solarTerm(new Date(year,d.getMonth(),d.getDate(),23,59)),term);
    if (term) for (const [event,cutoff] of [['keys',.12],['focus',.35]]) {
      for (const roll of [cutoff-.001, cutoff]) {
        const samples=[roll,.99], g=rewards.draw(event,d,()=>samples.shift());
        assert.equal(g.rare,roll<cutoff);
        assert.equal(samples.length,0);
      }
    }
  }
}
function clearTiles(day) {
  let hits=0;
  for(let i=0;i<2000;i++) {
    const samples=[.95,(i+.5)/2000];
    if ('清明'.includes(rewards.draw('keys',new Date(2026,3,day,12),()=>samples.shift()).ch)) hits++;
  }
  return hits;
}
assert(clearTiles(5)>clearTiles(4)*3);
const smallFull=[0,.99];
assert.equal(rewards.draw('keys',new Date(2026,4,21,12),()=>smallFull.shift()).ch,'满');
assert.equal(rewards.glyphs.length,136);
assert.equal(rewards.weekKey(new Date(2027,0,3,23,59)),'2026-12-28');
assert.equal(rewards.weekKey(new Date(2027,0,4,0,1)),'2027-01-04');
const hour=(h,n)=>Array.from({length:24},(_,i)=>i===h?n:0);
const glyphs=chars=>[...chars].map(ch=>({ch,source:'keys'}));
const sample = {days:{
  '2026-12-20':{keys:90000,focus:8,hours:hour(1,90000),glyphCounts:{灯:30}},
  '2026-12-21':{keys:1348,focus:1,hours:hour(23,1348),glyphs:glyphs('茶茶茶')},
  '2026-12-22':{keys:2054,focus:2,hours:hour(23,2054),glyphs:glyphs('茶锦灯灯灯'),
    glyphCounts:{锦:9,茶:2,灯:3,'Secret':99},goals:['Private goal'],pets:4,blinks:1,tileFlags:7,napSec:1200},
  '2026-12-23':{keys:80000,focus:9,hours:hour(1,80000),glyphCounts:{灯:30}}
},firstMet:'2026-12-01',bond:63};
const today=new Date(2026,11,22,23,59);
assert.deepEqual(plain(rewards.weekly(sample,today)),{
  weekKey:'2026-12-21',through:'2026-12-22',keys:3402,focus:3,peakHour:23,glyph:'锦'
});
const legacy = {keys:10,focus:-5,glyphs:glyphs('灯茶灯茶'),get goals(){throw Error('private goal read');}};
assert.deepEqual(plain(rewards.weekly({days:{'2026-12-22':legacy}},today)),{
  weekKey:'2026-12-21',through:'2026-12-22',keys:10,focus:0,peakHour:null,glyph:'茶'
});
legacy.glyphCounts={灯:2,茶:2,风:3};
assert.equal(rewards.weekly({days:{'2026-12-22':legacy}},today).glyph,'风','do not double-count the last 16');
assert.equal(rewards.weekly({},today).glyph,'');
const notes=vm.runInNewContext(read('tuning.js')+`
  TUNING_PRESETS.flatMap(({values}) => ['2026-12-21','2026-12-28'].map(week => weeklyMessage(values,week)))`);
assert.equal(new Set(notes).size,10);

async function checkView(page, weekly, name) {
  const card = page.locator(weekly?'#postcard':'#journal');
  assert(await card.isVisible(),name);
  const box=await card.boundingBox();
  if(out) await page.screenshot({path:path.join(out,name+'.png')});
  await page.evaluate(()=>{window.painted=[];window.lastSave=null;});
  await page.locator('#save').click();
  const info=await page.evaluate(()=>{
    const card=document.querySelector('[role=tabpanel]:not([hidden])');
    return {save:window.lastSave, text:window.painted.join(''),
      overflow:card.scrollWidth>card.clientWidth || document.documentElement.scrollHeight>innerHeight ||
        document.documentElement.scrollWidth>innerWidth};
  });
  assert(!info.overflow,name+' overflow');
  assert.equal(info.save.name, weekly?'墨爪键盘猫-本周邮简-2026-12-21.png':'墨爪键盘猫-小结-2026-12-22.png');
  const bytes=Buffer.from(info.save.base64,'base64');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[720,Math.ceil(box.height*2)],name);
  if(out) fs.writeFileSync(path.join(out,name+'-export.png'),bytes);
  if(weekly) {
    assert.doesNotMatch(info.text,/Private|Secret/);
    for(const id of ['week-keys','week-glyph','week-focus','week-peak','note']) {
      const label=await page.locator('#'+id).textContent();
      assert(info.text.replace(/\s/g,'').includes(label.replace(/\s/g,'')),name+' missing '+label);
    }
  } else {
    assert(info.text.includes(await page.locator('#term-seal').textContent()),'missing solar seal');
  }
}
async function main(){
  if(out) fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({locale:'zh-CN',timezoneId:'America/New_York',viewport:{width:380,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push(r.url());});
    await page.clock.setFixedTime(new Date('2026-12-22T23:59:00-05:00'));
    await page.addInitScript(()=>{
      window.events=[];window.painted=[];
      window.webkit={messageHandlers:{stats:{postMessage(m){
        if(m.save)window.lastSave=m.save;
        else window.events.push(m);
      }}}};
      const draw=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(value,...args){
        window.painted.push(value);
        return draw.call(this,value,...args);
      };
    });
    await page.goto(pathToFileURL(path.join(web,'stats.html')).href);
    await page.evaluate(async ({memory,portrait})=>{
      initStats(memory,'zh','zh',{weekly:true,name:'Secret',tune:TUNING_PRESETS[1].values});
      showPortrait('data:image/png;base64,'+portrait);
      await document.getElementById('post-portrait').decode();
    },{memory:sample,portrait:fs.readFileSync(path.join(root,'portraits/inkpaw.png')).toString('base64')});
    assert.equal(await page.locator('#week-keys').innerText(),'3,402');
    assert.equal(await page.locator('#week-focus').innerText(),'3');
    assert.equal(await page.locator('#week-peak').innerText(),'23:00–00:00');
    await page.locator('#refresh').click();
    await page.evaluate(()=>initStats(data,'zh','zh',{weekly:false}));
    assert(await page.locator('#postcard').isVisible());
    assert.deepEqual(await page.evaluate(()=>window.events),[{readWeekly:true},{refresh:true}]);
    await page.locator('#weekly-tab').press('ArrowLeft');
    assert(await page.locator('#journal').isVisible());
    await page.locator('#today-tab').press('End');
    assert.deepEqual(await page.evaluate(()=>window.events.at(-1)),{readWeekly:true});
    assert.equal(await page.evaluate(()=>!!window.lastSave),false);
    const languages=[
      ['zh','本周邮简','冬至'], ['en','Weekly postcard','Winter Solstice'],
      ['ja','今週の便り','冬至'], ['zh-TW','本週郵簡','冬至'], ['ko','이번 주 엽서','동지']
    ];
    for(const [lang,title,term] of languages){
      const messages=await page.evaluate(lang=>TUNING_PRESETS.map(({values})=>{
        initStats(data,lang,lang,{tune:{...values,needyAfter:0,pomoFocus:10,gamepadOn:true}});
        return document.getElementById('note').textContent;
      }),lang);
      assert.equal(new Set(messages).size,5,lang);
      if(lang==='en'||lang==='ko')assert.doesNotMatch(messages.join(''),/\p{Script=Han}/u);
      assert.equal(await page.locator('#weekly-tab').innerText(),title);
      assert.equal(await page.locator('#week-glyph').innerText(),lang==='zh-TW'?'錦':'锦');
      for(const colorScheme of ['light','dark']){
        await page.emulateMedia({colorScheme});
        await page.locator('#today-tab').click();
        assert(await page.locator('#term-seal').isVisible());
        assert.equal(await page.locator('#term-seal').getAttribute('aria-label'),term);
        await checkView(page,false,lang+'-'+colorScheme+'-today');
        await page.locator('#weekly-tab').click();
        await checkView(page,true,lang+'-'+colorScheme+'-weekly');
      }
    }
    await page.clock.setFixedTime(new Date('2026-12-23T00:01:00-05:00'));
    await page.evaluate(()=>initStats({},'en','en',{}));
    assert.equal(await page.locator('#week-peak').innerText(),'—');
    assert(await page.locator('#empty-week').isVisible());
    await page.locator('#today-tab').click();
    assert(await page.locator('#term-seal').isHidden());
    assert.equal(await page.evaluate(()=>PetRewards.weekKey(new Date(2026,2,8,23,59))),'2026-03-02');
    await page.evaluate(()=>initStats({days:{[dayKey(new Date())]:{glyphs:[PetRewards.draw('first')]}}},'zh','zh'));
    assert.equal(await page.locator('#reward-count').innerText(),'0');
    assert.equal(await page.locator('#tiles .glyph-tile').innerText(),'初');
    assert.equal(await page.locator('#today-stamp').innerText(),'初');
    await page.evaluate(()=>{delete window.webkit;});
    await page.locator('#weekly-tab').click();
    assert.equal(await page.locator('#week-glyph').innerText(),'初');
    const download=page.waitForEvent('download');
    await page.locator('#save').click();
    assert.equal((await download).suggestedFilename(),'墨爪键盘猫-本周邮简-2026-12-21.png');
    assert.deepEqual(errors,[]);
    console.log('120 solar terms, seasonal odds, Monday totals, 5 voices, offline tabs and 20 card exports passed.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
