const ASSETS = {
  idle: 'assets/hero-idle.png',
  ...Object.fromEntries(['music','thinking','waiting','error','done','sweater','raincoat','private','peek',...Editions.ids]
    .map(id=>[id,'assets/pose-'+id+'.png'])),
  typing: 'assets/pose-typing.png',
  pet: 'assets/pose-pet.png',
  curious: 'assets/pose-curious.png',
  turn: 'assets/pose-turn.png',
  yawn: 'assets/pose-yawn.png',
  radio: 'assets/pose-radio.png',
  vinyl: 'assets/pose-vinyl.png',
  sleeper: 'assets/pose-sleeper.png',
  soda: 'assets/pose-soda.png',
  reef: 'assets/pose-reef.png',
  rover: 'assets/pose-rover.png'
};
const PORTRAIT = 'portraits/';

const DESK_KITS = {
  radio:   { img: ASSETS.radio,   mood: PORTRAIT + 'desk-set-radio.png',   swatches: ['#f7ecd0','#8fc1ac','#ee8655','#315951'], key: 'kRadio',   descKey: 'kRadioFull' },
  vinyl:   { img: ASSETS.vinyl,   mood: PORTRAIT + 'desk-set-vinyl.png',   swatches: ['#ffe7cc','#e99b91','#a63447','#733445'], key: 'kVinyl',   descKey: 'kVinylFull' },
  sleeper: { img: ASSETS.sleeper, mood: PORTRAIT + 'desk-set-sleeper.png', swatches: ['#efe0b9','#476274','#d99e4f','#22384a'], key: 'kSleeper', descKey: 'kSleeperFull' },
  soda:    { img: ASSETS.soda,    mood: PORTRAIT + 'desk-set-soda.png',    swatches: ['#fff0a9','#a6d294','#ff9551','#3f8575'], key: 'kSoda',    descKey: 'kSodaFull' },
  reef:    { img: ASSETS.reef,    mood: PORTRAIT + 'desk-set-reef.png',    swatches: ['#c8efea','#559bab','#f78e79','#244c64'], key: 'kReef',    descKey: 'kReefFull' },
  rover:   { img: ASSETS.rover,   mood: PORTRAIT + 'desk-set-rover.png',   swatches: ['#dbe2e3','#667a90','#ffa440','#293443'], key: 'kRover',   descKey: 'kRoverFull' }
};

const classicIds=Object.keys(DESK_KITS);
for(const id of Editions.ids){
  const d=Editions.designs[id],key='k'+id[0].toUpperCase()+id.slice(1);
  DESK_KITS[id]={img:ASSETS[id],mood:PORTRAIT+'desk-set-'+id+'.png',swatches:[d.top,d.modifier,d.accent,d.case],key};
}
const agentActions=['thinking','waiting','error','done'];
const mark=featureBook.mark;
let curLang = 'zh-CN';
let totalDownloads;
function renderDownloadCount() {
  const counter = document.getElementById('download-count');
  if (!Number.isSafeInteger(totalDownloads) || totalDownloads < 100) return;
  const formatted = new Intl.NumberFormat(curLang).format(totalDownloads);
  counter.querySelector('span').textContent = DICT[curLang].totalDownloads.replace('{count}',formatted);
  counter.hidden = false;
}
let curStory = 0;
let curDeskKit = 'moon';
let storyAction='music';

const playCard = document.getElementById('play-card');
const heroImg = document.getElementById('hero-pet-img');
const fallbackPet = document.getElementById('fallback-pet');
const floatKey = document.getElementById('float-key');

function toast(msg) {
  const popup = document.getElementById('toast');
  popup.textContent=msg;popup.classList.add('show');
  clearTimeout(popup.timer);popup.timer=setTimeout(()=>popup.classList.remove('show'),2000);
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    if (document.getElementById('workshop').open) document.getElementById('work-status').textContent = DICT[curLang].copied;
    else toast(DICT[curLang].copied);
  } catch {
    window.prompt(DICT[curLang].copy, text);
  }
}
for (const button of document.querySelectorAll('[aria-controls$="-drawer"]')) {
  const drawer = document.getElementById(button.getAttribute('aria-controls'));
  button.onclick = () => {
    drawer.hidden = !drawer.hidden;
    button.setAttribute('aria-expanded', String(!drawer.hidden));
  };
}

