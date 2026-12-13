// The keys form the saved-profile format on both platforms.
'use strict';
function defaultSprawlAfter(coat = 'inkpaw') {
  return coat === 'inkpaw' ? 0 : 3;
}
const {schema:TUNING_SCHEMA, initial:TUNING, personalities:TUNING_PRESETS} = (() => {
  const toggle = (key, label, def, hint) => ({type:'toggle', key, label, def, hint});
  function slider(key, label, def, min, max, step, unit, hint) {
    return {type:'range', key, label, def, min, max, step, unit, hint};
  }
  const minutes = '分钟', seconds = '秒';
  const bedtime = slider('nightAt','几点算深夜',23.5,21,26,.5,'');
  bedtime.fmt = hour => {
    const minutes = Math.round(hour * 60) % 1440;
    return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2,'0')).join(':');
  };
  const schema = [];
  function section(group, items, enabledBy) { schema.push({group, items, switch:enabledBy}); }
  section('不耐烦（尾巴捶桌）', [
    toggle('annoyOn','会不耐烦',true,'开启后，宠物烦躁时会用尾巴拍桌。'),
    slider('typeRate','打字多快会烦',9,4,20,1,'键/秒','连续约两秒超过这个速度才会开始积累烦躁，停手就不再增加。'),
    slider('mashKeys','几个键一起按算乱拍',4,3,8,1,'个','约 0.1 秒内连按这么多键算一次乱拍。偶尔一次只增加少量烦躁。'),
    slider('petLimit','摸头多久会烦',4,2,30,1,seconds,'超过这段时间还在摸头，宠物会逐渐烦躁。每升一级，耐心增加四分之一。'),
    slider('wakeAnnoy','被吵醒有多烦',60,0,100,5,'%','键鼠动作吵醒宠物时增加的烦躁值。'),
    slider('crossAt','烦到多少开始捶桌',60,20,100,5,'%'),
    slider('calmRate','消气速度',10,2,50,1,'%/秒','安静两秒后开始按这个速度消气。'),
    toggle('slamOn','连续打字半分钟后会举起键盘摔一下',true),
    toggle('slamOnlyFast','只有持续快打才摔键盘',true,'关闭后，普通速度连续打字半分钟也会触发。'),
    slider('thumpRate','捶桌节奏',2.6,1,5,.1,'下/秒')
  ], 'annoyOn');
  section('好奇（快速移动鼠标）', [
    toggle('curiousOn','会好奇',true,'快速移动指针时，宠物会抬耳追视，瞳孔变圆。'),
    slider('curiousSpeed','鼠标多快会好奇',1400,300,4000,100,'点/秒'),
    slider('pupilSize','好奇时瞳孔多大',230,100,300,10,'%','100% 对应平时的瞳孔宽度。'),
    slider('curiousHold','好奇持续多久',2,.5,6,.5,seconds,'指针停下后，宠物保持注视的时间。')
  ], 'curiousOn');
  section('桌面互动', [
    toggle('gamepadOn','跟着手柄玩（兼容手柄）',false),
    slider('mouseGain','小鼠标移动灵敏度',65,20,200,5,'%'),
    toggle('catMouse','按猫的视角移动鼠标',false),
    slider('clockSize','番茄钟大小',105,60,210,5,'%'),
    slider('purrVolume','呼噜音量',65,0,100,5,'%'),
    toggle('hoverFade','穿透时指针经过猫会变淡',true)
  ]);
  section('亲近', [
    slider('purrAfter','摸头多久开始呼噜',1.5,.5,10,.5,seconds,'长按摸头后，前爪会交替踩奶。打开呼噜音效就能听见声音。'),
    slider('blinkBack','回应慢眨眼的概率',60,0,100,5,'%','双击头部可以对它眨眼。亲密度越高，收到回应的机会越大。'),
    slider('needyAfter','只用鼠标多久来找存在感',3,0,30,1,minutes,'只动鼠标一段时间后，它会自己碰一下键盘。设为 0 可关闭。')
  ]);
  section('睡觉', [
    slider('sprawlAfter','睡多久后霸占键盘',defaultSprawlAfter(),0,30,1,minutes,'入睡后再等这么久，它就会挪到键盘上。设为 0 可关闭。')
  ]);
  section('照顾你', [
    slider('breakAfter','连续工作多久提醒休息',50,0,120,5,minutes,'收到休息提醒时，摸头可推迟 10 分钟。停止工作满 3 分钟会重新计时，设为 0 可关闭提醒。'),
    toggle('nightOn','深夜催睡',true,'超过设定时间还在操作电脑，宠物会打哈欠、提醒你休息。'),
    bedtime
  ]);
  section('番茄钟', [
    slider('pomoFocus','专注多久',25,5,60,5,minutes,'从菜单启动计时。专注期间宠物会安静待在桌边。'),
    slider('pomoBreak','休息多久',5,1,30,1,minutes)
  ]);
  const personalities = [
    ['默认','',{}],
    ['高冷','喜欢独处，摸一会儿就会走神。',{blinkBack:25, curiousSpeed:2000, needyAfter:0, petLimit:3, purrAfter:4, typeRate:8}],
    ['粘人','爱被摸头，也常主动来找你。',{blinkBack:95, calmRate:30, needyAfter:2, petLimit:30, purrAfter:.5, wakeAnnoy:0}],
    ['暴躁','容易着急，要安静一会儿才肯消气。',{blinkBack:35, calmRate:5, crossAt:40, mashKeys:3, petLimit:2, thumpRate:3.5, typeRate:6, wakeAnnoy:80}],
    ['胆小','鼠标一晃，就会睁大眼睛张望。',{blinkBack:50, curiousHold:4, curiousSpeed:900, mashKeys:3, pupilSize:290, wakeAnnoy:60}]
  ].map(([name, hint, values]) => ({name, hint, values}));
  return {schema, personalities, initial:Object.fromEntries(schema.flatMap(group => group.items.map(m => [m.key, m.def])))};
})();
