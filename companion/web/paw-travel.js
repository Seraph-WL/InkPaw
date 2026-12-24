'use strict';

// The painted silhouette, the fallback skeleton and every keyboard layout use
// the same world-space end point. Resolve that target before updating the arm.
K.createPawTravel = function createPawTravel({state, options, springs, restMotion, stopping, mousing, usingController, lick, cupPose}) {
  const {V, smooth, cat, keyboard, mouseProp} = K;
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
    if (cat.art.seatedPad(paw.side < 0 ? 'L' : 'R', out)) return out;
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
    if (episode?.kind === 'swat' && name === episode.paw) {
      // Curl in before the swipe. The tip passes its neighbour on the
      // delivery beat (.25 s), then circles down to the same support.
      const coil = smooth(.01, .12, u) * (1 - smooth(.12, .21, u));
      const catSwipe = cat.species === 'cat';
      const bat = (catSwipe ? smooth(.075, .24, u) : smooth(.10, .23, u)) * (1 - smooth(.31, .74, u));
      // Continue down and forward past the contact, then lift the
      // carpus on the way home instead of rewinding the same path.
      const sweep = smooth(.17, .33, u) * (1 - smooth(.33, .62, u));
      restPaw(paw, target);
      target.x += paw.side * ((catSwipe ? .78 : .82) * bat - .045 * coil);
      target.y += .16 * coil + (catSwipe ? .49 : .27) * bat + .11 * Math.sin(Math.PI * bat) - .068 * sweep;
      target.z += .085 * coil + (catSwipe ? .325 : .21) * bat + .13 * sweep;
      return 12;
    }

    const floor = grounded(paw, t, side);
    if (floor) return floor;
    if (name === 'L') {
      // Once the stroke ends, a new click owns this paw even while the
      // cheek and eyes ease out of the nuzzle. mousing excludes active petting.
      if (mousing(t)) return 0;
      if (!episode && state.rub > .02 && !state.asleep && t - state.lastKey > .35) {
        restPaw(paw, target);
        target.x -= .06 * state.rub;
        target.y += (.14 + .025 * Math.sin((t - state.lastPetDown) * 6)) * state.rub;
        target.z -= .035 * state.rub;
        return 4.2;
      }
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
    } else {
      target.y -= .05 * glide((age - paw.dur) / .035);
      paw.pos.copy(target);
    }
    paw.spring.x.copy(paw.pos);
    if (dt > 0) paw.spring.v.subVectors(paw.pos, paw.last).multiplyScalar(.5 / dt);
    paw.last.copy(paw.pos);
  }

  function updatePaw(name, paw, t, dt) {
    paw.onMouse = false;
    paw.onPad = false;
    let age = t - paw.t0;
    if (paw.key && paw.down) {
      // At desktop refresh rates a whole short strike can fit between
      // renders. Preserve the lift on the first frame and land on the next.
      if (cat.art.fullFigure && paw.stroke && !paw.shownStrike) {
        paw.shownStrike = true;
        if (!paw.nudge && !paw.stroke.demonstration && ((dt > .023 && paw.dur < .04) || age >= paw.dur)) {
          age = .61 * paw.dur;
          paw.t0 = t - age;
        }
      }
      followKey(paw, age, dt);
      return;
    }
    const side = paw.side > 0 ? 1 : 0;
    paw.hang = 0;
    paw.elbowWant = null;
    paw.aimWant = state.lying && restPose.aimed ? restPose.aims[side] : null;
    let frequency;
    if (usingController(t) && state.boardSlam==null && state.scene?.kind !== 'push' && options.role !== 'mouse' && !state.nag && !state.asleep) {
      K.gamepad.grip(paw.side, target, t);
      paw.onPad = true;
      frequency = 6;
    } else {
      frequency = gesture(name, paw, t, side);
    }
    if (!frequency) {
      if (name === 'L' && mousing(t)) {
        mouseProp.top(target);
        paw.onMouse = true;
        frequency = state.mouseDown || t - state.lastMouse < .05 ? 9 : 6;
      } else {
        restPaw(paw, target);
        frequency = 2.4;
        if (paw.key) {
          const u = unit((t - paw.releasedAt) / .38);
          target.lerpVectors(paw.from,target,glide(u));
          target.y += .065 * Math.sin(Math.PI * u);
          frequency = 6;
        }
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
