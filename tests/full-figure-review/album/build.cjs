// Offline art review. Only copies in build/ receive the observer camera and
// playback controls. The packaged desktop scene loads one model at a time.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const release=require('./watch-release.cjs');
const {chromium}=require('../../chromium-file-scene.cjs');
const root=path.resolve(__dirname,'../../..');
const web=process.env.INKPAW_TEST_WEB||path.join(root,'companion/web');
const {values}=parseArgs({options:{out:{type:'string'}}});
const out=path.resolve(values.out||path.join(root,'build/cast-review'));
const read=(dir,name)=>fs.readFileSync(path.join(dir,name),'utf8');
const groups=[
  ['休息与进食','resting sleeping sidelying wake board stretch drink snack'],
  ['敲键与用鼠标','typing space drag curious friendtyping nudge save clipboard oops smash'],
  ['神态与动作','sitting turnaround inkpawListen inkpawLift inkpawLook inkpawTail ear tail look tilt yawn groom slowBlink squint'],
  ['陪伴与互动','pet knead swat play push music bubble annoy nag']
];
const order='inkpaw black white orange tuxedo grey calico golden shaded silver lihua linuBrown linuGold ragdoll maine siamese devon spaniel deepseekChan'.split(' ');
const actions=groups.flatMap(([,keys])=>keys.split(' '));

// The review page and the written motion notes should point to the same
// observations. Keep text and links as data. No third-party embeds or fetches.
function motionNotes(role){
  const source='docs/'+role+'-motion.md';
  const doc=read(root,source);
  const links=new Map(Array.from(doc.matchAll(/^\[(\w+)\]: (https:\/\/\S+)$/gm),m=>[m[1],m[2]]));
  const notes={};
  for(const row of doc.split('\n').filter(line=>/^\| \d+ /.test(line))){
    const [,label,reference,detail]=row.split('|');
    const id=label.match(/\x60(\w+)\x60/)[1];
    const sources=Array.from(reference.matchAll(/\[([^\]]+)\]\[(\w+)\]/g),([,text,key])=>{
      const href=links.get(key);
      assert(href,'Missing link for '+id+' / '+key);
      return {text,href};
    });
    // Fin gestures and human acting may have a design cue in place of an
    // animal reference. Never fall back to the cat sources for other rigs.
    assert(!notes[id] && detail.trim() && reference.trim() && (role==='blue-fish' || sources.length),
      'Missing or duplicate note for '+id+' in '+source);
    notes[id]={detail:detail.trim(),sources};
  }
  assert.deepEqual(Object.keys(notes).sort(),actions.slice().sort(),'Update '+source+' for new actions');
  return notes;
}

// Ask the actual pickers for the names. Use an isolated browser context with
// no native host, personal data or purchases. No product scripts are parsed.
async function catalog(page){
  await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
  const labels={};
  for(const coat of ['inkpaw','spaniel','deepseekChan']){
    labels[coat]=await page.evaluate(coat=>{
      applyPrefs({coat,language:'zh',musicEnabled:true});
      const available=Array.from(document.querySelector('#preview-motion').options).filter(o=>!o.hidden);
      return Object.fromEntries(available.map(o=>[['chew','krill'].includes(o.value)?'snack':o.value,o.label]));
    },coat);
    assert.deepEqual(Object.keys(labels[coat]).sort(),actions.slice().sort(),coat+' action list changed');
  }
  await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
  const {names,wardrobe,phones,cups}=await page.evaluate(()=>{
    cat.freeze();
    K.life.setPersist(true);
    const shop=K.life.shop();
    K.life.setPersist(false);
    const wardrobe={none:'原装'},phones={};
    for(const item of shop.items)if(!['auto','none'].includes(item.id))wardrobe[item.id]=item.name;
    for(const item of shop.headphones)phones[item.id]=item.name;
    for(const [id,item] of Object.entries(Editions.designs)){
      wardrobe[id]=item.pin;
      phones[id]=item.phones;
    }
    return {names:CatProfiles.names,wardrobe,phones,cups:DeskObjects.cups};
  });
  assert.deepEqual(Object.keys(names).sort(),order.slice().sort(),'Character list changed');
  const notes={inkpaw:motionNotes('cat'),spaniel:motionNotes('spaniel'),deepseekChan:motionNotes('blue-fish')};
  return {names:Object.fromEntries(order.map(id=>[id,names[id]])),labels,wardrobe,phones,cups,notes};
}

