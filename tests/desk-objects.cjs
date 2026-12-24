const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>K.cat.art.mesh?.name==='InkPawFullFigure');
    const rows=await page.evaluate(()=>{
      const ok=(v,s)=>{if(!v)throw Error(s);};
      cat.freeze();cat.options({coat:'inkpaw',cup:true,privacy:true,shopDecor:'lamp',tune:{nightOn:false}});
      const board=K.keyboard,cup=K.cup,toy=K.deskOrnament;
      const screen=document.createElement('canvas');screen.width=K.renderer.domElement.width;screen.height=K.renderer.domElement.height;
      const g=screen.getContext('2d',{willReadFrequently:true});
      function pixels(){K.renderer.render(K.scene,K.camera);g.clearRect(0,0,screen.width,screen.height);g.drawImage(K.renderer.domElement,0,0);return g.getImageData(0,0,screen.width,screen.height).data;}
      function visiblePixels(group){
        const before=pixels();group.visible=false;const after=pixels();group.visible=true;let n=0;
        for(let i=0;i<before.length;i+=4){
          if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])+Math.abs(before[i+3]-after[i+3])>60)n++;
        }
        return n;
      }
      const result={};
      for(const [id,d] of Object.entries(DeskConcepts.designs)){
        const kit={layout:'108',keyboard:id,mouse:id,cupStyle:id,ornament:d.ornament};
        cat.options({board:id,deskKit:kit});cat.step(.2);
        result[id]=[visiblePixels(cup.model),toy.model?visiblePixels(toy.model):null];
        ok(result[id][0]>120,id+' cup occluded '+result[id]);
        if(toy.model)ok(result[id][1]>90,id+' curio occluded '+result[id]);
        cat.mouseMove(-220,-35);cat.mouseButton(true,0);cat.step(.48);
        const grip=[visiblePixels(cup.model),toy.model?visiblePixels(toy.model):null];
        result[id+' grip']=grip;
        ok(grip[0]>120,id+' cup behind mouse paw '+grip);
        if(toy.model)ok(grip[1]>90,id+' curio behind mouse paw '+grip);
        cat.mouseButton(false,0);cat.step(.9);
        const cold=['soda','rover','fizz','lagoon'].includes(id);
        const wisps=cup.group.children.filter(c=>c.isMesh && c.visible).length;
        ok(cold?wisps===0:wisps>0,'steam state '+id);
        ok(cup.model.children[0]===cup.hitMeshes[0],id+' cup collision model');
        const old=cup.model;cat.options({deskKit:{...kit,layout:'61'}});ok(cup.model===old,'cup rebuilt on layout change');
        cat.options({cup:false});cat.step(.1);ok(!cup.group.visible,'hide cup');
        cat.options({cup:true});cat.step(.2);ok(cup.group.visible && cup.model.children[0].material.opacity===1,'restore cup');
        if(id==='sleeper'){
          const lamp=toy.model.getObjectByName('amberLamp');cat.key('KeyA',true);ok(lamp.visible,'signal failed');cat.key('KeyA',false);
          cat.step(.6);ok(!lamp.visible,'signal did not settle');
        }
        if(id==='soda'){
          const rotor=toy.model.getObjectByName('paperRotor');cat.wheel(1);cat.step(.2);const a=rotor.rotation.z;
          cat.step(1.8);const b=rotor.rotation.z;cat.wheel(-1);cat.step(.2);ok(a>0 && rotor.rotation.z<b,'wheel in both directions');
        }
        if(id==='reef'){
          const jelly=toy.model.getObjectByName('jellyfish'),y=jelly.position.y;
          cat.mouseButton(true,0);cat.mouseButton(false,0);cat.step(.37);ok(jelly.position.y>y+.03,'jelly click');
          cat.step(.7);ok(Math.abs(jelly.position.y-y)<.001,'jelly did not settle');
        }
        let freed=false;old.children[0].geometry.addEventListener('dispose',()=>{freed=true;});
        cat.options({deskKit:{}});ok(freed && !old.parent && !toy.model && cup.model.name==='drink-classic','release and legacy restore '+id);
      }
      cat.options({cup:true,deskKit:{cupStyle:'soda'}});cat.test('push');
      const x=cup.group.position.x;let moved=false;
      for(let i=0;i<130&&!moved;i++){cat.step(.10);moved=cup.group.position.x<x-.022;}
      ok(moved,'paw made no contact with custom cup');
      cat.options({cup:true,deskKit:{cupStyle:'classic'}});cat.reset();cat.step(.25);
      const wisps=cup.group.children.filter(m=>m.name.startsWith('teaVapour'));
      for(const w of [160,328]){
        const out=document.createElement('canvas');out.width=w;out.height=Math.round(w*innerHeight/innerWidth);
        const ctx=out.getContext('2d',{willReadFrequently:true});
        for(const bg of ['#26383c','#fffaf2']){
          const pixels=()=>{
            K.renderer.render(K.scene,K.camera);ctx.fillStyle=bg;ctx.fillRect(0,0,w,out.height);
            ctx.drawImage(K.renderer.domElement,0,0,w,out.height);return ctx.getImageData(0,0,w,out.height).data;
          };
          cup.update(.40,1);const first=pixels();for(const m of wisps)m.visible=false;const bare=pixels();
          cup.update(.95,1);const next=pixels();let visible=0,animated=0;
          for(let i=0;i<first.length;i+=4){
            if(Math.abs(first[i]-bare[i])>10)visible++;
            if(Math.abs(first[i]-next[i])>10)animated++;
          }
          ok(visible>7 && animated>5,'invisible steam '+bg+' '+w+'px '+visible+'/'+animated);
          result['steam '+w+' '+bg]=[visible,animated];
        }
      }
      // In a fresh quiet session the old 90 s gate always lost to a 60 s nap.
      cat.reset();cat.options({cup:true,role:'both',sleepAfter:60,deskKit:{cupStyle:'classic'}});
      cat.step(16);
      ok(!cat.state.scene && cup.group.position.x===x,'cup moved before a quiet spell');
      cat.step(2.5);ok(cat.state.scene?.kind==='push','first idle push missed its window');
      const tip=K.cat.art.mesh.getObjectByName('ToeContact.R');
      const px=v=>v.project(K.camera).multiply(new THREE.Vector3(innerWidth/2,innerHeight/2,0));
      let previous=x,contact=0,falling=false;
      for(let i=0;i<240;i++){
        cat.step(.05);
        const current=cup.group.position.x;
        if(!cat.state.cupFall && !cat.state.cupBackAt && previous-current>.003){
          const physical=K.V(...cat.inspect().paws.L.position);
          const gap=px(physical).distanceTo(px(tip.getWorldPosition(K.V())));
          ok(gap<2,'art paw lagged behind cup contact '+gap);
          contact++;
        }
        previous=current;falling ||= !!cat.state.cupFall;
      }
      ok(contact>0 && falling && !cup.group.visible && cat.state.cupBackAt,'cup did not fall after a visible push');
      cat.step(33);ok(cat.state.asleep,'cup interrupted normal sleep');
      for(const prefs of [{cup:false,role:'both',sleepAfter:60},{cup:true,role:'keys',sleepAfter:60},{cup:true,role:'both',sleepAfter:6}]){
        cat.reset();cat.options(prefs);cat.step(20);
        ok(!cat.state.cupFall&&!cat.state.cupBackAt&&cat.state.scene?.kind!=='push' && cup.group.position.x===x,'cup guard '+JSON.stringify(prefs));
      }
      cat.reset();cat.options({cup:true,role:'both',sleepAfter:60});cat.step(19);
      cat.key('KeyA',true);cat.step(.2);ok(cat.state.scene?.kind!=='push' && K.keyboard.resolve('KeyA').down,'typing must take over from cup');
      cat.key('KeyA',false);
      return result;
    });
    assert.deepEqual(errors,[]);console.log('Native-size visible pixel counts [cup, curio]',rows);
    console.log('Cup contact, visibility, model reuse and disposal, signal, directional wheel, and jellyfish interaction passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
