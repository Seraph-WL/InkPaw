// Defaults and controls for the local custom partner editor.
'use strict';
const PetSpecies = (() => {
  const names={cat:'猫',dog:'狗',whalegirl:'鲸鱼娘'};
  const looks={
    cat:{name:'棕色虎斑猫',fur:'#ae7853',light:'#fff0d8',stripe:'#6b4b39',point:'#71513c',eyeL:'#9bab72',eyeR:'#9bab72',nose:'#bd7e73'},
    dog:{name:'英国可卡犬',fur:'#b97a45',light:'#f9e6c6',stripe:'#7f5841',point:'#764631',eyeL:'#875f38',eyeR:'#875f38',nose:'#47352e'},
    whalegirl:{name:'蓝色大肥鱼',fur:'#678ccb',light:'#f0f5fa',stripe:'#4891ca',point:'#395ea4',eyeL:'#589ada',eyeR:'#589ada',nose:'#375d80',inner:'#f7bfc2',paw:'#559bd7',rim:'#d6eef7'},
  };
  function defaults(species){
    const {name,...colors}=looks[species];
    const palette=species==='whalegirl'?colors:{...colors,paw:colors.light,
      pad:'#cf9e90',inner:colors.point,rim:'#f0ede3'};
    return CatProfiles.clean({name:window.InkLocale?.text(name) || name,species,
      colors:palette,
      marks:{stripes:species==='cat',bib:true,muzzle:species==='cat',inner:true,face:true},
      shape:species==='whalegirl'?{girth:1.09,eyes:.8,tail:1.18}:{head:1,girth:1.02,ears:1,eyes:.92,tail:1},
      parts:species==='whalegirl'?[]:[{anchor:'head',geometry:'sphere',color:'#eac261',position:[-.19,.41,.025],size:[.10,.10,.10],rotation:[0,0,0]}]});
  }
  return {defaults,names};
})();
(() => {
  const studio=document.getElementById('custom-studio'),pattern=document.getElementById('base-coat');
  if(studio && pattern){
    const field=document.createElement('label');field.className='care-row';field.append('基础形象');
    const select=document.createElement('select');select.id='pet-species';
    for(const [id,name] of Object.entries(PetSpecies.names))select.add(new Option(name,id));
    select.onchange=()=>{
      const current=care.custom?.definition;
      const definition=CatProfiles.clean(current||PetSpecies.defaults(select.value));
      if(definition.species!==select.value){
        delete definition.silhouette;
        if(select.value!=='cat')delete definition.inkpawPattern;
      }
      definition.species=select.value;
      if(select.value==='whalegirl')definition.silhouette='deepseekChan';
      applyPrefs({coat:'custom',custom:{...definition.colors,eye:definition.colors.eyeL,...care.custom,definition}});
    };
    field.append(select);pattern.closest('label').before(field);
    function showSpecies(value){
      const species=value?.definition?.species||'cat',legacy=select.querySelector('option[value="whale"]');
      if(species==='whale'&&!legacy)select.add(new Option(window.InkLocale?.text('鲸')||'鲸','whale'));
      if(species!=='whale')legacy?.remove();
      select.value=species;
    }
    const original=controls.custom;controls.custom=value=>{original(value);showSpecies(value);};
    showSpecies(care.custom);
  }
})();
