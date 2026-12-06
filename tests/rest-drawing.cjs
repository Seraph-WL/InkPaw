// Compare the actual held-pose render against the original, full-resolution painting.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('./chromium-file-scene.cjs');
// The Blender figure sleeps by deforming one skin. Check the rendered rest pose
// on two independent descents and measure pads on the actual deformed forelegs.
async function checkRiggedRest(page) {
  const report=await page.evaluate(async()=>{
    cat.freeze();cat.reset();
    cat.options({coat:'inkpaw',collar:'red',whiskers:true,persist:false,tune:{nightOn:false}});
    await K.cat.art.pending;
    const figure=K.cat.art.mesh, node=name=>figure.getObjectByName(name);
    const eye=node('Mark.Eyes'), floor=K.keyboard;
    function screen(v){v.project(K.camera);return new THREE.Vector2(v.x*innerWidth/2,v.y*innerHeight/2);}
    function track(){
      const heights=new Set();
      for(let i=0;i<100;i++){
        cat.step(1/60);
        heights.add(Math.round(screen(eye.getWorldPosition(K.V())).y*2));
        if(K.cat.art.mesh!==figure)throw Error('rest changed the rig');
      }
      return heights.size;
    }
    function photograph(){
      const previous=K.camera.layers.mask;
      const visible=K.cat.art.hitMeshes.filter(mesh=>mesh.visible);
      for(const mesh of visible)mesh.layers.enable(6);
      K.camera.layers.set(6);K.renderer.render(K.scene,K.camera);
      const gl=K.renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      K.camera.layers.mask=previous;for(const mesh of visible)mesh.layers.disable(6);
      return pixels;
    }
    cat.step(.7);cat.test('resting');const down=track();cat.step(.4);
    const first=photograph(), head=eye.getWorldPosition(K.V());
    if(K.cat.lying.amount<.98||K.cat.art.hitRegion({object:node('Head Mesh')})!=='pet')throw Error('unreachable resting head');
    const gap=['L','R'].map(side=>{
      const toe=node('ToeContact.'+side).getWorldPosition(K.V());
      const mesh=node('Foreleg.'+side),v=K.V();
      let closest=Infinity;
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.boneTransform(i,v);mesh.localToWorld(v);
        closest=Math.min(closest,screen(v).distanceTo(screen(toe.clone())));
      }
      if(Math.abs(toe.y-floor.surfaceAt(toe.x,toe.z))>.09||head.y<=toe.y)throw Error('rest pad lost desk support');
      return closest;
    });
    cat.options({whiskers:false});cat.step(.03);
    if(['L','R'].some(s=>node('Whiskers.'+s)?.visible!==false))throw Error('rest whisker toggle');
    cat.options({whiskers:true});cat.key('KeyA',true);cat.key('KeyA',false);
    const wake=track();if(K.cat.lying.amount>.01)throw Error('wake did not raise the rig');
    cat.test('resting');track();cat.step(.4);
    const second=photograph();let both=0,union=0,error=0;
    for(let i=0;i<first.length;i+=4){
      const a=first[i+3]>127,b=second[i+3]>127;
      if(a||b)union++;
      if(a&&b){both++;for(let c=0;c<3;c++)error+=Math.abs(first[i+c]-second[i+c]);}
    }
    cat.key('Space',true);cat.key('Space',false);cat.step(.08);
    cat.options({coat:'spaniel'});await K.cat.art.pending;
    if(figure.parent||K.scene.getObjectByName('InkPawRig'))throw Error('stale 3D rig after switching coats');
    return {overlap:both/union,meanChannelError:error/(3*both),colorPixels:both,pawError:Math.max(...gap),down,wake};
  });
  console.log('inkpaw',JSON.stringify(report));
  assert(report.overlap>.96&&report.meanChannelError<6&&report.colorPixels>2000,'rest skin and coat must return intact');
  assert(report.pawError<6&&report.wake>=8&&report.down>=8,'rest pad contact and smooth wake');
}

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:328,height:334}}),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(pathToFileURL(path.join(process.env.PET_WEB||path.resolve(__dirname,'../companion/web'),'index.html')).href+'?dev&nopointer');
    await p.waitForFunction(()=>window.cat?.step&&K.cat.art.mesh?.getObjectByName('InkPawRig'));
    const coats=await p.evaluate(()=>Object.keys(CatProfiles.names).filter(id=>CatProfiles.speciesOf({coat:id})==='cat'));
    assert.equal(coats.length,17);
    for(const coat of coats){
      if(coat==='inkpaw'){await checkRiggedRest(p);continue;}
      const src='data:image/png;base64,'+fs.readFileSync(path.resolve(__dirname,'../assets/pose-sources',coat+'-rest.png')).toString('base64');
      const data=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../tools/rest-poses',coat+'.json')));
      const half=data.half?{...data.half,src:'data:image/png;base64,'+fs.readFileSync(path.resolve(__dirname,'../assets/pose-sources',coat+'-half.png')).toString('base64')}:null;
      assert.equal(!!half,!['inkpaw','ragdoll'].includes(coat),coat+' missing half-crouch drawing');
      const report=await p.evaluate(async({coat,src,half})=>{
        cat.freeze();cat.reset();cat.options({coat,eye:'auto',wardrobe:'none',festival:false,collar:'none',whiskers:true,persist:false,tune:{nightOn:false}});
        await K.cat.art.pending;cat.step(.7);const art=K.cat.art.mesh;
        const image=new Image();image.src=src;await image.decode();if(performance.getEntriesByType('resource').some(e=>e.name.includes('settle-'+coat+'.texture.js')))throw Error('loaded sleeping art while sitting');
        // The reference is the alert, chest-down illustration. Sleep now lowers the skull onto the paws.
        cat.test('resting');cat.step(.04);await K.cat.art.prepareRest();
        const seen=new Set();
        function active(){return K.cat.art.hitMeshes[0];}
        function track(){const m=active();if(m?.name==='settlingDrawing'){
          if(!m.visible||art.material.visible)throw Error('overlay and full drawing overlap');
          const f=m.material.uniforms.cell.value;seen.add(4*f.y+f.x);
        }}
        for(let i=0;i<130;i++){cat.step(.016);track();}
        cat.step(1.5);const m=active();if(m.name!=='restingDrawing'||!m.visible||art.material.visible)throw Error('pose selection');
        const pixel=v=>{v.project(K.camera);return new THREE.Vector2((1+v.x)*164,(1-v.y)*167);};
        const pos=m.geometry.attributes.position,n=m.geometry.parameters.widthSegments,row=n+1;
        const point=i=>pixel(m.localToWorld(K.V().fromBufferAttribute(pos,i)));
        const corners=[point(0),point(n),point(pos.count-row)];
        const canvas=document.createElement('canvas');canvas.width=328;canvas.height=334;
        const g=canvas.getContext('2d',{willReadFrequently:true}),[a,b,c]=corners;
        g.setTransform((b.x-a.x)/image.width,(b.y-a.y)/image.width,(c.x-a.x)/image.height,(c.y-a.y)/image.height,a.x,a.y);
        g.drawImage(image,0,0);g.resetTransform();const original=g.getImageData(0,0,328,334).data;
        const single=m.clone();single.matrixAutoUpdate=false;single.matrix.copy(m.matrixWorld);
        const sc=new THREE.Scene();sc.add(single);K.renderer.render(sc,K.camera);
        g.clearRect(0,0,328,334);g.drawImage(K.renderer.domElement,0,0,328,334);const actual=g.getImageData(0,0,328,334).data;
        const eyeAnchor=K.V();K.cat.art.eyeCenter(eyeAnchor);const eye=pixel(eyeAnchor);
        let intersection=0,union=0,error=0,rgb=0;
        for(let i=0;i<actual.length;i+=4){
          const s=original[i+3]>127,t=actual[i+3]>127;intersection+=s&&t;union+=s||t;
          if(original[i+3]<245||actual[i+3]<245)continue;
          const x=i/4%328,y=Math.floor(i/4/328);
          if(Math.abs(x-eye.x)<33&&Math.abs(y-eye.y)<12)continue;
          // Breathing moves inked edges a pixel or two. Measure pigment on the
          // interior of painted regions and test the complete contour independently.
          if([-2,2,-656,656].some(d=>Math.abs(original[i+d*4+3]-255)>12||
            [0,1,2].some(k=>Math.abs(original[i+d*4+k]-original[i+k])>13)))continue;
          for(let k=0;k<3;k++){error+=Math.abs(original[i+k]-actual[i+k]);rgb++;}
        }
        const downCels=seen.size;
        // Compare the half-crouch that shipped in the motion atlas to its own
        // source painting at the eyes, planted toes, shoulder and haunch.
        let halfError=0;
        if(half){
          const atlas=art.getObjectByName('settlingDrawing').material.uniforms.art.value.image;
          const {pins,box}=atlas.poseRegistration;
          if(pins.length!==half.uv.length||pins.some(pin=>pin.length!==6))throw Error('incomplete half-crouch registration');
          const originalHalf=new Image();originalHalf.src=half.src;await originalHalf.decode();
          function patch(image,x,y,r){
            g.clearRect(0,0,8,8);g.drawImage(image,x-r,y-r,2*r,2*r,0,0,8,8);
            const tex=g.getImageData(0,0,8,8).data,v=[0,0,0];
            for(let k=0;k<tex.length;k+=4)for(let c=0;c<3;c++)v[c]+=tex[k+c]*tex[k+3]/(255*64);
            return v;
          }
          const tile=atlas.width/4,unit=tile/(box[2]-box[0]);
          const errors=[];
          for(const n of [3,4,7,8,9,10,11,12,15]){
            const [x,y]=half.uv[n],[sx,sy]=pins[n].slice(4);
            const a=patch(originalHalf,x*originalHalf.width/600,y*originalHalf.height/600,originalHalf.width/600*7);
            const b=patch(atlas,3*tile+(sx-box[0])*unit,tile+(sy-box[1])*unit,half.scale*7*unit);
            errors.push(a.reduce((v,num,k)=>v+Math.abs(num-b[k]),0)/3);
          }
          halfError=errors.sort((a,b)=>a-b)[4];
        }
        function pin(uv){const x=uv.x*n,y=uv.y*m.geometry.parameters.heightSegments,l=Math.floor(x),t=Math.floor(y),i=t*row+l;
          const fx=x-l,fy=y-t;const out=K.V(),temp=K.V();for(const [k,w] of [[i,(1-fx)*(1-fy)],[i+1,fx*(1-fy)],[i+row,(1-fx)*fy],[i+row+1,fx*fy]])out.addScaledVector(temp.fromBufferAttribute(pos,k),w);
          return pixel(m.localToWorld(out));}
        const gaps=['padL','padR'].map((id,i)=>pin(m.material.uniforms[id].value).distanceTo(pixel(K.cat.arms[i].paw.position.clone())));
        const eyeUv=m.material.uniforms.eyeL.value;
        if(K.cat.art.hitRegion({object:m,uv:new THREE.Vector2(eyeUv.x,1-eyeUv.y)})!=='pet')throw Error('cannot pet head');
        cat.options({eye:'odd',whiskers:false,persist:false});cat.step(.04);
        if(m.material.uniforms.eyePaint.value.x!==1||!m.material.uniforms.art.value.image.getContext)throw Error('resting eye/whisker settings');
        cat.key('KeyA',true);cat.key('KeyA',false);const reverse=new Set();seen.clear();
        for(let i=0;i<120;i++){cat.step(.016);track();seen.forEach(v=>reverse.add(v));}
        if(!art.material.visible||active()!==art||m.visible)throw Error('waking did not restore live rig');
        // Interrupt during a second descent, then switch coats while it is still rising.
        cat.test('board');cat.step(.74);cat.key('Space',true);cat.key('Space',false);cat.step(.08);
        cat.options({coat:'spaniel',persist:false});await K.cat.art.pending;cat.step(.2);
        if(K.scene.getObjectByName('settlingDrawing'))throw Error('stale pose after changing coat');
        return {halfError,overlap:intersection/union,meanChannelError:error/rgb,colorPixels:rgb/3,pawError:Math.max(...gaps),wakeCels:reverse.size,downCels};
      },{coat,src,half});
      console.log(coat,JSON.stringify(report));
      assert(report.overlap>.96&&report.meanChannelError<6&&report.colorPixels>2000,'source fidelity');
      assert(report.halfError<17,coat+' half-crouch ink moved off its registered joints');
      assert(report.pawError<6&&report.wakeCels>=8&&report.downCels>=8,'contacts / continuous wake');
    }
    assert.deepEqual(errors,[]);
    console.log('17 种猫的原画、脚掌落点和双向动作验证通过。');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
