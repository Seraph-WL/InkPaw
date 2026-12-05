// The saved «laowu» option now plays the pet's original locally synthesized voice.
'use strict';
(() => {
  if (K.deskPreview) return;
  let previousSize=0, lastCall=-Infinity, timer=0;
  const key=K.sound.keystroke.bind(K.sound);
  K.sound.keystroke=(id, volume)=>{
    if(id!=='laowu')return key(id,volume);
    const t=performance.now();
    if(t-lastCall<285 || !(volume>0))return;
    lastCall=t;K.sound.voice(K.cat.species,volume);
  };
  K.updateGreeting=o=>{
    if(!o.persist || !o.laowuPair || o.groupSize<2)clearTimeout(timer);
    if(!o.persist || !Number.isInteger(o.groupSize))return;
    if(previousSize<2 && o.groupSize>=2 && o.laowuPair){
      const volume=o.keyVolume??.35;
      K.sound.voice(K.cat.species,volume);
      timer=setTimeout(()=>{if(!document.hidden)K.sound.voice(K.cat.species,volume*.77);},620);
    }
    previousSize=o.groupSize;
  };
})();
