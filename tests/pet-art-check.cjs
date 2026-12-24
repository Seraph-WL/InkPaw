// Render every installed character through the live scene and the opaque-origin local-file loader.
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
      ok(names.length===19,'十九款预设');
      const draw=K.renderer.render.bind(K.renderer);
      // Skip redundant draws when advancing the clock. Restore the renderer
      // for the silhouette's nested depth passes on every pixel comparison.
      const hidden=()=>K.scene.updateMatrixWorld(true);
      function render(camera){
        K.renderer.render=draw;
        try{draw(K.scene,camera);}finally{K.renderer.render=hidden;}
      }
      K.renderer.render=hidden;
      async function choose(coat,options={}){
        cat.reset();cat.options({coat,persist:true,wardrobe:'none',festival:false,eye:'auto',privacy:true,custom:{},...options});
        await K.cat.art.pending;cat.state.nextBlink=100000;cat.step(.18);
      }
      function frame(){
        render(K.camera);return K.renderer.domElement.toDataURL('image/png');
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
        camera.position.copy(at);camera.position.z+=5;camera.lookAt(at);render(camera);
        const canvas=K.renderer.domElement,copy=document.createElement('canvas');copy.width=256;copy.height=256;
        const g=copy.getContext('2d',{willReadFrequently:true});g.drawImage(canvas,0,0,256,256);
        return g.getImageData(0,0,256,256).data;
      }
      const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>25)n++;return n;};
      for(const id of names){
        await choose(id);ok(K.cat.art.id===id,'插画加载 '+id);
        const mesh=K.cat.art.mesh;
        ok(mesh.visible && mesh.name==='InkPawFullFigure' && mesh.parent===K.cat.body &&
          K.cat.body.children.filter(c=>c.name===mesh.name).length===1,'无双层脸 '+id);
        const blue=id==='deepseekChan';
        ok(!!part(blue?'BlueRig':'InkPawRig') && part(blue?'Face':'Head Mesh').isSkinnedMesh &&
          part(blue?'Fluke Mesh':'Tail').isSkinnedMesh && part('Mark.Mouth'),'骨骼或五官缺失 '+id);
        ok(!!part('EarFold.L')===(id==='spaniel') && !!part('Crest')===blue,'物种错配 '+id);
        const box=K.cat.art.screenBounds();bounds[id]=box;
        ok(box.left>1&&box.right<innerWidth-1&&box.top>1&&box.bottom<innerHeight-1,'画面裁切 '+id+' '+JSON.stringify(box));
        const iris=side=>part('Iris.'+side).material;
        ok(iris('L').color.equals(iris('R').color) && (id==='inkpaw'?iris('R').color.getHex()===0xbfac49 :
          blue?!!iris('R').map:iris('R').color.getHex()!==0xffffff),'默认保留原画眼色 '+id);
        gallery[id]=frame();
      }
      outputs.push(names.length+' 款宠物均在真实窗口内，自然眼色与单一脸层通过');
      await choose('inkpaw');
      const original=K.cat.currentDefinition('墨爪');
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
      const customRig=K.cat.art.mesh;
      const editedShape={...original,shape:{...original.shape,girth:1.15}};
      await choose('custom',{custom:{definition:editedShape}});
      outputs.push(ok(K.cat.art.mesh===customRig && morph('Torso','Girth')>.8 && morph('Haunch.R','Girth')>.8 && K.cat.proportions.girth>1.1&&K.cat.currentDefinition().shape.girth===1.15,
        '只修改成年猫的体宽会应用可编辑形体，导出的宽度也一致'));
      await choose('custom',{custom:{...original.colors,fur:'#966d89',eye:original.colors.eyeL,definition:original}});
      ok(morph('Torso','Girth')===0,'恢复原体型时清除调宽权重');
      const tinted=part('Torso').material.map;
      outputs.push(ok(K.cat.art.id==='inkpaw' && tinted!==part('Eye.R').material.map &&
        ['Head Mesh','Tail','Foreleg.L'].every(name=>part(name).material.map===tinted) &&
        diff(reference,isolated())>120,'自定义主毛色应用于头部、前肢、躯干与尾巴'));
      await choose('custom',{custom:{definition:{name:'自选部件',colors:{fur:'#795642',eyeL:'#94ab89'},parts:[{geometry:'sphere',anchor:'head',color:'#81aa90',position:[.2,.3,0],size:[.12,.12,.16]}]}}});
      const accessory=K.cat.art.attachmentAnchors.head.children[0];
      outputs.push(ok(K.cat.art.mesh===customRig && accessory?.material.color.getHex()===0x81aa90 &&
        accessory.parent.parent===part('Head'),'自定义部件跟随 Blender 头骨'));
      await choose('inkpaw');cat.options({coat:'deepseekChan'});cat.options({coat:'ragdoll'});await K.cat.art.pending;await new Promise(r=>setTimeout(r,100));
      outputs.push(ok(K.cat.art.id==='ragdoll','快速切换不会被前一张的异步结果覆盖'));
      cat.photo('squint');cat.step(1.25);const shot=nativeFrames.filter(m=>m.saveFile).at(-1)?.saveFile;
      outputs.push(ok(shot&&shot.name.includes('squint')&&shot.base64.length>2000,'拍静态姿态导出 PNG'));
      await choose('deepseekChan');
      function checkPaddles(){
        const rest=world('ToeContact.L');cat.key('KeyA',true);cat.step(.23);
        const fin=world('ToeContact.L').distanceTo(rest);cat.key('KeyA',false);cat.step(.36);
        const before=world('TailContact');cat.key('Space',true);cat.step(.26);cat.key('Space',false);
        const tail=world('TailContact').distanceTo(before);
        ok(fin>.04&&tail>.07,'袖手和鲸尾实际响应敲击与空格 '+K.cat.art.id);
        return {fin,tail};
      }
      const {fin,tail}=checkPaddles();
      await choose('inkpaw');
      const fullCat=K.cat.art.mesh;
      ok(fullCat.parent===K.cat.body && K.cat.art.hitMeshes.every(m=>m.isSkinnedMesh) &&
        K.cat.art.hitMeshes.includes(part('Torso')),'成年墨爪只挂载一套全身模型');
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
        const limb=part('Foreleg.L'),cap=K.keyboard.resolve('KeyA');
        const vertices=limb.geometry.attributes.position;
        const tip=()=>world('ToeContact.L');
        // Find the widest two sole vertices at the GLB toe, below the wrist.
        let sole;
        {
          const toe=tip(),low=Array.from({length:vertices.count},(_,i)=>({i,p:vertex(limb,i)}))
            .filter(v=>v.p.y<toe.y+.06).sort((a,b)=>a.p.x-b.p.x);
          ok(low.length>=2,'Missing GLB sole vertices');sole=[low[0].i,low.at(-1).i];
        }
        const toeWidth=()=>vertex(limb,sole[0]).distanceTo(vertex(limb,sole[1]));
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
        const face=()=>world('Ear.R').z-world('Ear.L').z;
        const pupil=gaze;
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
      {
        await choose('deepseekChan');
        ok(K.cat.species==='whalegirl'&&K.cat.art.mesh.parent===K.cat.body,'鲸鱼娘整身锚在躯干');
        const signed=K.cat.currentDefinition('鲸鱼娘');ok(signed.silhouette==='deepseekChan'&&signed.species==='whalegirl','鲸鱼娘形象数据');
        await choose('custom',{custom:{...signed.colors,definition:signed}});
        ok(K.cat.art.id==='deepseekChan','鲸鱼娘完整导入');
        const originalGirl=K.cat.art.mesh,scale=part('Head').scale.x;
        await choose('custom',{custom:{definition:{...signed,shape:{...signed.shape,eyes:1.20,head:1.16}}}});
        ok(K.cat.art.id==='deepseekChan'&&K.cat.art.mesh===originalGirl &&
          part('Head').scale.x>scale*1.10&&morph('Eye.L','Size')>.8,
          '调整头和眼后保持独立人形并更新实际几何');
        outputs.push('蓝色大肥鱼导出、导回、袖手和尾拍通过');
      }
      await choose('spaniel');
      const earTip=()=>part('Head').worldToLocal(world('EarTip.L'));
      const dog=earTip();cat.test('annoy');
      // The heavy ear tips trail the head through the first thump.
      const swing=Array.from({length:36},()=>{cat.step(1/30);return dog.distanceTo(earTip());});
      outputs.push(ok(Math.max(...swing)>.02,'可卡犬垂耳转动'));
      await choose('inkpaw');
      const sameCat=K.cat.art.mesh,whiskers=['R','L'].map(s=>part('Whiskers.'+s));
      ok(whiskers.every(w=>w.visible),'两侧胡须随墨爪显示');
      cat.options({eye:'blue'});await K.cat.art.pending;
      ok(K.cat.art.mesh===sameCat && whiskers.every(w=>w.visible),'换眼睛颜色时保留胡须和同一只猫');
      const hit=v=>{v.project(K.camera);return cat.hitTest((1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2);};
      for(const id of names){
        await choose(id);
        ok(hit(world('Mark.Eyes'))==='pet','头部可摸 '+id);
        // The coloured ring is a separate skinned surface in front of the eye.
        // Crossing its edge must not change a head stroke into a window drag.
        for(const side of ['R','L']){
          const iris=part('Iris.'+side);
          ok(iris?.visible && K.cat.art.hitRegion({object:iris})==='pet','虹膜可摸 '+id+' '+side);
          ok(hit(vertex(iris,0))==='pet','眼部触点 '+id+' '+side);
        }
        // The long muzzle projects over the upper chest on the spaniel.
        // The whale's fingertip target lies just beyond its curled fingers.
        const handle=id==='deepseekChan'?'Hand.L':'ToeContact.L';
        ok(hit(world('Spine'))==='drag' && hit(world(handle))==='drag','胸腹、手或前爪可拖 '+id);
        ok(K.cat.art.hitRegion({object:part('Tail')})==='drag','尾部拖动 '+id);
        ok(cat.hitTest(1,1)==='none','透明处穿透 '+id);
      }
      outputs.push('十九只角色头部和双眼可摸、身体可拖、透明处穿透，胡须开关可逆');
      return {outputs,gallery,bounds,fin,tail,earMotion};
    });
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    if(process.env.PET_ART_FRAMES){fs.mkdirSync(process.env.PET_ART_FRAMES,{recursive:true});for(const [id,png] of Object.entries(report.gallery))fs.writeFileSync(path.join(process.env.PET_ART_FRAMES,id+'.png'),Buffer.from(png.split(',')[1],'base64'));}
    console.log(report.outputs.join('\n'),{fin:report.fin,tail:report.tail,ear:report.earMotion,smallestTop:Math.min(...Object.values(report.bounds).map(b=>b.top))});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
