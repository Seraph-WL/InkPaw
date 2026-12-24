// Measure the posed surfaces in the real settings preview, including the
// movement between the authored poses. A constant bone scale alone does
// not prevent the torso from deflating or a palm from turning out.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const {clock,durations}=require('./full-figure-review/action-audit.cjs');
const probe=require('./full-figure-review/contact-probe.cjs');
const web=process.env.INKPAW_TEST_WEB || path.resolve(__dirname,'../companion/web');

function inspectForm({id,durations,everyFrame,byAction,allTaps}){
  const art=K.cat.art,root=art.mesh,part=name=>root.getObjectByName(name);
  const whale=id==='deepseekChan',feline=!whale && id!=='spaniel';
  const head=part('Head'),face=part(whale?'Face':'Head Mesh');
  const inverse=face.skeleton.boneInverses[face.skeleton.bones.indexOf(head)];
  // The GLB separates the closed coat at its UV seams. Sum all panels
  // with the same origin before taking the absolute value. The whale
  // character has separate, open garments, which do not enclose a solid.
  const body=(whale?['Bodice','Skirt','Fluke Mesh']:
    ['Torso','Haunch.L','Haunch.R','Foreleg.L','Foreleg.R']).map(part);
  const pieces=[face,...body,part('Tail')].map(mesh=>[mesh,mesh.geometry]);
  const origin=K.V(),a=K.V(),b=K.V(),c=K.V(),normal=K.V();
  const basis=new THREE.Matrix4(),box=new THREE.Box3();
  const stats={id,frames:0,volume:[1,1],head:0,scale:0};
  // Keep the extrema tied to a particular action. In particular, a low
  // volume during a turn says little about the shape of a sleeping cat.
  if(byAction)stats.actions={};
  let entry;
  const supportedActions=new Set(['stretch','turnaround','snack','drink','pet','knead']);
  const restActions=new Set(['resting','sleeping','sidelying','board','nag','wake']);
  function reclined(action){
    return restActions.has(action) && K.cat.lying.amount>.94;
  }
  function sampleRange(name,value){
    if(!entry)return;
    const frame=entry.frames;
    const range=entry[name]??={min:value,max:value,minFrame:frame,maxFrame:frame};
    if(value<range.min){range.min=value;range.minFrame=frame;}
    if(value>range.max){range.max=value;range.maxFrame=frame;}
    range.last=value;
  }
  // The spaniel has a different tail chain and its own feathering, but
  // the same set of sections can be tracked on its skinned coat.
  const tail=whale?null:tailSections();
  const freeSwing=new Set(['sitting','tail','inkpawTail','turnaround']);
  const recline=new Set(['resting','sleeping','sidelying','board','nag','stretch','drink','snack']);
  let curl,previousRadii;
  if(tail)Object.assign(stats,{tailVolume:[1,1],tailArc:[1,1],freeRadius:[1,1],freeMeanRadius:[1,1],tipRadius:[1,1],hipBend:0});
  if(tail && everyFrame)stats.freeRadiusStep=0;
  function checkTail(action,fail,turnHold){
    const fur=posedVertices('Tail'),sample=tail.measure(fur);
    if(action==='stretch' && (id==='maine' || id==='ragdoll')){
      // Include the individual locks in the frame check, beyond the
      // centreline and the twenty rings used for shape measurements.
      for(const point of fur){
        a.copy(point).project(K.camera);
        if(Math.max(Math.abs(a.x),Math.abs(a.y))>=1)fail('tail outside the desktop frame');
      }
    }
    curl??=sample;
    if(turnHold){
      // The root must rise with the loin. A low socket or a kink in
      // the first few sections is hidden behind the seated haunch.
      let peak=0;
      const path=tail.path;
      stats.rootRise=path[0].y-part('Pelvis').getWorldPosition(c).y;
      if(!(stats.rootRise>.4))fail('tail rooted too low on the raised rump '+stats.rootRise);
      for(let j=1;j<=14;j++){
        a.subVectors(path[j],path[j-1]);
        b.subVectors(path[j+1],path[j]);
        peak=Math.max(peak,a.angleTo(b)*180/Math.PI);
      }
      stats.turnBend=peak;
      if(!(peak<31))fail('angular hook on the lifted tail '+peak);
    }
    function record(name,ratio,min,max){
      if(!(ratio>min && ratio<max))fail(name+' relative to sitting '+ratio);
      const span=stats[name];
      span[0]=Math.min(span[0],ratio);
      span[1]=Math.max(span[1],ratio);
    }
    record('tailVolume',sample.bulk/curl.bulk,.86,1.15);
    record('tailArc',sample.length/curl.length,.87,1.16);
    sampleRange('tailVolume',sample.bulk/curl.bulk);
    sampleRange('tailArc',sample.length/curl.length);
    // A kink behind the haunch is hidden in the desktop view even when
    // the arc length and the volume both pass. Follow the actual fur.
    if(reclined(action)){
      const points=tail.path;
      for(let j=1;j<=7;j++){
        a.subVectors(points[j],points[j-1]);
        b.subVectors(points[j+1],points[j]);
        const bend=a.angleTo(b)*180/Math.PI;
        if(!(bend<45))fail('sharp tail bend behind the hip at ring '+j+' ('+bend+' degrees)');
        stats.hipBend=Math.max(stats.hipBend,bend);
      }
    }
    // The tip can compress against a key. It should not inflate or
    // disappear when the same fur swings behind the body or lies flat.
    const free=freeSwing.has(action);
    const striking=action==='typing' || action==='space';
    let sum=0,brush=0;
    for(let j=1;j<=18;j++){
      const ratio=sample.radii[j]/curl.radii[j];
      sum+=ratio;
      if(free){
        record('freeRadius',ratio,.9,1.1);
        if(everyFrame && previousRadii){
          const change=Math.abs(sample.radii[j]-previousRadii[j])/curl.radii[j];
          if(!(change<.04))fail('tail width jumped at ring '+j+' by '+change);
          stats.freeRadiusStep=Math.max(stats.freeRadiusStep,change);
        }
      }
      if(j>=13 && recline.has(action))record('tipRadius',ratio,.83,1.2);
      if(striking && j>=12){
        // Rings 12–18 form the visible brush. The last ring before the
        // tiny contact pad used to shrink to a third of its resting size.
        brush+=ratio;
        if(!(ratio>.79 && ratio<1.17))fail('brush radius at ring '+j+' '+ratio);
        if(j===18){
          sampleRange('capRadius',ratio);
          if(!(ratio>.84 && ratio<1.12))fail('pointed or swollen tail cap '+ratio);
        }
        if(previousRadii){
          const change=Math.abs(sample.radii[j]-previousRadii[j])/curl.radii[j];
          if(!(change<.20))fail('abrupt change in brush width at ring '+j+' '+change);
        }
      }
    }
    if(striking){
      sampleRange('brushMeanRadius',brush/7);
      if(!(brush/7>.875 && brush/7<1.10))fail('distal brush width '+brush/7);
      if(!(sum/18>.945 && sum/18<1.06))fail('raised tail width '+sum/18);
      for(const hit of probeTailContacts())fail(hit);
      for(const hit of probeStroke().hits)if(hit.startsWith('Tail-'))fail(hit);
    }
    // Compare like sections from root to tip, even when hidden by the hip.
    // The mean catches uniform deflation within the individual ring limits.
    if(free)record('freeMeanRadius',sum/18,.98,1.02);
    sampleRange('tailMeanRadius',sum/18);
    previousRadii=sample.radii;
  }
  const lips=part('Mouth'),tongue=part('Wash tongue');
  const yawn={peak:0,up:0,lick:false,nod:false};
  function checkYawn(fail){
    const morph=(obj,name)=>obj.morphTargetInfluences[obj.morphTargetDictionary[name]];
    const open=morph(lips,'Open'),wide=morph(lips,'Yawn');
    const lift=a.set(0,0,1).transformDirection(basis).y;
    if(!(Math.abs(morph(face,'Yawn')-wide)<1e-6 && Math.abs(morph(face,'Open')-open)<1e-6 &&
      Math.abs(morph(lips,'LipArc')-4*wide*(1-wide))<1e-5 && wide<=open))fail('lip and chin separated');
    yawn.neutral??=lift;
    if(wide>.88){
      if(morph(part('Eye.R'),'Blink')<.95 || morph(part('Eye.L'),'Blink')<.95)fail('wide gape without a squint');
      yawn.up=Math.max(yawn.up,lift-yawn.neutral);
    }
    yawn.peak=Math.max(yawn.peak,wide);
    if(tongue.visible && tongue.morphTargetInfluences[0]>.8){
      if(yawn.peak<.96 || wide>.02 || open>.24)fail('the tongue reached the nose before the jaw closed');
      yawn.lick=true;
    }
    if(yawn.lick && !tongue.visible && lift<yawn.neutral-.06)yawn.nod=true;
    yawn.settled=open<.01 && !tongue.visible && Math.abs(lift-yawn.neutral)<.09;
  }
  // Inverse skinning removes the rigid head rotation. Remove only the
  // authored expression deltas, so the chin can hinge without hiding a
  // change in scale or the deformation of a cheek, forehead or occiput.
  const jawKeys=['Open','Yawn','Frown'].map(name=>face.morphTargetDictionary?.[name])
    .filter(i=>i!==undefined && !whale);
  const reference=[];
  let skull,rest,neutralScale;
  // The low crease under a folded hind leg can stick out of the rear
  // silhouette even when the head, tail and overall volume all pass.
  // Rejoin the UV seams before measuring a vertex against its one-ring.
  function checkFold(action,fail){
    const weld=new Map(),points=[],adj=[],hind=new Set();
    for(const mesh of body){
      if(mesh.name.startsWith('Foreleg.'))continue;
      const {attributes:{position},index}=mesh.geometry,vertices=posedVertices(mesh.name);
      const ids=vertices.map((p,i)=>{
        const key=a.fromBufferAttribute(position,i).toArray().join(',');
        if(!weld.has(key)){
          weld.set(key,points.length);
          points.push(p);
          adj.push(new Set());
        }
        const k=weld.get(key);
        if(mesh.name.startsWith('Haunch.') && a.z<-.05 && a.y<.74)hind.add(k);
        return k;
      });
      for(let j=0;j<index.count;j++){
        const l=ids[index.getX(j)],r=ids[index.getX(j%3===2?j-2:j+1)];
        adj[l].add(r);
        adj[r].add(l);
      }
    }
    let peak=0,samples=0;
    for(const k of hind){
      const p=points[k];
      if(p.y<=.055 || p.y>=.34 || adj[k].size<4)continue;
      a.setScalar(0);
      for(const n of adj[k])a.add(points[n]);
      peak=Math.max(peak,p.distanceTo(a.divideScalar(adj[k].size)));
      samples++;
    }
    if(samples<8 || !(peak<.135))fail('sharp fold over a planted hock '+peak);
    (stats.folds??={})[action]=peak;
  }
  // Trace the back and flanks. Omit the tail so a curl can't hide the
  // centre seam or the arc of the outer thigh during the turnaround.
  function checkBack(fail,view){
    const turnHold=view==='back',midStep=view==='diagonal';
    const floor=K.keyboard.group.position.y,edges=[];
    for(const mesh of body){
      const vertices=posedVertices(mesh.name),index=mesh.geometry.index;
      const rear=!mesh.name.startsWith('Foreleg');
      for(const p of vertices){
        p.x-=origin.x;
        if(view==='side'){
          // Rotate the profile so the same scan traces the top of the back.
          const x=p.x;
          p.x=p.y-floor-.12*(p.z-origin.z);
          p.y=x;
        }else p.y+=(turnHold?-.16:midStep?.12:.09)*(p.z-origin.z)-floor;
      }
      for(let i=0;i<index.count;i++){
        const a=vertices[index.getX(i)],b=vertices[index.getX(i%3===2?i-2:i+1)];
        edges.push({a,b,rear});
      }
    }
    function outline(sign,low,high){
      const line=[];
      for(let i=low;i<=high;i++){
        const y=i/100;
        let width=0;
        for(const {a,b} of edges)if((a.y-y)*(b.y-y)<=0 && a.y!==b.y)
          width=Math.max(width,sign*(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)));
        line.push(width);
      }
      return line;
    }
    if(view==='side'){
      const line=outline(1,-20,73);
      let crest=0;
      for(let i=12;i<line.length-12;i++)
        crest=Math.max(crest,line[i]-(line[i-12]+line[i+12])/2);
      stats.turnBack=crest;
      if(!(crest<.038))fail('angular back on the side step '+crest);
      return;
    }
    if(turnHold||midStep){
      // A fixed overall width would penalise the rounder cats. Measure
      // how far the hip juts out past the chord on *its own* silhouette.
      // During the first diagonal step the left contour shows the hip.
      // The opposite side includes the reaching foreleg and shoulder.
      let bulge=0;
      for(const sign of midStep?[-1]:[-1,1]){
        const line=outline(sign,40,135);
        for(let i=20;i<line.length-20;i++)
          bulge=Math.max(bulge,line[i]-(line[i-20]+line[i+20])/2);
      }
      if(midStep){
        stats.stepHip=bulge;
        if(!(bulge<.13))fail('angular hip on the diagonal step '+bulge);
      }else{
        stats.turnHip=bulge;
        if(!(bulge<.11))fail('angular hip on the rear hold '+bulge);
      }
      return;
    }
    // The forepaws in the distance can fill an opening between the hocks.
    // Interpolate along triangle edges, not just the nearest pair of vertices.
    let gap=0;
    for(let i=-36;i<=36;i++){
      const x=i/100;
      let h=Infinity;
      for(const {a,b,rear}of edges)if(rear && (a.x-x)*(b.x-x)<=0 && a.x!==b.x)
        h=Math.min(h,a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x));
      gap=Math.max(gap,h);
    }
    stats.seatGap=gap;
    if(!(gap<.178))fail('opening between the seated hocks '+gap);
    // A short coat should have a smooth transition between shoulder and
    // flank. Longer locks and curls intentionally break the silhouette.
    if(['maine','ragdoll','linuGold','linuBrown','devon'].includes(id))return;
    let inset=0;
    for(const sign of [-1,1]){
      const line=outline(sign,89,141);
      for(let i=8;i<line.length-8;i++)
        inset=Math.max(inset,(line[i-8]+line[i+8])/2-line[i]);
    }
    stats.shoulderInset=inset;
    if(!(inset<.022))fail('abrupt shoulder indentation '+inset);
  }
  function envelope(mesh){
    const v=posedVertices(mesh.name),tri=mesh.geometry.index.array;
    let sum=0;
    for(let i=0;i<tri.length;i+=3){
      a.subVectors(v[tri[i]],origin);
      b.subVectors(v[tri[i+1]],origin);
      c.subVectors(v[tri[i+2]],origin);
      sum+=a.dot(b.cross(c));
    }
    return sum/6;
  }
  const pad=[];
  if(feline){
    const {attributes,index}=part('Foreleg.L').geometry;
    for(let i=0;i<index.count;i+=3){
      const tri=index.array.subarray(i,i+3);
      if(tri.every(k=>attributes.position.getY(k)<.026))pad.push(tri);
    }
    if(!pad.length)throw Error(id+' missing sole');
    stats.palm=-1;
  }
  function palm(){
    const v=posedVertices('Foreleg.L'),center=origin.setScalar(0);
    normal.setScalar(0);
    for(const [i,j,k] of pad){
      center.add(v[i]).add(v[j]).add(v[k]);
      normal.add(a.subVectors(v[j],v[i]).cross(b.subVectors(v[k],v[i])));
    }
    center.divideScalar(3*pad.length);
    return normal.normalize().dot(a.subVectors(K.camera.position,center).normalize());
  }
  function measure(action,i){
    const fail=message=>{throw Error([id,action,i,message].join(' '));};
    if(entry)entry.frames++;
    const turning=feline && action==='turnaround',turnHold=turning && i===4*24;
    if(art.mesh!==root || pieces.some(([mesh,g])=>part(mesh.name)!==mesh || mesh.geometry!==g))
      fail('the loaded figure changed during an action');
    K.scene.updateMatrixWorld(true);
    basis.multiplyMatrices(head.matrixWorld,inverse);
    a.setFromMatrixScale(basis);
    // Some characters have a scale in the portrait itself. Compare with
    // this character's first seated frame, even for a non-unit rest scale.
    neutralScale??=a.clone();
    a.divide(neutralScale);
    stats.scale=Math.max(stats.scale,Math.abs(a.x-1),Math.abs(a.y-1),Math.abs(a.z-1));
    if(feline && action==='yawn')checkYawn(fail);
    basis.invert();
    box.makeEmpty();
    const vertices=posedVertices(face.name);
    for(let j=0;j<vertices.length;j++){
      const point=vertices[j].applyMatrix4(basis);
      for(const key of jawKeys){
        const w=face.morphTargetInfluences[key];
        if(w)point.addScaledVector(a.fromBufferAttribute(face.geometry.morphAttributes.position[key],j),-w);
      }
      box.expandByPoint(point);
      if(!whale){
        reference[j]??=point.clone();
        if(!(point.distanceToSquared(reference[j])<.000004))fail('skull vertex moved '+j);
      }
    }
    const size=box.getSize(a);
    skull??=size.clone();
    size.divide(skull);
    const deviation=Math.max(Math.abs(1-size.x),Math.abs(1-size.y),Math.abs(1-size.z));
    stats.head=Math.max(stats.head,deviation);
    sampleRange('headDeviation',deviation);
    if(!(stats.head<(whale?.10:.002) && stats.scale<.002))fail('head proportions changed '+stats.head+' '+stats.scale);
    if(!whale){
      part('Pelvis').getWorldPosition(origin);
      if(feline && ((i===84 && (action==='sleeping' || action==='resting' || action==='board')) ||
          (i===116 && action==='sidelying')))checkFold(action,fail);
      if(turnHold)checkBack(fail,'back');
      if(turning && i===32)checkBack(fail,'diagonal');
      if(turning && i===46)checkBack(fail,'side');
      if(feline && action==='sitting' && i===12)checkBack(fail,'seated');
      const volume=Math.abs(body.reduce((sum,mesh)=>sum+envelope(mesh),0));
      rest??=volume;
      const ratio=volume/rest;
      // Transfers of weight with a planted foot should keep the ribs full.
      const tolerance=supportedActions.has(action) ? .065 : .085;
      if(!(Math.abs(1-ratio)<tolerance))fail('body volume relative to sitting '+ratio);
      sampleRange('volume',ratio);
      // Catch a transient loss of volume before the chin lands as well
      // as the settled shape. Compare each animal to its own loaded sit.
      if(restActions.has(action)){
        const down=reclined(action);
        if(down)sampleRange('reclinedVolume',ratio);
        if(!(Math.abs(1-ratio)<(down ? .04 : .055)))fail('folded body volume '+ratio);
      }
      stats.volume[0]=Math.min(stats.volume[0],ratio);
      stats.volume[1]=Math.max(stats.volume[1],ratio);
    }
    if(action==='groom' && feline){
      const dot=palm();
      sampleRange('palm',dot);
      if(!(dot<0))fail('sole facing the desktop camera '+dot);
      stats.palm=Math.max(stats.palm,dot);
    }
    if(action==='stretch' && feline){
      // A planted paw can clear Space while the span from the carpus
      // to the elbow sinks through the far bevel. Check the full skin.
      for(const hit of probeStroke().hits)if(hit.startsWith('Foreleg.') && hit.endsWith('-cap'))fail(hit);
    }
    if(tail)checkTail(action,fail,turnHold);
    stats.frames++;
  }
  for(const action of ['sitting',...Object.keys(durations).filter(key=>key!=='sitting')]){
    if(byAction)entry=stats.actions[action]={frames:0};
    previousRadii=undefined;
    sendPreview('reset-demo');
    for(let i=0;i<6;i++)advancePreview();
    const request=action==='snack'?(whale?'krill':feline?'snack':'chew'):
      action==='play'?{action,id:id==='spaniel'?'tennisBall':'yarn'}:action;
    sendPreview('demo',request);
    if(window.auditAction!==(request.action||request))throw Error('Missing preview '+action);
    const count=Math.round(durations[action]*24);
    for(let i=0;i<count;i++){
      advancePreview();
      if(everyFrame || action==='groom' || action==='yawn' || action==='space' || action==='typing' ||
         action==='stretch' || restActions.has(action) ||
         (feline && action==='turnaround' && i===46) || i%4===0 || i===count-1)
        measure(action,i);
    }
  }
  // An ordinary nudge may choose Space and miss the long reach entirely.
  // Keep these extra frames separate so the timing of the report still
  // matches the 41 actions in the player.
  if(feline){
    const {keyboard}=K,letter=keyboard.randomLetter,random=Math.random;
    const keys=allTaps?['Space',...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>'Key'+c)]:['KeyQ','KeyI'];
    const tip=part('TailContact'),contact=K.V(),top=K.V();
    stats.tapVolume=[1,1];
    stats.taps={};
    try{
      for(const code of keys){
        sendPreview('reset-demo');
        for(let i=0;i<6;i++)advancePreview();
        const key=keyboard.resolve(code),space=code==='Space';
        const tap=stats.taps[code]={first:0,contacts:0,gap:0,min:1,max:1};
        sendPreview('demo','nudge');
        keyboard.randomLetter=()=>key;
        // The scene itself still schedules and releases the strike.
        // Only steer the choice of key until the first contact.
        Math.random=space?()=>.35*random():()=>.5+.5*random();
        for(let i=1;i<=24;i++){
          advancePreview();
          K.scene.updateMatrixWorld(true);
          if(key.down){
            Math.random=random;
            tap.first||=i;
            tap.contacts++;
            if(space){
              tip.getWorldPosition(contact);
              keyboard.group.worldToLocal(contact);
              keyboard.group.worldToLocal(keyboard.keyTop(key,top));
              contact.y=top.y;
              keyboard.group.localToWorld(contact);
            }
            const stroke=space?probeStroke(null,contact):probeStroke(key);
            const gap=space?stroke.barGap:stroke.gap;
            if(!(gap<.012)||stroke.hits.length)
              throw Error([id,code,i,'tap contact',gap,...stroke.hits].join(' '));
            tap.gap=Math.max(tap.gap,gap);
          }
          part('Pelvis').getWorldPosition(origin);
          const ratio=Math.abs(body.reduce((sum,mesh)=>sum+envelope(mesh),0))/rest;
          if(!(Math.abs(1-ratio)<.06))throw Error([id,code,i,'tap volume',ratio].join(' '));
          tap.min=Math.min(tap.min,ratio);
          tap.max=Math.max(tap.max,ratio);
        }
        if(!tap.contacts||key.down)throw Error(id+' missed or stuck tap '+code);
        stats.tapVolume[0]=Math.min(stats.tapVolume[0],tap.min);
        stats.tapVolume[1]=Math.max(stats.tapVolume[1],tap.max);
      }
    }finally{Math.random=random;keyboard.randomLetter=letter;}
  }
  if(tail && !stats.hipBend)throw Error(id+' missing curled tail sample');
  if(feline && !(yawn.up>.2 && yawn.lick && yawn.nod && yawn.settled))
    throw Error(id+' incomplete yawn '+JSON.stringify(yawn));
  return stats;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:854}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(clock);
    await page.goto(pathToFileURL(path.join(web,'settings.html')).href);
    const frame=await (await page.locator('#scene-mount iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(()=>typeof K!=='undefined' && K.cat?.art?.mesh?.name==='InkPawFullFigure',null,{polling:50});
    const roster=await frame.evaluate(()=>{
      window.sendPreview=(kind,value)=>window.dispatchEvent(new MessageEvent('message',{
        source:window.parent,origin:'null',data:{channel:'inkpaw.desk-preview.v1',kind,value}}));
      K.renderer.render=()=>{};
      return Object.keys(CatProfiles.names);
    });
    assert.equal(Object.keys(durations).length,41);
    const all=process.argv.includes('--all');
    const allTaps=process.argv.includes('--all-taps');
    const byAction=process.argv.includes('--by-action');
    const everyFrame=byAction || process.argv.includes('--every-frame');
    const report=[];
    for(const id of all?roster:['inkpaw']){
      await frame.evaluate(async coat=>{
        sendPreview('reset-demo');
        sendPreview('look',{coat,collar:'red',privacy:true,musicEnabled:true,musicPhones:true,
          cup:true,festival:false,sound:false,tune:{nightOn:false}});
        await K.cat.art.pending;
        if(K.cat.art.id!==coat || K.cat.art.error)throw Error('Failed to select '+coat);
        for(let i=0;i<9;i++)advancePreview();
      },id);
      await frame.evaluate(probe);
      const result=await frame.evaluate(inspectForm,{id,durations,everyFrame,byAction,allTaps});
      if(byAction){
        for(const [key,seconds] of Object.entries(durations))
          assert.equal(result.actions[key].frames,Math.round(seconds*24),id+' '+key);
        report.push(result);
      }else console.log(result);
      assert.deepEqual(errors,[]);
    }
    if(byAction)console.log(JSON.stringify(report,null,2));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
