// Shared by the static site, offline settings and plaza validation.
'use strict';
const InkDesk = (() => {
  // IPD1 stores these indices in order. Append only.
  const kits = ['classic','radio','vinyl','sleeper','soda','reef','rover'];
  const ornaments = ['none','signal','pinwheel','jelly'];
  const keys = ['top','modifier','accent','case','mouse','cup'];
  const limit = 8192;
  function check(ok) {
    if (!ok) throw new Error('Invalid InkDesk');
  }
  function fields(object, names) {
    check(object && typeof object === 'object' && !Array.isArray(object) &&
      Object.keys(object).length === names.length && names.every(k=>Object.hasOwn(object,k)));
  }
  function palette(colors) {
    fields(colors,keys);
    for (const s of Object.values(colors)) check(typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s));
    return colors;
  }
  function validate(desk) {
    fields(desk,['colors','kit','ornament']);
    palette(desk.colors);
    check(kits.includes(desk.kit) && ornaments.includes(desk.ornament));
    return desk;
  }
  function work(name,desk,author='',description='') {
    for (const [s,max] of [[name,54],[author,40],[description,100]]) {
      check(typeof s === 'string' && s.length <= max && !/[<>\p{Cc}\p{Cf}\p{Cs}]/u.test(s));
    }
    check(name.trim());
    return {type:'inkdesk',version:1,name,author,description,desk:validate(desk)};
  }
  function prefs({kit,ornament,colors},previous={}) {
    return {board:'custom',deskColors:colors,cup:true,
      deskKit:{...previous,keyboard:kit,mouse:kit,cupStyle:kit,ornament}};
  }
  // Two style bytes, six RGB triples, then the UTF-8 name.
  function encode({name,desk}) {
    work(name,desk);
    const bytes = [kits.indexOf(desk.kit),ornaments.indexOf(desk.ornament)];
    for (const k of keys) {
      const rgb = parseInt(desk.colors[k].slice(1),16);
      bytes.push(rgb>>16,(rgb>>8)&255,rgb&255);
    }
    bytes.push(...new TextEncoder().encode(name));
    return 'IPD1-'+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  }
  function parse(source) {
    check(typeof source === 'string' && source.length <= limit);
    const s = source.trim();
    if (!s.startsWith('IPD1-')) {
      const data = JSON.parse(s);
      fields(data,['type','version','name','author','description','desk']);
      check(data.type==='inkdesk' && data.version===1);
      return work(data.name,data.desk,data.author,data.description);
    }
    check(/^IPD1-[\w-]{28,244}$/.test(s));
    const bytes = Uint8Array.from(atob(s.slice(5).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
    const colors = {};
    keys.forEach((k,i)=>{
      colors[k] = '#'+Array.from(bytes.slice(2+i*3,5+i*3),b=>b.toString(16).padStart(2,'0')).join('');
    });
    const value = work(new TextDecoder('utf-8',{fatal:true}).decode(bytes.slice(20)),
      {kit:kits[bytes[0]],ornament:ornaments[bytes[1]],colors});
    check(encode(value)===s);
    return value;
  }
  return {kits,ornaments,keys,limit,palette,validate,work,prefs,encode,parse};
})();
if (typeof module !== 'undefined') module.exports = InkDesk;
