// Render the real head material in bind coordinates so breathing, gaze and
// changing hair silhouettes cannot move a cheek between the two exposures.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');

async function sample(){
  cat.freeze();
  cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
  const render=K.renderer.render.bind(K.renderer);
  K.renderer.render=()=>{};
  const width=384,height=96,scale=192;
  K.renderer.setPixelRatio(1);
  K.renderer.setSize(width,height,false);
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const lens=new THREE.OrthographicCamera(-1,1,.25,-.25,.1,20);
  const rows=[];
  for(const id of 'inkpaw black white orange tuxedo grey calico golden shaded silver lihua linuBrown linuGold ragdoll maine siamese devon spaniel'.split(' ')){
    cat.options({coat:id,privacy:true,persist:false,tune:{nightOn:false}});
    await K.cat.art.pending;
    if(K.cat.art.error||K.cat.art.id!==id)throw Error('Unable to load '+id);
    cat.step(.77);cat.step(.24);
    const head=K.cat.art.mesh.getObjectByName('Head Mesh');
    const scene=new THREE.Scene();
    // Use the original geometry and shader. Keep ears, whiskers and
    // other occluders out of the way, including the spaniel's long ears.
    scene.add(new THREE.Mesh(head.geometry,head.material));
    const views=[0,90,-90,180];
    function shoot(angle){
      const radians=angle*Math.PI/180;
      lens.position.set(10*Math.sin(radians),1.78,10*Math.cos(radians));
      lens.lookAt(0,1.78,0);
      render(scene,lens);
      ctx.clearRect(0,0,width,height);
      ctx.drawImage(K.renderer.domElement,0,0);
      return ctx.getImageData(0,0,width,height).data;
    }
    const pair=[views.map(shoot)];
    cat.pet(true,innerWidth/2);cat.step(.35);
    if(K.cat.blushMat.opacity<.7)throw Error(id+' missing blush during petting');
    pair.push(views.map(shoot));
    cat.pet(false);cat.step(1);
    for(const [k,angle] of views.entries()){
      const a=pair[0][k],b=pair[1][k];
      let left=0,right=0,spill=0;
      for(let i=0;i<a.length;i+=4){
        if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))<6)continue;
        const x=((i>>2)%width+.5-width/2)/scale;
        if(x<0)left++;else right++;
        // In either profile x is the signed depth in the head. The
        // ear base and the entire rear half of the skull must stay clean.
        if(angle===180||(angle===90&&x>-.40)||(angle===-90&&x<.40))spill++;
      }
      rows.push({id,angle,left,right,spill});
    }
  }
  return rows;
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:384,height:384}});
    await page.addInitScript(()=>{
      let seed=241;
      performance.now=()=>400;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const rows=await page.evaluate(sample);
    assert.deepEqual(errors,[]);
    assert.equal(rows.length,18*4);
    for(const {id,angle,left,right,spill} of rows){
      if(!angle)assert(Math.min(left,right)>48,id+' lost blush on a cheek');
      if(Math.abs(angle)===90)assert(left+right>9,id+' missing side colour at '+angle);
      assert.equal(spill,0,id+' blush wraps behind the cheek at '+angle);
    }
    console.log(rows.length,'views of 17 cats and one dog at rest and during petting');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
