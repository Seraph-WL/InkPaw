// Measure the actual skinned faces and right fingertips, including during
// a turn. Matching the name of an accessory or IK target alone is insufficient.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{let seed=315;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const coats=await page.evaluate(()=>{
      cat.freeze();
      cat.options({festival:false,persist:false,language:'zh',cup:true,sound:true,keyVolume:.5,
        sleepAfter:0,inputMode:'exact',tune:{nightOn:false}});
      window.chimes=[];
      K.sound.keystroke=(name,volume)=>{if(name==='ceramic')chimes.push(volume);};
      window.part=name=>K.cat.art.mesh.getObjectByName(name);
      window.at=name=>part(name).getWorldPosition(K.V());
      window.cue=(state,time)=>{cat.setAgent({state});cat.step(time);};
      window.check=(ok,detail)=>{if(!ok)throw Error(K.cat.art.id+' '+cat.inspect().links.agent+' '+detail);};
      window.prepare=async coat=>{
        cat.setAgent({state:'idle',immediate:true});
        cat.options({coat,cup:true,deskKit:{cupStyle:'classic'}});
        await K.cat.art.pending;
        check(K.cat.art.id===coat,'failed to load '+coat);
        cat.reset();cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
        cat.step(.58);
        chimes.length=0;
      };
      window.rimGap=()=>{
        const {group,radius}=K.cup;
        const tip=part(K.cat.species==='whalegirl'?'Hand.R Mesh':'Foreleg.R');
        let gap=Infinity;
        for(const p of posedVertices(tip)){
          group.worldToLocal(p);
          gap=Math.min(gap,Math.hypot(Math.hypot(p.x,p.z)-radius,p.y-group.userData.top));
        }
        return gap;
      };
      return Object.keys(CatProfiles.names);
    });
    assert.equal(coats.length,19);
    for(const coat of coats){
      await page.evaluate(async coat=>{
        await prepare(coat);
        const {art,outfit}=K.cat,blue=coat==='deepseekChan';
        const cup=K.cup.group.position.clone();
        cue('thinking',.117);
        const frame=part('readingGlasses');
        check(frame?.visible && outfit.slots.eyewear==='readingGlasses','missing eyewear');
        const initial=frame.position.y,lenses=frame.getObjectByName('Tea lenses');
        const bounds=new THREE.Box3().setFromBufferAttribute(lenses.geometry.attributes.position);
        const radius=bounds.max.y,offset=bounds.max.x-radius;
        check(lenses.material.transparent && !lenses.material.depthWrite,'opaque glass');
        const face=art.hitMeshes.filter(m=>/^(Head Mesh|Nose|Eye|Iris|Face|Mouth|Lashes|Hair • crown|Temple lock|Whiskers)/.test(m.name));
        function clear(centered=false){
          K.scene.updateMatrixWorld(true);
          const inverse=frame.matrixWorld.clone().invert();
          for(const mesh of face){
            const points=posedVertices(mesh);
            for(const v of points){
              v.applyMatrix4(inverse);
              const x=Math.abs(v.x),r=Math.hypot(x-offset,v.y);
              const wire=Math.abs(r-radius-.007)<.013;
              const bridge=x<offset-radius && v.y>.008 && v.y<.055;
              if(r<radius || wire || bridge)check(v.z<(wire?-.013:0),mesh.name+' crosses glasses');
            }
            if(centered && mesh.name.startsWith('Iris')){
              const p=new THREE.Box3().setFromPoints(points).getCenter(K.V());
              check(Math.hypot(Math.abs(p.x)-offset,p.y)<.42*radius,'off-centre '+mesh.name);
            }
          }
        }
        cat.step(.10);const settle=frame.position.y;clear();
        cat.step(.067);const resting=frame.position.clone();
        check(initial>resting.y+.04 && settle<resting.y-.004,'missing spring on arrival');
        check(frame.getObjectByName('Polish').visible && lenses.material.opacity<.22,'missing lens flash');
        cat.step(.36);clear(true);
        for(const angle of [1.48,-1.48,0]){
          art.turnFrame(angle,0);clear(true);
          check(frame.position.distanceTo(resting)<1e-5,'drifting mount');
        }
        cue('waiting',.80);clear();
        check(frame.position.y<resting.y-.08 && frame.position.z>resting.z,'waiting slide');
        const iris=part('Iris.L');
        check(iris.morphTargetInfluences[iris.morphTargetDictionary[blue?'SightY':'LookUp']]>.35,'look up');
        check(cat.inspect().speech==='等你拍板呢','missing local waiting cue');
        check(rimGap()<.019 && chimes.length===1,'first strike');
        cat.step(.186);
        check(rimGap()>.065,'missing lift between strikes');
        cat.step(.26);
        check(rimGap()<.019 && chimes.length===2 && chimes.every(v=>v>0 && v<.24),'second strike');
        cat.step(.85);
        check(chimes.length===2 && K.cup.group.position.equals(cup) && !cat.state.cupFall,'moved cup or repeated tap');
        cue('error',.58);clear();
        check(Math.abs(frame.rotation.z+8*Math.PI/180)<.001,'tilt');
        check(at('ToeContact.R').y<.05 && K.scene.getObjectByName('agentSweat')?.visible,'desk pat');
        cue('done',.12);check(frame.visible && frame.position.y>resting.y,'abrupt exit');
        cat.step(.51);
        const paper=K.scene.getObjectByName('agentConfetti');
        check(!frame.visible && !outfit.slots.eyewear && !iris.visible,'completion expression');
        check(paper?.visible && paper.children.length===10 && new Set(paper.children.map(p=>p.material.color.getHex())).size===3,'paper count');
        cat.step(1.6);check(!paper.visible,'lingering confetti');
        cat.options({cup:false});cue('waiting',.8);
        const flag=K.scene.getObjectByName('agentFlag'),angle=flag?.rotation.z;
        check(flag?.visible,'no flag in right hand');
        const hand=part(blue?'Hand.R Mesh':'Foreleg.R');
        function held(){
          // Work in the moving pole frame. The reach marker alone can
          // be close enough while a rod still floats in front of the palm.
          K.scene.updateMatrixWorld(true);
          const inverse=flag.matrixWorld.clone().invert(),points=posedVertices(hand);
          for(const v of points)v.applyMatrix4(inverse);
          const distances={},p=K.V(),nearest=K.V(),triangle=new THREE.Triangle();
          const {attributes:{skinIndex},index}=hand.geometry;
          for(let i=0;i<index.count;i+=3){
            const k=index.getX(i);
            const {a,b,c}=triangle.set(points[k],points[index.getX(i+1)],points[index.getX(i+2)]);
            if(Math.max(a.y,b.y,c.y)<-.15 || Math.min(a.y,b.y,c.y)>.14)continue;
            const key=hand.skeleton.bones[skinIndex.getX(k)].name;
            for(let y=blue?-.13:-.075;y<.14;y+=.004){
              p.set(0,y,0);triangle.closestPointToPoint(p,nearest);
              distances[key]=Math.min(distances[key]??Infinity,p.distanceTo(nearest));
            }
          }
          const gap=Math.min(...Object.values(distances));
          check(gap>.0145 && gap<.020,'pole clearance '+gap);
          if(blue){
            for(const name of ['Thumb','Index','Middle','Ring','Little']){
              check(distances[name+'.R']<.024,'loose finger '+name);
            }
            check(at('Thumb.R').applyMatrix4(inverse).x>0 && at('Index.R').applyMatrix4(inverse).x<0,'opposed thumb');
          }else{
            check(hand.morphTargetInfluences[hand.morphTargetDictionary.ToeCurl]>.8,'uncurled paw');
            check(at('ToeContact.R').applyMatrix4(inverse).z>.08,'pole through pad');
          }
        }
        held();cat.step(.24);held();
        check(Math.abs(angle-flag.rotation.z)>.07 && chimes.length===2,'stationary or noisy flag');
        cat.step(.36);held();
        cue('idle',.4);
        check(!flag.visible && (!blue || !hand.morphTargetInfluences[hand.morphTargetDictionary['Flag grip']]),'flag grip after release');
      },coat);
    }
    await page.evaluate(async()=>{
      await prepare('ragdoll');
      const worn=()=>!!part('readingGlasses')?.visible;
      cat.options({wardrobe:'birthday',musicEnabled:true,musicPhones:true});
      cue('thinking',.64);
      check(worn() && K.cat.hatVisible,'missing hat');
      cat.setMusic({playing:true});cat.step(.55);
      check(worn() && K.scene.getObjectByName('musicHeadphones')?.visible,'missing headphones');
      cat.setMusic({playing:false});cat.step(.7);
      check(worn() && K.cat.hatVisible,'hat did not return');
      cat.options({wardrobe:'sakura',wardrobeOwned:['sakura']});cat.step(.39);
      check(worn() && K.cat.outfit.slots.sideClip==='sakura','missing side clip');
      cat.test('turnaround');cat.step(1.28);cue('working',.5);
      check(worn() && cat.state.turnAt!=null,'host update cut off turn');
      cat.step(4.4);check(!worn(),'turning yawn');
      cat.step(2.31);check(worn(),'missing after turn');
      cue('thinking',.58);
      cat.test('groom');cat.step(.06);
      check(worn(),'abrupt removal');
      cue('working',.43);
      check(!worn() && cat.state.act?.kind==='groom','interrupted wash');
      cat.step(3.2);
      check(worn(),'not restored after wash');
      cue('thinking',.66);
      cat.setSecureInput(true);cat.step(.46);
      check(!worn() && !K.cat.outfit.slots.eyewear && cat.inspect().links.cover===1,'secure input');
      cat.setSecureInput(false);cat.step(1.18);
      check(worn(),'missing after unlock');
      cat.test('yawn');cat.step(.35);
      check(!worn() && cat.state.yawn,'visible during yawn');
      cat.step(2.58);
      // An idle yawn can lead directly into a floor stretch. Keep the
      // glasses off until the entire rest sequence has handed back the face.
      for(let i=0;i<15 && cat.state.lying;i++){
        check(!worn(),'visible during a stretch');
        cat.step(.5);
      }
      cat.step(.34);
      check(worn(),'missing after yawn');
      cat.sleepNow();cat.step(.36);cue('working',.8);
      check(!worn() && cat.state.asleep && !cat.inspect().paws.L.down && !cat.inspect().paws.R.down,'woke on host update');
      await prepare('spaniel');
      cat.options({sound:false});cue('waiting',1.55);
      check(!chimes.length,'sound disabled');
      cat.options({sound:true,keyVolume:0});cue('thinking',.6);cue('waiting',1.55);
      check(!chimes.length,'zero volume');
      cat.options({keyVolume:.5});
      for(const hz of [10,18,32]){
        cue('thinking',.50);cat.setAgent({state:'waiting'});cat.step(1.61,hz);
        check(chimes.length===2,'rim strikes at '+hz+' Hz');
        chimes.length=0;
      }
      cue('thinking',.6);cue('waiting',.21);
      cat.key('KeyF',true);cat.step(.08);
      check(K.keyboard.resolve('KeyF').down,'physical key blocked');
      cat.key('KeyF',false);cat.step(1.48);
      check(!chimes.length,'replayed a cancelled tap');
      cat.options({inputMode:'paused'});cue('working',.67);
      check(!worn() && !cat.inspect().paws.L.down && !cat.inspect().paws.R.down,'paused input');
    });
    assert.deepEqual(errors,[]);
    console.log(coats.length+' figures passed lens fit, head turns, rim taps, flag, error, completion and interruption checks');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
