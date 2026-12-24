// Inspect take-off, landing and mid-sweep input at desktop frame rates.
// The same marker can reach the bar on time after popping to a seated pose.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const contacts=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');

function exercise(id){
  const board=K.keyboard,rig=K.cat.art.mesh,tip=rig.getObjectByName('TailContact');
  const stats={id,frames:0,free:0,press:0,first:0,step:0,switches:0,landings:0};
  const {path,measure}=tailSections(),delta=K.V(),old=K.V(),at=K.V(),top=K.V();
  function start(){
    cat.releaseInputs();
    cat.reset();
    cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
    cat.step(.8);
  }
  function press(key){
    cat.key(key,true);
    cat.key(key,false);
  }
  // Watch the moving skin as well as the pad. A wide plume can kick up
  // at the middle bend while the last segment continues on a steady arc.
  const prev=path.map(()=>K.V()),velocity=path.map(()=>K.V());
  function sample(frame){
    rig.updateWorldMatrix(true,true);
    measure(posedVertices('Tail'));
    let worst=0;
    for(let j=1;j<path.length;j++){
      const center=path[j];
      delta.subVectors(center,prev[j]);
      if(frame>0)worst=Math.max(worst,delta.distanceTo(velocity[j]));
      velocity[j].copy(delta);
      prev[j].copy(center);
    }
    stats.frames++;
    return worst;
  }
  const hz=120;
  for(const [action,seconds] of [['inkpawTail',2.8],['tail',1.1],['turnaround',8.2],
    ['resting',1.7],['sleeping',1.7],['board',1.9],['drink',1.7],['space',.8]]){
    start();
    sample(-1);
    cat.step(1/hz,hz);
    sample(0);
    const pressing=action==='space';
    if(pressing)press('Space');else cat.test(action);
    for(let frame=1;frame<=Math.round(seconds*hz);frame++){
      cat.step(1/hz,hz);
      const change=sample(frame);
      const field=pressing?'press':'free';
      stats[field]=Math.max(stats[field],change);
      // Active keystrokes travel farther than a free flick in the same time.
      if(!(change<(pressing ? .064 : .022)))throw Error([id,action,frame,'tail velocity change',change].join(' '));
    }
  }
  // Interrupt both the procedural flick and the Blender clip on the way
  // out and as the brush curls back in. Follow the return after key-up.
  for(const action of ['inkpawTail','tail']){
    for(const age of action==='tail'?[.27,.63]:[.27,.48,.8,1.1,1.85]){
      for(const key of ['Space','KeyD','resting']){
        start();
        cat.test(action);
        cat.step(age);
        tip.getWorldPosition(old);
        const cap=key==='resting'?null:board.resolve(key);
        if(cap)press(key);else cat.test(key);
        let landed=false;
        for(let i=1;i<=48;i++){
          cat.step(1/60);
          const point=tip.getWorldPosition(at),step=point.distanceTo(old);
          const where=[id,action,age,key,i].join(' ');
          if(i===1)stats.first=Math.max(stats.first,step);
          stats.step=Math.max(stats.step,step);
          const limit=i===1 ? .070 : key==='Space' ? .315 : .10;
          if(!(step<limit))throw Error(where+' tail jump '+step);
          old.copy(point);
          if(cap?.down)landed=true;
          if(key==='Space'){
            if(cap.down){
              board.keyTop(cap,top);
              if(Math.abs(point.y-top.y)>.006 || Math.abs(point.x-top.x)>.0525*cap.w ||
                 Math.abs(point.z-top.z)>.066)throw Error(where+' missed Space');
              point.y=top.y;
            }
            const {hits,barGap}=probeStroke(null,cap.down?point:null);
            if(cap.down && !(barGap<.012))throw Error(where+' brush gap '+barGap);
            hits.push(...probeTailContacts());
            if(hits.length)throw Error(where+' '+hits.join(', '));
          }
          stats.frames++;
        }
        if(cap && (!landed || cap.down))throw Error([id,action,age,key,'lost input'].join(' '));
        if(!cap && !(K.cat.lying.amount>.15))throw Error(id+' did not start resting');
        stats.switches++;
        if(key==='Space')stats.landings++;
      }
    }
  }
  return stats;
}

