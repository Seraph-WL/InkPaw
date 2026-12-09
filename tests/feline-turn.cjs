// Check a complete turn through the same actions used by settings and the desktop.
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
    await p.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art.id==='inkpaw');
    const report=await p.evaluate(async()=>{
      const check=(ok,label)=>{if(!ok)throw new Error(label);};
      cat.freeze();
      const cats=Object.keys(PET_ART).filter(id=>!['spaniel','deepseekChan'].includes(id)),backs=new Set();
      function skullBox(head){
        head.updateWorldMatrix(true,false);
        const point=new THREE.Vector3(),positions=head.geometry.attributes.position;
        const bounds=new THREE.Box2();
        for(let i=0;i<positions.count;i++){
          if(head.isSkinnedMesh)head.boneTransform(i,point);else point.fromBufferAttribute(positions,i);
          point.applyMatrix4(head.matrixWorld).project(K.camera);
          bounds.expandByPoint(point);
        }
        return bounds;
      }
      function projectedSkull(head,degrees){
        K.cat.art.turnFrame(degrees*Math.PI/180,0);
        const size=skullBox(head).getSize(new THREE.Vector2());
        return {width:size.x*innerWidth/2,height:size.y*innerHeight/2};
      }
      const capture=new THREE.WebGLRenderTarget(innerWidth,innerHeight);
      function renderedFrame(){
        const previous=K.renderer.getRenderTarget(),pixels=new Uint8Array(innerWidth*innerHeight*4);
        K.renderer.setRenderTarget(capture);K.renderer.render(K.scene,K.camera);
        K.renderer.readRenderTargetPixels(capture,0,0,innerWidth,innerHeight,pixels);
        K.renderer.setRenderTarget(previous);return pixels;
      }
      for(const id of cats){
        cat.reset();cat.options({coat:id,privacy:true,persist:false,festival:false,wardrobe:'none',collar:'none'});await K.cat.art.pending;
        // Measure the turn's listening gesture without an unrelated idle flick
        // starting on the comparison frame.
        cat.state.twitch=null;cat.state.nextTwitch=Infinity;cat.state.nextBlink=Infinity;
        const art=K.cat.art.mesh,full=id==='inkpaw';
        const pelvis=full && art.getObjectByName('Pelvis'),home=full && pelvis.getWorldQuaternion(new THREE.Quaternion()).invert();
        check(!art.getObjectByName('turningCat'),id+' allocated before use');
        cat.test('turnaround');cat.step(1.22);
        const shell=full?art.getObjectByName('Ear.R'):art.getObjectByName('turnEar0').parent;
        const listening=full?shell.quaternion.clone():shell.rotation.z;cat.step(.63);
        const swivel=full?shell.quaternion.angleTo(listening):Math.abs(shell.rotation.z-listening);
        check(swivel>.18,id+' listening ear did not swivel on its socket');
        const rig=full?art:art.getObjectByName('turningCat'),head=rig.getObjectByName(full?'Head Mesh':'turnSkull'),ear=full?shell:rig.getObjectByName('turnEar0');
        const yaw=()=>{
          if(!full)return rig.rotation.y;
          const forward=K.V(0,0,1).applyQuaternion(pelvis.getWorldQuaternion(new THREE.Quaternion()).multiply(home));
          return THREE.MathUtils.euclideanModulo(Math.atan2(forward.x,forward.z),2*Math.PI);
        };
        check(rig.visible && Math.abs(yaw()-Math.PI/2)<.08,id+' profile');
        check(full?ear.parent===rig.getObjectByName('Head') && head.skeleton.bones.includes(ear.parent):ear.parent.parent===head.parent && rig.getObjectByName('turnWhiskers').parent===head.parent,id+' attachment');
        check(K.cat.art.hitMeshes.includes(head) && K.cat.art.hitRegion({object:head})==='pet',id+' profile hit');
        const bounds=K.cat.art.screenBounds();
        check(bounds.top>=0 && bounds.right<=innerWidth && bounds.left>=0 && bounds.bottom<=innerHeight,id+' clipped');
        // Measure the crown and jaw without ears, whiskers or neck. A tall ear
        // or a wide shoulder can hide a collapsed skull in full-figure bounds.
        const front=projectedSkull(head,8),wedge=id==='devon'||id==='siamese';
        for(const degrees of [20,45,90,135,180,225,270,315,340]){
          const view=projectedSkull(head,degrees);
          check(view.height>=front.height*.95,id+' lost cranium height at '+degrees);
          check(view.width<=front.width*(wedge?1.12:1.06),id+' stretched skull at '+degrees);
        }
        if(id==='inkpaw'){
          // Sample an open eye independently of the turn's deliberate blinks.
          const layers=['Eye.L','Iris.L','Eye.R','Iris.R'].map(name=>art.getObjectByName(name));
          for(const degrees of [8,45,90]){
            K.cat.art.turnFrame(degrees*Math.PI/180,0);
            const closed=layers.map(o=>o.morphTargetInfluences[o.morphTargetDictionary.Blink]);
            for(const layer of layers)layer.morphTargetInfluences[layer.morphTargetDictionary.Blink]=0;
            const headBox=skullBox(head);
            const frame=renderedFrame();
            layers.forEach((layer,i)=>layer.morphTargetInfluences[layer.morphTargetDictionary.Blink]=closed[i]);
            let gold=0;
            const x0=Math.max(0,Math.floor((1+headBox.min.x)*innerWidth/2)),x1=Math.min(innerWidth,Math.ceil((1+headBox.max.x)*innerWidth/2));
            const y0=Math.max(0,Math.floor((1+headBox.min.y)*innerHeight/2)),y1=Math.min(innerHeight,Math.ceil((1+headBox.max.y)*innerHeight/2));
            for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
              const k=(y*innerWidth+x)*4;
              if(frame[k+3]>235 && frame[k]>105 && frame[k+1]-frame[k+2]>38 && frame[k]-frame[k+2]>51)gold++;
            }
            check(gold>=10,'Inkpaw lost its painted eye at '+degrees+' degrees ('+gold+' iris pixels)');
          }
        }
        cat.step(2);check(Math.abs(yaw()-Math.PI)<.015,id+' rear');
        const coat=full?rig.getObjectByName('Torso').material.map.image:rig.getObjectByName('turnBody').material.uniforms.mapAround.value.image;
        if(full){
          const sample=document.createElement('canvas');sample.width=coat.width;sample.height=coat.height;
          sample.getContext('2d').drawImage(coat,0,0);backs.add(sample.toDataURL());
        }else backs.add(coat.toDataURL());
        cat.step(2.25);check(Math.abs(yaw()-Math.PI*1.5)<.13,id+' reverse profile');
        const mouth=full && rig.getObjectByName('Mouth');
        const jaw=full?mouth.morphTargetInfluences:head.material.uniforms.jaw;
        const slot=full?mouth.morphTargetDictionary.Open:'value';
        check(jaw[slot]>.7,id+' no yawn on the return');
        const opened=renderedFrame(),aperture=jaw[slot];
        jaw[slot]=0;const closed=renderedFrame();jaw[slot]=aperture;
        let changed=0;
        for(let i=0;i<closed.length;i+=4){
          if(Math.abs(opened[i]-closed[i])+Math.abs(opened[i+1]-closed[i+1])+Math.abs(opened[i+2]-closed[i+2])>65)changed++;
        }
        check(changed>18,id+' profile mouth changed only '+changed+' pixels');
        cat.step(2.2);check((full?Math.abs(Math.sin(yaw()/2))<.01:!rig.visible) && cat.state.turnAt==null,id+' finish');
      }
      capture.dispose();
      check(backs.size===cats.length,'rear coats were reused');
      cat.test('turnaround');cat.step(.8);cat.key('KeyJ',true);cat.step(.18);
      check(cat.state.turnAt==null && !K.cat.art.mesh.getObjectByName('turningCat').visible && K.keyboard.resolve('KeyJ').down,'interrupt for key');
      cat.key('KeyJ',false);cat.test('turnaround');cat.step(.6);cat.sleepNow();cat.step(.1);
      check(cat.state.turnAt==null,'sleep interrupted');
      cat.reset();cat.options({coat:'custom',custom:{definition:{name:'测试',colors:{fur:'#d39672'},parts:[{geometry:'sphere',anchor:'head',color:'#81aa90',position:[0,.3,0],size:[.1,.1,.1]}]}}});
      check(!K.cat.art.mesh && K.cat.species==='cat','editable rig');
      cat.test('turnaround');cat.step(3.8);check(!K.cat.body.matrixAutoUpdate,'editable full turn');
      cat.step(4.4);check(K.cat.body.matrixAutoUpdate && cat.state.turnAt==null,'editable restored');
      return cats.length;
    });
    assert.equal(report,17);assert.deepEqual(errors,[]);console.log('17 款猫双侧、背纹、轮廓边界、遮挡骨架、点击区域、转回正面、自定义猫与输入打断通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
