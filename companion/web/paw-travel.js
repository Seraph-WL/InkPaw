'use strict';

// The painted silhouette, the fallback skeleton and every keyboard layout use
// the same world-space end point. Resolve that target before updating the arm.
K.createPawTravel = function createPawTravel({state, options, springs, restMotion, stopping, mousing, usingController, lick, cupPose}) {
  const {V, cat, keyboard, mouseProp} = K;
  const target = V(), local = V();
  const restPose = restMotion.pose;
  const stopElbow = V(-.62, .32, .86);
  const stopFacing = {toes:V(.1, 1, .15), top:V(0, -.3, -1)};
  const washFacing = {toes:V(-.35, 1, -.2), top:V(.3, 0, 1)};
  const unit = x => Math.min(1, Math.max(0, x));
  const glide = x => { const u = unit(x); return u * u * (3 - 2 * u); };
  const follow = (rate, dt) => -Math.expm1(-rate * Math.max(0, dt));

  function shoulder(paw) {
    const arm = cat.arms[paw.side > 0 ? 1 : 0];
    return cat.attach(arm.shoulderLocal, arm.shoulder);
  }

  function restPaw(paw, out) {
    const dog = cat.species === 'dog';
    const surface = keyboard.group.visible ? .27 : dog ? .12 : .08;
    return out.set(shoulder(paw).x + paw.side * (dog ? .052 : -.055), surface, dog ? .64 : .31);
  }

  function grounded(paw, t, side) {
    const lying = state.lying;
    if (springs.lie.x <= .45) {
      if (!lying || lying.up || lying.at !== 'board' || t - lying.t0 < (side ? .25 : .05)) return 0;
      if (!cat.art.restPaw(side, target)) restMotion.reachPaw(side, target);
      return 6;
    }
    if (side === 0 && stopping(t)) {
      target.copy(stopElbow);
      target.x += -.1 + .04 * Math.sin(t * 13);
      target.y += .49 + .02 * Math.sin(t * 26);
      target.z += .07;
      paw.aimWant = stopFacing;
      paw.elbowWant = stopElbow;
      return 7;
    }
    if (!cat.art.restPaw(side, target)) target.copy(restPose.paws[side]);
    paw.hang = restPose.hang[side];
    if (state.dream?.part === side) {
      const u = unit((t - state.dream.t0) / .9);
      const ripple = Math.sin(u * 26) * (1 - u);
      target.x += .05 * ripple;
      target.y += .03 * Math.max(0, ripple);
      target.z += .03 * Math.sin(u * 13) * (1 - u);
    }
    return paw.hang > .5 ? 3 : 4;
  }

  function gesture(name, paw, t, side) {
    const episode = state.scene;
    const u = episode ? unit((t - episode.t0) / episode.dur) : 0;
    if (episode?.kind === 'push' && name === 'L') {
      const hand = cupPose(episode, t);
      if (hand) { target.copy(hand[0]); return hand[1]; }
    }
    if (name === 'R' && K.shopItems?.swat) { target.copy(K.shopItems.swat); return 13; }
    if (episode?.kind === 'swat' && name === episode.paw && u < .6) {
      target.copy(shoulder(paw));
      target.x += paw.side * .85;
      target.y += -.38 + .15 * Math.sin(u * Math.PI / .6);
      target.z += .35;
      return 12;
    }

    const floor = grounded(paw, t, side);
    if (floor) return floor;
    if (!episode && t < state.friendTapUntil) {
      restPaw(paw, target);
      target.x -= paw.side * .09;
      target.y += .1 + .08 * Math.sin(19 * (t - state.friendTapUntil) + paw.side * Math.PI / 2);
      target.z += .16;
      return 6;
    }
    if (name === 'L') {
      if (!episode && state.rub > .02 && !state.asleep && t - state.lastKey > .35) {
        if (mousing(t)) mouseProp.top(target); else restPaw(paw, target);
        target.x -= .06 * state.rub;
        target.y += (.14 + .025 * Math.sin((t - state.lastPetDown) * 6)) * state.rub;
        target.z -= .035 * state.rub;
        return 4.2;
      }
      if (mousing(t)) return 0;
    } else if (state.act?.kind === 'groom') {
      const progress = (t - state.act.t0) / state.act.dur;
      if (progress > .08 && progress < .86) {
        const contact = lick(t);
        paw.aimWant = washFacing;
        if (!cat.art.groomContact(target, contact)) {
          cat.head.getWorldPosition(target);
          target.add(local.set(.12, -.35 + .025 * contact, .5));
        }
        return 4.5;
      }
    }
    if (episode?.kind === 'stretch') {
      const lift = glide(u / .3) * glide((1 - u) / .3);
      restPaw(paw, target).addScaledVector(local.set(.08 * paw.side, .06, .62), lift);
      return 2.4;
    }
    if (!episode && state.purr > .6 && t - state.lastKey > 1.2) {
      const lift = Math.max(0, Math.sin(state.breath * 4 * Math.PI) * (side ? -1 : 1));
      restPaw(paw, target).addScaledVector(local.set(0, .07, -.03), lift);
      return 5;
    }
    if (state.sleep > .5 && state.sleepPose === 'tuck') {
      cat.attach(local.set(paw.side * .13, .1, .56), target);
      return 2;
    }
    return 0;
  }

  function followKey(paw, age, dt) {
    keyboard.keyTop(paw.key, target);
    target.y += .12;
    if (age < paw.dur) {
      const u = unit(age / Math.max(.001, paw.dur));
      const span = paw.from.distanceTo(target);
      const height = Math.max(.04, Math.min(.20, .30 * span)) * (paw.lift || 1);
      paw.pos.lerpVectors(paw.from, target, glide(u));
      // A quick lift puts the apex before the midway point of the traverse.
      paw.pos.y += height * 6.75 * u * (1 - u) ** 2;
    } else if (paw.down) {
      target.y -= .05 * glide((age - paw.dur) / .035);
      paw.pos.copy(target);
    } else {
      paw.pos.lerp(target, follow(30, dt));
    }
    paw.spring.x.copy(paw.pos);
    if (dt > 0) paw.spring.v.subVectors(paw.pos, paw.last).multiplyScalar(.5 / dt);
    paw.last.copy(paw.pos);
  }

  function updatePaw(name, paw, t, dt) {
    paw.onMouse = false;
    const age = t - paw.t0;
    if (paw.key && (paw.down || age < paw.dur + .06)) {
      followKey(paw, age, dt);
      return;
    }
    const side = paw.side > 0 ? 1 : 0;
    paw.hang = 0;
    paw.elbowWant = null;
    paw.aimWant = state.lying && restPose.aimed ? restPose.aims[side] : null;
    let frequency;
    if (usingController(t) && state.scene?.kind !== 'push' && options.role !== 'mouse' && !state.nag && !state.asleep) {
      K.gamepad.grip(paw.side, target);
      frequency = 6;
    } else {
      frequency = gesture(name, paw, t, side);
    }
    if (!frequency) {
      if (name === 'L' && mousing(t)) {
        mouseProp.top(target);
        paw.onMouse = true;
        frequency = state.mouseDown || t - state.lastMouse < .05 ? 9 : 6;
      } else if (paw.key && age < .45) {
        keyboard.keyTop(paw.key, target).y += .13;
        frequency = 5;
      } else if (t - state.lastKey < 1.2) {
        cat.attach(local.set(paw.side * .36, .4, .49), target);
        frequency = 3.6;
      } else {
        restPaw(paw, target);
        frequency = 2.4;
      }
    }
    paw.spring.hz = frequency;
    paw.spring.damping = paw.onMouse ? .9 : .78;
    paw.pos.copy(paw.spring.step(target, dt));
    paw.last.copy(paw.pos);
    paw.limp += (paw.hang - paw.limp) * follow(3, dt);

    const influence = follow(7, dt), rotation = follow(9, dt);
    paw.elbow.k += (Number(!!paw.elbowWant) - paw.elbow.k) * influence;
    paw.aim.k += (Number(!!paw.aimWant) - paw.aim.k) * influence;
    if (paw.elbowWant) paw.elbow.at.lerp(paw.elbowWant, paw.elbow.k < .05 ? 1 : rotation);
    if (paw.aimWant) {
      paw.aim.top.lerp(paw.aimWant.top, rotation);
      paw.aim.toes.lerp(paw.aimWant.toes, rotation);
    }
  }

  return {restPaw, updatePaw};
};
