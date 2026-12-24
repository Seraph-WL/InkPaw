// Exercise the live rig after a long desktop session. A clock starting at
// zero masks frequency changes multiplied by the whole application uptime.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

// Some shoulders graze the first free tail ring for just a few frames.
// Exercise the roll itself at different display rates and interrupt it
// both halfway through and after the cheek has settled onto the wrist.
function rollClearance(size){
  const samples=[];
  for(const hz of [24,30,60,120])for(const halfway of [true,false]){
    cat.releaseInputs();cat.reset();
    cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e8;
    cat.step(1);cat.test('sleeping');cat.step(4);
    // At maximum girth a slim tail can brush the raised hock for only
    // a few frames of the breathing cycle. Follow it before the roll
    // so clearance is independent of the clock when the page loaded.
    const hold=hz===120&&!halfway&&size?.tail===.70&&size.girth===1.18?8*hz:0;
    let roll,contact;
    for(let frame=1;frame<=hold;frame++){
      cat.step(1/hz,hz);
      const hits=probeTailContacts();
      if(hits.length && !contact)contact={phase:'loaf',frame,hits};
    }
    cat.state.lying.landed-=19;
    const wake=Math.round((halfway?38/60:1.32)*hz);
    for(let frame=1;frame<=wake+hz;frame++){
      if(frame===wake+1){cat.key('KeyG',true);cat.key('KeyG',false);}
      cat.step(1/hz,hz);
      if(frame===wake)roll=K.cat.art.rolling;
      const hits=probeTailContacts();
      if(hits.length && !contact)contact={frame,hits};
    }
    samples.push({hz,halfway,roll,contact,frames:hold+wake+hz,awake:!cat.state.asleep&&!cat.state.lying});
  }
  return samples;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    await page.addInitScript(()=>{
      const now=performance.now.bind(performance);
      performance.now=()=>3600000+now();
      let seed=420;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const pets=process.argv.includes('--all')
      ?await page.evaluate(()=>['inkpaw',...Object.keys(K.catCoatArt.profiles),'spaniel']):['inkpaw'];
    const rates=process.argv.includes('--roll-rates');
    for(const id of pets){
      if(rates && id==='spaniel')continue;
      await check(id);
      if(id==='spaniel'||!process.argv.includes('--sizes'))continue;
      const sizes=[[.70,.88],[1.50,1.18]];
      // Tail and body thickness are independent. The hock can meet a
      // narrow plume, and a full plume can catch on a slim ribcage.
      if(rates||id==='ragdoll'||id==='maine')sizes.push([.70,1.18],[1.5,.88],[1,1.18],[1.18,1.08]);
      for(const [tail,girth] of sizes)await check(id,{tail,girth});
    }
    async function check(id,size){
      await page.evaluate(async ({coat,size})=>{
        cat.freeze();
        cat.options({coat,collar:'red',festival:false,persist:false,sleepAfter:120,tune:{nightOn:false}});
        await K.cat.art.pending;
        if(size){
          const definition=K.cat.currentDefinition(coat);
          definition.shape={...definition.shape,...size};
          cat.options({coat:'custom',custom:{definition},persist:false});
          await K.cat.art.pending;
        }
        if(K.cat.art.id!==coat || K.cat.art.error)throw Error('Failed to select '+coat);
        K.renderer.render=()=>{};
      },{coat:id,size});
      await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
      if(rates){
        const samples=await page.evaluate(rollClearance,size);
        for(const s of samples){
          const where=[id,JSON.stringify(size),s.hz+' Hz',s.halfway?'mid-roll':'settled'].join(' ');
          assert(!s.contact,where+' '+JSON.stringify(s.contact));
          assert(s.halfway?s.roll>.40&&s.roll<.60:s.roll>.98,where+' missed roll '+s.roll);
          assert(s.awake,where+' failed to wake');
        }
        console.log(JSON.stringify({id,size,samples}));
        return;
      }
      const metrics=await page.evaluate(({checkTail,id})=>{
        const figure=K.cat.art.mesh,part=n=>figure.getObjectByName(n);
        const position=n=>part(n).getWorldPosition(K.V());
        const neckwear=part('InkPaw neckwear');
        const stats=[];
        for(const action of ['resting','board','sleeping','midRoll','curled']){
          cat.releaseInputs();cat.reset();
          cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e8;
          const curled=action==='curled'||action==='midRoll';
          cat.step(1);cat.test(curled?'sleeping':action);
          // Skip the wait, keeping the real desk sleep and its wake path.
          if(curled){cat.step(4);cat.state.lying.landed-=19;}
          // 38 frames is halfway through the 1.25 s roll at 60 Hz.
          const end=action==='midRoll'?38:action==='resting'?132:300;
          const report={action,shake:0,headStep:0,elbowStep:0,contacts:[],clearance:Infinity};
          let lastPelvis,lastHead,lastElbows;
          for(let frame=1;frame<=end+60;frame++){
            if(frame===end+1){cat.key('KeyG',true);cat.key('KeyG',false);}
            cat.step(1/60);
            const hits=probeContacts();
            if(curled||checkTail)hits.push(...probeTailContacts());
            if(hits.length && report.contacts.length<4)report.contacts.push({frame,hits});
            const pelvis=position('Pelvis'),head=position('Mark.Mouth');
            const elbows=['L','R'].map(s=>position('ForeLower.'+s));
            if(frame>100 && frame<=end)report.shake=Math.max(report.shake,Math.abs(pelvis.y-lastPelvis.y));
            if(frame>1){
              report.headStep=Math.max(report.headStep,head.distanceTo(lastHead));
              if(K.cat.lying.amount>.02)elbows.forEach((p,i)=>report.elbowStep=Math.max(report.elbowStep,p.distanceTo(lastElbows[i])));
            }
            for(const piece of neckwear.children){
              const box=new THREE.Box3().setFromObject(piece);
              report.clearance=Math.min(report.clearance,box.min.y-K.keyboard.surfaceAt(box.min.x,box.max.z));
            }
            lastPelvis=pelvis;lastHead=head;lastElbows=elbows;
            if(frame===end){
              // Measure on the skinned surfaces. The wrist joint sits well
              // inside the paw, so a bone-to-bone gap misses a floating cheek.
              const headMesh=posedVertices('Head Mesh');
              const triangle=new THREE.Triangle(),closest=K.V();
              let gap=Infinity;
              // A small chin may bridge the two wrists. A fingertip can
              // also touch halfway across a long triangle on the cheek.
              function distance(name){
                const vertices=posedVertices(name),geom=part(name).geometry;
                const xyz=geom.attributes.position;
                const count=geom.index.count;
                for(let i=0;i<count;i+=3){
                  const [a,b,c]=[0,1,2].map(j=>geom.index.getX(i+j));
                  if(Math.max(xyz.getY(a),xyz.getY(b),xyz.getY(c))>.52)continue;
                  triangle.set(vertices[a],vertices[b],vertices[c]);
                  for(const v of headMesh)gap=Math.min(gap,triangle.closestPointToPoint(v,closest).distanceToSquared(v));
                }
                if(name==='Foreleg.R')report.cheekGap=Math.sqrt(gap);
                const faces=part('Head Mesh').geometry.index.array;
                for(let i=0;i<faces.length;i+=3){
                  triangle.set(headMesh[faces[i]],headMesh[faces[i+1]],headMesh[faces[i+2]]);
                  for(let j=0;j<vertices.length;j++){
                    if(xyz.getY(j)>.52)continue;
                    const v=vertices[j];
                    gap=Math.min(gap,triangle.closestPointToPoint(v,closest).distanceToSquared(v));
                  }
                }
              }
              distance('Foreleg.R');distance('Foreleg.L');
              report.supportGap=Math.sqrt(gap);
              report.tailHeight=position('TailContact').y;
              report.noseToTail=head.distanceTo(position('TailContact'));
              report.rollAmount=K.cat.art.rolling;
              const tail=posedVertices('Tail');
              const fur=tail.concat(posedVertices('Torso'),posedVertices('Head Mesh'));
              // The end marker rises when the user increases tail girth.
              // Measure the underside of the posed coat at the desk plane.
              if(id!=='spaniel')report.tailGap=Math.min(...tail.map(v=>v.y))-(K.keyboard.group.position.y-.002);
              report.width=new THREE.Box3().setFromPoints(fur).getSize(K.V()).x;
              const skeleton=part('Head Mesh').skeleton;
              const delta=name=>{
                const bone=part(name),bind=skeleton.boneInverses[skeleton.bones.indexOf(bone)];
                return new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(bone.matrixWorld,bind),'YXZ');
              };
              const {x,y,z}=delta('Head');
              Object.assign(report,{pitch:x,yaw:y,roll:z,bodyYaw:delta('Pelvis').y});
            }
          }
          report.awake=!cat.state.asleep&&!cat.state.lying;
          stats.push(report);
        }
        return stats;
      },{id,checkTail:!!size||id==='maine'||id==='ragdoll'});
      console.log(JSON.stringify({id,size,metrics}));
      const prone=metrics.find(m=>m.action==='sleeping');
      for(const m of metrics){
        assert.equal(m.contacts.length,0,[id,JSON.stringify(size),m.action,JSON.stringify(m.contacts[0])].join(' '));
        assert(m.headStep<.17 && m.elbowStep<.15,m.action+' discontinuous descent or wake');
        assert(m.awake && m.clearance>0,m.action+' failed wake or collar clearance');
        assert(m.shake<.0005,m.action+' settled pelvis jitter');
        if(id!=='spaniel')assert(Math.abs(m.tailGap)<.001,[id,m.action,'tail to desk',m.tailGap].join(' '));
        if(!size)assert(m.tailHeight<.24,m.action+' tail lifted away from the haunch');
        if(m.action==='curled' && id!=='spaniel'){
          assert(m.rollAmount>.98 && m.roll>.85 && m.yaw>.45,id+' did not turn onto the cheek');
          assert(m.noseToTail<prone.noseToTail-.10,id+' nose did not tuck towards the tail');
        }
        if(size){
          // The authored silhouette limits below refer to the original
          // proportions. Test the actual support surfaces on resized pets.
          assert(m.action==='resting'?m.supportGap>.12&&m.supportGap<.34:m.supportGap<.02,
            [id,JSON.stringify(size),m.action,'chin gap',m.supportGap].join(' '));
          continue;
        }
        if(id!=='inkpaw'){
          if(id!=='spaniel'){
            assert(m.width<1.86,id+' '+m.action+' loose tail');
            if(m.action==='resting')assert(m.supportGap>.12&&m.supportGap<.34,id+' lowered chin too early');
            else assert(m.supportGap<.02,id+' '+m.action+' unsupported cheek '+m.supportGap);
          }
          continue;
        }
        assert(m.width<1.75,m.action+' extended rump or loose tail');
        if(m.action==='curled'||m.action==='midRoll'){
          if(m.action==='midRoll')assert(m.rollAmount>.4 && m.rollAmount<.6,'missed wake during roll');
          assert(m.cheekGap<.02,'rolled cheek lost wrist contact');
          continue;
        }
        assert(m.bodyYaw>=-.72 && m.bodyYaw<=-.55,m.action+' broadside torso');
        if(m.action==='resting'){
          assert(m.cheekGap>.14 && m.cheekGap<.28 && m.pitch<0,'awake cat lost its raised head');
        }else{
          assert(m.cheekGap<.02,m.action+' cheek floats above the paw');
          assert(m.pitch>=.18&&m.pitch<=.26 && m.roll>=.20&&m.roll<=.28,m.action+' unsupported cheek');
          assert(m.yaw<=-8*Math.PI/180 && m.yaw>=-14*Math.PI/180,m.action+' head twist');
        }
      }
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
