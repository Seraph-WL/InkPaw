// Cut fixed, chapter-relative samples from the actual four-view movies.
// node tests/full-figure-review/album/closeups.cjs [--out build/cast-review] [--ids inkpaw,ragdoll]
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {parseArgs}=require('node:util');
const release=require('./watch-release.cjs');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const cameras=['桌面','左侧','右侧','背面'];
const angles=['desk','left','right','back'];

// Coordinates below refer to ONE 896 px view, before the 2 by 2 mosaic.
// One-based frame numbers include the still lead, just as in watch.html.
function studies(id){
  const blue=id==='deepseekChan',dog=id==='spaniel';
  const space=[8,13,16,22,31];
  return [
    ['groom',0,blue?[15,21,32,53,70]:dog?[18,28,36,61,74]:[20,29,47,57,68],
      blue?[78,44,814,640]:dog?[100,22,784,680]:[180,74,612,540],blue?'手背蹭脸':dog?'擦脸':'洗脸'],
    ['space',0,space,blue?[94,184,802,654]:[92,352,780,434],'按空格'],
    ['space',2,space,blue?[90,160,608,544]:[68,288,788,462],'按空格'],
    blue?['drink',1,[28,39,50,87,145],[176,124,526,558],'端杯喝水']:
      ['drink',1,dog?[16,30,43,72,178]:[16,27,40,97,187],[0,112,896,660],'喝水'],
    ['resting',1,[15,28,43,77,100],[0,114,896,654],'趴着歇会'],
    ['sleeping',1,[15,28,43,77,103],[0,114,896,654],blue?'枕臂入睡':'枕爪入睡'],
    ['sidelying',3,[16,35,60,117,158],[22,85,852,741],'侧身蜷睡'],
    ['wake',1,[88,94,97,101,111],[0,0,896,743],'睡醒起身']
  ];
}

function extract(folder,dir,pet,row,size,fps){
  const [action,camera,nums,crop]=row;
  const shot=pet.shots.find(s=>s.action===action);
  assert(shot&&nums[0]>=1&&nums.at(-1)<=shot.count,pet.id+' / '+action);
  const start=shot.start+nums[0]-1;
  // H.264 4:2:0 crop boundaries lie on the chroma grid.
  const [left,top,w,h]=crop.map(n=>2*Math.floor(n*size/(896*2)));
  assert(left+w<=size&&top+h<=size);
  const x=left+size*(camera%2),y=top+size*Math.floor(camera/2);
  const select=nums.map(n=>'eq(n\\,'+(n-nums[0])+')').join('+');
  const filter='select='+select+',crop='+[w,h,x,y].join(':');
  execFileSync('ffmpeg',['-loglevel','error','-nostdin','-threads','2','-ss',(start/fps).toFixed(8),
    '-i',path.join(folder,pet.movie),'-t',((nums.at(-1)-nums[0]+1.5)/fps).toFixed(8),
    '-filter_threads','1','-vf',filter,'-fps_mode','passthrough','-compression_level','2',
    '-frames:v',String(nums.length),'-y',path.join(dir,'%d.png')]);
  return nums.map((_,j)=>{
    const file=path.join(dir,(j+1)+'.png');
    const bytes=fs.readFileSync(file);
    fs.unlinkSync(file);
    return 'data:image/png;base64,'+bytes.toString('base64');
  });
}

