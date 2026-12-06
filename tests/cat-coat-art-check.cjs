// Local WebGL pixel tests for the breed paintings and their interaction with the live pose.
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:432,height:442},deviceScaleFactor:1.5});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('file://'+path.resolve(__dirname,'../companion/web/index.html')+'?dev&nopointer');
    const report=await page.evaluate(async record=>{
      const groups=Object.keys(K.catCoatArt.profiles),protectedIds=['inkpaw','spaniel','deepseekChan'];
      const changes={},looks={},pictures={},check=(pass,message)=>{if(!pass)throw Error(message);};
      const {renderer,camera,scene}=K,gl=renderer.getContext(),body=K.cat.dragMeshes[0],u=body.material.uniforms;
      cat.freeze();
      async function choose(coat,extra={}){
        cat.reset();cat.options({coat,hair:'auto',eye:'auto',pattern:'auto',wardrobe:'none',gloves:'auto',privacy:true,festival:false,custom:{},...extra});
        await K.cat.art.pending;cat.state.nextAct=1e6;cat.state.nextBlink=cat.state.nextTwitch=1e6;cat.state.twitch=null;cat.step(.26);
      }
      function pixels(){
        renderer.render(scene,camera);const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data);return data;
      }
      function compare(a,b){
        let changed=0;for(let i=0;i<a.length;i+=4)if(a[i+3]>200&&Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>25)changed++;
        return changed;
      }
      function keep(id,pose){
        if(record){renderer.render(scene,camera);pictures[id+'-'+pose]=renderer.domElement.toDataURL().split(',')[1];}
      }
      check(groups.length===16&&Object.keys(CatProfiles.names).length===19,'品种独立绘制范围');
      
      for(const id of groups){
        await choose(id);check(K.cat.art.id===id&&u.uCoatEnabled.value===1,'真实绘画未启用 '+id);
        const mesh=K.cat.art.mesh,texture=mesh.material.uniforms.art.value,version=texture.version;
        check(mesh.parent===K.cat.body&&(body.layers.mask&1)===0,'仍在拼接头像与身体 '+id);
        const art=pixels();mesh.visible=false;changes[id]=compare(art,pixels());mesh.visible=true;
        
        const part=name=>mesh.getObjectByName(name);
        const contact=(key)=>{
          cat.key(key,true);cat.step(.28);
          const paws=cat.inspect().paws;
          const limb=part(key==='Space'?'paintedTail':paws.L.key===key?'paintedFin0':'paintedFin1');
          const tip=limb.localToWorld(limb.userData.tip.clone()).project(camera);
          const cap=K.keyboard.keyTop(K.keyboard.resolve(key),K.V()).project(camera);
          const miss=Math.hypot((tip.x-cap.x)*innerWidth/2,(tip.y-cap.y)*innerHeight/2);
          check(miss<3.5,id+' '+key+' 爪或尾尖离键帽 '+miss.toFixed(1)+'px');cat.key(key,false);cat.step(.32);
        };
        check(changes[id]>65,'实景没有明显改变 '+id+' '+changes[id]);keep(id,'rest');
        cat.cursor(-300,100);cat.step(.65);
        const pose=mesh.geometry.attributes.position.array.slice();
        cat.cursor(398,100);cat.curiousNow(2);cat.step(.72);
        const roll=K.cat.head.rotation.z,near=K.cat.ears[1].group.rotation.z;
        const moved=mesh.geometry.attributes.position.array;
        check(pose.some((v,i)=>i%3===2&&Math.abs(moved[i]-v)>.025),'转头没有前后层次 '+id);
        keep(id,'watch');cat.pet(true,365);cat.step(.65);keep(id,'pet');
        looks[id]={roll,ear:near,stroke:K.cat.head.rotation.z};
        check(K.cat.art.mesh.material.uniforms.poseL.value.z>.85,'抚摸没有闭眼 '+id);
        cat.pet(false);cat.reset();cat.step(.35);
        contact('KeyA');contact('KeyL');contact('Space');
        cat.key('KeyA',true);cat.step(.28);keep(id,'reach');cat.key('KeyA',false);
        cat.key('Space',true);cat.step(.26);keep(id,'space');cat.key('Space',false);
        check(texture.version===version,'动作期间重刷了毛色贴图 '+id);
      }
      check(Math.abs(looks.grey.roll-looks.siamese.roll)>.085,'好奇时蓝灰猫与暹罗侧倾接近');
      check(Math.abs(looks.grey.ear-looks.devon.ear)>.15,'德文的耳朵没有独立反应 '+JSON.stringify([looks.grey,looks.devon]));
      for(const id of protectedIds){await choose(id);check(K.cat.art.id===id&&!K.cat.coat.brush&&!u.uCoatEnabled.value,'其它角色意外用了猫皮 '+id);}
      await choose('ragdoll');const saved=K.cat.exportCat().cat;
      await choose('custom',{custom:{definition:saved}});check(K.cat.art.id==='ragdoll'&&u.uCoatEnabled.value,'原版导入丢失胸毛');
      await choose('custom',{custom:{definition:{...saved,colors:{...saved.colors,fur:'#855668'}}}});check(!u.uCoatEnabled.value,'自定主色被预设遮住');
      await choose('orange',{pattern:'plain'});check(!u.uCoatEnabled.value,'关闭虎斑时仍有橘猫虎纹');
      await choose('grey');const natural=pixels();cat.options({gloves:'pink'});const pink=pixels();cat.options({gloves:'auto'});
      check(compare(natural,pink)>70&&compare(natural,pixels())===0,'手套切换/还原失败');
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
