// Exercise the shipped coat, settings and animation entry points on every cat.
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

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
      for (const [coat,meta] of Object.entries(PET_ART)) {
        if (!CatProfiles.names[coat] || ['deepseekChan','spaniel'].includes(coat)) continue;
        cat.reset();cat.options({coat,whiskers:true,festival:false,wardrobe:'none',tune:{nightOn:false},persist:false});
        await K.cat.art.pending;cat.state.twitch=null;cat.state.nextTwitch=cat.state.nextAct=1e6;cat.step(.3);
        const art=K.cat.art.mesh,u=art.material.uniforms,whiskers=art.getObjectByName('muzzleWhiskers');
        function check(ok,label){if(!ok)throw Error(coat+' '+label);}
        check(whiskers?.visible,'whiskers missing');cat.options({whiskers:false});
        check(!whiskers.visible&&K.cat.art.mesh===art,'toggle replaced cat');
        cat.options({whiskers:true});
        const base=(u.layered.value?u.uncovered:u.art).value.image, g=base.getContext('2d');
        const [left,right]=meta.fins.map(f=>f.tip);
        for(const t of [.14,.3,.5,.7,.86]){
          const x=left[0]+t*(right[0]-left[0]), y=(left[1]+right[1])/2-.034;
          check(g.getImageData(Math.round(x*base.width),Math.round(y*base.height),1,1).data[3]>230,'transparent abdomen');
        }
        function faceDepth(x){
          cat.cursor(x,125);cat.step(.55);
          const pos=art.geometry.attributes.position;
          function at(u,v){const i=Math.round(v*48)*49+Math.round(u*48);return project(art.localToWorld(K.V().fromBufferAttribute(pos,i)));}
          // Ear tips swivel toward the cursor independently. The sockets are fixed
          // skull landmarks for measuring the muzzle's forward relief.
          const ears=meta.ears.map(e=>at(e[2],e[3]));
          return at(meta.mouth[0],meta.mouth[1]).x-(ears[0].x+ears[1].x)/2;
        }
        const parallax=Math.abs(faceDepth(1200)-faceDepth(-900));
        check(parallax>7,'muzzle did not lead ears '+parallax);
        cat.reset();cat.test('groom');cat.step(1.2);
        const paw=art.getObjectByName('paintedFin1'),mouth=K.V();
        K.cat.art.groomContact(mouth,0.5);
        const error=project(paw.localToWorld(paw.userData.tip.clone())).distanceTo(project(mouth));
        check(error<18,'grooming misses face by '+error+'px');
        cat.reset();cat.test('board');await K.cat.art.prepareRest();cat.step(3.6);
        const rest=K.hasRestDrawing(coat)?['restingDrawing']:['restingFlank','restingTail'];
        check(u.tuck.value>.98&&u.poseL.value.z>.96&&rest.every(id=>art.getObjectByName(id)?.visible)&&!K.cat.body.children[0].layers.test(K.camera.layers),'lying pose or lids');
        cat.key('KeyD',true);cat.key('KeyD',false);cat.step(2);
        check(u.tuck.value<.01&&rest.every(id=>!art.getObjectByName(id).visible)&&!art.getObjectByName('settlingDrawing')?.visible&&art.material.visible&&!K.cat.body.children[0].layers.test(K.camera.layers)&&K.cat.art.mesh===art,'wake left a second body');
        data.push({coat,parallax:+parallax.toFixed(1),groomGap:+error.toFixed(1)});
      }
      if(data.length!==17)throw Error('Expected 17 cats, got '+data.length);
      return data;
    });
    console.log(JSON.stringify(rows));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
