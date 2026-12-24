// Exercise the production settings -> primary pet protocol, without a preview
// iframe or the user's local inventory. Inject face poses for interruption tests.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const installContactProbe=require('./full-figure-review/contact-probe.cjs');

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      let seed=1241;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
      window.webkit={messageHandlers:{cat:{postMessage(m){if(m.shopState)window.shop=m.shopState;}}}};
    });
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat?.art?.mesh?.name==='InkPawFullFigure');
    await page.evaluate(installContactProbe);
    const report=await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',persist:true,festival:false,wardrobe:'none',cup:false,
        sleepAfter:120,role:'both',collar:'red',tune:{nightOn:false}});
      cat.memory({v:1,lastSeen:Date.now(),days:{},wardrobe:{totalKeys:30000,owned:[]}});
      await K.cat.art.pending;
      K.renderer.render=()=>{};
      const check=(test,label)=>{if(!test)throw Error(label);};
      const request=action=>{cat.wardrobe(action);return window.shop;};
      const stock=id=>request('refresh').supplies.find(it=>it.id===id);
      const dish=()=>K.scene.getObjectByName('mealProp');
      const key=()=>{cat.key('KeyK',true);cat.step(.1);cat.key('KeyK',false);};
      const report={};
      // Check the full world-space pedestal, not just the mouth marker or
      // the centre of the bowl. The food can rise while the foot stays put.
      const trayBounds=new THREE.Box3(),lip=K.V();
      let minClearance=Infinity;
      function onDesk(bowl){
        const tray=bowl.children[2];
        tray.updateWorldMatrix(true,true);
        trayBounds.setFromObject(tray);
        K.keyboard.rearLip(bowl.position.x,lip);
        const gap=lip.z-.047-trayBounds.max.z;
        check(gap>.08,'dish on keyboard '+gap);
        check(Math.abs(trayBounds.min.y-K.keyboard.group.position.y)<.002,'dish base off desk');
        minClearance=Math.min(minClearance,gap);
      }
      cat.reset();cat.step(.7);
      for(const id of ['kibble','mousse']){
        const purchase=request('buy:'+id+':0');
        check(!cat.state.scene && stock(id).quantity===1,'buy must store '+id);
        check(request('use:'+id+':0').outcome?.serving,'serve '+id);
        cat.mouseMove(32,12);cat.step(.35);
        check(cat.state.scene?.food===id && stock(id).quantity===1,'cursor dismissed dish');
        check(!request('use:'+id+':0').outcome,'duplicate serving');
        key();
        check(!cat.state.scene && stock(id).quantity===1,'interruption before first bite');
        cat.step(1.7);
        check(cat.state.scene?.food===id,'meal did not resume');
        const portions=[];
        let washed=false,origin;
        for(let i=0;i<450;i++){
          cat.step(1/60);
          if(dish()?.visible){
            const bowl=dish();onDesk(bowl);
            origin??=bowl.position.clone();
            check(bowl.position.distanceTo(origin)<.002,'bowl moved');
            portions.push(bowl.userData.remaining);
          }
          washed||=cat.state.act?.kind==='groom';
        }
        check(portions.length>120 && portions[0]===1 && portions.at(-1)===0,'meal progression '+id);
        // Each drop in the level belongs to one contact. During the
        // swallowing pause there must be no continued loss of food.
        let changes=0,falling=false;
        for(let i=1;i<portions.length;i++){
          const less=portions[i]<portions[i-1];
          check(portions[i]<=portions[i-1],'refilling bowl '+id);
          if(less && !falling)changes++;
          falling=less;
        }
        check(changes===(id==='kibble'?6:5),'wrong bite pattern '+id+' '+changes);
        check(washed,'missing after-meal wash '+id);
        check(stock(id).quantity===0 && !request('use:'+id+':0').outcome,'single debit');
        check(request('refresh').balance===purchase.balance,'double purchase');
        report[id]={frames:portions.length,changes,washed};cat.reset();cat.step(.6);
      }
      cat.options({cup:true});cat.step(.45);
      check(K.cup.group.visible,'missing mug before drink');
      const balance=request('refresh').balance;
      check(request('water').outcome?.id==='water','water command');
      cat.step(1.6);
      let laps=0,contact=false;
      for(let i=0;i<200;i++){
        cat.step(1/60);
        if(dish().visible){
          onDesk(dish());
          check(!K.cup.group.visible,'duplicate water containers');
        }
        const tongue=dish().children[1];
        const touches=tongue.visible && tongue.material.opacity>.5;
        if(!contact && touches)laps++;
        contact=touches;
      }
      check(laps>=4 && request('refresh').balance===balance,'free water laps');
      report.laps=laps;report.minClearance=minClearance;
      key();cat.step(1.6);
      check(!dish().visible && K.cup.group.visible,'interrupted drink did not restore mug');
      for(const cup of [true,false]){
        cat.reset();cat.options({cup});cat.step(.6);cat.test('drink');
        let served=false;
        for(let i=0;i<144;i++){
          cat.step(1/18);
          if(dish().visible)served=true;
          check(!K.cup.group.visible || (cup && !dish().visible),'cup setting or handoff');
        }
        check(served && !dish().visible && K.cup.group.visible===cup,'cup restore after drink');
      }
      for(const id of ['teaser','yarn']){
        request('buy:'+id);
        for(let trial=0;trial<2;trial++){
          cat.reset();cat.step(.55);
          check(request('use:'+id).outcome?.id===id,'start '+id);
          const elbow=K.cat.art.mesh.getObjectByName('ForeLower.L'),v=K.V(),last=elbow.getWorldPosition(K.V());
          const rig=K.cat.art.mesh,skull=rig.getObjectByName('Head Mesh').skeleton;
          const head=rig.getObjectByName('Head'),bind=skull.boneInverses[skull.bones.indexOf(head)];
          const irises=['R','L'].map(side=>rig.getObjectByName('Iris.'+side));
          let peak=0,initialYaw=0,tracked=false;
          for(let i=0;i<275;i++){
            if(trial && i%12===0)cat.mouseMove(Math.sin(i)*38,Math.cos(i)*24);
            cat.step(1/60);
            const hits=window.probeContacts();
            check(!hits.length,id+' '+i+' '+hits.join(','));
            // The ball rolls away after the paw has stopped. Inspect the
            // rendered skull and both iris keys, allowing for a short blink.
            if(id==='yarn' && (i===30 || i>=229 && i<=239)){
              const ray=K.V(0,0,1).transformDirection(new THREE.Matrix4().multiplyMatrices(head.matrixWorld,bind));
              const yaw=Math.atan2(ray.x,ray.z);
              if(i===30)initialYaw=yaw;
              else if(yaw>initialYaw+.16 && ray.y<-.35)tracked||=irises.every(eye=>{
                const key=name=>eye.morphTargetInfluences[eye.morphTargetDictionary[name]];
                return eye.visible && key('LookDown')>.38 && key('LookRight')>.18;
              });
            }
            elbow.getWorldPosition(v);peak=Math.max(peak,last.distanceTo(v));last.copy(v);
          }
          if(id==='yarn')check(tracked,'lost sight of the rolling ball');
          check(peak<.24,'elbow popped '+id+' '+peak);
          check(K.shopItems.catchCount===3 && !K.shopItems.playing,'toy missed '+id);
          report[id]={peak,contacts:K.shopItems.catchCount};
        }
        request('use:'+id);cat.step(.73);key();cat.step(.45);
        check(!K.shopItems.playing && !K.shopItems.gaze && stock(id).owned,'toy handoff');
      }
      // Check the roll in desktop, idle and energy-saving frame ranges.
      // The ball should not reverse direction or reset spin between bats.
      for(const hz of [10,12,18,24,32,60]){
        cat.reset();cat.step(.65);request('use:yarn');
        let start,prior,rotation;
        for(let i=0;i<hz*4.4;i++){
          cat.step(1/hz,hz);
          if(!K.shopItems.gaze)continue;
          const x=K.shopItems.gaze.x;
          const spin=K.scene.getObjectByName('shop-yarn').children[0].rotation.z;
          start??=x;
          if(!K.shopItems.catchCount)check(x===start,'ball moved before contact');
          if(prior!=null)check(x>=prior && spin<=rotation,'ball rewound at '+hz+' Hz');
          prior=x;rotation=spin;
        }
        check(prior-start>.60 && K.shopItems.catchCount===3,'short roll at '+hz+' Hz');
      }
      // Interrupt before, during and after muzzle contact. A single quick
      // down/up must survive the wrist recovery and land exactly once.
      report.handoffs=0;
      for(const hz of [18,32,60]){
        for(const action of ['groom','yawn']){
          for(const at of [.42,.73,1.02,1.33,1.62,1.97,2.25]){
            for(const code of ['KeyJ','KeyQ','Enter']){
              cat.reset();cat.step(.8);cat.test(action);cat.step(at);
              const cap=K.keyboard.resolve(code);
              let landings=0,pressed=false;
              cat.key(code,true);cat.key(code,false);
              for(let i=1;i<hz*.34;i++){
                cat.step(1/hz,hz);
                const hits=window.probeContacts();
                check(!hits.length,[action,at,code,hz,i,hits].join(' '));
                if(cap.down && !pressed){
                  landings++;
                  check(i/hz<=.18,'late landing '+[action,at,code,hz,i]);
                }
                pressed=cap.down;
              }
              check(landings===1 && !cap.down,'missed, repeated or held '+[action,at,code,hz]);
              report.handoffs++;
            }
          }
        }
      }
      for(const id of ['apron','sailor']){
        request('buy:'+id);cat.options({wardrobe:id});cat.step(.1);
        const anchor=K.shopItems.outfitAnchor,top=anchor.position.y;
        cat.step(.8);
        check(anchor.children[0].name==='shop-'+id && top>anchor.position.y+.06,'dressing '+id);
        anchor.traverse(m=>{if(m.material)check(m.material.depthTest,'garment drawn over paws');});
      }
      cat.reset();cat.step(.8);
      for(let i=0;i<12;i++)key();
      cat.step(2.9);
      check(cat.state.act?.kind==='inkpawListen','typing pause');
      key();check(!cat.state.act,'typing did not release pose');
      cat.reset();cat.pet(true,240);cat.step(.85);cat.pet(false);cat.step(2.8);
      check(cat.state.act?.kind==='slowBlink','gentle pet response');
      cat.reset();cat.step(.6);
      for(let i=0;i<460 && !K.shopItems.solo;i++)cat.step(.1);
      check(K.shopItems.solo && K.shopItems.playing,'no independent play with owned ball');
      cat.mouseMove(10,0);
      check(!K.shopItems.playing,'solo play blocked mouse');
      cat.reset();cat.options({pomodoro:true});cat.step(31);
      check(!K.shopItems.playing && !cat.state.scene && !cat.state.act,'interrupted focus');
      cat.options({pomodoro:false});
      cat.reset();cat.step(.7);
      request('buy:kibble:'+stock('kibble').bought);
      for(const action of ['hide','sleep']){
        const item=stock('kibble');
        check(request('use:kibble:'+item.used).outcome?.serving,'reserve before '+action);
        cat.step(.2);
        if(action==='hide'){cat.visible(false);cat.visible(true);}
        else cat.sleepNow();
        cat.step(2.8);
        check(!cat.state.scene?.served && stock('kibble').quantity===1,'lost meal on '+action);
      }
      return report;
    });
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(report));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
