// Node 20+ and Python 3.9+. Run from a checkout so the website always ships the same rig as the app.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {read} = require('./validate-plaza.cjs');
const root = path.join(__dirname,'..');
const destination = path.join(root,'build/site');
const mode=process.argv[2];
const published=mode==='--release-packages';
const local=published || mode==='--local-packages';
if ((mode && !local) || process.argv.length>3) throw Error('Usage: node tools/build-site.cjs [--local-packages | --release-packages]');
// Validate before replacing a working build. This command never sends copy to a model.
require('node:child_process').execFileSync('python3',['tools/i18n.py','check'],{cwd:root,stdio:'inherit'});
const web = 'companion/web';
const readText = name => fs.readFileSync(path.join(root,name),'utf8');
read(path.join(root,'plaza/index.json'));
let html = readText('site/index.html');
const scene = readText(web+'/index.html');
function copy(source, dest=source) {
  fs.cpSync(path.join(root,source), path.join(out,dest), {recursive:true});
}
fs.mkdirSync(path.dirname(destination),{recursive:true});
const staging = fs.mkdtempSync(path.join(root,'build/.site-'));
const out=path.join(staging,'site');
process.on('exit',()=>fs.rmSync(staging,{recursive:true,force:true}));
copy('site','.');
copy(web+'/inkdesk.js');
// Only release downloads and the local preview can be framed.
const release = require('../site/release.js');
const {mac,win}=release;
if (local) {
  // Production mirrors only the signed set. The local mode also allows development builds.
  const prefix = require('node:child_process').execFileSync('python3',['tools/package-name.py'],{cwd:root,encoding:'utf8'}).trim();
  const version = JSON.parse(readText('companion/win/package.json')).version;
  if (!/^\d+\.\d+\.\d+(?:-dev\.\d+)?$/.test(version)) throw Error('Unexpected local package version');
  const signed=path.join(root,'release','v'+version);
  if(published && version.includes('-')) throw Error('Cannot deploy a development release');
  const digest=file=>require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const verified=published ? fs.readFileSync(path.join(signed,'SHA256SUMS'),'utf8').split('\n') : [];
  const sums=[];
  fs.mkdirSync(path.join(out,'downloads'));
  for(const [pkg,field,filename] of [
    [mac,'url',`InkPaw-${version}.dmg`],
    [mac,'archive',`InkPaw-${version}-mac.zip`],
    [win,'url',`InkPaw-Setup-${version}-x64.exe`],
    [win,'portable',`InkPaw-Portable-${version}-x64.zip`]
  ]){
    const name=path.basename(pkg[field]);
    if(!/^InkPaw-(?:macOS\.(?:dmg|zip)|Windows-x64(?:-setup\.exe|\.zip))$/.test(name)) throw Error('Unexpected package name');
    const file=published ? path.join(signed,name) : path.join(root,prefix+name.slice('InkPaw'.length));
    const relative='downloads/'+filename;
    const target=path.join(out,relative);
    fs.copyFileSync(file,target);
    const hash=digest(target);
    if(published && !verified.includes(hash+'  '+name)) throw Error('Release digest mismatch: '+name);
    sums.push(hash+'  '+filename);
    pkg[field==='url'?'filename':'archiveName']=filename;
    html=html.replaceAll(pkg[field],relative);
    pkg[field]=relative;
  }
  html=html.replace('src="release.js"',`src="release.js?v=${version}"`);
  if (published) {
    const feeds=path.join(root,'release','site-v'+version);
    const hashes=fs.readFileSync(path.join(feeds,'SHA256SUMS'),'utf8').split('\n');
    const dir=path.join(out,'updates');
    fs.mkdirSync(dir);
    for (const name of ['appcast.xml','latest.json']) {
      const target=path.join(dir,name);
      fs.copyFileSync(path.join(feeds,name),target);
      if (!hashes.includes(digest(target)+'  '+name)) throw Error('Update metadata mismatch: '+name);
    }
    const base='https://inkpaw.wgpstudio.site/';
    const xml=fs.readFileSync(path.join(dir,'appcast.xml'),'utf8');
    const manifest=JSON.parse(fs.readFileSync(path.join(dir,'latest.json'),'utf8'));
    const windows=manifest.platforms['windows-x86_64'];
    if (!xml.includes('url="'+base+mac.archive+'"') ||
        !xml.includes('<sparkle:shortVersionString>'+version+'</sparkle:shortVersionString>') ||
        manifest.version!==version || windows.url!==base+win.url ||
        windows.signature!==fs.readFileSync(path.join(signed,'InkPaw-Windows-x64-setup.exe.sig'),'utf8').trim())
      throw Error('Updater URLs or versions inconsistent with site downloads');
  }
  release.version=version;
  mac.mirror=win.mirror=mac.command=win.command='';
  release.checksums='downloads/SHA256SUMS';
  fs.writeFileSync(path.join(out,release.checksums),sums.sort().join('\n')+'\n');
  fs.writeFileSync(path.join(out,'release.js'),'const RELEASE = '+JSON.stringify(release,null,2)+';\n');
}
const {checksums} = release;
function remoteOrigin(url) {
  if (!url || /^\/(?!\/)/.test(url) || (local && url.startsWith('downloads/'))) return '';
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:') throw Error('Use HTTPS for external release URLs');
  return endpoint.origin;
}
const frames = new Set([mac.url,mac.archive,mac.mirror,win.url,win.mirror,win.portable,checksums].map(remoteOrigin).filter(Boolean));
if (frames.has('https://github.com')) frames.add('https://release-assets.githubusercontent.com');
const policy = ["default-src 'self'", "frame-src 'self' "+[...frames].join(' ')];
fs.writeFileSync(path.join(out,'index.html'),html.replace("default-src 'self'",policy.join('; ')));
copy('plaza/index.json');
copy('LICENSE');
copy('companion/NOTICE.txt');
copy(web+'/THREE_LICENSE');
const images = new Set();
const vm = require('node:vm');
const kits=vm.runInNewContext(readText(web+'/editions.js')+'\n'+readText(web+'/desk-concepts.js')+';Object.keys(DeskConcepts.designs)');
for(const id of kits) images.add('desk-set-'+id+'.png');
for (const [,file] of html.matchAll(/src="portraits\/([a-z0-9-]+\.png)"/g)) images.add(file);
for (const file of images) copy(web+'/portraits/'+file, 'portraits/'+file);
// No desktop preferences, native bridge pages, other pets' textures or recorder UI.
for (const [,script] of scene.matchAll(/<script src="([\w./-]+\.js)"/g)) {
  // This display-only build has no saved profiles or non-InkPaw figure
  // downloads. Keep historical internal save IDs out of the public bundle.
  const file=web+'/'+script;
  fs.mkdirSync(path.dirname(path.join(out,file)),{recursive:true});
  fs.writeFileSync(path.join(out,file),readText(file).replaceAll('deepseekChan','blueFish'));
}
copy(web+'/pet-art/inkpaw-full.glb');
fs.writeFileSync(path.join(out,web,'index.html'),scene.replace('<html ', '<html data-site-preview '));
fs.writeFileSync(path.join(out,'.nojekyll'),'');
// Keep the serving directory intact until all validations and copies have succeeded.
const previous=path.join(staging,'previous');
if(fs.existsSync(destination))fs.renameSync(destination,previous);
try {fs.renameSync(out,destination);}
catch(error) {
  if(fs.existsSync(previous))fs.renameSync(previous,destination);
  throw error;
}
console.log(destination);
