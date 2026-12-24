// Film the desk item, both hands and the mouth from the same running scene.
// node tests/full-figure-review/album/desk-cup.cjs --before /path/to/previous/web --movie
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {parseArgs}=require('node:util');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {chromium,serveFigures}=require('../../chromium-file-scene.cjs');
const root=path.resolve(__dirname,'../../..');
const {values}=parseArgs({options:{out:{type:'string'},before:{type:'string'},movie:{type:'boolean'}}});
const out=path.resolve(values.out||path.join(root,'build/cast-review'));
const web=path.resolve(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
assert(values.before,'Specify --before followed by the previous web directory');
const before=path.resolve(values.before);
assert(before!==web,'Choose two different builds');
const size=864,steps=[0,55,78,125,344,402],fps=30,count=216;
const chapters=[
  ['classic','银杏茶盏','看杯壁上的叶子，留意端起和放回的时刻。'],
  ['radio','海盐餐车杯','杯垫留在桌上，杯子落回杯垫后再松手。'],
  ['soda','蜜柚冰汽水','杯身保持直立，嘴唇靠近吸管尖端。'],
  ['rover','登月保温壶','把壶往桌边挪一点。喝到一半敲 G，看她放下壶再去按键。']
];
const number=i=>String(i).padStart(2,'0');
const encode=f=>Buffer.from(f.split(',')[1],'base64');

async function studio(size){
  cat.freeze();
  cat.options({coat:'deepseekChan',cup:true,role:'both',inputMode:'exact',privacy:false,festival:false,
    persist:false,collar:'none',wardrobe:'none',tune:{nightOn:false},deskKit:{layout:'87',cupStyle:'classic'}});
  await K.cat.art.pending;
  if(K.cat.art.error||K.cat.art.id!=='deepseekChan')throw Error(K.cat.art.error||'Missing character');
  const r=K.renderer,render=r.render.bind(r);
  r.setPixelRatio(size/innerWidth);r.setSize(innerWidth,innerHeight,false);
  if(r.domElement.width!==size)throw Error('Unexpected camera resolution');
  r.render=()=>{};
  const side=K.camera.clone(),aim=K.V(0,.88,0),angle=-64*Math.PI/180;
  side.clearViewOffset();side.fov=13;side.updateProjectionMatrix();
  side.position.set(17.45*Math.sin(angle),4.48,17.45*Math.cos(angle));
  side.lookAt(aim);side.updateMatrixWorld(true);
  let frame,model,interrupt,initial,pressed;
  window.take=(style,stop=false)=>{
    // Film the same breath, gaze and fluke position in every take.
    // Loading a more detailed cup must not change the animation clock.
    cat.freeze();
    window.resetExposureSeed();
    cat.releaseInputs();cat.reset();cat.options({cup:true,deskKit:{layout:'87',cupStyle:style}});
    cat.state.tailPhase=2;
    cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=cat.state.nextLean=Infinity;
    cat.step(.85);frame=0;interrupt=stop;pressed=false;
    if(stop)K.cup.group.position.x-=.21;
    model=K.cup.model;initial=K.cup.group.position.clone();
    if(model.name!=='drink-'+style)throw Error(model.name);
    cat.test('drink');
  };
  window.advance=(target,check)=>{
    while(frame<target){
      if(interrupt && frame===124){cat.key('KeyG',true);cat.key('KeyG',false);}
      cat.step(1/60);frame++;
      if(interrupt && K.keyboard.resolve('KeyG').down){
        if(K.cup.carried)throw Error('Pressed before the cup landed');
        pressed=true;
      }
      if(check && (K.cup.model!==model||K.cup.opacity!==1||!K.cup.group.visible))
        throw Error(model.name+' changed on frame '+frame);
      if(check && frame>=402 && (K.cup.carried||K.cup.group.position.distanceTo(initial)>.0001))
        throw Error('Cup did not return');
      if(interrupt && frame>=402 && !pressed)throw Error('Missed the G key');
    }
  };
  window.view=(cam=K.camera)=>{
    // The silhouette pass also invokes renderer.render on two offscreen scenes.
    const quiet=r.render;r.render=render;
    try{render(K.scene,cam);return r.domElement;}finally{r.render=quiet;}
  };
  window.observer=side;
  window.still=(at,check,crop)=>{
    advance(at,check);
    const scene=view();
    if(!crop)return scene.toDataURL();
    // The moving crop follows the rigid body. All cups use the same pixel scale.
    const center=K.cup.group.localToWorld(K.V(0,K.cup.group.userData.top*.5,0)).project(K.camera);
    const image=document.createElement('canvas');image.width=288;image.height=282;
    const x=Math.min(size-image.width,Math.max(0,Math.round((1+center.x)*size/2)-144));
    const y=Math.min(size-image.height,Math.max(0,Math.round((1-center.y)*size/2)-158));
    image.getContext('2d').drawImage(scene,-x,-y);
    return image.toDataURL();
  };
  return DeskObjects.cups;
}

// Draw only captions and page furniture. No retouching or pose-dependent scaling.
function paper(){
  const ink='#302735',muted='#736359',rust='#a73e27',green='#286455',line='#d9cbbb',ground='#fcf9f2';
  const c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false});
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  function print(s,x,y,sz,color=ink,weight=560,align='left'){
    g.font=weight+' '+sz+'px "PingFang SC","Hiragino Sans GB",sans-serif';
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;
    const w=g.measureText(s).width;
    if(align==='left'&&x+w>c.width-24)throw Error('Caption overrun '+s);
    g.fillText(s,x,y);
  }
  const image=async src=>{const p=new Image();p.src=src;await p.decode();return p;};
  function init(w,h){c.width=w;c.height=h;rect(0,0,w,h,ground);}
  function heading(w,s,subtitle){
    print('墨爪   /   19      蓝色大肥鱼',58,58,30,rust,600);
    print(s,58,135,62,ink,680);
    print(subtitle,w-58,135,31,muted,480,'right');
    rect(58,199,w-116,2,line);
  }
  window.layout=async({panels,variants,labels,styles})=>{
    const links=[];
    if(panels){
      const w=4680;
      init(w,3086);
      heading(w,'从桌面到手里，再放回原位','87 键布局    /    固定机位和比例    /    横向按时间排列');
      const phases=['起始','伸手','移杯','喝水','放下','回到桌前'];
      labels.forEach((t,i)=>{
        const x=386+i*706;
        print(phases[i],x,269,41,ink,610);
        print(t,x+648,269,33,muted,500,'right');
      });
      for(const [index,row]of panels.entries()){
        const y=328+index*670,color=index?green:rust;
        rect(58,y-4,w-116,646,index%2?'#eee7dc':'#f4eee4');
        print(index?'本次':'修改前',101,y+232,36,color,610);
        print(row.name,101,y+312,42,ink,660);
        print(row.hint,101,y+395,30,muted,480);
        for(const [i,url]of row.photos.entries()){
          const source=await image(url);
          g.drawImage(source,94,52,694,638,366+i*706,y,694,638);
          // An unrendered outline pass can leave a solid rectangle in place
          // of the character, even when the hands and rig have passed.
          const pixels=g.getImageData(576+i*706,y+224,260,214).data;
          let lights=0,darks=0;
          for(let j=0;j<pixels.length;j+=4){
            lights+=pixels[j]>202;darks+=pixels[j]<104;
          }
          if(lights<800||darks<800)throw Error('Incomplete shot '+row.name+' '+i);
        }
      }
      print('从动作开始计时，按每秒 60 次推进。前两行使用相同的桌面设置。',58,3029,30,muted,480);
    }else{
      const w=2928;
      init(w,2264);
      heading(w,'桌上的十五款杯子','每组由左至右    桌面  /  移杯  /  入口');
      for(const [i,[style,frames]]of Object.entries(variants).entries()){
        const x=64+(i%3)*952,y=254+Math.floor(i/3)*398;
        links.push({target:style,label:styles[style],rect:[x,y-25,340,72]});
        print(String(i+1).padStart(2,'0'),x,y+10,30,rust,600);
        print(styles[style],x+74,y+10,37,ink,620);
        for(const [j,f]of frames.entries()){
          rect(x+j*300,y+61,288,282,'#f1eadf');
          g.drawImage(await image(f),x+j*300,y+61);
        }
      }
      print('跟随杯身截取局部，保持相同的像素比例。',64,2214,27,muted,480);
    }
    return {url:c.toDataURL(),links};
  };
  window.pair=async({start,previous,expected,at,label,hint,stamp,n,total,stop})=>{
    if(start)init(1920,1080);
    const compare=!!previous;
    rect(0,0,1920,1080,ground);
    print('墨爪    /    19    蓝色大肥鱼',58,50,26,rust,620);
    print(label,58,114,46,ink,660);print(hint,548,114,28,muted,470);
    print(stamp,1862,50,28,muted,540,'right');
    rect(58,163,1804,2,line);
    advance(at,true);
    for(const [i,x]of [66,990].entries()){
      rect(x,180,864,864,'#f4eee4');
      const exposure=i?(compare?view():view(observer)):compare?await image(previous):view();
      if(expected && i===Number(compare) && exposure.toDataURL()!==expected)
        throw Error(label+' changed between the still and movie at sample '+at);
      g.drawImage(exposure,x,180);
      const side=compare?(i?'本次':'修改前'):(i?'左侧 64°':'桌面');
      print(side,x+18,222,28,compare&&!i?rust:green,610);
    }
    rect(66,1055,1788,5,line);rect(66,1055,Math.round((n+1)*1788/total),5,green);
    if(stop){
      const left=66+1788*70/total;
      rect(Math.round(left),1048,4,18,rust);
      if(at>124 && at<190)print('收到 G',1830,222,30,rust,630,'right');
    }
    return c.toDataURL();
  };
}

