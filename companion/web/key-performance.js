// Physical switch edges are routed to a paw, the tail or a hint outside the selected layout.
'use strict';
K.createKeyPerformance = function (ctx) {
  const {state, options, springs, paws, held, modifiers, commandKeys, tail, clock,
    noteInput, wake, popup, effect, fxSprite, removeSprite, endScene, endPlay, stopping,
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
    if(cat.art?.id==='inkpaw' && after?.arrival!=null && t+.028<after.arrival+.017)return false;
    return t >= entry.readyAt && (!after || after.arrival !== null || after.skipped ||
      state.mouseDown && after.side === 'L');
  }
  function duration(entry, t, travel) {
    const seconds = cat.art?.id==='inkpaw' && entry?.mark?.side!=='tail' ? travel : Math.max(travel,(entry?.after?.arrival ?? t) + .017 - t);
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
    const arm = paws[side], distance = keyboard.keyTop(key, contact).distanceTo(arm.pos);
    const edgeLoad = cat.art?.outerKeyLoad(key, side) || 0;
    const travel = cat.art?.id === 'inkpaw' ? .028 + .004*smooth(.15,1.4,distance) :
      clamp(.055 + .052 * distance, .065, .135) + .072 * edgeLoad * smooth(.25,1,distance);
    const seconds = duration(entry,t,travel);
    Object.assign(arm, {key,t0:t,dur:seconds,edgeLoad,down:true,lift:key.code === 'Enter' ? 1.4 : 1,
      stroke:entry,contactAt:null,strikeHoldUntil:Infinity});
    arm.from.copy(arm.pos);
    state.lastPaw = side;
    state.lastKey = t;
    return arm;
  }

  // Assign hands in the current desk layout. An extended paw covers its column,
  // so the other paw can take an inner key without crossing in front of it.
  function workingSide(key, t) {
    for (const side of ['L','R']) {
      if ((paws[side].stroke && paws[side].key === key) || queued[side].some(entry => entry.key === key)) return side;
    }
    if (cat.art?.id==='inkpaw' && cat.art.mesh) {
      const x=keyboard.keyTop(key,contact).project(K.camera).x;
      const column=side=>{
        cat.art.playPad(side,pad);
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
      const mid=(left+right)*.5;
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

  function tickKeys(t) {
    for (const side of ['L','R']) {
      const arm = paws[side], queue = queued[side];
      const mouseOwns = side === 'L' && state.mouseDown;
      if (arm.stroke) {
        const nextTap=cat.art.id==='inkpaw' && queue.length && t>arm.contactAt;
        if (arm.contactAt === null || t < arm.strikeHoldUntil && !nextTap) continue;
        if (arm.stroke.held && !queue.length && !mouseOwns && !(side === 'L' && mousing(t))) continue;
        arm.key.down = false;
        arm.down = false;
        arm.stroke = null;
        arm.releasedAt = t;
        arm.from.copy(arm.pos);
      }
      if (mouseOwns || state.lying && !state.nag || state.asleep) continue;
      let next = queue[0];

      // The free hand can lift as soon as the preceding stroke has a landing
      // time. A mouse-held hand must never block the other side of the desk.
      if (next && !ready(next,t)) continue;
      // A pad at the face must clear the muzzle before taking a key.
      // Keep the edge queued, including a tap already released by the OS.
      if (next && cat.art.id==='inkpaw' && cat.art.foldingPaw(side)) continue;
      if (next) queue.shift();
      else if (held[side].size && (!mousing(t) || side === 'R')) {
        for (const key of held[side]) next = physical.get(key);
      }
      if(next && cat.art.id==='inkpaw'){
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
      arm.strikeHoldUntil = t + .035;
      arm.key.down = true;
      if (!stroke.announced) {
        if (!options.privacy && stroke.label !== null) popup(arm.key,t,arm.side,stroke.label,arm.edgeLoad);
        if (stroke.user && options.persist && options.keySound && options.keySound !== 'off') {
          K.sound.keystroke(options.keySound, options.keyVolume ?? .35);
        }
        if (stroke.user) shortcut(arm.key,t,stroke.command);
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
    const travel = duration(stroke,t,mix(.18,.07,tail.reach));
    Object.assign(tail,{key,down,stroke,t0:t,landAt:-Infinity,from:tail.reach,dur:travel});
  }
  function updateTailTap(t, dt) {
    if (state.asleep && tail.key) {
      tail.key.down = false;
      tail.key = null;
      tail.down = false;
    }
    if (!tail.key) {
      tail.reach *= Math.exp(-10 * dt);
      if (tail.reach < .0005) tail.reach = 0;
      const next = queued.tail[0];
      if (!next || state.asleep || state.lying || !ready(next,t) || tail.reach > .82) return;
      queued.tail.shift();
      tailPat(next.key,t,next.held,next);
    }
    const phase = clamp((t - tail.t0) / tail.dur, 0, 1);
    tail.reach = mix(tail.from, 1, smooth(0, 1, phase));
    if (phase === 1 && tail.landAt < tail.t0) {
      tail.landAt = t;
      announce(tail.stroke);
      if (!options.privacy && tail.stroke?.label !== null) popup(tail.key,t,1,tail.stroke?.label);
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
        state.act = {kind:'oops', t0:t, dur:1.4, side:Math.random()>.5 ? 1 : -1};
        effect('sweat', cat.head.getWorldPosition(head).add(V(.5,.35,.1)), 1.2, .2, V(0,-.12,0), 44);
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
      if (cat.art.id==='inkpaw') state.lastKeyUp=t;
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
  function key(code,down,capturedMs) {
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
      if (down && (external || cat.art.id==='inkpaw')) wake(t,timely);
      if (external) {
        state.lastKey = t;
        if (!options.privacy) popup(external,t,1);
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
      label:options.privacy ? null : withModifiers(code,/^F\d+$/.test(code) ? code : cap.label),readyAt:waking ? t+.14 : t};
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
      label:options.privacy ? null : cap.label,readyAt:t},t);
  }
  function routeStroke(stroke,t) {
    const cap=stroke.key;
    if (cap.code === 'Space') { enqueue(stroke,'tail'); return; }
    const side = workingSide(cap,t);
    stroke.side = side;
    // A real grip can coexist with a strike by the free paw. A release
    // or a tap which needs the mouse paw still hands control to the keys.
    const keepGrip = cat.art?.id==='inkpaw' && paws.L.onMouse && !state.mouseReleased;
    if (side === 'L' || (!keepGrip && !state.mouseDown && mousing(t))) state.mouseInterrupted = true;
    if(stroke.held)held[side].add(cap);
    enqueue(stroke,side);
    tickKeys(t);
  }
  return {key,tapCap,strike,tailPat,updateTailTap,tickKeys,landKeys,clearKeys,forgetHints};
};
