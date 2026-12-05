'use strict';

// Body-space skeleton for the unpainted mesh. Painted paws use the registration
// supplied by each character's rest drawing before falling back to this rig.
K.createRestMotion = function createRestMotion(cat, keyboard) {
  const {V} = K;
  const {lerp, smoothstep} = THREE.MathUtils;
  const points = count => Array.from({length: count}, () => V());
  const body = cat.lying;
  body.path = points(7);
  body.tail = points(5);
  body.side = points(2);
  body.kS = [1, 1];
  body.kF = [1, 1];
  body.hind = [0, 1].map(() => ({knee: V(), paw: V(), toes: null, top: null}));
  body.floor = (x, z) => keyboard.surfaceAt(x, z);
  body.lead = .58;

  const pose = {head: V(), pitch: 0, roll: 0, paws: points(2), hang: [0, 0], aimed: false};
  const rump = V(), shoulders = V();
  // Three silhouettes in scene units. The pelvis settles after the shoulders.
  const brace = {hip: V(.54, .83, -.50), chest: V(-.025, .46, .53), head: V(-.12, .66, .85)};
  const lounge = {hip: V(.88, .42, -.45), chest: V(-.055, .44, .52), head: V(-.15, .68, .85)};
  const sleep = {hip: V(.90, .38, -.43), chest: V(-.065, .425, .535), head: V(-.165, .63, .825)};
  const shortReach = [V(-.39, 0, .965), V(.30, 0, 1.025)];
  const longReach = [V(-.57, 0, 1.005), V(.47, 0, 1.055)];
  const zero = V();

  function reachPaw(index, out) {
    out.copy(shortReach[index]);
    out.y = keyboard.surfaceAt(out.x, out.z) + .055;
    return out;
  }

  function settle(out, from, lifted, sleeping, amount, drowsy, depth) {
    out.lerpVectors(lifted, sleeping, drowsy).lerp(from, 1 - amount);
    out.z -= depth;
  }

  function curveRump(origin, ease, drowsy) {
    for (let i = 0; i < body.path.length; i++) {
      const u = i / (body.path.length - 1);
      const arch = 4 * u * (1 - u);
      const point = body.path[i].lerpVectors(rump, shoulders, u);
      point.x -= .08 * arch;
      point.y += arch * lerp(.095, .054, ease);
      point.z -= .065 * arch;
      point.sub(origin);
    }
    for (let i = 0; i < 2; i++) {
      const angle = (i ? .28 : .46) * ease;
      body.side[i].set(Math.cos(angle), 0, Math.sin(angle));
      body.kS[i] = (i ? .96 : 1.01) + (i ? .045 : .095) * ease;
      body.kF[i] = lerp(i ? .85 : .90, .76 - .036 * drowsy, ease);
    }
  }

  function placeLegs(origin, amount, drowsy, deskDepth) {
    for (let i = 0; i < 2; i++) {
      const sign = i * 2 - 1;
      const extension = smoothstep(amount, i ? .10 : .24, i ? .69 : .87);
      const wrist = pose.paws[i].lerpVectors(shortReach[i], longReach[i], extension);
      wrist.z -= deskDepth;
      wrist.y = keyboard.surfaceAt(wrist.x, wrist.z) + .055 + .025 * Math.sin(Math.PI * extension);
      const fold = smoothstep(amount, .28, .94);
      const ankle = body.hind[i].paw;
      ankle.set(rump.x - .17 + sign * .35,
                .065,
                rump.z + lerp(.34, .27, fold) - i * .045);
      // The knee sits ahead of the ankle, carrying the flank as the belly lowers.
      body.hind[i].knee.copy(ankle);
      body.hind[i].knee.x += sign * .045;
      body.hind[i].knee.y += .205 - .028 * drowsy;
      body.hind[i].knee.z += .12;
      body.hind[i].knee.sub(origin);
      ankle.sub(origin);
    }
  }

  function curlTail(origin, ease, drowsy, anger, lift) {
    // Sweep one arc up and back for an alert tail, another horizontally around
    // the flank for sleep. Anger uncurls the tip and lifts it off the desk.
    for (let i = 0; i < body.tail.length; i++) {
      const t = (i + 1) / body.tail.length;
      const arc = t * 2.83;
      const uprightX = rump.x + .43 * Math.sin(arc);
      const uprightY = rump.y + lerp(.74, .67, ease) * Math.sin(t * 1.73);
      const uprightZ = rump.z - .12 * Math.sin(t * Math.PI);
      const curlX = rump.x + .35 * Math.sin(t * 2.93);
      const curlY = lerp(Math.max(.31, rump.y), .13, Math.sin(t * Math.PI / 2));
      const curlZ = rump.z - .11 + .86 * t;
      let x = lerp(uprightX, curlX, drowsy);
      let y = lerp(uprightY, curlY, drowsy);
      const z = lerp(uprightZ, curlZ, drowsy);
      const tip = t * t;
      x = lerp(x, rump.x + .67 * Math.sin(t * 1.68) - .16 * tip * lift, anger);
      y = lerp(y, .055 + .25 * (1 - t) ** 2 + .82 * tip * lift, anger);
      body.tail[i].set(x, y, lerp(z, rump.z - .12 + .72 * t, anger)).sub(origin);
    }
  }

  function sample(location, settling, dozing, calm, origin, anger, lift) {
    const amount = calm ? 1 : THREE.MathUtils.clamp(settling, 0, 1);
    const drowsy = smoothstep(dozing, 0, 1);
    const depth = location === 'desk' ? .19 : 0;
    const hipEase = smoothstep(amount, .14, .91);
    const chestEase = smoothstep(amount, 0, .66);
    settle(rump, brace.hip, lounge.hip, sleep.hip, hipEase, drowsy, depth);
    settle(shoulders, brace.chest, lounge.chest, sleep.chest, chestEase, drowsy, depth);
    settle(pose.head, brace.head, lounge.head, sleep.head, chestEase, drowsy, depth);
    pose.pitch = lerp(.25, lerp(-.045, .055, drowsy), chestEase);
    pose.roll = .19 * (1 - chestEase);
    curveRump(origin, (hipEase + chestEase) * .5, drowsy);
    placeLegs(origin, amount, drowsy, depth);
    const tailEase = smoothstep(amount, .19, .88);
    curlTail(origin, tailEase, drowsy * tailEase, THREE.MathUtils.clamp(anger, 0, 1), lift);
    return pose;
  }

  sample('board', 0, 0, false, zero, 0, 0);
  return {pose, sample, reachPaw};
};
