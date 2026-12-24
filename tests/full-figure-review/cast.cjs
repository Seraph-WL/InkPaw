// node tests/full-figure-review/cast.cjs [--before <previous companion/web>] [--out <directory>] [--wear]
// Both passes run the packaged controller. No mesh scaling or frame fitting in the browser.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {chromium,serveFigures}=require('../chromium-file-scene.cjs');
const probe=require('./contact-probe.cjs');
const checkToeInk=require('./toe-ink.cjs');
const seatedProfile=require('./stance.cjs');
const root=path.resolve(__dirname,'../..');
const web=path.resolve(process.env.INKPAW_TEST_WEB||path.join(root,'companion/web'));
const order='inkpaw black white orange tuxedo grey calico golden shaded silver lihua linuBrown linuGold ragdoll maine siamese devon spaniel deepseekChan'.split(' ');
const breeds='black white orange tuxedo grey calico ragdoll maine siamese devon golden shaded silver lihua linuBrown linuGold'.split(' ');
const focus='inkpaw ragdoll maine devon linuBrown deepseekChan spaniel'.split(' ');
const mantles=['ragdoll','maine','linuBrown','linuGold'];
const walking=['inkpaw','grey','ragdoll','maine','devon','linuBrown'];
const angles={front:[0,.68],face:[0,2.4],turn:[43,1.65],left:[-90,.96],right:[90,.96],
              three:[141,1.45],back:[180,1],above:[-35,7.38]};

function studio(){
  cat.freeze();
  const render=K.renderer.render.bind(K.renderer);
  K.renderer.render=()=>{};
  K.renderer.setClearAlpha(0);
  window.settle=()=>{
    // freeze() starts from the fixed performance.now in capture(). Keep
    // the phase of the breath, gaze and tail independent of shot order.
    cat.freeze();
    window.resetExposureSeed();
    cat.reset();
    // Start on the outward stroke so the raised fluke has a visible
    // gap from the hair at eye level in both portraits.
    cat.state.tailPhase=2;
    cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=cat.state.nextLean=1e8;
    cat.step(.77);
    cat.step(.24);
    K.scene.updateMatrixWorld(true);
  };
  window.shoot=lens=>{
    lens.updateMatrixWorld();
    // Keep the outline and other nested render passes enabled during capture.
    K.renderer.render=render;
    try{
      render(K.scene,lens);
      return K.renderer.domElement.toDataURL('image/png').split(',')[1];
    }finally{K.renderer.render=()=>{};}
  };
  window.isolateFigure=()=>{
    const model=K.cat.art.mesh,hidden=[];
    const hide=obj=>{if(obj?.visible){hidden.push(obj);obj.visible=false;}};
    for(let node=model;node.parent;node=node.parent){
      for(const other of node.parent.children)if(other!==node && !other.isLight)hide(other);
    }
    hide(model.getObjectByName('Desk contact'));
    return ()=>{for(const obj of hidden)obj.visible=true;};
  };
  // Locate the eye on the posed surface, including gaze and blinking.
  const pixel=p=>{
    const {width,height}=K.renderer.domElement;
    return [(1+p.x)*width*.5,(1-p.y)*height*.5];
  };
  window.pupil=(name,camera)=>{
    const id=K.cat.art.id;
    if(id==='spaniel'){
      // The iris is cut at the UV seam. Its pupil is the centre
      // of the triangle fan in the adjoining eye surface.
      const part=name.replace('Iris.','Eye.');
      const {index,attributes}=K.cat.art.mesh.getObjectByName(part).geometry;
      const fan=new Uint16Array(attributes.position.count);
      for(const k of index.array)fan[k]++;
      const hub=fan.indexOf(Math.max(...fan));
      if(fan[hub]<16)throw Error('Missing pupil fan on '+part);
      const p=posedVertices(part)[hub].project(camera);
      return pixel(p);
    }
    if(id==='inkpaw'||id==='deepseekChan'){
      // Gold crescents leave InkPaw's painted pupils visible. Blue's
      // irises are closed caps. Locate their pupils on the moving tile
      // instead of looking for a second open boundary.
      const ink=id==='inkpaw',right=name.endsWith('.R');
      const part=ink?name.replace('Iris.','Eye.'):name;
      const {index,attributes:{uv}}=K.cat.art.mesh.getObjectByName(part).geometry;
      const points=posedVertices(part);
      const tile=points.map((_,i)=>new THREE.Vector3(uv.getX(i),uv.getY(i),0));
      // Normalized atlas coordinates from eye_patch and Blue's iris.
      const target=ink?new THREE.Vector3(right?(290-237)/90:(425-382)/91,(220-190)/64,0):
                       new THREE.Vector3(.51,1-.539,0);
      const box=new THREE.Box3().setFromPoints(tile);
      target.multiply(box.getSize(K.V())).add(box.min);
      const w=K.V();
      let front;
      for(let j=0;j<index.count;j+=3){
        const [a,b,c]=index.array.subarray(j,j+3);
        THREE.Triangle.getBarycoord(target,tile[a],tile[b],tile[c],w);
        if(Math.min(w.x,w.y,w.z)<-1e-6)continue;
        const p=points[a].clone().multiplyScalar(w.x).addScaledVector(points[b],w.y)
          .addScaledVector(points[c],w.z).project(camera);
        if(!front || p.z<front.z)front=p;
      }
      if(!front)throw Error(id+' missing eye tile '+part);
      return pixel(front);
    }
    // The other sixteen irises are annuli. Project both edge loops.
    const tri=K.cat.art.mesh.getObjectByName(name).geometry.index.array;
    const rim=new Map();
    for(let i=0;i<tri.length;i++){
      const a=tri[i],b=tri[i-i%3+(i+1)%3];
      const key=Math.min(a,b)+','+Math.max(a,b);
      if(!rim.delete(key))rim.set(key,[a,b]);
    }
    const next=new Map(rim.values()),points=posedVertices(name);
    const loops=[];
    while(next.size){
      const start=next.keys().next().value,ring=[];
      let i=start;
      do{
        if(!next.has(i))throw Error(name+' is not a closed iris');
        ring.push(points[i].clone().project(camera));
        const j=next.get(i);
        next.delete(i);
        i=j;
      }while(i!==start);
      const box=new THREE.Box3().setFromPoints(ring);
      loops.push({center:box.getCenter(K.V()),width:box.max.x-box.min.x});
    }
    if(loops.length!==2)throw Error('Missing pupil on '+name);
    return pixel(loops.sort((a,b)=>a.width-b.width)[0].center);
  };
}

