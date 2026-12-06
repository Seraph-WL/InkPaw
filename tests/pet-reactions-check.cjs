// Exercise the same input and settings methods invoked by both native hosts.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'../companion/web');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  try{
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:432,height:442},deviceScaleFactor:2});
    const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,route=>{network.push(route.request().url());return route.abort();});
    await page.addInitScript(()=>{
      // Observe generated PCM at its real Web Audio entry point.
      window.voiceBuffers=[];const make=AudioContext.prototype.createBufferSource;
      AudioContext.prototype.createBufferSource=function(){
        const node=make.call(this),start=node.start.bind(node);
        node.start=(...args)=>{if(node.buffer)voiceBuffers.push(node.buffer);return start(...args);};return node;
      };
    });
    await page.goto('file://'+path.join(web,'index.html')+'?dev&nopointer');
    await page.waitForFunction(()=>K.cat?.art.id==='inkpaw');
    const result=await page.evaluate(()=>{
      cat.freeze();
      const reports=[],ok=(v,name)=>{if(!v)throw Error(name);reports.push(name);};
      const reset=(other={})=>{cat.reset();cat.options({coat:'inkpaw',language:'zh',privacy:true,persist:true,sleepAfter:60,sound:false,festival:false,wardrobe:'none',keySound:'off',tune:{},...other});cat.step(.1);};
      const frame=()=>{K.renderer.render(K.scene,K.camera);return K.renderer.domElement.toDataURL();};
      const bounds=sprite=>{
        const p=sprite.position.clone().project(K.camera),z=-sprite.position.clone().applyMatrix4(K.camera.matrixWorldInverse).z,m=K.camera.projectionMatrix.elements;
        return {x:p.x,y:p.y,w:sprite.scale.x*m[0]/z,h:sprite.scale.y*m[5]/z};
      };
      reset();cat.step(7.2);
      ok(!!cat.inspect().speech,'静坐七秒出现日常短句');
      const bubble=K.scene.getObjectByName('petSpeech'),b=bounds(bubble),eye=K.cat.eyes[0].group.getWorldPosition(K.V()).project(K.camera);
      const withBubble=frame();bubble.visible=false;const withoutBubble=frame();bubble.visible=true;
      ok(withBubble!==withoutBubble && Math.abs(b.x)+b.w/2<=1 && Math.abs(b.y)+b.h/2<=1 && b.y-b.h/2>eye.y,'气泡留下像素、位于窗内和眼睛上方');
      cat.step(3.8);ok(!cat.inspect().speech,'气泡自行退场');
      reset();
      for(const [code,gap] of [['KeyQ',.07],['KeyW',.28],['KeyE',.12],['KeyR',.15],['KeyT',.08]]){
        cat.key(code,true);cat.step(.033);cat.key(code,false);cat.step(gap);
      }
      ok(!cat.inspect().cross,'五次间隔不均的轻敲不触发生气');
      for(let i=0;i<65&&!cat.state.cross;i++){
        cat.key('KeyF',true);cat.step(.03);cat.key('KeyF',false);cat.step(.05);
      }
      cat.mouseMove(380,120);cat.step(.13);
      const alertEar=cat.inspect().ear;
      ok(alertEar>.15,'快打先竖耳警觉');
      cat.step(.46);
      ok(cat.inspect().ear<alertEar-.12,'拍尾时耳朵跟着向外回摆');
      ok(cat.inspect().cross&&cat.inspect().angerMark && cat.inspect().speech==='慢一点嘛！'&&!cat.inspect().hints.length,'持续快打触发生气，快速晃鼠标及隐私模式仍可看见');
      const a=K.scene.getObjectByName('petAnger'),before=frame();a.visible=false;const after=frame();a.visible=true;
      ok(before!==after,'怒纹在渲染画面中可见');
      // Inspect the painted tail and eyelids over a full beat. Two isolated
      // samples can coincide on opposite sides of an otherwise visible swing.
      const art=K.cat.art.mesh,tail=art.getObjectByName('paintedTail'),start=tail.userData.tip.clone();
      let travel=0,squint=0;
      for(let i=0;i<36;i++){
        cat.step(1/60);
        travel=Math.max(travel,tail.userData.tip.distanceTo(start));
        squint=Math.max(squint,art.material.uniforms.poseL.value.z);
      }
      ok(travel>.12,'生气时原画尾尖有一次完整拍动 '+travel);
      ok(squint>.27,'生气时原画眼睑眯起 '+squint);
      cat.step(6.2);ok(!cat.state.cross,'生气在六秒后消退');
      for(let i=0;i<5;i++){cat.key('KeyQ',true);cat.step(.06);cat.key('KeyQ',false);cat.step(.06);}
      ok(!cat.state.cross && !cat.inspect().speech,'生气冷却期避免反复弹出');
      reset({tune:{annoyOn:false}});cat.sleepNow();cat.step(.16);cat.test('annoy');cat.step(.25);
      ok(!cat.inspect().asleep && cat.inspect().speech==='慢一点嘛！' && cat.inspect().angerMark,'单击可从睡眠和关闭自动生气的状态试动作');
      reset({language:'auto',systemLanguage:'ja'});cat.test('bubble');cat.step(.16);ok(/[ぁ-ん]/.test(cat.inspect().speech),'系统日语用于单击试气泡');
      reset();cat.mouseMove(380,35);cat.step(.1);ok(cat.inspect().speech==='那是什么？','快速晃鼠标引起好奇');
      reset();cat.pet(true,160);cat.step(1/60);ok(!cat.inspect().speech,'首次接触时没有提前索要下一次摸头');
      cat.pet(false);cat.step(.12);ok(!cat.inspect().speech,'短点没有触发邀请');
      cat.pet(true,160);cat.step(.8);ok(!cat.inspect().speech,'手仍按住时只表现享受');
      cat.pet(false);ok(cat.inspect().speech==='再摸一下。','一次持续抚摸结束后邀请再摸');
      reset();cat.state.nextBlink=cat.state.nextTwitch=cat.state.nextAct=1e6;
      const painted=K.cat.art.mesh,shoulder=painted.getObjectByName('paintedFin1');
      const pixels=v=>{v.project(K.camera);return {x:v.x*innerWidth/2,y:v.y*innerHeight/2};};
      const chest=()=>pixels(shoulder.getWorldPosition(K.V()));
      const eyeCenter=()=>{const v=K.V();K.cat.art.eyeCenter(v);return pixels(v);};
      const center=eyeCenter(),seat=chest(),hand=innerWidth/2+center.x+16;
      cat.cursor(hand,innerHeight/2-center.y);cat.mouseButton(true,0);cat.pet(true,hand);cat.step(.85);
      ok(chest().x>seat.x+4 && eyeCenter().x>center.x+6 && K.cat.head.rotation.z<-.13,'右侧摸头时肩膀与脸颊迎向手，头向手心歪');
      cat.cursor(hand-60,innerHeight/2-center.y);cat.mouseMove(-60,0);cat.step(.8);
      ok(chest().x<seat.x-4 && K.cat.head.rotation.z>.13,'同一轮抚摸中把手移到左边，转头换肩蹭');
      cat.step(.8);
      const heights=[];
      for(let i=0;i<30;i++){cat.step(.05);heights.push(chest().y);}
      ok(cat.state.purr>.8 && Math.max(...heights)-Math.min(...heights)>3,'呼噜期间原画胸口反复起伏');
      for(let i=0;i<240&&!cat.state.cross;i++)cat.step(1/60);
      const u=painted.material.uniforms,beforeTail=tail.userData.tip.clone();
      ok(cat.state.petting && cat.inspect().speech==='让我歇一下。' && cat.inspect().angerMark &&
        u.poseL.value.z<.5 && u.poseR.value.z<.5 && u.blush.value<.05 && cat.state.purr<.05,'长按拒绝的首个绘制帧已睁眼、收腮红并停止呼噜');
      cat.step(.4);
      ok(cat.state.petting && tail.userData.tip.distanceTo(beforeTail)>.04 && cat.state.lastSlam>cat.state.crossSince,'松手前原画尾尖已抬起并拍桌');
      cat.step(6.5);ok(!cat.state.cross && !cat.state.purr && cat.state.rub<.02,'持续按住同一次被拒绝的抚摸不会重新呼噜');
      cat.mouseButton(false,0);cat.pet(false);ok(!cat.inspect().speech,'被拒绝的抚摸结束后不再索摸');
      reset();K.reactToItem('food:fish');cat.step(.14);ok(cat.inspect().speech==='好香！','喂食后的动作');
      K.reactToItem('play:ball');cat.step(.24);ok(cat.inspect().speech==='接住啦！','逗玩后的动作');
      reset({persist:false});cat.step(8);ok(!cat.inspect().speech,'副宠避免自发重复说话');
      return reports;
    });
    const sounds=await page.evaluate(async()=>{
      cat.options({keySound:'off',keyVolume:.6,persist:true});
      const wait=ms=>new Promise(r=>setTimeout(r,ms)),captures=[];
      for(const coat of ['inkpaw','spaniel','deepseekChan']){
        cat.options({coat});const n=voiceBuffers.length;cat.test('voice');await wait(220);
        if(voiceBuffers.length!==n+1)throw Error('试听未产生音频 '+coat);
        const buf=voiceBuffers.at(-1),pcm=buf.getChannelData(0);let energy=0,peak=0,cross=0;
        for(let j=0;j<pcm.length;j++){const x=pcm[j];energy+=x*x;peak=Math.max(peak,Math.abs(x));if(j>0&&x*pcm[j-1]<0)cross++;}
        captures.push({duration:buf.duration,rms:Math.sqrt(energy/pcm.length),peak,cross});
      }
      cat.options({keySound:'laowu'});let n=voiceBuffers.length;
      cat.key('KeyH',true);cat.key('KeyH',false);cat.step(.22);await wait(120);const legacy=voiceBuffers.length===n+1;
      n=voiceBuffers.length;cat.options({laowuPair:true,groupSize:1});cat.options({groupSize:2});await wait(670);const pair=voiceBuffers.length===n+2;
      n=voiceBuffers.length;cat.options({persist:false});cat.test('voice');cat.key('KeyK',true);cat.key('KeyK',false);cat.step(.22);
      return {captures,legacy,pair,silent:voiceBuffers.length===n};
    });
    assert(sounds.legacy&&sounds.silent&&sounds.pair);assert.equal(new Set(sounds.captures.map(x=>x.cross)).size,3);
    assert(sounds.captures.every(x=>x.rms>.06&&x.peak<.9));
    if(process.env.PET_CONTACT_SHEET||process.env.PET_PORTRAITS){
      const pictures=await page.evaluate(async makePortraits=>{
        const breeds=CatProfiles.names;
        const portraits={},cols=4,cw=280,ch=251;
        const sheet=document.createElement('canvas');sheet.width=cols*cw;sheet.height=Math.ceil(Object.keys(breeds).length/cols)*ch;
        const g=sheet.getContext('2d');g.fillStyle='#f5f3ec';g.fillRect(0,0,sheet.width,sheet.height);
        const src=K.renderer.domElement,copy=document.createElement('canvas');copy.width=src.width;copy.height=src.height;
        const ctx=copy.getContext('2d',{willReadFrequently:true});
        function crop(){
          K.renderer.render(K.scene,K.camera);ctx.clearRect(0,0,copy.width,copy.height);ctx.drawImage(src,0,0);
          const pixels=ctx.getImageData(0,0,copy.width,copy.height).data;let l=copy.width,r=0,t=copy.height,b=0;
          for(let i=3;i<pixels.length;i+=4){if(pixels[i]<28)continue;const j=(i-3)/4,x=j%copy.width,y=Math.floor(j/copy.width);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
          if(r<=l||b<=t)throw Error('画面为空');return [l-2,t-2,r-l+5,b-t+5];
        }
        function assertArtwork(coat){ if(K.cat.art.id!==coat)throw Error('预设插画加载失败 '+coat); }
        function place(g,box,x,y,w,h){
          const scale=Math.min(w/box[2],h/box[3]);g.drawImage(copy,...box,x+(w-box[2]*scale)/2,y+(h-box[3]*scale)/2,box[2]*scale,box[3]*scale);
        }
        const outfitCoats={sprout:'inkpaw',pudding:'inkpaw',saturn:'inkpaw',sakura:'inkpaw',plaid:'ragdoll'};
        const entries=Object.entries(breeds);
        if(makePortraits)for(const item of Object.keys(outfitCoats))entries.push(['outfit-'+item,'']);
        for(const [i,[id,label]] of entries.entries()){
          cat.reset();const item=id.startsWith('outfit-')?id.slice(7):null;
          const coat=item?outfitCoats[item]:id;
          cat.options({coat,language:'zh',privacy:true,eye:'auto',persist:false,wardrobe:'none',style:'2d',board:'cream',hair:'auto',cup:true,role:'both'});await K.cat.art.pending;
          assertArtwork(coat);cat.state.nextBlink=cat.state.nextAct=1e6;cat.step(.32);
          if(item)K.cat.setOutfit(item);
          let box;
          if(!item){
            box=crop();const x=i%cols*cw,y=Math.floor(i/cols)*ch;g.fillStyle=i%2===0?'#f6f4ed':'#eeeee8';g.fillRect(x,y,cw,ch);
            place(g,box,x+12,y+8,cw-24,ch-46);g.fillStyle='#383e39';g.font='500 20px "PingFang SC",sans-serif';g.textAlign='center';g.fillText(label,x+cw/2,y+ch-12);
          }
          if(!makePortraits)continue;
          const masked=[];
          // Render the same complete character for the picker and for outfit previews.
          const characterObjects=new Set(K.cat.portraitRoots);
          const partOfCharacter=node=>characterObjects.has(node);
          for(const o of K.scene.children){
            let keep=partOfCharacter(o);o.traverse(n=>{if(partOfCharacter(n))keep=true;});
            if(o.visible&&!keep){masked.push(o);o.visible=false;}
          }
          box=crop();const thumb=document.createElement('canvas');thumb.width=240;thumb.height=item?172:204;
          place(thumb.getContext('2d'),box,7,4,226,thumb.height-8);portraits[id]=thumb.toDataURL().split(',')[1];
          for(const o of masked)o.visible=true;
        }
        return {portraits,sheet:sheet.toDataURL().split(',')[1]};
      },Boolean(process.env.PET_PORTRAITS));
      if(process.env.PET_PORTRAITS){
        const dir=process.env.PET_PORTRAIT_DIR||path.join(web,'portraits');
        fs.mkdirSync(dir,{recursive:true});
        for(const [id,data] of Object.entries(pictures.portraits))fs.writeFileSync(path.join(dir,id+'.png'),Buffer.from(data,'base64'));
      }
      if(process.env.PET_CONTACT_SHEET)fs.writeFileSync(process.env.PET_CONTACT_SHEET,Buffer.from(pictures.sheet,'base64'));
    }
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log(result.join('\n'));console.log('三种动物试听、旧键音与双宠应答、静音副宠，通过真实 Web Audio',sounds.captures);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
