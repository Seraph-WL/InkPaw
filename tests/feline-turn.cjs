// Turn the same skinned models used by the desktop and the settings preview.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:360,height:368}}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await p.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const report=await p.evaluate(async()=>{
      const check=(ok,label)=>{if(!ok)throw new Error(label);};
      cat.freeze();
      const figures=Object.keys(CatProfiles.names),counts={},backs=new Set(),atlases=new Set();
      const art=K.cat.art,render=K.renderer.render.bind(K.renderer);
      K.renderer.render=(world,view)=>world===K.scene?K.scene.updateMatrixWorld(true):render(world,view);
      const capture=new THREE.WebGLRenderTarget(innerWidth,innerHeight);
      function renderedFrame(){
        const previous=K.renderer.getRenderTarget(),pixels=new Uint8Array(innerWidth*innerHeight*4);
        K.renderer.setRenderTarget(capture);
        render(K.scene,K.camera);
        K.renderer.readRenderTargetPixels(capture,0,0,innerWidth,innerHeight,pixels);
        K.renderer.setRenderTarget(previous);
        return pixels;
      }
      function changes(a,b){
        let total=0;
        for(let i=0;i<a.length;i+=4){
          if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>65)total++;
        }
        return total;
      }
      function hash(bytes){
        let digest=2166136261;
        for(const b of bytes)digest=Math.imul(digest^b,16777619);
        return digest;
      }
      const sample=document.createElement('canvas');
      const context=sample.getContext('2d',{willReadFrequently:true});
      const q=()=>new THREE.Quaternion();

      // Measure only the cranium. Each character has its own muzzle depth.
      // Compare every projected view with its rigidly rotated neutral surface
      // to catch a collapsing or stretching skull, including in side views.
      function skullProfile(mesh,head,id){
        const origin=head.getWorldPosition(K.V()),undo=head.getWorldQuaternion(q()).invert();
        const vertex=(i,out)=>mesh.boneTransform(i,out).applyMatrix4(mesh.matrixWorld);
        // Some long-haired breeds pack the chest ruff into the same mesh.
        // Classify by the skin that drives each vertex, even at a UV seam.
        const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
        const rest=[];
        for(let i=0;i<position.count;i++){
          const joint=mesh.skeleton.bones[skinIndex.getX(i)];
          check(skinWeight.getX(i)>.999 && (joint===head || joint?.name==='Chest'),id+' invalid head skin at '+i);
          if(joint===head)rest.push({i,offset:vertex(i,K.V()).sub(origin).applyQuaternion(undo)});
        }
        check(rest.length>=.95*position.count,id+' incomplete cranium');
        const point=K.V(),rot=q();
        return degrees=>{
          art.turnFrame(degrees*Math.PI/180,0);
          K.scene.updateMatrixWorld(true);
          head.getWorldPosition(origin);head.getWorldQuaternion(rot);
          const actual=new THREE.Box2(),expected=new THREE.Box2();
          for(const {i,offset} of rest){
            actual.expandByPoint(vertex(i,point).project(K.camera));
            expected.expandByPoint(point.copy(offset).applyQuaternion(rot).add(origin).project(K.camera));
          }
          const size=actual.getSize(new THREE.Vector2()),ref=expected.getSize(new THREE.Vector2());
          check(Math.abs(size.x/ref.x-1)<.012 && Math.abs(size.y/ref.y-1)<.012,id+' deformed cranium at '+degrees);
          check(size.x>.18 && size.y>.18,id+' collapsed projection at '+degrees);
          return actual;
        };
      }
      for(const id of figures){
        cat.reset();cat.options({coat:id,privacy:true,persist:false,festival:false,wardrobe:'none',collar:'none',
          sleepAfter:120,tune:{nightOn:false}});
        await art.pending;
        cat.state.twitch=null;cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
        cat.step(.7);
        const model=art.mesh,part=name=>model.getObjectByName(name);
        const species=K.cat.species,blue=species==='whalegirl';
        counts[species]=(counts[species]||0)+1;
        check(!art.error && art.id===id && art.fullFigure && part(blue?'BlueRig':'InkPawRig')?.isObject3D,id+' missing rig');
        const pelvis=part('Pelvis'),home=pelvis.getWorldQuaternion(q()).invert();
        const head=part('Head'),skull=part(blue?'Face':'Head Mesh');
        const pinna=part('Ear.R'),listener=blue?part('Crest.R'):pinna;
        check(pinna.parent===head && skull.isSkinnedMesh && skull.skeleton.bones.includes(head),id+' head attachment');
        if(species==='dog'){
          check(part('EarTip.R').parent===part('EarFold.R') && part('EarFold.R').parent===pinna,id+' hanging ear');
        }
        const profile=skullProfile(skull,head,id);
        const yaw=()=>{
          const forward=K.V(0,0,1).applyQuaternion(pelvis.getWorldQuaternion(q()).multiply(home));
          return THREE.MathUtils.euclideanModulo(Math.atan2(forward.x,forward.z),2*Math.PI);
        };
        cat.test('turnaround');cat.step(1.22);
        const listening=listener.quaternion.clone();cat.step(.63);
        const swivel=listener.quaternion.angleTo(listening);
        check(swivel>(blue?.025:.18),id+' motion at '+listener.name+' '+swivel);
        check(art.mesh===model && model.visible && Math.abs(yaw()-Math.PI/2)<.08,id+' profile');
        check(art.hitMeshes.includes(skull) && art.hitRegion({object:skull})==='pet',id+' profile hit');
        const layers=['Eye.L','Iris.L','Eye.R','Iris.R'].map(part);
        for(const degrees of [8,20,45,90,135,180,225,270,315,340]){
          const headBox=profile(degrees);
          const bounds=art.screenBounds();
          check(bounds.top>=0 && bounds.right<=innerWidth && bounds.left>=0 && bounds.bottom<=innerHeight,id+' clipped at '+degrees);
          if(![8,45,90].includes(degrees))continue;
          // Isolate the open eyes, independent of the turn's blinks.
          const saved=layers.map(o=>[o.visible,o.morphTargetInfluences[o.morphTargetDictionary.Blink]]);
          for(const o of layers){o.visible=true;o.morphTargetInfluences[o.morphTargetDictionary.Blink]=0;}
          const frame=renderedFrame();
          for(const o of layers)o.visible=false;
          const visible=changes(frame,renderedFrame());
          for(const [i,o] of layers.entries()){
            o.visible=saved[i][0];o.morphTargetInfluences[o.morphTargetDictionary.Blink]=saved[i][1];
          }
          check(visible>18,id+' hidden eyes at '+degrees+' ('+visible+' pixels)');
          if(id==='inkpaw'){
            let gold=0;
            const x0=Math.max(0,Math.floor((1+headBox.min.x)*innerWidth/2)),x1=Math.min(innerWidth,Math.ceil((1+headBox.max.x)*innerWidth/2));
            const y0=Math.max(0,Math.floor((1+headBox.min.y)*innerHeight/2)),y1=Math.min(innerHeight,Math.ceil((1+headBox.max.y)*innerHeight/2));
            for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
              const k=(y*innerWidth+x)*4;
              if(frame[k+3]>235 && frame[k]>105 && frame[k+1]-frame[k+2]>38 && frame[k]-frame[k+2]>51)gold++;
            }
            check(gold>=10,'InkPaw lost its painted eye at '+degrees+' degrees ('+gold+' iris pixels)');
          }
        }
        cat.step(2);check(Math.abs(yaw()-Math.PI)<.015,id+' rear');
        const coat=part(blue?'Skirt':'Torso').material.map.image;
        sample.width=coat.width;sample.height=coat.height;
        context.drawImage(coat,0,0);
        atlases.add(hash(context.getImageData(0,0,coat.width,coat.height).data));
        backs.add(hash(renderedFrame()));
        cat.step(2.25);check(Math.abs(yaw()-Math.PI*1.5)<.13,id+' reverse profile');
        const mouth=part('Mouth'),jaw=mouth.morphTargetInfluences,slot=mouth.morphTargetDictionary.Open;
        check(jaw[slot]>.7,id+' no yawn on the return');
        // The chin and the lining open together. Closing only the lining
        // leaves the jaw open and can hide the difference under dark fur.
        const chin=skull.morphTargetInfluences,index=skull.morphTargetDictionary.Open;
        const opened=renderedFrame(),aperture=jaw[slot],jawAngle=chin[index];
        check(jawAngle>.7,id+' chin did not open with the mouth');
        jaw[slot]=chin[index]=0;
        const closed=renderedFrame();
        jaw[slot]=aperture;chin[index]=jawAngle;
        const changed=changes(opened,closed);
        check(changed>18,id+' profile mouth changed only '+changed+' pixels');
        cat.step(2.2);check(Math.abs(Math.sin(yaw()/2))<.01 && cat.state.turnAt==null && art.mesh===model,id+' finish');
        cat.test('turnaround');cat.step(.8);cat.key('KeyJ',true);
        const recovery=cat.state.turnReturn;
        check(cat.state.turnAt==null && recovery?.dur>0 && recovery.dur<.45,id+' start returning for input');
        cat.step(recovery.dur+.09);
        check(!cat.state.turnReturn && art.mesh===model && K.keyboard.resolve('KeyJ').down,id+' interrupt for key');
        cat.key('KeyJ',false);cat.test('turnaround');cat.step(.6);cat.sleepNow();cat.step(.1);
        check(cat.state.turnAt==null,id+' sleep interrupted');
      }
      capture.dispose();K.renderer.render=render;
      check(backs.size===figures.length && atlases.size===figures.length,'rear artwork was reused');
      cat.reset();cat.options({coat:'custom',custom:{definition:{name:'测试',colors:{fur:'#d39672'},parts:[{geometry:'sphere',anchor:'head',color:'#81aa90',position:[0,.3,0],size:[.1,.1,.1]}]}}});
      await K.cat.art.pending;cat.step(.5);
      const model=K.cat.art.mesh,anchor=K.cat.art.attachmentAnchors.head;
      check(model?.name==='InkPawFullFigure' && anchor.children.length===1 && K.cat.species==='cat','editable rig');
      const pin=anchor.children[0],before=pin.getWorldPosition(K.V());
      const hips=model.getObjectByName('Pelvis'),forward=hips.getWorldQuaternion(new THREE.Quaternion());
      cat.test('turnaround');cat.step(3.8);
      check(hips.getWorldQuaternion(new THREE.Quaternion()).angleTo(forward)>2.7 &&
        pin.getWorldPosition(K.V()).distanceTo(before)>.5,'editable full turn with attachment');
      cat.step(4.4);
      check(cat.state.turnAt==null && K.cat.art.mesh===model && pin.parent===anchor &&
        hips.getWorldQuaternion(new THREE.Quaternion()).angleTo(forward)<.15,'editable restored');
      return counts;
    });
    assert.deepEqual(report,{cat:17,dog:1,whalegirl:1});
    assert.deepEqual(errors,[]);
    console.log('19 款角色双侧、背纹、脸部轮廓、眼睛和哈欠可见性、点击区域、转身与输入打断通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
