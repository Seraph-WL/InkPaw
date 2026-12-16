const ASSETS = {
  idle: 'assets/hero-idle.png',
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

let curLang = 'zh-CN';
let curStory = 0;
let curDeskKit = 'radio';

const playCard = document.getElementById('play-card');
const heroImg = document.getElementById('hero-pet-img');
const fallbackPet = document.getElementById('fallback-pet');
const floatKey = document.getElementById('float-key');

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2000);
}
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(DICT[curLang].copied);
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
  const L = DICT[code];
  document.documentElement.lang = code;
  document.getElementById('lang-label').textContent = L.label;
  document.getElementById('hero-h1').innerHTML = L.h1;
  document.querySelectorAll('.lang-opt').forEach(b => b.classList.toggle('on', b.dataset.lang === code));
  document.querySelectorAll('[data-t]').forEach(el => {
    const k = el.dataset.t;
    if (L[k] !== undefined) el.textContent = L[k];
  });
  renderStoryText();
  renderDeskMeta();
  document.title = 'InkPaw · ' + document.getElementById('hero-h1').textContent;
  document.getElementById('theme-btn').title = L.theme;
  playCard.setAttribute('aria-label',L.actPet);
  document.querySelector('.hero-pills').setAttribute('aria-label',L.playHint);
  document.querySelector('.friends-row').setAttribute('aria-label',L.frTitle);
  document.querySelectorAll('.wdot').forEach((b,i)=>b.title=L.walls[i]);
  document.getElementById('lang-trigger').setAttribute('aria-expanded','false');
  document.getElementById('menu-btn').setAttribute('aria-label',L.menu);

  document.getElementById('lang-menu').hidden = true;
}

/* Hero Actions */
function playAction(act, btn) {
  document.querySelectorAll('[data-act]').forEach(b => b.classList.toggle('on', b === btn));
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
  document.querySelectorAll('.wdot').forEach(b => b.classList.toggle('on', b === btn));
}
function setDioState(st, btn) {
  btn.parentElement.querySelectorAll('.pill').forEach(b => b.classList.toggle('on', b === btn));
  const pet = document.getElementById('dio-pet');
  const img = document.getElementById('dio-pet-img');
  pet.classList.toggle('hidden-pet', st === 'hide');
  if (st === 'work') img.src = DESK_KITS[curDeskKit].img;
  if (st === 'pet') img.src = ASSETS.pet;
}

/* Section 3: Theater */
const STORY_VIS = [
  { action: 'typing', img: ASSETS.typing, bg: 'radial-gradient(circle at 50% 42%, #FFF9EC 0%, #EFE2C7 100%)' },
  { action: 'turn', img: ASSETS.turn,   bg: 'radial-gradient(circle at 50% 42%, #EEF6F1 0%, #D4E4DA 100%)' },
  { action: 'pet', img: ASSETS.pet,    bg: 'radial-gradient(circle at 50% 42%, #FFF3EE 0%, #F2D2CC 100%)' },
  { action: 'yawn', img: ASSETS.yawn, bg: 'radial-gradient(circle at 50% 42%, #F5EFE6 0%, #E3D6C3 100%)' }
];
function renderStoryText() {
  const [t, n] = DICT[curLang].stories[curStory];
  document.getElementById('theater-title').textContent = t;
  document.getElementById('theater-note').textContent = n;
}
function pickStory(i, btn) {
  curStory = i;
  // On a stacked layout the last button can sit a screen below the cat.
  const screen = document.getElementById('theater-bg');
  if (matchMedia('(max-width: 960px)').matches && screen.getBoundingClientRect().top < 76) {
    screen.scrollIntoView({block:'start', behavior:'instant'});
  }
  theater.demo(STORY_VIS[i].action);
  document.querySelectorAll('.story-item').forEach(b => b.classList.toggle('on', b === btn));
  document.getElementById('theater-img').src = STORY_VIS[i].img;
  screen.style.background = STORY_VIS[i].bg;
  renderStoryText();
}

/* Section 4: In-Place Desk Kit Studio */
function renderDeskMeta() {
  const k = DESK_KITS[curDeskKit];
  const L = DICT[curLang];
  document.getElementById('desk-stage-name').textContent = L[k.key];
  document.getElementById('desk-stage-desc').textContent = L[k.descKey];
}
function selectDeskKit(id, btn) {
  curDeskKit = id;
  studio.look(id);
  document.querySelectorAll('.kit-btn').forEach(b => b.classList.toggle('on', b === btn));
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

/* Section 5: Community Market Filter */
function filterPlaza(kind, btn) {
  document.querySelectorAll('.c-pill').forEach(b => b.classList.toggle('on', b === btn));
  document.querySelectorAll('.p-work').forEach(card => {
    card.hidden = kind !== 'all' && card.dataset.kind !== kind;
  });
}

// Only the packaged preview may receive events. The poster stays visible
// until the GLB is loaded and a real frame has rendered.
function stage(id, initialKit, initialAction) {
  const frame = document.getElementById(id);
  const card = frame.parentElement;
  const channel = 'inkpaw.desk-preview.v1';
  let ready = false, presented = false, visible = false;
  let kit = initialKit, action = initialAction;
  function send(kind, value) {
    if (ready) frame.contentWindow.postMessage({channel, kind, value}, location.origin);
  }
  function look(name) {
    kit = name;
    const ornament = {sleeper:'signal', soda:'pinwheel', reef:'jelly'}[kit] || 'none';
    send('look', {
      coat:'inkpaw', collar:'red', wardrobe:'none', privacy:false, board:kit,
      deskKit:{keyboard:kit, mouse:kit, cupStyle:kit, ornament}
    });
  }
  function demo(name) {
    action = name;
    if (!presented) return;
    if (name === 'idle') send('reset-demo');
    else send('demo', name === 'turn' ? 'turnaround' : name);
  }
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || e.data?.channel !== channel) return;
    if (e.data.kind === 'ready') {
      ready = true;
      send('visible',visible);
      look(kit);
    }
    if (e.data.kind === 'presented') {
      presented = true;
      card.classList.add('webgl-live');
      if (action) demo(action);
    }
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame.hasAttribute('src')) {
      frame.src = 'companion/web/index.html?desk-preview';
      frame.addEventListener('load', () => {
        frame.contentDocument?.querySelector('canvas')?.addEventListener('webglcontextlost', () => {
          card.classList.remove('webgl-live');
          ready = presented = false;
        });
      },{once:true});
    }
    send('visible', visible);
  });
  if (supports3D) observer.observe(card);
  return {look, demo, send, get active() {return presented && visible;}};
}

