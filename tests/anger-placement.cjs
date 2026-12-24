// Exercise the live camera, projected head contour, skinned eyes and speech.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  try{
    const page=await browser.newPage({viewport:{width:324,height:332}});
    const web=process.env.INKPAW_TEST_WEB || process.env.PET_WEB || path.resolve(__dirname,'../companion/web');
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(()=>{let seed=441;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    for(const [width,height] of [[324,332],[144,147],[160,163],[216,221],[432,442]]){
      await page.setViewportSize({width,height});
      const count=await page.evaluate(async()=>{
        K.resize();cat.freeze();
        const {camera,scene,renderer}=K,art=K.cat.art,mark=scene.getObjectByName('petAnger');
        const ids=Object.keys(CatProfiles.names),w=innerWidth,h=innerHeight;
        const {elements:projection}=camera.projectionMatrix;
        const vector=K.V(),ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
        const fail=(id,message)=>{throw Error(id+' '+w+'px '+message);};
        const pixels=v=>new THREE.Vector2((v.x+1)*w/2,(1-v.y)*h/2);
        function sprite(o){
          const origin=o.getWorldPosition(K.V());
          const depth=-vector.copy(origin).applyMatrix4(camera.matrixWorldInverse).z;
          const scale=o.getWorldScale(vector);
          const center=pixels(origin.project(camera));
          const size=new THREE.Vector2(scale.x*projection[0]*w/(2*depth),scale.y*projection[5]*h/(2*depth));
          return {center,size,box:new THREE.Box2().setFromCenterAndSize(center,size)};
        }
        // Include both eyes with their current head pose. The open cornea
        // gives the more conservative exclusion area even during a blink.
        function eyeBox(mesh){
          const box=new THREE.Box2();
          for(let i=0;i<mesh.geometry.attributes.position.count;i++){
            mesh.boneTransform(i,vector).applyMatrix4(mesh.matrixWorld).project(camera);
            box.expandByPoint(pixels(vector));
          }
          return box;
        }
        const render=renderer.render,target=new THREE.WebGLRenderTarget(w,h);
        function crop({center,size}){
          const width=Math.ceil(size.x),height=Math.ceil(size.y);
          const x=Math.round(center.x-width/2),y=Math.round(h-center.y-height/2);
          const data=new Uint8Array(width*height*4);
          const previous=renderer.getRenderTarget();
          target.scissorTest=true;target.scissor.set(x,y,width,height);
          renderer.setRenderTarget(target);render.call(renderer,scene,camera);
          renderer.readRenderTargetPixels(target,x,y,width,height,data);
          renderer.setRenderTarget(previous);
          return data;
        }
        function speech(id,wrapped=false){
          const bubble=scene.getObjectByName('petSpeech');
          if(!bubble?.visible || !cat.inspect().speech)fail(id,'no speech');
          const caption=sprite(bubble),{box,size}=caption;
          if(box.min.x<0 || box.min.y<0 || box.max.x>w || box.max.y>h)
            fail(id,'clipped speech');
          const height=bubble.material.map.image.height;
          const lineHeight=size.y*132/height;
          if(wrapped && height<=132)fail(id,'long speech did not wrap');
          if(lineHeight<.065*Math.min(w,h))fail(id,'unreadable speech height '+lineHeight);
          if(mark.visible && box.intersectsBox(sprite(mark).box))fail(id,'speech overlaps anger mark');
          // The pointer can extend between two ears. Compare its painted
          // silhouette, including the dark border, with the underlying frame.
          const shown=crop(caption);
          bubble.visible=false;
          const under=crop(caption);
          bubble.visible=true;
          let visible=0,covered=0;
          for(let i=0;i<shown.length;i+=4){
            if(shown[i+3]<192)continue;
            if(under[i+3]<64)visible++;
            else if(under[i+3]>160 && Math.abs(shown[i]-under[i])+
              Math.abs(shown[i+1]-under[i+1])+Math.abs(shown[i+2]-under[i+2])>48)covered++;
          }
          if(visible<size.x*size.y*.45)fail(id,'missing speech pixels');
          if(covered)fail(id,'speech covered '+covered+' pixels');
          return {center:caption.center,lineHeight};
        }
        function check(id,compare){
          scene.updateMatrixWorld(true);
          if(!mark.visible)fail(id,'missing anger mark');
          const contour=art.angerScreenBounds();
          const symbol=sprite(mark),diameter=symbol.size.x;
          if(!(diameter>=w*.015 && diameter<=w*.10))fail(id,'diameter '+diameter);
          if(symbol.box.min.x<0 || symbol.box.min.y<0 || symbol.box.max.x>w || symbol.box.max.y>h)
            fail(id,'anger mark outside the viewport');
          const center=mark.getWorldPosition(K.V()).project(camera);
          if(center.x<=contour.right || center.y<=contour.top-(contour.top-contour.bottom)*.35)
            fail(id,'anger mark left the upper-right edge of the head '+JSON.stringify({center,contour}));
          ray.setFromCamera(ndc.set(center.x,center.y),camera);
          const eyes=['Eye.L','Eye.R'].map(name=>art.mesh.getObjectByName(name));
          if(eyes.some(o=>!o?.isSkinnedMesh || symbol.box.intersectsBox(eyeBox(o))) ||
            ray.intersectObjects(eyes,false).length)fail(id,'anger mark covered an eye');
          const bubble=scene.getObjectByName('petSpeech');
          if(bubble?.visible && symbol.box.intersectsBox(sprite(bubble).box))fail(id,'speech overlaps the anger mark');
          if(compare){
            speech(id);
            const shown=crop(symbol);
            mark.visible=false;
            const hidden=crop(symbol);
            mark.visible=true;
            let ink=0;
            for(let i=0;i<shown.length;i+=4){
              if(Math.abs(shown[i]-hidden[i])+Math.abs(shown[i+1]-hidden[i+1])+Math.abs(shown[i+2]-hidden[i+2])>55)ink++;
            }
            if(ink<Math.max(2,diameter*diameter*.03))fail(id,'mark hidden in the rendered image');
          }
        }
        function settle(){
          cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
          cat.step(.72);
        }
        function turningSpeech(id){
          // The tip crosses above the back, then descends to the left.
          // Both the plate and the pointer must clear the whole sweep.
          const samples=Array.from({length:68},(_,i)=>(i+1)/30);
          samples.push(1.88,2.05,2.27);
          let previous,age=0;
          for(const seconds of samples.sort((a,b)=>a-b)){
            cat.step(seconds-age);age=seconds;
            if(age<34/30)continue;
            const label=id+' tail lift at '+age.toFixed(3)+'s';
            const next=speech(label);
            if(previous){
              if(next.center.distanceTo(previous.center)>w*.05)fail(label,'speech jumped');
              if(Math.abs(next.lineHeight-previous.lineHeight)>w*.015)fail(label,'type size jumped');
            }
            previous=next;
          }
        }
        function wake(id){
          settle();cat.test('sleeping');cat.step(4);
          cat.state.lying.landed-=19;cat.step(5);
          cat.key('Space',true);cat.key('Space',false);
          let previous=0;
          // A rising forehead passes under the pointer before the eyes open.
          for(const frame of [1,15,17,19,20,22,40,41,42,43,44,45,46,52]){
            cat.step((frame-previous)/60);previous=frame;
            speech(id+' wake '+frame);
          }
        }
        // Skip main frames during stepping, but keep both nested silhouette
        // passes when crop() renders a sample. A stale mask leaves the
        // previous head and tail behind the moving animal.
        renderer.render=(world,view)=>world===scene?scene.updateMatrixWorld(true):render.call(renderer,world,view);
        try{
          for(const id of ids){
            cat.reset();cat.options({coat:id,wardrobe:'none',festival:false,
              privacy:true,persist:false,language:w===160?'en':'zh',tune:{nightOn:false,annoyOn:true}});
            await art.pending;
            if(art.error || art.id!==id || !art.fullFigure)fail(id,'missing full figure');
            settle();cat.test('annoy');
            for(const x of [w*.5,-w*2,w*3]){
              cat.cursor(x,h*.35);cat.step(.55);check(id,x===w*.5);
            }
            const tall=['maine','devon','ragdoll','siamese','spaniel','deepseekChan'].includes(id);
            if(w===324 || w===144 || tall)wake(id);
            if(tall || w===144){
              settle();cat.test('bubble');cat.test('turnaround');
              const plume=id==='maine' || id==='ragdoll';
              if(plume)turningSpeech(id);
              else{cat.step(2.05);speech(id+' turn');}
              cat.options({wardrobe:'top',wardrobeOwned:['top']});
              settle();cat.test('bubble');cat.step(.6);
              if(!K.cat.hatVisible)fail(id,'missing top hat');
              speech(id+' hat');
              const note=w===160?'A little note from your friend.':'桌面小伙伴现在已经准备好啦，转过身看看，还有一封信在等你呢！';
              cat.setAgent({state:'say',note});cat.step(.35);
              if(cat.inspect().speech!==note)fail(id,'lost part of the message');
              speech(id+' long message',true);
            }
          }
          if(w===144 || w===324){
            for(const id of ['maine','ragdoll']){
              cat.reset();cat.options({coat:id,wardrobe:'none',language:'ja'});
              await art.pending;
              const definition=K.cat.currentDefinition(id);
              definition.shape={...definition.shape,girth:1.18,tail:1.5};
              cat.options({coat:'custom',custom:{definition},persist:false});
              await art.pending;
              if(art.error || art.id!==id)fail(id,'missing custom figure');
              settle();cat.test('bubble');cat.test('turnaround');
              turningSpeech(id+' full brush');
            }
          }
          cat.reset();cat.options({coat:'inkpaw',wardrobe:'none',language:w===160?'en':'zh'});
          await art.pending;cat.step(.25);cat.test('annoy');cat.step(.6);
          check('editable coat',true);
          if(mark.getWorldPosition(K.V()).project(camera).y<=art.mesh.getObjectByName('Mark.Eyes').getWorldPosition(K.V()).project(camera).y)
            fail('editable coat','anger mark fell below the eyes');
          cat.step(8);if(mark.visible)fail('editable coat','anger mark did not clear');
          return ids.length;
        }finally{renderer.render=render;target.dispose();}
      });
      assert.equal(count,19);
      console.log(width+'×'+height+' · '+count+' figures, three gaze positions, eyes, rendered speech, wake, turn, hat, wrapping, editable coat and recovery');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
