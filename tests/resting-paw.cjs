// Compare the planted wrist and toes with the same rendered frame before its neighbour's
// body mask is applied. This catches a missing painted paw even when both joints are correct.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:328,height:334}});
    const dir=process.env.PET_WEB||path.join(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(dir,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step&&K.cat.art.id==='inkpaw');
    for(const width of [328,160]){
      await page.setViewportSize({width,height:Math.round(width*334/328)});
      const results=await page.evaluate(async()=>{
        cat.freeze();K.resize();
        const canvas=document.createElement('canvas');canvas.width=innerWidth;canvas.height=innerHeight;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        function read(x,y,w,h,scene=K.scene){
          K.renderer.render(scene,K.camera);ctx.clearRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(K.renderer.domElement,0,0,canvas.width,canvas.height);return ctx.getImageData(x,y,w,h).data;
        }
        // This patch lies on InkPaw’s white upper arm where it crosses the black
        // flank on the way to the mouse. A translucent joint makes it turn grey.
        cat.reset();cat.options({coat:'inkpaw',wardrobe:'none',festival:false,collar:'none',persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.step(.65);cat.mouseMove(-210,-40);cat.cursor(-560,25);
        const arm=K.cat.art.mesh.getObjectByName('paintedFin0'),mat=arm.material;
        const frame=()=>read(0,0,innerWidth,innerHeight);
        const solid=mat.clone();
        solid.fragmentShader='uniform sampler2D art; varying vec2 imageUV; void main(){gl_FragColor=texture2D(art,vec2(imageUV.x,1.-imageUV.y));}';
        let samples=0,dimmed=0;
        // As the chest shifts the arm crosses the flank earlier in the arc.
        // Exposed white fur must also stay opaque against the transparent desk.
        for(const dt of [.12,.06,.06,.16]){
          cat.step(dt);const actualArm=frame();
          arm.visible=false;const underneath=frame();arm.visible=true;
          // The Blender sleeve is a closed mesh. Compare the same visible faces
          // when it takes over from the double-sided seated illustration.
          solid.side=mat.side;
          arm.material=solid;const fullyPainted=frame();arm.material=mat;
          for(let i=0;i<actualArm.length;i+=4){
            const onDark=underneath[i+3]>245 && underneath[i]<65;
            if(!onDark && underneath[i+3]>12)continue;
            if(fullyPainted[i+3]<249||fullyPainted[i]<242||fullyPainted[i+1]<235)continue;
            samples++;
            if(fullyPainted[i]-actualArm[i]>17 || fullyPainted[i+3]-actualArm[i+3]>17)dimmed++;
          }
        }
        solid.dispose();
        if(samples<5||dimmed>Math.max(1,.04*samples))throw Error('Dimmed white shoulder at '+innerWidth+'px: '+dimmed+'/'+samples);
        const results=[];
        for(const [coat,meta] of Object.entries(PET_ART)){
          if(!meta.anatomy)continue;
          cat.reset();cat.options({coat,wardrobe:'none',festival:false,collar:'none',persist:false,tune:{nightOn:false}});
          await K.cat.art.pending;
          cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;cat.step(.65);
          const art=K.cat.art.mesh,displacement=art.material.uniforms.displacement.value;
          function sample(moving){
            const still=1-moving,part=art.getObjectByName('paintedFin'+still);
            const toe=part.localToWorld(part.userData.tip.clone()).project(K.camera);
            const x=Math.round((toe.x+1)*canvas.width/2),y=Math.round((1-toe.y)*canvas.height/2);
            const radius=Math.max(2,Math.round(canvas.width*.013));
            const w=radius*2+1,h=radius*3+1,clip=[x-radius,y-radius*2,w,h];
            const weight=displacement.getComponent(moving);
            // Both arms articulate over a shifting pelvis during a mouse grip.
            // A key strike still leaves the opposite paw on the seated layer.
            const support=displacement.getComponent(still);
            if(weight<.96||(moving===0?support<.96:support>.01))throw Error(coat+' at '+innerWidth+'px, moving paw '+moving+', layer weights '+displacement.toArray()+', scene '+cat.state.scene?.kind+', act '+cat.state.act?.kind);
            const actual=read(...clip);
            displacement.setComponent(moving,0);
            const expected=read(...clip);displacement.setComponent(moving,weight);
            // A replanted toe now overlaps the old, seated paw. Its silhouette
            // edge blends with that background. Check the fully painted interior.
            let mask=null;
            if(support>.96){
              const solo=new THREE.Scene(),pad=part.clone(false);
              pad.matrixAutoUpdate=false;pad.matrix.copy(part.matrixWorld);solo.add(pad);
              mask=read(...clip,solo);
            }
            let changed=0,visible=0,interior=0;
            for(let i=0;i<actual.length;i+=4){
              if(expected[i+3]>180)visible++;
              if(mask && mask[i+3]<248)continue;
              interior++;
              if([0,1,2,3].some(k=>Math.abs(actual[i+k]-expected[i+k])>8))changed++;
            }
            if(interior<w*h*.32 || visible<w*h*.5||changed>interior*.035)
              throw Error(coat+' '+canvas.width+'px: moving paw '+moving+' changed '+changed+'/'+(w*h)+' planted-paw pixels, visible='+visible);
            return changed;
          }
          cat.mouseMove(-210,-40);cat.cursor(-560,25);cat.step(.4);sample(0);
          cat.mouseMove(680,35);cat.cursor(1020,50);cat.step(.45);sample(0);
          cat.step(1.8);cat.key('KeyA',true);cat.step(.26);sample(1);cat.key('KeyA',false);
          results.push(coat);
        }
        return results;
      });
      assert(results.includes('ragdoll')&&results.includes('black')&&results.length>=16);
      console.log(width+'px · '+results.length+' cats, left/right mouse reach and opposite-key strike');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
