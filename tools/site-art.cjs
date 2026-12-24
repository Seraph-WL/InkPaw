// Photographs, never mockups. The desktop runs with a fixed simulation clock,
// no network, no permissions and no access to the user's actual journal.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../tests/chromium-file-scene.cjs');
const root=path.resolve(__dirname,'..');
const web=process.env.INKPAW_TEST_WEB||path.join(root,'companion/web');
const out=process.env.INKPAW_SITE_ART||path.join(root,'site/assets');
const casts='inkpaw black white orange tuxedo grey calico golden shaded silver lihua linuBrown linuGold ragdoll maine siamese devon spaniel deepseekChan'.split(' ');
const url=f=>pathToFileURL(path.join(web,f)).href;
const output=(file,data)=>{
  const bytes=Buffer.from(data.split(',').pop(),'base64');
  assert(bytes.length>960,file+' missing');
  if(file.endsWith('.webp'))assert.equal(bytes.toString('ascii',8,12),'WEBP');
  fs.mkdirSync(path.dirname(path.join(out,file)),{recursive:true});
  fs.writeFileSync(path.join(out,file),bytes);
};
async function desktop(context){
  const page=await context.newPage();
  await page.goto(url('index.html')+'?dev&nopointer');
  await page.waitForFunction(()=>window.cat?.step&&K.cat.art.mesh);
  const meta=await page.evaluate(()=>{
    cat.freeze();
    const {scene,renderer,camera}=K;
    renderer.setClearAlpha(0);
    window.resetPhoto=async (opts={})=>{
      cat.freeze();window.reseed();
      cat.peek(null);
      cat.setSecureInput(false);
      cat.setMusic({playing:false,immediate:true});
      cat.setAgent({state:'idle',immediate:true});
      cat.options({coat:'inkpaw',wardrobe:'none',wardrobeOwned:['phonesMint'],festival:false,collar:'red',
        persist:false,deskGlyphs:[],cup:true,language:'zh',keySound:'off',sound:false,board:'classic',
        privacy:true,musicHeadphones:'phonesMint',musicPhones:true,musicEnabled:true,shopDecor:'',
        deskKit:{keyboard:'classic',mouse:'classic',cupStyle:'classic',ornament:'none'},tune:{nightOn:false},...opts});
      await K.cat.art.pending;
      if(K.cat.art.id!==(opts.coat||'inkpaw')||K.cat.art.error)throw Error('Model load failed');
      cat.reset();
      Object.assign(cat.state,{nextAct:1e8,nextTwitch:1e8,nextBlink:1e8,nextLean:1e8,nextChatter:1e8,tailPhase:2});
      cat.step(1.12,30);
    };
    window.shoot=(cam=camera,format='webp')=>{
      renderer.render(scene,cam);
      return renderer.domElement.toDataURL('image/'+format,.946);
    };
    window.turn=yaw=>{
      const view=new THREE.PerspectiveCamera(11.25,innerWidth/innerHeight,.1,80);
      const center=K.V(.24,1.31,K.cat.art.id==='deepseekChan'?-.56:yaw?-.417:-.154);
      const theta=yaw*Math.PI/180,t=yaw?.17:.312;
      view.position.set(Math.sin(theta)*Math.cos(t),Math.sin(t),Math.cos(theta)*Math.cos(t)).multiplyScalar(16.45).add(center);
      view.lookAt(center);view.updateMatrixWorld();
      const mask=scene.children.filter(m=>m.visible && m!==K.cat.body && m!==K.shopItems.outfitAnchor);
      K.cat.body.traverseVisible(m=>{if(m.name==='Desk contact')mask.push(m);});
      for(const node of mask)node.visible=false;
      const result=shoot(view);
      for(const node of mask)node.visible=true;
      return result;
    };
    return {actors:Object.keys(CatProfiles.names),kits:Editions.ids};
  });
  assert.deepEqual(meta.actors.sort(),[...casts].sort());
  if(!process.argv.includes('--desks')){
    for(const [i,id] of casts.entries()){
      const shots=await page.evaluate(async coat=>{
        await resetPhoto({coat,collar:'none'});
        const pics={front:turn(0),side:turn(-77)};
        cat.key('Space',true);
        const bar=K.keyboard.resolve('Space');
        for(let i=0;!bar.down && i<90;i++)cat.step(1/60);
        if(!bar.down)throw Error('Missed the spacebar '+coat);
        pics.space=shoot();cat.key('Space',false);cat.step(1.45);
        cat.test('sidelying');cat.step(3.12);
        pics.rest=shoot();
        return pics;
      },id);
      for(const [pose,photo] of Object.entries(shots))output('cast/'+String(i+1).padStart(2,'0')+'-'+pose+'.webp',photo);
    }
    const snapshots=await page.evaluate(async()=>{
      const shots={};
      const snap=name=>{shots[name]=shoot(K.camera,'png');};
      await resetPhoto();snap('hero-idle');
      cat.key('KeyF',true);cat.step(.16);snap('pose-typing');cat.key('KeyF',false);
      await resetPhoto();cat.pet(true,innerWidth*.57);cat.step(.87);snap('pose-pet');cat.pet(false);
      await resetPhoto();cat.curiousNow(2);cat.step(.45);snap('pose-curious');
      await resetPhoto();cat.test('turnaround');cat.step(1.24);snap('pose-turn');
      await resetPhoto();cat.test('yawn');cat.step(1.32);snap('pose-yawn');
      await resetPhoto();cat.setMusic({playing:true});cat.step(2.17);snap('pose-music');
      for(const state of ['thinking','waiting','done','error']){
        await resetPhoto();cat.setAgent({state:'thinking'});cat.step(.6);
        if(state!=='thinking'){cat.setAgent({state});cat.step(state==='waiting'?.79:.65);}
        snap('pose-'+state);
      }
      for(const id of ['sweater','raincoat']){
        await resetPhoto({wardrobe:id,wardrobeOwned:[id]});snap('pose-'+id);
      }
      await resetPhoto();cat.setSecureInput(true);cat.step(2.28);snap('pose-private');
      await resetPhoto();cat.peek('right');cat.step(.99);
      // step already drew the edge camera. Do not replace it with the default lens.
      shots['pose-peek']=K.renderer.domElement.toDataURL();
      return shots;
    });
    for(const [name,pixels] of Object.entries(snapshots))output(name+'.png',pixels);
  }
  const classics=['radio','vinyl','sleeper','soda','reef','rover'];
  for(const kit of [...classics,...meta.kits]){
    const shot=await page.evaluate(async kit=>{
      await resetPhoto({board:kit,deskKit:{keyboard:kit,mouse:kit,cupStyle:kit,
        ornament:({sleeper:'signal',soda:'pinwheel',reef:'jelly'})[kit]||'none'}});
      return shoot(K.camera,'png');
    },kit);
    output('pose-'+kit+'.png',shot);
  }
  const palettes=JSON.parse(fs.readFileSync(path.join(root,'i18n/plaza.zh-CN.json')));
  const desk=require('../companion/web/inkdesk.js');
  for(const entry of palettes){
    const photo=await page.evaluate(async settings=>{
      await resetPhoto({...settings,collar:'none'});
      const view=new THREE.OrthographicCamera(-2.05,2.05,2.05*innerHeight/innerWidth,-2.05*innerHeight/innerWidth,.08,40);
      const pivot=K.V(.03,.04,.37);
      view.position.copy(pivot).add(K.V(2.65,7.9,7.6));view.lookAt(pivot);view.updateMatrixWorld();
      K.cat.body.visible=false;
      const picture=shoot(view,'png');
      K.cat.body.visible=true;
      return picture;
    },desk.prefs(entry.desk));
    output('palettes/'+entry.image,photo);
  }
  await page.close();
}

