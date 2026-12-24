// The tip marker does not see a folded inner ring or fur crossing the thigh.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const probe=require('./full-figure-review/contact-probe.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.getObjectByName('InkPawRig'));
    const pets=process.argv.includes('--all')
      ?await page.evaluate(()=>['inkpaw',...Object.keys(K.catCoatArt.profiles),'spaniel']):['inkpaw'];
    const sizes=process.argv.includes('--sizes')
      ?[null,{tail:.70,girth:.88},{tail:1.15,girth:1.08},{tail:1.50,girth:1.18}]:[null];
    for(const id of pets)for(const size of sizes)await check(id,size);
    async function check(id,size){
      const label=id+(size?' '+size.tail+' × '+size.girth:' original');
      await page.evaluate(async ({id,size})=>{
        // Three uses the RNG to make the material cache keys during import.
        // Keep them distinct even when forcing a particular interaction.
        let seed=420;
        Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
        cat.freeze();
        cat.options({coat:id,cup:true,persist:false,inputMode:'exact',sleepAfter:120,tune:{nightOn:false}});
        await K.cat.art.pending;
        if(size){
          const definition=K.cat.currentDefinition(id);
          definition.shape={...definition.shape,...size};
          cat.options({coat:'custom',custom:{definition},persist:false});
          await K.cat.art.pending;
        }
        if(K.cat.art.id!==id || K.cat.art.error){
          throw Error('Failed to select '+id+' (loaded '+K.cat.art.id+'): '+(K.cat.art.error?.stack||K.cat.art.error));
        }
        K.renderer.render=()=>{};
      },{id,size});
      await page.evaluate(probe);
      const result=await page.evaluate(id=>{
        const rig=K.cat.art.mesh,key=K.keyboard,dt=1/60;
        const bones=['Tail.01','Tail.02','Tail.03','Tail.04','Tail.05','TailContact'].map(n=>rig.getObjectByName(n));
        function start(){
          cat.reset();
          cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
          cat.step(.70);
        }
        // Only Space and intentional taps may reach the board. Check the
        // full skinned coat in depth and in projection through a listening cycle.
        cat.options({musicEnabled:true,inputMode:'exact',deskKit:{layout:'108'}});
        start();
        cat.setMusic({playing:true});
        for(let frame=0;frame<360;frame++){
          if(frame===140 || frame===295)cat.key('KeyD',true);
          if(frame===152 || frame===307)cat.key('KeyD',false);
          cat.step(dt);K.scene.updateMatrixWorld(true);
          const edge=key.rearLip(0,K.V()), z=edge.z, y=edge.project(K.camera).y;
          if(posedVertices('Tail').some(p=>p.z>=z || p.project(K.camera).y<=y))
            throw Error('Seated tail crossed keyboard at frame '+frame);
        }
        cat.setMusic({playing:false,immediate:true});
        const hindPaws=['L','R'].map(side=>rig.getObjectByName('HindPaw.'+side));
        let frames=0,impacts=0,deskGap=0,keyGap=0,lengthDelta=0,step=0,heelDrift=0;
        const {rings,path,measure}=tailSections();
        let tilt=0,labelGap=Infinity,keyBend=0;
        const incoming=K.V(),outgoing=K.V();
        const volume=[1,1],arc=[1,1],freeArc=[1,1];
        let baseline;
        // A fixed bone length does not imply a fixed *visible* tail. The
        // seated curl and the contact sculpts share a closed, indexed mesh.
        // Compare each shape with its own seated reference before checkCaps
        // transforms any of the points into the keyboard's local frame.
        function checkShape(fur,label){
          const {length,bulk,radii}=measure(fur);
          baseline??={length,bulk,radii};
          const record=(span,ratio)=>{
            span[0]=Math.min(span[0],ratio);
            span[1]=Math.max(span[1],ratio);
          };
          record(volume,bulk/baseline.bulk);
          record(arc,length/baseline.length);
          // Check the rendered fur around the cat's hip on the approach
          // and return. A sharp corner here can hide behind the torso.
          if(id!=='spaniel' && label.includes('Space')){
            for(let j=1;j<=8;j++){
              incoming.subVectors(path[j],path[j-1]);
              outgoing.subVectors(path[j+1],path[j]);
              const angle=incoming.angleTo(outgoing)*180/Math.PI;
              if(!(angle<40))throw Error(label+' tail folded at ring '+j+' ('+angle+' degrees)');
              keyBend=Math.max(keyBend,angle);
            }
          }
          // The last link is planted on the cap. The fan just behind
          // it used to narrow as the paw followed Space onto F.
          if(id==='spaniel' && label.includes('Space')){
            for(let j=12;j<=16;j++){
              const ratio=radii[j]/baseline.radii[j];
              if(!(ratio>.70 && ratio<1.15))throw Error(label+' spaniel plume at ring '+j+' '+ratio);
            }
          }
          if(label==='tail' || label==='inkpawTail'){
            record(freeArc,length/baseline.length);
            for(let j=1;j<19;j++){
              const ratio=radii[j]/baseline.radii[j];
              if(!(ratio>.9 && ratio<1.1))throw Error(label+' ring '+j+' lost its profile '+ratio);
            }
          }
        }
        function checkCurl(fur){
          for(let i=1;i<path.length-1;i++){
            const r=rings[i],center=path[i];
            const axis=K.V().subVectors(path[i+1],path[i-1]).normalize();
            const normal=K.V().subVectors(fur[r[0]],center).cross(K.V().subVectors(fur[r[3]],center)).normalize();
            tilt=Math.max(tilt,Math.acos(Math.min(1,Math.abs(normal.dot(axis))))*180/Math.PI);
          }
        }
        const joints=()=>bones.map(b=>b.getWorldPosition(K.V()));
        const lengths=pts=>pts.slice(1).map((p,j)=>p.distanceTo(pts[j]));
        const rest=lengths(joints());
        function next(label,frame){
          cat.step(dt);frames++;
          const hits=probeTailContacts();
          const span=lengths(joints());
          lengthDelta=Math.max(lengthDelta,...span.map((d,j)=>Math.abs(d-rest[j])));
          if(hits.length)throw Error(label+' frame '+frame+' '+hits);
          const fur=posedVertices('Tail');
          checkShape(fur,label);
          return fur;
        }
        // Use the live keycap faces for scripted taps and real presses.
        // The deck estimate alone is above a depressed switch.
        function checkCaps(fur,bar,label,frame){
          const caps=key.group.children.find(m=>m.geometry?.attributes.position.count===key.count*20);
          const pos=caps.geometry.attributes.position;
          const local=new THREE.Matrix4().copy(caps.matrixWorld).invert();
          for(const v of fur)v.applyMatrix4(local);
          for(let j=0;j<pos.count;j+=20){
            const top=pos.getY(j);
            let gap=Infinity;
            for(const v of fur){
              if(v.x<pos.getX(j+2) || v.x>pos.getX(j) || v.z<pos.getZ(j+2) || v.z>pos.getZ(j))continue;
              gap=Math.min(gap,v.y-top);
            }
            if(gap<-.001)throw Error(label+' frame '+frame+' crossed '+(j===bar.first?'Space':'another cap')+' by '+(-gap));
            if(j===bar.first && bar.down)keyGap=Math.max(keyGap,Math.abs(gap));
          }
        }
        const random=Math.random;
        for(const [name,count] of [['sitting',225],['tail',72],['inkpawTail',165],['nudge',180],['tailNudge',95],
          ['friendtyping',90],['pet',105],['annoy',180]]){
          start();
          // The curious tap can choose a letter or use the tail on Space.
          Math.random=name==='tailNudge'?()=>.2:name==='nudge'?()=>.42:random;
          if(name==='pet')cat.pet(true,285);
          else cat.test(name==='tailNudge'?'nudge':name);
          let pressedSpace=false;
          let previous=cat.state.lastSlam;
          const crests=[0,0,0];
          for(let i=0;i<count;i++){
            const fur=next(name,i);
            if(name==='annoy'){
              const beat=Math.floor(cat.state.thumpPhase);
              if(beat<3)crests[beat]=Math.max(crests[beat],joints().at(-1).y-key.group.position.y);
            }
            if(name==='sitting'){
              checkCurl(fur);
              // The curl should read from the front and the end should
              // separate from the rump in profile throughout the idle wave.
              const pts=joints(),tip=pts.at(-1),root=pts[0];
              if((id==='inkpaw' && tip.y-root.y<.15) || root.z-tip.z<.30)throw Error('Idle curl collapsed at '+i);
            }
            const bar=key.resolve('Space');
            pressedSpace||=bar.down;
            const tap=name==='tailNudge';
            const low=Math.min(...fur.map(p=>p.y-(tap?key.group.position.y:key.surfaceAt(p.x,p.z))));
            if(tap)checkCaps(fur,bar,name,i);
            if(low<-.005)throw Error(name+' through the desk at '+i+' '+low);
            if(name==='annoy' && cat.state.lastSlam>previous){
              previous=cat.state.lastSlam;impacts++;
              deskGap=Math.max(deskGap,Math.abs(low));
            }
          }
          Math.random=random;
          // The first stroke starts in mid-air as the seated curl opens.
          if(name==='annoy' && id!=='spaniel' && crests[2]-crests[1]<.025)
            throw Error('The quiet second beat should lift less than the third');
          if(name==='tailNudge' && !pressedSpace)throw Error('The curious tap did not use Space');
          if(name==='pet')cat.pet(false);
        }
        // A single held key and a short Space followed by F use the same tip.
        // The latter must leave room for a forepaw crossing the bar.
        const layouts=['61','68','84','87','98','104','108'];
        for(const layout of layouts)for(const follow of [false,true]){
          cat.options({deskKit:{layout}});
          start();
          const bar=key.resolve('Space'),letter=key.resolve('KeyF');
          let pressed=false,typed=false;
          // Track the whole swing, including the final spring back to idle.
          const feet=hindPaws.map(paw=>paw.getWorldPosition(K.V()));
          const last=joints().at(-1);
          cat.key('Space',true);
          for(let i=0;i<58;i++){
            if(i===(follow?4:28))cat.key('Space',false);
            if(follow && i===9)cat.key('KeyF',true);
            if(follow && i===13)cat.key('KeyF',false);
            const fur=next(layout+(follow?' Space F':' Space'),i);
            const tip=bones.at(-1).getWorldPosition(K.V());
            if(i===21 && !follow){
              const hint=cat.inspect().hints.find(h=>h.key==='Space');
              if(!hint || !bar.down)throw Error('Held Space not visible on '+layout);
              const view=tip.clone().applyMatrix4(K.camera.matrixWorldInverse);
              const half=innerWidth*.25*hint.width*K.camera.projectionMatrix.elements[0]/-view.z;
              labelGap=Math.min(labelGap,hint.screen[0]-half-(tip.clone().project(K.camera).x+1)*innerWidth/2);
            }
            step=Math.max(step,tip.distanceTo(last));
            last.copy(tip);
            for(const [j,paw] of hindPaws.entries()){
              heelDrift=Math.max(heelDrift,paw.getWorldPosition(K.V()).distanceTo(feet[j]));
            }
            typed||=letter.down;
            checkCaps(fur,bar,layout,i);
            pressed||=bar.down;
          }
          if(!pressed || bar.down || (follow && !typed))throw Error('Missing input on '+layout);
        }
        return {frames,impacts,deskGap,keyGap,lengthDelta,step,heelDrift,tilt,labelGap,volume,arc,freeArc,keyBend};
      },id).catch(error=>{throw Error(label+' '+error.message)});
      console.log(label,JSON.stringify(result));
      assert(result.tilt<20,'Idle curl has a flattened cross section');
      assert(result.labelGap>4,'Space label covers the tip during contact');
      assert(result.impacts>=3 && result.deskGap<.012,'The tail missed a desk tap');
      assert(result.keyGap<.005,'The tail failed to touch the pressed keycap');
      assert(result.lengthDelta<.001,'A tail segment stretched during the swing');
      assert(result.volume[0]>.86 && result.volume[1]<1.16,label+' lost its tail profile');
      assert(result.arc[0]>.90 && result.arc[1]<(id==='spaniel'?1.13:1.18),label+' changed length at contact');
      assert(result.freeArc[0]>.94 && result.freeArc[1]<1.08,label+' changed length during a free wag');
      assert(result.step<.30,'The tip jumped on the approach or return');
      assert(result.heelDrift<.015,'The rear paws slid while pressing Space');
      if(id!=='spaniel' && size?.tail===1.5){
        // The thickest curl can brush the raised thigh on the return,
        // depending on where the free wag was when the cat stood up.
        await page.evaluate(id=>{
          // Reserve room for both ink and paper at desktop scale.
          const limit=1-2*(K.figurePaper(360)+.75)/360;
          for(const ms of [800,1600,2400,3200]){
            performance.now=()=>ms;
            try{cat.freeze();}finally{delete performance.now;}
            cat.reset();
            cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=Infinity;
            cat.step(.7);
            cat.test('turnaround');
            for(let i=1;i<=480;i++){
              cat.step(1/60);
              const hits=probeTailContacts();
              if(hits.length)throw Error(id+' full tail at '+ms+' ms, turn frame '+i+' '+hits);
              for(const p of posedVertices('Tail')){
                p.project(K.camera);
                if(!(Math.max(Math.abs(p.x),Math.abs(p.y))<limit))
                  throw Error(id+' cropped plume at '+ms+' ms, turn frame '+i+' '+p.toArray());
              }
            }
          }
        },id);
      }
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
