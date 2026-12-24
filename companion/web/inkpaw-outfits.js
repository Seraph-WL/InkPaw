// Short sleeves and a continuous back, cut from the five painted panels of
// InkPaw's welded skin. Each outfit borrows the active figure's skeleton.
'use strict';
(() => {
  const {V,clamp,smooth,mix}=K;
  const cream='#F8E9CC',ink='#2F2631',yellow='#F5C43D';

  // Two plies alternating over and under each other, with a purl column
  // between cables. The same repeat can be cut to other garment patterns.
  K.paintCableKnit=(ctx,width,height,columns=14,rows=6)=>{
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
    ctx.fillStyle=cream;ctx.fillRect(0,0,width,height);
    ctx.scale(width/(120*columns),height/(100*rows));
    ctx.lineCap=ctx.lineJoin='round';
    function sew(path,color,width){
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(path);
    }
    const purl=new Path2D('M-8 -9 Q-9 0 0 6 Q9 0 8 -9');
    const strand=new Path2D('M-20 0 C-20 40 20 60 20 100');
    for(let i=0;i<=columns;i++){
      ctx.save();ctx.translate(120*i,0);
      for(let j=0;j<=rows*5;j++){
        sew(purl,'#DEC4A1',8);sew(purl,'#FFF3DA',4);
        ctx.translate(0,20);
      }
      ctx.restore();
      if(i===columns)break;
      ctx.save();ctx.translate(120*i+60,0);
      for(let j=0;j<rows;j++){
        for(const side of [-1,1]){
          ctx.save();ctx.scale(side,1);
          sew(strand,'#CDA882',39);
          sew(strand,'#E5C7A4',34);
          ctx.translate(2,0);sew(strand,'#F8E8C7',27);
          ctx.translate(5,0);sew(strand,'#FFF8E5',12);
          ctx.translate(-10,0);sew(strand,'#ECD5B0',3);
          ctx.restore();
        }
        ctx.translate(0,100);
      }
      ctx.restore();
    }
    ctx.restore();
  };

  K.paintKnitStamp=(ctx,x,y,size)=>{
    ctx.save();ctx.translate(x,y);ctx.scale(size/100,size/100);
    const stamp=new Path2D('M-39 -10 L-36 -32 Q-35 -42 -26 -36 L-13 -26 Q0 -29 13 -26 L26 -36 Q35 -42 36 -32 L39 -10 Q56 35 0 35 Q-56 35 -39 -10Z');
    ctx.lineWidth=10;ctx.lineJoin='round';ctx.strokeStyle=ink;ctx.fillStyle='#FFF8E9';
    ctx.fill(stamp);ctx.stroke(stamp);
    ctx.fillStyle=ink;
    for(const side of [-1,1]){
      ctx.beginPath();ctx.ellipse(16*side,5,5.5,8,0,0,2*Math.PI);ctx.fill();
    }
    ctx.restore();
  };

  function print(rain){
    const canvas=document.createElement('canvas');
    canvas.width=rain?2:1536;canvas.height=rain?2:512;
    const c=canvas.getContext('2d');
    if(rain){
      c.fillStyle=yellow;c.fillRect(0,0,2,2);
    }else{
      K.paintCableKnit(c,1536,512,15,5);
    }
    return canvas;
  }

  // One continuous set of pattern coordinates across both the chest and
  // sleeve islands, so stitches that cross the shoulder also bend with it.
  function chestPrint(rain,dog){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const c=canvas.getContext('2d');c.scale(512,512);c.translate(.5,0);
    if(rain){
      c.translate(dog?.256:.281,dog?.306:.267);
      c.rotate(-.067);
      const panel=new Path2D('M-.084 0 H.084 V.088 Q.084 .14 0 .147 Q-.084 .14 -.084 .088Z');
      c.lineCap=c.lineJoin='round';c.strokeStyle=ink;c.lineWidth=.012;
      c.translate(.006,.013);c.fillStyle='#CA7E24';c.fill(panel);c.translate(-.006,-.013);
      c.fillStyle='#FFDA61';c.fill(panel);c.stroke(panel);
      c.fillStyle='#FFF1A0';c.fillRect(-.077,.006,.154,.012);
      c.lineWidth=.009;c.stroke(new Path2D('M-.084 .035H.084'));
      c.lineWidth=.006;c.strokeStyle='#A45B25';c.setLineDash([.009,.014]);
      c.stroke(new Path2D('M-.067 .052V.092Q-.065 .121 0 .128Q.065 .121 .067 .092V.052'));
    }else K.paintKnitStamp(c,0,dog?.386:.296,dog?.157:.177);
    return canvas;
  }

  // Lathed four-hole button with a raised dark rim and one crossing of
  // amber thread. The two buttons share both the geometry and its glaze.
  function glaze(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const c=canvas.getContext('2d');c.translate(64,64);
    function disk(x,y,r,color){
      c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
    }
    disk(0,0,96,'#191A25');disk(0,0,54,'#55444A');disk(0,0,48,'#27222E');
    for(const x of [-16,16])for(const y of [-16,16])disk(x,y,10,'#100E16');
    c.lineWidth=8;c.lineCap='round';c.strokeStyle='#E5B550';
    c.stroke(new Path2D('M-16 -16L16 16M16 -16L-16 16'));
    c.strokeStyle='#A99378';c.stroke(new Path2D('M-44 -25Q-39 -41 -23 -45'));
    return canvas;
  }
  function buttons(mesh,dog){
    const print=K.fabricMap(glaze);
    const xyz=[],uv=[],index=[];
    for(const [r,z] of [[1,-.28],[1,.13],[.89,.32],[.75,.32],[.7,.21],[0,.21]]){
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12,x=Math.cos(a)*r,y=Math.sin(a)*r;
        const n=xyz.length/3,m=n+(i===23?-23:1);
        if(n>=24){
          index.push(n-24,m-24,n);
          if(r)index.push(m-24,m,n);
        }
        xyz.push(x,y,z);uv.push(.5+.5*x,.5+.5*y);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);
    geometry.setAttribute('inkLayer',new THREE.BufferAttribute(new Uint8Array(xyz.length/3).fill(2),1));
    const material=new THREE.MeshBasicMaterial({map:print.map,side:THREE.DoubleSide});
    const pair=(dog?[.420,.655]:[.213,.502]).map((v,i)=>{
      const button=new THREE.Mesh(geometry,material);
      mesh.add(button);button.frustumCulled=false;
      button.name='Rain button '+(i+1);button.scale.setScalar(dog?.043:.052);
      return {button,v};
    });
    const across=V(),up=V(),front=V(),q=V(),basis=new THREE.Matrix4();
    return {prepare:print.prepare,step(pin){
      for(const {button,v} of pair){
        across.subVectors(pin(9,v,across),pin(7,v,q)).normalize();
        up.subVectors(pin(8,v-.12,up),pin(8,v+.12,q)).normalize();
        front.crossVectors(across,up).normalize();up.crossVectors(front,across);
        pin(8,v,button.position).addScaledVector(front,.011);
        button.quaternion.setFromRotationMatrix(basis.makeBasis(across,up,front));
      }
    },dispose(){
      geometry.dispose();material.map.dispose();material.dispose();
    }};
  }

  // Sample meridians in the raincoat's own local frame. This includes
  // the active breadth morph, scapula travel and the final keyboard reach.
  function seams(mesh,pins){
    const cache=pins.map(col=>col.map(p=>({...p,at:V()})));
    function read(column,v,out){
      const row=cache[column&15];
      let k=1;
      while(k<row.length-1 && row[k].v<v)k++;
      const a=row[k-1],b=row[k];
      return out.lerpVectors(a.at,b.at,clamp((v-a.v)/Math.max(1e-6,b.v-a.v),0,1));
    }
    return {read,sample(){
      mesh.updateWorldMatrix(true,false);mesh.updateMatrixWorld(true);
      for(const col of [7,8,9,13,14,15,0,1,2,3])
        for(const knot of cache[col])mesh.boneTransform(knot.index,knot.at);
    }};
  }

  // Sew a collapsed hood around the nape. The inner facing doubles back
  // into a rolled lip, then falls to a narrow rounded point down the spine.
  function hood(mesh,dog,skull){
    const shape=[
      [.025,.02,-.01,'#86471E'],[.045,.201,.016,'#BB7423'],[.06,.27,.074,'#9B4F20'],
      [.052,.245,.105,ink],[.054,.231,.114,ink],[.060,.231,.128,'#FFEDA0'],
      [.074,.235,.139,'#FFDF69'],[.081,.247,.141,'#E79120'],
      [.088,.252,.142,'#FFD659'],[.145,.303,.159,'#FFD75E'],[.18,.399,.143,yellow],
      [.20,.435,.124,'#ECA928'],[.207,.442,.119,ink],[.213,.45,.111,ink],
      [.219,.452,.105,'#BF7821'],[.224,.45,.001,'#A96720'],[.225,.45,-.027,'#A96720']
    ];
    const pieces=[],indices=[],colors=[],n=32;
    const color=new THREE.Color();
    for(let i=0;i<=n;i++){
      const s=2*i/n-1,bow=1-s*s;
      for(let j=0;j<shape.length;j++){
        const [edge,height,depth,tint]=shape[j],k=pieces.length;
        const fold=Math.sin(6.1*s+.3)*Math.sin(Math.PI*j/(shape.length-1));
        const v=edge+(height+.021*fold)*bow*(1-.32*Math.abs(s)*j/shape.length);
        const col=s*(2.82-1.18*v);
        const lift=depth*bow**.58*(dog?.77:1);
        pieces.push({col,v,lift,drop:bow*j/(shape.length-1)});
        color.set(tint).multiplyScalar(.94+.051*bow-.071*fold);
        colors.push(color.r,color.g,color.b);
        if(i && j)indices.push(k-shape.length-1,k-1,k,k-shape.length-1,k,k-shape.length);
      }
    }
    const geometry=new THREE.BufferGeometry();
    const position=new THREE.BufferAttribute(new Float32Array(3*pieces.length),3).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(indices);geometry.setAttribute('position',position);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setAttribute('inkLayer',new THREE.BufferAttribute(new Uint8Array(pieces.length).fill(2),1));
    // Keep the lip on the breastbone's rigid frame for the shared
    // skinned depth pass. Its control points still span the whole back.
    const {bones,boneInverses}=mesh.skeleton;
    const chest=bones.findIndex(b=>b.name==='Chest'),bone=bones[chest];
    const bind=boneInverses[chest].clone().multiply(mesh.bindMatrix),headPose=new THREE.Matrix4();
    // The occiput is rigid on the head joint. Cache its supporting planes
    // in bind space, letting the hood fold around any profile or head tilt.
    const head=bones.findIndex(b=>b.name==='Head');
    const headBind=boneInverses[head].clone().multiply(skull.bindMatrix);
    const intoHead=new THREE.Matrix4(),fromHead=new THREE.Matrix4();
    const scalp=[],skinHead=skull.geometry.attributes.position;
    for(const x of [-2,-.75,0,.75,2])for(const y of [-2,-.75,0,.75,2]){
      let depth=Infinity;
      for(let i=0;i<skinHead.count;i++){
        depth=Math.min(depth,skinHead.getZ(i)-x*skinHead.getX(i)-y*skinHead.getY(i));
      }
      scalp.push({x,y,depth});
    }
    const skin=new THREE.Uint16BufferAttribute(new Uint16Array(pieces.length*4),4);
    const weights=new THREE.Float32BufferAttribute(new Float32Array(pieces.length*4),4);
    for(let i=0;i<pieces.length;i++){skin.setX(i,chest);weights.setX(i,1);}
    geometry.setAttribute('skinIndex',skin);geometry.setAttribute('skinWeight',weights);
    const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,skinning:true});
    const hood=new THREE.SkinnedMesh(geometry,material);
    hood.bind(mesh.skeleton,mesh.bindMatrix);hood.frustumCulled=false;hood.name='Folded hood';mesh.add(hood);
    const p=V(),q=V(),right=V(),down=V(),normal=V(),lag=V();
    const fall=new K.Spring(V(),3.8,.83),toLocal=new THREE.Matrix3();
    let last=-Infinity;
    function at(pin,u,v,target){
      const col=Math.floor(u);
      return pin(col,v,target).lerp(pin(col+1,v,q),u-col);
    }
    return {mesh:hood,step(pin,t,slide){
      bones[head].updateWorldMatrix(true,false);
      headPose.multiplyMatrices(bones[head].matrixWorld,headBind);
      intoHead.copy(headPose).invert().multiply(mesh.matrixWorld);
      fromHead.multiplyMatrices(bone.matrixWorld,bind).invert().multiply(headPose);
      pin(0,.46,p).applyMatrix4(mesh.matrixWorld);
      if(t<=last || t-last>.18)fall.set(p);
      else fall.step(p,t-last);
      last=t;
      lag.subVectors(fall.x,p).clampLength(0,.046);
      lag.y-=.029;
      lag.applyMatrix3(toLocal.setFromMatrix4(mesh.matrixWorld).invert());
      for(let i=0;i<pieces.length;i++){
        const {lift,drop}=pieces[i];
        const col=pieces[i].col*(1-.29*slide),v=slide+pieces[i].v*(1-slide/.819);
        at(pin,col+.39,v,right).sub(at(pin,col-.39,v,p));
        at(pin,col,v+.081,down).sub(at(pin,col,v-.081,p));
        normal.crossVectors(down,right).normalize();
        at(pin,col,v,p).addScaledVector(normal,lift*(1-1.07*slide)).addScaledVector(lag,drop).applyMatrix4(intoHead);
        let limit=-Infinity;
        for(const plane of scalp)limit=Math.max(limit,plane.x*p.x+plane.y*p.y+plane.depth);
        p.z=Math.min(p.z,limit-.012);
        p.applyMatrix4(fromHead);
        position.setXYZ(i,p.x,p.y,p.z);
      }
      position.needsUpdate=true;
    },dispose(){geometry.dispose();material.dispose();}};
  }

  // Part the fur just above the elbow when a paw folds back towards
  // its own sleeve. Wrist, sole and all lower foreleg rings stay intact.
  K.sleeveFold=(arm,tile)=>{
    const {position,uv}=arm.geometry.attributes;
    const {width,height}=arm.material.map.image;
    const [x,y,w,h]=tile;
    const fold=new THREE.BufferAttribute(new Float32Array(3*position.count),3);
    fold.name='SleeveFold';
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i)*width-x,v=(uv.getY(i)*height-y-.5)/(h-1);
      if(u<0 || u>w || Math.abs(v-2/3)>.02)continue;
      const side=Math.sign(position.getX(i)),front=smooth(.04,.23,position.getZ(i));
      fold.setXYZ(i,.013*side*front,.043*front,-.030*front);
    }
    arm.geometry.morphAttributes.position.push(fold);
  };

  // Atlas rectangles have half-texel gutters. Removing those before cutting
  // also keeps opposite banks of a UV seam at exactly the same latitude.
  function cut(req,tiles,rain,dog){
    const torso=req('Torso'),{width,height}=torso.material.map.image;
    const arms=[req('Foreleg.R'),req('Foreleg.L')],head=req('Head');
    function cuffs(fold){
      for(const arm of arms)arm.morphTargetInfluences[arm.morphTargetDictionary.SleeveFold]=fold;
    }
    const points=[],vertices=[],weld=new Map(),masks=[],indices=[],faces=[];
    const edges=new Map(),pins=[],uv=[],sewing=[],skin=[],weights=[];
    const p=V();
    function vertex(pt,u,v,sleeve,lining){
      const index=vertices.length;
      vertices.push({pt,lining});
      uv.push(u,v);
      // Actual distance along the fabric to an opening. Differentiating
      // this value gives the ink a fixed width even at the side of a cuff.
      const edge=sleeve?(1-v)*.28:Math.min(v,1-v)*.64;
      sewing.push(lining?-.001:edge,u*(sleeve?40:96),sleeve?1:0);
      const {skinIndex,skinWeight}=pt.source.geometry.attributes;
      for(let j=pt.i*4;j<pt.i*4+4;j++){
        skin.push(skinIndex.array[j]);weights.push(skinWeight.array[j]);
      }
      return index;
    }
    function panel(source,charts){
      const {geometry:g}=source,{position,uv:paint}=g.attributes;
      const map=[];
      for(let i=0;i<position.count;i++){
        const x=paint.getX(i)*width,y=paint.getY(i)*height;
        for(const [tile,pattern] of charts){
          const [left,top,w,h]=tiles[tile];
          if(x<left||x>left+w||y<top||y>top+h)continue;
          const coord=pattern((x-left-.5)/(w-1),(y-top-.5)/(h-1));
          if(!coord)continue;
          const [u,v,sleeve]=coord;
          const key=p.fromBufferAttribute(position,i).toArray().join();
          if(!weld.has(key)){
            const pt={id:points.length,i,source,bind:p.clone(),n:V(),
              p:V(),q:V(),neighbours:new Set(),v,sleeve,edge:false};
            weld.set(key,pt);points.push(pt);
          }
          const pt=weld.get(key);
          map[i]=vertex(pt,u,v,sleeve,false);
          if(source===torso){
            const col=Math.round(16*u);
            if(Math.abs(col-16*u)<.005)(pins[col&15]??=[]).push({v,index:map[i]});
          }
          break;
        }
      }
      const bare=[];
      for(let i=0;i<g.index.count;i+=3){
        const tri=Array.from(g.index.array.subarray(i,i+3)),face=tri.map(j=>map[j]);
        if(face.includes(undefined)){bare.push(...tri);continue;}
        const corners=face.map(j=>vertices[j].pt);
        indices.push(...face);faces.push(corners);
        for(let k=0;k<3;k++){
          const a=corners[k],b=corners[(k+1)%3];
          a.neighbours.add(b);b.neighbours.add(a);
          const key=a.id*65536+b.id,reverse=b.id*65536+a.id;
          if(!edges.delete(reverse))edges.set(key,[face[k],face[(k+1)%3]]);
        }
      }
      // A loose lock can double back through a sweater even with correct
      // weights. Mask precisely the covered faces while the item is worn.
      // Reuse the GPU index buffer and restore the original order on removal.
      const original=g.index.array.slice(),{start,count}=g.drawRange;
      masks.push(worn=>{
        g.index.array.set(worn?bare:original);g.index.needsUpdate=true;
        g.setDrawRange(worn?0:start,worn?bare.length:count);
      });
    }
    const body=(u,v)=>v>=.157 && v<.565?[u,clamp((v-.161)/.399,0,1),false]:null;
    panel(torso,[['Torso',body]]);
    for(const side of ['L','R']){
      // The Axilla tile contains exactly three courses between a broad
      // socket and the elbow. Stop one course before the arm narrows.
      panel(req('Foreleg.'+side),[['Axilla.'+side,(u,v)=>v<.71?[u,v*1.5,true]:null]]);
      const flank=u=>side==='L'?(15-2*u)/16:(1+2*u)/16;
      panel(req('Haunch.'+side),[
        ['Flank.'+side,(u,v)=>v<.63?body(flank(u),.373+.2*(v-.12)):null],
        ['Haunch.'+side,(u,v)=>{
          if(v>.305)return null;
          if(side==='L')u=1-u;
          return body(flank(((u+1/12)%1)*1.5),.467+.77*(v-.177));
        }]
      ]);
    }
    // Close each opening back against the skin. The cuff turns in at
    // exactly the same four bone weights as its last visible course.
    const folds=new Map();
    function fold(index){
      const {pt}=vertices[index];pt.edge=true;
      if(!folds.has(pt))folds.set(pt,vertex(pt,0,0,pt.sleeve,true));
      return folds.get(pt);
    }
    for(const [a,b] of edges.values())indices.push(b,a,fold(a),b,fold(a),fold(b));
    for(let i=0;i<vertices.length;i++){
      const {pt,lining}=vertices[i];
      if(pt.edge && !lining && sewing[3*i]<.01)sewing[3*i]=0;
    }
    for(const row of pins)row.sort((a,b)=>a.v-b.v);
    const geometry=new THREE.BufferGeometry();
    const buffer=()=>new THREE.BufferAttribute(new Float32Array(vertices.length*3),3).setUsage(THREE.DynamicDrawUsage);
    const position=buffer(),normal=buffer();
    geometry.setIndex(indices);
    geometry.setAttribute('position',position);geometry.setAttribute('normal',normal);
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('chest',new THREE.BufferAttribute(new Float32Array(vertices.length*3),3));
    geometry.setAttribute('sewing',new THREE.Float32BufferAttribute(sewing,3));
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skin,4));
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    geometry.setAttribute('inkLayer',new THREE.BufferAttribute(new Uint8Array(vertices.length).fill(2),1));

    // Morph in bind space, before the GPU skins the coat. A shoulder seam
    // uses one source on both sides, including the long-haired silhouettes
    // whose torso and sleeve shape keys have different names and ordering.
    const a=V(),b=V(),cross=V();
    for(const pt of points){
      const {bind,v,sleeve}=pt;
      const flank=smooth(.18,.47,Math.abs(bind.x));
      const hem=smooth(.37,1,v);
      // In SideRest the left thigh rolls over this shoulder. Compress
      // the facing on that side, keeping the dorsal seam and bib free.
      pt.tuck=.148*smooth(.24,.435,bind.x)*(1-smooth(.26,.44,bind.z))*(1-smooth(.38,.58,-bind.z));
      pt.cuff=sleeve?smooth(.28,.97,v):0;
      const bib=pt.source===torso?smooth(.45,.99,v)*(1-smooth(.16,.30,Math.abs(bind.x)))*smooth(-.04,.08,bind.z):0;
      pt.raise=.045*bib-.052*smooth(.815,.94,bind.y)*pt.cuff;
      pt.bridge=bib*(.119+.097*smooth(.02,.14,Math.abs(bind.x)));
      const inside=(1-smooth(.86,.94,bind.y))*(1-smooth(.005,.17,bind.z))*(1-smooth(.345,.445,Math.abs(bind.x)));
      pt.room=1-.98*inside;
      pt.ease=sleeve?(rain?.020+.022*hem:.018+.006*hem):
        (rain?.027+.047*hem*flank:.019+.010*hem);
      pt.smooth=pt.edge?0:pt.source===torso && !dog && v<.58?.45:.18;
    }
    function fit(dressing,neutral=false){
      const weight=key=>torso.morphTargetInfluences[torso.morphTargetDictionary[key]];
      const rest=neutral?0:clamp(weight('Loaf')+weight('SideRest')+weight('BoardRest'),0,1);
      const stretch=neutral?0:weight('Reach');
      const curl=neutral?0:smooth(.17,.95,weight('SideRest'));
      const fold=neutral?0:Math.max(smooth(.10,.33,1-weight('Sit')),smooth(.20,.48,weight('Mantle')||0));
      cuffs(fold*(1-rest));
      for(const pt of points){
        const {i,p,bind,source}=pt;
        p.copy(bind);
        const weights=source.morphTargetInfluences,morphs=source.geometry.morphAttributes.position;
        if(neutral){
          const slot=source.morphTargetDictionary.TuckFur;
          if(slot!=null)p.add(a.fromBufferAttribute(morphs[slot],i));
        }else for(let k=0;k<weights.length;k++)if(weights[k])
          p.addScaledVector(a.fromBufferAttribute(morphs[k],i),weights[k]);
        pt.q.copy(p);pt.n.setScalar(0);
      }
      for(const pt of points)if(pt.smooth){
        a.setScalar(0);
        for(const other of pt.neighbours)a.add(other.p);
        pt.q.lerp(a.multiplyScalar(1/pt.neighbours.size),pt.smooth*(1-rest));
        if(pt.source===torso)pt.q.x=mix(pt.p.x,pt.q.x,smooth(.14,.38,Math.abs(pt.p.x)));
      }
      for(const pt of points){
        // The lining and outer face are sewn at the same edge. Folding
        // only the outside leaves tiny slivers of the lining over the hip.
        const tuck=pt.tuck*curl;
        pt.q.x-=tuck;
        pt.p.x-=tuck;
        pt.q.y+=pt.raise*(1-fold);
        pt.q.z+=pt.bridge*(1-fold);
      }
      for(const [v,w,x] of faces){
        cross.crossVectors(a.subVectors(w.q,v.q),b.subVectors(x.q,v.q));
        v.n.add(cross);w.n.add(cross);x.n.add(cross);
      }
      const loft=(1-.943*rest)*(1-.83*stretch);
      for(const pt of points){
        pt.n.normalize();
        pt.q.addScaledVector(pt.n,(pt.ease+.025*dressing)*loft*pt.room*(1-.98*fold*pt.cuff));
      }
      for(let i=0;i<vertices.length;i++){
        const {pt,lining}=vertices[i],{x,y,z}=lining?pt.p:pt.q;
        position.setXYZ(i,x,y,z);
        normal.setXYZ(i,pt.n.x,pt.n.y,pt.n.z);
      }
      position.needsUpdate=normal.needsUpdate=true;
      // The occiput travels down the back during a bow. Ease the hood
      // below it and take up the extra material in the rolled facing.
      const broad=smooth(1,1.2,head.scale.x);
      const bow=smooth(.01,.46,Math.max(rest,stretch));
      return .012+.138*broad+bow*(dog?.472:.326);
    }
    // Unroll the tucked silhouette once. Project the patch and placket
    // on the smooth cloth spanning the individual locks of fur.
    fit(0,true);
    for(let i=0;i<vertices.length;i++){
      const {pt}=vertices[i],{x,y,z}=pt.q;
      const offset=z+.24-.55*(y-.84);
      let u=.5+Math.atan2(x,offset)/(2*Math.PI);
      // The sleeve texture has its own seam. A shared socket point may
      // also be the last sample of that sleeve, far from the back seam.
      if(!sewing[3*i+2] && !vertices[i].lining)u+=Math.round(uv[2*i]-u);
      geometry.attributes.uv.setXY(i,u,clamp((y-.765)/.70,0,1));
      geometry.attributes.chest.setXYZ(i,.5+x,y-.51,z);
    }
    return {geometry,pins,fit,mask(worn){
      if(!worn)cuffs(0);
      for(const apply of masks)apply(worn);
    }};
  }

  function weave(rain,pattern,art){
    return new THREE.ShaderMaterial({
      skinning:true,side:THREE.DoubleSide,extensions:{derivatives:true},
      defines:rain?{RAIN:1}:{},
      uniforms:{pattern:{value:pattern},art:{value:art},ratio:{value:K.renderer.getPixelRatio()}},
      vertexShader:`
        #include <common>
        #include <skinning_pars_vertex>
        attribute vec3 sewing,chest;
        varying vec2 tile;
        varying vec3 seam,plane,bib;
        void main(){
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
          tile=uv;seam=sewing;plane=normalize(transformedNormal);bib=chest;
        }`,
      fragmentShader:`
        uniform sampler2D pattern,art;
        uniform float ratio;
        varying vec2 tile;
        varying vec3 seam,plane,bib;
        void main(){
          vec3 n=normalize(plane);
          vec3 cloth=texture2D(pattern,tile).rgb;
          vec4 mark=texture2D(art,bib.xy);
          cloth=mix(cloth,mark.rgb,mark.a*smoothstep(.05,.16,bib.z));
          float sun=dot(n,vec3(-.43,.70,.58));
          float light=smoothstep(-.04,.42,sun);
          float rim=pow(1.-abs(n.z),2.)*smoothstep(-.35,.55,sun);
          float slope=max(.00001,length(vec2(dFdx(seam.x),dFdy(seam.x))));
          float px=seam.x/slope;
          float stitch=abs(bib.x-.50)-(.202+.239*smoothstep(.40,.90,bib.y));
          float shoulder=(1.-smoothstep(.10,1.04,abs(stitch)/max(.0001,fwidth(stitch))))*smoothstep(.23,.36,bib.z);
          #ifdef RAIN
            vec3 ink=vec3(.112,.114,.150);
            float placket=bib.x-.5;
            float line=abs(placket+.044);
            float span=max(.0001,fwidth(placket));
            float front=smoothstep(.04,.20,bib.z);
            cloth=mix(cloth,vec3(.54,.275,.110),.32*shoulder*(1.-mark.a));
            float collar=(1.-seam.z)*(1.-smoothstep(.079,.085,seam.x))*step(.8,tile.y);
            cloth+=collar*vec3(.042,.08,.119);
            cloth=mix(cloth,ink,.79*collar*smoothstep(.067,.073,seam.x));
            cloth-=vec3(.055,.146,.036)*front*(1.-smoothstep(.038,.056,abs(placket)));
            cloth+=vec3(.035,.067,.112)*front*(1.-smoothstep(.003,.011,abs(placket-.036)));
            cloth=mix(cloth,ink,front*(1.-smoothstep(.20,1.24,line/span)));
            cloth*=mix(vec3(.914,.83,.713),vec3(1.),light);
            cloth+=vec3(.051,.109,.23)*(rim+.48*smoothstep(.84,.885,sun));
            cloth=mix(cloth,ink,1.-smoothstep(1.5*ratio-.52,1.5*ratio+.52,px));
          #else
            cloth=mix(cloth,vec3(.66,.404,.231),.68*shoulder);
            float width=mix(.067,.057,seam.z);
            float ribs=cos(6.283185*seam.y)*(1.-smoothstep(.24,1.,fwidth(seam.y)));
            vec3 ginger=vec3(.89,.635,.282)+vec3(.058,.087,.064)*ribs;
            ginger+=vec3(.07,.11,.09)*smoothstep(.012,.034,seam.x);
            ginger-=vec3(.13,.17,.13)*smoothstep(width-.017,width,seam.x);
            cloth=mix(ginger,cloth,smoothstep(width-.004,width+.004,seam.x));
            cloth*=mix(vec3(.917,.877,.86),vec3(1.),light);
            cloth+=vec3(.06,.08,.10)*rim;
            cloth=mix(cloth,vec3(.35,.205,.14),1.-smoothstep(.18,1.32,px));
          #endif
          gl_FragColor=vec4(cloth,1.);
        }`
    });
  }

  K.createFullOutfit=(req,tiles,item,motion,surfaces)=>{
    const dog=!!motion;
    const torso=req('Torso'),rain=item.name==='shop-raincoat';
    const {geometry,pins,fit,mask}=cut(req,tiles,rain,dog);
    const pattern=K.fabricMap(()=>print(rain)),art=K.fabricMap(()=>chestPrint(rain,dog));
    pattern.map.wrapS=THREE.RepeatWrapping;
    pattern.map.anisotropy=art.map.anisotropy=Math.min(4,K.renderer.capabilities.getMaxAnisotropy());
    const material=weave(rain,pattern.map,art.map);
    const mesh=new THREE.SkinnedMesh(geometry,material);
    mesh.name=rain?'InkPaw raincoat':'InkPaw sweater';mesh.frustumCulled=false;
    mesh.bind(torso.skeleton,torso.bindMatrix);
    const anchors=rain && seams(mesh,pins);
    const snaps=rain && buttons(mesh,dog),cowl=rain && hood(mesh,dog,req('Head Mesh'));
    // Covering the chest removes its pickable triangles too. Include
    // these skins in the normal figure hits until the garment comes off.
    const layers=rain?[mesh,cowl.mesh]:[mesh];
    for(const layer of layers){
      // r128 tests the bind sphere before it skins any raycast triangles.
      layer.geometry.boundingSphere=new THREE.Sphere(V(0,1,0),4);
    }
    let worn=false;
    function undress(){
      if(!worn)return;
      mask(false);motion?.drapeOutfit(null);
      for(const layer of layers){
        const index=surfaces.indexOf(layer);
        if(index>=0)surfaces.splice(index,1);
      }
      // The skeleton and the underlying painted panels belong to the
      // figure. Only the additional garment layers can be released here.
      mesh.visible=false;
      if(rain){snaps.dispose();cowl.dispose();}
      geometry.dispose();pattern.map.dispose();art.map.dispose();material.dispose();
      worn=false;
    }
    item.addEventListener('removed',undress);
    return {mesh,silhouette:mesh,step(t,dressing){
      if(!worn){
        pattern.prepare();art.prepare();if(rain)snaps.prepare();
        mask(true);surfaces.push(...layers);mesh.visible=worn=true;
      }
      const slide=fit(dressing);
      if(rain){anchors.sample();snaps.step(anchors.read);cowl.step(anchors.read,t,slide);}
      motion?.drapeOutfit(mesh,cowl?.mesh);
    },dispose(){
      undress();item.removeEventListener('removed',undress);
      item.remove(mesh);
    }};
  };
})();
