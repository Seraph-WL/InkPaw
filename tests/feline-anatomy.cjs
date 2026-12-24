// Exercise the shipped coat, settings and animation entry points on every cat.
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:400,height:408}});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(() => window.cat?.inspect && K.cat.art.id==='inkpaw');
    const rows = await page.evaluate(async () => {
      const data=[];
      function project(v) {
        v.project(K.camera);
        return new THREE.Vector2((1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2);
      }
      cat.freeze();
      for (const coat of Object.keys(CatProfiles.names)) {
        if(CatProfiles.speciesOf({coat})!=='cat')continue;
        cat.reset();cat.options({coat,festival:false,wardrobe:'none',tune:{nightOn:false},persist:false});
        await K.cat.art.pending;cat.state.twitch=null;cat.state.nextTwitch=cat.state.nextAct=1e6;cat.step(.3);
        const art=K.cat.art.mesh,node=name=>art.getObjectByName(name);
        const world=name=>node(name).getWorldPosition(K.V());
        const whiskers=['L','R'].map(s=>node('Whiskers.'+s));
        function check(ok,label){if(!ok)throw Error(coat+' '+label);}
        check(whiskers.every(w=>w?.visible),'whiskers missing');
        {
          // Render only the deformed torso into the transparent scene and probe
          // across its abdomen. Desk, forelegs and haunches cannot cover a hole.
          const torso=node('Torso'),mask=K.camera.layers.mask;
          torso.layers.enable(18);K.camera.layers.set(18);K.renderer.render(K.scene,K.camera);
          const canvas=document.createElement('canvas');canvas.width=innerWidth;canvas.height=innerHeight;
          const g=canvas.getContext('2d');g.drawImage(K.renderer.domElement,0,0,innerWidth,innerHeight);
          K.camera.layers.mask=mask;torso.layers.disable(18);
          const a=project(world('ToeContact.R')),b=project(world('ToeContact.L'));
          const y=project(world('Pelvis')).y;
          for(const t of [.14,.3,.5,.7,.86])check(g.getImageData(a.x+t*(b.x-a.x),y,1,1).data[3]>230,'transparent abdomen');
        }
        const seatedMuzzle=world('Mark.Mouth').y;
        function faceDepth(x){
          cat.cursor(x,125);cat.step(.55);
          return project(world('Mark.Mouth')).x-
            (project(world('Ear.L')).x+project(world('Ear.R')).x)/2;
        }
        const parallax=Math.abs(faceDepth(1200)-faceDepth(-900));
        check(parallax>7,'muzzle did not lead ears '+parallax);
        cat.reset();cat.test('groom');cat.step(1.2);
        const mouth=K.V();
        K.cat.art.groomContact(mouth,0.5);
        const error=project(world('ToeContact.L')).distanceTo(project(mouth));
        check(error<18,'grooming misses face by '+error+'px');
        cat.reset();cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=1e6;cat.test('board');cat.step(3.6);
        const singleBody=()=>K.cat.body.children.filter(n=>n.name==='InkPawFullFigure').length===1 &&
          K.cat.body.children.includes(art) && node('Torso').isSkinnedMesh;
        const eyesClosed=()=>['L','R'].map(s=>{const eye=node('Eye.'+s);return eye.morphTargetInfluences[eye.morphTargetDictionary.Blink];});
        const restPose=K.cat.lying.amount>.98 && eyesClosed().every(n=>n>.96) &&
          world('Mark.Mouth').y<seatedMuzzle-.5;
        check(restPose && singleBody(),'lying pose or lids');
        cat.key('KeyD',true);cat.key('KeyD',false);cat.step(2);
        const awake=K.cat.lying.amount<.01 && eyesClosed().every(n=>n<.5) &&
          Math.abs(world('Mark.Mouth').y-seatedMuzzle)<.15;
        check(singleBody() && K.cat.art.mesh===art,'wake left a second body');
        check(awake,'wake did not settle '+JSON.stringify([K.cat.lying.amount,eyesClosed(),world('Mark.Mouth').y-seatedMuzzle]));
        data.push({coat,parallax:+parallax.toFixed(1),groomGap:+error.toFixed(1)});
      }
      if(data.length!==17)throw Error('Expected 17 cats, got '+data.length);
      return data;
    });
    console.log(JSON.stringify(rows));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
