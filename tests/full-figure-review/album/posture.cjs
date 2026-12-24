// Fixed-distance close-ups compare the folded torso and the last tail rings.
// Add --acting for expression, reach and follow-through comparisons.
// node tests/full-figure-review/album/posture.cjs --before /previous/web --before-version 0.9.0-dev.51 --acting
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {parseArgs}=require('node:util');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {chromium,serveFigures}=require('../../chromium-file-scene.cjs');
const {clock,durations}=require('../action-audit.cjs');
const release=require('./watch-release.cjs');
const {values}=parseArgs({options:{acting:{type:'boolean'},before:{type:'string'},'before-version':{type:'string'},out:{type:'string'}}});
assert(values.before,'Supply the previous web folder with --before');
const root=path.resolve(__dirname,'../../..');
const current=path.resolve(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
const before=path.resolve(values.before);
const previous=values['before-version']||'原版本';
assert.notEqual(fs.realpathSync(before),fs.realpathSync(current),'Choose two distinct builds');
const out=path.resolve(values.out||path.join(root,'build/cast-review'));
for(const web of [before,current]){
  assert(fs.existsSync(path.join(web,'settings.html')),'Missing settings page in '+web);
  assert(out!==web&&!out.startsWith(web+path.sep),'Keep review files outside the input directories');
}
const fps=24;
const reel=values.acting?release.acting:release.posture;
const panels={left:80,right:1000,size:840,top:158,page:'完整画面',
  title:values.acting?'神态与动作':'趴睡与敲键',
  capture:values.acting?'同机位 · 原速与慢放':'同机位 · 尾巴慢放'};
// Each camera specifies yaw, elevation, subject center XYZ and vertical span.
// In/out/portrait are one-based preview frames. Slow motion repeats source
// frames on both sides, without synthesizing geometry or mixing two poses.
const posture=[
  ['spaniel','英国可卡犬','sidelying','侧身蜷睡','左后侧',[-105,13.5,0.07,1.245,-0.73,3.77],1,88,1,86,'前腿着地后，观察长耳后方背线的弧度。'],
  ['inkpaw','墨爪','sleeping','枕爪入睡','左侧',[-94,11,0.04,1.135,-0.88,3.35],1,79,1,71,'下巴枕到前爪上时，观察胸口和腰背的衔接。'],
  ['ragdoll','布偶猫','resting','趴下歇息','右后侧',[138,17,0.02,1.19,-0.975,3.84],1,78,1,68,'顺着后颈看到尾根，留意肩背落定后的厚度。'],
  ['golden','金渐层','typing','连续敲键','尾巴侧面',[92,15,0.79,0.37,-0.42,1.99],78,110,3,92,'从后腿看到空格键，注意尾巴中段转弯时的宽度。'],
  ['inkpaw','墨爪','typing','尾尖触键','贴近键帽',[67,21,0.81,0.43,0.095,1.22],33,64,3,49,'看尾尖如何接触键帽，再跟着它抬起。'],
  ['maine','缅因猫','typing','前爪掠过尾巴','斜上方',[53,36,0.95,0.36,-0.093,1.56],78,107,3,92,'当前爪经过尾巴上方，注意腕部旁边的长毛。'],
  ['ragdoll','布偶猫','space','尾巴按空格','右侧',[99,19,0.85,0.44,-0.42,2.1],1,24,3,10,'留意压键时贴住键面的那一小段毛。']
];

const acting=[
  ['inkpaw','墨爪','yawn','打哈欠','斜前方',[-21,9,0.25,1.9,0.2,1.85],1,64,1,28,'留意嘴角怎样张开，收下巴时眼睛慢慢睁开。'],
  ['ragdoll','布偶猫','look','左右张望','正面',[0,4,0.26,1.87,0.18,1.98],1,56,1,32,'对准冰蓝眼睛的上眼线，看它怎样跟着视线移动。'],
  ['maine','缅因猫','play','追毛线球','侧前方',[54,16,0.26,1.44,0.18,2.22],2,85,1,25,'目光锁定毛线球时，观察近侧的胡须向前聚拢。'],
  ['inkpaw','墨爪','wake','枕爪后起身','左后侧',[-111,12,0.18,1.4,-0.84,3.88],76,106,3,91,'脸颊离开爪背后，沿着腰背向下看后脚收回的位置。'],
  ['devon','德文卷毛猫','wake','睡醒接键','侧面',[85,13,0.18,1.42,-0.47,3.92],76,108,3,90,'注意头、胸和肘部先后抬起，前脚再去接键。'],
  ['lihua','狸花猫','nudge','轻敲 Q 键','左前侧',[-42,16,0.03,1.48,0,3.76],1,29,3,7,'看两只前脚何时分开，留意支撑腿一侧的胸口。'],
  ['spaniel','英国可卡犬','inkpawLift','伸爪打招呼','左前方',[-33,11,0.26,1.35,0.15,3.51],1,70,1,17,'抬爪时先跟着爪尖看，再抬眼看回来。'],
  ['spaniel','英国可卡犬','ear','听见声音','右前方',[12,7,0.27,1.47,0.01,3.51],1,13,3,6,'从耳根看到波浪形耳尖，它们在不同时间摆到最高处。'],
  ['deepseekChan','蓝色大肥鱼','yawn','掩嘴打哈欠','右前方',[18,9,0.2,1.65,0.09,2.64],1,72,1,43,'手腕跟着下巴放松，呼完气再把手移开。'],
  ['deepseekChan','蓝色大肥鱼','stretch','舒展手指','正面',[0,10,0.22,1.42,0.05,3.5],5,125,1,78,'双臂向上舒展，换侧时看手指、发梢和头顶的小鲸尾。']
];
const actingSheets=[
  ['expression',[0,1,2],'神态与胡须'],
  ['rise',[3,4,5],'起身与轻敲'],
  ['greeting',[6,7],'长耳与目光'],
  ['hands',[8,9],'大肥鱼的手势']
];
const specs=values.acting?acting:posture;

// Run the same settings controller as the desktop preview. Let secondary
// motion settle once, then advance the springs even outside the film range.
async function photograph({id,scenes,durations,size,fps}){
  const send=(kind,value)=>window.dispatchEvent(new MessageEvent('message',{
    source:parent,origin:'null',data:{channel:'inkpaw.desk-preview.v1',kind,value}}));
  const {renderer}=K,draw=renderer.render.bind(renderer);
  renderer.render=()=>{};
  send('reset-demo');
  send('look',{coat:id,collar:'red',privacy:true,musicEnabled:true,musicPhones:true,
    cup:true,festival:false,sound:false,tune:{nightOn:false}});
  await K.cat.art.pending;
  if(K.cat.art.id!==id||K.cat.art.error)throw Error('Failed to load '+id);
  const model=K.cat.art.mesh;
  for(let i=0;i<9;i++)advancePreview();
  renderer.setPixelRatio(1);
  renderer.setSize(size,size,false);
  renderer.setClearColor('#f6f0e6',1);
  function camera([yaw,elevation,x,y,z,span]){
    const c=K.camera.clone(),a=yaw*Math.PI/180,t=elevation*Math.PI/180,center=K.V(x,y,z);
    c.clearViewOffset();
    c.aspect=1;
    c.fov=Math.atan2(span*.5,15)*360/Math.PI;
    c.position.set(Math.cos(t)*Math.sin(a),Math.sin(t),Math.cos(a)*Math.cos(t)).multiplyScalar(15).add(center);
    c.lookAt(center);
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
    return c;
  }
  const lenses=scenes.map(s=>camera(s.view));
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=size;
  const ctx=sheet.getContext('2d',{alpha:false}),frames=[];
  const actions=['sitting',...Object.keys(durations).filter(a=>scenes.some(s=>s.action===a))];
  for(const action of actions){
    send('reset-demo');
    for(let i=0;i<6;i++)advancePreview();
    send('demo',action==='play'?{action,id:'yarn'}:action);
    if(window.auditAction!==action)throw Error('Missing demo '+action);
    const {keyboard}=K,choose=keyboard.randomLetter,random=Math.random;
    const key=action==='nudge'?keyboard.resolve('KeyQ'):null;
    let landed=false;
    for(let i=1;i<=Math.round(durations[action]*fps);i++){
      if(key&&!landed){
        // Keep the two actors on the same outer key. The original cue
        // still schedules, solves and releases the strike on both sides.
        keyboard.randomLetter=()=>key;
        Math.random=()=>.5+.5*random();
        try{advancePreview();}finally{keyboard.randomLetter=choose;Math.random=random;}
        landed=key.down;
      }else advancePreview();
      if(K.cat.art.mesh!==model)throw Error('Model changed during '+action);
      for(const [j,s] of scenes.entries()){
        if(s.action!==action||i<s.first||i>s.last)continue;
        K.scene.updateMatrixWorld(true);
        // The ink pass calls renderer.render again for the character layer.
        // Suppress only unrecorded preview frames, never the nested pass.
        const muted=renderer.render;
        renderer.render=draw;
        try{draw(K.scene,lenses[j]);}finally{renderer.render=muted;}
        ctx.drawImage(renderer.domElement,0,0,size,size);
        if(i===s.first){
          const data=ctx.getImageData(0,0,size,size).data;
          const colors=new Set();
          for(let k=0;k<data.length;k+=64)colors.add(data[k]<<16|data[k+1]<<8|data[k+2]);
          if(colors.size<100)throw Error('Missing character layer for '+id+' '+action);
        }
        frames.push({key:s.index+'-'+i,png:sheet.toDataURL('image/png').split(',')[1]});
      }
    }
    if(key&&!landed)throw Error(id+' missed KeyQ');
  }
  return frames;
}

async function capture(browser,web,folder){
  fs.mkdirSync(folder);
  for(const id of new Set(specs.map(s=>s[0]))){
    const scenes=specs.map(([pet,,action,,,view,first,last],index)=>({pet,index,action,view,first,last})).filter(s=>s.pet===id);
    const context=await browser.newContext({viewport:{width:1200,height:854},locale:'zh-CN'});
    try{
      if(web!==current)await serveFigures(context,web);
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.addInitScript(clock);
      await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
      const frame=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
      await frame.waitForFunction(()=>typeof K!=='undefined'&&K.cat?.art?.mesh?.name==='InkPawFullFigure',null,{polling:50});
      const frames=await frame.evaluate(photograph,{id,scenes,durations,size:panels.size,fps});
      assert.deepEqual(errors,[]);
      assert.equal(frames.length,scenes.reduce((n,s)=>n+s.last-s.first+1,0));
      for(const {key,png} of frames)fs.writeFileSync(path.join(folder,key+'.png'),Buffer.from(png,'base64'));
      console.log(path.basename(folder),id,frames.length,'frames');
    }finally{await context.close();}
  }
}

function card({s,total,version,previous}){
  const c=document.createElement('canvas');c.width=1920;c.height=1080;
  const g=c.getContext('2d',{alpha:false}),ink='#302b30',red='#a2412c',grey='#796d63',teal='#206859';
  function box(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
  function text(t,x,y,size,color,weight=500,align='left'){
    g.font=weight+' '+size+'px "PingFang SC", "Hiragino Sans GB", system-ui, sans-serif';
    g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y);
  }
  box(0,0,1920,1080,'#fcf9f3');
  text('墨爪',80,56,37,red,680);text('INKPAW',171,58,25,red,655);
  box(302,41,2,29,'#dfd5c8');
  text(s.group,337,56,31,grey,560);
  text(s.name+'  ·  '+s.label,960,55,38,ink,650,'center');
  text(s.view,1630,56,29,grey,520,'right');box(1664,40,2,30,'#dfd5c8');
  text(s.chapter+' / '+String(total).padStart(2,'0'),1840,56,29,ink,620,'right');
  for(const x of [80,1000]){
    const after=x===1000;
    box(x,97,840,61,after?'#e4efe9':'#eee9e2');
    box(x,97,6,61,after?teal:'#a4907e');
    text(after?'修改后':'修改前',x+26,128,31,after?teal:grey,650);
    text(after?version:previous,x+810,128,25,after?teal:grey,530,'right');
    box(x,158,840,840,'#f6f0e6');
  }
  text(s.hint,80,1037,30,ink,520);
  text(s.slow===1?'原速  ·  24 帧 / 秒':'慢放  ·  原速的 1/3',1840,1037,26,teal,570,'right');
  return c.toDataURL('image/png').split(',')[1];
}

function ff(...args){
  return execFileSync('ffmpeg',['-v','error','-nostdin','-y','-filter_complex_threads','2',...args],{stdio:'inherit'});
}
async function compose(dir){
  for(const f of ['left','right','cards'])fs.mkdirSync(path.join(dir,f));
  let frames=0;
  const shots=[],groups={};
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
      args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    await capture(browser,before,path.join(dir,'beforeClip'));
    await capture(browser,current,path.join(dir,'afterClip'));
    const page=await browser.newPage();
    for(const [j,[id,name,act,label,view,,first,last,slow,hero,hint]] of specs.entries()){
      const group=values.acting?actingSheets.find(([,ids])=>ids.includes(j))[2]:
        (act==='space'||act==='typing'?'前爪与尾巴':'趴下与入睡');
      const s={id,name,label,view,slow,chapter:String(j+1).padStart(2,'0'),group,action:id+'-'+act+j,
          start:frames,count:(last-first+1)*slow,lead:0,release:(last-first+1)*slow,hint};
      shots.push(s);(groups[group]??=[]).push(s.action);
      const file=path.join(dir,'card-'+j+'.png');
      fs.writeFileSync(file,Buffer.from(await page.evaluate(card,{s,total:specs.length,version:release.version,previous}),'base64'));
      for(let i=first;i<=last;i++){
        for(let k=0;k<slow;k++){
          fs.linkSync(path.join(dir,'beforeClip',j+'-'+i+'.png'),path.join(dir,'left',frames+'.png'));
          fs.linkSync(path.join(dir,'afterClip',j+'-'+i+'.png'),path.join(dir,'right',frames+'.png'));
          fs.linkSync(file,path.join(dir,'cards',frames+'.png'));
          if(i===hero&&!k)s.hero=frames;
          frames++;
        }
      }
    }
  }finally{await browser.close();}
  for(const key of Object.keys(groups))groups[key]=groups[key].join(' ');
  const film=reel+'.mp4';
  const ffmeta=path.join(dir,'chapters.txt');
  fs.writeFileSync(ffmeta,';FFMETADATA1\n'+shots.map(s=>
  '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+s.start+'\nEND='+(s.start+s.count)+'\ntitle='+s.name+' · '+s.label+' · '+s.view+'\n').join(''));
  const filter='[0:v][1:v]overlay=x=80:y=158:format=rgb[p];[p][2:v]overlay=x=1000:y=158:format=rgb[all]';
  const images=['cards','left','right'];
  for(const [j,s]of shots.entries()){
      ff(...images.flatMap(k=>['-threads','1','-i',path.join(dir,k,s.hero+'.png')]),
      '-filter_complex',filter,'-map','[all]','-frames:v','1','-threads','1',path.join(dir,'still'+j+'.png'));
  }
  const hash=file=>createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex');
  const stills={};
  const sheets=values.acting?actingSheets:[['coat',[1,4]],['profile',[0,2]],['brush',[3,5,6]]];
  for(const [name,ids] of sheets){
    const key=name+'-'+release.build;
    ff(...ids.flatMap(k=>['-threads','1','-i',path.join(dir,'still'+k+'.png')]),
      '-filter_complex','vstack=inputs='+ids.length,'-frames:v','1','-threads','1',path.join(dir,key+'.png'));
    stills[key]={png:hash(key+'.png'),links:ids.map((id,row)=>{
      const s=shots[id];
      return {label:s.name+' · '+s.label,rect:[440,row*1080+20,1040,68],
        target:s.action.replace('-','/')+'/split/'+(s.hero-s.start+1)};
    })};
  }
  ff(...images.flatMap(k=>['-threads','1','-framerate',String(fps),'-i',path.join(dir,k,'%d.png')]),
    '-f','ffmetadata','-i',ffmeta,'-filter_complex',filter+';[all]format=yuv420p[film]','-map','[film]',
    '-map_chapters','3','-map_metadata','3','-an','-c:v','libx264','-threads','2','-preset','fast','-crf','15',
    '-g',String(fps),'-sc_threshold','0','-force_key_frames',shots.map(s=>s.start/fps).join(','),
    '-movflags','+faststart',path.join(dir,film));
  require('./compare-motion.cjs').verify(path.join(dir,film),{fps,frames,shots},s=>s.name+' · '+s.label+' · '+s.view);
  const bank={panels,fps,groups,stills,hash:hash(film),pets:[{movie:film,frames,shots}]};
  const html=release.template().replace('墨爪 · 动作回放','墨爪 · '+panels.title)
    .replace("['桌面','左侧','右侧','背面'][item.camera]", "item.view+(item.slow>1?' · 1/3 倍速':' · 原速')")
    .replace('__REVIEW__',()=>JSON.stringify(bank).replaceAll('<','\\u003c'));
  assert(html.includes('item.view+'));
  fs.writeFileSync(path.join(dir,reel+'.html'),html);
  for(const name of Object.keys(stills).map(k=>k+'.png').concat(film,reel+'.html')){
      fs.renameSync(path.join(dir,name),path.join(out,name));
  }
  console.log('Film',frames,'frames',shots.length,'chapters');
}

fs.mkdirSync(out,{recursive:true});
const temp=fs.mkdtempSync(path.join(out,'.posture-'));
compose(temp).catch(e=>{console.error(e);process.exitCode=1;})
    .finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
