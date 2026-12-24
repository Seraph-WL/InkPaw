// The whale girl wears complete skinned outfits. Check the actual deformed
// triangles, including the back of the collar and the tip of the folded hood.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../chromium-file-scene.cjs');

async function exercise(){
  const {cat:{art},renderer,scene,V}=K;
  const node=name=>art.mesh.getObjectByName(name);
  const position=name=>node(name).getWorldPosition(V());
  const clock=cat.step;
  const old=['Bodice','Skirt','Sleeve.L','Sleeve.R','Bib','Apron','Necktie','Embroidered bowl','Wheat pocket','Sailor braid'];
  const shoes=['Mary Jane.L','Mary Jane.R'].map(node);
  const leather=shoes.map(mesh=>mesh.geometry),rig=node('Bodice').skeleton;
  const maps=new Set(),ink=scene.getObjectByName('petCollar'),results={poses:0,restores:0};
  let current;
  const check=(ok,message)=>{if(!ok)throw Error(current+' '+message);};
  function reset(wardrobe,collar='none',holiday=null){
    current=wardrobe;
    cat.setMusic({playing:false,immediate:true});cat.setAgent({state:'idle',immediate:true});
    cat.releaseInputs();cat.options({wardrobe,collar});cat.reset();
    if(holiday)K.cat.setOutfit(wardrobe,holiday);
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
    clock(.67);
  }
  // Draw the bound shoes on their own. A dye change should leave the
  // white inset alone and preserve the original contact geometry.
  function swatch(){
    const stage=new THREE.Scene(),camera=new THREE.OrthographicCamera(-.54,.54,.54,-.54,.1,5);
    stage.autoUpdate=false;stage.children=shoes;
    camera.position.set(.19,.74,2);camera.lookAt(.19,.14,-.07);
    renderer.render(stage,camera);
    const c=document.createElement('canvas');c.width=c.height=220;
    const ctx=c.getContext('2d');ctx.drawImage(renderer.domElement,0,0,220,220);
    const pixels=ctx.getImageData(0,0,220,220).data;
    const colors={white:0,brown:0,gold:0,navy:0};
    for(let i=0;i<pixels.length;i+=4){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      if(pixels[i+3]<225)continue;
      if(b>198 && g>190 && r>183)colors.white++;
      if(r>57 && r>1.55*g && r>1.45*b)colors.brown++;
      if(r>146 && g>95 && b<96)colors.gold++;
      if(b>42 && b>r*1.65 && r<100)colors.navy++;
    }
    return colors;
  }
  const meshes=new Map(),ray=new THREE.Ray(),hit=V();
  function skin(mesh){
    if(meshes.has(mesh))return meshes.get(mesh);
    const index=mesh.geometry.index;
    const faces=[];
    for(let i=0;i<index.count;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      faces.push({ids,box:new THREE.Box3(),points:[]});
    }
    const surface={faces,box:new THREE.Box3(),update(){
      const points=posedVertices(mesh);
      this.box.setFromPoints(points);
      for(const f of faces){
        f.points=f.ids.map(id=>points[id]);
        f.box.setFromPoints(f.points);
      }
    }};
    meshes.set(mesh,surface);return surface;
  }
  function cuts(edge,[a,b,c]){
    for(let i=0;i<3;i++){
      ray.origin.copy(edge[i]);
      ray.direction.subVectors(edge[(i+1)%3],ray.origin);
      if(ray.intersectTriangle(a,b,c,false,hit) &&
          hit.distanceToSquared(ray.origin)<ray.direction.lengthSq())return true;
    }
    return false;
  }
  function overlap(a,b){
    if(!a.box.intersectsBox(b.box))return false;
    for(const f of a.faces){
      if(!f.box.intersectsBox(b.box))continue;
      for(const g of b.faces)if(f.box.intersectsBox(g.box) &&
        (cuts(f.points,g.points)||cuts(g.points,f.points)))return true;
    }
    return false;
  }
  function inspect(label){
    scene.updateMatrixWorld(true);
    const seen=new Set();
    const sample=name=>{
      const s=skin(node('Blue '+current+' • '+name)||node(name));
      if(!seen.has(s)){s.update();seen.add(s);}
      return s;
    };
    function test(a,b,join=false){
      check(overlap(sample(a),sample(b))===join,label+' '+a+(join?' detached from ':' crosses ')+b);
    }
    for(const side of ['L','R']){
      test('Sleeve.'+side,'Bodice',true);
      test('Leg.'+side,'Skirt');test('Arm.'+side,'Skirt');test('Hand.'+side+' Mesh','Skirt');
      test('Temple lock.'+side,'Bodice');
    }
    test('Face','Bodice');
    if(current==='raincoat'){
      test('Tail','Folded hood');test('Hair • waterfall','Folded hood');
    }
    results.poses++;
  }
  reset('none');
  const bare=node('Arm.R').geometry;
  const stock=swatch();
  function restored(){
    reset('none');
    for(const name of ['Bodice','Skirt','Necktie','Bib','Apron','Embroidered bowl','Sleeve.L','Sleeve.R']){
      check(node(name).visible,'lost '+name);
    }
    check(!art.hitMeshes.some(o=>o.userData.outfit) && node('Arm.R').geometry===bare,'residual outfit');
    check(!node('Blue bow pin')?.visible && !ink.visible,'residual neck accessory');
    const shoe=swatch();
    check(shoe.navy>0 && !shoe.brown && !shoe.gold && Math.abs(stock.white-shoe.white)<stock.white*.02,'shoe did not reset');
    results.restores++;
  }
  for(const id of ['sweater','raincoat']){
    reset(id,'red');
    const rain=id==='raincoat',slots=K.cat.outfit.slots;
    check(slots.torso?.id===id && slots.torso.hidesNeck===rain,'torso arbitration');
    for(const name of old){
      check(!node(name).visible && !node(name+' • seam')?.visible && !art.hitMeshes.includes(node(name)),'old '+name+' still active');
    }
    const set=art.hitMeshes.filter(m=>m.userData.outfit);
    check(set.length===(rain?6:5) && set.every(m=>m.userData.outfit===id && m.visible &&
      m.isSkinnedMesh && m.skeleton===rig && node(m.name+' • seam')?.visible),'missing skin or seam');
    check(!ink.visible && !!node('Blue bow pin')?.visible===!rain,'neckline');
    check(node('Arm.R').geometry.index.count<bare.index.count,'buried shoulder still drawn');
    const map=set[0].material.map;
    check(map.isCanvasTexture && set.every(m=>m.material.map===map),'unshared fabric');
    maps.add(map);
    const shoe=swatch();
    check(shoes.every((shoe,i)=>shoe.geometry===leather[i]),'replaced a bound foot');
    check(shoe.white>150 && (rain?shoe.navy>500 && shoe.gold>20:shoe.brown>500),'shoe palette '+JSON.stringify(shoe));
    inspect('seated');
    for(const style of ['cny','plaid','office']){
      reset(id,'red',style);
      check(K.cat.outfit.slots.neck===(rain?null:style) && ink.visible===!rain,'holiday '+style);
    }
    for(const hat of ['xmas','sakura']){
      reset(id,'red',hat);
      cat.setAgent({state:'thinking'});clock(.51);
      check(K.cat.hatVisible && node('readingGlasses')?.visible && set.every(m=>m.visible),'lost '+hat);
      cat.setMusic({playing:true});clock(.51);
      check(scene.getObjectByName('musicHeadphones')?.visible && node('readingGlasses').visible &&
        !K.cat.hatVisible && set.every(m=>m.visible),'headphones displaced outfit');
      cat.setMusic({playing:false});clock(.59);check(K.cat.hatVisible,'missing hat after headphones');
    }
    for(const code of ['KeyJ','Escape','MetaRight']){
      reset(id);cat.key(code,true);clock(.31);
      const key=K.keyboard.resolve(code),cap=K.keyboard.keyTop(key,V());
      check(key.down && ['R','L'].some(s=>position('ToeContact.'+s).distanceTo(cap)<.005),'missed '+code);
      inspect(code);cat.key(code,false);
    }
    for(const [pose,ages] of Object.entries({
      stretch:[.88,1.6,2.1,2.6],sidelying:[1.4,2.3,3.9],board:[1.3,2.0,3.5],
      turnaround:[1.4,2.7,3.75,5.3,6.68],drink:[.53,1.45,2.6],groom:[.5,1.4,2.2]
    })){
      reset(id);cat.test(pose);
      let last=0;
      for(const t of ages){clock(t-last);inspect(pose+' '+t);last=t;}
    }
    for(const style of ['apron','sailor']){
      reset(style);
      check(node(style==='apron'?'Wheat pocket':'Sailor braid').visible && node('Bodice').visible &&
        !set.some(m=>m.visible || node(m.name+' • seam').visible),'old wardrobe transition');
    }
    reset(id);
    check(set.every(m=>m.visible) && set[0].material.map===map,'rebuilt costume');
    restored();
  }
  check(maps.size===2,'reused one fabric for both dresses');
  for(const size of [{head:1.2,girth:1.18,tail:1.45},{head:.85,girth:.88,tail:.75}]){
    const definition=K.cat.currentDefinition('deepseekChan');
    definition.shape={...definition.shape,...size};
    cat.options({coat:'custom',custom:{definition}});
    await art.pending;
    for(const id of ['sweater','raincoat']){
      reset(id);
      const torso=node('Blue '+id+' • Bodice');
      check(torso.morphTargetInfluences[torso.morphTargetDictionary.Girth]*(size.girth-1)>0,'girth key');
      cat.test('turnaround');clock(5.49);inspect('custom turn');
      reset(id);cat.test('drink');clock(.53);inspect('custom drink');
    }
  }
  reset('raincoat');
  let disposed=0;
  for(const map of maps)map.addEventListener('dispose',()=>disposed++);
  cat.options({coat:'inkpaw'});await art.pending;
  check(disposed===2,'cloth atlas leaked on change of character');
  return results;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320));});
    await page.addInitScript(()=>{let seed=103;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'deepseekChan',persist:false,festival:false,cup:true,inputMode:'exact',sleepAfter:0,
        musicEnabled:true,musicPhones:true,tune:{nightOn:false},wardrobeOwned:['sweater','raincoat','apron','sailor','sakura']});
      await K.cat.art.pending;
    });
    await page.evaluate(require('../full-figure-review/contact-probe.cjs'));
    const result=await page.evaluate(exercise);
    assert.deepEqual(errors,[]);
    console.log('PASS Blue outfits',result);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
