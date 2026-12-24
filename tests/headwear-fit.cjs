// Check the visible part of a clip against the same draw without the head.
// A node can be present but the petals can still be buried behind the face.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:390,height:390}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await p.addInitScript(()=>{
      let seed=227;
      Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
    });
    await p.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step && K.cat.art.mesh);
    const results=await p.evaluate(async()=>{
      cat.freeze();
      const art=K.cat.art,renderer=K.renderer,render=renderer.render.bind(renderer);
      renderer.render=(world,view)=>{if(world!==K.scene)render(world,view);};
      const size=390,canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      function pixels(){
        render(K.scene,K.camera);
        ctx.clearRect(0,0,size,size);ctx.drawImage(renderer.domElement,0,0,size,size);
        return ctx.getImageData(0,0,size,size).data;
      }
      function difference(a,b){
        let n=0;
        for(let i=0;i<a.length;i+=4){
          let diff=0;
          for(let c=i;c<i+4;c++)diff+=Math.abs(a[c]-b[c]);
          if(diff>64)n++;
        }
        return n;
      }
      const styles=['sakura','lantern','sprout','top','xmas','birthday','pudding','halloween','saturn'];
      cat.options({wardrobeOwned:styles,persist:false,role:'both',festival:false,privacy:true,collar:'none',tune:{nightOn:false}});
      let checks=0,minRatio=1,margin=Infinity;
      const v=K.V();
      function topOf(hat){
        hat.updateWorldMatrix(true,true);
        let y=Infinity;
        hat.traverseVisible(o=>{
          const a=o.geometry?.attributes.position;
          if(!a)return;
          for(let i=0;i<a.count;i++){
            v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).project(K.camera);
            y=Math.min(y,(1-v.y)*innerHeight*.5);
          }
        });
        return y;
      }
      for(const coat of Object.keys(CatProfiles.names)){
        cat.options({coat,wardrobe:'none'});
        await art.pending;
        if(art.id!==coat||art.error)throw Error('loading '+coat);
        for(const style of styles){
          cat.options({wardrobe:style});
          cat.reset();
          cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
          cat.step(.9);
          const list=[];
          K.scene.traverseVisible(o=>{if(o.userData.wearable)list.push(o)});
          if(list.length!==1 || K.cat.outfit.kind!==style)throw Error(coat+' '+style+' got '+list.length+' hats');
          const hat=list[0];
          const count=()=>{
            hat.visible=true;
            const on=pixels();
            hat.visible=false;
            const off=pixels();
            hat.visible=true;
            return difference(on,off);
          };
          const visible=count();
          art.mesh.visible=false;
          const isolated=count();
          art.mesh.visible=true;
          const ratio=visible/isolated;
          if(!(isolated>100 && visible>120 && ratio>.435))
            throw Error(coat+' hidden '+style+': '+visible+' / '+isolated);
          minRatio=Math.min(minRatio,ratio);
          let min=topOf(hat);
          const definition=K.cat.currentDefinition('Hat');
          for(const h of [.85,1.2]){
            definition.shape={...definition.shape,head:h,ears:h>1?1.5:.75};
            cat.options({coat:'custom',custom:{definition}});
            await art.pending;
            cat.step(.6);
            min=Math.min(min,topOf(hat));
          }
          // A tall cherry stem used to be cropped as the pet turned away.
          if(style==='pudding'){
            cat.test('turnaround');
            for(let i=0;i<100;i++){
              cat.step(1/12);
              min=Math.min(min,topOf(hat));
            }
          }
          if(!(min>0 && Number.isFinite(min)))throw Error(coat+' clipped '+style+' by '+(-min));
          margin=Math.min(margin,min);
          checks++;
          cat.options({coat});await art.pending;
        }
      }
      return {checks,margin,minRatio};
    });
    assert.deepEqual(errors,[]);
    assert.equal(results.checks,19*9);
    console.log('Headwear visibility, custom sizes and turns passed',results);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
