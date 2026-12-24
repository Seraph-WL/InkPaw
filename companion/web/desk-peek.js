// The desktop pose and the edge pose share one rig. A secondary lens
// changes the crop without moving the desk-space targets used by IK.
'use strict';
K.createDeskPeek=function(state){
  const {V,mix,smooth,clamp,renderer,camera,cat,scene}=K;
  // Fixed framing per silhouette, including the tall ear tips. Measuring
  // the current bounds on each blink would make the head pulse.
  const scale={inkpaw:1.39,tuxedo:1.43,orange:1.43,calico:1.43,golden:1.43,
    deepseekChan:2.28,spaniel:1.405,ragdoll:1.52,devon:2.04,maine:1.82};
  let view,side=1,slide=0,amount=0,interest=0,arrival=0;
  const eye=V(),hide=[],materials=new Map();
  function set(value){
    if(!['left','right',null].includes(value) || value===state.peek)return false;
    if(value)side=value==='left'?1:-1;
    state.peek=value;
    state.hit='none';
    return true;
  }
  function step(dt,returning){
    if(!state.peek && !slide)return;
    if(arrival>0)arrival=Math.max(0,arrival-dt);
    const speed=state.peek&&!returning ? 1/.67 : arrival>.88 ? 0 : arrival ? -1/.82 : -1/.61;
    slide=clamp(slide+dt*speed,0,1);
    amount=smooth(0,1,slide);
    cat.outfit.peeking=slide>.685;
    interest+=clamp((state.hit==='peek'?1:0)-interest,-dt*4.4,dt*5.2);
  }
  function pose(link,t){
    link.edge=side;
    link.peek=amount;
    link.leanOut=smooth(0,1,interest);
    if(!amount)return;
    const near=link.leanOut,blink=(t+1.83)%6.4;
    const tilt=cat.species==='whalegirl'?.59:1.14;
    link.roll+=side*(tilt-.081*near+.029*Math.sin(2.2*t))*amount;
    link.smile=Math.max(link.smile||0,.38*near*amount);
    link.pitch-=.05*amount;
    link.blink=Math.max(link.blink,amount*smooth(0,.18,blink)*(1-smooth(.24,.57,blink)));
  }
  function lens(){
    view??=camera.clone();
    view.copy(camera,false);
    const v=view.view;
    cat.art.eyeCenter(eye);
    eye.project(camera);
    const zoom=(scale[cat.art.id]||1.54)*Math.max(1,124/innerHeight)*cat.proportions.head;
    // First fade the still desk, then move to the edge. Take the weight
    // of the turn out of view and spring the ear and paws back into sight.
    const travel=smooth(.226,.655,slide),turn=smooth(.413,.868,slide);
    const tuck=smooth(.31,.672,slide)*(1-smooth(.672,.982,slide));
    const distance=16+15*smooth(0,1,interest)-tuck*(42+.025*innerWidth);
    const x=mix(eye.x,side*(distance*2/innerWidth-1),travel),y=eye.y*(1-travel);
    view.rotateZ(side*turn*1.56);
    v.width=mix(v.width,zoom*innerWidth,turn);
    v.height=mix(v.height,zoom*innerHeight,turn);
    view.updateMatrixWorld();view.updateProjectionMatrix();
    cat.art.eyeCenter(eye);
    eye.project(view);
    v.offsetX+=(eye.x-x)*v.width*.5;
    v.offsetY-=(eye.y-y)*v.height*.5;
    view.updateProjectionMatrix();
    return view;
  }
  function draw(){
    if(!amount || !cat.art.mesh)return renderer.render(scene,camera);
    const opacity=1-smooth(.01,.228,slide);
    // Suppress the actual prop roots only for this draw. The pose,
    // inventory, shadow solver and real cup keep their original states.
    for(const node of scene.children){
      if(!node.visible || node===cat.body || node===K.shopItems.outfitAnchor)continue;
      if(opacity===0){node.visible=false;hide.push(node);}
      else if(opacity<1)node.traverseVisible(o=>{
        const m=o.material;
        if(!m || materials.has(m))return;
        materials.set(m,[m.transparent,m.opacity]);
        m.transparent=true;m.opacity*=opacity;
      });
    }
    // The plume stays behind the edge, including the separate fins
    // on Blue. A rigid accessory never dictates the size of the face.
    if(cat.outfit.peeking){
      cat.art.mesh.traverseVisible(m=>{
        if(m.isMesh && /^(Tail|Fluke)/.test(m.name)){m.visible=false;hide.push(m);}
      });
      if(cat.head.visible){cat.head.visible=false;hide.push(cat.head);}
    }
    try{renderer.render(scene,lens());}
    finally{
      for(const node of hide)node.visible=true;
      hide.length=0;
      for(const [m,[transparent,alpha]] of materials){m.transparent=transparent;m.opacity=alpha;}
      materials.clear();
    }
  }
  // Include the first frame after a command, before slide has moved at all.
  return {set,step,pose,draw,arrive(){side=1;slide=1;arrival=1.38;},get moving(){return state.peek ? slide<1 : slide>0;},
    get parked(){return slide===1 && !!state.peek;},get view(){return amount && view || camera;}};
};
