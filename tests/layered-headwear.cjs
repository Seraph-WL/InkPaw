// A flower can appear to sit below a hat while the concealed metal pin
// passes through the brim. Compare actual triangles, including the drops.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:396,height:405}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat?.art?.mesh);
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const metrics=await page.evaluate(async all=>{
      const crowns=['top','birthday','xmas','halloween','sprout','saturn','pudding'];
      const pins=['sakura',...Editions.ids.filter(id=>id!=='postal')];
      const sizes=all?[1,.85,1.2]:[1];
      const collisions=[],scene=K.scene;
      let combinations=0,temples=0,headsets=0;
      cat.freeze();
      const shop=K.life.shop(),styles=[...shop.headphones,...shop.editions].map(m=>m.id);
      cat.options({persist:false,festival:false,wardrobeOwned:[...crowns,...pins,...styles],musicEnabled:true,musicPhones:true,wardrobe:'none'});
      for(const coat of Object.keys(CatProfiles.names)){
        cat.options({coat,wardrobe:'none'});await K.cat.art.pending;
        const base=K.cat.currentDefinition('Fit');
        for(const head of sizes){
          if(head!==1){
            const shape={...base.shape,head,ears:head>1?1.5:.75};
            cat.options({coat:'custom',custom:{definition:{...base,shape}}});
            await K.cat.art.pending;
          }
          if(K.cat.art.id!==coat)throw Error('wrong figure for '+coat);
          cat.reset();cat.state.nextAct=cat.state.nextTwitch=1e7;
          cat.setAgent({state:'thinking'});cat.step(.91,30);
          const specs=scene.getObjectByName('readingGlasses');
          if(!specs?.visible)throw Error('missing glasses');
          const glasses=accessorySurface(specs);
          K.cat.setOutfit('sakura',null);
          const sakura=K.cat.head.children.find(m=>m.visible && m.userData.wearable);
          for(const crown of [null,...crowns]){
            let hat;
            if(crown){
              K.cat.setOutfit('sakura+'+crown,null);scene.updateMatrixWorld(true);
              const cap=K.cat.head.children.find(m=>m.visible && m.userData.wearable && m!==sakura);
              hat=accessorySurface(cap);
              if(accessoryCrosses(hat,glasses))collisions.push([coat,head,crown,'glasses']);
            }
            for(const id of pins){
              K.cat.setOutfit(crown?id+'+'+crown:id,null);
              K.cat.stepWear(0,0);
              scene.updateMatrixWorld(true);
              const pin=K.cat.head.children.find(m=>m.visible && m.userData.wearable && (m===sakura || m.userData.clip));
              if(!pin)throw Error('missing '+id);
              const pieces=accessorySurface(pin);
              if(hat && accessoryCrosses(hat,pieces))collisions.push([coat,head,crown,id]);
              if(hat)combinations++;
              if(!crown || crown==='xmas'){
                if(accessoryCrosses(glasses,pieces))collisions.push([coat,head,crown,id,'glasses']);
                temples++;
                if(all && pin.userData.clip){
                  for(const yaw of [-.61,.61]){
                    pin.children[0].userData.swing(0,yaw,1);
                    pin.updateWorldMatrix(true,true);
                    if(accessoryCrosses(glasses,accessorySurface(pin)))collisions.push([coat,head,crown,id,'swing',yaw]);
                    temples++;
                  }
                }
              }
            }
          }
          cat.options({wardrobe:'none'});
          cat.setMusic({playing:true});cat.step(.69,30);
          for(const style of styles){
            cat.options({musicHeadphones:style});
            cat.step(.1,30);scene.updateMatrixWorld(true);
            const phones=scene.getObjectByName('musicHeadphones');
            if(!phones?.visible || phones.userData.style!==style || !specs.visible)throw Error('missing '+style+' or glasses');
            if(accessoryCrosses(accessorySurface(specs),accessorySurface(phones)))collisions.push([coat,head,style,'ear cups']);
            headsets++;
          }
          cat.setMusic({playing:false,immediate:true});cat.step(.46,30);
        }
      }
      return {combinations,temples,headsets,collisions};
    },process.argv.includes('--all'));
    assert.equal(metrics.combinations,19*7*8*(process.argv.includes('--all')?3:1));
    assert.equal(metrics.headsets,19*12*(process.argv.includes('--all')?3:1));
    assert.equal(metrics.collisions.length,0,JSON.stringify(metrics.collisions.slice(0,24)));
    assert.deepEqual(errors,[]);
    console.log('Pin and crown pairs',metrics.combinations,'temple checks',metrics.temples,'headset checks',metrics.headsets);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
