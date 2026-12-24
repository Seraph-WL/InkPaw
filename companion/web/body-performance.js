// Combine support from the keyboard/mouse, ribcage motion and the sleeping rig in body space.
'use strict';
K.createBodyPerformance = function ({state,options,paws,springs,tail,restMotion,mousing,beatOf,
  strike,releasePlayKey}) {
  const {V,smooth,clamp,mix,cat,life,keyboard} = K;
  const v = V(), contacts = [], support = [V(),V(),V()];
  const result = {};
  let breathPhase = 0;
  const reachingCup = new Set(['reach','hover','tap','check','shove','caught','watch']);
  const watchingCup = new Set(['notice','reach','hover','tap','shove']);
  function keyboardGame(t) {
    const lounge = state.lying;
    const allowed = !!(state.nag && lounge?.landed != null && !lounge.up && state.lieAt === 'board' && springs.melt.x > .85);
    if (!state.play && allowed && t > Math.max(state.lastUserKey+6,lounge.landed+8,state.nextPlay)) {
      state.play = {t0:t,dur:2.6,next:t+.15,side:'L',up:null};
      state.nextPlay = t+14+8*Math.random();
    }
    const game = state.play;
    if (!game) return;
    if (game.up && (!allowed || t > game.up.at)) releasePlayKey(game);
    if (!allowed || t-game.t0 > game.dur) {
      if (!game.up) state.play = null;
      return;
    }
    if (t < game.next || game.up) return;
    const near = restMotion.pose.paws[game.side === 'L' ? 0 : 1];
    for (let n=0;n<30;n++) {
      const key = keyboard.randomLetter();
      if (key.down || keyboard.keyTop(key,v).distanceToSquared(near) >= .32**2) continue;
      const lastUserAction = state.lastKey;
      const stroke = {held:true};
      const limb = strike(key,game.side,t,stroke);
      limb.lift = 1.6;
      state.lastKey = lastUserAction;
      game.up = {stroke,at:t+.09};
      break;
    }
    game.side = game.side === 'L' ? 'R' : 'L';
    game.next = t+.15+.09*Math.random();
    state.busyUntil = Math.max(state.busyUntil,t+.5);
  }
  function weighBoard(lying, head) {
    contacts.length = 0;
    if (state.lying && state.lieAt === 'board') {
      if (cat.art.fullFigure) {
        // Only the planted pads of the 3D rig touch the caps. Its chin
        // rests on the paws and should not depress a second patch of keys.
        if (lying > .9) for (let i=0;i<2;i++) {
          const pad = support[i];
          if (cat.art.playPad(i ? 'R' : 'L',pad) && pad.y < keyboard.surfaceAt(pad.x,pad.z)+.04)
            contacts.push(pad);
        }
      } else {
        for (const paw of [paws.L,paws.R]) if (paw.pos.y < .32 && !paw.key) contacts.push(paw.pos);
        if (lying > .6) for (let i=0;i<support.length;i++) contacts.push(support[i].set(head.x+.13*(i-1),0,head.z-.08));
      }
    }
    keyboard.weigh(0,0,contacts);
  }
  return function apply(t,dt,{busyness,yawnOpen,curious,cross,lie,scEnv}) {
    const scene = state.scene, sleep = state.sleep;
    const push = scene?.kind === 'push' ? beatOf(scene,t) : null;
    const beat = push?.b.kind;
    const pushing = !!(scene?.raised && reachingCup.has(beat));
    const winter = !!(options.festival && options.outfit !== 'none' && life.winter());
    let lateral = 0, forward = 0, compression = 0;
    let striking = null;
    for (const paw of [paws.L,paws.R]) if (paw.key && (paw.down || t-paw.t0 < .3)) { striking = paw; break; }
    const touchingMouse = mousing(t);
    if (pushing || touchingMouse) {
      lateral = .45*(paws.L.pos.x - cat.home.x + .3);
      forward = .1;
      compression = .07;
    } else if (striking) {
      const shoulder = cat.arms[striking.side < 0 ? 0 : 1].shoulderLocal;
      const span = keyboard.keyTop(striking.key,v).x - cat.home.x - shoulder.x;
      lateral = clamp(span * .10,-.13,.13);
      forward = .018 + .025 * busyness;
    }
    const sinceKey = t-state.lastKey;
    if (sinceKey < 1.2) {
      const activity = (1-smooth(.16,.95,sinceKey)) * busyness;
      forward = Math.max(forward,.038*activity);
      compression = Math.max(compression,.03*activity);
    }
    if (t > state.nextLean) {
      state.nextLean = t+5+7*Math.random();
      state.lean = Math.random() < .3 ? 0 : .14*(Math.random()-.5);
    }
    if (!scene && !state.lying && !touchingMouse && sinceKey > 2) lateral += state.lean;
    lateral += .06*smooth(0,1,tail.reach);
    const stretch = scene?.kind === 'stretch' ? scEnv : 0;
    const hunt = clamp(springs.hunt.step(+watchingCup.has(beat),dt),0,1);
    forward += .1*sleep + .06*curious + .30*stretch + .06*hunt;
    compression += (state.sleepPose === 'curl' ? .14 : .08)*sleep - .07*yawnOpen - .04*curious +
      .12*stretch + .04*hunt + (winter ? .03 : 0);
    lateral += state.rubLean;
    compression -= state.rubLift;
    if (beat === 'watch') { forward += .16; lateral -= .12; }
    if (state.purr > .6) compression += .015*Math.sin(4*Math.PI*state.breath);
    if (state.lying && !state.lying.up && state.lieAt === 'board') {
      const age = t-state.lying.t0;
      if (age < .9) forward += .3*smooth(0,.3,age);
    }
    keyboardGame(t);
    const side = springs.shift.step(lateral,dt);
    cat.bend.x = side;
    cat.bend.z = springs.hunch.step(forward,dt);
    cat.bend.squash = springs.squash.step(compression,dt)-.1*springs.flinch.step(0,dt);
    cat.body.position.copy(cat.home);
    if (state.purr > .3) cat.body.position.x += .003*state.purr*Math.sin(150*t);
    cat.lying.at = state.lieAt;
    cat.lying.amount = clamp(lie,0,1.08);
    const melt = clamp(springs.melt.x,0,1);
    const st = restMotion.sample(state.lieAt,melt,springs.doze.x,!!state.lying?.calm,cat.body.position,lie>.05 ? cross : 0,state.thumpLift);
    const flank = state.asleep ? .035*Math.sin(2.3*t) : .02*Math.sin(3.2*t);
    for (let side=0;side<2;side++) {
      cat.lying.kF[side] *= 1+flank;
      cat.lying.kS[side] *= 1+.4*flank;
    }
    const upright = 1-clamp(lie,0,1);
    // Integrate the rate. Multiplying uptime by a changing frequency
    // made the chest skip entire breaths during long-running sessions.
    breathPhase = (breathPhase + dt*mix(2.1,1.1,sleep)*Math.sqrt(cat.coat.brush?.rate||1)) % (2*Math.PI);
    const breathe = mix(.012,.02,sleep)*Math.sin(breathPhase);
    const width = cat.proportions.girth*(1+.4*upright*breathe);
    cat.body.rotation.set(.05*sleep*upright,0,-.06*side*upright);
    cat.body.scale.set(width,(1+upright*breathe)*cat.coat.stature,width);
    cat.bendBody();
    cat.placeHead();
    weighBoard(lie,st.head);
    return Object.assign(result,{striking,push,pushing,winter,hunt,caught:beat==='caught',
      innocent:beat==='innocent',breathe,melt,st});
  };
};