/* Light / Dark Theme Switch (宣纸浅色 ↔ 夜砚深色) */
function toggleTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme === 'dark';
  root.dataset.theme = dark ? 'light' : 'dark';
  document.getElementById('theme-ico').innerHTML = `<use href="${dark ? '#i-moon' : '#i-sun'}"/>`;
  remember('theme',root.dataset.theme);
  // Gently sync the desktop diorama wallpaper to match user's mood
  const wall = dark ? 'paper' : 'forest';
  setWall(wall, document.querySelector('[data-wall-id='+wall+']'));
}

/* 5-Language Dropdown */
function toggleLangMenu(e) {
  menu(false);
  e.stopPropagation();
  const m = document.getElementById('lang-menu');
  const open = m.hidden;
  m.hidden = !open;
  document.getElementById('lang-trigger').setAttribute('aria-expanded', String(open));
}
document.addEventListener('click', () => {
  menu(false);
  document.getElementById('lang-menu').hidden = true;
  document.getElementById('lang-trigger').setAttribute('aria-expanded', 'false');
});

function setLang(code) {
  curLang = code;
  renderDownloadCount();
  const L = DICT[code];
  document.documentElement.lang = code;
  document.getElementById('lang-label').textContent = L.label;
  document.getElementById('lang-trigger').setAttribute('aria-label',L.label);
  document.getElementById('hero-h1').innerHTML = L.h1;
  document.querySelectorAll('.lang-opt').forEach(b => b.classList.toggle('on', b.dataset.lang === code));
  document.querySelectorAll('[data-t]').forEach(el => {
    const k = el.dataset.t;
    if (L[k] !== undefined) el.textContent = L[k];
  });
  document.querySelectorAll('[data-label]').forEach(el=>el.setAttribute('aria-label',L[el.dataset.label]));
  featureBook.localize(code);
  localizeKits();
  renderStoryText();
  renderDeskMeta();
  for(const preview of [hero,theater,studio])preview.sync();
  document.title = 'InkPaw · ' + document.getElementById('hero-h1').textContent;
  document.getElementById('theme-btn').title = L.theme;
  playCard.setAttribute('aria-label',L.actPet);
  document.querySelector('.hero-pills').setAttribute('aria-label',L.playHint);
  document.querySelectorAll('.wdot').forEach((b,i)=>b.title=L.walls[i]);
  document.getElementById('lang-trigger').setAttribute('aria-expanded','false');
  document.getElementById('menu-btn').setAttribute('aria-label',L.menu);

  document.getElementById('lang-menu').hidden = true;
}

/* Hero Actions */
function playAction(act, btn) {
  document.querySelectorAll('[data-act]').forEach(b => mark(b,b===btn));
  hero.demo(act);
  heroImg.src = ASSETS[act] || ASSETS.idle;
}
function petHero() {
  playAction('pet', document.querySelector('[data-act="pet"]'));
  fallbackPet.classList.add('bounce');
  setTimeout(() => fallbackPet.classList.remove('bounce'), 200);
}
/* Section 2: Desktop Diorama */
function setWall(w, btn) {
  document.getElementById('diorama').dataset.wall = w;
  document.querySelectorAll('.wdot').forEach(b => mark(b,b===btn));
}
function setDioState(st, btn) {
  btn.parentElement.querySelectorAll('.pill').forEach(b => mark(b,b===btn));
  const pet = document.getElementById('dio-pet');
  const img = document.getElementById('dio-pet-img');
  pet.classList.toggle('hidden-pet', st === 'hide');
  pet.classList.toggle('edge-pet',st==='peek');
  img.src = ASSETS[st] || DESK_KITS[curDeskKit].img;
  const label=document.querySelector('.dio-c1 span');
  label.dataset.t=({peek:'peekCaption',private:'coverCaption',hide:'hideCaption'})[st]||'dioC1';
  label.textContent=DICT[curLang][label.dataset.t];
}

