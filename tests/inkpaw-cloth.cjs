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
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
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
      // The upright strap follows the narrower uncompressed neck. Test the
      // front and back in world space, not just its front-view silhouette.
      cat.reset();cat.step(.75);
      K.scene.updateMatrixWorld(true);
      const [band,chime]=node('InkPaw neckwear').children;
      function collarGap(band,body,index){
        const nearest=K.V(),face=new THREE.Triangle();
        function separation(pt){
          let d=Infinity;
          for(let i=0;i<index.count;i+=3){
            face.set(body[index.getX(i)],body[index.getX(i+1)],body[index.getX(i+2)]);
            d=Math.min(d,face.closestPointToPoint(pt,nearest).distanceTo(pt));
          }
          return d;
        }
        let gap=0;
        for(let i=0;i<64;i+=4){
          const section=K.V();
          for(let j=0;j<10;j++)section.add(K.V().fromBufferAttribute(band.geometry.attributes.position,i*11+j));
          gap=Math.max(gap,separation(band.localToWorld(section.multiplyScalar(.1))));
        }
        return gap;
      }
      const gap=collarGap(band,posedVertices('Torso'),torso.geometry.index);
      check(gap<.041,'collar floated off neck: '+gap);
      // The bundled localToWorld uses cached matrices. The bell should
      // follow both turns even when the compositor skips all those draws.
      const render=K.renderer.render,swings=[];
      K.renderer.render=()=>{};
      try{
        cat.test('look');
        for(let i=0;i<44;i++){
          cat.step(.05);
          swings.push(chime.rotation.z);
        }
      }finally{K.renderer.render=render;}
      const left=Math.min(...swings),right=Math.max(...swings);
      check(left<-.009 && right>.009 && Math.max(-left,right)<.46,
        'missing or unbounded bell swing: '+[left,right]);
      report.push({id:'collar',gap,left,right});
      for(const id of ['sailor','apron']){
        cat.reset();cat.options({wardrobe:id});cat.step(1);
        const cloth=anchor.getObjectByName('InkPaw cloth');
        check(cloth?.material.depthTest && cloth.material.depthWrite,'cloth occlusion');
        const pos=cloth.geometry.attributes.position,triangles=cloth.geometry.index.count/3;
        check(triangles>0 && triangles<500,'cloth budget');
        let gap=0,samples=0;
        function sample(){
          check(node('InkPaw neckwear').visible && K.cat.outfit.slots.neck==='collar',id+' displaced collar');
          if(id==='sailor')check(K.renderer.properties.get(cloth.material).uniforms?.neckline?.value<1,'yoke covers collar');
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
      // Inspect every panel crossing the shoulder. The seam itself can
      // sit flat while the neighbouring cloth doubles back on a roll.
      K.renderer.render=()=>{};
      const sculpted=['ragdoll','maine','linuBrown','linuGold','devon'];
      for(const coat of ['inkpaw',...Object.keys(K.catCoatArt.profiles),'spaniel']){
        cat.options({coat,wardrobe:'none',persist:false,wardrobeOwned:['apron','sailor']});
        await K.cat.art.pending;
        check(K.cat.art.id===coat && !K.cat.art.error,'failed to load '+coat);
        // Re-select the actual mesh after changing coat. Include both
        // extremes of a glance and a head tilt, with shape keys applied.
        if(coat!=='spaniel'){
          cat.reset();cat.step(.75);
          const mesh=node('Torso'),band=node('InkPaw neckwear').children[0];
          let gap=0;
          function sampleBand(pose){
            K.scene.updateMatrixWorld(true);
            const d=collarGap(band,posedVertices(mesh),mesh.geometry.index);
            check(d<(sculpted.includes(coat)?.045:.028),coat+' loose collar '+pose+' '+d);
            gap=Math.max(gap,d);
          }
          sampleBand('seated');
          cat.test('look');
          cat.step(.60);sampleBand('first turn');
          cat.step(.80);sampleBand('second turn');
          cat.reset();cat.step(.75);
          cat.test('tilt');cat.step(1);sampleBand('tilt');
          report.push({coat,gap});
        }
        for(const id of ['apron','sailor']){
          cat.options({wardrobe:id});cat.reset();cat.step(.8);
          const garment=anchor.getObjectByName('InkPaw cloth');
          check(garment && K.cat.outfit.kind===id,coat+' missing '+id);
          const {uv,position}=garment.geometry.attributes;
          const meridians=Array.from({length:13},(_,i)=>(i+2)/16);
          const seams=meridians.map(u=>Array.from({length:uv.count},(_,i)=>i)
            .filter(i=>Math.abs(uv.getX(i)-u)<.003 && uv.getY(i)>.58)
            .sort((a,b)=>uv.getY(b)-uv.getY(a)));
          check(seams.every(row=>row.length>=5),coat+' missing shoulder row');
          if(sculpted.includes(coat)){
            for(const u of [.25,.75])check(seams[meridians.indexOf(u)].length>5,coat+' missing shoulder detail');
          }
          const p=K.V(),q=K.V(),a=K.V(),b=K.V();
          let frames=0,bend=0;
          for(const [pose,duration] of [['sitting',.5],['turnaround',8],['groom',2],['stretch',2.4],
                                         ['resting',3],['board',3],['sleeping',3],['sidelying',4.5]]){
            cat.reset();cat.state.nextAct=cat.state.nextTwitch=Infinity;cat.step(.7);
            cat.test(pose);
            for(let frame=0;frame<duration*30;frame++){
              cat.step(1/30,30);frames++;
              for(const row of seams){
                p.fromBufferAttribute(position,row[0]);
                for(let i=1;i<row.length;i++){
                  q.fromBufferAttribute(position,row[i]);
                  b.subVectors(q,p);
                  check(b.lengthSq()>1e-6,coat+' collapsed '+id+' '+pose+' '+frame+' at '+uv.getX(row[0]));
                  if(i>1)bend=Math.max(bend,a.angleTo(b)*180/Math.PI);
                  check(bend<90,coat+' folded '+id+' '+pose+' '+frame+' at '+uv.getX(row[0])+' '+bend);
                  a.copy(b);p.copy(q);
                }
              }
            }
          }
          report.push({coat,id,frames,bend});
        }
      }
      return report;
    });
    assert.deepEqual(errors,[]);
    console.log(report);
  }finally{await browser.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
