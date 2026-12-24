// Local WebGL pixel tests for the breed paintings and their interaction with the live pose.
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:432,height:442},deviceScaleFactor:1.5});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    const report=await page.evaluate(async record=>{
      const groups=Object.keys(K.catCoatArt.profiles),protectedIds=['inkpaw','spaniel','deepseekChan'];
      const changes={},looks={},pictures={},check=(pass,message)=>{if(!pass)throw Error(message);};
      const {renderer,camera,scene}=K,gl=renderer.getContext();
      cat.freeze();
      // Only the explicit pixel samples need a GPU draw.
      const draw=renderer.render.bind(renderer);
      renderer.render=(world,view)=>world===scene?scene.updateMatrixWorld(true):draw(world,view);
      async function choose(coat,extra={}){
        cat.reset();cat.options({coat,eye:'auto',wardrobe:'none',privacy:true,festival:false,custom:{},...extra});
        await K.cat.art.pending;cat.state.nextAct=1e6;cat.state.nextBlink=cat.state.nextTwitch=1e6;cat.state.twitch=null;cat.step(.26);
      }
      function pixels(){
        draw(scene,camera);const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);return data;
      }
      function compare(a,b){
        let changed=0;for(let i=0;i<a.length;i+=4)if(a[i+3]>200&&Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>25)changed++;
        return changed;
      }
      function keep(id,pose){
        if(record){draw(scene,camera);pictures[id+'-'+pose]=renderer.domElement.toDataURL().split(',')[1];}
      }
      check(groups.length===16&&Object.keys(CatProfiles.names).length===19,'品种独立绘制范围');
      
      for(const id of groups){
        await choose(id);check(K.cat.art.id===id&&K.cat.coat.brush===K.catCoatArt.profiles[id],'真实绘画未启用 '+id);
        const mesh=K.cat.art.mesh,texture=mesh.getObjectByName('Torso').material.map,version=texture.version;
        check(mesh.parent===K.cat.body && !K.cat.body.children.some(n=>n.material?.defines?.BODY),'仍在拼接头像与身体 '+id);
        const art=pixels();mesh.visible=false;changes[id]=compare(art,pixels());mesh.visible=true;
        
        const part=name=>mesh.getObjectByName(name);
        const contact=(key)=>{
          cat.key(key,true);cat.step(.28);
          const paws=cat.inspect().paws;
          // Input sides are screen-relative. Rig names follow the cat's anatomy.
          const marker=part(key==='Space'?'TailContact':paws.L.key===key?'ToeContact.R':'ToeContact.L');
          const tip=marker.getWorldPosition(K.V()),switchKey=K.keyboard.resolve(key);
          const cap=K.keyboard.keyTop(switchKey,K.V());
          if(key==='Space'){
            // The tail can press off-centre. Measure against the cap surface.
            const half=.0525*switchKey.w;
            cap.x+=K.clamp(tip.x-cap.x,-half,half);
          }
          tip.project(camera);cap.project(camera);
          const miss=Math.hypot((tip.x-cap.x)*innerWidth/2,(tip.y-cap.y)*innerHeight/2);
          check(miss<3.5,id+' '+key+' 爪或尾尖离键帽 '+miss.toFixed(1)+'px');cat.key(key,false);cat.step(.32);
        };
        check(changes[id]>65,'实景没有明显改变 '+id+' '+changes[id]);keep(id,'rest');
        cat.cursor(-300,100);cat.step(.65);
        const joint=name=>part(name).getWorldPosition(K.V());
        const markers=['Mark.Eyes','Ear.L','Ear.R'],pose=markers.map(joint);
        cat.cursor(398,100);cat.curiousNow(2);cat.step(.72);
        const roll=new THREE.Euler().setFromQuaternion(part('Mount.Head').getWorldQuaternion(new THREE.Quaternion()),'YXZ').z;
        const near=part('Ear.L').quaternion.clone();
        check(markers.some((name,i)=>Math.abs(pose[i].z-joint(name).z)>.025),'转头没有前后层次 '+id);
        keep(id,'watch');cat.pet(true,365);cat.step(.65);keep(id,'pet');
        looks[id]={roll,ear:near.toArray(),stroke:K.cat.head.rotation.z};
        const eye=part('Eye.L');
        check(eye.morphTargetInfluences[eye.morphTargetDictionary.Blink]>.85,'抚摸没有闭眼 '+id);
        cat.pet(false);cat.reset();cat.step(.35);
        contact('KeyA');contact('KeyL');contact('Space');
        cat.key('KeyA',true);cat.step(.28);keep(id,'reach');cat.key('KeyA',false);
        cat.key('Space',true);cat.step(.26);keep(id,'space');cat.key('Space',false);
        check(texture.version===version,'动作期间重刷了毛色贴图 '+id);

        // A key leaves a slowly decaying weight transfer. Once it has
        // settled the breed's stance must return, even after a long session.
        cat.releaseInputs();cat.reset();cat.step(.8);
        cat.key('KeyF',true);cat.step(.23);cat.key('KeyF',false);
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=Infinity;
        const {rate,lean,curl}=K.catCoatArt.profiles[id];
        cat.step(.7/rate);
        const center=joint('Chest').x;
        cat.step(2.65/rate);
        const tail=part('Tail'),coil=tail.morphTargetInfluences[tail.morphTargetDictionary.Coil];
        check(Math.abs(joint('Chest').x-center-lean)<.006,id+' 松开按键后没有恢复坐姿');
        check(Math.abs(coil-(1-curl[3]))<.002,id+' 松开按键后尾巴没有收回');
      }
      check(Math.abs(looks.grey.roll-looks.siamese.roll)>.085,'好奇时蓝灰猫与暹罗侧倾接近');
      check(new THREE.Quaternion().fromArray(looks.grey.ear).angleTo(new THREE.Quaternion().fromArray(looks.devon.ear))>.15,'德文的耳朵没有独立反应 '+JSON.stringify([looks.grey,looks.devon]));
      for(const id of protectedIds){await choose(id);check(K.cat.art.id===id&&!K.cat.coat.brush,'其它角色意外用了猫皮 '+id);}
      await choose('ragdoll');const saved=K.cat.currentDefinition();
      await choose('custom',{custom:{definition:saved}});check(K.cat.art.id==='ragdoll'&&K.cat.coat.brush===K.catCoatArt.profiles.ragdoll,'原版导入丢失胸毛');
      await choose('custom',{custom:{definition:{...saved,colors:{...saved.colors,fur:'#855668'}}}});check(K.cat.art.id==='ragdoll' && K.cat.art.mesh?.name==='InkPawFullFigure' &&
        K.cat.art.mesh.getObjectByName('Torso').material.map.image instanceof HTMLCanvasElement,'自定主色被预设遮住');
      await choose('orange');
      const orange=K.cat.currentDefinition();
      check(orange.marks.stripes,'橘猫缺少原生虎斑');
      orange.marks.stripes=false;
      await choose('custom',{custom:{definition:orange}});
      check(K.cat.art.id==='orange' && K.cat.art.mesh.getObjectByName('Torso').material.map.image instanceof HTMLCanvasElement &&
        !K.cat.currentDefinition().marks.stripes,'自定义角色未保留自己的条纹设置');
      await choose('orange');
      check(K.cat.currentDefinition().marks.stripes,'自定义花纹污染了预设');
      return {changes,looks,pictures};
    },Boolean(process.env.CAT_ACTION_FRAMES));
    assert.deepEqual(errors,[]);
    if(process.env.CAT_ACTION_FRAMES){
      fs.mkdirSync(process.env.CAT_ACTION_FRAMES,{recursive:true});
      for(const [id,data] of Object.entries(report.pictures))fs.writeFileSync(path.join(process.env.CAT_ACTION_FRAMES,id+'.png'),Buffer.from(data,'base64'));
    }
    console.log('16 款实际像素差',report.changes,'蓝灰/暹罗/德文观察和摸头',Object.fromEntries(['grey','siamese','devon'].map(k=>[k,report.looks[k]])));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
