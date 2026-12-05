// Capture the exact chin-down drawing in pose coordinates, without the desktop or its furniture.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:328,height:334}});
    await page.goto(pathToFileURL(path.resolve('companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    for(const id of process.argv.slice(2)){
      const data=await page.evaluate(async id=>{
        cat.freeze();cat.reset();cat.options({coat:id,collar:'none',wardrobe:'none',festival:false,whiskers:true,persist:false});
        await K.cat.art.pending;await K.cat.art.prepareRest();cat.test('sleeping');cat.step(5.8);
        const m=K.cat.art.mesh.getObjectByName('restingDrawing');
        const meta=K.cat.art.mesh.getObjectByName('settlingDrawing').material.uniforms.art.value.image.poseRegistration.pose;
        const [ox,oy]=meta.paws[0],unit=meta.width/720;
        const cam=new THREE.OrthographicCamera(-ox*unit,(720-ox)*unit,oy*unit,(oy-360)*unit,.1,10);cam.position.z=2;
        const sc=new THREE.Scene();const clone=m.clone(false);clone.matrixAutoUpdate=false;clone.matrix.identity();sc.add(clone);
        const r=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});r.setSize(1440,720);r.render(sc,cam);
        const image=r.domElement.toDataURL().split(',')[1];r.dispose();r.forceContextLoss();
        const pos=m.geometry.attributes.position,{widthSegments:cols,heightSegments:rows}=m.geometry.parameters;
        function pin([px,py]){
          const x=px/720*cols,y=py/360*rows,i=Math.min(cols-1,Math.floor(x)),j=Math.min(rows-1,Math.floor(y));
          const a=j*(cols+1)+i,b=a+cols+1,d=a+1,fx=x-i,fy=y-j,upper=fx+fy<=1;
          const v=K.V(),temp=K.V();
          for(const [k,w] of [[upper?a:b+1,upper?1-fx-fy:fx+fy-1],[b,upper?fy:1-fx],[d,upper?fx:1-fy]])
            v.addScaledVector(temp.fromBufferAttribute(pos,k),w);
          return [Math.round(ox+v.x/unit),Math.round(oy-v.y/unit)];
        }
        const points={eyeL:meta.eyes[0],eyeR:meta.eyes[1],mouth:meta.mouth,crown:meta.crown,neck:meta.neck,
          earL:meta.ears[0],earR:meta.ears[1],pawL:meta.paws[0],pawR:meta.paws[1],flank:meta.flank,tip:meta.tip,tail:meta.tail};
        return {image,points:Object.fromEntries(Object.entries(points).map(([k,v])=>[k,pin(v)]))};
      },id);
      fs.writeFileSync(path.resolve('assets/pose-sources',id+'-chin.png'),Buffer.from(data.image,'base64'));
      if(process.env.PIN_DIR)fs.writeFileSync(path.resolve(process.env.PIN_DIR,id+'-pins.json'),JSON.stringify(data.points));
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
