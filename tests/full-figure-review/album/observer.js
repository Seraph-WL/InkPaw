// Only the desktop camera is responsible for the animation. Its speech and
// reaction sprites are screen annotations, so give them room above the
// projected coat in an observer view, then restore them before the next tick.
window.drawObserver=function drawObserver(camera,render){
  if(camera===K.camera)return render(K.scene,camera);
  const talk=K.scene.getObjectByName('petSpeech'),mark=K.scene.getObjectByName('petAnger');
  if(!talk?.visible&&!mark?.visible)return render(K.scene,camera);
  const desk=K.camera,art=K.cat.art,restore=[];
  let body,head;
  try{
    // These two synchronous probes project skinned vertices through K.camera.
    // Never run simulation, input handling or rendering with this override.
    K.camera=camera;
    if(talk?.visible)body=art.screenBounds();
    head=art.angerScreenBounds();
  }finally{K.camera=desk;}
  if(!head||(!body&&talk?.visible))return render(K.scene,camera);

  const w=innerWidth,h=innerHeight,gap=Math.max(8,.019*h);
  const focal=camera.projectionMatrix.elements[5]*h/2;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function move(sprite,layout){
    if(!sprite?.visible)return;
    const p=sprite.position.clone(),s=sprite.scale.clone();
    restore.push(()=>{
      sprite.position.copy(p);sprite.scale.copy(s);sprite.visible=true;
      sprite.updateMatrixWorld();
    });
    const depth=-p.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const size=layout(s.y*focal/depth,s.x/s.y);
    if(!size){sprite.visible=false;return;}
    const [x,y,height]=size;
    sprite.position.copy(p).project(camera).setX(2*x/w-1).setY(1-2*y/h).unproject(camera);
    sprite.scale.multiplyScalar(height*depth/(s.y*focal));
  }
  try{
    move(mark,size=>{
      const x=(1+head.right)*w/2+.78*size,y=(1-head.top)*h/2+.78*size;
      return [Math.min(x,w-size*.6),Math.max(y,size*.6),size];
    });
    move(talk,(size,aspect)=>{
      const crown=K.V();
      art.speechAnchor(crown);
      const anchor=(1+crown.project(camera).x)*w/2;
      let top=body.top;
      const hat=K.cat.head?.children.find(o=>o.visible&&o.userData.wearable);
      const band=K.scene.getObjectByName('musicHeadphones');
      for(const item of [hat,band])if(item?.visible){
        const view=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        const box=new THREE.Box3().setFromObject(item).applyMatrix4(view);
        top=Math.min(top,(1-box.max.y)*h/2);
      }
      const above=top-2*gap;
      const height=Math.min(size,above,(w-2*gap)/aspect);
      if(height>=Math.min(.048*h,.68*size)){
        const width=height*aspect,margin=width*.5+gap;
        return [clamp(anchor+.12*width,margin,w-margin),top-gap-height*.5,height];
      }
      // At high zoom the ears can already be outside the viewport.
      // Use an empty side, or leave the close-up unobscured if neither fits.
      const left=body.left>w-body.right;
      const spare=(left?body.left:w-body.right)-2*gap;
      const fit=Math.min(size,spare/aspect);
      if(fit<.048*h)return;
      const x=gap+fit*aspect*.5;
      return [left?x:w-x,gap+fit*.5,fit];
    });
    return render(K.scene,camera);
  }finally{for(const reset of restore)reset();}
};
