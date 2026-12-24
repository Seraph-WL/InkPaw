// Original paired industrial designs. Only the desktop scene constructs WebGL resources.
'use strict';
const DeskConcepts=(()=>{
  const designs={
    ...Editions.designs,
    radio:{name:'海雾电台',detail:'海盐绿 · 黄铜调谐盘',keyboard:'海雾调谐键盘',mouse:'电台旋钮鼠标',
      top:'#f7ecd0',modifier:'#8fc1ac',accent:'#ee8655',case:'#315951',mouseColor:'#c6debd',cup:'#edb677',drink:'#85503a',foam:'#f3d19a'},
    rover:{name:'月面勘探',detail:'月岩灰 · 橙色防撞架',keyboard:'月面探测键盘',mouse:'履带探测鼠标',
      top:'#dbe2e3',modifier:'#667a90',accent:'#ffa440',case:'#293443',mouseColor:'#e4e6db',cup:'#8193a6',drink:'#4e4042',foam:'#daae79'},
    vinyl:{name:'樱桃唱片',detail:'樱桃红 · 唱盘与拾音臂',keyboard:'樱桃唱机键盘',mouse:'黑胶唱片鼠标',
      top:'#ffe7cc',modifier:'#e99b91',accent:'#a63447',case:'#733445',mouseColor:'#f8c6b1',cup:'#db8a83',drink:'#74443c',foam:'#f0c4a2'},
    sleeper:{name:'夜行卧铺',detail:'午夜蓝 · 黄铜车窗',keyboard:'卧铺车厢键盘',mouse:'流线车头鼠标',
      top:'#efe0b9',modifier:'#476274',accent:'#d99e4f',case:'#22384a',mouseColor:'#405d68',cup:'#ead39e',drink:'#8d5734',foam:'#dfb476',ornament:'signal'},
    soda:{name:'柚子汽水',detail:'蜜柚黄 · 皇冠瓶盖',keyboard:'汽水售卖机键盘',mouse:'柚子瓶盖鼠标',
      top:'#fff0a9',modifier:'#a6d294',accent:'#ff9551',case:'#3f8575',mouseColor:'#f7c973',cup:'#f8ba50',drink:'#eda036',foam:'#fff1af',ornament:'pinwheel'},
    reef:{name:'潮汐潜航',detail:'孔雀蓝 · 黄铜舷窗',keyboard:'潜航舷窗键盘',mouse:'深海潜艇鼠标',
      top:'#c8efea',modifier:'#559bab',accent:'#f78e79',case:'#244c64',mouseColor:'#72b9b9',cup:'#629fa9',drink:'#46697f',foam:'#dbf2e7',ornament:'jelly'}
  };
  function print(g,w,h,id,mouse=false){
    g.save();g.scale(w/600,h/120);
    if(Editions.ids.includes(id)){
      const d=designs[id];
      g.fillStyle=mouse?d.mouseColor:d.case;g.fillRect(0,0,600,120);
      g.fillStyle=d.accent;
      if(mouse){
        g.fillRect(58,0,14,120);g.fillRect(82,0,6,120);
        g.fillRect(510,0,16,120);
      }else{
        g.fillRect(0,7,600,4);g.fillRect(0,109,600,4);
        EditionArt.border(g,id);
        g.fillStyle=d.case;g.fillRect(258,12,84,96);
        g.fillStyle='#efbf67';g.fillRect(267,24,66,72);
        g.fillStyle=d.case;
        for(const [x,y,r] of [[300,69,14],[281,55,6],[292,43,6],[308,43,6],[319,55,6]]){
          g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
        }
      }
      g.restore();return;
    }
    const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
    const path=(d,color,width=0)=>{const p=new Path2D(d);if(width){g.strokeStyle=color;g.lineWidth=width;g.stroke(p);}else{g.fillStyle=color;g.fill(p);}};
    const ellipse=(x,y,rx,ry,color)=>{g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();};
    const text=(str,x,y,size,color)=>{g.fillStyle=color;g.font='bold '+size+'px monospace';g.fillText(str,x,y);};
    g.lineCap='round';g.lineJoin='round';
    if(id==='radio'){
      rect(0,0,600,120,mouse?'#c0d7b6':'#e7d9ae');
      if(mouse){
        rect(0,62,600,9,'#47736b');rect(0,76,600,3,'#f8eac8');
        for(let i=0;i<5;i++)rect(110+i*38,24,17,22,'#61867b');
      }else{
        for(const off of [26,439])for(let i=0;i<8;i++)rect(off+i*14,27,6,64,'#7d876e');
        rect(154,17,272,86,'#527064');rect(161,22,258,76,'#263f3d');
        rect(172,69,236,3,'#a0d6b9');
        for(let i=0;i<30;i++)rect(176+i*7.8,40,2.2,i%5===0?23:10,'#c8e8c5');
        text('FM',176,88,14,'#d9e6bf');rect(309,24,5,66,'#ff9860');
        for(const x of [12,582])ellipse(x,58,4,8,'#9d875f');
      }
    }else if(id==='rover'){
      rect(0,0,600,120,mouse?'#344458':'#273849');
      if(mouse){
        path('M55 116L206 18H252L112 116ZM371 8H476L537 65H470Z','#e89046');
        path('M107 121L247 23M371 18H439L502 77','#c8dedf',5);
        for(let i=0;i<4;i++)rect(302,70+i*7,70,3,'#8dabb2');
      }else{
        for(const x of [0,442])for(let i=0;i<4;i++)path('M'+(x+i*33-19)+' 116l48 -111h22l-48 111Z','#ee9c48');
        path('M163 19H423L440 59L420 100H160L145 60Z','#4b6274');
        rect(178,39,76,35,'#182b39');for(let i=0;i<5;i++)rect(185+i*13,47,7,19,'#95e7d7');
        text('L U N A',279,75,28,'#f1e5c5');
      }
    }else if(id==='vinyl'){
      rect(0,0,600,120,mouse?'#eda99e':'#a74659');
      if(mouse){
        path('M-40 99Q125 24 274 51T635 29','#ffdec4',10);
        path('M-40 109Q125 34 274 61T635 39','#a93f52',4);
      }else{
        for(let i=0;i<3;i++)path('M-10 '+(40+i*15)+' Q84 '+(4+i*15)+' 157 '+(45+i*15)+' T310 '+(51+i*15),'#f8c5a7',5);
        rect(345,24,179,73,'#f6cbb0');rect(356,35,157,48,'#7d3747');
        for(let i=0;i<9;i++)rect(370+i*15,68-(i*19%30),7,11+i*19%30,'#f4c4a5');
        ellipse(549,59,8,13,'#ffe0ad');
      }
    }else if(id==='sleeper'){
      rect(0,0,600,120,mouse?'#2a485b':'#203b4d');
      for(const y of [14,88])rect(0,y,600,y===14?4:7,'#d9ad69');
      if(mouse){
        path('M-55 84Q134 90 240 30Q310 -9 447 9L541 25Q365 11 270 57Q174 104 -55 103Z','#ebcf8c');
        for(const x of [145,210,275])rect(x,17,36,15,'#a3c1be');
      }else{
        for(let i=0;i<7;i++){const x=18+i*79;rect(x,25,56,48,'#bc9661');rect(x+4,29,48,39,i%3===0?'#fbc777':'#97b8bb');
          path('M'+(x+4)+' 29h22l-13 15h-9Z','#e6d9bc');rect(x+26,29,3,39,'#5d6a66');}
        rect(0,99,600,3,'#e5ca8f');
      }
    }else if(id==='soda'){
      rect(0,0,600,120,mouse?'#f4ca70':'#5ba58b');
      path('M-30 89Q31 55 91 80T211 78T331 76T451 77T571 74T691 74V130H-30Z','#f8d881');
      for(const [x,y,r] of [[21,40,10],[55,57,5],[91,26,7],[351,33,10],[382,55,6],[525,25,9],[566,42,5]]){
        ellipse(x,y,r,r,'#e3efd0');ellipse(x+2,y-1,r*.56,r*.56,'#78bca0');
      }
      if(!mouse){
        rect(129,16,174,75,'#faf0bb');rect(137,23,158,60,'#327c69');
        for(let i=0;i<5;i++){const x=150+i*29;rect(x+4,31,7,8,'#eee1ae');rect(x,40,16,32,['#eeb057','#f5d892','#f59467'][i%3]);rect(x,50,16,8,'#fff0cc');}
        rect(419,26,57,52,'#3b7463');rect(427,35,40,8,'#193f39');ellipse(446,59,7,7,'#ffb366');
      }
    }else if(id==='reef'){
      rect(0,0,600,120,mouse?'#5da9ac':'#28546d');
      for(let i=0;i<3;i++)path('M-10 '+(69+i*16)+'Q50 '+(39+i*16)+' 120 '+(71+i*16)+'T251 '+(71+i*16)+'T381 '+(71+i*16)+'T510 '+(71+i*16)+'T638 '+(71+i*16),'#78c8c4',4);
      for(const [x,y,r] of [[52,27,7],[69,16,4],[229,34,8],[400,20,5],[424,35,8],[543,24,6]])ellipse(x,y,r,r,'#cadfd1');
      if(!mouse)for(const x of [43,519]){
        path('M'+x+' 117v-49m0 27l-14 -12v-12m14 9l13 -11v-12','#f59980',6);
      }
    }
    g.restore();
  }
  function model(parent,id,device,width,depth){
    if(!designs[id])return null;
    const group=new THREE.Group();group.name=device==='board'?'conceptKeyboard':'conceptMouse';parent.add(group);
    const materials=new Map();
    function mat(color){if(!materials.has(color))materials.set(color,K.flat(color));return materials.get(color);}
    function mesh(geo,color,x,y,z){const m=new THREE.Mesh(geo,mat(color));m.position.set(x,y,z);group.add(m);return m;}
    const box=(x,y,z,w,h,d,color)=>mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z);
    const disc=(x,y,z,rt,rb,h,color)=>mesh(new THREE.CylinderGeometry(rt,rb,h,32),color,x,y,z);
    function line(points,r,color){
      const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>K.V(x,y,z)));
      return mesh(new THREE.TubeGeometry(curve,10,r,6,false),color,0,0,0);
    }
    function panel(w,edge,base,trim){
      const profile=new THREE.Shape();
      profile.moveTo(-.025,.012);profile.lineTo(.217,.012);profile.lineTo(.217,.048);
      profile.lineTo(.055,.173);profile.lineTo(-.025,.173);profile.closePath();
      const shell=new THREE.ExtrudeGeometry(profile,{depth:w,bevelEnabled:false});
      shell.rotateY(-Math.PI/2);mesh(shell,base,w/2,0,edge);
      box(0,.025,edge+.199,w+.012,.024,.043,trim);
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
      print(canvas.getContext('2d'),canvas.width,canvas.height,id);
      const map=new THREE.CanvasTexture(canvas);
      // Three only releases the GPU copy. Retire the per-design artwork
      // immediately even if a render list still holds this frame.
      map.addEventListener('dispose',()=>{canvas.width=canvas.height=0;});
      const material=new THREE.MeshBasicMaterial({map});
      const face=new THREE.Mesh(new THREE.PlaneGeometry(w-.035,.193),material);
      face.position.set(0,.113,edge+.138);face.rotation.x=-Math.atan2(.162,.125);group.add(face);
    }
    const board=device==='board', edge=board?depth/2:0;
    if(board)panel(width+.025,edge,designs[id].case,({radio:'#bdad83',rover:'#6d8792',vinyl:'#dda28f',sleeper:'#c9aa69',soda:'#a1c994',reef:'#77aaac'})[id]||'#e5ac52');
    if(Editions.ids.includes(id)){
      const r=board?.108:.058,x=board?-width*.38:-.016,y=board?.181:.112,z=board?edge+.046:-.049;
      const bezel=disc(x,y,z,r,r,.019,'#ce9440');
      bezel.rotation.x=board?.34:.56;
      EditionArt.enamel(group,id,r,x,y+.013,z+.007).rotation.x=bezel.rotation.x-Math.PI/2;
      if(board)for(const s of [0,1,2])disc(width*.36+.077*s,.179,z,.026,.026,.023,[designs[id].accent,'#e5ac52',designs[id].modifier][s]);
    }
    if(id==='radio'){
      if(board){
        for(const x of [-width*.445,width*.445]){
          disc(x,.169,edge+.055,.071,.082,.041,'#57685c');
          disc(x,.196,edge+.055,.060,.064,.032,'#d7b576');
          box(x+.014,.215,edge+.055,.012,.009,.064,'#675444');
        }
      }else{
        disc(-.099,.072,-.044,.057,.062,.028,'#4b7166');
        disc(-.099,.095,-.044,.045,.048,.021,'#ddbd78');
        box(-.095,.107,-.043,.008,.006,.048,'#695c42');
      }
    }else if(id==='rover'){
      if(board){
        for(const side of [-1,1]){
          const x=side*(width/2+.012);
          line([[x,.055,-edge+.035],[x+side*.043,.122,-edge],[x+side*.05,.072,edge+.06],[x,.067,edge+.114]],.022,'#ffab50');
        }
      }else{
        for(const side of [-1,1]){
          const x=side*.13;
          line([[x*.65,.063,-.16],[x,.10,-.11],[x*1.14,.043,.04],[x*.70,.063,.16]],.018,'#f8a149');
          box(x,.044,-.02,.028,.037,.096,'#3f5265');
        }
      }
    }else if(id==='vinyl'){
      const x=board?-width*.34:-.057,z=board?edge+.048:-.068,r=board?.099:.069,y=board?.174:.097;
      const turntable=new THREE.Group();
      turntable.name='vinylRecord';turntable.position.set(x,y,z);group.add(turntable);
      group.turntable=turntable;
      const first=group.children.length;
      disc(x,y,z,r,r,.018,'#34323b');
      const ring=mesh(new THREE.TorusGeometry(r*.72,r*.022,5,36),'#ae9292',x,y+.012,z);ring.rotation.x=-Math.PI/2;
      disc(x,y+.016,z,r*.37,r*.37,.008,'#eaa2a1');
      disc(x,y+.024,z,r*.09,r*.09,.007,'#fff1d8');
      box(x-r*.58,y+.012,z,.045,.004,.014,'#e9c0a0');
      for(const part of group.children.slice(first)){
        part.position.sub(turntable.position);turntable.add(part);
      }
      line([[x+r*1.15,y+.018,z-r*.61],[x+r*.95,y+.032,z-r*.07],[x+r*.44,y+.035,z+r*.18]],r*.066,'#f8d69c');
    }else if(id==='sleeper'){
      if(board){
        for(const x of [-width*.405,width*.405]){
          box(x,.174,edge+.054,.18,.022,.072,'#cdaa69');
          box(x,.190,edge+.054,.143,.015,.045,'#446173');
        }
        box(0,.171,edge+.061,width*.33,.023,.063,'#bf965e');
      }else{
        for(const side of [-1,1]){
          line([[side*.11,.048,-.12],[side*.125,.065,.00],[side*.075,.045,.145]],.009,'#edcb86');
          const lamp=disc(side*.063,.044,.134,.024,.028,.012,'#ffdfa0');lamp.rotation.x=1.15;
        }
      }
    }else if(id==='soda'){
      const x=board?-width*.34:-.066,z=board?edge+.055:-.075,y=board?.176:.084,r=board?.088:.062;
      mesh(new THREE.CylinderGeometry(r,r*1.12,.026,12),'#e77941',x,y,z);
      disc(x,y+.016,z,r*.92,r*.92,.011,'#ffdb7c');disc(x,y+.024,z,r*.70,r*.70,.007,'#e9a34a');
      for(let i=0;i<6;i++){
        const angle=i*Math.PI/3,spoke=box(x+Math.sin(angle)*r*.38,y+.03,z+Math.cos(angle)*r*.38,r*.07,.008,r*.53,'#fff2b8');spoke.rotation.y=angle;
      }
      if(board)for(let i=0;i<3;i++)disc(width*.34+i*.074,.177,edge+.048,.024,.026,.018,['#f3d376','#eff2c3','#f29363'][i]);
    }else if(id==='reef'){
      for(const x of board?[-width*.28,0,width*.28]:[-.07]){
        const z=board?edge+.13:-.07,y=board?.137:.094,r=board?.079:.053;
        const window=new THREE.Group();group.add(window);window.position.set(x,y,z);window.rotation.x=board?.62:.18;
        const brass=disc(0,0,0,r,r*1.05,.019,'#eac38a'),glass=disc(0,.013,0,r*.74,r*.74,.012,'#56b8bb');
        const glint=box(-r*.16,.023,0,r*.13,.004,r*.76,'#d9f7e6');glint.rotation.y=.65;
        window.add(brass,glass,glint);
      }
      if(!board){box(.106,.05,-.084,.06,.014,.080,'#ef9a7e').rotation.y=-.45;}
    }
    return group;
  }
  // Desk props and wearable ornaments own their meshes. A pair of
  // earpieces or a strand of petals can share a material within one prop.
  function release(group){
    const owned=new Set();
    group.traverse(o=>{
      if(!o.isMesh)return;
      owned.add(o.geometry);
      for(const m of [].concat(o.material)){
        owned.add(m);
        if(m.map)owned.add(m.map);
      }
    });
    for(const resource of owned)resource.dispose();
  }
  function dispose(group){
    if(!group)return;
    group.parent?.remove(group);
    release(group);
  }
  return {designs,print,model,dispose,release};
})();
