// Per-device memories and purchases. Includes explicitly entered focus goals, never typed keystrokes.
'use strict';
(() => {
  const DAY_FIELDS = Object.keys({keys:0, pets:0, petSec:0, napSec:0, pushes:0, breaks:0, focus:0, blinks:0});
  const KEEP_DAYS = 35;
  const POSTCARD_DAYS = [7,30,100];
  const {step:KEYS_PER_TILE, activities:ACTIVITIES, activityTotal:tilesIn} = PetRewards;
  const OUTFITS = [
    { id: 'sprout', name: '双叶发芽夹', cost: 5 },
    { id: 'pudding', name: '焦糖布丁帽', cost: 10 },
    { id: 'saturn', name: '环星发箍', cost: 24 },
    { id: 'sakura', name: '双樱花簪', cost: 8 }, { id:'plaid', name:'冬青花领', cost:12 },
    { id: 'apron', name: '麦穗围裙', cost: 15, slot:'torso', tucksFur:true, hidesNeck:false },
    { id: 'sailor', name: '潮汐水手服', cost: 20, slot:'torso', tucksFur:true, hidesNeck:false },
    { id: 'sweater', name: /*i18n*/ '暖冬麻花针织毛衣', cost:18, slot:'torso', tucksFur:true, hidesNeck:false },
    { id: 'raincoat', name: /*i18n*/ '明黄连帽小雨衣', cost:20, slot:'torso', tucksFur:true, hidesNeck:true },
    { id: 'auto', name: '跟随节日', cost: 0 }, { id: 'none', name: '素颜', cost: 0 },
    { id: 'top', name: '礼帽', cost: 0 }, { id: 'office', name: '工牌', cost: 0 },
    { id:'topOffice', name:'礼帽与工牌', cost:0 },
    { id: 'xmas', name: '冬莓绒帽', cost: 0 }, { id: 'halloween', name: '月牙尖帽', cost: 0 },
    { id: 'birthday', name: '蜂蜜纸王冠', cost: 0 }, { id: 'cny', name: '红围巾', cost: 0 },
  ];
  // Separate slot from outfits. Music never consumes an item or buys one.
  const HEADPHONES=[
    {id:'phonesRetro',name:/*i18n*/ '焦糖复古耳机',cost:0},
    {id:'phonesMint',name:/*i18n*/ '薄荷星翼耳机',cost:12},
    {id:'phonesBloom',name:/*i18n*/ '樱花耳机',cost:16},
    {id:'phonesVinyl',name:/*i18n*/ '黑胶唱片耳机',cost:22},
  ];
  const CLOCKS=typeof DeskStudio==='undefined'?[]:DeskStudio.clocks;
  const SUPPLIES = [
    { id: 'kibble', name: '小鱼干', audience:['cat'], category: 'food', cost: 1 },
    { id: 'mousse', name: '鲑鱼肉泥', audience:['cat'], category: 'food', cost: 2 },
    { id: 'teaser', name: '羽穗逗猫棒', audience:['cat'], category: 'toy', cost: 8 },
    { id: 'yarn', name: '海盐毛线球', category: 'toy', cost: 10 },
    { id: 'boneBiscuit', name: '骨头饼干', audience:['dog'], category:'food', cost:1 },
    { id: 'chickenKibble', name: '鸡肉脆粒', audience:['dog'], category:'food', cost:2 },
    { id: 'krill', name: '磷虾干', audience:['whale','whalegirl'], category:'food', cost:1 },
    { id: 'tennisBall', name: '草地网球', audience:['dog'], category:'toy', cost:8 },
    { id: 'moss', name: '玻璃苔瓶', category: 'decor', cost: 15 },
    { id: 'lamp', name: '弯月小夜灯', category: 'decor', cost: 20 },
  ];
  const food = SUPPLIES.filter(item => item.category === 'food');
  const editions=Editions.ids.map(id=>({
    id,name:Editions.designs[id].name,cost:36,category:'decor'
  }));
  // A pin has no fabric footprint. New outfits declare their neckline
  // and coat clearance alongside the item.
  const garments = new Map(OUTFITS.filter(g=>g.slot==='torso').map(({id,tucksFur,hidesNeck})=>
    [id,Object.freeze({id,tucksFur,hidesNeck})]));
  garments.set('postal',Object.freeze({id:'postal',tucksFur:false,hidesNeck:false}));
  const goods = [...editions, ...OUTFITS, ...HEADPHONES, ...CLOCKS, ...SUPPLIES.filter(item => item.category !== 'food')];
  const emptyStock = () => Object.fromEntries(food.map(item => [item.id, { bought: 0, used: 0 }]));
  const stockCost = stock => food.reduce((sum, item) => sum + stock[item.id].bought * item.cost, 0);
  const goodsCost = ids => goods.reduce((sum, item) => sum + (ids.includes(item.id) ? item.cost : 0), 0);
  const validDecor = (id, owned) => goods.some(item => item.category === 'decor' && item.id === id) && owned.includes(id) ? id : '';
  const milestones = [
    {at:0, name:'刚认识'}, {at:15, name:'混熟了'}, {at:50, name:'亲近'},
    {at:120, name:'黏你'}, {at:300, name:'家人'}
  ];
  function dayKey(date = new Date()) {
    const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
    return parts.map(value => String(value).padStart(2,'0')).join('-');
  }
  const calendar = new Intl.DateTimeFormat('en-u-ca-chinese', {month:'numeric', day:'numeric'});
  const emptyPostcard = () => ({days:[], pendingWeek:'', readWeek:'', firstGlyph:false});
  function fresh() {
    return {v:1, days:{}, bond:0, firstMet:dayKey(), lastSeen:Date.now(), postcard:emptyPostcard(), wardrobe:{
      food:emptyStock(), owned:[], decor:'', decorUpdated:0, totalKeys:0, activityTiles:0, collectedGlyphs:[], deskGlyphs:[], typesUpdated:0
    }};
  }
  function emptyDay() {
    return {...Object.fromEntries(DAY_FIELDS.map(field => [field,0])), hours:Array(24).fill(0), glyphs:[], glyphCounts:{}};
  }
  let mem = fresh();
  K.keyCounts?.load(mem);
  let loaded = false, dirty = false, postcardDirty = false, lastSave = 0, persist = !K.deskPreview;
  const num = value => Number.isFinite(value) && value >= 0 ? value : 0;
  const count = n => Math.min(Number.MAX_SAFE_INTEGER, Math.floor(num(n)));
  const keysIn = d => count(d.keys);
  const dailyTotal = (days, value, since = '') => Object.entries(days).reduce(
    (sum, [day, d]) => day >= since ? count(sum + value(d)) : sum, 0);
  const earnedTiles = wardrobe => Math.floor(wardrobe.totalKeys / KEYS_PER_TILE) + wardrobe.activityTiles;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  function validDate(key) {
    if (typeof key !== 'string' || !datePattern.test(key) || key > dayKey()) return false;
    const date = new Date(key);
    return Number.isFinite(+date) && date.toISOString().slice(0,10) === key;
  }
  function petName(value) {
    if (typeof value !== 'string') return '';
    const clean = value.replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\u200b\u2028\u2029]/gu, '').trim();
    return Array.from(clean).slice(0,16).join('').trim();
  }
  // Encode each local calendar label as a day number. UTC is used only for
  // the conversion, so a 23- or 25-hour day still occupies exactly one slot.
  const ordinal = key => Date.parse(key) / 86400000;
  function visit(key) {
    const card = mem.postcard;
    if (card.days.length >= POSTCARD_DAYS.at(-1)) return;
    const n = ordinal(key);
    if (card.days.includes(n)) return;
    card.days.push(n);
    postcardDirty = true;
    card.days.sort((a,b) => a-b);
    if (POSTCARD_DAYS.includes(card.days.length)) {
      const week = PetRewards.weekKey(new Date(key+'T12:00:00'));
      if (card.readWeek !== week) card.pendingWeek = week;
    }
  }
  function mergePostcard(saved, records) {
    const card = mem.postcard, week = PetRewards.weekKey(), today = ordinal(dayKey());
    const dates = new Set(card.days);
    let first = saved?.firstGlyph === true;
    // The first 100 distinct days suffice for all milestones. Keep no older
    // activity detail and never fill gaps from a first-meeting timestamp.
    if (Array.isArray(saved?.days)) {
      for (const n of saved.days.slice(0,POSTCARD_DAYS.at(-1))) {
        if (Number.isInteger(n) && n >= 0 && n <= today) dates.add(n);
      }
    }
    for (const [key,record] of Object.entries(records)) {
      dates.add(ordinal(key));
      first ||= record.glyphs.some(g => g.source === 'first');
    }
    card.days = [...dates].sort((a,b)=>a-b).slice(0,POSTCARD_DAYS.at(-1));
    card.firstGlyph ||= first;
    if (validDate(saved?.readWeek) && new Date(saved.readWeek).getUTCDay()===1 && saved.readWeek > card.readWeek) {
      card.readWeek = saved.readWeek;
    }
    // Never play catch-up for milestones already in a legacy archive.
    const reachedToday = card.days.at(-1)===today && POSTCARD_DAYS.includes(card.days.length);
    const pending = saved?.pendingWeek===week || card.pendingWeek===week || reachedToday;
    card.pendingWeek = pending && card.readWeek!==week ? week : '';
    return first;
  }
  let envelopeShown = false;
  function envelope(show) {
    if (show === envelopeShown || !K.shopItems?.envelope) return;
    envelopeShown = show;
    K.shopItems.envelope(show);
  }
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
  const sumBins = bins => Object.values(bins).reduce((sum,n) => sum+n,0);
  function addFace(counts,ch) {
    counts[ch] = count((counts[ch] || 0) + 1);
  }
  function readDays(source) {
    const days = {};
    if (!source || typeof source!=='object' || Array.isArray(source)) return days;
    for (const [key, day] of Object.entries(source)) {
      if (!validDate(key) || !day || typeof day !== 'object' || Array.isArray(day)) continue;
      const d = days[key] = emptyDay();
      for (const field of DAY_FIELDS) d[field] = field === 'keys' ? count(day[field]) : num(day[field]);
      appendGoals(d, day.goals);
      const flags = day.tileFlags ?? day.fishFlags;
      if (Number.isInteger(flags) && flags > 0 && flags < 8) d.tileFlags = flags;
      if (Array.isArray(day.hours)) {
        let remaining = d.keys;
        for (let i=0; i<24; i++) {
          const n = day.hours[i];
          if (!Number.isSafeInteger(n) || n<1 || n>remaining) continue;
          d.hours[i] = n;
          remaining -= n;
        }
      }
      let first = false;
      d.glyphs = PetRewards.recent(day.glyphs).filter(g => {
        if (g.source!=='first') return true;
        if (first || g.ch!=='初') return false;
        first = true;
        return true;
      });
      for (const {ch} of d.glyphs) addFace(d.glyphCounts,ch);
      if (day.glyphCounts && typeof day.glyphCounts==='object' && !Array.isArray(day.glyphCounts)) {
        for (const {ch} of PetRewards.glyphs) {
          const n = day.glyphCounts[ch];
          if (Number.isSafeInteger(n) && n>0) d.glyphCounts[ch] = Math.max(d.glyphCounts[ch] || 0,n);
        }
      }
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
      activityTiles: Math.max(count(saved?.activityTiles ?? saved?.activityFish), dailyTotal(days, tilesIn)),
      collectedGlyphs: PetRewards.collected(saved?.collectedGlyphs, Object.values(days).flatMap(d => Object.keys(d.glyphCounts))) };
    wallet.deskGlyphs = PetRewards.collected(saved?.deskGlyphs).filter(ch=>wallet.collectedGlyphs.includes(ch)).slice(0,3);
    wallet.typesUpdated = count(saved?.typesUpdated);
    const owned = purchased(saved?.owned, earnedTiles(wallet));
    const stock = emptyStock();
    mergeStock(stock, saved?.food, earnedTiles(wallet) - goodsCost(owned));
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
    return Math.max(0, earnedTiles(mem.wardrobe) - spent);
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

  function recordFor(date) {
    if (mem.days[date]) return mem.days[date];
    const record = emptyDay();
    mem.days[date] = record;
    if (persist && loaded) visit(date);
    trimDays();
    return record;
  }
  function today() { return recordFor(dayKey()); }
  // The drawing boundary accepts a count, never the content or position of a key.
  function drop(day, source, count) {
    const known = new Set(mem.wardrobe.collectedGlyphs);
    for (let i=0; i<count; i++) {
      const glyph = PetRewards.draw(source);
      known.add(glyph.ch);
      addFace(day.glyphCounts,glyph.ch);
      day.glyphs.push(glyph);
      if (day.glyphs.length > 16) day.glyphs.shift();
    }
    mem.wardrobe.collectedGlyphs = [...known];
  }
  function addKeys(day, n) {
    const wallet = mem.wardrobe, old = wallet.totalKeys;
    wallet.totalKeys = count(old + n);
    const earned = Math.floor(wallet.totalKeys / KEYS_PER_TILE) - Math.floor(old / KEYS_PER_TILE);
    if (earned) {
      drop(day, 'keys', earned);
      K.shopItems?.press?.userData.flash();
    }
    return earned;
  }
  function award(day, source) {
    const reward = ACTIVITIES[source];
    if (day.tileFlags & reward.bit) return false;
    day.tileFlags |= reward.bit;
    mem.wardrobe.activityTiles += reward.tiles;
    drop(day, source, reward.tiles);
    return true;
  }
  // Defer settlement until the saved remainder and today's flags are known.
  function adoptEarlyActivity(pending) {
    for (const [date, early] of Object.entries(pending.days)) {
      const current = mem.days[date] ||= emptyDay();
      for (const metric of DAY_FIELDS) current[metric] += early[metric];
      if (persist) visit(date);
      for (let h=0; h<24; h++) current.hours[h] += early.hours[h];
      appendGoals(current, early.goals);
      if (early.keys) K.keyCounts?.add(mem, date, early.keys);
      addKeys(current, early.keys);
      for (const source of Object.keys(ACTIVITIES)) if (early[source]) award(current, source);
    }
    mem.bond += pending.bond;
  }
  // The device ledger settles the day's key total. Independent additions
  // can share a bucket. With partial overlap, keep only provable increases.
  function joinBins(target, values, budget) {
    if (budget<=0) return;
    const overlap = Math.max(0,sumBins(values)-budget);
    for (const [slot,n] of Object.entries(values)) {
      const current = target[slot] || 0;
      const added = Math.min(budget, Math.max(0,n-Math.min(overlap,current)));
      if (added>0) target[slot] = count(current + added);
      budget -= added;
    }
  }
  function mergeBins(day, base, other) {
    if (!other.hours) return;
    const a = sumBins(base.hours), b = sumBins(other.hours);
    // A legacy backup can contain keys with no hourly evidence. Keep that
    // gap instead of assigning all of the old keys to a recent hour.
    const known = Math.max(a,b,day.keys - Math.max(base.keys-a,other.keys-b));
    joinBins(day.hours,other.hours,known-a);
    const extra = {...other.glyphCounts};
    // Daily bonus draws are accounted for by the flag union.
    for (const g of other.glyphs) if (g.source !== 'keys') extra[g.ch]--;
    const more = Math.ceil((day.keys-base.keys)/KEYS_PER_TILE);
    joinBins(day.glyphCounts,extra,Math.max(more,sumBins(extra)-sumBins(day.glyphCounts)));
  }
  K.life = {
    get mem() { return mem; },
    dayKey, today, focusGoal,
    load(saved) {
      const collection = mem.wardrobe.collectedGlyphs;
      const early = loaded ? null : mem;
      mem = fresh();
      postcardDirty = false;
      if (saved && typeof saved === 'object') {
        if (validDate(saved.firstMet)) mem.firstMet = saved.firstMet;
        const name = petName(saved.petName);
        if (name) mem.petName = name;
        mem.bond = num(saved.bond);
        mem.lastSeen = num(saved.lastSeen) || mem.lastSeen;
        mem.days = readDays(saved.days);
        mergePostcard(saved.postcard,mem.days);
        postcardDirty = !saved.postcard && mem.postcard.days.length>0;
        mem.wardrobe = readWardrobe(saved.wardrobe, mem.days);
      }
      mem.wardrobe.collectedGlyphs = PetRewards.collected(collection, mem.wardrobe.collectedGlyphs);
      K.keyCounts?.load(mem, saved?.counts);
      if (early) adoptEarlyActivity(early);
      trimDays();
      loaded = true;
      dirty ||= !saved?.wardrobe || mem.wardrobe.collectedGlyphs.length !== saved.wardrobe.collectedGlyphs?.length
        || !!early && (early.bond > 0 || Object.keys(early.days).length > 0);
      if (persist) K.shopItems?.decor?.(mem.wardrobe.decor);
      this.onShopChange?.();
      return mem;
    },
    // Compare an offline backup with the live totals. Reimporting one backup is idempotent.
    merge(saved) {
      if (saved?.v !== 1 || !saved.days || typeof saved.days !== 'object' || Array.isArray(saved.days)) return;
      if (typeof saved.firstMet === 'string' && validDate(saved.firstMet) && saved.firstMet < mem.firstMet) mem.firstMet = saved.firstMet;
      const name = petName(saved.petName);
      if (!mem.petName && name) mem.petName = name;
      mem.bond = Math.max(mem.bond, num(saved.bond));
      const incoming = readDays(saved.days);
      const priorGift = mem.postcard.firstGlyph;
      const importedGift = mergePostcard(saved.postcard,incoming);
      const wardrobe = readWardrobe(saved.wardrobe, incoming);
      const priorDays = { ...mem.days };
      const overlaps = [];
      for (const [key, d] of Object.entries(incoming)) {
        const last = mem.days[key] || {};
        const day = mem.days[key] = Object.fromEntries(DAY_FIELDS.map(f => [f, Math.max(num(last[f]), num(d[f]))]));
        appendGoals(day, last.goals);
        appendGoals(day, d.goals);
        // Daily lists are rolling snapshots. Keep the more advanced one on overlap,
        // plus any newly earned daily bonuses. Re-importing must not duplicate draws.
        const newer = d.keys > (last.keys ?? -1) || (d.keys === last.keys &&
          (d.glyphs.length > last.glyphs.length || (d.glyphs.length === last.glyphs.length && sumBins(d.glyphCounts)>sumBins(last.glyphCounts))));
        const [base, other] = newer ? [d,last] : [last,d];
        const newFlags = other.tileFlags & ~base.tileFlags;
        const hasGift = newer ? importedGift : priorGift;
        const bonuses = (other.glyphs || []).filter(g => g.source==='first'
          ? !hasGift : newFlags & ACTIVITIES[g.source]?.bit);
        day.glyphs = [...base.glyphs, ...bonuses].slice(-16);
        day.hours = base.hours.slice();
        day.glyphCounts = {...base.glyphCounts};
        for (const g of bonuses) addFace(day.glyphCounts,g.ch);
        overlaps.push([day,base,other]);
        const flags = last.tileFlags | d.tileFlags;
        if (flags) day.tileFlags = flags;
      }
      mem.wardrobe.totalKeys = mergedTotal(priorDays, mem.wardrobe.totalKeys, incoming, wardrobe.totalKeys, mem.days, keysIn);
      mem.wardrobe.activityTiles = mergedTotal(priorDays, mem.wardrobe.activityTiles, incoming, wardrobe.activityTiles, mem.days, tilesIn);
      K.keyCounts?.merge(mem,saved.counts,incoming);
      for (const args of overlaps) mergeBins(...args);
      const live = mem.wardrobe;
      live.collectedGlyphs = PetRewards.collected(live.collectedGlyphs, wardrobe.collectedGlyphs);
      live.owned = purchased([...live.owned, ...wardrobe.owned], earnedTiles(live) - stockCost(live.food));
      mergeStock(live.food, wardrobe.food, balance());
      if (wardrobe.typesUpdated > live.typesUpdated) {
        live.deskGlyphs = wardrobe.deskGlyphs;
        live.typesUpdated = wardrobe.typesUpdated;
      }
      if (wardrobe.decorUpdated > live.decorUpdated) {
        live.decor = validDecor(wardrobe.decor, live.owned);
        live.decorUpdated = wardrobe.decorUpdated;
      }
      if (persist) K.shopItems?.decor?.(live.decor);
      trimDays();
      dirty = true;
      this.tick(true);
      this.onShopChange?.();
    },
    // Off for a second cat, so only one cat writes the memory.
    setPersist(on) {
      persist = !K.deskPreview && on;
      if (!persist) envelope(false);
    },
    setPetName(value) {
      if (!persist || !loaded) return false;
      const name = petName(value);
      if (!name || name === mem.petName) return false;
      mem.petName = name;
      this.tick(true);
      return true;
    },
    firstGlyph() {
      if (!persist || !loaded || mem.postcard.firstGlyph) return false;
      drop(today(),'first',1);
      mem.postcard.firstGlyph = true;
      this.tick(true);
      this.onShopChange?.();
      return true;
    },
    checkPostcard() {
      if (!persist || !loaded) return false;
      const now = new Date(), weekday = now.getDay(), week = PetRewards.weekKey(now);
      const card = mem.postcard, prior = card.pendingWeek;
      visit(dayKey(now));
      const friday = (weekday === 5 && now.getHours() >= 17) || weekday===6 || weekday===0;
      const show = card.readWeek !== week && (friday || card.pendingWeek === week);
      card.pendingWeek = show ? week : '';
      if (postcardDirty || prior !== card.pendingWeek) this.tick(true);
      envelope(show);
      return show;
    },
    readWeekly() {
      if (!persist || !loaded) return false;
      const now = new Date(), week = PetRewards.weekKey(now), card = mem.postcard;
      visit(dayKey(now));
      const changed = postcardDirty || card.readWeek !== week || !!card.pendingWeek;
      card.readWeek = week;
      card.pendingWeek = '';
      if (changed) this.tick(true);
      envelope(false);
      return changed;
    },
    add(field, n = 1, goal) {
      if (K.deskPreview || !DAY_FIELDS.includes(field) || !num(n)) return;
      const reward = ACTIVITIES[field];
      if (field === 'keys' || reward) {
        if (!persist) return;
        n = count(n);
      }
      if (!n) return;
      const now = new Date(), date = dayKey(now), day = recordFor(date);
      day[field] += n;
      // Save the goal with this same calendar day before flushing a reward.
      if (field === 'focus' && n) appendGoals(day, [goal]);
      dirty = true;
      if (field === 'keys') {
        day.hours[now.getHours()] += n;
        K.keyCounts?.add(mem,date,n);
        if (!loaded) return;
        if (addKeys(day, n)) flushKeys();
        else if (keySaveTimer === null) keySaveTimer = setTimeout(flushKeys, 2000);
      } else if (loaded && reward && n && award(day, field)) {
        flushKeys();
      } else if (field === 'focus' && n) this.tick(true);
    },
    resolveClock(id, sharedOwned) {
      if(id==='custom')return id;
      const owned=persist?mem.wardrobe.owned:sharedOwned;
      return CLOCKS.some(c=>c.id===id)&&Array.isArray(owned)&&owned.includes(id)?id:'classic';
    },
    resolveHeadphones(id,sharedOwned) {
      const owned=persist?mem.wardrobe.owned:sharedOwned;
      return [...HEADPHONES,...editions].some(item=>id===item.id) && Array.isArray(owned) && owned.includes(id)?id:'phonesRetro';
    },
    // Fill empty slots in priority order. “素颜” is an explicit opt-out.
    // The postal edition pins to the bib, unlike the other ear charms.
    wearSlots(choice, holiday, collar, headphones=null, eyewear=null) {
      return WearSlots.resolve(choice,holiday,collar,headphones,eyewear,garments);
    },
    resolveWardrobe(id, sharedOwned) {
      if(!WearSlots.valid(id))return 'auto';
      const owned=persist ? mem.wardrobe.owned : sharedOwned;
      const allowed=id.split('+').filter(part=>{
        const item=OUTFITS.find(o=>o.id===part)||editions.find(o=>o.id===part);
        return item && (!item.cost || Array.isArray(owned) && owned.includes(part));
      });
      return allowed.join('+') || 'auto';
    },
    canServe(id) {
      if(id==='water')return true;
      const item=SUPPLIES.find(entry=>entry.id===id);
      return !!item && ['food','toy'].includes(item.category) && PetRewards.fits(item,K.cat?.species);
    },
    shop(action = 'refresh', selected = 'auto') {
      if (!persist) return null;
      const wallet = mem.wardrobe;
      let notice = '', outcome;
      const [verb, id, revision, ...extra] = typeof action === 'string' ? action.split(':') : [];
      const item = [...goods, ...food].find(entry => entry.id === id);
      const stock = wallet.food[id];
      const canFeed = () => PetRewards.fits(item, K.cat?.species);
      if (loaded && verb==='types' && typeof id==='string' && revision===undefined) {
        const chars=[...id];
        if (chars.length<=3 && new Set(chars).size===chars.length &&
            chars.every(ch=>wallet.collectedGlyphs.includes(ch)) && wallet.deskGlyphs.join('')!==id) {
          wallet.deskGlyphs=chars;
          wallet.typesUpdated=Math.max(Date.now(),wallet.typesUpdated+1);
          this.tick(true);
        }
      } else if (loaded && action==='water' && K.cat?.art?.fullFigure) {
        if(K.requestCare('water'))outcome={verb:'water',id:'water'};
        else notice='等它忙完再试试。';
      } else if (loaded && item && !extra.length && (!stock || canFeed())) {
        const owns = wallet.owned.includes(id);
        if (verb === 'buy' && item.cost && (stock ? revision === String(stock.bought) : !owns && revision === undefined)) {
          if (balance() < item.cost) notice = '活字还不够。';
          else {
            if (stock) stock.bought++; else wallet.owned.push(id);
            this.tick(true);
            notice = '已换取' + item.name + '。';
            outcome = { verb, id };
          }
        } else if (verb === 'use' && (stock ? stock.bought > stock.used && revision === String(stock.used)
          : item.category === 'toy' && owns && revision === undefined)) {
          if(this.canServe(id) && K.cat?.art?.mesh){
            // Reserve only in this session. Revalidate the wallet at the first
            // bite so interrupted serving, import or exit cannot lose a portion.
            const consume=stock?()=>{
              const current=mem.wardrobe.food[id];
              if(!persist || !canFeed() || current!==stock || String(current.used)!==revision || current.used>=current.bought)return false;
              current.used++;
              this.tick(true);
              this.onShopChange?.();
              return true;
            }:null;
            if(K.requestCare(id,consume))outcome={verb,id,serving:!!stock};
            else notice='等它忙完再试试。';
          }else notice='等它忙完再试试。';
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
      return { ready: loaded, balance: balance(), step: KEYS_PER_TILE, progress: wallet.totalKeys % KEYS_PER_TILE,
        glyphs: PetRewards.recent(mem.days[dayKey()]?.glyphs), collectedGlyphs: [...wallet.collectedGlyphs],
        selected: this.resolveWardrobe(selected), decor: wallet.decor, deskGlyphs:[...wallet.deskGlyphs], notice, outcome,
        supplies: SUPPLIES.map(item => {
          const stock = wallet.food[item.id];
          return stock ? { ...item, ...stock, quantity: stock.bought - stock.used, owned: stock.bought > stock.used }
            : { ...item, owned: wallet.owned.includes(item.id) };
        }),
        activities: Object.fromEntries(Object.entries(ACTIVITIES).map(([key, r]) =>
          [key, { tiles: r.tiles, done: Boolean(mem.days[dayKey()]?.tileFlags & r.bit) }])),
        editions:editions.map(item=>({...item,owned:wallet.owned.includes(item.id)})),
        headphones:HEADPHONES.map(item=>({...item,owned:!item.cost || wallet.owned.includes(item.id)})),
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
      dirty = postcardDirty = false;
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
