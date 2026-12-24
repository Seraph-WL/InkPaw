// Render the irises alone, then with the face at exactly the same pose.
// Blue pixels lost to the dark mask reveal an iris sinking through the skin.
'use strict';
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.addInitScript(()=>{let seed=714;Math.random=()=>(seed=seed*48271%2147483647)/2147483647;});
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.inspect && K.cat.art.id==='inkpaw');
    const result=await page.evaluate(async()=>{
      Object.defineProperty(performance,'now',{value:()=>120000});cat.freeze();K.resize();
      const render=K.renderer.render;
      K.renderer.render=(scene,view)=>scene===K.scene?scene.updateMatrixWorld(true):render.call(K.renderer,scene,view);
      cat.reset();cat.options({coat:'siamese',festival:false,wardrobe:'none',privacy:true,persist:false,tune:{nightOn:false}});
      await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;cat.step(.5);
      const art=K.cat.art.mesh,node=name=>art.getObjectByName(name),head=node('Head'),eye=node('Eye.R');
      const skeleton=eye.skeleton,index=skeleton.bones.indexOf(head);
      const pivot=K.V(),sides=['R','L'].map(side=>node('Eye.'+side));
      for(const e of sides)pivot.addScaledVector(new THREE.Box3().setFromBufferAttribute(e.geometry.attributes.position).getCenter(K.V()),.5);
      const original=K.cat.currentDefinition('siamese');
      const target=K.V();K.cat.art.eyeCenter(target);target.project(K.camera);
      const tx=(1+target.x)*innerWidth/2,ty=(1-target.y)*innerHeight/2;
      const n=396,rt=new THREE.WebGLRenderTarget(n,n),rgba=new Uint8Array(n*n*4);
      const frame=new THREE.OrthographicCamera(-.395,.395,.395,-.395,.18,8);
      K.renderer.setPixelRatio(1);K.renderer.setClearColor(0xf3ebdd,1);
      const irises=['R','L'].map(side=>node('Iris.'+side));for(const e of irises)e.layers.enable(27);
      function capture(layer){
        frame.layers.set(layer);K.renderer.setRenderTarget(rt);render.call(K.renderer,K.scene,frame);
        K.renderer.readRenderTargetPixels(rt,0,0,n,n,rgba);K.renderer.setRenderTarget(null);
        return rgba.slice();
      }
      const blue=(a,i)=>a[i+2]>a[i]+35&&a[i+2]>a[i+1]+13;
      const ink=(a,i)=>a[i]<90&&a[i+1]<90&&a[i+2]<90;
      const rows=[];
      for(let step=0;step<=10;step++){
        const eyes=(80+step*5)/100;
        cat.reset();cat.options({coat:'custom',custom:{definition:{...original,shape:{...original.shape,eyes}}},persist:false});
        await K.cat.art.pending;
        if(K.cat.art.mesh!==art)throw Error('loaded new rig');
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;cat.step(.5);
        const results={eyes};
        for(const [key,x,y] of [['down',tx,1500],['up',tx,-1500],['right',1600,ty],['left',-1600,ty],['diagonal',1290,1560]]){
          cat.cursor(x,y);cat.step(.45);
          const transform=eye.matrixWorld.clone().multiply(eye.bindMatrixInverse).multiply(head.matrixWorld)
            .multiply(skeleton.boneInverses[index]).multiply(eye.bindMatrix);
          const at=pivot.clone().applyMatrix4(transform);
          frame.position.copy(at).addScaledVector(K.V(0,0,1).transformDirection(transform),3);
          frame.up.set(0,1,0).transformDirection(transform);frame.lookAt(at);
          const a=capture(27),b=capture(0),loss=[0,0],count=[0,0];
          for(let y=0;y<n;y++)for(let x=0;x<n;x++){
            const i=(y*n+x)*4,side=x<n/2?0:1;
            if(blue(a,i)){count[side]++;if(ink(b,i))loss[side]++}
          }
          if(Math.min(...count)<500)throw Error('low blue sample '+count);
          if(Math.max(...loss)>2)throw Error('Siamese '+eyes+' '+key+' iris coverage lost '+loss);
          results[key]=loss.join('/');
        }
        rows.push(results);
      }
      for(const e of irises)e.layers.disable(27);rt.dispose();
      K.renderer.render=render;
      return rows;
    });
    console.table(result);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
