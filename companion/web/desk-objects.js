// Desk-scale drinkware and mechanical toys. Each rigid part is one draw call.
'use strict';
const DeskObjects=(()=>{
  const cups={classic:'银杏茶盏',radio:'海盐餐车杯',rover:'登月保温壶',vinyl:'黑胶浓缩杯',sleeper:'夜车搪瓷缸',soda:'蜜柚冰汽水',reef:'珍珠贝壳杯'};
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
    const disk=(c,x,y,z,top,bottom,h,count=sides,rot=[0,0,0])=>add(new THREE.CylinderGeometry(top,bottom,h,count),c,x,y,z,[1,1,1],rot);
    const oval=(c,x,y,z,rx,ry,rz,roll=0)=>add(new THREE.SphereGeometry(1,18,12),c,x,y,z,[rx,ry,rz],[0,0,roll]);
    const box=(c,x,y,z,w,h,d,roll=0)=>add(new THREE.BoxGeometry(w,h,d),c,x,y,z,[1,1,1],[0,0,roll]);
    function curve(c,pts,r){const path=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));
      add(new THREE.TubeGeometry(path,Math.max(8,pts.length*3),r,6,false),c,0,0,0);}
    const rim=(c,x,y,z,r,t)=>add(new THREE.TorusGeometry(r,t,8,32),c,x,y,z,[1,1,1],[Math.PI/2,0,0]);
    function face(c,points,z,roll=0){
      const path=new THREE.Shape();points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
      add(new THREE.ExtrudeGeometry(path,{depth:.006,bevelEnabled:false}),c,0,0,z,[1,1,1],[0,0,roll]);
    }
    draw({disk,oval,box,curve,rim,face});
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:fade,side:THREE.DoubleSide}));
    mesh.name=name;parent.add(mesh);return mesh;
  }
  function drink(id){
    if(!Object.hasOwn(cups,id)||id==='classic')return null;
    const group=new THREE.Group();group.name='drink-'+id;
    const hot=['radio','vinyl','sleeper','reef'].includes(id);
    const heights={radio:.246,rover:.31,vinyl:.197,sleeper:.24,soda:.31,reef:.226};
    const top=heights[id],r=id==='vinyl'?.114:id==='soda'?.127:.147;
    batch(group,'cupBody',({disk,oval,box,curve,rim})=>{
      const handle=(color,x,y,size)=>curve(color,[[x,y+size*.60,0],[x-size*.73,y+size*.70,0],[x-size,y+size*.12,0],[x-size*.82,y-size*.54,0],[x,y-size*.63,0]],.017);
      function surface(color,lip,coffee,foam){
        disk(color,0,top*.51,0,r,r*.77,top*.96);disk(coffee,0,top-.005,0,r*.91,r*.91,.007);rim(lip,0,top,0,r*.955,.008);
        if(foam)rim(foam,-.015,top+.001,.008,r*.55,.005);
      }
      if(id==='radio'||id==='vinyl'||id==='sleeper'){
        if(id==='radio'){
          disk('#6d9e8d',0,.014,0,.177,.152,.024);surface('#b1cdb2','#f7e6bb','#90563c','#e6bb81');
          rim('#45786c',0,top-.046,0,r*.965,.009);handle('#538e7f',-r*.9,.132,.086);
          for(let i=-1;i<=1;i++)box('#ffe9b6',i*.026,.115,.131,.011,.047-Math.abs(i)*.018,.013);
        }else if(id==='vinyl'){
          disk('#403b49',0,.014,0,.186,.17,.025);rim('#81717c',0,.028,0,.158,.004);rim('#b38385',0,.028,0,.135,.003);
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
        disk('#4b6171',0,.027,0,.115,.097,.044,12);disk('#b4c5c7',0,.146,0,.124,.114,.205,12);
        for(const y of [.083,.195])disk('#f9a451',0,y,0,.126,.126,.023,12);
        disk('#405464',0,.265,0,.118,.128,.046,12);disk('#e39b53',0,.301,0,.085,.099,.025,12);
        handle('#405464',-.111,.17,.073);box('#405464',0,.14,.119,.100,.046,.009);box('#a3e9d1',0,.14,.125,.052,.011,.006);
      }else if(id==='soda'){
        disk('#e5f2cf',0,.019,0,.099,.088,.026,16);disk('#f0b343',0,.159,0,r,.094,.27,16);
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
    return {group,top,radius:r,hot};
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
  return {cups,ornaments,drink,ornament};
})();
