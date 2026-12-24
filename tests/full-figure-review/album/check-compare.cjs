// Verify the generated page directly from disk, with all networking off.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function check(out){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-gpu']});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:1366,height:768}});
    await p.context().setOffline(true);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
    p.on('requestfailed',r=>errors.push(r.url()));
    await p.goto(pathToFileURL(path.join(out,'compare.html')).href);
    const ready=async (id,lens)=>p.waitForFunction(([id,lens])=>
      document.querySelector('#pets [aria-pressed=true]')?.dataset.id===id&&
      document.querySelector('#angles [aria-pressed=true]')?.dataset.lens===lens&&
      document.querySelector('#stage[aria-busy=false]'),[id,lens],{timeout:5000});
    await ready('ragdoll','portrait');
    const geometry=()=>p.evaluate(()=>['before','current'].map(k=>{
      const {x,y,width,height}=document.querySelector('#'+k+' img').getBoundingClientRect();
      return [x,y,width,height];
    }));
    const move=async (from,to)=>{
      const {x,y,width,height}=await p.locator('#stage').boundingBox();
      await p.mouse.move(x+width*from,y+height/2);
      await p.mouse.down();
      await p.mouse.move(x+width*to,y+height/2,{steps:3});
      await p.mouse.up();
    };
    await move(.5,.27);
    assert.equal(await p.getAttribute('#split','aria-valuenow'),'27');
    for(const [key,value]of [['End','100'],['Home','0'],['ArrowRight','1']]){
      await p.keyboard.press(key);
      assert.equal(await p.getAttribute('#split','aria-valuenow'),value);
    }
    await p.click('[data-cut="50"]');
    for(const n of [1,2]){
      await p.click('[data-zoom="'+n+'"]');
      const [start]=await geometry();
      await move(.3,.19);
      const [a,b]=await geometry();
      assert.deepEqual(a,b);
      assert.deepEqual(a.slice(2),[1024*n,1024*n]);
      assert(a[0]<start[0],'The shared frame must pan');
    }
    await p.click('[data-zoom="1"]');
    // Away from the handle every pixel must match the corresponding solo view.
    const images=[];
    for(const cut of [100,0,50]){
      await p.click('[data-cut="'+cut+'"]');
      images.push((await p.locator('#stage').screenshot()).toString('base64'));
    }
    const mismatch=await p.evaluate(require('./split-pixels.cjs'),{images});
    assert.equal(mismatch.count,0);assert(mismatch.changes>100);
    await p.click('[data-zoom="0"]');
    const bg=()=>p.locator('#stage').evaluate(el=>getComputedStyle(el).backgroundColor);
    const light=await bg();
    await p.click('#theme button:last-child');
    assert.notEqual(await bg(),light);
    await p.click('#crop');
    assert.equal(await p.getAttribute('#crop','aria-pressed'),'false');
    await p.click('#art');
    await p.waitForSelector('#original[open]');
    await p.keyboard.press('Escape');
    const ids=await p.locator('#pets button').evaluateAll(list=>list.map(el=>el.dataset.id));
    const sleep=['loaf','pillow','haunch','curl'];
    const neck=['bib','bust','profile'],walk=['step','passing','away'];
    const sequences=[neck,walk,sleep];
    const views=['portrait','desktop','front','face','left','right','turn','three','back','above',...neck,...walk,...sleep];
    assert.equal(new Set(ids).size,19);
    assert.deepEqual(await p.evaluate(()=>Object.values(series)),sequences);
    const sources=new Set(),framing=new Map();
    for(const id of ids)for(const lens of views){
      const hash=id+'/'+lens;
      await p.evaluate(hash=>{location.hash=hash;},hash);
      await ready(id,lens);
      const [a,b]=await geometry();
      assert.deepEqual(a,b,hash);assert(a[2]===a[3]&&a[2]>0,hash);
      const sequence=sequences.find(keys=>keys.includes(lens));
      if(sequence?.[0]===lens)framing.set(id,a);
      if(sequence)assert.deepEqual(a,framing.get(id),hash+' changed the sensor window');
      const file=id+'-'+lens+'.png';
      const paths=await p.evaluate(async()=>{
        const images=['#before img','#current img','#reference img'].map(s=>document.querySelector(s));
        await Promise.all(images.map(im=>im.decode()));
        return images.map(im=>im.getAttribute('src'));
      });
      assert.deepEqual(paths,['renders/before/'+file,'renders/current/'+file,'renders/original/'+id+'.png']);
      sources.add(file);
    }
    assert.equal(sources.size,19*20);
    await p.click('[data-zoom="2"]');
    const last=ids.at(-1);
    for(const sequence of sequences){
      await p.click('[data-lens="'+sequence[0]+'"]');
      await ready(last,sequence[0]);
      await move(.29,.19);
      const panned=await geometry();
      for(const lens of sequence.slice(1)){
        await p.click('[data-lens="'+lens+'"]');
        await ready(last,lens);
        assert.deepEqual(await geometry(),panned,lens);
      }
    }
    await p.click('[data-zoom="0"]');
    // Registration must survive both a lens change and panning at 2x.
    // Check the visible DOM, including any subpixel CSS rounding.
    async function registered(id,prior=false){
      const pair=await p.evaluate(()=>{
        const mark=(layer,eyes)=>{
          const image=document.querySelector('#'+layer+' img'),box=image.getBoundingClientRect();
          const sx=box.width/image.naturalWidth,sy=box.height/image.naturalHeight;
          const [a,b]=eyes;
          return {src:image.getAttribute('src'),ratio:sx/sy,width:sx*(b[0]-a[0]),
            x:box.left+sx*(a[0]+b[0])/2,y:box.top+sy*(a[1]+b[1])/2};
        };
        return [mark('before',pet.eyes),mark('current',lens==='baseline'?pet.prior:pet.pupils)];
      });
      const [art,portrait]=pair;
      assert(art.src.endsWith('/renders/original/'+id+'.png'));
      assert.equal(portrait.src,'renders/'+(prior?'before':'current')+'/'+id+'-portrait.png');
      assert(Math.abs(art.ratio-1)<.001 && Math.abs(portrait.ratio-1)<.001 && art.width>5,id);
      for(const axis of ['x','y','width'])
        assert(Math.abs(art[axis]-portrait[axis])<.1,id+' misaligned '+axis);
      assert.equal(await p.innerText('[data-cut="0"]'),prior?'修改前':'修改后');
      assert.match(await p.getAttribute('#split','aria-valuetext'),prior?/原画.*修改前/:/原画.*修改后/);
      return art;
    }
    await p.click('[data-lens="aligned"]');
    for(const id of ids){
      await p.click('[data-id="'+id+'"]');
      await ready(id,'aligned');
      const anchor=await registered(id);
      await p.click('[data-lens="baseline"]');
      await ready(id,'baseline');
      assert.deepEqual(await registered(id,true),anchor);
      await p.click('[data-lens="aligned"]');
      await ready(id,'aligned');
    }
    await p.click('[data-zoom="2"]');
    await move(.29,.19);
    await move(.5,.35);
    const anchor=await registered(last);
    for(const lens of ['baseline','aligned']){
      await p.click('[data-lens="'+lens+'"]');
      await ready(last,lens);
      assert.deepEqual(await registered(last,lens==='baseline'),anchor);
      assert.equal(await p.getAttribute('#split','aria-valuenow'),'35');
    }
    await p.click('[data-zoom="0"]');
    await p.click('[data-lens="portrait"]');
    await ready(ids.at(-1),'portrait');
    assert.equal(await p.innerText('[data-cut="100"]'),'修改前');
    for(const [width,height]of [[390,844],[320,620]]){
      await p.setViewportSize({width,height});
      await p.click('[data-id="ragdoll"]');
      await p.click('[data-lens="right"]');
      await ready('ragdoll','right');
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
      assert((await p.locator('#stage').boundingBox()).height>=210,'Not enough room to compare on mobile');
      await p.click('#mobileArt');
      await p.click('#original button');
      await p.click('[data-id="maine"]');
      await ready('maine','right');
      for(const key of ['profile','away']){
        await p.click('[data-lens="'+key+'"]');
        await ready('maine',key);
      }
      await p.click('[data-lens="haunch"]');
      await ready('maine','haunch');
      await p.click('[data-lens="baseline"]');
      await ready('maine','baseline');
      await registered('maine',true);
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
    }
    assert.deepEqual(errors,[]);
    console.log('Offline viewer passed:',ids.length,'characters,',sources.size,'image pairs,',2*ids.length,'registered comparisons,',mismatch.count,'split pixel mismatches');
  }finally{await browser.close();}
}

const {values,positionals}=parseArgs({allowPositionals:true,options:{out:{type:'string'}}});
const dir=values.out||positionals[0];
assert(dir,'Usage: node tests/full-figure-review/album/check-compare.cjs <cast directory>');
check(path.resolve(dir)).catch(error=>{console.error(error);process.exitCode=1;});
