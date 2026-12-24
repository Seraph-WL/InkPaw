const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=file=>fs.readFileSync(path.join(__dirname,'../companion/web',file+'.js'),'utf8');
const locale={language:'zh',text:s=>s};
const context=vm.createContext({InkLocale:locale});
const rewards=vm.runInContext(src('pet-rewards')+'\nPetRewards',context);
const {glyphs,draw,face,amount,progress}=rewards;
const chars=glyphs.map(g=>g.ch);
assert.equal(glyphs.length,136);
assert.equal(new Set(chars).size,136);
assert.equal(glyphs.filter(g=>g.rare).map(g=>g.ch).join(''),'墨爪成锦福喜瑞禧吉顺兴满臻妙逸缘');
assert.equal(glyphs.filter(g=>!g.rare).length,120);
assert(Buffer.byteLength(JSON.stringify(chars))<1024);
const twins=Object.fromEntries('书書 灯燈 纸紙 砚硯 笔筆 诗詩 词詞 韵韻 笺箋 读讀 写寫 记記 画畫 风風 云雲 雾霧 兰蘭 岚嵐 闲閒 静靜 宁寧 轻輕 梦夢 润潤 绵綿 乐樂 悦悅 欢歡 畅暢 远遠 净淨 灵靈 稳穩 恒恆 韧韌 进進 跃躍 扬揚 丰豐 猫貓 绒絨 扑撲 听聽 栖棲 寻尋 归歸 锦錦 顺順 兴興 满滿 缘緣'.split(' ').map(s=>[...s]));
for(const [lang,one,many,next] of [
  ['zh-CN','1 枚活字','128 枚活字','再敲 36 次收进 1 枚活字'],
  ['zh-TW','1 枚活字','128 枚活字','再敲 36 次收進 1 枚活字'],
  ['ja','活字 1個','活字 128個','あと36回で活字1個'],
  ['ko','활자 1개','활자 128개','36번 더 입력하면 활자 1개를 받아요'],
  ['en','1 Tile','128 Tiles','36 more keystrokes for 1 Tile']
]){
  locale.language=lang;
  assert.deepEqual([amount(1),amount(128),progress(36)],[one,many,next]);
  for(const g of glyphs){
    assert.match(g.ch,/^\p{Script=Han}$/u);
    assert.match(g.en,/^[a-z ]+$/i);
    assert.equal(face(g.ch),lang==='zh-TW'?(twins[g.ch]||g.ch):g.ch);
  }
}
assert.equal(rewards.tooltip({ch:'茶'}),'茶 · Tea');
assert.equal(progress(1),'1 more keystroke for 1 Tile');
assert.throws(()=>draw('KeyQ'));
// Sweep both quantiles deterministically, avoiding flaky random tests.
function distribution(source,hour=12,month=1){
  let rare=0;
  const counts={};
  for(let i=0;i<10000;i++){
    const samples=[(i%100+.5)/100,((i*7919)%10000+.5)/10000];
    const g=draw(source,new Date(2026,month-1,1,hour),()=>samples.shift());
    rare+=Number(g.rare);counts[g.ch]=(counts[g.ch]||0)+1;
  }
  return {rare,counts};
}
const keys=distribution('keys'),focus=distribution('focus'),rest=distribution('breaks');
assert.equal(keys.rare,1200);assert.equal(focus.rare,3500);
for(const ch of '成光茶稳')assert(focus.counts[ch]>keys.counts[ch]*3,ch);
for(const ch of '闲风晴云')assert(rest.counts[ch]>keys.counts[ch]*3,ch);
for(const hour of [22,4]){
  const night=distribution('keys',hour);
  for(const ch of '灯月眠静')assert(night.counts[ch]>keys.counts[ch]*3,ch);
}
for(const [month,ch] of [[3,'兰'],[6,'荷'],[9,'桂'],[12,'雪']]){
  assert(distribution('keys',5,month).counts[ch]>keys.counts['猫']*2);
}
function boot(){
  const K={cat:{species:'cat'}};
  const scope=vm.createContext({K,window:{addEventListener(){}},setTimeout:()=>1,clearTimeout(){}});
  vm.runInContext(src('pet-rewards')+'\n'+src('editions')+'\n'+src('wear-slots')+'\n'+src('life'),scope);
  return {K,life:K.life,scope};
}
const plain=v=>JSON.parse(JSON.stringify(v));
const {K,life,scope}=boot(),date=life.dayKey();
const file=(day,wardrobe)=>({v:1,days:{[date]:day},wardrobe});
life.add('keys',1);
life.add('focus');
life.load(file({keys:299,fishFlags:2},{activityFish:2}));
assert.equal(life.shop().balance,3);
assert.equal(life.today().glyphs.length,1);
assert(!/activityFish|fishFlags/.test(JSON.stringify(life.mem)));
life.add('keys',600);
life.add('breaks');life.add('blinks');life.add('focus');
assert.deepEqual(plain(life.shop().glyphs.map(g=>g.source)),['keys','keys','keys','breaks','blinks']);
assert.equal(life.shop().balance,7);
life.add('keys',6000);
assert.equal(life.shop().glyphs.length,16);
assert(life.shop().glyphs.every(g=>g.source==='keys'));
const before=plain(life.shop());
for(const [species,prices] of Object.entries({
  cat:{kibble:1,mousse:2},dog:{boneBiscuit:1,chickenKibble:2},whale:{krill:1},whalegirl:{krill:1}
})){
  K.cat.species=species;
  const shop=life.shop();
  assert.equal(shop.balance,before.balance);
  for(const item of shop.supplies.filter(i=>i.category==='food')){
    assert.equal(item.audience.includes(species),Object.hasOwn(prices,item.id));
    if(prices[item.id])assert.equal(item.cost,prices[item.id]);
    else assert(!life.shop('buy:'+item.id+':0').outcome);
  }
}
K.cat.species='other';
assert.equal(life.shop('buy:krill:0').balance,before.balance-1);
assert.deepEqual(plain(life.shop().collectedGlyphs),before.collectedGlyphs);
assert.deepEqual(plain(life.shop().glyphs),before.glyphs);
K.cat.species='cat';
assert(!life.shop('use:krill:0').outcome);
assert.equal(life.mem.wardrobe.food.krill.used,0);
const dirty=file({glyphs:[null,{ch:'A',source:'keys'},{ch:'书',source:'KeyQ'},{ch:'锦',rare:false,source:'keys',key:'private'}]},
  {collectedGlyphs:['x','墨','墨','private',{}]});
