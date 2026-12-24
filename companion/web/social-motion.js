'use strict';
K.createSocialMotion = function (state, springs, options, callbacks) {
  const {heart,say,startScene} = callbacks;
  const {clamp,smooth,mix,approach,sound,cat,life} = K;
  let rubPhase = 0, cheekPressure = 0;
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
      else if(cat.art.fullFigure){
        // Draw breath before the wide opening. The jaw closes first,
        // leaving the head and ears time to settle on the exhale.
        const inhale = smooth(.055,.355,phase);
        const relax = .08*smooth(.405,.55,phase) + .92*smooth(.53,cat.species==='cat' ? .722 : .88,phase);
        mouth = inhale*(1-relax);
      }else mouth = smooth(0,.25,phase)*(1-smooth(.75,1,phase))*(1+.04*Math.sin(22*t)*Math.sin(Math.PI*phase)**4);
      state.busyUntil = Math.max(state.busyUntil,t+.5);
    }
    if (state.turnAt != null) {
      const phase = t-state.turnAt;
      mouth = Math.max(mouth,smooth(5.65,6.19,phase)*(1-smooth(6.58,7.11,phase)));
    }
    if (pose) mouth = Number(pose === 'yawn');
    if (idle > 5.5 && t < state.stretchUntil && state.turnAt == null && !state.turnReturn &&
        !state.yawn && !state.scene && !state.asleep && !state.lying && !state.nag) {
      state.stretchUntil = 0;
      // A full stretch needs the descent, 3.2 s on the desk and a rise.
      // If sleep is closer, let the final yawn flow straight into the nap.
      if (!(options.sleepAfter > 0) || options.sleepAfter-idle > 6) startScene('stretch',t);
    }
    return mouth;
  }
  function affection(t,dt,pet,level,head,sulking,idle) {
    const pointer = state.cursor;
    state.rubCursor = !!(pointer && !state.petting && !pet && level >= 3 && !state.scene && !state.asleep && !state.cross && !sulking &&
      idle > 1.2 && t-state.cursorSeen > 1.2 && Math.hypot(pointer.x-head.x,pointer.y-head.y) < 85);
    const brushing = !state.cross && (pet || state.rubCursor);
    state.rub = mix(state.rub,Number(brushing),approach(brushing ? 8.3 : state.cross ? 20 : 5,dt));
    const offset = state.rubCursor ? (pointer.x-head.x)/55 : state.petX;
    // Even a hand centred on the crown receives one cheek. Follow a moving
    // hand through the centre without flipping sides between adjacent frames.
    const side = Math.abs(offset) > .09 ? Math.sign(offset) : Math.sign(state.rubSide) || 1;
    state.rubSide = mix(state.rubSide,side*(.65+.35*clamp(Math.abs(offset),0,1)),approach(9,dt));
    // Begin each nuzzle low. Integrate the stroke so moving the hand,
    // starting a purr, and releasing it never restart a cycle mid-arc.
    if (state.rub < .001) rubPhase = cheekPressure = 0;
    else {
      // A smile without a hand on the cheek should not rock the chest.
      const touched=state.petting || state.rubCursor;
      cheekPressure=mix(cheekPressure,Number(touched),approach(touched?14:4.5,dt));
      rubPhase=(rubPhase+dt*(4.8-.76*state.purr-.38*Math.sin(rubPhase)))%(2*Math.PI);
    }
    const stroke = .5-.5*Math.cos(rubPhase);
    const pressure = state.rub*(1-.44*state.petWarning);
    const lean=cat.art.fullFigure ? .26+.59*cheekPressure : 1;
    state.rubLean = state.rubSide*pressure*(.13+.14*stroke)*lean;
    const cuddled = t<state.welcomePurr || pet && state.petStart >= 0 && (state.kneadDemo || t-state.petStart > TUNING.purrAfter) && !state.cross && !sulking;
    state.purr = clamp(springs.purr.step(Number(cuddled || state.rubCursor),dt),0,1);
    state.breath += dt*(.45-.07*state.purr)*Math.sqrt(K.cat.coat.brush?.rate||1);
    const lift = .5-.5*Math.cos(rubPhase-.40);
    state.rubLift = pressure*(.035+.105*lift*lean)+.050*state.purr*Math.sin(4*Math.PI*state.breath);
    sound.enabled = options.sound;
    sound.volume = TUNING.purrVolume*.01;
    // All three rigs use the affection envelope for breathing and hearts.
    // Stop the loop on the first frame after switching away from a cat.
    sound.purr(cat.species==='cat'?state.purr:0,state.breath);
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

// The eyes and skull lead a change of focus. A little later the neck
// turns and the shoulders take up the weight, with the feet still planted.
K.stepNeckGesture = function stepNeckGesture(pose,f,reset){
  const {smooth,mix,approach}=K;
  const {act,rub,cross,crossSince,friendTapUntil}=f.state;
  const u=act?(f.t-act.t0)/act.dur:0;
  let pitch=0,yaw=0,roll=0,shift=0;
  if(cross){
    const age=f.t-crossSince;
    const glance=smooth(.94,1.62,age)*(1-smooth(1.81,2.64,age));
    const relax=smooth(2.78,4.56,age);
    pitch=.09*glance-.05*relax;
    yaw=f.headYaw*(.24-.21*glance-.11*relax);
    roll=-.12*yaw+.044*glance;
  }else if(f.yawn>.001){
    pitch=-.074*f.yawn;
    roll=.039*f.yawn;
  }else if(rub>.001 && !act){
    pitch=-.51*f.state.rubLift;
    yaw=.52*f.state.rubLean;
    roll=-.22*f.state.rubLean;
  }else if(act){
    const attend=smooth(.05,.29,u)*(1-smooth(.62,.97,u));
    switch(act.kind){
      case 'squint':
        pitch=-.042*attend;
        roll=.056*attend;
        break;
      case 'slowBlink':
        pitch=.087*smooth(.13,.57,u)*(1-smooth(.63,.98,u));
        roll=.025*attend;
        break;
      case 'inkpawLift':
        // Transfer toward the supporting right paw before the lift.
        shift=-.062*smooth(.02,.24,u)*(1-smooth(.62,.93,u));
        pitch=.062*attend;
        break;
      case 'inkpawLook':
        // Keep the nape clear of the shoulder at maximum extension.
        pitch=.069*attend;
        roll=-.043*attend;
        break;
      case 'inkpawListen': shift=.034*attend; break;
      case 'tilt':
        roll=.076*act.side*attend;
        pitch=.049*attend;
        break;
      case 'look':
        yaw=.22*f.gaze[0]*attend;
        // The gaze starts on one side and climbs a little on the return.
        pitch=-.061*smooth(.36,.58,u)*(1-smooth(.71,.97,u));
        roll=-.053*f.gaze[0]*attend;
        shift=.022*f.gaze[0]*attend;
        break;
      case 'ear': {
        const orient=smooth(.24,.58,u)*(1-smooth(.69,.99,u));
        yaw=.089*act.side*orient;
        roll=-.064*act.side*orient;
        break;
      }
      case 'oops':
        pitch=-.10*smooth(0,.12,u)*(1-smooth(.12,.33,u))+.10*attend;
        roll=-.055*act.side*attend;
        break;
      case 'inkpawTail': yaw=.052*attend; break;
      case 'tail':
        yaw=.086*attend;
        roll=.047*attend;
        break;
    }
  }else if(f.state.scene?.kind==='nudge'){
    const age=f.t-f.state.scene.t0;
    const ask=smooth(.62,1.02,age)*(1-smooth(1.46,2.24,age));
    pitch=-.074*ask;
    roll=.132*ask;
  }else if(f.t<friendTapUntil){
    pitch=.06*smooth(0,.24,friendTapUntil-f.t);
    yaw=.16*f.gaze[0];
  }else if(f.speakAge>=0 && !f.mouse && !f.acting){
    const pause=smooth(.33,.89,f.speakAge)*(1-smooth(1.51,2.21,f.speakAge));
    roll=.085*pause;
    pitch=.048*pause;
  }
  const weight=reset?1:approach(12,f.dt);
  pose.pitch=mix(pose.pitch,pitch,weight);
  pose.yaw=mix(pose.yaw,yaw,weight);
  pose.roll=mix(pose.roll,roll,weight);
  pose.shift=mix(pose.shift,shift,weight);
};