// Instrument the same clock the settings preview uses. Each edit must match
// exactly once, otherwise a future change could silently produce stale poses.
function once(source,marker,body){
  assert.equal(source.split(marker).length,2,'Missing or duplicate preview hook '+marker);
  return source.replace(marker,()=>body);
}
function instrument(file){
  let s=read(web,file);
  if(file==='core.js')s=once(s,"query.has('desk-preview')","true");
  if(file==='preview-pane.js'){
    s=once(s,"new URLSearchParams(location.search).has('desk-preview')","true");
    s=once(s,'  const channel = ',read(__dirname,'observer.js')+'\n'+read(__dirname,'camera.js')+'\n  const channel = ');
    s=once(s,'      function schedule() {',read(__dirname,'trial.js')+'\n      function schedule() {');
    s=once(s,'        const starting =',
      '        if(!reviewRate && !reviewStep)return;\n        const starting =');
    s=once(s,'const duration = Math.min(elapsedFrame,',
      'const duration = !reviewRate && reviewStep ? (reviewStep--,1/24) : Math.min(elapsedFrame*reviewRate,');
    s=once(s,'        hooks.render();','        drawReview();');
    const idle='          scriptedPose=previousRigAction=false;\n          sequence.length=0;';
    s=once(s,idle,"          if(scriptedPose || sequence.length)parent.postMessage({ended:reviewPlayback},'*');\n"+idle);
  }
  return '<script>'+s.replace(/<\/script/gi,'<\\/script')+'\n</script>';
}
// A standalone album can have no plates at all. Only advertise the actual
// PNGs beside it, including partial batches of four-camera action studies.
function writePlates({names,cups},watch){
  const groups=[
    ['原画与模型',[['before-after','修改前后'],['faces','16 只猫 · 同眼距'],['aligned','全员 · 半脸拼合'],
      ['longhair','长毛猫的头颈'],['stance','静坐时的胸、胯和前爪'],['desktop-dark','深色桌面前后对照'],
      ['turnaround','转身时的腰背与尾巴'],['species','猫、狗和大肥鱼']]],
    ['全身对照',[]],['七角度转面',[]],['趴下与睡姿',[]],
    ['穿戴与按键',[['wear-1','试穿 01–10'],['wear-2','试穿 11–19'],['paws','趾线和指尖落键']]],
    ['大肥鱼喝水',[['Blue-Drink','取杯与放回 · 修改前后'],['cup-variants','十五款桌杯']]],
    ['神态与动作',[
      ['expression-'+release.build,'墨爪、布偶和缅因的眼神与胡须'],
      ['rise-'+release.build,'起身和主动轻敲'],
      ['greeting-'+release.build,'可卡的长耳与目光'],
      ['hands-'+release.build,'大肥鱼的手势']
    ]],
    ['趴睡与尾尖',[
      ['coat-'+release.build,'墨爪枕爪与触键'],
      ['profile-'+release.build,'可卡犬与布偶猫伏下的背线'],
      ['brush-'+release.build,'金渐层、缅因猫与布偶猫的尾巴']
    ]],
    ['墨爪实测',[
      ['blender-'+release.build,'Blender 六视角与原画轮廓'],
      ['mac-'+release.build,'Mac 窗口的键鼠与睡醒动作']
    ]],
    ['动作近景',order.map((id,i)=>['motion-'+id,String(i+1).padStart(2,'0')+'　'+names[id]])]
  ];
  for(let i=0;i<4;i++){
    const ids=order.slice(5*i,5*i+5);
    const range=names[ids[0]]+'至'+names[ids.at(-1)];
    groups[1][1].push(['cast-'+(i+1),range]);
    groups[2][1].push(['views-'+(i+1),range]);
    groups[3][1].push(['rest-'+(i+1),range]);
  }
  const pages=groups.flatMap(([group,rows])=>rows.filter(([key])=>fs.existsSync(path.join(out,key+'.png')))
    .map(([key,title])=>({key,title,group})));
  if(!pages.length)return false;
  // Never offer frame links from a previous set of recordings or from a
  // portable copy containing just the pictures.
  const metadata=file=>fs.existsSync(path.join(out,file))?JSON.parse(read(out,file)):{};
  const drink=metadata('cup-scenes.json');
  const matches=(file,hash)=>hash && fs.existsSync(path.join(out,file)) &&
    createHash('sha256').update(fs.readFileSync(path.join(out,file))).digest('hex')===hash;
  const movie=matches('InkPaw-Blue-Set-Down.mp4',drink.movie);
  // A real-time WebKit run is optional. Bind it to this set of cup shots
  // so a later rebuild can't pick up a stale recording from the directory.
  const native=metadata('cup-webkit.json');
  const live=matches('cup-scenes.json',native.scenes) && matches('InkPaw-Blue-WebKit.mp4',native.movie);
  const captions=metadata('renders/captions.json');
  const compare=path.join(out,'compare.html');
  if(fs.existsSync(compare)){
    const cast=fs.readFileSync(compare,'utf8').match(/<script[^>]*id="cast"[^>]*>(.*?)<\/script>/s);
    const pets=new Map((cast?JSON.parse(cast[1]).pets:[]).map(p=>[p.id,p]));
    for(const row of pages){
      const sheet=captions[row.key];
      if(!sheet||!matches(row.key+'.png',sheet.png))continue;
      const links=sheet.links.filter(({target,label})=>{
        const [id,key]=target.split('/'),pet=pets.get(id);
        return pet?.name===label&&(key==='aligned'||Object.hasOwn(pet.frames,key));
      });
      if(links.length)row.captions=links;
    }
  }
  for(const row of pages){
    const strip=drink[row.key];
    if(!strip||!matches(row.key+'.png',strip.png))continue;
    if(movie)row.drinkMovie=true;
    if(live)row.drinkLive=true;
    const links=strip.links.filter(({target,label})=>Object.hasOwn(cups,target)&&cups[target]===label);
    if(links.length)row.cups=links;
  }
  for(const reel of [release.acting,release.posture]){
    const posture=reel+'.html';
    if(!fs.existsSync(path.join(out,posture)))continue;
    const raw=read(out,posture).match(/<script[^>]*id="bank"[^>]*>(.*?)<\/script>/s);
    const bank=raw&&JSON.parse(raw[1]);
    if(bank?.stills&&matches(reel+'.mp4',bank.hash)){
      for(const row of pages){
        const sheet=bank.stills[row.key];
        if(sheet&&matches(row.key+'.png',sheet.png))row.posture={file:posture,links:sheet.links};
      }
    }
  }
  if(watch){
    const frames=metadata('motion-frames.json'),films=metadata(release.cache);
    const bank=JSON.parse(watch.match(/<script[^>]*id="bank"[^>]*>(.*?)<\/script>/s)[1]);
    for(const pet of bank.pets){
      const row=pages.find(p=>p.key==='motion-'+pet.id),map=frames[pet.id];
      if(!row||!map||films[pet.id]?.hash!==map.movie||!fs.existsSync(path.join(out,pet.movie)))continue;
      const png=fs.readFileSync(path.join(out,row.key+'.png'));
      if(createHash('sha256').update(png).digest('hex')===map.png)row.links=map.links;
    }
  }
  const data=JSON.stringify(pages).replaceAll('<','\\u003c');
  fs.writeFileSync(path.join(out,'plates.html'),once(read(__dirname,'plates.html'),'__PLATES__',data));
  return true;
}

