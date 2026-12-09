// Measure what the live artwork draws. A changing gaze uniform alone can leave a
// stationary pupil, and a logical tail can land while the illustrated tip is airborne.
const {chromium}=require('./chromium-file-scene.cjs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:360,height:368}});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../companion/web/index.html')).href+'?dev&nopointer');
    await page.waitForFunction(()=>window.cat?.inspect && K.cat.art.id==='inkpaw');
    for(const size of [360,144]){
      await page.setViewportSize({width:size,height:Math.round(size*368/360)});
      const rows=await page.evaluate(async()=>{
        cat.freeze();K.resize();
        const check=(condition,why)=>{if(!condition)throw Error(why);};
        const toPixel=world=>{
          const v=world.project(K.camera);return new THREE.Vector2((v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2);
        };
        const rows=[];
        for(const coat of ['inkpaw','ragdoll']){
          cat.reset();cat.options({coat,festival:false,wardrobe:'none',privacy:true,persist:false});
          await K.cat.art.pending;cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e6;cat.step(.5);
          const art=K.cat.art.mesh,eye=PET_ART[coat].eyes[0];
          const solid=coat==='inkpaw';
          const tail=art.getObjectByName(solid?'Tail':'paintedTail'),sheet=tail.material.map,geometry=tail.geometry;
          const vertex=(mesh,i)=>mesh.localToWorld(mesh.boneTransform(i,K.V()));
          // Group the closed tail's transverse sections from its authored UV island.
          const rings=[];
          if(solid){
            const g=tail.geometry,groups=new Map(),uv=g.attributes.uv;
            for(let i=0;i<uv.count;i++){
              const v=uv.getY(i),u=uv.getX(i);
              if(!groups.has(v))groups.set(v,new Map());
              groups.get(v).set(u,i);
            }
            const sideSeam=Math.min(...Array.from(groups.values(),row=>Math.min(...row.keys())));
            for(const [,row] of [...groups].sort((a,b)=>a[0]-b[0])){
              // The end disks have planar UVs. Only a sidewall ring reaches the seam.
              if(!row.has(sideSeam))continue;
              const ids=[...row].sort((a,b)=>a[0]-b[0]).map(pair=>pair[1]);
              // The final column of the seam duplicates the first position.
              rings.push(ids.slice(0,-1));
            }
            check(rings.length>=2 && rings.every(ids=>ids.length===rings[0].length && ids.length>=10),
              'Tail needs complete transverse rings for the normal and fold checks');
          }
          const ringCenter=ids=>ids.reduce((at,i)=>at.add(vertex(tail,i)),K.V()).divideScalar(ids.length);
          const contact=solid && art.getObjectByName('TailContact').getWorldPosition(K.V());
          const end=solid && [rings[0],rings.at(-1)].reduce((a,b)=>
            ringCenter(a).distanceTo(contact)<ringCenter(b).distanceTo(contact)?a:b);
          const tailTip=()=>solid?ringCenter(end):tail.localToWorld(tail.userData.tip.clone());
          const rigNormals=()=>rings.map(ids=>vertex(tail,ids[3]).sub(vertex(tail,ids[9])).normalize());
          function ringAdvances(){
            const centers=rings.map(ringCenter);
            return rings.slice(1).flatMap((ids,j)=>{
              const direction=centers[j+1].clone().sub(centers[j]);
              return ids.map((id,k)=>vertex(tail,id).sub(vertex(tail,rings[j][k])).dot(direction));
            });
          }
          const tip=m=>toPixel(m.localToWorld(m.userData.tip.clone()));
          const board=K.keyboard.hitMeshes[0],vertices=board.geometry.attributes.position;
          let back=Infinity;
          for(let j=0;j<vertices.count;j++)back=Math.min(back,toPixel(board.localToWorld(K.V().fromBufferAttribute(vertices,j))).y);
          cat.key('KeyA',true);cat.step(.23);cat.key('KeyA',false);cat.step(.8);
          if(solid){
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
          }else{
            for(const n of ['paintedFin0','paintedFin1'])
              check(tip(art.getObjectByName(n)).y<back-innerWidth*.009,coat+' resting forepaw overlaps back row');
            const caseBounds=new THREE.Box3().setFromObject(board);
            for(const [i,fin] of PET_ART[coat].fins.entries()){
              const paw=art.getObjectByName('paintedFin'+i);
              const sole=paw.userData.tip.clone();
              const floor=Math.max(...fin.outline.map(p=>p[1]));
              // Contact is the bottom edge of the illustrated paw, not its centre.
              sole.y-=(floor-fin.tip[1])*PET_ART[coat].height;
              paw.localToWorld(sole);
              check(Math.abs(sole.y-K.keyboard.group.position.y)<.026,coat+' hovering paw '+sole.y);
              check(sole.z<caseBounds.min.z-.10,coat+' sole inside the keyboard case');
            }
          }
          const positions=[];
          for(let j=0;j<36;j++){cat.step(.1);positions.push(solid?tailTip().x:tail.userData.tip.x);}
          check(Math.max(...positions)-Math.min(...positions)>.065,coat+' idle tail is still');
          cat.key('Space',true);cat.step(.3);
          check(toPixel(tailTip()).distanceTo(toPixel(K.keyboard.keyTop(K.keyboard.resolve('Space'),K.V())))<3,coat+' missed Space');
          cat.key('Space',false);cat.step(.66);
          check(!cat.inspect().tailKey && cat.inspect().tailReach<.02,coat+' tail stayed on Space');
          check(tail.material.map===sheet&&tail.geometry===geometry,coat+' switched tail artwork on contact');
          // Render the eye's own texture coordinates with its LIVE shader into a
          // straight-on patch, isolating pupil travel from head or camera movement.
          let patch,face,camera,alignEye=()=>{};
          if(solid){
            const skin=art.getObjectByName('Eye.R'),iris=art.getObjectByName('Iris.R');
            const head=art.getObjectByName('Head'),skeleton=skin.skeleton;
            const rest=new THREE.Box3().setFromBufferAttribute(skin.geometry.attributes.position);
            const eyeAt=rest.getCenter(K.V()),span=rest.max.x-rest.min.x;
            face=K.scene;camera=new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,.01,10);
            skin.layers.enable(7);iris.layers.enable(7);camera.layers.set(7);
            alignEye=()=>{
              const transform=skin.matrixWorld.clone().multiply(skin.bindMatrixInverse)
                .multiply(head.matrixWorld).multiply(skeleton.boneInverses[skeleton.bones.indexOf(head)]).multiply(skin.bindMatrix);
              const at=eyeAt.clone().applyMatrix4(transform);
              camera.position.copy(at).addScaledVector(K.V(0,0,1).transformDirection(transform),2);
              camera.up.set(0,1,0).transformDirection(transform);camera.lookAt(at);
            };
          }else{
            patch=new THREE.PlaneGeometry(2,2);const uv=patch.attributes.uv;
            for(let i=0;i<uv.count;i++)uv.setXY(i,eye[0]+(uv.getX(i)*2-1)*eye[2],1-eye[1]+(uv.getY(i)*2-1)*eye[3]);
            face=new THREE.Scene();face.add(new THREE.Mesh(patch,art.material));
            camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2);camera.position.z=1;
          }
          const n=80,rt=new THREE.WebGLRenderTarget(n,n),rgba=new Uint8Array(n*n*4);
          function center(){
            alignEye();K.renderer.setRenderTarget(rt);K.renderer.render(face,camera);
            K.renderer.readRenderTargetPixels(rt,0,0,n,n,rgba);K.renderer.setRenderTarget(null);
            let mass=0,sx=0,sy=0;
            for(let y=0;y<n;y++){
              // Only dark ink between the two gold iris edges belongs to the
              // GLB pupil. Its upper lid and surrounding black fur connect.
              let left=0,right=n-1;
              if(solid){
                const gold=x=>{const a=4*(y*n+x);return rgba[a]>100 && rgba[a]-rgba[a+2]>45;};
                while(left<n&&!gold(left))left++;
                while(right>=left&&!gold(right))right--;
              }
              for(let x=left;x<=right;x++){
                if(!solid && ((x-39.5)/33)**2+((y-39.5)/25)**2>1)continue;
                const at=4*(y*n+x),light=.25*rgba[at]+.58*rgba[at+1]+.17*rgba[at+2];
                if(solid && !rgba[at+3])continue;
                const ink=Math.max(0,(105-light)/105);
                mass+=ink;sx+=x*ink;sy+=y*ink;
              }
            }
            return [sx/mass,sy/mass];
          }
          const eyesAt=K.V();K.cat.art.eyeCenter(eyesAt);const origin=toPixel(eyesAt);
          const look=(x,y)=>{cat.cursor(x,y);cat.step(.45);return center();};
          const left=look(-1600,origin.y),right=look(1600,origin.y);
          const up=look(origin.x,-1500),down=look(origin.x,1500);
          const dx=right[0]-left[0],dy=up[1]-down[1];
          check(dx>5&&dy>3,coat+' visible pupil shift '+JSON.stringify([dx,dy]));
          cat.cursor(-1400,-300);cat.step(.45);const trackedY=()=>{
            if(!solid)return art.material.uniforms.poseL.value.y;
            const eye=art.getObjectByName('Eye.R'),weights=eye.morphTargetInfluences,keys=eye.morphTargetDictionary;
            return weights[keys.LookUp]-weights[keys.LookDown];
          };
          const first=trackedY();
          cat.cursor(-400,-1300);cat.step(.45);
          check(Math.abs(first-trackedY())>.15,'tracking clamped both distant corners');
          if(solid)for(const name of ['Eye.R','Iris.R'])art.getObjectByName(name).layers.disable(7);
          patch?.dispose();rt.dispose();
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
          const restNormals=solid && rigNormals(),restAdvances=solid && ringAdvances();
          cat.test('annoy');let previous=cat.state.lastSlam,beats=0,worst=0;
          for(let i=0;i<125;i++){
            cat.step(1/60);
            if(cat.state.thumpPhase>1 && cat.state.thumpLift>.85){
              if(solid){
                const advances=ringAdvances();
                // The original curl has unequal inner/outer edge lengths.
                // Lifting it must preserve forward travel along the inner edge.
                check(advances.every((n,j)=>n>=Math.min(0,restAdvances[j])-.0001),coat+' inside edge folded on lifted tail');
              }else{
                const p=tail.geometry.attributes.position,cols=tail.geometry.parameters.widthSegments+1;
                for(let j=cols;j<p.count;j+=cols){
                  const middle=j+Math.floor(cols/2);
                  const dx=p.getX(middle)-p.getX(middle-cols),dy=p.getY(middle)-p.getY(middle-cols);
                  for(const edge of [j,j+cols-1]){
                    const forward=(p.getX(edge)-p.getX(edge-cols))*dx+(p.getY(edge)-p.getY(edge-cols))*dy;
                    check(forward>=-.0001,coat+' inside edge folded over on the lifted tail');
                  }
                }
              }
            }
            if(cat.state.lastSlam===previous)continue;
            previous=cat.state.lastSlam;beats++;
            const bang=K.scene.children.filter(o=>o.isSprite&&o.renderOrder===42).at(-1);
            const tip=toPixel(tailTip());
            const impact=toPixel(bang.position.clone());
            worst=Math.max(worst,tip.distanceTo(impact));
            const board=K.keyboard.hitMeshes[0],vertices=board.geometry.attributes.position;
            let back=Infinity;
            for(let j=0;j<vertices.count;j++)
              back=Math.min(back,toPixel(board.localToWorld(K.V().fromBufferAttribute(vertices,j))).y);
            check(impact.y<back-innerWidth*.012,coat+' thump lands on the keyboard');
            if(solid){
              const normals=rigNormals();
              for(let j=1;j<normals.length;j++){
                const rest=restNormals[j].dot(restNormals[j-1]);
                check(normals[j].dot(normals[j-1])>Math.min(.65,rest-.001),coat+' tail folded at impact');
              }
              continue;
            }
            const p=tail.geometry.attributes.position,cols=tail.geometry.parameters.widthSegments+1;
            // All transverse sections of the animated ribbon keep their orientation.
            let prior;
            for(let j=0;j<p.count;j+=cols){
              const normal=new THREE.Vector2(p.getX(j+cols-1)-p.getX(j),p.getY(j+cols-1)-p.getY(j)).normalize();
              check(!prior||prior.dot(normal)>.65,coat+' tail folded at impact');prior=normal;
            }
          }
          check(beats>=2&&worst<innerWidth*.035,coat+' tail impact '+JSON.stringify({beats,worst}));
          rows.push({coat,pupilX:+dx.toFixed(1),pupilY:+dy.toFixed(1),beats,maxImpactGapPx:+worst.toFixed(1)});
        }
        return rows;
      });
      console.log(size,rows);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