async function character(coat){
  cat.options({language:'zh',coat,role:'both',eye:'auto',
    festival:false,wardrobe:'none',collar:'none',inputMode:'exact',
    privacy:true,persist:false,cup:true,sleepAfter:300,tune:{nightOn:false}});
  await K.cat.art.pending;
  if(K.cat.art.error||K.cat.art.id!==coat||!K.cat.art.mesh)throw Error('Missing model '+coat);
  settle();
  return shoot(K.camera);
}

function turntable({angles,id}){
  cat.options({role:'mouse'});
  settle();
  const model=K.cat.art.mesh,restore=isolateFigure(),pictures={};
  const camera=K.camera.clone(),pivot=K.V(.20,1.08,-.60);
  camera.clearViewOffset();
  camera.aspect=1;
  camera.fov=20.4;
  camera.updateProjectionMatrix();
  let pupils,bustEyes;
  try{
    for(const [key,[degrees,height]] of Object.entries(angles)){
      const theta=degrees*Math.PI/180;
      camera.position.copy(pivot).add(K.V(11.7*Math.sin(theta),height,11.7*Math.cos(theta)));
      camera.lookAt(pivot);
      pictures[key]=shoot(camera);
    }
    {
      // Use the same shoulder-height target in both versions. A camera
      // tied to the head bone would hide changes in neck length. Leave
      // room for the spaniel's ears and the seated companion's crest.
      const seated=id==='deepseekChan';
      const aim=seated?K.V(.19,1.555,-.63):K.V(.23,1.89,-.105);
      camera.fov=seated?11.4:id==='spaniel'?11.85:9.35;
      camera.updateProjectionMatrix();
      for(const [key,angle,h] of [['bib',0,2.38],['bust',43,1.65],['profile',90,.96]]){
        const turn=angle*Math.PI/180;
        camera.position.copy(aim).add(K.V(11.7*Math.sin(turn),h,11.7*Math.cos(turn)));
        camera.lookAt(aim);
        pictures[key]=shoot(camera);
        if(!angle)bustEyes=['Iris.R','Iris.L'].map(n=>pupil(n,camera));
      }
    }
    {
      const head=model.getObjectByName('Mount.Head').matrixWorld;
      const eyes=model.getObjectByName('Mark.Eyes').getWorldPosition(K.V());
      camera.position.copy(eyes).addScaledVector(K.V(0,0,1).transformDirection(head),11.7);
      camera.up.set(0,1,0).transformDirection(head);
      camera.lookAt(eyes);
      camera.fov=12.4;
      camera.updateProjectionMatrix();
      pictures.portrait=shoot(camera);
      pupils=['Iris.R','Iris.L'].map(n=>pupil(n,camera));
    }
    return {pictures,pupils,bustEyes};
  }finally{restore();}
}

