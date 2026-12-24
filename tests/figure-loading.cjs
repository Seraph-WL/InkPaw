// Exercise on-demand artwork via the same file adapter as the scene tests.
// Keep the animation clock still so a coat can be compared pixel for pixel.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

async function palette(id){
  const art=K.cat.art,renderer=K.renderer;
  const require=(ok,reason)=>{if(!ok)throw Error(id+' '+reason);};
  const choose=async definition=>{
    cat.options(definition?{coat:'custom',custom:{definition}}:{coat:id});
    await art.pending;
    require(art.mesh && art.id===id && !art.error,'failed to load');
  };
  const render=()=>{
    renderer.render(K.scene,K.camera);
    return renderer.domElement.toDataURL();
  };
  await choose();
  cat.reset();cat.step(.79);
  const root=art.mesh,original=K.cat.currentDefinition(),cheek=K.cat.coat.cheek;
  const before=render(),memory={...renderer.info.memory};
  require(original.silhouette===id,'lost silhouette');
  await choose(original);
  require(K.cat.coat.cheek===cheek && before===render(),'changed after importing the original');
  await choose({...original,colors:{...original.colors,fur:'#669ba6',nose:'#734659'}});
  require(render()!==before,'ignored pigment');
  const canvases=new Set();
  root.traverse(node=>{
    const image=node.material?.map?.image;
    if(image instanceof HTMLCanvasElement && image.width>=768)canvases.add(image);
  });
  await choose();
  require(art.mesh===root,'reloaded the same skeleton');
  for(const canvas of canvases)require(!canvas.width && !canvas.height,'retained editor canvas');
  require(render()===before,'could not undo the dye');
  require(renderer.info.memory.textures===memory.textures,'retained editing texture');
  return memory;
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}});
    const reads=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{
      if(/\/pet-art\/[^/]+\.png$/i.test(new URL(r.url()).pathname))errors.push('reference art: '+r.url());
      if(/\.(?:coat\.png|glb)$/.test(r.url()))reads.push(r.url().split('/').pop());
    });
    await page.addInitScript(()=>{
      let seed=241;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    // A JSHandle to the mesh would keep the first rig alive during the test.
    await page.waitForFunction(()=>window.cat?.step && !!K.cat?.art?.mesh);
    const ids=await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',wardrobe:'none',festival:false,privacy:true,collar:'none',
        persist:false,sleepAfter:300,tune:{nightOn:false}});
      await K.cat.art.pending;
      return ['inkpaw',...Object.keys(CatProfiles.names).filter(id=>id!=='inkpaw')];
    });
    assert.deepEqual(reads,['inkpaw-full.glb']);
    const count={};
    for(const id of ids){
      const start=reads.length;
      count[id]=await page.evaluate(palette,id);
      const expected=id==='inkpaw'?[]:[id+'.glb'];
      if(!['inkpaw','spaniel','deepseekChan'].includes(id))expected.push(id+'.coat.png');
      assert.deepEqual(reads.slice(start),expected);
    }
    const memory=await page.evaluate(async ids=>{
      const {art}=K.cat;
      let maxFigures=0,previous,closed=0;
      const usage={};
      for(let cycle=0;cycle<2;cycle++){
        for(const id of ids){
          cat.options({coat:id});
          await art.pending;
          if(art.id!==id || art.error)throw Error('switch '+id);
          // GPU counters do not include the decoded PNG in WebContent.
          const face=art.mesh.getObjectByName(id==='deepseekChan'?'Face':'Head Mesh');
          const atlas=face.material.map.image;
          if(!(atlas instanceof ImageBitmap && atlas.width>0))throw Error('no bitmap for '+id);
          if(previous){
            if(previous.width || previous.height)throw Error('previous atlas open after '+id);
            closed++;
          }
          previous=atlas;
          // Lazily uploaded closed eyelids add two geometry buffers.
          // Compare identical poses on successive passes through the cast.
          cat.reset();
          cat.state.nextBlink=cat.state.nextAct=cat.state.nextTwitch=Infinity;
          cat.step(.11);
          K.renderer.render(K.scene,K.camera);
          let n=0;
          K.scene.traverse(o=>{if(o.name==='InkPawFullFigure')n++;});
          maxFigures=Math.max(maxFigures,n);
          usage[id]??=[];
          usage[id].push({...K.renderer.info.memory});
        }
      }
      return {maxFigures,usage,closed};
    },ids);
    assert.equal(memory.maxFigures,1);
    assert.equal(memory.closed,ids.length*2-1);
    for(const [id,[a,b]] of Object.entries(memory.usage)){
      assert(b.textures<=a.textures && b.geometries<=a.geometries,'resources grew for '+id+' '+JSON.stringify([a,b]));
    }
    // Let a decoded GLB finish after another selection has replaced it.
    // The old figure must stay live during the change. An XHR can be
    // aborted, but a decode already in progress also needs a guard.
    const switched=await page.evaluate(async()=>{
      const {art}=K.cat;
      const parse=THREE.GLTFLoader.prototype.parse,original=art.mesh;
      let complete,staleAtlas;
      const decoded=new Promise(resolve=>{
        THREE.GLTFLoader.prototype.parse=function(bytes,base,loaded,failed){
          THREE.GLTFLoader.prototype.parse=parse;
          parse.call(this,bytes,base,result=>{
            result.scene.traverse(part=>{
              if(part.isMesh && part.material.map)staleAtlas=part.material.map.image;
            });
            complete=()=>loaded(result);
            resolve();
          },failed);
        };
      });
      cat.options({coat:'maine'});
      const stale=art.pending;
      await decoded;
      const retained=art.mesh===original && staleAtlas?.width>0;
      cat.options({coat:'spaniel'});
      await art.pending;
      complete();await stale;
      return [retained,art.id,!!art.error,staleAtlas?.width];
    });
    assert.deepEqual(switched,[true,'spaniel',false,0]);
    // The loader can return a scene with a missing material map when the
    // embedded image is unreadable. Never clear the old pet in this case.
    const broken=await page.evaluate(async()=>{
      const {art}=K.cat,before=art.mesh;
      const parse=THREE.GLTFLoader.prototype.parse;
      THREE.GLTFLoader.prototype.parse=function(bytes,base,loaded,failed){
        THREE.GLTFLoader.prototype.parse=parse;
        parse.call(this,bytes,base,result=>{
          result.scene.traverse(p=>{
            if(p.isMesh && p.userData.name==='Face')p.material.map=null;
          });
          loaded(result);
        },failed);
      };
      cat.options({coat:'deepseekChan'});
      await art.pending;
      const kept=[art.id,art.mesh===before,art.error?.message];
      cat.options({coat:'deepseekChan'});
      await art.pending;
      const again=[art.id,!!art.error];
      cat.options({coat:'spaniel'});
      await art.pending;
      return [...kept,...again];
    });
    assert.deepEqual(broken,['spaniel',true,'Missing face texture for deepseekChan','deepseekChan',false]);
    let attempts=0;
    await page.route('**/golden.glb',async route=>{
      attempts++;
      await route.fulfill({status:503,body:'unavailable',headers:{'Access-Control-Allow-Origin':'null'}});
    });
    const failed=await page.evaluate(async()=>{
      const {art}=K.cat,before=art.mesh;
      cat.options({coat:'golden'});
      await art.pending;
      return [art.id,art.mesh===before,!!art.error];
    });
    assert.equal(attempts,2);
    assert.deepEqual(failed,['spaniel',true,true]);
    await page.unroute('**/golden.glb');
    const recovered=await page.evaluate(async()=>{
      cat.options({coat:'golden'});
      await K.cat.art.pending;
      return [K.cat.art.id,!!K.cat.art.error];
    });
    assert.deepEqual(recovered,['golden',false]);
    // An older WebKit may lack ImageBitmap or reject a decoding option.
    // In both cases load the original embedded PNG through the image loader.
    const fallback=await page.evaluate(async()=>{
      const decode=window.createImageBitmap,results=[];
      const {art}=K.cat;
      try{
        for(const id of ['maine','spaniel','deepseekChan']){
          window.createImageBitmap=id==='maine'?undefined:
            id==='spaniel'?async()=>{throw Error('unsupported bitmap option');}:decode;
          cat.options({coat:id});
          await art.pending;
          if(art.error || art.id!==id)throw Error('fallback '+id);
          const face=art.mesh.getObjectByName(id==='deepseekChan'?'Face':'Head Mesh');
          const image=face.material.map.image;
          K.renderer.render(K.scene,K.camera);
          if(!image.width || !image.height)throw Error('empty atlas '+id);
          results.push(image.constructor.name);
        }
      }finally{window.createImageBitmap=decode;}
      return results;
    });
    assert.deepEqual(fallback,['HTMLImageElement','HTMLImageElement','ImageBitmap']);
    assert.deepEqual(errors,[]);
    console.log({roles:ids.length,peakModels:memory.maxFigures,closed:memory.closed,attempts,
      cat:count.golden,dog:count.spaniel,whale:count.deepseekChan});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
