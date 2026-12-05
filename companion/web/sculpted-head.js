'use strict';

// Fallback for editable coats. Painted portraits share the eye and ear controls
// with this rig, so a portrait and a custom sculpt respond to the same gestures.
K.buildSculptedHead = function buildSculptedHead({
  headPivot, fur, rimMat, overlay, eyeMats, shineMat, lidMat, pupilMat,
  whiskerMat, noseMat, mouthMat, blushMat, getSpeciesParts
}) {
  const {V} = K;
  const head = new THREE.Group();
  head.position.set(0, .42, .04);
  headPivot.add(head);

  const radius = V(.562, .46, .468);
  // Sample rounded cheeks in latitude bands. The broader lower half tapers
  // beneath the whisker roots while the crown narrows between the two ears.
  function breadth(latitude) {
    const circle = Math.sqrt(Math.max(0, 1 - latitude * latitude));
    return circle * (1.035 - .058 * latitude + .040 * Math.cos((latitude + .31) * Math.PI));
  }
  const profile = [];
  for (let i = 0; i <= 40; i++) {
    const level = -Math.cos(Math.PI * i / 40);
    profile.push(new THREE.Vector2(breadth(level), level));
  }
  const skull = new THREE.LatheGeometry(profile, 64);
  const headMesh = new THREE.Mesh(skull, fur.head);
  headMesh.scale.copy(radius);
  headMesh.renderOrder = .6;
  const headRim = new THREE.Mesh(skull, rimMat);
  headRim.scale.copy(radius).addScalar(.021);
  headRim.renderOrder = -1;

  const chinMat = new THREE.MeshBasicMaterial({color: '#32272b', side: THREE.BackSide});
  chinMat.uniforms = {uColor: {value: chinMat.color}};
  const jawShell = skull.clone();
  const verts = jawShell.attributes.position;
  const normals = jawShell.attributes.normal;
  for (let i = 0; i < verts.count; i++) {
    const y = verts.getY(i);
    const width = .043 * (1 - THREE.MathUtils.smoothstep(y, -.69, -.10));
    verts.setXYZ(i, verts.getX(i) + width * normals.getX(i), y + width * normals.getY(i),
                  verts.getZ(i) + width * normals.getZ(i));
  }
  const chinLine = new THREE.Mesh(jawShell, chinMat);
  chinLine.scale.copy(radius);
  head.add(headRim, chinLine, headMesh);

  // The pinna is a softly bevelled triangular cup. Keep a second unscaled
  // position attribute for the fur shader's colour registration as it grows.
  function pinna(side) {
    const outline = new THREE.Shape();
    outline.moveTo(-.22, -.08);
    outline.bezierCurveTo(-.20, .055, -.085, .313, side * .025, .366);
    outline.quadraticCurveTo(.079, .39, .141, .19);
    outline.quadraticCurveTo(.203, .04, .221, -.080);
    outline.quadraticCurveTo(0, -.16, -.22, -.08);
    const shape = new THREE.ExtrudeGeometry(outline, {
      depth: .075, bevelEnabled: true, bevelSegments: 3, bevelThickness: .034,
      bevelSize: .024, curveSegments: 13, steps: 1
    });
    shape.translate(0, 0, -.032);
    const p = shape.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = THREE.MathUtils.clamp((p.getY(i) + .10) / .48, 0, 1);
      p.setZ(i, p.getZ(i) * (1 - .52 * u) - .045 * u * u);
    }
    shape.computeVertexNormals();
    shape.setAttribute('rest', p.clone());
    return shape;
  }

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

  const ears = [-1, 1].map((s, i) => {
    const group = new THREE.Group();
    const geometry = pinna(s);
    const mesh = new THREE.Mesh(geometry, fur.ears[i]);
    const rim = new THREE.Mesh(geometry, rimMat);
    rim.scale.set(1.085, 1.065, 1.12);
    mesh.renderOrder = .6;
    rim.renderOrder = .5;
    group.add(rim, mesh);
    head.add(group);
    const ear = {s, group, mesh, rim};
    placeEar(ear, 1);
    return ear;
  });

  function depth(x, y) {
    const r = breadth(y / radius.y);
    return radius.z * Math.sqrt(Math.max(0, r * r - (x / radius.x) ** 2));
  }

  const forward = V(0, 0, 1);
  function onFace(part, x, y, offset) {
    const slope = .001;
    const normal = V(depth(x - slope, y) - depth(x + slope, y),
                     depth(x, y - slope) - depth(x, y + slope), 2 * slope).normalize();
    part.quaternion.setFromUnitVectors(forward, normal);
    part.position.set(x, y, depth(x, y) + offset);
  }

  const circle = new THREE.CircleGeometry(1, 40);
  function oval(material, x, y, width, height, order, z = 0) {
    const part = new THREE.Mesh(circle, material);
    part.position.set(x, y, z);
    part.scale.set(width, height, 1);
    part.renderOrder = order;
    return part;
  }

  function setLid(eye, curve) {
    if (curve === eye.lidK) return;
    eye.lidK = curve;
    eye.lid.update((t, out) => {
      const middle = 4 * t * (1 - t);
      return out.set(.246 * (t - .5), -.047 * curve * middle + .01 * (curve - 1), .006);
    }, t => (.01 + .007 * Math.sin(t * Math.PI)) * (curve < 0 ? 1.16 : 1));
  }

  const eyes = [-1, 1].map((s, i) => {
    const group = new THREE.Group();
    onFace(group, s * .235, .04, .005);
    const iris = oval(eyeMats[i], 0, 0, .155, .14, 10);
    const pupil = oval(pupilMat, 0, 0, .049, .11, 11, .003);
    const shine = new THREE.Group();
    for (let n = 0; n < 3; n++) shine.add(oval(shineMat, 0, 0, .022, .022, 12, .005));
    const lid = new K.TaperTube(12, 6, lidMat, 11);
    const eye = {s, group, iris, pupil, shine, lid, arc: lid.mesh, lidK: null};
    setLid(eye, 1);
    eye.arc.visible = false;
    const blush = oval(blushMat, s * .066, -.15, .085, .046, 10, .001);
    group.add(blush, iris, pupil, shine, lid.mesh);
    head.add(group);
    return eye;
  });

  const whiskers = [];
  for (const s of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const ink = new K.TaperTube(12, 5, whiskerMat, 12);
      ink.update((t, out) => {
        const x = .314 + .425 * t;
        const y = -.166 - row * .041 + .029 * Math.sin(t * Math.PI) - (.013 + row * .043) * t;
        return out.set(s * x, y, .398 - .132 * t - .133 * t * t);
      }, t => .0065 * (1 - .56 * t));
      whiskers.push(ink.mesh);
      head.add(ink.mesh);
    }
  }

  const face = new THREE.Group();
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0, -.027);
  noseShape.bezierCurveTo(-.013, -.025, -.052, .001, -.040, .014);
  noseShape.bezierCurveTo(-.027, .026, .022, .026, .040, .014);
  noseShape.bezierCurveTo(.052, .002, .014, -.025, 0, -.027);
  const nose = new THREE.Mesh(new THREE.ShapeGeometry(noseShape, 12), noseMat);
  nose.renderOrder = 12;
  onFace(nose, 0, -.148, .007);
  // setLook scales this first child to match each portrait's nose proportions.
  face.add(nose);
  for (const s of [-1, 1]) {
    const lip = new K.TaperTube(10, 5, mouthMat, 12);
    lip.update((t, out) => {
      const x = s * .07 * t;
      const y = -.18 - .027 * Math.sin(t * Math.PI) - .003 * t;
      return out.set(x, y, depth(x, y) + .007);
    }, t => .0059 - .0023 * t);
    face.add(lip.mesh);
  }
  head.add(face);

  const yawn = new THREE.Group(), lick = new THREE.Group();
  const rose = overlay('#ee939d');
  yawn.add(oval(overlay('#302226'), 0, 0, .118, .108, 13),
           oval(overlay('#682b36'), 0, .002, .102, .091, 14, .001),
           oval(rose, 0, -.047, .064, .038, 15, .002));
  const fangShape = new THREE.Shape();
  fangShape.moveTo(-.010, .011); fangShape.lineTo(.010, .011); fangShape.lineTo(-.002, -.017); fangShape.closePath();
  const fang = new THREE.ShapeGeometry(fangShape), ivory = overlay('#fff7e6');
  for (const s of [-1, 1]) {
    const tooth = new THREE.Mesh(fang, ivory);
    tooth.position.set(s * .053, .062, .003);
    tooth.renderOrder = 15;
    yawn.add(tooth);
  }
  onFace(yawn, 0, -.235, .011);
  onFace(lick, 0, -.209, .013);
  lick.add(oval(overlay('#aa5367'), 0, -.55, .039, .61, 13), oval(rose, 0, -.53, .032, .59, 14, .001));
  yawn.visible = lick.visible = false;
  head.add(yawn, lick);

  function setYawn(open) {
    const pet = getSpeciesParts();
    pet.yawn(open);
    yawn.visible = open > .02 && pet.species === 'cat';
    yawn.position.y = -.235 - .079 * open;
    yawn.scale.set(.72 + open * .61, Math.max(.001, open * 1.82), 1);
  }
  function setLick(amount) {
    const pet = getSpeciesParts();
    pet.lick(amount);
    lick.visible = amount > .02 && pet.species === 'cat';
    lick.scale.y = .072 * Math.max(.01, amount);
  }

  return {head, headMesh, headRim, chinMat, chinLine, face, ears, eyes, whiskers, placeEar, turnEar, setLid, setLick, setYawn};
};
