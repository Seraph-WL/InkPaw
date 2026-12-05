const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../companion/web/life.js'), 'utf8');
function boot(clock = Date) {
  const calls = [], events = {}, timers = new Map(), K = {};
  const window = { addEventListener: (name, fn) => { events[name] = fn; },
    webkit: { messageHandlers: { cat: { postMessage: data => calls.push(JSON.parse(JSON.stringify(data))) } } } };
  vm.runInNewContext(source, { K, window, Date: clock, setTimeout: fn => { timers.set(fn, fn); return fn; },
    clearTimeout: fn => timers.delete(fn) });
  return { life: K.life, calls, close: () => events.pagehide() };
}

const first = boot(), day = first.life.dayKey();
assert.equal(first.life.shop('buy:sprout').ready, false);
first.life.add('keys', 2);
first.life.load({ v: 1, days: { [day]: { keys: 297, typed: 'discard' } } });
assert.equal(first.life.shop().progress, 299);
assert.equal(first.life.shop('buy:sprout').balance, 0);
assert.equal(first.life.resolveWardrobe('sprout'), 'auto');
first.life.add('keys');
assert.equal(first.calls.at(-1).memory.wardrobe.totalKeys, 300);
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
next.life.add('keys', 2398);
assert.equal(next.life.shop('buy:pudding').balance, 4);
assert.equal(next.life.shop('buy:saturn').balance, 4);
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
assert.equal(secondary.life.mem.wardrobe.activityFish, 0);
assert.equal(secondary.life.shop('buy:pudding'), null);
assert.equal(secondary.life.mem.wardrobe.totalKeys, 300);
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
resumed.life.merge(combined);
resumed.life.merge(combined);
assert.equal(resumed.life.shop().balance, 161);
const afterTrim = boot(DayClock);
afterTrim.life.load(resumed.calls.at(-1).memory);
assert.equal(afterTrim.life.shop().balance, 161);
assert.equal(afterTrim.life.resolveWardrobe('pudding'), 'pudding');
console.log('衣柜计数、每日三项奖励、跨日、所有权、重复兑换、双猫、旧记录迁移、备份合并、重启恢复通过');