// Run the actual turn on the desk with both input devices present. Hide
// props only for the exposure, and leave the camera still across the stride.
function walk(){
  const camera=K.camera.clone(),pivot=K.V(.05,1.04,-.38);
  camera.clearViewOffset();camera.aspect=1;camera.fov=20.2;
  camera.position.copy(pivot).add(K.V(0,1.45,11.7));
  camera.lookAt(pivot);camera.updateProjectionMatrix();
  settle();cat.test('turnaround');
  const pictures={};
  let elapsed=0;
  for(const [key,time]of [['step',1.38],['passing',1.96],['away',4.23]]){
    cat.step(time-elapsed);elapsed=time;
    K.scene.updateMatrixWorld(true);
    const restore=isolateFigure();
    try{pictures[key]=shoot(camera);}finally{restore();}
  }
  return pictures;
}

// Keep the same focal length, pitch and pivot through the descent and
// roll. Both sleeping views expose the very same solved frame.
function restViews(){
  const lens=K.camera.clone(),pivot=K.V(.2,.76,-.78),actor=K.cat.art.mesh;
  lens.clearViewOffset();lens.aspect=1;lens.fov=12.6;lens.updateProjectionMatrix();
  const pictures={};
  for(const [action,frames,views] of [
    ['resting',76,{loaf:135}],['sleeping',84,{pillow:90,haunch:180}],['sidelying',116,{curl:225}]
  ]){
    settle();cat.test(action);
    for(let i=0;i<frames;i++)cat.step(1/24);
    K.scene.updateMatrixWorld(true);
    if(actor!==K.cat.art.mesh || K.cat.lying.amount<.94)throw Error('Missing resting pose '+K.cat.art.id+' '+action);
    const restore=isolateFigure();
    try{
      for(const [key,degrees] of Object.entries(views)){
        const turn=degrees*Math.PI/180;
        lens.position.copy(pivot).add(K.V(18*Math.sin(turn),3.2,18*Math.cos(turn)));
        lens.lookAt(pivot);
        pictures[key]=shoot(lens);
      }
    }finally{restore();}
  }
  return pictures;
}

// Keep the music clock, pose, notes and cloth identical across the three
// listening views. Hats and collars get a separate try-on, as in the shop.
function fittings(index){
  const phones=['phonesRetro','phonesMint','phonesBloom','phonesVinyl'];
  const hats=['sakura','top','birthday','sprout','saturn'];
  const outfit=index%2?'apron':'sailor',headphones=phones[index%phones.length];
  const id=K.cat.art.id,hat=id==='deepseekChan'?'sakura':hats[index%hats.length];
  const dress=wardrobe=>{
    cat.options({wardrobe});
    settle();
    if(K.cat.outfit.kind!==wardrobe)throw Error(id+' missing '+wardrobe);
  };
  cat.options({wardrobeOwned:['apron','sailor','plaid',...hats,...phones],musicPhones:true,
    musicEnabled:true,musicHeadphones:headphones,musicDisplay:'notes'});
  dress(outfit);
  cat.setMusic({playing:true});
  cat.step(1.46);
  const pair=K.scene.getObjectByName('musicHeadphones');
  if(!pair?.visible||pair.userData.style!==headphones)throw Error(id+' missing '+headphones);
  const side=(degrees,up,fov,x,y,z)=>{
    const lens=K.camera.clone(),theta=degrees*Math.PI/180,centre=K.V(x,y,z);
    lens.clearViewOffset();
    lens.aspect=1; lens.fov=fov;
    lens.position.copy(centre).add(K.V(11.7*Math.sin(theta),up,11.7*Math.cos(theta)));
    lens.lookAt(centre);
    lens.updateProjectionMatrix();
    return shoot(lens);
  };
  const music=shoot(K.camera),seam=side(48,1.53,20.3,.30,1.26,-.39),band=side(151,1.45,18.5,.20,1.28,-.36);
  cat.setMusic({playing:false,immediate:true});
  dress(hat);
  const crown=shoot(K.camera);
  dress('plaid');
  cat.key('KeyF',true);cat.step(.19);
  const collar=shoot(K.camera);
  cat.key('KeyF',false);cat.step(.27);
  return {outfit,hat,headphones,pictures:{music,seam,band,crown,collar}};
}

