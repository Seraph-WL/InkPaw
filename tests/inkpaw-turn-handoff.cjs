// A turn may be interrupted on either profile, mid-step, or during the rear hold.
// Measure the GLB bones on both sides of the event, not only the final pose.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const probe=require('./full-figure-review/contact-probe.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    // The large curled tails can cross the flank on the rear hold or
    // on an interrupted return even when the short coat clears both.
    const breeds=await check('inkpaw');
    for(const coat of process.argv.includes('--all')?breeds:['ragdoll','maine'])await check(coat);
  }finally{await browser.close();}
  async function check(coat){
    const page=await browser.newPage({viewport:{width:480,height:490}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    const breeds=await page.evaluate(async coat=>{
      Math.random=()=>.42;
      cat.freeze();
      cat.options({coat,persist:false,sleepAfter:120,collar:'red',tune:{nightOn:false}});
      await K.cat.art.pending;
      if(K.cat.art.id!==coat || K.cat.art.error)throw Error('Failed to load '+coat);
      K.renderer.render=()=>{};
      if(coat==='inkpaw')return Object.keys(K.catCoatArt.profiles);
    },coat);
    await page.evaluate(probe);
    const report=await page.evaluate(()=>{
      const node=name=>K.cat.art.mesh.getObjectByName(name);
      const joints=['Pelvis','Head','Mark.Mouth','ToeContact.L','ToeContact.R','ForeLower.L','ForeLower.R',
        'HindPaw.L','HindPaw.R','TailContact'].map(node);
      const positions=()=>joints.map(bone=>bone.getWorldPosition(K.V()));
      const facing=()=>joints[0].getWorldQuaternion(new THREE.Quaternion());
      const delta=(a,b)=>Math.max(...a.map((point,i)=>point.distanceTo(b[i])));
      function start(){
        cat.reset();cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
        cat.step(.7);
      }
      start();
      const seated=facing(),neutral=joints[1].getWorldQuaternion(new THREE.Quaternion());
      cat.test('turnaround');cat.step(.28);
      const headLead=neutral.angleTo(joints[1].getWorldQuaternion(new THREE.Quaternion()));
      const hipLead=seated.angleTo(facing());
      // Measure the skinned pads and haunches against the actual desk. A
      // toe marker alone misses the fur sweeping through the keyboard edge.
      const pads=['Foreleg.R','Foreleg.L','HindPaw.R Mesh','HindPaw.L Mesh'];
      const anchors=['ToeContact.R','ToeContact.L','HindPaw.R','HindPaw.L'].map(node);
      const lifts=[0,0,0,0],raised=[false,false,false,false];
      let slip=0,gap=0,clearance=Infinity,previousFeet;
      start();cat.test('turnaround');
      for(let frame=1;frame<=480;frame++){
        cat.step(1/60);
        const hits=[...probeContacts(),...probeTailContacts()];
        if(hits.length)throw Error('Turn collision '+hits+' frame '+frame);
        const feet=anchors.map(b=>b.getWorldPosition(K.V()));
        const heights=[...pads,'Haunch.R','Haunch.L','Tail'].map(name=>{
          let low=Infinity;
          for(const v of posedVertices(name))low=Math.min(low,v.y-K.keyboard.surfaceAt(v.x,v.z));
          return low;
        });
        // The front pads rest on the lower rear lip before stepping down
        // and after returning. In the turn all four feet are on the desk.
        const walking=frame>=57 && frame<=429;
        const lowest=Math.min(...heights);
        if(lowest<-.036)throw Error('Keyboard penetration frame '+frame+' '+lowest);
        if(walking)clearance=Math.min(clearance,lowest);
        for(const i of [0,2]){
          gap=Math.max(gap,Math.min(heights[i],heights[i+1]));
          if(walking)slip=Math.max(slip,Math.min(feet[i].distanceTo(previousFeet[i]),
            feet[i+1].distanceTo(previousFeet[i+1])));
        }
        for(let i=0;i<4 && walking;i++){
          if(!raised[i] && heights[i]>.035){raised[i]=true;lifts[i]++;}
          if(heights[i]<.01)raised[i]=false;
        }
        previousFeet=feet;
      }
      let worst=0,first=0,frames=0;
      const events=[];
      for(const [age,event] of [[.73,'KeyJ'],[1.85,'Space'],[2.48,'mouse'],[3.7,'KeyG'],
          [4.56,'drink'],[5.4,'sleeping'],[6.1,'sitting'],[7.34,'KeyJ']]){
        start();cat.test('turnaround');cat.step(age);
        let previous=positions();
        const key=K.keyboard.resolve(event);
        if(key){cat.key(event,true);cat.key(event,false);}
        else if(event==='mouse'){cat.mouseButton(true);cat.mouseButton(false);}
        else cat.test(event);
        if(delta(previous,positions())>.00001)throw Error(event+' snapped at dispatch');
        for(let i=0;i<50;i++){
          cat.step(1/60);
          const next=positions(),step=delta(previous,next);
          worst=Math.max(worst,step);previous=next;frames++;
          if(!i)first=Math.max(first,step);
          const hits=[...probeContacts(),...probeTailContacts()];
          if(hits.length)throw Error(event+' collision '+hits+' frame '+i);
          if(!cat.state.turnReturn)break;
          if(key?.down || cat.inspect().paws.L.onMouse || cat.state.lying)throw Error('Too early: '+event);
        }
        if(cat.state.turnAt!=null || cat.state.turnReturn || seated.angleTo(facing())>.05)
          throw Error('Did not complete turn for '+event);
        if(key){
          for(let i=0;i<20 && !key.down;i++)cat.step(1/60);
          if(!key.down)throw Error('Lost short tap '+event);
        }else if(event==='mouse'){
          cat.step(.19);
          if(!cat.inspect().paws.L.onMouse)throw Error('Lost click');
        }else if(event==='drink'||event==='sleeping'){
          cat.step(2);
          if(K.cat.lying.amount<.9)throw Error('Missed '+event);
        }
        events.push(event);
      }
      // A turn from a live mouse grip must include the return to the lip.
      start();cat.mouseMove(55,12);cat.step(.34);
      if(!cat.inspect().paws.L.onMouse)throw Error('Missing initial grip');
      const mousePaw=node('ToeContact.R');
      let toe=mousePaw.getWorldPosition(K.V()),pickup=0;
      cat.test('turnaround');
      for(let i=0;i<30;i++){
        cat.step(1/60);
        const p=mousePaw.getWorldPosition(K.V());
        pickup=Math.max(pickup,p.distanceTo(toe));toe=p;
      }
      start();cat.test('turnaround');cat.step(3.7);
      cat.test('sitting');cat.step(.1);cat.reset();cat.step(.1);
      if(cat.state.turnReturn || seated.angleTo(facing())>.05)throw Error('Reset left a stale turn');
      return {events,frames,headLead,hipLead,first,worst,pickup,slip,gap,clearance,lifts};
    });
    await page.close();
    console.log(coat,report);
    assert(report.headLead>.25 && report.hipLead<.06);
    assert(report.clearance>-.008 && report.gap<.008,'A sole left the desk or went through it');
    assert(report.slip<.001,'A pair of paws slid together');
    assert(report.lifts.every(n=>n>=6 && n===report.lifts[0]),'Uneven footfalls');
    assert(report.first<.09 && report.worst<.24 && report.pickup<.18);
    return breeds;
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
