// Live fur correction for the feline tail. The root, five bone lengths
// and terminal pad are still controlled by the reach solver.
'use strict';
(() => {
  const {V,clamp,smooth,mix}=K;
  // The Blender sweep has 20 rings, 12 longitudes and a duplicated UV seam.
  // The desk stroke passes *behind* the wrist. Offsets below describe its
  // rounded intermediate sections relative to the moving hip and contact.
  const deskArc=[null,[.069,-.087,-.175],[.155,-.072,-.334],[.26,-.014,-.457],
    [.405,.096,-.568],[.561,.206,-.626],[.726,.301,-.636],[.893,.365,-.595],
    [1.026,.382,-.501],[1.135,.373,-.369],[1.221,.345,-.228],[1.269,.324,-.070],
    [1.318,.308,.086],[1.325,.282,.197],[1.305,.252,.293],[1.272,.212,.371],
    [1.242,.154,.423],[1.226,.096,.455],[1.223,.043,.469]];
  const circle=Array.from({length:13},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);

  K.felineTail=function(mesh,root,curl,posedPoint,leg){
    const g=mesh.geometry,keys=mesh.morphTargetDictionary,tri=g.index.array;
    const {uv,position,skinIndex,skinWeight}=g.attributes;
    const shapes=g.morphAttributes.position,coat=shapes[keys.Fan];
    const {bones,boneInverses}=mesh.skeleton;
    const rings=[],locks=[],caps=[],rows=new Map();
    for(let i=0;i<position.count;i++){
      const v=uv.getY(i);
      if(!rows.has(v))rows.set(v,[]);
      rows.get(v).push(i);
    }
    for(const [v,ids] of rows){
      if(ids.length===13){
        ids.sort((a,b)=>uv.getX(a)-uv.getX(b));
        rings.push({v,ids,center:V(),aim:V(),inverse:new THREE.Matrix3()});
      }else if(ids.length===1){
        // Long coats have one extra vertex in each pointed tuft. Follow
        // the four neighbouring *posed* corners, whose weights differ.
        const i=ids[0],near=new Set();
        for(let k=0;k<tri.length;k+=3){
          if(tri[k]!==i && tri[k+1]!==i && tri[k+2]!==i)continue;
          for(let n=k;n<k+3;n++)if(tri[n]!==i)near.add(tri[n]);
        }
        locks.push({i,near:[...near],inverse:new THREE.Matrix3()});
      }else caps.push(...ids);
    }
    rings.sort((a,b)=>a.v-b.v);
    if(rings.length!==20 || locks.some(lock=>lock.near.length!==4))throw Error('Invalid feline tail sweep');
    if(position.getX(rings[0].ids[0])>position.getX(rings[19].ids[0]))rings.reverse();

    // Where shaft and rump meet, restore the part of the lift lost
    // to the pelvis in the skin weights. Include the closing triangles.
    function pelvisWeight(i){
      for(let n=i*4;n<i*4+4;n++)if(bones[skinIndex.array[n]]===root.parent)return skinWeight.array[n];
      return 0;
    }
    for(const ring of rings)ring.pelvisWeight=pelvisWeight(ring.ids[0]);
    const socketCap=caps.filter(pelvisWeight);

    // Scratch is per loaded cat. A ring shares one weighted skin matrix.
    // Work in desk coordinates and send only the displacement back to bind space.
    const point=Array.from({length:position.count},()=>V()),raw=point.map(()=>V());
    const a=V(),b=V(),normal=V(),delta=V(),out=V(),offset=V();
    const tangent=V(),axis=V(),up=V(),lastAxis=V(),target=V();
    const joint=new THREE.Matrix4(),linear=new THREE.Matrix3(),part=new THREE.Matrix3();
    const bind=new THREE.Matrix3().setFromMatrix4(mesh.bindMatrix);
    function skin(i,inverse){
      offset.setScalar(0);
      linear.multiplyScalar(0);
      for(let n=4*i;n<4*i+4;n++){
        const w=skinWeight.array[n],k=skinIndex.array[n];
        if(!w)continue;
        joint.multiplyMatrices(bones[k].matrixWorld,boneInverses[k]);
        part.setFromMatrix4(joint);
        offset.addScaledVector(a.setFromMatrixPosition(joint),w);
        for(let j=0;j<9;j++)linear.elements[j]+=part.elements[j]*w;
      }
      offset.add(a.setFromMatrixPosition(mesh.bindMatrix).applyMatrix3(linear));
      linear.multiply(bind);
      inverse.copy(linear).invert();
    }
    function midpoint({ids,center}){
      center.setScalar(0);
      for(let n=0;n<12;n++)center.add(point[ids[n]]);
      return center.multiplyScalar(1/12);
    }
    function radius(ring){
      const center=midpoint(ring),ids=ring.ids;
      normal.setScalar(0);
      for(let n=0;n<12;n++){
        a.subVectors(point[ids[n]],center);
        b.subVectors(point[ids[n+1]],center);
        normal.add(delta.crossVectors(a,b));
      }
      // The area of a regular dodecagon is 3 r². The cross sum is twice that.
      return Math.sqrt(normal.length()/6);
    }
    function volume(){
      let sum=0;
      for(let n=0;n<tri.length;n+=3){
        sum+=point[tri[n]].dot(a.crossVectors(point[tri[n+1]],point[tri[n+2]]));
      }
      return Math.abs(sum)/6;
    }
    let lastFullness,restLength,restVolume;
    function measureCurl(fullness){
      lastFullness=fullness;
      for(let i=0;i<position.count;i++){
        point[i].fromBufferAttribute(position,i)
          .addScaledVector(a.fromBufferAttribute(shapes[keys.Coil],i),curl)
          .addScaledVector(a.fromBufferAttribute(shapes[keys.Plume],i),fullness);
      }
      restLength=0;
      for(let j=0;j<rings.length;j++){
        const ring=rings[j];
        ring.radius=radius(ring);
        if(j)restLength+=ring.center.distanceTo(rings[j-1].center);
      }
      // Skinning bends the authored rest curl. Across the cast its seated
      // arc and volume are about 94% of the unposed Coil + Plume surface.
      restLength*=.943;
      restVolume=.943*volume();
    }
    function readPose(weights,turning){
      for(const ring of rings){
        skin(ring.ids[0],ring.inverse);
        for(const i of ring.ids){
          const p=point[i].fromBufferAttribute(position,i);
          for(let n=0;n<weights.length;n++)if(weights[n])p.addScaledVector(a.fromBufferAttribute(shapes[n],i),weights[n]);
          p.applyMatrix3(linear).add(offset);
          if(!turning)raw[i].copy(p);
        }
        if(turning)midpoint(ring);
        else{
          ring.current=radius(ring);
          ring.aim.copy(ring.center);
        }
      }
      if(!turning)for(const i of caps)posedPoint.call(mesh,i,point[i]);
    }
    function placeLocks(){
      for(const {i,near} of locks){
        const tip=point[i].setScalar(0);
        for(const v of near)tip.add(point[v]);
        tip.multiplyScalar(.25);
      }
    }
    function deskCurve(pat,fullness,beat){
      const origin=rings[0].center,end=rings[19].center;
      for(let j=1;j<19;j++){
        const [x,y,z]=deskArc[j],w=smooth(6,19,j);
        const outside=.05*Math.max(0,fullness)*smooth(6,11,j)*(1-smooth(11,18,j));
        const bend=.52*(2.75-restLength)*smooth(1.5,6.3,j)*(1-smooth(5.8,15.7,j));
        // A slight phase lead carries the sweep from the hip to the tip.
        const swish=smooth(4,10,j)*(1-smooth(9,14,j))*Math.sin(Math.PI*beat+.22*(15-j));
        a.set(origin.x+x+(end.x-origin.x-1.223)*w-outside+.019*swish,
          origin.y*(1-smooth(0,6,j))+y+end.y*smooth(1.5,17.5,j)+.019*swish,
          origin.z+z+(end.z-origin.z-.47)*w+bend);
        rings[j].aim.lerp(a,pat);
        // The middle of the tail trails the tip as the seated curl opens.
        // spread() blends by pat, so this offset vanishes at both ends.
        rings[j].aim.z-=.55*(1-pat)*smooth(0,5,j)*(1-smooth(6,12,j));
      }
    }
    function orient(j,ring,pat){
      // Carry the previous frame of the curve through the bend to avoid
      // twisting the painted stripes or folding the inside of the plume.
      tangent.subVectors(rings[j+1].aim,rings[j-1].aim).normalize();
      axis.subVectors(point[ring.ids[0]],ring.center);
      axis.addScaledVector(tangent,-tangent.dot(axis)).normalize();
      if(j>1){
        lastAxis.addScaledVector(tangent,-tangent.dot(lastAxis)).normalize();
        axis.lerp(lastAxis,.58*pat).normalize();
      }
      lastAxis.copy(axis);
      up.crossVectors(tangent,axis);
    }
    const shoulder=V(),elbow=V(),carpus=V(),toe=V(),lever=V(),rel=V();
    // The side of the brush facing the paw changes during a chord.
    // Follow the three segments of the working leg, including a flexed
    // wrist, so only the coat directly under that leg needs to flatten.
    function clearance(p,start,end){
      lever.subVectors(end,start);
      rel.subVectors(p,start);
      const t=clamp(rel.dot(lever)/Math.max(.0001,lever.lengthSq()),0,1);
      return rel.addScaledVector(lever,-t).length();
    }
    function spread(desk,space,pat,wrist,crossing){
      const tap=space+desk;
      const liftFur=smooth(.05,.57,space);
      if(space>.014){
        leg.upper.getWorldPosition(shoulder);
        leg.lower.getWorldPosition(elbow);
        leg.paw.getWorldPosition(carpus);
        leg.toe.getWorldPosition(toe);
      }
      // When a paw holds the outer modifier the brush has space to
      // fan beside it. Keep the upper surface tucked below the wrist.
      const outside=locks.length && liftFur ? smooth(1.18,1.365,carpus.x) : 0;
      const corner=outside ? outside*
        (1-smooth(.34,.51,carpus.z))*smooth(.89,.998,space) : 0;
      // On the keyboard the inner and lower surfaces are constrained.
      // Keep the full shaft beside the hip and comb the distal fur down
      // as a returning forearm crosses the bar.
      const tension=smooth(.21,.92,tap);
      // Let the inner coat clear the bend before fanning it sideways.
      const fan=1-smooth(0,.04,desk);
      // As the hips lean out to reach a corner, lift the brush off the
      // desk. Follow the widest bend back in as the key takes weight.
      const lean=locks.length?smooth(.30,.45,rings[0].center.x):0;
      // A plain Space stroke opens farther along the shaft than a
      // thump. Carry that bend past the wrist as one arc. Ending the
      // offset at the elbow would fold the next two rings on release.
      const keyOnly=locks.length ? 1-Math.max(crossing,smooth(0,.04,desk)) : 0;
      // Reaching for the far row also carries the hip forward. Leave
      // room beside it without pushing the outer bend off the desk.
      const forward=smooth(-.795,-.665,rings[0].center.z)*smooth(.8,.955,space);
      // Shorter seated curls have less length to spare. Round their
      // bends in flight, then follow the back of the hip on contact.
      const reach=locks.length?0:fan*liftFur*(1-smooth(2.45,2.59,restLength));
      const freeTurn=reach*(1-smooth(.7,.98,space));
      const planted=reach-freeTurn;
      const outer=smooth(1.49,1.69,rings[12].center.x);
      const broad=Math.max(smooth(1.354,1.54,rings[8].center.x),smooth(1.49,1.69,rings[10].center.x));
      const guide=mix(lean*Math.max(pat,smooth(1.40,1.52,rings[8].center.x)),broad,keyOnly);
      const folding=locks.length ? smooth(.04,.39,desk) : 0;
      // Carry the widest turn past the thigh as the brush rolls over.
      // The wrist guide takes over on Space. Both end rings stay fixed.
      const clearanceX=locks.length ? .113*smooth(.081,.31,desk)*(1-smooth(.48,.72,desk))*
        (1-smooth(0,.05,space))*smooth(.16,.24,rings[11].radius) : 0;
      for(let j=1;j<19;j++){
        const ring=rings[j],{ids,center,current:r}=ring;
        // The tuft turns back on itself near the bend of a desk tap.
        // Let a full plume compress in the same way under a crossing wrist.
        const bend=locks.length ? smooth(8,12,j)*(1-smooth(15,18,j)) : 0;
        const press=bend ? Math.max(folding,wrist*liftFur*Math.max(outside,smooth(.216,.246,ring.radius))) : 0;
        const rest=ring.radius*(1-.084*press*bend);
        const width=1.01+(.041+.048*smooth(.115,.182,rest))*tension;
        const extra=clamp(width*rest-r,0,.153)*smooth(.7,4.2,j)*(1-smooth(15.8,18.85,j));
        const low=1-smooth(13.05,16,j);
        const feather=mix(1-smooth(10,15.66,j),low,smooth(.02,.43,space));
        const strength=1-.14*smooth(.52,1,tap)+.05*space+.05*smooth(.125,.21,rest);
        const grow=strength*feather*extra/Math.max(.035,r);
        const round=rest*(1.008+.044*smooth(.105,.222,rest)+.089*(1-pat))*(1-.31*smooth(15,19,j));
        if(pat)orient(j,ring,pat);
        const soften=.34*freeTurn*(1-smooth(7,10,j));
        const before=rings[j-1].center,after=rings[j+1].center;
        const dx=soften*(before.x+after.x-2*center.x)-.017*planted*smooth(2,5,j)*(1-smooth(5,8,j));
        const dz=soften*(before.z+after.z-2*center.z)+.016*planted*smooth(0,2.4,j)*(1-smooth(2.4,5.4,j));
        // On the way from a thump to Space the brush passes between
        // the hock and a wrist on a modifier. Carry the whole section
        // around the hock, then behind the wrist.
        const roundHip=clearanceX*smooth(6,14,j)*(1-smooth(17,19,j));
        const hock=.042*crossing*smooth(8,11,j)*(1-smooth(13,17,j));
        const inwards=guide*smooth(3,7,j)*mix(.121*(1-smooth(9+5*pat,12+7*pat,j)),
          (.142+.067*outer-.038*smooth(7.4,10,j)*forward)*(1-smooth(9,18,j)),keyOnly);
        const rise=locks.length ? .032*smooth(.25,.40,rings[0].center.x)*smooth(0,4,j)*(1-smooth(6,9,j)) : 0;
        // A short-haired tip can graze the inner edge of a planted
        // wrist on the last part of a quick Space stroke. Guide only
        // the nearby rings, keeping the contact patch fixed.
        const tuck=!locks.length && wrist && liftFur && j>13 ? .013*wrist*liftFur*smooth(13,16,j)*(1-smooth(17,19,j))
          *smooth(.08,.18,carpus.x-center.x)*(1-smooth(.25,.345,clearance(center,carpus,toe))) : 0;
        let sweep=crossing*smooth(11.5,14.6,j)*(1-smooth(17,19,j));
        if(sweep){
          const gap=Math.min(clearance(center,elbow,carpus),clearance(center,carpus,toe));
          sweep*=.048*(1-smooth(.39,.55,gap));
        }
        // Keep the contact patch on the moving key.
        const brush=liftFur*smooth(12,14.6,j)*(1-smooth(16.8,18,j));
        const flare=brush*clamp((locks.length?1.12:1.015)*rest-r-.58*grow*r,0,.109)/Math.max(.03,r);
        const lift=locks.length && fan && brush ? wrist*fan*liftFur*smooth(.28,.47,toe.y) : 0;
        const comb=locks.length && liftFur ? wrist*liftFur*smooth(9,13,j)*(1-smooth(15,17.6,j))
            *clamp((.93+.06*corner)*rest-r,0,.074+.009*corner)/Math.max(.048,r) : 0;
        for(let n=0;n<ids.length;n++){
          const p=point[ids[n]];
          delta.subVectors(p,center);
          out.x=Math.max(0,delta.x+.67*r)*(1-.58*smooth(11,16,j));
          out.y=Math.max(0,delta.y+.61*r);
          if(j>=13){
            out.x*=smooth(-.35*r,.31*r,delta.y);
            out.y*=smooth(-.89*r,-.04*r,delta.x);
          }
          out.z=j<8 ? Math.min(0,delta.z-.22*r) : delta.z*(1-.78*tap)*(1-smooth(12,15,j));
          const high=smooth(-.80*r,.08*r,delta.y);
          const squeeze=wrist*smooth(6.84,9.63,j)*high;
          out.y*=1-squeeze;
          out.x*=1-.55*squeeze;
          out.z=Math.min(out.z,out.z*(1-squeeze));
          out.multiplyScalar(grow);
          const freeDistance=flare || comb ? pawClearance(p) : 0;
          out.x+=hock;
          out.z-=sweep;
          // The wrist capsule extends below the toe pad. During a lift,
          // let the distal plume fill that space, leaving room under the
          // toe marker for the curled tips of the paw.
          const below=lift ? lift*smooth(.072,.153,toe.y-p.y) : 0;
          if(flare){
            const gap=smooth(.235,.342,freeDistance),free=mix(gap,1,below);
            const guard=smooth(-.51*r,.19*r,delta.y);
            out.x+=Math.max(0,delta.x+.32*r)*flare*guard*free;
            out.z+=Math.max(0,delta.z+.48*r)*flare*guard*free;
            const height=Math.max(0,delta.y+.69*r)*flare;
            out.y+=Math.max(height*gap,Math.min(height*free,toe.y-p.y-.100));
          }
          if(comb){
            // Long outer hairs fan to the side as the forearm descends.
            // Limit their fall above the neighbouring rows and the hock.
            const fluffRate=comb*mix(smooth(.277,.366,freeDistance),1,below)*(1+.9*corner);
            const low=Math.min(0,delta.y)*fluffRate;
            out.y+=Math.max(low,-Math.max(0,p.y-.236));
            out.z+=Math.min(0,delta.z)*fluffRate*smooth(-.1,.22,p.z)*smooth(-.7*r,.24*r,-delta.x);
            out.x+=fan*Math.max(0,delta.x+.45*r)*fluffRate*smooth(.238,.328,p.y)*
              smooth(-.76*r,-.08*r,delta.y)*(1-smooth(-.5*r,.45*r,delta.y));
          }
          if(pat){
            const [x,y]=circle[n];
            target.copy(ring.aim).addScaledVector(axis,x*round).addScaledVector(up,y*round);
            out.lerp(target.sub(p),pat);
          }
          out.x+=dx-inwards-tuck+roundHip;
          out.z+=dz;
          out.y+=rise;
          if(corner && bend){
            // Test the expanded surface as well as the shaft. The outside
            // elbow can catch the last few hairs over a held modifier.
            const gap=clearance(target.addVectors(p,out),elbow,carpus);
            if(gap<.205)out.addScaledVector(rel,bend*corner*(.205-gap)/Math.max(.04,gap));
          }
          p.add(out);
        }
      }
    }
    // During Space, soften the bend around the hip without moving either
    // endpoint. Smooth along the hair and the centreline together so the
    // inner side of a tight turn does not collapse.
    const previous=circle.map(()=>V());
    function roundSweep(space,desk){
      const amount=smooth(.12,.68,space)*(1-smooth(.001,.08,desk));
      if(!amount)return;
      // The wider plume has its own combing motion below the wrist.
      // Finish the adjustment before that section or the contact rings.
      const stop=locks.length?8:13;
      for(let pass=0;pass<2;pass++){
        for(let j=0;j<=stop;j++)midpoint(rings[j]);
        for(let n=0;n<previous.length;n++)previous[n].copy(point[rings[0].ids[n]]);
        for(let j=1;j<stop;j++){
          const {ids,center}=rings[j],next=rings[j+1];
          out.addVectors(rings[j-1].center,next.center).addScaledVector(center,-2);
          const limit=amount*(locks.length ? .56*(1-smooth(4,8,j)) : 1);
          const weight=.332*limit*(1-smooth(9,13,j));
          // Return the smoothed arc to the outside of the hip on the
          // second pass before fitting its volume.
          const back=pass*.074*limit*smooth(0,1.6,j)*(1-smooth(1.5,8,j));
          const side=pass*.034*limit*smooth(2,6,j)*(1-smooth(7,10,j));
          for(let n=0;n<ids.length;n++){
            const p=point[ids[n]];
            delta.addVectors(previous[n],point[next.ids[n]]).addScaledVector(p,-2).lerp(out,.62);
            previous[n].copy(p);
            p.addScaledVector(delta,weight);
            p.z-=back;
            p.x+=side;
          }
        }
      }
    }
    // As an extended forearm lifts, the plume can lose arc length
    // between the two contact shapes. Ease the free curve behind the
    // hock, keeping the root, wrist clearance and tip target fixed.
    function recoverCurl(turn){
      let arc=0;
      for(let j=0;j<rings.length;j++){
        const c=midpoint(rings[j]);
        if(j)arc+=c.distanceTo(rings[j-1].center);
      }
      const give=turn*clamp(.67*(.989*restLength-arc),0,.13);
      if(!give)return;
      for(let j=1;j<11;j++){
        const back=give*smooth(0,4,j)*(1-smooth(4.5,10.5,j));
        for(const i of rings[j].ids)point[i].z-=back;
      }
    }
    // When a wag is interrupted the tip can already be on Space while
    // the bend beside the hock is still swinging down. Support the fur
    // there without rotating the planted tip or changing the section.
    function supportBend(){
      const floor=K.keyboard.group.position.y;
      let gap=Infinity;
      for(let j=3;j<=9;j++){
        for(const i of rings[j].ids)gap=Math.min(gap,point[i].y-floor);
      }
      const soft=.008;
      if(gap>=soft)return;
      const rise=gap<=-soft ? -gap : (soft-gap)**2/(4*soft);
      for(let j=1;j<13;j++){
        const lift=rise*smooth(0,3,j)*(1-smooth(9,13,j));
        for(const i of rings[j].ids)point[i].y+=lift;
      }
    }
    // In the first part of the roll out of a wag, carry the broad
    // outer arc behind the hock instead of straight out to the side.
    // Guide the entire section without narrowing the brush or its tip.
    function gatherBrush(){
      let edge=0;
      for(let j=9;j<=15;j++){
        for(const i of rings[j].ids)edge=Math.max(edge,point[i].x);
      }
      const give=.099*smooth(1.84,2.02,edge);
      if(!give)return;
      for(let j=6;j<19;j++){
        const tuck=give*smooth(6,12,j)*(1-smooth(13,19,j));
        for(const i of rings[j].ids){
          point[i].x-=tuck;
          point[i].z-=.68*tuck;
        }
      }
    }
    // Round the exposed bend of the brush along each strip of hair.
    // A reverse pass restores its fullness. Leave the wrist and tip free.
    function rollFur(space){
      const strength=smooth(.18,.80,space);
      if(!strength)return;
      for(let pass=0;pass<2;pass++){
        for(let n=0;n<previous.length;n++)previous[n].copy(point[rings[4].ids[n]]);
        for(let j=5;j<16;j++){
          const weight=(pass?-.33:.25)*strength*smooth(4,8,j)*(1-smooth(11,16,j));
          const {ids}=rings[j],next=rings[j+1];
          for(let n=0;n<ids.length;n++){
            const p=point[ids[n]];
            delta.addVectors(previous[n],point[next.ids[n]]).addScaledVector(p,-2);
            previous[n].copy(p);
            const free=smooth(.79,1.07,p.x)*(1-smooth(-.04,.28,p.z));
            p.addScaledVector(delta,weight*free);
          }
        }
      }
    }
    // Maintain the fur's cross section when the tail unrolls towards
    // Space. Only the contact patch should flatten against the keycap.
    const pressedTop=V();
    function keyFloor(x,z,bar,slope){
      x-=pressedTop.x;
      z-=pressedTop.z;
      // Adjacent keys can be higher than the depressed bar.
      const half=.0525*bar.w;
      const other=Math.max(smooth(.041,.071,-z),smooth(half-.041,half-.01,Math.abs(x)));
      return pressedTop.y-z*slope+.003+other*(bar.depth+.004);
    }
    function pawClearance(p){
      return Math.min(clearance(p,shoulder,elbow)-.03,clearance(p,elbow,carpus),clearance(p,carpus,toe));
    }
    function roomToMove(p){
      return Math.min(pawClearance(p),pawClearance(target.addVectors(p,delta)));
    }
    // Fit an ellipse to the posed points of the plume. The first two
    // circular components retain the direction and width of the fur
    // while taking the sharp ridge off the bend under a passing paw.
    function sectionAxes(ring){
      axis.setScalar(0);up.setScalar(0);
      for(let n=0;n<12;n++){
        const [x,y]=circle[n],p=point[ring.ids[n]];
        axis.addScaledVector(p,x/6);
        up.addScaledVector(p,y/6);
      }
    }
    function openSections(bar,slope,contact,support,hinge){
      const plume=locks.length>0;
      for(let j=1;j<18;j++){
        const ring=rings[j],r=radius(ring);
        const tip=smooth(15,18,j);
        const shape=contact*smooth(.3,3,j)*mix(support,1,smooth(8,14,j));
        const change=clamp(ring.radius/Math.max(r,.006)-1,-.26,1.13)*shape;
        const extra=r*change;
        const smoothFur=plume ? shape*.83*smooth(9,14,j) : 0;
        if(smoothFur)sectionAxes(ring);
        // Keep the inner edge of a thick plume clear of the next
        // section, particularly when the wrist holds an outer modifier.
        const inner=plume ? smooth(8,11,j)*(1-smooth(16,18,j)) : 0;
        const guard=mix(inner,1,hinge*smooth(14,17,j));
        for(let n=0;n<ring.ids.length;n++){
          const p=point[ring.ids[n]],[x,y]=circle[n];
          delta.subVectors(p,ring.center).multiplyScalar(change);
          if(change>0){
            delta.x+=extra*.89*(1-smooth(8,15,j));
            delta.z-=extra*.52*(1-smooth(5,11,j));
            delta.y+=extra*.62*(1-tip);
            delta.y*=1-.88*tip;
          }
          if(smoothFur){
            target.copy(ring.center).addScaledVector(axis,x).addScaledVector(up,y).sub(p);
            delta.addScaledVector(target,smoothFur);
          }
          if(j>=7){
            const gap=roomToMove(p);
            const free=plume ? smooth(.222,.328,gap) : smooth(.147,.241,gap);
            const edge=smooth(-.3,.8,-x*.33-y);
            delta.multiplyScalar(free*mix(1,edge,guard));
            if(plume && delta.z>0)delta.z*=1-.83*smooth(11,15,j);
          }
          if(j>=9){
            const floor=keyFloor(p.x+delta.x,p.z+delta.z,bar,slope);
            delta.y=Math.max(delta.y,Math.min(delta.length(),floor-p.y));
          }
          p.add(delta);
        }
      }
    }
    // Where the crossing wrist limited the previous pass, part the long
    // hairs sideways into free space. Taper off before the folded hock.
    function fanPlume(load){
      if(!load)return;
      for(let j=11;j<18;j++){
        const ring=rings[j];
        const gap=Math.max(0,.977*ring.radius-radius(ring));
        const give=Math.min(.078,1.51*gap)*load*smooth(10,13,j)*(1-smooth(15,18,j));
        if(!give)continue;
        for(let n=0;n<ring.ids.length;n++){
          const p=point[ring.ids[n]],[x,y]=circle[n];
          const side=clamp(-.84*x-.55*y,-1,1);
          delta.set(side,.35*(1-y),.5*side).multiplyScalar(give);
          const hock=smooth(-.12,.037,p.z);
          p.addScaledVector(delta,hock*smooth(.195,.288,roomToMove(p)));
        }
      }
    }
    // Round the cap towards the last full ring without moving the solved
    // contact ring. A radial scale here would push the tip through Space.
    function roundPad(bar,slope,contact,hinge){
      const neck=rings[17],heel=rings[18],tip=rings[19];
      const edge=radius(neck),r=radius(heel);
      const round=contact*smooth(.013,.25,1-r/heel.radius);
      if(!round)return;
      const width=clamp((.976*heel.radius-.001)/Math.max(.015,edge),.37,.845);
      delta.subVectors(neck.center,midpoint(tip)).multiplyScalar(.19*width);
      for(let n=0;n<heel.ids.length;n++){
        const p=point[heel.ids[n]],base=point[tip.ids[n]];
        target.lerpVectors(base,point[neck.ids[n]],width).sub(delta);
        target.y=Math.max(target.y,keyFloor(target.x,target.z,bar,slope));
        const open=1-hinge*smooth(-.18,.67,circle[n][1]);
        p.lerp(target,round*open*smooth(.15,.24,pawClearance(target)));
      }
    }
    // During release the last full ring can stay vertical while the
    // tip still points down. Turn the short coat along the final arc
    // once it clears the key. The contact point stays on the rig.
    const bankTip=new THREE.Quaternion();
    function softenTip(bar,slope,load){
      const pad=midpoint(rings[19]);
      const free=load*smooth(.026,.126,pad.y-keyFloor(pad.x,pad.z,bar,slope));
      if(!free)return;
      const cap=midpoint(rings[18]);
      sectionAxes(rings[18]);
      normal.crossVectors(axis,up).normalize();
      delta.subVectors(pad,cap).normalize();
      const bend=free*smooth(.016,.23,1-normal.dot(delta));
      if(!bend)return;
      const base=midpoint(rings[15]);
      tangent.subVectors(pad,base).normalize();
      delta.lerp(tangent,.28).normalize();
      for(let j=16;j<=18;j++){
        const ring=rings[j],center=midpoint(ring);
        sectionAxes(ring);
        normal.crossVectors(axis,up).normalize();
        const reach=j===16 ? .68 : j===17 ? .49 : .31;
        offset.lerpVectors(pad,base,reach).sub(center);
        bankTip.setFromUnitVectors(normal,delta);
        const turn=bend*(j===16 ? .47 : j===17 ? .82 : 1);
        for(const i of ring.ids){
          const p=point[i];
          target.subVectors(p,center).applyQuaternion(bankTip).add(center).addScaledVector(offset,.90);
          target.y=Math.max(target.y,keyFloor(target.x,target.z,bar,slope));
          p.lerp(target,turn*smooth(.168,.258,pawClearance(target)));
        }
      }
      // Ease each strip of fur into the new bend behind the cap.
      for(let j=15;j<=17;j++){
        const ids=rings[j].ids;
        for(let n=0;n<ids.length;n++){
          const p=point[ids[n]];
          target.lerpVectors(point[rings[j-1].ids[n]],point[rings[j+1].ids[n]],.5);
          target.y=Math.max(target.y,keyFloor(target.x,target.z,bar,slope));
          p.lerp(target,.45*bend*smooth(.168,.258,pawClearance(target)));
        }
      }
    }
    function keyProfile(space,desk){
      const contact=smooth(.014,.38,space)*(1-smooth(.001,.048,desk));
      if(!contact)return;
      const bar=K.keyboard.resolve('Space');
      K.keyboard.keyTop(bar,pressedTop);
      const slope=Math.tan(K.keyboard.group.rotation.x);
      const crossing=smooth(.48,.82,carpus.x)*(1-smooth(.36,.71,carpus.y));
      const outside=smooth(1.055,1.34,carpus.x);
      const fullness=locks.length ? smooth(.23,.45,rings[13].radius) : 0;
      const hinge=fullness*outside*(1-smooth(.44,.64,carpus.y));
      const free=1-outside*(1-smooth(.45,.72,carpus.y));
      const support=locks.length ? free*(1-.23*crossing)*(1-.34*fullness) : free;
      openSections(bar,slope,contact,support,hinge);
      if(locks.length)fanPlume(contact*(1-outside)*(1-.72*fullness));
      roundPad(bar,slope,contact,hinge);
      if(!locks.length)softenTip(bar,slope,contact);

      // Balance the small remaining bulk change over the free shaft.
      placeLocks();
      const ratio=restVolume/Math.max(1e-8,volume());
      const trim=clamp((ratio-1)*(ratio>1 ? .79 : .47),-.057,.125)*contact*support;
      for(let j=2;j<12;j++){
        const ring=rings[j],center=midpoint(ring);
        const scale=trim*smooth(1,5,j)*(1-smooth(8,12,j));
        for(const i of ring.ids){
          const p=point[i];
          delta.subVectors(p,center).multiplyScalar(scale);
          if(scale>0){
            delta.x+=scale*.64*ring.radius;
            delta.y=Math.max(delta.y,-Math.max(0,p.y-.228));
            delta.z-=scale*.39*ring.radius;
          }
          if(j>7)delta.multiplyScalar(smooth(.245,.355,pawClearance(p)));
          p.add(delta);
        }
      }
    }
    function fitVolume(space,desk){
      placeLocks();
      // Cross-section scales with the square of radius. Take bulk out
      // symmetrically, but return it only on the free side, clear of keys.
      const factor=Math.sqrt(restVolume/Math.max(1e-8,volume()));
      const correction=clamp((factor-1)*(factor>1?1.42:1.12),-.33,.30);
      for(let j=1;j<19;j++){
        const ring=rings[j],trim=correction*smooth(0,3,j)*(1-smooth(12,16,j));
        if(trim)midpoint(ring);
        for(const i of ring.ids){
          const p=point[i];
          if(trim<0)p.lerp(ring.center,-trim);
          else if(trim){
            delta.subVectors(p,ring.center);
            const outside=smooth(-.63*ring.radius,.04*ring.radius,delta.x);
            const safe=mix(1,outside,smooth(1.6,4.6,j));
            delta.x=Math.max(0,delta.x+.58*ring.radius);
            delta.y=Math.max(0,delta.y+.63*ring.radius);
            delta.z=Math.min(0,delta.z);
            const lift=mix(Math.min(trim,.058),trim,safe);
            p.addScaledVector(delta,lift*(1-smooth(7,13,j)));
          }
        }
      }
      keyProfile(space,desk);
      for(let j=1;j<19;j++){
        const ring=rings[j];
        for(const i of ring.ids){
          out.subVectors(point[i],raw[i]).applyMatrix3(ring.inverse);
          coat.setXYZ(i,out.x,out.y,out.z);
        }
      }
      placeLocks();
      for(const {i,inverse} of locks){
        skin(i,inverse);
        posedPoint.call(mesh,i,a);
        out.subVectors(point[i],a).applyMatrix3(inverse);
        coat.setXYZ(i,out.x,out.y,out.z);
      }
    }
    // Each section translates as a unit so its width and painted bands
    // survive the turn. The Fan morph is weighted by standing, so smooth
    // the posed path using the current lift and write the full offset.
    function roundHook(standing,lift){
      for(const ring of rings){
        ring.center.y+=standing*lift*ring.pelvisWeight;
        ring.aim.copy(ring.center);
      }
      const first=0,last=17;
      for(let pass=0;pass<3;pass++){
        a.copy(rings[first].aim);
        for(let j=first+1;j<last;j++){
          const {aim}=rings[j],after=rings[j+1].aim;
          const left=aim.distanceTo(a),right=aim.distanceTo(after);
          b.copy(aim);
          delta.lerpVectors(a,after,left/Math.max(left+right,1e-8)).sub(aim);
          aim.addScaledVector(delta,.62*(1-smooth(13,last,j)));
          a.copy(b);
        }
      }
      // Keep the original arc length between both anchored sections.
      // Stretch away from their chord to replace the depth lost to smoothing.
      const start=rings[first].center,end=rings[last].center;
      a.subVectors(end,start).divideScalar(last-first);
      let diff=0,slope=0;
      for(let j=first+1;j<=last;j++){
        const {aim,center}=rings[j],prev=rings[j-1];
        delta.subVectors(aim,prev.aim);
        const length=delta.length();
        diff+=center.distanceTo(prev.center)-length;
        slope+=length-delta.dot(a)/Math.max(length,1e-8);
      }
      const scale=clamp(diff/Math.max(.01,slope),0,.2);
      for(let j=first+1;j<last;j++){
        const aim=rings[j].aim;
        a.lerpVectors(start,end,(j-first)/(last-first));
        aim.addScaledVector(delta.subVectors(aim,a),scale);
      }
      for(const {center,aim,ids,inverse,pelvisWeight} of rings){
        delta.subVectors(aim,center);
        delta.y+=lift*pelvisWeight;
        out.copy(delta).applyMatrix3(inverse);
        for(const i of ids){
          point[i].copy(delta);
          coat.setXYZ(i,out.x,out.y,out.z);
        }
      }
      out.set(0,lift,0).applyMatrix3(rings[0].inverse);
      for(const i of socketCap)coat.setXYZ(i,out.x,out.y,out.z);
      // A lock is attached at the four corners of its panel.
      for(const {i,near,inverse} of locks){
        skin(i,inverse);
        out.setScalar(0);
        for(const v of near)out.add(point[v]);
        out.multiplyScalar(.25).applyMatrix3(inverse);
        coat.setXYZ(i,out.x,out.y,out.z);
      }
    }
    function update(amount,space,desk,fullness,wrist,beat,crossing,standing,socketLift){
      const weights=mesh.morphTargetInfluences;
      weights[keys.Fan]=0;
      const turning=amount<.001;
      if(turning && standing<.001)return;
      root.updateWorldMatrix(true,true);
      if(!turning && lastFullness!==fullness)measureCurl(fullness);
      readPose(weights,turning);
      if(turning){
        roundHook(standing,socketLift);
        coat.needsUpdate=true;
        weights[keys.Fan]=standing;
        return;
      }
      // Clear the previous lift before unrolling the brush towards Space.
      for(const i of rings[0].ids)coat.setXYZ(i,0,0,0);
      for(const i of socketCap)coat.setXYZ(i,0,0,0);
      const pat=smooth(.10,.76,desk);
      if(pat)deskCurve(pat,fullness,beat);
      spread(desk,space,pat,wrist,crossing);
      roundSweep(space,desk);
      const release=locks.length ? smooth(.002,.19,space)*(1-smooth(0,.08,desk)) : 0;
      if(release)recoverCurl(release);
      if(locks.length && space){
        rollFur(space);
        supportBend();
        gatherBrush();
      }
      fitVolume(space,desk);
      coat.needsUpdate=true;
      // Let the long outer hairs settle just after the key releases.
      weights[keys.Fan]=Math.max(amount,release);
    }
    return {update,longHair:locks.length>0};
  };
})();
