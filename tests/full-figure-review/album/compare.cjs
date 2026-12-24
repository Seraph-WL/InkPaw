// Run after cast.cjs --before ... --out DIR. The HTML reads only local PNGs.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {parseArgs}=require('node:util');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
// The signed desktop bundle contains the models but omits the reference PNGs.
const web=path.resolve(__dirname,'../../../companion/web');
const sleep={loaf:'趴下斜后',pillow:'入睡侧面',haunch:'入睡背面',curl:'侧身蜷睡'};
const neckline={bib:'头颈正面',bust:'斜侧 43°',profile:'侧面 90°'};
const stride={step:'转身起步',passing:'侧向经过',away:'背向镜头'};
const views={portrait:'脸部',desktop:'桌面',front:'正面',face:'正面微俯',left:'左侧',right:'右侧',
  turn:'右前 43°',three:'侧后 141°',back:'背面',above:'俯视',...neckline,...stride,...sleep};

// Use the union of both silhouettes. Cropping each version separately
// would hide changes in height, eye position and the width of the hips.
async function bounds(urls){
  const images=await Promise.all(urls.map(async src=>{
    const image=new Image();image.src=src;await image.decode();return image;
  }));
  const {width,height}=images[0];
  if(images.some(img=>img.width!==1024||img.height!==1024))
    throw Error('Expected 1024 × 1024 frames');
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  for(const image of images)ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,width,height).data;
  let l=width,r=0,t=height,b=0;
  for(let y=0,i=3;y<height;y++)for(let x=0;x<width;x++,i+=4)if(rgba[i]){
    l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);
  }
  if(r<=l||b<=t)throw Error('Empty frame group');
  return [(l+r)/2,(t+b)/2,r-l,b-t];
}

async function build(out){
  const dir=path.join(out,'renders');
  const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
  const old=read('before/cast.json'),now=read('current/cast.json');
  const ids=Object.keys(now);
  assert.equal(ids.length,19);
  assert.deepEqual(Object.keys(old).sort(),ids.slice().sort());
  const art=path.join(dir,'original');
  fs.mkdirSync(art,{recursive:true});
  const guides=new Map(read('pupils.json').map(({id,original})=>[id,original]));
  // Use the same registrations as the static split portraits.
  assert.equal(guides.size,ids.length);
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
  const pets=[];
  try{
    const page=await browser.newPage();
    await page.context().setOffline(true);
    for(const [i,id]of ids.entries()){
      assert.match(id,/^[a-zA-Z0-9]+$/);
      const {name,pupils}=now[id],frames={};
      const original=path.join(web,'pet-art',id+'.png');
      fs.copyFileSync(original,path.join(art,id+'.png'));
      const urls=lens=>['before','current'].map(version=>'data:image/png;base64,'+
        fs.readFileSync(path.join(dir,version,id+'-'+lens+'.png')).toString('base64'));
      // Each sequence shares a sensor window. The close-ups already
      // frame the shoulders, with the torso extending below the crop.
      for(const sequence of [sleep,stride]){
        const window=await page.evaluate(bounds,Object.keys(sequence).flatMap(urls));
        for(const key of Object.keys(sequence))frames[key]=window;
      }
      for(const key of Object.keys(neckline))frames[key]=[512,512,1024,1024];
      for(const lens of Object.keys(views)){
        if(frames[lens])continue;
        const frame=await page.evaluate(bounds,urls(lens));
        if(lens==='portrait'){
          // Both sets of projected pupils define a single focus point.
          // Never move one face to make the eyes coincide with the other.
          const eyes=[...old[id].pupils,...pupils];
          const center=k=>Math.round(eyes.reduce((sum,p)=>sum+p[k],0)/eyes.length);
          const [offset,w,h]=id==='deepseekChan'?[-111,700,775]:
            id==='spaniel'?[10,780,664]:[-24,556,492];
          frames[lens]=[center(0),center(1)+offset,w,h];
        }else frames[lens]=lens==='desktop'?[512,512,1024,1024]:frame;
      }
      const eyes=guides.get(id);
      assert(eyes && eyes[1][0]>eyes[0][0],id+' original pupils');
      pets.push({id,name,number:String(i+1).padStart(2,'0'),frames,eyes,pupils,prior:old[id].pupils});
    }
  }finally{await browser.close();}
  const template=fs.readFileSync(path.join(__dirname,'compare.html'),'utf8');
  const series={neck:Object.keys(neckline),walk:Object.keys(stride),sleep:Object.keys(sleep)};
  const json=JSON.stringify({pets,views,series}).replace(/</g,'\\u003c');
  const file=path.join(out,'compare.html');
  fs.writeFileSync(file,template.replace('__CAST__',()=>json));
  console.log(file);
}

if(require.main===module){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{out:{type:'string'}}});
  const dir=values.out||positionals[0];
  assert(dir,'Usage: node tests/full-figure-review/album/compare.cjs <cast directory>');
  build(path.resolve(dir)).catch(error=>{console.error(error);process.exitCode=1;});
}
module.exports=build;
