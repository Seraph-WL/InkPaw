// Exercise the visible selectors, native bridge payloads and portable files across all UI languages.
const {chromium}=require('./chromium-file-scene.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const project=path.resolve(__dirname,'..'),web=path.join(project,'companion/web');
const read=f=>fs.readFileSync(path.join(project,f),'utf8');
const languages=['zh','en','ja'];
const expected={
  inkpaw:['墨爪','InkPaw','墨爪'],ragdoll:['布偶猫','Ragdoll','ラグドール'],
  spaniel:['英国可卡犬','English Cocker Spaniel','イングリッシュ・コッカー・スパニエル'],
  deepseekChan:['蓝色大肥鱼','DeepSeek-chan','DeepSeekちゃん'],
  linuBrown:['狸奴','狸奴','狸奴'],linuGold:['狸奴 2','狸奴 2','狸奴 2'],
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1000,height:770}});
    await ctx.addInitScript(()=>{const postMessage=m=>{
      if(m.exportCatName!==undefined)window.requestName=m.exportCatName;
      if(m.catFile)window.single=m.catFile;
      if(m.saveFile)(window.photos??=[]).push(m.saveFile.name);
    };window.webkit={messageHandlers:{cat:{postMessage},settings:{postMessage}}};});
    const scene=await ctx.newPage(),settings=await ctx.newPage(),errors=[];
    for(const p of [scene,settings])p.on('pageerror',e=>errors.push(e.message));
    await scene.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await settings.goto(pathToFileURL(path.join(web,'settings.html')).href);
    await scene.evaluate(()=>{cat.freeze();cat.memory({v:1,days:{},lastSeen:Date.now()});});
    const all=await settings.evaluate(()=>CatProfiles.names);
    assert.equal(Object.keys(all).length,19);
    assert(!Object.hasOwn(all,'bluewhale'));
    const rollback=await settings.evaluate(()=>{
      const retired={coat:'bluewhale',coat2:'bluewhale',scale:1.25};
      initCare({...retired,tune:{}});
      const startup=[care.coat,care.coat2];
      const restored=decodeProfile({type:'inkpaw-profile',version:1,settings:retired});
      return {startup,restored,main:document.querySelectorAll('[data-coat=bluewhale]').length,
        second:document.querySelectorAll('[data-field=coat2] option[value=bluewhale]').length};
    });
    assert.deepEqual(rollback,{startup:['inkpaw','orange'],restored:{coat:'inkpaw',coat2:'orange',scale:1.25},main:0,second:0});
    const nativeMac=read('companion/mac/AppMenu.swift'),nativeWin=read('companion/win/src/main.rs');
    for(const [id,name] of Object.entries(all)){
      assert.match(nativeMac,new RegExp('\\("'+name+'",\\s*"'+id+'"\\)'));
      assert.match(nativeWin,new RegExp('\\("'+name+'",\\s*json!\\("'+id+'"\\)\\)'));
    }
    const openAlbum=async()=>{
      await settings.locator('[data-tab="相册"]').click();
      const legacy=settings.locator('details:has(#export-cat):not([open]) > summary');
      if(await legacy.isVisible())await legacy.click();
    };
    for(const [i,lang] of languages.entries()){
      await settings.evaluate(language=>{initCare({language,coat:'inkpaw',coat2:'ragdoll',catCount:2,tune:{}});inkPreview.setOpen(false);},lang);
      for(const [id,labels] of Object.entries(expected)){
        await settings.locator('[data-tab="猫咪"]').click();
        const pet=settings.locator('[data-coat="'+id+'"]');
        assert.equal(await pet.locator('strong').innerText(),labels[i]);await pet.click();
        assert.equal(await settings.locator('#active-name').innerText(),labels[i]);
        assert.equal(await settings.locator('[data-field=coat2] option[value="'+id+'"]').innerText(),labels[i]);
        await openAlbum();await settings.locator('#export-cat').click();
        const name=await settings.evaluate(()=>requestName);assert.equal(name,labels[i]);
        const exported=await scene.evaluate(({id,name,lang})=>{cat.options({coat:id,language:lang});cat.exportCat(name);return single.cat;},{id,name,lang});
        assert.equal(exported.name,labels[i]);
        if(id==='deepseekChan'){
            const original=JSON.parse(read('companion/web/pet-templates/whalegirl.keycat.json')).cat;
            assert.deepEqual({...exported,name:original.name},original);
          assert.equal(exported.silhouette,id);assert.equal(exported.species,'whalegirl');
        }
      }
      for(const [species,id] of [['cat',null],['dog','spaniel'],['whalegirl','deepseekChan']]){
        const name=await settings.evaluate(sp=>PetGuide.template(sp).cat.name,species);
        assert.equal(name,id?expected[id][i]:['棕色虎斑猫','Brown tabby','ブラウンタビー'][i]);
        const rootTemplate=JSON.parse(read('companion/web/pet-templates/'+species+'.keycat.json'));
        if(i===0)assert.equal(rootTemplate.cat.name,name);
        const prompt=await settings.evaluate(sp=>PetGuide.prompt(sp),species);
        assert(prompt.includes(name));assert(prompt.includes(['原名','existing pet name','名前があれば'][i]));
      }
    }
    await settings.locator('[data-tab="猫咪"]').click();
    for(const width of [1000,420,375]){
      await settings.setViewportSize({width,height:760});
      const card=settings.locator('[data-coat=deepseekChan]');
      await card.scrollIntoViewIfNeeded();
      await card.locator('img').evaluate(img=>img.decode());
      const layout=await card.evaluate(button=>{
        const img=button.querySelector('img'),source=img.getBoundingClientRect(),frame=button.getBoundingClientRect();
        return img.naturalWidth>0 && img.getAttribute('src')==='portraits/deepseekChan.png' && getComputedStyle(img).objectFit==='contain'&&source.height>=75
          && source.x>=frame.x && source.y>=frame.y && source.right<=frame.right && source.bottom<=frame.bottom;
      });
      assert(layout,'full-body portrait fits the card at '+width);
    }
    await settings.setViewportSize({width:1000,height:770});await openAlbum();
    await scene.evaluate(()=>cat.options({coat:'deepseekChan',language:'ja'}));
    await scene.waitForFunction(()=>!K.cat.art?.pending);
    await scene.evaluate(()=>{cat.photo('sitting');cat.step(1.1);});
    await scene.waitForFunction(()=>window.photos?.some(n=>n.startsWith('DeepSeekちゃん-')&&n.endsWith('.png')));
    const girl=JSON.parse(read('companion/web/pet-templates/whalegirl.keycat.json'));girl.cat.name='小蓝';
    girl.cat.colors.inner='#b7b2eb';
    girl.cat.parts.push({anchor:'tail',geometry:'sphere',color:'#deae48',position:[.08,.01,0],size:[.09,.09,.09],rotation:[0,0,0]});
    await settings.locator('#profileFile').setInputFiles({name:'小蓝.keycat.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(girl))});
    await settings.waitForFunction(()=>care.custom?.definition?.name==='小蓝');
    const restore=await scene.evaluate(async custom=>{
      cat.options({coat:'custom',custom});await K.cat.art.pending;cat.exportCat('小蓝');
      return {art:K.cat.art.id,species:single.cat.species,silhouette:single.cat.silhouette,name:single.cat.name,parts:single.cat.parts};
    },await settings.evaluate(()=>care.custom));
    assert.deepEqual(restore,{art:'deepseekChan',species:'whalegirl',silhouette:'deepseekChan',name:'小蓝',parts:girl.cat.parts});
    await settings.locator('[data-tab="猫咪"]').click();
    const speciesSelect=settings.locator('#pet-species');
    await speciesSelect.selectOption('dog');
    assert.deepEqual(await settings.evaluate(()=>[care.custom.definition.name,care.custom.definition.species,care.custom.definition.silhouette||null]),['小蓝','dog',null]);
    await speciesSelect.selectOption('whalegirl');
    assert.deepEqual(await settings.evaluate(()=>[care.custom.definition.name,care.custom.definition.species,care.custom.definition.silhouette]),['小蓝','whalegirl','deepseekChan']);
    await openAlbum();
    for(const customName of ['照片里的布偶','蓝鲸团子','英国可卡犬','小雨/晴']){
      const data={type:'keycat-cat',version:1,cat:{name:customName,colors:{fur:'#694d3b'},species:'cat'}};
      await settings.locator('#profileFile').setInputFiles({name:'pet.keycat.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
      await settings.waitForFunction(name=>care.custom?.definition?.name===name,customName);
      assert.equal(await settings.locator('#active-name').textContent(),customName);
      await settings.locator('#export-cat').click();assert.equal(await settings.evaluate(()=>requestName),customName);
      const check=await scene.evaluate(({custom,name})=>{cat.options({coat:'custom',custom});cat.exportCat(name);return [single.cat.name,K.cat.displayName('en')];},
        {custom:await settings.evaluate(()=>care.custom),name:customName});
      assert.deepEqual(check,[customName,customName]);
    }
    await scene.setViewportSize({width:210,height:218});
    await scene.waitForFunction(()=>!K.cat.art?.pending);
    await scene.evaluate(()=>{cat.record(.22);cat.step(.6);});
    await scene.waitForFunction(()=>window.photos?.some(n=>n.startsWith('小雨-晴-')&&n.endsWith('.gif')));
    const snapshot=await settings.evaluate(()=>decodeProfile({type:'inkpaw-profile',version:1,settings:{coat:care.coat,custom:care.custom,catShelf:care.catShelf}}));
    assert.deepEqual(snapshot.catShelf.map(n=>n.name),['小蓝','照片里的布偶','蓝鲸团子','英国可卡犬','小雨/晴']);
    const fallback=await settings.evaluate(()=>['cat','dog','whale'].map(species=>CatProfiles.clean({species,colors:{fur:'#abcdef'}}).name));
    assert.deepEqual(fallback,['猫','狗','鲸']);
    const models=await settings.evaluate(()=>[
      {species:'whalegirl'},{silhouette:'deepseekChan'},{species:'whale',silhouette:'bluewhale'},{},
    ].map(input=>CatProfiles.clean({...input,colors:{fur:'#548dcc'}})));
    assert.deepEqual(models.map(m=>[m.name,m.species||'cat',m.silhouette||null]),[
      ['蓝色大肥鱼','whalegirl','deepseekChan'],['蓝色大肥鱼','whalegirl','deepseekChan'],['鲸','whale',null],['猫','cat',null]
    ]);
    assert.deepEqual(errors,[]);console.log('十九种菜单标注与双端选项、三语选猫/副猫/导出、静态和可复制模板、日文照片名、自命名动图文件名、四个原名与旧备份往返通过。');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
