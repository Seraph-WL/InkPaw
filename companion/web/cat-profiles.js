// Portable appearance data. Geometry descriptions use a small, declarative vocabulary.
'use strict';
const CatProfiles = (() => {
  const kinds = ['stripes','spots','van','muzzle','bib','tuxedo','socks','calico','points','inner','face','cheek','shaded','long','tufts'];
  const ranges = {head:[.85,1.2],girth:[.88,1.18],ears:[.75,1.5],eyes:[.8,1.3],tail:[.7,1.5]};
  const colorKeys = ['fur','light','stripe','patchA','patchB','point','inner','nose','paw','pad','eyeL','eyeR','rim'];
  const species = ['cat','dog','whale','whalegirl'];
  const modelSpecies={spaniel:'dog',deepseekChan:'whalegirl'};
  const names={inkpaw:'墨爪',black:'黑猫',tuxedo:'奶牛猫',orange:'橘猫',grey:'蓝灰猫',white:'白猫',calico:'三花猫',siamese:'暹罗猫',ragdoll:'布偶猫',devon:'德文卷毛猫',silver:'美短银虎斑',lihua:'狸花猫',linuBrown:'狸奴',linuGold:'狸奴 2',spaniel:'英国可卡犬',golden:'金渐层',shaded:'银渐层',maine:'缅因猫',deepseekChan:'蓝色大肥鱼'};
  function availableCoat(id,fallback='inkpaw'){return id==='bluewhale'?fallback:id;}
  const nameLimit=40;
  function trimName(value) {return Array.from(String(value || '').replace(/[\x00-\x1f\x7f]/g,'')).slice(0,nameLimit).join('');}
  function defaultName(cat) {
    if(cat?.species==='whalegirl')return names.deepseekChan;
    const id=cat?.silhouette;
    if(Object.hasOwn(names,id)&&(!cat.species||cat.species===(modelSpecies[id]||'cat')))return names[id];
    return cat?.species==='dog'?'狗':cat?.species==='whale'?'鲸':'猫';
  }
  let labels;
  function translatedName(id,language) {
    const base=Object.hasOwn(names,id) ? names[id] : names.inkpaw;
    const tag=String(language||'zh').replaceAll('_','-').toLowerCase();
    const locale=/^zh-(hant|tw|hk|mo)(-|$)/.test(tag)?'zh-TW':tag.split('-')[0];
    if(locale==='zh')return base;
    if(!labels)labels=new Map((globalThis.InkPawCatalog||'').trim().split('\n').map(row=>{
      const [zh,en,ja,tw,ko]=row.split('|');return [zh,{en,ja,'zh-TW':tw,ko}];
    }));
    return labels.get(base)?.[locale] || base;
  }
  function fileStem(name) {
    const stem=String(name).replace(/[\x00-\x1f\x7f/\\:*?"<>|]/g,'-').replace(/^[.\s]+|[.\s]+$/g,'') || 'InkPaw';
    return /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³])(?:\.|$)/i.test(stem)?'_'+stem:stem;
  }
  const silhouettes=['inkpaw','black','tuxedo','orange','grey','white','calico','siamese','ragdoll','devon','silver','lihua','golden','shaded','maine','spaniel','deepseekChan'];
  const anchors = ['head','body','leftEar','rightEar','tail'];
  const geometry = ['sphere','cone','box','cylinder'];
  const hex = v => typeof v==='string' && /^#[0-9a-f]{6}$/i.test(v);
  function vector(v, min, max, fallback) {
    if (v === undefined) return [...fallback];
    if (!Array.isArray(v) || v.length!==3 || !v.every(x=>Number.isFinite(x) && x>=min && x<=max))
      throw Error('部件坐标、尺寸或角度超出模板范围');
    return [...v];
  }
  function cleanParts(parts) {
    if (!Array.isArray(parts) || parts.length>20) throw Error('自定义部件须为最多 20 个元素的数组');
    return parts.map(p=>{
      if (!p || !anchors.includes(p.anchor) || !geometry.includes(p.geometry) || !hex(p.color))
        throw Error('自定义部件需要模板支持的挂点、几何体和六位色值');
      return {anchor:p.anchor,geometry:p.geometry,color:p.color,position:vector(p.position,-1.5,1.5,[0,0,0]),
        size:vector(p.size,.02,1.6,[.2,.2,.2]),rotation:vector(p.rotation,-180,180,[0,0,0])};
    });
  }
  function clean(cat) {
    if(!cat || typeof cat !== 'object' || !cat.colors || !hex(cat.colors.fur)) throw Error('形象文件缺少有效主色');
    if(cat.species!==undefined && !species.includes(cat.species)) throw Error('形象底模支持 cat、dog、whale 或 whalegirl');
    const model=silhouettes.includes(cat.silhouette)?cat.silhouette:undefined;
    const family=cat.species || modelSpecies[model] || (cat.silhouette==='bluewhale'?'whale':undefined);
    const name=trimName(cat.name).trim() || defaultName({species:family,silhouette:model});
    const colors=Object.fromEntries(colorKeys.filter(k=>hex(cat.colors[k])).map(k=>[k,cat.colors[k]]));
    const marks=Object.fromEntries(kinds.map(k=>[k,cat.marks?.[k]===true]));
    if(cat.marks?.inner===undefined)marks.inner=!!colors.inner;
    if(cat.marks?.face===undefined)marks.face=!!colors.nose;
    const shape={};
    for (const [k,[min,max]] of Object.entries(ranges)) shape[k]=Number.isFinite(cat.shape?.[k])?Math.max(min,Math.min(max,cat.shape[k])):1;
    const out={name,colors,marks,shape};
    if(family)out.species=family;
    if(model && (!family || (modelSpecies[model] || 'cat')===family))out.silhouette=model;
    if(family==='whalegirl')out.silhouette='deepseekChan';
    if(cat.parts!==undefined)out.parts=cleanParts(cat.parts);
    if(['inkpaw','ragdollV'].includes(cat.inkpawPattern))out.inkpawPattern=cat.inkpawPattern;
    return out;
  }
  function asLook(input) {
    const cat=clean(input),{colors,marks,shape}=cat;
    return {...colors,...Object.fromEntries(['tuxedo','spots','van','socks','calico','points','muzzle','bib','cheek','tufts'].map(k=>[k,+marks[k]])),
      species:cat.species||'cat',silhouette:cat.silhouette,parts:cat.parts,eye:colors.eyeL,eyeR:colors.eyeR,ears:shape.ears,shape,long:marks.long,striped:marks.stripes,
      showFace:marks.face,innerAmt:+marks.inner,tipping:+marks.shaded,tabby:colors.stripe,ragdollV:+(cat.inkpawPattern==='ragdollV'),
      inkPaw:marks.tuxedo && (cat.inkpawPattern==='inkpaw' || colors.fur==='#222229' && colors.nose==='#251f25')?1:0};
  }
  function fromLook(name,c,eyes) {
    return clean({name,silhouette:c.silhouette,species:c.species==='cat'?undefined:c.species,parts:c.parts,inkpawPattern:c.inkPaw?'inkpaw':c.ragdollV?'ragdollV':undefined,
      colors:{...c,stripe:c.tabby||c.ink||c.fur,eyeL:eyes[0],eyeR:eyes[1]},
      marks:{...Object.fromEntries(kinds.map(k=>[k,!!c[k]])),inner:!!c.innerAmt,face:c.showFace??!!c.nose,stripes:!!c.striped,shaded:!!c.tipping},
      shape:{...c.shape,ears:c.ears??c.shape?.ears??1}});
  }
  // FreeSaturday's two shared character records, ElloboDK/KeyCat issue 94.
  function issue94(name, palette, enabled) {
    return {name,colors:Object.fromEntries(colorKeys.map((k,i)=>[k,palette[i]])),
      marks:Object.fromEntries(kinds.map(k=>[k,enabled.includes(k)])),shape:{head:1,girth:.94,ears:1.15,eyes:.85,tail:1.1}};
  }
  const presets={
    linuBrown:issue94('狸奴',['#58341a','#896a42','#0d0704','#1e1008','#1e1008','#321d13','#674934','#67372a','#704f3b','#675a53','#dcb64a','#dcb64a','#150e0a'],
      ['stripes','van','muzzle','bib','tuxedo','calico','points','inner','face']),
    linuGold:issue94('狸奴 2',['#54390c','#7b5e2e','#180f01','#30220a','#30220a','#180f01','#84673d','#67372a','#876b3e','#5f3e19','#e3b920','#e3b920','#150e0a'],
      ['stripes','bib','points','inner','face','shaded']),
  };
  const inkPaw={tuxedo:1,tabby:'#201721',inkPaw:1, cheek:0, fur:'#222229', light:'#fff9ed', paw:'#fff9ed',
      ink:'#16161b', nose:'#282126', mouth:'#876e66', eye:'olive', lid:'#b9ae59',
      inner:'#99838a', ears:0.77, rim:'#f8f4e9', arm:'#a69b90', whisker:'#ede9da'};
  function presetFit(look,id,c,baseLook) {
    // The rig has its own coat. Keep hair and pattern overrides for the other pets.
    if(id==='inkpaw' && look.coat!=='custom')return {matches:true,editedShape:false,shapeRatio:{}};
    const savedPreset=look.coat==='custom'&&baseLook;
    const alteredMarks=savedPreset&&['calico','points','tuxedo','van','spots','socks','tipping','ragdollV','inkPaw','striped'].some(k=>!!c[k]!==!!baseLook[k]);
    const editedPattern=look.pattern!=='auto' && (look.pattern==='tabby')!==!!baseLook?.striped;
    const editedHair=look.hair!=='auto' && (look.hair==='long')!==!!(baseLook?.long||id==='maine');
    const ownDrawing=savedPreset&&(c.parts?.length||alteredMarks||['point','patchA','patchB','inner','light','nose','tabby'].some(k=>c[k]&&baseLook[k]&&c[k]!==baseLook[k]));
    const shapeRatio={};
    if(savedPreset)for(const key of ['head','girth','ears','eyes','tail']){
      const baseline=(key==='ears'?baseLook.ears??baseLook.shape?.ears:baseLook.shape?.[key])??1;
      const value=(key==='ears'?c.ears??c.shape?.ears:c.shape?.[key])??1;
      shapeRatio[key]=value/baseline;
    }
    const editedShape=Object.values(shapeRatio).some(r=>Math.abs(r-1)>.0001);
    return {matches:!ownDrawing&&!editedShape&&!editedHair&&!editedPattern, editedShape,shapeRatio};
  }
  function usesInkPaw(look) {
    if(look.coat && look.coat!=='inkpaw' && look.coat!=='custom')return false;
    if(look.coat!=='custom')return presetFit(look,'inkpaw',inkPaw,inkPaw).matches;
    const custom=look.custom;
    if(!custom?.definition)return false;
    const base=asLook(custom.definition);
    const c={...base,...custom,tabby:custom.stripe||base.tabby};
    if((c.silhouette||c.inkPaw&&'inkpaw')!=='inkpaw')return false;
    return presetFit(look,'inkpaw',c,inkPaw).matches;
  }
  function speciesOf(prefs){
    if(prefs?.coat!=='custom')return modelSpecies[prefs?.coat]||'cat';
    const def=prefs.custom?.definition||prefs.custom;
    return species.includes(def?.species)?def.species:modelSpecies[def?.silhouette]||'cat';
  }
  return {inkPaw,presetFit,usesInkPaw,availableCoat,speciesOf,clean,asLook,fromLook,ranges,presets,anchors,geometry,species,names,trimName,defaultName,translatedName,fileStem};
})();
