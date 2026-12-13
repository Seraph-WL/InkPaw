// Only the main pet can charge the wallet. The settings window renders its acknowledged state.
'use strict';
(() => {
  const section=document.querySelector('[data-section="衣柜"]');
  if(!section)return;
  const copy={
    '添水':['Offer water','水をあげる'],'已添水':['Water served','水を用意しました'],
    '还没开吃，口粮已保留':['Interrupted before eating. Portion kept.','食べ始めていないため、1食分を残しました'],
    '等它忙完再试试。':['Please wait until your pet is ready.','落ち着いてからもう一度お試しください。'],
    '正在开饭，吃第一口时消耗一份':['One portion is used at the first bite','最初のひと口で1食分を消費します'],
    '已入包，点投喂开饭':['Stored. Select Feed to serve.','購入済み。「あげる」で食事を開始'],
    '移动鼠标逗它，点击或打字结束':['Move to tease. Click or type to stop.','マウスで遊び、クリックか入力で終了'],
    '点穿戴即可换装':['Select Wear to equip','「着せる」で着替えます'],
    '兑换并穿戴':['Redeem & wear','交換して着せる'],'兑换中…':['Redeeming…','交換中…'],'已穿戴':['Equipped','着用中'],
    '点逗玩开始':['Select Play to start','「遊ぶ」で開始'],
    '试用':['Try','試す'],'试戴':['Try on','試着'],'在桌面预览中试用':['Try in the desk preview','デスクプレビューで試す'],'货架':['Shelves','商品棚'],'全部':['All','すべて'],'猫粮':['Food','ごはん'],'玩具':['Toys','おもちゃ'],'摆件':['Desk décor','置き物'],
    '衣服头饰':['Outfits','服・帽子'],'我的物品':['My items','持ち物'],'购买':['Buy','購入'],'投喂':['Feed','あげる'],'逗玩':['Play','遊ぶ'],
    '摆上':['Place','置く'],'收起':['Put away','片づける'],'使用':['Use','使う'],'已选用':['Selected','使用中'],'已拥有':['Owned','所持'],
    '穿戴':['Wear','着せる'],'已摆放':['On desk','設置中'],'已购入':['Purchased','購入済み'],'已投喂':['Fed','ごはんをあげました'],
    '开始逗玩':['Playing','遊んでいます'],'已收起':['Put away','片づけました'],'尚无已购物品':['Your inventory is empty','購入した品はありません'],
    '小鱼脆粮':['Fish-shaped kibble','おさかなカリカリ'],'鲑鱼肉泥':['Salmon pâté','サーモンペースト'],'羽穗逗猫棒':['Feather teaser','羽根じゃらし'],
    '海盐毛线球':['Seabreeze yarn','潮色の毛糸玉'],'玻璃苔瓶':['Moss terrarium','苔のテラリウム'],'弯月小夜灯':['Crescent lamp','三日月ライト'],
    '麦穗围裙':['Wheatfield apron','麦の穂エプロン'],'潮汐水手服':['Tidepool sailor suit','潮色のセーラー服'],
    '每次投喂用一份':['One portion per feed','1回につき1食'],'可重复玩':['Reusable toy','くり返し遊べます'],
    '桌面摆件':['Desk ornament','卓上の置き物'],'番茄钟外观':['Focus clock','ポモドーロ時計'],'装扮':['Wearable','着せ替え'],
    '小鱼干':['Fish treats','おさかな'],'今日奖励':['Daily rewards','今日のごほうび'],'按键进度':['Keystrokes','キー入力'],
    '正在读取…':['Loading…','読み込み中…'],'常备装扮':['Included outfits','標準の衣装'],'项圈与桌面主题':['Collar & desk theme','首輪とデスクテーマ'],
    '项圈':['Collar','首輪'],'桌面主题':['Desk theme','デスクテーマ'],'每项每天可得一次':['Once per activity per day','各項目は1日1回'],
    '再买一份':['Buy another','もう1食購入'],'还差':['Need','あと'],'小鱼干还不够。':['More fish treats needed.','おさかなが足りません。'],
  };
  const lang=()=>window.InkLocale?.language||'zh';
  function tr(key){return lang()==='zh'?key:copy[key]?.[lang()==='ja'?1:0]||window.InkLocale?.text(key)||key;}
  const token=()=>PetRewards.forPet(care);
  const price=n=>PetRewards.amount(token(),n);
  const portion=n=>lang()==='ja'?'残り'+n+'食':lang()==='en'?n+(n===1?' portion':' portions'):'余 '+n+' 份';
  function el(tag,cls,txt){const node=document.createElement(tag);if(cls)node.className=cls;if(txt)node.textContent=txt;return node;}
  const labels=[];
  function label(tag,key,cls){const node=el(tag,cls,tr(key));labels.push([node,key]);return node;}
  function button(cls){const node=el('button',cls);node.type='button';return node;}
  const page=el('div','shop-page'),wallet=el('div','shop-wallet'),walletMain=el('div','shop-wallet-main');
  const amount=el('strong','shop-balance','—'),earning=el('div','shop-earning'),progressTitle=el('div','shop-progress-title');
  const meter=el('progress'),progressCount=el('span'),remaining=el('span','shop-next');
  const currencyName=el('span');
  walletMain.append(currencyName,amount,label('small','所有桌宠共用余额'));progressTitle.append(label('span','按键进度'),progressCount);
  earning.append(progressTitle,meter,remaining);wallet.append(walletMain,earning);page.append(wallet);
  const rewards=el('details','shop-rewards'),rewardSummary=el('summary'),rewardCount=el('span','shop-reward-count');
  rewardSummary.append(label('span','今日奖励'),rewardCount);rewards.append(rewardSummary);
  const rewardsList=el('ul'),rewardValues={};
  for(const [key,title] of Object.entries({breaks:'完成休息',focus:'完成番茄专注',blinks:'成功对眨眼'})){
    const row=el('li','row'),value=el('span');row.append(label('strong',title),value);rewardsList.append(row);rewardValues[key]=value;
  }
  rewards.append(rewardsList,label('p','每项每天可得一次'));page.append(rewards);
  const bar=el('div','shop-head'),title=label('h2','货架'),inventory=button('shop-inventory');bar.append(title,inventory);
  const filters=el('div','shop-filters'),filterBtns=new Map();
  const catalog=el('div','shop-catalog'),empty=label('p','尚无已购物品','shop-empty');
  const notices=el('div','shop-notice');notices.setAttribute('role','status');
  let filter='all',mine=false,state=null,lastNotice=null,portionDue=null;
  const cards=new Map(),free=new Map(),pending=new Map(),lastClick=new Map();
  const filterKeys={all:'全部',food:'猫粮',toy:'玩具',decor:'摆件',outfit:'衣服头饰'};
  for(const [key,title] of Object.entries(filterKeys)){
    const b=button();b.onclick=()=>{filter=key;render();};filters.append(b);filterBtns.set(key,[b,title]);
  }
  inventory.onclick=()=>{mine=!mine;if(mine)filter='all';render();};
  const water=button('shop-water');
  bar.insertBefore(water,inventory);
  water.onclick=()=>{if(state?.ready)send({shop:'water'});};
  page.append(bar,filters,notices,catalog,empty);
  const basicTitle=label('h2','常备装扮'),basic=el('div','bar shop-basics');
  const lookTitle=label('h2','项圈与桌面主题'),looks=el('div','shop-looks');
  page.append(basicTitle,basic,lookTitle,looks);section.append(page);
  for(const [source,key,name,fallback] of [['猫咪','collar','项圈','none'],['桌面','board','桌面主题','cream']]){
    const row=el('label','care-row'),select=el('select');
    for(const [id,text] of Object.entries(PANELS[source][key][1]))select.add(new Option(text,id));
    row.append(label('span',name),select);select.onchange=()=>applyPrefs({[key]:select.value});
    const original=controls[key];controls[key]=value=>{original?.(value);select.value=value||fallback;};
    select.value=care[key]||fallback;looks.append(row);
  }
  function items(){return [...(state?.supplies||[]),...(state?.items||[]).filter(i=>i.cost).map(i=>({...i,category:'outfit'})),
    ...(state?.clocks||[]).map(i=>({...i,category:'clock'}))];}
  // Charge only via the main pet. An acknowledgement may arrive after the
  // user has left the fitting room or started another trial of the same item.
  const redeem=document.getElementById('redeem-fitting');
  const trialLabel=document.querySelector('#preview-fitting span');
  function trialItem(){
    const trial=window.inkPreview?.fitting;
    if(trial?.category==='outfit')return items().find(i=>i.category==='outfit' && i.id===trial.id);
  }
  function renderFitting(){
    const item=trialItem();
    trialLabel.textContent=tr(item?.name||'商品试用中');
    redeem.hidden=!item;
    if(!item)return;
    const busy=pending.has('buy:'+item.id),selected=item.owned && state.selected===item.id;
    const shortfall=item.owned?0:Math.max(0,item.cost-state.balance);
    const text=busy?tr('兑换中…'):selected?tr('已穿戴'):item.owned?tr('穿戴'):
      shortfall?tr('还差')+' '+price(shortfall):tr('兑换并穿戴')+' · '+price(item.cost);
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
      if(verb==='wear'){state.selected=item.id;applyPrefs({wardrobe:item.id});}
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
      img.src=item.category==='outfit'&&!['apron','sailor'].includes(item.id)?'portraits/outfit-'+item.id+'.png':'shop-art/'+item.id+'.png';
      preview.append(img);
    }
    const trial=button('shop-trial');
    trial.onclick=()=>document.dispatchEvent(new CustomEvent('inkpaw-shop-try',{detail:{id:item.id,category:item.category}}));
    preview.append(trial);
    const main=button('shop-action'),extra=button('shop-extra');actions.append(main,extra);
    card.append(name,preview,note,actions);catalog.append(card);
    for(const b of [main,extra])b.onclick=()=>{const latest=items().find(i=>i.id===item.id);if(latest)commit(b.dataset.verb,latest);};
    const refs={card,name,note,main,extra,trial};cards.set(item.id,refs);return refs;
  }
  function setAction(b,verb,text,item,disabled=false){
    b.dataset.verb=verb;b.textContent=text;b.disabled=disabled||!state.ready||pending.has(verb+':'+item.id);
    b.setAttribute('aria-label',tr(item.name)+' · '+text);
  }
  function renderCard(item){
    const {card,name,note,main,extra,trial}=cards.get(item.id)||createCard(item);
    const category=item.category==='clock'?'decor':item.category;
    const species=CatProfiles.speciesOf(care);
    const featured=!item.audience || item.audience.includes(species);
    card.hidden=!featured&&!item.owned;
    const visible=(mine?item.owned:featured)&&(filter==='all'||category===filter);
    card.classList.toggle('shop-filtered',!visible);
    name.textContent=tr(item.name);
    trial.textContent=tr(item.category==='outfit'?'试戴':'试用');trial.title=tr('在桌面预览中试用');
    trial.setAttribute('aria-label',tr(item.name)+' · '+trial.textContent);
    extra.hidden=true;main.classList.remove('shop-equipped');
    const isFood=category==='food',isClock=item.category==='clock';
    const selected=category==='outfit'?state.selected===item.id:isClock?care.deskKit?.clock===item.id:category==='decor'&&state.decor===item.id;
    const kind={food:'每次投喂用一份',toy:'可重复玩',decor:'桌面摆件',outfit:'装扮',clock:'番茄钟外观'}[item.category];
    note.textContent=isFood&&item.owned?portion(item.quantity):selected?tr(isClock||category==='outfit'?'已选用':'已摆放'):tr(kind);
    card.classList.toggle('shop-selected',Boolean(selected));
    const cost=tr('购买')+' · '+price(item.cost);
    if(!item.owned)setAction(main,'buy',cost,item,state.balance<item.cost);
    else if(isFood){
      setAction(main,'use',tr('投喂'),item,!!state.serving);extra.hidden=false;
      setAction(extra,'buy',tr('再买一份')+' · '+price(item.cost),item,state.balance<item.cost);
    }else if(category==='toy')setAction(main,'use',tr('逗玩'),item);
    else if(category==='decor'&&!isClock)setAction(main,selected?'clear':'place',tr(selected?'收起':'摆上'),item);
    else {
      setAction(main,isClock?'clock':'wear',tr(selected?'已选用':isClock?'使用':'穿戴'),item,selected);
      main.classList.toggle('shop-equipped',Boolean(selected));
    }
    return visible;
  }
  function render(){
    renderFitting();
    for(const [node,key] of labels)node.textContent=tr(key);
    for(const [key,[b,text]] of filterBtns){b.textContent=tr(key==='food'?token().food:text);b.setAttribute('aria-pressed',String(key===filter));}
    water.hidden=care.coat!=='inkpaw';
    water.disabled=!state?.ready||!!state.serving;
    water.textContent=tr('添水');
    inventory.textContent=tr('我的物品');inventory.setAttribute('aria-pressed',String(mine));
    currencyName.textContent=tr(token().name);
    amount.textContent=state?.ready?Number(state.balance).toLocaleString():'—';
    meter.max=state?.step||300;meter.value=state?.progress||0;meter.setAttribute('aria-label',tr('按键进度'));
    progressCount.textContent=state?.ready?state.progress+' / '+state.step:'';
    const n=meter.max-meter.value;
    remaining.textContent=!state?.ready?tr('正在读取…'):PetRewards.progress(token(),n);
    const daily=state?.activities||{};rewardCount.textContent=Object.keys(daily).length?Object.values(daily).filter(a=>a.done).length+' / '+Object.keys(daily).length:'';
    for(const [key,out] of Object.entries(rewardValues))out.textContent=daily[key]?(daily[key].done?'✓ ':'+')+price(daily[key].fish):'—';
    const visible=items().map(renderCard).some(Boolean);empty.hidden=visible||!state?.ready||!mine;
    for(const item of (state?.items||[]).filter(i=>!i.cost)){
      const b=free.get(item.id)||button();
      if(!free.has(item.id)){free.set(item.id,b);basic.append(b);b.onclick=()=>commit('wear',item);}
      b.textContent=tr(item.name);b.setAttribute('aria-pressed',String(state.selected===item.id));b.disabled=!state.ready||state.selected===item.id;
    }
    basicTitle.hidden=basic.hidden=!(state?.items?.length);
    notices.textContent=lastNotice?lastNotice.map(tr).join(' · '):'';
  }
  window.revealShopResult=row=>{
    const card=row.closest?.('.shop-card');if(!card)return;
    if(card.classList.contains('shop-filtered')){filter='all';const item=items().find(i=>i.id===card.dataset.product);mine=Boolean(item?.audience&&!item.audience.includes(CatProfiles.speciesOf(care)));render();}
  };
  window.showWardrobe=next=>{
    if(!next||!Array.isArray(next.items))return;
    state=next;
    if(next.ready){
      const owned=[...next.items,...(next.clocks||[]),...(next.supplies||[])].filter(i=>i.owned).map(i=>i.id);
      care.wardrobeOwned=owned;care.shopDecor=next.decor||'';
      controls.wardrobe?.(care.wardrobe);
      window.inkPreview?.sync(care);
    }
    window.paintDeskShop?.(next);
    const out=next.outcome;
    if(out?.verb==='water'){
      lastNotice=['已添水'];
      document.dispatchEvent(new CustomEvent('inkpaw-shop-demo',{detail:{action:'drink',id:'water'}}));
    }else if(out){
      const key=out.verb+':'+out.id,initiated=pending.get(key),item=items().find(i=>i.id===out.id);
      if(initiated){clearTimeout(initiated.timer);pending.delete(key);}
      if(item){
        const kind={buy:'已购入',use:item.category==='food'?'已投喂':'开始逗玩',place:'已摆放',clear:'已收起'}[out.verb];
        let hint=kind;
        if(care.coat==='inkpaw'){
          if(out.verb==='buy')hint={food:'已入包，点投喂开饭',toy:'点逗玩开始',outfit:care.wardrobe===item.id?'已穿戴':'点穿戴即可换装'}[item.category]||kind;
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
        lastNotice=[served.name,served.used>portionDue.used?'已投喂':'还没开吃，口粮已保留'];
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
