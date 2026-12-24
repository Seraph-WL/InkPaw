// Monotonic time controls gestures. Local calendar time controls work and rest reminders.
'use strict';
K.createCompanionRhythm = function (state, options, hooks) {
  const {clamp, mix, approach, life, V, camera} = K;
  const preferences = TUNING, minute = 60000;
  const normalPoses = ['loaf','loaf','tuck','curl'];
  const projected = V();
  const timeOfDay = new Date();
  const frame = {idle:0, wall:0, pet:false, busyness:0, curiousNow:false, curious:0, cross:0, level:1};
  const {springs, badge, localized} = hooks;

  // Keep each pet's existing 48–86 s interval independent of random
  // draws made by 3D assets, gestures and the phrase picker.
  const firstBeat=(Math.random()*0x100000000)>>>0;
  let beat=firstBeat;
  function scheduleChatter(t,reset=false){
    if(reset){
      beat=firstBeat;
      state.nextChatter=t+7;
      return;
    }
    beat=(Math.imul(beat,1664525)+1013904223)>>>0;
    state.nextChatter=t+48+38*(beat/0x100000000);
  }

  function sleepAndTouch(t, dt) {
    // Repeats are filtered by the host. Count idle time from release,
    // without treating that release as a new gesture or typing beat.
    const idle = hooks.working() ? 0 : t - Math.max(state.lastInput, state.lastKeyUp);
    const wall = Date.now();
    const timeAway = clamp((wall-state.lastWall) / 1000, 0, 5);
    state.lastWall = wall;
    const free = !K.shopItems?.playing && !state.petting && !state.nag && !state.scene?.floor && state.scene?.kind !== 'push';
    if (free && !hooks.keepAwake() && !state.asleep && options.sleepAfter > 0 && idle > options.sleepAfter) {
      state.sleepPose = normalPoses[Math.floor(Math.random()*normalPoses.length)];
      state.asleep = true;
    }
    if (state.asleep) {
      life.add('napSec', timeAway);
      // Keep an explicit keyboard pose separate from the timer. Turning the
      // timer off during a nap lets the cat settle back on the desk.
      const limit = options.tune?.sprawlAfter ?? defaultSprawlAfter(K.cat.art.id);
      state.sprawling = options.role !== 'mouse' && limit > 0 && idle-options.sleepAfter > 60*limit;
    }
    state.sleep = mix(state.sleep, Number(state.asleep), approach(state.asleep ? 1.2 : 6, dt));
    if (state.petting) {
      life.addBond(.1*dt);
      life.add('petSec',dt);
      state.petUntil = Math.max(state.petUntil,t+.25);
    }
    frame.pet = !state.petRefused && !state.cross && t < state.petUntil;
    frame.wall = wall;
    frame.idle = idle;
    return frame;
  }
  function mood(t, dt) {
    frame.level = life.level().level;
    while (state.strokes.length && state.strokes[0] < t-2) state.strokes.shift();
    frame.busyness = Math.min(1,state.strokes.length/8);
    state.excite = Math.max(frame.busyness, hooks.mousing(t) ? .6 : 0, state.excite * Math.exp(-dt/1.5));
    if (state.typingBeats.at(-1) < t-2.1) {
      state.typingBeats.length = 0;
      state.fastSince = null;
    }
    const petBudget = preferences.petLimit * (.75+.25*frame.level);
    const overBudget = state.petting && !state.petRefused && state.petStart >= 0 && t-state.petStart > petBudget;
    if (overBudget) hooks.poke(.3*dt,t,'petLimit');
    // Back out of the stroke and turn the ears before pushing the hand away.
    // Follow the actual patience threshold, including its user adjustment.
    state.petWarning = overBudget && !state.cross && preferences.annoyOn && K.cat.art.fullFigure
      ? K.smooth(.04,.90,state.annoy/(preferences.crossAt*.01)) : 0;
    if (t-(state.lastPoke||0)>2 && state.annoy>0) {
      state.annoy=Math.max(0,state.annoy-dt*preferences.calmRate*.01);
    }
    if (state.cross) {
      const age = t-state.crossSince;
      const settled = state.angerReason === 'woken' ? age > 1.35 :
        age > (state.quickTemper ? 5.25 : 6) || (age > 3.4 && state.annoy < preferences.crossAt*.0042);
      if (settled) { state.annoy = 0; state.cross = false; }
    }
    if (state.asleep) state.cross = false;
    while (state.moves.length && state.moves[0][0] < t-.2) state.moves.shift();
    let distance = 0;
    for (const sample of state.moves) distance += sample[1];
    state.mouseSpeed = distance*5;
    const receptive = !state.cross && !state.asleep && !state.petting;
    if (receptive && preferences.curiousOn && state.mouseSpeed > preferences.curiousSpeed) {
      if (state.curiousUntil < t && (state.nextPointerLine||0) <= t && hooks.canSpeak() &&
          !state.pomo && options.persist && !K.deskPreview) {
        hooks.speak('curious',2.5);
        state.nextPointerLine = t+38;
      }
      state.curiousUntil = t+preferences.curiousHold;
    }
    frame.curiousNow = receptive && state.curiousUntil > t;
    frame.curious = clamp(springs.curious.step(+frame.curiousNow,dt),0,1);
    frame.cross = clamp(springs.cross.step(+state.cross,dt),0,1);
    if (state.cross || frame.curiousNow) state.busyUntil = Math.max(state.busyUntil,t+1);
    return frame;
  }

  function startBreak(t) {
    state.nag = {t0:t,lastSay:t};
    if (state.scene) hooks.endScene(t,true);
    hooks.speak('break',4);
  }
  function breakReminder(t) {
    const {wall,idle} = frame;
    if (!state.nag && !state.pomo && !state.asleep && options.role !== 'mouse' && preferences.breakAfter > 0 &&
        wall-state.workStart > minute*preferences.breakAfter && wall-state.lastInputWall < 10000) {
      // Never start a break on the very frame that wakes the cat or
      // while it is carrying a held key or a mouse drag.
      if (K.cat.art.fullFigure && (idle<1.5 || state.lying || hooks.working())) return;
      startBreak(t);
    }
    if (!state.nag) return;
    if (t-state.nag.lastSay > 40 && t-state.lastUserKey < 5) {
      hooks.speak('break',3);
      state.nag.lastSay = t;
    }
    if (idle > 45 || t-state.nag.t0 > 180) hooks.endNag(idle > 45 ? 'rested' : 'gaveup',t);
    state.busyUntil = Math.max(state.busyUntil,t+1);
  }
  function bedtime(t) {
    const {wall} = frame, sinceInput = wall-state.lastInputWall;
    if (K.deskPreview || state.pomo || !preferences.nightOn || state.asleep || !state.lastInputWall || sinceInput < 0 || sinceInput >= minute) return false;
    timeOfDay.setTime(wall);
    const hour = timeOfDay.getHours();
    if ((hour<6 ? hour+24 : hour)+timeOfDay.getMinutes()/60 < preferences.nightAt) return false;
    if (!state.nag && !state.cross && !state.scene && !K.shopItems?.playing && !hooks.capturing()) {
      if (t > state.nextNightYawn) {
        state.yawnAt = t;
        state.nextNightYawn = t+70+80*Math.random();
      }
      if (hooks.canSpeak() && (wall < state.nightSaidAt || wall-state.nightSaidAt >= 30*minute)) {
        state.nightSaidAt = wall;
        hooks.speak('bedtime',4);
      }
    }
    return true;
  }
  // Anchor private text to the badge in screen space, outside the WebGL
  // canvas used for OBS, recordings, photos and journal portraits.
  let label, session, goal, left, top;
  function showGoal(pomo, x, y) {
    if (session !== pomo) {
      session = pomo;
      goal = life.focusGoal(pomo?.goal);
    }
    if (!goal || hooks.blocked() || hooks.capturing() || K.deskPreview || !options.persist) {
      if (label && !label.hidden) {
        label.hidden = true;
        label.textContent = '';
      }
      return;
    }
    if (!label) {
      label = document.createElement('span');
      label.id = 'focus-goal';
      label.translate = false;
      label.style.cssText = `
        position:fixed; width:max-content; transform:translateY(-50%); pointer-events:none; user-select:none;
        box-sizing:border-box; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
        padding:3px 8px; border:1px solid #ad936e85; border-radius:12px;
        color:#513e2d; background:#fff8eaf5; box-shadow:0 1px 3px #543e2726;
        font:600 clamp(10px, 3.7vw, 16px)/1.35 system-ui, sans-serif;`;
      document.body.append(label);
    }
    if (label.textContent !== goal) label.textContent = goal;
    if (label.hidden) label.hidden = false;
    if (x !== left || y !== top) {
      left = x;
      top = y;
      label.style.left = x+'px';
      label.style.top = y+'px';
      label.style.maxWidth = 'calc(97.5vw - '+x+'px)';
    }
  }
  function clock(t) {
    const {wall} = frame;
    badge.visible = !!state.pomo;
    if (!badge.visible) return showGoal(null);
    if (state.pomo.until <= wall) {
      const {phase, goal} = state.pomo;
      const finishedWork = phase === 'focus';
      const period = finishedWork ? preferences.pomoBreak : preferences.pomoFocus;
      const until = wall+period*minute;
      state.pomo = finishedWork ? {phase:'break', until} : {phase:'focus', until, goal:options.focusGoal};
      if (finishedWork) {
        life.add('focus', 1, goal);
        hooks.heart(t);
        hooks.say(localized([`专注结束，歇 ${period} 分钟吧。`,`Time for a ${period}-minute break!`,
          `おつかれさま、${period}分休もう。`,`專注結束，歇 ${period} 分鐘吧。`,`집중 끝! ${period}분 쉬어요.`]),4);
        if (!state.scene) hooks.startScene('stretch',t);
      } else hooks.say(localized(['新一轮专注开始啦。','Time to focus again!','また集中しよう！','新一輪專注開始啦。','다시 집중할 시간이에요!']),3);
    }
    const value = Math.max(1,Math.ceil((state.pomo.until-wall)/minute));
    const clockSkin = life.resolveClock(options.deskKit?.clock,options.wardrobeOwned);
    const art = K.badgeTexture(String(value),state.pomo.phase,clockSkin);
    if (art.tex !== badge.material.map) {
      badge.material.map = art.tex;
      badge.material.needsUpdate = true;
    }
    const width = .0095*clamp(preferences.clockSize,60,210);
    badge.scale.set(width,width/art.aspect,1);
    // The host may start the timer before the first WebGL render.
    if (session !== state.pomo) camera.updateMatrixWorld();
    projected.set(-.85,2.45,.3).applyMatrix4(camera.matrixWorldInverse);
    const depth = -projected.z, lens = camera.projectionMatrix.elements;
    projected.applyMatrix4(camera.projectionMatrix);
    projected.x = -.95 + width*lens[0]/(2*depth);
    projected.y = .95 - badge.scale.y*lens[5]/(2*depth);
    const right = .025 + width*lens[0]/(2*depth);
    const center = Math.max(13, innerHeight * Math.min(.105, (1-projected.y)/2));
    showGoal(state.pomo, Math.round(innerWidth*right)+3, Math.round(center));
    badge.position.copy(projected.unproject(camera));
  }
  return {sleepAndTouch,mood,startBreak,breakReminder,bedtime,clock,scheduleChatter};
};
