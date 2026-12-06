// Render every installed drawing through the live scene and the opaque-origin local-file loader.
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
  const web=path.resolve(__dirname,'../companion/web');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const page=await browser.newPage({viewport:{width:432,height:442},deviceScaleFactor:2}),errors=[],network=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route(/^https?:/,r=>{network.push(r.request().url());return r.abort();});
    await page.addInitScript(()=>{window.nativeFrames=[];window.webkit={messageHandlers:{cat:{postMessage:m=>nativeFrames.push(m)}}};});
    await page.goto('file://'+path.join(web,'index.html')+'?dev&nopointer');
    const report=await page.evaluate(async()=>{
      const ok=(v,what)=>{if(!v)throw Error(what);return what;},outputs=[],gallery={},bounds={};
      cat.freeze();const names=Object.keys(CatProfiles.names);
      ok(names.length===19&&names.every(id=>Object.hasOwn(PET_ART,id)), '十九款预设均有独立插画锚点');
      async function choose(coat,options={}){
        cat.reset();cat.options({coat,persist:true,wardrobe:'none',festival:false,eye:'auto',hair:'auto',pattern:'auto',privacy:true,whiskers:true,custom:{},...options});
        await K.cat.art.pending;cat.state.nextBlink=100000;cat.step(.18);
      }
      function frame(){
        K.renderer.render(K.scene,K.camera);return K.renderer.domElement.toDataURL('image/png');
      }
      const part=name=>K.cat.art.mesh.getObjectByName(name);
      const world=name=>part(name).getWorldPosition(K.V());
      const morph=(name,key)=>part(name).morphTargetInfluences[part(name).morphTargetDictionary[key]];
      const gaze=()=>morph('Eye.R','LookRight')-morph('Eye.R','LookLeft');
      const vertex=(m,i)=>m.localToWorld(m.boneTransform(i,K.V()));
      function isolated(){
        // Center a close-up on the GLB face. Individual morph weights below
        // distinguish expression and pupil movement from movement of the head.
        const at=world('Mark.Eyes'),camera=new THREE.OrthographicCamera(-.68,.68,.55,-.55,.1,20);
        camera.position.copy(at);camera.position.z+=5;camera.lookAt(at);K.renderer.render(K.scene,camera);
        const canvas=K.renderer.domElement,copy=document.createElement('canvas');copy.width=256;copy.height=256;
        const g=copy.getContext('2d',{willReadFrequently:true});g.drawImage(canvas,0,0,256,256);
        return g.getImageData(0,0,256,256).data;
      }
      const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>25)n++;return n;};
      for(const id of names){
        await choose(id);ok(K.cat.art.id===id,'插画加载 '+id);
        const mesh=K.cat.art.mesh,original=K.scene.getObjectByName('sculptedFace');
        ok(original.visible===false&&mesh.visible,'无双层脸 '+id);
        const box=K.cat.art.screenBounds();bounds[id]=box;
        ok(box.left>1&&box.right<innerWidth-1&&box.top>1&&box.bottom<innerHeight-1,'画面裁切 '+id+' '+JSON.stringify(box));
        ok(id==='inkpaw' ? ['L','R'].every(s=>part('Iris.'+s).material.color.getHex()===0xbfac49) : mesh.material.uniforms.eyePaint.value.length()===0,'默认保留插画眼色 '+id);
        gallery[id]=frame();
      }
      outputs.push(names.length+' 款宠物均在真实窗口内，自然眼色与单一脸层通过');
      await choose('inkpaw');
      const original=K.cat.exportCat('墨爪').cat;
      const reference=isolated(),natural=part('Iris.R').material.color.getHex();
      cat.options({eye:'odd'});const odd=isolated();
      outputs.push(ok(diff(reference,odd)>70 && part('Iris.L').material.color.getHex()!==part('Iris.R').material.color.getHex(),'异瞳实际改变虹膜像素'));
      cat.options({eye:'auto'});cat.cursor(-150,115);cat.step(.45);const left=isolated(),look=gaze();
      cat.cursor(580,150);cat.step(.45);const right=isolated();
      outputs.push(ok(diff(left,right)>28&&Math.abs(gaze()-look)>.1,'转动指针实际移动所绘的瞳孔'));
      cat.pet(true,140);cat.step(.50);const shut=isolated();
      outputs.push(ok(diff(right,shut)>120&&['R','L'].every(s=>morph('Eye.'+s,'Blink')>.97),'摸头闭合原画双眼'));
      cat.pet(false);cat.reset();cat.state.nextBlink=1e5;cat.step(.5);
      const ear=part('Ear.R Mesh'),earVertex=i=>part('Head').worldToLocal(vertex(ear,i));
      const beforeEar=Array.from({length:ear.geometry.attributes.position.count},(_,i)=>earVertex(i));
      cat.test('annoy');cat.step(.23);
      const earMotion=Math.max(...beforeEar.map((v,i)=>v.distanceTo(earVertex(i))));
      outputs.push(ok(earMotion>.012,'竖耳警觉使原画耳廓顶点移动'));
      cat.test('yawn');cat.step(.75);outputs.push(ok(morph('Mouth','Open')>.8 && diff(shut,isolated())>45,'哈欠张口的真实像素'));
      await choose('inkpaw');cat.options({wardrobe:'top'});const hat=frame();cat.options({wardrobe:'none'});const bare=frame();outputs.push(ok(hat!==bare,'礼帽和插画一起渲染'));
      await choose('custom',{custom:{...original.colors,eye:original.colors.eyeL,definition:original}});
      outputs.push(ok(K.cat.art.id==='inkpaw'&&['L','R'].every(s=>part('Iris.'+s).material.color.getHex()===natural),'原样导出再导入恢复插画及自然眼色'));
      const editedShape={...original,shape:{...original.shape,girth:1.15}};
      await choose('custom',{custom:{definition:editedShape}});
      outputs.push(ok(!K.cat.art.mesh&&K.cat.proportions.girth>1.1&&K.cat.exportCat().cat.shape.girth===1.15,
        '只修改成年猫的体宽会应用可编辑形体，导出的宽度也一致'));
      await choose('custom',{custom:{...original.colors,fur:'#966d89',eye:original.colors.eyeL,definition:original}});
      const tinted=part('Torso').material.map;
      outputs.push(ok(K.cat.art.id==='inkpaw' && tinted!==part('Eye.R').material.map &&
        ['Head Mesh','Tail','Foreleg.L'].every(name=>part(name).material.map===tinted) &&
        diff(reference,isolated())>120,'自定义主毛色应用于头部、前肢、躯干与尾巴'));
      await choose('custom',{custom:{definition:{name:'自选部件',colors:{fur:'#795642',eyeL:'#94ab89'},parts:[{geometry:'sphere',anchor:'head',color:'#81aa90',position:[.2,.3,0],size:[.12,.12,.16]}]}}});
      outputs.push(ok(!K.cat.art.mesh&&K.scene.getObjectByName('sculptedFace').visible,'自定义部件保留可编辑的模型'));
      await choose('inkpaw');cat.options({coat:'deepseekChan'});cat.options({coat:'ragdoll'});await K.cat.art.pending;await new Promise(r=>setTimeout(r,100));
      outputs.push(ok(K.cat.art.id==='ragdoll','快速切换不会被前一张的异步结果覆盖'));
      cat.photo('squint');cat.step(1.25);const shot=nativeFrames.filter(m=>m.saveFile).at(-1)?.saveFile;
      outputs.push(ok(shot&&shot.name.includes('squint')&&shot.base64.length>2000,'拍静态姿态导出 PNG'));
      await choose('deepseekChan');
      function movingTip(mesh){return mesh.localToWorld(mesh.userData.tip.clone());}
      function checkPaddles(){
        const whale=K.cat.art.mesh,arm=whale.getObjectByName('paintedFin1'),flukes=whale.getObjectByName('paintedTail');
        const rest=movingTip(arm);cat.key('KeyA',true);cat.step(.23);
        const fin=movingTip(arm).distanceTo(rest);cat.key('KeyA',false);cat.step(.36);
        const before=movingTip(flukes);cat.key('Space',true);cat.step(.26);cat.key('Space',false);
        const tail=movingTip(flukes).distanceTo(before);
        ok(fin>.04&&tail>.07,'彩绘胸鳍/手和尾部实际响应敲击与空格 '+K.cat.art.id);
        return {fin,tail};
      }
      const {fin,tail}=checkPaddles();
      await choose('inkpaw');
      const fullCat=K.cat.art.mesh;
      ok(fullCat.parent===K.cat.body&&(K.cat.body.children[0].layers.mask&1)===0,'成年墨爪全身隐藏旧身体');
      for(const [key,part] of [['KeyA','ToeContact.L'],['KeyL','ToeContact.R'],['Space','TailContact']]){
        cat.reset();cat.key(key,true);cat.step(.27);
        const v=world(part).project(K.camera),k=K.keyboard.keyTop(K.keyboard.resolve(key),K.V()).project(K.camera);
        const error=Math.hypot((v.x-k.x)*innerWidth/2,(v.y-k.y)*innerHeight/2);
        ok(error<3.5,'实际前爪或尾尖落到键帽中心 '+key+' '+error);
        cat.key(key,false);
      }
      // Sample real painted mesh vertices each tick. Endpoint-only tests miss a pop
      // between poses, a stiff wrist, and a tap released before the arm arrives.
      for(const id of ['inkpaw','ragdoll']){
        await choose(id);
        const solid=id==='inkpaw',mesh=K.cat.art.mesh,limb=part(solid?'Foreleg.L':'paintedFin1'),cap=K.keyboard.resolve('KeyA');
        const vertices=limb.geometry.attributes.position;
        const tip=()=>solid?world('ToeContact.L'):movingTip(limb);
        // Find the widest two sole vertices at the GLB toe, below the wrist.
        let sole;
        if(solid){
          const toe=tip(),low=Array.from({length:vertices.count},(_,i)=>({i,p:vertex(limb,i)}))
            .filter(v=>v.p.y<toe.y+.06).sort((a,b)=>a.p.x-b.p.x);
          ok(low.length>=2,'Missing GLB sole vertices');sole=[low[0].i,low.at(-1).i];
        }
        const toeWidth=()=>solid?vertex(limb,sole[0]).distanceTo(vertex(limb,sole[1])):
          K.V().fromBufferAttribute(vertices,vertices.count-2).distanceTo(K.V().fromBufferAttribute(vertices,vertices.count-4));
        const width=toeWidth(),rest=tip();
        cat.key('KeyA',true);cat.step(1/60);const first=tip();cat.step(.26);
        const extension=rest.distanceTo(tip());
        const firstFraction=first.distanceTo(rest)/extension;
        ok(extension>.3 && firstFraction<.30,id+' 起爪首帧跳变 '+firstFraction);
        ok(Math.abs(toeWidth()-width)<.004,id+' 远端按键拉宽了爪尖');
        const held=tip();cat.key('KeyA',false);cat.step(1/60);
        ok(tip().distanceTo(held)<extension*.29,id+' 放键时爪子跳回');
        cat.step(.95);
        ok(tip().distanceTo(rest)<.015,id+' 松手后前爪未复位');
        cat.key('KeyA',true);cat.key('KeyA',false);
        let closest=Infinity;
        for(let j=0;j<14;j++){
          cat.step(1/60);
          const v=tip().project(K.camera),k=K.keyboard.keyTop(cap,K.V()).project(K.camera);
          closest=Math.min(closest,Math.hypot((v.x-k.x)*innerWidth/2,(v.y-k.y)*innerHeight/2));
        }
        ok(closest<3.5,id+' 极短轻敲没有到达键面 '+closest.toFixed(1));
        cat.reset();cat.step(.5);cat.cursor(-1200,120);cat.step(.75);
        const eyes=PET_ART[id].eyes,indices=eyes.map(([x,y])=>Math.round(y*48)*49+Math.round(x*48));
        const pos=mesh.geometry?.attributes.position;
        const face=()=>solid?world('Ear.R').z-world('Ear.L').z:pos.getZ(indices[0])-pos.getZ(indices[1]);
        const pupil=()=>solid?gaze():mesh.material.uniforms.poseL.value.x;
        const start=[face(),pupil()];
        cat.cursor(1400,120);cat.step(2/60);
        const early=[face(),pupil()];
        cat.step(.65);
        const progress=(i,end)=>Math.abs((early[i]-start[i])/(end-start[i]));
        const neckProgress=progress(0,face()),eyeProgress=progress(1,pupil());
        ok(Number.isFinite(neckProgress)&&eyeProgress>neckProgress+.08,
          id+' 眼睛应先于头部转向 '+JSON.stringify([neckProgress,eyeProgress]));
        outputs.push(id+' 逐帧验证：起爪、极短敲击、收爪、爪尖宽度与眼睛先行');
      }
      if(PET_ART.deepseekChan){
        await choose('deepseekChan');
        ok(K.cat.species==='whalegirl'&&K.cat.art.mesh.parent===K.cat.body,'鲸鱼娘整身锚在躯干');
        const signed=K.cat.exportCat('鲸鱼娘').cat;ok(signed.silhouette==='deepseekChan'&&signed.species==='whalegirl','鲸鱼娘独立导出');
        await choose('custom',{custom:{...signed.colors,definition:signed}});
        ok(K.cat.art.id==='deepseekChan','鲸鱼娘完整导入');
        const originalGirl=K.cat.art.mesh.geometry.attributes.position.array.slice();
        await choose('custom',{custom:{definition:{...signed,shape:{...signed.shape,eyes:1.20,head:1.16}}}});
        ok(K.cat.art.id==='deepseekChan'&&originalGirl.some((v,i)=>Math.abs(v-K.cat.art.mesh.geometry.attributes.position.array[i])>.045),
          '人形导入单改头和眼时仍保持独立人形，实际网格更新');
        outputs.push('鲸鱼娘可导出、导回；全身图层与袖手、尾拍通过');
      }
      await choose('spaniel');const dog=K.cat.art.mesh.geometry.attributes.position.array.slice();cat.test('annoy');cat.step(.28);
      outputs.push(ok(dog.some((v,i)=>Math.abs(v-K.cat.art.mesh.geometry.attributes.position.array[i])>.02),'可卡犬垂耳转动'));
      await choose('inkpaw');
      const sameCat=K.cat.art.mesh,whiskers=['R','L'].map(s=>part('Whiskers.'+s)),withWhiskers=frame();
      cat.options({whiskers:false});const withoutWhiskers=frame();
      ok(K.cat.art.mesh===sameCat && whiskers.every(w=>!w.visible) && withWhiskers!==withoutWhiskers,'关闭胡须只改变猫脸上的须线');
      cat.options({whiskers:true});ok(K.cat.art.mesh===sameCat && whiskers.every(w=>w.visible),'恢复胡须保留同一只猫');
      function sampleHit(mesh,x,y){
        const pos=mesh.geometry.attributes.position,ix=Math.round(x*48),iy=Math.round(y*48);
        // Probe inside a painted triangle, where a user can actually click. A ray
        // exactly through a shared vertex can round outside both adjacent triangles.
        mesh.updateWorldMatrix(true,false);
        const k=iy*49+ix, at=K.V().fromBufferAttribute(pos,k).multiplyScalar(.55)
          .addScaledVector(K.V().fromBufferAttribute(pos,k+1),.21)
          .addScaledVector(K.V().fromBufferAttribute(pos,k+49),.24)
          .applyMatrix4(mesh.matrixWorld).project(K.camera);
        return cat.hitTest((at.x+1)*innerWidth*.5,(1-at.y)*innerHeight*.5);
      }
      for(const [id,bodyPoint] of [['ragdoll',[.47,.5]],['devon',[.48,.56]],['inkpaw',[.46,.50]],['deepseekChan',[.47,.67]]]){
        await choose(id);const m=K.cat.art.mesh,meta=PET_ART[id];
        if(id==='inkpaw'){
          const hit=v=>{v.project(K.camera);return cat.hitTest((1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2);};
          ok(hit(world('Mark.Eyes'))==='pet','头部可摸 '+id);
          ok(hit(world('Chest'))==='drag' && hit(world('ToeContact.L'))==='drag','胸腹、前爪可拖 '+id);
          ok(cat.hitTest(1,1)==='none','透明处穿透 '+id);
          continue;
        }
        ok(sampleHit(m,...meta.eyes[0])==='pet','头部可摸 '+id);
        ok(sampleHit(m,...bodyPoint)==='drag','胸腹可拖 '+id);
        const fin=m.getObjectByName('paintedFin0');
        ok(K.cat.art.hitRegion({object:fin,uv:new THREE.Vector2(.5,.5)})==='drag','独立手和尾可拖 '+id);
        ok(sampleHit(m,0,0)!=='pet'&&cat.hitTest(1,1)==='none','透明处穿透 '+id);
      }
      outputs.push('墨爪、鲸鱼娘头像可摸、身体可拖、透明处穿透；胡须开关可逆');
      return {outputs,gallery,bounds,fin,tail,earMotion};
    });
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    if(process.env.PET_ART_FRAMES){fs.mkdirSync(process.env.PET_ART_FRAMES,{recursive:true});for(const [id,png] of Object.entries(report.gallery))fs.writeFileSync(path.join(process.env.PET_ART_FRAMES,id+'.png'),Buffer.from(png.split(',')[1],'base64'));}
    console.log(report.outputs.join('\n'),{fin:report.fin,tail:report.tail,ear:report.earMotion,smallestTop:Math.min(...Object.values(report.bounds).map(b=>b.top))});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
