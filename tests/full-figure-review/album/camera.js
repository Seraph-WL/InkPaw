  // Inspect the solved pose without moving the camera used by the input and IK.
  let reviewPlayback=0,reviewRate=1,reviewStep=0,reviewAngle=null,reviewPitch=11,reviewZoom=1,reviewRun,reviewInput;
  const camera=K.camera.clone();
  // Reveal the actual skinned tail even when a hip or a sleeve hides it.
  // Both passes use the very same pose, shaders, lighting and projection.
  let followTail=false,tailPass;
  function drawTail(view){
    if(!followTail && !tailPass)return;
    const {renderer,scene,cat}=K,base=renderer.domElement;
    const root=cat?.art?.mesh,tail=root?.getObjectByName('Tail');
    if(!followTail || !tail){
      if(tailPass){
        tailPass.canvas.remove();
        tailPass=null;
        base.style.removeProperty('filter');
      }
      return;
    }
    if(!tailPass){
      const canvas=document.createElement('canvas');
      canvas.id='tail-pass';
      canvas.setAttribute('aria-hidden','true');
      canvas.style.cssText='position:absolute;inset:0;pointer-events:none;filter:drop-shadow(0 0 1px #183635) drop-shadow(0 0 1px #244e49) drop-shadow(0 0 2px #fff)';
      tailPass=canvas.getContext('2d');
      base.after(canvas);
      // Changing coats resets the desktop's opacity. Leave it untouched.
      base.style.filter='opacity(.36)';
    }
    const {canvas}=tailPass;
    if(canvas.width!==base.width)canvas.width=base.width;
    if(canvas.height!==base.height)canvas.height=base.height;
    const mask=view.layers.mask,parts=[tail];
    if(cat.art.id==='deepseekChan')parts.push(root.getObjectByName('Fluke Mesh'));
    scene.traverseVisible(object=>{if(object.isLight)parts.push(object)});
    const masks=parts.map(part=>part.layers.mask);
    try{
      view.layers.set(29);
      for(const part of parts)part.layers.enable(29);
      renderer.render(scene,view);
      tailPass.globalCompositeOperation='copy';
      tailPass.drawImage(base,0,0);
      // Mark the moving contact on the character, never the target on the key.
      if(K.keyboard.resolve('Space')?.down){
        const tip=root.getObjectByName('TailContact').getWorldPosition(K.V()).project(view);
        const r=canvas.width*.015;
        tailPass.globalCompositeOperation='source-over';
        tailPass.beginPath();
        tailPass.arc((1+tip.x)*canvas.width/2,(1-tip.y)*canvas.height/2,r,0,2*Math.PI);
        tailPass.strokeStyle='#fffaf2';
        tailPass.lineWidth=r*.53;
        tailPass.stroke();
        tailPass.strokeStyle='#de4f15';
        tailPass.lineWidth=r*.28;
        tailPass.stroke();
      }
    }finally{
      view.layers.mask=mask;
      parts.forEach((part,i)=>part.layers.mask=masks[i]);
    }
  }
  function drawReview(){
    if(reviewAngle===null){
      drawTail(K.camera);
      K.renderer.render(K.scene,K.camera);
      return;
    }
    const a=THREE.MathUtils.degToRad(reviewAngle),elev=THREE.MathUtils.degToRad(reviewPitch);
    const lie=K.cat.lying.amount;
    const center=K.V(.2,1.08-.29*lie,-.4-.32*lie);
    camera.clearViewOffset();
    camera.fov=20.5/reviewZoom;
    camera.aspect=innerWidth/innerHeight;
    camera.position.copy(center).add(K.V(Math.cos(elev)*Math.sin(a),Math.sin(elev),Math.cos(elev)*Math.cos(a)).multiplyScalar(11.7));
    camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    drawTail(camera);
    drawObserver(camera,K.renderer.render.bind(K.renderer));
  }
  // Core has resized (and cleared) the drawing buffer. A stopped player
  // won't schedule the next paint, so expose the same pose again here.
  addEventListener('resize',()=>{
    if(!reviewRate&&K.cat?.art?.mesh&&innerWidth&&innerHeight)drawReview();
  });
  addEventListener('message',e=>{
    if(e.source!==parent||e.data?.channel!=='review')return;
    const {angle,pitch,zoom,rate,step,data,wait,tail}=e.data;
    if(e.data.playback)reviewPlayback=e.data.playback;
    if(e.data.input)reviewInput?.(e.data.input);
    if(data)window.inkPawModelURL='data:model/gltf-binary;base64,'+data;
    if(wait){
      Promise.resolve(K.cat.art.pending).then(()=>{
        if(K.cat.art.error)parent.postMessage({failed:wait},'*');
        else if(K.cat.art.id===wait && K.cat.art.mesh){
          drawReview();
          parent.postMessage({loaded:wait},'*');
        }
      });
    }
    if(rate!==undefined){reviewRate=rate;if(rate)reviewStep=0;}
    if(step)reviewStep++;
    if(rate || step)reviewRun?.();
    if(pitch!==undefined)reviewPitch=pitch;
    if(zoom!==undefined)reviewZoom=zoom;
    if(tail!==undefined)followTail=tail;
    if(angle!==undefined)reviewAngle=angle;
    if(angle!==undefined||tail!==undefined)drawReview();
  });
