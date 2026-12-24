// Letterpress faces are decorative. Draws only see a reward category and the local clock.
'use strict';
const PetRewards = (() => {
  const step = 300;
  const activities = { breaks:{bit:1, tiles:1}, focus:{bit:2, tiles:2}, blinks:{bit:4, tiles:1} };
  const sources = {first:/*i18n*/ '初见纪念', keys:'敲满 300 键落字', focus:'完成番茄专注', breaks:'完成休息', blinks:'成功对眨眼'};
  function row(category, chars, traditional, glosses, rare = false) {
    const words = glosses.split('|');
    if (chars.length !== traditional.length || chars.length !== words.length) throw Error('Invalid letterpress row');
    return [...chars].map((ch,i) => ({ch, tw:traditional[i], en:words[i], category, rare}));
  }
  const glyphs = [
    ...row(/*i18n*/ '书房光阴', '书灯纸砚笔窗案卷诗词韵笺句读写思悟记念光晨暮画章',
           '書燈紙硯筆窗案卷詩詞韻箋句讀寫思悟記念光晨暮畫章',
           'Book|Lamp|Paper|Inkstone|Brush|Window|Desk|Scroll|Poem|Verse|Rhyme|Letter|Line|Read|Write|Think|Insight|Record|Remember|Light|Dawn|Dusk|Painting|Chapter'),
    ...row(/*i18n*/ '自然风物', '风晴云月星露霜雪雾虹溪泉山林竹松荷梅兰桂苔岚潮汐',
           '風晴雲月星露霜雪霧虹溪泉山林竹松荷梅蘭桂苔嵐潮汐',
           'Breeze|Sunny|Cloud|Moon|Star|Dew|Frost|Snow|Mist|Rainbow|Brook|Spring|Mountain|Grove|Bamboo|Pine|Lotus|Plum|Orchid|Osmanthus|Moss|Mountain mist|Tide|Evening tide'),
    ...row(/*i18n*/ '松弛日常', '茶茗暖慢闲静安宁恬柔轻微初醒眠梦煦融润绵甜香醇清',
           '茶茗暖慢閒靜安寧恬柔輕微初醒眠夢煦融潤綿甜香醇清',
           'Tea|Fine tea|Warmth|Slow|Leisure|Quiet|Peace|Calm|Serene|Gentle|Light|Subtle|Beginning|Awake|Sleep|Dream|Balmy|Melt|Dewy|Soft|Sweet|Fragrance|Mellow|Clear'),
    ...row(/*i18n*/ '状态节奏', '乐悦欢畅怡然悠远朗明澈净巧灵稳定恒韧进跃扬展盈丰',
           '樂悅歡暢怡然悠遠朗明澈淨巧靈穩定恆韌進躍揚展盈豐',
           'Joy|Delight|Cheer|Flow|Contentment|Natural|Leisurely|Far|Bright|Radiant|Lucid|Pure|Skill|Spirit|Steady|Settled|Constant|Resilience|Advance|Leap|Rise|Unfold|Full|Abundance'),
    ...row(/*i18n*/ '桌边小兽', '猫尾绒蜷扑听望伴栖守迎候惜拾藏寻遇归依倚睦爬跳抱',
           '貓尾絨蜷撲聽望伴棲守迎候惜拾藏尋遇歸依倚睦爬跳抱',
           'Cat|Tail|Fluff|Curl|Pounce|Listen|Gaze|Companion|Nest|Guard|Welcome|Wait|Cherish|Gather|Treasure|Seek|Meet|Return|Trust|Lean|Harmony|Climb|Hop|Hug'),
    ...row(/*i18n*/ '朱红稀印字', '墨爪成锦福喜瑞禧吉顺兴满臻妙逸缘',
           '墨爪成錦福喜瑞禧吉順興滿臻妙逸緣',
           'Ink|Paw|Achieve|Brocade|Blessing|Happiness|Good omen|Felicity|Luck|Smooth|Thrive|Fulfillment|Perfection|Wonder|Ease|Affinity', true),
  ];
  const byChar = new Map(glyphs.map(g => [g.ch,g]));
  const seasons = ['雪霜松梅','兰竹晴风','荷溪泉虹','桂月露山'];
  // Hong Kong Observatory, Gregorian–Lunar Calendar Conversion Tables.
  // https://www.hko.gov.hk/tc/gts/time/conversion.htm (2026–2030 annual PDFs)
  // Two civil dates per month, January through December. Match the local
  // calendar day like the journal, without converting midnight through UTC.
  const termDates = {
    2026: [5,20, 4,18, 5,20, 5,20, 5,21, 5,21, 7,23, 7,23, 7,23, 8,23, 7,22, 7,22],
    2027: [5,20, 4,19, 6,21, 5,20, 6,21, 6,21, 7,23, 8,23, 8,23, 8,23, 7,22, 7,22],
    2028: [6,20, 4,19, 5,20, 4,19, 5,20, 5,21, 6,22, 7,22, 7,22, 8,23, 7,22, 6,21],
    2029: [5,20, 3,18, 5,20, 4,20, 5,21, 5,21, 7,22, 7,23, 7,23, 8,23, 7,22, 7,21],
    2030: [5,20, 4,18, 5,20, 5,20, 5,21, 5,21, 7,23, 7,23, 7,23, 8,23, 7,22, 7,22],
  };
  const termGlyphs = {
    /*i18n*/ '小寒':'霜茶暖', /*i18n*/ '大寒':'雪松梅', /*i18n*/ '立春':'初醒兰', /*i18n*/ '雨水':'润溪绵',
    /*i18n*/ '惊蛰':'醒跃听', /*i18n*/ '春分':'风晴柔', /*i18n*/ '清明':'清明念', /*i18n*/ '谷雨':'润茶茗',
    /*i18n*/ '立夏':'荷光晴', /*i18n*/ '小满':'盈丰茗满', /*i18n*/ '芒种':'丰晨进', /*i18n*/ '夏至':'光荷晴',
    /*i18n*/ '小暑':'竹泉风', /*i18n*/ '大暑':'荷溪静', /*i18n*/ '立秋':'风月桂', /*i18n*/ '处暑':'云远澈',
    /*i18n*/ '白露':'露月清', /*i18n*/ '秋分':'桂月盈', /*i18n*/ '寒露':'露雾茶', /*i18n*/ '霜降':'霜松暮',
    /*i18n*/ '立冬':'暖眠茶', /*i18n*/ '小雪':'雪轻绵', /*i18n*/ '大雪':'雪梅松', /*i18n*/ '冬至':'灯暖归',
  };
  const terms = Object.keys(termGlyphs);
  function solarTerm(date = new Date()) {
    const days = termDates[date?.getFullYear?.()];
    if (!days) return '';
    const day = date.getDate(), index = 2 * date.getMonth() + (day > 15 ? 1 : 0);
    return days[index] === day ? terms[index] : '';
  }
  function draw(source, date = new Date(), random = Math.random) {
    if (typeof source !== 'string' || !Object.hasOwn(sources,source)) throw Error('Unknown reward event');
    if (source==='first') return {ch:'初',rare:false,source};
    // Pick rarity before applying weights so seasonal bonuses cannot dilute it.
    const rare = random() < (source === 'focus' ? .35 : .12);
    const pool = glyphs.filter(g => g.rare === rare);
    function boost(chars, extra) {
      for (const ch of chars) {
        const glyph = byChar.get(ch);
        if (glyph.rare === rare) for (let i=0; i<extra; i++) pool.push(glyph);
      }
    }
    boost(seasons[Math.floor((date.getMonth()+1)%12/3)], 2);
    boost(termGlyphs[solarTerm(date)] || '', rare ? 1 : 3);
    if (date.getHours() >= 22 || date.getHours() < 5) boost('灯月眠静', 5);
    if (source === 'focus') boost('成光茶稳', 6);
    if (source === 'breaks') boost('闲风晴云', 6);
    return {ch:pool[Math.floor(random()*pool.length)].ch, rare, source};
  }
  function recent(values) {
    if (!Array.isArray(values)) return [];
    return values.slice(-16).filter(g => byChar.has(g?.ch) && typeof g.source === 'string' && Object.hasOwn(sources,g.source))
      .map(({ch,source}) => ({ch, rare:byChar.get(ch).rare, source}));
  }
  const dayKey = day => [day.getFullYear(),day.getMonth()+1,day.getDate()].map(n => String(n).padStart(2,'0')).join('-');
  function monday(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay()+6)%7, 12);
  }
  function weekKey(date = new Date()) { return dayKey(monday(date)); }
  function weekly(memory, date = new Date()) {
    const count = n => Number.isFinite(n) && n > 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(n)) : 0;
    const week = {weekKey:weekKey(date), through:dayKey(date), keys:0, focus:0, peakHour:null, glyph:''};
    const hours = Array(24).fill(0), totals = new Map(), latest = [];
    // Use calendar days, even across DST, and never load goals, names or key identities.
    const cursor = monday(date);
    for (let i=0; i<7 && dayKey(cursor)<=week.through; i++, cursor.setDate(cursor.getDate()+1)) {
      const day = memory?.days?.[dayKey(cursor)];
      if (!day) continue;
      week.keys = count(week.keys + count(day.keys));
      week.focus = count(week.focus + count(day.focus));
      if (Array.isArray(day.hours)) {
        for (let h=0; h<24; h++) hours[h] += count(day.hours[h]);
      }
      // Old journals retained just the last 16 faces. They are a lower bound,
      // not extra draws to add on top of a newer daily tally.
      const seen = new Map();
      for (const {ch} of recent(day.glyphs)) {
        latest.push(ch);
        seen.set(ch, (seen.get(ch) || 0) + 1);
      }
      if (day.glyphCounts) {
        for (const {ch} of glyphs) {
          const n = count(day.glyphCounts[ch]);
          if (n) seen.set(ch, Math.max(n, seen.get(ch) || 0));
        }
      }
      for (const [ch,n] of seen) totals.set(ch, (totals.get(ch) || 0) + n);
    }
    const peak = Math.max(...hours);
    if (peak) week.peakHour = hours.indexOf(peak);
    // Break a tie with the most recently collected face, then stable catalog order.
    const high = Math.max(...totals.values());
    week.glyph = latest.reverse().find(ch => totals.get(ch) === high)
      || glyphs.find(g => totals.get(g.ch) === high)?.ch || '';
    return week;
  }
  function collected(...lists) {
    return [...new Set(lists.filter(Array.isArray).flat().filter(ch => byChar.has(ch)))];
  }
  function fits(item, species='cat') {
    if (!item.audience) return true;
    if (item.category==='food' && species!=='cat' && species!=='dog') return item.id==='krill';
    return item.audience.includes(species);
  }
  function activityTotal(day) {
    return Object.values(activities).reduce((n, r) => n + ((day.tileFlags & r.bit) ? r.tiles : 0), 0);
  }
  const language = () => typeof InkLocale === 'undefined' ? 'zh' : InkLocale.language;
  function face(ch) { return language()==='zh-TW' ? byChar.get(ch).tw : ch; }
  function tooltip({ch,source}) {
    const parts = [face(ch)];
    if (language()==='en') parts.push(byChar.get(ch).en);
    if (source) parts.push(InkLocale.text(sources[source]));
    return parts.join(' · ');
  }
  function units(n) {
    switch (language()) {
      case 'en': return n===1?'Tile':'Tiles';
      case 'ja': return '個';
      case 'ko': return '개';
      default: return '枚活字';
    }
  }
  function amount(n) {
    if (language()==='ja') return '活字 '+n+'個';
    if (language()==='ko') return '활자 '+n+'개';
    return n+' '+units(n);
  }
  function progress(n) {
    switch (language()) {
      case 'en': return n+(n===1?' more keystroke':' more keystrokes')+' for 1 Tile';
      case 'ko': return n+'번 더 입력하면 활자 1개를 받아요';
      case 'zh-TW': return '再敲 '+n+' 次收進 1 枚活字';
      case 'ja': return 'あと'+n+'回で活字1個';
      default: return '再敲 '+n+' 次收进 1 枚活字';
    }
  }
  return {step,activities,activityTotal,fits,glyphs,solarTerm,weekKey,weekly,draw,recent,collected,face,tooltip,amount,units,progress,sources};
})();
