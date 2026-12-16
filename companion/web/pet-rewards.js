// Species changes the denomination on screen. All amounts use the same local wallet.
'use strict';
const PetRewards = (() => {
  const fish={name:'小鱼干',unit:'条',ja:'匹',en:['fish treat','fish treats'],icon:'🐟',food:'猫粮'};
  const biscuit={name:'骨头饼干',unit:'块',ja:'枚',en:['bone biscuit','bone biscuits'],icon:'🦴',food:'狗粮'};
  const shell={name:'贝壳',unit:'枚',ja:'個',en:['shell','shells'],icon:'🐚',food:'口粮'};
  function forPet(prefs){
    const species=CatProfiles.speciesOf(prefs);
    return species==='dog'?biscuit:species==='cat'?fish:shell;
  }
  function units(token,n){
    const lang=InkLocale.language;
    if(lang==='en')return token.en[n===1?0:1];
    if(lang==='ja'||lang==='ko')return InkLocale.text(token.name);
    if(lang==='zh-TW')return (token===fish?'條':token===biscuit?'塊':'枚')+InkLocale.text(token.name);
    return token.unit+token.name;
  }
  function amount(token,n){
    if(InkLocale.language==='ja')return InkLocale.text(token.name)+n+token.ja;
    return n+' '+units(token,n);
  }
  function progress(token,n){
    const one=amount(token,1);
    if(InkLocale.language==='en')return n+(n===1?' more keystroke':' more keystrokes')+' for '+one;
    if(InkLocale.language==='ko')return n+'번 더 입력하면 '+InkLocale.text(token.name)+' 1개를 받아요';
    if(InkLocale.language==='zh-TW')return '再敲 '+n+' 次獲得 '+one;
    if(InkLocale.language==='ja')return 'あと'+n+'回で'+one;
    return '再敲 '+n+' 次获得 '+one;
  }
  return {forPet,units,amount,progress};
})();
