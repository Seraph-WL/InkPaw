// The settings page and the local scene share a small appearance/demo protocol.
// A WebKit file URL can have an opaque origin; always verify the actual WindowProxy.
'use strict';
(() => {
  const channel = 'inkpaw.desk-preview.v1';
  const localFile = location.protocol === 'file:' || location.origin === 'null';
  const targetOrigin = localFile ? '*' : location.origin;
  function from(event, peer) {
    return peer && event.source === peer && (localFile || event.origin === location.origin) && event.data?.channel === channel;
  }
  const send = (peer, kind, value) => peer.postMessage({channel,kind,value},targetOrigin);
  const fields = ['language','coat','custom','eye','collar',
    'sound','board','deskKit','deskColors','pomodoro','cup','opacity','wardrobe','festival','musicHeadphones','musicPhones','musicDisplay','musicEnabled','wardrobeOwned','shopDecor','deskGlyphs','privacy'];
  function appearance(input = {}) {
    const out = {};
    for (const field of fields) if (Object.prototype.hasOwnProperty.call(input,field)) out[field] = input[field];
    const tune = input.tune || {};
    out.tune = {};
    for (const key of ['purrAfter','purrVolume','clockSize','mouseGain','typeRate','mashKeys','crossAt','calmRate','wakeAnnoy','petLimit','thumpRate','curiousSpeed','pupilSize','curiousHold','blinkBack']) if (Number.isFinite(tune[key])) out.tune[key] = tune[key];
    for(const key of ['catMouse','annoyOn','slamOnlyFast','slamOn','curiousOn']) if(typeof tune[key]==='boolean') out.tune[key]=tune[key];
    return out;
  }

  if (window.parent !== window && new URLSearchParams(location.search).has('desk-preview')) {
    window.startDeskPreview = hooks => {
      delete window.startDeskPreview;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      const website = document.documentElement.hasAttribute('data-site-preview');
      let suspended=false, presented=false, contextLost=false;
      let scriptedPose=false,previousRigAction=false,petting=false;
      let pendingMotion=null, audition=false, musicDemo=false, agentDemo=false;
      function stopAgentDemo(immediate=true){
        if(agentDemo)hooks.agent('idle',immediate);
        agentDemo=false;
      }
      function stopMusicDemo(immediate=true){
        if(musicDemo && !audition)hooks.music(false,immediate);
        musicDemo=false;
      }
      let idleTimer=0,handle = 0, last = 0, left = 0, elapsed = 0, step = 0, sequence = [];
      function schedule() {
        if (!suspended && !handle && !contextLost && !document.hidden && !K.cat.art.disposed) handle = requestAnimationFrame(paint);
      }
      function paint(stamp) {
        handle = 0;
        if (document.hidden) return;
        const elapsedFrame = (stamp-last)/1000;
        if (elapsedFrame < 1/24) { schedule(); return; }
        last = stamp;
        // Keep the pose on time when rendering is slow. Limit catch-up after a
        // stall and advance the rig in short steps, with only one GPU draw.
        // On replay the previous pose may still be on screen. Show the
        // beginning of the new motion even if the first RAF arrives late.
        const starting = scriptedPose && elapsed < .22;
        const duration = Math.min(elapsedFrame, starting ? .10 : left>0 ? .6 : .15);
        const steps = Math.ceil(duration/.075);
        const dt = duration/steps;
        let advanced = duration;
        for (let i=0; i<steps; i++) {
          elapsed += dt;
          if(pendingMotion && !hooks.returning()){
            const next=pendingMotion;
            pendingMotion=null;
            demo(next,true);
          }
          while (step < sequence.length && sequence[step][0] <= elapsed) sequence[step++][1]();
          // On a slow frame the remaining steps may include the release.
          // Present the actual landing first and resume from that pose.
          if (hooks.advance(dt,scriptedPose||petting)) {
            advanced = (i+1)*dt;
            break;
          }
        }
        hooks.render();
        if (website && !presented && K.cat.art.mesh?.name==='InkPawFullFigure') {
          presented=true;
          send(window.parent,'presented');
        }
        left = Math.max(0,left-advanced);
        if (left > 0 || petting || pendingMotion) schedule();
        else {
          // Pointer motion can start its own short run after a demo. It must
          // not inherit the demo's input lock or its gesture cross-fade.
          scriptedPose=previousRigAction=false;
          sequence.length=0;
          if(audition && !reduced.matches)schedule();
          else if(!reduced.matches)idleTimer=setTimeout(()=>{idleTimer=0;schedule();},110);
        }
      }
      function run(seconds) {
        clearTimeout(idleTimer);idleTimer=0;
        if (!handle) last = performance.now();
        left = Math.max(left,seconds);
        schedule();
      }
      function endStroke() {
        if (!petting) return;
        petting=false;
        hooks.pet(false);
        run(.9);
      }
      function demo(request, recovered=false) {
        const action = typeof request === 'string' ? request : request?.action;
        const rigAction=typeof action==='string' && action.startsWith('inkpaw');
        const custom=['music','typing','pet','curious','wake','drag','space','save','clipboard','knead','feed','play'];
        const stage=action==='agent' && ['thinking','waiting','error','done'].includes(request.state);
        if (!stage && !rigAction && !custom.includes(action) && !hooks.canDemo(action)) return;
        endStroke();
        stopAgentDemo();
        stopMusicDemo();
        const direct=rigAction && previousRigAction && left>0 && !pendingMotion;
        if(!recovered && !direct){
          // A new selection supersedes the waiting one. A seated gesture
          // can overlap a returning paw. A roll or a turn needs its support
          // back first, before the clock for the new gesture starts.
          if(!hooks.releaseDemo(action==='sitting'))hooks.clearDemo();
          else if(hooks.returning()){
            pendingMotion=request;
            scriptedPose=true;previousRigAction=false;
            step=elapsed=left=0;sequence=[];
            last=performance.now();
            run(1);
            return;
          }
        }
        pendingMotion=null;
        previousRigAction=rigAction;
        // An already queued RAF can belong to an older (or stalled) demo.
        last=performance.now();
        left = 0; elapsed = 0; step = 0; sequence = []; scriptedPose=action!=='curious';
        if(stage){
          agentDemo=true;
          // Show the transition from work as well, especially taking off the
          // glasses on completion. Only the isolated preview clock is used.
          hooks.agent('thinking');
          if(request.state!=='thinking')sequence.push([.50,()=>hooks.agent(request.state)]);
          sequence.push([request.state==='thinking'?3.25:4.55,()=>stopAgentDemo(false)]);
          run(request.state==='thinking'?3.8:5.1);
        } else if(rigAction){
          hooks.reaction(action);run(3);
        } else if (action === 'music') {
          musicDemo=true;
          hooks.music(true,false,true);
          sequence.push([7.2,()=>stopMusicDemo(false)]);
          run(8);
        } else if (action === 'typing') {
          // The number pad puts F and J under the same paw. A correction
          // and a slash let both paws type through the normal key router.
          const pattern = ['KeyF','Backspace','KeyD','Slash','KeyG','Space'];
          for (let i=0; i<29; i++) {
            const code = pattern[i%pattern.length], start = i*.152;
            sequence.push([start,()=>hooks.key(code,true)],[start+.065,()=>hooks.key(code,false)]);
          }
          run(5.4);
        } else if (action === 'pet') {
          hooks.pet(true);
          sequence.push([1.0,()=>hooks.pet(false)]);
          run(1.8);
        } else if (action==='save' || action==='clipboard') {
          const keys=action==='save'?['KeyS']:['KeyC','KeyV'];
          // Keep one paw on Ctrl throughout the chord. The other has room
          // to land and lift off the letter before the modifier is released.
          const ctrl=K.keyboard.resolve('ControlRight')?'ControlRight':'ControlLeft';
          hooks.key(ctrl,true);
          keys.forEach((code,i)=>sequence.push([.26+i*.53,()=>hooks.key(code,true)],
            [.56+i*.53,()=>hooks.key(code,false)]));
          sequence.push([action==='save'?.78:1.29,()=>hooks.key(ctrl,false)]);
          run(2.5);
        } else if (action==='space') {
          hooks.key('Space',true);sequence.push([.42,()=>hooks.key('Space',false)]);run(1.25);
        } else if (action==='wake') {
          hooks.reaction('sleeping');
          sequence.push([3.52,()=>hooks.key('KeyJ',true)],[3.60,()=>hooks.key('KeyJ',false)]);
          run(5.8);
        } else if (action==='drag') {
          // A small move starts the reach. Press once the palm has settled,
          // drag in a diagonal and correct the position before letting go.
          hooks.pointer(innerWidth*.4,innerHeight*.5,-2,1);
          sequence.push([.32,()=>hooks.mouseButton(true)]);
          for(const [at,dx,dy] of [[.48,125,70],[.59,105,82],[.71,62,48],[1,-182,-108]]){
            sequence.push([at,()=>hooks.pointer(innerWidth*.5,innerHeight*.5,dx,dy)]);
          }
          sequence.push([1.32,()=>hooks.mouseButton(false)]);
          run(2.1);
        } else if (action==='knead'){
          hooks.reaction('knead');
          sequence.push([4.8,()=>hooks.pet(false)]);
          run(5.8);
        } else if (action!=='curious') {
          hooks.reaction(action,request?.id);
          const duration={push:13,turnaround:8.3,annoy:7,bubble:3.6,yawn:3.1,play:4.6,
            sitting:2,squint:2.3,slowBlink:1.7,tilt:2.1,look:2.5,ear:.7,tail:1.3,
            nudge:3,friendtyping:1.5,swat:1.5,oops:1.8,groom:3.6,smash:2};
          run(duration[action]??10);
        } else {
          // Move the same desk prop and paw that respond to a real pointer.
          for (const [at,dx] of [[0,-200],[.22,430],[.50,-380],[.78,260]]) {
            sequence.push([at,()=>hooks.pointer(innerWidth*(dx>0?.78:.22),innerHeight*.45,dx,dx*.28)]);
          }
          hooks.curious();
          run(2.3);
        }
      }
      window.addEventListener('message',event => {
        if (!from(event,window.parent)) return;
        const {kind,value} = event.data;
        // Website visitors can play the same keyboard as the desktop demo.
        // Only accept physical key codes, never typed text or native events.
        if (website && kind==='visible') {
          suspended=value!==true;
          if (suspended) {
            hooks.release();
            K.sound.purr(0,0);
            clearTimeout(idleTimer);
            cancelAnimationFrame(handle);
            handle=0;
          } else run(.35);
        }
        if (website && !suspended && kind==='key' && typeof value?.down==='boolean' &&
            typeof value.code==='string' && /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(value.code)) {
          if (scriptedPose || sequence.length) {
            stopAgentDemo(false);
            stopMusicDemo();
            pendingMotion=null;
            if(!hooks.releaseDemo())hooks.clearDemo();
            sequence=[]; scriptedPose=previousRigAction=false;
          }
          hooks.key(value.code,value.down,false);
          run(.9);
        }
        if (kind === 'look' && value && typeof value === 'object') {
          const look = appearance(value);
          if (website) {
            look.tune.purrAfter = .5;
            look.tune.purrVolume = 35;
          }
          hooks.look(look);
          if(musicDemo && !look.musicEnabled){
            musicDemo=false;
            if(!audition)hooks.music(false,true);
          }
          // A shop fitting only controls the isolated preview clock. A full
          // settings refresh must neither restart a bar nor end the fitting.
          const trial=value.tryHeadphones===true;
          if(trial!==audition){
            audition=trial;
            hooks.music(trial || musicDemo,true);
          }
          run(audition?5:.35);
        }
        if (kind === 'pointer' && Array.isArray(value) && value.length === 4 && value.every(Number.isFinite)) {
          if(scriptedPose||petting)return;
          hooks.pointer(...value);
          run(.8);
        }
        if (kind === 'pet-down' && Array.isArray(value) && value.length===2 && value.every(Number.isFinite)) {
          if(petting)return;
          const hit=hooks.target(...value);
          if(hit==='lamp'){hooks.toggleLamp();run(5.2);return;}
          if(hit==='press'){hooks.stampType();run(1.7);return;}
          if(!['pet','drag'].includes(hit))return;
          stopAgentDemo();
          pendingMotion=null;
          stopMusicDemo();
          if ((scriptedPose || sequence.length) && !hooks.releaseDemo()) hooks.clearDemo();
          scriptedPose=previousRigAction=false;
          sequence=[]; step=elapsed=left=0;
          petting=true;
          hooks.pet(true,value[0]);
          send(window.parent,'petting');
          run(.9);
        }
        if (kind === 'pet-move' && petting && Number.isFinite(value)) hooks.pet(true,value);
        if (kind === 'pet-up') endStroke();
        if (kind === 'demo') demo(value);
        if (kind === 'reset-demo') {
          stopAgentDemo();
          stopMusicDemo();
          pendingMotion=null;
          endStroke();
          hooks.clearDemo();
          previousRigAction=false;scriptedPose=false; left=0; elapsed=0; step=0; sequence=[];
          run(.25);
        }
      });
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden){endStroke(); if(website) K.sound.purr(0,0);}
        clearTimeout(idleTimer);idleTimer=0;cancelAnimationFrame(handle);handle=0;
        if(!document.hidden)run(.25);
      });
      reduced.addEventListener('change',() => {
        if (!reduced.matches) { run(.2); return; }
        clearTimeout(idleTimer);
        idleTimer=0;
        if (!left && !petting) { cancelAnimationFrame(handle); handle=0; }
      });
      window.addEventListener('resize',()=>run(.15));
      window.addEventListener('inkpaw-desk-art',()=>run(.2));
      // Keep a back-forward cached page usable. If WebGL is reclaimed,
      // wait for Three to restore it before identifying the next live frame.
      const pauseDrawing=()=>{
        endStroke();
        clearTimeout(idleTimer);idleTimer=0;cancelAnimationFrame(handle);handle=0;
        hooks.release();
      };
      K.renderer.domElement.addEventListener('webglcontextlost',event=>{
        if(K.cat.art.disposed)return;
        event.preventDefault();
        contextLost=true;presented=false;
        pauseDrawing();
        if(website)send(window.parent,'context-lost');
      });
      K.renderer.domElement.addEventListener('webglcontextrestored',()=>{
        if(K.cat.art.disposed)return;
        contextLost=false;
        if(website)send(window.parent,'ready');
        run(.35);
      });
      window.addEventListener('pagehide',event=>{
        pauseDrawing();
        if(!event.persisted)hooks.dispose();
      });
      window.addEventListener('pageshow',event=>{if(event.persisted)run(.35);});
      send(window.parent,'ready');
    };
    return;
  }

  const mount = document.getElementById('scene-mount'), pane = document.getElementById('desk-preview');
  const toggle = document.getElementById('preview-toggle');
  if (!mount || !pane || !toggle) return;
  const actions = [...pane.querySelectorAll('[data-preview-action]')];
  const backdrop = pane.querySelector('.scene-stage');
  const dots = [...pane.querySelectorAll('.backdrop-dots [data-bg]')];
  function setBackground(key) {
    if(!backdrop)return;
    backdrop.dataset.bg=dots.some(dot=>dot.dataset.bg===key)?key:'paper';
    for(const dot of dots)dot.setAttribute('aria-pressed',dot.dataset.bg===backdrop.dataset.bg);
  }
  for(const dot of dots)dot.onclick=()=>{
    setBackground(dot.dataset.bg);
    try{localStorage.setItem('inkpaw.preview.background',dot.dataset.bg);}catch{}
  };
  let background;
  try{background=localStorage.getItem('inkpaw.preview.background');}catch{}
  setBackground(background);

  const more = document.getElementById('more-actions'),popover = document.getElementById('more-popover');
  function showMore(visible){
    if(!more || !popover)return;
    more.setAttribute('aria-expanded',visible);
    popover.hidden=!visible;
  }
  if(more) {
    more.onclick=()=>showMore(popover.hidden);
    document.addEventListener('pointerdown',event=>{
      if(!event.target.closest('.more-wrap,#settings-options'))showMore(false);
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!popover.hidden&&!event.target.closest('#settings-options')){
        showMore(false);more.focus();
      }
    });
    document.addEventListener('focusin',event=>{
      if(!event.target.closest('.more-wrap,#settings-options'))showMore(false);
    });
  }
  const narrow = matchMedia('(max-width: 859px)');
  const remembered = {};
  for (const size of ['wide','narrow']) {
    try {
      const stored = localStorage.getItem('inkpaw.preview.'+size);
      if (stored === 'shown' || stored === 'hidden') remembered[size] = stored === 'shown';
    } catch {}
  }
  let frame, ready = false, open = true, latest = {}, lastLook = '', pendingDemo, owned;
  let latestPointer, sentPointer, pointerFrame = 0, strokePointer=null;
  function resetPointer() {
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    latestPointer = sentPointer = null;
  }
  function sendPointer() {
    pointerFrame = 0;
    if (!ready || !frame || !latestPointer) return;
    const rect = frame.getBoundingClientRect();
    const {x,y} = latestPointer;
    if(strokePointer!==null)send(frame.contentWindow,'pet-move',x-rect.left);
    else send(frame.contentWindow,'pointer',[x-rect.left,y-rect.top,x-sentPointer.x,y-sentPointer.y]);
    sentPointer = latestPointer;
  }
  // The iframe stays click-through so looking around never steals the settings field's focus.
  mount.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0)return;
    event.preventDefault();
    if(!ready || !frame || strokePointer!==null)return;
    resetPointer();
    mount.setPointerCapture(event.pointerId);
    strokePointer=event.pointerId;
    const rect=frame.getBoundingClientRect();
    send(frame.contentWindow,'pet-down',[event.clientX-rect.left,event.clientY-rect.top]);
  });
  function releaseStroke(event) {
    if(strokePointer===null || (event?.pointerId!==undefined && event.pointerId!==strokePointer))return;
    const id=strokePointer;
    strokePointer=null;
    resetPointer();
    if(mount.hasPointerCapture(id))mount.releasePointerCapture(id);
    if(ready && frame)send(frame.contentWindow,'pet-up');
  }
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(kind,releaseStroke,true);
  window.addEventListener('pagehide',releaseStroke);
  window.addEventListener('blur',releaseStroke);
  window.addEventListener('pointermove',event => {
    if (!ready || !frame || (strokePointer===null ? event.pointerType==='touch' : strokePointer!==event.pointerId)) return;
    latestPointer = {x:event.clientX,y:event.clientY};
    sentPointer ??= latestPointer;
    if (!pointerFrame) pointerFrame = requestAnimationFrame(sendPointer);
  }, {passive:true});
  window.addEventListener('pointerout',event => { if (!event.relatedTarget) resetPointer(); });
  window.addEventListener('blur',resetPointer);
  const fittingStrip = document.getElementById('preview-fitting');
  let fitting = null, fittingTimer;
  const sizeKey = () => narrow.matches ? 'narrow' : 'wide';
  const expanded = () => Boolean(fitting) || (remembered[sizeKey()] ?? !narrow.matches);
  function publish() {
    if (!frame || !ready) return;
    const look = {musicHeadphones:"phonesRetro",musicPhones:true,wardrobe:"auto",shopDecor:"",deskKit:{},pomodoro:false,...latest};
    if (window.InkLocale?.language) look.language = InkLocale.language;
    if (owned) look.wardrobeOwned = owned;
    if (fitting) {
      const {id,category}=fitting;
      if(category==='edition'){
        const {slot}=fitting;
        const delta=Editions.prefs(id,slot,look.deskKit);
        if(delta.wardrobe)delta.wardrobe=WearSlots.choose(look.wardrobe,id);
        Object.assign(look,delta);
        if(slot==='decor'||slot==='all')look.shopDecor=id;
        // As in the live pet, music replaces a head pin until playback stops.
        if(slot==='phones'){look.tryHeadphones=true;look.musicPhones=true;}
      }
      if (category === 'headphones') {
        look.musicHeadphones=id; look.tryHeadphones=true; look.musicPhones=true;
      }
      if (category === 'outfit') look.wardrobe=WearSlots.choose(look.wardrobe,id);
      if (category === 'decor') look.shopDecor = id;
      if (category === 'clock') { look.deskKit = {...look.deskKit,clock:id}; look.pomodoro = true; }
      look.wardrobeOwned = [...new Set([...(look.wardrobeOwned || []),id])];
    }
    const key = JSON.stringify(look);
    if (key === lastLook) return;
    lastLook = key;
    send(frame.contentWindow,'look',look);
  }
  function manage() {
    const show = expanded();
    pane.hidden = !show;
    pane.closest('.workspace')?.classList.toggle('preview-off', !show);
    toggle.setAttribute('aria-expanded',String(show));
    const text = show ? '收起预览' : '展开预览';
    toggle.setAttribute('aria-label',text);
    const label = toggle.querySelector('.toggle-label');
    if (label) label.textContent = text;
    if (!show || !open || document.hidden) {
      showMore(false);
      releaseStroke();
      resetPointer();
      if (frame) frame.remove();
      frame = null; ready = false; lastLook = ''; pendingDemo = undefined;
      return;
    }
    if (frame) return;
    frame = document.createElement('iframe');
    frame.title = '当前猫咪与桌面实景';
    frame.tabIndex = -1;
    frame.style.pointerEvents = 'none';
    frame.src = new URL('index.html?desk-preview',location.href).href;
    mount.append(frame);
  }
  window.addEventListener('message',event => {
    if (!from(event,frame?.contentWindow)) return;
    if (event.data.kind==='petting' && picker)picker.value='pet';
    if (event.data.kind!=='ready')return;
    ready = true; publish();
    if (pendingDemo) { send(frame.contentWindow,'demo',pendingDemo); pendingDemo=undefined; }
  });
  function setExpanded(shown) {
    const size = sizeKey();
    remembered[size] = shown;
    try { localStorage.setItem('inkpaw.preview.'+size, shown ? 'shown' : 'hidden'); } catch {}
    manage();
  }
  function finishFitting(refresh = true) {
    clearTimeout(fittingTimer);
    if (!fitting) return;
    if (fitting.category === 'food' || fitting.category === 'toy') {
      if (frame && ready) send(frame.contentWindow,'reset-demo');
      pendingDemo = undefined;
    }
    fitting = null;
    if (fittingStrip) fittingStrip.hidden = true;
    document.dispatchEvent(new Event('inkpaw-fitting-change'));
    if (refresh) { manage(); publish(); }
  }
  toggle.addEventListener('click',() => {
    const shown = !expanded();
    if (!shown) finishFitting(false);
    setExpanded(shown);
  });
  document.getElementById('finish-fitting')?.addEventListener('click',finishFitting);
  document.addEventListener('inkpaw-shop-leave', finishFitting);
  document.addEventListener('inkpaw-shop-try',event => {
    const item = event.detail;
    if (!item || !['food','toy','decor','outfit','clock','headphones','edition'].includes(item.category) || typeof item.id !== 'string') return;
    finishFitting(false);
    fitting = {id:item.id,category:item.category};
    if(item.category==='edition')fitting.slot=item.slot;
    if (fittingStrip) fittingStrip.hidden = false;
    document.dispatchEvent(new Event('inkpaw-fitting-change'));
    if (item.category==='outfit' || item.category==='headphones') {
      // Clear any reach towards the shelf so the garment is visible at first.
      releaseStroke(); resetPointer(); pendingDemo=undefined;
      if(frame && ready)send(frame.contentWindow,'reset-demo');
    }
    manage(); publish();
    if (item.category === 'food' || item.category === 'toy') {
      showDemo({action:item.category === 'food'?'feed':'play',id:item.id});
      fittingTimer = setTimeout(finishFitting,6000);
    }
  });
  function showDemo(request) {
    if (!frame) return;
    releaseStroke();
    const id=typeof request==='string'?request:request?.action;
    if(picker && [...picker.options].some(option=>option.value===id && !option.hidden))picker.value=id;
    if (ready) send(frame.contentWindow,'demo',request);
    else pendingDemo = request;
  }
  const picker=document.getElementById('preview-motion');
  const sourceLabel=button=>window.InkLocale?.sourceLabel(button)||button.textContent.trim();
  // Retain source labels so changing species and language is reversible.
  const anatomyLabels={
    dog:{
      knead:/*i18n*/ '交替踏爪', inkpawTail:/*i18n*/ '摇尾巴', play:/*i18n*/ '拍网球',
    },
    whale:{
      knead:/*i18n*/ '轻拍桌面', inkpawLift:/*i18n*/ '抬起左手', inkpawTail:/*i18n*/ '轻摆尾鳍',
      ear:/*i18n*/ '轻抖耳鳍', tail:/*i18n*/ '甩动尾鳍', groom:/*i18n*/ '手背蹭脸',
      sleeping:/*i18n*/ '枕臂入睡', swat:/*i18n*/ '伸手轻拍', space:/*i18n*/ '尾鳍按空格',
      play:/*i18n*/ '拍毛线球',
    },
  };
  let demoSpecies;
  const demoLabels=[];
  function labelDemos(species){
    if(species===demoSpecies)return;
    demoSpecies=species;
    for(const [node,id,base] of demoLabels)node.textContent=anatomyLabels[species]?.[id]||base;
  }
  if(picker){
    const add=(id,label,species)=>{
      if([...picker.options].some(option=>option.value===id))return;
      const option=new Option(label,id);
      if(species)option.dataset.forAnimal=species;
      picker.add(option);
    };
    for(const button of actions)add(button.dataset.previewAction,sourceLabel(button));
    for(const [id,label,species] of [
      ['smash','摔键盘'],['groom','洗脸'],['stretch','伸懒腰'],['drink','喝水'],
      ['snack','吃小鱼干','cat'],['krill','磷虾干','whale'],['chew','啃骨头饼干','dog'],
      ['resting','趴着歇会儿'],['sidelying','侧身蜷睡'],['sleeping','枕爪入睡'],
      ['inkpawListen','侧耳倾听'],['inkpawLift','抬起左爪'],['inkpawLook','抬头仰望'],['inkpawTail','卷尾轻摆'],
      ['board','霸占键盘'],['knead','呼噜踩奶'],['nag','提醒休息'],
      ['sitting','端坐'],['drag','握住并拖动鼠标'],['wake','睡醒起身'],
      ['squint','眯眼'],['slowBlink','慢眨眼'],['tilt','歪头'],['look','四处张望'],['ear','抖耳朵'],
      ['tail','轻甩尾尖'],['nudge','轻敲键盘'],['friendtyping','跟着敲键'],['swat','伸爪轻拍'],
      ['oops','敲错键'],['space','尾巴按空格'],['save','保存时点头'],['clipboard','复制和粘贴'],['play','扑玩具'],['music','听歌陪伴']])add(id,label,species);
    const play=()=>showDemo(picker.value==='play'?{action:'play',id:demoSpecies==='dog'?'tennisBall':'yarn'}:picker.value);
    picker.addEventListener('change',play);
    document.getElementById('replay-motion').addEventListener('click',play);
  }
  for(const node of picker?.options||[]){
    const id=node.value;
    if(anatomyLabels.dog[id]||anatomyLabels.whale[id])demoLabels.push([node,id,sourceLabel(node)]);
  }
  for(const button of document.querySelectorAll('[data-agent-preview]')){
    button.addEventListener('click',()=>{
      if(!frame)setExpanded(true);
      showDemo({action:'agent',state:button.dataset.agentPreview});
    });
  }
  document.getElementById('demo-music')?.addEventListener('click',()=>{
    if(!frame)setExpanded(true);
    showDemo('music');
  });
  for (const button of actions) button.addEventListener('click',() => showDemo(button.dataset.previewAction));
  document.addEventListener('inkpaw-shop-demo', event => {
    const item = event.detail;
    if(item?.action==='drink')showDemo('drink');
    if (item && ['feed','play'].includes(item.action) && typeof item.id === 'string') showDemo(item);
  });
  narrow.addEventListener('change',manage);
  document.addEventListener('visibilitychange',manage);
  document.addEventListener('ink-language',publish);
  window.inkPreview = {
    finishFitting,
    get fitting() { return fitting; },
    sync(settings) {
      const next = appearance(settings||{});
      const accepted = fitting && ((fitting.category === 'outfit' && (next.wardrobe === fitting.id || next.wardrobe!==latest.wardrobe)) ||
        (fitting.category === 'headphones' && next.musicHeadphones!==latest.musicHeadphones) ||
        (fitting.category === 'decor' && next.shopDecor === fitting.id) ||
        (fitting.category === 'clock' && next.deskKit?.clock === fitting.id));
      latest=next;
      const musicOption=picker?.querySelector('option[value="music"]');
      if(musicOption){
        musicOption.disabled=!next.musicEnabled;
        if(musicOption.disabled && musicOption.selected)picker.selectedIndex=0;
      }
      const family=CatProfiles.speciesOf(next);
      const animals={cat:family==='cat',dog:family==='dog',whale:['whale','whalegirl'].includes(family)};
      labelDemos(animals.whale?'whale':family);
      for(const option of picker?.options || [])if(option.dataset.forAnimal)option.hidden=!animals[option.dataset.forAnimal];
      if(picker?.selectedOptions[0]?.hidden)picker.selectedIndex=0;
      if (accepted) finishFitting(); else publish();
    },
    setOwned(ids) { if (Array.isArray(ids)) {owned=ids.filter(id=>typeof id==='string'); publish();} },
    setOpen(value) { open=!!value; if (!open) finishFitting(); manage(); },
  };
  if (typeof care === 'object' && care) window.inkPreview.sync(care);
  manage();
})();
