'use strict';
const workshop = (() => {
  const dialog = document.getElementById('workshop');
  const get = id=>document.getElementById('work-'+id);
  const preview = stage('work-frame','classic');
  const inputs = {}, strips = {};
  const t = key=>DICT[curLang][key];
  const status = key=>{get('status').textContent = key ? t(key) : '';};
  function choices(id,values,labels) {
    values.forEach((value,i)=>{
      const option = new Option('',value);
      option.dataset.t = labels[i];
      get(id).add(option);
    });
  }
  choices('kit',InkDesk.kits,['classic','kRadio','kVinyl','kSleeper','kSoda','kReef','kRover']);
  choices('ornament',InkDesk.ornaments,['none','signal','pinwheel','jelly']);
  for (const key of InkDesk.keys) {
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.dataset.t = 'color_'+key;
    const input = document.createElement('input');
    input.name = key;
    input.type = 'color';
    inputs[key] = input;
    label.append(input,name);
    get('colors').append(label);
    strips[key] = document.createElement('i');
    get('strip').append(strips[key]);
  }
  function desk() {
    const colors = Object.fromEntries(InkDesk.keys.map(k=>[k,inputs[k].value]));
    return {colors,kit:get('kit').value,ornament:get('ornament').value};
  }
  function setColors(colors) {
    InkDesk.palette(colors);
    for (const key of InkDesk.keys) inputs[key].value = colors[key];
    refresh();
  }
  function refresh() {
    status('');
    const current = desk();
    get('caption').textContent = get('name').value.trim() || t('untitled');
    for (const key of InkDesk.keys) strips[key].style.background = current.colors[key];
    const fallback = get('stage').querySelector('img');
    const src = ASSETS[current.kit] || ASSETS.idle;
    if (fallback.getAttribute('src')!==src) fallback.src = src;
    preview.look(current);
  }
  let initialized = false;
  function open(item) {
    if (item || !initialized) {
      initialized = true;
      get('name').value = item?.name || '';
      get('author').value = '';
      get('intro').value = item?.description || '';
      get('json').value = '';
      get('kit').value = item?.desk.kit || 'radio';
      get('ornament').value = item?.desk.ornament || 'none';
      setColors(item?.desk.colors || {top:'#f7ecd0',modifier:'#8fc1ac',accent:'#ee8655',case:'#315951',mouse:'#c6debd',cup:'#edb677'});
    }
    get('name').placeholder = t('untitled');
    get('author').placeholder = t('anonymous');
    get('static').hidden = supports3D;
    refresh();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function save(blob,name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name.replace(/[\\/:*?"<>|]/g,'-');
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function download(work) {
    save(new Blob([JSON.stringify(work,null,2)],{type:'application/json'}),work.name+'.inkdesk.json');
  }
  function poster(work) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 920;
    const g = canvas.getContext('2d');
    if (!g) {status('unavailable');return;}
    const ink = '#1b1e28', paper = '#fffdf4';
    function box(x,y,w,h,r,fill,stroke=ink) {
      g.beginPath();g.roundRect(x,y,w,h,r);
      g.fillStyle=fill;g.fill();
      if (stroke) {g.strokeStyle=stroke;g.lineWidth=5;g.stroke();}
    }
    function text(value,x,y,size,width,mono=false) {
      g.font = 'bold '+size+'px '+(mono?'monospace':'sans-serif');
      g.fillStyle=ink;
      g.fillText(value,x,y,width);
    }
    box(0,0,1200,920,0,work.desk.colors.modifier,null);
    box(44,55,1112,832,36,ink);
    box(44,37,1112,832,36,paper);
    box(100,95,340,65,32,'#f7ca45');
    text('InkPaw / DESK',133,139,34,275,true);
    text(work.name,100,274,78,700);
    text('@ '+(work.author || t('anonymous')),102,344,38,690);
    // A little ink paw, printed in the desk's accent.
    g.save();g.translate(963,229);g.rotate(.24);
    for(const [x,y,r] of [[-104,-32,28],[-41,-94,32],[41,-94,32],[104,-32,28],[0,38,73]]) {
      box(x-r,y-r,r*2,r*2,r,work.desk.colors.accent);
    }
    g.restore();
    InkDesk.keys.forEach((key,i)=>{
      const x=100+i*169,c=work.desk.colors[key];
      box(x,418,153,124,18,ink);
      box(x,409,153,124,18,c);
      text(c.toUpperCase(),114+i*169,588,28,129,true);
    });
    g.setLineDash([12,10]);g.beginPath();g.moveTo(100,638);g.lineTo(1100,638);g.stroke();
    text(t('shareCode'),100,700,30,990);
    InkDesk.encode(work).match(/.{1,65}/g).forEach((line,i)=>text(line,100,744+i*32,25,1000,true));
    canvas.toBlob(blob=>blob ? save(blob,work.name+'.png') : status('unavailable'),'image/png');
  }
  function action(id,fn) {
    get(id).onclick = ()=>{
      let item;
      try {
        item = InkDesk.work(get('name').value.trim() || t('untitled'),desk(),
          get('author').value.trim(),get('intro').value.trim());
      } catch {status('invalidWork');return;}
      fn(item);
    };
  }
  action('copy',item=>copyText(InkDesk.encode(item)));
  action('poster',poster);
  action('file',download);
  action('copy-json',item=>copyText(JSON.stringify(item,null,2)));
  get('close').onclick = ()=>dialog.close();
  get('fields').oninput = e=>{
    if (e.target.matches('input[type=color],select')) refresh();
    else {
      status('');
      get('caption').textContent = get('name').value.trim() || t('untitled');
    }
  };
  get('apply').onclick = ()=>{
    try {
      setColors(JSON.parse(get('json').value));
      get('json').scrollTop = 0;
      status('applied');
    } catch {status('invalidColors');}
  };
  document.querySelector('.mix-open').onclick = ()=>open();
  document.querySelector('[data-t=aiOpen]').onclick = ()=>open();
  setLang(curLang);
  return {open,download};
})();
