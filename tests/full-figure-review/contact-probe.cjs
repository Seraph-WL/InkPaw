// Install in the review iframe only. Count triangle crossings, not overlaps
// of projected silhouettes. Include the jaw shape key before skinning (r128
// boneTransform by itself reads the bind position, even for an open mouth).
module.exports = function installContactProbe() {
  const figure=K.cat.art.mesh;
  const part=name=>figure.getObjectByName(name);
  const ray=new THREE.Ray(), hit=K.V(), p=K.V(), delta=K.V(), weight=new THREE.Vector4();
  const ids=new THREE.Vector4(), matrix=new THREE.Matrix4();
  function surface(mesh,distal=false,verticesOnly=false){
    const g=mesh.geometry, attr=g.attributes, xyz=attr.position;
    const vertices=Array.from({length:xyz.count},()=>K.V());
    const faces=[], box=new THREE.Box3();
    for(let i=0;!verticesOnly && i<(g.index?.count??xyz.count);i+=3){
      const indices=[0,1,2].map(j=>g.index?g.index.getX(i+j):i+j);
      // Exclude the sewn seams at the shoulder or the base of the tail.
      if(distal && indices.some(k=>mesh.name==='Tail'?xyz.getX(k)<.2:xyz.getY(k)>.52))continue;
      faces.push({points:indices.map(k=>vertices[k]),box:new THREE.Box3()});
    }
    const update=()=>{
      const morph=g.morphAttributes.position || [];
      for(let i=0;i<xyz.count;i++){
        const v=vertices[i];
        if(!mesh.isSkinnedMesh)v.fromBufferAttribute(xyz,i);
        else if(!morph.length)mesh.boneTransform(i,v);
        else {
          p.fromBufferAttribute(xyz,i);
          for(let k=0;k<morph.length;k++){
            const influence=mesh.morphTargetInfluences[k];
            if(!influence)continue;
            delta.fromBufferAttribute(morph[k],i);
            if(!g.morphTargetsRelative)delta.sub(v.fromBufferAttribute(xyz,i));
            p.addScaledVector(delta,influence);
          }
          p.applyMatrix4(mesh.bindMatrix);
          ids.fromBufferAttribute(attr.skinIndex,i);
          weight.fromBufferAttribute(attr.skinWeight,i);
          v.setScalar(0);
          for(let j=0;j<4;j++){
            if(!weight.getComponent(j))continue;
            const id=ids.getComponent(j), sk=mesh.skeleton;
            matrix.multiplyMatrices(sk.bones[id].matrixWorld,sk.boneInverses[id]);
            v.addScaledVector(delta.copy(p).applyMatrix4(matrix),weight.getComponent(j));
          }
          v.applyMatrix4(mesh.bindMatrixInverse);
        }
        v.applyMatrix4(mesh.matrixWorld);
      }
      box.makeEmpty();
      for(const face of faces)box.union(face.box.setFromPoints(face.points));
    };
    return {faces,box,vertices,update};
  }
  function pierces(edges,[a,b,c]){
    for(let i=0;i<3;i++){
      ray.origin.copy(edges[i]);
      ray.direction.subVectors(edges[(i+1)%3],ray.origin);
      if(ray.intersectTriangle(a,b,c,false,hit) &&
        hit.distanceToSquared(ray.origin)<ray.direction.lengthSq())return true;
    }
    return false;
  }
  function intersects(a,b){
    if(!a.box.intersectsBox(b.box))return false;
    for(const f of a.faces){
      if(!f.box.intersectsBox(b.box))continue;
      for(const g of b.faces){
        if(f.box.intersectsBox(g.box) && (pierces(f.points,g.points)||pierces(g.points,f.points)))return true;
      }
    }
    return false;
  }
  // The hand-built pins use both indexed meshes and baked triangle lists.
  // Snapshot actual surfaces in world space, including moving pendants.
  window.accessorySurface=group=>{
    const parts=[];
    group.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      const part=surface(mesh);
      part.update();
      parts.push(part);
    });
    return parts;
  };
  window.accessoryCrosses=(a,b)=>a.some(left=>b.some(right=>intersects(left,right)));
  function foldsThroughItself({faces}){
    for(let i=0;i<faces.length;i++)for(let j=i+1;j<faces.length;j++){
      const a=faces[i],b=faces[j];
      if(!a.box.intersectsBox(b.box))continue;
      // Adjacent faces, including duplicates along the GLB UV seam, share
      // a vertex by design. Only compare disjoint patches of the same paw.
      if(a.points.some(pt=>b.points.some(q=>q.distanceToSquared(pt)<1e-12)))continue;
      if(pierces(a.points,b.points)||pierces(b.points,a.points))return true;
    }
    return false;
  }
  // Snapshot in world space with the same skin and shape keys used for contacts.
  // Pass a mesh directly when an outfit test has switched characters.
  window.posedVertices=target=>{
    const snapshot=surface(typeof target==='string'?part(target):target,false,true);
    snapshot.update();
    return snapshot.vertices;
  };
  // The UV seam duplicates the first vertex of each ring. Exclude the
  // end discs and guard hair vertices, then order from hip to tip.
  window.tailSections=()=>{
    const shell=part('Tail').geometry,{uv,position}=shell.attributes,rows=new Map();
    for(let i=0;i<uv.count;i++){
      const v=uv.getY(i);
      if(!rows.has(v))rows.set(v,[]);
      rows.get(v).push(i);
    }
    const rings=[...rows].filter(([,r])=>r.length===13).sort(([a],[b])=>a-b)
      .map(([,r])=>r.sort((a,b)=>uv.getX(a)-uv.getX(b)).slice(0,-1));
    if(rings.length!==20)throw Error('Missing tail cross sections: '+rings.length);
    if(position.getX(rings[0][0])>position.getX(rings[19][0]))rings.reverse();
    const path=rings.map(()=>K.V()),a=K.V(),b=K.V(),normal=K.V(),tri=shell.index.array;
    function measure(fur){
      let length=0,bulk=0;
      const radii=[];
      for(let j=0;j<rings.length;j++){
        const center=path[j].setScalar(0),ring=rings[j];
        for(const vertex of ring)center.add(fur[vertex]);
        center.divideScalar(ring.length);
        if(j)length+=center.distanceTo(path[j-1]);
        // Sum the oriented triangle areas. The regular 12-gon has
        // area 3r², so this is an equivalent radius for a bent section.
        normal.setScalar(0);
        for(let k=0;k<ring.length;k++){
          a.subVectors(fur[ring[k]],center);
          b.subVectors(fur[ring[(k+1)%ring.length]],center);
          normal.add(a.cross(b));
        }
        radii.push(Math.sqrt(normal.length()/6));
      }
      for(let i=0;i<tri.length;i+=3){
        bulk+=fur[tri[i]].dot(b.crossVectors(fur[tri[i+1]],fur[tri[i+2]]));
      }
      return {length,bulk:Math.abs(bulk)/6,radii};
    }
    return {rings,path,measure};
  };
  // Use the indexed cap mesh, including the sloping sides. Changing the
  // layout can replace the entire mesh as well as just its geometry.
  let capMesh,capGeometry,caps;
  function updateCaps(){
    const mesh=K.keyboard.group.children.find(c=>c.geometry?.attributes.skinCoords);
    if(capMesh!==mesh || capGeometry!==mesh.geometry){
      capMesh=mesh;capGeometry=mesh.geometry;
      caps=surface(mesh);
    }
    caps.update();
  }
  const whale=K.cat.art.id==='deepseekChan';
  const arms=whale?['Hand.L Mesh','Hand.R Mesh','Arm.L','Arm.R']:['Foreleg.L','Foreleg.R'];
  const tail=whale?['Fluke Mesh','Tail']:['Tail'];
  const surfaces=new Map();
  const triangle=new THREE.Triangle(),closest=K.V(),top=K.V();
  function distanceToSurface(names,point){
    let gap=Infinity;
    for(const name of names){
      for(const face of surfaces.get(name).faces){
        if(face.box.distanceToPoint(point)>=gap)continue;
        triangle.set(...face.points).closestPointToPoint(point,closest);
        gap=Math.min(gap,point.distanceTo(closest));
      }
    }
    return gap;
  }
  function ensureSurfaces(){
    if(surfaces.size)return;
    for(const name of [...arms,...tail])surfaces.set(name,surface(part(name)));
  }
  window.probeBallGap=(center,radius)=>{
    K.scene.updateMatrixWorld(true);
    ensureSurfaces();
    surfaces.get(arms[0]).update();
    return distanceToSurface([arms[0]],center)-radius;
  };
  if(whale){
    // The shoulder seams touch the bodice by design. Check the free
    // arms and hands against the apron, pleated hem and crossed legs.
    const lap=new Map();
    let seams;
    window.probeSeatedHands=(checkSleeves=false)=>{
      const {hits}=window.probeStroke();
      if(!lap.size){
        for(const name of ['Apron','Skirt','Leg.L','Leg.R','Mary Jane.L','Mary Jane.R']){
          lap.set(name,surface(part(name)));
        }
      }
      for(const [name,mesh] of lap){
        mesh.update();
        for(const arm of arms)if(intersects(surfaces.get(arm),mesh))hits.push(arm+'-'+name);
      }
      if(checkSleeves){
        seams ??= ['Bodice','Bib','Sleeve.L','Sleeve.R'].map(name=>surface(part(name)));
        for(const mesh of seams)mesh.update();
        const [top,bib,left,right]=seams;
        if(!intersects(left,top) && !intersects(left,bib))hits.push('loose sleeve L');
        if(!intersects(right,top) && !intersects(right,bib))hits.push('loose sleeve R');
      }
      return {hits,hands:arms.slice(0,2).map(n=>surfaces.get(n).vertices)};
    };
  }
  // A marker can coincide with the key while the skin goes through it,
  // or sit between vertices on a perfectly planted pad.
  window.probeStroke=(key,barContact)=>{
    K.scene.updateMatrixWorld(true);
    updateCaps();
    const hits=[];
    ensureSurfaces();
    for(const [name,mesh] of surfaces){
      mesh.update();
      if(intersects(mesh,caps))hits.push(name+'-cap');
    }
    for(const name of tail)for(const arm of arms){
      if(intersects(surfaces.get(name),surfaces.get(arm)))hits.push(name+'-'+arm);
    }
    const gap=key?.down?distanceToSurface(arms.slice(0,2),K.keyboard.keyTop(key,top)):Infinity;
    const barGap=barContact?distanceToSurface(tail,barContact):Infinity;
    return {hits,gap,barGap};
  };
  if(whale)return;
  const parts={left:surface(part('Foreleg.L'),true),right:surface(part('Foreleg.R'),true),
    head:surface(part('Head Mesh')),mouth:surface(part('Mouth')),chest:surface(part('Torso')),
    tail:surface(part('Tail')),rearL:surface(part('HindPaw.L Mesh')),rearR:surface(part('HindPaw.R Mesh'))};
  const wear=part('InkPaw neckwear');
  parts.strap=surface(wear.children[0]);
  parts.bell=surface(wear.children[1].children[0]);
  if(K.cat.art.id==='spaniel'){
    parts.nose=surface(part('Nose'));
    parts.earL=surface(part('Ear.L Mesh'));
    parts.earR=surface(part('Ear.R Mesh'));
  }else{
    parts.whiskL=surface(part('Whiskers.L'));
    parts.whiskR=surface(part('Whiskers.R'));
  }
  const obstacles=Object.keys(parts).filter(k=>k!=='left' && k!=='right');
  // During a meal the deforming jaw and paws must clear the actual rim.
  // Only the tongue can dip into the water or collect a loose portion.
  let serving;
  window.probeDish=dish=>{
    const [,tongue,tray]=dish.children,bowl=tray.children[0];
    if(serving?.bowl!==bowl){
      const ceramic=bowl.children.filter(m=>m.isMesh);
      const portions=bowl.children.filter(m=>m.isGroup);
      const food=portions.map(piece=>{
        const meshes=[];
        piece.traverse(m=>{if(m.isMesh && m.geometry.index)meshes.push(surface(m));});
        return meshes;
      });
      const skin={left:surface(part('Foreleg.L')),right:surface(part('Foreleg.R')),
        rearL:parts.rearL,rearR:parts.rearR,head:parts.head,mouth:parts.mouth,chest:parts.chest};
      if(parts.nose)Object.assign(skin,{nose:parts.nose,earL:parts.earL,earR:parts.earR});
      serving={bowl,skin,plate:ceramic.map(m=>surface(m)),food,portions,lick:surface(tongue)};
    }
    K.scene.updateMatrixWorld(true);
    const {skin,plate,portions,food,lick}=serving;
    const hits=[],touches=[];
    for(const mesh of plate)mesh.update();
    for(const [name,mesh] of Object.entries(skin)){
      mesh.update();
      if(plate.some(obstacle=>intersects(mesh,obstacle)))hits.push(name);
    }
    if(tongue.visible){
      lick.update();
      if(dish.userData.kind==='water' && intersects(lick,plate.at(-1)))touches.push('water');
      for(let i=0;i<portions.length;i++){
        if(!portions[i].visible)continue;
        if(food[i].some(m=>{m.update();return intersects(lick,m);}))touches.push(i);
      }
    }
    return {hits,touches};
  };
  window.probePawKeycaps=()=>{
    K.scene.updateMatrixWorld(true);
    updateCaps();
    const hits=[];
    for(const name of ['left','right']){
      parts[name].update();
      if(intersects(parts[name],caps))hits.push(name);
    }
    return hits;
  };
  // Check actual toes, not the IK target. A single plane at key height
  // counts a paw hovering behind the case as a contact. Include the rim
  // and plate, the live key bevels and the lower desk as separate supports.
  let deck;
  const tips=[parts.left,parts.right].map(m=>Array.from(new Set(m.faces.flatMap(f=>f.points))));
  const supportBox=new THREE.Box3(),normal=K.V();
  window.probeForeSupport=()=>{
    const hits=window.probePawKeycaps();
    const board=K.keyboard;
    const housing=board.hitMeshes.filter(m=>m!==capMesh);
    if(!deck || housing.some((m,i)=>deck[i]?.geometry!==m.geometry)){
      deck=housing.map(m=>({geometry:m.geometry,mesh:surface(m)}));
    }
    for(const {mesh} of deck){
      mesh.update();
      for(const name of ['left','right']){
        if(intersects(parts[name],mesh))hits.push(name+'-case');
      }
    }
    const gap=[parts.left,parts.right].map((paw,i)=>{
      let nearest=Math.max(0,paw.box.min.y-board.group.position.y);
      supportBox.copy(paw.box).expandByScalar(.035);
      for(const target of [caps,...deck.map(d=>d.mesh)]){
        if(!target.box.intersectsBox(supportBox))continue;
        for(const face of target.faces){
          if(!face.box.intersectsBox(supportBox))continue;
          triangle.set(...face.points);
          if(Math.abs(triangle.getNormal(normal).y)<.62)continue;
          for(const v of tips[i]){
            if(v.y>face.box.max.y+nearest || v.y<face.box.min.y-nearest)continue;
            if(v.x>face.box.max.x+nearest || v.x<face.box.min.x-nearest)continue;
            if(v.z>face.box.max.z+nearest || v.z<face.box.min.z-nearest)continue;
            nearest=Math.min(nearest,triangle.closestPointToPoint(v,closest).distanceTo(v));
          }
        }
      }
      return nearest;
    });
    return {hits,gap};
  };
  let freeTail,haunches;
  window.probeTailContacts=(ears=false)=>{
    K.scene.updateMatrixWorld(true);
    freeTail??=surface(part('Tail'),true);
    haunches??={'Haunch.L':surface(part('Haunch.L')),'Haunch.R':surface(part('Haunch.R'))};
    freeTail.update();
    const contacts=[];
    const obstacles=['chest','left','right','rearL','rearR','Haunch.L','Haunch.R'];
    if(ears && parts.earL)obstacles.push('earL','earR');
    for(const name of obstacles){
      const other=parts[name]||haunches[name];
      other.update();
      if(intersects(freeTail,other))contacts.push('tail-'+name);
    }
    if(foldsThroughItself(freeTail))contacts.push('tail-self');
    return contacts;
  };
  window.probeContacts=()=>{
    K.scene.updateMatrixWorld(true);
    for(const part of Object.values(parts))part.update();
    const contacts=[];
    for(const arm of ['left','right']){
      for(const name of obstacles){
        if(intersects(parts[arm],parts[name]))contacts.push(arm+'-'+name);
      }
    }
    if(intersects(parts.left,parts.right))contacts.push('arms');
    for(const key of ['left','right']){
      if(foldsThroughItself(parts[key]))contacts.push(key+'-self');
    }
    return contacts;
  };
};