async function capture(browser,src,dest,ids,wear=false,rest=false){
  const context=await browser.newContext({viewport:{width:1024,height:1024},locale:'zh-CN'});
  if(src!==web)await serveFigures(context,src);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
  try{
    await page.addInitScript(()=>{
      let seed=241;
      performance.now=()=>400;
      window.resetExposureSeed=()=>{seed=241;};
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(src,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step&&K.cat.art.mesh?.name==='InkPawFullFigure');
    await page.evaluate(studio);
    const names=await page.evaluate(()=>CatProfiles.names);
    assert.deepEqual(Object.keys(names).sort(),order.slice().sort());
    const data={};
    fs.mkdirSync(dest,{recursive:true});
    for(const id of ids){
      const desktop=await page.evaluate(character,id);
      if(src===web)await page.evaluate(checkToeInk);
      await page.evaluate(probe);
      const {pictures,pupils,bustEyes}=await page.evaluate(turntable,{angles,id});
      const seated=await page.evaluate(seatedProfile);
      assert.deepEqual(errors,[],id+' '+errors.join(', '));
      assert(pupils[1][0]-pupils[0][0]>40,id+' pupil projection');
      data[id]={name:names[id],pupils,bustEyes,seated};
      for(const [k,png] of Object.entries({...pictures,desktop})){
        fs.writeFileSync(path.join(dest,id+'-'+k+'.png'),Buffer.from(png,'base64'));
      }
      console.log(path.basename(dest),id);
    }
    fs.writeFileSync(path.join(dest,'cast.json'),JSON.stringify(data,null,2)+'\n');
    // Do the action study last, so its clock cannot affect the portraits.
    for(const id of ids){
      await page.evaluate(character,id);
      const pictures=await page.evaluate(walk);
      assert.deepEqual(errors,[],id+' '+errors.join(', '));
      for(const [key,png]of Object.entries(pictures))
        fs.writeFileSync(path.join(dest,id+'-'+key+'.png'),Buffer.from(png,'base64'));
    }
    if(rest)for(const id of ids){
      await page.evaluate(character,id);
      const pictures=await page.evaluate(restViews);
      assert.deepEqual(errors,[],id+' '+errors.join(', '));
      for(const [key,png]of Object.entries(pictures))
        fs.writeFileSync(path.join(dest,id+'-'+key+'.png'),Buffer.from(png,'base64'));
    }
    // Only the current release poses in the selected outfits. Keep that
    // session after all paired shots, including the ears and the tail.
    if(wear){
      const manifest={};
      for(const [i,id] of ids.entries()){
        await page.evaluate(character,id);
        const {pictures,...worn}=await page.evaluate(fittings,i);
        assert.deepEqual(errors,[],id+' '+errors.join(', '));
        manifest[id]=worn;
        for(const [key,png] of Object.entries(pictures))
          fs.writeFileSync(path.join(dest,id+'-'+key+'.png'),Buffer.from(png,'base64'));
      }
      fs.writeFileSync(path.join(dest,'wear.json'),JSON.stringify(manifest,null,2)+'\n');
    }
  }finally{await context.close();}
}

async function main(){
  const {values}=parseArgs({options:{before:{type:'string'},out:{type:'string'},sheets:{type:'boolean'},wear:{type:'boolean'}}});
  const out=path.resolve(values.out||path.join(root,'build/cast-review'));
  const now=path.join(out,'renders/current'),old=values.before?path.join(out,'renders/before'):null;
  if(!values.sheets){
    const args=process.platform==='darwin'?['--use-angle=metal','--ignore-gpu-blocklist']:
      ['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
    const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args});
    try{
      if(old)await capture(b,path.resolve(values.before),old,order,false,true);
      await capture(b,web,now,order,values.wear,!!old);
      await require('./species.cjs').capture(b,web,now);
    }finally{await b.close();}
  }
  // Original plates live in the project, even when shooting a signed app
  // whose on-demand web assets intentionally omit these source images.
  await require('./sheets.cjs')({web:path.join(root,'companion/web'),order,breeds,focus,mantles,walking,now,old,out,wear:values.wear});
}
main().catch(e=>{console.error(e);process.exitCode=1;});
