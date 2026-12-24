// Check the desktop appearance option against the surface and depth-mask draws.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:768,height:1024}});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const states = await page.evaluate(async () => {
      cat.freeze();
      const figure = K.cat.art.mesh;
      const rig = figure.getObjectByName('InkPawRig');
      const strands = [];
      rig.traverse(o => {if(o.isSkinnedMesh && /^Whiskers[.]?[LR]$/.test(o.name)) strands.push(o);});
      if(strands.length !== 2) throw Error('Expected two independent whisker meshes');
      if(strands.some(s=>!s.visible))throw Error('Whiskers missing on the loaded model');
      const states = [];
      const scene = new THREE.Scene();
      scene.add(rig);
      rig.position.set(0,0,0);rig.quaternion.identity();rig.scale.setScalar(1);scene.updateMatrixWorld(true);
      rig.traverse(o => {if(o.isSkinnedMesh){o.skeleton.pose();o.morphTargetInfluences?.fill(0);}});
      let calls;
      for(const strand of strands) strand.onBeforeRender = (_renderer,_scene,_camera,_geo,mat) => {
        calls[mat.isMeshDepthMaterial ? 'mask' : 'coat']++;
      };
      K.renderer.setSize(768,1024,false);K.renderer.setPixelRatio(1);
      const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      let onCheek;
      for(const angle of [0,90]) for(const enabled of [true,false,true]) {
        if(figure!==K.cat.art.mesh)throw Error('Lost the figure');
        // Hide only for the control exposure, without changing any preferences.
        for(const strand of strands)strand.visible=enabled;
        const camera = new THREE.OrthographicCamera(-.96,.96,1.28,-1.28,.01,25);
        const t = angle*Math.PI/180;
        camera.position.set(.085+10*Math.sin(t),1.16,10*Math.cos(t));camera.lookAt(.085,1.16,0);
        calls={mask:0,coat:0};K.renderer.render(scene,camera);
        // The reference framing puts the whiskers on these cheek rows. At
        // 90 degrees all changed pixels should remain inside the bare head.
        ctx.clearRect(0,0,768,1024);ctx.drawImage(K.renderer.domElement,0,0);
        const cheek=ctx.getImageData(0,250,768,70).data;
        if(enabled)onCheek=cheek;
        else {
          let visible=0, outside=0;
          for(let j=0;j<cheek.length;j+=4){
            if(Math.abs(onCheek[j]-cheek[j])>32 && cheek[j+3]>240)visible++;
            if(onCheek[j+3]>128 && cheek[j+3]<128)outside++;
          }
          if(visible<125 || (angle===90 && outside>2))
            throw Error('Whisker pixels at '+angle+' degrees: '+visible+' on cheek, '+outside+' beyond silhouette');
        }
        states.push({angle,enabled,calls,png:K.renderer.domElement.toDataURL().split(',')[1]});
      }
      return states;
    });
    // A silhouette stroke around each pale whisker turns the entire
    // strand black at desktop scale. They belong in the colour pass only.
    for(const {calls,enabled} of states) assert.deepEqual(calls,{mask:0,coat:enabled?2:0});
    for(const i of [0,3]) {
      assert.notEqual(states[i].png,states[i+1].png);
      assert.equal(states[i].png,states[i+2].png);
    }
    if(process.argv[2]) {
      await fs.mkdir(process.argv[2],{recursive:true});
      for(const {angle,enabled,png} of states)
        await fs.writeFile(path.join(process.argv[2],angle+'-'+(enabled?'on':'off')+'.png'),Buffer.from(png,'base64'));
    }
    console.log('Both whisker meshes render without a second outline, front and profile.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