/* Section 3: Theater */
function renderStoryText() {
  const L=DICT[curLang], [title,note]=L.stories[curStory];
  const selected={thinking:L.cueThink,waiting:L.cueWait,error:L.cueError,done:L.cueDone,
    sweater:L.knit,raincoat:L.coat,curious:L.actLook,turn:L.actTurn,yawn:L.actYawn};
  document.getElementById('theater-title').textContent=title;
  document.getElementById('theater-note').textContent=selected[storyAction] || note;
}
function pickStory(action) {
  storyAction=action;
  curStory=action==='music'?0:agentActions.includes(action)?1:['sweater','raincoat'].includes(action)?2:3;
  const screen = document.getElementById('theater-bg');
  if(matchMedia('(max-width: 960px)').matches && screen.getBoundingClientRect().top<80){
    screen.scrollIntoView({block:'start',behavior:'instant'});
  }
  document.querySelectorAll('.story-item').forEach((btn,i)=>{
    mark(btn,i===curStory);
    btn.closest('.story-block').classList.toggle('on',i===curStory);
  });
  document.querySelectorAll('[data-cue]').forEach(btn=>mark(btn,btn.dataset.cue===action));
  theater.look('classic',{musicHeadphones:document.getElementById('phone-pick').value,
    wardrobe:curStory===2?action:'none',musicDisplay:'lyrics'});
  theater.demo(curStory===2?'idle':action);
  document.getElementById('theater-img').src=ASSETS[action];
  renderStoryText();
}

/* Section 4: In-Place Desk Kit Studio */
// Both series use the same tile, image crop, selection badge and text slots.
const kitCards = new Map();
function mountKits(series,ids) {
  const root=document.getElementById(series);
  const template=document.getElementById('kit-card');
  for(const id of ids){
    const button=template.content.firstElementChild.cloneNode(true);
    button.dataset.dkit=id;
    button.querySelector('img').src=DESK_KITS[id].mood;
    root.append(button);
    kitCards.set(id,button);
  }
}
function localizeKits(){
  for(const [id,button] of kitCards){
    const design=Editions.designs[id],key=DESK_KITS[id].key;
    const title=design?featureBook.translate(design.name):DICT[curLang][key];
    const subtitle=DICT[curLang][key+'D'];
    button.querySelector('strong').textContent=title;
    button.querySelector('small').textContent=subtitle;
    button.title=title+' · '+subtitle;
  }
}
function renderDeskMeta() {
  const k = DESK_KITS[curDeskKit];
  const L = DICT[curLang];
  const design=Editions.designs[curDeskKit];
  document.getElementById('desk-stage-name').textContent = design?featureBook.translate(design.name):L[k.key];
  document.getElementById('desk-stage-desc').textContent = design?featureBook.translate(design.detail):L[k.descKey];
}
function selectDeskKit(id, btn) {
  curDeskKit = id;
  studio.look(id);
  document.querySelectorAll('.kit-btn').forEach(b => mark(b,b===btn));
  const k = DESK_KITS[id];
  const preview = document.getElementById('desk-preview');
  preview.dataset.kit = id;
  preview.classList.add('swapping');
  document.getElementById('desk-3d-img').src = k.img;
  document.getElementById('desk-mood-img').src = k.mood;
  document.getElementById('desk-swatches').innerHTML = k.swatches.map(c => `<i style="background:${c}"></i>`).join('');
  if (document.querySelector('[data-t=dioWork]').classList.contains('on')) {
    document.getElementById('dio-pet-img').src = k.img;
  }
  renderDeskMeta();
  setTimeout(() => preview.classList.remove('swapping'), 170);
}

function series(name,btn){
  document.querySelectorAll('[data-series]').forEach(b=>{
    mark(b,b===btn);
    document.getElementById(b.dataset.series).hidden=b!==btn;
  });
  const first=document.querySelector('#'+name+' [data-dkit]');
  selectDeskKit(first.dataset.dkit,first);
}

// Never start a cold WebGL context in the middle of a wheel or touch gesture.
// Each visible scene owns at most one pending start. A pass-through scroll
// keeps the still and cancels the work before loading the iframe.
let lastScroll = -Infinity;
let touching = false;
function noteTouch(event) {
  touching = event.touches.length>0;
  lastScroll = performance.now();
}
for (const type of ['touchstart','touchend','touchcancel']) {
  window.addEventListener(type,noteTouch,{passive:true});
}
function whenReading(element, start, margin='0px') {
  let timer;
  const quiet = matchMedia('(pointer:coarse)').matches ? 320 : 160;
  function tryStart() {
    const wait = touching ? quiet : quiet - (performance.now()-lastScroll);
    if (wait>0) { timer=setTimeout(tryStart,wait); return; }
    observer.disconnect();
    start();
  }
  const observer = new IntersectionObserver(entries=>{
    clearTimeout(timer);
    if (entries.at(-1).isIntersecting) timer=setTimeout(tryStart,quiet);
  },{rootMargin:margin});
  observer.observe(element);
}

