// Editable colours and performance direction for the shared cat rig.
'use strict';
(() => {
  // Base, chest, markings and socks echo the original face paintings. The two community cats use their saved pigments.
  const coats={
    black:{base:'#302230',chest:'#51414c',mark:'#241925',paw:'#302230',tailLift:.13,pet:.12,watch:.19,ear:.17},
    tuxedo:{base:'#30232e',chest:'#fff2e1',mark:'#201721',paw:'#fff2e9',tailLift:.06,pet:.20,watch:.10,ear:.13},
    orange:{base:'#ef893e',chest:'#ffd69c',mark:'#ad502b',paw:'#ffd6a0',tailLift:-.06,pet:.27,watch:.14,ear:.10},
    grey:{base:'#78798e',chest:'#9c9bad',mark:'#59586d',paw:'#828398',tailLift:-.12,pet:.33,watch:.035,ear:.055},
    white:{base:'#ebddda',chest:'#fff8ee',mark:'#cbb5b1',paw:'#fff7f0',tailLift:.17,pet:.22,watch:.085,ear:.12},
    calico:{base:'#fff3dc',chest:'#fff1d7',mark:'#3a2b2c',paw:'#fff3df',tailLift:-.02,pet:.17,watch:.18,ear:.18},
    siamese:{base:'#e1c1a0',chest:'#ffead0',mark:'#694137',paw:'#654137',tailLift:.23,pet:.11,watch:.34,ear:.22},
    ragdoll:{base:'#c7a995',chest:'#fff3de',mark:'#9b7769',paw:'#fff2df',tailLift:-.16,pet:.38,watch:.060,ear:.07},
    devon:{base:'#c29a8e',chest:'#e4c0ab',mark:'#9b776e',paw:'#d9ae9d',tailLift:.18,pet:.18,watch:.26,ear:.37},
    silver:{base:'#c6babc',chest:'#efe1d7',mark:'#554953',paw:'#ecddd4',tailLift:-.04,pet:.19,watch:.19,ear:.11},
    lihua:{base:'#be875b',chest:'#e8b785',mark:'#74472f',paw:'#dba879',tailLift:.10,pet:.16,watch:.26,ear:.18},
    linuBrown:{saved:true,tailLift:-.18,pet:.22,watch:.11,ear:.15},
    linuGold:{saved:true,tailLift:.13,pet:.15,watch:.24,ear:.20},
    golden:{base:'#eeb365',chest:'#ffe2a4',mark:'#bd894c',paw:'#ffdb9d',tailLift:-.19,pet:.29,watch:.09,ear:.08},
    shaded:{base:'#d1ccd0',chest:'#fff3ec',mark:'#9893a0',paw:'#f9ede6',tailLift:-.13,pet:.26,watch:.10,ear:.09},
    maine:{base:'#a97953',chest:'#ead0aa',mark:'#684535',paw:'#d1a47c',tailLift:-.23,pet:.22,watch:.17,ear:.29},
  };
  // Direction for each individual, independent of its paint. The first two
  // gestures are favourites, not a playlist. Other gestures remain available.
  // Rate also drives the lag of the shoulders behind a glance.
  // Seated tail: turn at the hip, pitch and roll at the bend (radians),
  // then the fraction to release from the sculpted coil.
  function direct(id,favourite,second,rate,lean,tilt,tip,curl){
    Object.assign(coats[id],{favourite,second,rate,lean,tilt,tip,curl});
  }
  direct('black',     'inkpawListen','look',      1.14, .027, .065, .87, [ .11,-.09,-.09, .02]);
  direct('white',     'inkpawLook',  'groom',      .95,-.018,-.085, .72, [ .14,-.11,-.01, .02]);
  direct('orange',    'inkpawLift',  'slowBlink',  .87, .052, .10,  .88, [ .07,-.05,-.12, .05]);
  direct('tuxedo',    'inkpawTail',  'tilt',      1.08,-.039,-.13, 1.06, [ .12,-.12, .03, .03]);
  direct('grey',      'slowBlink',   'inkpawTail', .78,-.015, .044, .57, [ .08,-.05,-.09, .05]);
  direct('calico',    'tilt',        'inkpawLift',1.17, .036,-.155,1.18, [ .06,-.07,-.07, .04]);
  direct('siamese',   'look',        'inkpawLook',1.21,-.022, .11, 1.13, [ .11,-.12, .04, .01]);
  direct('ragdoll',   'slowBlink',   'groom',      .80, .043, .105, .62, [ .061,-.009,-.044, .24]);
  direct('devon',     'ear',         'inkpawLift',1.28,-.046,-.175,1.22, [ .10,-.09, .01, .07]);
  direct('silver',    'inkpawTail',  'look',       .96, .028,-.072, .98, [ .10,-.05,-.13, .05]);
  direct('lihua',     'inkpawLift',  'ear',       1.11, .019, .13, 1.09, [ .11, .03,-.09,   0]);
  direct('linuBrown', 'groom',       'inkpawTail', .86,-.041, .077, .77, [-.037, -.06, .013, .05]);
  direct('linuGold',  'inkpawListen','tilt',      1.13, .025,-.095,1.15, [-.002,-.034,  .03, .04]);
  direct('golden',    'slowBlink',   'inkpawLift', .91, .033, .13,  .82, [ .08,-.09,-.08, .05]);
  direct('shaded',    'inkpawLook',  'slowBlink',  .84,-.025,-.058, .67, [ .10,-.07,-.06, .05]);
  direct('maine',     'inkpawListen','inkpawTail', .89,-.035, .067, .70, [-.026, .027, .047, .10]);

  const glances=new Set(['look','tilt','slowBlink','ear','squint','inkpawLook','inkpawListen']);
  function performance(id){
    const profile=coats[id];
    if(!profile)return null;
    const {rate,lean,tilt,tip,watch,ear,tailLift}=profile;
    const {smooth,approach}=K;
    let calm=0,head=0,listen=0,shoulder=0,raise=0,settle=0;
    return {
      rate,tip,tailLift,curl:profile.curl,
      attention:Math.max(-1,Math.min(1,(rate-.98)*3.6)),
      glanceSide:Math.sign(tilt),cheekRoll:tilt*.52,
      reset(){calm=head=listen=shoulder=raise=settle=0;},
      step(f,available,mouseAge,carried){
        const s=f.state;
        // A short pause after typing. The near ear turns before the eyes
        // leave the keys, then the weight transfers to one resting paw.
        const age=rate*(f.t-Math.max(s.lastKey,s.lastMouse));
        const still=available && !s.scene && !s.cross && !f.acting && !s.petting && !f.turn &&
          !s.nag && !s.lying && !s.yawn && !f.link.beat;
        const pause=still && !s.act && carried<.001;
        // The tail settles once the paws return, including through a quiet glance.
        const seated=still && !f.mouse && age>.32 && (!s.act || glances.has(s.act.kind));
        settle=K.clamp(settle+f.dt*(seated?2*rate:-6),0,1);
        const amount=+pause*smooth(.28,1.06,age);
        const ease=approach((pause?5:13)*rate,f.dt);
        const arrival=smooth(.45,1.1,age)*(1-smooth(1.6,2.66,age));
        const reply=smooth(.29,.57,age)*(1-smooth(.78,1.45,age));
        calm+=(amount-calm)*ease;
        listen+=(+pause*reply-listen)*approach(15*rate,f.dt);
        head+=(amount*arrival-head)*ease;
        // Keep the existing shoulder offset through the planted first 50 ms.
        // Relaxing a leftward glance too early pushes the chest away from the mouse.
        const release=mouseAge==null?1:smooth(.05,.15,mouseAge);
        shoulder+=(amount*smooth(.83,1.88,age)-shoulder)*ease*release;
        raise+=(amount*(.93+.07*Math.sin(.86*f.t*rate))-raise)*ease;
      },
      get lean(){return lean*shoulder;},
      get roll(){return tilt*(head+.24*shoulder);},
      get nod(){return -.095*head-.22*tailLift*calm;},
      get turn(){return Math.sign(tilt)*watch*.68*head;},
      get perk(){return ear*listen;},
      get seated(){return smooth(0,1,settle);},
      get lift(){return tailLift*raise;}
    };
  }
  K.catCoatArt={profiles:coats,performance};
})();
