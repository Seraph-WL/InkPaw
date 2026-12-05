// Exercise DOM buttons and scroll direction through the normal input handlers. Capture the
// rendered cue itself so a flipped texture, covered marker or clipped label fails the test.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try {
    const page=await browser.newPage({viewport:{width:360,height:368},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const url=pathToFileURL(path.resolve(__dirname,'../companion/web/index.html'));
    url.search='dev&bg=f8dfa8';
    await page.goto(url.href);
    await page.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.id==='inkpaw');
    await page.evaluate(()=>{cat.freeze();cat.options({language:'zh',coat:'inkpaw',festival:false});cat.step(.2);});
    async function sample(seconds) {
      return page.evaluate(seconds=>{
        cat.step(seconds);
        const cue=K.mouseProp.group.getObjectByName('mouseInputCue');
        if(!cue?.visible || !K.mouseProp.group.visible)return null;
        const rect=K.renderer.domElement.getBoundingClientRect();
        const p=cue.getWorldPosition(new THREE.Vector3()),depth=-p.clone().applyMatrix4(K.camera.matrixWorldInverse).z;
        const w=cue.scale.x*K.camera.projectionMatrix.elements[0]*rect.width/(2*depth);
        const h=cue.scale.y*K.camera.projectionMatrix.elements[5]*rect.height/(2*depth);
        p.project(K.camera);
        const x=(1+p.x)*rect.width/2-w/2,y=(1-p.y)*rect.height/2-h/2;
        // Read the pixels of the actual badge, without the moving paw or body around it.
        const c=document.createElement('canvas');c.width=Math.floor(w);c.height=Math.floor(h);
        const g=c.getContext('2d',{willReadFrequently:true});
        g.drawImage(K.renderer.domElement,x,y,w,h,0,0,c.width,c.height);
        let ink=0,blue=0,orange=0,teal=0;
        const rgba=g.getImageData(0,0,c.width,c.height).data;
        for(let i=0;i<rgba.length;i+=4){
          const [r,g,b,a]=rgba.subarray(i,i+4);if(a<175)continue;
          if(r<75 && g<83 && b<92)ink++;
          if(b>180 && b-r>70 && b-g>30)blue++;
          if(r>190 && r-g>50 && g-b>36)orange++;
          if(g>150 && g-r>60 && g-b>13)teal++;
        }
        const uv=cue.material.map.offset;
        return {index:Math.round(uv.x*2)+2*(2-Math.round(uv.y*3)),x,y,w,h,ink,blue,orange,teal,
          signature:c.toDataURL(),textures:K.renderer.info.memory.textures};
      },seconds);
    }
    const frames=process.env.MOUSE_PREVIEW_DIR;
    if(frames)fs.mkdirSync(frames,{recursive:true});
    const cases=[['left','left',0,'blue'],['right','right',1,'orange'],['middle','middle',2,'teal'],['up',-80,3,'teal'],['down',80,4,'teal']];
    const results=[];
    const frameSignatures=new Set();
    for(const [name,input,index,color] of cases) {
      if(typeof input==='string'){await page.mouse.move(270,30);await page.mouse.down({button:input});}
      else await page.evaluate(d=>window.dispatchEvent(new WheelEvent('wheel',{deltaY:d})),input);
      const drawn=await sample(.12);
      assert.equal(drawn?.index,index,name);
      assert(drawn.ink>35 && drawn[color]>=4,name+' '+JSON.stringify([drawn.ink,drawn.blue,drawn.orange,drawn.teal]));
      assert(drawn.x>=0 && drawn.x+drawn.w<=360 && drawn.h>18,name+' remains in bounds and legible');
      if(frames)await page.screenshot({path:path.join(frames,name+'.png')});
      frameSignatures.add(drawn.signature);results.push([name,Math.round(drawn.w),Math.round(drawn.h),drawn[color]]);
      if(typeof input==='string'){await page.mouse.up({button:input});assert.equal(await sample(0),null,'release clears '+name+' immediately');}
      else assert.equal(await sample(.8),null,'scroll cue clears '+name);
    }
    assert.equal(frameSignatures.size,5);
    await page.mouse.down({button:'left'});assert.equal((await sample(1.1)).index,0);
    await page.mouse.down({button:'right'});assert.equal((await sample(.1)).index,5);
    await page.mouse.up({button:'left'});assert.equal((await sample(.1)).index,1);
    await page.evaluate(()=>cat.wheel(-1));assert.equal((await sample(.12)).index,4);
    assert.equal((await sample(.65)).index,1,'still dragging after scrolling');
    await page.mouse.up({button:'right'});
    assert.equal(await sample(0),null);
    // The up can land outside the preview or inside a native context menu.
    await page.evaluate(()=>cat.mouseButton(true,1));
    assert.equal((await sample(.01)).index,1);
    await page.mouse.move(269,31);assert.equal(await sample(0),null,'unpressed pointer recovers a lost release');
    // A held click on an alternate shell shares the same sprite and texture, even when
    // wheel events repeatedly reverse. A skin or language change must keep the cue readable.
    await page.evaluate(()=>{cat.options({language:'en',deskKit:{mouse:'trackball'}});cat.mouseButton(true,1);});
    assert.equal((await sample(.1)).index,1);
    assert(await page.evaluate(()=>{
      const cue=K.mouseProp.group.getObjectByName('mouseInputCue'),map=cue.material.map;
      for(let i=0;i<36;i++){cat.wheel(i%2?1:-1);cat.step(1/60);}
      cat.mouseButton(false,1);cat.options({language:'zh',deskKit:{mouse:'classic'}});
      return cue.material.map===map && K.mouseProp.group.children.filter(o=>o.name==='mouseInputCue').length===1;
    }));
    await page.setViewportSize({width:144,height:147});
    await page.waitForFunction(()=>innerWidth===144 && K.renderer.domElement.width===144);
    await page.evaluate(()=>{cat.mouseMove(-1600,0);cat.mouseButton(true,0);});
    const small=await sample(.25);
    if(frames)await page.screenshot({path:path.join(frames,'small.png')});
    assert(small.x>=0 && small.x+small.w<=144 && small.w>=40 && small.ink>24,'visible at 40% '+JSON.stringify([small.x,small.y,small.w,small.h,small.ink]));
    await page.evaluate(()=>cat.releaseInputs());
    assert.equal(await sample(.01),null);
    await page.evaluate(()=>{cat.options({role:'keys'});cat.wheel(1);});
    assert.equal(await sample(.1),null);
    await page.evaluate(()=>{cat.options({role:'both'});cat.wheel(0);});
    assert.equal(await sample(.1),null,'horizontal-only scroll stays quiet');
    await page.evaluate(()=>{cat.mouseButton(true,3);cat.mouseButton(false,3);});
    assert.equal(await sample(.1),null,'side buttons do not behave as middle click');
    assert.deepEqual(errors,[]);
    console.log('Action / badge width / height / colored pixels',results,'min-size width',Math.round(small.w));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