// Only the packaged preview may receive events. The poster stays visible
// until the GLB is loaded and a real frame has rendered.
function stage(id, initialKit, initialAction) {
  const frame = document.getElementById(id);
  const card = frame.parentElement;
  const channel = 'inkpaw.desk-preview.v1';
  let ready = false, presented = false, visible = false;
  let kit = initialKit, action = initialAction, options={};
  function send(kind, value) {
    if (ready) frame.contentWindow.postMessage({channel, kind, value}, location.origin);
  }
  function look(name,extras={}) {
    kit=name;options=extras;
    const prefs={coat:'inkpaw',collar:'red',wardrobe:'none',festival:false,privacy:false,
      language:curLang==='zh-CN'?'zh':curLang,
      musicPhones:true,musicEnabled:true,musicDisplay:'notes',musicHeadphones:'phonesMint',
      wardrobeOwned:['sweater','raincoat',...featureBook.ids]};
    if(typeof kit==='object'){
      send('look',{...prefs,...InkDesk.prefs(kit)});
      return;
    }
    const ornament={sleeper:'signal',soda:'pinwheel',reef:'jelly'}[kit] || 'none';
    send('look',{...prefs,board:kit,deskKit:{keyboard:kit,mouse:kit,cupStyle:kit,ornament},...extras});
  }
  function demo(name) {
    action = name;
    if (!presented) return;
    if (name === 'idle') send('reset-demo');
    else if(agentActions.includes(name))send('demo',{action:'agent',state:name});
    else send('demo', name === 'turn' ? 'turnaround' : name);
  }
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || e.data?.channel !== channel) return;
    if (e.data.kind === 'context-lost') {
      card.classList.remove('webgl-live');
      ready = presented = false;
      return;
    }
    if (e.data.kind === 'ready') {
      ready = true;
      send('visible',visible);
      look(kit,options);
    }
    if (e.data.kind === 'presented') {
      presented = true;
      card.classList.add('webgl-live');
      if (action) demo(action);
    }
  });
  if (supports3D) {
    const start = ()=>{ frame.src = 'companion/web/index.html?desk-preview'; };
    const defer = id==='story-frame' || id==='desk-frame';
    if (defer) whenReading(card,start);
    const observer = new IntersectionObserver(entries=>{
      visible = entries.at(-1).isIntersecting;
      if (visible && !defer && !frame.hasAttribute('src')) start();
      send('visible',visible);
    });
    observer.observe(card);
  }
  return {look, demo, send, sync(){if(ready)look(kit,options);},get active() {return presented && visible;}};
}

const supports3D = (() => {
  if (!/^https?:$/.test(location.protocol)) return false;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
})();
if (supports3D) whenReading(document.getElementById('press'),featureBook.loadPress,'240px');
const hero = stage('live-frame','classic');
const theater = stage('story-frame','classic',matchMedia('(prefers-reduced-motion: reduce)').matches ? null : 'music');
theater.look('classic',{musicDisplay:'lyrics'});
const studio = stage('desk-frame',curDeskKit);

let pointerFrame = 0;
window.addEventListener('pointermove', e => {
  if (!hero.active || pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    const r = document.getElementById('live-frame').getBoundingClientRect();
    hero.send('pointer',[e.clientX-r.left,e.clientY-r.top,e.movementX,e.movementY]);
  });
});
playCard.addEventListener('keydown', e => {
  if (['Enter','Space'].includes(e.code)) {
    e.preventDefault();
    petHero();
  }
});
const pressed = new Set();
window.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing || e.repeat || e.metaKey || e.ctrlKey || e.altKey ||
      e.target.closest('input,textarea,select,[contenteditable]') ||
      (e.target.closest('button,a,summary') && ['Space','Enter'].includes(e.code)) ||
      !/^(Key[A-Z]|Digit\d|Numpad\d|Space|Enter|Backspace|Arrow(Up|Down|Left|Right)|Comma|Period|Slash|Semicolon|Quote|Minus|Equal)$/.test(e.code)) return;
  const r = playCard.getBoundingClientRect();
  if (r.bottom < 0 || r.top >= innerHeight) return;
  if (hero.active) {
    pressed.add(e.code);
    hero.send('key',{code:e.code,down:true});
  } else {
    floatKey.textContent = e.code.replace(/^(Key|Digit)/,'');
    floatKey.classList.add('pop');
    clearTimeout(floatKey.timer);
    floatKey.timer = setTimeout(()=>floatKey.classList.remove('pop'),320);
  }
});
function release(code) {
  if (pressed.delete(code)) hero.send('key',{code,down:false});
}
window.addEventListener('keyup', e=>release(e.code));
window.addEventListener('blur', ()=>pressed.forEach(release));

