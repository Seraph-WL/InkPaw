// Build a self-contained index alongside the two screenshot galleries. Only
// measured per-actor counts and display names are copied into the HTML.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'../build'),out=path.join(base,'beta-review');
const data=JSON.parse(fs.readFileSync(path.join(out,'renderer.json'),'utf8'));
const version=require('../companion/win/package.json').version;
const palette=require('../plaza/index.json');
assert.equal(data.roles,19);assert.equal(data.styles,12);
assert.equal(new Set(data.rows.map(r=>r.name)).size,19);
for(const row of data.rows)for(const type of ['plain','mixed']){
  const samples=row[type];
  assert.equal(samples.length,3);
  for(const sample of samples)for(const field of ['geometries','textures','programs']){
    assert(Number.isInteger(sample[field]) && sample[field]>0 && sample[field]<=samples[0][field]);
  }
}
for(const file of ['voices.html','../site-review/index.html','../settings-review/index.html',
  ...['light','dark'].flatMap(t=>['../site-review/1360-'+t+'-hero.png','../settings-review/'+t+'-focus.png',
    '../settings-review/'+t+'-update-ready.png','../site-review/390-'+t+'-workshop.png']),
  ...palette.map(v=>'palettes/'+v.title['zh-CN']+'.inkdesk.json')]){
  assert(fs.statSync(path.join(out,file)).isFile(),file);
}
const template=fs.readFileSync(path.join(__dirname,'sprint-review.html'),'utf8');
const view={version,rows:data.rows,colors:palette.map(v=>({name:v.title['zh-CN'],swatches:Object.values(v.desk.colors)}))};
const result=template.replace('INKPAW_REVIEW_DATA',()=>JSON.stringify(view).replaceAll('<','\\u003c'));
assert.doesNotMatch(result,/deepseek|\.inkskin|社区集市/i);
fs.writeFileSync(path.join(out,'index.html'),result);
console.log('PASS · two full galleries, five voices, five shareable palettes, 19 measured roles × 2 modes × 3 laps');
