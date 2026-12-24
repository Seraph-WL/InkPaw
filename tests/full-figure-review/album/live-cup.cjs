// Reproduce the 87-key cup check at normal speed in macOS WebKit.
// node tests/full-figure-review/album/live-cup.cjs after desk-cup.cjs
'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawn}=require('node:child_process'),{once}=require('node:events');
const {parseArgs}=require('node:util'),{createHash}=require('node:crypto');
const {values}=parseArgs({options:{out:{type:'string'}}});
const root=path.resolve(__dirname,'../../..');
const out=path.resolve(values.out||path.join(root,'build/cast-review'));
const web=path.resolve(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
const plist=path.resolve(web,'../../Info.plist');
const version=execFileSync('plutil',['-extract','InkPawDisplayVersion','raw',
  fs.existsSync(plist)?plist:path.join(root,'Info.plist')],{encoding:'utf8'}).trim();
const name='InkPaw-Blue-WebKit.mp4';
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const rows=[
  ['classic','银杏茶盏','桌面默认款'],['radio','海盐餐车杯','省电模式 · 杯垫留在桌上'],
  ['soda','蜜柚冰汽水','吸管杯 · 保持直立'],['rover','登月保温壶','喝水时收到 G 键']
];

// Run in WebKit. The canvas contains only the pet, never the desktop.
// The tap goes through the real hit test. Read positions after the draw.
async function observe(style){
  const low=style==='radio',mode=style==='rover'?'interrupt':'full';
  try {
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const check=(ok,reason)=>{if(!ok)throw Error(reason);};
    cat.options({coat:'deepseekChan',privacy:true,persist:false,festival:false,through:false,groupSize:1,
        powerSave:low,cup:true,wardrobe:'none',inputMode:'exact',role:'both',sleepAfter:9999,
        deskKit:{layout:'87',cupStyle:style},tune:{nightOn:false}});
    await K.cat.art.pending;
    await pause(960);
    const r=K.renderer,model=K.cat.art.mesh,draw=r.render;
    const {cup}=K,group=cup.group,old=cup.model,body=cup.hitMeshes[0],saucer=old.getObjectByName('Coaster');
    const region=()=>{
       const p=group.localToWorld(K.V(0,.14,0)).project(K.camera);
       return cat.hitTest((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2,true);
    };
    check(model && K.cat.art.id==='deepseekChan','model');
    check(old.name==='drink-'+style,'loaded '+old.name);
    check(region()==='cup','hit '+region());
    const mouth=model.getObjectByName('Mark.Mouth'),start=group.position.clone(),entries=[],still=[];
    let began=0,held=false,released=false,inside=false,contacts=0,pressed=false,keyed=false;
    let tap=null,keyTime=null,keyUp=null;
    const error=[];
    const attempt=()=>{
      const t=(performance.now()-began)*.001;
      check(group.visible && cup.model===old && old.visible && cup.hitMeshes[0]===body && cup.opacity===1,'cup visibility');
      check(model===K.cat.art.mesh && !K.scene.getObjectByName('Tumbler'),'changed');
      const point=group.getWorldPosition(K.V());
      let gap=100;
      if(cup.carried){
        check(!released,'re-grab');
        held=true;
        if(saucer)check(saucer.parent===K.scene && saucer.position.distanceTo(start)<.0001,'coaster');
        const rim=K.scene.getObjectByName('Rim');
        check(!!rim,'rim');
        gap=mouth.getWorldPosition(K.V()).distanceTo(rim.getWorldPosition(K.V()));
        if(!inside && gap<.030){inside=true;++contacts;}
        else if(inside && gap>.08)inside=false;
        if(mode==='interrupt' && !keyed && contacts===1 && gap<.029){
           keyed=true;setTimeout(()=>{keyTime=(performance.now()-began)*.001;cat.key('KeyG',true);
             setTimeout(()=>{keyUp=(performance.now()-began)*.001;cat.key('KeyG',false);},46)},195);
        }
      }else{
        if(held)released=true;
        check(group.parent===K.scene && point.distanceTo(start)<.0001,'return');
        if(saucer)check(saucer.parent===old,'coaster return');
      }
      if(K.keyboard.resolve('KeyG').down){
        check(!cup.carried,'early key');
        pressed=true;
      }
      entries.push([t,...point.toArray(),+cup.carried,gap,+K.keyboard.resolve('KeyG').down,contacts]);
      still.push(r.domElement.toDataURL('image/png').split(',')[1]);
    };
    r.render=function(...args){
       const frame=draw.apply(this,args);
       if(args[0]===K.scene && args[1]===K.camera && this.getRenderTarget()===null){
          try{attempt();}catch(e){error.push(String(e));}
       }
       return frame;
    };
    try{
      began=performance.now();await pause(900);
      tap=(performance.now()-began)*.001;cat.tap(region(),1);
      await pause(7960);
    }finally{r.render=draw;}
    window.liveFrames=still;
    return JSON.stringify({style,low,mode,dev:K.dev,width:r.domElement.width,height:r.domElement.height,
           frames:entries.length,entries,tap,keyTime,keyUp,still:still.length,contacts,held,released,pressed,keyed,region:region(),errors:error.concat(artErrors)});
  }catch(e){return JSON.stringify({error:String(e),stack:e.stack})}
}

function record(){
  const driver=path.join(base,'observe.js');
  fs.writeFileSync(driver,'return await ('+observe.toString()+')(style)');
  const probe=path.join(root,'tests','pet-art-wk.swift');
  for(const [id] of rows){
    const folder=path.join(base,id);
    fs.mkdirSync(folder);
    execFileSync('sh',[path.join(root,'tests/run-wk-scene.sh'),probe,
      path.join(web,'index.html'),'--record-cup',driver,folder,id],{stdio:'inherit'});
  }
}

function inspect([id]){
 const data=JSON.parse(fs.readFileSync(path.join(base,id,'stats.json')));
 assert.equal(data.low,id==='radio');
 assert(!data.dev && data.style===id && data.held && data.released && data.region==='cup' && !data.errors.length);
 assert(data.frames>80 && data.frames===data.entries.length && data.frames===data.still);
 const t=data.tap,events=data.entries,origin=events[0].slice(1,4);
 assert(events[0][0]-t<=-.65 && events.at(-1)[0]-t>7.83);
 const at=events.findIndex(e=>e[4]),off=events.findLastIndex(e=>e[4])+1;
 assert(at>0 && at<off && off<events.length && events.slice(at,off).every(e=>e[4]));
 const sips=events.filter((e,i)=>i&&e[7]!==events[i-1][7]);
 assert(sips.length===(id==='rover'?1:3));
 const g=events.findIndex(e=>e[6]),end=events.findLastIndex(e=>e[6]);
 assert((id==='rover')?(data.keyTime>0 && data.keyTime<data.keyUp && events[off][0]>data.keyTime && g>off && end<events.length-1):(g===-1 && data.keyTime===null));
 for (const [i,e] of events.entries()){
   if(i>0)assert(e[0]>events[i-1][0]);
   if(!e[4])assert(Math.hypot(...origin.map((v,j)=>v-e[j+1]))<1e-5);
   assert(fs.statSync(path.join(base,id,i+'.png')).size>1024);
 }
 console.log(id,events.length,'actual renders,',sips.length,'sips, placed at',Math.round((events[off][0]-t)*1000),'ms');
 return {...data,i:0,last:-1,at,off,g,end,used:new Set()};
}
function prepare({rows,version}){
 const c=document.createElement('canvas');c.width=1280;c.height=1440;
 const g=c.getContext('2d',{alpha:false,willReadFrequently:true});g.imageSmoothingQuality='high';
 const paper='#faf7f0',rule='#dddad0',ink='#282330',muted='#74675d',rust='#a54427',teal='#236359';
 const line=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
 const text=(label,x,y,size,color,weight=500,align='left')=>{
   g.font=weight+' '+size+'px "PingFang SC","Hiragino Sans GB",sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
   const width=g.measureText(label).width;
   if(x-(align==='left'?0:width)<20 || x+(align==='left'?width:0)>c.width-20)throw Error('overrun '+label);
   g.fillText(label,x,y);return width;
 };
 const draw=async file=>{const a=new Image();a.src='data:image/png;base64,'+file;await a.decode();return a;};
 const photos=[];
 window.show=async({stamp,parts})=>{
  line(0,0,1280,1440,paper);
  text('墨爪    /    19     蓝色大肥鱼',55,40,22,rust,640);
  text('原生 WebKit      /      87 键      /      实时播放',1224,40,21,muted,495,'right');
  text('从桌上拿起，再放回原位',52,92,41,ink,650);
  const timing=stamp<0?'点杯前':'点杯后   '+stamp.toFixed(2)+' 秒';
  text(timing,1224,92,28,ink,560,'right');
  line(54,137,1172,3,rule);line(54,137,Math.max(0,Math.round(1172*stamp/7.85)),3,teal);
  line(640,163,1,1222,rule);line(54,775,1172,1,rule);
  for(const [i,{picture,phase,special}]of parts.entries()){
    if(picture)photos[i]=await draw(picture);
    const a=photos[i],x=i%2?675:54, y=i>=2?797:165;
    const [,title,detail]=rows[i];
    const w=text(title,x,y+16,27,ink,635);
    const z=text(detail,x+w+18,y+17,19,muted,485);
    const u=text(phase,x+550,y+17,22,special?rust:teal,600,'right');
    if(w+z+u>520)throw Error('caption '+detail+phase);
    g.drawImage(a,x+5,y+50,540,552);
  }
  line(54,1403,1172,1,rule);text('四次单独点杯，按实际点下的时刻同步。',55,1421,18,muted,450);
  text('InkPaw     /     '+version,1224,1421,18,muted,450,'right');
  return c.toDataURL('image/png').split(',')[1];
 };
}
function paint(o,stamp){
 const e=o.entries;
 while(o.i+1<e.length && e[o.i+1][0]<=stamp+o.tap+1e-6)o.i++;
 const [clock,,y,,,gap,key,count]=e[o.i], t=clock-o.tap;
 const special=o.g>=0 && stamp+o.tap>=o.keyTime;
 let phase;
 if(stamp<0)phase='在桌上';
 else if(special)phase=key?'按下 G':o.i>o.end?'已敲 G':o.i>=o.off?'已放稳':'收到 G · 放杯';
 else if(o.i>=o.off)phase='已放回';
 else if(o.i<o.at || t<.47)phase='看向杯子';
 else if(!count)phase=y<.11?'伸手取杯':'双手端起';
 else if(gap<.063)phase='第 '+count+' 口';
 else if(count===3)phase='送回桌面';
 else phase='换气';
 const picture=o.last===o.i?null:fs.readFileSync(path.join(base,o.style,o.i+'.png')).toString('base64');
 o.last=o.i;o.used.add(o.i);
 return {picture,phase,special};
}

async function compose(samples,movie){
 let video;
 const b=await chromium.launch({headless:true,args:['--disable-gpu']});
 try{
   const page=await b.newPage();
   await page.evaluate(prepare,{rows,version});
   video=spawn('ffmpeg',['-loglevel','error','-nostdin','-f','image2pipe','-framerate','60','-c:v','png',
     '-i','pipe:0','-an','-pix_fmt','yuv420p','-vcodec','libx264','-preset','fast','-threads','3','-crf','15',
     '-g','60','-movflags','+faststart','-metadata','title=墨爪 · 大肥鱼点杯喝水 · Mac 实时复验','-y',movie],
     {stdio:['pipe','ignore','inherit']});
   const done=once(video,'close');
   // The four captures have different cadences. At each output timestamp
   // hold the most recent real frame, including in power-saving mode.
   for(let i=0;i<510;++i){
     const stamp=(i-39)/60, parts=samples.map(o=>paint(o,stamp));
     const bytes=Buffer.from(await page.evaluate(input=>show(input),{stamp,parts}),'base64');
     if(!video.stdin.write(bytes))await once(video.stdin,'drain');
     if(i%60===0)console.log(i,parts.map(p=>p.phase).join(' / '));
   }
   video.stdin.end();
   assert.equal((await done)[0],0);
   for(const o of samples)assert(o.entries.every((e,index)=>e[0]-o.tap<=-.60 || e[0]-o.tap>7.83||o.used.has(index)));
   console.log('PASS',samples.map(o=>o.used.size),fs.statSync(movie).size);
 }finally{
   if(video && video.exitCode==null)video.kill();
   await b.close();
 }
}

async function main(){
  const scenes=path.join(out,'cup-scenes.json');
  assert(fs.existsSync(scenes),'Run desk-cup.cjs first');
  const sheet=digest(scenes);
  record();
  const samples=rows.map(inspect);
  const movie=path.join(base,name);
  await compose(samples,movie);
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0',
    '-show_entries','stream=width,height,nb_frames','-of','json',movie])).streams[0];
  assert(info.width===1280 && info.height===1440 && Number(info.nb_frames)===510);
  const seconds=t=>Number(t.toFixed(3));
  const captures=samples.map(({style,frames,contacts,low,tap,entries,off,g,keyTime})=>({
    style,frames,contacts,low,returned:seconds(entries[off][0]-tap),
    ...(g<0?{}:{input:seconds(keyTime-tap),contact:seconds(entries[g][0]-tap)})
  }));
  assert.equal(digest(scenes),sheet);
  fs.copyFileSync(movie,path.join(out,name));
  fs.writeFileSync(path.join(out,'cup-webkit.json'),
    JSON.stringify({scenes:sheet,movie:digest(movie),captures})+'\n');
}

const base=fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-live-'));
main().catch(e=>{console.error(e);process.exitCode=1;})
  .finally(()=>fs.rmSync(base,{recursive:true,force:true}));
