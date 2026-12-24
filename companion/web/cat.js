// Shared performance controls for the Blender figures.
'use strict';
(() => {
  const {V,mix,smooth} = K;
  const eyeMats=[new THREE.Color(),new THREE.Color()];
  const blushMat={opacity:0};
  const body = new THREE.Group(), HOME = V(.02,0,.05);
  body.name = 'InkPaw body'; body.position.copy(HOME); K.scene.add(body);
  const BODY_H = 1.32;
  function radiusAt(y) {
    const t = K.clamp(y / BODY_H,0,1);
    const shoulder = Math.max(0,(t - .40) / .60);
    const neck = Math.sqrt(Math.max(0,1 - shoulder ** 2));
    return .632 * (1 - .43*t*t) * neck * Math.sqrt(1-Math.exp(-Math.max(0,y)/.022));
  }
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
  // These frames are motion targets. All visible anatomy belongs to the GLB.
  function bendBody(){buildSpine();}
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
  // Pose targets carry no cat geometry. The visible eyes, whiskers, jaw
  // and ears are part of the selected model and follow these controls.
  const head = new THREE.Group();
  head.position.set(0,.42,.04);
  headPivot.add(head);
  function turnEar(ear, outward, backward) {
    ear.group.rotation.set(backward, 0, outward);
  }

  function placeEar(ear, amount) {
    const width = Math.max(.65, amount);
    // Longer pinnae splay away from the crown; a compact ear stays upright.
    ear.tilt = .20 + (width - 1) * .53;
    ear.group.position.set(ear.s * (.264 + (ear.spread || 0)), .209 + (ear.rise || 0), -.057);
    ear.group.scale.set(width, .98 + .66 * (width - 1), .94);
    turnEar(ear, -ear.s * ear.tilt, -.12);
  }

  const ears = [-1,1].map(s=>{
    const group=new THREE.Group();
    head.add(group);
    const ear={s,group};placeEar(ear,1);return ear;
  });
  const eyes=[-1,1].map(s=>{
    const group=new THREE.Object3D();
    group.position.set(s*.235,.04,.43);
    head.add(group);
    return {s,group,iris:{scale:V(.155,.14,1)},pupil:{position:V(),scale:V(.049,.11,1)}};
  });
  const outfit={kind:null,slots:{},lift:0,fit:0,peeking:false}, hats={};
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
    hats.xmas=hat(.008,.356,-.075,()=>{
      // End the knit inside the folded brim. A full ellipsoid would peek
      // out beneath it when the wearer looks up or turns to the side.
      const knitted = piece(new THREE.SphereGeometry(1,32,16,0,2*Math.PI,0,1.78),'#a85159',0,.151,0);
      knitted.scale.set(.27,.224,.25);
      const profile = [[.22,.006],[.262,.006],[.279,.015],[.286,.036],
        [.286,.098],[.279,.12],[.261,.129],[.228,.129]];
      const cuff = piece(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40),'#d79180',0,0,0);
      cuff.material.side=THREE.DoubleSide;
      const berry = oval('#993e4b',-.126,.363,.031,.074,.072,.068);
      const berryLeaf = oval('#70935f',-.061,.394,.042,.037,.078,.027);
      berryLeaf.rotation.z = -.91;
      const stitches = [];
      for (let i=0; i<20; i++) {
        const angle=i*Math.PI/10;
        const stitch=oval('#ffe0b9',.286*Math.cos(angle),.067,.286*Math.sin(angle),.009,.028,.009);
        stitch.rotation.set(0,-angle,-.19,'YXZ');
        stitches.push(stitch);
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
    for(const id of Editions.ids){
      if(id==='postal')continue; // The letter is a brooch mounted on the chest.
      hats[id]=hat(-.257,.395,-.09,()=>[EditionArt.charm(id)]);
      hats[id].userData.clip=true;
    }
    hats.sakura=hat(-.27,.38,-.15,()=>{
      const flowers=[];
      const cluster=(cx,cy,r)=>{
        for(let n=0;n<5;n++){
          const angle=n*2*Math.PI/5;
          const petal=oval('#f3a6b7',cx+r*.62*Math.cos(angle),cy+r*.62*Math.sin(angle),.068,r*.58,r*.35,r*.2);
          petal.rotation.z=angle;flowers.push(petal);
        }
        flowers.push(oval('#f0c768',cx,cy,.090,r*.29,r*.29,r*.2));
      };
      cluster(0,.015,.105);cluster(.129,-.025,.072);
      const leaf=oval('#659176',-.093,.07,.038,.036,.08,.02);leaf.rotation.z=.85;
      const pin=oval('#bc8a46',.042,0,.018,.104,.022,.046);
      pin.rotation.z=-.28;
      return [pin,leaf,...flowers];
    });
  }
  const scarf = new THREE.Group(), wool = K.towardEye(K.flat('#b34545'),.075);
  const scarfLoop = new THREE.Mesh(new THREE.TubeGeometry(collarCurve,30,.051,9,false),wool);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.057,14,10),wool);
  knot.position.set(.15,-.026,.80*collarR);
  const scarfTail = new THREE.Mesh(new THREE.PlaneGeometry(.106,.32,3,8),wool);
  wool.side=THREE.DoubleSide;
  scarfTail.position.set(.175,-.135,.84*collarR+.045);
  scarf.name='Winter scarf';knot.name='Scarf knot';scarfTail.name='Scarf end';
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
  badgeCard.name='Office badge';strap.name='Badge strap';
  badgeCard.add(strap,cardBorder,idCard,idStripe,photo,idRule,clasp);
  collar.add(badgeCard);
  const plaid=new THREE.Group();
  plaid.name='Tartan ruff';
  {
    // A cut-and-sewn ruffle: a close neckline, triangular folds and a
    // scalloped hem. The bow and its tartan lines follow the front fold.
    const cloth=[],dyes=[];
    function triangle(a,b,c,tone){
      cloth.push(...a,...b,...c);
      const tint=new THREE.Color(tone);for(let i=0;i<3;i++)dyes.push(tint.r,tint.g,tint.b);
    }
    function quad(a,b,c,d,color){triangle(a,b,c,color);triangle(a,c,d,color);}
    function finishPanel(name){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(cloth,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(dyes,3));
      const fabric=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
      fabric.name=name;plaid.add(fabric);
      cloth.length=dyes.length=0;
    }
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
    finishPanel('Tartan panel');
    for(const side of [-1,1]){
      const at=(x,y,z)=>[side*x,y,.443+z];
      quad(at(.008,-.030,.014),at(.132,.029,0),at(.142,-.071,.008),at(.019,-.054,.024),'#b44647');
      quad(at(.058,-.005,.026),at(.068,-.001,.026),at(.076,-.062,.026),at(.066,-.060,.026),'#e4b172');
      quad(at(.021,-.033,.029),at(.134,-.017,.029),at(.135,-.027,.029),at(.021,-.044,.029),'#713c40');
      quad(at(.013,-.047,.015),at(.055,-.055,.012),at(.092,-.133,0),at(.040,-.112,.010),'#934347');
      const pom=new THREE.Mesh(new THREE.SphereGeometry(.033,12,8),K.flat(side<0?'#e9bd54':'#b6d4c5'));
      pom.name=side<0?'Gold bead':'Jade bead';
      pom.position.set(side*.226,-.158,.343);plaid.add(pom);
    }
    finishPanel('Tartan bow');
    const knot=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),K.flat('#ce6560'));
    knot.name='Tartan knot';knot.position.set(0,-.040,.484);knot.scale.set(.03,.035,.023);plaid.add(knot);
  }
  collar.add(plaid);
  const arms=[-1,1].map(s=>({s,shoulder:V(),shoulderLocal:V(s*.34,.88,.15)}));
  // Portable palettes. A saved silhouette selects the same rig after export and import.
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
    inkpaw: {...COATS.tuxedo,...CatProfiles.inkPaw},
    golden: {...COATS.orange, fur:'#f1ca85', light:'#fff5dc', tabby:'#986236', tipping:1, striped:false, eye:'green'},
    shaded: {...COATS.silver, fur:'#eff0ed', light:'#fffdf8', tabby:'#737a84', tipping:1, striped:false, eye:'green'},
    maine: {...COATS.lihua, fur:'#977355', tabby:'#47352d', ears:1.32, eye:'amber', bib:1},
    spaniel:{...COATS.orange,species:'dog',fur:'#b87947',light:'#fae6c6',point:'#75462f',eye:'#855d36',nose:'#44322f',
      striped:false,tabby:'#875c40',arm:'#a57c5f',paw:'#edd1a3',shape:{girth:1.03,eyes:.82,tail:.9},ears:1.03},
  });
  const whaleBase={...COATS.white,species:'whale',cheek:0,fur:'#5398de',light:'#e2f4fb',point:'#377cbd',eye:'#315e81',nose:'#375d80',
      rim:'#d6eef7',arm:'#367cb3',paw:'#559bd7',ink:'#4891ca',toe:'#4888bb',bib:1,shape:{girth:1.09,eyes:.8,tail:1.18}};
  COATS.deepseekChan={...whaleBase,species:'whalegirl',silhouette:'deepseekChan',fur:'#678ccb',light:'#f0f5fa',point:'#395ea4',tabby:whaleBase.ink,inner:'#f7bfc2',eye:'#589ada',parts:[]};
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
  const EYES = {olive:'#bdba61', gold: '#dcb64a', green: '#93c255', blue: '#6eb2e6', amber: '#e59a32', copper: '#d9792f' };
  const COLLARS = {blue:'#5584c3',green:'#69a47a',red:'#ce6154',pink:'#df8faa'};
  // Native hosts can paint before sending the selected coat. The first
  // resting paw feeds a persistent spring and must have a finite transform.
  const coat = {cheek:0,stature:.93};
  const look = {coat:'inkpaw',eye:'auto',collar:'none',board:'cream',custom:{},deskColors:{}};
  const attachments=K.createPetAttachments();
  // Collars and hats use the same visibility lifetime as the visible rig.
  body.visible=false;
  const art=K.createPetFigure(body,hats,collar,anchors=>{
    body.visible=!!anchors;
    attachments.reanchor(anchors);
  });
  let activeColors=COATS.inkpaw;
  const proportions={head:1,girth:1,eyes:1,tail:1};
  function displayName(language) {
    return look.coat==='custom' ? look.custom?.definition?.name || CatProfiles.defaultName(activeColors)
      : CatProfiles.translatedName(look.coat,language);
  }
  function currentDefinition(name){
    const iris=eyeMats.map(color=>'#'+color.getHexString());
    const label=look.coat==='custom' ? look.custom?.definition?.name || name : CatProfiles.presets[look.coat]?.name || name || CatProfiles.names[look.coat];
    return CatProfiles.fromLook(label,activeColors,iris);
  }
  function setLook(o) {
    if(art.disposed)return;
    Object.assign(look, o);
    look.coat=CatProfiles.availableCoat(look.coat);
    const saved=look.custom?.definition;
    const base=saved ? CatProfiles.asLook(saved) : COATS.lihua;
    const foundation=COATS[base.silhouette] || (base.species==='dog'?COATS.spaniel:base.species==='whalegirl'?COATS.deepseekChan:base.species==='whale'?whaleBase:COATS.lihua);
    const c=look.coat==='custom' ? {...foundation,...base,...look.custom,tabby:look.custom?.stripe||base.tabby} : COATS[look.coat]||COATS.inkpaw;
    const long=!!c.long||['maine','ragdoll'].includes(look.coat);
    activeColors={...c,long};
    for (const arm of arms) {
      if (c.species==='whale') arm.shoulderLocal.set(arm.s*.27,.94,.22);
      else arm.shoulderLocal.set(arm.s*(c.inkPaw ? .34 : .31),c.inkPaw ? .88 : .78,.15);
    }
    for(const key of Object.keys(proportions))proportions[key]=c.shape?.[key]||1;
    const legacyCat=Object.entries(CatProfiles.presets).find(([,v])=>v.colors.fur===c.fur && v.colors.eyeL===c.eye);
    const speciesId=c.species==='dog'?'spaniel':['whale','whalegirl'].includes(c.species)?'deepseekChan':c.ragdollV?'ragdoll':c.inkPaw?'inkpaw':null;
    const id=look.coat==='custom'?c.silhouette||speciesId||legacyCat?.[0]:look.coat;
    const profile=silhouettes[id]||{};
    activeColors.silhouette=id;
    head.position.y=c.species==='whale'?-.14:.42;
    head.position.z=c.species==='whale'?.13:.04;
    head.scale.set(proportions.head*(profile.width||1),proportions.head*(profile.height||1),proportions.head);
    proportions.girth*=profile.body||1;
    proportions.tail*=profile.tail||1;
    // Profiles store cheek as a switch. Recover the painted intensity on
    // import so a stock coat does not suddenly acquire bright pink cheeks.
    coat.cheek=c.cheek ? COATS[id]?.cheek || c.cheek : 0;
    // Big ears lean further out, set low and wide on the head as a Devon's are.
    for (const e of ears) {
      e.rise=profile.earY||0; e.spread=profile.earSpread||0;
      // The baseline is the artist's silhouette. A portable shape adjustment is relative to it.
      const savedEar=c.ears||1;
      const defaultEar=COATS[id]?.ears||1;
      placeEar(e,Math.max(.68,Math.min(1.65,(profile.ear||1)*savedEar/defaultEar)));
    }
    K.keyboard.setTheme(look.board,look.deskColors);
    const species=c.species||'cat';
    const irisTone=label=>EYES[label]||(/^#[a-f0-9]{6}$/i.test(label)?label:EYES.gold);
    const selected=look.eye==='auto'?[c.eye,c.eyeR||c.eye]:look.eye==='odd'?['blue','gold']:[look.eye,look.eye];
    for(const [i,e] of eyes.entries()){
      eyeMats[i].set(irisTone(selected[i]));
      e.group.position.x=e.s*.235*(profile.eyeGap||1);
      e.round=species!=='cat';e.softEye=!!c.ragdollV;
      e.iris.scale.set(e.round?.127:.155,e.softEye?.127:.14,1);
    }
    if(Object.hasOwn(COLLARS,look.collar))collarMat.color.set(COLLARS[look.collar]);
    const preset=COATS[id];
    const figureShape=CatProfiles.figureShape(look,c,preset);
    // Fixed clearance for the fluke and wide custom plumes, in frame units.
    const crownGap=id==='deepseekChan'?Math.max(.3,8.7-75*((figureShape?.head??1)-1)):Infinity;
    // Tail scale is relative to the breed's own sculpt. A stock plume
    // needs no shift, even on the naturally broader Ragdoll.
    const brush=id==='maine' || id==='ragdoll' ? 3.8*smooth(1.02,1.18,figureShape?.tail??1) : 0;
    K.setFrameClearance(crownGap,brush);
    const imported=look.coat==='custom';
    const editedColors=imported && (!preset || ['fur','light','tabby','patchA','patchB','point','paw','inner','pad','nose'].some(
      key=>c[key] && c[key]!==preset[key]));
    const alteredPattern=imported && !!c.striped!==!!preset?.striped;
    const changedHair=long!==!!(preset?.long || id==='maine');
    const profileCoat=editedColors || alteredPattern ?
      {...activeColors,alteredPattern,changedHair,base:preset}:null;
    const baseEyes=[preset?.eye,preset?.eyeR||preset?.eye].map(irisTone);
    coat.brush=K.catCoatArt.profiles[id];
    attachments.replace(c.parts);
    art.select(id||'inkpaw',{size:proportions.head,figureShape,
      profileCoat,plush:changedHair?(long?1:-1):0,eyes:eyeMats,species,
      retint:selected.map((color,i)=>+(look.eye!=='auto'||(imported && color && irisTone(color)!==baseEyes[i]))),
      fur:c.fur,baseFur:preset?.fur||c.fur});
  }

  const neckDetails={cny:scarf,plaid,office:badgeCard};
  art.onDispose(()=>{
    attachments.replace([]);
    // Late fashion and music messages can follow pagehide. Retire the
    // reusable mounts as well as the meshes currently hanging from them.
    for(const hat of Object.values(hats)){
      hat.visible=false;
      DeskConcepts.dispose(hat);
      hat.clear();
    }
    DeskConcepts.dispose(collar);
    collar.visible=false;
    collar.clear();
  });
  let choice,holiday,hasCollar,ribbon,headTravel=0,pinLift=0;
  function updateSlots(headphones=null,eyewear=null) {
    const previous=outfit.slots.neck;
    outfit.slots=K.life.wearSlots(choice,holiday,hasCollar,headphones,eyewear);
    const {neck,torso}=outfit.slots;
    // The fitted scarf and the original badge borrow their ornament
    // meshes from these templates. Wait until both leave the neck.
    if(previous!==neck && neckDetails[previous])DeskConcepts.release(neckDetails[previous]);
    scarf.visible=neck==='cny';plaid.visible=neck==='plaid';
    badgeCard.visible=neck==='office';
    // Blue wears this colour on her bow. Never draw an animal strap or
    // a swinging pet bell across a human neckline.
    for(const part of collarParts)part.visible=neck==='collar' && !ribbon;
    collar.visible=!!neck && (neck!=='collar' || !ribbon);
    K.shopItems?.wear(torso?.id);
    placeCollar();
  }
  function headwear() {
    const {headphones}=outfit.slots;
    const {crown,sideClip}=headphones && headTravel<1 ?
      K.life.wearSlots(choice,holiday,hasCollar) : outfit.slots;
    outfit.paired=!!(crown && sideClip);
    const fade=smooth(0,1,headTravel);
    outfit.lift=.19*fade;
    for(const [id,node] of Object.entries(hats)){
      node.visible=id===crown || id===sideClip;
      if(!node.visible){
        if(node.children.length){DeskConcepts.release(node);node.clear();}
        continue;
      }
      if(!node.children.length)node.add(...node.userData.build());
      node.traverse(part=>{
        const mat=part.material;
        if(!mat)return;
        mat.opacity=1-fade;
        mat.transparent=fade>0;
      });
    }
    art.fitHeadwear();
  }
  function setOutfit(selected,festival) {
    if(art.disposed)return false;
    const band=Object.hasOwn(COLLARS,look.collar),human=activeColors.species==='whalegirl';
    if(choice===selected && holiday===festival && hasCollar===band && ribbon===human)return false;
    choice=selected;holiday=festival;hasCollar=band;ribbon=human;
    outfit.kind=choice==='none'?null:choice==='auto'?holiday:choice.split('+')[0];
    updateSlots(outfit.slots.headphones,outfit.slots.eyewear);
    headwear();
    return true;
  }
  function placeHead() {
    place(neckAnchor.x,neckAnchor.y,neckAnchor.z,headPivot.position);
  }
  K.cat = {
    setAccessories(headphones,glasses,dt){
      if(art.disposed)return;
      const eyewear=glasses?'readingGlasses':null;
      pinLift=smooth(0,.42,glasses);
      const changed=outfit.slots.headphones!==headphones;
      if(changed || outfit.slots.eyewear!==eyewear)updateSlots(headphones,eyewear);
      const next=K.clamp(headTravel+(headphones?1:-1)*dt/.19,0,1);
      if(changed || next!==headTravel){
        headTravel=next;
        headwear();
      }
    },
    stepWear(t,dt){
      if(art.disposed)return;
      const covered=outfit.slots.torso?.tucksFur;
      outfit.fit=K.clamp(outfit.fit+(covered?dt:-dt)/.32,0,1);
      const pin=hats[outfit.slots.sideClip];
      if(pin?.visible&&pin.userData.clip)
        pin.children[0].userData.swing(t,head.rotation.y+head.rotation.z,pinLift);
    },
    get hatVisible(){return Object.values(hats).some(node=>node.visible);},
    look,coat,art,proportions,outfit,swingScarf:swingEnd,displayName,currentDefinition,setLook,setOutfit,
    home:HOME,body,bend,lying,NECK_S:neckAnchor.y,headPivot,head,eyes,ears,arms,blushMat,
    attach,frameAt,lieAt,bendBody,placeCollar,placeHead,turnEar,
    radiusAt,tailTip(out){return art.tailImpact(out)?out:null;},
    get species(){return activeColors.species||'cat';},
    get petMeshes(){return art.hitMeshes;},
  };
  // Native panels and the embedded preview receive the selected coat from their host.
  if (!window.inkPawWaitForCoat && !K.deskPreview) setLook({});
})();
