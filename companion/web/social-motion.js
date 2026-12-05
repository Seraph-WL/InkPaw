'use strict';
K.createSocialMotion = function (state, springs, options, callbacks) {
  const {heart,say,startScene} = callbacks;
  const {clamp,smooth,sound,cat,life} = K;
  function yawn(t,dt,idle,pose) {
    const sulking = t < state.sulkUntil;
    if (sulking && state.petting) {
      state.sulkPet += dt;
      if (state.sulkPet > 3) {
        state.sulkUntil = 0;
        say('再陪我坐一会儿吧。',2.4);
        heart(t);
      }
    }
    if (state.yawnAt && t > state.yawnAt) {
      Object.assign(state,{yawnAt:0,yawn:{t0:t,dur:2.4},stretchUntil:t+7});
    }
    let mouth = 0;
    if (state.yawn) {
      const phase = (t-state.yawn.t0)/state.yawn.dur;
      if (phase >= 1) state.yawn = null;
      else mouth = smooth(0,.25,phase)*(1-smooth(.75,1,phase))*(1+.04*Math.sin(22*t)*Math.sin(Math.PI*phase)**4);
      state.busyUntil = Math.max(state.busyUntil,t+.5);
    }
    if (state.turnAt != null) {
      const phase = t-state.turnAt;
      mouth = Math.max(mouth,smooth(5.65,6.19,phase)*(1-smooth(6.58,7.11,phase)));
    }
    if (pose) mouth = Number(pose === 'yawn');
    cat.setYawn(mouth);
    if (idle > 5.5 && t < state.stretchUntil && !state.yawn && !state.scene && !state.asleep && !state.lying && !state.nag) {
      state.stretchUntil = 0;
      startScene('stretch',t);
    }
    return mouth;
  }
  function affection(t,dt,pet,level,head,sulking) {
    const pointer = state.cursor;
    state.rubCursor = !!(pointer && !pet && level >= 3 && !state.scene && !state.asleep && !state.cross && !sulking &&
      t-state.cursorSeen > 1.2 && Math.hypot(pointer.x-head.x,pointer.y-head.y) < 85);
    const cuddled = pet && state.petStart >= 0 && t-state.petStart > TUNING.purrAfter && !state.cross && !sulking;
    state.purr = clamp(springs.purr.step(Number(cuddled || state.rubCursor),dt),0,1);
    state.breath += dt*(.45-.07*state.purr);
    sound.enabled = options.sound;
    sound.volume = TUNING.purrVolume*.01;
    sound.purr(state.purr,state.breath);
    if (state.purr > .7 && state.nextHeart < t) { state.nextHeart = t+1.4; heart(t,.16); }
    if (state.purr > .02) state.busyUntil = Math.max(state.busyUntil,t+.5);
    if (!state.blinkAskAt || state.blinkAskAt >= t) return;
    state.blinkAskAt = 0;
    const accepted = !sulking && Math.random() < clamp(TUNING.blinkBack*.01+.08*(level-1),0,.98);
    state.act = accepted ? {t0:t,kind:'slowBlink',dur:1.8,side:1} :
      {t0:t,kind:'look',dur:2.2,side:Math.random()<.5 ? -1 : 1};
    if (accepted) { heart(t); life.addBond(2); life.add('blinks'); }
  }
  return {yawn,affection};
};
