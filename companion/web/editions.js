// The desk pieces are free. A single permanent collection unlocks the matching
// pin, music headphones and tabletop piece. Keep IDs stable across all slots.
'use strict';
const Editions=(()=>{
  const designs={},cups={};
  function edition(id,name,detail,cupName,pin,phones,decor,palette){
    const [top,modifier,accent,base,mouseColor,cup,drink,foam]=palette.split(' ').map(hex=>'#'+hex);
    designs[id]={name,detail,keyboard:name,mouse:name,pin,phones,decor,top,modifier,accent,case:base,mouseColor,cup,drink,foam};
    cups[id]=cupName;
  }
  edition('moon','桂月夜','靛蓝 · 金桂与满月','桂花乌龙盏','桂花月簪','月夜耳机','望月灯',
    'fff0ca 6978a9 ffc354 253359 475888 344575 b76c2f ffdb93');
  edition('lantern','鱼灯巷','朱砂 · 金鳞与流苏','朱漆元宵杯','金鱼发夹','鱼灯耳机','游鱼花灯',
    'ffebce ec7555 ffbe43 882933 e6543f b63732 812d23 ffd38a');
  edition('blossom','樱吹雪','青瓷 · 樱花与春风','樱雪青瓷杯','玻璃花簪','花吹雪耳机','花瓣灯',
    'fff4e7 f4b1c0 de5779 426f71 b1daca 98d5c5 9c574e ffead6');
  edition('postal','雪松邮局','松绿 · 初雪与信笺','雪松可可杯','信封胸针','羊羔绒耳机','雪景球',
    'fff3dc 5c9e8b e45041 164c42 d8503b 31705d 67382b fff4dc');
  edition('fizz','夏日汽水铺','湖蓝 · 柠檬与气泡','柠檬冰饮杯','柠檬边夹','气泡耳机','冰汽水灯',
    'edffed 6ddadd ffd445 087792 58d5de 6bdfdb ffbb47 fff6ce');
  edition('harvest','万圣南瓜屋','暮紫 · 南瓜与星火','南瓜香料杯','小南瓜夹','夜巡耳机','南瓜灯',
    'ffe6c0 9073ac ff8936 402d56 ff974c f6883e 7d3924 ffd892');
  edition('roast','复古咖啡馆','胡桃木 · 手冲与奶泡','榛果拿铁杯','咖啡豆夹','胡桃木耳机','手冲暖灯',
    'fbe5bf bc8256 80b9a4 50302b bc865e f1d4a0 783a21 fff3dd');
  edition('lagoon','深海研究所','深海蓝 · 水母与波光','水母玻璃杯','水母发夹','声呐耳机','浮游水母灯',
    'cefff2 4889b0 54edd2 152f54 3173a2 285e89 459bad bbfdf0');
  const ids=Object.keys(designs);
  const featured=(month=new Date().getMonth())=>['postal','lantern','blossom','blossom','fizz','fizz','lagoon','lagoon','moon','harvest','roast','postal'][month];
  function prefs(id,slot,current){
    const result={},deskKit={...current};
    const includes=part=>slot==='all'||slot===part;
    if(includes('pin'))result.wardrobe=id;
    if(includes('phones'))result.musicHeadphones=id;
    if(includes('desk')||includes('keyboard')){deskKit.keyboard=id;result.board=id;}
    if(includes('desk')||includes('mouse'))deskKit.mouse=id;
    if(includes('desk')||includes('cupStyle')){deskKit.cupStyle=id;result.cup=true;}
    if(['all','desk','keyboard','mouse','cupStyle'].includes(slot))result.deskKit=deskKit;
    return result;
  }
  return {designs,cups,ids,featured,prefs};
})();
