// Painted torsos use the same bent spine as the forelegs. A single texture is redrawn only on a coat change.
'use strict';
(() => {
  // Base, chest, markings and socks echo the original face paintings. The two community cats use their saved pigments.
  const coats={
    black:{pattern:'satin',base:'#302230',chest:'#51414c',mark:'#241925',paw:'#302230',chestWidth:-.10,hip:-.09,tip:-.02,tailLift:.13,pet:.12,watch:.19,ear:.17},
    tuxedo:{pattern:'tux',base:'#30232e',chest:'#fff2e1',mark:'#201721',paw:'#fff2e9',chestWidth:.03,hip:.02,tip:.015,tailLift:.06,pet:.20,watch:.10,ear:.13},
    orange:{pattern:'ginger',base:'#ef893e',chest:'#ffd69c',mark:'#ad502b',paw:'#ffd6a0',chestWidth:.11,hip:.14,tip:.035,tailLift:-.06,pet:.27,watch:.14,ear:.10},
    grey:{pattern:'plush',base:'#78798e',chest:'#9c9bad',mark:'#59586d',paw:'#828398',chestWidth:.095,hip:.085,tip:.038,tailLift:-.12,pet:.33,watch:.035,ear:.055},
    white:{pattern:'silk',base:'#ebddda',chest:'#fff8ee',mark:'#cbb5b1',paw:'#fff7f0',chestWidth:-.08,hip:-.03,tip:.0,tailLift:.17,pet:.22,watch:.085,ear:.12},
    calico:{pattern:'patch',base:'#fff3dc',chest:'#fff1d7',mark:'#3a2b2c',patch:'#e97d38',paw:'#fff3df',chestWidth:.0,hip:.065,tip:.015,tailLift:-.02,pet:.17,watch:.18,ear:.18},
    siamese:{pattern:'seal',base:'#e1c1a0',chest:'#ffead0',mark:'#694137',paw:'#654137',chestWidth:-.15,hip:-.14,tip:-.026,tailLift:.23,pet:.11,watch:.34,ear:.22},
    ragdoll:{pattern:'ruff',base:'#c7a995',chest:'#fff3de',mark:'#9b7769',paw:'#fff2df',chestWidth:.030,hip:.045,locks:.086,tip:.068,tailLift:-.16,tailLength:1.14,pet:.38,watch:.060,ear:.07},
    devon:{pattern:'rex',base:'#c29a8e',chest:'#e4c0ab',mark:'#9b776e',paw:'#d9ae9d',chestWidth:.075,hip:-.13,tip:-.02,tailLift:.18,pet:.18,watch:.26,ear:.37},
    silver:{pattern:'classic',base:'#c6babc',chest:'#efe1d7',mark:'#554953',paw:'#ecddd4',chestWidth:.12,hip:.12,tip:.026,tailLift:-.04,pet:.19,watch:.19,ear:.11},
    lihua:{pattern:'mackerel',base:'#be875b',chest:'#e8b785',mark:'#74472f',paw:'#dba879',chestWidth:.01,hip:-.045,tip:.005,tailLift:.10,pet:.16,watch:.26,ear:.18},
    linuBrown:{pattern:'rosettes',saved:true,chestWidth:.08,hip:.095,tip:.038,tailLift:-.18,pet:.22,watch:.11,ear:.15},
    linuGold:{pattern:'broken',saved:true,chestWidth:-.065,hip:-.07,tip:-.005,tailLift:.13,pet:.15,watch:.24,ear:.20},
    golden:{pattern:'gold',base:'#eeb365',chest:'#ffe2a4',mark:'#bd894c',paw:'#ffdb9d',chestWidth:.085,hip:.085,tip:.038,tailLift:-.19,pet:.29,watch:.09,ear:.08},
    shaded:{pattern:'frost',base:'#d1ccd0',chest:'#fff3ec',mark:'#9893a0',paw:'#f9ede6',chestWidth:.075,hip:.06,tip:.031,tailLift:-.13,pet:.26,watch:.10,ear:.09},
    maine:{pattern:'shag',base:'#a97953',chest:'#ead0aa',mark:'#684535',paw:'#d1a47c',chestWidth:.065,hip:.020,locks:.11,tip:.074,tailLift:-.23,tailLength:1.18,pet:.22,watch:.17,ear:.29},
  };
  const canvas=document.createElement('canvas');canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);
  let stamp='';
  function paint(p,pal){
    ctx.setTransform(3.2,0,0,3.2,0,0);ctx.clearRect(0,0,100,100);ctx.fillStyle=pal.base;ctx.fillRect(0,0,100,100);
    const fill=(color,path)=>{ctx.fillStyle=color;ctx.fill(new Path2D(path));};
    const both=(draw)=>{ctx.save();draw();ctx.translate(100,0);ctx.scale(-1,1);draw();ctx.restore();};
    const shade=pal.mark,cream=pal.chest;
    const bib=(width,depth)=>{
      ctx.save();ctx.translate(50,4);ctx.scale(width,depth);ctx.translate(-50,0);
      fill(cream,'M20 -12 Q47 3 80 -12 C84 19 75 36 69 45 Q61 63 50 67 Q43 60 40 55 Q39 58 38 58 C26 43 17 25 20 -12Z');ctx.restore();
    };
    // Filled, tapered brush marks keep their ends crisp at the 200 px picker size.
    const chevron=(y,width,color)=>{
      ctx.save();ctx.translate(50,y);ctx.scale(width,1);ctx.translate(-50,0);
      fill(color,'M20 0 Q33 4 48 7 Q40 8 36 7 Q40 10 44 11 Q26 8 20 0Z M55 7 Q70 5 80 0 Q74 8 57 10 Q61 8 63 7Z');ctx.restore();
    };
    const stripe=(x,y,length,turn,thickness,color)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.scale(length,thickness);
      fill(color,'M0 0 C.20 -.75 .53 -.64 1 .04 C.60 -.01 .23 .81 0 .46Z');ctx.restore();
    };
    const flanks=(count,size)=>{
      both(()=>{for(let i=0;i<count;i++)stripe(-3,35+i*11,size-(i%2)*4,.23+i*.022,5.4,shade);});
    };
    switch(p.pattern){
      case 'satin':
        fill(cream,'M12 1H43 Q32 13 32 23 Q28 19 26 17 Q24 27 29 33 Q17 27 16 17 Q14 21 13 21 Q9 13 12 1Z');
        both(()=>stripe(9,79,19,-.48,2.7,shade));break;
      case 'silk':
        fill(cream,'M5 -5H91 Q95 16 81 26 Q86 24 87 21 Q84 35 73 40 Q77 38 78 36 C75 51 65 53 57 69 Q55 64 55 61 Q45 73 39 78 Q42 69 41 66 Q28 64 22 53 Q27 56 31 56 Q15 43 15 33 Q19 37 23 38 Q10 26 5 -5Z');
        both(()=>{stripe(5,42,24,.67,2.8,shade);stripe(14,54,13,.63,1.9,shade);stripe(10,79,17,-.48,2.3,shade);});
        break;
      case 'tux':
        fill(cream,'M22 -3H82 C73 11 76 19 67 26 L72 24 Q70 32 62 37 Q66 46 58 56 L56 53 Q58 69 50 78 Q43 72 43 64 L39 66 Q33 55 38 43 Q25 35 24 28 L31 30 Q23 22 22 -3Z');
        break;
      case 'patch':
        fill(p.patch,'M-8 -4H32 Q44 8 38 18 Q32 22 36 28 C44 46 20 45 18 58 Q9 65 -6 57Z');
        fill(shade,'M75 -6H105V69 Q91 64 86 55 C78 50 86 41 74 36 Q61 28 69 21 Q77 12 75 -6Z');
        fill(p.patch,'M78 74 Q92 64 104 76V100H69 Q61 83 78 74Z');
        fill(shade,'M5 82 Q11 73 20 75 Q28 77 26 86 Q23 94 13 92 Q4 91 5 82Z');break;
      case 'ginger':case 'mackerel':case 'broken':
        bib(p.pattern==='ginger'?1:.73,1.13);
        flanks(p.pattern==='mackerel'?5:4,p.pattern==='ginger'?34:28);
        chevron(29,.94,shade);chevron(p.pattern==='broken'?43:37,p.pattern==='ginger'?.65:.74,shade);
        if(p.pattern==='broken')both(()=>{stripe(37,57,8,.41,3,shade);stripe(34,69,6,.20,2.7,shade);});
        break;
      case 'classic':case 'rosettes':
        bib(p.pattern==='classic'?.85:.69,.96);chevron(35,.84,shade);
        both(()=>{
          fill(shade,'M-4 26 C3 33 24 41 28 50 C35 64 24 78 10 78 Q17 72 20 68 C31 50 6 49 1 58 Q-5 70 10 68 Q14 67 14 63 Q18 69 11 73 C-5 80 -12 59 0 50 Q10 43 22 53 Q17 44 8 41 Q-5 35 -4 26Z');
          stripe(-2,89,28,-.32,4,shade);
        });
        if(p.pattern==='rosettes'){stripe(44,50,8,.27,3,shade);stripe(51,61,7,-.22,3,shade);}
        break;
      case 'plush':
        bib(1.16,.86);both(()=>{stripe(17,63,11,.64,2.3,shade);stripe(26,67,7,.63,1.7,shade);});
        chevron(30,.47,cream);break;
      case 'gold':case 'frost':
        bib(1.20,1.12);both(()=>{
          fill(shade,'M-3 -4H23 Q36 12 38 24 Q30 13 26 13 Q31 24 30 32 Q24 24 20 22 Q24 37 20 43 Q15 29 10 28 Q11 40 8 44 Q1 26 -4 26Z');
          stripe(0,65,15,.60,2.4,shade);
          if(p.pattern==='frost')stripe(8,73,12,.41,1.8,shade);
        });break;
      case 'seal':
        fill(cream,'M27 -4H74 Q87 24 73 47 Q67 67 53 74 Q35 70 26 51 Q16 25 27 -4Z');
        both(()=>{stripe(7,64,14,.65,2.7,'#bf977c');});break;
      case 'rex':
        bib(.81,.84);
        for(let i=0;i<3;i++){ctx.save();ctx.translate(0,24+i*13);ctx.scale(1,1-i*.12);
          fill(shade,'M0 0 C14 -6 18 8 28 4 C34 2 38 2 43 6 Q36 4 30 8 C18 15 12 1 0 5Z');
          fill(shade,'M58 5 Q65 0 71 4 C82 10 88 -3 101 1V5 C88 2 83 15 71 9 Q65 4 58 7Z');ctx.restore();}
        break;
      case 'ruff':case 'shag':
        fill(cream,p.pattern==='shag'?'M6 -3H95 Q89 12 90 24 L83 20 Q87 32 86 40 L79 33 Q80 48 74 58 L71 50 Q67 68 60 75 L59 67 Q54 80 49 84 Q43 75 39 66 L38 75 Q29 65 25 48 L23 54 Q16 43 19 31 L12 36 Q15 23 14 18 L8 22Z':'M10 -4H90 Q90 11 84 24 L88 22 Q84 36 74 40 L76 35 Q73 49 65 54 L65 49 Q59 65 49 72 L48 66 Q39 61 34 52 L32 56 Q25 49 24 37 L22 42 Q13 34 15 23 L11 26Z');
        both(()=>{stripe(20,27,18,.78,2.7,p.pattern==='shag'?'#c49e78':'#e1c9b6');stripe(30,42,12,.82,2,p.pattern==='shag'?'#c49e78':'#e1c9b6');});
        if(p.pattern==='shag')flanks(3,21);break;
    }
    texture.needsUpdate=true;
  }
  function select(id,coat){
    const p=coats[id];if(!p)return null;
    const palette=p.saved?{base:coat.fur,chest:coat.light||coat.fur,mark:coat.tabby||coat.point||coat.fur,paw:coat.paw||coat.fur}:p;
    const key=[id,palette.base,palette.chest,palette.mark].join('/');
    if(key!==stamp){paint(p,palette);stamp=key;}
    return {profile:p,palette,texture};
  }
  K.catCoatArt={select,profiles:coats};
})();
