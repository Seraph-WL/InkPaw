// Render the live GLB and its desktop materials from Blender's reference camera.
// This page is disposable. Reparenting its model cannot affect the user's pet.
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async()=>{
  const dest=process.argv[2];
  if(!dest)throw Error('Expected output PNG path');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:768,height:1024}});
    p.on('pageerror',e=>console.error(e.message));
    await p.goto(pathToFileURL(path.resolve(__dirname,'../../companion/web/index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art?.mesh?.name==='InkPawFullFigure');
    const png=await p.evaluate(async()=>{
      cat.freeze();await K.cat.art.pending;
      const rig=K.cat.art.mesh.getObjectByName('InkPawRig');
      if(!rig)throw Error('Exported rig missing in live scene');
      const scene=new THREE.Scene();
      scene.add(rig);
      const skin=[];rig.traverse(obj=>{if(obj.isSkinnedMesh)skin.push(obj);});
      if(!skin.length)throw Error('Live model has no bound meshes');
      rig.position.set(0,0,0);rig.quaternion.identity();rig.scale.setScalar(1);scene.updateMatrixWorld(true);
      for(const obj of skin){obj.skeleton.pose();obj.morphTargetInfluences?.fill(0);}
      const camera=new THREE.OrthographicCamera(-.96,.96,1.28,-1.28,.01,25);
      camera.position.set((384-350)/400,(976-512)/400,10);
      camera.lookAt(camera.position.x,camera.position.y,0);
      K.renderer.setSize(768,1024,false);K.renderer.setPixelRatio(1);
      K.renderer.render(scene,camera);
      return K.renderer.domElement.toDataURL('image/png').split(',')[1];
    });
    await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,Buffer.from(png,'base64'));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
