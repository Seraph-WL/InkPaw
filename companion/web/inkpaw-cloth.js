// Fitted clothes for the skinned InkPaw torso. The shop's mannequin and
// illustrated pets keep the standalone models in shop-items.js.
'use strict';
(() => {
  const {V,clamp}=K;
  function pattern(sailor){
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=256;
    const c=canvas.getContext('2d');
    c.lineJoin=c.lineCap='round';
    const navy='#335878',cream='#fff2cf',gold='#efb559',green='#609471';
    function path(shape,color,width=0){
      if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(shape));}
      else{c.fillStyle=color;c.fill(new Path2D(shape));}
    }
    // Center front at 512. Join the collar and waist ties across the back seam.
    for(const side of [-1,1]){
      c.save();c.translate(512,0);c.scale(side,1);
      if(sailor){
        path('M-1 6H514V143H290Q239 102 153 103L71 106L58 235H-1Z',navy);
        path('M-1 17H514V110H286L250 65L165 93L70 100L-1 156Z','#507da0');
        path('M-1 0H514V95H307L260 49L172 75L-1 109Z',cream);
        path('M0 95L168 60L263 34L312 82H514',navy,7);
        path('M-1 0H120L-1 73Z','#fffaf0');
        path('M0 214H50L58 153M514 129H294L269 114',cream,6);
        path('M0 2H514','#294a68',23);
        path('M0 16H514',navy,5);
        c.translate(0,-18);
        path('M1 127L39 171L24 167L18 183L-1 152Z','#bf4639');
        path('M-1 123Q69 71 51 143Q36 150 -1 134Z','#e55f47');
        path('M40 123L16 129L40 133Z','#ab3f37');
      }else{
        const strap='M39 90L147 52Q279 32 331 61L484 100';
        const belt='M514 100H290L239 84L191 88L71 103';
        path(strap,cream,23);path(strap,gold,5);
        path(belt,green,30);path(belt,cream,5);
        path('M-1 88H83L125 101L72 107L51 235Q36 249 -1 249Z',green);
        path('M0 96H77M0 227Q26 229 48 213',cream,6);
        path('M-1 127H40L37 182L-1 194Z',gold);
        path('M0 178V145M0 157L14 143M0 170L17 156',cream,5);
        c.translate(0,12);
        path('M513 86L462 132L480 134L481 156L514 98Z','#42805e');
        path('M514 85Q433 20 450 92Q466 110 514 92Z',green);
      }
      c.restore();
    }
    c.fillStyle=gold;
    c.beginPath();c.arc(sailor?512:0,sailor?110:100,15,0,2*Math.PI);c.fill();
    if(!sailor){c.beginPath();c.arc(1024,100,15,0,2*Math.PI);c.fill();}
    const texture=new THREE.CanvasTexture(canvas);
    texture.wrapS=THREE.RepeatWrapping;
    return texture;
  }

  // Weld split normals/UV seams for the solver. Use the torso's own triangles,
  // including its two armholes. Dress UVs are independent of the coat atlas.
  function cut(torso){
    const {attributes:{position},index}=torso.geometry;
    const points=[],lookup=new Map(),rings=new Map(),sources=[],faces=[],links=[];
    for(let i=0;i<position.count;i++){
      const bind=V().fromBufferAttribute(position,i);
      if(bind.y<.84 || bind.y>1.52)continue;
      const key=bind.toArray().join();
      if(!lookup.has(key)){
        const ring=rings.get(bind.y)||new THREE.Box3();
        rings.set(bind.y,ring.expandByPoint(bind));
        lookup.set(key,points.length);
        points.push({i,bind,ring,skin:V(),normal:V(),p:V(),old:V(),goal:V(),
          mobility:clamp((1.445-bind.y)*2.4,0,1)});
      }
      sources[i]=lookup.get(key);
    }
    for(const pt of points){
      const center=pt.ring.getCenter(V()),size=pt.ring.getSize(V());
      pt.u=.5+Math.atan2((pt.bind.x-center.x)/size.x,(pt.bind.z-center.z)/size.z)/(2*Math.PI);
      pt.v=(pt.bind.y-.8475)/.6675;
    }
    const seen=new Set(),uv=[],indices=[],render=[],seam=new Map();
    for(let i=0;i<index.count;i+=3){
      const face=[0,1,2].map(j=>sources[index.getX(i+j)]);
      if(face.includes(undefined))continue;
      const wrap=face.some(j=>points[j].u<.25);
      faces.push(face.map(j=>points[j]));
      face.forEach((j,k)=>{
        const pt=points[j],u=pt.u-(wrap && pt.u>.75?1:0),key=j+':'+u;
        if(!seam.has(key)){
          seam.set(key,render.length);render.push(pt);uv.push(u,pt.v);
        }
        indices.push(seam.get(key));
        const other=face[(k+1)%3],edge=Math.min(j,other)*points.length+Math.max(j,other);
        if(!seen.has(edge)){
          seen.add(edge);
          links.push({a:pt,b:points[other],length:pt.bind.distanceTo(points[other].bind)});
        }
      });
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(render.length*3),3).setUsage(THREE.DynamicDrawUsage));
    return {points,faces,links,render,geometry};
  }

  K.createFittedCloth=(torso,sailor)=>{
    const {points,faces,links,render,geometry}=cut(torso);
    const material=new THREE.MeshBasicMaterial({map:pattern(sailor),side:THREE.DoubleSide,alphaTest:.45});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='InkPaw cloth';mesh.frustumCulled=false;
    const inverse=new THREE.Matrix4(),delta=V(),tmp=V(),cross=V();
    let lastTime=-Infinity;
    function step(t,dressing){
      const dt=t-lastTime;
      lastTime=t;
      // SkinnedMesh.updateMatrixWorld refreshes bindMatrixInverse even on
      // a frozen review frame. Object3D.updateWorldMatrix does not.
      torso.updateMatrixWorld(true);
      mesh.updateWorldMatrix(true,false);
      inverse.copy(mesh.matrixWorld).invert();
      for(const v of points){
        torso.boneTransform(v.i,v.skin).applyMatrix4(torso.matrixWorld);
        v.normal.set(0,0,0);
      }
      for(const [a,b,c] of faces){
        cross.crossVectors(delta.subVectors(b.skin,a.skin),tmp.subVectors(c.skin,a.skin));
        a.normal.add(cross);b.normal.add(cross);c.normal.add(cross);
      }
      // Project against the posed surface, with a small tangential travel
      // limit so a moving shoulder cannot pull an armhole over the foreleg.
      for(const v of points){
        v.normal.normalize();
        v.goal.copy(v.skin).addScaledVector(v.normal,.018+.009*v.mobility+.032*dressing);
        v.goal.y+=.055*dressing;
        if(dt<=0 || dt>.18 || !v.mobility || v.p.distanceToSquared(v.goal)>.09){
          v.p.copy(v.goal);v.old.copy(v.p);
        }
      }
      const ticks=clamp(Math.ceil(dt*60),1,6),h=clamp(dt/ticks,0,1/60);
      for(let n=0;n<ticks;n++){
        for(const v of points)if(v.mobility){
          delta.subVectors(v.p,v.old).multiplyScalar(Math.exp(-h*13));
          v.old.copy(v.p);
          v.p.add(delta);v.p.y-=4.2*h*h*v.mobility;
          v.p.lerp(v.goal,(1-v.mobility*.8)*h*22);
        }
        for(let pass=0;pass<3;pass++){
          // Relax the warp, weft and diagonal shear constraints. Allow the
          // chest to expand when it rolls forwards over the folded paws.
          for(const {a,b,length} of links){
            const weight=a.mobility+b.mobility;
            if(!weight)continue;
            delta.subVectors(b.p,a.p);
            const rest=.25*length+.75*a.skin.distanceTo(b.skin);
            delta.multiplyScalar((1-rest/Math.max(1e-6,delta.length()))*.65/weight);
            a.p.addScaledVector(delta,a.mobility);b.p.addScaledVector(delta,-b.mobility);
          }
          for(const v of points)if(v.mobility){
            delta.subVectors(v.p,v.goal);
            const d=delta.dot(v.normal);
            delta.addScaledVector(v.normal,-d).clampLength(0,.017*v.mobility);
            v.p.copy(v.goal).add(delta).addScaledVector(v.normal,clamp(d,-.008*v.mobility,.036*v.mobility));
          }
        }
      }
      const pos=geometry.attributes.position;
      for(let i=0;i<render.length;i++){
        tmp.copy(render[i].p).applyMatrix4(inverse);
        pos.setXYZ(i,tmp.x,tmp.y,tmp.z);
      }
      pos.needsUpdate=true;
    }
    return {mesh,step,dispose(){
      mesh.parent?.remove(mesh);geometry.dispose();material.map.dispose();material.dispose();
    }};
  };
})();