life.load(dirty);life.load(dirty);
assert.deepEqual(plain(life.today().glyphs),[{ch:'锦',rare:true,source:'keys'}]);
assert(!JSON.stringify(life.mem).includes('private'));
assert.deepEqual(new Set([...life.mem.wardrobe.collectedGlyphs]),new Set([...before.collectedGlyphs,'墨','锦']));
const full=file({keys:6000,glyphs:chars.slice(0,20).map(ch=>({ch,source:'keys'}))},{collectedGlyphs:chars});
life.merge(full);const merged=plain(life.mem.wardrobe);life.merge(full);
assert.deepEqual(plain(life.mem.wardrobe),merged);
assert.equal(merged.collectedGlyphs.length,136);
assert.deepEqual(plain(life.today().glyphs.map(g=>g.ch)),plain(chars.slice(4,20)));
// An input-like third argument must never be read or enter the draw call.
const trap=new Proxy({}, {get(){throw Error('input content was read');}});
vm.runInContext("const realDraw=PetRewards.draw; PetRewards.draw=(...args)=>{if(args.length!==1||args[0]!=='keys')throw Error('unexpected data');return realDraw(...args)}",scope);
life.add('keys',300,trap);
console.log('136 枚字面、繁体与释义、时段季节权重、隐私、旧档降级、图鉴并集、物种库存及五语通过。');
