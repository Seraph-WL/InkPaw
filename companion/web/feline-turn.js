// A closed, seated figure for the full-body turn. UVs on its front project the
// individual illustration; polar UVs continue the coat around the flanks and nape.
'use strict';
(() => {
  const {clamp,smooth,V}=K,pi=Math.PI;
  // Apply a world-space pose for one rendered frame. Restore local matrices
  // before the next skeleton update, so accessories retain their authored pose.
  const posed=new Map(),inverse=new THREE.Matrix4();
  K.turnPose={
    apply(node,transform){
      if(!node || !node.visible || !node.parent || posed.has(node))return;
      node.updateWorldMatrix(true,false);
      posed.set(node,{local:node.matrix.clone(),auto:node.matrixAutoUpdate});
      node.matrixAutoUpdate=false;
      node.matrix.copy(inverse.copy(node.parent.matrixWorld).invert()).multiply(transform).multiply(node.matrixWorld);
      node.matrixWorldNeedsUpdate=true;node.updateWorldMatrix(false,true);
    },
    restore(){
      for(const [node,state] of posed){node.matrix.copy(state.local);node.matrixAutoUpdate=state.auto;node.matrixWorldNeedsUpdate=true;}
      posed.clear();
    }
  };
  const palettes={
    inkpaw:['#1d191e','#f8f4f1','#130f14','#363039'],black:['#221e29','#36303c','#15121b','#47404e'],
    tuxedo:['#211e25','#f7f2ea','#17151a','#46414a'],orange:['#d88b49','#ffe0a7','#914927','#efb676'],
    grey:['#777883','#9b9ba3','#60616d','#9698a2'],white:['#eee8e9','#fffafa','#cabfc7','#faf3f2'],
    calico:['#f6e8d8','#fff5e8','#322823','#cc753d'],siamese:['#d9be9d','#eddbc3','#514039','#ad9076'],
    ragdoll:['#a88a78','#f8e7d6','#786055','#cbb09a'],devon:['#b99c8e','#e4c7af','#877069','#d1b5a5'],
    silver:['#b7b2b3','#e3dcda','#483f44','#d6d1cf'],lihua:['#b78955','#ebc89c','#4a3022','#d1aa79'],
    linuBrown:['#58341a','#896a42','#201209','#755234'],linuGold:['#54390c','#997640','#291c08','#80602b'],
    golden:['#d9a05b','#f8ddac','#ad7843','#edbd78'],shaded:['#c6c1c5','#f0e9e7','#918994','#dbd5d7'],
    maine:['#917259','#dac0a5','#4e382d','#b19275']
  };
  K.felinePalettes=palettes;
  const tabbies=new Set(['orange','silver','lihua','linuBrown','linuGold','maine']);
  function cloth(id,part,p){
    const [base,bib,mark,accent]=p,canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=256;
    const g=canvas.getContext('2d');g.scale(512/400,256/200);
    const fill=(c,d)=>{g.fillStyle=c;g.fill(new Path2D(d));};
    g.fillStyle=base;g.fillRect(0,0,400,200);
    // The bicolour ragdoll has a pale saddle between its dark ears and plume.
    // Keep the warmer seal colour on the points and carry the ruff into the back.
    if(id==='ragdoll' && part==='body'){
      g.fillStyle='#d9c5ae';g.fillRect(0,0,400,200);
      for(const x of [0,400]){
        g.save();g.translate(x,0);
        fill('#cdb6a1','M-37 4 Q-49 44 -36 81 L-40 75 Q-36 113 -23 135 L-25 124 Q-14 156 0 172 Q14 150 20 129 L20 139 Q38 106 33 78 L37 84 Q48 43 35 4Z');
        g.restore();
      }
    }
    // x=200 is the face, x=0 and x=400 meet on the spine.
    for(const offset of [0,400]){
      g.save();g.translate(offset,0);
      if(tabbies.has(id)){
        const head=part==='head',count=head?3:id==='silver'?4:6;
        fill(mark,head?'M-11 -4 Q-15 42 -8 78 Q-3 95 0 110 Q4 86 10 66 Q12 23 11 -4Z':
          'M-9 -2 Q-16 35 -9 79 T-7 145 Q-5 173 0 196 Q5 165 8 134 T10 69 Q15 28 10 -2Z');
        for(const side of [-1,1]){
          g.save();g.scale(side,1);
          for(let j=0;j<count;j++){
            const slope=id==='silver'?1.24:id==='orange'?.78:1, shift=side===1?3:0;
            const y=12+j*(head?35:28)+shift+(j%3)*2,length=((head?69:98)+(j%3)*9)*slope;
            g.save();g.translate(0,y);g.scale(length/100,head?.68:1);
            fill(mark,'M-3 0 C24 -2 45 4 62 15 S87 34 100 29 C88 38 73 30 59 22 S27 9 -3 11Z');
            if(id==='silver'||id==='linuBrown')fill(mark,'M48 13 Q66 17 75 14 Q68 22 59 21Z');
            g.restore();
          }g.restore();
        }
      }else if(id==='calico'){
        fill(accent,'M-88 -10 Q-94 15 -69 34 Q-56 44 -39 42 Q-45 62 -23 67 Q-6 67 1 55 Q14 64 22 46 Q40 32 30 12 L21 -10Z');
        fill(mark,'M-32 120 Q-46 93 -23 83 Q-1 75 15 95 Q39 81 65 100 Q81 113 74 129 Q57 157 32 151 Q13 167 -7 151 Q-23 149 -32 120Z');
      }else if(id==='golden'||id==='shaded'){
        fill(accent,'M-43 -4 Q-28 37 -36 54 L-24 45 Q-25 91 -13 114 L-10 92 Q-1 154 6 157 Q17 122 19 84 L27 96 Q31 58 30 40 L40 51 Q33 17 46 -4Z');
      }else if(id==='devon'){
        for(let y=12;y<195;y+=28){
          g.save();g.translate(0,y);
          fill(accent,'M-95 11 Q-73 -1 -51 8 T-10 7 Q7 -2 27 8 T70 10 Q80 4 88 9 Q72 10 65 15 Q48 21 25 13 T-13 13 Q-31 22 -53 14 T-95 11Z');
          g.restore();
        }
      }
      if(!tabbies.has(id)&&id!=='calico'&&id!=='devon'){
        g.globalAlpha=id==='inkpaw'||id==='black'?.23:.36;
        for(const side of [-1,1]){
          g.save();g.scale(side,1);
          if(part==='head')fill(accent,'M13 42 Q36 44 56 60 Q45 57 37 55 Q47 63 53 70 Q26 56 13 42Z');
          else fill(accent,'M29 128 Q46 105 69 99 Q54 108 50 115 Q62 111 68 111 Q48 117 29 136Z');
          g.restore();
        }
      }
      // Scapulae taper into the spine, while the haunch curves towards
      // the knee. A few flat ink shapes stay readable at desktop size.
      for(const side of [-1,1]){
        g.save();g.scale(side,1);
        const longhair=id==='ragdoll'||id==='maine';
        g.fillStyle=accent;g.globalAlpha=longhair?.53:.31;
        const shape=d=>g.fill(new Path2D(d));
        if(part==='body'){
          shape('M13 38 Q34 42 49 58 Q39 52 32 50 L37 56 Q25 48 13 38Z');
          shape('M66 140 Q59 127 45 122 Q62 123 72 140 Q71 150 67 156 Q69 145 66 140Z');
        }
        if(longhair){
          g.fillStyle=part==='head'?'#d8c4af':(id==='ragdoll'?'#f0e1cd':bib);
          g.globalAlpha=part==='head'?.51:.68;
          if(part==='head'){
            shape('M12 106 Q20 118 35 125 L30 118 Q40 127 53 129 Q38 131 26 123 L30 130 Q17 120 12 106Z');
            shape('M40 144 Q49 150 64 148 L58 152 Q69 151 81 144 Q69 157 47 158 L51 155 Q44 151 40 144Z');
          }else{
            shape('M9 54 Q24 60 31 74 L31 66 Q43 77 48 86 Q39 83 35 80 L37 87 Q23 72 9 54Z');
            shape('M48 87 Q65 95 75 111 L74 101 Q84 112 88 125 Q77 118 71 112 L74 121 Q65 108 48 87Z');
          }
        }
        g.restore();
      }
      g.restore();
    }
    if(id==='inkpaw'){
      // The nape, shoulder blades and folded haunches use the same flat ink
      // values as the seated illustration. The bib stops at the brisket.
      for(const seam of [0,400])for(const sign of [-1,1]){
        g.save();g.translate(seam,0);g.scale(sign,1);
        if(part==='head'){
          fill('#2d2329','M0 19 Q31 14 64 41 Q51 26 41 21 Q65 27 78 43 Q56 14 22 11 L0 12Z');
          fill('#31262c','M19 138 Q42 138 64 119 Q57 131 44 137 L51 136 Q38 145 21 147Z');
          fill('#221a20','M0 174 Q33 178 68 149 Q49 179 20 183 L0 183Z');
        }else{
          fill('#3b3036','M8 22 C29 23 57 43 67 69 Q55 48 41 44 Q50 53 51 58 Q35 39 17 35Z');
          fill('#44373e','M31 161 C18 145 17 129 23 116 C31 99 46 92 59 94 C45 96 34 106 29 120 C23 135 26 151 34 161Z');
          fill('#251c22','M6 184 C28 182 52 181 72 166 Q52 188 13 189 L0 188Z');
        }
        g.restore();
      }
    }
    if(part==='body'){
      if(['inkpaw','tuxedo','ragdoll','maine','siamese','calico','white','golden','shaded'].includes(id)){
        const mantle=id==='ragdoll'||id==='maine';
        fill(bib,mantle?'M0 -4 H400 V46 Q360 39 332 61 L326 31 Q308 49 292 54 L293 47 Q268 75 253 83 L254 76 Q233 108 201 132 Q163 108 145 78 L147 87 Q121 69 110 47 L108 57 Q78 41 69 29 Q39 40 0 46Z':
          'M96 -6 Q105 26 125 39 Q138 68 150 110 Q166 143 198 165 Q229 152 246 115 Q259 81 271 49 Q288 24 304 -6Z');
      }

    }else if(part==='head'){
      if(id==='ragdoll'||id==='maine'){
        fill(bib,'M0 177 Q18 178 32 167 L28 175 Q53 171 68 154 L65 163 Q87 156 104 151 Q145 159 198 160 Q255 154 299 151 Q318 154 337 169 L334 159 Q352 172 374 177 L370 170 Q386 178 400 177 V201 H0Z');
      }
      for(const [dx,side] of [[0,1],[400,-1]]){
        g.save();g.translate(dx,0);g.scale(side,1);
        g.globalAlpha=tabbies.has(id)?.21:.49;
        fill(accent,'M30 54 Q36 57 45 62 Q60 63 70 57 Q63 67 47 67 L51 71 Q38 68 30 54Z');
        g.globalAlpha=tabbies.has(id)?.18:.34;
        fill(accent,'M16 142 Q31 136 42 125 Q37 136 29 141 L36 139 Q27 146 16 149Z');
        g.restore();
      }
      if(['inkpaw','tuxedo','siamese','ragdoll','maine','calico'].includes(id)){
        const seal=id==='siamese',light=seal?mark:bib;
        fill(light,'M101 139 Q136 126 161 132 Q188 120 205 120 Q240 114 296 142 Q273 164 265 200 H137 Q129 167 101 139Z');
      }
    }
    const tex=new THREE.CanvasTexture(canvas);tex.wrapS=THREE.RepeatWrapping;return tex;
  }
  function curve(stops,t){
    for(let i=1;i<stops.length;i++)if(t<=stops[i][0]){
      const a=stops[i-1],b=stops[i],s=clamp((t-a[0])/(b[0]-a[0]),0,1);
      return a[1]+(b[1]-a[1])*s;
    }
    return stops[stops.length-1][1];
  }
  // Each longhair lock grows out of the coat and tapers back under the next.
  function furLock(t,tip,length){
    return smooth(tip-length,tip,t)*(1-smooth(tip,tip+length*.24,t));
  }
  K.makeFelineTurn=function(c,id,eyeShader,mouthShader,cheekShader){
    const meta=c.meta,root=new THREE.Group(),head=new THREE.Group(),body=new THREE.Group(),feet=[],ears=[];
    const inkpaw=id==='inkpaw';
    const width=c.width,pal=palettes[id],m=meta.mouth,n=meta.neck,foot=meta.foot;
    const eyeY=(meta.eyes[0][1]+meta.eyes[1][1])*.5,cx=(meta.eyes[0][0]+meta.eyes[1][0])*.5;
    const span=meta.eyes[1][0]-meta.eyes[0][0],long=['ragdoll','maine'].includes(id);
    const project=c.project,point=(u,v,z)=>{const [x,y]=project(u,v);return V(x,y,z*width);};
    const at=(u,v)=>c.alpha[clamp(Math.round(v*151),0,151)*152+clamp(Math.round(u*151),0,151)];
    let top=eyeY;while(top>.008&&at(cx,top)>.0)top-=1/300;
    let edge=cx;while(edge>.04&&at(edge,eyeY)>110)edge-=.004;
    const hr=clamp(cx-edge,span*1.32,span*1.85),chin=meta.chin?.[1]||n[1];
    const headCenter=point(cx,(top+chin)*.51,.025),pivot=point(foot[0],foot[1],-.03);
    root.position.copy(pivot);root.add(body,head);body.position.copy(pivot).multiplyScalar(-1);
    head.position.copy(headCenter).sub(pivot);
    const surfaces=[],owned=[],tex={head:cloth(id,'head',pal),body:cloth(id,'body',pal)};
    
    const frontStamp={value:1};
    const jawVertex=`
      #ifdef HEAD
      attribute vec2 jawOffset;uniform float jaw;
      #endif
      vec3 seatedPosition(vec3 p){
        #ifdef HEAD
        p.yz+=jawOffset*jaw;
        #endif
        return p;
      }
    `;
    const registration=inkpaw?'attribute vec2 seatUV;varying vec2 seat;':'';
    const vertex=jawVertex+registration+'attribute vec2 frontUV;varying vec2 atlas,front;varying vec3 normalEye;void main(){'+(inkpaw?'seat=seatUV;':'')+'atlas=uv;front=frontUV;normalEye=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(seatedPosition(position),1.);}';
    function outline(color,size,withJaw=false){
      const mat=new THREE.ShaderMaterial({side:THREE.BackSide,defines:withJaw?{HEAD:1}:{},uniforms:{jaw:c.uniforms.jaw,outlineTone:{value:new THREE.Color(color)}},
        vertexShader:jawVertex+'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(seatedPosition(position)+normalize(normal)*'+size.toFixed(4)+',1.);}',
        fragmentShader:'uniform vec3 outlineTone;void main(){gl_FragColor=vec4(outlineTone,1.);}'});
      owned.push(mat);return mat;
    }
    const inkEdge=outline('#554641',inkpaw?.016:.013),paperEdge=outline(inkpaw?'#fff8ef':'#fcf3e1',inkpaw?.039:.026);
    const headOutline=[outline(inkpaw?'#fff8ef':'#fcf3e1',inkpaw?.039:.026,true),outline('#554641',inkpaw?.016:.013,true)];
    function skin(part,source,frontAmount=1,base=pal[0]){
      const u=c.uniforms;
      const uniforms={...u,art:{value:source},...(inkpaw?{frontStamp}:{}),mapAround:{value:part==='head'?tex.head:tex.body},baseTone:{value:new THREE.Color(base)},
        marking:{value:new THREE.Color(pal[2])},stocking:{value:new THREE.Color(pal[1])},frontAmount:{value:frontAmount},garment:{value:0},earSide:{value:0},noseLevel:{value:m[1]-(id==='inkpaw'?.033:.029)},earA:{value:new THREE.Vector4(...meta.ears[0])},earB:{value:new THREE.Vector4(...meta.ears[1])},oblique:{value:0},center:{value:new THREE.Vector4(cx,eyeY,span,top)},pawTint:{value:new THREE.Color()},customPaw:{value:0}};
      const frag=(inkpaw?'uniform float frontStamp;varying vec2 seat;':'')+`uniform sampler2D art,mapAround;uniform vec3 baseTone,marking,stocking,furTo,furFrom,colorL,colorR,lidL,lidR,mouth,pawTint;uniform vec4 eyeL,eyeR,poseL,poseR;uniform vec2 eyePaint;uniform vec4 center,earA,earB;uniform float garment,blush,jaw,tongue,noseLevel,earSide,oblique,frontAmount,changeFur,shine,angry,customPaw;varying vec2 atlas,front;varying vec3 normalEye;`+eyeShader+mouthShader+cheekShader+`
      float earFootprint(vec2 p,vec4 ear){
        float t=clamp((p.y-ear.y)/max(.008,ear.w-ear.y),0.,1.);
        float spread=center.z*(.15+.52*t);
        float x=mix(ear.x,ear.z,t);
        return (1.-smoothstep(spread,spread+.021,abs(p.x-x)))*(1.-smoothstep(ear.w-.022,ear.w+.016,p.y));
      }
      void main(){
        float side=cos((atlas.x-.5)*6.2831853);vec2 at=front;
        #ifdef HEAD
          // The near eye lies on the temple at profile. Expand the face's
          // UV coverage around the cheek while keeping the blaze over the nose.
          float angle=(atlas.x-.5)*6.2831853;
          float az=abs(angle);
          float orbit=1.-smoothstep(center.y+.024,noseLevel+.002,at.y);
          float temple=center.x+sign(angle)*center.z*(.405*az+.065*az*az);
          at.x=mix(at.x,temple,orbit*oblique);
        #endif
        vec4 paper=paint(at);vec3 coat=texture2D(mapAround,vec2(atlas.x,1.-atlas.y)).rgb;
        #ifdef EAR
          coat=baseTone;
          float inner=smoothstep(.48,.77,side)*smoothstep(.19,.37,atlas.y)*(1.-smoothstep(.68,.84,atlas.y));
          coat=mix(coat,mix(baseTone,vec3(.81,.57,.55),.58),inner);
        #endif
        #ifdef HIND
          float toes=smoothstep(.81,.86,atlas.y)*(.82+.18*smoothstep(-.35,.55,side));
          coat=mix(baseTone,stocking,SOCK*toes);coat=mix(coat,marking,POINTS*smoothstep(.5,.83,atlas.y));
        #endif
        #ifdef FOOT
          coat=mix(baseTone,stocking,SOCK*(LONGSOCK==1.?1.:smoothstep(.60,.79,atlas.y)));
          coat=mix(coat,marking,POINTS*smoothstep(.39,.87,atlas.y));
          coat=mix(coat,marking,LEGSTRIPE*(1.-smoothstep(.018,.035,abs(atlas.y-.52))) *.63);
        #endif
        #ifdef HEAD
          // The bib rises into the muzzle and slopes back toward the throat.
          // Carry that marking around the mandible instead of projecting the
          // printed whiskers and silhouette of the frontal sticker onto the temple.
          #ifdef BIB
            float jawAngle=abs(angle);
            float cheekLine=mix(noseLevel-.030,noseLevel+.065,smoothstep(.40,2.05,jawAngle));
            float cheek=smoothstep(cheekLine-.006,cheekLine+.007,front.y)
              *(1.-smoothstep(1.70,2.35,jawAngle));
            coat=mix(coat,mix(baseTone,stocking,cheek),1.-smoothstep(1.80,2.45,jawAngle));
          #endif
          paper=eye(paper,at,eyeL,poseL,colorL,lidL,eyePaint.x);paper=eye(paper,at,eyeR,poseR,colorR,lidR,eyePaint.y);
        #endif
        float guard=min(min(paint(at+vec2(.016,0.)).a,paint(at-vec2(.016,0.)).a),min(paint(at+vec2(0.,.012)).a,paint(at-vec2(0.,.012)).a));
        float weight=smoothstep(.18,.56,side)*smoothstep(.45,.97,min(paper.a,guard))*frontAmount;
        #ifdef HEAD
          float earImage=(1.-smoothstep(center.w+.016,center.y-.037,at.y))*smoothstep(.46,.91,abs(at.x-center.x)/center.z);
          earImage=max(earImage,oblique*(1.-smoothstep(center.w+.015,center.y-.048,at.y)));
          weight=max(weight,oblique*smoothstep(-.04,.34,side)*smoothstep(.55,.95,guard));
          earImage=max(earImage,max(earFootprint(at,earA),earFootprint(at,earB)));
          weight*=1.-earImage;
          // Past the temple the printed frontal edge would leave a second
          // outline suspended on the solid head. Hand over to its wraparound coat.
          float templeBlend=1.-smoothstep(.99,1.43,abs(angle));
          #ifdef BIB
            float underEye=smoothstep(center.y+.017,noseLevel+.001,front.y);
            float muzzleBlend=1.-smoothstep(.42,1.16,abs(angle));
            templeBlend=mix(templeBlend,muzzleBlend,underEye);
          #endif
          weight*=mix(1.,templeBlend,oblique);
          // Eye paint wraps over the near brow. The broad cheek and the back of
          // the head still use their own coat instead of a stretched front view.
          float orbital=min(length((at-eyeL.xy)/eyeL.zw),length((at-eyeR.xy)/eyeR.zw));
          weight=max(weight,oblique*(1.-smoothstep(1.05,1.37,orbital))*(1.-smoothstep(1.54,1.83,abs(angle))));

          weight*=1.-oblique*smoothstep(noseLevel+.040,noseLevel+.077,front.y);
        #endif
        #ifdef BODY
          // The nape overlaps the skull inside the model; it never carries the
          // chin or the mouth printed on the seated source.
          weight*=smoothstep(.19,.34,atlas.y);
        #endif
        vec3 color=mix(coat,paper.rgb,weight);
        #if defined(INKPAW) && defined(HEAD)
          // Ink the oblique face on the curved head. A projected frontal eye
          // and both whisker pads would stretch over the temple in profile.
          float bearing=abs(angle);
          float profile=smoothstep(.23,.93,oblique);
          vec3 black=vec3(.100,.074,.087),cream=vec3(.979,.946,.940);
          float profileCheek=noseLevel-.026+.091*smoothstep(.25,1.76,bearing);
          profileCheek+=.004*sin(17.*bearing)*smoothstep(1.25,1.79,bearing);
          float muzzle=smoothstep(profileCheek-.002,profileCheek+.002,front.y)*(1.-smoothstep(1.88,2.16,bearing));
          float blazeWidth=.035+.24*smoothstep(center.w+.065,noseLevel,front.y);
          float blaze=(1.-smoothstep(blazeWidth-.014,blazeWidth+.014,abs(angle-.045)))
             *smoothstep(center.w+.045,center.w+.080,front.y);
          vec3 illustrated=mix(black,cream,max(blaze,muzzle));
          // A half-lidded golden eye with a round pupil follows the same gaze
          // and lid as the frontal ink. Its corners stay in the same socket.
          vec4 ep=angle<0.?poseL:poseR;
          float ex=(bearing-mix(.365,.86,profile))/mix(.18,.32,profile),ey=(front.y-center.y)/eyeL.w;
          float ellipse=sqrt(max(0.,1.-ex*ex));
          float blink=smoothstep(.08,.98,ep.z);
          float upper=.08-.81*ellipse+.14*ex,lower=.10+1.00*ellipse+.14*ex;
          upper=mix(upper,lower-.075,blink);
          float socket=smoothstep(upper-.16,upper-.025,ey)*(1.-smoothstep(lower+.04,lower+.16,ey))*(1.-smoothstep(.97,1.03,abs(ex)));
          float iris=smoothstep(upper,upper+.085,ey)*(1.-smoothstep(lower-.075,lower,ey))*(1.-smoothstep(.91,1.,abs(ex)))*(1.-blink);
          illustrated=mix(illustrated,vec3(.059,.040,.048),socket);
          vec3 gold=mix(vec3(.80,.69,.35),angle<0.?colorL:colorR,angle<0.?eyePaint.x:eyePaint.y);
          illustrated=mix(illustrated,gold,iris);
          vec2 pupil=vec2((ex+.10+ep.x*.33)/(.41*ep.w),(ey+.12-ep.y*.34)/.65);
          illustrated=mix(illustrated,vec3(.052,.037,.041),iris*(1.-smoothstep(.90,1.03,length(pupil))));
          float glint=1.-smoothstep(.12,.23,length(pupil-vec2(-.30,-.41)));
          illustrated=mix(illustrated,cream,glint*iris);
          float orbitInk=smoothstep(.008,.14,oblique)*(1.-smoothstep(1.25,1.95,abs(ey)))*smoothstep(.10,.18,bearing)
            *(1.-smoothstep(1.47,1.72,bearing));
          float chinInk=smoothstep(.07,.32,oblique)*smoothstep(center.y-eyeL.w,center.y+.022,front.y);
          color=mix(color,illustrated,max(max(profile,orbitInk),chinInk)*(1.-smoothstep(1.96,2.47,bearing)));
        #endif
        #ifdef EAR
          float outer=smoothstep(.36,.88,-side);
          float ridge=1.-smoothstep(.06,.24,abs(sin((atlas.x-.5)*6.283)-earSide*(.60*atlas.y-.18)));
          vec3 cartilage=mix(baseTone,vec3(.65,.52,.49),.33);
          color=mix(color,cartilage,ridge*outer*smoothstep(.09,.29,atlas.y)*(1.-smoothstep(.67,.92,atlas.y)));
          #ifdef CURL
          float tilt=earSide*sin((atlas.x-.5)*6.2831853);
          float ribbon=atlas.y-.56+.24*tilt;
          float facing=smoothstep(.12,.64,cos((atlas.x-.5)*6.283-earSide*.68));
          float pink=smoothstep(-.22,-.13,ribbon)*(1.-smoothstep(.09,.16,ribbon))*facing;
          float folded=smoothstep(.065,.12,ribbon)*(1.-smoothstep(.19,.24,ribbon))*facing;
          color=mix(mix(baseTone,color,outer),vec3(.86,.62,.65),pink);color=mix(color,vec3(.96,.90,.87),folded);
          #else
          // Keep the inner shell visible when the head crosses straight ahead.
          // The ear's back uses its coat colour and occludes the far shell.
          float bowl=side-.69-.19*pow((atlas.y-.51)*2.7,2.);
          color=mix(color,mix(baseTone,vec3(.94,.67,.67),.81),smoothstep(.005,.055,bowl)*smoothstep(.13,.30,atlas.y)*(1.-smoothstep(.69,.91,atlas.y)));
          #endif
        #endif
        color=mix(color,furTo*(.68+.32*luma(color)),changeFur*(1.-smoothstep(.14,.43,distance(color,furFrom))));
        #ifdef FOOT
          color=mix(color,pawTint,smoothstep(.68,.85,atlas.y)*customPaw);
        #endif
        #ifdef HEAD
          // The nose is a patch on the curved bridge. Its wings wrap onto
          // the flanks so the same nose reads in both a front and a profile.
          if(side>.12 && blush>.01){
            color=cheekInk(color,at,eyeL,-1.,blush*smoothstep(.12,.42,side));
            color=cheekInk(color,at,eyeR,1.,blush*smoothstep(.12,.42,side));
          }
          float nv=(front.y-noseLevel)/.015;
          float breadth=.46*sqrt(max(0.,1.-nv*nv))*(1.-.24*nv);
          float leather=(1.-smoothstep(breadth-.04,breadth+.01,abs(angle)))*(1.-smoothstep(.90,1.,abs(nv)));
          vec3 pigment=paint(vec2(mouth.x,noseLevel+.002*nv)).rgb;
          #ifdef INKPAW
            pigment=vec3(.090,.058,.069);
          #endif
          #ifdef INKPAW
            color=mix(color,pigment,leather*smoothstep(.07,.32,oblique));
          #else
            color=mix(color,pigment,leather*oblique);
          #endif
          float cheekArc=abs(angle)/.61;
          float lipY=noseLevel+.031+.006*sin(3.14159*cheekArc)-.006*cheekArc;
          float line=(1.-smoothstep(.0014,.0036,abs(front.y-lipY)))*smoothstep(.03,.17,cheekArc)*(1.-smoothstep(.72,1.,cheekArc));
          color=mix(color,mix(color,vec3(.24,.19,.19),.73),line*oblique);
          // The lip wraps around both whisker pads. The far side of the skull
          // never samples the duplicated frontal UVs for an open mouth.
          vec2 lip=vec2(mix((front.x-mouth.x)/mouth.z,angle*1.81,oblique),(front.y-mouth.y)/mouth.z);
          if(side>.18)color=paintMouth(color,lip,jaw,tongue);
          #ifdef INKPAW
            float lowerJaw=mouth.y+.064-.036*smoothstep(.06,1.70,abs(angle))+.009*jaw;
            float chinLine=(1.-smoothstep(.0011,.0041,abs(front.y-lowerJaw)))
                *(1.-smoothstep(1.55,2.16,abs(angle)));
            color=mix(color,vec3(.121,.087,.099),chinLine);
          #endif

        #endif
        #ifdef BODY
        if(garment>.5){
          float bearing=abs((atlas.x-.5)*6.28318),v=atlas.y;
          if(garment<1.5){
            float strap=(1.-smoothstep(.045,.087,abs(bearing-(.78-.28*v))))*smoothstep(.12,.17,v)*(1.-smoothstep(.33,.37,v));
            float bib=(1.-smoothstep(.85,1.02,bearing))*smoothstep(.31,.33,v)*(1.-smoothstep(.66,.68,v));
            float tie=smoothstep(.46,.48,v)*(1.-smoothstep(.49,.51,v));
            color=mix(color,vec3(.46,.62,.45),max(bib,tie));color=mix(color,vec3(.97,.90,.74),strap);
            float pocket=(1.-smoothstep(.34,.39,bearing))*smoothstep(.43,.45,v)*(1.-smoothstep(.58,.60,v+.04*bearing));
            color=mix(color,vec3(.88,.67,.36),pocket);
          }else{
            float hem=.38+.12*smoothstep(.8,2.9,bearing)+.065*(1.-smoothstep(0.,.68,bearing));
            float panel=smoothstep(.13,.17,v)*(1.-smoothstep(hem,hem+.016,v));
            color=mix(color,vec3(.27,.40,.52),panel);
            color=mix(color,vec3(.97,.92,.78),panel*(1.-smoothstep(.008,.018,abs(v-hem+.040))));
          }
        }
        #endif
        vec3 n=normalize(normalEye);
        float light=dot(n,normalize(vec3(-.46,.65,.63)));
        float shade=1.-smoothstep(-.18,.32,light),gloss=smoothstep(.78,.94,light);
        color=mix(color,color*(1.-.075*shade)+vec3(.012,.010,.012)*gloss,1.-.72*weight);
        #ifdef HEAD
          float dark=1.-smoothstep(.10,.36,luma(color));
          color+=vec3(.020,.017,.020)*smoothstep(.36,.71,light)*dark*(1.-weight);
        #endif
        float rim=1.-smoothstep(.07,.20,abs(n.z));
        #ifdef INKPAW
          // Keep the outer fur flat, like the portrait's ink-and-paper edge.
          color=mix(color,marking,rim*.28);
        #else
          color=mix(color,marking*.72,rim*.63);
        #endif
        #if defined(INKPAW) && defined(HEAD)
          // The face turns as one drawing. Keep the chin registered to the
          // original portrait without stamping its flat ears onto the skull.
          if(frontStamp>.0){
            vec4 stamp=paint(seat);
            stamp=eye(stamp,seat,eyeL,poseL,colorL,lidL,eyePaint.x);
            stamp=eye(stamp,seat,eyeR,poseR,colorR,lidR,eyePaint.y);
            float middle=1.-smoothstep(.65,1.13,abs(seat.x-center.x)/center.z);
            float brow=smoothstep(center.w+.033,center.w+.10,seat.y);
            color=mix(color,stamp.rgb,frontStamp*middle*brow*smoothstep(.55,.95,stamp.a));
          }
        #endif
        gl_FragColor=vec4(color,1.);
      }`;
      const sock=['inkpaw','tuxedo','ragdoll','calico','maine','white'].includes(id);
      const mat=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:frag,uniforms,defines:{[part.toUpperCase()]:1,...(inkpaw?{INKPAW:1}:{}),...(['inkpaw','tuxedo','ragdoll'].includes(id)?{BIB:1}:{}),...(part==='ear'&&id==='inkpaw'?{CURL:1}:{}),SOCK:sock?'1.':'0.',POINTS:id==='siamese'?'1.':'0.',LONGSOCK:['inkpaw','tuxedo','ragdoll','white'].includes(id)?'1.':'0.',LEGSTRIPE:tabbies.has(id)?'1.':'0.'}});
      owned.push(mat);return mat;
    }
    // Each cross section closes round its own axis. Front UVs sample the pet
    // drawing in rest coordinates even as the head, ears and legs turn separately.
    function surface(name,parent,material,evalPoint,center,rows=38,cols=72,edged=true){
      const positions=[],uv=[],front=[],seatUV=[],index=[],jawOffset=[];
      for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
        const t=i/rows,s=j/cols,a=(s-.5)*2*pi,q=evalPoint(t,a);
        const pos=point(q[0],q[1],q[2]).sub(center);
        positions.push(pos.x,pos.y,pos.z);if(inkpaw)seatUV.push(q[0],q[1]);uv.push(s,t);front.push(q[3]??q[0],q[4]??q[1]);
        if(name==='turnSkull'){
          const lip=(q[4]-m[1])/m[2],frontFace=smooth(.10,.85,Math.cos(a));
          const hinge=smooth(-.14,1.4,lip)*frontFace;
          const hollow=Math.exp(-(((lip-.50)/.50)**2))*frontFace;
          jawOffset.push(-c.height*.047*hinge,-width*(.062*hollow+.013*hinge));
        }
        if(i<rows&&j<cols){const k=i*(cols+1)+j;index.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);}
      }
      const geo=new THREE.BufferGeometry();
      if(inkpaw)geo.setAttribute('seatUV',new THREE.Float32BufferAttribute(seatUV,2));
      if(jawOffset.length)geo.setAttribute('jawOffset',new THREE.Float32BufferAttribute(jawOffset,2));
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.setAttribute('frontUV',new THREE.Float32BufferAttribute(front,2));geo.setIndex(index);geo.computeVertexNormals();
      const mesh=new THREE.Mesh(geo,material);mesh.name=name;parent.add(mesh);surfaces.push(mesh);
      if(edged){
        const edges=name==='turnSkull'?headOutline:inkpaw&&name.startsWith('turnHind')?[inkEdge]:[paperEdge,inkEdge];
        for(const mat of edges){
          const line=new THREE.Mesh(geo,mat);parent.add(line);surfaces.push(line);
        }
      }
      return mesh;
    }
    const torso=skin('body',c.uncovered||c.texture),face=skin('head',c.texture);
    const legMat=skin('foot',c.texture,0),hindMat=skin('hind',c.texture,0);
    const legs=[];
    const zero=V(),floor=foot[1]-.012,bodyTop=n[1]-(inkpaw?.054:.12),hipWidth=clamp(hr*(long?1.32:1.28),.30,.40);
    const torsoPoint=(t,a)=>{
      const r=curve([[0,.08],[.08,.49],[.20,.70],[.38,.80],[.54,.81],[.70,.94],[.81,1],[.91,.89],[.97,.68],[1,.27]],t);
      const haunch=Math.sin(pi*t*.82),rad=hipWidth*r*(long?.80+.20*smooth(.13,.41,t):.70+.30*smooth(.13,.41,t));
      // The collar of a longhair breaks the silhouette in layered locks over
      // the shoulder. Offset the actual surface, so the far side occludes.
      const fall=long?(.018*Math.exp(-((t-.20)**2)/.008)+.010*Math.exp(-((t-.38)**2)/.012)):0;
      const side=Math.abs(a);
      const locks=furLock(t,.23,.14)*Math.exp(-((side-1.67)**2)/.14)+furLock(t,.34,.13)*Math.exp(-((side-2.10)**2)/.12);
      const lock=fall*(.5+.5*Math.cos(9*a+t*11))**2+(long?(id==='maine'?.016:.009)*locks:0);
      // The sternum sits over the front toes. The pelvis sits behind it;
      // the outline follows the nape into the withers and then the folded hock.
      const spine=.13-(inkpaw?.28:.34)*smooth(.08,.82,t)-(inkpaw?.039*(1-smooth(.13,.52,t)):0);
      const depth=(rad+lock)*(.76+.17*haunch);
      return [foot[0]+Math.sin(a)*(rad+lock),bodyTop+(floor-bodyTop)*t,spine+Math.cos(a)*depth];
    };
    surface('turnBody',body,torso,torsoPoint,zero);
    // Three independently drawn sections through the skull. Separate the dome,
    // the brow-to-nose break and the jaw from the round back of the head.
    const wedge=id==='siamese'||id==='devon',round=['inkpaw','grey','white','golden','shaded','orange'].includes(id);
    const skullTop=top-(round?.023:long?.026:.019),skullBottom=chin+(long?.030:round?.022:.018);
    const depth=hr*(wedge?1.04:long?.99:.94);
    const section=[
      // height, half width, back and front extents in units of a cheek radius
      [0,.001,-.16,-.16],[.035,.37,-.47,.17],[.10,.61,-.69,.39],
      [.22,.81,-.88,.61],[.36,.94,-.99,.73],[.49,1,-1.02,.74],
      [.60,1.01,-1.00,.70],[.70,.97,-.91,.86],[.79,.88,-.75,.89],
      [.88,.72,-.55,.86],[.955,.49,-.28,.66],[1,.001,.24,.24]
    ];
    // A monotone Hermite section has a horizontal tangent at the widest part,
    // without the shelves that linear slices leave on a back-lit silhouette.
    function sectionAt(t,column){
      let i=1;while(i<section.length-1 && section[i][0]<t)i++;
      const a=section[i-1],b=section[i],h=b[0]-a[0],u=clamp((t-a[0])/h,0,1);
      const slope=(p,q)=>(q[column]-p[column])/(q[0]-p[0]);
      const gradient=(l,r)=>l*r<=0?0:2*l*r/(l+r);
      const m=slope(a,b),m0=i>1?gradient(slope(section[i-2],a),m):m;
      const m1=i<section.length-1?gradient(m,slope(b,section[i+1])):m;
      return a[column]+(b[column]-a[column])*u*u*(3-2*u)+h*u*(1-u)*(m0*(1-u)-m1*u);
    }
    const level=y=>clamp((y-top)/(chin-top),0,1);
    const radiusAt=y=>hr*sectionAt(level(y),1);
    const noseY=m[1]-(id==='inkpaw'?.033:.029);
    function skullPoint(y,a){
      const t=level(y),co=Math.cos(a),si=Math.sin(a),r=radiusAt(y);
      const f=sectionAt(t,3)*(wedge?1.06:1),b=sectionAt(t,2);
      const original=cx+si*r,dx=(original-m[0])/span;
      // Sculpt nose leather, bridge, paired whisker pads and chin into ONE
      // continuous skin. Their pigments come from the same source UVs as the face.
      const oval=(x,y)=>Math.exp(-x*x-y*y);
      const bridge=.105*oval(dx/.33,(y-noseY+.014)/.042);
      const leather=.12*oval(dx/.32,(y-noseY)/.023);
      const pads=.18*oval((Math.abs(dx)-.25)/.34,(y-noseY-.027)/.039);
      const z=.018+depth*((f+b)*.5+(f-b)*.5*co+Math.max(0,co)**3*(bridge+leather+pads));
      const cheekSide=Math.abs(a);
      const ruff=long?(id==='maine'?.044:.034)*(
        furLock(t,.60,.18)*Math.exp(-((cheekSide-1.30)**2)/.42)+
        furLock(t,.73,.18)*Math.exp(-((cheekSide-1.87)**2)/.45)+
        furLock(t,.84,.16)*Math.exp(-((cheekSide-2.39)**2)/.54)):0;
      const jaw=hr*.067*Math.exp(-((t-.72)**2)/.027)*si*si;
      // Curve the underside back up toward the throat and bring the chin
      // forward; the mouth sits on the protruding whisker pads.
      const nape=smooth(.46,.91,t)*(1-co)*.5;
      const drawY=skullTop+(skullBottom-skullTop)*t+ruff*.90+(long?.055:.031)*nape;
      return [cx+si*(r+jaw+ruff),drawY,z+co*ruff+.018*Math.max(co,0)*oval((Math.abs(dx)-.50)/.31,(y-eyeY)/.049),cx+si*r,y];
    }
    surface('turnSkull',head,face,(t,a)=>skullPoint(top+(chin-top)*(.5-.5*Math.cos(pi*t)),a),headCenter,60,96);
    const actualY=y=>skullTop+(skullBottom-skullTop)*level(y);
    const faceZ=(x,y)=>skullPoint(y,Math.asin(clamp((x-cx)/Math.max(.00001,radiusAt(y)),-1,1)))[2];
    for(const [i,e] of meta.ears.entries()){
      const side=i?1:-1,baseX=e[2],baseY=Math.max(e[3],top+.052),tipY=e[1],er=clamp(hr*(id==='devon'?.46:id==='inkpaw'?.32:.36),.055,.16);
      const earLift=(id==='inkpaw'?.043:wedge?.026:.031);
      const joint=point(baseX,baseY,-.045),group=new THREE.Group();group.position.copy(joint).sub(headCenter);head.add(group);ears.push(group);
      const earTone=id==='siamese'||id==='ragdoll'?pal[2]:id==='calico'?(i?pal[3]:pal[2]):pal[0];
      const earMat=skin('ear',c.texture,1,earTone);earMat.uniforms.earSide.value=side;
      const shell=(t,a)=>{
        const taper=(id==='inkpaw'?(.55+.48*t)*Math.sin(pi*(t**.78))**.51:
          (.08+.98*t**.77)*smooth(0,.09,t)**.55*(1-smooth(.76,1,t))**.57);
        const u=e[0]+(baseX-e[0])*t;
        return [u+Math.sin(a)*er*taper,tipY+(baseY+.012-tipY)*t-earLift*(1-.65*t)+(id==='inkpaw'?side*Math.sin(a)*.012*taper:0),(id==='inkpaw'?.036-.06*t:-.027-.046*t)+Math.cos(a)*er*taper*(id==='inkpaw'?.94:.49)+side*Math.sin(a)*er*taper*.42];
      };
      surface('turnEar'+i,group,earMat,shell,joint,30,48);
      const helix=[.20,.32,.47,.64,.75].map((t,j)=>{
        const q=shell(t,side*(1.14-.075*j));q[2]+=.003;
        return point(...q).sub(joint);
      });
      stroke(group,helix,new THREE.Color(earTone).lerp(new THREE.Color('#ddbab1'),id==='inkpaw'?.48:.41),width*.004);

      if(id==='maine'){
        for(let j=0;j<3;j++){
          const offset=(j-1)*.010,u=e[0]+offset,z=-.029+offset;
          const path=[point(u-side*.004,tipY+.025-earLift,z),point(u,tipY+.006-earLift,z+.003),
            point(u+side*(.008+.003*j),tipY-.009-earLift,z),point(u+side*(.017+.004*j),tipY-.025+.004*j-earLift,z-.005)];
          stroke(group,path.map(p=>p.sub(joint)),j===1?pal[2]:pal[0],width*.0058);
        }
      }
    }
    function stroke(group,points,color,width){
      const path=new THREE.CatmullRomCurve3(points),steps=18,geo=new THREE.TubeGeometry(path,steps,width,5,false),pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const t=Math.floor(i/6)/steps,o=path.getPointAt(t),v=V().fromBufferAttribute(pos,i).lerp(o,1-.96*Math.sin(pi*t)**.58);
        pos.setXYZ(i,v.x,v.y,v.z);
      }
      const mat=new THREE.MeshBasicMaterial({color});owned.push(mat);const mesh=new THREE.Mesh(geo,mat);group.add(mesh);surfaces.push(mesh);
    }
    // Draw short overlapping fur breaks on the cheek and the withers. Their
    // roots lie on the same closed surfaces, including across the back seam.
    for(const sign of [-1,1]){
      const lineTone=new THREE.Color(pal[0]).lerp(new THREE.Color(pal[3]),long?.66:.46);
      for(const chain of (long?[[[.54,1.39],[.61,1.58],[.67,1.68],[.64,1.55],[.73,1.72]],
                                [[.67,2.17],[.75,2.32],[.82,2.37]]]:
                               [[[.66,1.85],[.70,2.00],[.74,2.06]]])){
        stroke(head,chain.map(([t,a])=>{
          const q=skullPoint(top+(chin-top)*t,sign*a);q[0]+=.003*Math.sin(sign*a);q[2]+=.003*Math.cos(a);
          return point(...q).sub(headCenter);
        }),lineTone,width*(long?.006:.004));
      }
    }
    for(const sign of [-1,1]){
      const dye=new THREE.Color(pal[0]).lerp(new THREE.Color(pal[2]),.59).multiplyScalar(.84);
      for(const path of [[[.56,1.90],[.60,2.04],[.68,2.14],[.79,2.11],[.88,1.99]],
                          [[.28,2.26],[.30,2.16],[.335,2.11],[.365,2.05]]]){
        stroke(body,path.map(([t,a])=>{let q=torsoPoint(t,a*sign);q[0]+=.003*Math.sin(a*sign);q[2]+=.003*Math.cos(a);return point(...q);}),dye,width*.0038);
      }
    }
    for(const [i,l] of meta.fins.entries()){
      const joint=point(l.base[0],l.base[1]-.09,.17),group=new THREE.Group();group.position.copy(joint);group.userData.restY=joint.y;body.add(group);feet.push(group);
      const legPoint=(t,a)=>{
        const v=l.base[1]-.09+(floor+.027-l.base[1]+.09)*t;
        const radius=span*(inkpaw?1.19:1)*curve([[0,.012],[.1,.39],[.28,.418],[.66,.32],[.80,.30],[.91,.41],[.966,.405],[1,.012]],t);
        const u=l.base[0]+(l.tip[0]-l.base[0])*smooth(0,.9,t);
        const z=.106-.053*Math.sin(pi*t)+.062*smooth(.38,.69,t)+.075*smooth(.78,.96,t);
        return [u+Math.sin(a)*radius,v,z+Math.cos(a)*radius*(1+.44*t)];
      };
      surface('turnForeleg'+i,group,legMat,legPoint,joint,34,40);
      for(const side of [-1,1])stroke(group,[[.886,.28],[.905,.36],[.936,.40],[.959,.42]].map(([t,a])=>{
        const q=legPoint(t,side*a);q[2]+=.0015;return point(...q).sub(joint);
      }),new THREE.Color(pal[2]).lerp(new THREE.Color(pal[1]),.39),width*.003);
      legs.push({group,side:i,fore:true,sole:point(l.tip[0],floor+.027,.243)});
      const sign=i?1:-1,hip=foot[0]+hipWidth*sign*.73;
      const hock=new THREE.Group();body.add(hock);
      legs.push({group:hock,side:i,fore:false,sole:point(hip,floor+.027,-.062)});
      surface('turnHind'+i,hock,hindMat,(t,a)=>{
        // The folded hock ends in a low, forward-facing foot. Keep a wide
        // sole almost to the last ring rather than balancing on a pointed cap.
        const leg=span*(inkpaw?.76:.67)*curve([[0,.025],[.17,.78],[.38,1],[.59,.87],[.72,.59],
          [.82,.63],[.91,.72],[.968,.59],[1,.08]],t);
        const toe=smooth(.56,.92,t);
        return [hip+Math.sin(a)*leg,floor-.305+t*.332,
          (inkpaw?-.27-.07*toe:-.24+.18*toe)+Math.cos(a)*leg*(1.02+.65*toe)];
      },zero,20,36);
    }
    const tailPart=c.parts[c.fins.length],spine=tailPart.spine,sections=spine.rest.length,tailPts=[];
    for(let i=0;i<sections;i++){
      const r=spine.rest[i],t=i/(sections-1);
      tailPts.push(V(tailPart.mesh.position.x+r.x,tailPart.mesh.position.y+r.y,width*(-.21-.24*Math.sin(t*pi*.91)+.14*t*t)));
    }
    const tailGeo=new THREE.BufferGeometry(),tp=[],colors=[],idx=[];
    // Sample down the centre of the original curl, including bicolour tips
    // and irregular rings. The strip UVs refer to the unbent painted tail.
    const sheet=tailPart.tex.image,tw=sheet.width,th=sheet.height;
    const pixels=sheet.getContext('2d').getImageData(0,0,tw,th).data,uv=tailPart.mesh.geometry.attributes.uv;
    const dyes=new Array(sections);
    for(let i=0;i<spine.sections.length;i++){
      const row=spine.sections[i];if(row.offset!==0)continue;
      const x=Math.round(uv.getX(i*5+2)*(tw-1)),y=Math.round((1-uv.getY(i*5+2))*(th-1));
      const samples=[];
      for(const dx of [-3,0,3])for(const dy of [-3,0,3]){
        const j=4*(clamp(x+dx,0,tw-1)+clamp(y+dy,0,th-1)*tw);
        if(pixels[j+3]>215)samples.push([pixels[j],pixels[j+1],pixels[j+2]]);
      }
      if(samples.length){
        samples.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);
        const [r,g,b]=samples[Math.floor(samples.length/2)];
        dyes[row.i]=new THREE.Color(r/255,g/255,b/255);
      }
    }
    for(let i=0;i<sections;i++){
      const t=i/(sections-1),dir=tailPts[Math.min(i+1,sections-1)].clone().sub(tailPts[Math.max(0,i-1)]).normalize();
      const lateral=V().crossVectors(dir,V(0,0,1)).normalize(),normal=V().crossVectors(dir,lateral).normalize();
      // End the curl in a rounded cap using interior fur. The very last
      // centreline samples in the flat illustration can belong to its white rim.
      const cap=clamp((1-t)/.12,0,1),dye=dyes[Math.min(i,sections-5)];
      const r=Math.min(width*(long?.120:.071),spine.length*(long?.19:.15))*(.85+.15*Math.sin(pi*t))*Math.sqrt(cap*(2-cap));
      for(let j=0;j<=16;j++){
        const a=j/16*2*pi;
        const feather=long?1+.19*Math.sin(pi*t)*Math.max(0,Math.cos(11*pi*t+2*a))**3:1;
        const p=tailPts[i].clone().addScaledVector(lateral,Math.cos(a)*r*feather).addScaledVector(normal,Math.sin(a)*r*feather);
        tp.push(p.x,p.y,p.z);
        const ring=tabbies.has(id)?smooth(.26,.72,Math.cos(2*pi*(5.2*t+.075*Math.sin(a)))):0;
        const color=new THREE.Color(pal[0]).lerp(new THREE.Color(pal[2]),Math.max(ring*.86,(id==='siamese'||id==='ragdoll')?.65:0));
        if(dye)color.lerp(dye,.94);
        colors.push(color.r,color.g,color.b);
        if(i+1<sections&&j<16){const k=i*17+j;idx.push(k,k+1,k+17,k+1,k+18,k+17);}
      }
    }
    for(let j=1;j<16;j++)idx.push(0,j,j+1);
    tailGeo.setAttribute('position',new THREE.Float32BufferAttribute(tp,3));tailGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    tailGeo.setIndex(idx);tailGeo.computeVertexNormals();const tailMat=new THREE.ShaderMaterial({
      side:THREE.DoubleSide,vertexColors:true,vertexShader:'varying vec3 dye,n;void main(){dye=color;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec3 dye,n;void main(){float k=dot(normalize(n),normalize(vec3(-.4,.65,.65)));gl_FragColor=vec4(dye*(.84+.16*smoothstep(-.1,.14,k))+.029*smoothstep(.76,.87,k),1.);}' });owned.push(tailMat);
    const tail=new THREE.Mesh(tailGeo,tailMat);tail.name='turnTail';body.add(tail);surfaces.push(tail);
    // Outer silhouette is drawn by depth-tested geometry, including the far ear
    // and whiskers. Nothing is drawn on top of the back of the skull.
    const whiskers=new THREE.Group();whiskers.name='turnWhiskers';head.add(whiskers);
    const whiskerMat=new THREE.MeshBasicMaterial({color:['ragdoll','siamese','white','shaded','calico','golden'].includes(id)?'#a59992':tabbies.has(id)?'#d9bda1':'#dfd5c9'});owned.push(whiskerMat);
    for(const side of [-1,1])for(let j=0;j<3;j++){
      const startU=m[0]+side*span*(.43+.04*j),ey=noseY+.008+j*.012;
      const z=faceZ(startU,ey)+.004,y=actualY(ey);
      const sweep=[-.36,.05,.39][j];
      const ps=[point(startU,y,z),point(cx+side*hr*.64,y-.012,z+depth*.09),
        point(cx+side*hr*.98,y-.022+j*.010,z+depth*(.12+sweep*.42)),
        point(cx+side*hr*(1.43-.056*j),y-.023+.029*j,z+depth*sweep)];
      const path=new THREE.CatmullRomCurve3(ps.map(p=>p.sub(headCenter)));
      const geo=new THREE.TubeGeometry(path,12,width*.0042,5,false),v=geo.attributes.position;
      for(let k=0;k<v.count;k++){const t=Math.floor(k/6)/12,o=path.getPointAt(t),p=V().fromBufferAttribute(v,k).lerp(o,.80*t);v.setXYZ(k,p.x,p.y,p.z);}
      const strand=new THREE.Mesh(geo,whiskerMat);whiskers.add(strand);surfaces.push(strand);
    }
    // The frontal art faces the camera. When the cat turns, its feet describe a
    // circle on the horizontal desktop, not one parallel to the screen.
    const soles=feet.map((group,i)=>{
      const l=meta.fins[i],contact=new THREE.Object3D();contact.name='turnPad'+i;
      contact.position.copy(point(l.tip[0],floor+.027,.223)).sub(group.position);
      group.add(contact);return contact;
    });
    // A planted foot retains its bearing on the desk while the shoulders turn.
    // The elbow and hock absorb the difference. Only the swinging foot lifts.
    const floorY=project(foot[0],floor+.027)[1],neckPoint=point(n[0],n[1],.06);
    for(const leg of legs){
      const seen=new Set();leg.skins=[];
      for(const child of leg.group.children){
        const geo=child.geometry;if(!geo||seen.has(geo))continue;seen.add(geo);
        const pos=geo.attributes.position,rest=pos.array.slice(),w=new Float32Array(pos.count);
        const start=leg.fore?leg.group.position.y:floorY+width*.42;
        for(let i=0;i<pos.count;i++){
          const y=rest[3*i+1]+leg.group.position.y;
          w[i]=1-smooth(floorY+.035,start,y);
        }
        leg.skins.push({pos,rest,w});
      }
    }
    const groundUp=V(0,1,0);
    const stepDelta=V(),contact=V(),desired=V();
    const tailRest=tailGeo.attributes.position.array.slice();
    function stride(yaw,away){
      const step=pi/3,engage=smooth(0,.47,away);
      stepOrigin.copy(pivot).applyMatrix4(root.parent.matrixWorld);
      for(const leg of legs){
        const offset=(leg.side?.5:0)+(leg.fore?0:.27);
        const cycle=yaw/step+offset,beat=Math.floor(cycle),u=cycle-beat;
        const swing=smooth(.24,.78,u),bearing=(beat-offset+swing)*step;
        body.localToWorld(contact.copy(leg.sole));
        // Anchor the sole to its original footprint on the horizontal desk. Using
        // the travelling shoulder here would drag even the supporting toes.
        root.parent.localToWorld(desired.copy(leg.sole));
        desired.sub(stepOrigin);
        desired.y=0;desired.applyAxisAngle(groundUp,bearing).add(stepOrigin);
        desired.z-=.21*smooth(.035,.95,1-Math.cos(bearing));
        desired.lerp(contact,1-engage);
        const lift=Math.sin(pi*swing)*engage*(leg.fore?.100:.058);
        desired.y=contact.y+(K.keyboard.group.position.y+.012-contact.y)*engage+lift;
        body.worldToLocal(desired);stepDelta.copy(desired).sub(leg.sole);
        for(const {pos,rest,w} of leg.skins){
          for(let j=0;j<w.length;j++){
            const k=w[j];pos.setXYZ(j,rest[3*j]+stepDelta.x*k,rest[3*j+1]+stepDelta.y*k,rest[3*j+2]+stepDelta.z*k);
          }
          pos.needsUpdate=true;
        }
        if(leg.fore)soles[leg.side].position.copy(leg.sole).sub(leg.group.position).add(stepDelta);
      }
      const pos=tailGeo.attributes.position;
      const lag=Math.sin(yaw*1.5)*engage;
      for(let i=0;i<pos.count;i++){
        const u=Math.floor(i/17)/(sections-1),k=u*u;
        const curl=inkpaw?width*smooth(1.12,1.93,1-Math.cos(yaw))*k:0;
        pos.setXYZ(i,tailRest[i*3]-.07*lag*k-.10*curl,tailRest[i*3+1]+.045*engage*Math.sin(yaw*2-.8*u)*k-.045*curl,tailRest[i*3+2]-.16*lag*k-.13*curl);
      }
      pos.needsUpdate=true;
    }
    const stepBack=V(),stepOrigin=V(),worldToSeat=new THREE.Matrix4();
    body.matrixAutoUpdate=false;
    root.name='turningCat';root.visible=false;
    function pose(yaw,lead,look){
      const profile=Math.abs(Math.sin(yaw+lead));
      if(inkpaw)frontStamp.value=1-smooth(.12,.48,Math.abs(Math.atan2(Math.sin(yaw+lead),Math.cos(yaw+lead))));
      const worn=K.cat.outfit.kind;torso.uniforms.garment.value=worn==='apron'?1:worn==='sailor'?2:0;
      root.rotation.set(.022*smooth(.04,.85,1-Math.cos(yaw)),yaw,0,'XYZ');
      head.rotation.y=lead;
      face.uniforms.oblique.value=smooth(.24,.97,profile);
      const away=smooth(.035,.95,1-Math.cos(yaw));
      // Give the turning haunches room behind the case. Translate on the desk
      // plane so the weight shift does not lift the chest like a camera pan.
      root.parent.updateWorldMatrix(true,false);
      worldToSeat.copy(root.parent.matrixWorld).invert();
      stepBack.set(0,0,-.21).applyMatrix4(worldToSeat).sub(stepOrigin.setFromMatrixPosition(worldToSeat));
      root.position.copy(pivot).addScaledVector(stepBack,away);

      root.updateWorldMatrix(false,false);
      const e=root.matrixWorld.elements,desk=K.keyboard.group.position.y;
      const {x,y,z}=body.position,w=smooth(.025,.70,1-Math.cos(yaw));
      const slopeX=-w*e[1]/e[5],slopeZ=-w*e[9]/e[5];
      const shift=w*(desk-e[13]-e[1]*x-e[5]*(floorY+y)-e[9]*z)/e[5];
      const chestSlope=-(shift+slopeX*neckPoint.x+slopeZ*neckPoint.z)/(neckPoint.y-floorY);
      body.matrix.set(1,0,0,x, slopeX,1+chestSlope,slopeZ,y+shift-chestSlope*floorY, 0,0,1,z, 0,0,0,1);
      body.matrixWorldNeedsUpdate=true;
      const phase=Math.sin(yaw);head.rotation.z=.026*phase;
      for(let i=0;i<ears.length;i++){
        const swivel=c.earTurns?.[i]||0,tip=c.earTips?.[i]||0;
        ears[i].rotation.set(tip*1.5,swivel*.50,swivel+(i?1:-1)*.045*phase);
      }
      const engagement=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));
      head.position.copy(headCenter).sub(pivot);head.position.z+=width*.078*smooth(0,.72,engagement);head.rotation.x=.075*smooth(0,.72,engagement);head.position.y-=.032*Math.sin(yaw*3)**2*smooth(0,.4,engagement);
      if(inkpaw){
        // A curled ear, heavy cheek and stout forefeet are part of Inkpaw's
        // silhouette at every bearing. Keep the chin seated on the brisket.
        const side=smooth(.08,1.05,engagement);
        head.scale.set(1+.038*profile,1+.075*side,1+.025*side);
        head.position.y-=width*.026*side;
        head.position.z-=width*.057*side;
      }
      body.updateWorldMatrix(true,false);stride(yaw,engagement);
      whiskers.visible=look.whiskers!==false;legMat.uniforms.customPaw.value=look.glove?1:0;if(look.glove)legMat.uniforms.pawTint.value.set(look.glove);
    }
    const pickable=surfaces.filter(s=>s.name && s.geometry.attributes.frontUV || s===tail);
    for(const mesh of pickable){let node=mesh;while(node && node!==head)node=node.parent;mesh.userData.turnHit=node?'pet':'drag';}
    return {root,head,headCenter,body,soles,pose,surfaces,pickable,dispose(){root.parent?.remove(root);for(const geom of new Set(surfaces.map(s=>s.geometry)))geom.dispose();for(const mat of owned)mat.dispose();for(const m of Object.values(tex))m.dispose();}};
  };
})();
