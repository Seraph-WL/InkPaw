// Each desktop or preview owns its own agenda, including unplayed partner replies.
'use strict';
K.createIdleEncounters = function ({state, options, springs, paws, held, tail, clock,
  startScene, hasFloorPose, floorTime, mousing, strike, tailPat, popup, say, post}) {
  const {keyboard} = K;
  const floorVisits = ['drink', 'resting', 'stretch'];
  // Relative frequencies are independent of how long a chosen gesture occupies the pet.
  const fidgets = [
    ['tilt', 1.8, 2], ['look', 2.2, 1], ['ear', .4, 1],
    ['groom', 2.6, 1], ['slowBlink', 1.4, 1], ['tail', 1, 1]
  ];
  let floorIndex = 0, floorReady = 0, reply = null, keyContact = null;

  function blink(t, announce) {
    state.act = {kind:'slowBlink', t0:t, side:1, dur:1.6};
    if (announce) post({friend:'blink'});
  }
  function reachAcross(t, head) {
    if (!state.friend) return;
    const side = Math.sign(state.friend.x - head.x);
    startScene('swat', t, {paw:side < 0 ? 'L' : 'R'});
  }
  function receive(kind) {
    if (state.asleep || (kind !== 'swat' && kind !== 'blink')) return;
    const t = clock();
    state.busyUntil = Math.max(state.busyUntil, t + 2);
    if (kind === 'blink') {
      if (Math.random() < .7) reply = {kind, at:t + .6};
      return;
    }
    springs.flinch.kick(6);
    springs.squash.kick(.4);
    if (state.friend && !state.scene && Math.random() < .5) reply = {kind, at:t + .7};
  }

  function releaseContact() {
    if (!keyContact) return;
    const {key, limb, at} = keyContact;
    keyContact = null;
    if (held.L.has(key) || held.R.has(key)) return;
    key.down = false;
    if (limb.key === key && limb.t0 === at) limb.down = false;
  }
  function tapKeyboard(t) {
    if (Math.random() < .4) {
      if (!tail.key) tailPat(keyboard.resolve('Space'), t, false);
      return;
    }
    const key = keyboard.randomLetter();
    if (!key || key.down) return;
    const side = mousing(t) || keyboard.leftHand(key.code) ? 'R' : 'L';
    if (held[side].size) return;
    const limb = strike(key, side, t);
    keyContact = {key, limb, at:t};
    if (!options.privacy) popup(key, t, limb.side);
  }
  function runCues(t, head) {
    if (keyContact && t >= keyContact.at + .13) releaseContact();
    if (reply && t >= reply.at) {
      const kind = reply.kind;
      reply = null;
      if (!state.asleep && !state.scene && state.pomo?.phase !== 'focus') {
        if (kind === 'blink') blink(t, false);
        else reachAcross(t, head);
      }
    }
    const scene = state.scene;
    if (!scene) return;
    const elapsed = t - scene.t0;
    if (scene.kind === 'swat' && !scene.delivered && elapsed >= .25) {
      scene.delivered = true;
      if (state.friend) post({friend:'swat'});
    }
    if (scene.kind !== 'nudge') return;
    if (!scene.pressed && elapsed >= .2) {
      scene.pressed = true;
      tapKeyboard(t);
    }
    if (!scene.said && elapsed >= .8) {
      scene.said = true;
      say('喵?', 1.8);
    }
  }

  function propReservation(t, idle, usingPad) {
    if (usingPad || K.deskPreview || state.mouseDown || paws.L.down || paws.R.down) return null;
    const remaining = options.sleepAfter - idle;
    const firstCup = Math.max(8, Math.min(18, options.sleepAfter - 14));
    const wait = Math.max(0, state.nextPush - t, firstCup - idle);
    const hasCup = options.cup && options.role !== 'keys' && !state.cupFall && !state.cupBackAt;
    const reserved = hasCup && remaining > wait + 12;
    if (reserved && wait === 0) return 'push';
    if (reserved && wait <= floorTime.sidelying) return null;
    if (t >= floorReady && idle >= 12 && remaining > 10 && hasFloorPose()) return 'floor';
    return null;
  }
  function fidget(t, idle) {
    const canYawn = idle > 40;
    let ticket = Math.random() * (7 + Number(canYawn));
    for (const [kind, duration, weight] of fidgets) {
      ticket -= weight;
      if (ticket >= 0) continue;
      state.act = {kind, t0:t, dur:duration, side:Math.random() < .5 ? -1 : 1};
      return;
    }
    state.yawnAt = t;
  }

  function step(t, {hs, pet, curiousNow, quiet, sulking, usingPad}) {
    const peer = state.friend;
    const near = !!peer && Math.abs(peer.x-hs.x) < 520 && Math.abs(peer.y-hs.y) < 300;
    runCues(t, hs);
    if (state.act && t >= state.act.t0 + state.act.dur) state.act = null;
    if (state.scene || quiet || state.nag || state.asleep || state.turnAt != null) return near;

    const attentionGap = TUNING.needyAfter * 60;
    if (attentionGap > 0 && t >= state.nextNudge && options.role !== 'mouse' &&
        t - state.lastMouse < 5 && t - state.keysQuietSince > attentionGap) {
      state.keysQuietSince = t;
      state.nextNudge = t + attentionGap;
      startScene('nudge', t);
      return near;
    }

    const idle = t - state.lastInput;
    if (idle <= 2.5 || pet || curiousNow || state.cross || sulking) return near;
    const reservation = propReservation(t, idle, usingPad);
    if (reservation !== 'push' && (state.act || t <= state.nextAct)) return near;
    state.nextAct = t + 4 + Math.random()*5;
    switch (reservation) {
      case 'push':
        startScene('push', t);
        break;
      case 'floor':
        startScene(floorVisits[floorIndex], t);
        floorIndex = (floorIndex + 1) % floorVisits.length;
        floorReady = t + 42;
        break;
      default:
        if (near && Math.random() < .23) {
          if (Math.random() < .6) reachAcross(t, hs);
          else blink(t, true);
        } else fidget(t, idle);
    }
    state.busyUntil = Math.max(state.busyUntil, t + (state.act?.dur ?? 1) + .8);
    return near;
  }
  function reset() {
    releaseContact();
    floorIndex = 0;
    floorReady = 0;
    reply = null;
  }
  return {step, receive, reset, cancelNudge:releaseContact};
};
