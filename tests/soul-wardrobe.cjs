// Cross-species integration. The fitted-garment and Blue tests measure the
// triangles, this exercises real changes of clothes, hardware and actions.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const out=process.env.SOUL_SHOTS,all=process.argv.includes('--all');
const principal=['inkpaw','ragdoll','maine','devon','spaniel','deepseekChan'];
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:520,height:532},deviceScaleFactor:1.5,locale:'zh-CN'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.stack));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.addInitScript(()=>{
      let seed=453;
      performance.now=()=>400;
      window.resetExposureSeed=()=>{seed=453;};
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await p.clock.setFixedTime(new Date(2026,11,22,14));
    await p.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.freeze && K.cat.art.mesh);
    const ids=await p.evaluate(()=>{
      cat.freeze();
      const {scene,renderer,cat:{art}}=K;
      window.phones=[...K.life.shop().headphones,...K.life.shop().editions].map(i=>i.id);
      const owned=['sweater','raincoat','sakura',...phones];
      cat.options({wardrobeOwned:owned,wardrobe:'none',festival:false,deskKit:{layout:'108'},musicEnabled:true,
        musicPhones:true,privacy:true,inputMode:'exact',persist:false,cup:true,language:'zh',tune:{nightOn:false}});
      window.seat=(prefs={})=>{
        cat.releaseInputs();cat.setAgent({state:'idle',immediate:true});
        cat.setMusic({playing:false,immediate:true});
        // Reset time and idle variation, as in full-figure-review/cast.cjs.
        cat.freeze();window.resetExposureSeed();
        cat.options({collar:'none',festival:false,cup:true,...prefs});cat.reset();
        cat.state.tailPhase=2;cat.state.nextLean=1e6;
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=cat.state.nextChatter=1e6;
        cat.step(.97,30);
      };
      window.photo=(yaw=null)=>{
        if(yaw===null)renderer.render(scene,K.camera);
        else{
          // Catalogue lens uses the real rig. Nothing changes between the
          // two views except the camera and removing the input props.
          const lens=new THREE.PerspectiveCamera(11.25,innerWidth/innerHeight,.1,80);
          const depth=art.id==='deepseekChan'?-.56:yaw<0?-.417:-.154;
          const pivot=K.V(.24,yaw>90?1.19:1.31,depth);
          const angle=yaw*Math.PI/180,tilt=yaw===0?.312:.17;
          lens.position.set(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(yaw>90?18.43:16.45).add(pivot);
          lens.lookAt(pivot);lens.updateMatrixWorld();
          const mask=scene.children.filter(m=>m.visible && m!==K.cat.body && m!==K.shopItems.outfitAnchor && m.name!=='musicHeadphones');
          // Hide the matching contact spots when the keyboard is out of frame.
          K.cat.body.traverseVisible(m=>{if(m.name==='Desk contact')mask.push(m);});
          for(const node of mask)node.visible=false;
          renderer.render(scene,lens);
          for(const node of mask)node.visible=true;
        }
        return renderer.domElement.toDataURL().split(',')[1];
      };
      return Object.keys(CatProfiles.names);
    });
    const styles=await p.evaluate(()=>phones);
    assert.equal(styles.length,12);
    let combinations=0;
    for(const [i,coat] of (all?ids:principal).entries()){
      const capture=async(label,yaw=null)=>{
        if(out)fs.writeFileSync(path.join(out,coat+'-'+label+'.png'),Buffer.from(await p.evaluate(a=>photo(a),yaw),'base64'));
      };
      await p.evaluate(async coat=>{
        cat.options({coat,wardrobe:'none'});await K.cat.art.pending;seat();
        if(K.cat.art.id!==coat || K.cat.art.error)throw Error('Unexpected model '+coat);
      },coat);
      // Photograph the same action phase with both outfits and once more
      // after undressing. The last pass also catches stale overlays.
      const views=async id=>{
        const name=id+'-';
        await capture(id==='original'?id:name+'front',0);
        await capture(name+'side',-80);
        await capture(name+'rear',146);
        await p.evaluate(()=>{cat.key('KeyF',true);cat.step(.18);});
        await capture(name+'type');
        assert(await p.evaluate(()=>{const hit=K.keyboard.resolve('KeyF').down;cat.key('KeyF',false);return hit;}),coat+' '+id+' stroke');
        await p.evaluate(()=>{seat();cat.test('stretch');cat.step(1.48,36);});
        await capture(name+'stretch');
        await p.evaluate(()=>{seat();cat.test('sidelying');cat.step(3.08,36);});
        await capture(name+'rest');
      };
      for(const id of ['sweater','raincoat']){
        const name=id+'-';
        await p.evaluate(id=>{
          seat({wardrobe:id});
          if(K.cat.outfit.slots.torso?.id!==id || K.cat.outfit.fit!==1)throw Error('missing garment '+id);
          if(K.cat.art.id==='deepseekChan'){
            if(K.cat.art.mesh.getObjectByName('Skirt').visible)throw Error('double skirt');
          }else if(!K.scene.getObjectByName('InkPaw '+id)?.visible)throw Error('mesh unavailable');
        },id);
        await views(id);
        await p.evaluate(id=>{
          seat({wardrobe:id,festival:true,collar:'red'});
          const s=K.cat.outfit.slots;
          if(s.crown!=='xmas'||s.neck!==(id==='raincoat'?null:'collar'))throw Error('winter layers '+id);
        },id);
        await capture(name+'winter');
        await p.evaluate(id=>{
          K.cat.setOutfit(id,'cny');cat.step(.77);
          if(K.cat.outfit.slots.neck!==(id==='sweater'?'cny':null))throw Error('scarf policy '+id);
        },id);
        await capture(name+'scarf');
        const count=await p.evaluate(({id,which})=>{
          seat({wardrobe:id+'+sakura',festival:true,collar:'red'});
          cat.setAgent({state:'thinking'});cat.step(.57);
          cat.setMusic({playing:true});cat.step(.47);
          const art=K.cat.art.mesh;
          for(let j=0;j<phones.length;j++){
            const style=phones[(j+which+1)%phones.length];
            cat.options({musicHeadphones:style});cat.step(.1,30);
            const s=K.cat.outfit.slots,gear=K.scene.getObjectByName('musicHeadphones');
            if(s.headphones!==style || gear?.userData.style!==style || !gear.visible || K.cat.hatVisible ||
               !s.eyewear || !K.scene.getObjectByName('readingGlasses')?.visible ||
               s.torso?.id!==id || art!==K.cat.art.mesh || s.neck!==(id==='sweater'?'collar':null))
              throw Error(K.cat.art.id+' layering '+id+' '+style);
          }
          cat.step(.28);
          return phones.length;
        },{id,which:i%styles.length});
        combinations+=count;
        await capture(name+'music');
        await p.evaluate(id=>{
          cat.setMusic({playing:false});cat.step(.7);
          const s=K.cat.outfit.slots;
          if(s.crown!=='xmas'||s.sideClip!=='sakura'||s.headphones || !s.eyewear || !K.cat.hatVisible || s.torso?.id!==id)
            throw Error('lost manual styling after song');
        },id);
        await capture(name+'layers');
        await p.evaluate(()=>seat({wardrobe:'none'}));
      }
      assert(await p.evaluate(()=>!K.shopItems.outfitAnchor.children.length &&
        (K.cat.art.id!=='deepseekChan'||K.cat.art.mesh.getObjectByName('Skirt').visible)));
      if(out){
        await views('original');
        await p.evaluate(()=>seat({wardrobe:'auto',festival:true,collar:'red'}));
        await capture('original-winter');
        await p.evaluate(()=>{K.cat.setOutfit('auto','cny');cat.step(.77);});
        await capture('original-scarf');
        await p.evaluate(()=>{
          seat({wardrobe:'sakura',festival:true,collar:'red'});
          cat.setAgent({state:'thinking'});cat.step(.57);
          cat.setMusic({playing:true});cat.step(1.95);
        });
        await capture('original-music');
        await p.evaluate(()=>{cat.setMusic({playing:false});cat.step(.7);});
        await capture('original-layers');
        await p.evaluate(()=>seat({wardrobe:'none'}));
      }
      console.log(coat,'· both outfits, desk actions, holiday, 12 headsets, glasses, undo');
    }
    assert.deepEqual(errors,[]);
    console.log('Passed',combinations,'outfit/headset combinations.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
