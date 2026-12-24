// Real WebGL frames with isolated native bridges. No device keyboard hook,
// real consent prompt, system audio change, or persistent profile.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
const url=file=>pathToFileURL(path.join(web,file)).href;
const out=process.env.SOUL_SHOTS,main=['inkpaw','ragdoll','spaniel','deepseekChan'];
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:324,height:332},deviceScaleFactor:1.5,locale:'zh-CN'});
    page.on('pageerror',e=>errors.push(e.stack));
    await page.addInitScript(()=>{
      let seed=1421;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
      Object.defineProperty(navigator,'platform',{value:'MacIntel'});
      window.messages=[];
      window.webkit={messageHandlers:{cat:{postMessage:m=>messages.push(structuredClone(m))}}};
    });
    await page.clock.setFixedTime(new Date(2026,11,22,10));
    async function load(look={},name=''){
      await page.goto(url('index.html')+'?dev');
      await page.waitForFunction(()=>window.cat?.freeze && K.cat.art.mesh);
      await page.evaluate(async ({look,name})=>{
        cat.freeze();cat.options({language:'zh',inputMode:'exact',cup:true,wardrobe:'none',keySound:'off',sound:false,persist:true,
          festival:false,tune:{nightOn:false},...look});
        cat.memory(name?{v:1,petName:name,days:{}}:null);
        await K.cat.art.pending;
        cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextChatter=1e7;
        cat.step(.65);
        window.buttons=selector=>{
          const box=document.querySelector(selector).getBoundingClientRect();
          return cat.hitTest(box.x+box.width/2,box.y+box.height/2,true);
        };
        window.size=side=>{
          const image=document.createElement('canvas');image.width=innerWidth;image.height=innerHeight;
          const ctx=image.getContext('2d');ctx.drawImage(K.renderer.domElement,0,0,image.width,image.height);
          const rgba=ctx.getImageData(0,0,image.width,image.height).data;
          let w=0,t=innerHeight,b=0;
          for(let i=3;i<rgba.length;i+=4)if(rgba[i]>40){
            const px=(i>>2)%innerWidth,py=Math.floor((i>>2)/innerWidth);
            w=Math.max(w,side==='left'?px+1:innerWidth-px);
            t=Math.min(t,py);b=Math.max(b,py);
          }
          return {w,t,b};
        };
      },{look,name});
    }
    const shot=async name=>{if(out)await page.screenshot({path:path.join(out,name+'.png'),omitBackground:true});};
    await load();
    assert(await page.locator('#welcome').isHidden());
    const denied=await page.evaluate(()=>{
      cat.startOnboarding({keyboardAllowed:false});cat.step(.26);
      return {skip:buttons('#welcome-skip'),active:document.activeElement.tagName};
    });
    assert.deepEqual(denied,{skip:'welcome',active:'BODY'});
    await shot('hello-arrive');
    await page.evaluate(()=>{cat.step(1.41);});
    assert.equal(await page.evaluate(()=>buttons('#welcome-permission')),'welcome');
    await shot('hello-permission');
    await page.click('#welcome-permission');
    assert.equal(await page.evaluate(()=>messages.filter(e=>e.onboardingPermission).length),1);
    await page.evaluate(()=>{cat.inputPermission(true);cat.step(.15);});
    assert(await page.locator('#welcome-permission').isHidden());
    await shot('hello-keys');
    const counter=page.locator('#welcome-count');
    assert.equal(await counter.textContent(),'0/3');
    await page.evaluate(()=>{cat.setSecureInput(true);cat.key('KeyZ',true);cat.key('KeyZ',false);cat.step(.52);});
    assert(await page.locator('#welcome').isHidden());
    assert.equal(await counter.textContent(),'0/3');
    await page.evaluate(()=>{cat.setSecureInput(false);cat.step(.85);});
    for(const [i,code] of ['KeyG','KeyJ','KeyK'].entries()){
      await page.evaluate(code=>{cat.key(code,true);cat.step(.09);cat.key(code,false);cat.step(.23);},code);
      if(i===1){assert.equal(await counter.textContent(),'2/3');await shot('hello-two');}
    }
    const gift=await page.evaluate(()=>{
      cat.step(.56);
      return {name:K.scene.getObjectByName('First type')?.name,steps:K.life.mem.wardrobe.totalKeys,
        glyphs:K.life.today().glyphs,lit:K.life.mem.wardrobe.collectedGlyphs,
        hints:cat.inspect().hints,private:JSON.stringify(messages).includes('KeyG')};
    });
    assert.deepEqual(gift,{name:'First type',steps:3,glyphs:[{ch:'初',rare:false,source:'first'}],lit:['初'],hints:[],private:false});
    await shot('hello-gift');
    const xy=await page.evaluate(()=>{
      cat.step(1.31);
      const p=K.V();K.cat.art.eyeCenter(p);p.project(K.camera);
      return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2-7];
    });
    assert.equal(await page.evaluate(p=>cat.hitTest(...p,true),xy),'pet');
    await shot('hello-pet');
    await page.mouse.click(...xy);
    assert(await page.evaluate(()=>{cat.step(.32);return cat.inspect().purr>.64;}));
    await shot('hello-heart');
    await page.evaluate(()=>{cat.step(.83);});
    const field=page.locator('#welcome-name');
    assert.equal(await field.inputValue(),'墨爪');
    assert.equal(await page.evaluate(()=>buttons('#welcome-name')),'welcome');
    await shot('hello-name');
    await field.click();await page.keyboard.type('Pebble');
    assert.equal(await field.inputValue(),'Pebble');
    await page.keyboard.press('Enter');
    assert(await page.locator('#welcome').isHidden());
    const after=await page.evaluate(()=>{
      cat.step(.4);cat.startOnboarding({keyboardAllowed:true});cat.step(.2);
      return [K.life.mem.petName,K.life.mem.wardrobe.totalKeys,messages.filter(m=>m.onboarded===true).length,
        messages.filter(m=>'onboardingName' in m).map(m=>m.onboardingName),K.life.firstGlyph()];
    });
    assert.deepEqual(after,['Pebble',3,1,[true,false],false]);
    assert(await page.locator('#welcome').isHidden());
    for(const [i,language] of ['en','zh-TW','ja','ko','zh'].entries()){
      await page.emulateMedia({colorScheme:i%2?'light':'dark'});
      await load({language});
      await page.evaluate(()=>{cat.startOnboarding({keyboardAllowed:true});cat.step(1.45);});
      assert.equal(await page.evaluate(()=>buttons('#welcome-skip')),'welcome');
      if(language==='zh')await shot('hello-dark');
      await page.click('#welcome-skip');
      assert(await page.locator('#welcome').isHidden());
      assert.deepEqual(await page.evaluate(()=>[messages.filter(e=>e.onboarded).length,K.life.mem.wardrobe.collectedGlyphs]),[1,[]]);
    }
    await page.emulateMedia({colorScheme:'light'});
    await load();
    const all=process.argv.includes('--all');
    let n=0,low=1000,high=0;
    for(const width of all?[160,324,648]:[324]){
      await page.setViewportSize({width,height:Math.round(width*332/324)});
      for(const coat of all?await page.evaluate(()=>Object.keys(CatProfiles.names)):main){
        await page.evaluate(async coat=>{
          cat.options({coat,shopDecor:'lamp',wardrobe:'top',cup:true,festival:true});
          await K.cat.art.pending;
        },coat);
        for(const side of ['left','right']){
          const result=await page.evaluate(side=>{
            cat.reset();cat.state.nextAct=cat.state.nextBlink=cat.state.nextChatter=1e7;
            cat.step(.83);cat.peek(side);cat.step(.84);
            const bounds=size(side),x=side==='left'?16:innerWidth-16,y=innerHeight/2;
            return {...bounds,x,y,target:cat.hitTest(x,y,true),clear:cat.hitTest(x,innerHeight-3,true)};
          },side);
          const desc=JSON.stringify({width,coat,side,...result});
          assert(result.w>=54 && result.w<=75 && result.b<width*332/324-1 && result.t>1,desc);
          assert.equal(result.target,'peek',desc);
          assert.equal(result.clear,'none',desc);
          low=Math.min(low,result.w);high=Math.max(high,result.w);
          const show=out && width===324 && main.includes(coat);
          if(show)await shot(coat+'-'+side);
          const over=await page.evaluate(({x,y,side})=>{
            cat.cursor(x,y);cat.step(.08);cat.step(.46);
            return size(side);
          },{...result,side});
          assert(over.w>result.w+5 && over.w<result.w+33,desc+' hover '+JSON.stringify(over));
          if(show)await shot(coat+'-'+side+'-hover');
          const back=await page.evaluate(side=>{
            cat.peek(null);cat.step(.74);
            return {width:size(side).w,hat:K.cat.hatVisible,home:K.keyboard.group.visible};
          },side);
          assert(back.home && back.hat && back.width>width*.75,desc+' return');
          n++;
        }
      }
    }
    console.log('Peek samples',n,'width',low,high);
    await load();
    // Time both transitions on the actual animation clock. A cold WebGL
    // context can spend more than the whole transition compiling its first
    // shaders, and the rig intentionally clamps long frame deltas.
    const phases=await page.evaluate(()=>{
      cat.peek('left');
      cat.step(.65,100);
      const entering=cat.inspect().peek;
      cat.step(.04,100);
      const parked=cat.inspect().peek;
      cat.peek(null);
      cat.step(.59,100);
      const leaving=cat.inspect().peek;
      cat.step(.04,100);
      return [entering,parked,leaving,cat.inspect().peek];
    });
    assert.deepEqual(phases,[
      {moving:true,parked:false},{moving:false,parked:true},
      {moving:true,parked:false},{moving:false,parked:false}
    ],'enter in 650–690 ms and return in 590–630 ms');
    const timer=await page.evaluate(()=>{
      cat.peek('left');cat.step(.92);
      const total=K.life.mem.wardrobe.totalKeys;
      cat.key('KeyX',true);cat.key('KeyX',false);cat.mouseMove(400,150);cat.step(.25);
      const taps=K.life.mem.wardrobe.totalKeys-total;
      cat.setSecureInput(true);cat.key('KeyX',true);cat.key('KeyX',false);cat.step(.6);
      return [taps,K.life.mem.wardrobe.totalKeys-total,cat.inspect().hints.length];
    });
    assert.deepEqual(timer,[1,1,0]);
    await page.setViewportSize({width:324,height:332});
    await page.goto(url('index.html')+'?dev');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh && cat.state.ticks>=3);
    await page.evaluate(()=>cat.peek('left'));
    await page.waitForFunction(()=>cat.inspect().peek.parked, null, {timeout:8000});
    const rates=[];
    for(const hover of [false,true]){
      if(hover){
        await page.mouse.move(16,166);
        await page.waitForFunction(()=>cat.state.hit==='peek');
      }
      const sample=await page.evaluate(async hover=>{
        // Count the scene separately from the two actor-outline passes.
        const render=K.renderer.render.bind(K.renderer),start=performance.now(),ticks=cat.state.ticks;
        let draws=0,step=0;
        K.renderer.render=(world,lens)=>{if(world===K.scene)draws++;return render(world,lens);};
        const pointer=hover?setInterval(()=>cat.cursor(16+(step++%3),166),33):0;
        try{
          await new Promise(ok=>setTimeout(ok,1430));
          return {rate:draws*1000/(performance.now()-start),draws,ticks:cat.state.ticks-ticks,
            parked:cat.inspect().peek.parked,hit:cat.state.hit};
        }finally{clearInterval(pointer);K.renderer.render=render;}
      },hover);
      assert(sample.parked && (!hover||sample.hit==='peek'),'remains parked while hovering');
      assert.equal(sample.ticks,sample.draws,'native fps counts actual presentations');
      assert(sample.rate>0 && sample.rate<=16,'steady peek frame rate '+JSON.stringify(sample));
      rates.push(sample.rate.toFixed(1));
    }
    await page.mouse.click(16,166);
    await page.waitForFunction(()=>!cat.state.peek && !cat.inspect().peek.moving,null,{timeout:8000});
    assert.deepEqual(errors,[]);
    console.log('First run, privacy, first tile, naming, skip, timed entry and return passed. Idle/hover',rates.join('/'),'fps');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
