const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const sources = ['key-counts.js','pet-rewards.js','editions.js','wear-slots.js','life.js'].map(f => fs.readFileSync(path.join(__dirname,'../companion/web',f),'utf8'));
function open(storage, initial) {
  const scope = {K:{}, window:{addEventListener(){}}, crypto:webcrypto,
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    setTimeout:()=>1,clearTimeout(){}};
  for (const source of sources) vm.runInNewContext(source,scope);
  const {life} = scope.K;
  life.load(initial);
  return life;
}
const aStore = new Map(), a = open(aStore);
const day = a.dayKey(), legacy = {v:1,days:{[day]:{keys:131}},wardrobe:{totalKeys:731}};
a.load(legacy);
const backup = l => JSON.parse(JSON.stringify(l.mem));
const b = open(new Map());
b.merge(backup(a));
a.add('keys',150); b.add('keys',120);
const bFile=backup(b);
a.merge(bFile); a.merge(bFile);
assert.equal(a.mem.days[day].keys,401);assert.equal(a.mem.wardrobe.totalKeys,1001);
const a2=open(aStore,backup(a));
a2.add('keys',17); b.add('keys',20);
b.merge(backup(a2));a2.merge(backup(b));a2.merge(legacy);
assert.equal(a2.mem.days[day].keys,438);assert.equal(b.mem.wardrobe.totalKeys,1038);
assert.equal(a2.mem.wardrobe.totalKeys,1038);
assert.equal(Object.keys(a2.mem.counts.total).length,3);
const c=open(new Map());c.merge(backup(a2));c.add('keys',2);a2.merge(backup(c));b.merge(backup(a2));
assert.equal(b.mem.wardrobe.totalKeys,1040);
console.log('三设备同日独立增量、旧档基数、重复导入及重启均通过。');
