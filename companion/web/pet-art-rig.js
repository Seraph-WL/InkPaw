// One transparent drawing follows the scene's head, with its painted eyes, ears and mouth animated in place.
'use strict';
(() => {
  const {clamp,smooth,V}=K, waiting=new Map();
  K.petArtPayload=(id,data,registration)=>{
    if(/^data:image\/(?:png|webp);base64,/.test(data))waiting.get(id)?.(data,registration);
  };
  function imageAt(src){
    return new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;
    });
  }
  function localImage(id) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      let delivered=false;
      const finish=()=>{clearTimeout(timeout);waiting.delete(id);script.remove();};
      const timeout=setTimeout(()=>{finish();reject(new Error('Pet artwork timed out'));},5000);
      waiting.set(id,(data,registration)=>{delivered=true;finish();imageAt(data).then(img=>{img.poseRegistration=registration;resolve(img);},reject);});
      script.onerror=()=>{finish();imageAt('pet-art/'+id+'.png').then(resolve,reject);};
      script.onload=()=>{if(!delivered){finish();reject(new Error('Empty pet artwork'));}};
      script.src='pet-art/'+id+'.texture.js';document.head.appendChild(script);
    });
  }
  const vertex=`
    varying vec2 imageUV;
    #ifdef REST_FACE
    uniform float tuck;
    uniform vec3 napMask;
    #endif
    void main(){
      imageUV=vec2(uv.x,1.0-uv.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      #ifdef REST_FACE
      float face=1.-smoothstep(napMask.x+.01,napMask.x+.10,imageUV.y);
      gl_Position.z-=gl_Position.w*.065*tuck*face;
      #endif
    }
  `;
  const paintEyes=`
    vec4 paint(vec2 p){return texture2D(art,vec2(p.x,1.0-p.y));}
    float luma(vec3 c){return dot(c,vec3(.25,.58,.17));}
    // Map the drawn pupil through the iris, holding the rim stationary. Unlike
    // shifting the whole patch, this keeps both eye corners and lids in place.
    float eyeAxis(float x,float extent,float shift){
      if(extent<.001 || abs(x)>=extent)return x;
      float u=x/extent;
      return extent*(u-shift)/(1.-shift*u);
    }
    vec4 eye(vec4 current,vec2 at,vec4 box,vec4 pose,vec3 tint,vec3 lidTone,float recolor){
      if(box.z<=.0001)return current;
      vec2 p=(at-box.xy)/box.zw;
      if(abs(p.x)>1.45||abs(p.y)>1.55)return current;
      float edge=sqrt(max(.0,1.-pow(clamp(abs(p.x)*.89,0.,1.),2.)));
      float region=1.-smoothstep(1.10,1.37,length(p*vec2(.94,.90)));
      float blink=clamp(pose.z,.0,1.);
      float inner=(box.x<mouth.x?1.:-1.)*p.x;
      float arch=(-.02-.30*(1.-min(1.,p.x*p.x)))*blink+.27*angry*inner*(1.-blink);
      float opening=max(.025,1.-blink);
      vec2 q=vec2(p.x,(p.y-arch)/opening);
      float irisInfluence=1.-smoothstep(.42,1.05,length(q));
      q.x=eyeAxis(q.x,sqrt(max(0.,1.-q.y*q.y)),pose.x);
      q.y=eyeAxis(q.y,sqrt(max(0.,1.-q.x*q.x)),pose.y);
      q.x/=1.+(pose.w-1.)*.38*irisInfluence;
      vec4 eyeColor=paint(box.xy+q*box.zw);
      float lum=luma(eyeColor.rgb),hi=max(max(eyeColor.r,eyeColor.g),eyeColor.b);
      float ink=smoothstep(.055,.26,hi)*(1.-smoothstep(.75,.97,lum));
      float irisMask=(1.-smoothstep(.72,1.02,length(q*vec2(1.04,.98))))*ink;
      vec3 iris=mix(vec3(lum),tint*(.32+.95*sqrt(lum)),.89);
      eyeColor.rgb=mix(eyeColor.rgb,iris,irisMask*recolor);
      if(shine<-.5 && lum>.79 && length(q)<.8)eyeColor.rgb=mix(eyeColor.rgb,vec3(lum*.4),.7);
      if(shine>.5){
        float glint=1.-smoothstep(.045,.11,length(q-vec2(-.24,-.36)));
        eyeColor.rgb=mix(eyeColor.rgb,vec3(.99,.99,.98),glint*.8);
      }
      float boundary=max(.25,edge);
      // Borrow nearby fur texture for the lid. A single repeated edge texel would
      // leave vertical columns and coloured iris slivers after a full blink.
      float spread=1.49+.26*boundary;
      vec4 brow=paint(vec2(at.x,box.y+box.w*(-spread+.27*p.y)));
      vec4 cheek=paint(vec2(at.x,box.y+box.w*(spread+.27*p.y)));
      vec4 nearby=mix(brow,cheek,smoothstep(-1.25,1.28,p.y));
      float similar=1.-smoothstep(.06,.30,distance(nearby.rgb,lidTone));
      vec4 lid=vec4(mix(lidTone,nearby.rgb,.22*similar),current.a);
      float inside=(1.-smoothstep(boundary-.05,boundary+.13,abs(q.y)))*(1.-smoothstep(.92,1.12,abs(p.x)));
      float moving=smoothstep(.0,.22,blink);
      float aperture=smoothstep(.025,.16,opening)*inside;
      vec4 surface=mix(eyeColor,mix(lid,eyeColor,aperture),moving);
      float arcWidth=1.-smoothstep(.84,1.14,abs(p.x));
      float line=(1.-smoothstep(.045,.134,abs(p.y-arch)))*arcWidth;
      vec3 darkInk=mix(lidTone*.43,vec3(.11,.074,.069),.48);
      vec3 crease=mix(vec3(.46,.35,.40),darkInk,smoothstep(.06,.30,luma(lidTone)));
      surface.rgb=mix(surface.rgb,crease,line*smoothstep(.42,.94,blink));
      surface.a=current.a;
      return mix(current,surface,region);
    }
`;
  const paintMouth=`
    vec3 paintMouth(vec3 color, vec2 lip, float jaw, float tongue){

      if(jaw>.01 && abs(lip.x)<1.45 && lip.y>-.25 && lip.y<2.3){
        float h=1.49*jaw,dy=(lip.y-.51*h)/(.61*h);
        float wid=(.84+.30*jaw)*(1.-.13*dy),r=length(vec2(lip.x/wid,dy));
        float inside=(1.-smoothstep(.89,1.05,r))*smoothstep(.016,.15,jaw);
        float tongueGlow=1.-smoothstep(.74,1.,length(vec2(lip.x/.71,(lip.y-1.00*h)/(.52*h))));
        vec3 throat=mix(vec3(.16,.078,.088),vec3(.33,.15,.16),smoothstep(-.60,.74,dy));
        vec3 tongueColor=mix(vec3(.77,.44,.47),vec3(.58,.29,.33),
          (1.-smoothstep(.02,.11,abs(lip.x+.024)))*(1.-smoothstep(.0,.40,abs(dy-.80))));
        vec3 oral=mix(throat,tongueColor,tongueGlow);
        float tooth=1.-smoothstep(.77,1.,abs((abs(lip.x)-.50)/max(.012,.09*(1.-smoothstep(-.60,.02,dy)))));
        oral=mix(oral,vec3(.90,.87,.78),tooth*smoothstep(-.76,-.55,dy)*(1.-smoothstep(-.24,.02,dy))*jaw);
        color=mix(color,oral,inside);
      }
      if(tongue>.03){
        float y=lip.y-.39*tongue;
        float lick=1.-smoothstep(.83,1.05,length(vec2(lip.x/.30,y/max(.035,.48*tongue))));
        color=mix(color,vec3(.83,.52,.55),lick*smoothstep(.03,.26,tongue));
      }
      return color;
    }
  `;
  const paintCheeks=`
    vec3 cheekInk(vec3 coat, vec2 uv, vec4 eyeBox, float side, float strength){
      if(eyeBox.z<.001 || strength<.01)return coat;
      vec2 spot=(uv-eyeBox.xy)/eyeBox.zw-vec2(.87*side,1.40);
      vec2 q=spot/vec2(1.17,.70);
      float coverage=1.-smoothstep(.63,1.,length(q));
      float ink=1.-smoothstep(.06,.17,abs(abs(q.x+.30*q.y)-.29));
      float mark=ink*(1.-smoothstep(.47,.73,length(q)));
      vec3 rose=mix(vec3(.99,.58,.62),vec3(.85,.39,.46),smoothstep(.18,.73,luma(coat)));
      return mix(coat,mix(rose,rose*.76,mark*.70),strength*coverage);
    }`;
  const fragment=`
    uniform sampler2D art,uncovered,partMap;
    uniform vec3 displacement,napMask;
    uniform float tuck;
    uniform bool layered;
    uniform vec4 eyeL,eyeR,poseL,poseR;
    uniform vec3 colorL,colorR,lidL,lidR,mouth;
    uniform vec2 eyePaint;
    uniform float jaw,tongue,angry,blush,shine,furry,changeFur,rightEdge;
    uniform vec3 furFrom,furTo;
    varying vec2 imageUV;
${paintEyes}
${paintMouth}
${paintCheeks}
    void main(){
      vec2 p=imageUV;if(p.x>rightEdge)discard;vec4 c=paint(p);
      if(layered){
        vec2 texUV=vec2(p.x,1.-p.y);
        vec3 mask=texture2D(partMap,texUV).rgb*displacement;
        float move=max(max(mask.r,mask.g),mask.b);
        if(move>.001){
          vec4 under=texture2D(uncovered,texUV);
          float alpha=mix(c.a,under.a,move);
          c=vec4(mix(c.rgb*c.a,under.rgb*under.a,move)/max(alpha,.00001),alpha);
        }
      }
      if(tuck>.0){
        float cheek=(p.x-mouth.x)/napMask.y;
        float jawline=napMask.x-.076*min(1.3,cheek*cheek);
        float changing=4.*tuck*(1.-tuck);
        float edge=mix(1.04,jawline,tuck)-.15*changing*min(1.,cheek*cheek);
        float feather=.008+.15*changing;
        c.a*=1.-smoothstep(edge-feather,edge+.004,p.y);
      }
      if(c.a<.038)discard;
      if(changeFur>.01){
        float y=luma(c.rgb),base=luma(furFrom);
        float keep=(1.-smoothstep(.11,.31,length(c.rgb-furFrom)))*changeFur;
        c.rgb=mix(c.rgb,clamp(furTo*(.52+.48*y/max(.04,base)),.0,1.),keep);
      }
      c=eye(c,p,eyeL,poseL,colorL,lidL,eyePaint.x);c=eye(c,p,eyeR,poseR,colorR,lidR,eyePaint.y);
      c.rgb=paintMouth(c.rgb,(p-mouth.xy)/max(.004,mouth.z),jaw,tongue);
      if(blush>.02){
        c.rgb=cheekInk(c.rgb,p,eyeL,-1.,blush);
        c.rgb=cheekInk(c.rgb,p,eyeR,1.,blush);
      }
      c.rgb*=1.+furry*.052*(.65-p.x-.35*p.y);
      gl_FragColor=c;
    }
  `;
  function valid(point,n){return Array.isArray(point)&&point.length>=n&&point.slice(0,n).every(x=>Number.isFinite(x)&&x>=0&&x<=1);}
  function segmentWeight(x,y,base,tip,width) {
    const dx=tip[0]-base[0],dy=tip[1]-base[1],length=dx*dx+dy*dy;
    if(length<.0001)return 0;
    const along=((x-base[0])*dx+(y-base[1])*dy)/length;
    const side=Math.abs((x-base[0])*dy-(y-base[1])*dx)/Math.sqrt(length);
    return smooth(-.14,.90,along)*(1-smooth(width*.65,width,side));
  }
  // Follow each ear's own inner edge down to the skull. The broad ears of
  // a Devon and the short curled ears of Inkpaw do not share a hinge width.
  function bindEar(ear,centerX,alpha){
    const [tx,ty,bx,by]=ear,span=Math.abs(centerX-tx),inward=Math.sign(centerX-tx);
    let join=.43*span,deepest=-1;
    for(let d=.23*span;d<.76*span;d+=1/151){
      const column=clamp(Math.round((tx+inward*d)*151),0,151);
      let top=0;
      while(top<Math.ceil(by*151) && alpha[top*152+column]<112)top++;
      if(top>deepest){deepest=top;join=d;}
    }
    // The inner third is shared forehead, even on coats whose outline is
    // flat enough for a white highlight to resemble a second ear saddle.
    join=Math.min(join,span*.60);
    const base=[bx,by],tip=[tx,ty],band=Math.max(.045,span*.35);
    return (x,y)=>segmentWeight(x,y,base,tip,Math.max(.07,span*.83))*
      (1-smooth(join-band,join,(x-tx)*inward));
  }
  function validLimb(limb){
    return limb&&valid(limb.base,2)&&valid(limb.tip,2)&&Array.isArray(limb.outline)&&limb.outline.length>=3&&limb.outline.every(p=>valid(p,2));
  }
  function sampleImage(image){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=200;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,200,200);
    const pixels=ctx.getImageData(0,0,200,200).data;
    canvas.width=canvas.height=1;
    return pixels;
  }
  function surroundingFur(pixels,eye) {
    const [cx,cy,rx,ry]=eye,histogram=new Map();
    for(let y=-16;y<=12;y++)for(let x=-19;x<=19;x++){
      const u=x/10,v=y/10;
      if(u*u+v*v<1.40 || u*u+v*v>3.60)continue;
      const at=4*(clamp(Math.round((cy+ry*v)*199),0,199)*200+clamp(Math.round((cx+rx*u)*199),0,199));
      if(pixels[at+3]<192)continue;
      const r=pixels[at],g=pixels[at+1],b=pixels[at+2],key=(r>>4)*256+(g>>4)*16+(b>>4);
      const bucket=histogram.get(key)||[0,0,0,0];bucket[0]++;bucket[1]+=r;bucket[2]+=g;bucket[3]+=b;
      histogram.set(key,bucket);
    }
    const bucket=[...histogram.values()].sort((a,b)=>b[0]-a[0])[0]||[1,80,72,65];
    return new THREE.Color(bucket[1]/(255*bucket[0]),bucket[2]/(255*bucket[0]),bucket[3]/(255*bucket[0]));
  }
  function cutLayers(image,limbs,chest,anatomy) {
    if(!limbs.length)return {image,parts:[]};
    if(anatomy&&limbs[2]){
      const plume=limbs[2],rim=plume.outline,first=rim[0],last=rim[rim.length-1];
      // Include the wisps above the original straight top edge in both the
      // lifted tail and the corresponding cut-out on the stationary body.
      const top=Math.max(0,first[1]-.032);
      limbs=[limbs[0],limbs[1],{...plume,outline:[...rim,[last[0],top],[first[0],top]]}];
    }
    const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
    const w=image.width,h=image.height,body=canvas(w,h),base=body.getContext('2d');base.drawImage(image,0,0);
    // Sample the fur BETWEEN the two front legs. Haunches and striped sleeves
    // are different surfaces and shouldn't be smeared across the uncovered belly.
    let bellyFur;
    if(anatomy){
      const mid=(limbs[0].tip[0]+limbs[1].tip[0])*.5,sy=(limbs[0].base[1]+.075)*h;
      const sample=base.getImageData(Math.round(mid*w)-3,Math.round(sy)-3,7,7).data;
      const rgb=[0,1,2].map(k=>Array.from({length:49},(_,i)=>sample[4*i+k]).sort((a,b)=>a-b)[24]);
      bellyFur='rgb('+rgb.join(',')+')';
    }
    const channel=anatomy?canvas(320,320):null;
    const zones=channel?.getContext('2d');
    if(zones){zones.fillStyle='#000';zones.fillRect(0,0,320,320);zones.scale(320/w,320/h);}
    const parts=limbs.map((limb,index)=>{
      const xy=limb.outline.map(([x,y])=>{
        if(chest&&!anatomy&&index<2){
          const toe=smooth(.85,.95,y),edge=Math.sign(x-limb.tip[0]);
          return [(x+edge*.006*toe)*w,(y+.014*toe)*h];
        }
        return [x*w,y*h];
      }),pad=Math.ceil(Math.max(w,h)*.037);
      const rootX=anatomy&&index===2?limb.base[0]*w:Infinity;
      const x=Math.max(0,Math.floor(Math.min(rootX,...xy.map(p=>p[0])))-pad),y=Math.max(0,Math.floor(Math.min(...xy.map(p=>p[1])))-pad);
      const right=Math.min(w,Math.ceil(Math.max(...xy.map(p=>p[0])))+pad),bottom=Math.min(h,Math.ceil(Math.max(...xy.map(p=>p[1])))+pad);
      const cut=canvas(right-x,bottom-y),mask=canvas(cut.width,cut.height),g=mask.getContext('2d'),draw=cut.getContext('2d');
      g.beginPath();xy.forEach(([px,py],i)=>i?g.lineTo(px-x,py-y):g.moveTo(px-x,py-y));g.closePath();
      g.fill();g.lineJoin='round';g.lineWidth=anatomy?1.5:chest&&index<2?Math.max(1.3,pad*.15):pad*.94;g.stroke();
      if(zones){
        zones.globalCompositeOperation='lighter';zones.beginPath();
        xy.forEach(([px,py],i)=>i?zones.lineTo(px,py):zones.moveTo(px,py));zones.closePath();
        zones.fillStyle=zones.strokeStyle=['#f00','#0f0','#00f'][index];
        zones.lineJoin='round';zones.lineWidth=w*.009;zones.fill();zones.stroke();
      }
      draw.drawImage(image,-x,-y);draw.globalCompositeOperation='destination-in';draw.drawImage(mask,0,0);
      base.globalCompositeOperation='destination-out';base.drawImage(mask,x,y);
      if(anatomy&&index<2){
        // The lifting arm uncovers the belly. Borrow a band of THIS coat beneath
        // its ruff, preserving left/right markings and taper it above the toes.
        const legs=limbs.slice(0,2),left=legs[0].base[0],right=legs[1].base[0];
        const shoulder=limb.base[1],floor=(legs[0].tip[1]+legs[1].tip[1])*.5;
        const belly=canvas(w,h),g=belly.getContext('2d');
        g.scale(w,h);g.beginPath();g.moveTo(left-.09,shoulder-.06);
        g.lineTo(right+.09,shoulder-.06);g.lineTo(right+.075,floor-.18);
        g.bezierCurveTo(right+.06,floor-.10,left-.06,floor-.10,left-.075,floor-.18);
        g.closePath();g.clip();g.resetTransform();
        g.fillStyle=bellyFur;g.fillRect(0,0,w,h);
        g.globalCompositeOperation='destination-in';g.drawImage(mask,x,y);
        base.globalCompositeOperation='destination-over';base.drawImage(belly,0,0);
        // Keep the ruff in front of the elbow and feather the transition into the exposed belly.
        g.globalCompositeOperation='source-over';g.clearRect(0,0,w,h);g.drawImage(image,0,0);
        g.globalCompositeOperation='destination-in';g.drawImage(mask,x,y);
        const joint=g.createLinearGradient(0,(shoulder-.025)*h,0,(shoulder+.16)*h);
        joint.addColorStop(0,'#000');joint.addColorStop(1,'transparent');
        g.fillStyle=joint;g.fillRect(0,0,w,h);
        base.globalCompositeOperation='source-over';base.drawImage(belly,0,0);belly.width=belly.height=1;
      }
      if(chest&&!anatomy&&index<2){
        // Reconstruct only the torso behind the overlapping white foreleg. Its lifted paw
        // leaves the desk transparent below the belly and reveals opaque chest fur above it.
        const back=canvas(w,h),g=back.getContext('2d');
        g.scale(w,h);g.beginPath();g.moveTo(.225,.54);
        g.bezierCurveTo(.215,.67,.205,.76,.226,.81);
        g.bezierCurveTo(.272,.83,.358,.864,.446,.854);
        g.bezierCurveTo(.53,.861,.625,.854,.695,.82);
        g.bezierCurveTo(.72,.77,.695,.63,.65,.54);g.closePath();
        const pixel=base.getImageData(Math.round(w*.455),Math.round(h*.54),1,1).data;
        g.fillStyle='rgb('+pixel[0]+','+pixel[1]+','+pixel[2]+')';g.fill();
        g.resetTransform();g.globalCompositeOperation='destination-in';g.drawImage(mask,x,y);
        base.globalCompositeOperation='destination-over';base.drawImage(back,0,0);
        back.width=back.height=1;
        // Retain the original uninterrupted surface inside the chest, under the shoulder.
        base.save();base.globalCompositeOperation='source-over';base.beginPath();base.rect(0,0,w,(limb.base[1]+.056)*h);base.clip();
        base.drawImage(image,0,0);base.restore();
      }
      if(chest&&!anatomy&&index===2){
        // The painted hind foot overlaps the tail root. Keep its white toes on
        // the body and continue the dark tail underneath that overlap.
        draw.save();draw.scale(cut.width,cut.height);
        draw.globalCompositeOperation='destination-in';draw.fillStyle='#000';draw.beginPath();
        draw.moveTo(.51,0);draw.lineTo(1,0);draw.lineTo(1,1);draw.lineTo(.26,1);
        draw.lineTo(.18,.80);draw.bezierCurveTo(.27,.72,.50,.62,.56,.54);
        draw.bezierCurveTo(.655,.44,.645,.35,.554,.311);
        draw.bezierCurveTo(.425,.282,.435,.17,.478,.128);draw.closePath();draw.fill();
        draw.globalCompositeOperation='source-atop';draw.fillStyle='#191419';draw.beginPath();
        draw.moveTo(0,.68);draw.lineTo(.30,.69);draw.lineTo(.385,.99);draw.lineTo(0,1);draw.fill();
        draw.restore();
        base.save();base.globalCompositeOperation='source-over';base.scale(w,h);base.beginPath();
        base.moveTo(.52,.5);base.bezierCurveTo(.67,.48,.764,.62,.781,.731);
        base.bezierCurveTo(.800,.81,.768,.83,.737,.857);
        base.bezierCurveTo(.774,.918,.720,.949,.655,.951);
        base.lineTo(.56,.95);base.lineTo(.52,.5);base.clip();base.drawImage(image,0,0,1,1);base.restore();
        base.save();base.scale(w,h);base.globalCompositeOperation='source-over';
        const haunch=new Path2D();
        haunch.moveTo(.784,.603);haunch.bezierCurveTo(.817,.666,.836,.726,.817,.783);
        haunch.bezierCurveTo(.806,.819,.775,.842,.737,.858);
        haunch.lineTo(.695,.837);haunch.lineTo(.737,.625);haunch.closePath();
        const swatch=base.getImageData(Math.round(w*.736),Math.round(h*.72),1,1).data;
        base.fillStyle='rgb('+[...swatch].slice(0,3).join(',')+')';base.fill(haunch);base.restore();
      }
      if(anatomy&&index===2){
        // The pivot is inside the haunch. Continue the tail under it so a sideways
        // sweep cannot expose the cut edge or leave the tip floating over the desk.
        const [bx,by]=limb.base, end=limb.join;
        if(end){
          const rgba=draw.getImageData(Math.round(end[0]*w-x),Math.round(end[1]*h-y),1,1).data;
          draw.globalCompositeOperation='destination-over';draw.lineCap='round';
          draw.strokeStyle='rgb('+rgba[0]+','+rgba[1]+','+rgba[2]+')';draw.lineWidth=w*.067;
          draw.beginPath();draw.moveTo(bx*w-x,by*h-y);draw.lineTo(end[0]*w-x,end[1]*h-y);draw.stroke();
        }
      }
      if(anatomy&&index===2){
        // A high tail can share its crop with detached tufts from the chest.
        // Put those pixels back on the cat before the tail starts moving away.
        const tw=cut.width,th=cut.height,rgba=draw.getImageData(0,0,tw,th).data;
        for(let row=clamp(Math.floor(limb.tip[1]*h-y),1,th-1);row>0;row--){
          let col=0;while(col<tw && rgba[(row*tw+col)*4+3]<12)col++;
          if(col!==tw)continue;
          base.save();base.globalCompositeOperation='source-over';
          base.drawImage(cut,0,0,tw,row,x,y,tw,row);base.restore();
          draw.clearRect(0,0,tw,row+1);break;
        }
      }
      if(chest&&index===2){
        // UVs beyond the crop sample its border during a sweep. Keep that
        // border transparent so a stray edge pixel cannot become a long line.
        draw.clearRect(0,0,cut.width,2);draw.clearRect(0,cut.height-2,cut.width,2);
        draw.clearRect(0,0,2,cut.height);draw.clearRect(cut.width-2,0,2,cut.height);
      }
      mask.width=mask.height=1;
      return {image:cut,box:[x/w,y/h,right/w,bottom/h],base:limb.base,tip:limb.tip};
    });
    if(anatomy){
      // Restore the uninterrupted upper chest across both cut boundaries. Fading
      // the source across the complete shoulder also keeps long ruffs continuous.
      const shoulder=limbs[0].base[1],upper=canvas(w,Math.ceil(h*(shoulder+.19)));
      const g=upper.getContext('2d');g.drawImage(image,0,0);
      const fade=g.createLinearGradient(0,h*(shoulder+.012),0,upper.height);
      fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');
      g.globalCompositeOperation='destination-in';g.fillStyle=fade;g.fillRect(0,0,w,upper.height);
      // A high plume can rise beside the chest. Keep it on its own moving layer.
      const plume=limbs[2];
      if(plume){
        g.globalCompositeOperation='destination-out';g.fillStyle=g.strokeStyle='#000';g.lineWidth=w*.01;g.lineJoin='round';
        g.beginPath();plume.outline.forEach(([x,y],i)=>i?g.lineTo(x*w,y*h):g.moveTo(x*w,y*h));g.closePath();g.fill();g.stroke();
      }
      base.globalCompositeOperation='source-over';base.drawImage(upper,0,0);upper.width=upper.height=1;
    }
    if(chest){
      // Forepaws overlap the belly in the drawing. Give the seated cat a
      // continuous underside between the rear feet, including when BOTH paws lift.
      const left=limbs[0].tip,right=limbs[1].tip,mid=(left[0]+right[0])*.5;
      const floor=(left[1]+right[1])*.5,half=(right[0]-left[0])*.5;
      const flank=half+.105,bottom=floor-(anatomy?.014:.036),shoulder=(limbs[0].base[1]+limbs[1].base[1])*.5;
      const underside=new Path2D();
      underside.moveTo((mid-flank)*w,(bottom-.020)*h);
      underside.bezierCurveTo((mid-half*.80)*w,(bottom+.027)*h,(mid+half*.80)*w,(bottom+.027)*h,(mid+flank)*w,(bottom-.020)*h);
      // Remove the seam left by the front toes, but preserve the two rear toes.
      base.save();base.beginPath();base.rect((left[0]-.021)*w,(floor-.14)*h,(right[0]-left[0]+.042)*w,h*.20);base.clip();
      base.globalCompositeOperation='destination-out';base.fillStyle='#000';base.fillRect(0,(floor-.14)*h,w,h);base.restore();
      const belly=new Path2D(underside);
      belly.lineTo((mid+flank+.014)*w,(shoulder-.012)*h);belly.lineTo((mid-flank-.014)*w,(shoulder-.012)*h);belly.closePath();
      // All pigments come from this animal, just above its foreleg sockets.
      // A median rejects an isolated outline or strand in a sampled tuft.
      const bandY=Math.round((shoulder-.055)*h),strip=base.getImageData(0,bandY,w,1).data;
      const coatAt=u=>{
        const channels=[[],[],[]],cx=clamp(Math.round(w*u),5,w-6);
        for(let j=cx-5;j<=cx+5;j++)for(let c=0;c<3;c++)channels[c].push(strip[j*4+c]);
        return channels.map(c=>c.sort((a,b)=>a-b)[5]);
      };
      const grad=base.createLinearGradient((mid-flank)*w,0,(mid+flank)*w,0);
      for(const t of [0,.24,.5,.76,1]){
        const rgb=coatAt(mid+(2*t-1)*half*.86);grad.addColorStop(t,'rgb('+rgb.join(',')+')');
      }
      base.save();base.globalCompositeOperation='destination-over';base.fillStyle=bellyFur||grad;base.fill(belly);
      const rim=coatAt(mid).map(v=>Math.round(v*.59+16));
      base.strokeStyle='rgb('+rim.join(',')+')';base.lineWidth=w*.006;base.lineCap='round';base.stroke(underside);base.restore();
      if(!anatomy){
        // The far edge of Inkpaw's right hind paw touches the tail in
        // the front drawing. Reveal it with the intact left sole so a
        // bit of tail or front toe cannot dangle when the wrist lifts.
        const feet=canvas(w,Math.ceil(h*.13)),g=feet.getContext('2d');
        const top=Math.floor(.85*h),center=.218*w;
        g.translate(2*center,0);g.scale(-1,1);
        g.drawImage(body,Math.floor(w*.103),top,Math.ceil(.115*w),feet.height,
          Math.floor(w*.103),0,Math.ceil(.115*w),feet.height);
        base.save();base.globalCompositeOperation='destination-over';base.drawImage(feet,0,top);base.restore();
        g.resetTransform();g.clearRect(0,0,w,feet.height);
        g.translate(w*.873,0);g.scale(-1,1);g.drawImage(body,0,-top);
        const soleTop=Math.floor(.853*h),soleX=Math.floor(.536*w),soleWidth=Math.ceil(.119*w);
        base.save();base.globalCompositeOperation='source-over';
        base.clearRect(soleX,soleTop,soleWidth,feet.height);
        base.drawImage(feet,soleX,soleTop-top,soleWidth,feet.height-(soleTop-top),
          soleX,soleTop,soleWidth,feet.height-(soleTop-top));base.restore();
        feet.width=feet.height=1;
      }
      // The belly repair reaches below both wrists. Give each half to its
      // own foot, so lifting one cannot erase the seated toes on the other.
      if(zones){
        zones.globalCompositeOperation='lighter';
        zones.fillStyle='#f00';
        zones.fillRect((left[0]-.021)*w,(floor-.14)*h,(mid-left[0]+.021)*w,h*.20);
        zones.fillStyle='#0f0';
        zones.fillRect(mid*w,(floor-.14)*h,(right[0]-mid+.021)*w,h*.20);
      }
    }
    return {image:body,channel,parts};
  }
  // Originally the curled tail and the flank shared an outside sticker edge.
  // Give exposed fur its own outline behind BOTH moving surfaces. Contact then
  // occludes the stroke naturally, without a white seam across the tail root.
  function stickerEdge(mesh,image,rect,radius,flank){
    const [x,y,w,h]=rect;
    const tile=document.createElement('canvas');tile.width=w;tile.height=h;
    const ctx=tile.getContext('2d');ctx.drawImage(image,-x,-y);
    const rgba=ctx.getImageData(0,0,w,h).data,dist=new Float32Array(w*h);
    const near=(a,b)=>Math.min(a,b+Math.SQRT2);
    dist.fill(radius+2);
    // Use the inner face of the plume and the outside face of the haunch.
    // Ignore isolated antialiasing flecks and existing pale sticker borders.
    for(let row=1;row<h-1;row++){
      const start=row*w;let first=w,last=-1,run=0;
      for(let col=0;col<=w;col++){
        if(col<w && rgba[4*(start+col)+3]>180){run++;continue;}
        if(run>radius){first=Math.min(first,col-run);last=col-1;}
        run=0;
      }
      const lo=flank?Math.max(1,Math.floor(last-radius*3)):Math.max(1,first);
      const hi=flank?last:Math.round((first+last)*.5);
      for(let col=lo;col<=hi&&col<w-1;col++){
        const i=start+col,k=4*i;
        if(rgba[k+3]<210 || Math.min(rgba[k],rgba[k+1],rgba[k+2])>223)continue;
        if(rgba[k-4+3]<180 || rgba[k+4+3]<180 || rgba[k-4*w+3]<180 || rgba[k+4*w+3]<180)continue;
        dist[i]=0;
      }
    }
    // Distance from solid fur gives a continuous round stroke at a subpixel
    // edge, even on a diagonal or when the curled tail starts to straighten.
    for(let row=1;row<h-1;row++)for(let col=1;col<w-1;col++){
      const i=row*w+col;
      dist[i]=near(Math.min(dist[i],dist[i-1]+1,dist[i-w]+1),Math.min(dist[i-w-1],dist[i-w+1]));
    }
    const ink=ctx.createImageData(w,h);
    for(let row=h-2;row>0;row--)for(let col=w-2;col>0;col--){
      const i=row*w+col,k=i*4;
      dist[i]=near(Math.min(dist[i],dist[i+1]+1,dist[i+w]+1),Math.min(dist[i+w-1],dist[i+w+1]));
      const margin=Math.min(col,row,w-1-col,h-1-row);
      ink.data[k]=255;ink.data[k+1]=250;ink.data[k+2]=246;
      ink.data[k+3]=255*clamp(Math.min(radius+.5-dist[i],margin/radius-1),0,1);
    }
    ctx.putImageData(ink,0,0);
    const texture=new THREE.CanvasTexture(tile);
    texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
    texture.repeat.set(image.width/w,image.height/h);
    texture.offset.set(-x/w,-(image.height-y-h)/h);
    const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false,depthTest:false});
    const edge=new THREE.Mesh(mesh.geometry,material);
    edge.name=flank?'flankOutline':'tailOutline';edge.renderOrder=3;mesh.add(edge);
    return edge;
  }
  function visibleAt(mesh,u,v){
    const mask=mesh.material.uniforms;
    if(!mask?.tuck||mask.tuck.value<=0)return true;
    const cheek=(u-mask.mouth.value.x)/mask.napMask.value.y;
    const jaw=mask.napMask.value.x-.076*Math.min(1.3,cheek*cheek);
    const tuck=mask.tuck.value,changing=4*tuck*(1-tuck);
    const edge=1.04+(jaw-1.04)*tuck-.15*changing*Math.min(1,cheek*cheek);
    return v<=edge+.004;
  }
  function registerHit(mesh,alpha) {
    const triangle=mesh.raycast.bind(mesh),hits=[];
    mesh.raycast=(ray,list)=>{
      if(!mesh.visible)return;
      hits.length=0;triangle(ray,hits);
      for(const hit of hits){const x=clamp(Math.floor(hit.uv.x*152),0,151),y=clamp(Math.floor((1-hit.uv.y)*152),0,151);
        if(!visibleAt(mesh,hit.uv.x,1-hit.uv.y))continue;
        if((mesh.userData.hitAlpha||alpha)[y*152+x]>36)list.push(hit);}
    };
    const ink=[],uv=mesh.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
      const x=clamp(Math.round(uv.getX(i)*151),0,151),y=clamp(Math.round((1-uv.getY(i))*151),0,151);
      if(alpha[y*152+x]>28)ink.push(i);
    }
    return ink;
  }
  function alphaAt152(pixels){
    const a=new Uint8Array(152*152);
    for(let y=0;y<152;y++)for(let x=0;x<152;x++)a[y*152+x]=pixels[4*(Math.round(y*199/151)*200+Math.round(x*199/151))+3];
    return a;
  }
  function articulated(layer,project,surface,foreleg) {
    const geometry=new THREE.PlaneGeometry(1,1,foreleg?18:12,foreleg?28:14),pos=geometry.attributes.position,uv=geometry.attributes.uv;
    const [l,t,r,b]=layer.box,base=project(...layer.base),tip=project(...layer.tip);
    for(let i=0;i<pos.count;i++){
      const x=l+uv.getX(i)*(r-l),y=t+(1-uv.getY(i))*(b-t),p=project(x,y);
      pos.setXYZ(i,p[0]-base[0],p[1]-base[1],surface(x,y));
    }
    const tex=new THREE.CanvasTexture(layer.image);
    const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.04,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(geometry,mat);mesh.renderOrder=10;mesh.position.set(base[0],base[1],.001);
    geometry.computeBoundingSphere();geometry.boundingSphere.radius+=1.4;
    const bx=tip[0]-base[0],by=tip[1]-base[1],length=Math.max(.001,Math.hypot(bx,by));
    const rest=pos.array.slice(),follow=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++)follow[i]=smooth(.04,.68,(pos.getX(i)*bx+pos.getY(i)*by)/(length*length));
    mesh.userData.tip=V(bx,by,surface(...layer.tip));
    const ink=registerHit(mesh,alphaAt152(sampleImage(layer.image)));
    return {mesh,pos,ink,tex,rest,follow,extension:-10,angle:Math.atan2(tip[1]-base[1],tip[0]-base[0]),x:tip[0]-base[0],y:tip[1]-base[1],length:Math.hypot(tip[0]-base[0],tip[1]-base[1])};
  }
  // Each station binds directly to the original painted curl. The two end
  // patches extend past the contact landmarks so their rounded fur stays intact.
  function bindTail(part){
    const original=part.mesh.geometry;
    original.computeBoundingBox();
    const box=original.boundingBox,sheet=part.tex.image,w=sheet.width,h=sheet.height;
    const pixels=sheet.getContext('2d').getImageData(0,0,w,h).data;
    const width=box.max.x-box.min.x,height=box.max.y-box.min.y;
    const at=(x,y)=>pixels[4*(clamp(Math.round((box.max.y-y)/height*(h-1)),0,h-1)*w+
      clamp(Math.round((x-box.min.x)/width*(w-1)),0,w-1))+3];
    const x=part.x,y=part.y,midY=y*.52;
    let left=box.max.x,right=left;
    for(let i=w-1;i>=0;i--){
      const px=box.min.x+i*width/(w-1);
      if(at(px,midY)>90){if(left===box.max.x)right=px;left=px;}
      else if(right-left>width*.035)break;
    }
    // Bind across the curl on rays from its hollow side. Neighbouring strips
    // then sample disjoint regions of fur, even at the tight inside of the bend.
    const poleX=box.min.x+width*.32,poleY=y*.5;
    const start=Math.atan2(-poleY,-poleX),end=Math.atan2(y-poleY,x-poleX);
    const r0=Math.hypot(poleX,poleY),r1=Math.hypot(x-poleX,y-poleY);
    const mid=(left+right)/2-poleX,gain=mid-(r0+r1)*.5;
    const path=[],dist=[0];
    for(let i=0;i<=96;i++){
      const u=i/96,angle=start+(end-start)*u,r=r0*(1-u)+r1*u+4*u*(1-u)*gain;
      path.push(V(poleX+r*Math.cos(angle),poleY+r*Math.sin(angle),0));
      if(i)dist.push(dist[i-1]+path[i].distanceTo(path[i-1]));
    }
    const length=dist[96],rest=[];
    for(let j=0,i=1;j<=34;j++){
      const target=length*j/34;
      while(i<96&&dist[i]<target)i++;
      rest.push(path[i-1].clone().lerp(path[i],(target-dist[i-1])/(dist[i]-dist[i-1])));
    }
    const extra=9,rows=rest.length+extra*2;
    const geometry=new THREE.PlaneGeometry(1,1,4,rows-1),pos=geometry.attributes.position,uv=geometry.attributes.uv;
    const sections=[],radius=Math.min(length*.27,Math.min(r0,r1,mid)*.98),ink=[];
    for(let j=0;j<rows;j++){
      const i=clamp(j-extra,0,rest.length-1),base=rest[i],prev=rest[Math.max(i-1,0)],next=rest[Math.min(i+1,rest.length-1)];
      const dir=V(next.x-prev.x,next.y-prev.y,0).normalize(),inward=V(poleX-base.x,poleY-base.y,0).normalize();
      const roll=Math.atan2(-dir.y*inward.y-dir.x*inward.x,-dir.y*inward.x+dir.x*inward.y);
      const offset=(j-extra-i)*length/(rest.length-1);
      sections.push({i,offset,roll});
      for(let col=0;col<5;col++){
        const side=(col/2-1)*radius,px=base.x+inward.y*offset+inward.x*side,py=base.y-inward.x*offset+inward.y*side;
        pos.setXYZ(j*5+col,px,py,part.mesh.userData.tip.z);
        uv.setXY(j*5+col,(px-box.min.x)/width,(py-box.min.y)/height);
        if(at(px,py)>28)ink.push(j*5+col);
      }
    }
    geometry.computeBoundingSphere();geometry.boundingSphere.radius+=2;
    part.mesh.geometry=geometry;part.pos=pos;part.ink=ink;original.dispose();
    return {rest,length,radius,sections,posed:rest.map(p=>p.clone()),joints:rest.map(p=>p.clone()),impact:V(),active:false};
  }

  function poseTail(part,tx,ty,weight,scale,swing,sway,key,restCurl=0){
    const rig=part.spine;
    if(rig.tx===tx&&rig.ty===ty&&rig.weight===weight&&rig.scale===scale&&rig.swing===swing&&rig.sway===sway&&rig.key===key&&rig.curl===restCurl)return;
    rig.tx=tx;rig.ty=ty;rig.weight=weight;rig.scale=scale;rig.swing=swing;rig.sway=sway;rig.key=key;rig.curl=restCurl;
    const points=rig.posed,rest=rig.rest,last=points.length-1,posed=rig.joints;
    if(weight===0){
      for(let i=0;i<=last;i++){
        const r=rest[i],angle=sway*(.24+.76*i/last),co=Math.cos(angle)*scale,si=Math.sin(angle)*scale;
        posed[i].set(r.x*co-r.y*si,r.x*si+r.y*co,0);
      }
    }else{
      const span=Math.max(.00001,Math.hypot(tx,ty)),dx=tx/span,dy=ty/span;
      const length=rig.length*scale,bow=Math.sqrt(Math.max(0,length*length-span*span))*.56;
      let arc=0;
      for(let i=0;i<=last;i++){
        const u=i/last,v=1-u,p=points[i];
        if(key){
          // The tail sweeps out beside the hip, then turns its soft end onto Space.
          p.set(3*v*v*u*length*.42+3*v*u*u*(tx+length*.29)+u*u*u*tx,
            3*v*v*u*length*.055+3*v*u*u*(ty+length*.17)+u*u*u*ty,0);
        }else{
          const arch=4*u*v*bow;
          p.set(tx*u-dy*arch,ty*u+dx*arch,0);
        }
        if(i)arc+=Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y);
        p.z=arc;
      }
      let prevX=0,prevY=0,prevHighX=0,prevHighY=0,tipX=0,tipY=0;
      for(let i=0,k=1;i<=last;i++){
        const u=i/last,at=arc*u;
        while(k<last&&points[k].z<at)k++;
        const a=points[k-1],b=points[k],f=clamp((at-a.z)/Math.max(.00001,b.z-a.z),0,1),r=rest[i];
        const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
        if(swing>0&&i>0){
          const hx=(part.x+length*.13)*u+length*.76*u*(1-u);
          const hy=(part.y+length*.22)*u*(.08+.92*u);
          const lx=x-prevX,ly=y-prevY,rx=hx-prevHighX,ry=hy-prevHighY;
          const angle=Math.atan2(ly,lx)+swing*Math.atan2(lx*ry-ly*rx,lx*rx+ly*ry);
          const step=Math.hypot(lx,ly)*(1-swing)+Math.hypot(rx,ry)*swing;
          tipX+=Math.cos(angle)*step;tipY+=Math.sin(angle)*step;
          prevHighX=hx;prevHighY=hy;
        }else{tipX=x;tipY=y;}
        prevX=x;prevY=y;
        const angle=sway*(.24+.76*u),co=Math.cos(angle),si=Math.sin(angle);
        posed[i].set((r.x*co-r.y*si)*scale*(1-weight)+tipX*weight,
          (r.x*si+r.y*co)*scale*(1-weight)+tipY*weight,0);
      }
    }
    if(restCurl){
      // Carry the original fur and its taper around the outside of the tarsus.
      const length=rig.length,dx=rig.restTipX,dy=rig.restTipY;
      for(let i=0;i<=last;i++){
        const u=i/last,v=1-u;
        const x=3*v*v*u*length*.46+3*v*u*u*(dx+length*.44)+u*u*u*dx;
        const y=-3*v*v*u*length*.16+3*v*u*u*(dy-length*.19)+u*u*u*dy;
        posed[i].x+=(x-posed[i].x)*restCurl;
        posed[i].y+=(y-posed[i].y)*restCurl;
      }
    }
    for(let j=0;j<rig.sections.length;j++){
      const {i,offset,roll}=rig.sections[j],p=posed[i],a=posed[Math.max(0,i-1)],b=posed[Math.min(last,i+1)];
      const norm=Math.max(.00001,Math.hypot(b.x-a.x,b.y-a.y)),vx=(b.x-a.x)/norm,vy=(b.y-a.y)/norm;
      const angle=roll*(1-weight),co=Math.cos(angle),si=Math.sin(angle);
      const nx=-vy*co-vx*si,ny=-vy*si+vx*co;
      for(let col=0;col<5;col++){
        const side=(col/2-1)*rig.radius;
        part.pos.setXY(j*5+col,p.x+ny*offset+nx*side,p.y-nx*offset+ny*side);
      }
    }
    part.mesh.userData.tip.x=posed[last].x;part.mesh.userData.tip.y=posed[last].y;
    part.pos.needsUpdate=true;
  }

  // Bind a point in the drawing to the triangle underneath it. Its three vertices
  // already move with the painted forehead during head turns, ear flicks and tilts.
  function surfacePin(mesh, u, v, local=false) {
    const {widthSegments:cols,heightSegments:rows} = mesh.geometry.parameters;
    const x=clamp(u,0,1)*cols, y=clamp(v,0,1)*rows;
    const col=Math.min(cols-1,Math.floor(x)), row=Math.min(rows-1,Math.floor(y));
    const fx=x-col, fy=y-row, a=row*(cols+1)+col, b=a+cols+1, d=a+1;
    const upper=fx+fy<=1;
    const vertex=upper?a:b+1, w=upper?1-fx-fy:fx+fy-1;
    const wb=upper?fy:1-fx, wd=upper?fx:1-fy;
    const pos=mesh.geometry.attributes.position;
    return out=>{out.set(
      w*pos.getX(vertex)+wb*pos.getX(b)+wd*pos.getX(d),
      w*pos.getY(vertex)+wb*pos.getY(b)+wd*pos.getY(d),
      w*pos.getZ(vertex)+wb*pos.getZ(b)+wd*pos.getZ(d)
    );return local?out:out.applyMatrix4(mesh.matrixWorld);};
  }
  // Lift the fine pale strokes off the muzzle before rigging them. Sample along
  // the fur on both sides of a narrow stroke; broad bicolour markings survive.
  function muzzleBase(image,eyes,mouth){
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const g=canvas.getContext('2d',{willReadFrequently:true}),w=canvas.width,h=canvas.height;
    g.drawImage(image,0,0);
    const span=eyes[1][0]-eyes[0][0],cx=mouth[0],cy=mouth[1];
    const y0=Math.floor((cy-.069)*h),bh=Math.ceil(h*.119);
    const patch=g.getImageData(0,y0,w,bh),src=new Uint8ClampedArray(patch.data);
    const dy=Math.max(2,Math.round(h*.0055)),stride=w*4,delta=dy*stride;
    for(let y=dy;y<bh-dy;y++)for(let x=Math.floor((cx-span*1.76)*w);x<(cx+span*1.76)*w;x++){
      const dist=Math.abs(x/w-cx)/span;
      if(dist<.60||dist>1.75)continue;
      const i=y*stride+x*4,above=i-delta,below=i+delta;
      if(src[i+3]<200||src[above+3]<225||src[below+3]<225)continue;
      const up=src[above]+src[above+1]+src[above+2],down=src[below]+src[below+1]+src[below+2];
      const contrast=(src[i]+src[i+1]+src[i+2]-Math.max(up,down))/3;
      if(contrast<10||Math.abs(up-down)>120)continue;
      const weight=smooth(10,30,contrast)*smooth(.60,.78,dist);
      for(let c=0;c<3;c++)patch.data[i+c]=src[i+c]+weight*((src[above+c]+src[below+c])*.5-src[i+c]);
    }
    g.putImageData(patch,0,y0);return canvas;
  }
  function makeWhiskers(mesh,meta,alpha,width,span){
    const [cx,cy]=meta.mouth,segments=9,geometry=new THREE.BufferGeometry(),indices=[],colors=[],lines=[];
    const n=6*(segments+1)*3,position=new THREE.Float32BufferAttribute(new Float32Array(n*3),3);
    const shade=new THREE.Color('#85756a'),light=new THREE.Color('#f3e9d7');
    for(const side of [-1,1]){
      // Find the cheek proper; isolated transparent wisps do not set its width.
      let edge=cx;
      for(let x=Math.round(cx*151);x>1&&x<150;x+=side){
        const row=Math.round((cy-.025)*151);
        if([-2,0,2].filter(k=>alpha[(row+k)*152+x]>180).length<2)break;
        edge=x/151;
      }
      for(let k=0;k<3;k++){
        const y=cy-.028+k*.012,root=cx+side*span*(.54+k*.045);
        const line={root:surfacePin(mesh,root,y,true),edge:surfacePin(mesh,edge,y,true),side,k,offset:colors.length/3};
        lines.push(line);
        for(let j=0;j<=segments;j++){
          colors.push(light.r,light.g,light.b,light.r,light.g,light.b,shade.r,shade.g,shade.b);
          if(j===segments)continue;
          const a=line.offset+j*3;
          indices.push(a,a+3,a+1,a+1,a+3,a+4,a+1,a+4,a+2,a+2,a+4,a+5);
        }
      }
    }
    geometry.setIndex(indices);geometry.setAttribute('position',position);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.86,depthWrite:false,depthTest:false});
    const strands=new THREE.Mesh(geometry,material);strands.name='muzzleWhiskers';strands.frustumCulled=false;strands.renderOrder=11;mesh.add(strands);
    const start=V(),edge=V();
    function place(yaw,closed,cross){
      if(!strands.visible)return;
      for(const l of lines){
        l.root(start);l.edge(edge);
        const forward=Math.sin(yaw)*l.side,extra=width*span*(.48+.11*(1-l.k))*(1+.25*forward);
        const fan=width*span*((1-l.k)*.20-.06+cross*.13-closed*.09);
        for(let j=0;j<=segments;j++){
          const t=j/segments,a=l.offset+j*3,bulge=4*t*(1-t);
          const x=start.x+(edge.x-start.x+l.side*extra)*t;
          const y=start.y+(edge.y-start.y+fan)*t+width*span*.092*bulge;
          const z=start.z+(edge.z-start.z)*t+.018;
          const r=width*span*.024*(1-.73*t);
          position.setXYZ(a,x,y+r,z);position.setXYZ(a+1,x,y-r*.17,z);position.setXYZ(a+2,x,y-r,z);
        }
      }
      position.needsUpdate=true;
    }
    return {mesh:strands,place,dispose(){geometry.dispose();material.dispose();}};
  }
  function meshFor(image,meta,species) {
    const eyes=(meta.eyes||[]).filter(e=>valid(e,4)&&e[2]>.002&&e[3]>.002);
    if(!eyes.length||!valid(meta.mouth,3))throw Error('Invalid illustration anchors');
    const isWhale=species==='whale',full=species==='whalegirl'||meta.fullBody===true,isDog=species==='dog';
    const feline=full&&species==='cat';
    const aspect=image.width/image.height;
    const width=full?clamp((meta.height||1.95)*aspect,.75,2.6):clamp(meta.width||(isWhale?1.96:isDog?1.48:1.34),.75,2.6);
    const height=width/aspect;
    const eyeY=eyes.reduce((n,e)=>n+e[1],0)/eyes.length;
    const centerX=isWhale?.5:eyes.reduce((n,e)=>n+e[0],0)/eyes.length;
    const rise=Number.isFinite(meta.rise)?meta.rise:(isWhale?-.06:.08);
    const fins=(meta.fins||[]).filter(validLimb).slice(0,2),tail=validLimb(meta.tail)?meta.tail:null;
    if(feline)image=muzzleBase(image,eyes,meta.mouth);
    const cut=cutLayers(image,tail?[...fins,tail]:fins,full&&species==='cat',meta.anatomy);
    const pixels=sampleImage(cut.image),alpha=alphaAt152(pixels);
    const rightEdge=meta.rightEdge||1;
    if(rightEdge<1)for(let y=0;y<152;y++)alpha.fill(0,y*152+Math.ceil(152*rightEdge),(y+1)*152);
    const ears=(meta.ears||[]).filter(e=>valid(e,4)).map((ear,i)=>{
      if(!isDog||ear[1]>ear[3]+.07)return ear;
      // A hanging ear rotates from its upper root; find the lower edge of its long lobe.
      for(let y=150;y>70;y--){
        let total=0,count=0;const from=i?99:0,to=i?152:52;
        for(let x=from;x<to;x++)if(alpha[y*152+x]>90){total+=x;count++;}
        if(count>=3)return [total/(count*151),y/151,ear[2],ear[3]];
      }
      return ear;
    });
    const earWeights=ears.map(e=>feline?bindEar(e,centerX,alpha):
      (x,y)=>segmentWeight(x,y,e.slice(2),e.slice(0,2),isDog?.205:.177));
    const geometry=new THREE.PlaneGeometry(1,1,48,48),pos=geometry.attributes.position,uv=geometry.attributes.uv;
    const foot=valid(meta.foot,2)?meta.foot:[.5,.97],neck=valid(meta.neck,2)?meta.neck:[.5,.40];
    // Raise the foreleg socket and keep the toes at desk height. The same
    // mapping drives the seated texture, detached limbs and solid turning figure.
    const shoulder=fins[0]?.base[1]||.60;
    const legRise=y=>feline?.057*smooth(neck[1]+.012,shoulder,y)*(1-smooth(shoulder,foot[1]-.022,y)):0;
    const project=full?(x,y)=>[(x-foot[0])*width,(foot[1]-y+legRise(y))*height+.07]:(x,y)=>[(x-centerX)*width,(eyeY-y)*height+rise];
    const surface=(x,y)=>.15+.09*(1-clamp(((x-centerX)/.54)**2+((y-eyeY)/.70)**2,0,1));
    // Transfer weight through the ribcage while leaving the soles on the desk.
    // Each coat supplies its own shoulder and floor, including the long-coated cats.
    const soleY=feline?Math.min(...fins.map(fin=>project(...fin.tip)[1])):0;
    const socketY=feline?project(...fins[0].base)[1]:1;
    const hipY=soleY+(socketY-soleY)*.20;
    const loadAt=y=>feline?smooth(soleY+.03,socketY-.14,y):0;
    const weights=[],lowerWeights=[];
    for(let i=0;i<pos.count;i++){
      const x=uv.getX(i),y=1-uv.getY(i),[px,py]=project(x,y);
      pos.setXYZ(i,px,py,surface(x,y));
      const ew=earWeights.map(weight=>weight(x,y));
      const upper=feline?1-smooth(neck[1]+.005,neck[1]+.13,y):full?1-smooth(neck[1]-.13,neck[1]+.08,y):0;
      const jawMask=feline?1-smooth(neck[1]-.015,neck[1]+.060,y):1;
      const jw=jawMask*smooth(meta.mouth[1]-.004,meta.mouth[1]+meta.mouth[2]*1.6,y)*(1-smooth(.09,.29,Math.abs(x-meta.mouth[0])));
      const napFollow=feline?1-clamp((y-neck[1]-.04)/(foot[1]-neck[1]-.04),0,1):0;
      if(jw>.001||upper>.001||ew.some(k=>k>.001)){
        const eyeArea=[];
        if(species==='whalegirl')for(const [ex,ey,rx,ry] of eyes){
          const weight=1-smooth(.62,1.9,Math.hypot((x-ex)/rx,(y-ey)/ry));
          if(weight>0){const e=project(ex,ey);eyeArea.push([(px-e[0])*weight,(py-e[1])*weight]);}
        }
        // The snout projects in front of the eyes; cheeks and ears sit further back.
        // Rotate those depths around the neck without changing the neutral artwork.
        let relief=0;
        if(feline&&upper>0){
          const span=eyes[1][0]-eyes[0][0],jawHeight=neck[1]-eyeY;
          const oval=(cx,cy,rx,ry)=>Math.exp(-1.25*(((x-cx)/rx)**2+((y-cy)/ry)**2));
          // A rounded skull with a projecting whisker pad and back-set ears.
          // The far cheek shortens while the nose leads; retain the front drawing at rest.
          const skull=oval(centerX,eyeY,span*1.30,jawHeight*1.53);
          const snout=oval(meta.mouth[0],meta.mouth[1]-.019,span*.62,jawHeight*.60);
          const earPlane=1-smooth(eyeY-.70*jawHeight,eyeY-.16*jawHeight,y);
          relief=width*span*(1.19*skull+.45*snout-.25*earPlane);
        }
        weights.push({i,x:px,y:py,z:pos.getZ(i),ew,upper,jw,eyeArea,relief,napFollow,load:loadAt(py)});
      }else if(napFollow>0 || feline){
        lowerWeights.push({i,x:px,y:py,z:pos.getZ(i),napFollow,load:loadAt(py)});
      }
    }
    geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.75;
    const texture=new THREE.Texture(meta.anatomy?image:cut.image);texture.needsUpdate=true;texture.anisotropy=Math.min(4,K.renderer.capabilities.getMaxAnisotropy());
    const vec4=box=>({value:new THREE.Vector4(...(box||[0,0,0,0]))});
    const uncovered=meta.anatomy?new THREE.CanvasTexture(cut.image):null;
    const partMap=meta.anatomy?new THREE.CanvasTexture(cut.channel):null;
    const uniforms={art:{value:texture},uncovered:{value:uncovered||texture},partMap:{value:partMap||texture},
      tuck:{value:0},napMask:{value:V(neck[1]+(feline?.038:0),Math.max(.01,(eyes.at(-1)[0]-eyes[0][0])*1.54),0)},
      layered:{value:Boolean(meta.anatomy)},displacement:{value:V(0,0,0)},rightEdge:{value:rightEdge},eyeL:vec4(eyes[0]),eyeR:vec4(eyes[1]),poseL:vec4([0,0,0,1]),poseR:vec4([0,0,0,1]),
      mouth:{value:V(...meta.mouth)},eyePaint:{value:new THREE.Vector2()},colorL:{value:new THREE.Color()},colorR:{value:new THREE.Color()},
      lidL:{value:surroundingFur(pixels,eyes[0])},lidR:{value:surroundingFur(pixels,eyes[1]||eyes[0])},
      jaw:{value:0},tongue:{value:0},angry:{value:0},blush:{value:0},shine:{value:0},furry:{value:0},changeFur:{value:0},
      furFrom:{value:new THREE.Color()},furTo:{value:new THREE.Color()}};
    const material=new THREE.ShaderMaterial({defines:feline?{REST_FACE:1}:{},vertexShader:vertex,fragmentShader:fragment,uniforms,side:THREE.DoubleSide,transparent:true,depthTest:true,depthWrite:true});
    const mesh=new THREE.Mesh(geometry,material);mesh.name='paintedPet';mesh.renderOrder=9;mesh.matrixAutoUpdate=false;
    const ink=registerHit(mesh,alpha),parts=cut.parts.map((layer,i)=>{
      const part=articulated(layer,project,surface,feline&&i<fins.length);
      part.foreleg=full&&species==='cat'&&i<fins.length;
      if(part.foreleg){
        part.socket=part.mesh.position.clone();
        part.side=fins[i].side==='R'?1:-1;
        part.dx=0;part.dy=0;
        part.mesh.material.dispose();
        part.mesh.material=new THREE.ShaderMaterial({
          uniforms:{art:{value:part.tex},socketFur:{value:surroundingFur(pixels,[...layer.base,.012,.009])},undercoat:{value:uncovered||texture},socket:{value:new THREE.Vector4(...layer.base,width,height)},glove:{value:new THREE.Color()},gloveOn:{value:0},boundLeg:{value:0},opacity:{value:1},crop:{value:new THREE.Vector4(...layer.box)},toes:{value:meta.anatomy?layer.tip[1]-.060:.84}},
          // Only blend the joint where it overlaps opaque, matching chest fur.
          // Across the flank or outside the torso, the arm keeps its painted alpha.
          vertexShader:'uniform vec4 socket; varying vec2 bodyUV;\n'+vertex.replace('imageUV=','bodyUV=socket.xy+position.xy*vec2(1.,-1.)/socket.zw; imageUV='),
          transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,
          fragmentShader:`uniform sampler2D art,undercoat;uniform vec4 crop,socket;uniform vec3 glove,socketFur;varying vec2 bodyUV;uniform float gloveOn,toes,opacity,boundLeg;varying vec2 imageUV;
            void main(){vec4 c=texture2D(art,vec2(imageUV.x,1.-imageUV.y));if(c.a<.035)discard;
              float y=mix(crop.y,crop.w,imageUV.y);
              float fur=smoothstep(.16,.72,dot(c.rgb,vec3(.25,.58,.17)));
              c.rgb=mix(c.rgb,glove*(.78+.22*c.r),smoothstep(toes,toes+.038,y)*gloveOn*fur);
              vec4 chest=texture2D(undercoat,vec2(bodyUV.x,1.-bodyUV.y));
              vec3 pigment=socketFur;
              float match=smoothstep(.97,1.,chest.a)*(1.-smoothstep(.12,.38,distance(chest.rgb,pigment)));
              float joint=1.-smoothstep(socket.y+.006,socket.y+.079,y);
              c.a*=opacity*(1.-match*joint*(1.-boundLeg));gl_FragColor=c;}`
        });
      }else if(full&&species==='cat'){
        part.spine=bindTail(part);part.socket=part.mesh.position.clone();
        part.mesh.material.depthTest=false;part.mesh.material.depthWrite=false;part.mesh.renderOrder=8;
      }
      if(feline)part.load=loadAt(part.mesh.position.y);
      part.mesh.name=i<fins.length?'paintedFin'+i:'paintedTail';
      mesh.add(part.mesh);return part;
    });
    const outlines=[];
    if(feline&&tail){
      const w=image.width,h=image.height,r=Math.max(2,h*(meta.anatomy?.006:.010));
      const x=Math.floor(w*(tail.base[0]-.07)),y=Math.floor(h*(Math.min(...tail.outline.map(p=>p[1]))-.02));
      const bottom=Math.min(h,Math.ceil((tail.base[1]+.055)*h));
      const tailImage=cut.parts[fins.length].image;
      outlines.push(stickerEdge(mesh,cut.image,[x,y,w-x,bottom-y],r,true),
        stickerEdge(parts[fins.length].mesh,tailImage,[0,0,tailImage.width,tailImage.height],r,false));
    }
    // Three points on the actual painted chest define a garment's neckline,
    // width and hem. These same triangles follow breathing and either shoulder.
    const garmentX=neck[0],garmentSpan=eyes.length>1?eyes[1][0]-eyes[0][0]:.19;
    const garmentWidth=species==='whalegirl'?.26:garmentSpan*2.06;
    const garmentTop=neck[1]+(species==='whalegirl'?.045:.018);
    const garmentEnd=garmentTop+(foot[1]-garmentTop)*(species==='whalegirl'?.52:.49);
    const chestPins=full?[
      surfacePin(mesh,garmentX-garmentWidth*.5,garmentTop),
      surfacePin(mesh,garmentX+garmentWidth*.5,garmentTop),
      surfacePin(mesh,garmentX,garmentEnd)]:null;
    const attachmentAnchors={},movingAnchors=[];
    if(full){
      const anchor=(key,point,z)=>{
        const g=new THREE.Group(),p=project(...point);g.position.set(p[0],p[1],z);mesh.add(g);attachmentAnchors[key]=g;
        if(feline)movingAnchors.push({group:g,body:key==='body',pin:surfacePin(mesh,...point,true),zOffset:z-surface(...point)});
      };
      anchor('head',neck,.17);anchor('body',[foot[0],foot[1]-.41],.14);
      ears.forEach((ear,i)=>anchor(i?'rightEar':'leftEar',ear.slice(2),.26));
      if(tail)attachmentAnchors.tail=parts[fins.length].mesh;
    }
    const [ex,ey,rx,ry]=eyes[0];
    // The side-on whale has just one visible eye and a low brow.
    const span=eyes[1]?eyes[1][0]-ex:rx*5.5;
    const templeX=eyes[1]?ex-.42*rx:ex-2.5*rx;
    const templeY=eyes[1]?ey-ry-.34*span*aspect:ey-1.3*ry;
    const rightEye=eyes[eyes.length-1],outerEar=ears[ears.length-1];
    const anchorX=outerEar?outerEar[0]:clamp(rightEye[0]+span*.22,.12,.88);
    // Search the actual alpha silhouette above the eye, including long coats and
    // rounded ears, then attach to that triangle so the address follows the drawing.
    let anchorY=eyeY;
    for(let x=Math.max(0,Math.round(151*anchorX)-4);x<=Math.min(151,Math.round(151*anchorX)+4);x++){
      for(let y=1;y<151*eyeY;y++)if(alpha[y*152+x]>100){anchorY=Math.min(anchorY,y/151);break;}
    }
    const speechPin=surfacePin(mesh,anchorX,anchorY),eyePin=surfacePin(mesh,centerX,eyeY);
    const temple=surfacePin(mesh,templeX,templeY);
    const templeEdge=surfacePin(mesh,templeX+.52*span,templeY);
    const tops=[];
    for(let x=64;x<=86;x+=2)for(let y=1;y<90;y++)if(alpha[y*152+x]>140){tops.push(y/151);break;}
    const crownY=(tops.sort((a,b)=>a-b)[Math.floor(tops.length*.5)]||.1)+.035;
    // A clip grips a temple; a hat rests between the ears. Sample the
    // median crown contour so stray whiskers do not become mounting points.
    function headMount(x,inset){
      const column=clamp(Math.round(x*151),3,148),ys=[];
      for(let i=column-2;i<=column+2;i++)
        for(let y=1;y<eyeY*151;y++)if(alpha[y*152+i]>150){ys.push(y/151);break;}
      ys.sort((a,b)=>a-b);
      return surfacePin(mesh,x,(ys[Math.floor(ys.length*.5)]??crownY)+inset);
    }
    const hatPins={center:headMount(centerX,.010),clip:headMount(centerX-.49*span,.033)};
    const whiskers=feline?makeWhiskers(mesh,meta,alpha,width,span):null;
    const contactShadows=[];
    if(feline){
      const geometry=new THREE.PlaneGeometry(1,1);
      for(const fin of fins){
        const material=new THREE.ShaderMaterial({
          uniforms:{strength:{value:0}},
          vertexShader:'varying vec2 soleUV;void main(){soleUV=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:'varying vec2 soleUV;uniform float strength;void main(){float r=dot(soleUV,soleUV);if(r>1.)discard;gl_FragColor=vec4(.18,.15,.15,strength*(1.-smoothstep(.04,1.,r)));}',
          transparent:true,depthWrite:false
        });
        const shadow=new THREE.Mesh(geometry,material);
        shadow.name='soleContact'+fin.side;shadow.matrixAutoUpdate=false;mesh.add(shadow);contactShadows.push(shadow);
      }
    }
    let sole=null;
    if(feline){
      const floor=Math.max(...fins.flatMap(fin=>fin.outline.map(p=>p[1])));
      const u=(fins[0].tip[0]+fins[1].tip[0])/2;
      sole=V(...project(u,floor),surface(u,floor));
    }
    const padHeights=feline?fins.map(fin=>(project(...fin.tip)[1]-sole.y)*1.12*Math.cos(K.camera.rotation.x)):null;
    return {mesh,meta,alpha,outlines,sole,chestPins,hatPins,hatScale:clamp(width*span/.33,.65,1.10),lip:surfacePin(mesh,meta.mouth[0],meta.mouth[1]),padHeights,contactShadows,whiskers,movingAnchors,groomPin:feline?surfacePin(mesh,meta.mouth[0]+span*.31,meta.mouth[1]+.016):null,neckPin:feline?surfacePin(mesh,...neck):null,uniforms,weights,lowerWeights,pos,texture,uncovered,partMap,ink,temple,templeEdge,speechPin,eyePin,ears:ears.map(e=>project(e[2],e[3])),fins,tail,
      width,height,project,species,parts,full,hipX:project(...foot)[0],hipY,haunchX:0,leanSin:0,leanCos:0,leanSlide:0,leanSink:0,reachLean:0,keySlide:0,keySink:0,keySeat:0,edgeBalance:0,edgeTwist:0,chestLook:new K.Spring(0,1.55,.94),mouseHand:parts[fins.findIndex(fin=>fin.side==='L')],mousePhase:0,cupPhase:0,mouseShift:0,anatomy:meta.anatomy,crownPin:feline&&valid(meta.hat,2)?surfacePin(mesh,...meta.hat):null,attachmentAnchors,neckUV:neck,neck:project(...neck),last:[],crown:valid(meta.hat,2)?project(...meta.hat):[0,project(.5,crownY)[1]]};
  }
  K.createPaintedPet=(head,body,original,hats,collar,onVisible)=>{
    let current=null,requested='',serial=0,pending=null,lookState=null,disposed=false;
    const inflight=new Map(),hatHomes=Object.values(hats).map(h=>[h,h.position.clone()]);
    // The resting cel is a transparent drawing at order 9. Opaque hat and
    // collar hardware would otherwise disappear behind it regardless of depth.
    const storedWear=[],paperMaterials=new Map();
    let paperOutfit=null,paperCollar=false;
    function restoreWear(){
      for(const [o,material,order] of storedWear){o.material=material;o.renderOrder=order;}
      for(const copy of paperMaterials.values())copy.dispose();
      storedWear.length=0;paperMaterials.clear();paperOutfit=null;paperCollar=false;
    }
    function overlayWear(resting){
      const kind=K.cat.outfit.kind||'none';
      if(!resting){if(paperOutfit!==null)restoreWear();return;}
      if(paperOutfit===kind && paperCollar===collar.visible)return;
      restoreWear();paperOutfit=kind;paperCollar=collar.visible;
      for(const wearable of [...Object.values(hats),collar])if(wearable.visible)wearable.traverse(o=>{
        if(!o.isMesh||Array.isArray(o.material))return;
        const source=o.material;
        let copy=paperMaterials.get(source);
        if(!copy){
          copy=source.clone();copy.transparent=true;copy.depthWrite=false;copy.depthTest=false;
          if(source.color)copy.color=source.color;
          paperMaterials.set(source,copy);
        }
        storedWear.push([o,source,o.renderOrder]);o.material=copy;o.renderOrder=9.55+o.renderOrder*.001;
      });
    }
    function remove(){
      restoreWear();
      if(current){
        current.blenderReach?.dispose();
        clearTimeout(current.unloadRest);current.mesh.parent?.remove(current.mesh);current.whiskers?.dispose();current.drawing?.dispose();current.flank?.dispose();current.turn?.dispose();
        for(const part of current.parts){
          part.mesh.geometry.dispose();
          part.tex.dispose();part.mesh.material.dispose();
        }
        for(const edge of current.outlines){edge.material.map.dispose();edge.material.dispose();}
        current.contactShadows[0]?.geometry.dispose();
        for(const shadow of current.contactShadows)shadow.material.dispose();
        current.mesh.geometry.dispose();current.mesh.material.dispose();current.texture.dispose();current.uncovered?.dispose();current.partMap?.dispose();current=null;
      }
      original.visible=true;onVisible(false);
      for(const [hat,home] of hatHomes){hat.position.copy(home);hat.scale.setScalar(1);}
    }
    function colors(){
      if(!current||!lookState)return;
      const a=current.uniforms,s=lookState;
      current.last=[];current.drawing?.setLook(s);
      if(current.whiskers)current.whiskers.mesh.visible=s.whiskers!==false;
      a.eyePaint.value.set(...s.retint);
      a.colorL.value.copy(s.eyes[0]);a.colorR.value.copy(s.eyes[1]);
      const flankColor=s.fur!==s.baseFur?s.fur:null;
      if(current.flank&&current.flankColor!==flankColor)current.flank.repaint(flankColor);
      current.flankColor=flankColor;
      a.changeFur.value=s.fur!==s.baseFur?1:0;
      a.furFrom.value.set(s.baseFur);a.furTo.value.set(s.fur);
      for(const p of current.parts){
        const mat=p.mesh.material;
        if(p.foreleg){
          mat.uniforms.gloveOn.value=s.glove?1:0;
          if(s.glove)mat.uniforms.glove.value.set(s.glove);
          if(current.anatomy){
            const opacity=s.glove?1:smooth(.001,.032,Math.hypot(p.dx||0,p.dy||0));
            mat.uniforms.opacity.value=opacity;p.mesh.visible=opacity>.001;
          }
        }
        else mat.color.set(s.fur!==s.baseFur?s.fur:'#ffffff');
      }
      a.shine.value=s.shine==='none'?-1:s.shine==='sparkle'?1:0;a.furry.value=s.style==='3d'?1:0;
    }
    function fetchArt(id){
      let task=inflight.get(id);
      if(!task){
        task=localImage(id);inflight.set(id,task);
        const done=()=>inflight.delete(id);task.then(done,done);
      }
      return task;
    }
    function prepareRest(){
      const c=current,id=requested;
      if(!c||!K.hasRestDrawing(id))return null;
      if(c.unloadRest){clearTimeout(c.unloadRest);c.unloadRest=null;}
      if(c.restImage||c.restFailed)return null;
      if(!c.restPending){
        c.restPending=Promise.all([fetchArt('rest-'+id),fetchArt('settle-'+id)]).then(images=>{
          if(c===current&&!disposed)c.restImage=images;
        },()=>{c.restFailed=true;}).finally(()=>{c.restPending=null;});
      }
      return c.restPending;
    }
    function select(id,state){
      lookState=state;const manifest=window.PET_ART;
      if(!manifest||!Object.hasOwn(manifest,id)||!/^[a-zA-Z0-9]+$/.test(id))id='';
      if(disposed)return;
      if(id===requested){colors();return;}
      requested=id;const n=++serial;remove();pending=null;if(!id)return;
      pending=fetchArt(id).then(image=>{
        if(n!==serial||disposed)return;
        current=meshFor(image,manifest[id],lookState.species);
        (current.full?body:head).add(current.mesh);original.visible=false;onVisible(true,current.attachmentAnchors,current.full);colors(); align(current,0,0);
        window.dispatchEvent(new Event('inkpaw-desk-art'));
      }).catch(()=>{if(n===serial)remove();}).finally(()=>{if(n===serial)pending=null;});
    }
    const napHead=V(),neckContact=V(),chinOnBoard=V();
    const shoulderFrame={p:V(),S:V(),T:V(),F:V()},hipFrame={p:V(),S:V(),T:V(),F:V()};
    const shoulderInk=V(),hipInk=V(),nearHip=V();
    const drawingHelpers={fetchArt,vertex,fragment,registerHit,sampleImage,alphaAt152,surfacePin,surroundingFur,muzzleBase};
    function restDrawing(c){
      if(c?.restImage&&!c.drawing){
        c.drawing=K.createRestDrawing(c,requested,c.restImage,drawingHelpers);
        c.drawing.setLook(lookState);
      }
      return c?.drawing;
    }
    function playPad(side,out){
      const c=current,i=c?.fins.findIndex(fin=>fin.side===side);
      if(!(i>=0))return false;
      const part=c.parts[i];
      c.mesh.localToWorld(out.set((part.socket?.x??part.mesh.position.x)+part.x,
        (part.socket?.y??part.mesh.position.y)+part.y,part.mesh.userData.tip.z));
      return true;
    }
    
    function mouthPosition(out){
      if(!current)return false;
      if(current.drawing?.activeMesh){current.drawing.marks.mouth(out);return true;}
      current.lip(out);return true;
    }
    function restPaw(i,out){return restDrawing(current)?.pawTarget(i,out);}
    function restFlank(c,lie,t,sleep,cross,lift,space){
      if(lie<=.08){c.flank?.hide();c.restCurl=0;return;}
      if(!c.flank){
        c.flank=K.createRestingFlank(requested,c.flankColor,registerHit,canvas=>alphaAt152(sampleImage(canvas)));
        for(const p of c.flank.pieces)c.mesh.add(p.mesh);
      }
      K.cat.frameAt(.94,shoulderFrame);K.cat.frameAt(.20,hipFrame);
      shoulderInk.copy(shoulderFrame.p);shoulderInk.y+=.008*lie;
      nearHip.copy(K.cat.lying.hind[1].knee);
      body.localToWorld(nearHip);
      // The near knee sits below, and slightly forward of, the near hip.
      nearHip.y+=.14;nearHip.z-=.05;
      hipInk.copy(hipFrame.p);hipInk.x+=.34;hipInk.lerp(nearHip,smooth(.1,.92,lie));
      projectContact(shoulderInk,c.mesh,-.13,shoulderInk);
      projectContact(hipInk,c.mesh,-.13,hipInk);
      const flick=.012*Math.sin(t*1.65)*(1-.75*sleep)+.32*cross*lift;
      c.restCurl=c.flank.pose(shoulderInk,hipInk,lie,.013*Math.sin(t*(sleep>.5?2.3:3.2)),flick,space);
    }
    const coords=V(),diff=V(),normal=V(),planePoint=V(),viewPoint=V(),contactRay=new THREE.Raycaster(),plane=new THREE.Plane();
    const worldPos=V(),size=V(),worldRot=new THREE.Quaternion(),poseRot=new THREE.Quaternion(),poseEuler=new THREE.Euler();
    const upright=new THREE.Quaternion().setFromAxisAngle(V(1,0,0),.28),worldMatrix=new THREE.Matrix4();
    const seatPoint=V(),seatScreen=V(),deskContact=V(),bindSeat=new THREE.Matrix4(),seatRay=new THREE.Raycaster();
    const deskPlane=new THREE.Plane(V(0,1,0),0);
    function seatedOffset(c){
      // Anchor the bottom of the painted toes. The annotation named "tip"
      // is the centre of the paw pad and is several pixels above its sole.
      const board=K.keyboard.hitMeshes[0];
      board.updateWorldMatrix(true,false);
      if(!board.geometry.boundingBox)board.geometry.computeBoundingBox();
      const {min,max}=board.geometry.boundingBox;
      let edge=-Infinity;
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
        edge=Math.max(edge,seatScreen.set(x,y,z).applyMatrix4(board.matrixWorld).project(K.camera).y);
      // Fit a neutral seat, even if the user changes the keyboard mid-yawn or in bed.
      seatPoint.copy(K.cat.home);seatPoint.z+=.43;
      bindSeat.compose(seatPoint,K.camera.quaternion,seatScreen.set(1.12,1.12,1.12));
      seatPoint.copy(c.sole).applyMatrix4(bindSeat);
      seatScreen.copy(seatPoint).project(K.camera);
      seatScreen.y=edge+.059;
      seatRay.setFromCamera(seatScreen,K.camera);
      deskPlane.constant=-K.keyboard.group.position.y;
      if(!seatRay.ray.intersectPlane(deskPlane,deskContact))return V();
      return V(0,deskContact.y-seatPoint.y,deskContact.z-seatPoint.z);
    }
    function align(c,sleep,lie){
      const parent=c.mesh.parent;
      parent.updateWorldMatrix(true,false);
      worldRot.identity();
      // The painted breed already has its characteristic face width. Follow every joint's
      // rotation, but leave the non-uniform scales of the underlying sculpt on that sculpt.
      for(let joint=parent;joint;joint=joint.parent)worldRot.premultiply(joint.quaternion);
      if(c.full){
        worldPos.set(-.22*lie,0,(c.species==='cat'?.43:0)+.29*lie).applyMatrix4(parent.matrixWorld);
        const feline=c.species==='cat';
        const tilt=feline?-.055*sleep-.045*lie:-.18*sleep-.51*lie;
        worldRot.multiply(K.camera.quaternion).multiply(poseRot.setFromEuler(poseEuler.set((feline?-.08:-.24)*lie,0,tilt)));
        const heightScale=c.species==='cat'?1.12:1;
        size.set(heightScale*(lookState.figureShape?.girth||1),heightScale*(feline?1-.035*sleep:1-.10*sleep-.09*lie),heightScale);
      }else{
        worldPos.setFromMatrixPosition(parent.matrixWorld);
        worldRot.multiply(upright).multiply(K.camera.quaternion);
        size.setScalar(lookState.size||1);
      }
      worldMatrix.compose(worldPos,worldRot,size);
      if(c.full&&c.species==='cat'){
        const layout=K.keyboard.layout;
        if(!c.seatOffset||c.seatLayout!==layout){
          c.seatOffset=seatedOffset(c);c.seatLayout=layout;
        }
        worldPos.addScaledVector(c.seatOffset,1-lie);worldMatrix.setPosition(worldPos);
      }
      c.mesh.matrix.copy(parent.matrixWorld).invert().multiply(worldMatrix);
      c.mesh.matrixWorldNeedsUpdate=true;c.mesh.updateWorldMatrix(false,false);
    }
    const shadowAt=V(),shadowSize=V(),shadowWorld=new THREE.Matrix4(),shadowInverse=new THREE.Matrix4();
    const shadowRotation=new THREE.Quaternion().setFromAxisAngle(V(1,0,0),-Math.PI/2);
    function groundShadows(c,turning){
      if(!c.contactShadows.length)return;
      shadowInverse.copy(c.mesh.matrixWorld).invert();
      for(let i=0;i<c.contactShadows.length;i++){
        const shadow=c.contactShadows[i],part=c.parts[i];
        if(turning)c.turn.soles[i].getWorldPosition(shadowAt);
        else{
          part.mesh.localToWorld(shadowAt.copy(part.mesh.userData.tip));
          // The measured pad centre sits above the bottom of the fur.
          shadowAt.y-=c.padHeights[i];
        }
        const floor=K.keyboard.group.position.y;
        const air=Math.max(0,shadowAt.y-floor);
        const braced=part!==c.mouseHand && c.mousePhase>.62 && Math.abs(part.dy)<.008 && Math.abs(part.dx+part.length*.34)<.012;
        const planted=turning||braced?1:1-smooth(.025,.13,Math.hypot(part.dx,part.dy));
        const alpha=.25*planted*(1-smooth(.015,.17,air))*(1-c.uniforms.tuck.value);
        shadow.visible=alpha>.003;
        if(!shadow.visible)continue;
        shadowAt.y=floor+.001;
        shadow.material.uniforms.strength.value=alpha;
        const span=c.width*.187;
        shadowSize.set(span,span*.72,1);
        shadowWorld.compose(shadowAt,shadowRotation,shadowSize);
        shadow.matrix.multiplyMatrices(shadowInverse,shadowWorld);shadow.matrixWorldNeedsUpdate=true;
      }
    }
    const topL=V(),topR=V(),hem=V(),seam=V(),up=V(),front=V(),basis=new THREE.Matrix4();
    const cameraUp=V(),lipPoint=V(),eyePoint=V(),leftToe=V(),rightToe=V();
    // As the chin descends there is less brisket visible above the front
    // toes. Fit within that strip; a bib must never paint over the muzzle.
    function chestSpace(marks){
      cameraUp.set(0,1,0).applyQuaternion(K.camera.quaternion);
      marks.mouth(lipPoint);marks.eye(eyePoint);marks.paws[0](leftToe);marks.paws[1](rightToe);
      const lip=lipPoint.dot(cameraUp),jawDepth=Math.max(0,eyePoint.dot(cameraUp)-lip)*.38;
      lipPoint.addScaledVector(cameraUp,-jawDepth);
      return lip-jawDepth-Math.max(leftToe.dot(cameraUp),rightToe.dot(cameraUp));
    }
    const mountRotation=new THREE.Quaternion(),ringTilt=new THREE.Quaternion().setFromAxisAngle(V(1,0,0),.36);
    function fitGarment(group){
      const c=current,marks=c?.drawing?.activeMesh && c.drawing.marks;
      const pins=marks?marks.chest:c?.chestPins;
      if(!pins)return false;
      pins[0](topL);pins[1](topR);pins[2](hem);
      group.position.lerpVectors(topL,topR,.5);
      seam.subVectors(topR,topL);
      up.subVectors(group.position,hem);
      const width=seam.length(),height=up.length();
      seam.normalize();front.crossVectors(seam,up).normalize();up.crossVectors(front,seam).normalize();
      group.quaternion.setFromRotationMatrix(basis.makeBasis(seam,up,front));
      group.position.lerp(hem,.48).addScaledVector(front,.013);
      group.scale.set(width/.84,height/.68,Math.min(width,height)*.70);
      if(marks){
        const room=chestSpace(marks),visible=clamp(room/Math.max(.001,height*1.12),0,1);
        group.scale.y*=visible;group.scale.x*=.70+.30*visible;
        group.position.addScaledVector(cameraUp,Math.min(0,lipPoint.dot(cameraUp)-height*.5*visible-group.position.dot(cameraUp)));
        if(room<.10)group.scale.setScalar(.0001);
      }
      return true;
    }
    function placeAccessories(c,gaze){
      overlayWear(!!c.drawing?.activeMesh);
      if(hatHomes.some(([hat])=>hat.visible)){
        const h=lookState.figureShape?.head||1;
        c.mesh.localToWorld(coords.set(c.neck[0]+(c.crown[0]-c.neck[0])*h+(c.full?gaze[0]*.084:0),
          c.neck[1]+(c.crown[1]-c.neck[1])*h+(c.full?gaze[1]*.032:0),.23));
        if(c.drawing?.amount.value>.5)c.drawing.marks.crown(coords);
        else if(c.crownPin)c.crownPin(coords);
        for(const [hat,home] of hatHomes)if(hat.visible){
          const clip=hat===hats.sakura||hat===hats.sprout;
          const mounted=clip||hat===hats.pudding||hat===hats.saturn;
          const resting=c.drawing?.activeMesh;
          if(mounted){
            if(resting){
              c.drawing.marks.crown(coords);
              if(clip){c.drawing.marks.ears[0](topL);coords.lerp(topL,.58);}
            }else c.hatPins[clip?'clip':'center'](coords);
            head.worldToLocal(coords);
            hat.scale.setScalar(c.hatScale*(resting?.89:1));
            hat.position.copy(coords);hat.position.z+=clip?.055:.023;
            if(hat===hats.saturn)hat.position.y-=.085*hat.scale.y;
          }else{
            head.worldToLocal(coords);hat.position.set(home.x+coords.x,home.y+coords.y-.41,home.z+coords.z);
          }
        }
      }
      if(c.drawing?.amount.value>.5 && c.attachmentAnchors.head){
        const marks=c.drawing.marks,anchors=c.attachmentAnchors;
        function move(group,pin){pin(coords);c.mesh.worldToLocal(coords);coords.z+=.12;group.position.copy(coords);}
        move(anchors.head,marks.neck);move(anchors.leftEar,marks.ears[0]);move(anchors.rightEar,marks.ears[1]);
      }
      if((c.full || c.drawing?.activeMesh) && collar.visible){
        c.mesh.localToWorld(coords.set(c.neck[0],c.neck[1]-.045,.28));
        if(c.neckPin){c.neckPin(coords);c.mesh.worldToLocal(coords);coords.y-=.045;coords.z+=.055;c.mesh.localToWorld(coords);}
        if(c.drawing?.activeMesh){
          c.drawing.marks.neck(coords);c.drawing.marks.chest[2](hem);coords.lerp(hem,.12);
        }
        const scale=c.species==='cat'?.92:.71;
        if(c.drawing?.activeMesh){
          const room=chestSpace(c.drawing.marks);
          const fit=smooth(.085,.25,room),size=scale*.74*fit;
          // The visible front of a neckband curves down around the breast.
          // Cancel the body's sleeping roll before orienting the hardware.
          body.getWorldQuaternion(mountRotation);
          collar.quaternion.copy(mountRotation.invert()).multiply(K.camera.quaternion).multiply(ringTilt);
          coords.addScaledVector(cameraUp,Math.min(0,lipPoint.dot(cameraUp)-.035*size-coords.dot(cameraUp)));
          collar.scale.setScalar(Math.max(.0001,size));
        }else collar.scale.setScalar(scale);
        body.worldToLocal(coords);collar.position.copy(coords);
      }
    }
    function projectContact(world,mesh,z,out){
      viewPoint.copy(world).project(K.camera);contactRay.setFromCamera(viewPoint,K.camera);
      normal.set(0,0,1).transformDirection(mesh.matrixWorld);
      mesh.localToWorld(planePoint.set(0,0,z));plane.setFromNormalAndCoplanarPoint(normal,planePoint);
      if(!contactRay.ray.intersectPlane(plane,out))out.copy(world);
      return mesh.worldToLocal(out);
    }
    const limbDeltas=[new THREE.Vector2(),new THREE.Vector2(),new THREE.Vector2()];
    // A short board can put the same switch well within reach. Measure the
    // sideways distance from this paw's seated footprint, in foreleg lengths.
    function outerKeyLoad(key,side){
      const c=current;
      if(!c?.blenderReach)return 0;
      const part=c.parts[c.fins.findIndex(fin=>fin.side===side)];
      projectContact(K.keyboard.keyTop(key,diff),c.mesh,.15,coords);
      const travel=Math.abs(coords.x-part.socket.x-part.x)/part.length;
      const rim=smooth(.75,.92,2*Math.abs(key.x)/K.keyboard.width);
      return Math.max(smooth(.82,1.24,travel),rim*smooth(.58,.94,travel));
    }
    // Store each strike's departure in drawing space. A second key can interrupt a
    // return or another strike, and a tap shorter than one frame still lands.
    function trackForeleg(part,p,rest,c,d,t,dt,following,mouseTravel){
      const age=t-p.t0;
      if(p.key && (part.strikeAt!==p.t0 || part.strikeKey!==p.key)){
        part.strikeAt=p.t0;part.strikeKey=p.key;
        part.fromX=part.dx;part.fromY=part.dy;
        projectContact(K.keyboard.keyTop(p.key,diff),c.mesh,part.mesh.userData.tip.z,coords);
        const distance=Math.hypot(coords.x-rest[0]-part.dx,coords.y-rest[1]-part.dy);
        part.travel=p.dur;
        part.lift=clamp(.024+.041*distance,.025,.085)+.14*(p.edgeLoad||0);
      }
      if(!p.key)part.strikeKey=null;
      if(p.key && (p.down || t<=p.strikeHoldUntil || age<part.travel+.026)){
        projectContact(K.keyboard.keyTop(p.key,diff),c.mesh,part.mesh.userData.tip.z,coords);
        const u=clamp(age/part.travel,0,1),blend=smooth(.12*(p.edgeLoad||0),1,u);
        d.set(part.fromX+(coords.x-rest[0]-part.fromX)*blend,
              part.fromY+(coords.y-rest[1]-part.fromY)*blend+part.lift*4*u*(1-u)*(1-u));
        return;
      }
      if(mouseTravel){
        const gripping=part.gripping,u=(t-part.gripChanged+dt)/part.gripDuration;
        const k=smooth(gripping?.12:0,1,u);
        let toX=0,toY=0;
        if(gripping){
          projectContact(K.mouseProp.top(diff),c.mesh,part.mesh.userData.tip.z,coords);
          toX=coords.x-rest[0];toY=coords.y-rest[1];
        }
        // Each change of ownership departs from the currently painted pad,
        // including a key strike or an interrupted return halfway through.
        const dx=toX-part.departX,dy=toY-part.departY;
        const lift=Math.min(.18,Math.hypot(dx,dy)*.12);
        d.set(part.departX+dx*k,part.departY+dy*k+4*k*(1-k)*lift);
        return;
      }
      // Lift off the cap, fold the elbow, then set the pad back on the desk.
      // A new strike can depart from any point of this return arc.
      const returnTime=.31+.10*(p.edgeLoad||0);
      if(!following && c.mousePhase===0 && p.releasedAt!=null && t-p.releasedAt<returnTime && part.strikeAt===p.t0){
        if(part.releaseAt!==p.releasedAt){
          part.releaseAt=p.releasedAt;part.releaseX=part.dx;part.releaseY=part.dy;
        }
        const phase=clamp((t-p.releasedAt)/returnTime,0,1),ease=smooth(0,1,phase);
        const home=(c.haunchX-(c.plantedSeat||0))*.85;
        const lift=Math.min(.13+.08*(p.edgeLoad||0),Math.hypot(part.releaseX-home,part.releaseY)*(.14+.09*(p.edgeLoad||0)));
        d.set(part.releaseX+(home-part.releaseX)*ease,part.releaseY*(1-ease)+4*phase*(1-phase)*lift);
        return;
      }
      if(part!==c.mouseHand && c.mousePhase>0 && !following){
        // Make a short supporting step early, then keep that foothold during
        // the drag. Returning from a simultaneous key strike uses the same spot.
        const step=smooth(.025,.70,c.mousePhase);
        d.set(-part.length*.34*step,.078*4*step*(1-step));
        const hold=Math.exp(-32*dt);
        d.set(d.x+(part.dx-d.x)*hold,d.y+(part.dy-d.y)*hold);
        return;
      }
      // Park both toes back under the chest, leaving a visible strip of desk
      // between the resting forepaws and the far row of caps.
      d.set((c.haunchX-(c.plantedSeat||0))*.85,0);
      if(following){
        projectContact(p.pos,c.mesh,part.mesh.userData.tip.z,coords);
        d.set(clamp(coords.x-rest[0],-1.96,1.96),clamp(coords.y-rest[1],-1.45,c.height*.83));
      }
      const alpha=1-Math.exp(-(following?26:15)*dt);
      if(Math.hypot(d.x-part.dx,d.y-part.dy)>.004)
        d.set(part.dx+(d.x-part.dx)*alpha,part.dy+(d.y-part.dy)*alpha);
    }
    // The upper arm bends into the wrist. From the wrist to the claws the drawing
    // rotates as one piece, so even a diagonal reach preserves the paw's shape.
    function bendForeleg(part,d){
      const rootX=part.mesh.position.x-part.socket.x,rootY=part.mesh.position.y-part.socket.y;
      if(d.x===part.dx && d.y===part.dy && rootX===part.lastRootX && rootY===part.lastRootY && part.mouseBend===part.lastBend && part.cupReach===part.lastCupReach)return;
      part.lastRootX=rootX;part.lastRootY=rootY;part.lastBend=part.mouseBend;part.lastCupReach=part.cupReach;
      part.dx=d.x;part.dy=d.y;
      const length=part.length,ax=part.x/length,ay=part.y/length;
      const tx=part.x+d.x-(part.loadX||0),ty=part.y+d.y-(part.loadY||0);
      const mouseBend=part.mouseBend||0;
      const reachAngle=clamp((.52-.26*mouseBend)*Math.atan2(ax*ty-ay*tx,ax*tx+ay*ty),-.62,.62);
      // Washing is a folded wrist: the toes come UP to the whisker pad while
      // the elbow leads outside. A typing wrist stays almost parallel to its key.
      const fold=smooth(-.18,.62,ty/length);
      const flatAngle=reachAngle*(1-fold)-part.side*2.66*fold;
      // Push against a vertical mug with the side of the toes. A mouse needs
      // the pads facing the desk, even when the elbow is out to the side.
      const sideAngle=clamp(Math.atan2(ax*ty-ay*tx,ax*tx+ay*ty)*.85,-1.22,1.22);
      const angle=flatAngle+(sideAngle-flatAngle)*(part.cupReach||0);
      const co=Math.cos(angle),sn=Math.sin(angle),bx=ax*co-ay*sn,by=ax*sn+ay*co;
      const wrist=.78*length,wx=tx-bx*(length-wrist),wy=ty-by*(length-wrist);
      const elbow=part.side*(Math.min(.07,Math.hypot(d.x,d.y)*.12)+fold*length*.48);
      let c1x=ax*wrist/3+elbow+.14*d.x,c1y=ay*wrist/3+.08*d.y;
      let c2x=wx-bx*wrist/3,c2y=wy-by*wrist/3;
      if(mouseBend>0){
        // A reaching cat keeps its elbow near its ribs and sends the forearm
        // out to the prop. Put the elbow on the inside of the shoulder–wrist
        // chord. Under load it unfolds instead of bowing out like a sleeve.
        const chord=Math.max(.001,Math.hypot(wx,wy));
        const upper=Math.max(length*.43,chord*.51),fore=Math.max(length*.46,chord*.55);
        const along=clamp((upper*upper-fore*fore+chord*chord)/(2*chord),0,chord);
        const across=-part.side*Math.min(upper*.72,Math.sqrt(Math.max(0,upper*upper-along*along)));
        const ex=(along*wx-across*wy)/chord,ey=(along*wy+across*wx)/chord;
        // Round the elbow into the wrist while preserving the pad drawing.
        c1x+=(ex*.86-c1x)*mouseBend;c1y+=(ey*.86-c1y)*mouseBend;
        c2x+=(.77*ex+.23*wx-c2x)*mouseBend;c2y+=(.77*ey+.23*wy-c2y)*mouseBend;
      }
      for(let j=0;j<part.pos.count;j++){
        const ox=part.rest[j*3],oy=part.rest[j*3+1];
        const along=ox*ax+oy*ay,side=ax*oy-ay*ox;
        if(along<=0){part.pos.setXY(j,ox,oy);continue;}
        if(along>=wrist){
          part.pos.setXY(j,wx+bx*(along-wrist)-by*side,wy+by*(along-wrist)+bx*side);
          continue;
        }
        const u=along/wrist,v=1-u;
        const x=3*v*v*u*c1x+3*v*u*u*c2x+u*u*u*wx;
        const y=3*v*v*u*c1y+3*v*u*u*c2y+u*u*u*wy;
        const vx=v*v*c1x+2*v*u*(c2x-c1x)+u*u*(wx-c2x);
        const vy=v*v*c1y+2*v*u*(c2y-c1y)+u*u*(wy-c2y);
        const norm=Math.max(.0001,Math.hypot(vx,vy));
        // At the socket the sleeve is still attached to the chest. Blend its
        // transverse direction before following the tangent of the bent arm.
        const free=smooth(0,.20,u);
        const nx=-ay+free*(ay-vy/norm),ny=ax+free*(vx/norm-ax);
        part.pos.setXY(j,x+side*nx,y+side*ny);
      }
      part.mesh.userData.tip.x=tx;part.mesh.userData.tip.y=ty;part.pos.needsUpdate=true;
    }
    // The shoulders and neck move as one ribcage around the seated pelvis.
    // The short blend below the ribs lets the haunch settle over planted feet.
    const carried=new THREE.Vector2();
    function carryChest(c,x,y,weight){
      const rx=x-c.hipX,ry=y-c.hipY;
      // Keep the pads on the desk while the pelvis pivots over the hocks for
      // an outside key. The shoulder, ribs and upper haunch still travel together.
      const seat=c.plantedSeat||0;
      const stance=seat ? smooth(-.03,.18,(x-c.hipX)*Math.sign(seat)) : 0;
      const heel=seat*stance*(1-smooth(c.hipY-.1,c.hipY+.12,y));
      carried.set((1-weight)*(c.haunchX-heel)+weight*(rx*c.leanCos-ry*c.leanSin+c.leanSlide),
                         weight*(rx*c.leanSin+ry*c.leanCos+c.leanSink));
      // The scapula glides over the working side of the ribs. The opposite
      // shoulder stays over its planted toes and the neck keeps its full width.
      if(c.edgeTwist){
        const socket=c.parts[0].socket;
        const shoulderBand=weight*(1-smooth(socket.y+.04,c.neck[1]+.04,y));
        const side=clamp(rx/Math.max(.12,Math.abs(socket.x-c.hipX)),-1,1);
        carried.x+=shoulderBand*side*Math.abs(c.edgeTwist)*.085;
        carried.y-=shoulderBand*side*c.edgeTwist*.065;
      }
      return carried;
    }
    function posePropReach(c,owns,cupPaw,lyingCat,headYaw,breathe,t,dt,state){
      const left=c.mouseHand;
      if(!left)return;
      if(owns || cupPaw || c.mousePhase>0 || c.cupPhase>0)
        projectContact(cupPaw||K.mouseProp.top(diff),c.mesh,left.mesh.userData.tip.z,coords);
      if(owns!==Boolean(left.gripping)){
        left.gripping=owns;left.gripChanged=t;
        if(owns){
          // Choose a seat at pickup. Once weight is on the support paw, the
          // hind feet stay there even when the switch travels the other way.
          c.gripSeat=clamp((coords.x-left.socket.x-left.x)*.33,-left.length*.44,left.length*.30);
        }
        const x=owns?coords.x-left.socket.x-left.x:0,y=owns?coords.y-left.socket.y-left.y:0;
        const distance=Math.hypot(x-left.dx,y-left.dy);
        left.gripDuration=clamp(.08+.20*distance/left.length,.13,owns?.38:.36);
        left.departX=left.dx;left.departY=left.dy;
      }
      c.mousePhase=clamp(c.mousePhase+(owns?dt/.38:-dt/.37),0,1);
      // Read the prop in drawing space, so even a custom desk layout shares the
      // distance between the foreleg and the chest. Hips and toes carry less load.
      c.cupPhase=clamp(c.cupPhase+(cupPaw?dt/.32:-dt/.32),0,1);
      // The cup is higher than the switch. Follow the reaching paw, including
      // its raised hover, and let the ribs unwind when it lets go of the cup.
      const phase=Math.max(c.mousePhase,c.cupPhase);
      if(cupPaw){c.cupX=coords.x;c.cupY=coords.y;}
      else if(c.cupPhase>0 && !owns)coords.set(c.cupX,c.cupY,0);
      const shift=phase>0?clamp((coords.x-left.socket.x-left.x)*.205,-.40,.28):0;
      const load=shift*smooth(0,.74,phase)*(1-lyingCat);
      c.mouseShift+=(load-c.mouseShift)*(1-Math.exp(-24*dt));
      if(Math.abs(load-c.mouseShift)<.0004)c.mouseShift=load;
      // The eyes lead the head. The ribs follow a sustained look, then yield
      // to the arm carrying weight. All three move about different pivots.
      c.chestLook.step(clamp(headYaw,-.55,.55),dt);
      const free=(1-smooth(0,.82,phase))*(1-lyingCat);
      const look=c.chestLook.x*free;
      const keyLoad=c.reachLean*free;
      c.edgeTwist=c.edgeBalance*free;
      const angle=-c.mouseShift*.32-keyLoad*.50-look*.086-.085*c.edgeTwist;
      c.leanSin=Math.sin(angle);c.leanCos=Math.cos(angle)-1;
      c.leanSlide=c.mouseShift*.36+keyLoad*.22+look*.11+c.keySlide*free;
      const compression=K.cat.bend.z*.11+K.cat.bend.squash*.17;
      c.leanSink=-Math.abs(c.mouseShift)*.46+(breathe*.81-compression+c.keySink)*free;
      // Carry the cheek and shoulders toward the hand around planted hips.
      c.leanSlide+=(state?.rubLean||0)*free;
      c.leanSink+=(state?.rubLift||0)*free;
      // On a wide layout the hips follow the reaching shoulder. The free
      // forepaw takes a short supporting step instead of hanging from the ribs.
      c.haunchX=c.keySeat*free;
      c.plantedSeat=c.blenderReach?c.haunchX:0;
      if(phase>0){
        // After the ribcage has rolled, carry it forward just far enough to
        // put the switch inside this breed's comfortable shoulder-to-pad span.
        const offset=carryChest(c,left.socket.x,left.socket.y,left.load);
        const dx=coords.x-left.socket.x-offset.x,dy=coords.y-left.socket.y-offset.y;
        const distance=Math.max(.001,Math.hypot(dx,dy));
        const span=left.length*1.12;
        if(distance>span){
          // Move across the desk first. Folding the whole vertical deficit
          // into the belly would flatten the cat against its seated feet.
          const ratio=span/distance,depth=Math.abs(dy);
          const keepY=Math.min(depth*(.50+.50*ratio),Math.max(.86*span,depth*ratio));
          const keepX=Math.min(Math.abs(dx),Math.sqrt(Math.max(0,span*span-keepY*keepY)));
          const follow=smooth(0,.98,phase)*(1-lyingCat);
          c.leanSlide+=(dx-Math.sign(dx)*keepX)*follow;
          c.leanSink+=(dy-Math.sign(dy)*keepY)*follow;
        }
        // Settle the pelvis over the working side, with both hind feet and
        // the tail base following it. The other front pad braces on the desk.
        const cupSeat=clamp(c.leanSlide*.66,-left.length*.35,left.length*.35);
        const planted=smooth(.025,.78,c.mousePhase);
        c.haunchX=cupSeat*c.cupPhase*(1-planted)+(c.gripSeat||0)*planted;
      }
    }
    function animate({state,link,eyes,ears,paws,tailTip,tailWeight,space,thump,lift,tailPhase,t,dt,headYaw,breathe=0,blink,cross,gaze,open,lick,blush,sleep,lie,mouse,acting,actingLeft,actingRight,cupPaw}){
      if(!current)return;
      if(link){
        acting=acting || link.cover>0;
        actingRight=actingRight || link.think>.01 || link.ring>.01 || link.sway>0;
      }
      const c=current,u=c.uniforms,dog=c.species==='dog',whale=c.species==='whale'||c.full;
      const lyingCat=c.full&&c.species==='cat'?smooth(.06,.89,lie):0;
      u.tuck.value=smooth(.04,.78,lyingCat);
      u.angry.value=cross;u.jaw.value=open;u.tongue.value=lick;u.blush.value=blush;
      for(let i=0;i<2;i++){
        const eye=eyes[i],pose=(i?u.poseR:u.poseL).value;
        const close=clamp(Math.max(blink,eye.closure||0,cross*.36),0,1);
        const radius=eye.round?.068:eye.softEye?.071:.044;
        const feline=c.full&&c.species==='cat';
        const x=feline?.54*gaze[0]:clamp(eye.pupil.position.x*2.95+gaze[0]*.06,-.30,.30);
        const y=feline?.51*gaze[1]:clamp(eye.pupil.position.y*-3+gaze[1]*.04,-.22,.22);
        pose.set(clamp(x,-.65,.65),clamp(y,-.52,.52),close,clamp(eye.pupil.scale.x/radius,.65,1.95));
      }
      const felineEars=c.species==='cat'&&c.full;
      const turns=ears.map(e=>(e.group.rotation.z+e.s*e.tilt)*(felineEars?1.30:dog?.75:.70));
      const tips=ears.map(e=>(e.group.rotation.x+.12)*(felineEars?.26:.18));
      if(felineEars){c.earTurns=turns;c.earTips=tips;}
      for(const v of limbDeltas)v.set(0,0);
      if(c.full&&c.species==='cat'){
        // On distant keys the cat shifts its weight over its hips before the arm
        // fully extends. Two simultaneous reaches share the same centre of balance.
        let sum=0,count=0,slide=0,sink=0,seat=0,balance=0;
        for(let i=0;i<c.fins.length;i++){
          const fin=c.fins[i],part=c.parts[i],paw=paws[fin.side];
          if(!paw?.key)continue;
          const edge=c.blenderReach ? paw.edgeLoad||0 : 0,age=t-paw.t0;
          // Keep the ribs loaded as the toes lift off. Unwind them while the
          // wrist folds in, rather than recoiling on the hardware key-up.
          const loaded=paw.down ? smooth(0,.77,(age+.5*dt)/paw.dur) :
            1-smooth(.045,.36,t-paw.releasedAt);
          const effort=(paw.down || age<=.18 ? 1-edge : 0)+edge*loaded;
          if(effort<=0)continue;
          projectContact(K.keyboard.keyTop(paw.key,diff),c.mesh,part.mesh.userData.tip.z,coords);
          const dx=coords.x-part.socket.x,dy=coords.y-part.socket.y;
          const distance=Math.hypot(dx,dy);
          // The Blender foreleg is folded towards the ribs at rest. It can unfold
          // for the home row before the cat needs to move its seat.
          const span=c.blenderReach?c.blenderReach.span(i,dx,edge):part.length*1.04;
          const excess=Math.max(0,1-span/Math.max(.001,distance));
          // A seated spine has limited travel. Beyond that point the paw
          // extends while the belly stays above its supporting feet.
          const shift=clamp(dx*excess,-.91*part.length,.91*part.length);
          // Rotation contributes part of the travel at the shoulder. Do not
          // translate the head and the entire breast by that distance as well.
          slide+=shift*(1-.46*edge)*effort;
          // The pads can stay planted for letter rows. Only an outer column
          // beyond that stance calls for a change of seat.
          seat+=effort*(c.blenderReach ? shift*.83*smooth(.41,.79,Math.abs(dx)) :
            .77*shift*smooth(.985,1.14,Math.abs(paw.key.x)));
          sink+=clamp(dy*excess,-.34*part.length,.08*part.length)*(1-.21*edge)*effort;
          balance+=Math.sign(dx)*edge*effort;
          sum+=(coords.x-c.project(...fin.tip)[0])*effort;count+=effort;
        }
        const support=(1-lyingCat)/Math.max(1,count);
        const tracking=1-Math.exp(-(count?32:12)*dt);
        c.keySlide+=(slide*support-c.keySlide)*tracking;
        c.keySeat+=(seat*support-c.keySeat)*tracking;
        if(!count&&Math.abs(c.keySeat)<.0005)c.keySeat=0;
        c.keySink+=(sink*support-c.keySink)*tracking;
        const targetBalance=balance*support;
        c.edgeBalance+=(targetBalance-c.edgeBalance)*tracking;
        if(Math.abs(c.edgeBalance)<.0005 && !balance)c.edgeBalance=0;
        if(!count&&Math.abs(c.keySlide)+Math.abs(c.keySink)<.0005)c.keySlide=c.keySink=0;
        const leanScale=c.blenderReach ? .095 : .23;
        const lean=count ? clamp(sum/Math.max(1,count)*leanScale,-.22,.22)*(1-lie) : 0;
        c.reachLean+=(lean-c.reachLean)*(1-Math.exp(-(count?17:10)*dt));
        if(Math.abs(lean-c.reachLean)<.0003)c.reachLean=lean;
      }
      align(c,sleep,lie);
      if(felineEars)posePropReach(c,paws.L.onMouse && lie<.025,cupPaw,lyingCat,headYaw,breathe,t,dt,state);
      let usingReach=false;
      if(c.blenderReach){
        projectContact(K.mouseProp.top(diff),c.mesh,.15,coords);
        usingReach=c.blenderReach.update(paws.L.onMouse,coords,dt,lie>.025||!!cupPaw||!!c.turn?.root.visible,!!(paws.L.key||paws.R.key));
      }
      if(c.full&&c.species==='cat'&&!c.restImage)restFlank(c,lie,t,sleep,cross,lift,space);
      if(whale){
        c.fins.forEach((fin,i)=>{
          const p=c.fins.length===1?(paws.L.key&&paws.L.down?paws.L:paws.R.key&&paws.R.down?paws.R:(paws.L.t0>paws.R.t0?paws.L:paws.R)):paws[fin.side==='R'?'R':'L'];
          const target=c.project(...fin.tip);
          if(c.parts[i].foreleg){
            const part=c.parts[i];
            part.mesh.position.copy(part.socket);
            if(lyingCat){
              projectContact(K.cat.arms[i].shoulder,c.mesh,part.mesh.userData.tip.z,coords);
              part.mesh.position.x+=(coords.x-part.socket.x)*lyingCat;
              part.mesh.position.y+=(coords.y-part.socket.y)*lyingCat;
              target[0]+=part.mesh.position.x-part.socket.x;
              target[1]+=part.mesh.position.y-part.socket.y;
            }
            const delta=carryChest(c,part.socket.x,part.socket.y,part.load);
            part.loadX=delta.x;part.loadY=delta.y;
            part.mesh.position.x+=part.loadX;part.mesh.position.y+=part.loadY;
            const returning=!part.gripping && t-part.gripChanged<part.gripDuration;
            const mouseTravel=p===paws.L && (c.mousePhase>0 || returning) && (p.onMouse || (!mouse && !acting && !actingLeft));
            part.cupReach=p===paws.L?c.cupPhase:0;
            const keyBend=p.key && (p.down||t-p.t0<.14)?smooth(.12,.60,Math.abs(c.keySlide)/part.length):0;
            part.mouseBend=Math.max(keyBend,mouseTravel?smooth(0,.8,c.mousePhase):p===paws.L?c.cupPhase:0);
            if(cupPaw && p===paws.L){
              projectContact(cupPaw,c.mesh,part.mesh.userData.tip.z,coords);
              const lift=smooth(0,.75,c.cupPhase);
              limbDeltas[i].set((coords.x-target[0])*lift,(coords.y-target[1])*lift);return;
            }
            trackForeleg(part,p,target,c,limbDeltas[i],t,dt,(mouse&&p===paws.L)||acting||(p===paws.L?actingLeft:actingRight),mouseTravel);
            return;
          }
          const aim=p.key && p.down && t-p.t0>p.dur ? K.keyboard.keyTop(p.key,diff) : p.pos;
          projectContact(aim,c.mesh,c.parts[i].mesh.userData.tip.z,coords);
          if(p.key || p.down || (mouse&&p===paws.L)||acting || (p===paws.R&&actingRight)){
            limbDeltas[i].set(clamp(coords.x-target[0],-1.96,1.96),clamp(coords.y-target[1],-1.45,1.2));
          }
        });
        if(c.tail){
          const part=c.parts[c.fins.length],d=limbDeltas[c.fins.length];
          if(part.spine){
            const rig=part.spine,rest=c.flank,fold=smooth(.12,.94,lie);
            part.mesh.position.copy(part.socket);
            const delta=carryChest(c,part.socket.x,part.socket.y,part.load);
            part.mesh.position.x+=delta.x;part.mesh.position.y+=delta.y;
            // The tail grows out of the moving pelvis, above the planted heel.
            // Leave its curl visible as the working shoulder rolls in front.
            const overTail=Math.max(0,c.edgeTwist);
            part.mesh.position.x+=overTail*(c.plantedSeat||0)*.44;
            part.mesh.position.y+=overTail*.075;
            if(fold&&rest){
              part.mesh.position.x+=(rest.tailRoot.x-part.socket.x)*fold;
              part.mesh.position.y+=(rest.tailRoot.y-part.socket.y)*fold;
              rig.restTipX=rest.tailTip.x-rest.tailRoot.x;
              rig.restTipY=rest.tailTip.y-rest.tailRoot.y+.018*Math.sin(t*1.8);
            }
            if(thump>.006&&!rig.active){
              c.mesh.localToWorld(rig.impact.copy(part.socket));
              const scale=c.mesh.getWorldScale(coords).x;
              rig.impact.x+=rig.length*scale*.76;
              // Leave visible desk between the thump and the raised back row.
              rig.impact.z=K.keyboard.group.position.z-1.08;
            }
            rig.active=thump>.006;
            const weight=Math.max(space,thump);
            let tx=part.x,ty=part.y;
            if(weight>.0001){
              if(space>thump){
                projectContact(K.keyboard.keyTop(K.keyboard.resolve('Space'),coords),c.mesh,part.mesh.userData.tip.z,diff);
              }else{
                rig.impact.y=K.keyboard.surfaceAt(rig.impact.x,rig.impact.z);
                coords.copy(rig.impact);
                coords.y+=.045;
                projectContact(coords,c.mesh,part.mesh.userData.tip.z,diff);
              }
              tx=diff.x-part.mesh.position.x;ty=diff.y-part.mesh.position.y;
            }
            const scale=1+((lookState.figureShape?.tail||1)-1)*(1-weight);
            const sway=(1-sleep)*(1-lie)*(.08*(link?.beat||0)+.13*Math.sin(tailPhase*1.37)+.053*Math.sin(tailPhase*.71)-.20*c.edgeTwist*(1-weight));
            poseTail(part,tx,ty,weight,scale,rig.active && space<=thump?lift:0,sway,space>thump,fold*(1-weight));
            // Even between two poses sharing a tip, the middle of a curled tail moves.
            d.set(1,0);
          }else{
            projectContact(space>.94?K.keyboard.keyTop(K.keyboard.resolve('Space'),coords):tailTip,c.mesh,part.mesh.userData.tip.z,diff);
            const len=((lookState.figureShape?.tail||1)-1)*(1-tailWeight);
            const tip=c.project(...c.tail.tip);
            d.set(part.x*len+clamp(diff.x-tip[0],-1.65,.55)*tailWeight,part.y*len+clamp(diff.y-tip[1],-1.52,.65)*tailWeight);
          }
        }
      }
      c.parts.forEach((part,i)=>{
        const d=limbDeltas[i],x=part.x+d.x,y=part.y+d.y;
        if(c.full&&c.species==='cat'){
          const brace=part.foreleg && part!==c.mouseHand?smooth(0,.48,Math.max(c.mousePhase,c.cupPhase)):0;
          const travel=c.anatomy?Math.max(brace,part.foreleg?lyingCat:0,smooth(.001,.032,Math.hypot(d.x,d.y))):1;
          u.displacement.value.setComponent(i,travel);
          const opacity=part.foreleg?(lookState.glove?1:travel):travel*(1-(c.restCurl||0));
          if(part.foreleg)part.mesh.renderOrder=lyingCat>.02?8:10;
          else if(part.spine)part.mesh.renderOrder=lie>.08?4:8;
          if(part.foreleg)part.mesh.material.uniforms.opacity.value=opacity;
          else part.mesh.material.opacity=opacity;
          part.mesh.visible=opacity>.001;
        }
        if(part.foreleg){
          const paw=paws[c.fins[i].side];
          const striking=paw.key && (paw.down || t<=paw.strikeHoldUntil || t-paw.t0<paw.dur+.026);
          const grip=usingReach && !striking;
          const returningKey=part.keyboardRig && !acting && Math.hypot(d.x,d.y)>.003;
          part.keyboardRig=!!(c.blenderReach && !lyingCat && !cupPaw && !paw.onMouse && (striking||returningKey));
          // Under a large one-sided load the supporting limb also needs an
          // articulated elbow. Its toes remain at their original desk point.
          const brace=c.blenderReach && !acting && !paw.onMouse && !cupPaw && !lyingCat &&
            (i===0 ? c.edgeTwist : -c.edgeTwist) > .002;
          if(grip || part.keyboardRig || brace){
            c.blenderReach.draw(i,part,grip?null:d,striking||returningKey ? paw.edgeLoad : 0);
            const support=brace ? smooth(.002,.16,Math.abs(c.edgeTwist)) : 0;
            const opacity=Math.max(part.mesh.material.uniforms.opacity.value,grip?c.blenderReach.weight:support);
            u.displacement.value.setComponent(i,opacity);
            part.mesh.material.uniforms.opacity.value=opacity;part.mesh.visible=opacity>.001;
            return;
          }
          c.blenderReach?.restore(i);
          bendForeleg(part,d);
          return;
        }
        const isTail=i===c.fins.length,angle=Math.atan2(y,x)-part.angle;
        if(part.spine)return;
        part.mesh.rotation.z=clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),isTail?-3.13:-2.55,isTail?3.13:2.55);
        const contraction=isTail&&c.full&&c.species==='cat'?.76:.22;
        const extension=clamp(Math.hypot(x,y)-part.length,-contraction*part.length,isTail?1.30:1.15);
        if(Math.abs(extension-part.extension)<.0015)return;
        part.extension=extension;
        const ex=extension*part.x/part.length,ey=extension*part.y/part.length;
        for(let j=0;j<part.pos.count;j++){
          const w=part.follow[j];part.pos.setXY(j,part.rest[3*j]+ex*w,part.rest[3*j+1]+ey*w);
        }
        part.mesh.userData.tip.x=part.x+ex;part.mesh.userData.tip.y=part.y+ey;
        part.pos.needsUpdate=true;
      });
      if(!c.turn?.root.visible)groundShadows(c,false);
      const nod=c.full?head.parent.rotation.x+.28:0,roll=c.full?head.rotation.z+c.reachLean*.65+c.mouseShift*.45:0;
      const feline=c.full&&c.species==='cat';
      const yaw=feline?clamp(headYaw*.83,-.38,.38):0;
      if(lyingCat){
        head.localToWorld(neckContact.set(0,-.26,.08));
        head.getWorldPosition(chinOnBoard);
        chinOnBoard.y=K.keyboard.surfaceAt(chinOnBoard.x,chinOnBoard.z)+.025;
        neckContact.lerp(chinOnBoard,smooth(.48,.94,lie));
        projectContact(neckContact,c.mesh,.48,napHead);
      }
      const drawRest=()=>{
        if(c.restImage&&lie<=.025&&!state?.lying&&!c.unloadRest){
          c.unloadRest=setTimeout(()=>{
            c.unloadRest=null;
            if(c===current&&!c.drawing?.activeMesh){c.drawing?.dispose();c.drawing=null;c.restImage=null;}
          },20000);
        }
        if(c.restImage&&(lie>.018||c.drawing?.activeMesh)){
          restDrawing(c).pose(lie,t,sleep,.012*Math.sin(t*1.7)+.18*cross*lift,headYaw,state);
        }
      };
      const next=[...turns,...tips,open,...(feline?[yaw,nod,roll,blink,cross,lie,c.mouseShift,c.leanSin,c.leanSlide,c.leanSink,c.haunchX,c.edgeTwist,lyingCat?napHead.x:0,lyingCat?napHead.y:0]:c.full?[...gaze,nod,roll]:[])];
      if(c.last.length && next.every((v,i)=>Math.abs(v-c.last[i])<.0015)){drawRest();placeAccessories(c,gaze);return;}
      c.last=next;
      const nodSine=Math.sin(nod),rollSine=Math.sin(roll);
      const pitch=clamp(nod*.50,-.21,.25),tilt=clamp(roll*.59,-.25,.25);
      const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(tilt),sr=Math.sin(tilt);
      for(const p of c.weights){
        let dx=0,dy=-open*p.jw*.072,dz=0;
        const shape=lookState.figureShape;
        if(shape){
          dx+=(p.x-c.neck[0])*p.upper*(shape.head/shape.girth-1);
          dy+=(p.y-c.neck[1])*p.upper*(shape.head-1);
          for(const [x,y] of p.eyeArea){dx+=x*(shape.eyes-1);dy+=y*(shape.eyes-1);}
        }
        for(let i=0;i<c.ears.length;i++){
          const w=p.ew[i];if(!w)continue;
          const angle=turns[i]*w,co=Math.cos(angle),sn=Math.sin(angle),ox=p.x-c.ears[i][0],oy=p.y-c.ears[i][1];
          dx+=ox*(co-1)-oy*sn;dy+=ox*sn+oy*(co-1);
          if(feline){
            // Pitch the shell about its base. Its tip travels through depth
            // while the fur at the hinge stays on the skull.
            const pitch=tips[i]*2.2*w;
            dz+=oy*Math.sin(pitch);dy+=oy*(Math.cos(pitch)-1);
          }else dz+=tips[i]*w;
          if(shape){dx+=ox*(shape.ears-1)*w;dy+=oy*(shape.ears-1)*w;}
        }
        if(p.upper && feline){
          // Rotate the face about the neck, then blend into the fixed chest. Eyes,
          // muzzle and ears share this transform; only the pupils track independently.
          const x=p.x+dx-c.neck[0],y=p.y+dy-c.neck[1],z=p.relief+dz;
          const xx=x*cy+z*sy,zz=z*cy-x*sy,yy=y*cp-zz*sp;
          dx+=p.upper*(xx*cr-yy*sr-x);
          dy+=p.upper*(xx*sr+yy*cr-y);
          dz+=p.upper*(y*sp+zz*cp-z);
        }else if(p.upper){
          dx+=p.upper*(gaze[0]*.084-(p.y-c.neck[1])*rollSine*.65);
          dy+=p.upper*(gaze[1]*.032+(p.x-c.neck[0])*rollSine*.65-nodSine*.16);
          dz-=p.upper*(p.x-c.neck[0])*gaze[0]*.32;
        }
        if(lyingCat){
          // The chin leads. Shorten the remaining chest down to the planted feet
          // instead of folding a strip of seated belly up through the eyes.
          const blend=lyingCat*p.napFollow;
          dx+=(napHead.x-c.neck[0]+.15*(p.x-c.neck[0])*p.upper)*blend;
          dy+=(napHead.y-c.neck[1]+.025*c.height+.16*(p.y-c.neck[1])*p.upper)*blend;
          dz+=(.48-p.z)*blend;
        }
        const d=carryChest(c,p.x+dx,p.y+dy,p.load);
        c.pos.setXYZ(p.i,p.x+dx+d.x,p.y+dy+d.y,p.z+dz);
      }
      const loaded=!!(c.leanSin||c.leanSlide||c.haunchX||c.leanSink);
      if(lyingCat||c.wasLying||loaded||c.wasLoaded){
        for(const p of c.lowerWeights){
          const w=lyingCat*p.napFollow;
          const d=carryChest(c,p.x,p.y,p.load);
          c.pos.setXYZ(p.i,p.x+d.x+w*(napHead.x-c.neck[0]),p.y+d.y+w*(napHead.y-c.neck[1]+.025*c.height),p.z+w*(.48-p.z));
        }
      }
      c.wasLoaded=loaded;
      c.wasLying=lyingCat>0;
      c.pos.needsUpdate=true;
      for(const a of c.movingAnchors){
        a.pin(a.group.position);a.group.position.z+=a.zOffset;
        const chestRoll=Math.asin(c.leanSin);
        if(a.body)a.group.rotation.z=chestRoll;
        else a.group.rotation.set(pitch,yaw,tilt+chestRoll);
      }
      c.whiskers?.place(yaw,blink,cross);drawRest();placeAccessories(c,gaze);
    }
    function groomContact(out,lick){
      if(!current?.groomPin)return false;
      current.groomPin(out);out.y+=.025*lick;
      return true;
    }
    // Complementary coverage keeps the transition at the front continuous
    // without a second silhouette showing through the fur.
    function cover(material,uniform,viewport,solid,wholeFace){
      const previous=material.onBeforeCompile;
      material.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer);shader.uniforms.turnCoverage=uniform;shader.uniforms.turnViewport=viewport;
        shader.fragmentShader='uniform float turnCoverage;uniform vec2 turnViewport;\n'+shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/,
          'void main(){vec2 screen=gl_FragCoord.xy*turnViewport;float edge=clamp((screen.y+.065*screen.x-.12)/.84,.0001,.9999);'+
          (wholeFace?'edge=mix(edge,.77,smoothstep(.53,.65,screen.y));':'')+
          (solid?'if(edge>=turnCoverage)discard;':'if(edge<turnCoverage)discard;'));
      };
      material.customProgramCacheKey=()=>'feline-turn-'+(solid?'solid':'front')+(wholeFace?'-inkpaw':'');material.needsUpdate=true;
    }
    const headTurn=new THREE.Matrix4(),bodyTurn=new THREE.Matrix4(),fromArt=new THREE.Matrix4(),offset=new THREE.Matrix4();
    function duringTurn(out){
      if(current?.turn?.root.visible)out.applyMatrix4(headTurn);
      return out;
    }
    function turnFrame(yaw,lead){
      const c=current;
      if(!c||c.species!=='cat')return;
      if(c.drawing?.activeMesh)yaw=0;
      if(!c.turn){
        if(Math.abs(yaw)<.0001)return;
        c.turn=K.makeFelineTurn(c,requested,paintEyes,paintMouth,paintCheeks);c.mesh.add(c.turn.root);c.coverage={value:0};c.turnViewport={value:new THREE.Vector2()};
        for(const mat of new Set([c.mesh,...c.parts.map(p=>p.mesh),...c.outlines,c.whiskers.mesh].map(o=>o.material)))cover(mat,c.coverage,c.turnViewport,false,requested==='inkpaw');
        for(const mat of new Set(c.turn.surfaces.map(o=>o.material)))cover(mat,c.coverage,c.turnViewport,true,requested==='inkpaw');
      }
      const away=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));
      c.coverage.value=smooth(.002,.095,away);
      c.turn.root.visible=c.coverage.value>0;
      if(c.turn.root.visible){
        // Register the two front views before the nose starts sweeping sideways.
        // Transfer from the feet to the crown with a single contiguous contour.
        const blend=smooth(.065,.38,away),signed=Math.atan2(Math.sin(yaw),Math.cos(yaw));
        const canvas=K.renderer.domElement;
        c.turnViewport.value.set(1/canvas.width,1/canvas.height);
        c.turn.pose(yaw-signed*(1-blend),lead*blend,lookState);
      }
      if(!c.turn.root.visible){groundShadows(c,false);return;}
      c.turn.root.updateWorldMatrix(true,true);
      groundShadows(c,true);
      fromArt.copy(c.mesh.matrixWorld).invert();
      const pivot=c.turn.headCenter;
      headTurn.copy(c.turn.head.matrixWorld).multiply(offset.makeTranslation(-pivot.x,-pivot.y,-pivot.z)).multiply(fromArt);
      bodyTurn.copy(c.turn.body.matrixWorld).multiply(fromArt);
      for(const [hat] of hatHomes)K.turnPose.apply(hat,headTurn);
      K.turnPose.apply(collar,bodyTurn);
      const garment=K.shopItems?.outfitAnchor.children[0];
      if(garment)garment.visible=c.coverage.value<.5;
    }
    function tailImpact(out){
      const rig=current?.parts[current.fins.length]?.spine;
      if(!rig?.active)return false;
      out.copy(rig.impact);return true;
    }
    function eyeCenter(out){
      if(!current)return false;
      (current.drawing?.amount.value>.5?current.drawing.marks.eye:current.eyePin)(out);duringTurn(out);return true;
    }
    const hatBounds=new THREE.Box3();
    function speechAnchor(out){
      if(!current)return false;
      (current.drawing?.amount.value>.5?current.drawing.marks.speech:current.speechPin)(out);duringTurn(out);
      for(const [hat] of hatHomes)if(hat.visible){
        hat.updateWorldMatrix(true,true);hatBounds.setFromObject(hat);
        if(hatBounds.isEmpty())continue;
        coords.set(clamp(out.x,hatBounds.min.x,hatBounds.max.x),hatBounds.max.y,hatBounds.min.z);
        if(viewPoint.copy(coords).project(K.camera).y>normal.copy(out).project(K.camera).y)out.copy(coords);
      }
      return true;
    }
    function angerLandmarks(center,edge) {
      if (!current) return false;
      if(current.drawing?.amount.value>.5){
        current.drawing.marks.temple(center);current.drawing.marks.edge(edge);return true;
      }
      current.temple(center);
      current.templeEdge(edge);duringTurn(center);duringTurn(edge);
      return true;
    }
    function screenBounds(){
      if(!current)return null;
      const c=current;let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      c.mesh.updateWorldMatrix(true,true);
      const include=(v)=>{
        v.project(K.camera);
        const x=(1+v.x)*innerWidth*.5,y=(1-v.y)*innerHeight*.5;
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      };
      if(c.coverage?.value>.5){
        for(const mesh of c.turn.pickable){
          const pos=mesh.geometry.attributes.position;
          for(let i=0;i<pos.count;i++)include(coords.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld));
        }
        return {left,right,top,bottom};
      }
      c.drawing?.includeBounds(include,coords);
      for(const piece of [c,...c.parts])if(piece.mesh.visible&&piece.mesh.material.visible)for(const i of piece.ink){
        const uv=piece.mesh.geometry.attributes.uv;
        if(!visibleAt(piece.mesh,uv.getX(i),1-uv.getY(i)))continue;
        include(coords.fromBufferAttribute(piece.pos,i).applyMatrix4(piece.mesh.matrixWorld));
      }
      for(const p of c.flank?.pieces||[])if(p.mesh.visible){
        for(const i of p.ink)include(coords.fromBufferAttribute(p.pos,i).applyMatrix4(p.mesh.matrixWorld));
      }
      if(c.uniforms.tuck.value>.001)for(const obj of K.cat.dragMeshes){
        if(!obj.visible||!obj.layers.test(K.camera.layers))continue;
        const pos=obj.geometry.attributes.position;
        for(let i=0;i<pos.count;i++)include(coords.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld));
      }
      return {left,right,top,bottom};
    }
    function hitRegion(hit){
      if(!current)return 'pet';
      if(hit.object===current.drawing?.activeMesh)return current.drawing.hit(hit.uv);
      if(hit.object.userData.turnHit)return hit.object.userData.turnHit;
      if(hit.object!==current.mesh)return 'drag';
      if(current.full)return 1-hit.uv.y<=current.neckUV[1]?'pet':'drag';
      if(current.species==='whale')return hit.uv.x<.40&&1-hit.uv.y<.72?'pet':'drag';
      return 'pet';
    }
    return {select,animate,outerKeyLoad,fitGarment,playPad,mouthPosition,prepareRest,prepareSide:()=>restDrawing(current)?.side?.load(),get rolling(){return current?.drawing?.side?.weight||0;},restPaw,turnFrame,eyeCenter,groomContact,tailImpact,speechAnchor,angerLandmarks,screenBounds,hitRegion,get mesh(){return current?.mesh;},get hitMeshes(){if(current?.coverage?.value>.5)return current.turn.pickable;if(current?.drawing?.activeMesh)return [current.drawing.activeMesh];return current?[current.mesh,...current.parts.map(p=>p.mesh),...(current.flank?.pieces||[]).filter(p=>p.mesh.visible).map(p=>p.mesh)]:null;},get attachmentAnchors(){return current?.attachmentAnchors;},get pending(){return pending;},get id(){return current?requested:null;},
      dispose(){disposed=true;++serial;pending=null;remove();}};
  };
})();
