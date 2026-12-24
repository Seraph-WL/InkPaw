const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['pet-rewards.js','editions.js','wear-slots.js','life.js'].map(file=>fs.readFileSync(path.join(__dirname, '../companion/web',file), 'utf8')).join('\n');
function boot(clock = Date) {
  const calls = [], events = {}, timers = new Map(), K = {};
  const window = { addEventListener: (name, fn) => { events[name] = fn; },
    webkit: { messageHandlers: { cat: { postMessage: data => calls.push(JSON.parse(JSON.stringify(data))) } } } };
  vm.runInNewContext(source, { K, window, Date: clock, setTimeout: fn => { timers.set(fn, fn); return fn; },
    clearTimeout: fn => timers.delete(fn) });
  return { life: K.life, calls, close: () => events.pagehide() };
}

// The shop choice wins inside its slot. Audio and face gestures affect only
// the current rendering and never rewrite that choice.
const {wearSlots}=boot().life;
for(const [choice,festival,crown,sideClip,neck,torso] of [
  ['auto','xmas','xmas',null,'collar',null],
  ['none','xmas',null,null,'collar',null],
  ['apron','cny',null,null,'cny','apron'],
  ['sailor','xmas','xmas',null,'collar','sailor'],
  ['sailor','cny',null,null,'cny','sailor'],
  ['sweater','xmas','xmas',null,'collar','sweater'],
  ['sweater','cny',null,null,'cny','sweater'],
  ['office+sweater','cny',null,null,'office','sweater'],
  ['sakura+raincoat','xmas','xmas','sakura',null,'raincoat'],
  ['topOffice+sweater+lantern','cny','top','lantern','office','sweater'],
  ['raincoat','cny',null,null,null,'raincoat'],
  ['raincoat','xmas','xmas',null,null,'raincoat'],
  ['sakura','xmas','xmas','sakura','collar',null],
  ['lantern','cny',null,'lantern','cny',null],
  ['postal','cny',null,null,'cny','postal'],
  ['sprout','birthday','sprout',null,'collar',null],
  ['topOffice','halloween','top',null,'office',null],
  ['office','cny',null,null,'office',null],
  ['plaid','cny',null,null,'plaid',null],
  ['cny','xmas','xmas',null,'cny',null]
]){
  const expected={crown,sideClip,neck,torso:torso && {id:torso,tucksFur:torso!=='postal',hidesNeck:torso==='raincoat'},headphones:null,eyewear:null};
  const worn=(...args)=>JSON.parse(JSON.stringify(wearSlots(choice,festival,true,...args)));
  assert.deepEqual(worn(),expected);
  assert.deepEqual(worn('phonesRetro','readingGlasses'),
    {...expected,crown:null,sideClip:null,headphones:'phonesRetro',eyewear:'readingGlasses'});
  assert.deepEqual(worn(),expected);
}
assert.equal(wearSlots('auto',null,false).neck,null);

const press=boot(), colours=['清','欢','锦','福'];
press.life.load({v:1,days:{},wardrobe:{collectedGlyphs:colours,deskGlyphs:['茶','清','清','欢','锦','福']}});
function types(action){
  return [...press.life.shop(action).deskGlyphs].join('');
}
for(const bad of ['types:茶','types:清清','types:初:1','types:清欢锦福','types:__proto__'])
  assert.equal(types(bad),'清欢锦');
assert.equal(types('types:欢锦'),'欢锦');
const selectedTypes=press.calls.at(-1).memory;
assert.equal(types('types:'),'');
press.life.merge(selectedTypes);
assert.equal(types(),'','an older backup did not undo a clear');
const restoredTypes=boot();
restoredTypes.life.load(selectedTypes);
assert.equal(restoredTypes.life.shop().deskGlyphs.join(''),'欢锦');
restoredTypes.life.setPersist(false);
assert.equal(restoredTypes.life.shop('types:福'),null);
assert.equal(restoredTypes.life.mem.wardrobe.deskGlyphs.join(''),'欢锦');

