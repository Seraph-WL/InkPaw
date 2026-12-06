// Articulated fallback model and attachment rig for the painted desktop pets.
'use strict';
(() => {
  const {V,mix,smooth} = K;
  const fur = {};
  for (const part of ['head','body','tail']) fur[part]=K.furMaterial(part.toUpperCase());
  fur.ears = [-1,1].map(side=>K.furMaterial('EAR',side));
  fur.arms = [-1,1].map(side=>K.furMaterial('ARM',side));
  const border = color => Object.assign(K.back(color),{depthWrite:false});
  const rimMat = border('#f6f3e8'), armRimMat = K.withArmRootPush(border('#8a8984'));
  const bodyOutline = border('#443c36');
  // One extra shared pass around the dark back and tail. Its extrusion is in camera space,
  // so a tiny tail cap gets the same clean paper edge as the much larger haunch.
  const stickerShells = [], paperEdge = K.back('#fffaf0');
  paperEdge.depthWrite = false;
  paperEdge.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <logdepthbuf_vertex>', `
      vec2 outward=(normalMatrix*normal).xy;
      vec4 cutPosition=mvPosition;
      cutPosition.xy+=outward/max(length(outward),.001)*.016;
      gl_Position=projectionMatrix*cutPosition;
      #include <logdepthbuf_vertex>`);
  };
  function addPaperEdge(rim) {
    const paper=new THREE.Mesh(rim.geometry,paperEdge);
    paper.frustumCulled=false;paper.renderOrder=-40;
    rim.add(paper);stickerShells.push(paper);
  }
  const pawMat = K.furMaterial('PAW'), pawRimMat = border('#8f8f8a');
  const overlay = color => new THREE.MeshBasicMaterial({depthTest:false,color});
  const [eyeMats,shineMat,lidMat,pupilMat] = [[overlay('#dcb64a'),overlay('#dcb64a')],overlay('#ffffff'),overlay('#dcb64a'),overlay('#141414')];
  const whiskerMat = overlay('#dedcd4'), noseMat = overlay('#2a2a2a'), mouthMat = overlay('#2a2a2a');
  const blushMat = Object.assign(overlay('#f08a8a'),{transparent:true,opacity:0});
  const body = new THREE.Group(), HOME = V(.02,0,.05);
  body.name = 'InkPaw body'; body.position.copy(HOME); K.scene.add(body);
  const BODY_H = 1.32;
  function radiusAt(y) {
    const t = K.clamp(y / BODY_H,0,1);
    const shoulder = Math.max(0,(t - .40) / .60);
    const neck = Math.sqrt(Math.max(0,1 - shoulder ** 2));
    return .632 * (1 - .43*t*t) * neck * Math.sqrt(1-Math.exp(-Math.max(0,y)/.022));
  }
  // Spin an analytic shoulder and haunch profile. Equal angular samples give the
  // pigment shader the same reference coordinates after a pose or coat change.
  const sections = Array.from({length:41},(_,i) => {
    const y = BODY_H * (.5-.5*Math.cos(Math.PI*i/40));
    return new THREE.Vector2(radiusAt(y),y);
  });
  const bodyGeo = new THREE.LatheGeometry(sections,56);
  bodyGeo.setAttribute('rest',bodyGeo.attributes.position.clone());
  const rimGeo = bodyGeo.clone(), bodyMesh = new THREE.Mesh(bodyGeo,fur.body), bodyRim = new THREE.Mesh(rimGeo,bodyOutline);
  bodyMesh.userData.size = V(1,1,.82); bodyRim.userData.size = V(1.063,1.028,.875);
  bodyRim.renderOrder = -1; body.add(bodyRim,bodyMesh); addPaperEdge(bodyRim);
  const bend = {x:0,z:0,squash:0};
  const lying = {amount:0,path:null,side:[V(0,0,1),V(0,0,1)],kS:[1,1],kF:[1,1],lead:.5,tail:null,hind:null,floor:null};
  const Y_UP = V(0,1,0);
  const lieAt = y => lying.path ? smooth(0,1,lying.amount - (1 - lying.amount) * lying.lead * (1 - K.clamp(y/BODY_H,0,1))) : 0;
  const frame = () => ({p:V(),S:V(1,0,0),T:V(0,1,0),F:V(0,0,1),ks:1,kf:1,w:0});
  const stations = Array.from({length:33},frame);
  const back = new THREE.CatmullRomCurve3(), cross = V(), forward = V(), tangent = V(), restCenter = V();
  const bank = new THREE.Matrix4(), orient = new THREE.Quaternion(), level = new THREE.Quaternion();
  const bottom = -.45, extent = 1.95;
  function buildSpine() {
    const resting = lying.path && lying.amount > .0001;
    if (resting) back.points = lying.path;
    for (const [i,f] of stations.entries()) {
      const u = i / (stations.length - 1), y = bottom + extent*u, section = K.clamp(y/BODY_H,0,1);
      const lean = smooth(.09,BODY_H,y) ** 1.45;
      f.w = resting ? lieAt(y) : 0;
      f.p.set(bend.x*lean, y - Math.max(0,y)*bend.squash*smooth(.16,BODY_H,y), bend.z*lean);
      f.ks = 1; f.kf = 1; f.S.set(1,0,0); f.T.set(0,1,0); f.F.set(0,0,1);
      if (f.w === 0) continue;
      back.getPoint(u,restCenter); back.getTangent(u,tangent).normalize();
      cross.lerpVectors(lying.side[0],lying.side[1],section);
      forward.crossVectors(cross,tangent);
      if (forward.lengthSq() < 1e-6) forward.set(0,0,1);
      forward.normalize(); cross.crossVectors(tangent,forward).normalize();
      orient.setFromRotationMatrix(bank.makeBasis(cross,tangent,forward));
      level.identity().slerp(orient,f.w);
      f.S.applyQuaternion(level); f.T.applyQuaternion(level); f.F.applyQuaternion(level);
      f.p.lerp(restCenter,f.w);
      f.ks = mix(1,mix(...lying.kS,section),f.w);
      f.kf = mix(1,mix(...lying.kF,section),f.w);
    }
  }
  function localFrame(y, out) {
    const at = (y-bottom)*(stations.length-1)/extent;
    const i = K.clamp(Math.floor(at),0,stations.length-2), blend = at-i;
    const a = stations[i], b = stations[i+1];
    out.p.lerpVectors(a.p,b.p,blend);
    out.S.lerpVectors(a.S,b.S,blend); out.T.lerpVectors(a.T,b.T,blend); out.F.lerpVectors(a.F,b.F,blend);
    out.ks = mix(a.ks,b.ks,blend); out.kf = mix(a.kf,b.kf,blend);
    out.w = mix(a.w,b.w,blend);
    return out;
  }
  const poseFrame = frame();
  function place(x,y,z,out) {
    const f = localFrame(y,poseFrame);
    return out.copy(f.p).addScaledVector(f.S,x*f.ks).addScaledVector(f.F,z*f.kf);
  }
  function frameAt(y, out=frame()) {
    localFrame(y,out); body.updateWorldMatrix(true,false);
    out.p.applyMatrix4(body.matrixWorld);
    out.S.transformDirection(body.matrixWorld); out.T.transformDirection(body.matrixWorld); out.F.transformDirection(body.matrixWorld);
    return out;
  }
  function attach(local,out) {
    body.updateWorldMatrix(true,false);
    return body.localToWorld(place(local.x,local.y,local.z,out));
  }
  const restPos = [bodyGeo,rimGeo].map(g => g.attributes.position.array.slice());

  // Widen the chest and haunches in rest space once per silhouette. The same offsets are
  // applied to the fill and rim, then the original spine poses them and settles them on the desk.
  const chestRest = bodyGeo.attributes.rest.array;
  let lastChest = '';
  function shapeChest(c, long, artId, brush) {
    const kind = c.inkPaw ? 'ink' : c.species === 'dog' ? 'dog' : long ? 'long' : '';
    const key=kind+'/'+(brush?artId:'');
    if(key===lastChest)return;
    lastChest=key;
    const fullness = kind === 'ink' ? 1 : kind === 'long' ? .78 : kind === 'dog' ? .45 : 0;
    for (let i = 0; i < chestRest.length; i += 3) {
      const x = chestRest[i], y = chestRest[i+1], z = chestRest[i+2];
      const angle = Math.atan2(x,z), front = Math.max(0,Math.cos(angle));
      const neck = smooth(.46,.88,y) * (1-smooth(.98,1.17,y));
      const haunch = smooth(.02,.23,y) * (1-smooth(.66,.98,y));
      let fringeDrop=0;
      let width = 1 + fullness*((kind === 'ink' ? .15 : .095)*haunch + (kind === 'ink' ? .22 : .15)*neck);
      let depth = 1 + fullness*front*(.10*haunch + .19*neck);
      if(brush){
        width+=brush.chestWidth*neck+brush.hip*haunch;
        depth+=(brush.chestWidth*.62*neck+brush.hip*.30*haunch)*front;
        if(brush.locks){
          const level=y+.075*front+.018*Math.cos(6*angle);
          // Four staggered planes of long guard hairs overlap both sides of the ruff.
          const locks=[.645,.773,.902,1.025].reduce((sum,h)=>sum+smooth(h-.070,h,level)*(1-smooth(h,h+.024,level)),0);
          width+=brush.locks*locks*(.26+.46*Math.abs(Math.sin(angle)));
          fringeDrop=brush.locks*locks*.30;
          depth+=brush.locks*.34*locks*front;
        }
      }
      for (const rest of restPos) {
        rest[i] = x*width; rest[i+1] = y-fringeDrop; rest[i+2] = z*depth;
      }
    }
  }
  const vertex = V();
  function bendBody() {
    buildSpine();
    if (fullFigure) return;
    for (const [n,mesh] of [bodyMesh,bodyRim].entries()) {
      const shape = mesh.userData.size, buffer = mesh.geometry.attributes.position, rest = restPos[n];
      for (let i=0;i<buffer.count;i++) {
        const p = i*3, x = rest[p]*shape.x*proportions.girth, z = rest[p+2]*shape.z;
        const y = rest[p+1]*shape.y;
        place(x,y,z,vertex);
        if (lying.floor && poseFrame.w > 0) {
          const height = lying.floor(vertex.x+body.position.x, vertex.z+body.position.z)-body.position.y-n*.010;
          const contact = Math.max(0,height - vertex.y) * poseFrame.w;
          vertex.y += contact;
          vertex.x += Math.sign(vertex.x - poseFrame.p.x)*contact*.22;
        }
        buffer.setXYZ(i,vertex.x,vertex.y,vertex.z);
      }
      buffer.needsUpdate = true;
      if (lying.amount > .001) mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    }
  }
  const collarFrame = frame();
  function placeCollar() {
    if (!collar.visible) return;
    const nod = Math.max(0,headPivot.rotation.x + .08);
    const y = COLLAR_Y - (1 - lying.amount) * Math.min(.16,nod*.24);
    const f = localFrame(y,collarFrame), width = radiusAt(y) / collarR;
    collar.position.copy(f.p);
    collar.quaternion.setFromRotationMatrix(bank.makeBasis(f.S,f.T,f.F));
    collar.rotateZ(-.15*bend.x*(1-f.w)); collar.rotateX(.15*bend.z*(1-f.w));
    collar.scale.set(width*f.ks,1,width*f.kf);
    bell.rotation.z = .15*bend.x*(1-f.w);
  }

  const pawShape = new THREE.SphereGeometry(1,28,18);
  const pawPoints = pawShape.attributes.position;
  for (let i=0;i<pawPoints.count;i++) {
    const x=pawPoints.getX(i), y=pawPoints.getY(i), z=pawPoints.getZ(i);
    pawPoints.setXYZ(i,x*(1+.12*z),y<0 ? -.48*Math.sqrt(-y) : y,z+.055*(1-x*x)*(1-y*y));
  }
  pawShape.computeVertexNormals();
  function makePaw(parent,order) {
    const paw = new THREE.Mesh(pawShape,pawMat), rim = new THREE.Mesh(pawShape,pawRimMat);
    paw.renderOrder = order+2; rim.renderOrder = order-2; parent.add(paw,rim);
    return {paw,rim};
  }
  const hind = [-1,1].map(side => {
    const {paw,rim} = makePaw(body,0);
    paw.position.set(.435*side,.061,.397);
    paw.userData = {rim,home:paw.position.clone()};
    return paw;
  });
  const hindLegs = hind.map((_,i) => {
    const leg = K.limb(body,{segments:18,radial:12,fill:fur.arms[i],outline:armRimMat,order:0,edge:.014});
    K.mapFurTube(leg,12);
    leg.all = [...leg.meshes,...leg.rims];
    leg.all.forEach(mesh => { mesh.visible=false; });
    leg.path = new THREE.QuadraticBezierCurve3(V(),V(),V());
    return leg;
  });
  const toeFrame = new THREE.Matrix4(), toeSide = V(), toeUp = V(), toeAxis = V(), pawAngle = new THREE.Quaternion();
  function pawBasis(direction,out,up=Y_UP) {
    toeAxis.copy(direction).normalize();
    toeSide.crossVectors(up,toeAxis);
    if (toeSide.lengthSq()<1e-5) toeSide.set(1,0,0);
    toeSide.normalize(); toeUp.crossVectors(toeAxis,toeSide).normalize();
    return out.setFromRotationMatrix(toeFrame.makeBasis(toeSide,toeUp,toeAxis));
  }
  function copyPawRim(paw,rim,grow) {
    rim.position.copy(paw.position); rim.quaternion.copy(paw.quaternion); rim.scale.copy(paw.scale).addScalar(grow);
  }
  function kickHind(offsets) {
    const blend = lieAt(.15);
    for (const [i,paw] of hind.entries()) {
      const side = i*2-1, leg = hindLegs[i], pose = lying.hind?.[i], home = paw.userData.home;
      place(home.x,home.y,home.z,paw.position);
      if (pose) paw.position.lerp(pose.paw,blend);
      paw.position.add(offsets[i]); paw.scale.set(.17,.10,.15);
      paw.rotation.set(0,side*.25,0);
      if (pose?.toes) paw.quaternion.slerp(pawBasis(pose.toes,pawAngle,pose.top||Y_UP),blend);
      copyPawRim(paw,paw.userData.rim,.016);
      const visible = !!pose && blend>.14 && !speciesParts.whale;
      for (const mesh of leg.all) mesh.visible = visible;
      if (!visible || fullFigure) continue;
      place(side*.29,.33,.08,leg.path.v0);
      leg.path.v1.copy(pose.knee); leg.path.v2.copy(paw.position); leg.path.v2.y+=.034;
      leg.update((t,p)=>leg.path.getPoint(t,p),t=>.145-.051*t);
    }
  }

  const headPivot = new THREE.Group(), neckAnchor = V(0,1.20,.06);
  headPivot.position.copy(neckAnchor); body.add(headPivot);
  const COLLAR_Y = 1.13, collarR = radiusAt(COLLAR_Y);
  const collar = new THREE.Group(), bell = new THREE.Group();
  collar.name='petCollar'; collar.userData.wearable=true; collar.visible=false; body.add(collar);
  const collarMat = K.towardEye(K.flat('#cf6b59'),.07);
  const collarCurve = new THREE.CatmullRomCurve3(Array.from({length:15},(_,i)=>{
    const a = (i/14 - .5) * Math.PI * .92;
    return V(collarR*Math.sin(a),.02-.015*Math.cos(a),.83*collarR*Math.cos(a));
  }));
  const band = new THREE.Mesh(new THREE.TubeGeometry(collarCurve,36,.028,8,false),collarMat);
  const bellMetal = K.towardEye(K.flat('#d9aa56'),.07), darkMetal=K.towardEye(K.flat('#66492e'),.07);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(.056,18,12),bellMetal);
  orb.scale.y = 1.07;
  const bellLoop = new THREE.Mesh(new THREE.TorusGeometry(.020,.005,6,16),darkMetal);
  bellLoop.position.y=.065;
  const seam = new THREE.Mesh(new THREE.TorusGeometry(.053,.004,6,22).rotateX(Math.PI/2),darkMetal);
  seam.position.y=-.014;
  bell.add(orb,bellLoop,seam); bell.position.set(0,-.074,collarR*.84+.016);
  collar.add(band,bell);
  const collarParts=[band,bell];
  const {head,headMesh,headRim,chinMat,chinLine,face,ears,eyes,whiskers,placeEar,turnEar,setLid,setLick,setYawn} =
    K.buildSculptedHead({headPivot,fur,rimMat,overlay,eyeMats,shineMat,lidMat,pupilMat,whiskerMat,noseMat,
      mouthMat,blushMat,getSpeciesParts:()=>speciesParts});
  const outfit={kind:null}, hats={};
  {
    function hat(x,y,tilt,build) {
      const g=new THREE.Group();
      g.position.set(x,y,.02);
      g.rotation.set(-.15,0,tilt);
      g.visible=false;
      g.userData.build=build;g.userData.wearable=true;
      head.add(g);
      return g;
    }
    const piece = (geometry, color, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, K.flat(color));
      mesh.position.set(x, y, z);
      mesh.renderOrder = 18;
      return mesh;
    };
    const oval = (color, x, y, z, rx, ry, rz) => {
      const mesh = piece(new THREE.SphereGeometry(1, 20, 14), color, x, y, z);
      mesh.scale.set(rx, ry, rz);
      return mesh;
    };
    hats.top=hat(.07,.41,-.18,()=>{
      const crown=new THREE.Mesh(new THREE.CylinderGeometry(.19,.172,.28,32),K.flat('#363847'));
      crown.position.y=.155; crown.renderOrder=16;
      const hatBrim=new THREE.Mesh(new THREE.CylinderGeometry(.287,.295,.035,36),K.flat('#252a35'));
      hatBrim.renderOrder=16;
      const hatBand=new THREE.Mesh(new THREE.CylinderGeometry(.178,.175,.062,32),K.flat('#b57654'));
      hatBand.position.y=.07;hatBand.renderOrder=18;
      return [hatBrim,crown,hatBand];
    });
    hats.xmas=hat(.008,.337,-.12,()=>{
      const knitted = oval('#a85159',-.012,.17,0,.292,.218,.256);
      const cuff = piece(new THREE.CylinderGeometry(.282,.25,.095,36), '#d79180',0,.067,0);
      const berry = oval('#993e4b',-.144,.366,.018,.074,.072,.068);
      const berryLeaf = oval('#6b8a69',-.086,.394,.015,.033,.071,.025);
      berryLeaf.rotation.z = -.91;
      const stitches = [];
      for (let i=0; i<18; i++) {
        const angle=i*Math.PI/9;
        stitches.push(oval('#f4cbb3',.272*Math.cos(angle),.074,.271*Math.sin(angle),.009,.026,.009));
      }
      return [knitted,cuff,berry,berryLeaf,...stitches];
    });
    hats.halloween=hat(.045,.376,-.17,()=>{
      // A bent velvet peak, scalloped brim and brass crescent pin.
      const velvet = new THREE.ConeGeometry(.22,.46,35,9);
      const pos = velvet.attributes.position;
      for (let i=0; i<pos.count; i++) {
        const h = pos.getY(i)+.23, t=h/.46;
        pos.setXYZ(i,pos.getX(i)+.205*t*t,h-.082*t*t*t,pos.getZ(i));
      }
      velvet.computeVertexNormals();
      const peak = piece(velvet,'#3f5654',0,.038,0);
      const brim = oval('#324b4a',0,.018,0,.34,.041,.26);
      const ribbon = piece(new THREE.CylinderGeometry(.176,.211,.069,30),'#ac8058',.007,.087,0);
      const moonPin = new THREE.Shape();
      moonPin.moveTo(.037,.065);moonPin.bezierCurveTo(-.04,.052,-.055,-.027,.032,-.047);
      moonPin.bezierCurveTo(-.086,-.068,-.092,.058,.037,.065);
      const moon = piece(new THREE.ShapeGeometry(moonPin),'#f7cf70',-.008,.117,.208);
      return [brim,peak,ribbon,moon];
    });
    hats.birthday=hat(.022,.387,-.115,()=>{
      // Folded paper crown. Each exposed point is part of a continuous band.
      const crownSides=14, crownVertices=[], crownFaces=[];
      for(let i=0;i<=crownSides;i++){
        const angle=i*2*Math.PI/crownSides, x=Math.cos(angle), z=Math.sin(angle);
        crownVertices.push(.187*x,.01,.175*z,.211*x,i%2===0?.255:.119,.193*z);
        if(i){
          const at=i*2;
          crownFaces.push(at-2,at-1,at,at,at-1,at+1);
        }
      }
      const paper = new THREE.BufferGeometry();
      paper.setAttribute('position',new THREE.Float32BufferAttribute(crownVertices,3));
      paper.setIndex(crownFaces);paper.computeVertexNormals();
      const paperBand=piece(paper,'#ebb561',0,0,0);
      paperBand.material.side=THREE.DoubleSide;
      const hem=piece(new THREE.CylinderGeometry(.193,.187,.055,14),'#c48152',0,.036,0);
      const jewel=piece(new THREE.OctahedronGeometry(.049),'#67a599',.01,.096,.192);
      return [paperBand,hem,jewel];
    });
    hats.sprout=hat(-.12, .43, -.1,()=>{
      // A brass clip carries two leaves of different ages on a short, curved stem.
      const clip = oval('#d7a44f', 0, 0, 0, .16, .04, .085);
      const stemPath = new THREE.QuadraticBezierCurve3(V(-.05, .01, 0), V(.025, .12, 0), V(-.015, .25, 0));
      const stem = piece(new THREE.TubeGeometry(stemPath, 12, .019, 8, false), '#53794c', 0, 0, 0);
      const bigLeaf = oval('#90bd64', .085, .27, .012, .075, .154, .04);
      bigLeaf.rotation.z = -.88;
      const littleLeaf = oval('#598851', -.087, .227, .01, .058, .105, .04);
      littleLeaf.rotation.z = .86;
      return [clip, stem, bigLeaf, littleLeaf];
    });
    hats.pudding=hat(.015, .414, -.12,()=>{
      // A miniature fluted custard sits on a porcelain saucer. The caramel puddle and
      // cherry break the outline of the pale yellow mould from the normal camera angle.
      const saucer = oval('#92c1c0', 0, .018, 0, .265, .044, .23);
      const custard = piece(new THREE.CylinderGeometry(.15, .208, .205, 12), '#ffd77b', 0, .14, 0);
      const caramel = piece(new THREE.CylinderGeometry(.152, .161, .043, 12), '#ab633b', 0, .25, 0);
      const drip = oval('#ab633b', .057, .214, .133, .036, .06, .025);
      const cherry = oval('#d15350', -.04, .31, .023, .066, .064, .066);
      const cherryStem = piece(new THREE.CylinderGeometry(.009, .012, .095, 8), '#506646', -.019, .397, .022);
      cherryStem.rotation.z = -.38;
      return [saucer, custard, caramel, drip, cherry, cherryStem];
    });
    hats.saturn=hat(.04, .37, -.12,()=>{
      // An asymmetric headband ends in a little ringed planet. Its tilted gold orbit
      // passes in front of and behind the globe, with a pearl moon at its outer edge.
      const band = piece(new THREE.TorusGeometry(.34, .024, 8, 36, Math.PI * .8), '#82739e', 0, -.19, .09);
      band.rotation.z = .1 * Math.PI;
      const planet = oval('#ab93d3', -.115, .185, .014, .136, .13, .13);
      const orbit = piece(new THREE.TorusGeometry(.195, .022, 10, 40), '#ecbf6b', -.115, .185, .014);
      orbit.rotation.set(1.06, -.13, -.38, 'ZYX');
      const pearlMoon = oval('#ffedbd', .095, .125, .065, .038, .038, .038);
      return [band, planet, orbit, pearlMoon];
    });
    hats.sakura=hat(-.27,.38,-.15,()=>{
      const flowers=[];
      const cluster=(cx,cy,r)=>{
        for(let n=0;n<5;n++){
          const angle=n*2*Math.PI/5;
          const petal=oval('#f3a6b7',cx+r*.62*Math.cos(angle),cy+r*.62*Math.sin(angle),.028,r*.58,r*.35,r*.2);
          petal.rotation.z=angle;flowers.push(petal);
        }
        flowers.push(oval('#f0c768',cx,cy,.05,r*.29,r*.29,r*.2));
      };
      cluster(0,.015,.105);cluster(.129,-.025,.072);
      const leaf=oval('#659176',-.093,.07,0,.036,.08,.02);leaf.rotation.z=.85;
      return [leaf,...flowers];
    });
  }
  const scarf = new THREE.Group(), wool = K.towardEye(K.flat('#b34545'),.075);
  const scarfLoop = new THREE.Mesh(new THREE.TubeGeometry(collarCurve,30,.051,9,false),wool);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.057,14,10),wool);
  knot.position.set(.15,-.026,.80*collarR);
  const scarfTail = new THREE.Mesh(new THREE.PlaneGeometry(.106,.32,3,8),wool);
  wool.side=THREE.DoubleSide;
  scarfTail.position.set(.175,-.135,.84*collarR+.045);
  scarf.add(scarfLoop,knot,scarfTail); scarf.visible=false; collar.add(scarf);
  const clothRest = scarfTail.geometry.attributes.position.array.slice();
  function swingEnd(swing) {
    const p=scarfTail.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=clothRest[3*i], y=clothRest[3*i+1], drop=.5-y/.32;
      p.setXYZ(i,x+.06*drop+swing*.65*drop*drop,y,.029*drop+.018*Math.sin(drop*4));
    }
    p.needsUpdate=true;
  }
  swingEnd(0);

  const badgeCard = new THREE.Group();
  const lanyard=new THREE.CatmullRomCurve3([V(-.21,.03,.27),V(-.15,-.115,.415),V(0,-.244,.47),V(.15,-.115,.415),V(.21,.03,.27)]);
  const strap=new THREE.Mesh(new THREE.TubeGeometry(lanyard,28,.018,8,false),K.flat('#477d85'));
  const idCard=new THREE.Mesh(new THREE.BoxGeometry(.24,.176,.026),K.flat('#fff4d8'));
  idCard.position.set(0,-.32,.48);
  const idStripe=new THREE.Mesh(new THREE.BoxGeometry(.236,.043,.009),K.flat('#6498a1'));
  idStripe.position.set(0,-.26,.499);
  const photo=new THREE.Mesh(new THREE.CircleGeometry(.032,16),K.flat('#c98a63'));photo.position.set(-.061,-.331,.499);
  const idRule=new THREE.Mesh(new THREE.BoxGeometry(.085,.014,.009),K.flat('#61767b'));idRule.position.set(.039,-.326,.501);
  const cardBorder=new THREE.Mesh(new THREE.BoxGeometry(.267,.202,.022),K.flat('#4b656a'));cardBorder.position.set(0,-.32,.477);
  const clasp=new THREE.Mesh(new THREE.BoxGeometry(.042,.038,.021),K.flat('#ddbb70'));clasp.position.set(0,-.23,.496);
  badgeCard.add(strap,cardBorder,idCard,idStripe,photo,idRule,clasp);
  collar.add(badgeCard);
  const plaid=new THREE.Group();
  {
    // A cut-and-sewn ruffle: a close neckline, triangular folds and a
    // scalloped hem. The bow and its tartan lines follow the front fold.
    const cloth=[],dyes=[];
    function triangle(a,b,c,tone){
      cloth.push(...a,...b,...c);
      const tint=new THREE.Color(tone);for(let i=0;i<3;i++)dyes.push(tint.r,tint.g,tint.b);
    }
    function quad(a,b,c,d,color){triangle(a,b,c,color);triangle(a,c,d,color);}
    const sectors=28;
    function edge(i,t){
      const a=(i/sectors-.5)*Math.PI*1.13,front=Math.max(0,Math.cos(a));
      const pleat=(i%2)*t;
      return [Math.sin(a)*(.30+t*.111-pleat*.024),.032-t*(.128+.053*front+.022*pleat),
        Math.cos(a)*(.30+t*.112-pleat*.016)];
    }
    for(let i=0;i<sectors;i++){
      quad(edge(i,0),edge(i+1,0),edge(i+1,.88),edge(i,.88),i%2?'#397361':'#28594d');
      quad(edge(i,.88),edge(i+1,.88),edge(i+1,1),edge(i,1),i%2?'#22463e':'#305748');
    }
    for(const side of [-1,1]){
      const at=(x,y,z)=>[side*x,y,.443+z];
      quad(at(.008,-.030,.014),at(.132,.029,0),at(.142,-.071,.008),at(.019,-.054,.024),'#b44647');
      quad(at(.058,-.005,.026),at(.068,-.001,.026),at(.076,-.062,.026),at(.066,-.060,.026),'#e4b172');
      quad(at(.021,-.033,.029),at(.134,-.017,.029),at(.135,-.027,.029),at(.021,-.044,.029),'#713c40');
      quad(at(.013,-.047,.015),at(.055,-.055,.012),at(.092,-.133,0),at(.040,-.112,.010),'#934347');
      const pom=new THREE.Mesh(new THREE.SphereGeometry(.033,12,8),K.flat(side<0?'#e9bd54':'#b6d4c5'));
      pom.position.set(side*.226,-.158,.343);plaid.add(pom);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(cloth,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(dyes,3));
    const fabric=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
    plaid.add(fabric);
    const knot=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),K.flat('#ce6560'));
    knot.position.set(0,-.040,.484);knot.scale.set(.03,.035,.023);plaid.add(knot);
  }
  collar.add(plaid);
  const tailCurve = new THREE.CatmullRomCurve3(Array.from({length:15},()=>V()),false,'centripetal');
  const tail = K.limb(K.scene,{fill:fur.tail,outline:bodyOutline,segments:28,radial:14,capStart:false,edge:.029});
  tail.rims.forEach(addPaperEdge);
  const temporary = V(), unitWeight = value=>K.clamp(value,0,1);
  let chainFresh = true;
  // An ink stroke down each foreleg separates cream legs from the cream chest. It follows
  // the real tube centres; its broad middle and tapered ends remain legible on the 240px card.
  const forelegInk = K.flat('#55463c');
  forelegInk.side = THREE.DoubleSide; forelegInk.depthWrite = false;
  const creaseSteps=18, creaseCenter=V(), creaseNext=V(), creasePrev=V();
  const creaseTangent=V(), creaseView=V(), creaseSide=V(), creaseFront=V();
  function forelegStroke(upperArm) {
    const geometry=new THREE.BufferGeometry(), indices=[];
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array((creaseSteps+1)*6),3).setUsage(THREE.DynamicDrawUsage));
    for(let i=0;i<creaseSteps;i++){const a=2*i;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
    geometry.setIndex(indices);
    const mesh=new THREE.Mesh(geometry,forelegInk);
    mesh.name='forelegStroke';mesh.frustumCulled=false;mesh.renderOrder=21;
    upperArm.add(mesh);return mesh;
  }
  function placeForelegStroke(arm) {
    const tube=arm.limb.body.geometry.attributes.position, out=arm.stroke.geometry.attributes.position;
    const ring=(i, target)=>{
      const a=18*i,b=a+9;
      return target.set((tube.getX(a)+tube.getX(b))*.5,(tube.getY(a)+tube.getY(b))*.5,(tube.getZ(a)+tube.getZ(b))*.5);
    };
    for(let i=0;i<=creaseSteps;i++){
      const n=5+i, t=i/creaseSteps;
      ring(n,creaseCenter);ring(n-1,creasePrev);ring(n+1,creaseNext);
      creaseTangent.subVectors(creaseNext,creasePrev).normalize();
      creaseView.subVectors(K.camera.position,creaseCenter).normalize();
      creaseSide.crossVectors(creaseTangent,creaseView).normalize();
      creaseFront.crossVectors(creaseSide,creaseTangent).normalize();
      if(creaseSide.x*arm.s>0)creaseSide.negate();
      const a=18*n;
      const radius=Math.hypot(tube.getX(a)-creaseCenter.x,tube.getY(a)-creaseCenter.y,tube.getZ(a)-creaseCenter.z);
      creaseCenter.addScaledVector(creaseSide,(.60+.12*t)*radius).addScaledVector(creaseFront,.86*radius)
        .addScaledVector(creaseView,.022);
      const width=.019 * Math.min(1,t*5,(1-t)*9);
      const x=creaseSide.x*width,y=creaseSide.y*width,z=creaseSide.z*width;
      out.setXYZ(2*i,creaseCenter.x-x,creaseCenter.y-y,creaseCenter.z-z);
      out.setXYZ(2*i+1,creaseCenter.x+x,creaseCenter.y+y,creaseCenter.z+z);
    }
    out.needsUpdate=true;
  }
  const arms = [-1,1].map((s,index) => {
    const limb = K.limb(K.scene,{segments:24,radial:18,fill:fur.arms[index],outline:armRimMat,order:20,
      edge:u => mix(-.023,.019,smooth(.1,.37,u))});
    K.mapFurTube(limb,18);
    return {s,limb,...makePaw(K.scene,20),stroke:forelegStroke(limb.body),shoulder:V(),
      shoulderLocal:V(s*.31,.78,.15),path:new THREE.CatmullRomCurve3([V(),V(),V(),V()])};
  });
  const elbowPoint = V(), armDir = V(), pole = V(), palm = V(), palmRotation = new THREE.Quaternion();
  function updateArm(arm,target,hang = 0,elbow = null,aim = null) {
    attach(arm.shoulderLocal,arm.shoulder);
    const {shoulder,paw,rim,path} = arm;
    paw.position.copy(target);
    paw.scale.set(activeColors.inkPaw ? .164 : .135,.085,speciesParts.whale ? .225 : activeColors.inkPaw ? .146 : .13);
    armDir.subVectors(target,shoulder);
    const length = Math.max(.0001,armDir.length());
    armDir.divideScalar(length);
    const w = lieAt(arm.shoulderLocal.y);
    // Find the elbow in the plane of the shoulder, wrist and outward pole. Increasing
    // the reach straightens the arm, while lounging rolls the elbow onto the desk.
    pole.set(arm.s*(.52+.23*w),-.84,-.30).addScaledVector(armDir,-pole.dot(armDir)).normalize();
    elbowPoint.lerpVectors(shoulder,target,.52).addScaledVector(pole,.09 + .17*Math.max(0,1-length/.96));
    if (elbow && w) elbowPoint.lerp(elbow.at,unitWeight(elbow.k)*w);
    if (lying.floor && w) elbowPoint.y = Math.max(elbowPoint.y,lying.floor(elbowPoint.x,elbowPoint.z) + .075*w);
    const yaw = arm.s*.08 + armDir.x*.40;
    paw.rotation.set(0,yaw,0);
    if (w*hang>.01) {
      palm.subVectors(target,elbowPoint).normalize();
      paw.quaternion.slerp(pawBasis(palm,palmRotation),w*hang*.87);
    }
    if (aim?.k>0) paw.quaternion.slerp(pawBasis(aim.toes,palmRotation,aim.top||Y_UP),unitWeight(aim.k));
    copyPawRim(paw,rim,.013);
    if (speciesParts.whale) { speciesParts.placeFin(arm); return; }
    if (fullFigure) return;
    const [root,upper,joint,wrist] = path.points;
    root.copy(shoulder);
    upper.lerpVectors(shoulder,elbowPoint,.48).addScaledVector(pole,.017);
    joint.copy(elbowPoint);
    wrist.copy(target).addScaledVector(palm.set(0,.047,-.044).applyQuaternion(paw.quaternion),1);
    arm.limb.update((u,out)=>path.getPoint(u,out),
      u=>.134-.046*smooth(.13,.86,u)+.010*smooth(.65,.88,u));
    if (arm.stroke.visible) placeForelegStroke(arm);
  }

  const tailGuide = new THREE.CubicBezierCurve3(V(),V(),V(),V());
  const tailRest = new THREE.CatmullRomCurve3();
  const tailKey = new THREE.CubicBezierCurve3(V(),V(),V(),V());
  const desired = V(), alternative = V(), tailBase = V();
  function updateTail(time,sway,sleep,thump=0,lift=0,lash=0,reach=0,reachTip=null,lie=0,wrap=0,dt=1/60) {
    const dog = activeColors.species==='dog', whale=speciesParts.whale;
    const p = tailGuide;
    attach(tailBase.set(.41,.39,-.24),p.v0);
    const curl = unitWeight(Math.max(wrap,sleep*.28));
    p.v1.copy(p.v0).add(temporary.set(.51,-.28,-.17));
    p.v2.copy(p.v0).add(temporary.set(dog?.90:.96,dog?-.22:.14,dog?-.29:-.16));
    p.v3.copy(p.v0).add(temporary.set(dog?1.01:.64,dog?.12:.52,dog?-.36:-.10));
    const plumeLength=coat.brush?.tailLength ?? 1, liftAtRest=coat.brush?.tailLift ?? 0;
    p.v2.x=p.v0.x+(p.v2.x-p.v0.x)*plumeLength; p.v3.x=p.v0.x+(p.v3.x-p.v0.x)*plumeLength;
    p.v2.y+=liftAtRest*.55; p.v3.y+=liftAtRest;
    p.v2.x-=curl*.025; p.v2.y-=curl*.18; p.v2.z+=curl*.54;
    p.v3.x-=curl*.51; p.v3.y-=curl*.53; p.v3.z+=curl*.69;
    if (thump) {
      p.v2.lerp(alternative.copy(p.v0).add(temporary.set(.68,-.32+lift*.49,lash*.20)),thump);
      p.v3.lerp(alternative.copy(p.v0).add(temporary.set(1.01-lift*.16,-.32+lift*1.14,.30+lash*.35)),thump);
    }
    if (lie && lying.tail) {
      tailRest.points[0]=tailBase; attach(temporary.set(.05,-.16,-.12),tailBase); tailBase.sub(body.position);
      for (let n=0;n<lying.tail.length;n++) tailRest.points[n+1]=lying.tail[n];
    }
    if (reach && reachTip) {
      const k = tailKey; k.v0.copy(p.v0); k.v3.copy(reachTip);
      k.v1.copy(k.v0).add(temporary.set(.79,-.12,.20));
      k.v2.copy(reachTip).add(temporary.set(.37,.13,-.12));
    }
    const pts = tailCurve.points, last=pts.length-1;
    for (let i=0;i<=last;i++) {
      const u=i/last;
      p.getPoint(u,desired);
      if (lie && lying.tail) desired.lerp(tailRest.getPoint(u,alternative).add(body.position),unitWeight(lie));
      const pulse=u*u*(.016+.046*sway)*(1-thump)*(1-lie*.74);
      desired.z+=pulse*Math.sin(time*2.6-4*u); desired.y+=pulse*.62*Math.cos(time*2-4*u);
      if (reach && reachTip) desired.lerp(tailKey.getPoint(u,alternative),reach);
      const instant=chainFresh||!i||reach>.96;
      pts[i].lerp(desired,instant?1:-Math.expm1(-Math.max(0,dt)*(32-14*u)));
    }
    chainFresh=false;
    if (whale) {
      head.localToWorld(p.v0.set(.73,-.038,-.055)); p.v3.copy(pts[last]);
      p.v1.lerpVectors(p.v0,p.v3,.42); p.v1.y-=.083;
      p.v2.lerpVectors(p.v0,p.v3,.80); p.v2.y-=.063;
      for(let i=0;i<last;i++)p.getPoint(i/last,pts[i]);
    }
    const thick = coat.brush?.tip ?? (dog?.047:activeColors.long?.038:.018);
    if (!paintedTail) tail.update((u,out)=>tailCurve.getPoint(u,out),u=>proportions.tail*
      (whale ? .207-.152*u : .094-.045*u+thick*Math.sin(Math.PI*u)));
    speciesParts.placeTail(pts[last],pts[last-1]);
  }
  // The editable sculpt shares pigments with the local hand-painted body swatches.
  const COATS = {};
  const irisByBreed = {black:'amber',grey:'copper',white:'blue',calico:'gold',siamese:'blue',devon:'gold',ragdoll:'#8a9eae'};
  for (const [id,p] of Object.entries(K.catCoatArt.profiles)) {
    if (p.saved) continue;
    COATS[id] = {fur:p.base,light:p.chest,paw:p.paw,tabby:p.mark,ink:p.mark,arm:p.mark,toe:p.mark,eye:irisByBreed[id]||'green',
      nose:'#d89991',mouth:'#825954',inner:'#c69aa6',innerAmt:1,rim:'#f5e9da',whisker:'#e7dbd3',shade:.42,cheek:.24};
  }
  Object.assign(COATS.black,{nose:'#817082',whisker:'#c6b9c2'});
  Object.assign(COATS.tuxedo,{muzzle:1,tuxedo:1});
  for(const id of ['orange','lihua','silver'])Object.assign(COATS[id],{striped:true,bib:1,muzzle:1});
  Object.assign(COATS.grey,{bib:.6,muzzle:1});
  Object.assign(COATS.calico,{patchA:'#db985c',patchB:'#463a41',calico:1});
  Object.assign(COATS.siamese,{point:'#634945',points:1,pad:'#473330'});
  Object.assign(COATS.devon,{ears:1.45,muzzle:1});
  Object.assign(COATS.ragdoll,{fur:'#e7dbca',ink:'#9b8576',rim:'#9a867a',arm:'#ab9687',paw:'#fff9ec',toe:'#ded2c4',whisker:'#fff9eb',
    point:'#71594b',points:1,light:'#fff9ee',muzzle:1,bib:1,socks:1,long:true,ragdollV:1,tufts:1,ears:1.06,
    shape:{head:1.08,girth:1.07,eyes:.85,tail:1.25},nose:'#ec939a',mouth:'#926e66',inner:'#bd9a90',innerAmt:1,shade:.53});
  Object.assign(COATS, {
    inkpaw: {...COATS.tuxedo, inkPaw:1, fur:'#222229', light:'#fff9ed', paw:'#fff9ed',
      ink:'#16161b', nose:'#282126', mouth:'#876e66', eye:'olive', lid:'#b9ae59',
      inner:'#99838a', ears:0.77, rim:'#f8f4e9', arm:'#a69b90', whisker:'#ede9da'},
    golden: {...COATS.orange, fur:'#f1ca85', light:'#fff5dc', tabby:'#986236', tipping:1, striped:false, eye:'green'},
    shaded: {...COATS.silver, fur:'#eff0ed', light:'#fffdf8', tabby:'#737a84', tipping:1, striped:false, eye:'green'},
    maine: {...COATS.lihua, fur:'#977355', tabby:'#47352d', ears:1.32, eye:'amber', bib:1},
    spaniel:{...COATS.orange,species:'dog',fur:'#b87947',light:'#fae6c6',point:'#75462f',eye:'#855d36',nose:'#44322f',
      striped:false,tabby:'#875c40',arm:'#a57c5f',paw:'#edd1a3',shape:{girth:1.03,eyes:.82,tail:.9},ears:1.03},
  });
  const whaleBase={...COATS.white,species:'whale',cheek:0,fur:'#5398de',light:'#e2f4fb',point:'#377cbd',eye:'#315e81',nose:'#375d80',
      rim:'#d6eef7',arm:'#367cb3',paw:'#559bd7',ink:'#4891ca',toe:'#4888bb',bib:1,shape:{girth:1.09,eyes:.8,tail:1.18}};
  COATS.deepseekChan={...whaleBase,species:'whalegirl',silhouette:'deepseekChan',fur:'#678ccb',light:'#f0f5fa',point:'#395ea4',eye:'#589ada',parts:[]};
  for(const [id,definition] of Object.entries(CatProfiles.presets)){
    COATS[id]={...COATS.lihua,...CatProfiles.asLook(definition),originalName:definition.name};
  }
  // Each profile specifies physical width and height of the skull, ear set, eye
  // spacing, trunk girth and tail fullness independently of the owner's colour data.
  const silhouettes={
    inkpaw:{width:1.115,height:1.015,ear:.86,earY:.03,earSpread:.005,eyeGap:1.00,body:.98,tail:1.12},
    black:{width:.895,height:1.085,ear:1.12,earY:.012,eyeGap:.95,body:.89,tail:.85},
    tuxedo:{width:.975,height:1.025,ear:.95,eyeGap:1.07,body:1.03,tail:1.01},
    orange:{width:1.105,height:.925,ear:.91,eyeGap:1.04,body:1.11,tail:1.17},
    grey:{width:1.20,height:1.005,ear:.84,earY:.007,eyeGap:1.1,body:1.14,tail:1.23},
    white:{width:.935,height:1.035,ear:1.07,eyeGap:1.02,body:.925,tail:.97},
    calico:{width:1.045,height:.955,ear:.955,eyeGap:.94,body:.97,tail:.96},
    siamese:{width:.925,height:.955,ear:1.54,earY:.028,earSpread:.04,eyeGap:1.09,body:.845,tail:.74},
    ragdoll:{width:1.115,height:1.015,ear:.97,earY:-.025,eyeGap:.995,body:1.08,tail:1.23,mane:1.04},
    devon:{width:1.045,height:.78,ear:1.64,earY:-.008,earSpread:.076,eyeGap:1.16,body:.86,tail:.83},
    silver:{width:1.09,height:.979,ear:.978,eyeGap:1.045,body:1.075,tail:1.035},
    lihua:{width:.984,height:.931,ear:1.14,eyeGap:.99,body:.93,tail:.94},
    linuBrown:{width:1.075,height:.94,ear:1.00,eyeGap:.95,body:1.015,tail:1.125},
    linuGold:{width:.937,height:1.03,ear:1.19,eyeGap:1.07,body:.925,tail:.975},
    golden:{width:1.17,height:.97,ear:.82,earY:-.042,eyeGap:.984,body:1.11,tail:1.16},
    shaded:{width:1.12,height:1.03,ear:.86,earY:-.035,eyeGap:1.09,body:1.06,tail:1.11},
    maine:{width:1.01,height:1.09,ear:1.34,earY:.029,eyeGap:1.05,body:1.05,tail:1.46,mane:1.23},
    spaniel:{width:.96,height:1.07,ear:1.05,eyeGap:.97,body:1.02,tail:.90},
  };
  const tuftMat=K.flat('#a58564');
  const ruff=new THREE.Group();head.add(ruff);
  const ruffMat=K.flat('#fff9ee');
  const ruffGeo=new THREE.SphereGeometry(1,20,16);
  for(let i=0;i<9;i++){
    const angle=(i/8-.5)*Math.PI*.9,x=Math.sin(angle),front=Math.cos(angle);
    const lock=new THREE.Mesh(ruffGeo,ruffMat);
    lock.position.set(x*.439,-.24-front*.114,.12+front*.115);
    lock.scale.set(.134,.137+front*.06,.087);
    lock.rotation.z=-x*.63;ruff.add(lock);
  }
  const earTuftMat=K.flat('#ab8c74');
  const earTufts=ears.map(e=>{
    const lock=new THREE.Mesh(new THREE.ConeGeometry(.023,.11,9),earTuftMat);
    lock.position.set(e.s*.048,.377,0);lock.rotation.z=-e.s*.29;e.group.add(lock);return lock;
  });
  const EYES = {olive:'#bdba61', gold: '#dcb64a', green: '#93c255', blue: '#6eb2e6', amber: '#e59a32', copper: '#d9792f' };
  const SHINES = {
    none:[], classic:[[.039,.048,.029],[-.033,-.041,.014]], sparkle:[[.034,.046,.041],[-.038,-.043,.019],[.059,-.027,.010]],
  };
  const COLLARS = {blue:'#5584c3',green:'#69a47a',red:'#ce6154',pink:'#df8faa'};
  const coat = {cheek:0};
  const look = {coat:'inkpaw',hair:'auto',pattern:'auto',gloves:'auto',eye:'auto',style:'2d',collar:'none',shine:'classic',
    whiskers:true,blush:false,cable:true,board:'cream',opacity:1,custom:{},deskColors:{}};
  const GLOVES = Object.fromEntries([['white','#f7f6f0','#b9b7ae'],['black','#1d1d1c','#4a4a46'],['pink','#f7c9d3','#d998a7']]
    .map(([id,paw,toe])=>[id,{paw,toe}]));
  const tufts=[];
  for(const side of [-1,1]){
    for(let j=0;j<3;j++){
      const t=new THREE.Mesh(new THREE.ConeGeometry(.09-j*.011,.19,10),tuftMat);
      t.position.set(side*(.49-j*.023),-.06-j*.065,.06);
      t.rotation.z=side*(j*.12-2.17);head.add(t);tufts.push(t);
    }
  }
  const speciesParts=K.createPetModels({head,body,headMesh,headRim,bodyMesh,bodyRim,ears,eyes,hind,arms,face,V});
  const originalFace=new THREE.Group();originalFace.name='sculptedFace';
  const hatGroups=new Set(Object.values(hats));
  for(const existing of [...head.children])if(!hatGroups.has(existing))originalFace.add(existing);
  head.add(originalFace);
  const whaleAppendages=[...tail.meshes,...tail.rims,...speciesParts.fins,K.scene.getObjectByName('petTailTip')];
  const seatedSculpt=[bodyMesh,bodyRim,...hind,...hind.map(p=>p.userData.rim),...hindLegs.flatMap(p=>p.all)];
  const hiddenWithFullFigure=[...seatedSculpt,...arms.flatMap(a=>[a.paw,a.rim,...a.limb.meshes,...a.limb.rims])];
  let fullFigure=false,paintedTail=false;
  const art=K.createPetFigure(head,body,originalFace,hats,collar,(enabled,anchors,full)=>{
    fullFigure=Boolean(enabled && full);
    paintedTail=Boolean(enabled && (speciesParts.whale || full));
    speciesParts.reanchor(anchors);
    for(const object of whaleAppendages)object.traverse(part=>part.layers.set(enabled&&(speciesParts.whale||full)?1:0));
    for(const object of hiddenWithFullFigure)object.traverse(part=>part.layers.set(enabled&&full?1:0));
  });
  let activeColors=COATS.inkpaw;
  const proportions={head:1,girth:1,eyes:1,tail:1};
  function displayName(language) {
    return look.coat==='custom' ? look.custom?.definition?.name || CatProfiles.defaultName(activeColors)
      : CatProfiles.translatedName(look.coat,language);
  }
  function exportCat(name){
    const iris=eyeMats.map(mat=>'#'+mat.color.getHexString());
    const label=look.coat==='custom' ? look.custom?.definition?.name || name : CatProfiles.presets[look.coat]?.name || name || CatProfiles.names[look.coat];
    return {type:'keycat-cat',version:1,cat:CatProfiles.fromLook(label,activeColors,iris)};
  }
  function setLook(o) {
    Object.assign(look, o);
    look.coat=CatProfiles.availableCoat(look.coat);
    const saved=look.custom?.definition;
    const base=saved ? CatProfiles.asLook(saved) : COATS.lihua;
    const foundation=base.species==='dog'?COATS.spaniel:base.species==='whalegirl'?COATS.deepseekChan:base.species==='whale'?whaleBase:COATS.lihua;
    const c=look.coat==='custom' ? {...foundation,...base,...look.custom,tabby:look.custom?.stripe||base.tabby} : COATS[look.coat]||COATS.inkpaw;
    const long=look.hair==='long'||(look.hair!=='short'&&(!!c.long||['maine','ragdoll'].includes(look.coat)));
    if(c.species !== activeColors.species) chainFresh=true;
    activeColors={...c,long};
    for (const arm of arms) {
      if (c.species==='whale') arm.shoulderLocal.set(arm.s*.27,.94,.22);
      else arm.shoulderLocal.set(arm.s*(c.inkPaw ? .34 : .31),c.inkPaw ? .88 : .78,.15);
    }
    for(const key of Object.keys(proportions))proportions[key]=c.shape?.[key]||1;
    const legacyCat=Object.entries(CatProfiles.presets).find(([,v])=>v.colors.fur===c.fur && v.colors.eyeL===c.eye);
    const speciesId=c.species==='dog'?'spaniel':c.species==='whalegirl'?'deepseekChan':c.ragdollV?'ragdoll':c.inkPaw?'inkpaw':null;
    const id=look.coat==='custom'?c.silhouette||legacyCat?.[0]||speciesId:look.coat;
    const profile=silhouettes[id]||{};
    activeColors.silhouette=id;
    head.position.y=c.species==='whale'?-.14:.42;
    head.position.z=c.species==='whale'?.13:.04;
    const stature={grey:.81,golden:.88,shaded:.90,devon:.94,inkpaw:.93,maine:1.04,spaniel:.85};
    coat.stature=stature[id]||(c.species==='whale'?.84:1);
    head.scale.set(proportions.head*(profile.width||1),proportions.head*(profile.height||1),proportions.head);
    proportions.girth*=profile.body||1;
    proportions.tail*=profile.tail||1;
    tuftMat.color.set(c.fur);
    earTuftMat.color.set(c.point||c.fur);
    for(const tuft of tufts) tuft.visible=long&&!c.ragdollV&&(!c.species||c.species==='cat');
    ruff.visible=long&&(!c.species||c.species==='cat');ruffMat.color.set(c.light||c.fur);
    ruff.scale.set(1,c.ragdollV?1.22:1.02,1);
    face.children[0].scale.setScalar(c.ragdollV?1.48:1.2);
    for(const tuft of earTufts)tuft.visible=(!!c.tufts||id==='maine')&&(!c.species||c.species==='cat');
    const striped = c.tabby && (look.pattern === 'tabby' || (look.pattern === 'auto' && c.striped));
    activeColors.striped=!!striped;
    const solid = look.style === '3d';
    coat.cheek = c.cheek || 0;
    for (const shell of stickerShells) shell.visible = !solid && c.species !== 'whale';
    for (const arm of arms) arm.stroke.visible = !solid && c.species !== 'whale';
    K.setFur({ ...c, dark: c.tabby || c.fur, stripes: striped ? 1 : 0, shade: solid ? c.shade : 0 });
    // Big ears lean further out, set low and wide on the head as a Devon's are.
    for (const e of ears) {
      e.rise=profile.earY||0; e.spread=profile.earSpread||0;
      // The baseline is the artist's silhouette. A portable shape adjustment is relative to it.
      const savedEar=c.ears||1;
      const defaultEar=COATS[id]?.ears||1;
      placeEar(e,Math.max(.68,Math.min(1.65,(profile.ear||1)*savedEar/defaultEar)));
    }
    K.mouseProp.setStyle(look.style);
    K.mouseProp.setCable(look.cable !== false);
    K.keyboard.setTheme(look.board,look.deskColors);
    K.renderer.domElement.style.opacity = K.clamp(Number(look.opacity) || 1, 0.3, 1);
    chinLine.visible = !solid && c.species!=='whale'&&c.species!=='whalegirl';
    chinMat.uniforms.uColor.value.set(c.ink || c.arm);
    rimMat.color.set(c.rim);
    bodyOutline.color.set(c.species === 'whale' ? c.rim : c.arm);
    if (c.species !== 'whale') bodyOutline.color.lerp(new THREE.Color(c.inkPaw ? '#2c1712' : '#392e2c'), c.inkPaw ? .96 : .70);
    armRimMat.color.set(c.arm).lerp(bodyOutline.color,.65);
    if (!solid && !c.inkPaw && new THREE.Color(c.fur).getHSL({}).l < .24) armRimMat.color.set('#f9f1df');
    forelegInk.color.set(c.inkPaw?'#554138':c.arm).lerp(bodyOutline.color,.23);
    const glove = GLOVES[look.gloves] || c;
    activeColors.paw=glove.paw;
    K.setPawFur(glove.paw, glove.toe || c.arm, c.pad || '#f19aa6');
    pawRimMat.color.set(glove.toe || c.arm).lerp(bodyOutline.color,.65);
    if (!solid && new THREE.Color(glove.paw).getHSL({}).l < .24) pawRimMat.color.set('#f9f1df');
    whiskerMat.color.set(c.whisker);
    noseMat.color.set(c.nose || c.fur);
    mouthMat.color.set(c.mouth || c.fur);
    speciesParts.apply(c,profile,long);
    const irisTone = label => EYES[label] || (/^#[a-f0-9]{6}$/i.test(label)?label:EYES.gold);
    const selected = look.eye==='auto' ? [c.eye,c.eyeR||c.eye] : look.eye==='odd' ? ['blue','gold'] : [look.eye,look.eye];
    for(const [i,e] of eyes.entries()){
      eyeMats[i].color.set(irisTone(selected[i]));
      const pattern = SHINES[look.shine] || SHINES.classic;
      e.shine.children.forEach((dot,j)=>{
        const stamp=pattern[j]; dot.visible=Boolean(stamp);
        if (stamp) {dot.position.set(e.s*stamp[0],stamp[1],.004);dot.scale.set(stamp[2],stamp[2],1);}
      });
    }
    lidMat.color.set(c.lid||eyeMats[0].color);
    whiskers.forEach(mesh=>{mesh.visible=look.whiskers && (!c.species||c.species==='cat');});
    if(Object.hasOwn(COLLARS,look.collar))collarMat.color.set(COLLARS[look.collar]);
    // Imported characters retain their independent markings and additional geometry.
    // A preset exported and imported again can use its painted silhouette and eye colours.
    const baseLook=COATS[id];
    const savedPreset=look.coat==='custom'&&baseLook;
    const alteredMarks=savedPreset&&['calico','points','tuxedo','van','spots','socks','tipping','ragdollV','inkPaw','striped'].some(k=>!!c[k]!==!!baseLook[k]);
    const editedPattern=look.pattern!=='auto' && (look.pattern==='tabby')!==!!baseLook?.striped;
    const editedHair=look.hair!=='auto' && (look.hair==='long')!==!!(baseLook?.long||id==='maine');
    const ownDrawing=savedPreset&&(c.parts?.length||alteredMarks||['point','patchA','patchB','inner','light','nose','tabby'].some(k=>c[k]&&baseLook[k]&&c[k]!==baseLook[k]));
    const shapeRatio={};
    if(savedPreset)for(const key of ['head','girth','ears','eyes','tail']){
      const baseline=(key==='ears'?baseLook.ears??baseLook.shape?.ears:baseLook.shape?.[key])??1;
      const value=(key==='ears'?c.ears??c.shape?.ears:c.shape?.[key])??1;
      shapeRatio[key]=value/baseline;
    }
    const editedShape=Object.values(shapeRatio).some(r=>Math.abs(r-1)>.0001);
    // A changed base pigment belongs to the editable coat across the whole animal,
    // including forelegs and tail. The full-body paintings retain their own colours.
    const editedFullCoat=savedPreset&&window.PET_ART?.[id]?.anatomy&&c.fur!==baseLook.fur;
    const idForArt=baseLook&&!editedFullCoat&&(id==='deepseekChan'||(!ownDrawing&&!editedShape&&!editedHair&&!editedPattern))?id:'';
    const artwork=c.fur===baseLook?.fur?K.catCoatArt.select(idForArt,c):null;
    coat.brush=artwork?.profile;shapeChest(c,long,id,coat.brush);K.paintBreedCoat(artwork);
    if(artwork && look.gloves==='auto')K.setPawFur(artwork.palette.paw,glove.toe||c.arm,c.pad||'#f19aa6');
    const defaultIris=baseLook?.eye;
    const colors=[c.eye,c.eyeR||c.eye];
    const baseEyeHex=[EYES[defaultIris]||defaultIris,EYES[baseLook?.eyeR]||baseLook?.eyeR||EYES[defaultIris]||defaultIris];
    art.select(idForArt,{whiskers:look.whiskers,size:proportions.head,figureShape:id==='deepseekChan'&&editedShape?shapeRatio:null,glove:GLOVES[look.gloves]?.paw,eyes:eyeMats.map(m=>m.color),species:speciesParts.species,
      retint:colors.map((color,i)=>+(look.eye!=='auto'||(savedPreset && color && (EYES[color]||color)!==baseEyeHex[i]))),
      fur:c.fur,baseFur:baseLook?.fur||c.fur,style:look.style,shine:look.shine});
    speciesParts.reanchor(art.attachmentAnchors);
    setOutfit(outfit.kind);
  }

  function setOutfit(kind) {
    outfit.kind=kind;
    for(const [id,node] of Object.entries(hats)){
      node.visible = id===kind || (id==='top' && kind==='topOffice');
      if (node.visible && node.userData.build) {node.add(...node.userData.build());delete node.userData.build;}
    }
    scarf.visible=kind==='cny'; plaid.visible=kind==='plaid';
    badgeCard.visible=['office','topOffice'].includes(kind);
    const showBand=Object.hasOwn(COLLARS,look.collar) && !scarf.visible;
    collarParts.forEach(part=>{part.visible=showBand;});
    collar.visible=showBand||plaid.visible||scarf.visible||badgeCard.visible;
    placeCollar();
  }
  function placeHead() {
    place(neckAnchor.x,neckAnchor.y,neckAnchor.z,headPivot.position);
    headRim.renderOrder=lying.amount>.50 ? .5 : -1;
  }
  const outlineParts = arms.flatMap(arm=>[arm.paw,arm.rim,...arm.limb.meshes,...arm.limb.rims]);
  K.cat = {
    look,coat,art,proportions,outfit,swingScarf:swingEnd,displayName,exportCat,setLook,setOutfit,
    home:HOME,body,bend,lying,NECK_S:neckAnchor.y,headPivot,head,eyes,ears,whiskers,arms,hind,blushMat,
    attach,frameAt,lieAt,bendBody,placeCollar,placeHead,turnEar,setYawn,setLid,setLick,kickHind,
    radiusAt,updateArm,updateTail,tailPoints:tailCurve.points,tailTip:out=>out.copy(tailCurve.points.at(-1)),
    get species(){return speciesParts.species;},
    get petMeshes(){return art.hitMeshes || speciesParts.petMeshes();},
    portraitRoots:[body,...tail.meshes,...tail.rims,...speciesParts.fins,K.scene.getObjectByName('petTailTip'),...outlineParts],
    dragMeshes:[bodyMesh,tail.body,...arms.flatMap(arm=>[arm.limb.body,arm.paw]),...speciesParts.fins,...hind],
  };
  // Native panels and the embedded preview receive the selected coat from their host.
  if (!window.inkPawWaitForCoat && !K.deskPreview) setLook({});
})();
