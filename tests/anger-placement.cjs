// Check the actual camera ray against the painted face, including frames after a head turn.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('./chromium-file-scene.cjs');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({viewport:{width:324,height:332}});
    const web = process.env.PET_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.inspect && K.cat.art.id==='inkpaw');
    const sizes=[[324,332],[216,221],[432,442]];
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      const count=await page.evaluate(async () => {
        K.resize(); cat.freeze();
        const ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
        const mark=K.scene.getObjectByName('petAnger');
        const fail=(id,reason)=>{throw Error(id+' '+innerWidth+'px '+reason);};
        for (const [id,meta] of Object.entries(PET_ART)) {
          cat.reset();
          cat.options({coat:id,hair:'auto',pattern:'auto',wardrobe:'none',festival:false,privacy:true});
          await K.cat.art.pending;
          if(K.cat.art.id!==id)fail(id,'illustration missing');
          cat.step(.25);cat.test('annoy');
          const [ex,ey,rx,ry]=meta.eyes[0];
          const span=meta.eyes[1]?meta.eyes[1][0]-ex:rx*5.5;
          let firstUV;
          for (const x of [innerWidth*.5,-innerWidth*2,innerWidth*3]) {
            cat.cursor(x,innerHeight*.35);cat.step(.55);
            if(!mark.visible)fail(id,'mark missing');
            const center=mark.position.clone().project(K.camera);
            ray.setFromCamera(ndc.set(center.x,center.y),K.camera);
            if(K.cat.art.mesh.name==='InkPawFullFigure'){
              const head=K.cat.art.angerScreenBounds();
              if(center.x<=head.right||center.y<=head.top-(head.top-head.bottom)*.35)
                fail(id,'sticker moved inside the upper-right ear');
            }else{
              const hit=ray.intersectObject(K.cat.art.mesh,false)[0];
              if(!hit)fail(id,'mark lies outside painted fur');
              const u=hit.uv.x, v=1-hit.uv.y;
              if(u>ex || ex-u>span*.65 || ey-v<ry || ey-v>Math.max(ry*4,span*.9))
                fail(id,'mark left the temple or covered the eye');
              if(firstUV && Math.hypot(u-firstUV.x,v-firstUV.y)>.009)fail(id,'mark slid while turning');
              firstUV={x:u,y:v};
            }
            const depth=-mark.position.clone().applyMatrix4(K.camera.matrixWorldInverse).z;
            const diameter=mark.scale.x*K.camera.projectionMatrix.elements[0]*innerWidth/(2*depth);
            if(diameter<innerWidth*.015 || diameter>innerWidth*.10)fail(id,'diameter '+diameter);
            const speech=K.scene.getObjectByName('petSpeech');
            if(speech){
              const bubble=speech.position.clone().project(K.camera);
              const z=-speech.position.clone().applyMatrix4(K.camera.matrixWorldInverse).z;
              const proj=K.camera.projectionMatrix.elements;
              const intersects=Math.abs(center.x-bubble.x)*innerWidth/2 < speech.scale.x*proj[0]*innerWidth/(4*z)+diameter/2 &&
                Math.abs(center.y-bubble.y)*innerHeight/2 < speech.scale.y*proj[5]*innerHeight/(4*z)+diameter/2;
              if(intersects)fail(id,'speech overlaps the anger mark '+JSON.stringify({x,center,bubble,diameter,w:speech.scale.x*proj[0]*innerWidth/(2*z),h:speech.scale.y*proj[5]*innerHeight/(2*z)}));
            }
          }
        }
        return Object.keys(PET_ART).length;
      });
      assert.equal(count,19);
      console.log(width+'×'+height+' · '+count+' pets, center and turns, eye and bubble clearance');
    }
    await page.evaluate(() => {
      cat.reset();cat.options({coat:'inkpaw',pattern:'tabby'});cat.test('annoy');cat.step(.6);
      const mark=K.scene.getObjectByName('petAnger'), eye=K.cat.eyes[0].group.getWorldPosition(K.V());
      if (K.cat.art.mesh || !mark.visible || mark.position.clone().project(K.camera).y<=eye.project(K.camera).y)
        throw Error('editable coat forehead placement');
      cat.step(8);if(mark.visible)throw Error('anger mark did not clear');
    });
    console.log('Editable coat and recovery passed');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
