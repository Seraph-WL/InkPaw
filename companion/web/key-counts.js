// A grow-only counter per installation. The legacy bucket is a shared baseline for pre-2.3 backups.
// Only daily and lifetime counts travel. The local random identifier stays with its installation.
'use strict';
(() => {
  if (K.deskPreview) return;
  const key = 'inkpaw.counter-device.v1';
  const validId = id => /^[a-f0-9]{32}$/.test(id);
  let device;
  try { device = localStorage.getItem(key); } catch {}
  if (!validId(device)) {
    device = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
    try { localStorage.setItem(key,device); } catch {}
  }
  const integer = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
  const join = (a,b) => {
    const result = {...a};
    for (const [id,n] of Object.entries(b || {})) {
      if ((id === 'legacy' || validId(id)) && integer(n)) result[id] = Math.max(result[id] || 0,n);
    }
    return result;
  };
  const sum = c => Math.min(Number.MAX_SAFE_INTEGER,Object.values(c).reduce((n,v)=>n+v,0));
  function reconcile(counters, known) {
    const c = join({},counters);
    const missing = integer(known)-sum(c);
    if (missing>0) c.legacy = (c.legacy||0)+missing;
    return c;
  }
  function load(mem,saved) {
    const ledger = {total:reconcile(saved?.total,mem.wardrobe.totalKeys),days:{}};
    for (const [day,record] of Object.entries(mem.days)) ledger.days[day]=reconcile(saved?.days?.[day],record.keys);
    mem.counts=ledger;
  }
  function add(mem,day,n) {
    const d=mem.counts.days[day] ||= {};
    for (const counter of [d,mem.counts.total]) counter[device] = Math.min(Number.MAX_SAFE_INTEGER,(counter[device]||0)+n);
  }
  function merge(mem,remote,days) {
    if (!remote || typeof remote!=='object') {
      load(mem,mem.counts);
      return;
    }
    // Preserve increases on either branch even if both devices worked on the same date.
    mem.counts.total=reconcile(join(mem.counts.total,remote.total),mem.wardrobe.totalKeys);
    mem.wardrobe.totalKeys=sum(mem.counts.total);
    for (const [date,day] of Object.entries(mem.days)) {
      const c=reconcile(join(mem.counts.days[date],days[date] && remote.days?.[date]),day.keys);
      mem.counts.days[date]=c;
      day.keys=sum(c);
    }
  }
  K.keyCounts = {load,add,merge,trim(mem){for (const day of Object.keys(mem.counts.days)) if(!mem.days[day]) delete mem.counts.days[day];}};
})();
