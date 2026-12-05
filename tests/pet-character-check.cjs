// Real scene/profile/wardrobe regression. Uses the same Playwright and Chrome setup as scene-check.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'../companion/web'),pageURL=name=>'file://'+path.join(web,name);
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const ctx=await b.newContext({viewport:{width:720,height:720}}),errors=[];
    await ctx.addInitScript(()=>{window.received=[];const postMessage=m=>received.push(structuredClone(m));window.webkit={messageHandlers:{cat:{postMessage},settings:{postMessage}}};});
    const scene=await ctx.newPage(),settings=await ctx.newPage();
    for(const p of [scene,settings])p.on('pageerror',e=>errors.push(e.message));
    await scene.goto(pageURL('index.html')+'?dev&nopointer');await settings.goto(pageURL('settings.html'));
    const data=await scene.evaluate(()=>{
      cat.freeze();cat.memory({v:1,days:{[K.life.dayKey()]:{keys:3000}}});
      const defs={},renders={};
      function pixels(){K.renderer.render(K.scene,K.camera);return K.renderer.domElement.toDataURL();}
      for(const id of ['linuBrown','linuGold','ragdoll','spaniel','deepseekChan']){
        cat.options({coat:id,eye:'auto',pattern:'auto',hair:'auto',wardrobe:'none'});cat.step(.1);
        defs[id]=K.cat.exportCat('样板').cat;renders[id]=pixels();
      }
      const legacy={name:'旧收藏',species:'whale',silhouette:'bluewhale',colors:{fur:'#5398de'}};
      cat.options({coat:'custom',custom:{definition:legacy}});cat.step(.1);
      const fin=K.scene.getObjectByName('whaleFinLeft');
      const finBefore=fin.position.clone(),tailBefore=K.cat.tailTip(K.V());
      cat.key('KeyA',true);cat.step(.21);cat.key('KeyA',false);
      const finTravel=fin.position.distanceTo(finBefore);
      cat.key('Space',true);cat.step(.24);const tailTravel=K.cat.tailTip(K.V()).distanceTo(tailBefore);cat.key('Space',false);
      cat.pet(true,130);cat.step(.4);const blink=K.cat.eyes.every(e=>e.arc.visible&&!e.iris.visible);cat.pet(false);
      cat.options({coat:'spaniel'});cat.step(.2);const dogEar=K.scene.getObjectByName('dogEarLeft');
      const earQuaternion=dogEar.parent.quaternion.clone();cat.test('curious');cat.step(.45);
      const dogWakes=K.cat.petMeshes.length>1&&dogEar.visible&&earQuaternion.angleTo(dogEar.parent.quaternion)>.005;
      cat.options({coat:'custom',custom:{definition:legacy},eye:'odd'});const odd=K.cat.exportCat('鲸').cat.colors;
      cat.options({coat:'ragdoll',eye:'auto'});cat.step(.2);const before=pixels();
      const outfits={};for(const id of ['top','office','topOffice','sakura','plaid']){
        cat.wardrobe('buy:'+id);cat.options({wardrobe:id});outfits[id]={kind:K.cat.outfit.kind,image:pixels()};
      }
      return {defs,presets:CatProfiles.presets,unique:new Set(Object.values(renders)).size,
        finTravel,tailTravel,blink,dogWakes,odd,outfits:Object.entries(outfits).every(([k,v])=>v.kind===k&&v.image!==before),
        uniqueOutfits:new Set(Object.values(outfits).map(o=>o.image)).size};
    });
    assert.deepEqual(data.defs.linuBrown,data.presets.linuBrown);assert.deepEqual(data.defs.linuGold,data.presets.linuGold);
    assert.equal(Object.keys(data.defs.linuGold.colors).length,13);assert.equal(Object.keys(data.defs.linuGold.marks).length,15);
    assert.equal(data.defs.linuGold.shape.girth,.94);assert.equal(data.defs.linuGold.colors.eyeL,'#e3b920');
    assert.equal(data.defs.ragdoll.inkpawPattern,'ragdollV');assert.equal(data.defs.ragdoll.colors.eyeL,'#8a9eae');
    assert.equal(data.unique,5);assert.equal(data.uniqueOutfits,5);assert(data.outfits);
    assert(data.finTravel>.015&&data.tailTravel>.17&&data.blink&&data.dogWakes,JSON.stringify({fin:data.finTravel,tail:data.tailTravel,blink:data.blink,dog:data.dogWakes}));
    assert.equal(data.odd.eyeL,'#6eb2e6');assert.equal(data.odd.eyeR,'#dcb64a');
    await settings.evaluate(()=>initCare({coat:'inkpaw',eye:'odd',hair:'short',gloves:'pink',pattern:'solid',catCount:1,scale:1,opacity:1,tune:{}}));
    for(const species of ['cat','dog','whalegirl']){
      const template=JSON.parse(fs.readFileSync(path.join(web,'pet-templates',species+'.keycat.json')));
      template.cat.colors.eyeL='#6198bd';template.cat.colors.eyeR='#cf9a48';
      const upload={name:species+'.keycat.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(template))};
      await settings.locator('#profileFile').setInputFiles(upload);
      await settings.waitForFunction(sp=>care.coat==='custom'&&care.custom?.definition?.species===sp,species);
      const prefs=await settings.evaluate(()=>({coat:care.coat,custom:care.custom,eye:care.eye,hair:care.hair,gloves:care.gloves,pattern:care.pattern}));
      assert.equal(prefs.eye,'auto');assert.equal(prefs.gloves,'auto');
      const result=await scene.evaluate(({prefs,name})=>{cat.options({...prefs,wardrobe:'none'});cat.step(.05);return K.cat.exportCat(name);},{prefs,name:template.cat.name});
      for(const k of ['eyeL','eyeR','fur','rim'])assert.equal(result.cat.colors[k],template.cat.colors[k]);
      assert.deepEqual(result.cat.parts,template.cat.parts);assert.equal(result.cat.species||'cat',species);
    }
    assert.equal(await settings.evaluate(()=>care.catShelf.length),3);
    const bad=await settings.evaluate(()=>{try{CatProfiles.clean({species:'dog',colors:{fur:'#777777'},parts:[{geometry:'script'}]});return false;}catch{return true;}});
    assert(bad);assert.deepEqual(errors,[]);
    console.log('两款狸奴和布偶预设、角色动作、五种配饰、猫犬和蓝色大肥鱼模板的导入导出，以及异瞳检查通过。');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
