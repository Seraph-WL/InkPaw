// The settings window may try any piece. Only an acknowledged collection can
// be worn or placed. Switching themes never spends Tiles or changes the desk.
'use strict';
function editionShelf({el,button,tr,price,commit,pending,render}){
  const toggle=button('edition-toggle'),panel=el('div','edition-panel');
  panel.id='shop-editions';toggle.setAttribute('aria-controls',panel.id);
  const tabs=el('div','edition-tabs'),mine=button(),season=button(),index=el('div','edition-index');
  tabs.append(season,mine);
  const cover=el('div','edition-cover'),hero=el('img'),intro=el('div'),name=el('strong'),detail=el('span');
  hero.alt='';intro.append(name,detail);cover.append(hero,intro);
  const pieces=el('div','edition-pieces'),footer=el('div','edition-footer'),hint=el('div','edition-hint');
  const trial=button(),use=button(),buy=button('shop-action');
  footer.append(trial,use,buy);
  const empty=el('div','edition-empty');
  panel.append(tabs,index,empty,cover,pieces,hint,footer);
  let id=Editions.featured(),slot='all',ownedOnly=false,open=false,state;
  const slots=['keyboard','mouse','cupStyle','pin','phones','decor'];
  const accessory=key=>['all','pin','phones','decor'].includes(key);
  const current=()=>state?.editions?.find(i=>i.id===id);
  const buttons=new Map(),tiles=new Map();
  const finish=()=>{if(window.inkPreview?.fitting?.category==='edition')window.inkPreview.finishFitting();};
  function preview(key){
    slot=key;
    document.dispatchEvent(new CustomEvent('inkpaw-shop-try',{detail:{category:'edition',id,slot}}));
    update(state);
  }
  function select(next){id=next;preview('all');}
  function show(value){
    open=value;
    if(!value){finish();slot='all';}
    render();
  }
  toggle.onclick=()=>show(!open);
  season.onclick=()=>{ownedOnly=false;select(Editions.featured());};
  mine.onclick=()=>{
    ownedOnly=!ownedOnly;finish();slot='all';
    if(ownedOnly&&!current()?.owned)id=state?.editions?.find(i=>i.owned)?.id||id;
    update(state);
  };
  for(const key of Editions.ids){
    const b=button(),swatch=el('i'),label=el('span'),d=Editions.designs[key];
    swatch.style.background='linear-gradient(135deg,'+d.case+' 50%,'+d.accent+' 50%)';
    b.append(swatch,label);index.append(b);buttons.set(key,{b,label});
    b.onclick=()=>select(key);
  }
  for(const key of slots){
    const b=button(),img=el('img'),label=el('span');
    img.alt='';b.dataset.piece=key;b.append(img,label);pieces.append(b);tiles.set(key,{b,img,label});
    b.onclick=()=>preview(key);
  }
  trial.onclick=()=>preview('all');
  use.onclick=()=>{
    const item=current();
    if(!item||!state.ready)return;
    const key=slot==='all'&&!item.owned?'desk':slot;
    if(accessory(key)&&!item.owned)return;
    finish();
    const delta=Editions.prefs(id,key,care.deskKit);
    if(delta.wardrobe)delta.wardrobe=WearSlots.choose(care.wardrobe,id);
    if(Object.keys(delta).length)applyPrefs(delta);
    if(key==='decor'||(key==='all'&&state.decor!==id))commit(state.decor===id?'clear':'place',item);
    render();
  };
  buy.onclick=()=>{if(current())commit('buy',current());};
  function update(next){
    state=next;
    toggle.textContent=tr(/*i18n*/ '主题系列');
    toggle.setAttribute('aria-expanded',String(open));panel.hidden=!open;
    if(!open)return;
    if(ownedOnly&&!current()?.owned)id=state?.editions?.find(i=>i.owned)?.id||id;
    season.textContent=tr(/*i18n*/ '本季精选')+' · '+tr(Editions.designs[Editions.featured()].name);
    mine.textContent=tr(/*i18n*/ '我的收藏')+' '+(state?.editions?.filter(i=>i.owned).length||0)+' / '+Editions.ids.length;
    mine.setAttribute('aria-pressed',String(ownedOnly));
    for(const [key,{b,label}] of buttons){
      const owned=state?.editions?.find(i=>i.id===key)?.owned;
      b.hidden=ownedOnly&&!owned;label.textContent=tr(Editions.designs[key].name);
      b.setAttribute('aria-pressed',String(key===id));
    }
    const item=current(),blank=!item||ownedOnly&&!item.owned;
    for(const node of [cover,pieces,hint,footer])node.hidden=blank;
    empty.hidden=!blank;
    if(blank){empty.textContent=tr(state?.ready?'还没有收进物品':'正在读取…');return;}
    const d=Editions.designs[id];
    if(panel.dataset.edition!==id){
      panel.dataset.edition=id;hero.src='portraits/desk-set-'+id+'.png';
      intro.style.background=d.case;intro.style.color=d.top;
      for(const [key,{img}] of tiles)img.src='portraits/desk-'+key+'-'+id+'.png';
    }
    name.textContent=tr(d.name);detail.textContent=tr(d.detail);
    const captions={keyboard:/*i18n*/ '键盘',mouse:'鼠标',cupStyle:Editions.cups[id],pin:d.pin,phones:d.phones,decor:d.decor};
    for(const [key,{b,label}] of tiles){
      label.textContent=tr(captions[key]);b.setAttribute('aria-pressed',String(key===slot));
    }
    const owned=item.owned;
    hint.textContent=tr(owned?/*i18n*/ '点单件试搭，播放音乐时自动换上耳机。':
      /*i18n*/ '键盘、鼠标和杯子免费。换取后永久拥有下排三件。');
    trial.textContent=tr(/*i18n*/ '整套试搭');
    use.hidden=!owned&&accessory(slot)&&slot!=='all';
    use.disabled=!state.ready;
    use.textContent=tr(slot==='all'?(owned?/*i18n*/ '应用整套':/*i18n*/ '用桌面三件套'):
      slot==='decor'?(state.decor===id?'收好摆件':'摆上'):/*i18n*/ '应用单件');
    buy.hidden=owned;
    const busy=pending.has('buy:'+id),lack=item.cost-state.balance;
    buy.disabled=!state.ready||busy||lack>0;
    buy.textContent=busy?tr('换取中…'):lack>0?tr('还差')+' '+price(lack):tr(/*i18n*/ '换取三件')+' · '+price(item.cost);
  }
  function showMatching(design){
    ownedOnly=false;slot='all';
    id=Editions.ids.includes(design)?design:Editions.featured();
    show(true);
  }
  return {toggle,panel,show,showMatching,update,get open(){return open;}};
}