const supports3D = (() => {
  if (!/^https?:$/.test(location.protocol)) return false;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
})();
const hero = stage('live-frame','classic');
const theater = stage('story-frame','classic',matchMedia('(prefers-reduced-motion: reduce)').matches ? null : STORY_VIS[curStory].action);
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
      (e.target.closest('button,a') && ['Space','Enter'].includes(e.code)) ||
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

function setupDownloads() {
  const platform = navigator.userAgentData?.platform || navigator.platform;
  const os = /Win/i.test(platform) ? 'win' : /Mac/i.test(platform) && navigator.maxTouchPoints < 2 ? 'mac' : null;
  const badge = document.querySelector('.os-badge');
  if (os) {
    const card = document.getElementById(os);
    card.classList.add('active-os');
    card.querySelector('.os-head').append(badge);
  } else badge.hidden = true;
  if (os === 'win') {
    document.querySelector('[data-t=dlMac]').dataset.t = 'dlWin';
    document.querySelector('[data-t=dlMacSub]').dataset.t = 'dlWinSub';
    document.querySelector('[data-t=alsoWin]').dataset.t = 'alsoMac';
  } else if (!os) {
    document.querySelector('[data-t=dlMac]').dataset.t = 'navInstall';
    document.querySelector('[data-t=dlMacSub]').textContent = 'macOS · Windows';
    document.querySelector('[data-t=dlMacSub]').removeAttribute('data-t');
    document.querySelector('.dl-primary').href = '#install';
    document.querySelector('.cta-sublinks').hidden = true;
  }
  for (const [key, config] of Object.entries(RELEASE)) {
    const card = document.getElementById(key);
    if (config.mirror) {
      const link = card.querySelector('[data-t=dlMirror]');
      link.href = config.mirror;
      link.hidden = false;
    }
    if (config.command) {
      const box = card.querySelector('.cmd-box');
      box.hidden = false;
      box.querySelector('code').textContent = config.command;
      box.querySelector('button').onclick = ()=>copyText(config.command);
      if (key === os) {
        document.getElementById('hero-cli-cmd').textContent = config.command;
        document.querySelectorAll('.cta-sublinks [hidden]').forEach(el=>el.hidden=false);
      }
    }
  }
}

async function loadPlaza() {
  const grid = document.getElementById('plaza-grid');
  try {
    const res = await fetch('plaza/index.json');
    if (!res.ok) throw new Error('Missing index');
    for (const item of await res.json()) {
      const card = document.getElementById('work').content.firstElementChild.cloneNode(true);
      card.dataset.kind = item.kind;
      card.querySelector('.p-thumb').classList.toggle('skin-thumb',item.kind==='skin');
      card.querySelector('.p-tag').textContent = '.ink' + item.kind;
      card.querySelector('img').src = 'portraits/' + item.image;
      card.querySelector('code').textContent = item.code;
      card.querySelector('button').onclick = ()=>copyText(item.code);
      for (const [selector,field] of [['strong','title'],['small','description']]) {
        const el = card.querySelector(selector);
        el.dataset.t = item.code + field;
        for (const [lang, dict] of Object.entries(DICT)) dict[el.dataset.t] = item[field][lang];
      }
      grid.append(card);
    }
    setLang(curLang);
    const selected = document.querySelector('.c-pill.on');
    filterPlaza(selected.dataset.cf,selected);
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
document.querySelector('[data-t=aiCopy]').onclick = ()=>copyText(document.getElementById('prompt-drawer').textContent);
document.querySelector('#cli-drawer button').onclick = ()=>copyText(document.getElementById('hero-cli-cmd').textContent);
document.querySelectorAll('.lang-opt').forEach(button=>{
  button.onclick = ()=>{
    setLang(button.dataset.lang);
    remember('language',curLang);
  };
});
for (const [field,handler] of Object.entries({
  act:playAction, state:setDioState, dkit:selectDeskKit, cf:filterPlaza
})) {
  document.querySelectorAll('[data-'+field+']').forEach(button=>{
    button.onclick = ()=>handler(button.dataset[field],button);
  });
}
document.querySelectorAll('.wdot').forEach(b=>b.onclick = ()=>setWall(b.dataset.wallId,b));
document.querySelectorAll('.story-item').forEach((b,i)=>b.onclick = ()=>pickStory(i,b));
setupDownloads();
const preferred = saved('language');
setLang(Object.hasOwn(DICT,preferred) ? preferred : browserLanguage());
if (saved('theme') === 'dark') toggleTheme();
loadPlaza();
