// Timing for a standing turn and an interrupted return on the live rig.
'use strict';
(() => {
  const {clamp,smooth,V}=K,pi=Math.PI;
  // The head and eyes find the next bearing before the haunches pivot.
  // Both half turns pass through their profile on the existing listening
  // and yawning beats. The trailing tail samples the same clock.
  function halfTurn(age,duration){
    // Cover each profile at a steady walking cadence, with enough room to
    // complete the last step on either side before changing direction.
    const u=clamp(age/duration,0,1),r=.16;
    if(u<r)return u*u/(2*r*(1-r));
    if(u>1-r)return 1-(1-u)*(1-u)/(2*r*(1-r));
    return (u-r*.5)/(1-r);
  }
  K.turnProgress=age=>halfTurn(age-.88,1.94)+halfTurn(age-5.02,2.16);
  K.standingTurn=age=>{
    const yaw=pi*K.turnProgress(age);
    const rising=smooth(.27,.91,age);
    const standing=rising*(1-smooth(7.18,7.96,age));
    const pulse=(a,b,c,d)=>smooth(a,b,age)*(1-smooth(c,d,age));
    const lead=.46*pulse(0,.38,.52,1.71)+.22*pulse(1.91,2.36,2.66,3.52)
      +.84*pulse(3.89,4.60,4.91,5.97)+.29*pulse(5.83,6.31,6.78,7.76);
    const step=12*yaw;
    const pitch=.10*pulse(.08,.38,.53,1.22)-.065*pulse(2.94,3.52,3.85,4.52)
      +.095*pulse(4.08,4.64,4.94,5.61)+.09*pulse(6.8,7.38,7.53,7.97)
      -.012*standing*Math.sin(2*step);
    return {age,yaw,lead,standing,pitch};
  };
  // An interruption starts at the last displayed pose, including a paw in
  // mid-air. Keep going past the back view, retrace a shorter outward turn.
  K.returnTurn=(from,t)=>{
    const u=clamp((t-from.t0)/from.dur,0,1);
    // The farther the pivot, the later the paws can start reaching back
    // toward the keyboard. Finish facing forward before the pads land.
    const distance=Math.abs(from.delta)/pi;
    const settle=1-smooth(.05+.49*distance,1,u);
    const look=smooth(0,.28,u)*(1-smooth(.35,.88,u));
    const yaw=from.yaw+from.delta*smooth(.025,.52+.23*distance,u);
    return {age:from.age,yaw,standing:from.standing*settle,
      lead:from.lead*(1-smooth(0,.36,u))+.43*Math.sin(from.delta*.5)*look,
      pitch:from.pitch*(1-smooth(0,.44,u))+.095*look,
      jaw:from.jaw*(1-smooth(0,.56,u)),hurry:4*u*(1-u)};
  };
})();
