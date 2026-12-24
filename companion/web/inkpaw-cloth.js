// Cut fitted clothes on the painted torso atlas. The same pattern follows
// different sculpted shoulders, armholes and moving neck joints.
'use strict';
(() => {
  const {V,clamp}=K;
  // The mane is welded to the torso. Atlas rows 0.11…0.56 are the
  // garment pattern, even where the tips fold back over their own roots.
  // Pull only the raised ends below the neckline toward the undercoat.
  K.tuckedFur=(mesh,tile,breed)=>{
    const weight={ragdoll:.93,maine:1,linuGold:.83,linuBrown:.76,devon:.45}[breed];
    if(!weight)return;
    const {position:p,uv}=mesh.geometry.attributes,{width,height}=mesh.material.map.image;
    const curl=breed==='devon';
    const field=new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    field.name='TuckFur';
    for(let i=0;i<p.count;i++){
      const u=(uv.getX(i)*width-tile[0])/tile[2],v=(uv.getY(i)*height-tile[1])/tile[3];
      const edge=Math.abs(u-.5),x=p.getX(i),z=p.getZ(i);
      const fit=weight*K.smooth(.112,.191,v)*(1-K.smooth(.41,.56,v))*(1-K.smooth(.27,.38,edge));
      if(!fit)continue;
      const bib=1-K.smooth(.055,.19,edge);
      const shoulder=K.smooth(curl?.20:.38,curl?.32:.57,Math.abs(x));
      const compression=Math.max(0,Math.abs(x)-(curl?.288:.545))+.021*shoulder;
      const fringe=K.smooth(.23,.36,v)*(1-K.smooth(.42,.55,v));
      field.setXYZ(i,-Math.sign(x)*.82*compression*fit,
        (.034*fringe*bib+.17*compression)*fit,
        -(.58*Math.max(0,z-.451)*bib+.025*shoulder)*fit);
    }
    mesh.geometry.morphAttributes.position.push(field);
  };

  // Keep the cut and texture identity for a quick re-fit. A hidden outfit
  // owns neither a WebGL texture nor an allocated canvas backing store.
  K.fabricMap=paint=>{
    const map=new THREE.CanvasTexture(paint());
    map.addEventListener('dispose',()=>{map.image.width=map.image.height=0;});
    return {map,prepare(){
      if(map.image.width)return;
      map.image=paint();map.needsUpdate=true;
    }};
  };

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
    return canvas;
  }

  // Weld split normals/UV seams for the solver. Use the torso's own triangles,
  // including its two armholes. Dress UVs are independent of the coat atlas.
  function cut(torso,tile){
    const {attributes:{position,uv:paint},index}=torso.geometry;
    const {width,height}=torso.material.map.image;
    const points=[],lookup=new Map(),sources=[],faces=[],links=[];
    for(let i=0;i<position.count;i++){
      const bind=V().fromBufferAttribute(position,i);
      // In the long and fine coats the seam wanders in height. Its
      // latitude on the atlas is stable even where the fur is sculpted.
      const v=(paint.getY(i)*height-tile[1])/tile[3];
      if(v<.11 || v>.57)continue;
      const key=bind.toArray().join();
      if(!lookup.has(key)){
        lookup.set(key,points.length);
        const u=(paint.getX(i)*width-tile[0])/tile[2];
        points.push({i,bind,u:u>.998?0:u,latitude:v,v:clamp((.560-v)/.446,0,1),
          skin:V(),normal:V(),p:V(),old:V(),goal:V(),mobility:clamp((v-.16)*3.6,0,1)});
      }
      sources[i]=lookup.get(key);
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
          // The spaniel carries his shoulders farther back. Shift the
          // rear knot over the shoulder blades, keeping the bib in place.
          const nape=K.cat.species==='dog' ? Math.max(0,Math.cos(u*2*Math.PI)):0;
          const v=pt.v+.48*nape*pt.v*(1-pt.v);
          seam.set(key,render.length);render.push(pt);uv.push(u,v);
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

  // The five shoulder rings share their atlas coordinates with the neckwear.
  // Extra samples along a meridian are sculpted locks. Trace a strip of
  // cloth over those locks. The bend constraint also needs the five
  // original rows of short coats when a shoulder folds down to the desk.
  const levels=[.114,.162,.231,.281,.299];
  function shoulderStrips(points,panels){
    const columns=Array.from({length:16},()=>[]);
    for(const v of points){
      const x=v.u*16,i=Math.round(x);
      if(i>=2 && i<=14 && Math.abs(x-i)<.04 && v.latitude<=levels[4]+.004)
        columns[i].push(v);
    }
    const middle=i=>columns[i].find(v=>Math.abs(v.latitude-levels[2])<.004);
    const strips=[];
    for(const [i,col] of columns.entries()){
      if(col.length<levels.length)continue;
      col.sort((a,b)=>b.v-a.v);
      panels.push(col);
      if(col.length===levels.length)continue;
      const left=middle(i-1),right=middle(i+1);
      if(!left || !right)continue;
      const start=col[0],end=col[col.length-1];
      const steps=col.map(v=>{
        // Preserve the pinned edge and let the hem settle without
        // folding back between the closely spaced tips of two locks.
        v.fitted=V();
        v.mobility*=.26;
        const t=(start.v-v.v)/(start.v-end.v);
        return {v,t,bow:4*t*(1-t)};
      });
      strips.push({start,end,steps,left,right,mean:V(),across:V(),shoulder:Math.abs(i-8)>=3});
    }
    return strips;
  }

  function drape(strips,axis,normal,tmp,loft){
    // Read all crosswise tangents before changing any cloth targets.
    for(const s of strips)s.across.subVectors(s.right.skin,s.left.skin);
    for(const {start,end,across,mean,steps,shoulder} of strips){
      axis.subVectors(end.skin,start.skin);
      normal.crossVectors(axis,across).normalize();
      const scale=1/Math.max(.01,axis.lengthSq());
      let neck=0,hem=0,depth=0,weight=0;
      mean.setScalar(0);
      for(const {v,t,bow} of steps){
        tmp.subVectors(v.skin,start.skin);
        const u=clamp(tmp.dot(axis)*scale,0,1);
        const h=clamp(tmp.dot(normal),0,.132);
        // Fit the pressed fur with one least-squares arch between the same
        // endpoints. Following individual tips here would pleat the fabric.
        mean.addScaledVector(tmp.addScaledVector(axis,-t),bow);
        weight+=bow*bow;
        depth=Math.max(depth,h);
        neck=Math.max(neck,h*clamp(1.25-3*u,0,1));
        hem=Math.max(hem,h*clamp(3*u-1.75,0,1));
      }
      // A quadratic arc follows the changing span as the cat lies down.
      // Allow room under the cheek locks, less at the centre of the bib.
      if(shoulder)neck+=.019;
      const bowHeight=Math.max(0,depth*1.055-.5*(neck+hem));
      const ease=shoulder?Math.max(.010,.042-.30*depth):.008;
      tmp.copy(start.skin).addScaledVector(normal,(neck+ease)*loft);
      mean.multiplyScalar((1-loft)/weight);
      for(const {v,t,bow} of steps){
        const slope=loft*(hem-neck+(4-8*t)*bowHeight)+(4-8*t)*mean.dot(normal);
        v.fitted.copy(normal).addScaledVector(axis,-slope*scale).normalize();
        v.skin.copy(tmp).addScaledVector(axis,t).addScaledVector(normal,loft*((hem-neck)*t+bowHeight*bow)).addScaledVector(mean,bow);
      }
    }
  }

  // A small bend constraint at the shoulder. Neighbouring cloth
  // normals can cross on a compressed neckline even when the skin
  // underneath stays smooth. Redistribute only the folded material.
  function relaxShoulders(panels,left,right,shift){
    for(let pass=0;pass<2;pass++)for(const row of panels){
      for(let i=1;i<row.length-1;i++){
        const v=row[i],a=row[i-1].p,b=row[i+1].p;
        left.subVectors(v.p,a);right.subVectors(b,v.p);
        const d=left.dot(right),square=left.lengthSq()*right.lengthSq();
        // Below 60 degrees keep the simulated drape untouched.
        if(d>0 && d*d>=.25*square)continue;
        const l=left.length(),r=right.length();
        const t=clamp(l/Math.max(.0001,l+r),.25,.75);
        const weight=clamp(.5-d/Math.max(1e-8,l*r),0,1)*.86;
        shift.lerpVectors(a,b,t).sub(v.p).multiplyScalar(weight);
        // Move both samples together to preserve the cloth velocity.
        v.p.add(shift);v.old.add(shift);
      }
    }
  }

  K.createFittedCloth=(torso,sailor,item)=>{
    const {points,faces,links,render,geometry}=cut(torso,torso.userData.coatTile);
    const panels=[],strips=shoulderStrips(points,panels);
    const restShapes=['Loaf','BoardRest','SideRest'].map(n=>torso.morphTargetDictionary?.[n]).filter(i=>i!=null);
    const fabric=K.fabricMap(()=>pattern(sailor));
    fabric.map.wrapS=THREE.RepeatWrapping;
    const material=new THREE.MeshBasicMaterial({map:fabric.map,side:THREE.DoubleSide,alphaTest:.45});
    // The sailor yoke folds below a band or scarf. Cut on its own
    // latitude so the opening follows the shoulder even on a rolled side.
    const neckline={value:1};
    if(sailor)material.onBeforeCompile=shader=>{
      shader.uniforms.neckline=neckline;
      shader.fragmentShader='uniform float neckline;\n'+shader.fragmentShader.replace(
        '#include <alphatest_fragment>','#include <alphatest_fragment>\nif(vUv.y>neckline)discard;');
    };
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='InkPaw cloth';mesh.frustumCulled=false;
    const inverse=new THREE.Matrix4(),delta=V(),tmp=V(),cross=V();
    let lastTime=-Infinity;
    function release(){
      if(!material.map.image.width)return;
      // A frozen preview can draw between selecting a cached item and
      // its first fit. Never submit a canvas while its pixels are absent.
      mesh.visible=false;
      geometry.dispose();material.map.dispose();material.dispose();
      lastTime=-Infinity;
    }
    item?.addEventListener('removed',release);
    function step(t,dressing){
      fabric.prepare();mesh.visible=true;
      const dt=t-lastTime;
      lastTime=t;
      if(sailor)neckline.value=K.cat.outfit.slots.neck ? .83 : 1;
      // SkinnedMesh.updateMatrixWorld refreshes bindMatrixInverse even on
      // a frozen review frame. Object3D.updateWorldMatrix does not.
      torso.updateMatrixWorld(true);
      mesh.updateWorldMatrix(true,false);
      inverse.copy(mesh.matrixWorld).invert();
      for(const v of points){
        torso.boneTransform(v.i,v.skin).applyMatrix4(torso.matrixWorld);
        v.normal.set(0,0,0);
      }
      if(strips.length){
        let compression=0;
        for(const i of restShapes)compression+=torso.morphTargetInfluences[i]||0;
        drape(strips,delta,cross,tmp,1-clamp(compression,0,1));
      }
      for(const [a,b,c] of faces){
        cross.crossVectors(delta.subVectors(b.skin,a.skin),tmp.subVectors(c.skin,a.skin));
        a.normal.add(cross);b.normal.add(cross);c.normal.add(cross);
      }
      // Project against the posed surface, with a small tangential travel
      // limit so a moving shoulder cannot pull an armhole over the foreleg.
      for(const v of points){
        if(v.fitted)v.normal.copy(v.fitted);
        else v.normal.normalize();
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
        relaxShoulders(panels,tmp,cross,delta);
      }
      const pos=geometry.attributes.position;
      for(let i=0;i<render.length;i++){
        tmp.copy(render[i].p).applyMatrix4(inverse);
        pos.setXYZ(i,tmp.x,tmp.y,tmp.z);
      }
      pos.needsUpdate=true;
    }
    return {mesh,step,dispose(){
      item?.removeEventListener('removed',release);
      mesh.parent?.remove(mesh);release();
    }};
  };

  // All four-legged rigs share the winding of the five intact rings
  // between the chin and the armholes. Resolve them by the atlas seam,
  // never by vertex order (glTF can reorder vertices at export).
  K.createNeckWrap=(torso,collar,posed)=>{
    const tile=torso.userData.coatTile;
    const {width,height}=torso.material.map.image;
    const uv=torso.geometry.attributes.uv;
    // The spaniel's long muzzle overhangs the usual collar line. Three
    // points on its sternum extend the front edge between the armholes.
    const bib=K.cat.species==='dog' ? [] : null;
    let drop=0,line=0;
    const rings=levels.map(()=>Array(16));
    for(let i=0;i<uv.count;i++){
      const u=(uv.getX(i)*width-tile[0])/tile[2],v=(uv.getY(i)*height-tile[1])/tile[3];
      const row=levels.findIndex(height=>Math.abs(height-v)<.005),col=Math.round(u*16);
      if(row>=0 && col>=0 && col<16)rings[row][col]={i,p:V(),n:V()};
      if(bib && col>=7 && col<=9 && Math.abs(v-.373)<.005)bib[col]={i,p:V(),n:V()};
    }
    if(rings.some(r=>r.includes(undefined)) || (bib && !(bib[7] && bib[8] && bib[9])))
      throw Error('Incomplete neckline on '+torso.name);
    const group=new THREE.Group();
    group.name='Fitted neckline';group.matrixAutoUpdate=false;
    collar.add(group);
    const basis=new THREE.Matrix4(),across=V(),up=V(),out=V(),tmp=V(),offset=V();
    // Bilinear interpolation on the deformed skin. The last panel joins
    // the first at the nape, also during a twisting turn or a curled nap.
    function read(u,v,key,target){
      if(drop)v+=(line-.20*v)*drop*Math.max(0,1-((u-8)/3.60)**2);
      const i=Math.floor(u)&15,j=(i+1)&15,k=Math.min(3,Math.floor(v)),t=u%1;
      if(drop && v>4){
        const a=bib[i]||rings[4][i],b=bib[j]||rings[4][j];
        target.lerpVectors(rings[4][i][key],rings[4][j][key],t);
        tmp.lerpVectors(a[key],b[key],t);
        return target.lerp(tmp,Math.min(1,v-4));
      }
      target.lerpVectors(rings[k][i][key],rings[k][j][key],t);
      tmp.lerpVectors(rings[k+1][i][key],rings[k+1][j][key],t);
      return target.lerp(tmp,v-k);
    }
    function at(u,v,height,p){
      read(u,v,'p',p);
      return p.addScaledVector(read(u,v,'n',offset).normalize(),height);
    }
    function pin(item,u,v,height,tilt,scale){
      at(u,v,height,item.position);
      read(u+.25,v,'p',across).sub(read(u-.25,v,'p',up)).normalize();
      read(u,v,'n',out).normalize();
      up.crossVectors(out,across).normalize();across.crossVectors(up,out);
      item.quaternion.setFromRotationMatrix(basis.makeBasis(across,up,out));
      item.rotateZ(tilt);item.scale.setScalar(scale);
    }
    function sew(kind){
      const plaid=kind==='plaid',office=kind==='office';
      const garment=new THREE.Group(),detail=new THREE.Group();
      const loops=office?64:48,pins=[],colors=[],faces=[];
      const thread=new THREE.Color();
      function stitch(u,v,h){pins.push({u,v,h});}
      for(let i=0;i<loops;i++){
        const u=i*16/loops,front=Math.cos((u-8)*Math.PI/8),tuck=i%2;
        if(plaid){
          const hem=2.03+.55*front+.19*tuck;
          stitch(u,.09,.015);stitch(u,.29,.033);
          stitch(u,hem-.25,tuck?.032:.068);stitch(u,hem,tuck?.03:.066);stitch(u,hem,.018);
        }else if(office){
          // V from both shoulders down to the clasp on the sternum.
          const d=Math.abs(u-8),line=.34+.068*(8-d)+2.02*Math.max(0,1-d/2.45);
          const half=d<2.45?.29:.18;
          stitch(u,line-half,.012);stitch(u,line-half*.75,.026);
          stitch(u,line+half*.55,.028);stitch(u,line+half,.024);stitch(u,line+half,.013);
        }else{
          const top=.23+.18*front,edge=top+1.36+.10*front;
          stitch(u,top,.012);stitch(u,top+.18,.051);
          stitch(u,edge-.44,.059);stitch(u,edge-.18,.052);stitch(u,edge,.014);
        }
        const tones=plaid?['#245647',tuck?'#316553':'#437b65','#234b40','#1a4538']:
          office?['#2f5c69','#538b90','#346978','#204d55']:['#e2715b','#c04c42','#a23b3b','#793039'];
        for(let j=0;j<4;j++){
          const a=i*5+j,b=((i+1)%loops)*5+j;
          // Split the pleats so the stripe edges stay sharp.
          faces.push(a,b,a+1,a+1,b,b+1);
          thread.set(tones[j]);for(let f=0;f<6;f++)colors.push(thread.r,thread.g,thread.b);
        }
      }
      // The short scarf end has an underside, a rounded fold and a
      // stitched border. Fold it over the shoulder as the chest settles.
      const end=pins.length;
      const course=[0,.12,.25,.46,.66,.76,.81,.89,.94,1];
      if(!office && !plaid){
        for(let i=0;i<course.length;i++){
          const ring=pins.length;
          for(let j=0;j<8;j++){
            const a=j*Math.PI/4;
            pins.push({x:Math.sin(a)*.058,z:Math.cos(a)*.017,drop:course[i]});
            if(i===0)continue;
            const a0=ring+j,b0=ring+((j+1)&7);
            faces.push(a0-8,b0-8,a0,a0,b0-8,b0);
            const stripe=i===6||i===8;
            thread.set(stripe?'#f5c677':j<2||j>5?'#c44b3f':'#9a3634');
            for(let f=0;f<6;f++)colors.push(thread.r,thread.g,thread.b);
          }
        }
        const rim=pins.length-8;
        thread.set('#902e2e');
        for(let i=1;i<7;i++){
          faces.push(rim,rim+i,rim+i+1);
          for(let f=0;f<3;f++)colors.push(thread.r,thread.g,thread.b);
        }
      }
      const geometry=new THREE.BufferGeometry();
      const xyz=new THREE.BufferAttribute(new Float32Array(faces.length*3),3).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('position',xyz);
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name='Neckline '+kind;mesh.frustumCulled=false;
      garment.add(mesh,detail);group.add(garment);
      // Share the original fine details with the dress on the biped.
      // Only the wrap and its own material belong to this figure.
      const get=name=>collar.getObjectByName(name).clone();
      let left,right;
      if(plaid){
        left=get('Gold bead');right=get('Jade bead');garment.add(left,right);
        const knot=get('Tartan knot');
        knot.scale.z=.044;knot.position.z-=.012;
        detail.add(get('Tartan bow'),knot);
        for(const part of detail.children)part.position.add(V(0,.04,-.443));
      }else if(office){
        for(const child of collar.getObjectByName('Office badge').children){
          if(child.name==='Badge strap')continue;
          const part=child.clone();part.position.add(V(0,.23,-.48));detail.add(part);
        }
      }else{
        const knot=get('Scarf knot');
        knot.position.set(0,0,0);knot.scale.set(1.13,1,.87);detail.add(knot);
      }
      garment.traverse(part=>part.layers.enable(0));
      for(const point of pins)point.p=V();
      return {garment,update(swing,dress,lie){
        const lift=.035*dress;
        for(let i=0;i<end;i++){
          const {u,v,h,p}=pins[i];at(u,v,h+lift,p);
        }
        if(plaid){
          pin(detail,8,1.38,.041+lift,.09*swing,.9);
          pin(left,6.75,2.48,.058+lift,0,.88);pin(right,9.25,2.48,.058+lift,0,.88);
        }else if(office){
          pin(detail,8,2.92,.029+lift,.48*swing,.86);
          detail.rotateX(.34-.31*drop);
        }else{
          pin(detail,8.86,1.52,.066+lift,.20*swing,.92);
          const sway=clamp(swing,-.28,.28)*.25;
          for(let i=end;i<pins.length;i++){
            const {x,z,p,drop:d}=pins[i];
            const side=.066*d+(sway+.133*lie)*d*d;
            const length=.298-.135*lie-.104*drop;
            const fold=.019+.031*Math.sin(d*3.5)-.018*d+.006*Math.sin(70*x);
            p.set(x+side,-d*length,z+fold).applyQuaternion(detail.quaternion).add(detail.position);
          }
        }
        for(let i=0;i<faces.length;i++){
          const {x,y,z}=pins[faces[i]].p;xyz.setXYZ(i,x,y,z);
        }
        xyz.needsUpdate=true;
      },dispose(){geometry.dispose();material.dispose();}};
    }
    function sample(lie,office){
      // A V-shaped lanyard already hangs lower than a scarf.
      line=office ? 2 : 2.75;
      drop=bib ? 1-K.smooth(.06,.75,lie) : 0;
      for(const row of rings)for(const knot of row)posed(knot.i,knot.p);
      for(let r=0;r<rings.length;r++)for(let j=0;j<16;j++){
        across.subVectors(rings[r][(j+1)&15].p,rings[r][(j+15)&15].p);
        up.subVectors(rings[Math.max(0,r-1)][j].p,rings[Math.min(4,r+1)][j].p);
        rings[r][j].n.crossVectors(across,up).normalize();
      }
      if(drop)for(let i=7;i<=9;i++){
        posed(bib[i].i,bib[i].p);
        across.subVectors(rings[4][i+1].p,rings[4][i-1].p);
        up.subVectors(rings[4][i].p,bib[i].p);
        bib[i].n.crossVectors(across,up).normalize();
      }
    }
    const styles=new Map();
    let current;
    function hide(){
      group.visible=false;
      if(!current)return;
      current.garment.visible=false;
      current.dispose();current=null;
    }
    return {group,hide,brooch(anchor,dress,lie,swing,t){
      // The envelope's pin is measured from the back of the enamel,
      // independent of the offset used on the standalone shop display.
      sample(lie);group.visible=false;
      pin(anchor,7.52+.24*lie,2.72-.58*lie,.028+.028*dress,.028*swing,1-.12*lie);
      const charm=anchor.children[0].children[0];
      offset.copy(charm.position);
      offset.z+=charm.userData.back*charm.scale.z;
      anchor.position.addScaledVector(offset.applyQuaternion(anchor.quaternion),-anchor.scale.x);
      charm.userData.swing?.(t,swing+.42*lie);
    },step(kind,swing,dress,lie){
      if(!styles.has(kind))styles.set(kind,sew(kind));
      const next=styles.get(kind);
      if(current!==next){hide();current=next;current.garment.visible=true;}
      collar.updateWorldMatrix(true,false);
      // The skin samples are already in world coordinates.
      group.visible=true;group.matrix.copy(collar.matrixWorld).invert();group.matrixWorldNeedsUpdate=true;
      sample(lie,kind==='office');
      current.update(swing,dress,lie);
    },dispose(){
      hide();collar.remove(group);styles.clear();
    }};
  };
})();