// Keep tracking the actual coat after the last thump. Chaining several
// smoothsteps used to pull the tip from the desk to the hip in 2–3 frames.
function recover({id,rate}){
  cat.freeze();
  cat.options({tune:{nightOn:false,thumpRate:rate}});
  const {path,measure}=tailSections(),previous=path.map(()=>K.V());
  const result={id,rate,frames:0,opening:0,returning:0,bulk:[1,1],arc:[1,1]};
  for(const hz of [24,30,60,120]){
    cat.releaseInputs();
    cat.reset();
    cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
    cat.step(.7);
    K.scene.updateMatrixWorld(true);
    const rest=measure(posedVertices('Tail'));
    function sample(label){
      K.scene.updateMatrixWorld(true);
      const fur=posedVertices('Tail');
      const pose=measure(fur);
      for(const [key,ratio] of [['bulk',pose.bulk/rest.bulk],['arc',pose.length/rest.length]]){
        result[key][0]=Math.min(result[key][0],ratio);
        result[key][1]=Math.max(result[key][1],ratio);
        if(!(ratio>.85 && ratio<1.16))throw Error([id,hz,label,key,ratio].join(' '));
      }
      for(const [i,point] of path.entries()){
        if(label){
          const speed=point.distanceTo(previous[i])*hz;
          result[label]=Math.max(result[label],speed);
          const limit=label==='opening'?11*rate/2.6:8.5*Math.max(1,rate/4);
          if(!(speed<limit))throw Error([id,hz,label,'ring',i,'jumped',speed].join(' '));
        }
        previous[i].copy(point);
      }
      const hits=probeTailContacts();
      const bottom=Math.min(...fur.map(p=>p.y-K.keyboard.surfaceAt(p.x,p.z)));
      if(hits.length || !(bottom>-.005))throw Error([id,hz,label,bottom,...hits].join(' '));
      result.frames++;
    }
    sample();
    cat.test('annoy');
    // Make an idle gesture eligible as soon as the mood ends. Its tail
    // track must not take ownership while the last tap is still visible.
    cat.state.nextAct=0;
    for(let i=0;i<Math.ceil(.4*hz);i++){
      cat.step(1/hz,hz);
      sample('opening');
    }
    // Let the real mood clock finish. The response starts before the
    // last curl is visible so sample on both sides of that transition.
    cat.step(5.35,30);
    if(!cat.state.cross)throw Error(id+' missed last thump');
    sample();
    for(let i=0;i<hz;i++){
      cat.step(1/hz,hz);
      if(cat.state.act && !cat.state.cross && i<.58*hz)
        throw Error([id,hz,'idle gesture during return',cat.state.act.kind].join(' '));
      sample('returning');
    }
    const height=path.at(-1).y-K.keyboard.group.position.y;
    if(cat.state.cross || !(height>(id==='spaniel'?.04:.25)))
      throw Error(id+' did not recover the seated curl');
  }
  return result;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      let seed=241;
      performance.now=()=>400;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh?.name==='InkPawFullFigure');
    const cats=await page.evaluate(()=>{
      cat.freeze();
      cat.options({inputMode:'exact',collar:'none',wardrobe:'none',privacy:true,festival:false,
        deskKit:{layout:'108'},persist:false,sleepAfter:300,tune:{nightOn:false}});
      K.renderer.render=()=>{};
      return ['inkpaw',...Object.keys(K.catCoatArt.profiles)];
    });
    assert.equal(cats.length,17);
    async function select(id,size){
      await page.evaluate(async ({id,size})=>{
        cat.options({coat:id});
        await K.cat.art.pending;
        if(K.cat.art.id!==id || K.cat.art.error)throw Error('Failed to load '+id);
        if(size){
          const definition=K.cat.currentDefinition(id);
          definition.shape={...definition.shape,...size};
          cat.options({coat:'custom',custom:{definition}});
          await K.cat.art.pending;
          if(K.cat.art.id!==id || K.cat.art.error)throw Error('Failed to customize '+id);
        }
      },{id,size});
      await page.evaluate(contacts);
    }
    for(const id of cats){
      await select(id);
      console.log(await page.evaluate(exercise,id));
      assert.deepEqual(errors,[]);
    }
    for(const id of [...cats,'spaniel']){
      await select(id);
      console.log('Thump',JSON.stringify(await page.evaluate(recover,{id,rate:2.6})));
      assert.deepEqual(errors,[]);
    }
    for(const id of ['ragdoll','maine','spaniel']){
      const size=id==='spaniel'?{tail:.70,girth:.88}:{tail:1.50,girth:1.18};
      await select(id,size);
      for(const rate of [3.5,5]){
        const sample=await page.evaluate(recover,{id,rate});
        console.log('Thump',JSON.stringify({...sample,size}));
      }
      assert.deepEqual(errors,[]);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
