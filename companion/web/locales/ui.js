// Offline translations for the settings, pet editor, wardrobe and statistics.
'use strict';
(() => {
  const table = new Map(InkPawCatalog.trim().split('\n').map(line => {
    const [zh, en, ja, tw, ko] = line.split('|');
    return [zh, {en, ja, 'zh-TW':tw, ko}];
  }));
  let language, preference;
  const supported = ['zh','en','ja','zh-TW','ko'];
  const sources = new WeakMap();
  function text(input) {
    if (language === 'zh' || !input) return input;
    const s = input.trim(), simple = table.get(s)?.[language];
    if (simple) return input.replace(s,simple);
    const ja = language === 'ja', tw = language === 'zh-TW', ko = language === 'ko';
    const patterns = [
      [/^(\d+) 键$/, n => n+(tw?' 鍵':ko?'키':ja?'キー':' keys')],
      [/^已应用 (.+)$/, n => (tw?'已套用 · ':ko?'적용됨 · ':ja?'適用済み · ':'Applied · ')+n],
      [/^已启动 · (.+)$/, n => text('已启动 ·')+' '+n],
      [/^(\d+) 款预设$/, n => tw ? n+' 款預設' : ko ? '프리셋 '+n+'개' : ja ? n+'種類' : n+' presets'],
      [/^(\d+) 只$/, n => tw ? n+' 隻' : ko ? n+'마리' : ja ? n+'匹' : n+(n==='1'?' pet':' pets')],
      [/^认识第 (\d+) 天$/, n => tw ? '相伴第 '+n+' 天' : ko ? '함께한 지 '+n+'일' : ja ? '出会って'+n+'日' : 'Day '+n+' together'],
      [/^默认 (.+)$/, n => (tw ? '預設 ' : ko ? '기본값 ' : ja ? '初期値 ' : 'Default ')+text(n)],
      [/^恢复「(.+)」的默认值$/, n => tw ? '恢復「'+text(n)+'」的預設值' : ko ? text(n)+' 기본값 복원' : ja ? text(n)+'を初期値に戻す' : 'Reset '+text(n)],
      [/^(\d+(?:\.\d+)?)\s*(分钟|秒|个|条)$/, (n,u) => n+' '+text(u)],
      [/^已换取(.+)。$/, n => tw ? '已獲得'+text(n)+'。' : ko ? text(n)+' 획득!' : ja ? text(n)+'を獲得しました。' : 'Unlocked '+text(n)+'.'],
      [/^再亲近一些就是「(.+)」：多摸摸它，对它慢眨眼$/, n => tw ? '下一階段「'+text(n)+'」，多摸摸牠，或回應牠的慢眨眼' : ko ? '다음은 '+text(n)+'! 쓰다듬거나 눈인사를 나눠 보세요.' : ja ? '次は「'+text(n)+'」。なでたり、まばたきを返してみましょう。' : 'Next: '+text(n)+'. Pet your cat or share a slow blink.'],
      [/^导入失败。(.*)$/, reason => (tw ? '匯入失敗。' : ko ? '가져오기 실패. ' : ja ? '読み込み失敗。' : 'Import failed. ')+text(reason)],
    ];
    for (const [expr,format] of patterns) {
      const m = expr.exec(s);
      if (m) return input.replace(s,format(...m.slice(1)));
    }
    return input;
  }

  function excluded(node) {
    return node.parentElement?.closest('script,style,svg,textarea,pre,code,[translate="no"],#cat-shelf,#partner-chat-log') ||
      (node.parentElement?.id === 'active-name' && document.querySelector('[data-coat="custom"]')?.getAttribute('aria-pressed') === 'true');
  }
  function translateSlot(node, key, current, write) {
    const slots = sources.get(node) || {};
    const slot = slots[key];
    const original = slot && slot.result === current ? slot.original : current;
    const result = text(original);
    if (current !== result) write(result);
    slots[key] = {original,result}; sources.set(node, slots);
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!excluded(node)) translateSlot(node,'text',node.data,v => node.data=v);
    } else if (node.nodeType === Node.ELEMENT_NODE && !node.matches('script,style,svg,[translate="no"]')) {
      for (const key of ['placeholder','aria-label','title']) {
        if (node.hasAttribute(key)) translateSlot(node,key,node.getAttribute(key),v => node.setAttribute(key,v));
      }
      for (const child of node.childNodes) visit(child);
    }
  }
  function set(value, system) {
    preference = ['auto',...supported].includes(value) ? value : 'auto';
    const tag = (system || navigator.language).replaceAll('_','-').toLowerCase();
    const auto = /^zh-(hant|tw|hk|mo)(-|$)/.test(tag) ? 'zh-TW' : tag.split('-')[0];
    let selected = preference === 'auto' ? auto : preference;
    if (!supported.includes(selected)) selected='en';
    if (selected === language) return;
    language = selected;
    document.documentElement.lang = language==='zh'?'zh-CN':language;
    visit(document.documentElement);
    document.dispatchEvent(new Event('ink-language'));
  }
  // A newly created option can copy a button already translated on load.
  // Keep its source so the copy also follows later language changes.
  function sourceLabel(button) {
    return Array.from(button.childNodes,node=>{
      if(node.nodeType!==Node.TEXT_NODE)return '';
      const slot=sources.get(node)?.text;
      return slot?.result===node.data ? slot.original : node.data;
    }).join('').trim();
  }
  window.InkLocale = {set,text,sourceLabel,get language(){return language;}};
  set('auto');
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') for (const child of record.addedNodes) visit(child);
      else if (record.type === 'attributes') {
        const n=record.target,k=record.attributeName;
        if (n.hasAttribute(k)) translateSlot(n,k,n.getAttribute(k),v=>n.setAttribute(k,v));
      } else visit(record.target);
    }
  }).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder']});
})();
