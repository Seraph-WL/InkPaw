// Sample the displayed Blender bones, including the frames before and
// after contact. The spring targets alone cannot detect elbow flips.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:480,height:490}});
    const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('ToeContact.R'));
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const result=await page.evaluate(()=>{
      cat.options({coat:'inkpaw',role:'both',deskKit:{layout:'108'},tune:{nightOn:false,gamepadOn:true},
        cup:true,persist:false,privacy:false});
      K.renderer.render=()=>{};
      const rig=K.cat.art.mesh, bone=name=>rig.getObjectByName(name);
      const joints=['ToeContact.R','ToeContact.L','ForeLower.R','ForeLower.L'].map(bone);
      const pose=()=>joints.map(joint=>joint.getWorldPosition(K.V()));
      const skull=bone('Head'),sk=bone('Head Mesh').skeleton;
      const bind=sk.boneInverses[sk.bones.indexOf(skull)];
      function nose(){
        skull.updateWorldMatrix(true,false);
        return K.V(0,0,1).transformDirection(skull.matrixWorld.clone().multiply(bind));
      }
      const checks={};
      // Exercise the actual desktop loop. A 24 Hz render interval exceeds
      // the nominal travel time of a physical keystroke.
      cat.visible(false);
      let clock=performance.now(),next;
      performance.now=()=>clock;
      window.requestAnimationFrame=cb=>{next=cb;return 1;};
      cat.visible(true);
      const frame=()=>{clock+=1000/24;next(clock);};
      for(let i=0;i<9;i++)frame();
      const start=pose();
      cat.key('KeyA',true);cat.key('KeyA',false);
      frame();
      const middle=pose(),early=cat.inspect().hints.length;
      frame();
      const end=pose(),side=end[0].distanceTo(start[0])>.1?0:1;
      checks.desktop={early,landed:cat.inspect().hints[0]?.key,lift:middle[side].y-start[side].y,
        progress:start[side].distanceTo(middle[side])/start[side].distanceTo(end[side])};
      cat.freeze();
      Math.random=()=>.42; // three light touches, and a paw tap instead of the tail
      function run(action,frames,sample){
        cat.reset();cat.step(1);
        const home=pose(), peak=[0,0,0,0];
        let last=home;
        if(action==='gamepad')cat.gamepad(4097,0,0,0,0);
        else cat.test(action);
        for(let i=1;i<=frames;i++){
          cat.step(1/60);
          const now=pose();
          now.forEach((v,j)=>peak[j]=Math.max(peak[j],v.distanceTo(last[j])));
          sample(i,now,home);
          last=now;
        }
        return {peak,returned:Math.max(...last.slice(0,2).map((v,j)=>v.distanceTo(home[j])))};
      }
      let hits=0,fallen=false,touching=false,penetration=0,fallAt=0;
      const glances=[];
      const push=run('push',468,()=>{
        const cup=K.cup.group;
        const gaze=nose();
        glances.push([gaze.x,gaze.y]);
        if(fallen)return;
        cup.updateWorldMatrix(true,false);
        const edge=posedVertices('Foreleg.R').map(v=>cup.worldToLocal(v)).filter(v=>v.y>.02 && v.y<cup.userData.top);
        const gap=Math.min(...edge.map(v=>Math.hypot(v.x,v.z)))-K.cup.radius;
        penetration=Math.max(penetration,-gap);
        const near=gap<.012;
        if(near && !touching && !fallen)hits++;
        touching=near;
        if(cat.state.cupFall){fallen=true;fallAt=glances.length;}
      });
      checks.push={...push,hits,fallen,penetration,
        watch:glances.filter(([x,y])=>x<-.38 && y<-.16).length,
        following:Math.min(...glances.slice(fallAt,fallAt+45).map(([,y])=>y))};
      const board=K.keyboard.group;
      const grip=[],high=[],flaring=[],brace=[];
      checks.smash=run('smash',110,i=>{
        const collisions=probeContacts();
        if(collisions.length)throw Error('slam '+i+' '+collisions);
        if(i>=12 && i<=35){
          brace.push(nose().y);
          const lip=board.worldToLocal(K.keyboard.rearLip(board.position.x,K.V()));
          high.push(board.position.y);
          for(const side of ['R','L']){
            if(i>=21 && i<=25)flaring.push(bone('ForeLower.'+side).getWorldPosition(K.V()).y-
              bone('ForeUpper.'+side).getWorldPosition(K.V()).y);
            const surface=posedVertices('Foreleg.'+side).map(v=>board.worldToLocal(v)).filter(v=>v.z>lip.z-.047);
            grip.push(Math.min(...surface.map(v=>v.y))-lip.y);
          }
        }
      });
      checks.grip={lift:Math.max(...high),error:Math.max(...grip.map(Math.abs)),
        elbow:Math.max(...flaring),look:Math.min(...brace)};
      cat.reset();cat.step(.7);
      cat.key('ControlLeft',true);
      cat.key('KeyS',true);cat.key('KeyS',false);
      cat.key('ControlLeft',false);
      for(let i=1;i<=12;i++){
        cat.step(1/60);
        if(K.keyboard.resolve('KeyS').down)checks.shortcut??=i;
      }
      // The grip can begin on a held cap, well ahead of the rear lip.
      for(const code of ['KeyA','F1']){
        const key=K.keyboard.resolve(code);
        cat.key(code,true);cat.step(.15);
        if(!key.down)throw Error('missing held key '+code);
        cat.test('smash');
        for(let i=1;i<=21;i++){
          cat.step(1/60);
          const hits=[...probeContacts(),...probePawKeycaps()];
          if(hits.length)throw Error('lifting from '+code+' '+i+' '+hits);
          checks.pressedInAir ||= key.down;
        }
        cat.step(1.4);
        checks.resumed=(checks.resumed??true) && key.down;
        cat.key(code,false);cat.step(.3);
      }
      const fur=['R','L'].map(side=>bone('Foreleg.'+side));
      const spread=[0,0],curl=[0,0];
      const lifts=[0,0],feet=[],weight=[0,0],chest=bone('Chest');
      const loops=[[],[]],lastHeight=[0,0];
      const shoulders=['R','L'].map(side=>bone('ForeUpper.'+side)),lead=[0,0];
      let handovers=0;
      run('knead',185,(i,now)=>{
        if(i<35)return;
        const height=now.slice(0,2).map(p=>board.worldToLocal(p.clone()).y);
        feet.push(Math.min(...height));
        if(height.every(h=>h<.14))handovers++;
        // Bone R is on screen left. The ribcage travels right while
        // it is raised and vice versa, even with a cheek rub playing.
        height.forEach((h,j)=>{
          if(h>.159 && h<.214)loops[Number(h>lastHeight[j])].push(board.worldToLocal(now[j].clone()).z);
          lastHeight[j]=h;
          const mesh=fur[j],morph=k=>mesh.morphTargetInfluences[mesh.morphTargetDictionary[k]];
          if(h>.22){
            lifts[j]++;weight[j]+=chest.getWorldPosition(K.V()).x;
            lead[j]+=shoulders[1-j].getWorldPosition(K.V()).z-shoulders[j].getWorldPosition(K.V()).z;
            curl[j]=Math.max(curl[j],morph('ToeCurl'));
          }
          if(h<.14)spread[j]=Math.max(spread[j],morph('Splay'));

        });
      });
      const depth=loops.map(path=>path.reduce((a,b)=>a+b,0)/path.length);
      checks.knead={lifts,spread,curl,depth,handovers,lead:lead.map((z,j)=>z/lifts[j]),
        transfer:weight[0]/lifts[0]-weight[1]/lifts[1],low:Math.min(...feet),high:Math.max(...feet)};
      let strike;
      checks.swat=run('swat',75,(i,[,paw],[,home])=>{
        if(i===12)checks.aim=nose().toArray();
        if(i===31)checks.follow=nose().toArray();
        if(i===15){
          strike=paw;checks.delivery=paw.x-home.x;
          checks.clearance=paw.y-home.y;
          // Measure the same dorsal and palmar vertices on the first ring above the toes.
          const leg=bone('Foreleg.L'),bind=leg.geometry.attributes.position;
          const skin=posedVertices(leg);
          const ring=skin.map((_,j)=>j).filter(j=>Math.abs(bind.getY(j)-.21)<.01)
            .sort((a,b)=>bind.getZ(a)-bind.getZ(b));
          checks.wrist=skin[ring[0]].distanceTo(skin[ring.at(-1)]);
        }
        if(i===20)checks.sweep=paw.z-strike.z;
      });
      checks.nudge=run('nudge',84,i=>{
        if(!checks.tap && cat.inspect().hints.length)checks.tap=i;
      });
      run('nudge',54,i=>{if(i===20)cat.mouseMove(-75,15);});
      checks.interrupted=cat.inspect().hints.length;
      // The other voluntary cue taps Space with the tail, with no
      // physical switch event or demonstration metadata attached.
      Math.random=()=>.1;
      run('nudge',50,()=>{
        if(K.keyboard.resolve('Space').down)checks.tail=cat.inspect().tailKey;
      });
      Math.random=()=>.42;
      const gaps=[];
      checks.gamepad=run('gamepad',226,(i,[left,right])=>{
        if(i===3)checks.stagger=left.y-right.y;
        if(i===24 || i===49)gaps.push(left.distanceTo(K.gamepad.grip(-1,K.V())),right.distanceTo(K.gamepad.grip(1,K.V())));
        if(i===26)cat.gamepad(8194,0,0,0,0);
        if(i===28)checks.hop=right.y-K.gamepad.grip(1,K.V()).y;
        if(i===53)cat.gamepad(0,0,0,0,0);
      });
      checks.gaps=gaps;
      cat.gamepad(4096,0,0,0,0);cat.gamepad(0,0,0,0,0);
      const startY=K.gamepad.grip(-1,K.V()).y;
      for(let i=1;i<=26;i++){
        cat.step(1/60);
        const target=K.gamepad.grip(-1,K.V());
        if(target.y<startY-.015 && !checks.quickButton)
          checks.quickButton={frame:i,gap:target.distanceTo(pose()[0])};
      }
      cat.gamepad(16|32,0,0,0,0);cat.step(.35);
      pose().slice(0,2).forEach((toe,i)=>gaps.push(toe.distanceTo(K.gamepad.grip(i?1:-1,K.V()))));
      return checks;
    });
    console.log(JSON.stringify(result));
    const {desktop,push,swat,nudge,gamepad}=result;
    assert(!desktop.early && desktop.landed==='KeyA' && desktop.lift>.035 && desktop.progress>.05 && desktop.progress<.85);
    assert(push.fallen && push.hits>=3 && push.penetration<.015 && Math.max(...push.peak)<.10,'cup contact or withdrawal');
    assert(push.watch>180 && push.following<-.40,'head did not track the cup off the desk');
    assert(result.grip.lift>.45 && result.grip.error<.012 && result.smash.returned<.01,'keyboard grasp or recovery');
    assert(result.grip.elbow<-.15 && result.grip.look<-.24 && Math.max(...result.smash.peak.slice(2))<.10,
      'elbows flared or gaze left the board during the lift');
    assert(!result.pressedInAir && result.resumed && result.shortcut<=5,'held key or rapid chord handoff');
    assert(result.knead.lifts.every(n=>n>10) && result.knead.low>.12 && result.knead.high<.14,'kneading support');
    assert(result.knead.spread.every(n=>n>.6) && result.knead.curl.every(n=>n>.4),
      'both forepaws should open under load and curl in flight');
    assert(result.knead.handovers>0 && result.knead.lead.every(z=>z>.05),
      'both paws should settle before the supporting shoulder advances');
    assert(result.knead.transfer>.10,'kneading weight did not follow the supporting paw');
    assert(result.knead.depth[0]-result.knead.depth[1]>.026,'kneading paws should reach forward on the downstroke');
    assert(result.delivery>.7 && result.sweep>.045 && Math.max(...swat.peak)<.19,'missed or discontinuous swipe');
    assert(result.clearance>.34 && result.wrist>.15 && result.wrist<.22,'swipe too low or wrist lost its round profile');
    assert(result.aim[0]>.45 && result.aim[0]<.60 && result.aim[1]<0 && result.follow[0]>.42 && result.follow[1]<-.14,
      'eyes and muzzle should follow the low swat target into the return stroke');
    assert(result.tap>=25 && result.tap<=33 && Math.max(...nudge.peak)<.16,'voluntary tap timing');
    assert.equal(result.tail,'Space','voluntary tail tap missed the bar');
    assert.equal(result.interrupted,0,'an interrupted gesture pressed a key');
    assert(result.stagger>.035 && result.hop>.02 && result.gaps.every(d=>d<.005),'gamepad pickup or button change');
    assert(result.quickButton?.frame>=8 && result.quickButton.gap<.035,'controller tap missed or fired in mid-air');
    for(const motion of [push,swat,nudge,gamepad])assert(motion.returned<.01,'paw did not recover');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
