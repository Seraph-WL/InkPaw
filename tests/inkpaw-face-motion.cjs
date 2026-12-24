// Sample the live GLB, including the eyelashes rendered over the black coat.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:420,height:430}});
    // A constant Math.random collides Three UUIDs and can replace the coat with the iris material.
    await page.addInitScript(()=>{let seed=420;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    assert(await page.evaluate(()=>['Head Mesh','Torso'].every(name=>
      K.cat.art.mesh.getObjectByName(name).material.map?.image?.width>0)),'missing painted face or torso');
    const result=await page.evaluate(()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',festival:false,persist:false,cup:false,sleepAfter:60,tune:{nightOn:false}});
      const node=name=>K.cat.art.mesh.getObjectByName(name);
      const morph=(mesh,key)=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]];
      const eye=node('Eye.R'),jaw=node('Mouth'),head=node('Head');
      const reset=()=>{
        cat.reset();
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e7;
        cat.step(.6);
      };
      function closeUp(anchor,angle,height){
        const pivot=node(anchor).getWorldPosition(K.V());
        const camera=new THREE.OrthographicCamera(-.65,.65,.65,-.65,.1,20);
        camera.position.set(5*Math.sin(angle),height,5*Math.cos(angle)).add(pivot);
        camera.lookAt(pivot);
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=256;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        return ()=>{
          K.renderer.render(K.scene,camera);
          ctx.clearRect(0,0,256,256);
          ctx.drawImage(K.renderer.domElement,0,0,256,256);
          return ctx.getImageData(0,0,256,256).data;
        };
      }
      function lashPixels(angle){
        const lashes=head.children.filter(mesh=>mesh.morphTargetDictionary?.Doze!=null);
        if(lashes.length!==2 || lashes.some(mesh=>!mesh.visible))throw Error('missing closed lids');
        const frame=closeUp('Mark.Eyes',angle,1);
        const shown=frame();
        for(const mesh of lashes)mesh.visible=false;
        const hidden=frame();
        for(const mesh of lashes)mesh.visible=true;
        let pixels=0;
        for(let i=0;i<shown.length;i+=4)if(shown[i]-hidden[i]>25)pixels++;
        return pixels;
      }
      reset();
      // A transparent last draw must not prevent the next outline pass
      // from clearing its depth buffer after the camera has orbited.
      const front=closeUp('Mark.Eyes',0,.28),side=closeUp('Mark.Eyes',1.49,.44);
      // Warm both crop sizes before comparing the exact same projection.
      // Then reproduce a transparent object immediately before the mask.
      side();front();
      const edge=K.scene.getObjectByName('InkPawSilhouette'),draw=edge.onBeforeRender;
      const still=front();
      edge.onBeforeRender=function(renderer,...rest){
        renderer.state.buffers.depth.setMask(false);
        draw.call(this,renderer,...rest);
      };
      side();
      const again=front();
      edge.onBeforeRender=draw;
      let stale=0;
      for(let i=0;i<again.length;i+=4)
        if(Math.abs(again[i]-still[i])>24 || Math.abs(again[i+3]-still[i+3])>24)stale++;
      // Across the middle of the resting white chin there should be one
      // fine contour, even where the jaw and bib have matching depths.
      // Compare with the same pose without ink to exclude painted fur.
      const crop=closeUp('Mark.Mouth',0,.23),drawn=crop();
      edge.visible=false;
      const plain=crop();
      edge.visible=true;
      let jawLine=0;
      for(let x=81;x<=175;x++){
        let runs=0,width=0,last=-1;
        for(let y=143;y<=246;y++){
          const i=4*(256*y+x);
          if(plain[i]>190 && plain[i]-drawn[i]>36){
            if(y-last>1)runs++;
            width++;last=y;
          }
        }
        if(runs===1 && width<=4)jawLine++;
      }
      cat.test('slowBlink');
      const blink=step=>{cat.step(step);return morph(eye,'Blink');};
      const lids=[blink(.25),blink(.15),blink(.37)];
      const pixels=[0,Math.PI*.34,Math.PI].map(lashPixels);
      lids.push(blink(.37),blink(.35));

      reset();
      cat.test('slowBlink');cat.step(.77);
      cat.key('KeyJ',true);
      const reopening=blink(1/60);
      cat.key('KeyJ',false);
      const reopened=blink(.20);

      reset();
      cat.test('groom');cat.step(.8);
      const licking=morph(jaw,'Open'),before=head.quaternion.clone();
      cat.key('KeyJ',true);cat.step(1/60);
      const releasing=morph(jaw,'Open'),turn=head.quaternion.angleTo(before);
      cat.key('KeyJ',false);cat.step(.3);
      const released=morph(jaw,'Open');

      // Measure the actual skinned surfaces. In the desktop projection a
      // paw well in front of the face can still appear to cover the eye.
      function gap(name,points){
        const vertices=window.posedVertices(name),index=node(name).geometry.index.array;
        const triangle=new THREE.Triangle(),nearest=K.V();
        let distance=Infinity;
        for(let i=0;i<index.length;i+=3){
          triangle.set(vertices[index[i]],vertices[index[i+1]],vertices[index[i+2]]);
          for(const p of points)distance=Math.min(distance,triangle.closestPointToPoint(p,nearest).distanceToSquared(p));
        }
        return Math.sqrt(distance);
      }
      const tongue=node('Wash tongue');
      const points=tongue.geometry.attributes.position;
      const shape=new THREE.Box3().setFromBufferAttribute(points);
      if(Math.abs(shape.min.z)>1e-5 || Math.abs(shape.max.z-1)>1e-5 ||
        !points.array.every(Number.isFinite))throw Error('invalid tongue geometry');
      let end=0;
      for(let i=1;i<points.count;i++)if(points.getZ(i)>points.getZ(end))end=i;
      const washes=[3,2.6].map(duration=>{
        reset();cat.test('groom');cat.state.act.dur=duration;
        let ticks=0;
        const to=phase=>{
          const end=Math.round(phase*duration*60);
          cat.step((end-ticks)/60);
          ticks=end;
          K.scene.updateMatrixWorld(true);
          if(window.probeContacts().length)throw Error('paw penetration at '+phase);
        };
        const licks=[.265,.37].map(phase=>{
          to(phase);
          if(!tongue.visible)throw Error('tongue missing at '+phase);
          return gap('Foreleg.L',[tongue.localToWorld(K.V().fromBufferAttribute(points,end))]);
        });
        to(.58);
        const eyes=node('Mark.Eyes').getWorldPosition(K.V());
        const digits=window.posedVertices('Foreleg.L').filter(p=>p.x>eyes.x+.08 && p.y>eyes.y);
        const brow=gap('Head Mesh',digits);
        const shut=morph(eye,'Blink');
        const retracted=!tongue.visible;
        const relativeHeight=()=>node('ToeContact.L').getWorldPosition(K.V()).y-
          node('Mark.Eyes').getWorldPosition(K.V()).y;
        const top=relativeHeight();
        to(.72);
        const descent=top-relativeHeight();
        return {licks,brow,shut,retracted,descent};
      });
      reset();
      const facing=joint=>node(joint).getWorldQuaternion(new THREE.Quaternion());
      const rest=facing('Head').invert(),ear=facing('Ear.L').invert();
      const direction=(joint,inverse)=>K.V(0,0,1).applyQuaternion(facing(joint).multiply(inverse));
      const neck=facing('Neck').invert(),chest=node('Chest').getWorldPosition(K.V());
      cat.test('slowBlink');cat.step(.8);
      const bow=direction('Neck',neck).y;
      cat.step(.75);
      const upright=direction('Neck',neck).y;
      reset();cat.test('squint');
      const squint=[.42,.54,.4,.8].map(dt=>{cat.step(dt);return morph(eye,'Blink');});
      reset();cat.test('ear');cat.step(.067);
      const earlyEar=direction('Ear.L',ear).x,earlyHead=direction('Head',rest).x;
      cat.step(.18);
      const listening=direction('Head',rest).x;
      reset();cat.test('nudge');
      const question=[.41,.54,.38].map(step=>{cat.step(step);return morph(jaw,'Open');});
      reset();cat.test('look');
      cat.step(.20);
      const orient=[morph(eye,'LookRight'),direction('Ear.L',ear).x,direction('Head',rest).x];
      const scan=[.35,.89,.99].map(step=>{cat.step(step);return direction('Head',rest).x;});
      reset();cat.test('annoy');
      const avoidance=[.8,.86,1.05].map(step=>{cat.step(step);return Math.abs(direction('Head',rest).x);});
      reset();cat.test('oops');
      const mistake=[.17,.43,.9].map(step=>{cat.step(step);return direction('Head',rest).y;});
      reset();
      for(let i=0;i<5;i++){
        cat.key('Backspace',true);cat.step(.07);cat.key('Backspace',false);cat.step(.12);
      }
      cat.step(.34);
      const backspace=K.keyboard.keyTop(K.keyboard.resolve('Backspace'),K.V()).project(K.camera);
      const center=K.cat.head.getWorldPosition(K.V()).project(K.camera);
      const recheck={active:cat.state.act?.kind==='oops',dx:backspace.x-center.x,
        gaze:morph(eye,'LookRight')-morph(eye,'LookLeft'),down:morph(eye,'LookDown')};
      reset();
      cat.test('inkpawListen');cat.step(.12);
      const lead=direction('Ear.L',ear).x-direction('Head',rest).x;
      const listen=morph(eye,'LookRight');
      reset();cat.test('inkpawLook');cat.step(.91);
      const liftGaze=direction('Head',rest).y,up=morph(eye,'LookUp');
      // The original painted chin contour became a dark bar on the white
      // fur when the head tipped back. Sample between the lip and the bib.
      const throatView=closeUp('Mark.Mouth',0,0),chin=throatView();
      edge.visible=false;
      const fur=throatView();
      edge.visible=true;
      let shade=255,thickest=0;
      for(let x=98;x<158;x++){
        let width=0;
        for(let y=158;y<238;y++){
          const i=4*(y*256+x);
          shade=Math.min(shade,fur[i]);
          if(chin[i]<140)width++;
        }
        thickest=Math.max(thickest,width);
      }
      // When the chin turns over the bib, isolate dark pixels from the neck, excluding the nose and jaw line.
      reset();cat.test('resting');cat.step(2.58);
      const bibView=closeUp('Mark.Mouth',0,2.3),torso=node('Torso');
      const coat=torso.material;
      edge.visible=false;
      const folded=bibView();
      torso.material=new THREE.MeshBasicMaterial({color:0xffffff,skinning:true,morphTargets:true});
      const unpainted=bibView();
      torso.material.dispose();torso.material=coat;edge.visible=true;
      let darkNeck=0;
      for(let y=94;y<=135;y++)for(let x=48;x<=208;x++){
        const i=4*(256*y+x);
        if(folded[i]<100 && unpainted[i]>210)darkNeck++;
      }
      reset();cat.test('inkpawLift');cat.step(.85);
      const lowerGaze=direction('Head',rest).y,down=morph(eye,'LookDown'),outward=morph(eye,'LookRight');
      const transfer=node('Chest').getWorldPosition(K.V()).x-chest.x;
      reset();cat.test('smash');cat.step(.25);
      const keys=morph(eye,'LookDown'),impact=blink(.35),check=blink(.22);

      reset();
      cat.test('bubble');
      const chatter=[.24,.16,.16,.25].map(step=>{cat.step(step);return morph(jaw,'Open');});

      reset();
      cat.test('drink');cat.step(.28);
      const glance=morph(eye,'LookDown'),descent=K.cat.lying.amount;
      reset();
      // A yawn just before sleep must not force a full stretch across the timer.
      cat.state.lastInput-=57;
      cat.test('yawn');cat.step(2.6);
      const stretching=cat.state.scene?.kind==='stretch';
      cat.step(.6);
      return {lids,pixels,stale,jawLine,reopening,reopened,licking,releasing,released,turn,chatter,
        bow,upright,squint,earlyEar,earlyHead,listening,question,orient,scan,avoidance,mistake,recheck,washes,lead,listen,liftGaze,up,shade,thickest,darkNeck,lowerGaze,down,outward,transfer,keys,impact,check,
        glance,descent,stretching,asleep:cat.state.asleep};
    });
    console.dir(result,{depth:null});
    const [half,peek,closed,narrow,open]=result.lids;
    assert(half>.42 && half<.65 && peek<half-.08 && closed>.98 && narrow>.35 && narrow<.65 && open<.1);
    assert(result.stale<8,'Outline left trails after rotating the camera');
    assert(result.pixels[0]>40 && result.pixels[1]>12 && result.pixels[2]===0);
    assert(result.reopening>.72 && result.reopening<.98 && result.reopened<.03);
    assert(result.licking>.4 && result.releasing>result.licking*.6 && result.released<.01 && result.turn<.10);
    assert(result.bow<-.05 && Math.abs(result.upright)<.025,'slow blink needs a gentle nod');
    assert(result.squint.slice(0,3).every(v=>v>.3 && v<.72) && result.squint[3]<.1,
      'a relaxed squint should keep the eyes partly open and then release');
    const [pupil,near,skull]=result.orient;
    assert(pupil>.3 && near>skull+.03 && skull<.12,'eyes and nearer ear should lead the turn');
    assert(result.earlyEar>result.earlyHead+.2 && result.listening>result.earlyHead+.06,'ear should lead the head');
    assert(result.question[0]<.01 && result.question[1]>.28 && result.question[2]<.01,'missed the mew after the tap');
    assert(result.scan[0]>.16 && result.scan[1]<-.16 && Math.abs(result.scan[2])<.04,'look around both ways');
    assert(result.avoidance[1]+.08<Math.min(result.avoidance[0],result.avoidance[2]),'check back during refusal');
    assert(result.mistake[0]>.03 && result.mistake[1]<-.25 && Math.abs(result.mistake[2])<.05,'check the key after a startle');
    const {active,dx,gaze,down}=result.recheck;
    assert(active && down>.6 && Math.abs(dx-.6*gaze)<.12,'the glance should track Backspace independently of head tilt');
    for(const wash of result.washes){
      assert(wash.licks.every(gap=>gap<.003) && wash.retracted,'tongue missed the paw');
      assert(wash.brow<.014 && wash.shut>.95 && wash.descent>.12,'brow wipe missed');
    }
    assert(result.lead>.15 && result.listen>.15 && result.liftGaze>.38 && result.up>.55);
    assert(result.jawLine>=90,'missing or doubled jaw contour above the bib');
    assert(result.shade>190,'dark paint on the white throat when looking up');
    assert(result.thickest<=4,'a thick bar across the raised chin');
    assert.equal(result.darkNeck,0,'black shoulder fur showing through the side of the resting chin');
    assert(result.transfer<-.04,'lean over the planted forepaw');
    assert(result.lowerGaze<-.43 && result.down>.74 && result.outward<.05);
    assert(result.keys>.6 && result.impact>.95 && result.check<.1);
    const [call,gap,reply,quiet]=result.chatter;
    assert(call>.24 && gap<.01 && reply>.14 && reply<call && quiet<.01);
    assert(result.glance>.55 && result.descent<.03);
    assert(!result.stretching && result.asleep);
    // Interrupt the brow wipe with either forepaw working. Sample the
    // whole descent, including the frame where the other cap rebounds.
    await page.evaluate(()=>{
      K.renderer.render=()=>{};
      const node=name=>K.cat.art.mesh.getObjectByName(name);
      const paw=node('ForePaw.L'),skin=node('Foreleg.L').skeleton;
      const bind=skin.boneInverses[skin.bones.indexOf(paw)];
      for(const layout of ['61','108'])for(const hz of [18,32,60])for(const action of ['KeyN','KeyG','KeyJ','mouse','pet']){
        cat.releaseInputs();cat.reset();cat.options({role:'both',deskKit:{layout}});
        cat.step(.75);cat.test('groom');cat.step(1.68,hz);
        const key=action.startsWith('Key') && K.keyboard.resolve(action);
        if(key)cat.key(action,true);
        else if(action==='mouse')cat.mouseButton(true,0);
        else cat.pet(true,innerWidth*.5);
        let landed=false;
        for(let i=0;i<Math.ceil(.36*hz);i++){
          if(i===Math.round(hz/15) && key)cat.key(action,false);
          cat.step(1/hz,hz);
          const hits=[...probeContacts(),...probePawKeycaps()];
          const pad=K.V(0,-1,0).transformDirection(paw.matrixWorld.clone().multiply(bind));
          const view=K.camera.position.clone().sub(paw.getWorldPosition(K.V())).normalize();
          if(pad.dot(view)>=0 || hits.length)throw Error('wash '+[layout,action,hz,i,pad.dot(view),hits]);
          if(key && !landed && key.down && (i+1)/hz>.18)throw Error('late key '+[layout,action,hz,i]);
          landed ||= key ? key.down : action==='mouse'?cat.inspect().paws.L.onMouse:cat.state.rub>.1;
        }
        if(!landed)throw Error('lost input during wash '+action);
        if(action==='mouse')cat.mouseButton(false,0);
        if(action==='pet')cat.pet(false);
      }
    });
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
