// Offline translations for the settings, pet editor, wardrobe and statistics.
'use strict';
(() => {
  const table = new Map(InkPawCatalog.trim().split('\n').map(line => {
    const [zh, en, ja] = line.split('|');
    return [zh, {en, ja}];
  }));
  let language, preference;
  const supported = ['zh','en','ja'];
  const sources = new WeakMap();
  function text(input) {
    if (language === 'zh' || !input) return input;
    const s = input.trim(), simple = table.get(s)?.[language];
    if (simple) return input.replace(s,simple);
    const ja = language === 'ja';
    const patterns = [
      [/^(\d+) 键$/, n => n+(ja?'キー':' keys')],
      [/^(.+) · (\d+) 条兑换$/, (name,n) => text(name)+(ja?' · '+n+'匹で交換':' · '+n+' treats')],
      [/^(.+)，(已选用|穿戴|\d+ 条兑换)$/, (name,action) => text(name)+' · '+text(action)],
      [/^(.+) · (\d+) 条小鱼干$/, (name,n) => text(name)+' · '+n+' '+text('条小鱼干')],
      [/^(已得 |\+)(\d+) 条$/, (prefix,n) => (prefix==='+'?'+':text('已得')+' ')+n+' '+text('条')],
      [/^已应用 (.+)$/, n => (ja?'適用済み · ':'Applied · ')+n],
      [/^已启动 · (.+)$/, n => text('已启动 ·')+' '+n],
      [/^(\d+) 款预设$/, n => ja ? n+'種類' : n+' presets'],
      [/^(\d+) 只$/, n => ja ? n+'匹' : n+(n==='1'?' pet':' pets')],
      [/^认识第 (\d+) 天$/, n => ja ? '出会って'+n+'日' : 'Day '+n+' together'],
      [/^默认 (.+)$/, n => (ja ? '初期値 ' : 'Default ')+text(n)],
      [/^恢复「(.+)」的默认值$/, n => ja ? n+'を初期値に戻す' : 'Reset '+text(n)],
      [/^(\d+(?:\.\d+)?)\s*(键\/秒|点\/秒|下\/秒|%\/秒|分钟|秒|个|条)$/, (n,u) => n+' '+text(u)],
      [/^再敲\s*(\d+)\s*次获得 1 条$/, n => ja ? 'あと'+n+'回でおさかな1匹' : n+' more keystrokes for a treat'],
      [/^(\d+)\s*条兑换$/, n => ja ? n+'匹で交換' : 'Redeem for '+n],
      [/^已获得(.+)。$/, n => ja ? text(n)+'を獲得しました。' : 'Unlocked '+text(n)+'.'],
      [/^再亲近一些就是「(.+)」：多摸摸它，对它慢眨眼$/, n => ja ? '次は「'+text(n)+'」。なでたり、まばたきを返してみましょう。' : 'Next: '+text(n)+'. Pet your cat or share a slow blink.'],
      [/^已导入并换上「(.+?)」。(.*)$/, (n,tail) => (ja ? '「'+n+'」を読み込みました。' : 'Imported and selected “'+n+'”. ')+text(tail)],
      [/^导入失败。(.*)$/, reason => (ja ? '読み込み失敗。' : 'Import failed. ')+text(reason)],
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
    let selected = preference === 'auto' ? (system || navigator.language).slice(0,2).toLowerCase() : preference;
    if (!supported.includes(selected)) selected='en';
    if (selected === language) return;
    language = selected;
    document.documentElement.lang = language==='zh'?'zh-CN':language;
    visit(document.documentElement);
    document.dispatchEvent(new Event('ink-language'));
  }
  window.InkLocale = {set,text,get language(){return language;}};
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
