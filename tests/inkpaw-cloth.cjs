// Exercise real wardrobe changes and check the fitted surface against the
// current skinned torso, including turns re-rendered on a frozen frame.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:480,height:490}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      let seed=137;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step && K.cat?.art?.mesh?.name==='InkPawFullFigure');
    await page.evaluate(require('./full-figure-review/contact-probe.cjs'));
    const report=await page.evaluate(async()=>{
      cat.freeze();
      cat.options({coat:'inkpaw',persist:true,wardrobe:'none',festival:false,collar:'red',role:'both',sleepAfter:120});
      cat.memory({v:1,days:{},lastSeen:Date.now(),wardrobe:{totalKeys:30000,owned:['apron','sailor']}});
      await K.cat.art.pending;
      const node=name=>K.cat.art.mesh.getObjectByName(name);
      const torso=node('Torso'),anchor=K.shopItems.outfitAnchor;
      const check=(ok,msg)=>{if(!ok)throw Error(msg);};
      const report=[];
      for(const id of ['sailor','apron']){
        cat.reset();cat.options({wardrobe:id});cat.step(1);
        const cloth=anchor.getObjectByName('InkPaw cloth');
        check(cloth?.material.depthTest && cloth.material.depthWrite,'cloth occlusion');
        const pos=cloth.geometry.attributes.position,triangles=cloth.geometry.index.count/3;
        check(triangles>0 && triangles<500,'cloth budget');
        let gap=0,samples=0;
        function sample(){
          check(node('InkPaw neckwear').visible===(id==='apron'),'collar conflict');
          K.scene.updateMatrixWorld(true);
          const body=torso.geometry.attributes.position,skin=[];
          // Independently apply the GPU shape keys and bone weights. Checking
          // only the solver's input also passes when it ignores the nap morph.
          const surface=posedVertices('Torso');
          for(let i=0;i<body.count;i++){
            if(body.getY(i)<.84 || body.getY(i)>1.52)continue;
            const point=torso.boneTransform(i,K.V()).applyMatrix4(torso.matrixWorld);
            check(point.distanceTo(surface[i])<1e-5,'cloth missed torso deformation');
            skin.push(point);
          }
          for(let i=0;i<pos.count;i++){
            const p=K.V().fromBufferAttribute(pos,i).applyMatrix4(cloth.matrixWorld);
            let d=Infinity;
            for(const v of skin)d=Math.min(d,p.distanceToSquared(v));
            gap=Math.max(gap,Math.sqrt(d));
          }
          samples++;
          check(gap<.068,id+' detached on sample '+samples+' gap '+gap);
        }
        for(const angle of [0,45,90,135,180,225,270,315,0]){
          K.cat.art.turnFrame(angle*Math.PI/180,0);sample();
        }
        // Hold every bone still. A separate swatch must continue to settle
        // under gravity while shoulder pins stay exactly on their goals.
        const probe=K.createFittedCloth(torso,id==='sailor');
        const attr=probe.mesh.geometry.attributes,uv=attr.uv;
        probe.step(0,0);
        const start=attr.position.array.slice();
        for(let i=1;i<=20;i++)probe.step(i/60,0);
        let movement=0;
        for(let i=0;i<uv.count;i++){
          const at=K.V().fromBufferAttribute(attr.position,i);
          const distance=at.distanceTo(K.V().fromArray(start,i*3));
          if(uv.getY(i)>.99)check(distance<.00001,'moving pin');
          else movement=Math.max(movement,distance);
        }
        probe.dispose();
        check(movement>.001,'cloth did not settle');
        cat.key('F1',true);
        for(let i=0;i<8;i++){cat.step(.035);sample();}
        cat.key('F1',false);cat.step(.5);cat.mouseMove(-52,16);cat.mouseButton(true,0);
        cat.step(.6);sample();cat.mouseButton(false,0);cat.step(.7);
        cat.test('resting');
        for(let i=0;i<22;i++){cat.step(.1);sample();}
        cat.test('sitting');cat.step(2);
        cat.test('board');
        for(let i=0;i<30;i++){cat.step(.1);sample();}
        cat.options({wardrobe:'none'});cat.step(.4);
        check(!anchor.visible && node('InkPaw neckwear').visible,'undressing');
        report.push({id,triangles,samples,gap,movement});
      }
      return report;
    });
    assert.deepEqual(errors,[]);
    console.log(report);
  }finally{await browser.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