function encodeMovie(temp){
  const name='InkPaw-Blue-Set-Down.mp4';
  const meta=path.join(temp,'chapters.txt');
  fs.writeFileSync(meta,';FFMETADATA1\n'+chapters.map(([,name],i)=>
    '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+i*count+'\nEND='+(i+1)*count+'\ntitle='+name+'\n').join(''));
  const file=path.join(temp,name);
  execFileSync('ffmpeg',['-nostdin','-loglevel','error','-threads','2','-framerate',String(fps),
    '-i',path.join(temp,'%d.png'),'-f','ffmetadata','-i',meta,'-map','0:v','-map_chapters','1','-an',
    '-c:v','libx264','-pix_fmt','yuv420p','-threads','3','-preset','fast','-crf','15','-g',String(fps),
    '-force_key_frames',chapters.map((_,i)=>i*count/fps).join(','),'-movflags','+faststart',file]);
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_chapters','-of','json',file]));
  const video=probe.streams[0];
  assert.deepEqual([video.width,video.height,+video.nb_frames],[1920,1080,chapters.length*count]);
  assert.deepEqual(probe.chapters.map(c=>c.tags.title),chapters.map(c=>c[1]));
  fs.copyFileSync(file,path.join(out,name));
  console.log(name,video.nb_frames+' frames at '+fps+' fps');
}

async function main(){
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[],temp=fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-cups-'));
  fs.mkdirSync(out,{recursive:true});
  const time=n=>Math.max(0,n*2-14);
  const digest=data=>createHash('sha256').update(data).digest('hex');
  const plates={};
  async function render(page,id,data){
    const {url,links}=await page.evaluate(input=>layout(input),data);
    const bytes=encode(url);
    fs.writeFileSync(path.join(out,id+'.png'),bytes);
    plates[id]={png:digest(bytes),links};
  }
  async function session(dir){
    const page=await browser.newPage({viewport:{width:560,height:560}});
    page.on('pageerror',err=>errors.push(err.message));
    if(dir!==web)await serveFigures(page,dir);
    await page.addInitScript(()=>{
      let seed=2315;
      performance.now=()=>400;
      window.resetExposureSeed=()=>{seed=2315;};
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(dir,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step&&K.cat?.art?.mesh);
    const styles=await page.evaluate(studio,size);
    return {page,styles};
  }
  // The plate includes two instants between 30 fps frames. Visit those
  // ticks on the same simulation clock instead of replaying a second sip.
  const left=[];
  async function record(page,style,chapter){
    const photos=[],old=chapter<0,stop=style==='rover';
    await page.evaluate(data=>take(data.style,data.stop),{style,stop});
    const capture=at=>page.evaluate(({at,old})=>still(at,!old,false),{at,old});
    if(!values.movie){
      for(const tick of steps)photos.push(await capture(tick));
      if(!old)await page.evaluate(tick=>advance(tick,true),time(count-1));
      return {style,photos};
    }
    for(let n=0;n<count;n++){
      const at=time(n);
      while(photos.length<steps.length && steps[photos.length]<=at){
        photos.push(await capture(steps[photos.length]));
      }
      const expected=photos[steps.indexOf(at)];
      if(old){
        left.push(expected||await capture(at));
        continue;
      }
      const [,name,hint]=chapters[chapter];
      const frame=await page.evaluate(params=>pair(params),{start:n===0,previous:chapter?null:left[n],expected,at,
        label:number(chapter+1)+'    '+name,hint,stamp:number(chapter+1)+'   /   '+number(chapters.length),n,total:count,stop});
      fs.writeFileSync(path.join(temp,(chapter*count+n)+'.png'),encode(frame));
    }
    assert.equal(photos.length,steps.length);
    console.log('Filmed',old?'previous':style,count);
    return {style,photos};
  }
  try{
    const old=await session(before);
    const panels=[{...await record(old.page,'classic',-1),hint:'端起后变蓝'}];
    await old.page.close();
    const {page,styles}=await session(web);
    await page.evaluate(paper);
    const notes=['叶子一直在','杯垫留在桌上','吸管朝向嘴边'];
    for(const [index,description]of notes.entries()){
      const [style]=chapters[index];
      const panel=await record(page,style,index);
      panels.push({...panel,hint:description});
    }
    panels.forEach(p=>p.name=styles[p.style]);
    assert.equal(Object.keys(styles).length,15,'Update the three-column contact sheet for new styles');
    await render(page,'Blue-Drink',{panels,labels:steps.map(i=>(i/60).toFixed(2)+' 秒')});
    const variants={};
    for(const style of Object.keys(styles))variants[style]=await page.evaluate(style=>{
      take(style);
      return [0,78,125].map(i=>still(i,true,true));
    },style);
    await render(page,'cup-variants',{variants,styles});
    console.log('Desk and sip',Object.keys(styles).length,'styles');
    if(values.movie)await record(page,'rover',3);
    assert.deepEqual(errors,[]);
    await browser.close();
    if(values.movie){
      encodeMovie(temp);
      plates.movie=digest(fs.readFileSync(path.join(out,'InkPaw-Blue-Set-Down.mp4')));
    }
    fs.writeFileSync(path.join(out,'cup-scenes.json'),JSON.stringify(plates)+'\n');
  }finally{await browser.close();fs.rmSync(temp,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