async function journal(context){
  const page=await context.newPage();
  await page.setViewportSize({width:380,height:720});
  await page.addInitScript(()=>{window.webkit={messageHandlers:{stats:{postMessage:m=>{if(m.save)window.snapshot=m.save.base64;}}}};});
  await page.goto(url('stats.html'));
  const portrait='data:image/png;base64,'+fs.readFileSync(path.join(root,'companion/web/portraits/inkpaw.png')).toString('base64');
  for(const lang of ['zh-CN','zh-TW','en','ja','ko']){
    await page.evaluate(async ({lang,portrait})=>{
      const days={};
      for(let n=16;n<=22;n++){
        const keys=n===22?2580:1490;
        days['2026-12-'+n]={keys,pets:n-15,petSec:90,napSec:1800,breaks:2,blinks:2,focus:n===22?3:2,
          hours:Array.from({length:24},(_,h)=>h===11?960:h===15?keys-960:0),
          glyphs:[...'清锦茶福欢伴灯欢'].map(ch=>({ch,source:'keys'}))};
      }
      const locale=lang==='zh-CN'?'zh':lang;
      initStats({days,bond:67,firstMet:'2026-12-16'},locale,locale,{weekly:true,tune:{}});
      showPortrait(portrait);
      await document.getElementById('post-portrait').decode();await document.fonts.ready;
    },{lang,portrait});
    for(const tab of ['today','weekly']){
      await page.click('#'+tab+'-tab');
      await page.evaluate(async()=>{await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()));window.snapshot=null;});
      await page.click('#save');await page.waitForFunction(()=>window.snapshot);
      const result=await page.evaluate(async()=>{
        const img=new Image();img.src='data:image/png;base64,'+window.snapshot;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
        canvas.getContext('2d').drawImage(img,0,0);
        return canvas.toDataURL('image/webp',.96);
      });
      output('post/'+lang+'-'+tab+'.webp',result);
    }
  }
  await page.close();
}

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const context=await b.newContext({locale:'zh-CN',viewport:{width:528,height:540},deviceScaleFactor:1.5,
      timezoneId:'Asia/Shanghai',colorScheme:'light',reducedMotion:'reduce'});
    const errors=[];
    context.on('page',p=>p.on('pageerror',e=>errors.push(e.stack)));
    context.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    await context.clock.setFixedTime(new Date('2026-12-22T18:12:00+08:00'));
    await context.addInitScript(()=>{
      let seed=247;performance.now=()=>400;window.reseed=()=>{seed=247;};
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    if(!process.argv.includes('--journal'))await desktop(context);
    if(!process.argv.includes('--desks'))await journal(context);
    assert.deepEqual(errors,[]);
    console.log('InkPaw site artwork captured in',out);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
