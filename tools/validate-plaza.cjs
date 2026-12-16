'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const languages = ['zh-CN','zh-TW','en','ja','ko'];

function fields(object, keys) {
  assert(object && typeof object === 'object' && !Array.isArray(object));
  assert.deepEqual(Object.keys(object).sort(), [...keys].sort());
}
function validate(items) {
  assert(Array.isArray(items) && items.length > 0 && items.length <= 100);
  const codes = new Set();
  for (const item of items) {
    fields(item, ['kind','image','code','title','description']);
    assert(['skin','desk'].includes(item.kind));
    assert.match(item.code, /^IP-[A-Z0-9]{4,12}$/);
    assert(!codes.has(item.code),'Duplicate code');
    codes.add(item.code);
    assert.match(item.image, /^[a-z0-9-]{1,50}\.png$/);
    const file = path.join(__dirname,'../companion/web/portraits',item.image);
    const stat = fs.lstatSync(file);
    assert(stat.isFile() && stat.size <= 512*1024);
    const png = fs.readFileSync(file);
    assert(png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));
    assert.equal(png.toString('ascii',12,16),'IHDR');
    for (const offset of [16,20]) {
      const size = png.readUInt32BE(offset);
      assert(size > 0 && size <= 1024);
    }
    for (const [name,limit] of [['title',54],['description',100]]) {
      fields(item[name], languages);
      for (const value of Object.values(item[name])) {
        assert(typeof value === 'string' && value.trim() && value.length <= limit);
        assert(!/[<>\p{Cc}\p{Cf}]/u.test(value));
      }
    }
  }
  return items;
}
function read(file) {
  const stat = fs.lstatSync(file);
  assert(stat.isFile() && stat.size <= 256*1024);
  return validate(JSON.parse(fs.readFileSync(file,'utf8')));
}
if (require.main === module) console.log(read(process.argv[2] || 'plaza/index.json').length,'valid plaza entries');
module.exports = {validate,read};
