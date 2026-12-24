// Film both revisions with the preview's own clock, rig, shaders and input queue.
// node tests/full-figure-review/album/compare-motion.cjs --before /path/to/previous/web
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {Worker,isMainThread,workerData}=require('node:worker_threads');
const {execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {parseArgs}=require('node:util');
const root=path.resolve(__dirname,'../../..');
// The offline viewer reads these same two native rectangles. The divider
// always compares the very same decoded frame, even when scrubbing.
const size=756,panels={left:348,right:1120,top:190,size};
// Use the native desk framing or one of the fixed observers from watch-studio.
// Repeat a few gestures where the anatomy or the contact point changes.
const scenes=[
  ['inkpaw','sitting',0,'看折耳、下巴和白胸的轮廓，再看两只前爪的间距。'],
  ['ragdoll','groom',0,'留意舔爪后，擦过脸颊的是爪子的哪一面。'],
  ['spaniel','groom',0,'看前掌擦过眉眼，顺着脸颊放下。收爪时留意两侧长耳的摆幅。'],
  ['deepseekChan','groom',0,'看大肥鱼转腕，用手背轻蹭脸颊，随后放松手指。'],
  ['maine','turnaround',0,'沿着耳尖、腮毛和肩背，看转身时长毛的轮廓。'],
  ['inkpaw','resting',1,'看前肘弯下时胸口怎么落地，起身时重心怎么移回去。'],
  ['linuBrown','sleeping',2,'看下巴和前腕的接触，以及后腰落下时的弧度。'],
  ['shaded','sidelying',0,'看肩膀和后胯依次转侧，脸颊靠在前腕上。'],
  ['golden','wake',1,'留意睁眼、抬头、撑起胸口的先后顺序。'],
  ['silver','board',0,'看前腿怎样绕开键盘边缘，再看起身撤爪。'],
  ['devon','stretch',1,'从侧面看前腿伸展、背部弯曲和后腿蹬地。'],
  ['inkpaw','drink',1,'从离开键盘到低头舔水，留意前爪和碗沿的距离。'],
  ['deepseekChan','drink',0,'看双手怎样捧杯，杯口靠近嘴边后如何放回桌面。'],
  ['spaniel','snack',0,'看低头时耳朵垂落的位置和下巴咀嚼的节奏。'],
  ['inkpaw','space',2,'看尾巴从背后绕到空格键，尾尖碰键后再收回。'],
  ['maine','space',0,'在键盘旁跟着尾尖看，比较长尾转弯前后的蓬松感。'],
  ['deepseekChan','typing',0,'看两只手腕换位时的角度，以及手指落键的位置。'],
  ['tuxedo','drag',0,'留意搭在鼠标上的爪子和支撑身体的另一只前爪。'],
  ['lihua','curious',3,'看肩膀随鼠标移动时，腰背和尾根如何保持平衡。'],
  ['calico','friendtyping',0,'看前爪在键帽上方换位，抬起时留意腕部线条。'],
  ['grey','nudge',2,'两边都敲 D 键。看肩膀前移时，前爪怎样轻敲键帽。'],
  ['orange','save',0,'看点头时额头、下巴和胸口的重叠。'],
  ['linuGold','clipboard',0,'顺着两只前爪的落点，看左右换手的节奏。'],
  ['black','oops',0,'留意低头时眼神和嘴角在深色毛发上的变化。'],
  ['inkpaw','smash',1,'看发力前压低的肩背，以及松爪后身体的回弹。'],
  ['black','inkpawListen',0,'跟着耳尖看，留意暗面上的眼睛、鼻子和嘴线。'],
  ['white','inkpawLift',0,'看抬爪时的腕线和另一侧胸口的明暗。'],
  ['linuBrown','inkpawLook',0,'看抬头时腮毛、下巴和颈肩怎样相接。'],
  ['linuGold','inkpawTail',3,'从背面看尾根的位置和尾尖卷起时的弧度。'],
  ['devon','ear',0,'留意耳根和耳尖各自的摆幅。'],
  ['spaniel','tail',3,'看尾尖摆动时后躯的轮廓。'],
  ['siamese','look',0,'看蓝眼转动时，眼角如何贴合面罩。'],
  ['calico','tilt',0,'看歪头时两耳的高低和额头的花色。'],
  ['grey','yawn',0,'留意张口到合嘴时两颊的宽度和眼睑的变化。'],
  ['ragdoll','slowBlink',0,'看上眼线落下再抬起，留意虹膜高光。'],
  ['white','squint',0,'看眼尾和耳尖随表情的细小变化。'],
  ['spaniel','pet',0,'看抬头时眼神、嘴角和垂耳的轮廓。'],
  ['orange','knead',0,'看两只前爪交替落下时，胸口怎样左右移动。'],
  ['siamese','swat',1,'看前爪伸出、拍下和收回时肘部的轨迹。'],
  ['spaniel','play',0,'看爪子碰到网球的瞬间，再看视线怎样追着球走。'],
  ['tuxedo','push',0,'留意靠近杯子时前爪的高度，和推开后收爪的时机。'],
  ['ragdoll','music',0,'看耳罩和头部是否一起转动，再看毛领的轮廓。'],
  ['golden','bubble',0,'对照耳尖和气泡之间的距离。'],
  ['lihua','annoy',0,'看耳朵、眼神和尾巴怎样一起表达情绪。'],
  ['deepseekChan','nag',0,'看提醒结束后，双手和身体怎样回到休息姿势。']
];
const number=i=>String(i+1).padStart(2,'0');
const file=(folder,index)=>path.join(folder,index+'.png');

function matchChoices(action){
  // Loading different meshes consumes different random draws. Start both
  // actors on the same sequence at the cue, independent of the load order.
  window.addEventListener('message',({data})=>{
    if(data?.channel!=='inkpaw.desk-preview.v1' || data.kind!=='demo')return;
    let state=72719; // The nudge draws D instead of a tail tap on Space.
    Math.random=()=>(state=state*48271%2147483647)/2147483647;
  },true);
  if(action!=='nudge')return;
  const codes=['Space',...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',letter=>'Key'+letter)];
  const advance=window.advancePreview,pressed=window.comparisonTaps=new Set();
  window.advancePreview=(...args)=>{
    advance(...args);
    for(const code of codes)if(K.keyboard.resolve(code)?.down)pressed.add(code);
  };
}

async function capture({folder,source}){
  const web=path.join(folder,'web'),fixture=path.join(folder,'frame.html');
  fs.cpSync(source,web,{recursive:true,mode:fs.constants.COPYFILE_FICLONE});
  fs.writeFileSync(fixture,'<!doctype html><meta charset="utf-8"><iframe src="web/index.html?desk-preview" width="384" height="384"></iframe>');
  // The file-scene adapter resolves its GLB directory at import time. Each
  // worker has its own module cache and a private copy of that version.
  process.env.INKPAW_TEST_WEB=web;
  const {open,plan,fps,order,groups}=require('./watch-studio.cjs');
  assert.deepEqual(new Set(scenes.map(s=>s[0])),new Set(order));
  assert.deepEqual(new Set(scenes.map(s=>s[1])),new Set(Object.values(groups).join(' ').split(' ')));
  const actor=await open({web,fixture,size});
  try{
    const [page]=actor.browser.contexts()[0].pages();
    let frames=0;
    const shots=[];
    for(const [i,[id,action,camera,hint]]of scenes.entries()){
      const {shots:all}=plan(id,actor.labels[id]||actor.labels.inkpaw,false);
      const shot=all.find(s=>s.action===action);
      const render=await actor.load(id);
      const [frame]=page.mainFrame().childFrames();
      await frame.evaluate(matchChoices,action);
      shots.push({...shot,id,camera,hint,start:frames,name:actor.names[id],number:number(order.indexOf(id))});
      for(let from=0;from<shot.count;from+=5){
        const to=Math.min(shot.count,from+5);
        const images=await render(shot,from,to);
        assert.equal(images.length,to-from);
        for(const raw of images)fs.writeFileSync(file(folder,frames++),Buffer.from(raw,'base64'));
      }
      if(action==='nudge'){
        const keys=await frame.evaluate(()=>[...window.comparisonTaps]);
        assert.deepEqual(keys,['KeyD'],'The nudge must land on D in both captures');
      }
      console.log(path.basename(folder),number(i),actor.names[id],shot.label,frames);
    }
    fs.writeFileSync(path.join(folder,'timeline.json'),JSON.stringify({fps,shots,frames}));
  }finally{await actor.browser.close();}
}
async function record(folder,source){
  fs.mkdirSync(folder);
  const job=new Worker(__filename,{workerData:{folder,source}});
  const [code]=await once(job,'exit');
  assert.equal(code,0,'Recording failed');
  return JSON.parse(fs.readFileSync(path.join(folder,'timeline.json'),'utf8'));
}

// A chapter has one printed page. Only the reference illustration is fitted
// to a box. The two live camera rectangles are copied at native resolution.
async function card({shot,section,art}){
  const sheet=document.createElement('canvas');
  sheet.width=1920;sheet.height=1080;
  const g=sheet.getContext('2d',{alpha:false});
  const ink='#302735',muted='#76665e',rust='#a73e27',moss='#315e55',line='#dfd4c6';
  function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
  function print(text,x,y,sz,color,weight=560,align='left'){
    g.font=weight+' '+sz+'px "PingFang SC","Hiragino Sans GB",sans-serif';
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
    const width=g.measureText(text).width;
    if(align==='left'&&x+width>1880)throw Error('Caption too long '+text);
    g.fillText(text,x,y);
    return width;
  }
  rect(0,0,1920,1080,'#fcf9f2');
  print('墨爪',44,58,41,rust,720);
  print('INKPAW',142,60,26,rust,650);
  rect(278,39,2,39,line);
  print('动作对照',311,58,38,ink,660);
  print(['桌面视角','左侧视角','右侧视角','背面视角'][shot.camera],1648,59,29,muted,500,'right');
  rect(1680,41,2,35,line);
  print(section,1876,59,31,ink,610,'right');
  rect(44,108,1832,2,line);
  print('角色原画',182,150,30,muted,550,'center');
  print('修改前',726,150,32,muted,600,'center');
  print('修改后',1498,150,32,moss,660,'center');
  const img=new Image();
  img.src='data:image/png;base64,'+art;
  await img.decode();
  const scan=document.createElement('canvas'),w=scan.width=img.width,h=scan.height=img.height;
  const src=scan.getContext('2d');
  src.drawImage(img,0,0);
  const rgba=src.getImageData(0,0,w,h).data;
  let l=w,r=0,t=h,b=0;
  for(let i=0;i<w*h;i++)if(rgba[4*i+3]>=24){
    const x=i%w,y=Math.floor(i/w);
    l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);
  }
  if(l>=r||t>=b)throw Error('Empty original '+shot.id);
  const scale=Math.min(276/(r-l),438/(b-t)),aw=(r-l)*scale,ah=(b-t)*scale;
  g.imageSmoothingQuality='high';
  g.drawImage(img,l,t,r-l,b-t,182-aw/2,497-ah/2,aw,ah);
  print(shot.number,182,774,25,rust,650,'center');
  print(shot.name,182,822,35,ink,620,'center');
  rect(44,971,1832,2,line);
  const end=44+print(shot.label,44,1023,41,rust,680);
  rect(end+34,1006,2,36,line);
  print(shot.hint,end+70,1024,32,ink,490);
  return sheet.toDataURL().split(',')[1];
}
async function pages(folder,shots){
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({locale:'zh-CN'});
    await page.context().setOffline(true);
    const cards=path.join(folder,'cards');
    fs.mkdirSync(cards);
    for(const [i,shot]of shots.entries()){
      const art=fs.readFileSync(path.join(root,'companion/web/pet-art',shot.id+'.png'),'base64');
      const section=number(i)+' / '+shots.length;
      const png=await page.evaluate(card,{art,shot,section});
      const first=file(cards,shot.start);
      fs.writeFileSync(first,Buffer.from(png,'base64'));
      // Exact frame counts without concat-demuxer timebase rounding.
      for(let j=1;j<shot.count;j++)fs.linkSync(first,file(cards,shot.start+j));
    }
  }finally{await browser.close();}
}

