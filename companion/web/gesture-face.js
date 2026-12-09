'use strict';

// One set of controls drives the fallback mesh and the painted eye/ear landmarks.
K.createGestureFace = function createGestureFace({cat, keyboard, cup, paws, tailTap, state, springs, screen, lick}) {
  const {V, clamp, mix, smooth, approach} = K;
  const world = V(), projected = V(), aim = V(), center = V(), offset = V();
  const base = new THREE.Quaternion(), expression = new THREE.Quaternion(), angles = new THREE.Euler();
  const output = {shake: 0, tongueOut: 0, blink: 0, reach: 0, landed: false};
  const photoClosed = new Set(['squint', 'sleeping', 'board', 'yawn']);
  const chaseCup = new Set(['notice','reach','hover','tap','shove','watch']);
  const greetViewer = new Set(['caught','innocent','check']);
  const wave = phase => Math.sin(Math.PI * clamp(phase, 0, 1));

  // Profile values are keyed at phase landmarks. Smooth interpolation gives zero
  // velocity at an ear's recoil and when a tail comes to rest against the desk.
  function track(keys, phase) {
    let i = 1;
    while (i < keys.length && phase > keys[i][0]) i++;
    if (i === keys.length) return keys[i - 1][1];
    const [a,x] = keys[i - 1], [b,y] = keys[i];
    return mix(x, y, smooth(a, b, phase));
  }
  const startledEar = [[0,.49],[.28,.52],[.42,.40],[.62,-.19],[.85,-.095]];
  const earFlick = [[0,0],[.16,.94],[.24,1],[.53,.12],[.67,-.15],[1,0]];
  const thump = [[0,0],[.14,.12],[.40,.94],[.49,1],[.59,.78],[.80,0],[1,0]];
  const firstThump = [[0,.77],[.16,.88],[.40,.98],[.49,1],[.59,.78],[.80,0],[1,0]];

  function lookAt(f) {
    const mode = f.push?.b.kind;
    const braced = state.lying && !state.lying.up && !state.lying.calm && state.lieAt === 'board' && f.melt < .5;
    const viewer = greetViewer.has(mode) || f.stopping || (state.nag && !braced && f.t - state.lastKey > .6)
      || (state.scene?.kind === 'nudge' && f.t - state.scene.t0 > .7);
    if (viewer) return null;
    if (braced) return screen(world.set(.11,.24,1.06), projected);
    if (chaseCup.has(mode)) {
      world.copy(cup.group.position);
      if (mode === 'watch' && !state.cupFall) world.y = -.55;
      return screen(world, projected);
    }
    if (K.shopItems?.gaze) return screen(K.shopItems.gaze, projected);
    const key = paws[state.lastPaw]?.key;
    if (key && !f.mousing && f.t - state.lastKey < .6) return screen(keyboard.keyTop(key, world), projected);
    if (tailTap.key && f.t - tailTap.t0 < .6) return screen(tailTap.tip, projected);
    if (f.friendNear && state.friend && !state.nag && f.t - state.cursorSeen > 4) return state.friend;
    return state.cursor;
  }

  function aimHead(f, target) {
    aim.set(0,0,0);
    if (target) {
      center.copy(f.hs);
      if ((target === state.cursor || f.push) && cat.art.eyeCenter(world)) screen(world, center);
      const dx = target.x - center.x, dy = target.y - center.y;
      if (target === state.cursor) {
        // Include the viewing distance so two remote cursor positions on the same side still differ.
        aim.set(dx, dy, clamp(innerWidth * .44, 70, 216)).normalize();
      } else {
        aim.set(clamp(dx / (f.push ? innerWidth * .4 : 256), -1, 1),
                clamp(dy / (f.push ? innerHeight * .43 : 216), -1, 1), 0);
      }
    }
    if (state.act?.kind === 'look') {
      aim.x = mix(aim.x, state.act.side * .79, f.actEnv);
      aim.y = mix(aim.y, -.28, f.actEnv);
    }
    const alert = (f.pet && !state.cross) || state.asleep ? .20 : 1;
    springs.gazeX.step(aim.x * alert, f.dt);
    springs.gazeY.step(aim.y * alert, f.dt);

    const side = state.rubSide;
    const affection = state.cross ? 0 : state.rub * side;
    const control = cat.coat.brush;
    const grooming = Math.max(state.act?.kind === 'groom' ? f.actEnv : 0, clamp(((state.treatUntil ?? -1) - f.t) * 3, 0, 1));
    const strokes = lick(f.t);
    output.tongueOut = smooth(.38,.81,grooming) * smooth(.30,.88,strokes);
    cat.setLick(output.tongueOut);

    const refusal = Math.max(f.cross, f.sulking ? .78 : 0);
    const yaw = aim.x * alert * (.30 + (.20 + (control?.watch || 0)) * f.curious);
    const turnAway = (state.angerReason === 'petLimit' ? side : aim.x) < 0 ? .32 : -.32;
    springs.yaw.step(mix(yaw, turnAway, refusal) + affection * (.18 + .42 * (control?.pet || 0)) + .14 * grooming, f.dt);
    const nod = state.act?.kind === 'nod' ? Math.sin(f.actU * Math.PI * 2) * .21 : 0;
    const stretch = state.scene?.kind === 'stretch' ? .115 * f.scEnv : 0;
    const pitch = -.28 + springs.hunch.x * .49 + (f.mousing ? .06 : 0)
      + aim.y * alert * (.12 + f.curious * .10) * (1 - refusal)
      + state.sleep * .5 + .08 * f.cross - .5 * f.yawnOpen + nod - stretch - state.rubLift*.64 + grooming * (.16 + .10 * strokes);
    springs.pitch.step(pitch, f.dt);

    const lean = state.act?.kind === 'tilt' || state.act?.kind === 'oops' ? state.act.side * .25 * f.actEnv : 0;
    const tiltAtRest = !f.striking && !f.mousing && state.cursor && f.t - state.cursorSeen > 1.2
      && Math.abs(aim.x) < .5 && Math.abs(aim.y) < .6 ? .12 * Math.tanh(4 * aim.x) : 0;
    const roll = (f.striking ? clamp(springs.shift.x * 1.16,-.18,.18) : tiltAtRest) + lean
      - (.2 + .57 * (control?.watch || 0)) * f.curious * Math.tanh(2.25 * aim.x)
      + (f.push?.b.kind === 'innocent' ? .16 : 0) + (state.sleepPose === 'curl' ? .43 : .08) * state.sleep
      - (.23 + .55 * (control?.pet || 0)) * affection - .24*state.rubLean - .14 * grooming;
    springs.roll.step(roll, f.dt);

    const neckWeight = cat.lieAt(cat.NECK_S);
    base.setFromEuler(angles.set(f.st.pitch, 0, f.st.roll));
    if (neckWeight > 0) {
      offset.copy(cat.head.position).applyQuaternion(base);
      world.subVectors(f.st.head, offset).sub(cat.body.position);
      cat.headPivot.position.lerp(world, neckWeight);
    }
    const elapsed = f.t - state.wakeAt;
    output.shake = elapsed >= 0 && elapsed < .6 ? .035 * Math.sin(elapsed * 12.4) * (1 - elapsed / .6) : 0;
    const nuzzle = state.rub * .09 * Math.sin(f.t * 7.45);
    expression.setFromEuler(angles.set(springs.pitch.x * (1 - .70 * neckWeight), springs.yaw.x + output.shake, nuzzle - .2 * springs.yaw.x));
    cat.headPivot.quaternion.identity().slerp(base, neckWeight).multiply(expression);
    cat.head.rotation.z = springs.roll.x - cat.body.rotation.z;
    cat.headPivot.position.x += .40 * nuzzle;
    cat.placeCollar();
    if (cat.outfit.kind === 'cny') cat.swingScarf(.02 * Math.sin(2.3 * f.t) + .2 * springs.shift.x);
    return side;
  }

  function pinnae(f, touchedSide) {
    const startled = state.cross ? 1 - smooth(.40,.66,f.t - state.crossSince) : 0;
    const beat = .5 + .5 * Math.sin(2 * Math.PI * state.thumpPhase);
    // Start at the listening angle, then redirect towards the dominant cue.
    const listening = .10 * state.excite + .145 * Math.max(f.hunt, f.curious);
    const affectionate = mix(listening, -.24, state.rub);
    const threat = state.cross ? track(startledEar, f.t - state.crossSince) : 0;
    const threatBeat = -.16 * beat * (1 - startled);
    let carriage = mix(affectionate, threat + threatBeat, f.cross);
    const recoil = Math.max(.36 * springs.flinch.x, .26 * f.yawnOpen,
                            f.push?.b.kind === 'caught' ? .26 : 0,
                            state.act?.kind === 'oops' ? .31 * f.actEnv : 0);
    springs.ears.step(carriage - recoil, f.dt);

    if (f.t > state.nextTwitch) {
      state.nextTwitch = f.t + (3.3 + Math.random() * 5.6) * (state.asleep ? 1.6 : 1);
      if (!f.cross) {
        state.twitch = {t0: f.t, side: Math.random() > .5 ? 1 : -1, size: .33 + Math.random() * .18};
        state.busyUntil = Math.max(state.busyUntil, f.t + .55);
      }
    }
    if (state.twitch && f.t - state.twitch.t0 > .56) state.twitch = null;
    if (state.asleep && state.lying?.landed && f.melt > .8 && f.t > state.nextDream) {
      state.nextDream = f.t + 6 + 8 * Math.random();
      state.dream = {part: Math.floor(Math.random() * 4), t0: f.t};
    }

    for (const ear of cat.ears) {
      const s = ear.s;
      let deflect = 0;
      if (state.twitch?.side === s) {
        const phase = (f.t - state.twitch.t0) / .56;
        deflect -= s * state.twitch.size * track(earFlick, phase);
      }
      if (state.act?.kind === 'ear' && state.act.side === s) deflect += .3 * Math.sin(3 * Math.PI * f.actU) * (1 - f.actU);
      if (cat.species === 'cat') {
        deflect -= s * .215 * Math.max(0, s * springs.gazeX.x) * (1 - state.sleep) * (1 - f.cross) * (1 - state.rub);
        if (state.turnAt != null) {
          const phase = f.t - state.turnAt - (s < 0 ? 1 : 3.45);
          deflect -= s * .53 * smooth(0,.16,phase) * (1 - smooth(.25,.60,phase));
        }
      }
      if (cat.coat.brush) {
        const listen = Math.max(0, s * aim.x) * f.curious * (1 - f.cross);
        const rub = Math.max(0, -s * touchedSide) * state.rub;
        deflect += s * cat.coat.brush.ear * (listen - .72 * rub) * (1 - state.sleep);
      }
      cat.turnEar(ear, s * (springs.ears.x - ear.tilt) + deflect,
                  -.12 + f.cross * (.35 * startled - .13) + .12 * f.curious);
    }
  }

  function eyelids(f, target) {
    const cupMode = f.push?.b.kind;
    if (f.t > state.nextBlink + .155) state.nextBlink = f.t + (Math.random() < .19 ? .12 : 2.6 + 3.9 * Math.random());
    if (f.curiousNow || f.hunt > .5 || cupMode === 'caught' || (state.cross && f.t-state.crossSince < .4)) state.nextBlink = Math.max(state.nextBlink, f.t + .5);
    const deliberate = state.act?.kind === 'slowBlink' ? .86 * wave(f.actU) : 0;
    output.blink = f.shot ? 0 : Math.max(wave((f.t - state.nextBlink) / .155), deliberate);
    const resting = !state.cross && (f.pet || state.asleep || state.purr > .5 || f.yawnOpen > .45
      || (state.act?.kind === 'groom' && f.actEnv > .5));
    const attention = Math.max(f.curious, .71 * f.hunt, cupMode === 'caught' || cupMode === 'innocent' ? .8 : 0, state.nag && state.lying ? .85 : 0);
    const dilation = Math.min(2.6, mix(1 + .26 * state.excite, TUNING.pupilSize * .01, attention) * (1 - .50 * f.cross));
    const eyeSize = cat.proportions.eyes;
    const calmAperture = f.night ? .72 : (f.sulking ? .61 : 1);
    for (const eye of cat.eyes) {
      const smile = !resting && (!!state.play || (f.stopping && eye.s > 0));
      const closed = f.shot ? photoClosed.has(f.shot.pose) : resting || smile;
      cat.setLid(eye, smile || f.yawnOpen > .45 ? -1 : 1);
      const lidSpeed = closed ? (state.asleep && !f.shot ? 5.5 : 20) : 12;
      eye.closure = mix(eye.closure || 0, closed ? 1 : 0, approach(lidSpeed, f.dt));
      if (state.cross && !f.shot) eye.closure = Math.min(eye.closure,.34);
      const line = eye.closure > .85;
      eye.arc.visible = line;
      eye.iris.visible = eye.pupil.visible = eye.shine.visible = !line;
      const aperture = (1 - .90 * output.blink) * (1 - .42 * f.cross) * (closed ? 1 : calmAperture);
      const surprise = f.curious * .10 + springs.flinch.x * .15 + (cupMode === 'caught' ? .12 : cupMode === 'innocent' ? .07 : 0);
      eye.group.scale.set(eyeSize * (1 + .06 * f.curious), eyeSize * aperture * (1 + surprise) * (line ? 1 : 1 - .87 * eye.closure), 1);

      const pupilWidth = (eye.round ? .068 : eye.softEye ? .071 : .044) * (eye.round ? clamp(dilation,.85,1.25) : dilation);
      const pupilHeight = (eye.round ? .071 : eye.softEye ? .095 : .11) - .012 * Math.max(0, dilation - 1.5);
      const sizeBlend = approach(10, f.dt), gazeBlend = approach(22, f.dt);
      eye.pupil.scale.x = mix(eye.pupil.scale.x, pupilWidth, sizeBlend);
      eye.pupil.scale.y = mix(eye.pupil.scale.y, pupilHeight, sizeBlend);
      let px = springs.gazeX.x, py = springs.gazeY.x;
      if (target) {
        screen(eye.group.getWorldPosition(world), center);
        px = clamp((target.x - center.x) / 169, -1, 1);
        py = clamp((target.y - center.y) / 169, -1, 1);
      }
      const room = Math.max(0, eye.iris.scale.x - eye.pupil.scale.x - .012);
      const pos = eye.pupil.position;
      pos.x = clamp(mix(pos.x, clamp(.07 * px - eye.s * .012,-room,room), gazeBlend),-room,room);
      pos.y = mix(pos.y, -.02 * py, gazeBlend);
    }
    cat.blushMat.opacity = state.cross ? 0 : Math.max(.85 * state.rub, cat.look.blush ? .73 : cat.coat.cheek, state.play ? .80 : 0) * (1 - f.cross);
  }

  function tail(f) {
    state.tailPhase += f.dt * (1 + 1.4 * state.excite + 2.5 * state.annoy + 3 * Math.max(f.hunt, f.curious));
    output.landed = false;
    let lift = 0, lash = 0;
    if (f.cross > .05) {
      const last = state.thumpPhase;
      state.thumpPhase += f.dt * TUNING.thumpRate;
      const beat = Math.floor(state.thumpPhase), phase = state.thumpPhase - beat;
      if (beat % 4 < 3) {
        const sequence = beat % 4;
        const strength = sequence === 1 ? .91 : sequence === 2 ? .97 : 1;
        lift = strength * track(beat === 0 ? firstThump : thump, phase);
        output.landed = state.cross && last < beat + .80 && phase >= .80;
      }
      lash = .59 * Math.sin(Math.PI * state.thumpPhase / 2);
    }
    state.thumpLift = lift;
    if (tailTap.key) {
      keyboard.keyTop(tailTap.key, tailTap.tip);
      tailTap.tip.x += .12;
      tailTap.tip.y += .075 + tailTap.hover;
      tailTap.tip.z -= .02;
    }
    output.reach = smooth(0,1,tailTap.reach);
    const free = 1 - output.reach;
    const wag = state.act?.kind === 'tail' ? 2 * wave(f.actU) : 0;
    const idle = (1 - state.sleep) * (1 - f.cross) * free * (1 - .55 * Math.max(f.curious, f.hunt));
    const wrap = f.winter && f.t - state.lastKey > 3 && !f.mousing ? .4 : 0;
    cat.updateTail(state.tailPhase, idle * (1 + state.excite * .60 + state.annoy * 1.5 + wag), state.sleep,
      f.cross * free * (1 - f.lie), lift, lash, output.reach * (1 - f.lie), tailTap.tip,
      clamp(springs.tailLie.x,0,1), wrap * (1 - f.lie), f.dt);
  }

  return function updateFace(frame) {
    const target = lookAt(frame);
    const strokeSide = aimHead(frame, target);
    pinnae(frame, strokeSide);
    eyelids(frame, target);
    tail(frame);
    return output;
  };
};
