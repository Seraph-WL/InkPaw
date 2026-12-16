// Node 20+. Run from a checkout so the website always ships the same rig as the app.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {read} = require('./validate-plaza.cjs');
const root = path.join(__dirname,'..');
const out = path.join(root,'build/site');
const web = 'companion/web';
const readText = name => fs.readFileSync(path.join(root,name),'utf8');
const works = read(path.join(root,'plaza/index.json'));
const html = readText('site/index.html');
const scene = readText(web+'/index.html');
function copy(source, dest=source) {
  fs.cpSync(path.join(root,source), path.join(out,dest), {recursive:true});
}
fs.rmSync(out, {recursive:true,force:true});
copy('site','.');
copy('plaza/index.json');
copy('LICENSE');
copy('companion/NOTICE.txt');
copy(web+'/THREE_LICENSE');
const images = new Set(works.map(item=>item.image));
for (const [,file] of html.matchAll(/src="portraits\/([a-z0-9-]+\.png)"/g)) images.add(file);
for (const file of images) copy(web+'/portraits/'+file, 'portraits/'+file);
// No desktop preferences, native bridge pages, other pets' textures or recorder UI.
for (const [,script] of scene.matchAll(/<script src="([\w./-]+\.js)"/g)) copy(web+'/'+script);
copy(web+'/pet-art/inkpaw-full.glb');
fs.writeFileSync(path.join(out,web,'index.html'),scene.replace('<html ', '<html data-site-preview '));
fs.writeFileSync(path.join(out,'.nojekyll'),'');
console.log(out);