// Reveal only once. Navigation and keyboard focus take precedence over delays.
function setupReveals() {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const jumped = new WeakSet();
  let observer;
  function show(node, animate) {
    observer?.unobserve(node);
    node.classList.toggle('is-landing', animate);
    node.classList.add('is-shown');
  }
  function register(node) {
    if (!observer || jumped.has(node.closest('section'))) show(node,false);
    else observer.observe(node);
  }
  function stagger(node,index) {
    node.style.setProperty('--stagger', Math.min(240,index*45)+'ms');
  }
  function registerGroup(group) {
    group.querySelectorAll(':scope > :not(template)').forEach((node,index)=>{
      node.dataset.reveal = '';
      stagger(node,index);
      register(node);
    });
  }
  function jump(hash) {
    const target = hash==='#top' ? document.querySelector('.hero') :
      document.getElementById(hash.slice(1))?.closest('section');
    if (!target) return;
    // Smooth anchors can traverse a whole screen faster than one fade.
    // Read the route before writing, and leave unvisited sections untouched.
    const end = target.getBoundingClientRect().top;
    const route = [...document.querySelectorAll('body > section')].filter(section=>{
      if (section===target) return true;
      const r=section.getBoundingClientRect();
      return end>0 ? r.bottom>0 && r.top<end : r.top<innerHeight && r.top>end;
    });
    for (const section of route) {
      jumped.add(section);
      section.querySelectorAll('[data-reveal]').forEach(node=>show(node,false));
    }
  }
  if (!reduce.matches && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries=>{
      // Only siblings entering together share a delay. A new row entering
      // on the next swipe should never wait for rows already on screen.
      const batch = new Map();
      for (const {target,intersectionRatio} of entries) {
        if (intersectionRatio < .12 || target.classList.contains('is-shown')) continue;
        const group = target.parentElement;
        if (group.hasAttribute('data-reveal-group')) {
          const index = batch.get(group) || 0;
          stagger(target,index);
          batch.set(group,index+1);
        }
        show(target,true);
      }
    }, {threshold:.12,rootMargin:'0px 0px 104px 0px'});
    function settled(e) {
      if (e.propertyName==='opacity') e.target.classList.remove('is-landing');
    }
    document.addEventListener('transitionend',settled);
    document.addEventListener('transitioncancel',settled);
    reduce.addEventListener('change',()=>{
      if (!reduce.matches) return;
      observer?.disconnect();
      observer = null;
      root.classList.remove('reveal-ready');
      document.querySelectorAll('[data-reveal]').forEach(node=>show(node,false));
    });
  }
  document.querySelectorAll('[data-reveal]').forEach(register);
  document.querySelectorAll('[data-reveal-group]').forEach(registerGroup);
  // A repeated click on the current fragment won't dispatch hashchange.
  document.addEventListener('click',e=>{
    const link = e.target.closest('a[href^="#"]');
    if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) jump(link.hash);
  });
  document.addEventListener('focusin',e=>{
    // Never move a pointer target between pointerdown and click.
    if (!e.target.matches(':focus-visible')) return;
    const target = e.target.closest('[data-reveal]');
    if (target) show(target,false);
  });
  window.addEventListener('hashchange',()=>jump(location.hash));
  jump(location.hash);
  if (observer) root.classList.add('reveal-ready');
  return registerGroup;
}

