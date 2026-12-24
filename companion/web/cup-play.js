'use strict';

K.createCupPlay = function createCupPlay({state, options, paw, rest, splash, cancel}) {
  const {cup, V, life} = K;
  const hand = V(), home = V();
  const tabletopEdge = -1.5;
  const between = (low, high) => low + (high - low) * Math.random();
  const unit = value => Math.min(1, Math.max(0, value));
  const ease = value => { const x = unit(value); return x * x * (3 - 2 * x); };

  function score(scene, time, phrases) {
    let end = 0;
    scene.cupScore = phrases.map(([kind, duration, distance = 0]) => {
      end += duration;
      return {kind, end, duration, distance};
    });
    scene.t0 = time;
    scene.dur = end;
  }

  function begin(scene, time) {
    scene.raised = false;
    const touches = [
      ['notice', between(.65, 1.1)], ['check', .58], ['reach', .64],
      ['hover', between(.26, .46)], ['tap', .54, .032]
    ];
    const count = Math.random() < .45 ? 2 : 1;
    for (let n = 0; n < count; n++) {
      touches.push([n === 0 ? 'check' : 'hover', between(.3, .58)], ['tap', .48, .052 + .022 * n]);
    }
    touches.push(['hover', .45], ['check', .48], ['shove', .78], ['watch', 1.08], ['innocent', 1.16]);
    score(scene, time, touches);
  }

  function beatOf(scene, time) {
    const age = Math.max(0, time - scene.t0);
    const list = scene.cupScore;
    const b = list.find(phrase => phrase.end > age) || list[list.length - 1];
    return {b, u:unit(1 - (b.end - age) / b.duration), age};
  }

  function catchPush(time) {
    const scene = state.scene;
    if (scene?.kind !== 'push') return false;
    if (scene.caught) return true;
    if (!scene.raised || !['tap', 'hover', 'check', 'reach'].includes(beatOf(scene, time).b.kind)) return false;
    scene.caught = true;
    scene.cupFreeze = paw.pos.clone();
    const startled = [['caught', between(.65, .98)]];
    if (Math.random() < .5) startled.push(['retreat', 1.05]);
    else startled.push(['shove', .74], ['watch', 1.08], ['innocent', 1.16]);
    score(scene, time, startled);
    return true;
  }

  function end(scene, time, interrupted) {
    const lost = !!(state.cupFall || state.cupBackAt);
    state.nextPush = time + (lost ? 600 : 120);
    if (interrupted) return;
    if (lost) {
      const groom = Math.random() < .4;
      state.act = {kind:groom ? 'groom' : 'slowBlink', t0:time, dur:groom ? 2.6 : 1.8, side:1};
    } else if (scene.caught) {
      state.act = {kind:'look', t0:time, dur:1.9, side:-1};
    }
  }

  function contactOffset() {
    if (K.cat.art.mesh?.name !== 'InkPawFullFigure') return .085 + .72 * cup.radius;
    // The toe marker sits inside the broad pad. Use the outer fur at
    // rim height, including the slight tilt as the cup slides away.
    const angle = cup.group.rotation.z;
    return .139 + cup.radius * Math.cos(angle) - .86 * cup.group.userData.top * Math.sin(angle);
  }

  function pushPaw(scene, time) {
    const {b, u} = beatOf(scene, time);
    const center = cup.group.position;
    const pad = contactOffset();
    const rimY = center.y + .52 * cup.group.userData.top;
    const rimZ = center.z + .7 * cup.radius + .055;
    const lifted = () => hand.set(center.x + pad + .09, rimY + .21, rimZ + .04);
    const arc = (start, end, phase, lift) => {
      const blend = ease(phase);
      hand.lerpVectors(start, end, blend);
      hand.y += lift * Math.sin(Math.PI * blend);
      return hand;
    };
    switch (b.kind) {
      case 'reach': {
        b.from ??= paw.pos.clone();
        scene.raised = true;
        // Tuck the wrist before stretching out to inspect the rim.
        return [arc(b.from, lifted(), u, .17), 7];
      }
      case 'hover':
      case 'check': {
        if (!scene.raised) return null;
        // A glance away draws the wrist in. When watching the rim again,
        // trace a smaller arc towards it without nudging the cup early.
        const check=b.kind==='check', arc=Math.sin(Math.PI*u)**2;
        lifted().x += (check?.093:-.031)*arc;
        hand.y += (check?.054:-.046)*arc;
        hand.z += (check?.086:-.025)*arc;
        return [hand, 5.8];
      }
      case 'tap': {
        b.startX ??= center.x;
        const depth = Math.min(b.distance, Math.max(0, b.startX - tabletopEdge - .1));
        // Lower, feel the resistance, then flick the paw up and away.
        const touch = ease(u / .24) * (1 - ease((u - .60) / .35));
        const travel = ease((u - .21) / .32);
        const contact = home.set(b.startX + pad - travel * depth, rimY, rimZ);
        lifted().lerp(contact, touch);
        if (u > .60) hand.y += .043 * Math.sin(Math.PI * touch);
        return [hand, 10.8];
      }
      case 'shove':
        b.startX ??= center.x;
        b.from ??= paw.pos.clone();
        if (u < .19) {
          lifted().x += .065;
          hand.y += .065;
          return [hand.lerp(b.from,1-ease(u/.19)), 8];
        }
        home.set(b.startX + pad + (tabletopEdge - .09 - b.startX) * ease((u - .33) / .53), rimY, rimZ);
        lifted().x += .065;
        hand.y += .065;
        return [hand.lerp(home,ease((u-.19)/.17)), 12.8];
      case 'caught': return [hand.copy(scene.cupFreeze), 15];
      case 'retreat':
      case 'watch':
        b.from ??= paw.pos.clone();
        // Keep the paw out for a beat after losing the cup. The return
        // clears the keyboard lip before the pad takes weight again.
        return [arc(b.from, rest(home), (u-.13)/.74, .22), 6.5];
      default: return null;
    }
  }

  let cupFade = 1;
  function updateCup(time, step, waterBowl) {
    // A seated companion has the actual cup. Her hands own its motion
    // until it is planted again, including an interrupted return.
    if(cup.carried)return;
    // Clear the mug during the approach. Fade it back even if a key
    // interrupts the sip, respecting hidden, spilled and respawning cups.
    cupFade = unit(cupFade + (waterBowl ? -1 : 1)*step/.28);
    const scene = state.scene, obj = cup.group, p = obj.position;
    if (!options.cup && !scene?.showCup) {
      if (scene?.kind === 'push') cancel(time);
      cup.setOpacity(0);
      return;
    }
    if (state.cupBackAt) {
      if (time < state.cupBackAt || scene) { cup.setOpacity(0); return; }
      state.cupBackAt = 0;
      state.cupIn = time;
      obj.rotation.set(0, 0, 0);
      p.copy(cup.home);
    }
    const falling = state.cupFall;
    if (falling) {
      const age = Math.max(0, time - falling.t0);
      p.set(falling.from.x + falling.vx * age, falling.from.y - 5.1 * age ** 2, falling.from.z);
      obj.rotation.z = falling.tilt + age * 3.8;
      cup.setOpacity(1 - ease((age - .28) / .34));
      cup.update(time, 0);
      state.busyUntil = Math.max(state.busyUntil, time + .45);
      if (age >= .64 && !falling.landed) {
        falling.landed = true;
        splash(V(p.x, falling.from.y - 1.28, p.z));
      }
      if (age >= .72) {
        state.cupFall = null;
        state.cupBackAt = time + 90;
        obj.rotation.set(0, 0, 0);
        cup.setOpacity(0);
      }
      return;
    }
    const dt = Math.max(0, Math.min(step, .1));
    let speed = state.cupV || 0;
    const stroke = scene?.kind === 'push' ? beatOf(scene, time).b.kind : '';
    const fingertip = paw.pos;
    const rim = contactOffset();
    const touch = (stroke === 'tap' || stroke === 'shove') && dt > 0 &&
      Math.abs(fingertip.y - p.y - .52 * obj.userData.top) < .065 &&
      Math.abs(fingertip.z - p.z - .7 * cup.radius - .055) < .2;
    const compression = p.x + rim - fingertip.x;
    if (touch && compression > 0 && compression < .42) {
      p.x -= compression;
      speed = -Math.min(.64, compression / dt);
    } else {
      const damp = Math.exp(-21 * dt);
      p.x += speed * (1 - damp) / 21;
      speed *= damp;
    }
    state.cupV = Math.abs(speed) < .0005 ? 0 : speed;
    const lean = Math.min(.17, -speed * .18);
    obj.rotation.z += (lean - obj.rotation.z) * (1 - Math.exp(-13 * dt));
    if (p.x <= tabletopEdge) {
      state.cupFall = {t0:time, from:p.clone(), vx:Math.min(-.36,speed), tilt:obj.rotation.z};
      state.cupV = 0;
      life.add('pushes');
      if (scene?.kind === 'push') score(scene, time, [['watch', 1.08], ['innocent', 1.16]]);
    }
    cup.setOpacity(ease(cupFade)*(state.cupIn ? ease((time - state.cupIn) / .85) : 1));
    cup.update(time, 1 - unit(Math.abs(speed) * 3.8));
  }

  return {begin, end, beatOf, catchPush, pushPaw, updateCup};
};
