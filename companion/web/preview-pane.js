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
  const fields = ['language','coat','style','custom','eye','hair','pattern','shine','gloves','whiskers','blush','collar',
    'cable','board','deskKit','deskColors','pomodoro','cup','opacity','wardrobe','festival','wardrobeOwned','shopDecor','privacy'];
  function appearance(input = {}) {
    const out = {};
    for (const field of fields) if (Object.prototype.hasOwnProperty.call(input,field)) out[field] = input[field];
    const tune = input.tune || {};
    out.tune = {};
    for (const key of ['clockSize','mouseGain','typeRate','mashKeys','crossAt','calmRate','wakeAnnoy']) if (Number.isFinite(tune[key])) out.tune[key] = tune[key];
    for(const key of ['catMouse','annoyOn','slamOnlyFast','slamOn']) if(typeof tune[key]==='boolean') out.tune[key]=tune[key];
    return out;
  }

  if (window.parent !== window && new URLSearchParams(location.search).has('desk-preview')) {
    window.startDeskPreview = hooks => {
      delete window.startDeskPreview;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      let scriptedPose=false,previousRigAction=false;
      let idleTimer=0,handle = 0, last = 0, left = 0, elapsed = 0, step = 0, sequence = [];
      function schedule() {
        if (!handle&&!document.hidden) handle = requestAnimationFrame(paint);
      }
      function paint(stamp) {
        handle = 0;
        if (document.hidden) return;
        const elapsedFrame = (stamp-last)/1000;
        if (elapsedFrame < 1/24) { schedule(); return; }
        last = stamp;
        // Keep the pose on time when rendering is slow. Limit catch-up after a
        // stall and advance the rig in short steps, with only one GPU draw.
        const duration = Math.min(elapsedFrame,left>0 ? .6 : .15);
        const steps = Math.ceil(duration/.075);
        const dt = duration/steps;
        for (let i=0; i<steps; i++) {
          elapsed += dt;
          while (step < sequence.length && sequence[step][0] <= elapsed) sequence[step++][1]();
          hooks.advance(dt);
        }
        hooks.render();
        left = Math.max(0,left-duration);
        if (left > 0) schedule();
        else if(!reduced.matches)idleTimer=setTimeout(()=>{idleTimer=0;schedule();},110);
      }
      function run(seconds) {
        clearTimeout(idleTimer);idleTimer=0;
        if (!handle) last = performance.now()-42;
        left = Math.max(left,seconds);
        schedule();
      }
      function demo(request) {
        const action = typeof request === 'string' ? request : request?.action;
        const rigAction=typeof action==='string' && action.startsWith('inkpaw');
        if (!rigAction && !['typing','pet','curious','bubble','annoy','turnaround','yawn','push','feed','play','drink','snack','chew','resting','sidelying','stretch','sleeping'].includes(action)) return;
        if(!rigAction || !previousRigAction || left<=0)hooks.clearDemo();
        previousRigAction=rigAction;
        left = 0; elapsed = 0; step = 0; sequence = []; scriptedPose=rigAction || ['push','feed','drink','snack','chew','resting','sidelying','sleeping','stretch'].includes(action);
        if(rigAction){
          hooks.reaction(action);run(3);
        } else if (action === 'typing') {
          const pattern = ['KeyF','KeyJ','KeyH','KeyD','KeyL','Space'];
          for (let i=0; i<54; i++) {
            const code = pattern[i%pattern.length], start = i*.08;
            sequence.push([start,()=>hooks.key(code,true)],[start+.065,()=>hooks.key(code,false)]);
          }
          run(9);
        } else if (action === 'pet') {
          hooks.pet(true);
          sequence.push([1.0,()=>hooks.pet(false)]);
          run(1.8);
        } else if (['bubble','annoy','turnaround','yawn','push','feed','play','drink','snack','chew','resting','sidelying','stretch','sleeping'].includes(action)) {
          hooks.reaction(action,request?.id);
          run(action === 'push' ? 13 : action === 'turnaround' ? 8.3 : action === 'annoy' ? 7 : action === 'bubble' ? 3.6 : action === 'yawn' ? 3.1 : action==='play'?4.6:10);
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
        if (kind === 'look' && value && typeof value === 'object') {
          hooks.look(appearance(value));
          run(.35);
        }
        if (kind === 'pointer' && Array.isArray(value) && value.length === 4 && value.every(Number.isFinite)) {
          if(scriptedPose && left>0)return;
          hooks.pointer(...value);
          run(.8);
        }
        if (kind === 'demo') demo(value);
        if (kind === 'reset-demo') {
          hooks.clearDemo();
          previousRigAction=false;scriptedPose=false; left=0; elapsed=0; step=0; sequence=[];
          run(.25);
        }
      });
      document.addEventListener('visibilitychange',()=>{
        clearTimeout(idleTimer);idleTimer=0;cancelAnimationFrame(handle);handle=0;
        if(!document.hidden)run(.25);
      });
      reduced.addEventListener('change',() => {
        if (!reduced.matches) { run(.2); return; }
        clearTimeout(idleTimer);
        idleTimer=0;
        if (!left) { cancelAnimationFrame(handle); handle=0; }
      });
      window.addEventListener('resize',()=>run(.15));
      window.addEventListener('inkpaw-desk-art',()=>run(.2));
      window.addEventListener('pagehide',() => {
        clearTimeout(idleTimer);cancelAnimationFrame(handle); handle=0; hooks.release(); hooks.dispose();
      },{once:true});
      send(window.parent,'ready');
    };
    return;
  }

  const mount = document.getElementById('scene-mount'), pane = document.getElementById('desk-preview');
  const toggle = document.getElementById('preview-toggle');
  if (!mount || !pane || !toggle) return;
  const actions = [...pane.querySelectorAll('[data-preview-action]')];
  const narrow = matchMedia('(max-width: 859px)');
  const remembered = {};
  for (const size of ['wide','narrow']) {
    try {
      const stored = localStorage.getItem('inkpaw.preview.'+size);
      if (stored === 'shown' || stored === 'hidden') remembered[size] = stored === 'shown';
    } catch {}
  }
  let frame, ready = false, open = true, latest = {}, lastLook = '', pendingDemo, owned;
  let latestPointer, sentPointer, pointerFrame = 0;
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
    send(frame.contentWindow,'pointer',[x-rect.left,y-rect.top,x-sentPointer.x,y-sentPointer.y]);
    sentPointer = latestPointer;
  }
  // The iframe stays click-through so looking around never steals the settings field's focus.
  window.addEventListener('pointermove',event => {
    if (!ready || !frame || event.pointerType === 'touch') return;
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
    const look = {wardrobe:"auto",shopDecor:"",deskKit:{},pomodoro:false,...latest};
    if (window.InkLocale?.language) look.language = InkLocale.language;
    if (owned) look.wardrobeOwned = owned;
    if (fitting) {
      const {id,category}=fitting;
      if (category === 'outfit') look.wardrobe = id;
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
    if (!from(event,frame?.contentWindow) || event.data.kind !== 'ready') return;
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
    if (!item || !['food','toy','decor','outfit','clock'].includes(item.category) || typeof item.id !== 'string') return;
    finishFitting(false);
    fitting = {id:item.id,category:item.category};
    if (fittingStrip) fittingStrip.hidden = false;
    manage(); publish();
    if (item.category === 'food' || item.category === 'toy') {
      showDemo({action:item.category === 'food'?'feed':'play',id:item.id});
      fittingTimer = setTimeout(finishFitting,6000);
    }
  });
  function showDemo(request) {
    if (!frame) return;
    if (ready) send(frame.contentWindow,'demo',request);
    else pendingDemo = request;
  }
  for(const b of document.querySelectorAll('[data-animal][data-test],[data-test="stretch"]'))
    b.addEventListener('click',()=>showDemo(b.dataset.test));
  for (const button of actions) button.addEventListener('click',() => showDemo(button.dataset.previewAction));
  document.addEventListener('inkpaw-shop-demo', event => {
    const item = event.detail;
    if (item && ['feed','play'].includes(item.action) && typeof item.id === 'string') showDemo(item);
  });
  narrow.addEventListener('change',manage);
  document.addEventListener('visibilitychange',manage);
  document.addEventListener('ink-language',publish);
  window.inkPreview = {
    sync(settings) {
      const next = appearance(settings||{});
      const accepted = fitting && ((fitting.category === 'outfit' && next.wardrobe === fitting.id) ||
        (fitting.category === 'decor' && next.shopDecor === fitting.id) ||
        (fitting.category === 'clock' && next.deskKit?.clock === fitting.id));
      latest=next;
      const family=next.coat==='custom'?next.custom?.species:undefined;
      const isCat=(!family || family==='cat') && !['spaniel','deepseekChan'].includes(next.coat==='custom'?next.custom?.silhouette:next.coat);
      for(const button of document.querySelectorAll('[data-test="turnaround"],[data-preview-action="turnaround"]'))button.hidden=!isCat;
      const isDog=family==='dog' || (next.coat==='custom'?next.custom?.silhouette:next.coat)==='spaniel';
      const animals={both:isCat||isDog,cat:isCat,dog:isDog,
        inkpaw:(next.coat||'inkpaw')==='inkpaw' && next.hair!=='long' && next.pattern!=='tabby'};
      for(const button of document.querySelectorAll('[data-animal]'))button.hidden=!animals[button.dataset.animal];
      if (accepted) finishFitting(); else publish();
    },
    setOwned(ids) { if (Array.isArray(ids)) {owned=ids.filter(id=>typeof id==='string'); publish();} },
    setOpen(value) { open=!!value; if (!open) finishFitting(); manage(); },
  };
  if (typeof care === 'object' && care) window.inkPreview.sync(care);
  manage();
})();
