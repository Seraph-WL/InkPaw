// A coat is a stack of flat inks in the pet's undeformed coordinates. Each part
// compiles only the layers it needs; presets and imported coats share uniforms.
(() => {
  const inks = {
    Fur:'#171617', Light:'#fff5e9', Dark:'#28201c', PatchA:'#ae682c', PatchB:'#382c25',
    Point:'#5e443a', Inner:'#e5ae9c', Paw:'#fff9ed', Toe:'#b7aaa1', Pad:'#f19aa6',
    CoatBase:'#777777', CoatChest:'#fff1df', CoatMark:'#44352f', CoatPatch:'#e97d38'
  };
  const switches = ['Dog','CoatEnabled','CoatLeg','CoatTail','Stripes','Muzzle','Bib','Calico',
    'InkPaw','Tipping','Van','Spots','Socks','RagdollV','Tuxedo','Points','InnerAmt','Shade'];
  const uniforms = {uCoatMap:{value:null}};
  for (const [id, hue] of Object.entries(inks)) uniforms['u'+id] = {value:new THREE.Color(hue)};
  for (const id of switches) uniforms['u'+id] = {value:0};
  const declarations = [
    'uniform vec3 ' + Object.keys(inks).map(k => 'u' + k).join(', ') + ';',
    'uniform float ' + switches.map(k => 'u' + k).join(', ') + ';',
    'uniform sampler2D uCoatMap;'
  ].join('\n');
  const varyings = 'varying vec3 coatPosition, facing; varying float travel; varying vec2 ringUV;';
  const helpers = `
    float oval(vec2 q, vec2 center, vec2 size) {
      vec2 uv = (q-center)/size;
      return 1.0-smoothstep(.94,1.04,dot(uv,uv));
    }
    float bands(float phase, float width) {
      return smoothstep(width-.06,width+.06,cos(6.2831853*phase));
    }
    float cut(float edge, float x) {return smoothstep(edge-.018,edge+.018,x);}
    vec3 patchInk(vec3 base,float a,float b) {
      return mix(mix(base,uPatchA,uCalico*a),uPatchB,uCalico*b);
    }
    vec3 faceInk(vec3 q) {
      vec2 face=q.xy;
      float nearSide=smoothstep(.0,.24,q.z);
      vec3 hue=patchInk(uFur,oval(face,vec2(-.54,.52),vec2(.47,.55)),
                         oval(face,vec2(.66,.39),vec2(.405,.58)));
      float mask=oval(face,vec2(.0,-.16),vec2(.75,.65))*nearSide;
      hue=mix(hue,uPoint,mask*uPoints);
      vec2 side=vec2(abs(q.x),q.y);
      float crown=oval(vec2(side.x+.12*side.y,side.y),vec2(.29,.72),vec2(.057,.24));
      crown=max(crown,oval(face,vec2(0.,.69),vec2(.055,.21)));
      float cheek=oval(vec2(side.x,side.y-.20*side.x),vec2(.83,-.19),vec2(.23,.041));
      cheek=max(cheek,oval(vec2(side.x,side.y-.12*side.x),vec2(.86,-.31),vec2(.22,.036)));
      hue=mix(hue,uDark,max(uStripes*max(crown,cheek)*nearSide,uTipping*.76*cut(.43,q.y)));
      float lips=oval(side,vec2(.16,-.47),vec2(.33,.26));
      float blaze=oval(face,vec2(.008,-.14),vec2(.14,.62));
      float cream=nearSide*max(uMuzzle*lips,uTuxedo*max(lips,blaze));
      if (uInkPaw>.5) {
        float wick=.055+.11*(1.-smoothstep(-.36,.73,q.y));
        float bridge=(1.-cut(wick,abs(q.x-.025-.021*q.y)))*(1.-cut(.76,q.y));
        float chin=1.-cut(-.34+.13*cos(q.x*3.7+.32),q.y);
        float spot=oval(face,vec2(.105,-.33),vec2(.11,.082));
        cream=max(1.-cut(-.57,q.y),nearSide*max(bridge,chin)*(1.-spot));
      }
      if (uRagdollV>.5) {
        float point=oval(side,vec2(.52,.20),vec2(.56,.76));
        hue=mix(hue,uPoint,point*nearSide);
        float wedge=1.-cut(max(.0,.10+(.57-q.y)*.51),abs(q.x+.022*q.y));
        cream=max(cream,nearSide*max(wedge*(1.-cut(.78,q.y)),1.-cut(-.48,q.y+.09*side.x)));
      }
      return mix(hue,uLight,max(cream,nearSide*uVan*.7*(1.-cut(.20,q.y))));
    }
    vec3 torsoInk(vec3 q) {
      float bearing=atan(q.x,q.z+.00001),side=abs(bearing);
      float bib=1.-cut(.57+.28*smoothstep(.52,1.18,q.y),side);
      float flank=smoothstep(.82,1.65,side);
      float belt=bands(q.y*4.36+.15*sin(bearing*2.8),.46)*flank;
      float speck=bands(q.y*2.55+.22*sin(bearing*4.),.56)*bands(bearing*.96+.18*q.y,.0);
      float a=oval(vec2(bearing,q.y),vec2(-1.60,.86),vec2(.92,.48));
      float b=oval(vec2(bearing,q.y),vec2(1.91,.48),vec2(.85,.38));
      vec3 color=patchInk(uFur,a,b);
      color=mix(color,uDark,max(max(uStripes*belt,uSpots*speck),uTipping*.68*flank*cut(.6,q.y)));
      float chest=bib*max(uTuxedo,uBib);
      if(uInkPaw>.5) chest=1.-cut(.68+.39*smoothstep(.1,.7,q.y)+.7*smoothstep(.79,1.15,q.y)-.14*sin(bearing),side);
      if(uDog>.5) { color=mix(color,uPoint,.47*cut(1.36,side+.28*q.y)); chest=max(chest,.76*bib); }
      color=mix(color,uLight,max(chest,uVan*.85*(1.-smoothstep(.54,1.18,q.y))));
      if(uCoatEnabled>.5) {
        vec2 uv=clamp(vec2(.5+q.x/1.33,q.y/1.32),0.,1.);
        vec3 back=uCoatBase;
        if(uCoatLeg==1.) back=mix(back,uCoatMark,.83*belt);
        if(uCoatLeg==3.) back=mix(mix(back,uCoatPatch,a),uCoatMark,b);
        if(uCoatLeg==5.) back=mix(back,uCoatMark,.31*bands(3.8*q.y+.27*sin(bearing*6.),.81));
        if(uRagdollV>.5) back=mix(back,uCoatChest,.72*cut(.94,q.y+.03*cos(bearing*12.)));
        back=mix(back,uCoatMark,.36*uTipping*cut(.57,-q.z+.2*q.y));
        color=mix(back,texture2D(uCoatMap,uv).rgb,smoothstep(-.26,.10,q.z));
      }
      return color;
    }
    vec3 pawInk(vec3 p) {
      vec2 mirrored=vec2(abs(p.x),p.z);
      if(p.y<0.) {
        float toe=max(oval(mirrored,vec2(.56,.32),vec2(.16,.21)),oval(mirrored,vec2(.20,.57),vec2(.17,.20)));
        float pad=max(oval(mirrored,vec2(.16,-.23),vec2(.24,.23)),oval(mirrored,vec2(0.,-.07),vec2(.32,.27)));
        return mix(uPaw,uPad,max(toe,pad));
      }
      float seam=abs(mirrored.x-(.28+.19*(p.z-.44)));
      return mix(uPaw,uToe*.81,.94*(1.-smoothstep(.015,.064,seam))*smoothstep(.4,.5,p.z));
    }
    vec3 earInk(vec3 q,float left) {
      vec3 coat=patchInk(uFur,left,1.-left);
      coat=mix(coat,uPoint,max(uRagdollV,uPoints*smoothstep(.0,.2,q.y)));
      float inside=oval(q.xy,vec2(0.,.214),vec2(.082,.096))*step(0.,q.z);
      return mix(coat,uInner,uInnerAmt*inside);
    }
    vec3 sleeveInk(float t) {
      vec3 color=mix(uFur,uPoint,uPoints*smoothstep(.30,.78,t));
      float pale=max(uInkPaw,max(uRagdollV,uSocks)*smoothstep(.5,.71,t));
      color=mix(color,uLight,max(pale,uDog*(.24+.34*cut(.58+.05*ringUV.y,t))));
      if(uCoatEnabled>.5){
        color=uCoatBase;
        if(uCoatLeg==1.) color=mix(color,uCoatMark,.63*bands(t*3.5+.08*ringUV.x,.62)*smoothstep(.18,.37,t));
        if(uCoatLeg==2.) color=mix(color,uCoatChest,cut(.30+.12*ringUV.x,t));
        if(uCoatLeg==3.) color=mix(color,uCoatPatch,.79*cut(.45+.16*ringUV.y,t));
        if(uCoatLeg==4.) color=mix(color,uCoatMark,smoothstep(.19,.77,t));
        if(uCoatLeg==5.) color=mix(color,uCoatMark,.62*(1.-cut(.036,abs(t+.03*ringUV.x*ringUV.y-.57))));
      }
      return color;
    }
    vec3 tailInk(float t) {
      vec3 coat=patchInk(uFur,cut(.64,t),cut(.32,t)*(1.-cut(.64,t)));
      coat=mix(coat,uPoint,uPoints*smoothstep(.07,.68,t));
      float stripe=max(cut(.89,t),cut(.3,t)*bands(t*3.6,.37));
      coat=mix(coat,uDark,uStripes*stripe);
      if(uCoatEnabled>.5){
        coat=uCoatBase;
        if(uCoatTail==1.) coat=mix(coat,uCoatMark,max(cut(.91,t),bands(t*4.2,.39)));
        if(uCoatTail==2.) coat=mix(coat,uCoatMark,smoothstep(.2,.76,t));
        if(uCoatTail==3.) coat=mix(mix(uCoatChest,uCoatMark,cut(.18,t)),uCoatPatch,cut(.58,t));
        if(uCoatTail==4.) coat=mix(coat,uCoatChest,.42*smoothstep(.80,.96,t));
        if(uRagdollV>.5) coat=mix(uPoint,uCoatMark,.36-.2*t);
      }
      return coat;
    }`;
  const layer = {HEAD:'faceInk(coatPosition)', BODY:'torsoInk(coatPosition)', EAR:'earInk(coatPosition, earSide)',
    PAW:'pawInk(coatPosition)', ARM:'sleeveInk(travel)', TAIL:'tailInk(travel)'};
  K.furMaterial = (part, side = 0) => {
    const sleeve = part === 'ARM';
    const vertexShader = varyings + `
      attribute vec3 rest; attribute float along;
      ${sleeve ? 'attribute vec2 furRing;' : ''}
      void main() {
        coatPosition = ${['EAR','BODY'].includes(part) ? 'rest' : 'position'};
        ringUV=${sleeve ? 'furRing' : 'vec2(0.)'};
        travel=along; facing=normalMatrix*normal;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        ${sleeve ? K.ARM_ROOT_PUSH : ''}
        gl_Position=projectionMatrix*mv;
      }`;
    const fragmentShader = [varyings,declarations,helpers,`void main() {
      const float earSide=${side < 0 ? '1.' : '0.'};
      vec3 paint=${layer[part]};
      vec3 n=normalize(facing);
      float rim=abs(n.x)*(1.-clamp(n.z,0.,1.));
      float lamp=dot(n,normalize(vec3(-.4,.73,.55)));
      float shadow=.16*lamp-.36*rim*rim-.042;
      ${part==='EAR'?'shadow=.09;':part==='HEAD'?'shadow=mix(shadow,.09,smoothstep(.02,.47,coatPosition.y));':''}
      gl_FragColor=vec4(paint*(1.+uShade*shadow),1.);
    }`].join('\n');
    return new THREE.ShaderMaterial({uniforms, defines:{[part]:1}, vertexShader, fragmentShader});
  };
  K.mapFurTube = (limb, sides) => {
    for (const piece of limb.meshes) {
      const normals = piece.geometry.attributes.normal;
      const uv = new THREE.BufferAttribute(new Float32Array(normals.count * 2), 2);
      for (let i = 0; i < uv.count; i++) {
        const angle = 2 * Math.PI * (i % sides) / sides;
        if (piece === limb.body) uv.setXY(i, Math.cos(angle), Math.sin(angle));
        else uv.setXY(i, normals.getX(i), normals.getZ(i));
      }
      piece.geometry.setAttribute('furRing', uv);
    }
  };
  function colors(palette) {
    for (const [id, value] of Object.entries(palette)) uniforms['u'+id].value.set(value);
  }
  K.setPawFur = (Paw, Toe, Pad) => colors({Paw, Toe, Pad});
  K.paintBreedCoat = paint => {
    uniforms.uCoatEnabled.value = Number(!!paint);
    uniforms.uCoatMap.value = paint?.texture || null;
    if (!paint) return;
    const {base, chest, mark} = paint.palette, {pattern, patch} = paint.profile;
    colors({CoatBase:base, CoatChest:chest, CoatMark:mark, CoatPatch:patch || base});
    const tabby = ['ginger','mackerel','classic','rosettes','broken','shag'].includes(pattern);
    uniforms.uCoatLeg.value = tabby ? 1 : ({tux:2,ruff:2,patch:3,seal:4,rex:5}[pattern] || 0);
    uniforms.uCoatTail.value = tabby ? 1 : ({seal:2,gold:2,frost:2,ruff:2,patch:3}[pattern] || 4);
  };
  K.setFur = look => {
    for (const name of ['Fur','Light','Dark','PatchA','PatchB','Point','Inner']) {
      const key = name[0].toLowerCase() + name.slice(1);
      uniforms['u'+name].value.set(look[key] || look.fur);
    }
    uniforms.uDog.value = +(look.species === 'dog');
    for (const name of switches.slice(4)) {
      uniforms['u'+name].value = Number(look[name[0].toLowerCase() + name.slice(1)]) || 0;
    }
  };
})();
