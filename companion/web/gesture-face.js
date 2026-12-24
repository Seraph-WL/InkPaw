'use strict';

// Share the gaze target between head tracking and the painted eyes and ears.
K.createGestureFace = function createGestureFace({cat, keyboard, cup, paws, tailTap, state, springs, screen, lick}) {
  const {V, clamp, mix, smooth, approach} = K;
  const world = V(), projected = V(), aim = V(), center = V(), offset = V();
  const keyFocus = V(), keyTarget = V();
  let focusAt = -Infinity, refusalAt = -Infinity, refusalSide = 1, checking = 0, greetingBlink = 0;
  const base = new THREE.Quaternion(), expression = new THREE.Quaternion(), angles = new THREE.Euler();
  const output = {shake: 0, tongueOut: 0, blink: 0, reach: 0, landed: false};
  let followupBlink = -Infinity;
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
  // Stay in eye contact between relaxed, partially lowered lids.
  const squint = [[0,0],[.21,.52],[.49,.435],[.67,.49],[1,0]];
  // Half blink, briefly look through the lids, close, then gradually reopen.
  const greeting = [[0,0],[.18,.53],[.28,.35],[.49,1],[.62,1],[.81,.46],[1,0]];
  const glance = [[0,0],[.10,1],[.44,.93],[.59,.73],[.82,.75],[1,0]];
  const doubleTake = [[0,0],[.13,-.34],[.31,1],[.57,.83],[.81,.44],[1,0]];
  const glanceBack = [[0,0],[.95,0],[1.43,1],[1.8,.91],[2.53,0],[3.3,.1],[4.57,.76],[5.7,.56]];
  const questioning = [[0,0],[.15,.95],[.37,.81],[.51,1],[.73,.83],[1,0]];
  const scan = [[0,0],[.12,.93],[.29,.82],[.48,-.81],[.66,-.94],[.85,-.53],[1,0]];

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
    const paw = paws[state.lastPaw], key = paw?.key;
    if (key && !f.mousing && f.t - state.lastKey < .6) {
      keyboard.keyTop(key, world);
      // Follow the working area during a burst, without bouncing the neck
      // between the two paws. A new burst gets a fresh point of interest.
      if (!cat.art.fullFigure) return screen(world, projected);
      if (paw.stroke?.command || f.t - focusAt > .16 || f.t < focusAt) keyFocus.copy(world);
      else keyFocus.lerp(world, approach(7, f.dt));
      focusAt = f.t;
      return screen(keyFocus, keyTarget);
    }
    if (tailTap.key && f.t - tailTap.t0 < .6) return screen(tailTap.tip, projected);
    if (f.friendNear && state.friend && !state.nag && f.t - state.cursorSeen > 4) return state.friend;
    return state.cursor;
  }

  function follow(x,y,w) {
    aim.x = mix(aim.x,x,w);
    aim.y = mix(aim.y,y,w);
  }

  function keyGlance(key,f) {
    const x=screen(keyboard.keyTop(key,world),projected).x;
    const eyes=cat.art.eyeCenter(world)?screen(world,center).x:f.hs.x;
    return clamp((x-eyes)/(.36*innerWidth),-.76,.76);
  }

  function directAttention(f, target) {
    const act = state.act, phase = f.actU;
    // The GLB clips rotate the neck and ears. Let the eyes find the
    // stimulus while those joints are still in their first few frames.
    switch (act?.kind) {
      case 'inkpawListen': follow(.52,-.14,track(glance,phase)); break;
      case 'inkpawLift': {
        if(cat.species==='whalegirl'){
          // Her open hand rises beside her cheek. Glance up with the
          // fingertips, then look back at the viewer during the greeting.
          const up=smooth(.09,.31,phase),hand=1-smooth(.38,.57,phase);
          follow((.41+.40*up)*hand,(.77-.57*up)*hand,track(glance,phase));
          break;
        }
        // The left paw rises towards the midline. The authored head
        // has already turned over it by the time the wrist uncurls.
        const raised=smooth(.08,.39,phase)*(1-smooth(.58,.89,phase));
        follow(.34-.42*raised,.69+.30*raised,track(glance,phase));
        break;
      }
      case 'inkpawLook': {
        // Follow something crossing overhead before lowering the chin.
        const pass=smooth(.26,.65,phase);
        follow(-.36+.47*pass,-.78,track(glance,phase));
        break;
      }
      case 'inkpawTail': follow(.41,.12,track(glance,phase)*(1-smooth(.37,.73,phase))); break;
      case 'tail': follow(.40,.12,track(glance,phase)*(1-smooth(.47,.85,phase))); break;
      case 'look':
        follow(.94*act.side*track(scan,phase),-.14-.24*smooth(.34,.53,phase),
          smooth(0,.08,phase)*(1-smooth(.9,1,phase)));
        break;
      case 'tilt':
        if(act.stamp)follow(-.93*act.side,.80,track(glance,phase));
        else follow(-.38*act.side,-.16,track(glance,phase));
        break;
      case 'oops': {
        // In the live shortcut the tilt is random, the key is not.
        const key=(act.correction || state.lastOops===act.t0) && keyboard.resolve('Backspace');
        const x=key ? keyGlance(key,f) : .56*act.side;
        follow(x,.74,(key?1:track(doubleTake,phase))*(1-smooth(.41,.73,phase)));
        break;
      }
      case 'ear':
        // The near pinna turns first. Let the eyes catch the sound before
        // enough of the neck has moved to see it from across the desk.
        follow(.61*act.side,-.12,smooth(.12,.36,phase)*(1-smooth(.65,.97,phase)));
        break;
      case 'groom': {
        const raised=smooth(.08,.25,phase);
        // Watch the rising paw until the muzzle hides the toes, and
        // let the closing lids protect the near eye through the wipe.
        follow(mix(.42,.09,raised),mix(.95,.74,raised),smooth(0,.1,phase)*(1-smooth(.8,1,phase)));
        break;
      }
      case 'nod': follow(0,.26,smooth(0,.18,phase)*(1-smooth(.31,.62,phase))); break;
      case 'squint':
      case 'slowBlink': if (target !== state.friend) follow(0,0,f.actEnv); break;
    }
    if (state.boardSlam!=null) {
      const age=f.t-state.boardSlam;
      // Track the keyboard into both paws and check the scattered keys
      // after the impact. Only then look up at the viewer.
      const hoist=smooth(.18,.35,age)*(1-smooth(.41,.54,age));
      follow(.34*smooth(.69,.91,age),.96-.42*hoist,
        smooth(0,.095,age)*(1-smooth(.94,1.35,age)));
    } else if (state.scene?.kind === 'swat') {
      const phase = (f.t-state.scene.t0)/state.scene.dur;
      // A real playmate can be higher or lower. The solo demonstration
      // tracks a low target moving outward along the edge of the desk.
      const catSwipe=cat.species==='cat';
      const y=state.friend ? clamp((state.friend.y-f.hs.y)/160,-.72,.72) :
        catSwipe ? .65+.25*smooth(.12,.39,phase) : .14;
      const aimAt=catSwipe?smooth(.0,.072,phase)*(1-smooth(.65,.93,phase)):track(glance,phase);
      follow(state.scene.paw === 'L' ? -.95 : .95,y,aimAt);
    } else if (state.scene?.kind === 'nudge') {
      const age=f.t-state.scene.t0;
      const key=state.scene.pressed && paws[state.lastPaw]?.key;
      follow(key && !tailTap.key ? keyGlance(key,f) : aim.x,.88,1-smooth(.38,.69,age));
      follow(0,-.25,smooth(.54,.79,age)*(1-smooth(1.12,1.82,age)));
    } else if (state.keyGesture?.focus && !act && !f.mousing) {
      // The gaze acquires the actual cap as soon as the reaching paw lifts.
      const {focus,correcting}=state.keyGesture;
      // At a low frame rate the next reach can begin on the frame the
      // other hand lands. Finish looking at the first key through contact.
      const arriving=[paws.L,paws.R].find(p=>p.stroke?.gesture && p.key!==focus && p.contactAt===null);
      follow(keyGlance(arriving?.key || focus,f),correcting?.74:.83,correcting?1:smooth(0,.18,state.friendTapUntil-f.t));
    } else if (!target && !act && !state.scene && !state.lying && state.turnAt==null) {
      // A demo has no cursor. Give the curious tilt something to follow.
      follow(.67,-.26,f.curious);
    }
    if (state.cross && state.crossSince !== refusalAt) {
      refusalAt = state.crossSince;
      refusalSide = (state.angerReason === 'petLimit' ? state.rubSide : aim.x) < 0 ? 1 : -1;
    }
    // Keep the original target in peripheral vision during the head turn.
    if(state.cross)checking=track(glanceBack,f.t-refusalAt);
    follow((-.47+.32*checking)*refusalSide,.09+.26*checking,f.cross);
    follow(0,0,Math.max(state.sleep,f.yawnOpen));
  }

  function aimHead(f, target) {
    aim.set(0,0,0);
    if (target) {
      center.copy(f.hs);
      if ((target === state.cursor || target === keyTarget || f.push) && cat.art.eyeCenter(world)) screen(world, center);
      const dx = target.x - center.x, dy = target.y - center.y;
      if (target === state.cursor) {
        // Include the viewing distance so two remote cursor positions on the same side still differ.
        aim.set(dx, dy, clamp(innerWidth * .44, 70, 216)).normalize();
      } else {
        aim.set(clamp(dx / (f.push ? innerWidth * .4 : 256), -1, 1),
                clamp(dy / (f.push ? innerHeight * .43 : 216), -1, 1), 0);
      }
    }
    if (state.act?.kind === 'look' && !cat.art.fullFigure) {
      aim.x = mix(aim.x, state.act.side * .79, f.actEnv);
      aim.y = mix(aim.y, -.28, f.actEnv);
    }
    const full = cat.art.fullFigure;
    if (full) directAttention(f, target);
    const alert = (f.pet && !state.cross) || state.asleep ? .20 : 1;
    // At desktop speed the free paw lands in about 30 ms. Shift the
    // pupils across the modifier while the neck follows at its own pace.
    const stroke=target===keyTarget && paws[state.lastPaw]?.stroke;
    const quick=stroke?.command && !stroke.demonstration;
    springs.gazeX.step(aim.x * alert, quick ? f.dt*2 : f.dt);
    springs.gazeY.step(aim.y * alert, f.dt);

    const side = state.rubSide;
    const affection = state.cross ? 0 : state.rub * side * (1-.8*state.petWarning);
    const control = cat.coat.brush;
    const treat = full && state.scene?.floor ? 0 : clamp(((state.treatUntil ?? -1) - f.t) * 3, 0, 1);
    const grooming = Math.max(state.act?.kind === 'groom' ? f.actEnv : 0, treat);
    const strokes = lick(f.t);
    output.tongueOut = smooth(.38,.81,grooming) * smooth(.30,.88,strokes);

    const refusal = Math.max(f.cross, f.sulking ? .78 : 0);
    // Let the eyes change sides on each beat while the neck stays quiet.
    const headFollow=f.t<state.friendTapUntil ? .32 : 1;
    const yaw = headFollow * aim.x * alert * (.30 + (.20 + (control?.watch || 0)) * f.curious);
    const turnAway = full ? (.39-.19*checking)*refusalSide :
      ((state.angerReason === 'petLimit' ? side : aim.x) < 0 ? .32 : -.32);
    springs.yaw.step(mix(yaw, turnAway, refusal) + affection * (.18 + .42 * (control?.pet || 0)) + .14 * grooming, f.dt);
    const nod = state.act?.kind === 'nod' ? Math.sin(f.actU * Math.PI * 2) * .21 : 0;
    const stretch = state.scene?.kind === 'stretch' ? .115 * f.scEnv : 0;
    const pitch = -.28 + springs.hunch.x * .49 + (f.mousing ? .06 : 0)
      + aim.y * alert * (.12 + f.curious * .10) * (1 - refusal)
      + state.sleep * .5 + .08 * f.cross - .5 * f.yawnOpen + nod - stretch - state.rubLift*.64 + grooming * (.16 + .10 * strokes);
    springs.pitch.step(pitch, f.dt);

    const lean = state.act?.kind === 'tilt' || state.act?.kind === 'oops'
      ? state.act.side * .25 * (full ? track(state.act.kind==='oops'?doubleTake:questioning,f.actU) : f.actEnv) : 0;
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
    if (cat.outfit.slots.neck === 'cny') cat.swingScarf(.02 * Math.sin(2.3 * f.t) + .2 * springs.shift.x);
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
    const carriage = mix(affectionate, threat + threatBeat, f.cross);
    const recoil = Math.max(.36 * springs.flinch.x, .26 * f.yawnOpen,
                            f.push?.b.kind === 'caught' ? .26 : 0,
                            state.act?.kind === 'oops' ? .31 * f.actEnv : 0);
    springs.ears.step(carriage - recoil - .27*state.petWarning, f.dt);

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
      if (state.act?.kind === 'ear' && state.act.side === s) deflect -= s * .42 * track(earFlick,f.actU);
      if (cat.species === 'cat') {
        if (cat.art.fullFigure) {
          // The near ear yields under the hand and folds as the paw wipes
          // past it. Both ear tips trail a quick change of head direction.
          deflect -= clamp(springs.yaw.v * .033,-.10,.10);
          deflect -= s*.19*state.rub*Math.max(0,s*touchedSide);
          if(state.cross && s===refusalSide)deflect-=s*.23*track(earFlick,(f.t-state.crossSince-1.06)/.55);
          if(state.act?.kind==='squint' || state.act?.kind==='slowBlink')deflect-=s*.12*greetingBlink;
          if (s>0 && state.act?.kind==='groom') {
            deflect -= .26*smooth(.41,.56,f.actU)*(1-smooth(.63,.78,f.actU));
          }
        }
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
    const rate=cat.coat.brush?.rate||1;
    const duration=.155/Math.sqrt(rate);
    if (f.t > state.nextBlink + duration) {
      // A spontaneous double blink ends after the second beat.
      const again = state.nextBlink !== followupBlink && Math.random() < .19;
      state.nextBlink = f.t + (again ? .12 : (2.6 + 3.9 * Math.random())/rate);
      followupBlink = again ? state.nextBlink : -Infinity;
    }
    if (f.curiousNow || f.hunt > .5 || cupMode === 'caught' || (state.cross && f.t-state.crossSince < .4)) state.nextBlink = Math.max(state.nextBlink, f.t + .5);
    const full = cat.art.fullFigure;
    // An intentional eye closure owns its whole release. Let a blink
    // already in progress finish, then leave a clear look between beats.
    const kind = state.act?.kind;
    const occupied = state.asleep || state.yawn || f.yawnOpen || f.pet || kind === 'groom' ||
      kind === 'nod' || state.scene?.kind === 'stretch';
    if (full && occupied && state.nextBlink >= f.t-f.dt) {
      state.nextBlink = Math.max(state.nextBlink, f.t + (state.asleep ? 1.2 : .55));
    }
    if (full && !state.asleep && state.nextBlink-f.t<.19) state.busyUntil=Math.max(state.busyUntil,state.nextBlink+.19);
    if (state.act?.kind === 'slowBlink' || state.act?.kind === 'squint') {
      const motion=state.act.kind==='squint' ? squint : greeting;
      greetingBlink = full ? track(motion,f.actU) : .86*wave(f.actU);
      state.nextBlink = Math.max(state.nextBlink, f.t+.4);
    } else {
      // An incoming key interrupts the greeting, but not the reopening.
      greetingBlink = full && !state.cross ? Math.max(0,greetingBlink-7*f.dt) : 0;
    }
    const age = (f.t - state.nextBlink)*Math.sqrt(rate);
    const blink = full ? smooth(0,.054,age)*(1-smooth(.066,.155,age)) : wave(age/.155);
    const slamAge=f.t-(state.boardSlam??-100);
    const flinch=full ? smooth(.522,.584,slamAge)*(1-smooth(.63,.735,slamAge)) : 0;
    const nod=full && state.act?.kind==='nod'?
      .62*smooth(.08,.31,f.actU)*(1-smooth(.33,.55,f.actU)):0;
    output.blink = f.shot ? 0 : Math.max(blink,greetingBlink,flinch,nod);
    // The spaniel closes its eyes during the upward rub and looks
    // back down as it cleans the inside of the paw after the stroke.
    const washing = state.act?.kind === 'groom' && cat.species !== 'dog' &&
      (full ? f.actU > .37 && f.actU < .75 : f.actEnv > .5);
    // Breathing and purring trail a long stroke. The eyes can already
    // reopen to find the mouse or the next key during that release.
    const resting = !state.cross && (f.pet || state.asleep || (state.rubCursor && state.purr > .5) || f.yawnOpen > .45
      || washing);
    const startled=full && state.act?.kind==='oops' ? .78*f.actEnv : 0;
    const attention = Math.max(f.curious, .71 * f.hunt, startled, cupMode === 'caught' || cupMode === 'innocent' ? .8 : 0, state.nag && state.lying ? .85 : 0);
    const dilation = Math.min(2.6, mix(1 + .26 * state.excite, TUNING.pupilSize * .01, attention) * (1 - .50 * f.cross));
    const eyeSize = cat.proportions.eyes;
    const calmAperture = f.night ? .72 : (f.sulking ? .61 : 1);
    // The sleeping flag is a request. Keep looking at the desk while the
    // forefeet find support, then let the lids get heavy with the neck.
    const landing=state.lying?.landed;
    const sleepy=full && state.asleep && !f.shot
      ? .24+.76*(landing==null ? 0 : smooth(.08,.98,f.t-landing)) : 1;
    for (const eye of cat.eyes) {
      const smile = !resting && (!!state.play || (f.stopping && eye.s > 0));
      const closed = f.shot ? photoClosed.has(f.shot.pose) : resting || smile;
      const lidSpeed = closed ? (state.asleep && !f.shot ? 5.5 : 20) : 12;
      const closeTo = closed ? sleepy*(1-.51*state.petWarning*(eye.s*state.rubSide>0?1:.68)) : 0;
      eye.closure = mix(eye.closure || 0, closeTo, approach(lidSpeed, f.dt));
      if (state.cross && !f.shot) eye.closure = Math.min(eye.closure,.34);
      const line = eye.closure > .85;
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
    cat.blushMat.opacity = state.cross ? 0 : Math.max(.85 * state.rub, cat.coat.cheek, state.play ? .80 : 0) * (1 - f.cross);
  }

  function tail(f) {
    state.tailPhase += f.dt * (1 + 1.4 * state.excite + 2.5 * state.annoy + 3 * Math.max(f.hunt, f.curious));
    output.landed = false;
    let lift = 0;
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
    }
    state.thumpLift = lift;
    if (tailTap.key) {
      keyboard.keyTop(tailTap.key, tailTap.tip);
      tailTap.tip.x += .12;
      tailTap.tip.y += .075 + tailTap.hover;
      tailTap.tip.z -= .02;
    }
    output.reach = smooth(0,1,tailTap.reach);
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
