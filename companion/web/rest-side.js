// A side nap exposes the belly and changes which paws are visible. Its two drawings
// share registered feature positions and a reversible sequence of 16 inbetweens.
'use strict';
K.hasSideRest=id=>K.hasRestDrawing(id);
K.restSide=function(c,id,mesh,d,makeMaterial,h,bindTail) {
  if(!K.hasSideRest(id))return null;
  const base=mesh.material, unit=d.width/720, masks=[],bounds=[],tailSkins=[],landmarks=new Map();
  const neutral={eyeL:d.eyes[0],eyeR:d.eyes[1],mouth:d.mouth,crown:d.crown,neck:d.neck,
    earL:d.ears[0],earR:d.ears[1],pawL:d.paws[0],pawR:d.paws[1],flank:d.flank,tip:d.tip,tail:d.tail};
  let mat,tex,bare,table,pending,failed=false,closed=false,index=-1,weight=0,whiskers=true;
  function load(){
    if(tex||failed||closed)return null;
    if(!pending)pending=h.fetchArt('side-'+id).then(img=>{
      if(closed)return;
      table=img.poseRegistration;tex=new THREE.Texture(img);tex.needsUpdate=true;mat=makeMaterial(tex,true);
      // Lids are inked into this drawing. The seated eye shader would paint a second eyelid.
      mat.fragmentShader=mat.fragmentShader.replace('c=eye(c,p,eyeL,poseL,colorL,lidL,eyePaint.x);c=eye(c,p,eyeR,poseR,colorR,lidR,eyePaint.y);','');
      const cv=document.createElement('canvas');cv.width=320;cv.height=160;
      const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,320,160);
      const rgba=g.getImageData(0,0,320,160).data;
      for(let i=0;i<16;i++){
        const a=new Uint8Array(3200);let l=80,r=0,t=40,b=0;
        for(let y=0;y<40;y++)for(let x=0;x<80;x++){
          a[y*80+x]=rgba[((y+(i>>2)*40)*320+x+(i%4)*80)*4+3];
          if(a[y*80+x]>30){l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);}
        }
        masks.push(a);bounds.push([l/80,r/80,t/40,b/40]);
      }
      cv.width=cv.height=1;applyLook();
    }).catch(()=>{failed=true;}).finally(()=>{pending=null;});
    return pending;
  }
  function uvAt(key,u){
    const [x,y,xx,yy]=table[key];
    const k=K.clamp(u+.14*Math.sin(Math.PI*u)*(K.clamp(1-(x-245)/160,0,1)-.4),0,1);
    return [x+(xx-x)*k,y+(yy-y)*k];
  }
  function applyLook(){
    if(!mat)return;
    if(!whiskers && !bare && c.species==='cat'){
      const img=tex.image,cv=document.createElement('canvas'),cell=document.createElement('canvas');
      cv.width=img.width;cv.height=img.height;cell.width=img.width/4;cell.height=img.height/4;
      const g=cv.getContext('2d'),gc=cell.getContext('2d');
      for(let i=0;i<16;i++){
        const x=(i%4)*cell.width,y=(i>>2)*cell.height,u=i/15;
        gc.clearRect(0,0,cell.width,cell.height);gc.drawImage(img,x,y,cell.width,cell.height,0,0,cell.width,cell.height);
        const loc=k=>{const [a,b]=uvAt(k,u);return [a/720,b/360];};
        const tile=h.muzzleBase(cell,[loc('eyeL'),loc('eyeR')],loc('mouth'));g.drawImage(tile,x,y);tile.width=tile.height=1;
      }
      cell.width=cell.height=1;bare=new THREE.CanvasTexture(cv);
    }
    mat.uniforms.art.value=!whiskers&&bare?bare:tex;
  }
  const ray=mesh.raycast.bind(mesh),hits=[];
  mesh.raycast=(r,out)=>{
    if(index<0)return ray(r,out);
    hits.length=0;THREE.Mesh.prototype.raycast.call(mesh,r,hits);
    for(const h of hits){
      const x=K.clamp(Math.floor(h.uv.x*80),0,79),y=K.clamp(Math.floor((1-h.uv.y)*40),0,39);
      if(masks[index][80*y+x]>36)out.push(h);
    }
  };
  const toWorld=(x,y,v)=>mesh.localToWorld(v.set((x-d.paws[0][0])*unit,(d.paws[0][1]-y)*unit,0));
  return {
    load,get weight(){return weight;},get active(){return index>=0;},
    get tailSkin(){return index>=0?tailSkins[index]:null;},
    update(want,dt){
      if(want&&!mat)load();
      weight=mat?K.clamp(weight+(want?dt:-dt)/(want?1.25:.85),0,1):0;
      const next=Math.round(15*K.smooth(0,1,weight));
      if(next>0){
        mesh.material=mat;
        if(next!==index){
          const u=mat.uniforms;u.cell.value.set(next%4,next>>2);
          for(const [i,key] of ['eyeL','eyeR'].entries()){
            const [x,y]=uvAt(key,next/15);
            u[key].value.set(x/720,y/360,d.eyes[i][2]/720,d.eyes[i][3]/360);
          }
          for(const [name,key] of [['padL','pawL'],['padR','pawR']]){
            const [x,y]=uvAt(key,next/15);u[name].value.set(x/720,y/360);
          }
          tailSkins[next]??=bindTail(uvAt('tip',next/15),uvAt('tail',next/15));
          index=next;
        }
      }else{mesh.material=base;index=-1;}
    },
    sample(x,y,out){
      const key=x+','+y;
      let path=landmarks.get(key);
      if(!path){
        const closest=Object.keys(neutral).map(k=>[k,(x-neutral[k][0])**2+(y-neutral[k][1])**2])
          .sort((a,b)=>a[1]-b[1]).slice(0,3);
        path=Array.from({length:16},(_,i)=>{
          let ox=0,oy=0,w=0;
          for(const [k,dist] of closest){
            const [px,py]=uvAt(k,i/15),v=1/(1+dist)**1.5;
            ox+=(px-neutral[k][0])*v;oy+=(py-neutral[k][1])*v;w+=v;
          }
          return h.surfacePin(mesh,(x+ox/w)/720,(y+oy/w)/360);
        });
        landmarks.set(key,path);
      }
      return path[index](out);
    },
    headHit(uv){const a=uvAt('eyeL',index/15),b=uvAt('eyeR',index/15);
      return Math.hypot((uv.x*720-(a[0]+b[0])*.5)/d.head[2],((1-uv.y)*360-(a[1]+b[1])*.5)/d.head[3])<1;},
    bounds(include,v){const [l,r,t,b]=bounds[index];for(const x of [l,r])for(const y of [t,b])include(toWorld(x*720,y*360,v));},
    setLook(s){whiskers=s.whiskers!==false;applyLook();},
    dispose(){closed=true;mesh.material=base;tex?.dispose();bare?.dispose();mat?.dispose();}
  };
};
