// Physical switch edges are routed to a paw, the tail or a hint outside the selected layout.
'use strict';
K.createKeyPerformance = function (ctx) {
  const {state, options, springs, paws, held, modifiers, commandKeys, tail, clock,
    noteInput, wake, hintsEnabled, popup, effect, fxSprite, removeSprite, endScene, endPlay, stopping,
    sleepPose, mousing, withModifiers, onBeat} = ctx;
  const {keyboard, V, clamp, smooth, mix, approach, cat} = K;
  const contact = V(), head = V();
  const releaseTimers = new Map();

  const queued = {L:[], R:[], tail:[]};
  const physical = new Map();
  // A timing mark contains no key or links. A queued stroke can reference at
  // most its own mark and the preceding mark, even during an OS input backlog.
  let previousMark = null, eventOrder = 0;
  function enqueue(entry, side) {
    entry.after = previousMark;
    entry.mark = previousMark = {side,arrival:null,skipped:false};
    entry.order = ++eventOrder;
    queueStroke(entry,side);
  }
  function queueStroke(entry, side) {
    const queue=queued[side];
    const later=queue.findIndex(waiting=>waiting.order>entry.order);
    queue.splice(later<0?queue.length:later,0,entry);
    if (queue.length > 8) {
      const omitted = queue.shift();
      omitted.mark.skipped = true;
      omitted.after = null;
    }
  }
  function ready(entry, t) {
    const after = entry.after;
    if(cat.art?.fullFigure && after?.arrival!=null && t+.028<after.arrival+.017)return false;
    return t >= entry.readyAt && (!after || after.arrival !== null || after.skipped ||
      state.mouseDown && after.side === 'L');
  }
  function duration(entry, t, travel) {
    const seconds = cat.art?.fullFigure && entry?.mark?.side!=='tail' ? travel : Math.max(travel,(entry?.after?.arrival ?? t) + .017 - t);
    if (entry?.mark) {
      entry.mark.arrival ??= t + seconds;
      entry.after = null;
    }
    return seconds;
  }
  function announce(entry) {
    if (entry?.mark === previousMark) previousMark = null;
  }
  const pad = V();
  function strike(key, side, t, entry = {}) {
    // The number pad changes the centre of the playable area. Choose a
    // free paw in this layout instead of reaching across the support paw.
    const nudge = cat.art?.fullFigure && !entry.mark && state.scene?.kind === 'nudge';
    if (nudge) {
      const near = workingSide(key,t);
      if (!paws[near].stroke && !held[near].size && !(near === 'L' && mousing(t))) side = near;
    }
    const arm = paws[side], distance = keyboard.keyTop(key, contact).distanceTo(arm.pos);
    const edgeLoad = cat.art?.outerKeyLoad(key, side) || 0;
    // Most live strikes take two 60 Hz ticks. With one paw planted on
    // the mouse, a cross-desk reach also needs time to transfer weight.
    const crossDesk=side==='R' && paws.L.onMouse ? .088*edgeLoad*smooth(.08,.86,distance) : 0;
    const travel = nudge ? .22 + .09*smooth(.15,1.4,distance) :
      entry.demonstration ? (entry.command?.155:.077)+.036*smooth(.15,1.4,distance) :
      cat.art?.fullFigure ? .028 + .004*smooth(.15,1.4,distance) + crossDesk :
      clamp(.055 + .052 * distance, .065, .135) + .072 * edgeLoad * smooth(.25,1,distance);
    const seconds = duration(entry,t,travel);
    Object.assign(arm, {key,t0:t,dur:seconds,edgeLoad,down:true,lift:key.code === 'Enter' ? 1.4 : 1,
      stroke:entry,nudge,shownStrike:false,contactAt:null,strikeHoldUntil:Infinity});
    arm.from.copy(arm.pos);
    if (!entry.gesture) { state.lastPaw = side; state.lastKey = t; }
    return arm;
  }

  // Assign hands in the current desk layout. An extended paw covers its column,
  // so the other paw can take an inner key without crossing in front of it.
  function workingSide(key, t) {
    for (const side of ['L','R']) {
      if ((paws[side].stroke && paws[side].key === key) || queued[side].some(entry => entry.key === key)) return side;
    }
    if (cat.art?.fullFigure && cat.art.mesh) {
      const x=keyboard.keyTop(key,contact).project(K.camera).x;
      const column=side=>{
        // Use the seated footprint while returning from a turn or reaching
        // on wake-up. A moving first paw must not reroute the second key.
        if(state.turnReturn || state.lying?.up && (paws.L.riseKey || paws.R.riseKey))cat.art.seatedPad(side,pad);
        else cat.art.playPad(side,pad);
        return pad.project(K.camera).x;
      };
      const left=column('L'),right=column('R');
      if(state.mouseDown)return x>left+.015?'R':'L';
      // Reserve the landing column of a travelling paw as well as its
      // current column. A chord can arrive before either pad lands.
      const landing=side=>{
        const key=queued[side].at(-1)?.key || (paws[side].down && paws[side].key);
        return key && keyboard.keyTop(key,pad).project(K.camera).x;
      };
      const reservedLeft=landing('L'),reservedRight=landing('R');
      if(Number.isFinite(reservedLeft) && x<reservedLeft+.03)return 'L';
      if(Number.isFinite(reservedRight) && x>reservedRight-.03)return 'R';
      // A number pad puts Right Command near the centre. The seated
      // character can keep it under one fingertip and type with the other hand.
      if (cat.art.id==='deepseekChan' && key.code==='MetaRight' && commandKeys.has(key.code) &&
          !Number.isFinite(reservedLeft) && !Number.isFinite(reservedRight) &&
          !state.lying && !state.turnReturn && state.boardSlam==null && !paws.L.onMouse && !mousing(t)) return 'L';
      const mid=(left+right)*.5;
      // Both paws are available. Prefer the nearer pad on the middle
      // columns so an inward strike does not cross the other wrist.
      if(!Number.isFinite(reservedLeft) && !Number.isFinite(reservedRight) && Math.abs(x-mid)>.01)return x<mid?'L':'R';
      if(x<=left || x<mid-.08)return 'L';
      if(x>=right || x>mid+.08)return 'R';
      return state.lastPaw;
    }
    const x = keyboard.keyTop(key, contact).project(K.camera).x;
    if (!state.mouseDown && (mousing(t) || state.mouseInterrupted) && cat.art?.seatedPad) {
      // Use this cat's seated footprint. The keyboard centre can be well to one
      // side of its chest, especially with a number pad on a cat-facing desk.
      const left = cat.art.seatedPad('L',pad) && pad.project(K.camera).x;
      const right = cat.art.seatedPad('R',pad) && pad.project(K.camera).x;
      if (Number.isFinite(left) && Number.isFinite(right)) return x >= (left+right)*.5 ? 'R' : 'L';
    }
    const column = name => {
      const paw = paws[name], pending = queued[name].at(-1);
      const target = pending?.key || (paw.stroke && paw.key);
      if (target) return keyboard.keyTop(target, pad).project(K.camera).x;
      if (name === 'L' && mousing(t)) return K.mouseProp.top(pad).project(K.camera).x;
      return pad.copy(paw.pos).project(K.camera).x;
    };
    return x >= (column('L') + column('R')) * .5 ? 'R' : 'L';
  }

  // Local, anonymous pantomime. Keep these reaches out of the physical
  // map, switch queue, hint stream, typing counters and shortcut detector.
  function tapAlong(t,correcting=false) {
    if (state.keyGesture || modifiers.size || physical.size || queued.L.length || queued.R.length || queued.tail.length ||
        paws.L.stroke || paws.R.stroke || tail.key || mousing(t)) return false;
    state.keyGesture={t0:t,beat:0,correcting,times:correcting?[.03,.27]:[.04,.20,.41,.58]};
    if (!correcting) state.friendTapUntil=t+.85;
    return true;
  }
  function releasePaw(arm,t) {
    arm.key.down=false;
    arm.down=false;
    arm.stroke=null;
    arm.releasedAt=t;
    arm.from.copy(arm.pos);
  }
  function endKeyGesture(t) {
    if (!state.keyGesture) return;
    for(const arm of [paws.L,paws.R]) if (arm.stroke?.gesture) releasePaw(arm,t);
    state.keyGesture=null;
    state.friendTapUntil=-100;
  }
  function showMistake(t,side,correction=false) {
    state.act={kind:'oops',t0:t,dur:correction?1.28:1.4,side,correction};
    // Keep the drop beside the temple even on wide faces and floppy ears.
    const bounds=cat.art?.angerScreenBounds?.();
    if (bounds) {
      head.set(0,0,-bounds.depth).applyMatrix4(K.camera.projectionMatrix);
      head.set(Math.min(.91,bounds.right+.068),mix(bounds.top,bounds.bottom,.31),head.z).unproject(K.camera);
    } else cat.head.getWorldPosition(head).add(V(.5,.35,.1));
    effect('sweat',head,1.2,.2,V(0,-.12,0),44);
  }
  function gestureBeat(t) {
    const phrase=state.keyGesture;
    if (!phrase) return;
    const {beat,correcting}=phrase;
    const age=t-phrase.t0;
    if (state.asleep || state.scene || state.lying) return endKeyGesture(t);
    if (age>.96) { state.keyGesture=null; return; }
    const at=phrase.times[beat];
    if (at==null || age<at) return;
    const correction=correcting && beat===1;
    const key=correction ? keyboard.resolve('Backspace') :
      keyboard.rhythmKey(correcting || beat%2 ? 'R' : 'L',beat>>1);
    const side=workingSide(key,t);
    if (paws[side].stroke || cat.art.foldingPaw(side)) return;
    phrase.beat++;
    phrase.focus=key;
    strike(key,side,t,{gesture:true,correction,demonstration:true,label:null});
  }

  function tickKeys(t) {
    gestureBeat(t);
    for (const side of ['L','R']) {
      const arm = paws[side], queue = queued[side];
      const mouseOwns = side === 'L' && state.mouseDown;
      // A waking paw can start to reach during the last part of the rise.
      // Leave the stroke queued until both shoulders have come back up.
      arm.riseKey = state.lying?.up && state.lying.resume && !arm.stroke && !mouseOwns &&
        !state.turnReturn && queue[0] && ready(queue[0],t) ? queue[0].key : null;
      if(cat.art.fullFigure && state.boardSlam!=null){
        // Both paws grip the case. Preserve taps still in flight, and
        // resume held switches from the physical map once it is whole.
        if(arm.stroke){
          if(arm.contactAt===null && arm.stroke.mark)queueStroke(arm.stroke,side);
          arm.key.down=false;
          arm.down=false;
          arm.stroke=arm.key=null;
          arm.releasedAt=t;
        }
        continue;
      }
      if (arm.stroke) {
        // An incoming key, mouse or controller takes over a voluntary
        // reach in flight. Do not manufacture a landing after wake().
        const cancelled=arm.nudge && arm.contactAt===null && (state.scene?.kind!=='nudge' || queue.length);
        const nextTap=cat.art.fullFigure && queue.length && t>arm.contactAt;
        if (!cancelled) {
          if (arm.contactAt === null || t < arm.strikeHoldUntil && !nextTap) continue;
          if (arm.stroke.held && !queue.length && !mouseOwns && !(side === 'L' && mousing(t))) continue;
        }
        releasePaw(arm,t);
      }
      if (mouseOwns || state.turnReturn || state.lying && !state.nag || state.asleep) continue;
      let next = queue[0];

      // The free hand can lift as soon as the preceding stroke has a landing
      // time. A mouse-held hand must never block the other side of the desk.
      if (next && !ready(next,t)) continue;
      // A pad at the face must clear the muzzle before taking a key.
      // Keep the edge queued, including a tap already released by the OS.
      if (next && cat.art.fullFigure && cat.art.foldingPaw(side)) continue;
      if (next) queue.shift();
      else if (held[side].size && (!mousing(t) || side === 'R')) {
        for (const key of held[side]) next = physical.get(key);
      }
      if(next && cat.art.fullFigure){
        const other=side==='L'?'R':'L', working=paws[other];
        if(working.down && working.key){
          const dest=keyboard.keyTop(next.key,contact).project(K.camera).x;
          const occupied=keyboard.keyTop(working.key,pad).project(K.camera).x;
          if((side==='L'?occupied-dest:dest-occupied)<.03){
            if(physical.get(next.key)===next){
              held[side].delete(next.key);
              held[other].add(next.key);
            }
            next.side=other;
            if(next.mark)next.mark.side=other;
            queueStroke(next,other);
            continue;
          }
        }
      }
      if (next) strike(next.key,side,t,next);
    }
  }

  // Run after the artwork has posed. The cap, lettering and impact are driven
  // by one landing, including a tap whose hardware key-up arrived in flight.
  function landKeys(t) {
    for (const side of ['L','R']) {
      const arm = paws[side], stroke = arm.stroke;
      if (!stroke || arm.contactAt !== null || t - arm.t0 < arm.dur) continue;
      arm.contactAt = t;
      arm.strikeHoldUntil = t + (arm.nudge ? .092 : .035);
      arm.key.down = true;
      if (!stroke.announced) {
        if (stroke.label !== null) popup(arm.key,t,arm.side,stroke.label,arm.edgeLoad);
        if (stroke.user && options.persist && options.keySound && options.keySound !== 'off') {
          K.sound.keystroke(options.keySound, options.keyVolume ?? .35);
        }
        if (stroke.user) shortcut(arm.key,t,stroke.command);
        if (stroke.correction) showMistake(t,1,true);
        stroke.announced = true;
        announce(stroke);
      }
      springs.pitch.kick(.12);
      springs.squash.kick(.06);
    }
  }

  function forgetHints() {
    for (const side of ['L','R','tail']) {
      const active = side === 'tail' ? tail.stroke : paws[side].stroke;
      if (active) active.label = null;
      for (const entry of queued[side]) entry.label = null;
    }
    for (const entry of physical.values()) entry.label = null;
  }

  function clearKeys() {
    endKeyGesture(clock());
    for (const timer of releaseTimers.values()) clearTimeout(timer);
    releaseTimers.clear();
    physical.clear();
    previousMark = null;
    queued.tail.length = 0;
    if (tail.key) tail.key.down = false;
    Object.assign(tail,{key:null,down:false,stroke:null});
    for (const side of ['L','R']) {
      queued[side].length = 0;
      held[side].clear();
      const arm = paws[side];
      if (arm.key) arm.key.down = false;
      Object.assign(arm,{stroke:null,key:null,edgeLoad:0,down:false,contactAt:null,strikeHoldUntil:0});
    }
  }

  function tailPat(key, t, down, stroke) {
    // Spread the uncoil across twelve 60 Hz frames, including the more
    // energetic tails. All models press through the physical contact clock.
    const reachTime = stroke?.demonstration ? .29 : .198;
    const travel = duration(stroke,t,mix(reachTime,.07,tail.reach));
    Object.assign(tail,{key,down,stroke,t0:t,landAt:-Infinity,from:tail.reach,dur:travel});
  }
  function updateTailTap(t, dt) {
    if(cat.art.fullFigure && state.boardSlam!=null){
      if(tail.key){
        if(tail.stroke?.mark && tail.landAt<tail.t0)queueStroke(tail.stroke,'tail');
        tail.key.down=false;
        tail.stroke=tail.key=null;
        tail.down=false;
      }
      tail.reach*=Math.exp(-12*dt);
      return;
    }
    if (state.asleep && tail.key) {
      tail.key.down = false;
      tail.key = null;
      tail.down = false;
    }
    if (!tail.key) {
      // The full rig already eases the reach when posing. Give its
      // longer sweep time to clear the key before curling back in.
      if(cat.art.fullFigure)tail.reach=Math.max(0,tail.reach-dt/.31);
      else tail.reach*=Math.exp(-10*dt);
      if (tail.reach < .0005) tail.reach = 0;
      const next = queued.tail[0];
      if (!next || state.asleep || state.lying || state.turnReturn || !ready(next,t) || tail.reach > .82) return;
      queued.tail.shift();
      tailPat(next.key,t,next.held,next);
    }
    const phase = clamp((t - tail.t0) / tail.dur, 0, 1);
    tail.reach = mix(tail.from,1,cat.art.fullFigure?phase:smooth(0,1,phase));
    if (phase === 1 && tail.landAt < tail.t0) {
      tail.landAt = t;
      announce(tail.stroke);
      if (tail.stroke?.label !== null) popup(tail.key,t,1,tail.stroke?.label);
      if (tail.stroke?.user && options.persist && options.keySound && options.keySound !== 'off') {
        K.sound.keystroke(options.keySound, options.keyVolume ?? .35);
      }
      springs.pitch.kick(.4);
      springs.squash.kick(.15);
    }
    const touching = phase === 1;
    const dwell = queued.tail.length ? .045 : .09;
    const pressed = touching && (tail.down || t - tail.landAt < dwell);
    tail.key.down = pressed;
    const height = pressed ? 0 : .12 + .1 * (1-tail.from) * Math.sin(phase * Math.PI);
    tail.hover = mix(tail.hover, height, approach(pressed ? 70 : touching ? 18 : 60, dt));
    if (touching && !pressed && t - tail.landAt > dwell + .035) {
      tail.key = null;
      tail.stroke = null;
    }
    else state.busyUntil = Math.max(state.busyUntil, t + 1);
  }

  function shortcut(key, t, command) {
    switch (key.code) {
      case 'Enter':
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
        showMistake(t,Math.random()>.5 ? 1 : -1);
        break;
      case 'KeyS':
        if (!command) return;
        state.act = {kind:'nod', t0:t+.05, dur:.7, side:1};
        effect('check', cat.head.getWorldPosition(head).add(V(-.55,.4,.1)), .9, .2, V(0,.2,0), 44);
        break;
      case 'KeyC': {
        if (!command) return;
        if (state.clip) removeSprite(state.clip.sprite);
        const card = fxSprite('card', 44);
        keyboard.keyTop(key, card.position);
        K.scene.add(card);
        state.clip = {sprite:card, t0:t, from:card.position.clone(), pasteAt:-1};
        break;
      }
      case 'KeyV':
        if (command && state.clip && state.clip.pasteAt < 0) {
          Object.assign(state.clip, {pasteAt:t, from:state.clip.sprite.position.clone(), to:keyboard.keyTop(key,V())});
        }
        break;
    }
  }
  function release(key,t) {
    const press = physical.get(key);
    if (press) {
      if (cat.art.fullFigure) state.lastKeyUp=t;
      press.held = false;
      physical.delete(key);
      if (press.side) held[press.side].delete(key);
    }
    if (key === tail.key && tail.stroke === press) tail.down = false;
  }
  function occupiedBoard(t) {
    state.lastKey = t;
    if (state.lieAt !== 'board' || !state.lying || springs.lie.x <= .6) return;
    if (!stopping(t)) {
      state.stop = {t0:t,last:t};
      effect('marks',sleepPose().head.clone().add(V(-.92,.7,.26)),.7,.26,V(-.05,.12,0),44);
      springs.squash.kick(.2);
    } else state.stop.last = t;
    endPlay();
  }
  function key(code,down,capturedMs,demonstration=false) {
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
      if (down && (external || cat.art.fullFigure)) wake(t,timely);
      if (external) {
        state.lastKey = t;
        popup(external,t,1);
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
    const waking = state.asleep;
    wake(t,timely);
    state.keysQuietSince = t;
    if (physical.has(cap)) return;
    const stroke = {key:cap,held:true,user:true,command:commandKeys.size>0,
      demonstration:demonstration && cat.art.fullFigure,
      label:hintsEnabled() ? withModifiers(code,/^F\d+$/.test(code) ? code : cap.label) : null,readyAt:waking ? t+.14 : t};
    physical.set(cap,stroke);
    if (timely && !modifiers.size) onBeat(t-Math.max(0,lag),t);
    state.strokes.push(t);
    if (state.nag) { occupiedBoard(t); return; }
    routeStroke(stroke,t);
  }
  // A tap on the pet's own keyboard is a gesture, never a physical key
  // edge. Do not alter held keys, shortcuts or the user's typing count.
  function tapCap(cap,t) {
    if(!physical.has(cap))routeStroke({key:cap,held:false,user:false,
      label:hintsEnabled() ? cap.label : null,readyAt:t},t);
  }
  function routeStroke(stroke,t) {
    const cap=stroke.key;
    if (cap.code === 'Space') { enqueue(stroke,'tail'); return; }
    // The shortcut demo starts on right Ctrl before the preceding reach
    // has fully retracted. Keep the letter hand free across that transition.
    const side = stroke.demonstration && cap.code==='ControlRight' ? 'L' : workingSide(cap,t);
    stroke.side = side;
    // A real grip can coexist with a strike by the free paw. A release
    // or a tap which needs the mouse paw still hands control to the keys.
    const keepGrip = cat.art?.fullFigure && paws.L.onMouse && !state.mouseReleased;
    if (side === 'L' || (!keepGrip && !state.mouseDown && mousing(t))) state.mouseInterrupted = true;
    if(stroke.held)held[side].add(cap);
    enqueue(stroke,side);
    tickKeys(t);
  }
  return {key,tapCap,tapAlong,endKeyGesture,strike,tailPat,updateTailTap,tickKeys,landKeys,clearKeys,forgetHints};
};