const series=boot();
series.life.load({v:1,days:{},wardrobe:{totalKeys:35*300}});
assert(series.life.shop().editions.every(item=>item.cost===36));
assert.equal(series.life.shop('buy:moon').outcome,undefined);
assert.equal(series.life.shop().balance,35);
series.life.add('keys',300);
assert.equal(series.life.shop().editions.length,8);
assert.equal(series.life.resolveHeadphones('moon'),'phonesRetro');
assert.equal(series.life.resolveWardrobe('moon'),'auto');
assert.equal(series.life.shop('place:moon').decor,'');
assert.equal(series.life.shop('buy:moon').balance,0);
assert.equal(series.life.shop('buy:lantern').outcome,undefined);
assert.equal(series.life.shop('place:moon').decor,'moon');
const savedSeries=series.calls.at(-1).memory;
const restoreSeries=boot();
restoreSeries.life.load(savedSeries);
restoreSeries.life.merge(savedSeries);
assert.equal(restoreSeries.life.shop().balance,0);
assert.equal(restoreSeries.life.shop().decor,'moon');
assert.equal(restoreSeries.life.resolveHeadphones('moon'),'moon');
assert.equal(restoreSeries.life.resolveWardrobe('moon'),'moon');
assert.deepEqual([...restoreSeries.life.mem.wardrobe.owned],['moon']);
const underfunded=boot();
underfunded.life.load({v:1,days:{},wardrobe:{totalKeys:35*300,owned:['moon'],decor:'moon'}});
assert.equal(underfunded.life.shop().balance,35);
assert.equal(underfunded.life.shop().decor,'');
assert.equal(underfunded.life.resolveWardrobe('moon'),'auto');
const first = boot(), day = first.life.dayKey();
assert.equal(first.life.shop('buy:sprout').ready, false);
first.life.add('keys', 2);
first.life.load({ v: 1, days: { [day]: { keys: 297, typed: 'discard' } } });
assert.equal(first.life.shop().progress, 299);
assert.equal(first.life.shop('buy:sprout').balance, 0);
assert.equal(first.life.resolveWardrobe('sprout'), 'auto');
first.life.add('keys');
assert.equal(first.calls.at(-1).memory.wardrobe.totalKeys, 300);
assert.equal(first.life.shop('buy:sprout').balance, 1);
first.life.add('keys',1200);
assert.equal(first.life.shop('buy:sprout').balance, 0);
const bought = first.calls.at(-1).memory;
assert.deepEqual(bought.wardrobe.owned, ['sprout']);
assert(!JSON.stringify(bought).includes('typed'));
const saves = first.calls.length;
assert.equal(first.life.shop('buy:sprout').balance, 0);
assert.equal(first.calls.length, saves);
assert.equal(first.life.resolveWardrobe('sprout'), 'sprout');
assert.equal(first.life.resolveWardrobe('pudding', ['pudding']), 'auto');
assert(first.life.shop().items.filter(o => !o.cost).every(o => o.owned));

const next = boot();
next.life.load(bought);
next.life.add('keys', 10198);
assert.equal(next.life.shop('buy:pudding').balance, 23);
assert.equal(next.life.shop('buy:saturn').balance, 23);
next.life.add('keys', 2);
assert.equal(next.life.shop('buy:saturn').balance, 0);
next.life.add('keys', 17);
next.close();
const restarted = boot();
restarted.life.load(next.calls.at(-1).memory);
assert.equal(restarted.life.shop().progress, 17);
assert.equal(restarted.life.shop().balance, 0);
assert.deepEqual([...restarted.life.mem.wardrobe.owned], ['sprout', 'pudding', 'saturn']);
assert.equal(restarted.life.resolveWardrobe('missing'), 'auto');

const forged = boot();
forged.life.load({ days: {}, wardrobe: { totalKeys: 0, owned: ['saturn', 'unknown'] } });
assert.equal(forged.life.resolveWardrobe('saturn'), 'auto');

