// Coordinates are on the complete 720 × 360 pose sheet, including transparent margins.
// Paw pads, face and tail are registered in the same drawing before any joints move.
'use strict';
(()=>{
  const {V,clamp,smooth}=K;
  K.hasRestDrawing=id=>id!=='inkpaw'&&Object.hasOwn(window.PET_ART||{},id)&&(id==='spaniel'||CatProfiles.speciesOf({coat:id})==='cat');
  K.createRestDrawing=(c,id,images,h)=>{
    const [painting,sheet]=images,{stage,box,pins,pose:d}=sheet.poseRegistration,unit=d.width/720;
    const group=new THREE.Group();group.matrixAutoUpdate=false;c.mesh.add(group);
    const textures=images.map(image=>{const t=new THREE.Texture(image);t.needsUpdate=true;return t;});
    const eyes=d.eyes.map(([x,y,rx,ry])=>[x/720,y/360,rx/720,ry/360]);
    const pixels=h.sampleImage(painting);
    const dog=c.species==='dog', glove=c.parts[0]?.mesh.material.uniforms;
    function material(texture,atlas){
      const cell={value:new THREE.Vector2()},u={...c.uniforms,art:{value:texture},tuck:{value:0},jaw:{value:0},tongue:{value:0},poseL:{value:c.uniforms.poseL.value.clone()},poseR:{value:c.uniforms.poseR.value.clone()},
        layered:{value:false},rightEdge:{value:1},mouth:{value:V(d.mouth[0]/720,d.mouth[1]/360,d.mouth[2]/720)},
        eyeL:{value:new THREE.Vector4(...eyes[0])},eyeR:{value:new THREE.Vector4(...eyes[1])},
        lidL:{value:h.surroundingFur(pixels,eyes[0])},lidR:{value:h.surroundingFur(pixels,eyes[1])},cell,
        gloveOn:glove?.gloveOn||{value:0},glove:glove?.glove||{value:new THREE.Color()},
        padL:{value:new THREE.Vector2(d.paws[0][0]/720,d.paws[0][1]/360)},padR:{value:new THREE.Vector2(d.paws[1][0]/720,d.paws[1][1]/360)},
        padSize:{value:new THREE.Vector2(.069,.059)}};
      let fragment='uniform float gloveOn; uniform vec3 glove; uniform vec2 cell,padL,padR,padSize;\n'+h.fragment.replace('gl_FragColor=c;',`
        float pad=min(length((p-padL)/padSize),length((p-padR)/padSize));
        c.rgb=mix(c.rgb,glove*(.78+.22*c.r),gloveOn*(1.-smoothstep(.83,1.,pad))*smoothstep(.12,.75,luma(c.rgb)));
        gl_FragColor=c;`);
      if(atlas)fragment=fragment.replace('texture2D(art,vec2(p.x,1.0-p.y))','texture2D(art,vec2((cell.x+p.x)*.25,1.-(cell.y+p.y)*.25))');
      return new THREE.ShaderMaterial({uniforms:u,vertexShader:h.vertex,fragmentShader:fragment,
        side:THREE.DoubleSide,transparent:true,depthTest:false,depthWrite:false});
    }
    function surface(name,cols,rows,tex,atlas){
      const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1,cols,rows),material(tex,atlas));
      m.name=name;m.frustumCulled=false;m.renderOrder=9;m.visible=false;group.add(m);return m;
    }
    const mesh=surface('restingDrawing',36,20,textures[0],false),cel=surface('settlingDrawing',1,1,textures[1],true);
    const pos=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv,ink=h.registerHit(mesh,h.alphaAt152(pixels)),weights=[];
    // Bind the distal tail in each drawing. The next landmark along the tail stays
    // fixed, so a sleeping flick cannot drag a haunch or lift the animal off its paws.
    function bindTail([x,y],[baseX,baseY]){
      const length=Math.max(1,Math.hypot(baseX-x,baseY-y));
      const ax=(baseX-x)/length,ay=(baseY-y)/length;
      const influence=new Float32Array(uv.count);
      for(let i=0;i<uv.count;i++){
        const dx=720*uv.getX(i)-x,dy=360*(1-uv.getY(i))-y;
        const along=dx*ax+dy*ay,across=dy*ax-dx*ay;
        influence[i]=(1-smooth(.10*length,.96*length,along))*
          Math.exp(-((along/85)**2+(across/45)**2));
      }
      return {influence,inward:ax};
    }
    const awakeMaterial=mesh.material,sternalTail=bindTail(d.tip,d.tail);
    const side=K.restSide(c,id,mesh,d,material,h,bindTail);
    mesh.geometry.boundingSphere=new THREE.Sphere(V(),5);
    const gauss=(x,y,cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
    const bed=Math.min(...d.paws.map(p=>p[1]))-d.pawRadius*.25;
    const drop=Math.max(12,bed-d.neck[1]-3);
    for(let i=0;i<pos.count;i++){
      const x=720*uv.getX(i),y=360*(1-uv.getY(i));
      weights.push({x:(x-d.paws[0][0])*unit,y:(d.paws[0][1]-y)*unit,
        head:(1-smooth(d.head[2]*.68,d.head[2]*1.38,Math.abs(x-d.head[0])))*(1-smooth(d.neck[1]-20,d.paws[0][1],y)),
        skull:(1-smooth(d.head[0]+d.head[2]*.99,d.head[0]+d.head[2]*2.10,x))*
          clamp((bed-y)/Math.max(1,bed-d.neck[1]),0,1),
        rump:gauss(x,y,d.flank[0]+55,d.flank[1]-35,164,85)*(1-smooth(245,310,y)),
        rib:gauss(x,y,...d.flank,130,80)*(1-smooth(245,300,y)),
        paws:d.paws.map(([cx,cy])=>(1-smooth(.70,1.18,Math.hypot((x-cx)/d.pawRadius,(y-cy)/55))))});
    }
    const [[ax,ay],[bx,by],[cx,cy]]=stage,ux=(bx-ax)/720,uy=(by-ay)/720,vx=(cx-ax)/360,vy=(cy-ay)/360;
    const det=ux*vy-uy*vx,span=box[2]-box[0];
    function fromStage(x,y,out){
      const dx=x-ax,dy=y-ay;
      return out.set(((vy*dx-vx*dy)/det-d.paws[0][0])*unit,(d.paws[0][1]-(ux*dy-uy*dx)/det)*unit,0);
    }
    const tmp=V(),cp=cel.geometry.attributes.position;
    for(let i=0;i<4;i++){fromStage(box[i%2?2:0],box[i<2?1:3],tmp);cp.setXYZ(i,tmp.x,tmp.y,0);}
    cp.needsUpdate=true;cel.geometry.computeBoundingSphere();
    const cacheCanvas=document.createElement('canvas');cacheCanvas.width=cacheCanvas.height=320;
    const ctx=cacheCanvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(sheet,0,0,320,320);
    const data=ctx.getImageData(0,0,320,320).data,alpha=[],bounds=[];
    for(let f=0;f<16;f++){
      const mask=new Uint8Array(80*80);let l=80,r=0,top=80,bottom=0;
      for(let y=0;y<80;y++)for(let x=0;x<80;x++){
        const a=data[4*((y+(f>>2)*80)*320+x+(f%4)*80)+3];mask[80*y+x]=a;
        if(a>24){l=Math.min(l,x);r=Math.max(r,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
      }
      alpha.push(mask);bounds.push([l,top,r,bottom].map(v=>v/80));
    }
    cacheCanvas.width=cacheCanvas.height=1;
    let index=-1,activeMesh=null,lastGirth=1,bareTexture=null,bareSheet=null;
    const raycast=cel.raycast.bind(cel),hits=[];
    cel.raycast=(ray,out)=>{if(!cel.visible)return;hits.length=0;raycast(ray,hits);for(const hit of hits){
      const x=clamp(Math.floor(hit.uv.x*80),0,79),y=clamp(Math.floor((1-hit.uv.y)*80),0,79);
      if(alpha[index][80*y+x]>36)out.push(hit);
    }};
    const anchor=V(),rotation=new THREE.Quaternion(),roll=new THREE.Quaternion().setFromAxisAngle(V(0,0,1),.041);
    const world=new THREE.Matrix4(),scale=V(),offsets=[V(),V()];
    const deskUp=V();
    function frame(){
      anchor.set(-.52,K.keyboard.surfaceAt(-.52,.97)+.05,.97);
      if(K.cat.lying.at==='desk')anchor.addScaledVector(deskUp.set(0,1,0).applyQuaternion(K.camera.quaternion),.24*smooth(.06,1,K.cat.lying.amount));
      rotation.copy(K.camera.quaternion).multiply(roll);
      return world.compose(anchor,rotation,scale.setScalar(lastGirth*(dog?1-.18*smooth(.04,.98,K.cat.lying.amount):1)));
    }
    function pawTarget(i,out){
      if(id==='inkpaw'){
        const u=clamp((K.cat.lying.amount-.025)/.939,0,1);
        const p=marks.paws[i].at(u);
        return fromStage(p.x,p.y,out).applyMatrix4(frame());
      }
      const [x,y]=d.paws[i];return out.set((x-d.paws[0][0])*unit,(d.paws[0][1]-y)*unit,0).applyMatrix4(frame());
    }
    // A cel carries its own registration for hats, eyes, pointer hits and bubbles.
    // Preserve the drawn proportions as both the feet and face move across the desk.
    function landmark([x,y]){
      const target=[ax+ux*x+vx*y,ay+uy*x+vy*y];
      const neighbours=pins.map(([px,py,sx,sy,mx,my])=>{
        const dx=(x-px)*ux+(y-py)*vx,dy=(x-px)*uy+(y-py)*vy;
        return {w:1/(.01+(px-x)**2+(py-y)**2)**2,source:[sx+dx,sy+dy],half:mx===undefined?null:[mx+dx,my+dy]};
      }).sort((a,b)=>b.w-a.w).slice(0,4);
      const sum=neighbours.reduce((n,p)=>n+p.w,0);
      const centroid=key=>neighbours.reduce((v,p)=>[v[0]+p[key][0]*p.w/sum,v[1]+p[key][1]*p.w/sum],[0,0]);
      const source=centroid('source'),half=neighbours[0].half?centroid('half'):null;
      const end=h.surfacePin(mesh,x/720,y/360),point=new THREE.Vector2();
      function at(t){
        const first=half&&t>7/15?half:source,last=half&&t<=7/15?half:target;
        const u=half?(t<=7/15?t*15/7:(t*15-7)/8):t;
        return point.set(first[0]+(last[0]-first[0])*u,first[1]+(last[1]-first[1])*u);
      }
      return Object.assign(out=>{if(activeMesh!==cel)return side?.active?side.sample(x,y,out):end(out);
        const p=at(index/15);return fromStage(p.x,p.y,out).applyMatrix4(group.matrixWorld);},{at});
    }
    const midEye=[(d.eyes[0][0]+d.eyes[1][0])/2,(d.eyes[0][1]+d.eyes[1][1])/2];
    const eyesAt=d.eyes.map(landmark),mouth=landmark(d.mouth);
    // The garment sits on the brisket, between the chin and the front pads.
    // The flank is behind the neck even when it projects to the side of it.
    const [neckX,neckY]=d.neck;
    const pawX=(d.paws[0][0]+d.paws[1][0])/2,pawY=Math.min(d.paws[0][1],d.paws[1][1]);
    const shoulderSpan=(d.head[2]||75)*.57;
    const marks={mouth,chest:[landmark([neckX-shoulderSpan,neckY+4]),
      landmark([neckX+shoulderSpan,neckY+1]),
      landmark([.75*neckX+.25*pawX,neckY+.69*(pawY-neckY)])],eye:landmark(midEye),crown:landmark(d.crown),neck:landmark(d.neck),paws:d.paws.map(landmark),ears:d.ears.map(landmark),
      temple:landmark([d.ears[0][0],midEye[1]-30]),edge:landmark([d.head[0]-d.head[2],midEye[1]-17]),
      speech:landmark([d.ears[1][0],d.ears[1][1]-20]),tail:landmark(d.tail),flank:landmark(d.flank)};
    const amount={value:0},outgoing=[c.mesh,...c.parts.map(p=>p.mesh),...c.outlines,c.whiskers?.mesh].filter(Boolean).map(o=>o.material);
    const prop=K.restProp(group),lipLocal=V(),bodyLayers=new Map();
    function dogBody(hidden){
      if(!dog)return;
      if(!hidden){for(const [o,mask] of bodyLayers)o.layers.mask=mask;bodyLayers.clear();return;}
      if(bodyLayers.size)return;
      function visit(o){
        if(!o || o===c.mesh || o.userData.wearable)return;
        if((o.isMesh||o.isSprite)&&!bodyLayers.has(o)){bodyLayers.set(o,o.layers.mask);o.layers.disable(0);}
        o.children.forEach(visit);
      }
      K.cat.portraitRoots.forEach(visit);
    }
    let down=0,tailTuck=0,previousTime=null;
    const chinX=(d.neck[0]-d.paws[0][0])*unit,chinY=(d.paws[0][1]-d.neck[1])*unit;
    function pose(lie,t,sleep,flick,headYaw,state){
      const active=lie>.025;amount.value=active?1:0;
      activeMesh=active?(lie>=.964?mesh:cel):null;mesh.visible=activeMesh===mesh;cel.visible=activeMesh===cel;
      for(const m of outgoing)m.visible=!active;
      dogBody(active);
      const delta=previousTime==null?0:clamp(t-previousTime,0,.12);previousTime=t;
      if(!mesh.visible){down=tailTuck=0;prop.update(null);side?.update(false,1);}
      if(!active)return;
      group.matrix.copy(c.mesh.matrixWorld).invert().multiply(frame());group.matrixWorldNeedsUpdate=true;group.updateWorldMatrix(false,true);
      const activeUniforms=(mesh.visible?awakeMaterial:cel.material).uniforms;
      for(const key of ['poseL','poseR'])activeUniforms[key].value.copy(c.uniforms[key].value);
      activeUniforms.jaw.value=c.uniforms.jaw.value;activeUniforms.tongue.value=c.uniforms.tongue.value;
      if(cel.visible){
        const next=Math.round(15*clamp((lie-.025)/.939,0,1));
        if(index!==next){
          index=next;const u=cel.material.uniforms,k=index/15;u.cell.value.set(index%4,index>>2);
          for(let i=0;i<2;i++){
            const p=eyesAt[i].at(k),e=i?u.eyeR:u.eyeL;e.value.set((p.x-box[0])/span,(p.y-box[1])/span,d.eyes[i][2]*ux/span,d.eyes[i][3]*vy/span);
            const foot=marks.paws[i].at(k);(i?u.padR:u.padL).value.set((foot.x-box[0])/span,(foot.y-box[1])/span);
          }
          const m=mouth.at(k);u.mouth.value.set((m.x-box[0])/span,(m.y-box[1])/span,d.mouth[2]*ux/span);
          u.padSize.value.set(d.pawRadius*ux/span,23*vy/span);
        }
        return;
      }
      const sc=state?.scene;
      const kind=sc?.floor?sc.kind:null;
      const age=sc?.readyAt!=null?t-sc.readyAt:0;
      const env=kind?smooth(0,.58,age)*(1-smooth(sc.dur-.85,sc.dur,t-sc.t0)):0;
      const feeding=kind==='drink'||kind==='snack'||kind==='chew';
      const stretch=kind==='stretch'?env*Math.sin(Math.PI*.5*smooth(0,1.15,age)):0;
      const eating=feeding?env:0;
      // The skull rotates about the neck as a unit. Only the chest between chin and planted
      // paws shortens. Ramp the head separately so a tap first lifts the chin, then the chest.
      const sideScene=kind==='sidelying',LS=state?.lying;
      const sideNap=state?.asleep && LS?.landed && !LS.up && t-LS.landed>18;
      side?.update(sideNap || (sideScene&&age>1.25&&t<sc.t0+sc.dur-1.2),delta);
      const pillow=sideScene?env:0;
      const target=Math.max(smooth(.30,.94,sleep),eating,stretch*.52,pillow,side?.weight?1:0);
      down+=(target-down)*(1-Math.exp(-delta*(target>down?4.6:10)));
      const chewing=kind==='chew',drinking=kind==='drink';
      const burst=drinking?1-smooth(1.15,1.32,age%1.62):1;
      const bite=eating*burst*(.5-.5*Math.cos(age*(drinking?23:chewing?12:9)));
      const tilt=down*(dog?.105:.13)+(chewing?.036*bite:0);
      const cos=Math.cos(tilt),sin=Math.sin(tilt);
      const u=awakeMaterial.uniforms;
      u.jaw.value=Math.max(c.uniforms.jaw.value,bite*(drinking?.25:.39));
      u.tongue.value=Math.max(c.uniforms.tongue.value,drinking?bite:0);
      const meal=drinking?'water':sc?.food==='mousse'?'mousse':sc?.food==='chickenKibble'?'grain':sc?.food==='kibble'?'fishBowl':chewing?'bone':'fish';
      const propX=(d.mouth[0]-d.paws[0][0])*unit-.022;
      const floorY=(d.paws[0][1]-Math.max(...d.paws.map(p=>p[1])))*unit;
      const bowl=['water','mousse','grain','fishBowl'].includes(meal);
      const width=unit*(bowl?124:chewing?115:86);
      for(const key of ['poseL','poseR']){
        const eye=u[key].value;
        eye.y+=(.38-eye.y)*eating;
        eye.z=Math.max(eye.z,.16*bite,pillow);
      }

      const breath=.013*Math.sin(t*(sleep>.5?2.3:3.2));
      const tail=side?.tailSkin || sternalTail;
      const tuckWant=state?.asleep && !LS?.up ? 1 : 0;
      tailTuck+=(tuckWant-tailTuck)*(1-Math.exp(-delta*(tuckWant?2.2:5)));
      // A relaxed tail curls in, rests, then gives a small sweep and settles.
      // Sample scene time directly so this also works at the low idle frame rate.
      const phase=((t+d.tip[0]*.047)%6.1)/2.5;
      const sweep=phase<1?Math.sin(Math.PI*phase)**2:0;
      const arc=phase<1?sweep*Math.sin(2*Math.PI*phase):0;
      const tipX=unit*tail.inward*(12*tailTuck+8*sweep+8*arc);
      const tipY=unit*(17*tailTuck+19*sweep)+flick*(1-.82*down)+stretch*(dog?.12:.06);
      for(let i=0;i<2;i++){
        const paw=group.worldToLocal(offsets[i].copy(K.cat.arms[i].paw.position));
        paw.x=clamp(paw.x-(d.paws[i][0]-d.paws[0][0])*unit,-.46,.46);
        paw.y=clamp(paw.y-(d.paws[0][1]-d.paws[i][1])*unit,-.42,.56);
      }
      for(let i=0;i<weights.length;i++){
        const w=weights[i],[a,b]=w.paws,den=Math.max(1,a+b);
        const tip=tail.influence[i];
        if(side?.active){
          pos.setXYZ(i,w.x+tipX*tip,w.y+breath*w.rib+tipY*tip,0);
          continue;
        }
        const dx=w.x-chinX,dy=w.y-chinY;
        const hx=w.skull*((cos-1)*dx-sin*dy-.042*down);
        const hy=w.skull*(sin*dx+(cos-1)*dy-drop*unit*down+.014*bite
          -.14*eating*dy-.043*eating);
        const fore=(a+b)/den,brace=chewing&&!bowl?eating:0;
        const pawX=(a*offsets[0].x+b*offsets[1].x)/den, pawY=(a*offsets[0].y+b*offsets[1].y)/den;
        const planted=Math.max(stretch,eating,down);
        pos.setXYZ(i,w.x+hx-stretch*(.10*w.head+.38*a+.23*b)/den+.065*brace*(a-b)+.024*headYaw*w.head+pawX*(1-planted)+tipX*tip,
          w.y+hy+breath*(.18*w.head+w.rib)+stretch*(dog?.42*w.rump:.26*w.rump+.10*w.rib)+tipY*tip+pawY*(1-planted)+.065*brace*fore,0);
      }
      pos.needsUpdate=true;
      if(!feeding){prop.update(null);return;}
      mouth(lipLocal);group.worldToLocal(lipLocal);
      let fx=propX,fy=floorY+width*(bowl?.19:.115),angle=0;
      if(meal==='fish'){
        const lift=env*smooth(.22,.75,age);
        angle=lift*(.98+.09*bite);
        fx+=(lipLocal.x-.34*width*Math.cos(angle)-fx)*lift;
        fy+=(lipLocal.y-.34*width*Math.sin(angle)-fy)*lift;
      }else if(meal==='bone'){
        angle=-.11+.055*bite;
        fy+=env*clamp(lipLocal.y-width*.095-fy,0,.052);
      }
      prop.update(meal,fx,fy,width,env,angle,drinking?bite:0,lipLocal);
    }
    return {mesh,marks,amount,pawTarget,pose,side,get activeMesh(){return activeMesh;},
      setLook(s){side?.setLook(s);lastGirth=s.figureShape?.girth||1;
        if(s.whiskers===false&&!bareTexture)bareTexture=new THREE.CanvasTexture(h.muzzleBase(painting,eyes,[d.mouth[0]/720,d.mouth[1]/360]));
        if(s.whiskers===false&&!bareSheet){
          const sheetCopy=document.createElement('canvas'),tile=document.createElement('canvas'),size=sheet.width/4;
          sheetCopy.width=sheetCopy.height=sheet.width;tile.width=tile.height=size;
          const atlas=sheetCopy.getContext('2d'),one=tile.getContext('2d');
          for(let i=0;i<16;i++){
            const x=(i%4)*size,y=(i>>2)*size,k=i/15;
            one.clearRect(0,0,size,size);one.drawImage(sheet,x,y,size,size,0,0,size,size);
            const feature=mark=>{const p=mark.at(k);return [(p.x-box[0])/span,(p.y-box[1])/span];};
            const cleaned=h.muzzleBase(tile,eyesAt.map(feature),feature(mouth));
            atlas.drawImage(cleaned,x,y);cleaned.width=cleaned.height=1;
          }
          tile.width=tile.height=1;bareSheet=new THREE.CanvasTexture(sheetCopy);
        }
        awakeMaterial.uniforms.art.value=s.whiskers===false?bareTexture:textures[0];
        cel.material.uniforms.art.value=s.whiskers===false?bareSheet:textures[1];},
      hit(uv){if(side?.active)return side.headHit(uv)?'pet':'drag';if(activeMesh===cel){const p=marks.eye.at(index/15);return Math.hypot((box[0]+uv.x*span-p.x)/44,(box[1]+(1-uv.y)*span-p.y)/41)<1?'pet':'drag';}
        return ((uv.x*720-d.head[0])/d.head[2])**2+(((1-uv.y)*360-d.head[1])/d.head[3])**2<1.12?'pet':'drag';},
      includeBounds(fn,v){if(side?.active){side.bounds(fn,v);return;}if(mesh.visible)for(const i of ink)fn(v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld));
        const activeUniforms=(mesh.visible?awakeMaterial:cel.material).uniforms;
      for(const key of ['poseL','poseR'])activeUniforms[key].value.copy(c.uniforms[key].value);
      activeUniforms.jaw.value=c.uniforms.jaw.value;activeUniforms.tongue.value=c.uniforms.tongue.value;
      if(cel.visible){const [l,top,r,b]=bounds[index];for(const x of [l,r])for(const y of [top,b])fn(fromStage(box[0]+span*x,box[1]+span*y,v).applyMatrix4(group.matrixWorld));}},
      dispose(){dogBody(false);side?.dispose();prop.dispose();c.mesh.remove(group);for(const o of [mesh,cel]){o.geometry.dispose();o.material.dispose();}textures.forEach(t=>t.dispose());bareTexture?.dispose();bareSheet?.dispose();}
    };
  };
})();
