// Examples and prompts use the same bounded shape, colour and part schema as the renderer.
'use strict';
const PetGuide = (() => {
  const names={cat:'猫',dog:'狗',whalegirl:'鲸鱼娘'};
  const looks={
    cat:{name:'棕色虎斑猫',fur:'#ae7853',light:'#fff0d8',stripe:'#6b4b39',point:'#71513c',eyeL:'#9bab72',eyeR:'#9bab72',nose:'#bd7e73'},
    dog:{name:'英国可卡犬',fur:'#b97a45',light:'#f9e6c6',stripe:'#7f5841',point:'#764631',eyeL:'#875f38',eyeR:'#875f38',nose:'#47352e'},
    whalegirl:{name:'蓝色大肥鱼',fur:'#678ccb',light:'#f0f5fa',stripe:'#4891ca',point:'#395ea4',eyeL:'#589ada',eyeR:'#589ada',nose:'#375d80',inner:'#f7bfc2',paw:'#559bd7',rim:'#d6eef7'},
  };
  function template(species){
    const {name,...colors}=looks[species];
    const palette=species==='whalegirl'?colors:{...colors,paw:colors.light,
      pad:'#cf9e90',inner:colors.point,rim:'#f0ede3'};
    return {type:'keycat-cat',version:1,cat:CatProfiles.clean({name:window.InkLocale?.text(name) || name,species,
      colors:palette,
      marks:{stripes:species==='cat',bib:true,muzzle:species==='cat',inner:true,face:true},
      shape:species==='whalegirl'?{girth:1.09,eyes:.8,tail:1.18}:{head:1,girth:1.02,ears:1,eyes:.92,tail:1},
      parts:species==='whalegirl'?[]:[{anchor:'head',geometry:'sphere',color:'#eac261',position:[-.19,.41,.025],size:[.10,.10,.10],rotation:[0,0,0]}]})};
  }
  const rules=[
    '文件用 UTF-8 保存为 名字.keycat.json，小于 64 KB。type 固定为 keycat-cat，version 为数字 1。cat.name 最长 40 字。',
    'species 选择 cat、dog、whale 或 whalegirl。蓝色大肥鱼使用 whalegirl 和 silhouette: deepseekChan。旧文件未指定底模时默认使用猫。colors.fur 必填，颜色用 #RRGGBB。左右瞳色分别为 eyeL、eyeR。',
    'shape 的 head 为 0.85–1.2，girth 为 0.88–1.18，ears 为 0.75–1.5，eyes 为 0.8–1.3，tail 为 0.7–1.5。1 为原始比例。花纹开关使用 true 或 false。',
    '可选 parts 最多 20 件。挂点可选 head、body、leftEar、rightEar、tail，几何体可选 sphere、box、cone、cylinder。部件需要六位十六进制 color。',
    'position、size、rotation 都是 [x,y,z]。X 向屏幕右，Y 向上，Z 向前。位置每轴 −1.5 至 1.5，完整尺寸每轴 0.02 至 1.6，旋转每轴 −180° 至 180°。头部挂点的原点在头中心，body 在座位中心。',
    '敲键、鼠标、眨眼和休息由底模驱动。部件随挂点运动。导入只读取 JSON 的几何与配色数据，模型、脚本和远程纹理不在文件格式内。',
  ];
  function prompt(species){
    const lang=window.InkLocale?.language;
    const ruleText=rules.map(rule=>window.InkLocale?.text(rule)||rule).join('\n');
    const sample=JSON.stringify(template(species),null,2);
    if(lang==='ko')return '아래 InkPaw 템플릿으로 데스크톱 펫을 만들어 주세요. 올바른 JSON만 반환하고 type, version과 필드 이름을 그대로 유지하세요. species는 '+species+'입니다. 기존 이름이 없으면 품종이나 털색을 사용하세요. 원하는 외모 [털색, 눈, 체형, 무늬, 액세서리].\n\n'+ruleText+'\n\n'+sample;
    if(lang==='zh-TW')return '請使用下方的墨爪 JSON 範本設計桌寵，僅輸出有效的 JSON。保留 type、version 和欄位格式，物種使用 '+species+'。有名字請沿用原名，否則請填寫品種或毛色。外觀需求包含 [毛色或體色、眼睛、體型、花紋與配飾]。\n\n'+ruleText+'\n\n'+sample;
    if(lang==='en')return 'Design a desktop pet using this InkPaw JSON template. Return only valid JSON. Keep type, version and field names. Species: '+species+'. Use the existing pet name, or describe its breed or coat. Appearance: [coat, eyes, body shape, markings, accessories].\n\n'+ruleText+'\n\n'+sample;
    if(lang==='ja')return 'この墨爪テンプレートでデスクトップペットを作成してください。有効なJSONのみを返し、type・version・フィールド名を保持してください。species は '+species+'。名前があればその表記を使い、なければ品種や毛色を使ってください。外見の希望：[毛色・目・体型・模様・装飾]。\n\n'+ruleText+'\n\n'+sample;
    return '我想设计一只「'+names[species]+'」桌宠。请按照下面的墨爪 JSON 模板生成可直接导入的形象，只输出合法 JSON。保留 type、version 和字段格式，物种使用 '+species+'。有名字请沿用原名，没有名字请填写品种或毛色。我的外观要求：[填写毛色或体色、眼睛、体型、花纹与配饰]。\n\n'+rules.join('\n')+'\n\n'+JSON.stringify(template(species),null,2);
  }
  return {template,prompt,rules,names};
})();
(() => {
  const studio=document.getElementById('custom-studio'),pattern=document.getElementById('base-coat');
  if(studio && pattern){
    const field=document.createElement('label');field.className='care-row';field.append('基础形象');
    const select=document.createElement('select');select.id='pet-species';
    for(const [id,name] of Object.entries(PetGuide.names))select.add(new Option(name,id));
    select.onchange=()=>{
      const current=care.custom?.definition;
      const definition=CatProfiles.clean(current||PetGuide.template(select.value).cat);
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
  const target=document.getElementById('import-cat')?.closest('.form-block');
  if(!target)return;
  const guide=document.createElement('details');guide.className='pet-guide';
  const summary=document.createElement('summary');summary.textContent='自定义形象规则与模板';guide.append(summary);
  const row=document.createElement('div');row.className='bar';
  const kind=document.createElement('select');kind.setAttribute('aria-label','形象底模');
  for(const [id,name] of Object.entries(PetGuide.names))kind.add(new Option(name,id));
  const code=document.createElement('textarea');code.readOnly=true;code.rows=7;code.setAttribute('aria-label','当前形象 JSON 模板');
  const msg=document.createElement('p');msg.className='hint';msg.setAttribute('role','status');
  let promptShown=false;
  const format=()=>{code.value=promptShown?PetGuide.prompt(kind.value):JSON.stringify(PetGuide.template(kind.value),null,2);};
  document.addEventListener('ink-language',format);
  kind.onchange=()=>{promptShown=false;format();msg.textContent='';};
  function copy(text,label){
    promptShown=label==='提示词';code.value=text;code.focus();code.select();
    const ok=document.execCommand('copy');msg.textContent=ok?'已复制'+label+'。':'内容已选中，可使用系统复制快捷键。';
  }
  function button(name,run){const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=run;return b;}
  const rules=document.createElement('ul');
  for(const line of PetGuide.rules){const li=document.createElement('li');li.textContent=line;rules.append(li);}
  row.append(kind,button('复制模板',()=>copy(JSON.stringify(PetGuide.template(kind.value),null,2),'模板')),
    button('复制生成提示词',()=>copy(PetGuide.prompt(kind.value),'提示词')));
  guide.append(rules,row,code,msg);target.append(guide);format();
})();