function setup({name,number,rows}){
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false});
  const paper='#faf7f1',text='#30262a',rust='#9a422b',taupe='#74645e',rule='#d5c8bc',side=506,left=312,pad=60;
  const fill=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  const label=(x,y,t,px,weight=520,c=text,align='left')=>{
    g.font=weight+' '+px+'px "PingFang SC","Hiragino Sans GB",sans-serif';
    g.textBaseline='middle';g.textAlign=align;g.fillStyle=c;g.fillText(t,x,y);
  };
  const widths=side+12,inner=left+5*widths-12,heights=rows.map(([,,,[,,w,h]])=>Math.round(side*h/w));
  canvas.width=inner+pad;canvas.height=197+heights.reduce((s,v)=>s+v+76,0)+95;
  fill(0,0,canvas.width,canvas.height,paper);g.imageSmoothingQuality='high';
  label(pad,82,'墨爪',53,730,rust);label(pad+133,86,'INKPAW',34,600,rust);
  fill(pad+324,53,2,56,rule);label(pad+375,83,name+'的动作近景',48,650);
  label(inner,86,'四视角实拍取帧　·　24 帧／秒　·　'+number,30,540,taupe,'right');
  fill(pad,150,canvas.width-2*pad,2,rule);
  label(pad,canvas.height-62,'帧号从每段的第一帧算起，可在「四视角回放」中按帧复看。同一行保持裁切和倍率固定，按空格的两排画面逐帧对应。',27,490,taupe);
  let y=180;
  window.put=async ({i,title,from,pics,num})=>{
    const h=heights[i],links=[];
    label(pad,y+h/2-13,title,39,640);
    label(pad,y+h/2+47,from,30,530,rust);
    for(const [j,png] of pics.entries()){
      const img=new Image();img.src=png;await img.decode();
      const x=left+j*widths;
      g.drawImage(img,x,y,side,h);
      label(x+side/2,y+h+32,'第 '+num[j]+' 帧',25,520,taupe,'center');
      // Keep just the caption clickable. The pictures are for zoom/pan.
      links.push({frame:num[j],rect:[x,y+h,side,63]});
    }
    y+=h+76;fill(pad,y-13,inner-pad,1.5,rule);
    return links;
  };
  window.exportImage=()=>canvas.toDataURL().split(',')[1];
}

async function main(){
  const {values}=parseArgs({options:{out:{type:'string'},ids:{type:'string'}}});
  const folder=path.resolve(values.out||path.join(__dirname,'../../../build/cast-review'));
  const pageHTML=fs.readFileSync(path.join(folder,'watch.html'),'utf8');
  const {size,fps,pets}=JSON.parse(pageHTML.match(/<script[^>]*id="bank"[^>]*>(.*?)<\/script>/s)[1]);
  assert(fps===24&&[512,704,896].includes(size),'Expected 24 fps four-view movies');
  const ids=values.ids?.split(',').map(s=>s.trim())||pets.map(p=>p.id);
  assert(ids.length>0&&new Set(ids).size===ids.length,'Check --ids');
  const hashes=JSON.parse(fs.readFileSync(path.join(folder,release.cache),'utf8'));
  const map=path.join(folder,'motion-frames.json');
  const frames=fs.existsSync(map)?JSON.parse(fs.readFileSync(map,'utf8')):{};
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'inkpaw-frames-'));
  try{
    for(const id of ids){
      const pet=pets.find(p=>p.id===id);
      assert(pet&&/^[a-zA-Z0-9]+$/.test(id)&&path.basename(pet.movie)===pet.movie,'Missing movie '+id);
      const page=await browser.newPage({locale:'zh-CN'});
      const rows=studies(id),links=[];
      await page.evaluate(setup,{name:pet.name,number:pet.number,rows});
      for(const [i,row] of rows.entries()){
        const [action,camera,num,,title]=row;
        const pics=extract(folder,dir,pet,row,size,fps);
        const from=cameras[camera];
        const cells=await page.evaluate(data=>put(data),{i,title,num,pics,from});
        for(const {frame,rect} of cells)links.push({
          rect,label:title+' · '+from+' · 第 '+frame+' 帧',target:[id,action,angles[camera],frame].join('/')
        });
      }
      const image=Buffer.from(await page.evaluate(()=>exportImage()),'base64');
      fs.writeFileSync(path.join(folder,'motion-'+id+'.png'),image);
      frames[id]={movie:hashes[id].hash,png:createHash('sha256').update(image).digest('hex'),links};
      fs.writeFileSync(map,JSON.stringify(frames)+'\n');
      await page.close();
      console.log(id,rows.length*5,'frames');
    }
  }finally{
    fs.rmSync(dir,{recursive:true,force:true});
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