function title(s){return s.name+' · '+s.label;}
function viewer({fps,shots,frames}){
  const groups={};
  for(const s of shots){
    const label=['sitting','groom','turnaround'].includes(s.action)?'正面与转身':
      Object.entries(require('./watch-studio.cjs').groups).find(([,keys])=>keys.split(' ').includes(s.action))[0];
    (groups[label]??=[]).push(s.id+'-'+s.action);
  }
  for(const label in groups)groups[label]=groups[label].join(' ');
  const pet={movie:'motion-comparison.mp4',frames,shots:shots.map((s,i)=>({
    ...s,action:s.id+'-'+s.action,chapter:number(i)
  }))};
  const data=JSON.stringify({fps,groups,pets:[pet],panels}).replaceAll('<','\\u003c');
  return require('./watch-release.cjs').template()
    .replace('墨爪 · 动作回放','墨爪 · 新旧动作对照').replace('__REVIEW__',()=>data);
}
function verify(output,{fps,frames,shots},chapterTitle=title){
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_chapters',
    '-show_entries','stream=width,height,nb_frames,avg_frame_rate:packet=pts_time,flags','-of','json',output],
    {maxBuffer:4*1024*1024}));
  const stream=data.streams[0];
  assert.equal(stream.width,1920);assert.equal(stream.height,1080);
  assert.equal(+stream.nb_frames,frames);assert.equal(stream.avg_frame_rate,fps+'/1');
  const packets=data.packets.sort((a,b)=>a.pts_time-b.pts_time);
  assert.equal(packets.length,frames);
  for(const [i,p]of packets.entries())assert(Math.abs(+p.pts_time*fps-i)<.001,'Frame '+i);
  assert.equal(data.chapters.length,shots.length);
  shots.forEach((s,i)=>{
    const chapter=data.chapters[i];
    assert.equal(chapter.tags.title,chapterTitle(s));
    assert(Math.abs(+chapter.start_time*fps-s.start)<.03,'Chapter start '+chapterTitle(s));
    assert(Math.abs(+chapter.end_time*fps-s.start-s.count)<.03,'Chapter end '+chapterTitle(s));
    assert(packets[s.start].flags.includes('K'),'Chapter keyframe '+chapterTitle(s));
  });
}
async function encode(temp,{fps,frames,shots},out){
  await pages(temp,shots);
  const meta=path.join(temp,'chapters.txt');
  fs.writeFileSync(meta,';FFMETADATA1\n'+shots.map(s=>
    '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+s.start+'\nEND='+(s.start+s.count)+'\ntitle='+title(s)+'\n').join(''));
  // Select the same quadrant from both scenes. No scale, per-pose crop,
  // optical flow or retiming is applied to either model.
  const axis=bit=>size+"*("+shots.filter(s=>s.camera&bit)
    .map(s=>'between(n,'+s.start+','+(s.start+s.count-1)+')').join('+')+")";
  const crop='crop='+size+':'+size+":x='"+axis(1)+"':y='"+axis(2)+"'";
  const filter='[0:v]'+crop+'[old];[1:v]'+crop+'[new];[2:v][old]overlay='+panels.left+':'+panels.top+':format=rgb[left];'+
    '[left][new]overlay='+panels.right+':'+panels.top+':format=rgb,format=yuv420p[film]';
  const output=path.join(temp,'motion-comparison.mp4');
  execFileSync('ffmpeg',['-v','error','-nostdin','-filter_complex_threads','3',
    ...['before','after','cards'].flatMap(k=>['-threads','2','-framerate',String(fps),'-i',path.join(temp,k,'%d.png')]),
    '-f','ffmetadata','-i',meta,'-filter_complex',filter,'-map','[film]','-map_chapters','3','-map_metadata','3',
    '-an','-c:v','libx264','-threads','4','-preset','faster','-crf','16','-g',String(fps),'-sc_threshold','0',
    '-force_key_frames',shots.map(s=>s.start/fps).join(','),'-movflags','+faststart',output],{stdio:'inherit'});
  verify(output,{fps,frames,shots});
  const page=path.join(temp,'motion-comparison.html');
  fs.writeFileSync(page,viewer({fps,frames,shots}));
  fs.renameSync(output,path.join(out,path.basename(output)));
  fs.renameSync(page,path.join(out,path.basename(page)));
  console.log(path.join(out,path.basename(output)),frames+' frames',shots.length+' chapters');
}
async function main(){
  const {values}=parseArgs({options:{before:{type:'string'},out:{type:'string'}}});
  assert(values.before,'Specify --before /path/to/previous/web');
  for(const exe of ['ffmpeg','ffprobe'])execFileSync(exe,['-version'],{stdio:'ignore'});
  const before=fs.realpathSync(values.before);
  const after=fs.realpathSync(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
  const out=path.resolve(values.out||path.join(root,'build/cast-review'));
  assert.notEqual(before,after,'Two distinct web directories are required');
  for(const src of [before,after]){
    assert(fs.existsSync(path.join(src,'settings.html')),'Missing settings page in '+src);
    assert(out!==src&&!out.startsWith(src+path.sep),'Keep review files outside the input directories');
  }
  fs.mkdirSync(out,{recursive:true});
  const temp=fs.mkdtempSync(path.join(out,'.comparison-'));
  try{
    const previous=await record(path.join(temp,'before'),before);
    const current=await record(path.join(temp,'after'),after);
    assert.deepEqual(previous,current,'The action timelines differ');
    await encode(temp,current,out);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
}

if(!isMainThread)capture(workerData).catch(e=>{console.error(e);process.exitCode=1;});
else if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={verify,viewer};
