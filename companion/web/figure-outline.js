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
  const horizontal = `
    uniform sampler2D mask;
    uniform vec2 textureSizePx;
    void main(){
      vec2 p=gl_FragCoord.xy/textureSizePx;
      float nearest=127.;
      vec3 depth=vec3(1.);
      for(int i=-${searchRadius};i<=${searchRadius};i++){
        vec4 s=texture2D(mask,p+vec2(float(i)/textureSizePx.x,0.));
        float d=abs(float(i));
        if(s.a<1. || s.b<1. || s.g<1.){
          if(d<nearest){nearest=d;depth=s.gba;}
        }
      }
      gl_FragColor=vec4(nearest/255.,depth);
    }`;
  const border = `
    #include <packing>
    uniform sampler2D rows;
    uniform vec2 textureSizePx,usedSize;
    varying vec2 localUV;
    void main(){
      vec2 p=localUV*usedSize;
      if(texture2D(rows,p/textureSizePx).r<.001)discard;
      float nearest=1000.;
      float depth=1.;
      for(int i=-${searchRadius};i<=${searchRadius};i++){
        float row=floor(p.y)+float(i)+.5;
        if(row<0. || row>=usedSize.y)continue;
        vec4 s=texture2D(rows,vec2(p.x,row)/textureSizePx);
        float x=s.r*255.;
        float dist=x*x+(row-p.y)*(row-p.y);
        if(dist<nearest){nearest=dist;depth=unpackRGBAToDepth(vec4(0.,s.gba));}
      }
      // Texels record distances between sample centers. The original coverage
      // ends half a mask texel before the last occupied center's neighbour.
      float distanceCss=(sqrt(nearest)-.5)*.5;
      float alpha=1.-smoothstep(5.15,5.85,distanceCss);
      if(alpha<=0. || distanceCss<0.)discard;
      float white=smoothstep(1.15,1.85,distanceCss);
      gl_FragColor=vec4(vec3(white),alpha);
      #if defined(GL_EXT_frag_depth) || defined(gl_FragDepthEXT)
        gl_FragDepthEXT=depth;
      #endif
    }`;

  // Skinning is a convex combination of joint transforms. A box around each
  // joint's influenced vertices bounds the entire posed skin without CPU skinning.
  function jointBoxes(surfaces){
    const boxes=new Map(),p=new THREE.Vector3();
    for(const mesh of surfaces){
      const g=mesh.geometry,skin=mesh.skeleton;
      if(!skin){
        g.computeBoundingBox();boxes.set(mesh,g.boundingBox.clone());continue;
      }
      const {skinIndex,skinWeight,position}=g.attributes;
      const transforms=skin.boneInverses.map(m=>m.clone().multiply(mesh.bindMatrix));
      for(let i=0;i<position.count;i++)for(let j=0;j<4;j++){
        const at=4*i+j;
        if(!skinWeight.array[at])continue;
        const k=skinIndex.array[at],joint=skin.bones[k];
        if(!boxes.has(joint))boxes.set(joint,new THREE.Box3());
        boxes.get(joint).expandByPoint(p.fromBufferAttribute(position,i).applyMatrix4(transforms[k]));
      }
    }
    return boxes;
  }

  K.figureOutline=(rig,surfaces)=>{
    const bounds=jointBoxes(surfaces),projected=new THREE.Box3(),part=new THREE.Box3();
    const transform=new THREE.Matrix4(),vp=new THREE.Matrix4();
    const size=new THREE.Vector2(),usedSize=new THREE.Vector2(),textureSizePx=new THREE.Vector2(1,1);
    const makeTarget=depthBuffer=>new THREE.WebGLRenderTarget(1,1,{
      minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer,stencilBuffer:false});
    const mask=makeTarget(true),rows=makeTarget(false);
    const shape=new THREE.Scene(),scan=new THREE.Scene();
    // Borrow the current world and skeleton matrices from the main render.
    // The original parent pointers and the rig hierarchy remain intact.
    shape.autoUpdate=false;shape.children=surfaces.slice();
    shape.background=new THREE.Color(0xffffff);
    shape.overrideMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,
      skinning:true,morphTargets:true,side:THREE.DoubleSide,blending:THREE.NoBlending});
    const quad=new THREE.PlaneGeometry(2,2);
    const clipRect=new THREE.Vector4();
    const horizontalMat=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:horizontal,
      uniforms:{mask:{value:mask.texture},textureSizePx:{value:textureSizePx},clipRect:{value:new THREE.Vector4(-1,-1,2,2)}},
      depthTest:false,depthWrite:false,blending:THREE.NoBlending});
    const strip=new THREE.Mesh(quad,horizontalMat);strip.frustumCulled=false;scan.add(strip);
    const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:border,
      uniforms:{rows:{value:rows.texture},textureSizePx:{value:textureSizePx},usedSize:{value:usedSize},clipRect:{value:clipRect}},
      extensions:{fragDepth:true},transparent:true,depthWrite:true});
    const edge=new THREE.Mesh(quad,material);
    edge.name='InkPawSilhouette';edge.frustumCulled=false;edge.raycast=()=>{};
    edge.renderOrder=-1000;rig.add(edge);
    edge.onBeforeRender=(renderer,scene,camera)=>{
      renderer.getSize(size);
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      projected.makeEmpty();
      for(const [joint,box] of bounds){
        transform.multiplyMatrices(vp,joint.matrixWorld);
        projected.union(part.copy(box).applyMatrix4(transform));
      }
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
      const previous=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(mask);renderer.render(shape,camera);
        renderer.setRenderTarget(rows);renderer.render(scan,camera);
      }finally{renderer.setRenderTarget(previous);}
    };
    return ()=>{
      rig.remove(edge);
      mask.dispose();rows.dispose();shape.overrideMaterial.dispose();
      horizontalMat.dispose();material.dispose();quad.dispose();
    };
  };
})();
