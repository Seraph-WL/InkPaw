// Exercise actual skinned figures, ray hits and clothing. Optional output is
// exactly the WebGL view the user sees, including poses between two taps.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const out=process.env.SOUL_SHOTS, web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const samples=['inkpaw','ragdoll','spaniel','deepseekChan'];
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:486,height:498},deviceScaleFactor:1.5,locale:'zh-CN'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date(2026,11,22,12));
    await page.addInitScript(()=>{
      let seed=120409;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer&bg=faf6ee');
    await page.waitForFunction(()=>window.cat?.freeze && K.cat.art.mesh);
    const coats=await page.evaluate(()=>{
      cat.freeze();
      window.wear=()=>K.cat.outfit.slots;
      window.check=(ok,note)=>{if(!ok)throw Error(K.cat.art.id+' '+note);};
      window.quiet=()=>{
        cat.reset();
        cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextChatter=Infinity;
        cat.step(.72,30);
      };
      window.parts=()=>K.cat.head.children.filter(o=>o.userData.wearable && o.visible);
      window.visible=name=>{
        let found=false;
        K.scene.traverseVisible(m=>{if(m.name===name)found=true;});
        return found;
      };
      window.deskCheck=()=>{
        const s=K.shopItems;
        const groups=[K.cup.model,s.lampTarget||K.scene.getObjectByName('shop-moss'),s.press,s.mail];
        if(K.deskOrnament.model)groups.push(K.deskOrnament.model);
        const project=v=>{
          v.project(K.camera);
          return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2];
        };
        const occupied=[];
        for(const item of groups){
          check(item?.visible && item.parent?.visible,'missing '+item?.name);
          // Use the mesh surface instead of the corners of an inflated
          // world box. Exclude airborne ink dust and animated lamp halos.
          const a={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity},v=K.V();
          item.traverseVisible(m=>{
            const pos=m.geometry?.attributes.position;
            if(!pos || m.userData.effect || m.name==='Desk contact')return;
            for(let j=0;j<pos.count;j++){
              const [x,y]=project(v.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld));
              a.l=Math.min(x,a.l);a.r=Math.max(x,a.r);a.t=Math.min(y,a.t);a.b=Math.max(y,a.b);
            }
          });
          check(a.l>0 && a.r<innerWidth && a.t>0 && a.b<innerHeight && a.b-a.t>4,'bounds '+item.name+' '+JSON.stringify(a));
          for(const b of occupied)check(Math.max(a.l,b.l)>=Math.min(a.r,b.r)||Math.max(a.t,b.t)>=Math.min(a.b,b.b),
            'overlap '+item.name+' '+b.name+' '+JSON.stringify([a,b]));
          occupied.push({...a,name:item.name});
          const action=item===s.press?'press':item===s.mail?'mail':item===s.lampTarget?'lamp':item===K.cup.model?'cup':null;
          if(!action)continue;
          let hasHit=false;
          for(const i of [.5,.3,.7,.15,.84])for(const j of [.50,.16,.8]){
            if(cat.hitTest(a.l+(a.r-a.l)*i,a.t+(a.b-a.t)*j,true)===action){hasHit=true;break;}
          }
          check(hasHit,'unreachable '+action);
        }
      };
      return Object.keys(CatProfiles.names);
    });
    assert.equal(coats.length,19);
    for(const coat of process.argv.includes('--all')?coats:samples){
      const shot=async suffix=>{
        if(out && samples.includes(coat))await page.screenshot({path:path.join(out,coat+'-'+suffix+'.png')});
      };
      await page.evaluate(async coat=>{
        cat.setAgent({state:'idle',immediate:true});cat.setMusic({playing:false,immediate:true});
        K.shopItems.envelope(false);
        cat.options({coat,persist:false,festival:true,collar:'red',wardrobe:'top',wardrobeOwned:['sakura','apron','plaid','sailor','lantern','raincoat'],
          language:'zh',deskGlyphs:[],shopDecor:'',cup:true,deskKit:{layout:'108'},tune:{nightOn:false},musicEnabled:true,musicPhones:true});
        await K.cat.art.pending;
        check(K.cat.art.id===coat,'load failure');
        quiet();
        cat.setAgent({state:'thinking'});cat.step(.85);
        check(wear().crown==='top' && wear().eyewear==='readingGlasses' && visible('readingGlasses') && parts().length===1,'manual hat with glasses');
      },coat);
      await shot('hat');
      await page.evaluate(()=>{
        cat.options({wardrobe:'sakura'});cat.step(.93);
        check(wear().crown==='xmas' && wear().sideClip==='sakura' && parts().length===2,'holiday over clip');
      });
      await shot('clip');
      await page.evaluate(()=>{
        cat.setMusic({playing:true});cat.step(.083);
        check(K.cat.outfit.lift>0 && K.cat.outfit.lift<.19,'lift mid-transition');
        check(parts().length===2 && parts()[0].children[0].material.opacity<1,'hat fade');
        check(!visible('musicHeadphones'),'headband moved through the hat');
        cat.step(.68);
        check(wear().headphones && !wear().crown && !wear().sideClip && !parts().length && visible('readingGlasses') && visible('musicHeadphones'),'phones retained glasses');
      });
      await shot('phones');
      await page.evaluate(()=>{
        cat.setMusic({playing:false});cat.step(.68);
        check(wear().crown==='xmas' && wear().sideClip==='sakura' && parts().length===2,'restore headwear');
        cat.options({wardrobe:'plaid',festival:false});cat.step(.54);
        check(wear().neck==='plaid' && !visible('InkPaw neckwear') && !K.scene.getObjectByName('petCollar').children[1].visible,'ruff bell');
        cat.setAgent({state:'idle',immediate:true});
        cat.options({wardrobe:'cny'});cat.step(.89);
        check(wear().neck==='cny' && !visible('InkPaw neckwear') && !K.scene.getObjectByName('petCollar').children[1].visible,'scarf bell');
      });
      await shot('scarf');
      await page.clock.setFixedTime(new Date(2027,1,6,12));
      await page.evaluate(()=>{
        cat.options({wardrobe:'apron',festival:true});
        const body=K.cat.art.mesh.getObjectByName('Torso');
        const furry=['linuGold','linuBrown','ragdoll','maine','devon'].includes(K.cat.art.id);
        const tuck=()=>body.morphTargetInfluences[body.morphTargetDictionary.TuckFur];
        cat.step(.15);
        if(furry)check(tuck()>0 && tuck()<1,'abrupt fur tuck');
        cat.step(.85);
        if(furry){
          const field=body.geometry.morphAttributes.position[body.morphTargetDictionary.TuckFur];
          check(tuck()===1 && field.array.some(n=>n<-.02),'chest locks did not fold');
          check(!K.cat.art.mesh.getObjectByName('Head Mesh').morphTargetDictionary?.TuckFur,'face was compressed');
        }
        if(K.cat.species==='whalegirl'){
          check(K.shopItems.outfitAnchor.children[0].children.every(m=>!m.visible),'generic garment overlaps native dress');
          check(visible('Wheat pocket') && !visible('Embroidered bowl') && !visible('Sailor braid'),'mixed dress panels');
        }
        check(wear().neck==='cny' && wear().torso?.id==='apron' && K.shopItems.outfitAnchor.children[0]?.name==='shop-apron','apron with scarf');
        cat.setMusic({playing:true});cat.step(.36);
        check(wear().neck==='cny' && wear().torso?.id==='apron' && wear().headphones,'keep neck and torso');
        cat.setMusic({playing:false,immediate:true});cat.step(.47);
      });
      await shot('apron');
      await page.evaluate(()=>{
        cat.options({wardrobe:'sailor'});cat.step(.7);
        check(wear().torso?.id==='sailor' && wear().neck==='cny','sailor yoke lost the scarf');
        if(K.cat.species==='whalegirl')check(visible('Sailor braid') && !visible('Wheat pocket'),'sailor over apron');
        cat.options({wardrobe:'raincoat'});cat.step(.7);
        check(wear().torso?.hidesNeck && !wear().neck && !visible('Winter scarf') && !visible('InkPaw neckwear'),'closed collar');
        cat.options({wardrobe:'none'});cat.step(.15);
        check(K.cat.outfit.fit>0 && K.cat.outfit.fit<1,'sudden fabric release');
        cat.step(.2);check(K.cat.outfit.fit===0 && wear().neck==='collar','neck did not recover');
      });
      await page.clock.setFixedTime(new Date(2026,11,22,12));
      await page.evaluate(()=>{
        cat.options({wardrobe:'none',collar:'none',shopDecor:'lamp',deskGlyphs:['清','欢','福']});
        K.shopItems.envelope(true);
        quiet();deskCheck();
      });
      await shot('desk');
      await page.evaluate(()=>{
        cat.mouseButton(true,0);cat.mouseMove(-220,86);cat.step(.43);
        deskCheck();
        cat.mouseButton(false,0);
      });
      await shot('mouse');
      await page.evaluate(()=>{
        quiet();
        const s=K.shopItems;
        const parked=[s.press,s.lampTarget,s.mail].map(m=>[m,m.getWorldPosition(K.V())]);
        cat.test('sidelying');
        for(const wait of [.6,1,1.6]){
          cat.step(wait,30);
          for(const [node,position] of parked)
            check(node.getWorldPosition(K.V()).distanceTo(position)<.001,'rest displaced '+node.name);
        }
        const letter=s.mail.localToWorld(K.V(0,.133,.04)).project(K.camera);
        check(cat.hitTest((1+letter.x)*innerWidth/2,(1-letter.y)*innerHeight/2,true)==='mail','tail covers the envelope');
        cat.test('sitting');cat.step(2.1,30);
        for(const [node,position] of parked)
          check(node.getWorldPosition(K.V()).distanceTo(position)<.001,'wake displaced '+node.name);
        for(const [decor,layout,ornament] of [['moss','87','signal'],['lantern','108','jelly'],['postal','68','pinwheel']]){
          cat.options({shopDecor:decor,deskKit:{layout,cupStyle:decor,ornament}});
          quiet();deskCheck();
        }
      });
      console.log(coat+' · layers, transitions, desk and grip');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
