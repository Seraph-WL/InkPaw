// Inspect the textures and skinned vertices drawn by the desktop camera at contact.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const width=360, height=368;
    const page=await browser.newPage({viewport:{width,height}});
    await page.goto(pathToFileURL(path.join(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    const result=await page.evaluate(async ({width,height})=>{
      const rt=new THREE.WebGLRenderTarget(width,height), scene=new THREE.Scene();
      const renderer=K.renderer, project=v=>{v.project(K.camera);return [(1+v.x)*width/2,(1+v.y)*height/2];};
      function pixels(mesh){
        const copy=new THREE.Mesh(mesh.geometry,mesh.material);
        copy.matrixAutoUpdate=false;copy.matrix.copy(mesh.matrixWorld);scene.add(copy);
        const out=new Uint8Array(width*height*4);
        renderer.setRenderTarget(rt);renderer.render(scene,K.camera);
        renderer.readRenderTargetPixels(rt,0,0,width,height,out);renderer.setRenderTarget(null);scene.remove(copy);
        return out;
      }
      cat.freeze();
      const rows=[];
      for(const code of ['KeyG','KeyQ','F1','Numpad1']){
        cat.reset();cat.options({coat:'inkpaw',deskKit:{layout:'108'},persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=1e7;cat.step(.55);
        const art=K.cat.art.mesh, eye=K.V(), key=K.keyboard.resolve(code);
        K.cat.art.eyeCenter(eye);const face=project(eye);
        cat.key(code,true);
        for(let i=0;i<18 && !key.down;i++)cat.step(1/120);
        const first=cat.inspect(), idx=first.paws.L.key===code?0:1;
        const arm=art.getObjectByName('paintedFin'+idx);
        const [x,y]=project(K.keyboard.keyTop(key,K.V())).map(Math.round);
        const [sx,sy]=project(arm.getWorldPosition(K.V()));
        const skin=pixels(arm),body=pixels(art);
        let padInk=0,jointOverlap=0;
        for(let yy=0;yy<height;yy++)for(let xx=0;xx<width;xx++){
          const i=(yy*width+xx)*4;
          if(skin[i+3]<180)continue;
          if(Math.abs(xx-x)<=2 && Math.abs(yy-y)<=2)padInk++;
          if(body[i+3]>205 && Math.hypot(xx-sx,yy-sy)<30)jointOverlap++;
        }
        K.cat.art.eyeCenter(eye);const now=project(eye);
        rows.push({code,contact:key.down,skinned:!!arm.userData.reachJoints,padInk,jointOverlap,
          faceTravel:Math.hypot(now[0]-face[0],now[1]-face[1])});
        cat.key(code,false);cat.step(.65);
      }
      rt.dispose();return rows;
    },{width,height});
    console.log(result);
    for(const row of result){
      assert(row.contact && row.skinned,row.code+' did not use the Blender foreleg at contact');
      assert(row.padInk>=12,row.code+' has a switch without an opaque painted pad');
      assert(row.jointOverlap>=20,row.code+' foreleg does not overlap the painted shoulder');
    }
    assert(result[0].faceTravel<8,'a single G moved the face more than eight desktop pixels');
    // Compare the actual projected joints, from a settled seat to the next
    // settled seat. The F row is on the far right of a cat-facing 108-key desk.
    const edges=await page.evaluate(async()=>{
      const results=[];
      for(const code of ['F1','NumpadEnter']){
        cat.reset();cat.options({coat:'inkpaw',deskKit:{layout:'108'},persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e7;cat.step(.65);
        const mesh=K.cat.art.mesh,cap=K.keyboard.resolve(code);
        const limbs=[0,1].map(i=>mesh.getObjectByName('paintedFin'+i));
        const px=v=>{v.project(K.camera);return new THREE.Vector2(v.x*innerWidth/2,v.y*innerHeight/2);};
        const toes=limbs.map(m=>px(m.localToWorld(m.userData.tip.clone())));
        const roots=limbs.map(m=>px(m.getWorldPosition(K.V())));
        const aim=px(K.keyboard.keyTop(cap,K.V()));
        const side=toes[1].distanceTo(aim)<toes[0].distanceTo(aim)?1:0;
        const arm=limbs[side],support=limbs[1-side];
        const shoulder=()=>px(arm.getWorldPosition(K.V()));
        const pad=m=>px(m.localToWorld(m.userData.tip.clone()));
        let firstShift=0,drift=0,bend=0,peak=0,braced=false,landedAt=0;
        cat.key(code,true);
        for(let n=0;n<21;n++){
          cat.step(1/60);
          const shift=shoulder().distanceTo(roots[side]);peak=Math.max(peak,shift);
          drift=Math.max(drift,pad(support).distanceTo(toes[1-side]));
          if(n===0)firstShift=shift;
          if(cap.down && !landedAt){
            const [s,e,w]=arm.userData.reachJoints.map(v=>px(mesh.localToWorld(v.clone())));
            const axis=w.sub(s);bend=Math.abs(e.sub(s).cross(axis))/axis.length();
            braced=!!support.userData.reachJoints && support.visible;
            landedAt=n+1;
          }
        }
        const contact=pad(arm),loaded=shoulder();
        cat.key(code,false);
        let lift=0,recoil=0;
        for(let n=0;n<64;n++){
          cat.step(1/60);
          drift=Math.max(drift,pad(support).distanceTo(toes[1-side]));
          if(n===3){lift=pad(arm).y-contact.y;recoil=shoulder().distanceTo(loaded);}
        }
        results.push({code,firstShift,peak,braced,landedAt,bend,drift,lift,recoil,
          home:pad(arm).distanceTo(toes[side]),released:!cap.down});
      }
      return results;
    });
    for(const row of edges){
      console.log(row);
      assert(row.landedAt>0 && row.landedAt<=14 && row.released,row.code+' missed its strike');
      assert(row.firstShift<7 && row.peak>16,row.code+' needs a progressive shoulder lead');
      assert(row.braced && row.drift<1.6,row.code+' support paw lost its footing');
      assert(row.bend>12,row.code+' straightened the projected elbow at contact');
      assert(row.lift>4 && row.recoil<row.lift*.7,row.code+' unloaded the shoulder before lifting the pad');
      assert(row.home<2,row.code+' did not plant the working paw back under the breast');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
