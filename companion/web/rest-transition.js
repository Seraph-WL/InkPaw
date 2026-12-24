// Coordinate lowering, settling and rising with the active renderer.
'use strict';
K.createRestTransition = function (state, springs, floorDurations) {
  const {cat, clamp, smooth} = K;
  function destination() {
    if (state.nag) return cat.art.fullFigure ? 'desk' : 'board';
    if (state.asleep && (state.sleepPose === 'board' || state.sprawling)) return 'board';
    if (cat.art.hasFloorPose && (state.asleep || state.scene?.floor)) return 'desk';
    return null;
  }
  return function advance(t,dt) {
    let target = destination();
    const {lie,melt,doze,squash} = springs;
    if (target && target !== state.lieAt && lie.x > .05) target = null;
    if (target) {
      state.lieAt = target;
      if (!state.lying || state.lying.up) state.lying = {at:target,t0:t,calm:state.asleep};
    }
    const pose = state.lying;
    let horizontal = false, relaxed = false;
    if (pose) {
      const floorPose = cat.art.hasFloorPose;
      const rig=cat.art.fullFigure;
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
        const board=target==='board';
        if(rig){
          // Leave a beat for the eyes and ears. Ramp the equilibrium so the
          // hips can travel without kicking the spring on the very first step.
          const notice=board?.43:pose.calm?.24:.31;
          horizontal=smooth(notice,notice+(board?.88:.78),t-pose.t0);
          lie.hz=1.26;
        }else{
          horizontal=t-pose.t0 >= (board?.6:.15);
          lie.hz=floorPose?.85:1.4;
        }
        if (pose.landed == null && lie.x > .9) {
          pose.landed = t;
          squash.kick(.25);
        }
        const onSurface = pose.landed != null ? t-pose.landed : -1;
        relaxed = onSurface >= 0 && (pose.calm || onSurface > 2.2);
        if (onSurface < (rig ? .48 : 1)) state.sleep = Math.min(.3,state.sleep);
      } else {
        pose.up = true;
        // A desk input rolls the shoulders back underneath the head while
        // the chest rises. Waiting for both springs in series loses taps.
        lie.hz = pose.resume ? (rig ? 1.19 : 1.34) : floorPose ? .82 : 1.1;
        horizontal = !pose.resume && (melt.x > .3 || cat.art.rolling > .015);
        if(rig && pose.resume && pose.calm && pose.landed!=null){
          // Unload the cheek before the elbows extend. Ease out of the
          // current pose, also when a key interrupts an unfinished descent.
          pose.wakeAt??=t;
          pose.wakeFrom??=lie.x;
          const elapsed=t-pose.wakeAt;
          // The forelegs take the weight gradually while the cheek lifts.
          // Settle faster over the hind feet to keep the first key on time.
          if(cat.species==='cat')lie.hz=1.08+.28*smooth(.12,.30,elapsed);
          horizontal=pose.wakeFrom*(1-smooth(0,.057,elapsed));
        }
        if(rig && !pose.resume && !horizontal){
          pose.riseAt??=t;
          pose.riseFrom??=lie.x;
          horizontal=pose.riseFrom*(1-smooth(0,.72,t-pose.riseAt));
          lie.hz=1.28;
        }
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
    if (state.lying && !(state.asleep && t-state.lying.landed >= 5)) state.busyUntil = Math.max(state.busyUntil,t+.5);
    return clamp(lying,0,1.12);
  };
};
