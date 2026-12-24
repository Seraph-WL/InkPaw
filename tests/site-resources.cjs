// Exercise the public, same-origin site (including a real WebGL context loss).
'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict');
const server=require('./site-server.cjs');
async function cycle(element){
  const canvas=element.matches('canvas') ? element : element.querySelector('canvas');
  const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
  const control=gl?.getExtension('WEBGL_lose_context');
  if(!control)throw Error('This test needs a WebGL context with loss simulation');
  const lost=new Promise(resolve=>canvas.addEventListener('webglcontextlost',()=>resolve(),{once:true}));
  const back=new Promise(resolve=>canvas.addEventListener('webglcontextrestored',()=>resolve(),{once:true}));
  control.loseContext();
  await lost;
  await new Promise(resolve=>setTimeout(resolve,100));
  control.restoreContext();
  await Promise.race([back,new Promise((_,reject)=>setTimeout(()=>reject(Error('context not restored')),7000))]);
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const p=await browser.newPage({locale:'zh-CN',viewport:{width:1360,height:900}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      const listeners=new WeakMap(),add=HTMLCanvasElement.prototype.addEventListener;
      HTMLCanvasElement.prototype.addEventListener=function(type,listener,options){
        if(type==='webglcontextrestored' && !options?.once)listeners.set(this,(listeners.get(this)||0)+1);
        return add.call(this,type,listener,options);
      };
      window.countHandlers=c=>listeners.get(c)||0;
    });
    await p.goto('http://127.0.0.1:'+server.address().port+'/InkPaw/');
    await p.waitForSelector('#play-card.webgl-live');
    await p.locator('#press').scrollIntoViewIfNeeded();
    await p.waitForSelector('#press canvas:visible');
    const stage=p.locator('#press canvas');
    const listeners=await stage.evaluate(c=>window.countHandlers(c));
    for(let round=0;round<2;round++){
      const result=await p.evaluate(()=>{
        // Listen to real Three disposal events while cycling the whole type drawer.
        const build=DeskObjects.typeCase;
        let current,retired=0,draws=0;
        const check=(ok,msg)=>{if(!ok)throw Error(msg);};
        const clear=document.querySelector('#type-clear');
        clear.click();
        try{
          DeskObjects.typeCase=(...args)=>{
            if(current)current();
            const model=build(...args),assets=new Set(),got=new Set();
            model.traverse(o=>{
              if(!o.isMesh)return;
              assets.add(o.geometry);
              for(const m of [].concat(o.material)){
                assets.add(m);if(m.map)assets.add(m.map);
              }
            });
            for(const r of assets)r.addEventListener('dispose',ev=>got.add(ev.target));
            current=()=>{
              check(assets.size===got.size,'unreleased type case');
              for(const a of assets)if(a.isCanvasTexture)check(a.image.width===0 && a.image.height===0,'glyph surface retained');
              retired+=assets.size;
            };
            draws++;
            return model;
          };
          const glyphs=[...document.querySelectorAll('#type-list button')];
          for(const key of glyphs)key.click();
          clear.click();
          current();
          check(draws===136,'did not redraw all 136 glyphs');
          check(document.querySelector('#press canvas').hidden,'empty press still mounted');
        } finally {DeskObjects.typeCase=build;}
        for(const key of [...document.querySelectorAll('#type-list button')].slice(0,3))key.click();
        return {draws,retired};
      });
      console.log('Type case',round+1,result);
      await p.click('#press');
      await stage.evaluate(cycle);
      await stage.waitFor({state:'visible',timeout:6000});
      assert.equal(await stage.evaluate(c=>window.countHandlers(c)),listeners,'stacked WebGL handlers');
      assert.equal(await p.textContent('#type-count'),'3/3');
      assert(await p.isEnabled('#press'));
    }
    await p.locator('#play-card').scrollIntoViewIfNeeded();
    const hero=await (await p.locator('#live-frame').elementHandle()).contentFrame();
    const shell=await hero.evaluate(()=>{
      const root=K.mouseProp.group;
      const group=root.getObjectByName('Wireless mouse shell');
      const bounds=new THREE.Box3(),offset=K.V();
      group.updateWorldMatrix(true,true);
      const local=root.matrixWorld.clone().invert();
      group.traverseVisible(m=>{
        if(!m.isMesh)return;
        const p=m.geometry.attributes.position;
        for(let i=0;i<p.count;i++)bounds.expandByPoint(offset.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).applyMatrix4(local));
      });
      const size=bounds.getSize(K.V());
      return {visible:root.visible,active:group.visible,x:size.x,z:size.z,wired:'cable' in K.mouseProp};
    });
    assert(shell.visible&&shell.active&&!shell.wired&&shell.x>0&&shell.z>0&&shell.x<.55&&shell.z<.65,
      'Hero mouse geometry '+JSON.stringify(shell));
    for(let i=0;i<2;i++){
      await hero.locator('canvas').first().evaluate(cycle);
      await p.waitForSelector('#play-card.webgl-live',{timeout:6000});
      await p.click('[data-act=thinking]');
      await hero.waitForFunction(()=>K.scene.getObjectByName('readingGlasses')?.visible,null,{timeout:6000});
      await p.click('[data-act=idle]');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS · press and hero restored twice, 272 glyph changes, no old handlers');
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
