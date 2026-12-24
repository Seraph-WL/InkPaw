// Check the motion picker and the live desktop rig independently.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    const desktop=await browser.newPage({viewport:{width:480,height:490}});
    const artRequests=[];
    function collectArt(request){
      const url=new URL(request.url());
      if(url.pathname.includes('/pet-art/'))artRequests.push(path.basename(url.pathname));
    }
    desktop.on('request',collectArt);
    await desktop.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await desktop.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await desktop.evaluate(()=>{
      cat.freeze();cat.options({coat:'inkpaw',persist:false,wardrobe:'none',tune:{nightOn:false}});
      window.measureClip=(joint)=>{
        const node=K.cat.art.mesh.getObjectByName(joint);
        return {q:node.getWorldQuaternion(new THREE.Quaternion()).toArray(),
          p:node.getWorldPosition(K.V()).toArray()};
      };
    });
    const settings=await browser.newPage({viewport:{width:1300,height:900}});
    settings.on('request',collectArt);
    // Simulate a busy renderer on replay. A stalled first frame must still
    // show the jaw closing before the next breath.
    await settings.addInitScript(()=>{
      if(window===parent)return;
      const raf=window.requestAnimationFrame.bind(window);
      let yawns=0, resumeAt=0;
      window.requestAnimationFrame=callback=>raf(function run(stamp){
        if(stamp<resumeAt)return raf(run);
        callback(stamp);
      });
      addEventListener('message',({data})=>{
        if(data?.kind==='demo' && data.value==='yawn' && ++yawns===2)resumeAt=performance.now()+490;
      });
    });
    await settings.goto(pathToFileURL(path.join(web,'settings.html')).href);
    await settings.locator('[data-tab="习性"]').click();
    const child=await (await settings.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await child.waitForFunction(()=>K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await settings.locator('#more-actions').click();
    const picker=settings.locator('#preview-motion');
    assert.equal(await settings.locator('#habit-demos,#demo-heading').count(),0);
    const gestures=['inkpawListen','inkpawLift','inkpawLook','inkpawTail'];
    async function verifyPicker(){
      const visible=await picker.evaluate(select=>[...select.options].filter(o=>!o.hidden).map(o=>o.value));
      assert.equal(new Set(visible).size,41);
      assert.deepEqual(visible.filter(id=>id.startsWith('inkpaw')).sort(),[...gestures].sort());
    }
    await verifyPicker();
    await picker.selectOption('yawn');
    const mouthAtPhase=phase=>{
      const mouth=K.cat.art.mesh.getObjectByName('Mouth');
      const opening=mouth.morphTargetInfluences[mouth.morphTargetDictionary.Open];
      return phase==='open' ? opening>.9 : opening<.15;
    };
    await child.waitForFunction(mouthAtPhase,'open');
    await settings.locator('#replay-motion').click();
    await child.waitForFunction(mouthAtPhase,'closed');
    await child.waitForFunction(mouthAtPhase,'open');
    await child.evaluate(()=>addEventListener('message',event=>{
      if(event.data?.kind!=='demo')return;
      window.lastDemo=event.data.value;
      const node=K.cat.art.mesh.getObjectByName(window.trackedJoint);
      window.beforeQ=node.getWorldQuaternion(new THREE.Quaternion());
      window.beforePos=node.getWorldPosition(K.V());
    }));
    for(const [action,joint,peak,minimum] of [
      ['inkpawListen','Head',.63,.33],['inkpawLift','ToeContact.L',.79,.42],
      ['inkpawLook','Head',.92,.35],['inkpawTail','Tail.03',.50,.30]
    ]){
      const neutral=await desktop.evaluate(joint=>{
        cat.reset();cat.state.nextAct=cat.state.nextTwitch=1e6;cat.step(.45);
        return measureClip(joint);
      },joint);
      await child.evaluate(joint=>window.trackedJoint=joint,joint);
      await picker.selectOption(action);
      await child.waitForFunction(id=>{
        if(window.lastDemo!==id)return false;
        const bone=K.cat.art.mesh.getObjectByName(window.trackedJoint);
        if(id==='inkpawLift')return bone.getWorldPosition(K.V()).y-window.beforePos.y>.2;
        return bone.getWorldQuaternion(new THREE.Quaternion()).angleTo(window.beforeQ)>.12;
      },action);
      await desktop.evaluate(id=>cat.test(id),action);
      await desktop.waitForFunction(id=>cat.inspect().pose===id,action);
      const posed=await desktop.evaluate(({joint,peak})=>{cat.step(peak);return measureClip(joint);},{joint,peak});
      const dot=neutral.q.reduce((n,x,i)=>n+x*posed.q[i],0);
      const change=action==='inkpawLift'?posed.p[1]-neutral.p[1]:2*Math.acos(Math.min(1,Math.abs(dot)));
      assert(change>minimum,JSON.stringify({action,change}));
      if(process.env.INKPAW_ACTION_PREVIEWS)
        await desktop.screenshot({path:path.join(process.env.INKPAW_ACTION_PREVIEWS,action+'.png'),omitBackground:true});
      const interrupted=await desktop.evaluate(()=>{
        cat.key('KeyJ',true);cat.step(.06);
        const result={pose:cat.inspect().pose,key:K.keyboard.resolve('KeyJ').down};
        cat.key('KeyJ',false);cat.step(.4);return result;
      });
      assert.notEqual(interrupted.pose,action);
      assert(interrupted.key,action+' blocked typing');
      const finished=await desktop.evaluate(id=>{
        cat.test(id);cat.step(2.7);return cat.inspect().pose!==id;
      },action);
      assert(finished,action+' failed to finish');
      console.log(action,change.toFixed(3),'preview, typing and finish OK');
    }
    await child.evaluate(()=>window.trackedJoint='ToeContact.L');
    await picker.selectOption('inkpawLift');
    await child.waitForFunction(()=>window.lastDemo==='inkpawLift' &&
      K.cat.art.mesh.getObjectByName(window.trackedJoint).getWorldPosition(K.V()).y-window.beforePos.y>.5);
    const previewHome=await child.evaluate(()=>window.beforePos.y);
    await picker.selectOption('inkpawListen');
    await child.waitForFunction(()=>window.lastDemo==='inkpawListen');
    assert((await child.evaluate(()=>window.beforePos.y))-previewHome>.42,
      'Settings preview reset the lifted paw before switching gestures');

    const transitions=await desktop.evaluate(()=>{
      cat.reset();cat.step(.45);
      const toe=K.cat.art.mesh.getObjectByName('ToeContact.L');
      const pixel=()=>{
        const v=toe.getWorldPosition(K.V()).project(K.camera);
        return new THREE.Vector2(v.x*innerWidth/2,-v.y*innerHeight/2);
      };
      const home=pixel();
      cat.test('inkpawLift');cat.step(.79);
      const top=pixel();
      cat.test('inkpawListen');cat.step(1/60);
      const first=pixel(),steps=[first.distanceTo(top)];
      let previous=first;
      for(let i=1;i<12;i++){
        cat.step(1/60);const next=pixel();steps.push(next.distanceTo(previous));previous=next;
      }
      const settled=previous.distanceTo(home);
      cat.test('inkpawLift');cat.step(.79);
      const switches=[];
      for(const name of ['inkpawListen','inkpawTail','inkpawLook']){
        const before=pixel();cat.test(name);cat.step(1/60);
        switches.push(pixel().distanceTo(before));cat.step(1/60);
      }
      cat.key('KeyJ',true);let contact=0;
      while(contact<5 && !K.keyboard.resolve('KeyJ').down){cat.step(1/60);contact++;}
      cat.key('KeyJ',false);cat.step(.45);
      return {distance:top.distanceTo(home),first:steps[0],max:Math.max(...steps),settled,switches,contact};
    });
    console.log('Gesture transitions (pixels at 60 Hz)',transitions);
    assert(transitions.distance>30 && transitions.first<5 && transitions.max<12 && transitions.settled<3);
    assert(transitions.switches.every(change=>change<5) && transitions.contact<=3);
    const rest=await desktop.evaluate(()=>{
      cat.test('inkpawLift');cat.step(.55);cat.test('inkpawListen');cat.step(1/60);
      cat.sleepNow();cat.step(3.5);
      const asleep=cat.inspect().asleep,lying=K.cat.lying.amount,pose=cat.inspect().pose;
      cat.key('KeyG',true);
      const cap=K.keyboard.resolve('KeyG');
      for(let i=0;i<180 && !cap.down;i++)cat.step(1/60);
      const resumed=cap.down;
      cat.key('KeyG',false);return {asleep,lying,pose,resumed};
    });
    assert(rest.asleep && rest.lying>.7 && !['inkpawLift','inkpawListen'].includes(rest.pose) && rest.resumed,
      JSON.stringify(rest));
    const motion=await desktop.evaluate(()=>{
      cat.reset();cat.step(.6);
      const point=name=>K.cat.art.mesh.getObjectByName(name).getWorldPosition(K.V());
      cat.test('yawn');
      const support=['ToeContact.L','ToeContact.R'].map(point);
      let previous=point('ForeLower.L'),maxStep=0,supportDrift=0,closest=Infinity;
      for(let i=0;i<96;i++){
        cat.step(1/30);
        const elbow=point('ForeLower.L');
        maxStep=Math.max(maxStep,elbow.distanceTo(previous));previous=elbow;
        for(const [j,name] of ['ToeContact.L','ToeContact.R'].entries()){
          const toe=point(name);
          supportDrift=Math.max(supportDrift,toe.distanceTo(support[j]));
          closest=Math.min(closest,toe.distanceTo(point('Mark.Mouth')));
        }
      }
      cat.test('resting');cat.step(2);
      const angles=['L','R'].map(side=>{
        const elbow=point('ForeLower.'+side);
        return point('ForeUpper.'+side).sub(elbow).angleTo(point('ForePaw.'+side).sub(elbow))*180/Math.PI;
      });
      return {maxStep,supportDrift,closest,angles};
    });
    assert(motion.maxStep<.15 && motion.supportDrift<.025 && motion.closest>1.2,JSON.stringify(motion));
    assert(motion.angles.every(angle=>angle>30 && angle<100) &&
      Math.abs(motion.angles[0]-motion.angles[1])<20,JSON.stringify(motion));
    const definition=await desktop.evaluate(()=>K.cat.currentDefinition());
    const imported={coat:'custom',custom:{...definition.colors,fur:'#945678',definition}};
    await settings.evaluate(look=>inkPreview.sync(look),imported);
    await child.waitForFunction(()=>K.cat.look.coat==='custom' && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await verifyPicker();
    await desktop.evaluate(async look=>{
      cat.options(look);await K.cat.art.pending;
      for(const pose of ['resting','sidelying','drink','turnaround']){
        cat.test(pose);cat.step(3);cat.test('sitting');cat.step(2);
      }
    },imported);
    assert.equal(artRequests.filter(x=>x==='inkpaw-full.glb').length,2);
    assert.deepEqual([...new Set(artRequests)].sort(),['inkpaw-full.glb']);
    console.log('Desktop and settings each loaded one GLB. Imported InkPaw retained the rig and four authored motions.');
    imported.custom.definition={...definition,shape:{...definition.shape,girth:1.15}};
    await settings.evaluate(look=>inkPreview.sync(look),imported);
    await child.waitForFunction(()=>{
      const chest=K.cat.art.mesh?.getObjectByName('Torso');
      return K.cat.look.custom.definition.shape.girth===1.15 && chest?.morphTargetInfluences[chest.morphTargetDictionary.Girth]>.8;
    });
    await verifyPicker();
    assert.equal(artRequests.filter(x=>x==='inkpaw-full.glb').length,2,'resizing must retain the live rig');
    await settings.evaluate(()=>inkPreview.sync({coat:'orange'}));
    await child.waitForFunction(()=>K.cat.art.id==='orange' && !K.cat.art.pending);
    await verifyPicker();
    assert(await child.evaluate(()=>['Listen','Lift','Look','Tail'].every(
      action=>K.cat.art.gestureDuration('inkpaw'+action)>0)));
    assert.deepEqual(artRequests.filter(x=>x!=='inkpaw-full.glb'),['orange.glb']);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
