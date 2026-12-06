// Move one ear at a time on the actual painted mesh, then drive the cat through
// cursor and keyboard input. Distances below are CSS pixels at desktop size.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:328,height:334}});
    const root=process.env.PET_WEB||path.join(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.step);
    const coats=await page.evaluate(()=>Object.keys(CatProfiles.names).filter(id=>CatProfiles.speciesOf({coat:id})==='cat'));
    for(const coat of coats){
      const r=await page.evaluate(async coat=>{
        cat.freeze();cat.reset();cat.options({coat,collar:'none',wardrobe:'none',festival:false,persist:false,tune:{nightOn:false}});
        const art=K.cat.art;await art.pending;
        cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e7;
        cat.cursor(164,130);cat.step(.8);
        const mesh=art.mesh,full=mesh.name==='InkPawFullFigure';
        const px=v=>{v.project(K.camera);return new THREE.Vector2(v.x*164,v.y*167);};
        const mark=name=>px(mesh.getObjectByName(name).getWorldPosition(K.V()));
        let crown,earTip,shoulder,heel,forePad,mousePad;
        if(full){
          function highest(name,x){
            const part=mesh.getObjectByName(name),points=part.geometry.attributes.position;
            let index=0,best=-Infinity;
            for(let i=0;i<points.count;i++){
              const score=points.getY(i)-2*Math.abs(points.getX(i)-x);
              if(score>best){best=score;index=i;}
            }
            return ()=>px(part.localToWorld(part.boneTransform(index,K.V())));
          }
          crown=[-.11,-.05,0,.05,.11].map(x=>highest('Head Mesh',x));
          const tips=[highest('Ear.R Mesh',-.40),highest('Ear.L Mesh',.43)];
          earTip=i=>tips[i]();
          shoulder=()=>mark('ForeUpper.L');heel=()=>mark('HindPaw.L');
          forePad=()=>mark('ToeContact.L');mousePad=()=>mark('ToeContact.R');
        }else{
          const meta=PET_ART[coat],pos=mesh.geometry.attributes.position;
          const cols=mesh.geometry.parameters.widthSegments,rows=mesh.geometry.parameters.heightSegments;
          const at=(u,v)=>px(mesh.localToWorld(K.V().fromBufferAttribute(pos,Math.round(v*rows)*(cols+1)+Math.round(u*cols))));
          const cx=(meta.eyes[0][0]+meta.eyes[1][0])/2;
          const image=mesh.material.uniforms.art.value.image;
          const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
          const g=canvas.getContext('2d');g.drawImage(image,0,0);
          const data=g.getImageData(0,0,image.width,image.height).data;
          function top(u){
            const x=Math.floor(u*image.width);let y=0;
            while(y<image.height && data[(y*image.width+x)*4+3]<128)y++;
            return y/image.height;
          }
          const line=[-.32,-.16,0,.16,.32].map(f=>{
            const x=cx+f*Math.min(cx-meta.ears[0][0],meta.ears[1][0]-cx);
            return [x,top(x)];
          });
          crown=line.map(([x,y])=>()=>at(x,y));
          earTip=i=>at(meta.ears[i][0],meta.ears[i][1]);
          shoulder=()=>mark('paintedFin1');heel=()=>at(meta.foot[0]+.18,meta.foot[1]-.018);
          const pad=i=>{const leg=mesh.getObjectByName('paintedFin'+i);return px(leg.localToWorld(leg.userData.tip.clone()));};
          forePad=()=>pad(1);mousePad=()=>pad(0);
        }
        let args;const native=art.animate;
        art.animate=frame=>{args=frame;native(frame);};cat.step(1/60);art.animate=native;
        const pose=(side,turn)=>{
          native({...args,dt:0,ears:args.ears.map((e,i)=>({...e,group:{rotation:{z:-e.s*e.tilt+(side===i?turn:0),x:-.12}}}))});
          mesh.updateWorldMatrix(true,true);
        };
        let drift=0,earMotion=Infinity;
        for(const side of [0,1]){
          pose(-1,0);const base=crown.map(point=>point());
          const tip=earTip(side);
          pose(side,side===0?-.50:.50);
          drift=Math.max(drift,...crown.map((point,i)=>point().distanceTo(base[i])));
          earMotion=Math.min(earMotion,tip.distanceTo(earTip(side)));
        }
        pose(-1,0);
        const initial=shoulder();
        cat.cursor(1020,130);cat.step(.85);const right=shoulder();
        cat.cursor(-660,130);cat.step(.85);const left=shoulder();
        cat.cursor(164,130);cat.step(1.2);
        const planted=heel(),chest=shoulder();
        cat.key('KeyA',true);cat.step(.20);
        const footTravel=heel().distanceTo(planted),keyWeight=shoulder().distanceTo(chest);
        cat.key('KeyA',false);cat.step(.7);
        const armLength=()=>forePad().distanceTo(shoulder());
        const seated=armLength(),home=mousePad();
        cat.mouseMove(-1200,900);cat.mouseButton(true,0);cat.step(.65);
        cat.mouseButton(false,0);cat.step(.85);
        const handHome=home.distanceTo(mousePad());
        const a=K.keyboard.resolve('KeyA');
        cat.key('KeyA',true);
        for(let i=0;i<14 && !a.down;i++)cat.step(1/60);
        if(!a.down)throw Error(coat+' never landed after the mouse handoff');
        const keySpan=armLength()/seated;
        const contact=forePad().distanceTo(px(K.keyboard.keyTop(K.keyboard.resolve('KeyA'),K.V())));
        cat.key('KeyA',false);
        return {drift,earMotion,look:right.x-left.x,leadRight:right.x-initial.x,footTravel,keyWeight,handHome,keySpan,contact};
      },coat);
      console.log(coat,JSON.stringify(r));
      assert(r.drift<.65 && r.earMotion>1,coat+' ear flick pulled the crown or froze the ear');
      assert(r.look>2.5 && r.leadRight>0,coat+' shoulders did not follow a sustained look');
      assert(r.handHome<2 && r.keySpan<1.8 && r.contact<2,coat+' could not hand off from mouse to far key');
      assert(r.footTravel<2 && r.keyWeight>1.2,coat+' key strike did not pivot over planted feet');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
