// Inspect the actual mouse meshes and their textures, including themed shells.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
for(const file of ['keyboard.js','settings.html','desk-studio.js']){
  assert.doesNotMatch(fs.readFileSync(path.join(web,file),'utf8'),/\b(?:drawCable|cable)\b|鼠标线/i,file);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:470,height:480},offline:true}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const report=await page.evaluate(()=>{
      cat.freeze();
      cat.options({inputMode:'rhythm',persist:false,festival:false,wardrobe:'none',tune:{nightOn:false}});
      cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextChatter=cat.state.nextTwitch=Infinity;
      const cases=['pebble','racer','trackball',...Object.keys(DeskConcepts.designs),'classic'];
      const {group,hitMeshes}=K.mouseProp;
      const check=(value,msg)=>{if(!value)throw Error(msg)};
      const seen=[],disposed=new Set(),needle=new THREE.Vector3(),snapshots=[];
      function draw(){
        cat.step(.2,20);
        K.renderer.render(K.scene,K.camera);
      }
      draw();
      const size=()=>({...K.renderer.info.memory});
      let first,skin,oldPanel;
      for(let round=0;round<3;round++){
        for(const id of cases){
          const variant=Object.hasOwn(DeskConcepts.designs,id);
          cat.options({board:variant?id:'cream',deskKit:{keyboard:variant?id:'classic',mouse:id}});
          draw();
          if(oldPanel){
            check(disposed.has(oldPanel),'retired keyboard print was not disposed');
            check(!oldPanel.image.width && !oldPanel.image.height,'retired keyboard retained its source pixels');
            oldPanel=null;
          }
          const panel=K.keyboard.group.getObjectByName('conceptKeyboard');
          panel?.traverse(node=>{
            const map=node.material?.map;
            if(map?.isCanvasTexture && map.image.width===512 && map.image.height===96){
              oldPanel=map;
              map.addEventListener('dispose',e=>disposed.add(e.target));
            }
          });
          if(variant)check(oldPanel,'missing themed keyboard panel '+id);
          const texture=hitMeshes[0].material.map;
          if(texture && !skin){skin=texture;texture.addEventListener('dispose',e=>disposed.add(e.target));}
          if(id==='classic'){
            check(!texture,'default mouse still uses a retired print');
            check(disposed.has(skin),'last mouse print stayed on the GPU after restoring classic');
          }
          const inverse=group.matrixWorld.clone().invert();
          let reach=0, vertices=0;
          group.traverseVisible(node=>{
            if(!node.isMesh)return;
            const pos=node.geometry.attributes.position;
            for(let i=0;i<pos.count;i++){
              needle.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld).applyMatrix4(inverse);
              reach=Math.max(reach,Math.hypot(needle.x,needle.z));vertices++;
            }
          });
          check(vertices>100 && reach>0 && reach<.36,'mesh extends beyond the wireless mouse '+id+' '+reach);
          if(!round)seen.push([id,reach]);
          if(id!=='classic')disposed.delete(skin);
          if(id==='classic'&&round && first){
            check(size().textures<=first.textures && size().geometries<=first.geometries,'desktop resources grew '+JSON.stringify([...snapshots,size()]));
          }
        }
        first??=size();snapshots.push(size());
      }
      return {snapshots,cases:seen.length,maxReach:Math.max(...seen.map(([id,r])=>r)),released:disposed.size};
    });
    assert.deepEqual(errors,[]);
    assert.equal(report.cases,18);
    console.log('PASS wireless shells, theme prints and return to classic',report);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
