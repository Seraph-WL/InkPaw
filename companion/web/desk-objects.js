// Desk-scale drinkware and mechanical toys. Each rigid part is one draw call.
'use strict';
const DeskObjects=(()=>{
  const cups={...Editions.cups,classic:'银杏茶盏',radio:'海盐餐车杯',rover:'登月保温壶',vinyl:'黑胶浓缩杯',sleeper:'夜车搪瓷缸',soda:'蜜柚冰汽水',reef:'珍珠贝壳杯'};
  const ornaments={none:'不摆放',signal:'站台信号灯',pinwheel:'纸风车',jelly:'水母观测瓶'};
  function batch(parent,name,draw,fade=false){
    const positions=[],colors=[],v=new THREE.Vector3(),n=new THREE.Vector3(),matrix=new THREE.Matrix4(),normal=new THREE.Matrix3();
    const pose=new THREE.Object3D();
    function add(geometry,color,x,y,z,scale=[1,1,1],rotation=[0,0,0]){
      pose.position.set(x,y,z);pose.scale.fromArray(scale);pose.rotation.set(...rotation);pose.updateMatrix();
      matrix.copy(pose.matrix);normal.getNormalMatrix(matrix);
      const p=geometry.attributes.position,normals=geometry.attributes.normal,idx=geometry.index,tint=new THREE.Color(color);
      for(let i=0;i<(idx?idx.count:p.count);i++){
        const k=idx?idx.getX(i):i;
        v.fromBufferAttribute(p,k).applyMatrix4(matrix);positions.push(v.x,v.y,v.z);
        n.fromBufferAttribute(normals,k).applyNormalMatrix(normal);
        const light=.87+.13*(.81*n.y-.39*n.x+.43*n.z);
        colors.push(tint.r*light,tint.g*light,tint.b*light);
      }
      geometry.dispose();
    }
    const sides=24;
    const disk=(c,x,y,z,top,bottom,h,count=sides,rot=[0,0,0],open=false)=>add(new THREE.CylinderGeometry(top,bottom,h,count,1,open),c,x,y,z,[1,1,1],rot);
    const oval=(c,x,y,z,rx,ry,rz,roll=0)=>add(new THREE.SphereGeometry(1,18,12),c,x,y,z,[rx,ry,rz],[0,0,roll]);
    const box=(c,x,y,z,w,h,d,roll=0)=>add(new THREE.BoxGeometry(w,h,d),c,x,y,z,[1,1,1],[0,0,roll]);
    function curve(c,pts,r){const path=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));
      add(new THREE.TubeGeometry(path,Math.max(8,pts.length*3),r,6,false),c,0,0,0);}
    const rim=(c,x,y,z,r,t)=>add(new THREE.TorusGeometry(r,t,8,32),c,x,y,z,[1,1,1],[Math.PI/2,0,0]);
    function face(c,points,z,roll=0){
      const path=new THREE.Shape();points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
      add(new THREE.ExtrudeGeometry(path,{depth:.006,bevelEnabled:false}),c,0,0,z,[1,1,1],[0,0,roll]);
    }
    // Keep the glaze range separate from the drink, handle and printed details.
    let glaze;
    function shell(color,...args){
      const start=colors.length;
      disk('#ffffff',...args);
      glaze={color,start,light:colors.slice(start)};
    }
    draw({disk,oval,box,curve,rim,face,shell,add});
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:fade,side:THREE.DoubleSide}));
    if(glaze){
      const attr=geo.attributes.color,tint=new THREE.Color();
      mesh.setGlaze=(color=glaze.color)=>{
        tint.set(color);
        for(let i=0;i<glaze.light.length;i+=3){
          const light=glaze.light[i];
          attr.setXYZ((glaze.start+i)/3,tint.r*light,tint.g*light,tint.b*light);
        }
        attr.needsUpdate=true;
      };
      mesh.setGlaze();
    }
    mesh.name=name;parent.add(mesh);return mesh;
  }
  // The standing type and the welcome gift share the same physical slug.
  // The face is its own square texture so traditional glyphs don't get
  // mirrored with the sloped wooden bed.
  function typeBlock(ch,language){
    const glyph=PetRewards.glyphs.find(g=>g.ch===ch);
    const face=/^zh-(tw|hk|hant)/i.test(language)?glyph.tw:ch;
    const g=new THREE.Group(),red=glyph.rare;
    g.name='type-'+ch;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=red?'#831e1c':'#563621';
    ctx.fillRect(0,0,256,256);
    ctx.fillStyle=red?'#c93228':'#fff1cb';
    ctx.fillRect(8,8,240,240);
    ctx.lineWidth=red?6:4;
    ctx.strokeStyle=red?'#ffd688':'#dfb579';
    ctx.strokeRect(17,17,222,222);
    ctx.font='900 190px "Source Han Serif SC","Songti SC","Noto Serif CJK SC","Hiragino Mincho ProN","STSong","SimSun",serif';
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    const metrics=ctx.measureText(face),baseline=128+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    ctx.fillStyle=ctx.strokeStyle=red?'#fff8da':'#211c21';
    ctx.lineWidth=3.8;ctx.lineJoin='round';
    ctx.strokeText(face,128,baseline);ctx.fillText(face,128,baseline);
    const map=new THREE.CanvasTexture(canvas);
    map.name=face;map.anisotropy=4;
    map.addEventListener('dispose',()=>{canvas.width=canvas.height=0;});
    const tile=new THREE.Mesh(new THREE.PlaneGeometry(.207,.207),new THREE.MeshBasicMaterial({map}));
    tile.name='type-face';tile.position.z=.055;g.add(tile);
    batch(g,'type-slug',({box})=>{
      box('#302125',0,0,-.005,.215,.215,.112);
      box(red?'#ad3427':'#cd9357',0,0,.004,.211,.211,.099);
      box(red?'#fd8462':'#f7d695',0,.104,.019,.199,.006,.045);
    });
    return g;
  }
  function typeCase(chars,language){
    const base=new THREE.Group(),rack=new THREE.Group(),keys=new THREE.Group();
    const width=.221*chars.length+.088,ink='#2b2023',wood='#674034',brass='#ebbb64';
    base.userData.length=chars.length;
    base.name='desk-type-case';rack.name='walnut-galley';keys.name='movable-type';
    base.add(rack);rack.add(keys);
    rack.position.set(-.097,.169,-.016);
    rack.rotation.x=-25*Math.PI/180;
    const cx=width*.5+.005;
    batch(base,'walnut-foot',({box,disk,oval,rim})=>{
      box(ink,0,.038,0,width+.203,.073,.252);
      box(wood,0,.044,.01,width+.183,.05,.238);
      box('#b9794c',0,.052,.131,width+.153,.009,.006);
      box(ink,-.097,.132,-.079,width-.013,.22,.089);
      box(wood,-.097,.137,-.080,width-.029,.205,.089);
      // Lipped cinnabar paste tin, with a domed, gold-inlaid paw-print lid.
      disk(ink,cx,.112,0,.099,.084,.071);
      disk('#b7372a',cx,.113,0,.101,.094,.048);
      disk(brass,cx,.14,0,.094,.092,.009);
      disk(ink,cx,.156,0,.098,.098,.025);
      disk('#db4733',cx,.166,0,.092,.094,.023);
      oval('#ec5941',cx,.175,0,.09,.022,.09);
      rim('#ffda88',cx,.191,0,.066,.004);
      oval('#ffe0a1',cx,.198,.018,.031,.004,.021);
      for(const s of [-1,1]){
        oval('#ffe0a1',cx+s*.037,.195,-.009,.009,.004,.014);
        oval('#ffe0a1',cx+s*.014,.196,-.032,.01,.004,.015);
      }
    });
    batch(rack,'walnut-bed',({box})=>{
      box(ink,0,0,-.019,width,.295,.123);
      box(wood,0,0,-.017,width-.014,.278,.118);
      box('#35211f',0,0,.046,width-.049,.23,.01);
      box(ink,0,-.128,.073,width,.041,.071);
      box('#8a4c32',0,-.126,.078,width-.015,.025,.068);
    });
    const trim=batch(rack,'brass-corners',({box,oval})=>{
      box('#ffd58a',0,.128,.049,width-.041,.012,.009);
      box('#cc8847',0,-.121,.115,width-.044,.009,.006);
      for(const side of [-1,1]){
        const x=side*(width/2-.019);
        box(brass,x,0,.058,.023,.262,.02);
        box(brass,x,-.126,.095,.034,.04,.046);
        for(const y of [-.087,.100])oval('#744329',x,y,.069,.006,.006,.002);
      }
    });
    chars.forEach((ch,i)=>{
      const key=typeBlock(ch,language);
      key.position.x=(i-(chars.length-1)*.5)*.221;
      keys.add(key);
    });
    const dust=new THREE.Group();
    for(let i=0;i<6;i++){
      const dot=new THREE.Mesh(new THREE.SphereGeometry(1,7,5),new THREE.MeshBasicMaterial({
        color:i%3===1?'#352635':'#c44532',transparent:true,depthWrite:false}));
      dot.userData.effect=true;dot.scale.setScalar(.001);dust.add(dot);
    }
    // A single bent wisp grows behind the flying specks, never crossing
    // the face of a slug or participating in pointer hits.
    const path=new THREE.CatmullRomCurve3([[0,0,0],[.033,.071,-.03],[-.011,.138,.008],[.057,.202,-.021]].map(p=>new THREE.Vector3(...p)));
    const wisp=new THREE.Mesh(new THREE.TubeGeometry(path,16,.011,5,false),new THREE.MeshBasicMaterial({
      color:chars.some(ch=>PetRewards.glyphs.some(g=>g.ch===ch && g.rare))?'#ce5539':'#463340',
      transparent:true,depthWrite:false,opacity:0}));
    wisp.userData.effect=true;
    wisp.visible=dust.visible=false;base.add(dust,wisp);
    const home=.088;
    keys.position.z=home;
    let pressAge=1,flashAge=1;
    base.userData.press=()=>{pressAge=0;};
    base.userData.flash=()=>{flashAge=0;};
    base.userData.advance=dt=>{
      if(pressAge<.54){
        const t=pressAge=Math.min(.54,pressAge+dt),u=Math.min(1,t/.18);
        const travel=u>=1?0:u<.36?K.smooth(0,.36,u):1-K.smooth(.36,.70,u)-.22*Math.sin(Math.PI*K.smooth(.59,1,u));
        keys.position.z=home-.044*travel;
        keys.position.y=travel?-.040*travel:0;
        wisp.visible=dust.visible=t>.045 && t<.54;
        const curl=K.smooth(.045,.54,t);
        wisp.position.set(-.139+.048*curl,.34+.088*curl,-.027);
        wisp.scale.set(.6+.38*curl,.27+curl,.73);
        wisp.material.opacity=.40*Math.sin(Math.PI*curl);
        dust.children.forEach((dot,i)=>{
          const a=K.smooth(.042+.014*i,.43+.022*i,t);
          dot.position.set(-.097+.032*(i-2.5)+.061*Math.sin(4.7*a+.71*i)*a,.366+a*(.13+.029*(i%4)),.03+.037*Math.cos(i));
          dot.material.opacity=.70*(1-a);
          dot.scale.setScalar(.004+.011*Math.sin(Math.PI*a));
        });
      }
      if(flashAge<.5){
        flashAge=Math.min(.5,flashAge+dt);
        const glow=Math.sin(2*Math.PI*flashAge);
        trim.material.color.setRGB(1+glow,1+.77*glow,1+.52*glow);
      }
    };
    return base;
  }
  function envelope(){
    const letter=new THREE.Group(),paper=new THREE.Group();
    letter.name='weekly-letter';letter.add(paper);
    // A standing folded card with a separate stamped wax puddle. The flap
    // and the fold at the bottom catch the light at different depths.
    const cover=batch(paper,'laid-paper',({box,face,curve})=>{
      box('#472e2c',0,0,0,.387,.25,.041);
      box('#ecc88e',0,0,.005,.372,.234,.038);
      box('#ffedc6',0,0,.024,.363,.23,.006);
      face('#cc955f',[[-.18,-.113],[0,.025],[.18,-.113]],.028);
      face('#ffe0a5',[[-.175,-.113],[0,.014],[.175,-.113]],.035);
      face('#684134',[[-.185,.114],[0,-.047],[.185,.114]],.041);
      face('#fff3d1',[[-.18,.115],[0,-.034],[.18,.115]],.048);
      curve('#ca5a41',[[-.151,.092,.059],[-.143,.087,.059],[-.134,.08,.059]],.004);
      curve('#ca5a41',[[.151,.092,.059],[.143,.087,.059],[.134,.08,.059]],.004);
    });
    const seal=batch(paper,'paw-seal',({oval,add})=>{
      oval('#77242a',0,-.013,.063,.068,.066,.018);
      for(let i=0;i<9;i++){
        const a=i*2*Math.PI/9;
        oval('#ba3325',.046*Math.sin(a),-.011+.047*Math.cos(a),.068,.019,.019,.015);
      }
      oval('#dc402e',0,-.011,.077,.057,.057,.011);
      add(new THREE.TorusGeometry(.051,.005,5,26),'#f96c41',0,-.011,.083);
      oval('#fff1be',0,-.024,.092,.024,.017,.005);
      for(const s of [-1,1]){
        oval('#fff1be',s*.029,-.005,.092,.0085,.011,.005,-s*.39);
        oval('#fff1be',s*.011,.012,.092,.008,.011,.005,-s*.19);
      }
    });
    paper.position.y=.131;paper.rotation.set(-.48,.02,-.09);
    let age=0,closing=false;
    letter.userData.open=()=>{if(!closing){age=0;closing=true;}};
    letter.userData.advance=dt=>{
      age+=dt;
      if(!closing && age>.7)return;
      const u=closing?K.smooth(0,.36,age):1-K.smooth(.04,.52,age);
      for(const piece of [cover,seal]){
        piece.material.transparent=u>0;
        piece.material.opacity=1-u;
      }
      paper.rotation.z=-.09+.17*u;
      paper.position.y=.131+.173*u-.018*Math.sin(Math.PI*K.smooth(.36,.70,age))*(closing?0:1);
      return closing && age>=.36;
    };
    return letter;
  }
  function drink(id){
    if(!Object.hasOwn(cups,id)||id==='classic')return null;
    const group=new THREE.Group();group.name='drink-'+id;
    const d=Editions.designs[id],cold=id==='lagoon'||id==='fizz';
    const hot=d?!cold:['radio','vinyl','sleeper','reef'].includes(id);
    const heights={radio:.246,rover:.31,vinyl:.197,sleeper:.24,soda:.31,reef:.226};
    const top=d?(cold?.301:id==='moon'?.201:.25):heights[id],r=id==='vinyl'?.114:id==='soda'?.127:.147;
    const coaster=d||id==='radio'||id==='vinyl';
    const liquid=new THREE.Group();
    liquid.name='Water';liquid.position.y=top;
    batch(group,'cupBody',({shell,disk,oval,box,curve,rim,add})=>{
      const handle=(color,x,y,size)=>curve(color,[[x,y+size*.60,0],[x-size*.73,y+size*.70,0],[x-size,y+size*.12,0],[x-size*.82,y-size*.54,0],[x,y-size*.63,0]],.017);
      // Leave the vessel open. The drink has its own plane so the rim
      // can tilt while the foam stays on a horizontal surface.
      function surface(color,lip,coffee,foam){
        shell(color,0,top*.51,0,r,r*.77,top*.96,24,[0,0,0],true);
        disk(color,0,top*.031,0,r*.77,r*.77,.003);
        rim(lip,0,top,0,r*.955,.008);
        batch(liquid,'drinkSurface',({disk,rim,box,oval})=>{
          disk(coffee,0,-.005,0,r*.97,r*.97,.007);
          if(foam)rim(foam,-.015,.001,.008,r*.55,.005);
          if(cold)for(const s of [-1,1])box(d.foam,s*.042,0,.046*s,.059,.042,.063,.47);
          if(id==='postal')for(let j=-1;j<=1;j++)oval('#fff5de',j*.057,.007,j*.026,.033,.02,.033);
          if(id==='roast')for(const s of [-1,1])oval(d.foam,s*.026,0,.002,.036,.006,.047);
          if(id==='moon')for(let i=0;i<5;i++)oval(d.accent,.027*Math.sin(i*1.257),0,.027*Math.cos(i*1.257),.014,.006,.014);
        },true);
      }
      if(d){
        const brass='#e7b15e';
        surface(d.cup,brass,d.drink,cold?null:d.foam);
        rim(d.case,0,.047,0,.124,.008);
        if(cold){
          curve(d.case,[[.07,.19,0],[.07,.362,0],[.12,.407,0],[.159,.418,0]],.012);
        }else if(id==='moon'){
          rim(brass,0,top-.039,0,.142,.005);
        }else{
          handle(d.case,-.132,.141,.093);
        }
      }else if(id==='radio'||id==='vinyl'||id==='sleeper'){
        if(id==='radio'){
          surface('#b1cdb2','#f7e6bb','#90563c','#e6bb81');
          rim('#45786c',0,top-.046,0,r*.965,.009);handle('#538e7f',-r*.9,.132,.086);
          for(let i=-1;i<=1;i++)box('#ffe9b6',i*.026,.115,.131,.011,.047-Math.abs(i)*.018,.013);
        }else if(id==='vinyl'){
          surface('#c65a6c','#f9cdaf','#583d39','#daac80');handle('#db7e89',-r*.9,.107,.072);
          for(const side of [-1,1])oval('#9d334c',side*.021,.099,.104,.021,.022,.011);
          curve('#f9c283',[[-.018,.121,.109],[.002,.147,.106],[.023,.122,.108]],.004);
        }else{
          surface('#f0e0b3','#234456','#77523b',null);handle('#294758',-r*.93,.138,.087);
          rim('#354c57',0,.029,0,r*.79,.008);
          oval('#243f50',0,.135,.132,.069,.046,.012);box('#e5b05a',0,.134,.148,.083,.009,.005);
          oval('#e5b05a',0,.151,.147,.012,.012,.005);
        }
      }else if(id==='rover'){
        disk('#4b6171',0,.027,0,.115,.097,.044,12);shell('#b4c5c7',0,.146,0,.124,.114,.205,12);
        for(const y of [.083,.195])disk('#f9a451',0,y,0,.126,.126,.023,12);
        disk('#405464',0,.265,0,.118,.128,.046,12);
        // The drinking slot is cut through the raised lid, facing the character.
        disk('#e39b53',0,.300,0,.085,.099,.024,12,[0,0,0],true);
        const lid=new THREE.Shape(),slot=new THREE.Path();
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,x=.085*Math.sin(a),y=.085*Math.cos(a);
          if(i)lid.lineTo(x,y);else lid.moveTo(x,y);
        }
        lid.closePath();
        slot.absellipse(0,.056,.033,.016,0,Math.PI*2);
        lid.holes.push(slot);
        add(new THREE.ExtrudeGeometry(lid,{depth:.004,bevelEnabled:false,curveSegments:8}),
          '#f5af5f',0,.310,0,[1,1,1],[-Math.PI/2,0,0]);
        const seal=new THREE.Shape();
        seal.absellipse(0,.056,.040,.023,0,Math.PI*2);
        seal.holes.push(slot);
        add(new THREE.ShapeGeometry(seal,8),'#304555',0,.3146,0,[1,1,1],[-Math.PI/2,0,0]);
        handle('#405464',-.111,.17,.073);box('#405464',0,.14,.119,.100,.046,.009);box('#a3e9d1',0,.14,.125,.052,.011,.006);
      }else if(id==='soda'){
        disk('#e5f2cf',0,.019,0,.099,.088,.026,16);shell('#f0b343',0,.159,0,r,.094,.27,16);
        rim('#fff3b5',0,top-.012,0,r,.009);disk('#ffdc80',0,top-.017,0,r*.96,r*.96,.012,24);
        for(const [x,y,z] of [[-.041,.088,.094],[.031,.122,.101],[.079,.19,.087],[-.061,.216,.103]])
          oval('#fff2b5',x,y,z,.010,.014,.006);
        for(const [x,z] of [[-.053,.047],[.038,.009]])box('#e9f2cd',x,top+.003,z,.054,.037,.047,.23);
        curve('#4c9483',[[-.024,.23,-.045],[-.03,.36,-.05],[-.057,.399,-.048],[-.099,.407,-.044]],.009);
        const front=[Math.PI/2,0,0];disk('#e77a36',.081,.335,.019,.069,.069,.019,24,front);
        disk('#ffe6a0',.081,.335,.031,.060,.060,.007,24,front);
        for(let i=0;i<7;i++){const a=i*Math.PI*2/7;
          curve('#eba342',[[.081+Math.sin(a)*.012,.335+Math.cos(a)*.012,.036],[.081+Math.sin(a)*.050,.335+Math.cos(a)*.050,.036]],.003);}
      }else{
        disk('#b08372',0,.020,0,.100,.079,.029);
        surface('#e3aa9e','#fae7cb','#886453','#d7ae85');handle('#c98e88',-r*.88,.119,.079);
        for(let i=-3;i<=3;i++){const a=i*.32;
          curve('#f9dbc2',[[Math.sin(a)*.062,.052,Math.cos(a)*.105],[Math.sin(a)*.13,.14,Math.cos(a)*.132],[Math.sin(a)*.149,top+.005-Math.abs(i)*.003,Math.cos(a)*.147]],.009);}
        oval('#fff2d9',0,.073,.132,.021,.020,.013);
      }
    },true);
    if(liquid.children.length)group.add(liquid);
    const saucer=coaster&&batch(group,'Coaster',({disk,rim})=>{
      if(d){
        disk(d.case,0,.013,0,.172,.153,.023);rim('#e7b15e',0,.022,0,.153,.006);
      }else if(id==='radio')disk('#6d9e8d',0,.014,0,.177,.152,.024);
      else{
        disk('#403b49',0,.014,0,.186,.17,.025);
        rim('#81717c',0,.028,0,.158,.004);rim('#b38385',0,.028,0,.135,.003);
      }
    },true);
    if(d)EditionArt.enamel(group,id,Math.min(.078,top*.36),0,top*.546,.136).rotation.x=-.18;
    const materials=new Set();
    group.traverse(m=>{if(m.material){m.material.transparent=true;materials.add(m.material);}});
    // The two bent straws point in opposite directions on the desk.
    const straw=cold?[.159,.418,0]:id==='soda'?[-.099,.407,-.044]:null;
    return {group,top,radius:r,hot,materials,liquid:liquid.children.length?liquid:null,saucer,straw};
  }
  function ornament(id){
    if(!Object.hasOwn(ornaments,id)||id==='none')return null;
    const group=new THREE.Group();group.name='ornament-'+id;
    if(id==='signal'){
      batch(group,'mast',({disk,box,oval})=>{
        disk('#273e49',0,.016,0,.092,.104,.027);disk('#daba77',0,.038,0,.074,.082,.018);disk('#405966',0,.133,0,.021,.025,.18);
        box('#d9b877',0,.285,0,.141,.199,.073);box('#253e4b',0,.285,.011,.128,.186,.074);
        for(const y of [.243,.324]){oval('#102d35',0,y,.054,.039,.039,.018);box('#263b44',0,y+.044,.061,.086,.012,.057);}
      });
      const bulbs=batch(group,'signalLights',({oval})=>{
        oval('#8be0ab',0,.243,.069,.026,.026,.012);oval('#8c6656',0,.324,.069,.026,.026,.012);});
      const go=batch(group,'amberLamp',({oval})=>{
        oval('#446c67',0,.243,.083,.026,.026,.006);oval('#ffd170',0,.324,.083,.028,.028,.009);});
      go.visible=false;
      return {group,rest(){go.visible=false;bulbs.visible=true;},react(){go.visible=true;bulbs.visible=false;}};
    }
    if(id==='pinwheel'){
      batch(group,'stand',({disk,curve})=>{
        disk('#548777',0,.021,0,.088,.101,.040);disk('#e9bf79',0,.046,0,.062,.075,.018);
        curve('#ad7951',[[0,.045,0],[.013,.168,0],[0,.30,0]],.013);});
      const rotor=batch(group,'paperRotor',({face,oval})=>{
        for(let i=0;i<4;i++){
          const a=i*Math.PI/2;
          face(['#ff9c63','#f7d064','#74bba0','#f1a5a0'][i],[[0,0],[-.038,.042],[-.021,.125],[.073,.112]],.017,a);
          face(['#c77956','#e0aa43','#549988','#d88788'][i],[[0,0],[-.038,.042],[-.021,.125]],.024,a);
        }
        oval('#fff0b6',0,0,.040,.021,.021,.014);
      });rotor.position.y=.292;
      return {group,turn(delta){rotor.rotation.z+=delta;}};
    }
    batch(group,'bellJar',({disk,curve,oval})=>{
      disk('#254f61',0,.028,0,.123,.133,.051);disk('#e3b98b',0,.057,0,.118,.125,.015);
      for(const side of [-1,1])curve('#a7d8d1',[[side*.105,.062,0],[side*.107,.192,0],[side*.086,.292,0],[side*.046,.326,0],[0,.337,0]],.008);
      oval('#deba87',0,.344,0,.031,.014,.019);
      for(const [x,y] of [[-.075,.14],[.077,.225],[.067,.251]])oval('#9dddcf',x,y,.002,.008,.009,.007);
    });
    const swimmer=batch(group,'jellyfish',({oval,curve})=>{
      oval('#f39999',0,.026,0,.064,.049,.053);oval('#ffd3b8',0,.006,0,.061,.016,.054);
      for(const i of [-1,0,1])curve(i===0?'#f9d4aa':'#e9a0a3',[[i*.03,.001,0],[i*.035-.008,-.024,0],[i*.029+.007,-.053,.002],[i*.031,-.067,0]],.005);
    });swimmer.position.y=.176;
    return {group,float(amount){swimmer.position.y=.176+amount*.046;swimmer.rotation.z=amount*.10;}};
  }
  // Measurements in Mark.Eyes bind space. Half lens spacing, eye line,
  // front clearance at the eye and down the muzzle, then temple width.
  // The long nose and the fringe need different paths past the eyes.
  const spectacles={
    inkpaw:[.198,-.026,.078,.181,.462], black:[.191,0,.079,.127,.448],
    tuxedo:[.164,0,.064,.131,.370], orange:[.194,-.006,.092,.159,.485],
    grey:[.196,-.005,.108,.157,.510], white:[.179,-.006,.065,.126,.432],
    calico:[.180,-.006,.066,.134,.469], siamese:[.167,0,.061,.123,.354],
    ragdoll:[.184,-.010,.084,.162,.534], devon:[.184,.003,.071,.115,.411],
    silver:[.191,-.002,.091,.163,.487], lihua:[.187,.002,.072,.151,.473],
    linuBrown:[.182,-.006,.073,.136,.485], linuGold:[.172,-.008,.074,.141,.490],
    golden:[.193,-.009,.109,.152,.517], shaded:[.189,-.010,.099,.154,.498],
    maine:[.170,-.006,.113,.198,.458], spaniel:[.236,-.019,.082,.334,.543],
    deepseekChan:[.177,-.007,.095,.108,.523]
  };
  function readingGlasses(id){
    const [d,y,z,forward,temple]=spectacles[id]||spectacles.inkpaw;
    const dog=id==='spaniel',blue=id==='deepseekChan',radius=d-(dog?.057:blue?.047:.039);
    const group=new THREE.Group(),arms=[],hinge=d+radius+.016;
    group.name='readingGlasses';
    const gold='#efb953',bronze='#88502c',light='#ffe5a2';
    // The dark returned edge and polished wire are separate profiles.
    // Keep the iris legible through a single, lightly tinted optical face.
    const frame=batch(group,'Brass frames',({add,curve,oval,box})=>{
      for(const s of [-1,1]){
        add(new THREE.TorusGeometry(radius,.013,8,52),bronze,s*d,0,0);
        add(new THREE.TorusGeometry(radius,.0084,8,52),gold,s*d,.002,.007);
        const gleam=Array.from({length:9},(_,i)=>{
          const a=1.61+.125*i;
          return [s*d+radius*Math.cos(a),.004+radius*Math.sin(a),.014];
        });
        curve(light,gleam,.0039);
        box(bronze,s*hinge,.024,0,.054,.028,.028);
        box(gold,s*hinge,.028,.008,.048,.022,.018);
        oval(light,s*(hinge+.005),.029,.019,.007,.007,.004);
      }
      const a=d-radius;
      const bridge=[[-a-.006,.015,0],[-.55*a,.038,.008],[0,.044,.011],[.55*a,.038,.008],[a+.006,.015,0]];
      curve(bronze,bridge,.011);
      curve(gold,bridge.map(([x,y,z])=>[x,y+.004,z+.005]),.008);
    },true);
    const pads=batch(group,'Nose pads',({curve,oval})=>{
      for(const s of [-1,1]){
        const x=s*(d-radius-.006);
        curve(bronze,[[x,-.012,0],[x-s*.006,-.012,-.024],[x,-.016,-.055]],.005);
        oval('#e7b874',x,-.016,-.054,.008,.016,.006,-s*.26);
      }
    },true);
    const lenses=batch(group,'Tea lenses',({add})=>{
      for(const s of [-1,1])add(new THREE.CircleGeometry(radius-.007,52),'#c58d52',s*d,0,0);
    },true);
    lenses.material.depthWrite=false;
    lenses.renderOrder=2;
    const glints=batch(group,'Lens highlights',({oval})=>{
      for(const s of [-1,1]){
        oval('#ffffff',s*d-.52*radius,.47*radius,.006,.010,.044,.002,-.66);
        oval('#ffffff',s*d-.32*radius,.43*radius,.006,.005,.021,.002,-.66);
      }
    },true);
    glints.material.depthWrite=false;
    glints.renderOrder=3;
    for(const s of [-1,1]){
      // Shear each open arm between the moving hinge and a fixed temple.
      // A dropped rim should never drag the ear end down into the cheek.
      const arm=batch(group,'Temple '+(s<0?'R':'L'),({curve})=>{
        const arc=[[0,0,0],[s*.032,.004,-.074],[s*.046,.012,-.16],[s*.018,.011,-.264],[0,0,-.32]];
        curve(bronze,arc,.010);
        curve(gold,arc.map(([x,y,z])=>[x+s*.004,y+.004,z]),.0063);
      },true);
      arm.matrixAutoUpdate=false;
      arms.push(arm);
    }
    const shine=batch(group,'Polish',({box})=>{
      box('#fffefa',0,0,0,.028,2*radius,.001);
      box('#fffefa',.026,0,0,.009,1.96*radius,.001);
    },true);
    shine.rotation.z=-.58;
    shine.material.depthWrite=false;
    shine.renderOrder=4;
    const tip=new THREE.Vector3(),inverse=new THREE.Quaternion(),local=new THREE.Matrix4();
    group.userData.pose=(wear,drop,tilt,flash,phones)=>{
      const slide=1-K.smooth(0,.74,wear),bounce=Math.sin(Math.PI*K.smooth(.64,1,wear));
      const alpha=K.smooth(0,.57,wear);
      const descend=dog?drop*drop:drop;
      const reach=dog?1-(1-drop)**4:1-(1-drop)**2;
      group.position.set(id==='inkpaw'?.013:0,y+.19*slide-.013*bounce-(blue?.80:.91)*radius*descend,
        z+(forward-z)*reach+.14*slide+.011*bounce+.028*tilt);
      group.rotation.set(blue?.10+.19*descend:-.126-.16*descend,0,-8*Math.PI/180*tilt,'ZXY');
      inverse.copy(group.quaternion).invert();
      if(phones){
        phones.updateWorldMatrix(true,true);
        group.parent.updateWorldMatrix(true,false);
      }
      for(const [i,arm] of arms.entries()){
        const s=i?1:-1,x=s*hinge;
        tip.set(s*temple,.032,dog?-.24:blue?-.158:-.285);
        if(phones){
          // Fold the tip in against the leading edge of its own cushion.
          // Work in cup space to retain the Devon and spaniel ear tilt.
          const pad=phones.userData.cup(i);
          local.copy(pad.matrixWorld).invert().multiply(group.parent.matrixWorld);
          tip.applyMatrix4(local);
          const reach=1-(tip.y/.206)**2-(tip.z/.110)**2;
          if(reach>0)tip.x=-s*Math.max(-s*tip.x,.204*Math.sqrt(reach));
          tip.applyMatrix4(local.invert());
        }
        tip.sub(group.position).applyQuaternion(inverse);
        arm.matrix.set(1,0,(x-tip.x)/.32,x, 0,1,(.024-tip.y)/.32,.024,
          0,0,-tip.z/.32,0, 0,0,0,1);
        arm.matrixWorldNeedsUpdate=true;
        arm.material.opacity=alpha;
      }
      frame.material.opacity=alpha;
      // The pads sit farther behind the wire on a flat bridge and draw
      // in as the round muzzle rises to meet them.
      const rest=blue?.088:dog?.070:.64*z;
      const low=blue?.111:dog?.071:.023;
      const depth=K.mix(rest,low,blue?descend:reach)+.017*tilt*(1-reach);
      pads.scale.z=depth*(.4+.6*K.smooth(.4,.78,wear))/.060;
      pads.material.opacity=alpha;
      lenses.material.opacity=.153*alpha;
      glints.material.opacity=.91*alpha;
      shine.visible=flash>0 && flash<1;
      if(shine.visible){
        const x=2*(flash*2%1)-1;
        shine.position.set((flash<.5?-d:d)+.772*radius*x,-.51*radius*x,.009);
        shine.scale.y=.90*Math.sqrt(1-x*x);
        shine.material.opacity=.68*shine.scale.y*alpha;
      }
    };
    return group;
  }
  function questionFlag(){
    const flag=new THREE.Group(),ink='#20283d',gold='#f4bb42';
    flag.name='agentFlag';
    batch(flag,'Pole',({curve,oval})=>{
      curve(ink,[[0,-.075,0],[0,.18,0],[0,.455,0]],.016);
      curve('#ffe5a2',[[0,-.071,.008],[0,.18,.008],[0,.455,.008]],.010);
      oval(ink,0,.466,0,.032,.032,.032);
      oval(gold,0,.469,.009,.024,.024,.024);
    });
    flag.userData.handle=batch(flag,'Flag handle',({curve,oval})=>{
      curve(ink,[[0,-.068,0],[0,-.103,0],[0,-.13,0]],.016);
      curve('#ffe5a2',[[0,-.068,.008],[0,-.103,.008],[0,-.13,.008]],.010);
      oval(ink,0,-.136,0,.022,.013,.022);
      oval(gold,0,-.135,.004,.018,.008,.019);
    });
    batch(flag,'Question pennant',({face,curve,oval})=>{
      const edge=[[-.004,.449],[-.386,.422],[-.343,.299],[-.386,.176],[-.004,.201]];
      face(ink,edge,0);
      const print=[[-.018,.435],[-.364,.411],[-.326,.3],[-.362,.191],[-.018,.215]];
      face(gold,print,.007);
      face(gold,print,-.007);
      const mark=[[-.228,.345,.017],[-.218,.369,.017],[-.18,.381,.017],[-.147,.36,.017],
        [-.151,.33,.017],[-.181,.309,.017],[-.185,.282,.017]];
      for(const side of [-1,1]){
        const turn=x=>-.186+side*(x+.186);
        curve('#fff2bf',mark.map(([x,y,z])=>[turn(x+.007),y-.008,side*z]),.019);
        oval('#fff2bf',turn(-.179),.238,side*.018,.021,.019,.012);
        curve(ink,mark.map(([x,y,z])=>[turn(x),y,side*(z+.012)]),.017);
        oval(ink,-.186,.244,side*.028,.020,.018,.013);
      }
    });
    return flag;
  }
  // Headset coordinates are relative to the skull mount, in scene units.
  // Build in the ear cup's own plane so the trim also reads from behind.
  function headphones(id){
    const group=new THREE.Group();
    group.name='musicHeadphones';group.userData.style=id;
    const vinyl=id==='phonesVinyl', mint=id==='phonesMint', bloom=id==='phonesBloom';
    const d=Editions.designs[id],badges=[];
    const [pad,shell,trim,light]=d?[id==='postal'?'#fff1d9':d.case,d.mouseColor,'#efbc68',d.accent]:vinyl?['#382d3a','#303240','#d88f55','#ffe6ac']:
      mint?['#246366','#64c6be','#f5fcde','#ffca54']:
      bloom?['#713e56','#f28da0','#ffdecf','#ffbb5e']:['#4d2d26','#be5944','#efa851','#ffe4a6'];
    const cups=[];
    for(const s of [-1,1]){
      const cup=batch(group,'Ear cup '+(s<0?'L':'R'),({disk,oval,curve,face})=>{
        const plate=(color,r,z,d)=>disk(color,0,0,z,r,r,d,32,[Math.PI/2,0,0]);
        oval(pad,0,0,0,.183,.191,.094);
        plate(pad,.179,.044,.067);
        plate(trim,.176,.079,.028);
        plate(shell,.168,.102,.036);
        if(d){
          plate(trim,.149,.121,.014);plate(d.case,.136,.129,.015);
          if(id==='postal')for(let i=0;i<16;i++)oval(pad,.164*Math.sin(i*.393),.164*Math.cos(i*.393),.065,.034,.034,.041);
        }else if(vinyl){
          plate('#22212e',.151,.124,.014);
          for(const r of [.117,.14]){
            for(const t of [.45,3.59]){
              const arc=Array.from({length:6},(_,i)=>[r*Math.cos(t+.18*i),r*Math.sin(t+.18*i),.133]);
              curve('#757283',arc,.005);
            }
          }
          plate('#f48169',.078,.133,.006);plate(light,.042,.138,.008);plate(pad,.019,.144,.008);
          curve(trim,[[s*.124,.115,.154],[s*.144,.023,.154],[s*.092,-.047,.154]],.009);
          oval(light,s*.119,.115,.154,.023,.023,.014);
          oval(light,s*.092,-.047,.154,.021,.029,.014,-s*.54);
        }else if(bloom){
          plate('#cc587a',.147,.121,.01);
          for(let n=0;n<5;n++){
            const angle=2*Math.PI*n/5;
            oval(trim,.081*Math.sin(angle),.081*Math.cos(angle),.133,.052,.074,.028,-angle);
          }
          oval(light,0,0,.149,.046,.046,.027);
        }else if(mint){
          plate('#348f95',.147,.121,.014);
          const star=Array.from({length:10},(_,i)=>{
            const r=i%2?.067:.136,angle=i*Math.PI/5;
            return [r*Math.sin(angle),r*Math.cos(angle)];
          });
          face(light,star,.13);
          for(let j=0;j<3;j++)oval(trim,-s*(.188-.015*j),.074-.051*j,.068,.083-j*.014,.031,.034,-s*(.53-.16*j));
        }else{
          plate(trim,.131,.121,.012);plate(shell,.105,.129,.012);
          for(let k=-1;k<=1;k++)oval(light,.046*k,0,.14,.015,k?.041:.075,.009);
        }
      });
      cups.push(cup);
      if(d)badges.push(EditionArt.enamel(cup,id,.128,0,0,.145,'phones'));
    }
    group.userData.cup=i=>cups[i];
    let bridge;
    group.userData.fit=(coat,spread,top,ears=1)=>{
      group.userData.coat=coat;group.userData.ears=ears;
      // Follow the slope of the outer ear. The Devon's ears flare above
      // the pads, while the spaniel's hanging ears widen below them.
      const devon=coat==='devon',spaniel=coat==='spaniel',blue=coat==='deepseekChan';
      let x=spread,y=.069,z=-.093,tilt=0;
      if(devon){x=.438;y=.021;z=-.139;tilt=.335;}
      // The spaniel's upper ear folds out over the temple. Seat the
      // cushion on the hanging fur, with room for the ear to swing.
      if(spaniel){x=.624;y=.13;tilt=-.37;}
      if(blue){z=-.069;tilt=-.08;}
      const size=devon?.89:Math.min(1,Math.max(.88,x*2.16));
      group.userData.outerEdge=x+.22*size;
      for(const [i,cup] of cups.entries()){
        const s=i?1:-1;
        cup.position.set(s*x,y,z);
        cup.scale.setScalar(size);
        cup.rotation.set(tilt,s*(d?.97:1.17),0,'YXZ');
        cup.updateMatrix();
      }
      // Start the yoke inside each cup. The band runs straight over long
      // hair, but bends back around upright or folded cat ears.
      const start=new THREE.Vector3(.074,.08,.04).applyMatrix4(cups[1].matrix);
      const back=(coat==='inkpaw'?.064:0)+Math.max(0,ears-1)*.18;
      const band=blue||spaniel ? [
        start.toArray(),[x+(blue?.043:-.008),y+.137,-.19],
        [x-.064,top*.68,-.214],[x*.647,top*.865,-.214],
        [x*.36,top-.025,-.211],[0,top,blue?-.204:-.157]
      ] : [
        start.toArray(),[x+(devon?.075:.043),y+.137*size,(devon?-.309:-.19)-back*.7],
        [x+(devon?.034:.01),top*.68,-.312-back],[x*.745,top*.902,-.327-back],
        [x*.36,top-.021,-.253-back*.9],[0,top,-.207-back*.27]
      ];
      const arch=band.concat(band.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z]));
      if(bridge){
        group.remove(bridge);bridge.geometry.dispose();bridge.material.dispose();
      }
      bridge=batch(group,'Headband',({curve,box})=>{
        curve(pad,arch,.035);
        curve(mint||bloom?shell:trim,arch.map(([x,y,z])=>[x,y+.011,z+.026]),.014);
        curve(mint||bloom?shell:pad,arch.slice(2,-2).map(([x,y,z])=>[x,y+.008,z-.027]),.032);
        const [x,y,z]=band[1];
        for(const s of [-1,1])box(trim,s*x,y,z,.069,.05,.093,s*.06);
      });
      group.userData.alpha=undefined;
    };
    if(d)group.userData.beat=count=>{for(const badge of badges)badge.userData.move(count*Math.PI/4,true);};
    return group;
  }
  return {cups,ornaments,typeBlock,typeCase,envelope,drink,ornament,headphones,readingGlasses,questionFlag};
})();
