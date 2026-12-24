// Measure what the live artwork draws. A changing gaze uniform alone can leave a
// stationary pupil, and a logical tail can land while the illustrated tip is airborne.
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}});
    const web=process.env.INKPAW_TEST_WEB||path.resolve(__dirname,'../companion/web');
    await page.goto(pathToFileURL(path.join(web,'index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.inspect && K.cat.art.id==='inkpaw');
    for(const size of [360,144]){
      await page.setViewportSize({width:size,height:Math.round(size*368/360)});
      const rows=await page.evaluate(async()=>{
        cat.freeze();K.resize();
        // Physics and marker checks only need up-to-date transforms. Draw
        // the live skinned eye into the render target for each pixel check.
        const render=K.renderer.render;
        K.renderer.render=(scene,view)=>scene===K.scene?scene.updateMatrixWorld(true):render.call(K.renderer,scene,view);
        const check=(condition,why)=>{if(!condition)throw Error(why);};
        const toPixel=world=>{
          const v=world.project(K.camera);return new THREE.Vector2((v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2);
        };
        const rows=[];
        const cats=['inkpaw',...Object.keys(K.catCoatArt.profiles)];
        check(new Set(cats).size===17,'Expected 17 individually skinned cats');
        for(const coat of cats){
          cat.reset();cat.options({coat,festival:false,wardrobe:'none',privacy:true,persist:false,tune:{nightOn:false}});
          await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;cat.step(.5);
          const art=K.cat.art.mesh;
          const rig=art.getObjectByName('InkPawRig');
          check(rig && (rig.userData.breed||'inkpaw')===coat,coat+' failed to load its rig');
          const tail=art.getObjectByName('Tail'),sheet=tail.material.map,geometry=tail.geometry;
          // r128's boneTransform does not include live pose correctives.
          // Start with the actual morphs before applying the skinning palette.
          const delta=K.V(),matrix=new THREE.Matrix4();
          function vertex(mesh,i){
            const g=mesh.geometry,attrs=g.attributes;
            const p=K.V().fromBufferAttribute(attrs.position,i);
            for(const [k,m] of (g.morphAttributes.position||[]).entries()){
              if(mesh.morphTargetInfluences[k])p.addScaledVector(delta.fromBufferAttribute(m,i),mesh.morphTargetInfluences[k]);
            }
            p.applyMatrix4(mesh.bindMatrix);
            const out=K.V(),{bones,boneInverses}=mesh.skeleton;
            for(let j=i*4;j<i*4+4;j++){
              const b=attrs.skinIndex.array[j],weight=attrs.skinWeight.array[j];
              if(weight)out.addScaledVector(delta.copy(p).applyMatrix4(matrix.multiplyMatrices(bones[b].matrixWorld,boneInverses[b])),weight);
            }
            return out;
          }
          // Each side section has a seam and twelve angular samples.
          const rings=[],groups=new Map(),uv=geometry.attributes.uv;
          for(let i=0;i<uv.count;i++){
            const v=uv.getY(i);
            if(!groups.has(v))groups.set(v,[]);
            groups.get(v).push(i);
          }
          for(const [,ids] of [...groups].sort(([a],[b])=>a-b)){
            if(ids.length===13)rings.push(ids.sort((a,b)=>uv.getX(a)-uv.getX(b)).slice(0,-1));
          }
          check(rings.length===20,coat+' incomplete tail cross sections');
          const ringCenter=ids=>ids.reduce((at,i)=>at.add(vertex(tail,i)),K.V()).divideScalar(ids.length);
          const contact=art.getObjectByName('TailContact').getWorldPosition(K.V());
          const end=[rings[0],rings.at(-1)].reduce((a,b)=>
            ringCenter(a).distanceTo(contact)<ringCenter(b).distanceTo(contact)?a:b);
          const tailTip=()=>ringCenter(end);
          const rigNormals=()=>rings.map(ids=>vertex(tail,ids[3]).sub(vertex(tail,ids[9])).normalize());
          function ringAdvances(){
            const centers=rings.map(ringCenter);
            return rings.slice(1).flatMap((ids,j)=>{
              const direction=centers[j+1].clone().sub(centers[j]);
              return ids.map((id,k)=>vertex(tail,id).sub(vertex(tail,rings[j][k])).dot(direction));
            });
          }
          const board=K.keyboard.hitMeshes[0];
          cat.key('KeyA',true);cat.step(.23);cat.key('KeyA',false);cat.step(.8);
          for(const side of ['L','R']){
            const leg=art.getObjectByName('Foreleg.'+side);
            const contact=art.getObjectByName('ToeContact.'+side).getWorldPosition(K.V());
            let sole=null,nearest=Infinity;
            for(let i=0;i<leg.geometry.attributes.position.count;i++){
              const at=vertex(leg,i),distance=at.distanceToSquared(contact);
              if(distance<nearest){nearest=distance;sole=at;}
            }
            const ray=new THREE.Raycaster(sole.clone().add(K.V(0,1,0)),K.V(0,-1,0));
            const surface=ray.intersectObject(board)[0]?.point;
            const caps=K.keyboard.group.children.find(m=>m.geometry?.attributes.skinCoords);
            const rearRow=new THREE.Box3().setFromObject(caps).min.z;
            check(surface && Math.abs(sole.y-surface.y)<.026 && sole.z<rearRow,
              coat+' sole missed the lip behind the keys '+JSON.stringify({sole,surface,rearRow}));
          }
          const positions=[];
          for(let j=0;j<36;j++){cat.step(.1);positions.push(tailTip().x);}
          check(Math.max(...positions)-Math.min(...positions)>.065,coat+' idle tail is still');
          cat.key('Space',true);cat.step(.3);
          check(toPixel(tailTip()).distanceTo(toPixel(K.keyboard.keyTop(K.keyboard.resolve('Space'),K.V())))<3,coat+' missed Space');
          cat.key('Space',false);cat.step(.66);
          check(!cat.inspect().tailKey && cat.inspect().tailReach<.02,coat+' tail stayed on Space');
          check(tail.material.map===sheet&&tail.geometry===geometry,coat+' switched tail artwork on contact');
          // Render each eye with its live material and morphs. Separate
          // layers isolate each pupil from the face and the other eye.
          const n=80,rt=new THREE.WebGLRenderTarget(n,n),rgba=new Uint8Array(n*n*4);
          const head=art.getObjectByName('Head');
          const eyes=['R','L'].map((side,k)=>{
            const layer=7+k;
            const skin=art.getObjectByName('Eye.'+side),iris=art.getObjectByName('Iris.'+side);
            const skeleton=skin.skeleton,index=skeleton.bones.indexOf(head);
            const rest=new THREE.Box3().setFromBufferAttribute(skin.geometry.attributes.position);
            const eyeAt=rest.getCenter(K.V()),span=rest.max.x-rest.min.x;
            const camera=new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,.01,10);
            skin.layers.enable(layer);iris.layers.enable(layer);camera.layers.set(layer);
            function center(){
              const transform=skin.matrixWorld.clone().multiply(skin.bindMatrixInverse)
                .multiply(head.matrixWorld).multiply(skeleton.boneInverses[index]).multiply(skin.bindMatrix);
              const at=eyeAt.clone().applyMatrix4(transform);
              camera.position.copy(at).addScaledVector(K.V(0,0,1).transformDirection(transform),2);
              camera.up.set(0,1,0).transformDirection(transform);camera.lookAt(at);
              K.renderer.setRenderTarget(rt);render.call(K.renderer,K.scene,camera);
              K.renderer.readRenderTargetPixels(rt,0,0,n,n,rgba);K.renderer.setRenderTarget(null);
              let mass=0,sx=0,sy=0;
              for(let y=0;y<n;y++){
                // The dark pupil sits between iris edges. Exclude the
                // upper lid, surrounding dark fur and white highlights.
                const colored=x=>{
                  const a=4*(y*n+x);
                  const peak=Math.max(rgba[a],rgba[a+1],rgba[a+2]);
                  // A green iris may have equal red and blue components.
                  return rgba[a+3]>128 && peak>100 && peak-Math.min(rgba[a],rgba[a+1],rgba[a+2])>38;
                };
                let left=0,right=n-1;
                while(left<n&&!colored(left))left++;
                while(right>=left&&!colored(right))right--;
                for(let x=left;x<=right;x++){
                  const i=4*(y*n+x);
                  if(!rgba[i+3])continue;
                  const light=.25*rgba[i]+.58*rgba[i+1]+.17*rgba[i+2];
                  const ink=Math.max(0,(105-light)/105);
                  mass+=ink;sx+=x*ink;sy+=y*ink;
                }
              }
              check(mass>0,coat+' '+side+' missing pupil or iris');
              return [sx/mass,sy/mass];
            }
            function trackedY(){
              const weights=skin.morphTargetInfluences,keys=skin.morphTargetDictionary;
              return weights[keys.LookUp]-weights[keys.LookDown];
            }
            function release(){skin.layers.disable(layer);iris.layers.disable(layer);}
            return {side,center,trackedY,release};
          });
          const eyesAt=K.V();K.cat.art.eyeCenter(eyesAt);const origin=toPixel(eyesAt);
          const look=(x,y)=>{cat.cursor(x,y);cat.step(.45);return eyes.map(eye=>eye.center());};
          const left=look(-1600,origin.y),right=look(1600,origin.y);
          const up=look(origin.x,-1500),down=look(origin.x,1500);
          cat.cursor(-1400,-300);cat.step(.45);
          const first=eyes.map(eye=>eye.trackedY());
          cat.cursor(-400,-1300);cat.step(.45);
          let dx=Infinity,dy=Infinity;
          for(const [i,eye] of eyes.entries()){
            const x=right[i][0]-left[i][0],y=up[i][1]-down[i][1];
            check(x>5&&y>3,coat+' '+eye.side+' visible pupil shift '+JSON.stringify([x,y]));
            check(Math.abs(first[i]-eye.trackedY())>.15,coat+' '+eye.side+' tracking clamped both corners');
            dx=Math.min(dx,x);dy=Math.min(dy,y);
            eye.release();
          }
          rt.dispose();
          cat.test('bubble');cat.step(.3);
          for(const x of [-400,innerWidth+400]){
            cat.cursor(x,80);cat.step(.4);
            const speech=K.scene.getObjectByName('petSpeech'),ear=K.V();K.cat.art.speechAnchor(ear);
            const a=toPixel(ear),p=toPixel(speech.position.clone());
            const z=-speech.position.clone().applyMatrix4(K.camera.matrixWorldInverse).z;
            const h=speech.scale.y*K.camera.projectionMatrix.elements[5]*innerHeight/(2*z);
            const w=speech.scale.x*K.camera.projectionMatrix.elements[0]*innerWidth/(2*z);
            const sheet=speech.material.map.image,g=sheet.getContext('2d'),row=g.getImageData(0,124,sheet.width,1).data;
            let ink=0,tip=0;
            for(let i=0;i<sheet.width;i++)if(row[4*i+3]>100){ink++;tip+=i;}
            check(ink>0,'pointer missing from bubble texture');const tx=p.x+(tip/ink/sheet.width-.5)*w;
            check(Math.abs(tx-a.x)<Math.max(3,innerWidth*.028)&&p.y+h/2<a.y,'pointer does not sit just above ear');
            check(p.y-h/2>=1&&p.x-w/2>=1&&p.x+w/2<=innerWidth-1,'clipped speech');
          }
          const restNormals=rigNormals(),restAdvances=ringAdvances();
          cat.test('annoy');let previous=cat.state.lastSlam,beats=0,worst=0;
          for(let i=0;i<125;i++){
            cat.step(1/60);
            if(cat.state.thumpPhase>1 && cat.state.thumpLift>.85){
              const advances=ringAdvances();
              // The original curl has unequal inner/outer edge lengths.
              // Lifting it must preserve forward travel along the inner edge.
              check(advances.every((n,j)=>n>=Math.min(0,restAdvances[j])-.0001),coat+' inside edge folded on lifted tail');
            }
            if(cat.state.lastSlam===previous)continue;
            previous=cat.state.lastSlam;beats++;
            const bang=K.scene.children.filter(o=>o.isSprite&&o.renderOrder===42).at(-1);
            const tip=toPixel(tailTip());
            const impact=toPixel(bang.position.clone());
            worst=Math.max(worst,tip.distanceTo(impact));
            const vertices=board.geometry.attributes.position;
            let back=Infinity;
            for(let j=0;j<vertices.count;j++)
              back=Math.min(back,toPixel(board.localToWorld(K.V().fromBufferAttribute(vertices,j))).y);
            check(impact.y<back-innerWidth*.012,coat+' thump lands on the keyboard');
            const normals=rigNormals();
            for(let j=1;j<normals.length;j++){
              const rest=restNormals[j].dot(restNormals[j-1]);
              check(normals[j].dot(normals[j-1])>Math.min(.65,rest-.001),coat+' tail folded at impact');
            }
          }
          check(beats>=2&&worst<innerWidth*.035,coat+' tail impact '+JSON.stringify({beats,worst}));
          rows.push({coat,pupilX:+dx.toFixed(1),pupilY:+dy.toFixed(1),beats,maxImpactGapPx:+worst.toFixed(1)});
        }
        K.renderer.render=render;
        return rows;
      });
      console.log(size,rows);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
