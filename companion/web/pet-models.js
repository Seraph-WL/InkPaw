// User-supplied ornaments are independent of the model. They attach only
// to named sockets on the selected skeleton, and own their GPU resources.
'use strict';
K.createPetAttachments=()=>{
  let extras=[],partsKey='';
  function replace(parts){
    const key=JSON.stringify(parts||[]);
    if(partsKey===key)return;
    partsKey=key;
    for(const mesh of extras){
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    extras=(parts||[]).map(p=>{
      let g;
      switch(p.geometry){
        case 'sphere':g=new THREE.SphereGeometry(.5,20,14);break;
        case 'cone':g=new THREE.ConeGeometry(.5,1,22);break;
        case 'box':g=new THREE.BoxGeometry(1,1,1);break;
        case 'cylinder':g=new THREE.CylinderGeometry(.5,.5,1,22);break;
      }
      const mesh=new THREE.Mesh(g,K.flat(p.color));
      mesh.userData.anchor=p.anchor;
      mesh.position.fromArray(p.position);mesh.scale.fromArray(p.size);
      mesh.rotation.set(...p.rotation.map(THREE.MathUtils.degToRad));
      return mesh;
    });
  }
  function reanchor(map){
    for(const mesh of extras){
      const parent=map?.[mesh.userData.anchor];
      if(!parent)mesh.parent?.remove(mesh);
      else if(mesh.parent!==parent)parent.add(mesh);
    }
  }
  return {replace,reanchor};
};
