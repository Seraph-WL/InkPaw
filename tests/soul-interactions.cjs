// Fixed civil time and a disposable seven-day journal. Render actual desk
// props, playback poses and both postcard tabs rather than image fixtures.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const out=process.env.SOUL_SHOTS, url=file=>pathToFileURL(path.join(web,file)).href;
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const save=(name,pixels)=>{if(out)fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(pixels,'base64'));};
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.newContext({locale:'zh-CN',deviceScaleFactor:1.5,viewport:{width:528,height:540}});
    const p=await ctx.newPage(),journal=await ctx.newPage(),errors=[];
    for(const tab of [p,journal]){
      tab.on('pageerror',e=>errors.push(e.message));
      tab.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
      await tab.clock.setFixedTime(new Date(2026,11,22,18,12));
      await tab.addInitScript(()=>{
        window.messages=[];
        window.webkit={messageHandlers:{cat:{postMessage:m=>messages.push(m)},stats:{postMessage:m=>messages.push(m)}}};
        let seed=570;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
      });
    }
    await p.goto(url('index.html')+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat && K.cat.art.mesh);
    await p.evaluate(()=>{
      cat.freeze();
      window.pose=(options={})=>{
        cat.setMusic({playing:false,immediate:true});cat.setAgent({state:'idle',immediate:true});
        cat.options({cup:true,privacy:true,inputMode:'rhythm',language:'zh',sound:false,keySound:'off',tune:{nightOn:false},...options});
        cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextChatter=1e8;
        cat.step(.91);
      };
      window.draw=()=>{
        K.renderer.render(K.scene,K.camera);
        return K.renderer.domElement.toDataURL().split(',')[1];
      };
      window.closeUp=model=>{
        // Match the populated desk's real orientation and geometry, moving
        // only the inspection lens to make the letterforms legible.
        const scene=new THREE.Scene();scene.autoUpdate=false;scene.children=[model];
        const letter=model===K.shopItems.mail;
        const half=(letter?.3:.575)*model.parent.scale.x;
        const view=new THREE.OrthographicCamera(-half,half,half*540/528,-half*540/528,.01,18);
        const at=model.getWorldPosition(K.V());at.y+=model.parent.scale.x*(letter?.135:.235);
        view.position.copy(at).add(K.V(.8,1.66,3.4));view.lookAt(at);
        K.renderer.render(scene,view);
        return K.renderer.domElement.toDataURL().split(',')[1];
      };
      pose({persist:true,wardrobe:'none',collar:'none',festival:false});
      cat.memory({v:1,days:{},wardrobe:{totalKeys:299,collectedGlyphs:[...'清欢锦福茶伴猫爪']}});
    });
    for(const [i,word] of ['清','清欢','清欢福','猫锦'].entries()){
      const detail=await p.evaluate(({i,word})=>{
        cat.options({language:i===3?'zh-TW':'zh'});cat.wardrobe('types:'+word);cat.step(.51);
        const press=K.shopItems.press,keys=press.getObjectByName('movable-type');
        return {name:keys.children.map(k=>k.getObjectByName('type-face').material.map.name).join(''),
          centered:Math.abs(keys.children.reduce((a,c)=>a+c.position.x,0))<1e-6,photo:closeUp(press)};
      },{i,word});
      assert.equal(detail.name,i===3?'貓錦':word);assert(detail.centered);
      save('print-'+(i+1),detail.photo);
    }
    await p.evaluate(()=>{cat.options({language:'zh'});cat.wardrobe('types:清欢福');cat.step(.54);});
    save('print-desk',await p.evaluate(()=>draw()));
    const pressed=await p.evaluate(()=>{
      const type=K.shopItems.press;
      cat.tap('press');cat.step(4/60);
      const down=closeUp(type),offset=type.getObjectByName('movable-type').position.y;
      cat.step(.15);const dust=closeUp(type);
      cat.step(.22);const glance=draw();
      cat.step(.99);cat.key('KeyG',true);cat.key('KeyG',false);cat.step(.24);
      return {down,offset,dust,glance,bright:type.getObjectByName('brass-corners').material.color.r,flash:closeUp(type)};
    });
    assert(pressed.offset<-.035 && pressed.bright>1.8);
    for(const n of ['down','dust','glance','flash'])save('print-'+n,pressed[n]);
    const message=await p.evaluate(()=>{
      const days={};
      for(let day=16;day<22;day++){
        const glyphs=[...'茶清欢'].map(ch=>({ch,source:'keys'}));
        const keys=day===21?1490:day*60+24;
        days['2026-12-'+day]={keys,pets:3,focus:day===21?2:1,hours:Array.from({length:24},(_,h)=>h===15?keys:0),glyphs};
      }
      cat.memory({v:1,days,bond:67,firstMet:'2026-12-16',wardrobe:{totalKeys:9300,collectedGlyphs:[...'清欢福'],deskGlyphs:[...'清欢福']}});
      pose({shopDecor:'lamp'});
      // A visit today is the seventh distinct day. It opens no window by itself.
      const mail=K.shopItems.mail;
      if(!mail || messages.some(m=>m.openWeekly))throw Error('quiet milestone delivery');
      const center=mail.localToWorld(K.V(0,.127,.06)).project(K.camera);
      const hit=cat.hitTest((center.x+1)*innerWidth/2,(1-center.y)*innerHeight/2,true);
      const frame=draw(),wax=closeUp(mail);
      cat.tap(hit);
      const ref=messages.filter(m=>m.openWeekly).length;
      const data=structuredClone(K.life.mem);
      data.days['2026-12-22']={keys:2580,pets:7,petSec:90,napSec:1800,breaks:2,blinks:2,pushes:1,focus:3,
        hours:Array.from({length:24},(_,h)=>h===11?960:h===15?1620:0),
        glyphs:[...'清锦茶福欢伴灯欢'].map(ch=>({ch,source:'keys'}))};
      return {hit,frame,wax,ref,data};
    });
    assert.equal(message.hit,'mail');assert.equal(message.ref,1);
    save('post-desk',message.frame);save('post-seal',message.wax);
    await journal.setViewportSize({width:380,height:720});
    await journal.goto(url('stats.html'));
    await journal.evaluate(({data,portrait})=>{
      initStats(data,'zh','zh',{weekly:true,tune:{}});
      showPortrait('data:image/png;base64,'+portrait);
    },{data:message.data,portrait:fs.readFileSync(path.resolve(__dirname,'../companion/web/portraits/inkpaw.png')).toString('base64')});
    assert.equal(await journal.evaluate(()=>messages.filter(e=>e.readWeekly).length),1);
    assert.equal(await journal.innerText('#week-keys'),'4,070');
    assert.equal(await journal.innerText('#week-focus'),'5');
    await p.evaluate(()=>{cat.readWeekly();cat.step(.12);});
    assert(await p.evaluate(()=>K.shopItems.mail?.visible));
    assert(await p.evaluate(()=>{cat.step(.43);return !K.shopItems.mail;}));
    for(const theme of ['light','dark']){
      await journal.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
      for(const tab of ['weekly','today']){
        await journal.click('#'+tab+'-tab');
        await journal.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()));});
        if(tab==='today')assert.equal(await journal.textContent('#term-seal'),'冬至');
        if(out)await journal.screenshot({path:path.join(out,'post-'+tab+'-'+theme+'.png'),animations:'disabled'});
        await journal.click('#save');
        await journal.waitForFunction(()=>messages.some(m=>m.save));
        const png=await journal.evaluate(()=>{const save=messages.find(m=>m.save).save;messages=[];return save.base64;});
        save('post-'+tab+'-'+theme+'-share',png);
      }
    }
    await p.evaluate(()=>{cat.wardrobe('types:');cat.options({persist:false,deskGlyphs:[],shopDecor:'',wardrobe:'none',collar:'none'});});
    for(const coat of ['inkpaw','ragdoll','spaniel','deepseekChan']){
      await p.evaluate(async coat=>{cat.options({coat});await K.cat.art.pending;},coat);
      const snapshots=await p.evaluate(()=>{
        const snaps={};
        for(const [kind,age] of [['thinking',.47],['waiting',.79],['error',.63],['done',.69],['flag',.85]]){
          pose({cup:kind!=='flag'});
          cat.setAgent({state:'thinking'});cat.step(.62);
          if(kind!=='thinking')cat.setAgent({state:kind==='flag'?'waiting':kind});
          cat.step(age);
          snaps[kind]=draw();
          const name={thinking:'readingGlasses',error:'agentSweat',done:'agentConfetti',flag:'agentFlag'}[kind];
          if(name && !K.scene.getObjectByName(name)?.visible)throw Error(K.cat.art.id+' missing '+name);
          if(kind==='waiting' && cat.inspect().speech!=='等你拍板呢')throw Error('waiting text');
        }
        return snaps;
      });
      for(const [name,data] of Object.entries(snapshots))save(coat+'-ai-'+name,data);
    }
    assert.deepEqual(errors,[]);
    console.log('Three print widths, rare and traditional, press, brass light, a local letter and four AI performances passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