const secondary = boot();
secondary.life.setPersist(false);
secondary.life.load(bought);
secondary.life.add('keys', 300);
for (const field of ['breaks', 'focus', 'blinks']) secondary.life.add(field);
assert.equal(secondary.life.mem.wardrobe.activityTiles, 0);
assert.equal(secondary.life.shop('buy:pudding'), null);
assert.equal(secondary.life.mem.wardrobe.totalKeys, 1500);
assert.equal(secondary.life.resolveWardrobe('sprout', ['sprout']), 'sprout');
assert.equal(secondary.life.resolveWardrobe('saturn', ['sprout']), 'auto');
assert.equal(secondary.calls.length, 0);

const history = boot(), days = {};
for (let offset = 50; offset > 0; offset--) {
  const date = new Date();
  date.setDate(date.getDate() - offset);
  days[history.life.dayKey(date)] = { keys: 13 };
}
const legacy = { v: 1, days };
history.life.load(legacy);
assert.equal(Object.keys(history.life.mem.days).length, 35);
assert.equal(history.life.mem.wardrobe.totalKeys, 650);
history.life.add('keys', 13);
history.life.merge(legacy);
history.life.merge(legacy);
assert.equal(history.life.mem.wardrobe.totalKeys, 663);
const backup = { v: 1, days: { [day]: { keys: 31 } }, wardrobe: { totalKeys: 31, owned: [] } };
history.life.merge(backup);
history.life.merge(backup);
assert.equal(history.life.mem.wardrobe.totalKeys, 681);

let clockTime = new Date(2026, 0, 10, 12).getTime();
class DayClock extends Date {
  constructor(...args) { super(...(args.length ? args : [clockTime])); }
  static now() { return clockTime; }
}
const daily = boot(DayClock), firstDay = daily.life.dayKey();
const oldActivities = { v: 1, days: { [firstDay]: { breaks: 8, focus: 3, blinks: 4 } } };
daily.life.load(oldActivities);
daily.life.merge(oldActivities);
assert.equal(daily.life.shop().balance, 0);
daily.life.add('breaks');
daily.life.add('breaks');
assert.equal(daily.life.shop().balance, 1);
daily.life.add('focus');
daily.life.add('keys',2100);
assert.equal(daily.life.shop('buy:pudding').balance, 0);
const partial = daily.calls.at(-1).memory;
const other = boot(DayClock);
other.life.load(oldActivities);
other.life.add('blinks');
other.life.add('blinks');
assert.equal(other.life.shop().balance, 1);
daily.life.merge(other.calls.at(-1).memory);
daily.life.merge(other.calls.at(-1).memory);
assert.equal(daily.life.shop().balance, 1);
assert(Object.values(daily.life.shop().activities).every(r => r.done));
const combined = daily.calls.at(-1).memory;
const resumed = boot(DayClock);
resumed.life.add('focus'); // Event arrives before the saved wallet.
resumed.life.load(combined);
resumed.life.merge(partial);
resumed.life.merge(oldActivities);
assert.equal(resumed.life.shop().balance, 1);
assert.equal(resumed.life.resolveWardrobe('pudding'), 'pudding');

for (let offset = 1; offset <= 40; offset++) {
  clockTime = new Date(2026, 0, 10 + offset, 12).getTime();
  assert(Object.values(resumed.life.shop().activities).every(r => !r.done));
  for (const field of ['breaks', 'blinks', 'focus', 'focus']) resumed.life.add(field);
  assert.equal(resumed.life.shop().balance, 1 + 4 * offset);
}
assert.equal(Object.keys(resumed.life.mem.days).length, 35);
assert(!resumed.life.mem.days[firstDay]);
assert(Object.values(resumed.life.mem.days).every(d=>d.glyphs.length===4));
assert(combined.wardrobe.collectedGlyphs.every(ch=>resumed.life.mem.wardrobe.collectedGlyphs.includes(ch)));
resumed.life.merge(combined);
resumed.life.merge(combined);
assert.equal(resumed.life.shop().balance, 161);
const afterTrim = boot(DayClock);
afterTrim.life.load(resumed.calls.at(-1).memory);
assert.equal(afterTrim.life.shop().balance, 161);
assert.equal(afterTrim.life.resolveWardrobe('pudding'), 'pudding');
console.log('衣柜计数、每日三项奖励、跨日、所有权、重复兑换、双猫、旧记录迁移、备份合并、重启恢复通过');
