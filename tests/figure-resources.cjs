// Exercise GPU upload and retirement in the packaged scene. Three r128 can
// report constant geometry counts while leaking dormant morph buffers.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

// Count explicit create/delete pairs, including the nested silhouette pass.
// Keep no strong references to the browser's GL objects.
function instrument(){
  let seed=2431;
  Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
  const counts=new WeakMap();
  window.gpuCounts=context=>({...counts.get(context)});
  for(const api of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
    if(!api)continue;
    const proto=api.prototype;
    for(const kind of ['Buffer','Texture','Framebuffer','Renderbuffer','VertexArray','Program']){
      const make='create'+kind,drop='delete'+kind,create=proto[make],remove=proto[drop];
      if(!Object.hasOwn(proto,make))continue;
      const live=new WeakSet();
      proto[make]=function(...args){
        const target=create.apply(this,args);
        if(target){
          const current=counts.get(this)||{};
          current[kind]=(current[kind]||0)+1;
          counts.set(this,current);live.add(target);
        }
        return target;
      };
      proto[drop]=function(target){
        if(target && live.delete(target))counts.get(this)[kind]--;
        return remove.call(this,target);
      };
    }
  }
}

async function exercise(){
  cat.freeze();
  const {renderer,scene,camera}=K,{art}=K.cat,gl=renderer.getContext();
  const coats=Object.keys(CatProfiles.names);
  const styles=[...K.life.shop().headphones,...K.life.shop().editions].map(s=>s.id);
  const garments=['sweater','raincoat','apron','sailor','plaid','office','cny','postal','sakura','xmas'];
  const check=(ok,why)=>{if(!ok)throw Error(art.id+' '+why);};
  check(coats.length===19 && new Set(styles).size===12,'cast or headset coverage');
  cat.options({coat:'inkpaw',persist:false,festival:false,privacy:true,wardrobe:'none',collar:'red',
    wardrobeOwned:[...styles,...garments],deskGlyphs:[],musicEnabled:true,musicPhones:true,
    musicDisplay:'notes',sleepAfter:300,tune:{nightOn:false}});
  await art.pending;
  const frame=()=>renderer.render(scene,camera);
  const healthy=()=>check(!gl.isContextLost() && gl.getError()===gl.NO_ERROR,'lost or invalid WebGL state');
  function settle(){
    cat.reset();cat.state.nextBlink=cat.state.nextAct=cat.state.nextTwitch=cat.state.nextChatter=Infinity;
    cat.step(.72,18);
  }
  const memory=()=>({...renderer.info.memory,programs:renderer.info.programs.length,...gpuCounts(gl)});
  const stable=(current,base,label)=>{
    for(const key of Object.keys(base))check(current[key]<=base[key],
      label+' '+key+' grew from '+base[key]+' to '+current[key]);
  };
  function picture(){frame();return renderer.domElement.toDataURL();}
  function visible(node,label){
    check(node?.visible,label+' missing');
    const full=picture();node.visible=false;
    const hidden=picture();node.visible=true;
    check(full!==hidden,label+' no visible pixels');
  }
  function resources(...roots){
    const owned=new Set();
    for(const root of roots)root.traverse(node=>{
      if(!node.isMesh)return;
      owned.add(node.geometry);
      for(const mat of [].concat(node.material)){
        owned.add(mat);
        if(mat.map)owned.add(mat.map);
        // Painted fabric can be a shader uniform. The silhouette's depth
        // texture is owned by its framebuffer and checked via GL counts.
        for(const u of Object.values(mat.uniforms||{}))if(u.value?.isCanvasTexture)owned.add(u.value);
      }
    });
    return owned;
  }
  let disposals=0;
  function watch(owned,label){
    const released=new Set();
    const onRelease=event=>released.add(event.target);
    for(const r of owned)r.addEventListener('dispose',onRelease);
    const stop=()=>{for(const r of owned)r.removeEventListener('dispose',onRelease);};
    return {
      alive(){check(!released.size,label+' released in use');},
      stop,
      retired(){
        stop();
        for(const r of owned){
          check(released.has(r),label+' retained '+(r.name||r.type||r.constructor.name));
          const image=r.isTexture && r.image;
          if(image && (image instanceof HTMLCanvasElement || window.ImageBitmap && image instanceof ImageBitmap))
            check(!image.width && !image.height,label+' retained decoded pixels');
        }
        disposals+=owned.size;
      }
    };
  }
  const collar=scene.getObjectByName('petCollar'),shared=resources(collar);
  const face=()=>art.mesh.getObjectByName(art.id==='deepseekChan'?'Face':'Head Mesh');
  const slots=K.shopItems.outfitAnchor;
  function rig(){
    const owned=resources(art.mesh);
    // The bell's original spheres are still needed by the next character.
    for(const r of shared)owned.delete(r);
    const bones=face().skeleton.boneTexture;
    if(bones)owned.add(bones);
    return watch(owned,'retired figure');
  }
  async function select(id){
    cat.options({coat:id});await art.pending;
    check(art.id===id && art.mesh && !art.error,'failed to load '+id);
    settle();
  }
  function change(prefs){
    cat.options(prefs);cat.step(.48,18);
  }
  function outfit(id){
    const blue=art.id==='deepseekChan';
    const layers=blue?art.hitMeshes.filter(o=>o.userData.outfit===id):[slots.getObjectByName('InkPaw '+id)];
    check(layers.length && layers.every(o=>o?.visible && o.isSkinnedMesh),'missing '+id);
    const map=blue?layers[0].material.map:layers[0].material.uniforms.pattern.value;
    check(map.image.width>0,id+' missing fabric');
    const edges=blue?layers.map(o=>art.mesh.getObjectByName(o.name+' • seam')):[];
    return {mesh:layers[0],map,assets:watch(resources(...layers,...edges),id)};
  }

  settle();
  const start=memory(),laps=[],byCoat=new Map();
  // Record actual resident counts, not estimates of byte sizes. Use the
  // display name only in portable review reports.
  const rows=new Map(coats.map(id=>[id,{name:CatProfiles.names[id],plain:[],mixed:[]}]));
  function logRole(id,kind,m) {
    const {geometries,textures,programs}=m;
    rows.get(id)[kind].push({geometries,textures,programs});
  }
  check(start.Buffer>0 && start.Texture>0,'GL accounting unavailable');
  const template=watch(resources(collar.children[1]),'shared bell');
  // A cloned face or coat may replace every reference to the GLB material
  // before we get to the first rendered frame. Observe the loader too.
  const parser=THREE.GLTFLoader.prototype,originalParse=parser.parse;
  let rawAssets,delivered=0;
  parser.parse=function(bytes,base,done,failed){
    return originalParse.call(this,bytes,base,gltf=>{
      rawAssets=watch(resources(gltf.scene),'source GLB '+gltf.scene.name);
      delivered++;
      done(gltf);
    },failed);
  };
  const desk=watch(new Set([K.keyboard.hitMeshes[0].geometry,K.cup.hitMeshes[0].geometry]),'background desk');
  let peak;
  // Start and end on the same fully rendered inkpaw, with the same pose.
  for(let pass=0;pass<3;pass++){
    const high={geometries:0,textures:0};
    const record=()=>{
      for(const key of Object.keys(high))high[key]=Math.max(high[key],renderer.info.memory[key]);
    };
    for(const id of [...coats.filter(id=>id!=='inkpaw'),'inkpaw']){
      const old=rig(),previousSource=rawAssets;
      await select(id);old.retired();previousSource?.retired();template.alive();
      const now=memory();record();logRole(id,'plain',now);
      if(byCoat.has(id))stable(now,byCoat.get(id),'cast pass '+pass);
      else byCoat.set(id,now);
      const current=art.mesh;
      if(!pass){
        visible(current,'body');
        const before=picture();
        cat.options({coat:id});await art.pending;
        check(current===art.mesh && before===picture(),'same-model selection changed the figure');
      }
      const material=face().material;
      const guard=watch(new Set([face().geometry,material,material.map]),'active body');
      change({wardrobe:'sweater'});
      const first=outfit('sweater');record();
      const pattern=!pass && first.map.image.toDataURL();
      change({wardrobe:'raincoat'});first.assets.retired();
      const rain=outfit('raincoat');record();
      cat.options({wardrobe:'sweater'});
      // A native preview can ask for a snapshot before the next tick.
      if(!pass && id==='inkpaw'){frame();healthy();}
      cat.step(.48,18);rain.assets.retired();
      const again=outfit('sweater');record();
      check(again.mesh===first.mesh && again.map===first.map,'discarded reusable pattern');
      if(!pass){
        check(again.map.image.toDataURL()===pattern,'changed reprinted pattern');
        visible(again.mesh,'re-worn sweater');
      }
      change({wardrobe:'none'});again.assets.retired();
      guard.alive();guard.stop();
      check(!slots.children.length && !art.hitMeshes.some(o=>o.userData.outfit),'detached suit still mounted');
      settle();stable(memory(),now,'undressing');
    }
    healthy();
    if(!pass)peak=high;else stable(high,peak,'wardrobe peak');
    const now=memory();laps.push(now);stable(now,start,'round trip');
  }
  parser.parse=originalParse;rawAssets.stop();
  check(delivered===coats.length*3,'extra or missing GLB parses');

  // Switch through the original wardrobe, including the cloned bow and
  // scarf details that share a template outside the active GLB.
  for(let pass=0;pass<3;pass++){
    for(const wardrobe of garments)change({wardrobe});
    change({wardrobe:'none'});settle();
    stable(memory(),start,'old wardrobe');
  }
  template.alive();template.stop();

  await select('ragdoll');
  const root=art.mesh,original=K.cat.currentDefinition(),before=picture();
  const dye=async fur=>{
    const definition={...original,colors:{...original.colors,fur}};
    cat.options({coat:'custom',custom:{definition}});await art.pending;frame();
  };
  await dye('#60aaa1');
  const paint=face().material.map,painted=watch(new Set([paint]),'dye');
  check(art.mesh===root && before!==picture(),'dye did not render');
  await dye('#b58198');painted.alive();
  check(face().material.map===paint,'new atlas for the same editor');
  cat.options({coat:'ragdoll'});await art.pending;
  painted.retired();check(before===picture(),'undo changed the portrait');
  // If the same breed is selected again during a recolor, cancellation
  // must release the no-longer-needed mask without evicting the visible rig.
  const recolor={...original,colors:{...original.colors,fur:'#deb180'}};
  cat.options({coat:'custom',custom:{definition:recolor}});
  const waitingForMask=art.pending;
  check(waitingForMask && art.mesh===root,'missing in-flight pigment layer');
  cat.options({coat:'ragdoll'});
  check(!art.pending && art.mesh===root,'unneeded pigment load still active');
  await waitingForMask;
  check(!art.error && before===picture(),'cancelled dye recolored the active figure');

  await select('inkpaw');
  cat.setMusic({playing:true});cat.step(2.7,30);frame();
  const phones=()=>scene.getObjectByName('musicHeadphones');
  let previous,firstHeadset;
  for(let pass=0;pass<3;pass++){
    for(const musicHeadphones of styles){
      change({musicHeadphones});previous?.retired();
      const pair=phones();
      check(pair?.visible && pair.userData.style===musicHeadphones,'headset '+musicHeadphones);
      if(!pass)visible(pair,musicHeadphones);
      previous=watch(resources(pair),musicHeadphones);
    }
    if(!pass)firstHeadset=memory();
    else stable(memory(),firstHeadset,'headsets');
  }
  cat.setMusic({playing:false});cat.step(.13,30);previous.alive();
  cat.step(.42,30);frame();previous.retired();
  check(!phones()?.visible,'headphones persisted after outro');
  settle();
  const emptyDesk=memory();
  for(let pass=0;pass<3;pass++){
    let old;
    for(const deskGlyphs of [['清'],['清','欢'],['清','欢','福'],[]]){
      change({deskGlyphs});old?.retired();
      const press=K.shopItems.press;
      if(!deskGlyphs.length){check(!press,'empty type case');break;}
      check(press?.userData.length===deskGlyphs.length,'wrong movable type length');
      if(!pass)visible(press,'type case');
      old=watch(resources(press),'type case');
      change({deskGlyphs});old.alive();check(press===K.shopItems.press,'rebuilt same type case');
      press.userData.press();cat.step(.12,24);frame();
    }
    settle();stable(memory(),emptyDesk,'type case');
  }

  // Hold a fully decoded selection after load, when aborting the XHR
  // alone can no longer reclaim its texture. No replacement may flash.
  async function late(id,replace){
    const parse=THREE.GLTFLoader.prototype.parse,current=art.mesh;
    let finish,stale;
    const paused=new Promise((ready,reject)=>{
      THREE.GLTFLoader.prototype.parse=function(bytes,base,done,failed){
        THREE.GLTFLoader.prototype.parse=parse;
        parse.call(this,bytes,base,gltf=>{
          stale=watch(resources(gltf.scene),'late '+id);
          finish=()=>done(gltf);ready();
        },error=>{failed(error);reject(error);});
      };
    });
    cat.options({coat:id});const pending=art.pending;
    await paused;
    cat.options({coat:id});check(pending===art.pending && current===art.mesh,'duplicate in-flight selection');
    await replace();const selected=art.mesh;
    finish();await pending;stale.retired();
    check(art.mesh===selected && !art.error,'stale load replaced the selection');
  }
  await late('maine',async()=>{
    for(const coat of coats)cat.options({coat});
    await select('spaniel');
  });
  await late('deepseekChan',()=>select('inkpaw'));
  settle();stable(memory(),emptyDesk,'rapid selection');

  // A failed PNG fallback never reaches the scene disposer. Simulate an
  // older web view with an obsolete decode still in the image loader.
  const textureLoader=THREE.TextureLoader.prototype,load=textureLoader.load;
  const decode=window.createImageBitmap,revoke=URL.revokeObjectURL;
  let rejectImage,source,revoked=false;
  try{
    window.createImageBitmap=undefined;
    URL.revokeObjectURL=url=>{
      if(url===source)revoked=true;
      revoke.call(URL,url);
    };
    const started=new Promise(ready=>{
      textureLoader.load=function(url,ok,progress,reject){
        if(!url.startsWith('blob:'))return load.call(this,url,ok,progress,reject);
        source=url;rejectImage=reject;ready();
      };
    });
    const current=art.mesh;
    cat.options({coat:'spaniel'});const stale=art.pending;
    await started;cat.options({coat:'inkpaw'});
    rejectImage(Error('interrupted decode'));await stale;
    check(art.mesh===current && !art.error && revoked,'stale embedded image URL');
  }finally{
    window.createImageBitmap=decode;textureLoader.load=load;URL.revokeObjectURL=revoke;
  }
  // A parse can reject after its embedded PNG decoded. There is no scene
  // handed to the view in that case, so the loader itself must own cleanup.
  const retained=art.mesh;
  let unattached,failParse;
  const loaded=new Promise(resolve=>{
    parser.parse=function(bytes,base,done,failed){
      parser.parse=originalParse;
      originalParse.call(this,bytes,base,gltf=>{
        const maps=new Set([...resources(gltf.scene)].filter(r=>r.isTexture));
        check(maps.size>0,'reject fixture has no atlas');
        unattached=watch(maps,'unclaimed texture after rejected GLB');
        failParse=()=>failed(Error('test: error in another GLB dependency'));
        resolve();
      },failed);
    };
  });
  cat.options({coat:'maine'});
  const rejected=art.pending;
  await loaded;
  cat.options({coat:'inkpaw'});
  failParse();await rejected;unattached.retired();
  check(art.mesh===retained && !art.error,'rejected stale scene disturbed live rig');

  // Use the same per-role endpoints, including simultaneous clothes,
  // headphones, glasses and a red three-glyph press across species.
  const mixed=new Map(),mixedLaps=[];
  const order=coats.filter(id=>id!=='inkpaw').concat('inkpaw');
  cat.setAgent({state:'thinking'});cat.setMusic({playing:true});
  for(let lap=0;lap<3;lap++){
    for(const [i,id] of order.entries()){
      const beforePress=K.shopItems.press,oldSet=phones();
      const previousPress=beforePress && watch(resources(beforePress),'mixed press');
      const previousPair=oldSet?.visible && watch(resources(oldSet),'mixed phones');
      const glyphs=[['清'],['清','欢'],['清','欢','福']][i%3];
      const style=styles[i%styles.length];
      cat.options({coat:id,musicHeadphones:style,wardrobe:i%2?'sweater':'raincoat',deskGlyphs:glyphs});
      await art.pending;
      cat.step(.86,20);frame();healthy();
      check(art.id===id && !art.error && phones()?.visible && phones().userData.style===style,'mixed cast');
      check(K.shopItems.press?.userData.length===glyphs.length,'mixed glyphs');
      if(beforePress!==K.shopItems.press)previousPress?.retired();
      else {previousPress?.alive();previousPress?.stop();}
      if(previousPair){
        if(oldSet!==phones())previousPair.retired();
        else{previousPair.alive();previousPair.stop();}
      }
      const counts=memory();logRole(id,'mixed',counts);
      if(lap)stable(counts,mixed.get(id),'mixed '+lap+' '+id);
      else mixed.set(id,counts);
    }
    mixedLaps.push(memory());
  }
  change({wardrobe:'raincoat',deskGlyphs:['清','欢','福']});
  cat.setMusic({playing:true});cat.setAgent({state:'thinking'});cat.step(.9,30);frame();
  const last=watch(resources(art.mesh,slots,K.shopItems.press,phones(),collar),'view exit');
  await late('ragdoll',()=>{art.dispose();art.dispose();});
  last.retired();frame();healthy();desk.alive();desk.stop();
  const end=memory();
  check(!art.mesh && !slots.children.length && !K.shopItems.press && !phones(),'retired view still attached');
  // One last settings postMessage may land after the preview's pagehide.
  cat.options({coat:'ragdoll',wardrobe:'sweater',musicHeadphones:styles[3],deskGlyphs:['墨']});
  K.cat.setOutfit('xmas',null);
  K.cat.setAccessories(null,false,.35);
  K.shopItems.types(['清','欢'],'zh');K.shopItems.envelope(true);
  frame();
  check(art.disposed && !art.pending && !art.mesh && !K.shopItems.press && !K.shopItems.mail && !slots.children.length && !K.cat.hatVisible,
    'late settings resurrected the retired view');
  stable(memory(),end,'messages after view disposal');
  check(end.geometries<start.geometries && end.textures<start.textures &&
    !end.Framebuffer && !end.Renderbuffer,'retained figure targets');
  return {roles:coats.length,styles:styles.length,disposals,start,peak,laps,mixedLaps,end,rows:[...rows.values()]};
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:208,height:212}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(instrument);
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && !!K.cat?.art?.mesh);
    const {rows,...result}=await page.evaluate(exercise);
    assert.deepEqual(errors,[]);
    assert.equal(rows.length,19);
    for(const row of rows){
      assert.equal(row.plain.length,3);
      assert.equal(row.mixed.length,3);
      assert.doesNotMatch(row.name,/deepseek/i);
    }
    const dir=process.env.INKPAW_GPU_REPORT;
    if(dir){
      const fs=require('node:fs');
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(path.join(dir,'renderer.json'),JSON.stringify({...result,rows},null,2)+'\n');
    }
    console.log('Figure resource lifecycle',result);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
