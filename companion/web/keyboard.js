// Geometry and animation of the desktop instruments. Distances match the pet's contact rig.
'use strict';
(() => {
  const {V} = K;
  const U = .105, ROW = .132, H = .12;
  const fullLayout = DeskLayouts.build();
  let layout = fullLayout;
  const knownLabels = new Map();
  for (const definition of [fullLayout, DeskLayouts.build('108')]) {
    for (const row of definition.rows) for (const [code, label] of row) if (code) knownLabels.set(code, label);
  }
  const ALIAS = {Help:'Insert'};
  const leftKeys = new Set(['Escape','Tab','CapsLock','ShiftLeft','ControlLeft','AltLeft','MetaLeft']);
  for (const ch of 'QWERTASDFGZXCVB') leftKeys.add('Key' + ch);
  for (const digit of '12345') leftKeys.add('Digit' + digit);
  const board = new THREE.Group();
  board.name = 'InkPaw keyboard';
  board.position.fromArray([.28,.02,1]);
  board.rotation.x = .06;
  K.scene.add(board);
  const fullWidth = fullLayout.units * U + .12, fullDepth = fullLayout.rows.length * ROW + .12;
  let W = fullWidth, D = fullDepth;

  // Four rings form the bevel, vertical edge and underside of a rounded enclosure.
  function slab(w, d, h, radius, color, y) {
    const xyz = [], uv = [], triangles = [];
    const bevel = Math.min(.012, h * .28, radius * .42);
    const profile = [[bevel,y],[0,y + bevel],[0,y + h - bevel],[bevel,y + h]];
    const sides = 24;
    for (const [inset, level] of profile) {
      const r = radius - inset;
      for (let i = 0; i < sides; i++) {
        const corner = Math.floor(i / 6);
        const angle = (corner + (i % 6) / 5) * Math.PI / 2;
        const x = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius) + r * Math.cos(angle);
        const z = (corner < 2 ? 1 : -1) * (d / 2 - radius) + r * Math.sin(angle);
        xyz.push(x,level,z); uv.push(x / w + .5,z / d + .5);
      }
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      for (let r = 0; r < 3; r++) {
        const a = i + r * sides, b = j + r * sides;
        triangles.push(a,a+sides,b, b,a+sides,b+sides);
      }
      if (i > 0 && i < sides - 1) triangles.push(0,i,i+1, 3*sides,3*sides+i+1,3*sides+i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(triangles); g.computeVertexNormals();
    return new THREE.Mesh(g,K.flat(color));
  }
  const caseMesh = slab(W, D, H, .063, '#292e40', 0);
  const caseRim = slab(W+.05, D+.05, H+.020, .082, '#fffdf1', -.011);
  const caseInk = slab(W+.043, D+.043, H+.016, .078, '#212532', -.008);
  caseRim.material.side = caseInk.material.side = THREE.BackSide;
  const plate = slab(W-.05,D-.05,.012,.042,'#394353',H-.002);
  // Three inset guide marks on the front lip echo the stripes on a tabby's forehead.
  const inlay = new THREE.Shape();
  inlay.moveTo(-.042,-.011); inlay.lineTo(.023,-.011); inlay.lineTo(.042,.011); inlay.lineTo(-.023,.011); inlay.closePath();
  const inlayShape = new THREE.ShapeGeometry(inlay), inlayMaterial = K.flat('#d4b674');
  const chassis=new THREE.Group();chassis.add(caseRim,caseInk,caseMesh,plate);board.add(chassis);
  const guideMarks = [];
  for (const x of [-.11,0,.11]) {
    const mark = new THREE.Mesh(inlayShape,inlayMaterial);
    mark.position.set(x,.071,D/2+.002);
    board.add(mark);guideMarks.push(mark);
  }
  // One little fish on the default front lip. Other cases keep their original guide marks.
  const fish=new THREE.Shape();
  fish.moveTo(-.065,0);fish.quadraticCurveTo(-.009,.048,.053,.004);
  fish.quadraticCurveTo(-.005,-.042,-.065,0);
  const finShape=new THREE.Shape();
  finShape.moveTo(-.054,0);finShape.lineTo(-.111,.030);finShape.lineTo(-.111,-.026);finShape.closePath();
  const caseFish=new THREE.Mesh(new THREE.ShapeGeometry([fish,finShape]),K.flat('#ffc35f'));
  caseFish.position.set(0,.066,D/2+.004);board.add(caseFish);

  const CAP_H = .058;
  const COLORS = Object.fromEntries(['base','mod','orange'].map(role => [role,new THREE.Color()]));
  function palette(tops, sides, enclosure, insert) {
    return {tops:tops.split(' '), sides:sides.split(' '), case:enclosure, plate:insert};
  }
  const THEMES = {
    cream:palette('#f8f7ef #79b4fb #ffbe4f','#e5e5de #5595da #eaa243','#292e40','#394353'),
    sage:palette('#f8f7ef #becaba #e9b565','#dcd7c8 #98a892 #c49654','#354940','#5b685b'),
    dark:palette('#4a4a46 #424541 #d9b677','#393c38 #313733 #b59567','#262c29','#343a33'),
    pink:palette('#fdeef2 #e8c1ce #d88fa6','#e1cbd2 #d3a7b4 #c27d94','#674b55','#805a64'),
    mint:palette('#eef8f2 #b9d6ce #70bda9','#cbded5 #9fbbb0 #5e9a8c','#375246','#4b655a'),
  };
  const DESK_DEFAULTS = {top:'#f8f7ef', modifier:'#e0ddd2', accent:'#e9b064', case:'#252523', mouse:'#f8f7f0', cup:'#9fcdea'};
  const SUITES = {
    ...Object.fromEntries(Object.entries(DeskConcepts.designs).map(([id,d])=>[id,{...d,mouse:d.mouseColor}])),
    paw:        {top:'#fff1dd', modifier:'#e9b593', accent:'#e78087', case:'#6c4a50', mouse:'#f4bbab', cup:'#edb988', drink:'#6f4936', foam:'#e5ad7e'},
    strawberry: {top:'#fff4e9', modifier:'#f6acac', accent:'#de5363', case:'#983d51', mouse:'#f38791', cup:'#f3bac1', drink:'#d76372', foam:'#f9c3cb'},
    fish:       {top:'#eaf9f8', modifier:'#9ddbd8', accent:'#ffa96d', case:'#386379', mouse:'#91cedd', cup:'#85c7c6', drink:'#648d97', foam:'#def1e6'},
    matcha:     {top:'#faf3d9', modifier:'#c8d9a4', accent:'#90ad65', case:'#5c6347', mouse:'#c0cd8b', cup:'#a3bb85', drink:'#79945c', foam:'#dfebbc'},
  };
  // A partial custom palette can arrive from an older save. Missing or invalid colours use
  // the corresponding cream swatch. Keep the last palette across unrelated coat/style updates.
  let customDesk = {...DESK_DEFAULTS}, currentDesk = '', selectedTheme = 'cream';
  function readDesk(colors) {
    return Object.fromEntries(Object.entries(DESK_DEFAULTS).map(([field, fallback]) =>
      [field, typeof colors[field] === 'string' && /^#[0-9a-f]{6}$/i.test(colors[field]) ? colors[field] : fallback]));
  }
  function deskBoard(desk) {
    const tops = [desk.top, desk.modifier, desk.accent];
    const tint = (color, toward, amount) => new THREE.Color(color).lerp(new THREE.Color(toward), amount);
    return {tops, sides:tops.map(color => tint(color, '#352f32', .22)), case:desk.case, plate:tint(desk.case, '#ffffff', .08)};
  }
  const HIT = new THREE.Color('#b9d84f');
  const keys = new Map();
  // All caps share a single draw call and one local glyph atlas. A wide key keeps the same
  // bevel width as a letter key. Only its top face carries the label, facing the cat.
  const atlas = document.createElement('canvas');
  atlas.width = 1024; atlas.height = 512;
  const ink = atlas.getContext('2d');
  const atlasMap = new THREE.CanvasTexture(atlas);
  atlasMap.anisotropy = K.renderer.capabilities.getMaxAnisotropy();
  let basePositions, letterKeys, rhythmKeys;
  function capGeometry() {
    keys.clear();
    const positions = [], uv = [], skin = [], triangles = [];
    const roof = H + .01 + CAP_H;
    // The low straight skirt supports a taper and a narrow raised top. Duplicate the
    // upper face for atlas UVs so the legend never leaks onto the bevel.
    const rings = [[.010,0],[.010,0],[.006,-.005],[0,-.030],[0,-CAP_H]];
    const corners = [[1,1],[1,-1],[-1,-1],[-1,1]];
    layout.rows.forEach((row,r) => {
      let edge = layout.units * U / 2;
      for (const [code,label,w=1,kind='base',height=1] of row) {
        const width = w * U, x = edge - width / 2;
        edge -= width;
        if (!code) continue;
        const z = ROW * (layout.rows.length / 2 - r - height / 2);
        const first = positions.length / 3, slotX = (keys.size % 16) * 64, slotY = Math.floor(keys.size / 16) * 64;
        const firstTriangle = triangles.length;
        for (const [ring,[inset, drop]] of rings.entries()) {
          for (const [sx,sz] of corners) {
            const px = x + sx * (width / 2 - .004 - inset);
            const pz = z + sz * (ROW * height / 2 - .006 - inset) + (ring <= 2 ? .002 : 0);
            positions.push(px,roof + drop,pz);
            if (ring === 0) uv.push((slotX + (sx > 0 ? 1 : 63)) / atlas.width,1 - (slotY + (sz > 0 ? 1 : 63)) / atlas.height);
            else uv.push(.999,.001);
            skin.push(.5 + px / W,.5 - pz / D,Number(ring === 0));
          }
        }
        triangles.push(first,first+1,first+2, first,first+2,first+3);
        for (let ring = 1; ring < 4; ring++) for (let i = 0; i < 4; i++) {
          const a = first + ring * 4 + i, b = first + ring * 4 + (i + 1) % 4;
          triangles.push(a,a+4,b, b,a+4,b+4);
        }
        keys.set(code,{code,label,w,kind,height,x,z,first,slotX,slotY,firstTriangle,triangleCount:triangles.length-firstTriangle,
          base:COLORS[kind],depth:0,weight:0,glow:0,glowHold:0,down:false});
      }
    });
    letterKeys = [...keys.values()].filter(k => /^Key[A-Z]$/.test(k.code));
    // On a full-size board the number pad shifts F and J under the same paw.
    // Pick fixed, neutral targets around the centre for each physical layout.
    const plain=[...keys.values()].filter(k=>k.kind==='base' && !/^F\d+$/.test(k.code));
    function near(x){
      const distance=k=>(k.x-x)**2+(k.z+ROW*.5)**2;
      return plain.sort((a,b)=>distance(a)-distance(b)).slice(0,2);
    }
    rhythmKeys={L:near(-3.5*U),R:near(3.5*U)};
    const mesh = new THREE.BufferGeometry();
    basePositions = new Float32Array(positions);
    mesh.setAttribute('position',new THREE.Float32BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
    mesh.setAttribute('color',new THREE.BufferAttribute(new Float32Array(positions.length),3).setUsage(THREE.DynamicDrawUsage));
    mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    mesh.setAttribute('skinCoords',new THREE.Float32BufferAttribute(skin,3));
    mesh.setIndex(triangles);
    return mesh;
  }
  let geometry=capGeometry();
  // The atlas is a white field with black glyphs. Pick ink against the actual cap colour,
  // including mixed light/dark custom sets, while keeping every key in one draw call.
  const skinCanvas=document.createElement('canvas');skinCanvas.width=skinCanvas.height=1;
  const boardSkin={value:new THREE.CanvasTexture(skinCanvas)},skinMix={value:0};
  boardSkin.value.anisotropy=atlasMap.anisotropy;
  const shadePaws=[K.V(0,12,0),K.V(0,12,0),K.V(0,12,0)];
  const capsMaterial = new THREE.MeshBasicMaterial({map:atlasMap,vertexColors:true,side:THREE.DoubleSide});
  capsMaterial.onBeforeCompile = shader => {
    shader.uniforms.deskSkin=boardSkin;shader.uniforms.deskBlend=skinMix;
    shader.uniforms.pads={value:shadePaws};
    shader.vertexShader='varying vec3 keyPoint; attribute vec3 skinCoords; varying vec3 deskUV;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nkeyPoint=(modelMatrix*vec4(position,1.)).xyz;deskUV=skinCoords;deskUV.z*=clamp((position.y-0.156)/0.032,0.0,1.0);');
    shader.fragmentShader=`
      varying vec3 keyPoint;
      uniform vec3 pads[3];
      float contactShadow(vec3 point,float radius){
        vec3 gap=point-keyPoint;
        float lift=max(0.,gap.y);
        float d=length(gap.xz*vec2(1.,.91))/(radius+lift*.21);
        return (1.-smoothstep(.29,1.65,d))*(1.-smoothstep(.017,.31,lift))*smoothstep(-.055,-.013,gap.y);
      }
    `+'uniform sampler2D deskSkin; uniform float deskBlend; varying vec3 deskUV;\n'+shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float paper = texture2D(map, vUv).r;
        if (deskBlend>0.0 && deskUV.z>0.0) {
          vec4 skin=texture2D(deskSkin,deskUV.xy);
          diffuseColor.rgb=mix(diffuseColor.rgb,skin.rgb,deskBlend*skin.a*deskUV.z);
        }
        float brightness = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 glyph = brightness < 0.52 ? vec3(1.0) : vec3(0.21, 0.19, 0.18);
        diffuseColor.rgb = mix(glyph, diffuseColor.rgb, paper);
        float shade=max(max(contactShadow(pads[0],.174),contactShadow(pads[1],.174)),contactShadow(pads[2],.105));
        diffuseColor.rgb*=1.-vec3(.32,.32,.27)*shade;`);
  };
  const caps=new THREE.Mesh(geometry,capsMaterial);board.add(caps);
  const liveColor=new THREE.Color(), sideColors={};
  function paintKey(k) {
    const pos=geometry.attributes.position,col=geometry.attributes.color;
    liveColor.copy(k.base).lerp(HIT,k.glow);
    for(let j=0;j<20;j++) {
      const i=k.first+j;
      pos.setY(i,basePositions[i*3+1]-k.depth);
      const c=j<4?liveColor:sideColors[k.kind];
      col.setXYZ(i,c.r,c.g,c.b);
    }
    pos.needsUpdate=true; col.needsUpdate=true;
  }
  let legendDesign;
  function legends() {
    ink.fillStyle='white'; ink.fillRect(0,0,atlas.width,atlas.height);
    ink.fillStyle='black'; ink.textAlign='center'; ink.textBaseline='middle';
    for(const k of keys.values()){
      ink.save(); ink.translate(k.slotX+32,k.slotY+32);
      ink.scale(k.height/k.w,1);
      ink.font='600 38px -apple-system, Arial, sans-serif';
      ink.fillText(k.label,0,1,54*k.w/k.height);
      if(k.code==='Space' && legendDesign){
        ink.save();ink.strokeStyle='black';ink.lineWidth=2.5;ink.lineCap='round';
        for(const side of [-1,1]){
          ink.save();ink.translate(side*k.w*17,0);ink.beginPath();
          for(let i=0;i<3;i++){
            const x=(i-1)*9;
            if(Editions.ids.includes(legendDesign)){ink.moveTo(x-4,0);ink.lineTo(x,-6);ink.lineTo(x+4,0);ink.lineTo(x,6);ink.lineTo(x-4,0);}
            if(legendDesign==='radio'){const h=i===1?12:6;ink.moveTo(x,-h);ink.lineTo(x,h);}
            if(legendDesign==='rover'){ink.moveTo(x-4,-8);ink.lineTo(x+3,0);ink.lineTo(x-4,8);}
            if(legendDesign==='vinyl'){ink.moveTo(0,-(5+i*5));ink.arc(0,0,5+i*5,-Math.PI/2,Math.PI/2);}
            if(legendDesign==='sleeper'){ink.moveTo(x,-6);ink.lineTo(x,6);ink.moveTo(x-5,0);ink.lineTo(x+5,0);}
            if(legendDesign==='soda'){const r=i===1?5:3;ink.moveTo(x+r,x/2);ink.arc(x,x/2,r,0,Math.PI*2);}
            if(legendDesign==='reef'){ink.moveTo(x-5,2);ink.quadraticCurveTo(x,-7,x+5,2);}
          }
          ink.stroke();ink.restore();
        }
        ink.restore();
      }
      ink.restore();
    }
    atlasMap.needsUpdate=true;
  }
  legends();
  const boardPoint = V();
  K.keyboard = {
    shadePaws,
    // The far row projects beyond the case on some layouts.
    group:board, hitMeshes:[caseMesh,plate,caps],
    get width() { return W; },
    get depth() { return D; },
    get layout() { return layout.id; },
    get count() { return keys.size; },
    rhythmKey(side,index=0) { return rhythmKeys[side][index]; },
    releaseAll() {
      keys.forEach(key => {
        key.weight = 0; key.down = false; key.glowHold = 0;
        if(key.glow || key.depth){
          key.glow=key.depth=0;
          paintKey(key);
        }
      });
    },
    weigh(cx, half, points = []) {
      keys.forEach(key => {
        const x = board.position.x + key.x, z = board.position.z + key.z;
        const paw = points.some(p => Math.abs(p.z - z) < .09 && Math.abs(p.x - x) < .10);
        key.weight = Number(paw || (x > cx - half && x < cx + half));
      });
    },
    setTheme(name, custom) {
      if (custom && typeof custom === 'object') customDesk = readDesk(custom);
      const suite = Object.prototype.hasOwnProperty.call(SUITES, name) ? SUITES[name] : null;
      const desk = name === 'custom' ? customDesk : suite;
      if (!desk && !Object.prototype.hasOwnProperty.call(THEMES, name)) name = 'cream';
      selectedTheme=name;
      const design=Object.hasOwn(DeskConcepts.designs,name)?name:null;
      if(legendDesign!==design){legendDesign=design;legends();}
      const sticker=name==='cream' && (!skins.board || skins.board.kind==='classic');
      const plainMouse=(!skins.mouse || skins.mouse.kind==='classic');
      const stamp=(name==='custom' ? JSON.stringify(customDesk) : name)+'|'+drinkId+'|'+sticker+'|'+plainMouse+'|'+(skins.mouse?.kind||'classic');
      if (stamp === currentDesk) return;
      currentDesk = stamp;
      const th = desk ? deskBoard(desk) : THEMES[name];
      caseInk.visible=caseFish.visible=sticker;
      for(const mark of guideMarks) mark.visible=!sticker;
      caseRim.scale.set(sticker?(W+.115)/(W+.05):1,sticker?1.10:1,sticker?(D+.115)/(D+.05):1);
      caseRim.position.y=sticker?-.014:0;
      caseRim.material.color.set(sticker?'#fffdf1':'#f4f1e6');
      ['base', 'mod', 'orange'].forEach((kind, i) => COLORS[kind].set(th.tops[i]));
      ['base','mod','orange'].forEach((kind,i)=>{sideColors[kind]=new THREE.Color(th.sides[i]);});
      caseMesh.material.color.set(th.case);
      plate.material.color.set(th.plate);
      applyDeskProps(desk, suite && !DeskConcepts.designs[name] ? name : null, plainMouse);
      for(const k of keys.values()){
        const special=DeskConcepts.designs[name] && (k.code==='Space' || /^Arrow/.test(k.code) || (name==='rover' && ['KeyW','KeyA','KeyS','KeyD'].includes(k.code)));
        k.base=COLORS[special?(k.code==='Space'?'mod':'orange'):k.kind];
      }
      for (const key of keys.values()) paintKey(key);
    },
    randomLetter() { return letterKeys[Math.floor(Math.random() * letterKeys.length)]; },
    rearLip(x,out) {
      return board.localToWorld(out.set(x-board.position.x,H+.013,-D/2+.047));
    },
    surfaceAt(x, z) {
      const dx = x - board.position.x, dz = z - board.position.z;
      const edge = Math.max(Math.abs(dx) - W * .5, Math.abs(dz) - D * .5);
      const clearance = H + .01 + CAP_H - .024 - dz * Math.sin(board.rotation.x);
      return board.position.y + clearance * (1 - K.smooth(-.02,.06,edge));
    },
    resolve(code) { return keys.get(ALIAS[code] ?? code) ?? null; },
    pick(ray) {
      if(!board.visible || !caps.visible)return null;
      const hit=ray.intersectObject(caps,false)[0];
      if(!hit)return null;
      // Each switch occupies a contiguous range in the shared index buffer.
      // This also respects tilted layouts, double-height Enter and wide keys.
      const index=hit.faceIndex*3;
      for(const k of keys.values()){
        if(index>=k.firstTriangle && index<k.firstTriangle+k.triangleCount)return k;
      }
      return null;
    },
    outsideKey(code) {
      const label = knownLabels.get(ALIAS[code] ?? code);
      return label ? {code, label:code.startsWith('Numpad') ? 'Num ' + label : label, x:.07-W/2, z:D/2, depth:0} : null;
    },
    leftHand: code => leftKeys.has(code),
    keyTop(key, out = boardPoint) {
      board.updateWorldMatrix(true,false);
      return board.localToWorld(out.set(key.x,H + CAP_H + .01 - key.depth,key.z));
    },
    update(dt) {
      const inkpaw = K.cat.art.fullFigure;
      for (const key of keys.values()) {
        const held = Number(key.down), travel = held ? .032 : key.weight * .024;
        // Let the colour show as the paw lifts, without delaying key travel.
        if (held && inkpaw) key.glowHold = .15;
        else if (key.glowHold > 0) key.glowHold = Math.max(0, key.glowHold - dt);
        const lit = held || key.glowHold > 0;
        const shift = travel - key.depth, light = Number(lit) - key.glow;
        if (Math.abs(shift) + Math.abs(light) < .0001) continue;
        key.depth += shift * K.approach(held ? 58 : 26,dt);
        key.glow += light * K.approach(lit ? 43 : inkpaw ? 10 : 5,dt);
        paintKey(key);
      }
    },
  };
  // Two clipped copies of the actual board carry its current theme and moving key geometry
  // through the brief break-apart gag. They exist only while the action is on screen.
  let fragments=null;
  K.keyboard.breakApart = function(age) {
    if (age<0 || age>1) {
      if(fragments){
        for(const piece of fragments.halves){K.scene.remove(piece);piece.traverse(o=>{if(o.material)o.material.dispose();});}
        for(const key of fragments.flying){K.scene.remove(key);key.geometry.dispose();}
        K.renderer.localClippingEnabled=fragments.oldClipping;fragments=null;
      }
      return;
    }
    if(!fragments){
      const oldClipping=K.renderer.localClippingEnabled; K.renderer.localClippingEnabled=true;
      const halves=[-1,1].map(side=>{
        const half=board.clone(true);half.userData.side=side;
        const plane=new THREE.Plane(V(side,0,0),-board.position.x*side);
        half.userData.cut=plane;
        half.traverse(obj=>{if(obj.material){
          const source=obj.material;
          obj.material=source.clone();obj.material.onBeforeCompile=source.onBeforeCompile;obj.material.clippingPlanes=[plane];
        }});
        K.scene.add(half);return half;
      });
      const flying=['KeyU','KeyE','Digit7','KeyD','KeyM',keys.has('F4')?'F4':'Digit4','KeyL','KeyX'].map((code,i)=>{
        const k=keys.get(code),g=new THREE.BufferGeometry(), local=[];
        for(let j=0;j<20;j++){const v=(k.first+j)*3;local.push(basePositions[v]-k.x,basePositions[v+1]-(H+.01),basePositions[v+2]-k.z);}
        g.setAttribute('position',new THREE.Float32BufferAttribute(local,3));
        for(const name of ['uv','color','skinCoords']){
          const attr=geometry.attributes[name],size=attr.itemSize;
          g.setAttribute(name,new THREE.Float32BufferAttribute(attr.array.slice(k.first*size,(k.first+20)*size),size));
        }
        const idx = k.firstTriangle;
        g.setIndex(Array.from(geometry.index.array.subarray(idx,idx+k.triangleCount),v=>v-k.first));
        const mesh=new THREE.Mesh(g,capsMaterial);
        mesh.userData.start=V(k.x,H+.01,k.z);mesh.userData.side=k.x<0?-1:1;
        K.scene.add(mesh);return mesh;
      });
      fragments={halves,flying,oldClipping};
    }
    const flight=K.clamp(age/.68,0,1), extent=(1-K.smooth(.62,1,age))*K.smooth(0,.16,age);
    for(const half of fragments.halves){
      const side=half.userData.side;
      half.position.copy(board.position);half.rotation.copy(board.rotation);
      half.position.x+=side*extent*.18;half.rotation.z+=side*extent*.17;half.visible=true;
      half.updateMatrixWorld();half.userData.cut.setFromNormalAndCoplanarPoint(V(side,0,0).applyQuaternion(half.quaternion),half.position);
    }
    for(const [i,key] of fragments.flying.entries()){
      const side=key.userData.side,arc=Math.sin(flight*Math.PI);
      key.visible=flight<1;
      key.position.copy(key.userData.start).applyMatrix4(board.matrixWorld);
      key.position.x+=side*flight*(.25+i*.054);
      key.position.y+=arc*(.57+i*.046)-flight*flight*.16;
      key.position.z+=flight*(.23+(i%3)*.10);
      key.rotation.set(flight*(4+i),flight*3,side*flight*5);
    }
  };

  // Cross-sections through the shell provide its surface, the button overlays and
  // the coordinate used when printing a custom decal onto the curved back.
  const mouse = new THREE.Group(), shape = new THREE.Group();
  const MOUSE_HOME = V(-1.32,.02,.52), mouseProfile = V(1,1,1);
  const MW = .145, MH = .10, ML = .21;
  mouse.name = 'InkPaw mouse';
  // Every design is a self-contained wireless body. All printed details
  // travel with the shell and the grip target through a theme switch.
  shape.name = 'Wireless mouse shell';
  mouse.add(shape); K.scene.add(mouse);
  shape.rotation.y = -.15;
  mouse.position.copy(MOUSE_HOME);
  let MOUSE_ROOM = board.position.x - W / 2 - .215 - MOUSE_HOME.x;
  const breadth = z => (1 - .08 * z) * Math.sqrt(Math.max(0,1 - z ** 4));
  const crown = z => (1 - .21 * z) * Math.sqrt(Math.max(0,1 - z * z));
  function onTop(x,z) {
    const v = z / ML, span = Math.max(.00001,MW * breadth(v));
    return MH * crown(v) * Math.sqrt(Math.max(0,1 - (x / span) ** 2));
  }
  function mouseSurface(xSteps,zSteps,point) {
    const coords = [], indices = [], uvs = [];
    for (let z = 0; z <= zSteps; z++) for (let x = 0; x <= xSteps; x++) {
      const [px, py, pz] = point(x / xSteps, z / zSteps);
      coords.push(px,py,pz); uvs.push(.5+px/2,.5-pz/2);
      if (x < xSteps && z < zSteps) {
        const a = coords.length/3 - 1, b = a+xSteps+1;
        indices.push(a,a+1,b, a+1,b+1,b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    return geometry;
  }
  const shellGeometry = mouseSurface(24,28,(arc,length) => {
    const z = 1.998*length-.999, angle = arc*Math.PI;
    return [breadth(z)*Math.cos(angle),crown(z)*Math.sin(angle),z];
  });
  const bodyMat = new THREE.MeshBasicMaterial();
  const dome = new THREE.Mesh(shellGeometry,bodyMat);
  dome.scale.set(MW,MH,ML); shape.add(dome);
  const outline = (color,order) => {
    const layer = new THREE.Mesh(shellGeometry,K.back(color));
    layer.renderOrder = order; shape.add(layer); return layer;
  };
  const mousePaper = outline('#fffdf1',-2), mouseInk = outline('#212532',-1);
  // The dome is open underneath. Its back faces cannot outline the near
  // edge when the white paw and the shell meet. Trace the actual footprint.
  const mouseFoot = new K.TaperTube(48,5,K.flat('#303644'),1);
  mouseFoot.update((u,p)=>{
    const a=2*Math.PI*u,z=.999*Math.sin(a);
    return p.set(Math.sign(Math.cos(a))*MW*breadth(z),.004,ML*z);
  },()=>.008);
  shape.add(mouseFoot.mesh);
  const seam = new K.TaperTube(10,5,K.flat('#35453e'),2);
  seam.update((u,p) => {
    const z = ML * (.13 + u * .80);
    return p.set(0,onTop(0,z)+.0024,z);
  }, u => .002 + .0018*Math.sin(u*Math.PI));
  shape.add(seam.mesh);
  const wheelBase = new THREE.Color('#4088d7'), wheelLit = new THREE.Color('#65d7b8');
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1,1,2,18).rotateZ(Math.PI/2),K.flat('#4088d7'));
  const tread = new THREE.Mesh(new THREE.BoxGeometry(2,1,1),K.flat('#285953'));
  wheel.position.set(0,onTop(0,.089)+.004,.089);
  wheel.renderOrder = 7; tread.renderOrder = 8;
  shape.add(wheel,tread);
  function buttonCap(side,color) {
    const geometry = mouseSurface(10,12,(u,v) => {
      const z = .027 + .171 * v, edge = breadth(z/ML) * MW;
      const x = side * (.005 + (edge*.965 - .005) * u);
      return [x, onTop(x,z)+.0028,z];
    });
    const cap = new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
    cap.visible = false; shape.add(cap); return cap;
  }
  const buttons = [buttonCap(1,'#68b5ff'),buttonCap(-1,'#ffa564')];
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(1,12,8),K.flat('#ab8555'));
  thumb.scale.set(.010,.039,.012); thumb.rotation.x = Math.PI / 2; thumb.position.set(-.136,.039,.008); shape.add(thumb);
  const rippleMat = new THREE.MeshBasicMaterial({transparent:true,depthWrite:false});
  const ripple = new THREE.Mesh(new THREE.RingGeometry(.91,1,36).rotateX(-Math.PI/2),rippleMat);
  ripple.name = 'Mouse contact'; ripple.position.y = .004; ripple.visible = false; mouse.add(ripple);
  const mouseCue = K.createMouseCue(mouse);
  let scrollAction, scrollTime = 0, wheelPhase = 0, wheelDirection = 1;
  function showMouseState(prop) {
    const click = prop.leftDown && prop.rightDown ? 'both' : prop.middleDown ? 'middle' :
      prop.leftDown ? 'left' : prop.rightDown ? 'right' : null;
    const action = scrollTime > 0 ? scrollAction : click;
    if (mouse.visible && action) mouseCue.show(action,scrollTime > 0 ? K.smooth(0,.14,scrollTime) : 1);
    else mouseCue.hide();
  }
  const positionFilter = new K.Spring(V(),4,.88);
  const buttonFields = ['leftDown','rightDown','middleDown'];
  // Shift the shell and its hit area together to keep the center within
  // reach of the planted paw, including when the other paw is typing.
  const mouseInset = () => K.cat?.art?.mesh?.name==='InkPawFullFigure' ? .065 : 0;
  K.mouseProp = {
    group:mouse, home:MOUSE_HOME, hitMeshes:[dome], target:V(), offset:V(),
    pressed:0, rippleAge:1, wheelGlow:0, leftDown:false, rightDown:false, middleDown:false,
    slide(dx,dz) {
      this.target.x = THREE.MathUtils.clamp(dx + this.target.x,-.16,.28);
      this.target.z = THREE.MathUtils.clamp(dz + this.target.z,-.24,.24);
    },
    resetTravel() {
      this.offset.setScalar(0); this.target.setScalar(0);
      positionFilter.set(this.offset);
      mouse.position.copy(this.home);
      mouse.position.x+=mouseInset();
    },
    update(dt,down,sleeping) {
      if (sleeping) this.target.multiplyScalar(Math.exp(-3*dt));
      this.offset.copy(positionFilter.step(this.target,dt));
      const inset=mouseInset(), room = Math.max(.001,MOUSE_ROOM-inset*.45);
      // Keep the solid cat's grip inside the panel at its outward drag stop.
      if(this.offset.x<-.04 && inset)
        this.offset.x=-.04+.004*Math.expm1((this.offset.x+.04)/.004);
      if (this.offset.x > 0) this.offset.x = room * -Math.expm1(-this.offset.x/room);
      mouse.position.addVectors(this.home,this.offset);
      mouse.position.x+=inset;
      this.pressed = K.mix(this.pressed,Number(!!down),K.approach(33,dt));
      shape.scale.set(1+.045*this.pressed,1-.17*this.pressed,1+.025*this.pressed).multiply(mouseProfile);
      this.wheelGlow = Math.max(0,this.wheelGlow - 2.8*dt);
      const amount = Math.max(this.wheelGlow,Number(this.middleDown));
      wheel.material.color.copy(wheelBase).lerp(wheelLit,amount);
      wheel.scale.set(.015+.008*amount,.015+.008*amount,.031+.008*amount);
      tread.visible = this.wheelGlow > 0;
      if (tread.visible) {
        wheelPhase = (wheelPhase + dt*wheelDirection*19) % (2*Math.PI);
        tread.position.copy(wheel.position);
        tread.position.y += Math.abs(Math.cos(wheelPhase)) * wheel.scale.y;
        tread.position.z += Math.sin(wheelPhase) * wheel.scale.z;
        tread.scale.set(.015,.003,.006);
      }
      this.rippleAge = Math.min(1,this.rippleAge+dt/.45);
      ripple.visible = mouse.visible && this.rippleAge < 1;
      ripple.scale.setScalar(.19 + .24 * Math.sqrt(this.rippleAge));
      rippleMat.opacity = .82 * (1-this.rippleAge);
      scrollTime = Math.max(0,scrollTime-dt);
      showMouseState(this);
    },
    button(down,index) {
      const field = buttonFields[index];
      if (!field) return;
      this[field] = down;
      if (index < 2) buttons[index].visible = down;
      if (down) {
        this.pressed = 1; this.rippleAge = 0; scrollTime = 0;
        rippleMat.color.set(['#68b5ff','#ffa564','#65d7b8'][index]);
      }
      showMouseState(this);
    },
    scroll(direction) {
      wheelDirection = Math.sign(direction);
      scrollAction = direction > 0 ? 'up' : 'down';
      scrollTime = .55; this.wheelGlow = 1;
    },
    clearFeedback() {
      for (const field of buttonFields) this[field] = false;
      for (const cap of buttons) cap.visible = false;
      this.rippleAge = 1; this.wheelGlow = this.pressed = scrollTime = 0;
      tread.visible = ripple.visible = false;
      wheel.material.color.copy(wheelBase); mouseCue.hide();
    },
    setLanguage(locale) { mouseCue.setLanguage(locale); },
    setVisible(on) {
      if (!on && mouse.visible) this.clearFeedback();
      mouse.visible = on;
    },
    top(out) {
      const solid=K.cat?.art?.mesh?.name==='InkPawFullFigure';
      // Aim the palm at the crown. Offset the toe anchor toward the
      // buttons and compensate for the shell's yaw in the front view.
      const x=solid?.014:0, z=solid?.047:-.063;
      shape.updateWorldMatrix(true,false);
      return shape.localToWorld(out.set(x,onTop(x,z)+(solid?.004:.045),z));
    },
  };

  const CUP_HOME = V(-1.18,.02,-.23), cup = new THREE.Group();
  const classicCup = new THREE.Group();
  classicCup.name = 'drink-classic'; cup.add(classicCup);
  cup.position.copy(CUP_HOME); K.scene.add(cup);
  const cupHeight = .249, cupRadius = .15, steam = [];
  let drinkModel = null, drinkId = 'classic';
  const glazeMaterial = color => new THREE.MeshBasicMaterial({color,transparent:true,side:THREE.DoubleSide});
  const glaze = {
    body:glazeMaterial('#80a898'), coffee:glazeMaterial('#694735'), crema:glazeMaterial('#c89761'),
  };
  const porcelain = glazeMaterial('#efeadd'), footInk = glazeMaterial('#414b42');
  const cupMaterials = [glaze.body,glaze.coffee,glaze.crema,porcelain,footInk];
  function pottery(surface, material, name) {
    const profile = surface.map(([r,y]) => new THREE.Vector2(r,y));
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile,40),material);
    mesh.name = name; classicCup.add(mesh); return mesh;
  }
  // The foot, flared wall, rolled lip and inner wall are separate glazed surfaces.
  const classicBody = pottery([[.068,.010],[.091,.014],[.116,.036],[.137,.084],[.148,.163],
    [.154,.230],[.150,.243],[.138,.237],[.135,.201],[.130,.117],[.109,.049],[.092,.03],[.001,.03]],glaze.body,'classicDrinkBody');
  pottery([[.064,0],[.090,.001],[.094,.008],[.092,.017],[.078,.020]],footInk,'foot ring');
  pottery([[.148,.235],[.156,.237],[.158,.244],[.154,.249],[.143,.249],[.138,.244],[.138,.237]],porcelain,'glazed rim');
  const handlePath = new THREE.CatmullRomCurve3([
    V(-.141,.185,.003),V(-.195,.192,.004),V(-.224,.172,.003),
    V(-.223,.119,.001),V(-.188,.078,0),V(-.127,.073,0),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handlePath,24,.015,8,false),glaze.body);
  handle.name = 'folded handle'; classicCup.add(handle);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(.14,44).rotateX(-Math.PI/2),glaze.coffee);
  coffee.position.y = cupHeight-.009;
  const foam = new THREE.Mesh(new THREE.RingGeometry(.063,.068,32,1,.33,4.85).rotateX(-Math.PI/2),glaze.crema);
  foam.scale.z = .74; foam.position.set(-.018,cupHeight-.008,.013);
  const tea = new THREE.Group();
  tea.name='Water';tea.position.y=cupHeight;
  coffee.position.y-=cupHeight;foam.position.y-=cupHeight;
  tea.add(coffee,foam);classicCup.add(tea);
  const emblem = new THREE.Shape();
  emblem.moveTo(-.037,-.021); emblem.quadraticCurveTo(-.055,.018,-.027,.032);
  emblem.quadraticCurveTo(-.005,.050,.021,.044); emblem.quadraticCurveTo(.030,.012,.002,-.005);
  emblem.quadraticCurveTo(-.013,-.016,-.037,-.021);
  glaze.print = new THREE.Mesh(new THREE.ShapeGeometry(emblem),porcelain);
  glaze.print.position.set(.018,.142,.150); classicCup.add(glaze.print);
  cup.userData = {mats:cupMaterials,glaze,top:cupHeight};

  for (const [offset,phase] of [[-.034,0],[.037,.50]]) {
    const line = new THREE.MeshBasicMaterial({color:'#fff9e9',transparent:true,depthWrite:false});
    const stroke = new THREE.MeshBasicMaterial({color:'#847769',transparent:true,depthWrite:false,side:THREE.BackSide});
    const tube = new K.TaperTube(14,5,line,3), edge = new K.TaperTube(14,5,stroke,2);
    tube.mesh.name = 'teaVapour'; edge.mesh.name = 'teaVapourEdge';
    steam.push({tube,edge,offset,phase}); cup.add(edge.mesh,tube.mesh);
  }
  // Move the actual desk object under a rim pivot. Its materials, badge,
  // handle and scale survive the entire trip. A coaster stays on the desk.
  let carried=null,pendingStyle;
  function refill(){
    const liquid=drinkModel?drinkModel.liquid:tea;
    if(!liquid||carried)return;
    liquid.position.y=cup.userData.top;
    liquid.scale.set(1,1,1);
  }
  function pickUp(){
    if(carried||!cup.visible||!K.cup.opacity)return null;
    const at=cup.position.clone(),depth=cup.userData.top,radius=K.cup.radius;
    const saucer=drinkModel?.saucer,straw=drinkModel?.straw;
    const liquid=drinkModel?drinkModel.liquid:tea;
    const dish=new THREE.Group(),lip=new THREE.Group();
    dish.name='mealProp';dish.userData.kind='water';
    dish.position.copy(at);dish.position.y+=depth;
    lip.name='Rim';dish.add(lip);
    const lid=drinkId==='rover';
    const edge=lid?.071:radius*.97;
    const taper=drinkModel?.23/depth:.51;
    // Keep the level of the last sip between trips. Smaller sips near
    // the bottom keep the far rim clear of the face on repeated drinks.
    const start=liquid?depth-liquid.position.y:0;
    const available=Math.min(.40*depth,.69*edge)-start;
    let consumed=start;
    lip.position.set(0,lid?.004:0,-edge);
    const swivel=straw?Math.atan2(straw[0],-straw[2]):0;
    if(straw)lip.position.set(0,straw[1]-depth,-Math.hypot(straw[0],straw[2]));
    if(saucer){
      K.scene.add(saucer);
      saucer.position.copy(at);
    }
    dish.add(cup);
    cup.position.set(0,-depth,0);
    cup.rotation.set(0,0,0);
    K.cup.setOpacity(1);
    const serving=carried={dish,lip,depth,at,radius:lid?.126:radius,extra:Math.max(0,CUP_HOME.x-at.x),
      pour(raise,contact,progress,time){
        consumed=start+.80*available*progress;
        const drop=consumed+(straw?0:Math.min(.027,.36*available)*(1-progress)*raise);
        const slope=straw?0:(lid?.56:(drop+.004)/edge)*contact;
        dish.rotation.x=-Math.atan(slope);
        cup.rotation.y=swivel*K.smooth(.08,.84,raise);
        if(liquid){
          // Scale the free surface to the taper, sliding it toward the
          // drinking edge where the cross section of the cup is wider.
          const scale=1-drop*taper,shift=-taper*radius*radius*slope;
          liquid.matrixAutoUpdate=false;
          liquid.matrix.set(scale,0,0,0, 0,1,-scale*slope,depth-drop-shift*slope,
            0,0,scale,shift, 0,0,0,1);
          liquid.matrixWorldNeedsUpdate=true;
        }
        K.cup.update(time,1-K.smooth(.04,.76,raise));
      },
      dispose(){
        if(carried!==serving)return;
        K.scene.add(cup);cup.position.copy(at);cup.rotation.set(0,0,0);
        if(saucer){drinkModel.group.add(saucer);saucer.position.set(0,0,0);}
        if(liquid){
          liquid.position.y=depth-consumed;
          liquid.scale.set(1-consumed*taper,1,1-consumed*taper);
          liquid.matrixAutoUpdate=true;liquid.updateMatrix();
        }
        carried=null;
        if(pendingStyle!==undefined){
          K.cup.setStyle(pendingStyle);
          pendingStyle=undefined;
          if(selectedTheme==='custom')K.cup.hitMeshes[0].setGlaze?.(glaze.body.color);
        }
      }
    };
    return serving;
  }
  K.cup = {
    pickUp,refill,get carried(){return !!carried;},
    group:cup, home:CUP_HOME, radius:cupRadius, hitMeshes:[classicBody], opacity:1,
    get model() { return drinkModel?.group || classicCup; },
    setOpacity(value) {
      if(cup.visible && value<=.01)refill();
      cup.visible = value > .01;
      if (value === this.opacity) return;
      this.opacity = value;
      const materials = drinkModel ? drinkModel.materials : cupMaterials;
      for (const material of materials) material.opacity = value;
    },
    setStyle(style) {
      const next = Object.hasOwn(DeskObjects.cups,style) ? style : 'classic';
      if (carried){pendingStyle=next;return;}
      if (next === drinkId) return;
      DeskConcepts.dispose(drinkModel?.group);
      drinkId = next; drinkModel = DeskObjects.drink(next);
      classicCup.visible = !drinkModel;
      if (drinkModel) cup.add(drinkModel.group);
      this.hitMeshes[0] = drinkModel?.group.children[0] || classicBody;
      if(drinkModel)for(const m of drinkModel.materials)m.opacity=this.opacity;
      if (!drinkModel) cupMaterials.forEach(m => { m.opacity = this.opacity; });
      cup.userData.top = drinkModel?.top ?? cupHeight;
      this.radius = drinkModel?.radius ?? cupRadius;
      refill();
      for (const {tube,edge} of steam) tube.mesh.visible = edge.mesh.visible = false;
    },
    update(t, calm = 1) {
      if (drinkModel && !drinkModel.hot) return;
      for (const {tube,edge,offset,phase} of steam) {
        const age = (t * .62 + phase) % 1;
        const alpha = Math.sin(age * Math.PI) * calm * this.opacity;
        tube.mesh.visible = edge.mesh.visible = alpha > .025;
        if (!tube.mesh.visible) continue;
        tube.mesh.material.opacity = .95 * alpha; edge.mesh.material.opacity = .52 * alpha;
        const radius = u => Math.sin(u*Math.PI) ** .65;
        tube.update((u,v) => {
          const wave = Math.sin(u*5.8 - age*3.9 + phase);
          return v.set(offset + .041*u*wave,cup.userData.top + .018 + .13*age + u*(.24+.10*age),.012 + .007*u);
        },u => .017*radius(u));
        edge.outline(tube,u => .006*radius(u));
      }
    },
  };

  // Original enamel designs. Draw once when the suite changes and share the small texture
  // across the case badge, curved mouse transfer and mug transfer.
  const art = document.createElement('canvas');
  art.width = art.height = 192;
  const pen = art.getContext('2d');
  const transfer = new THREE.CanvasTexture(art);
  transfer.anisotropy = atlasMap.anisotropy;
  function drawTransfer(name) {
    pen.clearRect(0,0,192,192);
    pen.save();
    pen.scale(2,2);
    pen.lineCap = pen.lineJoin = 'round';
    const patch = (path, fill, edge) => {
      const shape = new Path2D(path);
      pen.strokeStyle = '#fff8e8'; pen.lineWidth = 8; pen.stroke(shape);
      pen.fillStyle = fill; pen.fill(shape);
      pen.strokeStyle = edge; pen.lineWidth = 2.5; pen.stroke(shape);
    };
    const line = (path,color,width) => {
      pen.strokeStyle = color; pen.lineWidth = width; pen.stroke(new Path2D(path));
    };
    const oval = (x,y,rx,ry,rotation,color) => {
      pen.beginPath(); pen.ellipse(x,y,rx,ry,rotation,0,Math.PI*2); pen.fillStyle=color; pen.fill();
    };
    if (name === 'paw') {
      patch('M15 56C5 48 9 33 20 32Q24 31 27 35C19 17 32 9 42 17Q46 20 47 26C48 8 65 9 69 22Q72 29 68 37C82 24 93 38 86 53Q85 57 79 60C82 79 67 88 53 81Q48 78 42 81C26 88 12 77 15 56Z','#eaa498','#563c42');
      oval(23,45,5,8,-.4,'#834d58'); oval(37,30,5,8,-.25,'#834d58');
      oval(58,28,5,8,.20,'#834d58'); oval(75,45,5,8,.4,'#834d58');
      patch('M31 63Q34 57 41 51Q47 44 54 51Q59 58 65 63Q72 76 58 74Q49 70 41 74Q27 78 31 63Z','#b86170','#864958');
    } else if (name === 'strawberry') {
      patch('M15 37C18 22 35 20 47 26C66 16 83 27 82 44C80 61 61 83 48 87C34 82 13 58 15 37Z','#e96472','#8c374d');
      patch('M24 28Q31 18 42 22Q45 14 44 9Q51 7 53 20Q65 14 73 19Q69 24 62 27Q71 28 77 36Q59 36 53 31Q49 40 43 43Q40 36 41 31Q30 35 22 34Z','#699361','#476a48');
      for (const [x,y,angle] of [[27,43,-.4],[48,49,0],[68,43,.4],[36,59,-.3],[59,59,.3],[48,73,0]])
        oval(x,y,2.1,3.8,angle,'#fff3c8');
    } else if (name === 'fish') {
      patch('M56 40Q68 28 82 25Q80 41 84 53Q87 62 83 69Q68 66 57 56Z','#f2a16f','#37586b');
      patch('M30 34Q37 25 49 20Q53 28 50 34C62 36 69 43 69 48C66 57 55 64 47 65L43 75Q34 72 31 66Q12 63 8 51Q12 42 22 37Z','#89cfd1','#37586b');
      line('M29 37Q37 49 28 60','#497d89',2.8);
      line('M49 44L56 49L48 54','#497d89',2.8);
      oval(19,48,2.7,2.9,0,'#2f475b');
    } else if (name === 'matcha') {
      patch('M45 68C44 43 57 19 83 12C86 37 76 64 51 69L33 83Q28 85 29 80Z','#83a866','#465d43');
      patch('M47 70C27 71 13 56 9 36C32 33 49 46 51 65Z','#b7cb83','#465d43');
      line('M33 81Q54 63 74 25M48 68Q32 54 18 43M63 43L62 32M61 49L72 44','#536d47',2.7);
    }
    pen.restore();
    transfer.needsUpdate = true;
  }

  const transferMat = new THREE.MeshBasicMaterial({map:transfer, transparent:true, depthWrite:false});
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(.24,.24),transferMat);
  badge.position.set(W/2-.15,.075,D/2+.045);
  badge.rotation.set(-.25,0,-.08);
  board.add(badge);
  const mouseSticker = new THREE.PlaneGeometry(.124,.14,10,10);
  const vertices = mouseSticker.attributes.position;
  for (let i=0; i<vertices.count; i++) {
    const x = vertices.getX(i)-.055, z = .041-vertices.getY(i);
    vertices.setXYZ(i,x,onTop(x,z)+.003,z);
  }
  const mousePrint = new THREE.Mesh(mouseSticker,transferMat);
  shape.add(mousePrint);
  const cupPrint = new THREE.Mesh(new THREE.PlaneGeometry(.169,.169),transferMat.clone());
  cupPrint.position.set(.005,.147,.153);
  cupPrint.renderOrder = 2;
  classicCup.add(cupPrint);
  cupMaterials.push(cupPrint.material);

  const charmAnchor=new THREE.Group();charmAnchor.position.set(1.40,.024,.29);K.scene.add(charmAnchor);
  let charm=null,charmId='none',signalTime=0,spin=0,swimTime=0;
  K.deskOrnament={
    get model(){return charm?.group;},
    set(id){
      if(!Object.hasOwn(DeskObjects.ornaments,id))id='none';
      if(charmId===id)return;
      DeskConcepts.dispose(charm?.group);charmId=id;charm=DeskObjects.ornament(id);
      if(charm)charmAnchor.add(charm.group);
      signalTime=spin=swimTime=0;
    },
    key(){if(charm?.react){charm.react();signalTime=.45;}},
    wheel(direction){if(charm?.turn)spin=K.clamp(spin+Math.sign(direction)*9,-20,20);},
    click(){if(charm?.float)swimTime=.92;},
    update(dt){
      if(signalTime>0){signalTime-=dt;if(signalTime<=0)charm.rest();}
      if(spin!==0){charm.turn(spin*dt);spin*=Math.exp(-4*dt);if(Math.abs(spin)<.025)spin=0;}
      if(swimTime>0){swimTime=Math.max(0,swimTime-dt);charm.float(Math.sin((1-swimTime/.92)*Math.PI));}
    }
  };

  function paintMouseShell(desk){
    const paired=Object.hasOwn(DeskConcepts.designs,skins.mouse?.kind);
    if(paired){
      // Preserve the sculpted accessory but let the palette own the shell.
      const map=selectedTheme==='custom'?null:mouseTexture;
      if(bodyMat.map!==map){bodyMat.map=map;bodyMat.needsUpdate=true;}
    }
    bodyMat.color.set(paired && selectedTheme!=='custom' ? 0xffffff : desk?.mouse || DESK_DEFAULTS.mouse);
  }
  function applyDeskProps(desk, motif, plainMouse) {
    for(const [outline,grow] of [[mousePaper,plainMouse ? .047 : .03],[mouseInk,plainMouse ? .022 : .013]]) {
      outline.scale.set(MW+grow,MH+grow,ML+grow);outline.position.y=-grow*.3;
    }
    paintMouseShell(desk);
    if (desk) wheelBase.set(desk.accent);
    else wheelBase.set(plainMouse?'#4088d7':'#b78b4f');
    wheel.material.color.copy(wheelBase);
    const glaze = cup.userData.glaze;
    K.cup.hitMeshes[0].setGlaze?.(selectedTheme==='custom'?desk.cup:undefined);
    glaze.body.color.set(desk?.cup || '#80a898');
    glaze.coffee.color.set(desk?.drink || '#6f4a30');
    glaze.crema.color.set(desk?.foam || '#a77a52');
    glaze.print.visible = !motif;
    badge.visible = mousePrint.visible = cupPrint.visible = !!motif;
    if (motif) drawTransfer(motif);
  }
  // Alternative cases share the same key locations so all keyboard/paw hit tests continue
  // to use a single coordinate system. A photograph spans the actual caps, under their legends.
  const rails={};
  function rail(style,w,d,h,color,z,r){
    const mesh=slab(w,d,h,r,color,.005),geo=mesh.geometry;
    const xyz=geo.attributes.position,uv=geo.attributes.uv,n=geo.attributes.normal;
    for(let i=0;i<xyz.count;i++)uv.setXY(i,.5+xyz.getX(i)/w,Math.abs(n.getY(i))>.6?.5+xyz.getZ(i)/d:(xyz.getY(i)-.005)/h);
    mesh.material.map=boardSkin.value;mesh.material.color.set(style==='arcade'?'#d6c8e5':'#eee7db');
    mesh.position.z=z;mesh.visible=false;board.add(mesh);rails[style]=mesh;
  }
  rail('wood',W+.055,.125,.12,'#915c3c',D/2+.026,.043);
  rail('metal',W+.085,.105,.082,'#a8b1c0',D/2+.04,.024);
  rail('arcade',W+.045,.13,.10,'#605584',D/2+.045,.044);
  const ball=new THREE.Mesh(new THREE.SphereGeometry(1,22,14),K.flat('#a6594d'));
  ball.position.set(-.088,.084,.035);ball.scale.set(.057,.051,.063);shape.add(ball);ball.visible=false;
  const bezel=new THREE.Mesh(new THREE.TorusGeometry(.058,.009,7,26).rotateX(-Math.PI/2),K.flat('#514a44'));
  bezel.position.set(-.085,.071,.035);shape.add(bezel);bezel.visible=false;
  const fin=new THREE.Mesh(new THREE.BoxGeometry(.024,.034,.17),K.flat('#a7b1bb'));
  fin.position.set(-.12,.041,-.018);fin.rotation.z=.22;shape.add(fin);fin.visible=false;
  const mouseCanvas=document.createElement('canvas');mouseCanvas.width=mouseCanvas.height=1;
  const mouseTexture=new THREE.CanvasTexture(mouseCanvas);
  const skins={board:null,mouse:null};
  function surface(part,kind,url,canvas,texture){
    const previous=skins[part];
    if(previous&&previous.kind===kind&&previous.url===url)return false;
    const entry={kind,url};skins[part]=entry;
    const w=kind==='classic'?1:part==='board'?512:256, h=kind==='classic'?1:256;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const g=canvas.getContext('2d');
    DeskStudio.paintPattern(g,w,h,kind);
    texture.needsUpdate=true;
    if(kind==='custom')DeskStudio.localImage(url,image=>{
      if(skins[part]!==entry)return;
      g.clearRect(0,0,w,h);DeskStudio.cover(g,image,w,h);texture.needsUpdate=true;
      window.dispatchEvent(new Event('inkpaw-desk-art'));
    });
    return true;
  }
  let conceptBoard=null,conceptMouse=null;
  K.keyboard.spinVinyl=dt=>{
    if(conceptBoard?.turntable)conceptBoard.turntable.rotation.y-=dt*1.8;
    if(conceptMouse?.turntable)conceptMouse.turntable.rotation.y-=dt*1.8;
  };
  function buildConceptBoard(id){
    DeskConcepts.dispose(conceptBoard);
    conceptBoard=DeskConcepts.model(board,id,'board',W,D);
  }
  function setLayout(id){
    if(!Object.hasOwn(DeskLayouts.names,id))id='auto';
    if(layout.id===id)return false;
    K.keyboard.breakApart(-1);
    layout=DeskLayouts.build(id);
    W=layout.units*U+.12;D=layout.rows.length*ROW+.12;
    chassis.scale.set(W/fullWidth,1,D/fullDepth);
    for(const mark of guideMarks)mark.position.z=D/2+.002;
    caseFish.position.z=D/2+.004;
    badge.position.set(W/2-.15,.075,D/2+.045);
    for(const mesh of Object.values(rails)){mesh.scale.x=W/fullWidth;mesh.position.z=D/2+.025;}
    MOUSE_HOME.x=-1.32+(fullWidth-W)*.46;
    MOUSE_ROOM=board.position.x-(W+.05)/2-.19-MOUSE_HOME.x;
    const previous=geometry;geometry=capGeometry();caps.geometry=geometry;previous.dispose();
    legends();currentDesk='';return true;
  }
  K.keyboard.setKit=function(kit){
    const resized=setLayout(kit.layout);
    const boardKind=kit.keyboard||'classic', mouseKind=kit.mouse||'classic';
    K.cup.setStyle(kit.cupStyle);K.deskOrnament.set(kit.ornament);
    if(surface('board',boardKind,boardKind==='custom'?kit.boardImage:'',skinCanvas,boardSkin.value) || resized){
      buildConceptBoard(boardKind);
      skinMix.value=({wood:.65,metal:.61,arcade:.65,custom:.90})[boardKind]||0;
      for(const [id,mesh] of Object.entries(rails))mesh.visible=id===boardKind;
    }
    if(surface('mouse',mouseKind,mouseKind==='custom'?kit.mouseImage:'',mouseCanvas,mouseTexture)){
      DeskConcepts.dispose(conceptMouse);conceptMouse=DeskConcepts.model(shape,mouseKind,'mouse');
      const scales={radio:[1.04,.99,.99],rover:[.98,1.06,1.08],vinyl:[1.11,.88,.97],classic:[1,1,1],pebble:[1.10,.77,.94],racer:[.93,.95,1.15],trackball:[1.12,1.04,.98],custom:[1,1,1]};
      mouseProfile.fromArray(scales[mouseKind]||scales.classic);
      ball.visible=bezel.visible=mouseKind==='trackball';fin.visible=mouseKind==='racer';
      if(mouseKind==='classic' && bodyMat.map===mouseTexture)mouseTexture.dispose();
      bodyMat.map=mouseKind==='classic'?null:mouseTexture;bodyMat.needsUpdate=true;
    }
    K.keyboard.setTheme(selectedTheme);
  };
  K.keyboard.setTheme('cream');
})();
