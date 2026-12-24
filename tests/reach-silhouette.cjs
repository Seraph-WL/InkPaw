// Measure the rendered contour when the original body/tail overlap opens, and
// the spacing of the shoulders and ribs through an actual mouse reach.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('./chromium-file-scene.cjs');

(async () => {
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:328,height:334}});
    const root=process.env.INKPAW_TEST_WEB || process.env.PET_WEB || path.join(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const coats=process.argv.includes('--all')
      ? await page.evaluate(()=>['inkpaw',...Object.keys(K.catCoatArt.profiles)])
      : ['inkpaw','ragdoll','maine','silver'];
    for (const coat of coats) {
      const result=await page.evaluate(async coat=>{
        cat.freeze();cat.reset();cat.options({coat,collar:'none',wardrobe:'none',persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e7;cat.step(.7);
        const art=K.cat.art.mesh,node=name=>art.getObjectByName(name);
        if(!node('InkPawRig'))throw Error('Expected the full rig for '+coat);
        const tail=node('Tail');
        // Sample the actual ribcage just over each scapula and below the neck.
        // The independently sliding scapula bones are part of the forelegs.
        const torso=node('Torso');
        function closestRib(x,y,z){
          const pos=torso.geometry.attributes.position,target=K.V(x,y,z),p=K.V();
          let best=Infinity,index;
          for(let i=0;i<pos.count;i++){
            const d=p.fromBufferAttribute(pos,i).distanceToSquared(target);
            if(d<best){best=d;index=i;}
          }
          return index;
        }
        const ribs=[closestRib(-.36,1.13,.27),closestRib(.36,1.13,.27),closestRib(0,1.50,.33)];
        function measureChest(){
          const [l,r,neck]=ribs.map(i=>torso.localToWorld(torso.boneTransform(i,K.V())));
          return [l.distanceTo(neck),r.distanceTo(neck),l.distanceTo(r),Math.atan2(r.y-l.y,r.x-l.x)];
        }
        function headRoll(){
          const [left,right]=['R','L'].map(s=>node('Ear.'+s).getWorldPosition(K.V()).project(K.camera));
          return Math.atan2((right.y-left.y)*innerHeight,(right.x-left.x)*innerWidth);
        }
        const rest=measureChest(),headRest=headRoll();let error=0,maxRoll=0,headTilt=0;
        cat.mouseMove(-220,-35);cat.mouseButton(true,0);
        for(let i=0;i<32;i++){
          cat.step(1/60);const grip=measureChest();
          for(let k=0;k<3;k++)error=Math.max(error,Math.abs(grip[k]/rest[k]-1));
          maxRoll=Math.max(maxRoll,Math.abs(grip[3]-rest[3])*180/Math.PI);
          headTilt=Math.max(headTilt,Math.abs(headRoll()-headRest)*180/Math.PI);
        }
        const [upper,joint,pad]=['ForeUpper.R','ForeLower.R','ForePaw.R'].map(n=>node(n).getWorldPosition(K.V()));
        const elbow=upper.sub(joint).angleTo(pad.sub(joint))*180/Math.PI;
        cat.mouseButton(false,0);cat.step(2);
        const width=656,height=668,rt=new THREE.WebGLRenderTarget(width,height);
        const rgba=new Uint8Array(width*height*4),renderer=K.renderer;
        function read(mesh){
          const scene=new THREE.Scene();
          // The GLB has one screen-space border drawn from the combined
          // depth mask. Isolate the requested surfaces in that real pass.
          const surfaces=K.cat.art.hitMeshes,show=surfaces.map(m=>m.visible);
          if(mesh!==art)for(const part of surfaces)part.visible=part===mesh;
          scene.autoUpdate=false;scene.children=[...(mesh===art?surfaces:[mesh]),node('InkPawSilhouette')];
          renderer.setRenderTarget(rt);renderer.render(scene,K.camera);
          renderer.readRenderTargetPixels(rt,0,0,width,height,rgba);renderer.setRenderTarget(null);
          surfaces.forEach((m,i)=>m.visible=show[i]);
        }
        const screenY=v=>(v.project(K.camera).y+1)*height/2;
        // Sample horizontal scanlines on the exposed flank. Reject small stray
        // hairs, then look for the pale stroke on the opaque edge of the fur.
        function coverage(from,to,side){
          let lit=0,total=0;
          for(let y=Math.ceil(from);y<to;y++){
            let span=0,edge=-1;
            for(let col=0;col<width;col++){
              const x=side>0?width-1-col:col,at=(width*y+x)*4;
              if(rgba[at+3]<128){span=0;continue;}
              if(++span===8){edge=x+side*7;break;}
            }
            if(edge<0)continue;
            let pale=false;
            for(let n=0;n<4;n++){
              const at=4*(y*width+edge-side*n),alpha=rgba[at+3];
              if(Math.min(rgba[at],rgba[at+1],rgba[at+2])*255/Math.max(alpha,1)>184)pale=true;
            }
            total++;if(pale)lit++;
          }
          return total?lit/total:0;
        }
        read(tail);
        let lo=height,hi=0;
        for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>200){const y=Math.floor(i/4/width);lo=Math.min(lo,y);hi=Math.max(hi,y);}
        const innerTail=coverage(lo+.13*(hi-lo),lo+.59*(hi-lo),-1);
        let flank=1;
        cat.key('Space',true);
        for(let i=0;i<15;i++){
          if(i===10)cat.key('Space',false);
          cat.step(1/30);
          read(node('Torso'));
          const bottom=screenY(node('Pelvis').getWorldPosition(K.V()));
          const top=screenY(node('Chest').getWorldPosition(K.V()));
          flank=Math.min(flank,coverage(bottom,top,1));
          read(art);flank=Math.min(flank,coverage(bottom,top,1));
        }
        rt.dispose();return {error,maxRoll,elbow,headTilt,innerTail,flank};
      },coat);
      console.log(coat,result);
      assert(result.error<.013 && result.maxRoll>3 && result.maxRoll<7.5,coat+' ribcage deformed during reach');
      if(coat==='inkpaw')assert(result.maxRoll>=6 && result.elbow>110 && result.elbow<155,'mouse grip needs a lean and bent elbow');
      if(coat==='inkpaw')assert(result.headTilt<7.5,'head tipped sideways over the mouse');
      assert(result.innerTail>.84 && result.flank>.87,coat+' exposed sticker edge is broken');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
