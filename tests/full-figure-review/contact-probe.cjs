// Install in the review iframe only. Count triangle crossings, not overlaps
// of projected silhouettes. Include the jaw shape key before skinning (r128
// boneTransform by itself reads the bind position, even for an open mouth).
module.exports = function installContactProbe() {
  const figure=K.cat.art.mesh;
  const part=name=>figure.getObjectByName(name);
  const ray=new THREE.Ray(), hit=K.V(), p=K.V(), delta=K.V(), weight=new THREE.Vector4();
  const ids=new THREE.Vector4(), matrix=new THREE.Matrix4();
  function surface(mesh,distal=false){
    const g=mesh.geometry, attr=g.attributes, xyz=attr.position;
    const vertices=Array.from({length:xyz.count},()=>K.V());
    const faces=[], box=new THREE.Box3();
    for(let i=0;i<g.index.count;i+=3){
      const indices=[0,1,2].map(j=>g.index.getX(i+j));
      // Exclude the continuous shoulder/upper arm at its sewn chest seam.
      if(distal && indices.some(k=>xyz.getY(k)>.52))continue;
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
  window.posedVertices=name=>{
    const snapshot=surface(part(name));
    snapshot.update();
    return snapshot.vertices;
  };
  const parts={left:surface(part('Foreleg.L'),true),right:surface(part('Foreleg.R'),true),
    head:surface(part('Head Mesh')),mouth:surface(part('Mouth')),chest:surface(part('Torso')),
    tail:surface(part('Tail')),rearL:surface(part('HindPaw.L Mesh')),rearR:surface(part('HindPaw.R Mesh'))};
  const wear=part('InkPaw neckwear');
  parts.strap=surface(wear.children[0]);
  parts.bell=surface(wear.children[1].children[0]);
  parts.whiskL=surface(part('Whiskers.L'));
  parts.whiskR=surface(part('Whiskers.R'));
  window.probeContacts=()=>{
    K.scene.updateMatrixWorld(true);
    for(const part of Object.values(parts))part.update();
    const contacts=[];
    for(const arm of ['left','right']){
      for(const name of ['head','mouth','chest','tail','rearL','rearR','strap','bell','whiskL','whiskR']){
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
