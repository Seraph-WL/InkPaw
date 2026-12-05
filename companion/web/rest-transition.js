// Route the illustrated pet through sitting, lowering, settled and rising poses.
// The idle clock does not run ahead of the matching artwork's first decoded frame.
'use strict';
K.createRestTransition = function (state, springs, floorDurations) {
  const {cat, clamp} = K;
  function destination() {
    if (state.nag || state.asleep && state.sleepPose === 'board') return 'board';
    if (K.hasRestDrawing(cat.art.id) && (state.asleep || state.scene?.floor)) return 'desk';
    return null;
  }
  return function advance(t,dt) {
    let target = destination();
    const {lie,melt,doze,tailLie,squash} = springs;
    if (target && target !== state.lieAt && lie.x > .05) target = null;
    if (target) {
      state.lieAt = target;
      if (!state.lying || state.lying.up) state.lying = {at:target,t0:t,calm:state.asleep};
    }
    const pose = state.lying;
    let horizontal = false, relaxed = false;
    if (pose) {
      const painted = K.hasRestDrawing(cat.art.id);
      lie.damping = .85;
      if (target) {
        if (cat.art.prepareRest()) pose.t0 = t;
        const routine = state.scene;
        if (routine?.floor && routine.readyAt == null && lie.x >= .964) {
          routine.readyAt = t;
          const finish = t+floorDurations[routine.kind];
          routine.dur = finish-routine.t0;
          state.busyUntil = Math.max(state.busyUntil,finish+1);
        }
        horizontal = t-pose.t0 >= (target === 'board' ? .6 : .15);
        lie.hz = painted ? .85 : 1.4;
        if (pose.landed == null && lie.x > .9) {
          pose.landed = t;
          squash.kick(.25);
        }
        const onSurface = pose.landed != null ? t-pose.landed : -1;
        relaxed = onSurface >= 0 && (pose.calm || onSurface > 2.2);
        if (onSurface < 1) state.sleep = Math.min(.3,state.sleep);
      } else {
        pose.up = true;
        lie.hz = painted ? .82 : 1.1;
        horizontal = melt.x > .3 || cat.art.rolling > .015;
        if (lie.x < .02) {
          state.lying = null;
          if (pose.at === 'board' && !state.asleep) state.stretchUntil = t+8;
        }
      }
    }
    const lying = lie.step(+horizontal,dt);
    melt.hz = +relaxed > melt.x ? .3 : 1.8;
    melt.step(+relaxed,dt);
    doze.step(+state.asleep,dt);
    tailLie.step(lying,dt);
    if (state.lying && !(state.asleep && t-state.lying.landed >= 5)) state.busyUntil = Math.max(state.busyUntil,t+.5);
    return clamp(lying,0,1.12);
  };
};
