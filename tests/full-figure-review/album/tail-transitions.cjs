// A real key in the middle of a sweep exercises a different route from
// the settings preview. Feed both builds the same 60 or 120 Hz input.
// node tests/full-figure-review/album/tail-transitions.cjs --before /previous/web
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {parseArgs}=require('node:util');
const {pathToFileURL}=require('node:url');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {chromium,serveFigures}=require('../../chromium-file-scene.cjs');
const {values}=parseArgs({options:{before:{type:'string'},out:{type:'string'}}});
assert(values.before,'Supply the previous web folder with --before');
const root=path.resolve(__dirname,'../../..');
const web=path.resolve(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
const out=path.resolve(values.out||path.join(root,'build/cast-review'));
const scenes=[
  ['inkpaw','墨爪','inkpawTail','KeyD',29,0,'敲 D 键','尾巴刚转到身后就按键，留意它从哪一帧重新露出来。'],
  ['inkpaw','墨爪','inkpawTail','KeyD',29,59,'敲 D 键','同一次按键，换到斜侧面看被身体挡住的那段摆尾。'],
  ['devon','德文卷毛猫','inkpawTail','Space',29,87,'按空格','尾巴摆到最远处后，沿着弧线落到空格键上。'],
  ['ragdoll','布偶猫','tail','Space',38,24,'按空格','留意尾尖回转时的厚度和前爪旁的空隙。'],
  ['siamese','暹罗猫','inkpawTail','resting',32,150,'趴下','看尾根如何顺着后腿收低，尾尖怎样绕到身后。'],
  ['maine','缅因猫','inkpawTail','board',42,90,'趴上键盘','看大尾巴随身体转向桌后，落下时有没有再弹一下。'],
  ['ragdoll','布偶猫','inkpawTail','sleeping',29,96,'枕爪入睡','留意尾巴沿后腿铺开。敲 G 唤醒时，看尾尖如何离开脸颊。',
    {wake:180}],
  ['maine','缅因猫','inkpawTail','Space',58,48,'⌘ + 空格','61 键布局，默认体型。看大尾巴从后腿外侧绕到前爪旁边。',
    {chord:'MetaLeft',hz:120}],
  ['ragdoll','布偶猫','tail','Space',33,118,'⌘ + 空格','61 键布局，尾围和体宽调到最大。留意尾巴从后腿旁边经过的瞬间。',
    {chord:'MetaLeft',hz:120,wide:true}],
  ['maine','缅因猫','inkpawTail','Space',47,103,'Ctrl + 空格','108 键布局，尾围和体宽调到最小。松开空格时，看弯折处的毛尖。',
    {chord:'ControlLeft',hz:120,slim:true,phase:.72,hold:[8,39]}],
  ['maine','缅因猫','inkpawTail','Space',158,92,'⌘ + 空格','61 键布局，最大尾围和体宽。看尾尖压下空格时，后脚旁的尾毛如何贴着桌面。',
    {chord:'MetaLeft',hz:120,wide:true,phase:.86,hold:[8,42],layout:'61',code:'hock',view:'贴桌侧面',height:.45}],
  ['maine','缅因猫','inkpawTail','Space',179,0,'⌘ + 空格','104 键布局，最大尾围和体宽。细框是桌宠窗口边界，留意起摆时右侧的余量。',
    {chord:'MetaLeft',hz:120,wide:true,phase:.15,hold:[8,42],layout:'104',code:'window',view:'桌面窗口',desktop:true}],
  ['inkpaw','墨爪','annoy',null,48,46,'收回尾巴','没有按键。看尾尖离开桌面，沿着后腿外侧卷回原位。',
    {hz:120,skip:5.6,code:'settle'}],
  ['spaniel','英国可卡犬','annoy',null,48,123,'放松尾根','没有按键。从斜后方看尾根怎样带动下垂的长毛，恢复轻摆。',
    {hz:120,skip:5.6,code:'settle'}],
  ['ragdoll','布偶猫','annoy','Space',18,40,'起拍时按空格','108 键布局，最大尾围和体宽。前爪先按 Ctrl，再看尾尖怎样从腕下按空格。',
    {chord:'ControlLeft',hz:120,wide:true,layout:'108',code:'first',hold:[6,34]}],
  ['maine','缅因猫','annoy','Space',32,104,'收尾时按空格','108 键布局，最大尾围和体宽。按住 Ctrl，松开空格时留意后腿外侧的弧线。',
    {chord:'ControlLeft',hz:120,wide:true,layout:'108',code:'last',skip:5.82,hold:[6,34]}]
];
const fps=30;
function viewer(movie,frames,shots){
  const groups={};
  for(const s of shots)(groups[s.group]??=[]).push(s.action);
  for(const group in groups)groups[group]=groups[group].join(' ');
  const panels={title:'摆尾与按键',capture:'60 / 120 帧采样',page:'完整画面',
    left:0,right:960,top:183,size:960,height:748};
  const data=JSON.stringify({fps,groups,panels,pets:[{movie,frames,shots}]}).replaceAll('<','\\u003c');
  return require('./watch-release.cjs').template()
    .replace('墨爪 · 动作回放','墨爪 · 摆尾与按键').replace('__REVIEW__',()=>data);
}
function prepare(){
  const renderer=K.renderer,render=renderer.render.bind(renderer);
  renderer.setPixelRatio(960/innerWidth);
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.setClearColor('#f5efe5',1);
  renderer.render=()=>{};
  if(renderer.domElement.width!==960||renderer.domElement.height!==960)throw Error('Unexpected panel size');
  const cam=K.camera.clone();
  cam.clearViewOffset();
  cam.aspect=1;
  window.setup=async({id,angle,chord,wide,slim,phase,layout,height=3.4,desktop})=>{
    let seed=241;
    Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    // Replay the same idle wag under the incoming stroke in both builds.
    performance.now=()=>wide?400+.71*3750:400;
    cat.freeze();cat.releaseInputs();
    cat.options({language:'zh',coat:id,festival:false,wardrobe:'none',privacy:true,
      deskKit:{layout:layout??(chord&&!slim?'61':'108')},collar:'none',inputMode:'exact',cup:true,persist:false,sleepAfter:300,
      tune:{nightOn:false}});
    await K.cat.art.pending;
    if(wide||slim){
      const definition=K.cat.currentDefinition(id);
      definition.shape={...definition.shape,tail:wide?1.50:.70,girth:wide?1.18:.88};
      cat.options({coat:'custom',custom:{definition},persist:false});
      await K.cat.art.pending;
    }
    if(K.cat.art.id!==id || K.cat.art.error)throw Error('Failed to load '+id);
    cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    if(phase!==undefined){
      // Match the idle phases of the interrupted sweeps in space-chords.cjs.
      const period=2*Math.PI/(1.7*K.catCoatArt.profiles[id].rate);
      const delay=(period*phase-cat.state.lastInput-.7)%period;
      cat.step((delay+period)%period,30);
      cat.reset();
      cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    }
    cat.step(chord ? .7 : .8);
    if(desktop){
      // Preserve the entire window, including each build's crop and lens.
      if(innerWidth!==360 || innerHeight!==368)throw Error('Unexpected desktop viewport');
      return;
    }
    const pivot=K.V(.18,1.04,id==='maine'&&!chord?-.75:-.35);
    const theta=angle*Math.PI/180,arm=16;
    cam.fov=id==='maine'?17.4:15.4;
    cam.position.copy(pivot).add(K.V(arm*Math.sin(theta),height,arm*Math.cos(theta)));
    cam.lookAt(pivot);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
  };
  window.shoot=({index,action,key,tick,chord,hz,wake,desktop,hold=[6,38],skip=0})=>{
    if(!index){
      cat.test(action);
      if(action==='annoy'){
        cat.state.nextAct=Infinity;
        if(skip)cat.step(skip,60);
      }
    }
    // A forepaw takes Ctrl four 60 Hz ticks before Space, as in space-chords.cjs.
    const advance=action==='annoy' && chord ? 4*hz/60 : 0;
    if(advance && index===tick-advance)cat.key(chord,true);
    if(key && index===tick){
      if(chord){
        cat.key(key,true);
        if(!advance)cat.key(chord,true);
      }else if(key==='Space'||key==='KeyD'){
        cat.key(key,true);cat.key(key,false);
      }else cat.test(key);
    }
    // Hold durations are in the same 60 Hz ticks as space-chords.cjs.
    if(chord && index===tick+hold[0]*hz/60)cat.key(key,false);
    if(chord && index===tick+hold[1]*hz/60)cat.key(chord,false);
    if(wake && index===tick+wake){cat.key('KeyG',true);cat.key('KeyG',false);}
    cat.step(1/hz,hz);
    const down=wake?K.keyboard.resolve('KeyG').down:
      (key==='Space'||key==='KeyD') && K.keyboard.resolve(key).down &&
      (!chord || K.keyboard.resolve(chord).down);
    renderer.render=render;
    render(K.scene,desktop?K.camera:cam);
    renderer.render=()=>{};
    return {down,cross:cat.state.cross,png:renderer.domElement.toDataURL('image/png')};
  };
}
async function compose({pair,section,name,event,hint,angle,index,tick,count,hz,wake,desktop,thump,settle}){
  const canvas=document.createElement('canvas');
  canvas.width=1920;canvas.height=1080;
  const g=canvas.getContext('2d',{alpha:false});
  const ink='#302735',muted='#76665e',rust='#a23a23',moss='#245f57',rule='#dfd4c6';
  function box(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
  function text(s,x,y,size,color=ink,weight=540,align='left'){
    g.font=weight+' '+size+'px "PingFang SC","Hiragino Sans GB",sans-serif';
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y);
  }
  box(0,0,1920,1080,'#fcf9f2');
  text('墨爪',46,53,39,rust,720);text('INKPAW',143,55,27,rust,650);
  box(283,36,2,34,rule);text((thump?'拍桌':'摆尾途中')+' · '+event,315,53,36,ink,660);
  text(name,960,54,37,ink,650,'center');
  text((desktop?'360 × 368 桌面':angle+'°  固定机位')+'     /     '+(30/hz)+' ×',1678,54,28,muted,520,'right');
  box(1707,37,2,34,rule);text(section,1874,54,30,ink,610,'right');
  const ims=await Promise.all(pair.map(async({png})=>{
    const img=new Image();img.src=png;await img.decode();return img;
  }));
  for(const [i,img]of ims.entries()){
    const left=i*960;
    if(desktop){
      if(img.width*368!==img.height*360)throw Error('Desktop crop changed');
      box(left,105,960,826,'#f5efe5');
      box(left+118,185,724,740,'#b6a89b');
      g.drawImage(img,left+120,187,720,736);
    }else g.drawImage(img,0,67,960,826,left,105,960,826);
    text(i?'修改后':'修改前',left+47,158,32,i?moss:muted,650);
    if(pair[i].down)text('已触键',left+914,158,29,rust,640,'right');
  }
  box(959,105,2,826,'#e4dacb');
  text(hint,46,994,30,ink,560);
  const phase=settle?'收势中':wake&&index>=tick+wake?'敲 G 唤醒':thump?'响应中':event+'后';
  text(index<tick?(thump?'拍桌中':'摆尾中'):phase,1450,994,29,index<tick?muted:rust,620,'right');
  const delay=Math.round((index-tick+1)*1000/hz);
  text((delay>0?'+':'')+delay+' ms',1635,994,29,muted,520,'right');
  text(String(index+1).padStart(3,'0')+' / '+count,1874,994,29,ink,600,'right');
  const pos=i=>Math.round(46+1828*i/(count-1));
  box(46,1041,1828,4,rule);
  box(46,1041,pos(index)-46,4,moss);
  box(pos(tick)-2,1032,4,22,rust);
  if(wake)box(pos(tick+wake)-2,1032,4,22,rust);
  return canvas.toDataURL('image/png').split(',')[1];
}

(async()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-tail-'));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  let processVideo;
  try{
    const errors=[],pages=[];
    const design=await browser.newPage({locale:'zh-CN'});
    for(const src of [path.resolve(values.before),web]){
      const context=await browser.newContext({viewport:{width:480,height:480}});
      if(src!==web)await serveFigures(context,src);
      const p=await context.newPage();
      p.on('pageerror',error=>errors.push(error.message));
      await p.addInitScript(()=>{let r=241;performance.now=()=>400;Math.random=()=>(r=r*48271%2147483647)/2147483647;});
      await p.goto(pathToFileURL(path.join(src,'index.html')).href+'?dev&nopointer');
      await p.waitForFunction(()=>window.cat?.step && (K.cat.art.mesh?.name==='InkPawFullFigure'||K.cat.art.error),null,{polling:50,timeout:30000})
        .catch(error=>{throw Error(src+' '+errors+' '+error.message);});
      await p.evaluate(prepare);
      pages.push(p);
    }
    const raw=path.join(folder,'raw.mp4'),chapters=path.join(folder,'chapters.txt');
    processVideo=spawn('ffmpeg',['-loglevel','error','-nostdin','-f','image2pipe','-framerate',String(fps),
      '-c:v','png','-i','pipe:0','-an','-vcodec','libx264','-pix_fmt','yuv420p','-threads','3','-preset','fast',
      '-crf','14','-g','30','-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',
      '-vf','scale=out_color_matrix=bt709',raw],{stdio:['pipe','ignore','inherit']});
    const exited=once(processVideo,'exit');
    const shots=[];
    let frames=0,meta=';FFMETADATA1\n';
    for(const [i,[id,name,action,key,tick,angle,event,hint,options={}]]of scenes.entries()){
      const {hz=60,chord,slim,wake,desktop}=options;
      const count=tick+(wake||0)+(key==='board'||key==='resting'?142:73)*hz/60;
      const section=[i+1,scenes.length].map(n=>String(n).padStart(2,'0')).join(' / ');
      const size=desktop?{width:360,height:368}:{width:480,height:480};
      await Promise.all(pages.map(async p=>{
        if(p.viewportSize().width!==size.width){
          await p.setViewportSize(size);
          await p.waitForFunction(({width,height})=>K.renderer.domElement.width===width*2 &&
            K.renderer.domElement.height===height*2,size);
        }
        await p.evaluate(data=>setup(data),{id,angle,...options});
      }));
      const start=frames,contacts=[[],[]],thump=action==='annoy',settle=key===null;
      for(let index=0;index<count;index++){
        const pair=await Promise.all(pages.map(p=>p.evaluate(data=>shoot(data),{index,action,key,tick,hz,...options})));
        // With no input, mark the actual first frame after the mood clears.
        if(settle)for(const shot of pair)assert.equal(shot.cross,index<tick,id+' release timing');
        pair.forEach(({down},n)=>{if(down)contacts[n].push(index);});
        const data=await design.evaluate(compose,{pair,section,name,event,hint,angle,index,tick,count,hz,wake,desktop,thump,settle});
        if(!processVideo.stdin.write(Buffer.from(data,'base64')))await once(processVideo.stdin,'drain');
        frames++;
      }
      const [before,hits]=contacts;
      if(wake||key==='Space'||key==='KeyD')assert(hits.length,id+' missed '+(wake?'KeyG':key));
      assert.deepEqual(before,hits,id+' changed the key timing');
      const code=options.code??(slim?'ctrl':chord?'chord':key==='KeyD'?(angle?'side':'front'):key.toLowerCase());
      const group=thump?'拍桌与收尾':options.view?'缅因大尾巴的活动空间':chord?'前爪与尾尖同时触键':key==='KeyD'?'同一次输入，两个角度':
        key==='Space'?'摆尾途中按空格':'顺势趴下';
      const label=options.view?event+' · '+options.view:key==='KeyD'?event+(angle?' · 侧面':' · 正面'):event;
      shots.push({id,name,label,chapter:section.slice(0,2),group,action:id+'-'+code,
        start,count,angle,hz,lead:tick,hits,hint,wake:wake?tick+wake:undefined,desktop,thump,settle});
      assert.deepEqual(errors,[]);
      meta+='[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+start+'\nEND='+frames+'\ntitle='+name+' · '+event+' · '+(options.view||angle+'°')+'\n';
      console.log(name,event,count,'frames, contact',hits.length);
    }
    processVideo.stdin.end();
    assert.equal((await exited)[0],0);
    fs.writeFileSync(chapters,meta);
    const film='tail-transitions.mp4',movie=path.join(folder,film);
    execFileSync('ffmpeg',['-loglevel','error','-nostdin','-i',raw,'-i',chapters,'-map_metadata','1',
      '-map_chapters','1','-c','copy','-movflags','+faststart',movie]);
    const details=JSON.parse(execFileSync('ffprobe',['-loglevel','error','-select_streams','v:0',
      '-show_streams','-show_chapters','-print_format','json',movie],{encoding:'utf8'}));
    assert.equal(details.chapters.length,scenes.length);
    assert.equal(+details.streams[0].nb_frames,frames);
    fs.mkdirSync(out,{recursive:true});fs.copyFileSync(movie,path.join(out,film));
    fs.writeFileSync(path.join(out,'tail-transitions.html'),viewer(film,frames,shots));
    console.log(film,frames,'frames');
  }finally{
    if(processVideo&&processVideo.exitCode===null)processVideo.kill();
    await browser.close();
    fs.rmSync(folder,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
