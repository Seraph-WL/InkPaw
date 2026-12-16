// Per-device memories and purchases. Includes explicitly entered focus goals, never typed keystrokes.
'use strict';
(() => {
  const DAY_FIELDS = Object.keys({keys:0, pets:0, petSec:0, napSec:0, pushes:0, breaks:0, focus:0, blinks:0});
  const KEEP_DAYS = 35;
  const KEYS_PER_FISH = 300;
  // Each activity pays once per local day. Flags distinguish earned rewards from
  // older activity counts, which were recorded before activity rewards existed.
  const ACTIVITIES = { breaks: { bit: 1, fish: 1 }, focus: { bit: 2, fish: 2 }, blinks: { bit: 4, fish: 1 } };
  const OUTFITS = [
    { id: 'sprout', name: '双叶发芽夹', cost: 1 },
    { id: 'pudding', name: '焦糖布丁帽', cost: 3 },
    { id: 'saturn', name: '环星发箍', cost: 5 },
    { id: 'sakura', name: '双樱花簪', cost: 2 }, { id:'plaid', name:'冬青花领', cost:3 },
    { id: 'apron', name: '麦穗围裙', cost: 3 }, { id: 'sailor', name: '潮汐水手服', cost: 4 },
    { id: 'auto', name: '跟随节日', cost: 0 }, { id: 'none', name: '素颜', cost: 0 },
    { id: 'top', name: '礼帽', cost: 0 }, { id: 'office', name: '工牌', cost: 0 },
    { id:'topOffice', name:'礼帽与工牌', cost:0 },
    { id: 'xmas', name: '冬莓绒帽', cost: 0 }, { id: 'halloween', name: '月牙尖帽', cost: 0 },
    { id: 'birthday', name: '蜂蜜纸王冠', cost: 0 }, { id: 'cny', name: '红围巾', cost: 0 },
  ];
  const CLOCKS=typeof DeskStudio==='undefined'?[]:DeskStudio.clocks;
  const SUPPLIES = [
    { id: 'kibble', name: '小鱼脆粮', audience:['cat','whale','whalegirl'], category: 'food', cost: 1 },
    { id: 'mousse', name: '鲑鱼肉泥', category: 'food', cost: 2 },
    { id: 'teaser', name: '羽穗逗猫棒', audience:['cat'], category: 'toy', cost: 2 },
    { id: 'yarn', name: '海盐毛线球', category: 'toy', cost: 3 },
    { id: 'chickenKibble', name: '鸡肉脆粒', audience:['dog'], category:'food', cost:1 },
    { id: 'tennisBall', name: '草地网球', audience:['dog'], category:'toy', cost:2 },
    { id: 'moss', name: '玻璃苔瓶', category: 'decor', cost: 3 },
    { id: 'lamp', name: '弯月小夜灯', category: 'decor', cost: 4 },
  ];
  const food = SUPPLIES.filter(item => item.category === 'food');
  const goods = [...OUTFITS, ...CLOCKS, ...SUPPLIES.filter(item => item.category !== 'food')];
  const emptyStock = () => Object.fromEntries(food.map(item => [item.id, { bought: 0, used: 0 }]));
  const stockCost = stock => food.reduce((sum, item) => sum + stock[item.id].bought * item.cost, 0);
  const goodsCost = ids => goods.reduce((sum, item) => sum + (ids.includes(item.id) ? item.cost : 0), 0);
  const validDecor = (id, owned) => SUPPLIES.some(item => item.category === 'decor' && item.id === id) && owned.includes(id) ? id : '';
  const milestones = [
    {at:0, name:'刚认识'}, {at:15, name:'混熟了'}, {at:50, name:'亲近'},
    {at:120, name:'黏你'}, {at:300, name:'家人'}
  ];
  function dayKey(date = new Date()) {
    const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    return parts.map(value => String(value).padStart(2,'0')).join('-');
  }
  const calendar = new Intl.DateTimeFormat('en-u-ca-chinese', {month:'numeric', day:'numeric'});
  function fresh() {
    return {v:1, days:{}, bond:0, firstMet:dayKey(), lastSeen:Date.now(), wardrobe:{
      food:emptyStock(), owned:[], decor:'', decorUpdated:0, totalKeys:0, activityFish:0
    }};
  }
  function emptyDay() { return Object.fromEntries(DAY_FIELDS.map(field => [field, 0])); }
  let mem = fresh();
  K.keyCounts?.load(mem);
  let loaded = false, dirty = false, lastSave = 0, persist = !K.deskPreview;
  const num = value => Number.isFinite(value) && value >= 0 ? value : 0;
  const count = n => Math.min(Number.MAX_SAFE_INTEGER, Math.floor(num(n)));
  const keysIn = d => count(d.keys);
  const fishIn = d => Object.values(ACTIVITIES).reduce((n, reward) => n + ((d.fishFlags & reward.bit) ? reward.fish : 0), 0);
  const dailyTotal = (days, value, since = '') => Object.entries(days).reduce(
    (sum, [day, d]) => day >= since ? count(sum + value(d)) : sum, 0);
  const earnedFish = wardrobe => Math.floor(wardrobe.totalKeys / KEYS_PER_FISH) + wardrobe.activityFish;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const validDate = key => datePattern.test(key) && key <= dayKey();
  function focusGoal(value) {
    if (typeof value !== 'string') return '';
    const line = value.split(/[\r\n\u2028\u2029]/, 1)[0].replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    return Array.from(line).slice(0, 120).join('');
  }
  // The counter tracks every session. The journal lists a goal once per day,
  // even when multiple sessions or repeated backup imports share the text.
  function appendGoals(day, values) {
    if (!Array.isArray(values)) return;
    const unique = new Set(day.goals);
    for (const value of values) {
      const goal = focusGoal(value);
      if (goal) unique.add(goal);
    }
    // Bound the 35-day history for the native profile import limit (2 MiB).
    if (unique.size) day.goals = [...unique].slice(-64);
  }
  function readDays(source, skipFuture = false) {
    const days = {};
    for (const [key, day] of Object.entries(source || {})) {
      if (!datePattern.test(key) || (skipFuture && key > dayKey()) || !day || typeof day !== 'object') continue;
      days[key] = Object.fromEntries(DAY_FIELDS.map(f => [f, f === 'keys' ? count(day[f]) : num(day[f])]));
      appendGoals(days[key], day.goals);
      if (Number.isInteger(day.fishFlags) && day.fishFlags > 0 && day.fishFlags < 8) days[key].fishFlags = day.fishFlags;
    }
    return days;
  }
  function purchased(ids, earned) {
    const owned = [];
    for (const id of Array.isArray(ids) ? ids : []) {
      const item = goods.find(o => o.id === id);
      if (!item?.cost || item.cost > earned || owned.includes(id)) continue;
      owned.push(id);
      earned -= item.cost;
    }
    return owned;
  }
  function readWardrobe(saved, days) {
    const wallet = { totalKeys: Math.max(count(saved?.totalKeys), dailyTotal(days, keysIn)),
      activityFish: Math.max(count(saved?.activityFish), dailyTotal(days, fishIn)) };
    const owned = purchased(saved?.owned, earnedFish(wallet));
    const stock = emptyStock();
    mergeStock(stock, saved?.food, earnedFish(wallet) - goodsCost(owned));
    return { ...wallet, owned, food: stock, decor: validDecor(saved?.decor, owned), decorUpdated: count(saved?.decorUpdated) };
  }
  // Cumulative counters prevent replayed purchases, uses and imported backups from adding portions.
  function mergeStock(stock, source, available) {
    for (const item of food) {
      const line = stock[item.id], other = source?.[item.id];
      const extra = Math.max(0, Math.min(count(other?.bought) - line.bought, Math.floor(available / item.cost)));
      line.bought += extra;
      line.used = Math.min(line.bought, Math.max(line.used, count(other?.used)));
      available -= extra * item.cost;
    }
  }
  function trimDays() {
    for (const old of Object.keys(mem.days).sort().slice(0, -KEEP_DAYS)) delete mem.days[old];
    K.keyCounts?.trim(mem);
  }
  function balance() {
    const spent = goodsCost(mem.wardrobe.owned) + stockCost(mem.wardrobe.food);
    return Math.max(0, earnedFish(mem.wardrobe) - spent);
  }
  // A newer backup may already include days which its 35-day card has forgotten. Compare
  // that older prefix once; merge the remaining, dated counts independently.
  function mergedTotal(daysA, totalA, daysB, totalB, merged, value) {
    const from = (days, total) => total > dailyTotal(days, value) ? (Object.keys(days).sort()[0] || dayKey()) : '';
    const start = [from(daysA, totalA), from(daysB, totalB)].sort()[1];
    const prefix = Math.max(totalA - dailyTotal(daysA, value, start), totalB - dailyTotal(daysB, value, start));
    return count(prefix + dailyTotal(merged, value, start));
  }
  let keySaveTimer = null;
  function flushKeys() {
    if (keySaveTimer !== null) clearTimeout(keySaveTimer);
    keySaveTimer = null;
    if (!loaded || !persist) return;
    K.life.tick(true);
    K.life.onShopChange?.();
  }

  function today() {
    const date = dayKey();
    if (mem.days[date]) return mem.days[date];
    const record = emptyDay();
    mem.days[date] = record;
    trimDays();
    return record;
  }
  function adoptEarlyActivity(pending) {
    for (const [date, early] of Object.entries(pending.days)) {
      const current = mem.days[date] ||= emptyDay();
      const paid = fishIn(current);
      for (const metric of DAY_FIELDS) current[metric] += early[metric];
      appendGoals(current, early.goals);
      if (early.keys) K.keyCounts?.add(mem, date, early.keys);
      if (early.fishFlags) {
        current.fishFlags |= early.fishFlags;
        mem.wardrobe.activityFish += fishIn(current) - paid;
      }
    }
    mem.bond += pending.bond;
    mem.wardrobe.totalKeys = count(mem.wardrobe.totalKeys + pending.wardrobe.totalKeys);
  }
  K.life = {
    get mem() { return mem; },
    dayKey, today, focusGoal,
    load(saved) {
      const early = loaded ? null : mem;
      mem = fresh();
      if (saved && typeof saved === 'object') {
        if (validDate(saved.firstMet)) mem.firstMet = saved.firstMet;
        mem.bond = num(saved.bond);
        mem.lastSeen = num(saved.lastSeen) || mem.lastSeen;
        mem.days = readDays(saved.days);
        mem.wardrobe = readWardrobe(saved.wardrobe, mem.days);
      }
      K.keyCounts?.load(mem, saved?.counts);
      if (early) adoptEarlyActivity(early);
      trimDays();
      loaded = true;
      dirty ||= !saved?.wardrobe || !!early && (early.bond > 0 || Object.keys(early.days).length > 0);
      if (persist) K.shopItems?.decor(mem.wardrobe.decor);
      this.onShopChange?.();
      return mem;
    },
    // Compare an offline backup with the live totals. Reimporting one backup is idempotent.
    merge(saved) {
      if (saved?.v !== 1 || !saved.days || typeof saved.days !== 'object') return;
      if (typeof saved.firstMet === 'string' && validDate(saved.firstMet) && saved.firstMet < mem.firstMet) mem.firstMet = saved.firstMet;
      mem.bond = Math.max(mem.bond, num(saved.bond));
      const incoming = readDays(saved.days, true);
      const wardrobe = readWardrobe(saved.wardrobe, incoming);
      const priorDays = { ...mem.days };
      for (const [key, d] of Object.entries(incoming)) {
        const last = mem.days[key] || {};
        mem.days[key] = Object.fromEntries(DAY_FIELDS.map(f => [f, Math.max(num(last[f]), num(d[f]))]));
        appendGoals(mem.days[key], last.goals);
        appendGoals(mem.days[key], d.goals);
        const flags = last.fishFlags | d.fishFlags;
        if (flags) mem.days[key].fishFlags = flags;
      }
      mem.wardrobe.totalKeys = mergedTotal(priorDays, mem.wardrobe.totalKeys, incoming, wardrobe.totalKeys, mem.days, keysIn);
      mem.wardrobe.activityFish = mergedTotal(priorDays, mem.wardrobe.activityFish, incoming, wardrobe.activityFish, mem.days, fishIn);
      K.keyCounts?.merge(mem,saved.counts,incoming);
      const live = mem.wardrobe;
      live.owned = purchased([...live.owned, ...wardrobe.owned], earnedFish(live) - stockCost(live.food));
      mergeStock(live.food, wardrobe.food, balance());
      if (wardrobe.decorUpdated > live.decorUpdated) {
        live.decor = validDecor(wardrobe.decor, live.owned);
        live.decorUpdated = wardrobe.decorUpdated;
      }
      if (persist) K.shopItems?.decor(live.decor);
      trimDays();
      dirty = true;
      this.tick(true);
      this.onShopChange?.();
    },
    // Off for a second cat, so only one cat writes the memory.
    setPersist(on) { persist = !K.deskPreview && on; },
    add(field, n = 1, goal) {
      if (K.deskPreview || !DAY_FIELDS.includes(field) || !num(n)) return;
      const reward = ACTIVITIES[field];
      if (field === 'keys' || reward) {
        if (!persist) return;
        n = count(n);
      }
      const day = today();
      day[field] += n;
      // Save the goal with this same calendar day before flushing a reward.
      if (field === 'focus' && n) appendGoals(day, [goal]);
      dirty = true;
      if (field === 'keys') {
        K.keyCounts?.add(mem,dayKey(),n);
        const old = mem.wardrobe.totalKeys;
        mem.wardrobe.totalKeys = count(old + n);
        if (Math.floor(old / KEYS_PER_FISH) !== Math.floor(mem.wardrobe.totalKeys / KEYS_PER_FISH)) flushKeys();
        else if (keySaveTimer === null) keySaveTimer = setTimeout(flushKeys, 2000);
      } else if (reward && n && !(day.fishFlags & reward.bit)) {
        day.fishFlags |= reward.bit;
        mem.wardrobe.activityFish += reward.fish;
        flushKeys();
      } else if (field === 'focus' && n) this.tick(true);
    },
    resolveClock(id, sharedOwned) {
      if(id==='custom')return id;
      const owned=persist?mem.wardrobe.owned:sharedOwned;
      return CLOCKS.some(c=>c.id===id)&&Array.isArray(owned)&&owned.includes(id)?id:'classic';
    },
    resolveWardrobe(id, sharedOwned) {
      const item = OUTFITS.find(o => o.id === id);
      const owned = persist ? mem.wardrobe.owned : sharedOwned;
      return item && (!item.cost || (Array.isArray(owned) && owned.includes(id))) ? id : 'auto';
    },
    shop(action = 'refresh', selected = 'auto') {
      if (!persist) return null;
      const wallet = mem.wardrobe;
      let notice = '', outcome;
      const [verb, id, revision, ...extra] = typeof action === 'string' ? action.split(':') : [];
      const item = [...goods, ...food].find(entry => entry.id === id);
      const stock = wallet.food[id];
      if (loaded && action==='water' && K.cat?.art?.id==='inkpaw') {
        if(K.requestCare('water'))outcome={verb:'water',id:'water'};
        else notice='等它忙完再试试。';
      } else if (loaded && item && !extra.length) {
        const owns = wallet.owned.includes(id);
        if (verb === 'buy' && item.cost && (stock ? revision === String(stock.bought) : !owns && revision === undefined)) {
          if (balance() < item.cost) notice = '余额不足。';
          else {
            if (stock) stock.bought++; else wallet.owned.push(id);
            this.tick(true);
            notice = '已获得' + item.name + '。';
            outcome = { verb, id };
          }
        } else if (verb === 'use' && (stock ? stock.bought > stock.used && revision === String(stock.used)
          : item.category === 'toy' && owns && revision === undefined)) {
          if(K.cat?.art?.id==='inkpaw'){
            // Reserve only in this session. Revalidate the wallet at the first
            // bite so interrupted serving, import or exit cannot lose a portion.
            const consume=stock?()=>{
              const current=mem.wardrobe.food[id];
              if(!persist || current!==stock || String(current.used)!==revision || current.used>=current.bought)return false;
              current.used++;
              this.tick(true);
              this.onShopChange?.();
              return true;
            }:null;
            if(K.requestCare(id,consume))outcome={verb,id,serving:!!stock};
            else notice='等它忙完再试试。';
          }else{
            if (stock) { stock.used++; this.tick(true); }
            if(stock && K.cat?.art?.hasFloorPose)K.shopItems?.clearUse();
            else K.shopItems?.use(id);
            K.reactToItem?.((stock ? 'food:' : 'play:') + id);
            outcome = { verb, id };
          }
        } else if ((verb === 'place' || verb === 'clear') && owns && item.category === 'decor' && revision === undefined) {
          const target = verb === 'place' ? id : '';
          if (wallet.decor !== target && (verb === 'place' || wallet.decor === id)) {
            wallet.decor = target;
            wallet.decorUpdated = Math.max(Date.now(), wallet.decorUpdated + 1);
            this.tick(true);
            K.shopItems?.decor(target);
            outcome = { verb, id };
          }
        }
      }
      return { ready: loaded, balance: balance(), step: KEYS_PER_FISH, progress: wallet.totalKeys % KEYS_PER_FISH,
        selected: this.resolveWardrobe(selected), decor: wallet.decor, notice, outcome,
        supplies: SUPPLIES.map(item => {
          const stock = wallet.food[item.id];
          return stock ? { ...item, ...stock, quantity: stock.bought - stock.used, owned: stock.bought > stock.used }
            : { ...item, owned: wallet.owned.includes(item.id) };
        }),
        activities: Object.fromEntries(Object.entries(ACTIVITIES).map(([key, r]) =>
          [key, { fish: r.fish, done: Boolean(mem.days[dayKey()]?.fishFlags & r.bit) }])),
        clocks:CLOCKS.map(item=>({...item,owned:mem.wardrobe.owned.includes(item.id)})),
        items: OUTFITS.map(item => ({ ...item, owned: !item.cost || mem.wardrobe.owned.includes(item.id) })) };
    },
    addBond(points) {
      if (K.deskPreview || !Number.isFinite(points)) return;
      mem.bond = Math.max(0, mem.bond + points);
      dirty = true;
    },
    level() {
      const index = milestones.filter(stage => mem.bond >= stage.at).length - 1;
      const stage = milestones[index];
      const next = milestones[index + 1]?.at;
      return {name:stage.name, level:index + 1, next,
        progress:next === undefined ? 1 : (mem.bond - stage.at) / (next - stage.at)};
    },
    daysTogether() {
      return Math.max(1, 1 + (Date.parse(dayKey()) - Date.parse(mem.firstMet)) / 86400000);
    },
    tick(force = false) {
      const time = Date.now();
      if (!(loaded && persist && (force || (dirty && time - lastSave >= 60000)))) return;
      mem.lastSeen = lastSave = time;
      dirty = false;
      window.webkit?.messageHandlers?.cat?.postMessage({memory:mem});
    },
    festival(date = new Date()) {
      const today = dayKey(date), monthDay = today.slice(5);
      if (monthDay >= '12-18' && monthDay <= '12-26') return 'xmas';
      if (monthDay >= '10-29' && monthDay <= '11-01') return 'halloween';
      // The three days leading up to lunar new year and its first eight days.
      if (date.getMonth() < 3) {
        for (let offset = -7; offset <= 3; offset++) {
          const probe = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
          const parts = calendar.formatToParts(probe);
          if (parts.find(p => p.type === 'month')?.value === '1' &&
              parts.find(p => p.type === 'day')?.value === '1') return 'cny';
        }
      }
      return today > mem.firstMet && monthDay === mem.firstMet.slice(5) ? 'birthday' : null;
    },
    winter(date = new Date()) { return date.getMonth() === 11 || date.getMonth() <= 1; }
  };
  window.addEventListener('pagehide', () => { if (keySaveTimer !== null) flushKeys(); });
})();
