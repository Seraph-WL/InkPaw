// Physical switch edges are routed to a paw, the tail or a hint outside the selected layout.
'use strict';
K.createKeyPerformance = function (ctx) {
  const {state, options, springs, paws, held, modifiers, commandKeys, tail, clock,
    noteInput, wake, popup, effect, fxSprite, removeSprite, endScene, endPlay, stopping,
    sleepPose, mousing, onBeat} = ctx;
  const {keyboard, V, clamp, smooth, mix, approach, cat} = K;
  const contact = V(), head = V();
  const releaseTimers = new Map();

  function strike(key, side, t) {
    const arm = paws[side];
    const distance = keyboard.keyTop(key, contact).distanceTo(arm.pos);
    Object.assign(arm, {key, t0:t, dur:clamp(.09 * distance, .05, .1), down:true, lift:.8 + .45 * Math.random()});
    arm.from.copy(arm.pos);
    key.down = true;
    state.lastPaw = side;
    state.lastKey = t;
    springs.pitch.kick(.65 + .45 * Math.random());
    springs.squash.kick(.35);
    return arm;
  }

  function tailPat(key, t, down) {
    Object.assign(tail, {key, down, t0:t, landAt:-Infinity, from:tail.reach, dur:mix(.18,.07,tail.reach)});
  }
  function updateTailTap(t, dt) {
    if (state.asleep && tail.key) {
      tail.key.down = false;
      tail.key = null;
      tail.down = false;
    }
    if (!tail.key) {
      tail.reach *= Math.exp(-10 * dt);
      if (tail.reach < .0005) tail.reach = 0;
      return;
    }
    const phase = clamp((t - tail.t0) / tail.dur, 0, 1);
    tail.reach = mix(tail.from, 1, smooth(0, 1, phase));
    if (phase === 1 && tail.landAt < tail.t0) {
      tail.landAt = t;
      if (!options.privacy) popup(tail.key,t,1);
      springs.pitch.kick(.4);
      springs.squash.kick(.15);
    }
    const touching = phase === 1;
    const pressed = touching && (tail.down || t - tail.landAt < .09);
    tail.key.down = pressed;
    const height = pressed ? 0 : .12 + .1 * (1-tail.from) * Math.sin(phase * Math.PI);
    tail.hover = mix(tail.hover, height, approach(pressed ? 70 : touching ? 18 : 60, dt));
    if (touching && !pressed && t - tail.landAt > .16) tail.key = null;
    else state.busyUntil = Math.max(state.busyUntil, t + 1);
  }

  function shortcut(key, paw, t) {
    switch (key.code) {
      case 'Enter':
        paw.lift = 2.2;
        springs.desk.kick(.12);
        springs.squash.kick(.5);
        keyboard.keyTop(key, contact).y += .12;
        effect('bang', contact, .2, .22, V(0,.2,0), 42);
        break;
      case 'Backspace':
        state.backs = state.backs.filter(beat => t - beat <= 1.6);
        state.backs.push(t);
        if (state.backs.length < 5 || t - state.lastOops <= 3) return;
        state.backs.length = 0;
        state.lastOops = t;
        state.act = {kind:'oops', t0:t, dur:1.4, side:Math.random()>.5 ? 1 : -1};
        effect('sweat', cat.head.getWorldPosition(head).add(V(.5,.35,.1)), 1.2, .2, V(0,-.12,0), 44);
        break;
      case 'KeyS':
        if (!commandKeys.size) return;
        state.act = {kind:'nod', t0:t+.05, dur:.7, side:1};
        effect('check', cat.head.getWorldPosition(head).add(V(-.55,.4,.1)), .9, .2, V(0,.2,0), 44);
        break;
      case 'KeyC': {
        if (!commandKeys.size) return;
        if (state.clip) removeSprite(state.clip.sprite);
        const card = fxSprite('card', 44);
        keyboard.keyTop(key, card.position);
        K.scene.add(card);
        state.clip = {sprite:card, t0:t, from:card.position.clone(), pasteAt:-1};
        break;
      }
      case 'KeyV':
        if (commandKeys.size && state.clip && state.clip.pasteAt < 0) {
          Object.assign(state.clip, {pasteAt:t, from:state.clip.sprite.position.clone(), to:keyboard.keyTop(key,V())});
        }
        break;
    }
  }
  function release(key, t) {
    if (key === tail.key) { tail.down = false; return; }
    key.down = false;
    for (const side of ['L','R']) {
      held[side].delete(key);
      if (paws[side].key !== key) continue;
      let last;
      for (const stillHeld of held[side]) last = stillHeld;
      if (last) strike(last, side, t);
      else paws[side].down = false;
    }
  }
  function occupiedBoard(key,t) {
    key.down = true;
    state.lastKey = t;
    if (!options.privacy) popup(key,t,1);
    if (state.lieAt !== 'board' || !state.lying || springs.lie.x <= .6) return;
    if (!stopping(t)) {
      state.stop = {t0:t,last:t};
      effect('marks',sleepPose().head.clone().add(V(-.92,.7,.26)),.7,.26,V(-.05,.12,0),44);
      springs.squash.kick(.2);
    } else state.stop.last = t;
    endPlay();
  }
  function key(code,down,capturedMs) {
    const t = clock(), lag = Number.isFinite(capturedMs) ? (Date.now() - capturedMs) / 1000 : 0;
    const timely = lag >= -.05 && lag <= .25;
    const modifier = /^(Control|Meta|Alt|Shift)(Left|Right)$/.exec(code);
    if (modifier) {
      const method = down ? 'add' : 'delete';
      modifiers[method](code);
      if (modifier[1] === 'Meta' || modifier[1] === 'Control') commandKeys[method](code);
    }
    if (down) {
      state.lastUserKey = t;
      if (options.role !== 'mouse') K.deskOrnament.key();
      noteInput('key');
    }
    if (options.role === 'mouse' || options.deskKit?.controller === 'gamepad') {
      if (down) wake(t,timely);
      return;
    }
    const cap = keyboard.resolve(code);
    if (!cap) {
      const external = down && keyboard.outsideKey(code);
      if (external) {
        wake(t,timely);
        state.lastKey = t;
        if (!options.privacy) popup(external,t,1);
      }
      return;
    }
    if (code === 'CapsLock') {
      clearTimeout(releaseTimers.get(code));
      releaseTimers.delete(code);
      if (down) releaseTimers.set(code,setTimeout(() => key(code,false),120));
    }
    if (!down) { release(cap,t); return; }
    if (state.scene?.kind === 'push') endScene(t,true);
    wake(t,timely);
    state.keysQuietSince = t;
    if (cap.code === 'Space' ? tail.down : cap.down) return;
    if (timely && !modifiers.size) onBeat(t-Math.max(0,lag),t);
    if (options.persist && options.keySound && options.keySound !== 'off') K.sound.keystroke(options.keySound, options.keyVolume ?? .35);
    state.strokes.push(t);
    if (state.nag) { occupiedBoard(cap,t); return; }
    if (cap.code === 'Space') { tailPat(cap,t,true); return; }
    const side = keyboard.leftHand(code) || (mousing(t) && cap.x > -.48) ? 'R' : 'L';
    held[side].add(cap);
    const arm = strike(cap, side, t);
    if (!options.privacy) popup(cap,t,arm.side,/^F\d+$/.test(code) ? code : cap.label);
    shortcut(cap,arm,t);
  }
  return {key,strike,tailPat,updateTailTap};
};