function setupNavigation() {
  const links = [...document.querySelectorAll('#nav a')];
  const sections = links.map(link=>document.querySelector(link.hash));
  const progress = document.querySelector('.reading-progress');
  const depth = matchMedia('(width > 960px) and (prefers-reduced-motion: no-preference)');
  const layers = [
    ['#journal','.printing',12],
    ['#desks','.mood-inset',10],
    ['#studio','#studio',16]
  ].map(([id,selector,range])=>({index:sections.findIndex(s=>'#'+s.id===id),
    node:document.querySelector(selector),range}));
  let scheduled = false, dirty = true, bounds, extent, height, active;
  function update() {
    scheduled = false;
    const y = window.scrollY;
    // Only resize/content changes invalidate document coordinates. Ordinary
    // scrolling never measures a transformed card or reads back written styles.
    if (dirty) {
      dirty = false;
      height = innerHeight;
      extent = Math.max(1,document.documentElement.scrollHeight-height);
      bounds = sections.map(section=>{
        const rect = section.getBoundingClientRect();
        return {top:rect.top+y, bottom:rect.bottom+y};
      });
    }
    const line = y + Math.max(85,Math.min(height*.28,210));
    const current = bounds.findIndex(r=>r.top<=line && r.bottom>line);
    if (current !== active) {
      active = current;
      links.forEach((link,index)=>{
        link.classList.toggle('on',index===current);
        if (index===current) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      });
    }
    progress.style.setProperty('--read',Math.max(0,Math.min(1,y/extent)));
    for (const layer of layers) {
      const {top,bottom} = bounds[layer.index];
      const phase = (2*y+height-top-bottom)/(height+bottom-top);
      const offset = depth.matches ? (Math.min(1,Math.max(-1,phase))*layer.range).toFixed(2)+'px' : '';
      if (offset !== layer.last) {
        layer.node.style.setProperty('--py',offset);
        layer.last = offset;
      }
    }
  }
  function schedule() {
    if (!scheduled) requestAnimationFrame(update);
    scheduled = true;
  }
  function invalidate() { dirty = true; schedule(); }
  window.addEventListener('scroll',()=>{ lastScroll=performance.now(); schedule(); },{passive:true});
  window.addEventListener('resize',invalidate);
  window.addEventListener('pageshow',invalidate);
  depth.addEventListener('change',schedule);
  const observer = new ResizeObserver(invalidate);
  observer.observe(document.body);
  document.querySelectorAll('body > section,header').forEach(node=>observer.observe(node));
  update();
}

function desktopPlatform() {
  const hints = navigator.userAgentData;
  const platform = hints?.platform || navigator.platform;
  // iPadOS may present a Mac desktop identity, even in its default browser.
  if (hints?.mobile || /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(navigator.userAgent)) return null;
  if (/^(Win32|Win64|Windows)$/i.test(platform)) return 'win';
  if (/^(MacIntel|MacOS|Mac)$/i.test(platform) && (navigator.maxTouchPoints || 0) < 2) return 'mac';
  return null;
}

