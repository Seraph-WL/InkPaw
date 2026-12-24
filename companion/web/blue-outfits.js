// Blue's replacement dresses. The patterns use the same 300-unit portrait
// grid as tools/inkpaw_blue/costume.py and share the live Blender skeleton.
'use strict';
(() => {
  const {V,smooth,mix}=K;
  const tau=Math.PI*2,ink='#2f2631',yellow='#f5c43d',ginger='#e3a248',cream='#f8e9cc';

  // One small washable atlas per outfit. The front seam sits at u=.5
  // and the UV cut is hidden down the centre of the back.
  function clothAtlas(rain,tiles){
    const c=document.createElement('canvas');
    c.width=c.height=1024;
    const g=c.getContext('2d');
    const panel=(name,x,y,w,h,draw)=>{
      g.save();
      g.translate(x,y);
      g.beginPath();g.rect(0,0,w,h);g.clip();
      draw(w,h);
      g.restore();
      tiles[name]=(u,v)=>[(x+2+u*(w-4))/1024,1-(y+2+(1-v)*(h-4))/1024];
    };
    const fill=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
    const line=(color,width,points)=>{
      g.strokeStyle=color;g.lineWidth=width;g.beginPath();
      points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
      g.stroke();
    };
    const gradient=(x,y,stops)=>{
      const paint=g.createLinearGradient(0,0,x,y);
      stops.forEach(([t,color])=>paint.addColorStop(t,color));
      return paint;
    };
    fill(rain?yellow:cream,0,0,1024,1024);
    function slicker(w,h){
      fill(yellow,0,0,w,h);
      fill(gradient(w,0,[[0,'#f5c43d00'],[.19,'#af4b1822'],[.24,'#a444184e'],[.32,'#eba02d20'],
        [.39,'#ffefb553'],[.47,'#fff2b200'],[.65,'#f5c43d00'],[.75,'#ab49234a'],[1,'#f5c43d00']]),0,0,w,h);
    }
    function placket(w,h){
      fill('#d58c26',w/2-4,0,11,h);
      fill(ink,w/2-4,0,5,h);
      fill('#ffdf7b',w/2-10,0,6,h);
      for(let y=0;y<h;y+=21)fill('#fff2a0',w/2+14,y,3,11);
    }
    panel('coat',0,0,1024,256,(w,h)=>{
      if(rain){slicker(w,h);placket(w,h);}
      else{
        K.paintCableKnit(g,w,h,14,4);
        // The chest is shorter in the UV map than on the curved panel.
        g.save();g.translate(w/2,h*.53);g.scale(1,.64);
        K.paintKnitStamp(g,0,0,82);g.restore();
      }
    });
    panel('sleeve',0,264,512,216,(w,h)=>{
      if(rain)slicker(w,h);
      else K.paintCableKnit(g,w,h,8,4);
    });
    panel('rib',0,488,1024,96,(w,h)=>{
      fill(rain?yellow:ginger,0,0,w,h);
      if(!rain)for(let x=0;x<w;x+=16){
        fill('#c37f38',x,0,4,h);
        fill('#fac976',x+5,0,4,h);
      }
      fill(rain?ink:'#9a572c',0,0,w,12);
      fill(rain?'#ffea90':'#f8cc7c',0,13,w,7);
      fill(rain?ink:'#a86231',0,h-11,w,11);
    });
    panel('skirt',0,592,1024,384,(w,h)=>{
      if(rain){
        slicker(w,h);placket(w,h);
        // A reinforced pocket with a turned flap and contrasting topstitch.
        g.save();g.translate(603,108);g.rotate(-.15);g.lineJoin='round';
        g.beginPath();g.moveTo(-43,-43);g.lineTo(43,-43);g.lineTo(39,28);
        g.quadraticCurveTo(39,50,0,54);g.quadraticCurveTo(-39,50,-39,28);g.closePath();
        g.fillStyle='#efb633';g.fill();g.strokeStyle=ink;g.lineWidth=6;g.stroke();
        fill('#ffe883',-46,-48,92,24);
        line(ink,6,[[-46,-48],[46,-48],[46,-24],[-46,-24],[-46,-48]]);
        g.setLineDash([7,6]);line('#fff2ba',3,[[-30,-15],[-30,32],[0,43],[30,32],[30,-15]]);
        g.restore();
      }else{
        // The narrow underfold and the broad return have different values.
        // Align the stitched line with each actual knife pleat in the shell.
        for(let i=0;i<16;i++){
          const x=i*64;
          g.save();g.translate(x,0);
          fill(gradient(64,0,[[0,'#71422f'],[.10,'#814731'],[.23,'#ac6b4a'],
            [.58,'#c08356'],[.79,'#af6b45'],[.95,'#8d4e37'],[1,'#71422f']]),0,0,64,h);
          fill('#57332e',0,0,3,h);g.restore();
        }
        fill(gradient(0,h,[[0,'#4a1f2190'],[.45,'#512d1e11'],[1,'#38121e32']]),0,0,w,h);
      }
      fill(rain?ink:'#432934',0,h-14,w,14);
      fill(rain?'#ffde75':'#e9ad71',0,h-28,w,6);
      if(!rain)fill('#e9ad71',0,h-42,w,3);
    });
    panel('button',544,272,128,128,()=>{
      fill('#211e32',0,0,128,128);
      g.fillStyle='#373347';g.beginPath();g.arc(64,64,47,0,tau);g.fill();
      g.lineCap='round';line('#ffd16b',9,[[48,64],[80,64]]);
      for(const x of [47,81]){
        g.fillStyle='#100f21';g.beginPath();g.arc(x,64,8,0,tau);g.fill();
      }
      g.strokeStyle='#fbe5b2';g.lineWidth=5;g.beginPath();g.arc(64,64,51,3.61,4.37);g.stroke();
    });
    if(rain)panel('hood',688,264,336,216,(w,h)=>{
      fill(gradient(0,h,[[0,'#86432b'],[.32,'#bf6b2d'],[.37,'#d4822c'],[.38,ink],
        [.40,'#ffde80'],[.45,'#ffdc74'],[.46,ink],[.48,'#ffca46'],[.68,yellow],[1,'#d68527']]),0,0,w,h);
      for(const x of [3,w-3])line('#c87c20',3,[[x,h*.49],[x,h]]);
    });
    ['#ffe3da','#24325b']
      .forEach((color,i)=>panel(color,i*64,984,64,40,(w,h)=>fill(color,0,0,w,h)));
    return c;
  }

  K.createBlueOutfit=(id,req)=>{
    const rain=id==='raincoat',base=req('Bodice');
    const tiles={},fabric=K.fabricMap(()=>clothAtlas(rain,tiles)),map=fabric.map;
    map.anisotropy=4;
    const material=new THREE.MeshBasicMaterial({map,skinning:true,morphTargets:true});
    const joints=new Map(base.skeleton.bones.map((b,i)=>[b.name,i]));
    const meshes=[];
    const bodySkin=(p)=>p.y<253?['Pelvis','Spine',smooth(199,253,p.y)]:
      ['Spine','Chest',smooth(258,326,p.y)];
    const fixed=name=>()=>[name,name,0];
    // Open rings on the atlas, welded normals along the cut. Accessories
    // on the same panel use the panel's weights, including the girth key.
    function panel(name,draw,girth=true){
      const xyz=[],indices=[],joint=[],weight=[],uv=[],delta=[],joins=[];
      function loft(rows,n,tile,sample,skin=bodySkin,paint=(p,u,v)=>[u,v]){
        const first=xyz.length/3;
        function add(p,at,j){
          const [a,b,t]=skin(p,j);
          const spread=girth?.115*smooth(385,317,p.y)*(name==='Skirt'?smooth(150,222,p.y):1):0;
          xyz.push(p.x/300,p.y/300,p.z/300);
          delta.push(p.x*spread/300,0,p.z*spread*.34/300);
          const tex=tiles[tile](...at);
          uv.push(...tex);
          joint.push(joints.get(a),joints.get(b),0,0);
          weight.push(1-t,t,0,0);
        }
        for(let j=0;j<rows;j++){
          const v=j/(rows-1),start=first+j*(n+1);
          joins.push([start,start+n]);
          for(let k=0;k<=n;k++){
            const u=k/n,p=sample(j,(u-.5)*tau);
            add(p,paint(p,u,v,j),j);
            if(k<n && j){
              const b=start+k,a=b-n-1;
              indices.push(a,a+1,b+1,a,b+1,b);
            }
          }
        }
        // The crossed legs emerge through an open hem.
        for(const j of name==='Skirt'?[]:[0,rows-1]){
          const start=first+j*(n+1),mid=V(),index=xyz.length/3;
          for(let k=0;k<n;k++)mid.add(V().fromArray(xyz,3*(start+k)));
          mid.multiplyScalar(300/n);
          add(mid,paint(mid,.5,j?1:0,j),j);
          for(let k=0;k<n;k++)indices.push(index,start+k+(j?0:1),start+k+(j?1:0));
        }
      }
      function section(rows,n,tile,skin,adjust=p=>p){
        loft(rows.length,n,tile,(j,a)=>{
          const [y,z,w,d]=rows[j];
          return adjust(V(w*Math.sin(a),y,z+d*Math.cos(a)),a,j);
        },skin);
      }
      draw(section,loft);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joint,4));
      geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weight,4));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geometry.setIndex(indices);
      if(girth){
        const target=new THREE.Float32BufferAttribute(delta,3);
        target.name='Girth';
        geometry.morphAttributes.position=[target];
        geometry.morphTargetsRelative=true;
      }
      if(name==='Bodice' || name==='Folded hood'){
        const fold=new Float32Array(xyz.length);
        for(let k=0;k<xyz.length;k+=3){
          const y=xyz[k+1]*300;
          if(name==='Bodice')fold[k+1]=-.18*smooth(232,354,y);
          else{
            const back=150+74*smooth(178,290,y)-.0013*(300*xyz[k])**2;
            fold[k+2]=.84*(-(back+2)/300-xyz[k+2]);
          }
        }
        const key=new THREE.BufferAttribute(fold,3);
        key.name='Fold';
        (geometry.morphAttributes.position??=[]).push(key);
        geometry.morphTargetsRelative=true;
      }
      geometry.computeVertexNormals();
      const normal=geometry.attributes.normal;
      for(const [a,b] of joins){
        const v=V().fromBufferAttribute(normal,a).add(V().fromBufferAttribute(normal,b)).normalize();
        normal.setXYZ(a,v.x,v.y,v.z);normal.setXYZ(b,v.x,v.y,v.z);
      }
      const mesh=new THREE.SkinnedMesh(geometry,material);
      mesh.name='Blue '+id+' • '+name;
      mesh.userData.outfit=id;
      mesh.bind(base.skeleton,base.bindMatrix);
      mesh.frustumCulled=false;
      geometry.computeBoundingSphere();
      geometry.boundingSphere.radius+=3;
      meshes.push(mesh);
    }
    // The master Bodice also contains the exposed neck. Recreate that
    // narrow skin section so no part of the old dress remains underneath.
    panel('Neck',section=>{
      section([[330,22,30,32],[351,28,42,42],[368,23,36,36],[387,21,37,39],
        [411,21,43,42],[433,23,20,20]],14,'#ffe3da',p=>['Chest','Neck',smooth(348,383,p.y)]);
    });
    panel('Bodice',(section,loft)=>{
      const rows=rain?[
        [222,4,92,79],[248,6,87,76],[273,9,89,74],[300,11,103,76],
        [322,12,112,72],[341,12,104,66],[353,14,84,55],[361,16,52,43]
      ]:[
        [220,3,77,63],[240,5,83,72],[257,7,84,74],[283,10,89,74],
        [315,11,103,74],[339,12,99,66],[353,15,81,55],[363,16,45,42]
      ];
      section(rows,36,'coat');
      if(!rain){
        section([[219,4,77,63],[223,4,83,69],[241,5,86,76],[246,6,82,73]],40,'rib');
      }else{
        // Convex bakelite buttons with a stitched centre and a dark lip.
        for(const [cy,cz] of [[302,87],[253,82]]){
          const rings=[[0,11],[4,14.4],[8,14],[10,11],[11,6]];
          loft(rings.length,24,'button',(j,a)=>{
            const [depth,r]=rings[j];
            return V(r*Math.sin(a),cy-r*Math.cos(a),cz+depth);
          },bodySkin,p=>[.5+p.x/30,.5+(p.y-cy)/30]);
        }
      }
      section(rain?[[340,19,72,62],[346,19,72,65],[363,19,63,57],[371,19,57,55],
        [373,19,44,48],[366,19,39,42]]:
        [[343,19,67,56],[346,18,69,60],[356,19,64,58],[364,19,55,52],
          [366,19,45,47],[361,19,39,42]],40,'rib');
    });

    // A seated A-line skirt needs two arches over the crossed knees.
    // The lower pleats stay on the pelvis while the yoke follows the spine.
    const pleat=(p,a)=>{
      const drop=smooth(232,27,p.y),front=Math.cos(a);
      const arch=smooth(.17,.59,front)*smooth(.994,.861,front);
      const lap=smooth(.19,.45,front)*smooth(.83,.54,front);
      const fold=rain?Math.sin(8*a-.4):-.84*Math.cos(16*a)+.23*Math.sin(32*a);
      p.x*=1+drop*(.009+(rain?.012:.026)*fold-.057*lap);
      p.z*=1+drop*(.015+(rain?.017:.047)*fold-.034*lap);
      p.z+=drop*(23-7*arch)*smooth(.24,.82,front)+21*smooth(.73,.954,front)*smooth(110,62,p.y);
      p.y+=drop*(4*fold+74*arch+35*Math.max(0,front)**1.5);
      return p;
    };
    panel('Skirt',section=>{
      const rows=rain?[
        [54,2,202,142],[57,3,211,152],[69,5,209,149],[88,6,196,144],
        [112,6,176,138],[142,6,150,124],[175,7,128,111],[200,6,111,95],
        [219,4,95,82],[228,4,90,77]
      ]:[
        [36,1,201,143],[41,2,209,147],[50,2,211,149],[72,4,201,147],
        [97,6,181,139],[121,6,163,132],[149,6,145,119],[175,7,125,103],
        [203,6,99,85],[224,4,78,67]
      ];
      section(rows,rain?56:96,'skirt',bodySkin,pleat);
      if(rain)section([[35,1,201,144],[38,2,207,146],[44,2,208,146],
        [56,3,199,142],[64,3,187,141]],56,'#24325b',bodySkin,pleat);
    });

    for(const side of ['L','R']){
      const upper='ForeUpper.'+side,clavicle='Clavicle.'+side;
      const rest=name=>V().setFromMatrixPosition(base.skeleton.boneInverses[joints.get(name)].clone().invert()).multiplyScalar(300);
      const shoulder=rest(upper),elbow=rest('ForeLower.'+side);
      const axis=elbow.clone().sub(shoulder).normalize();
      const width=V(1,0,0).projectOnPlane(axis).normalize(),depth=V().crossVectors(width,axis);
      panel('Sleeve.'+side,(_,loft)=>{
        const tube=(rows,tile)=>loft(rows.length,24,tile,(j,a)=>{
          const [t,w,d]=rows[j];
          const bridge=smooth(-.02,-.16,t);
          return V().lerpVectors(shoulder,elbow,t).add(V(-Math.sign(shoulder.x)*32*bridge,-17*bridge,0))
            .addScaledVector(width,w*Math.sin(a)).addScaledVector(depth,d*Math.cos(a));
        },(_,j)=>rows[j][0]<-.15?['Chest',clavicle,0]:[clavicle,upper,smooth(-.12,.23,rows[j][0])]);
        tube(rain?[[-.16,12,11],[-.09,32,34],[.04,42,42],[.24,49,46],
          [.44,52,50],[.52,54,51],[.54,48,43]]:
          [[-.16,12,10],[-.11,26,23],[-.05,36,34],[.09,41,39],[.26,41,39],
            [.43,36,35],[.53,30,31]],'sleeve');
        tube(rain?[[.47,52,51],[.50,55,53],[.54,55,52],[.55,50,45]]:
          [[.46,34,34],[.48,36,36],[.56,34,33],[.58,30,29],[.57,24,24]],'rib');
      },false);
    }
    if(rain)panel('Folded hood',section=>{
      // Return the edge into the lining to leave an open mouth.
      // The hanging folds rest against the central lock. Let them
      // follow its inertia as she leans over the desk and rolls to sleep.
      const drape=(p,a)=>{
        const t=smooth(207,302,p.y);
        p.y+=32+t*(34*Math.sin(a)**2+27*Math.cos(a));
        const back=150+74*smooth(178,290,p.y);
        p.z-=back-.0013*p.x*p.x;
        return p;
      };
      section([[208,-5,7,4],[217,-9,34,8],[232,-12,56,11],[251,-15,70,14],
        [272,-19,83,18],[286,-21,92,20],[297,-21,96,20],[301,-22,98,21],
        [305,-22,95,19],[304,-22,91,16],[298,-22,88,15],
        [287,-22,80,13],[275,-22,66,10],[264,-22,30,5],[259,-22,7,2]],
        48,'hood',fixed('Hair'),drape);
    },false);
    // Measure the lower jaw in the same frame as the shoulder seam.
    // Shorten just the yoke as the chin dips, keeping the wrists and
    // the face rig independent of the garment.
    const face=req('Face'),head=req('Head'),chest=req('Chest');
    const {position}=face.geometry.attributes;
    const fromHead=base.skeleton.boneInverses[joints.get('Head')];
    const toChest=base.skeleton.boneInverses[joints.get('Chest')].clone().invert();
    const relative=new THREE.Matrix4(),point=V();
    const top=meshes.find(m=>m.name.endsWith('Bodice')),hood=rain?meshes.at(-1):null;
    function fit(nap,jaw){
      chest.updateWorldMatrix(true,false);
      head.updateWorldMatrix(true,false);
      relative.copy(chest.matrixWorld).invert().premultiply(toChest).multiply(head.matrixWorld).multiply(fromHead);
      let gap=Infinity;
      // During a sideways roll even the high side of the face can
      // approach the back of the neckline.
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(relative);
        const edge=Math.max(0,Math.abs(point.x)-.31,point.z-.26,-.163-point.z);
        gap=Math.min(gap,point.y+edge*.73);
      }
      const tuck=K.clamp((rain?1.252:1.228)+.02*jaw-gap,0,.18);
      top.morphTargetInfluences[top.morphTargetDictionary.Fold]=tuck/.18;
      if(hood)hood.morphTargetInfluences[0]=smooth(.18,.9,nap);
      return tuck;
    }
    return {meshes,material,map,fit,prepare:fabric.prepare};
  };
})();
