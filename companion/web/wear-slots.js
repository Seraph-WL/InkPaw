// A selection is a short list of shop item IDs in wearing order. Preserve
// the individual choices when a higher layer temporarily covers one.
'use strict';
const WearSlots=(()=>{
  const groups={
    crown:['top','xmas','halloween','birthday','sprout','pudding','saturn'],
    sideClip:['sakura',...Editions.ids.filter(id=>id!=='postal')],
    neck:['office','cny','plaid'],
    torso:['apron','sailor','sweater','raincoat','postal']
  };
  const where=new Map(Object.entries(groups).flatMap(([slot,ids])=>ids.map(id=>[id,slot])));
  const parts=value=>value.split('+').flatMap(id=>id==='topOffice'?['top','office']:[id]);
  function valid(value){
    if(value==='none' || value==='auto')return true;
    if(typeof value!=='string' || !value || value.length>64)return false;
    const slots=parts(value).map(id=>where.get(id));
    return !slots.includes(undefined) && new Set(slots).size===slots.length;
  }
  function includes(value,id){
    if(!valid(value))return false;
    const current=parts(value);
    return parts(id).every(part=>current.includes(part));
  }
  function choose(value,id,toggle=false){
    if(id==='none' || id==='auto')return id;
    const retain=valid(value)?parts(value).filter(part=>where.has(part)):[];
    const remove=toggle && includes(value,id);
    const slots=parts(id).map(part=>where.get(part));
    const kept=retain.filter(part=>!slots.includes(where.get(part)));
    if(!remove)kept.unshift(id);
    return kept.join('+')||'none';
  }
  function resolve(value,holiday,collar,headphones,eyewear,garments){
    const slots={crown:null,sideClip:null,headphones,eyewear,neck:null,torso:null};
    function add(id){
      const slot=where.get(id);
      if(!slot || (headphones && (slot==='crown' || slot==='sideClip')))return;
      slots[slot]??=slot==='torso'?garments.get(id):id;
    }
    if(valid(value))parts(value).forEach(add);
    if(value!=='none')add(holiday);
    if(slots.torso?.hidesNeck)slots.neck=null;
    else if(collar)slots.neck??='collar';
    return slots;
  }
  return {valid,includes,choose,resolve};
})();