function setupDownloads() {
  const detected = desktopPlatform();
  const picker = document.querySelector('#install .os-picker');
  const packages = document.getElementById('packages');
  const primary = packages.querySelector('.dl-primary');
  const archive = packages.querySelector('.archive-link');
  const mirror = packages.querySelector('[data-t=dlMirror]');
  const guide = document.getElementById('install-guide');
  const failed = packages.querySelector('[data-t=noPackage]');
  const receiver = document.querySelector('[name=package-download]');
  const checksums = document.getElementById('checksums');
  const heroDownload = document.getElementById('hero-download');
  const other = document.getElementById('hero-other');
  const notice = document.getElementById('download-notice');
  const guideLink = notice.querySelector('a');
  let selected, timer;

  function label(el,key) {
    el.dataset.t = key;
    el.textContent = DICT[curLang][key];
  }
  function packageLink(link,url,filename) {
    link.href = url;
    link.download = filename;
    link.target = receiver.name;
    link.title = filename + (RELEASE.version ? ' · '+RELEASE.version : '');
  }
  function instructions(zip) {
    const mac = selected==='mac';
    const steps = mac ? [
      zip ? ['archive','unpackZip'] : ['disk','macHint'],
      ['folder','macS2'], ['permission','macS3']
    ] : zip ? [
      ['archive','unpackZip'], ['launch','runPortable'], ['tray','winTray']
    ] : [
      ['launch','winHint'], ['wizard','winS2'], ['start','winS3']
    ];
    packages.querySelector('.package-name').textContent = (zip ? archive : primary).download;
    guide.querySelectorAll('li').forEach((row,i)=>{
      const [icon,key] = steps[i];
      row.querySelector('use').setAttribute('href','#i-'+icon);
      label(row.querySelector('span'),key);
    });
    guide.querySelector('[data-t=macAccess]').hidden = !mac;
    label(document.getElementById('install-tip'),mac ? 'macOpen' : 'winOpen');
  }
  function closeNotice(){
    clearTimeout(timer);
    notice.hidden=true;
  }
  function expire(){
    clearTimeout(timer);
    if(!notice.hidden && !notice.matches(':hover,:focus-within'))timer=setTimeout(closeNotice,9000);
  }
  function hint(key){
    label(notice.querySelector('span'),key);
    notice.hidden=false;
    expire();
  }
  notice.onpointerenter=notice.onfocusin=()=>clearTimeout(timer);
  notice.onpointerleave=()=>queueMicrotask(expire);
  notice.addEventListener('focusout',()=>queueMicrotask(expire));
  notice.querySelector('button').onclick=closeNotice;
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNotice();});

  function selectOS(key) {
    selected=key;
    closeNotice();
    const mac=key==='mac',config=RELEASE[key];
    for(const button of picker.querySelectorAll('[data-os]'))mark(button,button.dataset.os===key);
    receiver.onload=null;
    failed.hidden=true;
    packageLink(primary,config.url,config.filename);
    label(primary.querySelector('strong'),mac?'dlMac':'dlWin');
    label(primary.querySelector('.dl-txt > span'),mac?'dlMacSub':'dlWinSub');
    const zip=mac?config.archive:config.portable;
    archive.hidden=!zip;
    if(zip){
      packageLink(archive,zip,config.archiveName);
      label(archive,mac?'macZip':'winZip');
    }
    mirror.hidden=!config.mirror;
    if(config.mirror)packageLink(mirror,config.mirror,config.filename);
    const cli=packages.querySelector('[aria-controls=cli-drawer]');
    cli.hidden=!config.command;
    cli.setAttribute('aria-expanded','false');
    document.getElementById('cli-drawer').hidden=true;
    document.getElementById('hero-cli-cmd').textContent=config.command;
    instructions(false);
  }
  // The hero always targets this computer, even after browsing the other
  // platform at the bottom of the page. The guide follows the actual click.
  if(detected){
    const mac=detected==='mac';
    packageLink(heroDownload,RELEASE[detected].url,RELEASE[detected].filename);
    label(heroDownload.querySelector('strong'),mac?'dlMac':'dlWin');
    label(other,mac?'alsoWin':'alsoMac');
    const badge=picker.querySelector('.os-badge');
    badge.hidden=false;
    picker.querySelector('[data-os='+detected+']').append(badge);
  }else{
    // A phone or an unknown system must never start the wrong desktop download.
    const title=heroDownload.querySelector('strong');
    delete title.dataset.t;
    title.textContent='macOS';
    other.textContent='Windows';
    label(document.getElementById('hero-note'),'heroChoose');
    heroDownload.onclick=()=>selectOS('mac');
  }
  other.hidden=false;
  other.onclick=()=>selectOS(detected==='win'?'mac':'win');
  guideLink.onclick=closeNotice;
  document.querySelector('.download-pill').onclick=()=>selectOS(detected||selected);
  const build=packages.querySelector('.build-id');
  build.hidden=!RELEASE.version;
  build.textContent=RELEASE.version;
  packages.querySelector('[data-t=history]').href=RELEASE.releasesPage;
  packageLink(checksums,RELEASE.checksums,'SHA256SUMS');
  for(const button of picker.querySelectorAll('[data-os]'))button.onclick=()=>selectOS(button.dataset.os);
  selectOS(detected||'mac');
  packages.hidden=picker.hidden=false;

  for(const link of [primary,archive,mirror,checksums,...(detected?[heroDownload]:[])]){
    link.addEventListener('click',event=>{
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      const fromHero=link===heroDownload;
      if(fromHero){
        selectOS(detected);
        hint('checkDownloads');
      }else closeNotice();
      failed.hidden=true;
      if(link!==checksums)instructions(link===archive);
      // Attachments do not raise load events. A document in the target frame
      // means that the download server returned a page instead of a file.
      const unavailable=()=>{
        if(receiver.onload!==unavailable)return;
        failed.hidden=false;
        if(fromHero)hint('noPackage');
      };
      receiver.onload=unavailable;
      if(link.origin===location.origin){
        fetch(link.href,{method:'HEAD'}).then(response=>{
          if([404,410].includes(response.status))unavailable();
        }).catch(()=>{});
      }
    });
  }
}

