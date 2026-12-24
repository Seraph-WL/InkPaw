// Only the main pet can charge the wallet. The settings window renders its acknowledged state.
'use strict';
(() => {
  const section=document.querySelector('[data-section="衣柜"]');
  if(!section)return;
  const lang=()=>window.InkLocale?.language||'zh';
  const tr=key=>window.InkLocale?.text(key)||key;
  const price=PetRewards.amount;
  const portion=n=>lang()==='ja'?'残り'+n+'食':lang()==='en'?n+(n===1?' portion':' portions'):lang()==='ko'?n+'인분':lang()==='zh-TW'?'餘 '+n+' 份':'余 '+n+' 份';
  function el(tag,cls,txt){const node=document.createElement(tag);if(cls)node.className=cls;if(txt)node.textContent=txt;return node;}
  const labels=[];
  function label(tag,key,cls){const node=el(tag,cls,tr(key));labels.push([node,key]);return node;}
  function button(cls){const node=el('button',cls);node.type='button';return node;}
  const page=el('div','shop-page'),wallet=el('div','shop-wallet'),walletMain=el('div','shop-wallet-main');
  const amount=el('strong','shop-balance','—'),earning=el('div','shop-earning'),progressTitle=el('div','shop-progress-title');
  const meter=el('progress'),progressCount=el('span'),remaining=el('span','shop-next');
  const currency=el('span','shop-currency'),currencyName=el('span');
  currency.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-tile"/></svg>';
  currency.append(currencyName);
  walletMain.append(currency,amount,label('small','所有伙伴共用'));progressTitle.append(label('span','按键进度'),progressCount);
  earning.append(progressTitle,meter,remaining);wallet.append(walletMain,earning);page.append(wallet);
  const rewards=el('details','shop-rewards'),rewardSummary=el('summary'),rewardCount=el('span','shop-reward-count disclosure-count');
  rewardSummary.append(label('strong','今日奖励'),rewardCount);rewards.append(rewardSummary);
  const rewardsList=el('ul'),rewardValues={};
  for(const [key,title] of Object.entries({breaks:'完成休息',focus:'完成番茄专注',blinks:'成功对眨眼'})){
    const row=el('li','row'),value=el('span');row.append(label('strong',title),value);rewardsList.append(row);rewardValues[key]=value;
  }
  rewards.append(rewardsList,label('p','每项每天可得一次'));page.append(rewards);
  const atlas=el('details','shop-rewards shop-atlas'),summary=el('summary');
  const drops=el('span','shop-drops'),unlocked=el('span','atlas-count disclosure-count');
  const body=el('div','atlas-body'),trays=el('div','atlas-trays'),caption=el('div','glyph-caption');
  caption.setAttribute('role','status');
  caption.translate=false;
  summary.append(label('strong','今日字盘'),drops,unlocked);
  const rail=el('div','type-rail'),arrangement=el('div','type-line'),line=el('span');
  const mount=button('type-mount'),clear=button('type-clear');
  line.setAttribute('aria-live','polite');
  arrangement.append(line,clear);
  rail.append(caption,mount);
  const labelBar=el('div','type-label');
  labelBar.append(rail,arrangement);
  body.append(trays,labelBar);atlas.append(summary,body);page.append(atlas);

  const desk=()=>state?.deskGlyphs||[];
  const current=()=>picked?.ch||state?.glyphs?.at(-1)?.ch;
  function showType(){
    const chars=desk(),ch=current(),remove=chars.includes(ch);
    line.textContent=tr(/*i18n*/ '桌角印台')+' · '+(chars.length?chars.map(PetRewards.face).join(' · '):tr(/*i18n*/ '可摆放 1 至 3 枚活字'));
    clear.textContent=tr(/*i18n*/ '清空印台');
    clear.hidden=!chars.length;
    mount.textContent=remove?tr(/*i18n*/ '从桌角取下'):tr(/*i18n*/ '摆上桌角');
    mount.disabled=!state?.ready || !cells.get(ch)?.known || (!remove && chars.length>=3);
    mount.title=!remove && chars.length>=3 ? tr(/*i18n*/ '印台已满，请先取下一枚') : '';
    for(const [key,{node}] of cells)node.classList.toggle('on-desk',chars.includes(key));
  }
  mount.onclick=()=>{
    const chars=desk(),ch=current();
    if(mount.disabled || !ch)return;
    send({shop:'types:'+(chars.includes(ch)?chars.filter(c=>c!==ch):[...chars,ch]).join('')});
  };
  clear.onclick=()=>send({shop:'types:'});

  const glyphsByChar=new Map(PetRewards.glyphs.map(g=>[g.ch,g]));
  const cells=new Map(),todaySources=new Map();
  let lastAtlas='',lastDrops='',picked=null;
  function describe(g){
    if(!g)return tr('点击字块查看字义');
    if(!cells.get(g.ch)?.known)return tr('尚未收进 · 敲键或日常陪伴时偶遇');
    const parts=[PetRewards.face(g.ch),tr(g.category)];
    if(lang()==='en')parts.push(g.en);
    if(lang()==='zh'||lang()==='zh-TW'){
      const source=todaySources.get(g.ch);
      parts.push(source?tr('今日收进')+'（'+tr(PetRewards.sources[source])+'）':tr('已点亮'));
    }
    return parts.join(' · ');
  }
  function showCaption(g){
    const known=g&&cells.get(g.ch)?.known;
    caption.classList.toggle('is-rare',Boolean(known&&g.rare));
    caption.classList.toggle('is-common',Boolean(known&&!g.rare));
    const text=describe(g);
    if(caption.textContent!==text)caption.textContent=text;
  }
  function restoreCaption(){
    const latest=state?.glyphs?.at(-1);
    showCaption(picked||glyphsByChar.get(latest?.ch));
  }
  function select(g){
    if(picked)cells.get(picked.ch)?.node.setAttribute('aria-pressed','false');
    picked=g;
    showType();
    cells.get(g.ch)?.node.setAttribute('aria-pressed','true');
    showCaption(g);
  }
  // A single tab stop per tray. Arrow keys follow the responsive column count.
  function navigate(event){
    const tray=event.currentTarget,items=tray.children;
    const i=Array.prototype.indexOf.call(items,event.target);
    const columns=getComputedStyle(tray).gridTemplateColumns.split(' ').length;
    const next={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-columns,ArrowDown:i+columns,Home:0,End:items.length-1}[event.key];
    if(next===undefined)return;
    event.preventDefault();
    items[next]?.focus();
  }
  function tile(g,known=true,inTray=false){
    const cls='glyph-tile'+(g.rare?' rare':'')+(known?'':' locked');
    const node=inTray?button(cls):el('span',cls);
    node.translate=false;
    if(known)node.textContent=PetRewards.face(g.ch);
    node.title=known?PetRewards.tooltip(g):tr('尚未收进');
    const glyph=glyphsByChar.get(g.ch);
    if(inTray){
      cells.set(g.ch,{node,known});
      node.tabIndex=-1;
      node.setAttribute('aria-pressed',String(picked===g));
      node.setAttribute('aria-label',describe(g));
      node.onfocus=()=>{
        const old=node.parentElement.querySelector('[tabindex="0"]');
        if(old)old.tabIndex=-1;
        node.tabIndex=0;
        showCaption(g);
      };
      node.onblur=restoreCaption;
    }
    node.onpointerenter=()=>{if(atlas.open)showCaption(glyph);};
    node.onpointerleave=()=>{if(atlas.open)restoreCaption();};
    node.onclick=event=>{
      event.preventDefault();
      if(!atlas.open){atlas.open=true;renderGlyphs();}
      select(glyph);
    };
    return node;
  }
  function renderGlyphs(){
    const glyphs=state?.glyphs||[],collection=state?.collectedGlyphs||[];
    const key=lang()+JSON.stringify(glyphs),changed=key!==lastDrops;
    if(changed){
      lastDrops=key;
      todaySources.clear();
      // A repeat on the same day shows the most recent source.
      for(const {ch,source} of glyphs)todaySources.set(ch,source);
      drops.replaceChildren(...glyphs.map(g=>tile(g)));
      if(!glyphs.length)drops.textContent=tr('敲键或专注，收进第一枚');
      else drops.scrollLeft=drops.scrollWidth;
    }
    const known=new Set(collection);
    unlocked.textContent=tr('图鉴')+' '+known.size+' / '+PetRewards.glyphs.length;
    if(!atlas.open)return;
    const atlasKey=key+collection.join('');
    if(lastAtlas===atlasKey){showType();return;}
    lastAtlas=atlasKey;
    const focused=[...cells].find(([,cell])=>cell.node===document.activeElement)?.[0];
    cells.clear();trays.replaceChildren();
    for(const rare of [true,false]){
      const tray=el('div','glyph-tray');
      tray.onkeydown=navigate;
      for(const g of PetRewards.glyphs)if(g.rare===rare)tray.append(tile(g,known.has(g.ch),true));
      tray.firstChild.tabIndex=0;
      trays.append(el('h3','',tr(rare?'16 枚朱红稀印字':'120 枚墨色常字')),tray);
    }
    restoreCaption();showType();
    if(focused)cells.get(focused).node.focus({preventScroll:true});
  }
  atlas.ontoggle=()=>{
    if(!atlas.open){
      if(picked)cells.get(picked.ch)?.node.setAttribute('aria-pressed','false');
      picked=null;
    }else{renderGlyphs();restoreCaption();}
  };
  const bar=el('div','shop-head'),title=label('h2','货架'),inventory=button('shop-inventory');
  const actions=el('div','shop-head-actions'),water=button('shop-water');
  actions.append(water,inventory);bar.append(title,actions);
  const filters=el('div','shop-filters'),filterBtns=new Map();
  const catalog=el('div','shop-catalog'),empty=label('p','还没有收进物品','shop-empty');
  const notices=el('div','shop-notice');notices.setAttribute('role','status');
  let filter='all',mine=false,state=null,lastNotice=null,portionDue=null;
  const cards=new Map(),free=new Map(),pending=new Map(),lastClick=new Map();
  const filterKeys={all:'全部',food:'零食',toy:'玩具',decor:'摆件',clock:'番茄钟',outfit:'衣服头饰',headphones:/*i18n*/ '耳机'};
  for(const [key,title] of Object.entries(filterKeys)){
    const b=button();b.onclick=()=>{filter=key;render();};filters.append(b);filterBtns.set(key,[b,title]);
  }
  const shelf=editionShelf({el,button,tr,price,commit,pending,render});
  bar.insertBefore(shelf.toggle,actions);
  inventory.onclick=()=>{if(shelf.open){mine=false;shelf.show(false);}mine=!mine;if(mine)filter='all';render();};
  water.onclick=()=>{if(state?.ready)send({shop:'water'});};
  page.append(bar,filters,notices,shelf.panel,catalog,empty);
  const basicTitle=label('h2','常备装扮'),basic=el('div','bar shop-basics');
  page.append(basicTitle,basic);section.append(page);
  function items(){return [...(state?.supplies||[]),...(state?.items||[]).filter(i=>i.cost).map(i=>({...i,category:'outfit'})),
    ...(state?.headphones||[]).map(i=>({...i,category:'headphones'})),
    ...(state?.clocks||[]).map(i=>({...i,category:'clock'}))];}
  // Charge only via the main pet. An acknowledgement may arrive after the
  // user has left the fitting room or started another trial of the same item.
  const redeem=document.getElementById('redeem-fitting');
  const trialLabel=document.querySelector('#preview-fitting span');
  function selectedPhones(){
    return [...(state?.headphones||[]),...(state?.editions||[])].find(item=>item.owned && item.id===care.musicHeadphones)?.id || 'phonesRetro';
  }
  const wearable=item=>item.category==='outfit'||item.category==='headphones';
  const equipped=item=>item.category==='headphones'?selectedPhones()===item.id:WearSlots.includes(state.selected,item.id);
  function trialItem(){
    const trial=window.inkPreview?.fitting;
    if(trial&&wearable(trial))return items().find(i=>i.category===trial.category && i.id===trial.id);
  }
  function renderFitting(){
    const item=trialItem();
    const fitting=window.inkPreview?.fitting;
    trialLabel.textContent=tr(item?.name||(fitting?.category==='edition'&&Editions.designs[fitting.id]?.name)||'商品试用中');
    redeem.hidden=!item;
    if(!item)return;
    const busy=pending.has('buy:'+item.id),selected=item.owned && equipped(item);
    const shortfall=item.owned?0:Math.max(0,item.cost-state.balance);
    const text=busy?tr('换取中…'):selected?tr('已穿戴'):item.owned?tr('穿戴'):
      shortfall?tr('还差')+' '+price(shortfall):tr('换取并穿戴')+' · '+price(item.cost);
    setAction(redeem,item.owned?'wear':'buy',text,item,busy||selected||shortfall>0);
  }
  redeem.onclick=()=>{
    const item=trialItem();
    if(item)commit(item.owned?'wear':'buy',item,window.inkPreview.fitting);
  };
  document.addEventListener('inkpaw-fitting-change',renderFitting);
  function commit(verb,item,fitting){
    if(!state?.ready)return;
    if(verb==='wear'||verb==='clock'){
      if(!item.owned)return;
      lastNotice=null;
      if(item.category==='headphones')applyPrefs({musicHeadphones:item.id});
      else if(verb==='wear'){
        state.selected=WearSlots.choose(state.selected,item.id,true);
        applyPrefs({wardrobe:state.selected});
      }
      else applyPrefs({deskKit:{...care.deskKit,clock:item.id}});
      render();return;
    }
    const key=verb+':'+item.id, now=Date.now();
    if(pending.has(key)||now-(lastClick.get(key)||0)<550)return;
    if(verb==='buy'&&(state.balance<item.cost||(item.category!=='food'&&item.owned)))return;
    if(verb!=='buy'&&!item.owned)return;
    const rev=item.category==='food'?':'+(verb==='buy'?item.bought:item.used):'';
    lastClick.set(key,now);
    const timer=setTimeout(()=>{pending.delete(key);send({shop:'refresh'});render();},2000);
    pending.set(key,{timer,fitting});
    render();send({shop:key+rev});
  }
  function createCard(item){
    const card=el('article','row shop-card'),name=el('strong','shop-name');
    card.dataset.product=item.id;card.dataset.kind=item.category;
    const preview=el('div','shop-art'),note=el('span','shop-meta'),actions=el('div','shop-actions');
    if(item.category==='clock'){
      const frame=el('div','shop-clock-art desk-clock-grid'),canvas=el('canvas');
      canvas.width=240;canvas.height=140;canvas.setAttribute('aria-hidden','true');frame.append(canvas);preview.append(frame);
      if(typeof DeskStudio!=='undefined')DeskStudio.paintClock(canvas.getContext('2d'),'25','focus',item.id,null);
    }else{
      const img=el('img');img.alt='';img.decoding='async';
      img.src=item.category==='outfit'&&item.slot!=='torso'?'portraits/outfit-'+item.id+'.png':'shop-art/'+item.id+'.png';
      preview.append(img);
    }
    const trial=button('shop-trial'),badge=el('span','shop-owned');
    trial.onclick=()=>document.dispatchEvent(new CustomEvent('inkpaw-shop-try',{detail:{id:item.id,category:item.category}}));
    preview.append(trial,badge);
    const main=button('shop-action'),extra=button('shop-extra');actions.append(main,extra);
    card.append(name,preview,note,actions);catalog.append(card);
    for(const b of [main,extra])b.onclick=()=>{const latest=items().find(i=>i.id===item.id);if(latest)commit(b.dataset.verb,latest);};
    const refs={card,name,note,main,extra,trial,badge};cards.set(item.id,refs);return refs;
  }
  function setAction(b,verb,text,item,disabled=false){
    b.dataset.verb=verb;b.textContent=text;b.disabled=disabled||!state.ready||pending.has(verb+':'+item.id);
    b.setAttribute('aria-label',tr(item.name)+' · '+text);
  }
  function renderCard(item){
    const {card,name,note,main,extra,trial,badge}=cards.get(item.id)||createCard(item);
    const category=item.category;
    const species=CatProfiles.speciesOf(care);
    const featured=PetRewards.fits(item,species);
    card.hidden=!featured&&(!item.owned||category==='food');
    const visible=!card.hidden&&(mine?item.owned:featured)&&(filter==='all'||category===filter);
    card.classList.toggle('shop-filtered',!visible);
    badge.hidden=!item.owned;badge.textContent=tr('已拥有');
    name.textContent=tr(item.name);
    trial.textContent=tr(item.slot==='torso'?/*i18n*/ '试穿':wearable(item)?'试戴':'试用');trial.title=tr('在桌面预览中试用');
    trial.setAttribute('aria-label',tr(item.name)+' · '+trial.textContent);
    extra.hidden=true;main.classList.remove('shop-equipped');
    const isFood=category==='food',isClock=item.category==='clock';
    const selected=wearable(item)?equipped(item):isClock?care.deskKit?.clock===item.id:category==='decor'&&state.decor===item.id;
    const kind={food:'每次投喂用一份',toy:'可重复玩',decor:'桌面摆件',outfit:'装扮',headphones:/*i18n*/ '听歌时佩戴',clock:'番茄钟外观'}[item.category];
    note.textContent=isFood&&item.owned?portion(item.quantity):selected?tr(isClock||wearable(item)?'已选用':'已摆放'):tr(kind);
    card.classList.toggle('shop-selected',Boolean(selected));
    const cost=tr('换取')+' · '+price(item.cost);
    if(!item.owned)setAction(main,'buy',cost,item,state.balance<item.cost);
    else if(isFood){
      setAction(main,'use',tr('投喂'),item,!!state.serving);extra.hidden=false;
      setAction(extra,'buy',tr('再换一份')+' · '+price(item.cost),item,state.balance<item.cost);
    }else if(category==='toy')setAction(main,'use',tr('逗玩'),item);
    else if(category==='decor')setAction(main,selected?'clear':'place',tr(selected?/*i18n*/ '收好摆件':'摆上'),item);
    else {
      const removable=selected && category==='outfit';
      setAction(main,isClock?'clock':'wear',tr(removable?(item.slot==='torso'?/*i18n*/ '脱下':/*i18n*/ '取下'):selected?'已选用':isClock?'使用':'穿戴'),item,selected&&!removable);
      main.classList.toggle('shop-equipped',Boolean(selected));
    }
    return visible;
  }
  function render(){
    renderFitting();
    for(const [node,key] of labels)node.textContent=tr(key);
    for(const [key,[b,text]] of filterBtns){b.textContent=tr(text);b.setAttribute('aria-pressed',String(key===filter));}
    water.hidden=care.coat!=='inkpaw';
    water.disabled=!state?.ready||!!state.serving;
    water.textContent=tr('添水');
    inventory.textContent=tr('我的物品');inventory.setAttribute('aria-pressed',String(mine));
    currencyName.textContent=lang()==='en'?'Letterpress Tiles · 活字':tr('活字');
    amount.textContent=state?.ready?price(state.balance):'—';
    document.getElementById('nav-tiles').textContent=state?.ready?Number(state.balance).toLocaleString():'—';
    renderGlyphs();
    meter.max=state?.step||PetRewards.step;meter.value=state?.progress||0;meter.setAttribute('aria-label',tr('按键进度'));
    progressCount.textContent=state?.ready?state.progress+' / '+state.step:'';
    const n=meter.max-meter.value;
    remaining.textContent=!state?.ready?tr('正在读取…'):PetRewards.progress(n);
    const daily=state?.activities||{};rewardCount.textContent=Object.keys(daily).length?Object.values(daily).filter(a=>a.done).length+' / '+Object.keys(daily).length:'';
    for(const [key,out] of Object.entries(rewardValues))out.textContent=daily[key]?(daily[key].done?'✓ ':'+')+price(daily[key].tiles):'—';
    const visible=items().map(renderCard).some(Boolean);empty.hidden=visible||!state?.ready||!mine;
    for(const item of (state?.items||[]).filter(i=>!i.cost)){
      const b=free.get(item.id)||button();
      if(!free.has(item.id)){free.set(item.id,b);basic.append(b);b.onclick=()=>commit('wear',item);}
      b.textContent=tr(item.id==='none' && CatProfiles.speciesOf(care)==='whalegirl'?/*i18n*/ '原装':item.name);
      b.setAttribute('aria-pressed',String(equipped(item)));
      b.disabled=!state.ready||(['auto','none'].includes(item.id) && state.selected===item.id);
    }
    shelf.update(state);
    filters.hidden=catalog.hidden=shelf.open;
    if(shelf.open)empty.hidden=true;
    basicTitle.hidden=basic.hidden=shelf.open||!(state?.items?.length);
    notices.textContent=lastNotice?lastNotice.map(tr).join(' · '):'';
  }
  window.openDeskEditions=design=>{
    showTab('衣柜');
    mine=false;
    shelf.showMatching(design);
    shelf.toggle.focus({preventScroll:true});
    bar.scrollIntoView({block:'start'});
  };
  window.revealShopResult=row=>{
    const card=row.closest?.('.shop-card');if(!card)return;
    if(shelf.open)shelf.show(false);
    if(card.classList.contains('shop-filtered')){filter='all';const item=items().find(i=>i.id===card.dataset.product);mine=Boolean(item&&!PetRewards.fits(item,CatProfiles.speciesOf(care)));render();}
  };
  window.showWardrobe=next=>{
    if(!next||!Array.isArray(next.items))return;
    state=next;
    if(next.ready){
      const owned=[...next.items,...(next.editions||[]),...(next.headphones||[]),...(next.clocks||[]),...(next.supplies||[])].filter(i=>i.owned).map(i=>i.id);
      care.wardrobeOwned=owned;care.shopDecor=next.decor||'';
      care.deskGlyphs=desk();
      window.showPetName?.(next.petName);
      controls.wardrobe?.(care.wardrobe);
      window.inkPreview?.sync(care);
    }
    window.paintDeskShop?.(next);
    const out=next.outcome;
    if(out?.verb==='water'){
      lastNotice=['已添水'];
      document.dispatchEvent(new CustomEvent('inkpaw-shop-demo',{detail:{action:'drink',id:'water'}}));
    }else if(out){
      const key=out.verb+':'+out.id,initiated=pending.get(key),item=items().find(i=>i.id===out.id)||next.editions?.find(i=>i.id===out.id);
      if(initiated){clearTimeout(initiated.timer);pending.delete(key);}
      if(item){
        const kind={buy:'已换取',use:item.category==='food'?'已投喂':'开始逗玩',place:'已摆放',clear:'已收起'}[out.verb];
        let hint=kind;
        if(care.coat==='inkpaw'){
          if(out.verb==='buy')hint={food:'零食收好了，点投喂开饭',toy:'点逗玩开始',outfit:WearSlots.includes(care.wardrobe,item.id)?'已穿戴':'点穿戴即可换装'}[item.category]||kind;
          if(out.serving)hint='正在开饭，吃第一口时消耗一份';
          if(out.verb==='use' && item.id==='teaser')hint='移动鼠标逗它，点击或打字结束';
        }
        lastNotice=[item.name,hint];
        if(initiated?.fitting && initiated.fitting===window.inkPreview?.fitting && out.verb==='buy' && item.owned){
          commit('wear',item);
          lastNotice=[item.name,'已穿戴'];
        }
        portionDue=out.serving?{id:item.id,used:item.used}:null;
        if(initiated&&out.verb==='use')document.dispatchEvent(new CustomEvent('inkpaw-shop-demo',{detail:{action:item.category==='food'?'feed':'play',id:out.id}}));
      }
    }else if(next.notice){
      lastNotice=[next.notice];
      for(const [key,{timer}] of pending)if(key.startsWith('use:')){clearTimeout(timer);pending.delete(key);}
    }else if(lastNotice?.[1]==='正在开饭，吃第一口时消耗一份'){
      const served=items().find(i=>i.id===portionDue?.id);
      if(served && !next.serving){
        lastNotice=[served.name,served.used>portionDue.used?'已投喂':'还没开吃，零食已保留'];
        portionDue=null;
      }
    }
    render();
  };
  let lastSpecies;
  controls.shopPet=()=>{
    water.hidden=care.coat!=='inkpaw';
    const current=CatProfiles.speciesOf(care);
    if(current===lastSpecies)return;
    lastSpecies=current;lastNotice=null;render();
  };
  document.addEventListener('ink-language',render);
  render();
  if(section.hidden)send({shop:'refresh'});
})();
