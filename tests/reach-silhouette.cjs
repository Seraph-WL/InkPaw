// Measure the rendered contour when the original body/tail overlap opens, and
// the spacing of the shoulders and ribs through an actual mouse reach.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:328,height:334}});
    const root=process.env.PET_WEB || path.join(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    for (const coat of ['inkpaw','ragdoll','silver']) {
      const result=await page.evaluate(async coat=>{
        cat.freeze();cat.reset();cat.options({coat,collar:'none',wardrobe:'none',persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.state.nextAct=cat.state.nextBlink=cat.state.nextTwitch=1e7;cat.step(.7);
        const art=K.cat.art.mesh,tail=art.getObjectByName('paintedTail'),meta=PET_ART[coat];
        const [left,right]=['paintedFin0','paintedFin1'].map(n=>art.getObjectByName(n));
        const verts=art.geometry.attributes.position,uv=art.geometry.attributes.uv;
        const pointAt=(x,y)=>{
          let closest=0,min=Infinity;
          for(let i=0;i<uv.count;i++){
            const d=(uv.getX(i)-x)**2+(1-uv.getY(i)-y)**2;
            if(d<min){closest=i;min=d;}
          }
          return art.localToWorld(K.V().fromBufferAttribute(verts,closest));
        };
        function measureChest(){
          const l=left.getWorldPosition(K.V()),r=right.getWorldPosition(K.V());
          const neck=pointAt(meta.neck[0],meta.neck[1]+.10);
          return [l.distanceTo(neck),r.distanceTo(neck),l.distanceTo(r),Math.atan2(r.y-l.y,r.x-l.x)];
        }
        const rest=measureChest();let error=0,maxRoll=0;
        cat.mouseMove(-220,-35);cat.mouseButton(true,0);
        for(let i=0;i<32;i++){
          cat.step(1/60);const grip=measureChest();
          for(let k=0;k<3;k++)error=Math.max(error,Math.abs(grip[k]/rest[k]-1));
          maxRoll=Math.max(maxRoll,Math.abs(grip[3]-rest[3])*180/Math.PI);
        }
        cat.mouseButton(false,0);cat.step(2);
        const width=656,height=668,rt=new THREE.WebGLRenderTarget(width,height);
        const rgba=new Uint8Array(width*height*4),renderer=K.renderer;
        function read(mesh,rim){
          const scene=new THREE.Scene(),flat=new THREE.Mesh(mesh.geometry,mesh.material);
          flat.matrixAutoUpdate=false;flat.matrix.copy(mesh.matrixWorld);flat.renderOrder=mesh.renderOrder;
          const edge=mesh.getObjectByName(rim);
          if(edge)flat.add(edge.clone(false));
          scene.add(flat);renderer.setRenderTarget(rt);renderer.render(scene,K.camera);
          renderer.readRenderTargetPixels(rt,0,0,width,height,rgba);renderer.setRenderTarget(null);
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
        read(tail,'tailOutline');
        let lo=height,hi=0;
        for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>200){const y=Math.floor(i/4/width);lo=Math.min(lo,y);hi=Math.max(hi,y);}
        const innerTail=coverage(lo+.13*(hi-lo),lo+.59*(hi-lo),-1);
        let flank=1;
        cat.key('Space',true);
        for(let i=0;i<15;i++){
          if(i===10)cat.key('Space',false);
          cat.step(1/30);
          read(art,'flankOutline');
          const bottom=screenY(pointAt(.72,meta.tail.base[1]-.035));
          const top=screenY(pointAt(.72,Math.min(meta.tail.base[1]-.12,meta.tail.tip[1]+.035)));
          flank=Math.min(flank,coverage(bottom,top,1));
        }
        rt.dispose();return {error,maxRoll,innerTail,flank};
      },coat);
      console.log(coat,result);
      assert(result.error<.013 && result.maxRoll>3 && result.maxRoll<7.5,coat+' ribcage deformed during reach');
      assert(result.innerTail>.84 && result.flank>.87,coat+' exposed sticker edge is broken');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