async function loadPlaza() {
  const grid = document.getElementById('palette-grid');
  try {
    const res = await fetch('plaza/index.json');
    if (!res.ok) throw new Error('Missing index');
    for (const item of await res.json()) {
      const card = document.getElementById('work').content.firstElementChild.cloneNode(true);
      const desk=InkDesk.validate(item.desk);
      card.dataset.kind='desk';
      const image=card.querySelector('img');
      image.src='assets/palettes/'+item.image;
      image.parentElement.style.setProperty('--tone',desk.colors.modifier);
      const work=()=>InkDesk.work(item.title[curLang],desk,'InkPaw',item.description[curLang]);
      card.querySelector('[data-t=tryDesk]').onclick=()=>workshop.open(work());
      card.querySelector('[data-t=deskFile]').onclick=()=>workshop.download(work());
      card.querySelector('.code-copy').onclick=()=>copyText(InkDesk.encode(work()));
      for(const key of InkDesk.keys){
        const chip=document.createElement('i');chip.style.background=desk.colors[key];
        card.querySelector('.swatches').append(chip);
      }
      for (const [selector,field] of [['strong','title'],['small','description']]) {
        const el = card.querySelector(selector);
        el.dataset.t = item.code + field;
        for (const [lang, dict] of Object.entries(DICT)) dict[el.dataset.t] = item[field][lang];
      }
      grid.append(card);
    }
    registerRevealGroup(grid);
    setLang(curLang);

  } catch {
    grid.dataset.t = 'unavailable';
    grid.textContent = DICT[curLang].unavailable;
  }
}

function remember(key,value) {
  try { localStorage.setItem('inkpaw.'+key,value); } catch {}
}
function saved(key) {
  try { return localStorage.getItem('inkpaw.'+key); } catch { return null; }
}
function browserLanguage() {
  const lang = navigator.language;
  if (/^zh/i.test(lang)) return /Hant|TW|HK|MO/i.test(lang) ? 'zh-TW' : 'zh-CN';
  return ['ja','ko'].find(l=>lang.startsWith(l)) || 'en';
}
function menu(open) {
  document.getElementById('nav').classList.toggle('expanded',open);
  document.getElementById('menu-btn').setAttribute('aria-expanded',String(open));
}
document.getElementById('menu-btn').onclick = e => {
  e.stopPropagation();
  document.getElementById('lang-menu').hidden = true;
  document.getElementById('lang-trigger').setAttribute('aria-expanded','false');
  menu(e.currentTarget.getAttribute('aria-expanded') !== 'true');
};
document.addEventListener('keydown',e=>{
  if (e.key !== 'Escape') return;
  menu(false);
  document.getElementById('lang-menu').hidden = true;
  document.getElementById('lang-trigger').setAttribute('aria-expanded','false');
});
document.getElementById('lang-trigger').onclick = toggleLangMenu;
document.getElementById('theme-btn').onclick = toggleTheme;
playCard.onclick = petHero;
document.querySelector('.edge-return').onclick=()=>document.querySelector('[data-state=work]').click();
document.querySelector('[data-t=aiCopy]').onclick = ()=>copyText(document.getElementById('prompt-drawer').textContent);
document.querySelector('#cli-drawer button').onclick = ()=>copyText(document.getElementById('hero-cli-cmd').textContent);
document.querySelectorAll('.lang-opt').forEach(button=>{
  button.onclick = ()=>{
    setLang(button.dataset.lang);
    remember('language',curLang);
  };
});
mountKits('editions',Editions.ids);
mountKits('classic',classicIds);
for (const [field,handler] of Object.entries({
  act:playAction, state:setDioState, dkit:selectDeskKit, series
})) {
  document.querySelectorAll('[data-'+field+']').forEach(button=>{
    button.onclick = ()=>handler(button.dataset[field],button);
  });
}
document.querySelectorAll('.wdot').forEach(b=>b.onclick = ()=>setWall(b.dataset.wallId,b));
document.querySelectorAll('[data-story],[data-cue]').forEach(btn=>btn.onclick=()=>pickStory(btn.dataset.story||btn.dataset.cue));
document.getElementById('phone-pick').onchange=()=>pickStory('music');
document.querySelectorAll('[data-act],[data-story],[data-cue],[data-series],[data-state],.wdot').forEach(b=>mark(b,b.classList.contains('on')));
mark(document.querySelector('[data-dkit=moon]'),true);
document.querySelector('.story-block').classList.add('on');
selectDeskKit('moon',document.querySelector('[data-dkit=moon]'));
setupDownloads();
const preferred = saved('language');
setLang(Object.hasOwn(DICT,preferred) ? preferred : browserLanguage());
// Only the self-hosted release site publishes aggregate package transfers.
if (RELEASE.version && /^https?:$/.test(location.protocol)) {
  fetch('download-stats.json',{credentials:'omit',cache:'no-cache'})
    .then(response=>response.ok ? response.json() : null)
    .then(data=>{ totalDownloads=data?.total; renderDownloadCount(); })
    .catch(()=>{}); // An unavailable counter never blocks the download.
}
if (saved('theme') === 'dark') toggleTheme();
const registerRevealGroup = setupReveals();
setupNavigation();
loadPlaza();