function assemble(bank){
  const originals=path.join(root,'companion/web/pet-art');
  const art=(kind,file)=>fs.readFileSync(path.join(kind==='ref'?originals:path.join(web,'pet-art'),file)).toString('base64');
  const scene=once(read(web,'index.html'),"connect-src 'self'","connect-src data: 'self'")
    .replace(/<script src="([a-zA-Z0-9._/-]+)"><\/script>/g,(_,file)=>instrument(file));
  assert(!scene.includes('<script src='),'Scene still contains external scripts');
  const assets=[];
  for(const id of order){
    const model=id==='inkpaw'?'inkpaw-full.glb':'figures/'+id+'.glb';
    for(const [kind,file] of [['ref',id+'.png'],['model',model]]){
      assets.push('<script type="application/octet-stream" id="'+kind+'-'+id+'">'+art(kind,file)+'</script>');
    }
  }
  // Earlier studies may coexist with a new cast. Link the new multi-view
  // player only once it has published a recording of this revision.
  const films=path.join(out,'watch.html');
  const replay=fs.existsSync(films)?read(out,'watch.html'):'';
  const watch=replay.includes(release.marker)?replay:null;
  const reviews=[['compare.html','原画与模型']];
  if(writePlates(bank,watch))reviews.unshift(['plates.html','对照图册']);
  if(fs.existsSync(path.join(out,'motion-comparison.mp4')))
    reviews.push([fs.existsSync(path.join(out,'motion-comparison.html'))?'motion-comparison.html':'motion-comparison.mp4','新旧动作对照']);
  if(fs.existsSync(path.join(out,release.acting+'.mp4')))
    reviews.push([release.acting+'.html','神态与动作特写']);
  if(watch)reviews.push(['watch.html','四视角回放']);
  const links=reviews.filter(([file])=>fs.existsSync(path.join(out,file)))
    .map(([file,text])=>'<a class="film" href="'+file+'" target="_blank" rel="noopener">'+text+'</a>');
  const postureFilm=['html','mp4'].every(ext=>fs.existsSync(path.join(out,release.posture+'.'+ext)))
    ? '<a class="film" href="'+release.posture+'.html" target="_blank" rel="noopener">趴睡与尾尖对照 ↗</a>' : '';
  const tailPage=fs.existsSync(path.join(out,'tail-transitions.html'))?'tail-transitions.html':'tail-transitions.mp4';
  const tailFilm=fs.existsSync(path.join(out,'tail-transitions.mp4'))
    ? '<a class="film" href="'+tailPage+'" target="_blank" rel="noopener">猫咪摆尾慢放 ↗</a>' : '';
  const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
  let html=read(__dirname,'template.html');
  for(const [marker,value] of Object.entries({
    __COUNTS__:order.length+' 个角色　·　'+actions.length+' 个动作',
    __FILMS__:links.join(''),__TAIL_FILM__:tailFilm,__POSTURE_FILM__:postureFilm,__GROUPS__:json(groups),__BANK__:json(bank),
    __SCENE__:Buffer.from(scene).toString('base64'),__ASSETS__:assets.join('\n')
  }))html=once(html,marker,value);
  return html;
}
async function build(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({locale:'zh-CN'});
    const catalogData=await catalog(page);
    const file=path.join(out,'index.html');
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(file,assemble(catalogData));
    console.log(file,order.length+' characters',actions.length+' actions');
  }finally{await browser.close()}
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
