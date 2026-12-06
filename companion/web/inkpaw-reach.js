// Blender supplies the control curves, bind joints, closed foreleg meshes and vertex weights.
// The mouse is a live contact target; solve the elbow in depth to keep each bone its bind length.
'use strict';
(() => {
  const {V,clamp,smooth}=K;
  function makeLeg(src,part){
    const joints=src.joints.map(p=>V(...p)), [root,elbow,wrist,toe]=joints;
    const lengths=[root.distanceTo(elbow),elbow.distanceTo(wrist)];
    const bindAxes=[elbow.clone().sub(root).normalize(),wrist.clone().sub(elbow).normalize()];
    const pole=elbow.clone().sub(root),axis=wrist.clone().sub(root).normalize();
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const geom=new THREE.BufferGeometry(), xyz=new Float32Array(src.vertices.length*3), uv=[];
    const crop=part.mesh.material.uniforms.crop.value,indices=[];
    for(const [x,y] of src.uv)uv.push((x-crop.x)/(crop.z-crop.x),1-(y-crop.y)/(crop.w-crop.y));
    for(let j=0;j<src.rings-1;j++)for(let k=0;k<src.sides;k++){
      const a=j*src.sides+k,b=j*src.sides+(k+1)%src.sides;
      indices.push(a,b,b+src.sides,a,b+src.sides,a+src.sides);
    }
    for(let k=1;k<src.sides-1;k++){
      const end=(src.rings-1)*src.sides;
      indices.push(0,k+1,k,end,end+k,end+k+1);
    }
    const position=new THREE.BufferAttribute(xyz,3).setUsage(THREE.DynamicDrawUsage);
    geom.setIndex(indices);geom.setAttribute('position',position);geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geom.boundingSphere=new THREE.Sphere(V(),3);
    const lastOrigin=V(Infinity,0,0),lastPad=V(Infinity,0,0),padTurn=new THREE.Quaternion(),normal=V(0,0,1);
    const previous=part.mesh.geometry,side=part.mesh.material.side;
    let lastKeyboard=false,lastFold=0;
    const now=[V(),V(),V()],quats=[new THREE.Quaternion(),new THREE.Quaternion()];
    const skin=src.vertices.map((p,i)=>({
      weight:src.weights[Math.floor(i/src.sides)],
      v:[0,1,2].map(j=>V(...p).sub(joints[j]))
    }));
    // Linear skinning narrows a fur sleeve as the tucked elbow unfolds towards
    // the camera. Preserve the transverse profile of each authored mesh ring.
    const ringSide=new Float32Array(skin.length);
    for(let ring=0;ring<src.rings;ring++){
      const start=ring*src.sides;
      let mid=0;
      for(let k=0;k<src.sides;k++)mid+=src.vertices[start+k][0]/src.sides;
      for(let k=0;k<src.sides;k++)ringSide[start+k]=src.vertices[start+k][0]-mid;
    }
    const dir=V(),bend=V(),segment=V(),v=V(),sum=V();
    function restore(){
      if(part.mesh.geometry!==geom)return;
      part.mesh.geometry=previous;part.mesh.material.side=side;part.mesh.material.uniforms.boundLeg.value=0;
      lastOrigin.x=Infinity;part.lastRootX=NaN;part.mesh.userData.reachJoints=null;
    }
    function pose(pad,keyboard,edge){
      const origin=now[0].set(part.mesh.position.x,part.mesh.position.y,root.z);
      const fold=edge*smooth(.15,.88,Math.abs(pad.x-toe.x));
      if(lastKeyboard===keyboard && lastFold===fold && lastOrigin.distanceToSquared(origin)<1e-10 && lastPad.distanceToSquared(pad)<1e-10)return;
      lastKeyboard=keyboard;
      lastFold=fold;
      lastOrigin.copy(origin);lastPad.copy(pad);
      // Turn the toes with the forearm while keeping the pad itself over the switch.
      const reach=clamp((toe.x-pad.x)/1.10,-1,1);
      const fur=keyboard ? .16*smooth(.18,.84,Math.abs(pad.x-toe.x)) : 0;
      padTurn.setFromAxisAngle(normal,-.37*reach*(1-.45*fold));
      now[2].subVectors(wrist,toe).applyQuaternion(padTurn).add(pad);
      dir.subVectors(now[2],origin);
      const distance=Math.max(.001,dir.length());dir.divideScalar(distance);
      const span=clamp(distance,Math.abs(lengths[0]-lengths[1])+.0001,lengths[0]+lengths[1]-.0001);
      now[2].copy(origin).addScaledVector(dir,span);
      bend.copy(pole);bend.x+=(.46+.48*fold)*reach;
      bend.addScaledVector(dir,-bend.dot(dir)).normalize();
      const along=(lengths[0]**2-lengths[1]**2+span**2)/(2*span);
      now[1].copy(origin).addScaledVector(dir,along).addScaledVector(bend,Math.sqrt(Math.max(0,lengths[0]**2-along**2)));
      for(let j=0;j<2;j++)quats[j].setFromUnitVectors(bindAxes[j],segment.subVectors(now[j+1],now[j]).normalize());
      part.mesh.geometry=geom;part.mesh.material.side=THREE.FrontSide;
      // The closed skin carries its own edge. Its socket can now be in front
      // of black flank or empty desk, far from the sampled seated chest texel.
      part.mesh.material.uniforms.boundLeg.value=1;
      for(let i=0;i<skin.length;i++){
        const s=skin[i];sum.set(0,0,0);
        for(let j=0;j<3;j++){
          if(!s.weight[j])continue;
          v.copy(s.v[j]);if(j<2)v.x+=ringSide[i]*fur;v.applyQuaternion(j<2?quats[j]:padTurn);
          sum.addScaledVector(v.add(now[j]),s.weight[j]);
        }
        // Orthographic ink over the live perspective desk. Keep the relief of each
        // ring for the contour, and the pad on the same contact plane as the prop.
        position.setXYZ(i,sum.x-origin.x,sum.y-origin.y,.15+(sum.z-.15)*.12);
      }
      position.needsUpdate=true;
      part.mesh.userData.tip.subVectors(toe,wrist).applyQuaternion(padTurn).add(now[2]).sub(part.mesh.position);
      part.mesh.userData.tip.z=.15;
      part.mesh.userData.reachJoints=now;
      part.dx=part.mesh.userData.tip.x-part.x+origin.x-root.x;
      part.dy=part.mesh.userData.tip.y-part.y+origin.y-root.y;
    }
    return {pose,restore,dispose(){restore();geom.dispose();},toe,root,lengths};
  }

  K.makeInkPawReach=function(c){
    const asset=K.inkpawReachAsset,legs=asset.legs.map((src,i)=>makeLeg(src,c.parts[i]));
    const rows=asset.poses,near=rows[21],far=rows[37],row=new Float64Array(8);
    const settleFrames=[69,69,69,69,64,64,69,69];
    const from=new Float64Array(8),pad=[V(),V()];
    let mode='sit',age=0,releaseFrom=0,weight=0;
    function read(frame){
      const f=clamp(frame-1,0,rows.length-1),n=Math.floor(f),a=rows[n],b=rows[Math.min(n+1,rows.length-1)];
      for(let i=0;i<8;i++)row[i]=a[i]+(b[i]-a[i])*(f-n);
    }
    function stop(){
      mode='sit';weight=0;row.fill(0);
      for(const leg of legs)leg.restore();
    }
    function update(owns,contact,dt,disabled,keyTravel){
      if(disabled){if(mode!=='sit')stop();return false;}
      if(owns && (mode==='sit'||mode==='return')){
        from.set(row);
        if(mode==='sit'){
          for(let j=0;j<2;j++){
            const p=c.parts[j];from[4+j*2]=p.dx||0;from[5+j*2]=p.dy||0;
          }
        }
        mode='grip';age=0;
      }else if(!owns && mode==='grip'){
        from.set(row);releaseFrom=weight;mode='return';age=0;
      }
      if(mode==='sit')return false;
      age+=dt;
      if(mode==='grip'){
        const frame=Math.min(22,1+age*59);
        read(frame);const reach=smooth(2,22,frame),lead=smooth(1,17,frame);
        const dx=contact.x-legs[0].toe.x,dy=contact.y-legs[0].toe.y;
        const extra=clamp((dx-near[4])/(far[4]-near[4]),-.85,1.8);
        for(let i=0;i<4;i++)row[i]+=extra*(far[i]-near[i])*lead;
        row[2]+=(dy-near[5]-extra*(far[5]-near[5]))*.50*lead;
        row[4]+=(dx-near[4])*reach;row[5]+=(dy-near[5])*reach;
        for(let i=0;i<8;i++)row[i]+=from[i]*(1-reach);
        weight=lead;
      }else{
        const frame=Math.min(73,45+age*53);
        read(frame);
        for(let i=0;i<8;i++){
          const end=settleFrames[i],u=1-smooth(45,end,frame);
          row[i]=row[i]*releaseFrom+(from[i]-far[i]*releaseFrom)*u;
        }
        weight=releaseFrom*(1-smooth(45,73,frame));
        if(frame===73){stop();return false;}
      }
      // A key can take over while the mouse arm is still releasing.
      // Let the chest track the new contact instead of finishing a stale drag.
      if (keyTravel && mode==='return') return false;
      c.plantedSeat=0;c.haunchX=row[0];c.leanSin=Math.sin(row[3]);c.leanCos=Math.cos(row[3])-1;
      // carryChest rotates around the pelvis. Put the middle of the ribs at the
      // authored control point, then protract the shoulder only within that envelope.
      const lever=.86-c.hipY;
      c.leanSlide=row[1]+lever*c.leanSin;c.leanSink=row[2]-lever*c.leanCos;
      for(let i=0;i<2;i++)pad[i].copy(legs[i].toe).add(vOffset.set(row[4+2*i],row[5+2*i],0));
      return true;
    }
    const vOffset=V(),wrist=V();
    function fitShoulder(i,part,target){
      // Keep the mouse within the two-bone envelope even on the widest keyboard.
      // Move the scapula before IK runs. The brace stays in its authored footprint.
      const leg=legs[i],j=asset.legs[i].joints;
      wrist.copy(target).add(vOffset.fromArray(j[2])).sub(leg.toe);
      const sx=part.mesh.position.x,sy=part.mesh.position.y;
      const dx=wrist.x-sx,dy=wrist.y-sy;
      const available=(leg.lengths[0]+leg.lengths[1])*.982;
      const d=Math.hypot(dx,dy);
      if(d>available){part.mesh.position.x+=dx*(1-available/d);part.mesh.position.y+=dy*(1-available/d);}
    }
    // Keyboard travel supplies a point on the same contact plane as the mouse.
    // Reuse the bound leg through release so the elbow never switches to a stretched strip mid-stroke.
    const keyPad=V();
    function draw(i,part,delta,edge=0){
      const target=delta?keyPad.copy(legs[i].toe).add(vOffset.set(delta.x,delta.y,0)):pad[i];
      fitShoulder(i,part,target);legs[i].pose(target,!!delta,edge);
    }
    function span(i,lateral,edge){
      const leg=legs[i];
      const unfolded=(leg.lengths[0]+leg.lengths[1])*.975+leg.toe.distanceTo(assetWrist[i]);
      const sideStep=Math.max(edge,smooth(.57,.94,Math.abs(lateral)));
      return unfolded+(leg.toe.distanceTo(leg.root)*1.19-unfolded)*sideStep;
    }
    const assetWrist=asset.legs.map(src=>V(...src.joints[2]));
    return {update,draw,span,
      restore(i){legs[i].restore();},get weight(){return weight;},
      dispose(){for(const leg of legs)leg.dispose();}};
  };
})();
