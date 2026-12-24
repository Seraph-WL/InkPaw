// A depth mask of the posed animal supplies both bands of its sticker border.
'use strict';
(() => {
  const vertex = `
    varying vec2 localUV;
    uniform vec4 clipRect;
    void main(){
      localUV=uv;
      gl_Position=vec4(clipRect.xy + uv*clipRect.zw, 0., 1.);
    }`;
  const searchRadius=12; // six CSS pixels on the 2x mask
  // Keep the paper in proportion to the ink in the smallest desktop
  // windows. The speech plate uses the same clearance above pointed ears.
  K.figurePaper=size=>K.mix(2.05,5.5,K.clamp((size-144)/184,0,1));
  const horizontal = `
    uniform sampler2D mask;
    uniform vec2 textureSizePx;
    void main(){
      vec2 p=gl_FragCoord.xy/textureSizePx;
      float nearest=127.;
      vec3 depth=vec3(1.);
      float fur=0.;
      for(int i=-${searchRadius};i<=${searchRadius};i++){
        vec4 s=texture2D(mask,p+vec2(float(i)/textureSizePx.x,0.));
        float d=abs(float(i));
        if(s.a<1. || s.b<1. || s.g<1.){
          if(d<nearest){nearest=d;depth=s.gba;fur=s.r;}
        }
      }
      // Codes 1..127 measure distance to the outer contour. A covered
      // texel instead carries the local softness of the undercoat.
      gl_FragColor=vec4(nearest==0.?(.51+.49*fur):nearest/255.,depth);
    }`;
  const border = `
    #include <packing>
    uniform sampler2D rows;
    uniform vec2 textureSizePx,usedSize;
    uniform vec3 planes,ink;
    uniform float lineWidth,paperRadius;

    // Reuse the covered texels in the horizontal pass. Compare distances in
    // scene units so a depth crease survives changes of camera and zoom.
    float surface(vec4 s){
      float depth=unpackRGBAToDepth(vec4(0.,s.gba));
      return planes.z>0.?-orthographicDepthToViewZ(depth,planes.x,planes.y)
                        :-perspectiveDepthToViewZ(depth,planes.x,planes.y);
    }
    #ifdef INKPAW_JAW
      float layer;
    #endif
    // Accumulate crease strength and silhouette coverage together.
    vec2 occludes(vec2 p,float z){
      vec4 sampleDepth=texture2D(rows,p/textureSizePx);
      if(sampleDepth.r<.5)return vec2(0.,1.);
      float gap=z-surface(sampleDepth);
      float crease=smoothstep(.050,.141,gap);
      #ifdef INKPAW_JAW
        // Keep the line between the jaw (1) and breast (2) even where
        // they meet tangentially. A paw passing in front stays unmarked.
        float other=floor(3.*(sampleDepth.r-.51)/.49);
        if(layer+other==3.){
          crease=max(crease,smoothstep(-.035,.008,layer==2.?gap:-gap));
        }
      #endif
      return vec2(crease,0.);
    }
    vec2 shade(vec2 p,float z,float k){
      return occludes(p+vec2(k,0.),z)+occludes(p-vec2(k,0.),z)
            +occludes(p+vec2(0.,k),z)+occludes(p-vec2(0.,k),z);
    }

    varying vec2 localUV;
    void main(){
      vec2 p=localUV*usedSize;
      // Edge samples of a multisampled quad can have a pixel center
      // just outside the active region of a reused render target.
      if(any(lessThan(p,vec2(1.25)))||any(greaterThanEqual(p,usedSize-1.25)))discard;
      vec4 center=texture2D(rows,p/textureSizePx);
      if(center.r>=.5){
        #if defined(GL_EXT_frag_depth) || defined(gl_FragDepthEXT)
          // Ink stays on the recessed side of the chin, wrists and toes.
          // No extra silhouettes around iris paint or continuous coat.
          float z=surface(center);
          float fade=clamp((center.r-.51)/.49,0.,1.);
          #ifdef INKPAW_JAW
            layer=floor(3.*fade);
            fade=clamp((fract(3.*fade)-.06)/.88,0.,1.);
          #endif
          // The original illustration uses the same tapered ink at a
          // shoulder, a toe or a cheek. Follow the moving depth break,
          // with a narrow core and a softer falloff on the hidden side.
          vec2 line=shade(p,z,1.92*lineWidth);
          vec2 wash=shade(p,z,2.75*lineWidth);
          float strength=.71*min(line.x,1.14)+.16*min(wash.x,1.20);
          strength*=1.-fade;
          // Back the entire rim, even where a depth crease also touches
          // the edge. Otherwise partial coverage of that crease lets the
          // desktop shine through the first row of antialiased samples.
          if(line.y+wash.y>0.){
            gl_FragColor=vec4(ink,1.);
            gl_FragDepthEXT=planes.z>0.?viewZToOrthographicDepth(-z-.17,planes.x,planes.y)
                                       :viewZToPerspectiveDepth(-z-.17,planes.x,planes.y);
            return;
          }
          if(strength<.012)discard;
          gl_FragColor=vec4(ink,strength);
          gl_FragDepthEXT=planes.z>0.?viewZToOrthographicDepth(-z+.015,planes.x,planes.y)
                                     :viewZToPerspectiveDepth(-z+.015,planes.x,planes.y);
          return;
        #else
          discard;
        #endif
      }
      float nearest=1000.;
      float depth=1.;
      for(int i=-${searchRadius};i<=${searchRadius};i++){
        float row=floor(p.y)+float(i)+.5;
        if(row<0. || row>=usedSize.y)continue;
        vec4 s=texture2D(rows,vec2(p.x,row)/textureSizePx);
        float x=s.r>=.5?0.:s.r*255.;
        float dist=x*x+(row-p.y)*(row-p.y);
        if(dist<nearest){nearest=dist;depth=unpackRGBAToDepth(vec4(0.,s.gba));}
      }
      // Texels record distances between sample centers. The original coverage
      // ends half a mask texel before the last occupied center's neighbour.
      float distanceCss=(sqrt(nearest)-.5)*.5;
      float alpha=1.-smoothstep(paperRadius-.35,paperRadius+.35,distanceCss);
      // A fractional sample between the two nearest mask rows still
      // backs an antialiased edge of the colour pass. Keep it solid.
      if(alpha<=0.)discard;
      float white=smoothstep(.98*lineWidth,1.65*lineWidth,distanceCss);
      gl_FragColor=vec4(mix(ink,vec3(1.),white),alpha);
      #if defined(GL_EXT_frag_depth) || defined(gl_FragDepthEXT)
        gl_FragDepthEXT=depth;
      #endif
    }`;

  // Skinning is a convex combination of joint transforms. A box around each
  // joint's influenced vertices bounds the entire posed skin without CPU skinning.
  function jointBoxes(surfaces){
    const boxes=[],p=new THREE.Vector3(),delta=new THREE.Vector3();
    for(const mesh of surfaces){
      const g=mesh.geometry,skin=mesh.skeleton;
      if(!skin){
        g.computeBoundingBox();boxes.push({joint:mesh,box:g.boundingBox,offsets:[]});continue;
      }
      const {skinIndex,skinWeight,position}=g.attributes;
      const transforms=skin.boneInverses.map(m=>m.clone().multiply(mesh.bindMatrix));
      // Shape keys displace the bind surface before skinning. Bound each
      // relative offset in joint space once, then blend its extrema at draw
      // time. In particular the curled tail can swing outside its bind box.
      const morphs=g.morphAttributes.position || [];
      const linear=transforms.map(m=>new THREE.Matrix3().setFromMatrix4(m));
      const parts=[];
      for(let i=0;i<position.count;i++)for(let j=0;j<4;j++){
        const at=4*i+j;
        if(!skinWeight.array[at])continue;
        const k=skinIndex.array[at],joint=skin.bones[k];
        if(!parts[k]){
          parts[k]={joint,box:new THREE.Box3(),weights:mesh.morphTargetInfluences,
            offsets:morphs.map(()=>new THREE.Box3())};
          boxes.push(parts[k]);
        }
        const {box,offsets}=parts[k];
        p.fromBufferAttribute(position,i);
        for(let n=0;n<morphs.length;n++){
          delta.fromBufferAttribute(morphs[n],i);
          if(!g.morphTargetsRelative)delta.sub(p);
          offsets[n].expandByPoint(delta.applyMatrix3(linear[k]));
        }
        box.expandByPoint(p.applyMatrix4(transforms[k]));
      }
    }
    return boxes;
  }

  // A single transparent draw on the desk. Positions come from the same
  // solved contacts as the keycap lighting. No background plane or hit area.
  K.contactShade=function(root,anchors){
    const geo=new THREE.BufferGeometry(),count=anchors.length;
    const points=new THREE.BufferAttribute(new Float32Array(count*12),3);
    const tint=new THREE.BufferAttribute(new Float32Array(count*4),1);
    const uv=[],triangles=[],point=K.V();
    for(let i=0;i<count;i++){
      const j=i*4;
      uv.push(-1,-1,-1,1,1,1,1,-1);
      triangles.push(j,j+1,j+2,j,j+2,j+3);
    }
    geo.setIndex(triangles);
    geo.setAttribute('position',points);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('power',tint);
    const material=new THREE.ShaderMaterial({
      vertexShader:`attribute float power;
        varying vec2 offset;
        varying float shade;
        void main(){
          offset=uv;shade=power;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 offset;
        varying float shade;
        void main(){
          float r=max(0.,1.-dot(offset,offset));
          gl_FragColor=vec4(.094,.073,.11,r*r*shade);
        }`,
      transparent:true,depthWrite:false
    });
    const mesh=new THREE.Mesh(geo,material);
    mesh.name='Desk contact';mesh.frustumCulled=false;mesh.raycast=()=>{};
    mesh.renderOrder=-1010;root.add(mesh);
    function update(){
      const floor=K.keyboard.group.position.y+.001;
      let i=0;
      for(const [node,depth,radius,opacity,keyLight] of anchors){
        node.getWorldPosition(point);
        if(keyLight)keyLight.copy(point);
        const gap=Math.max(0,point.y-floor-depth);
        const r=radius+gap*.16;
        const alpha=opacity*(1-K.smooth(.012,.19,gap));
        for(let k=0;k<4;k++){
          points.setXYZ(i,point.x+r*uv[2*i],floor,point.z+r*uv[2*i+1]);
          tint.setX(i++,alpha);
        }
      }
      points.needsUpdate=tint.needsUpdate=true;
    }
    return {update,dispose(){root.remove(mesh);geo.dispose();material.dispose();}};
  };

  K.figureOutline=(rig,surfaces,outfit)=>{
    // A second line on each side would turn the tapered whiskers into
    // black bars when they extend past a narrow cheek.
    const coat=surfaces.filter(part=>!/^whisk/i.test(part.name));
    const bounds=jointBoxes(coat),projected=new THREE.Box3(),part=new THREE.Box3();
    const transform=new THREE.Matrix4(),vp=new THREE.Matrix4();
    const size=new THREE.Vector2(),usedSize=new THREE.Vector2(),textureSizePx=new THREE.Vector2(1,1);
    const makeTarget=depthBuffer=>new THREE.WebGLRenderTarget(1,1,{
      minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer,stencilBuffer:false});
    const mask=makeTarget(true),rows=makeTarget(false);
    const shape=new THREE.Scene(),scan=new THREE.Scene(),prop=new THREE.Scene();
    // The rigid flag has no skin attributes. Draw it into the same mask
    // with a separate depth material so the previous coat's bone palette
    // can never transform the pole, even when a garment is visible.
    prop.autoUpdate=false;
    prop.overrideMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,
      side:THREE.DoubleSide,blending:THREE.NoBlending});
    prop.overrideMaterial.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor = packDepthToRGBA( fragCoordZ );',
        'gl_FragColor = vec4(0.,packDepthToRGBA( fragCoordZ ).gba);');
    };
    // Borrow the current world and skeleton matrices from the main render.
    // The original parent pointers and the rig hierarchy remain intact.
    shape.autoUpdate=false;shape.children=coat;
    shape.background=new THREE.Color(0xffffff);
    shape.overrideMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,
      skinning:true,morphTargets:true,side:THREE.DoubleSide,blending:THREE.NoBlending});
    // The horizontal pass keeps the upper 24 depth bits. Use the spare
    // byte to fade the crease *on the recessed fur*, in bind space. This
    // travels with the neck as it turns and cannot erase the paper edge.
    // InkPaw has white fur on both sides of the moving chin. Encode the
    // two surfaces in the spare byte of the existing mask. The upper 24
    // depth bits and the outline of every other coat stay unchanged.
    const chin=rig.userData.portraitStance && !rig.userData.breed;
    const defines=chin?{INKPAW_JAW:1}:{};
    if(chin){
      shape.overrideMaterial.defines={...shape.overrideMaterial.defines,...defines};
      for(const mesh of coat){
        const part=mesh.name==='Head Mesh'?1:mesh.name==='Torso'?2:0;
        const layer=new Uint8Array(mesh.geometry.attributes.position.count).fill(part);
        mesh.geometry.setAttribute('inkLayer',new THREE.BufferAttribute(layer,1));
      }
    }
    const feather={value:new THREE.Vector2()};
    if(rig.userData.portraitStance){
      const ruff=['ragdoll','maine','linuBrown','linuGold'].includes(rig.userData.breed);
      const jaw=['grey','silver','shaded','golden','orange','calico','white','tuxedo'].includes(rig.userData.breed);
      feather.value.set(ruff?.95:jaw?.98:.035,ruff?.85:.985);
    }
    shape.overrideMaterial.onBeforeCompile=shader=>{
      shader.uniforms.feather=feather;
      shader.vertexShader=`varying float undercoat;
        uniform vec2 feather;
        #ifdef INKPAW_JAW
          attribute float inkLayer;
        #endif
      `+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
        float nape=smoothstep(1.18,1.43,position.y)*(1.-smoothstep(1.62,1.79,position.y));
        // The strokes on the inner sleeves already meet at the planted
        // wrists. Fade only the recessed strip behind them to avoid
        // drawing a second pair of strokes down the belly.
        float belly=1.-smoothstep(.02,.18,position.z);
        float bib=mix(smoothstep(.28,.61,position.y),smoothstep(.13,.235,position.y),belly);
        bib*=1.-smoothstep(1.07,1.28,position.y);
        bib*=1.-smoothstep(.185,.37,abs(position.x));
        undercoat=max(feather.x*nape,feather.y*bib);
        #ifdef INKPAW_JAW
          // Leave room for rounding in both 8-bit render targets.
          undercoat=(inkLayer+.06+.88*undercoat)/3.;
        #endif`);
      shader.fragmentShader='varying float undercoat;\n'+shader.fragmentShader.replace(
        'gl_FragColor = packDepthToRGBA( fragCoordZ );',
        'gl_FragColor = vec4(undercoat,packDepthToRGBA(fragCoordZ).gba);');
    };
    const quad=new THREE.PlaneGeometry(2,2);
    const clipRect=new THREE.Vector4(),planes=new THREE.Vector3();
    const horizontalMat=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:horizontal,
      uniforms:{mask:{value:mask.texture},textureSizePx:{value:textureSizePx},clipRect:{value:new THREE.Vector4(-1,-1,2,2)}},
      depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    const strip=new THREE.Mesh(quad,horizontalMat);strip.frustumCulled=false;scan.add(strip);
    // Keep the line colour from each artist's palette, including the dog
    // and the separate blue character. Pure black makes pale coats look cut out.
    const ink=new THREE.Color(rig.userData.breedPalette?.ink ||
      (rig.name==='BlueRig'?'#171944':rig.userData.species==='spaniel'?'#500e16':'#180f14'));
    const width={value:1},paper={value:5.5};
    const material=new THREE.ShaderMaterial({defines,vertexShader:vertex,fragmentShader:border,
      uniforms:{rows:{value:rows.texture},ink:{value:ink},lineWidth:width,paperRadius:paper,planes:{value:planes},textureSizePx:{value:textureSizePx},usedSize:{value:usedSize},clipRect:{value:clipRect}},
      extensions:{fragDepth:true},transparent:true,depthWrite:true});
    const edge=new THREE.Mesh(quad,material);
    edge.name='InkPawSilhouette';edge.frustumCulled=false;edge.raycast=()=>{};
    edge.renderOrder=-1000;rig.add(edge);
    edge.onBeforeRender=(renderer,scene,camera)=>{
      renderer.getSize(size);
      // Keep the navy line legible while the paper margin narrows in a small window.
      if(rig.name==='BlueRig'||rig.userData.portraitStance)paper.value=K.figurePaper(Math.min(size.x,size.y));
      width.value=K.clamp(Math.min(size.x,size.y)/321,.83,2.25)*(rig.userData.species==='spaniel'?2.05:1);
      planes.set(camera.near,camera.far,camera.isOrthographicCamera?1:0);
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      projected.makeEmpty();
      for(const {joint,box,weights,offsets} of bounds){
        part.copy(box);
        for(let n=0;n<offsets.length;n++){
          const w=weights[n];
          if(!w)continue;
          const {min,max}=offsets[n];
          part.min.addScaledVector(w>0?min:max,w);
          part.max.addScaledVector(w>0?max:min,w);
        }
        transform.multiplyMatrices(vp,joint.matrixWorld);
        projected.union(part.applyMatrix4(transform));
      }
      // The free end of the flag extends beyond the skinned wrist.
      // Include its whole swept silhouette, so the paper edge follows
      // the pennant and never separates the hand from the handle.
      const flag=K.agentFlag?.visible && K.agentFlag;
      if(flag)projected.union(part.setFromObject(flag).applyMatrix4(vp));
      const w=Math.round(size.x*2),h=Math.round(size.y*2),pad=searchRadius+2;
      const x=Math.max(-pad,Math.floor((1+projected.min.x)*w/2)-pad);
      const y=Math.max(-pad,Math.floor((1+projected.min.y)*h/2)-pad);
      const r=Math.min(w+pad,Math.ceil((1+projected.max.x)*w/2)+pad);
      const t=Math.min(h+pad,Math.ceil((1+projected.max.y)*h/2)+pad);
      if(r<=x||t<=y){clipRect.set(2,2,0,0);return;}
      usedSize.set(r-x,t-y);
      // Reuse capacity while the animated crop changes from one frame to the next.
      if(usedSize.x>mask.width||usedSize.y>mask.height){
        textureSizePx.set(Math.max(mask.width,Math.ceil(usedSize.x/32)*32),
          Math.max(mask.height,Math.ceil(usedSize.y/32)*32));
        mask.setSize(textureSizePx.x,textureSizePx.y);rows.setSize(textureSizePx.x,textureSizePx.y);
      }
      mask.viewport.set(-x,-y,w,h);
      rows.viewport.set(0,0,usedSize.x,usedSize.y);
      clipRect.set(2*x/w-1,2*y/h-1,2*usedSize.x/w,2*usedSize.y/h);
      // Use the live garment in this same depth pass. A cached outfit
      // removed from the wardrobe anchor must never leave a paper rim.
      const previous=renderer.getRenderTarget(),garment=outfit?.();
      if(garment)shape.children.push(garment);
      try{
        renderer.setRenderTarget(mask);
        // This is a nested pass. A previous transparent layer may still
        // have depth writes disabled, which also masks the depth clear.
        renderer.state.buffers.depth.setMask(true);
        renderer.render(shape,camera);
        if(flag){
          const clear=renderer.autoClear;
          prop.children.push(flag);
          renderer.autoClear=false;
          try{renderer.render(prop,camera);}
          finally{renderer.autoClear=clear;prop.children.pop();}
        }
        renderer.setRenderTarget(rows);renderer.render(scan,camera);
      }finally{
        if(garment)shape.children.pop();
        renderer.setRenderTarget(previous);
      }
    };
    return ()=>{
      rig.remove(edge);
      mask.dispose();rows.dispose();shape.overrideMaterial.dispose();prop.overrideMaterial.dispose();
      horizontalMat.dispose();material.dispose();quad.dispose();
    };
  };
})();
