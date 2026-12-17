// Exercise the live rig after a long desktop session. A clock starting at
// zero masks frequency changes multiplied by the whole application uptime.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}});
    await page.addInitScript(()=>{
      const now=performance.now.bind(performance);
      performance.now=()=>3600000+now();
      Math.random=()=>.42;
    });
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const metrics=await page.evaluate(()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',collar:'red',festival:false,persist:false,sleepAfter:120,tune:{nightOn:false}});
      K.renderer.render=()=>{};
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
            const paw=posedVertices('Foreleg.R'),headMesh=posedVertices('Head Mesh');
            const indices=part('Foreleg.R').geometry.index;
            const bind=part('Foreleg.R').geometry.attributes.position;
            const triangle=new THREE.Triangle(),closest=K.V();
            let gap=Infinity;
            for(let i=0;i<indices.count;i+=3){
              const a=indices.getX(i),b=indices.getX(i+1),c=indices.getX(i+2);
              if(Math.max(bind.getY(a),bind.getY(b),bind.getY(c))>.52)continue;
              triangle.set(paw[a],paw[b],paw[c]);
              for(const v of headMesh){
                gap=Math.min(gap,triangle.closestPointToPoint(v,closest).distanceToSquared(v));
              }
            }
            report.cheekGap=Math.sqrt(gap);
            report.tailHeight=position('TailContact').y;
            report.rollAmount=K.cat.art.rolling;
            const fur=['Tail','Torso','Head Mesh'].flatMap(posedVertices);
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
    });
    console.log(JSON.stringify(metrics,null,2));
    for(const m of metrics){
      assert.equal(m.contacts.length,0,m.action+' paw intersection');
      assert(m.headStep<.17 && m.elbowStep<.15,m.action+' discontinuous descent or wake');
      assert(m.awake && m.clearance>0,m.action+' failed wake or collar clearance');
      assert(m.shake<.0005,m.action+' settled pelvis jitter');
      assert(m.tailHeight<.24,m.action+' tail lifted away from the haunch');
      assert(m.width<1.75,m.action+' extended rump or loose tail');
      if(m.action==='curled'||m.action==='midRoll'){
        if(m.action==='midRoll')assert(m.rollAmount>.4 && m.rollAmount<.6,'missed wake during roll');
        else assert(m.rollAmount>.98 && m.roll>.32,'sleep never rolled onto the cheek');
        assert(m.cheekGap<.02,'rolled cheek lost wrist contact');
        continue;
      }
      assert(m.bodyYaw>=-.72 && m.bodyYaw<=-.55,m.action+' broadside torso');
      if(m.action!=='resting'){
        assert(m.cheekGap<.02,m.action+' cheek floats above the paw');
        assert(m.pitch>=.18&&m.pitch<=.26 && m.roll>=.20&&m.roll<=.28,m.action+' unsupported cheek');
        assert(m.yaw<=-8*Math.PI/180 && m.yaw>=-14*Math.PI/180,m.action+' head twist');
      }
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
