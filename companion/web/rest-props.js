// Tiny flat illustrations drawn in the same plane as the muzzle and front paws.
'use strict';
K.restProp = function(group) {
  const textures=new Map(), geometry=new THREE.PlaneGeometry(1,1);
  const material=new THREE.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false});
  const plane=new THREE.Mesh(geometry,material);
  plane.name='mealProp';plane.renderOrder=10;plane.visible=false;group.add(plane);
  function detail(geometry,color,order){
    const m=new THREE.MeshBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false});
    const part=new THREE.Mesh(geometry,m);plane.add(part);part.renderOrder=order;return part;
  }
  const ripple=detail(new THREE.RingGeometry(.8,1,32),'#e6faf8',11);
  const tongue=detail(new THREE.CircleGeometry(1,20),'#db8d95',12);
  function texture(kind){
    if(textures.has(kind))return textures.get(kind);
    const canvas=document.createElement('canvas');canvas.width=200;canvas.height=110;
    const g=canvas.getContext('2d');
    g.lineJoin=g.lineCap='round';g.strokeStyle='#493c38';g.lineWidth=4;
    function shape(path,fill){const p=new Path2D(path);g.fillStyle=fill;g.fill(p);g.stroke(p);}
    function oval(x,y,rx,ry,fill,outline=true){
      g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=fill;g.fill();if(outline)g.stroke();
    }
    if(['water','mousse','grain','fishBowl'].includes(kind)){
      shape('M12 37 Q20 92 54 96 Q100 107 147 96 Q181 90 188 37 Z',kind==='grain'?'#be774e':kind==='mousse'?'#e58a70':'#64a79d');
      oval(100,37,88,23,'#fff1d0');oval(100,39,75,14,kind==='water'?'#8bcbd4':'#c58660',false);
      if(kind==='water'){
        g.strokeStyle='#f1fafe';g.lineWidth=3;g.beginPath();g.moveTo(46,38);g.quadraticCurveTo(61,31,76,33);g.stroke();
      }else if(kind==='mousse'){
        shape('M27 29 Q33 6 98 5 Q157 5 170 23 Q114 15 43 32Z','#c4d1c9');
        oval(99,12,10,3,'#889b92');
        shape('M53 40 Q61 28 76 26 Q76 19 90 19 Q102 8 120 21 Q141 20 148 38 Q103 48 53 40Z','#e9a28c');
      }else if(kind==='fishBowl'){
        for(const [x,y] of [[53,38],[82,30],[107,43],[137,32]]){
          g.save();g.translate(x,y);g.scale(.38,.38);
          shape('M-18 0 L-29 -13 L-29 13Z','#cb8b49');oval(0,0,21,12,'#e4ae68');oval(10,-2,2,2,'#493c38',false);g.restore();
        }
      }else for(const [x,y] of [[64,35],[80,25],[98,32],[118,23],[136,36]])oval(x,y,9,6,'#d7a36a');
    }else if(kind==='bone'){
      shape('M52 39 Q37 12 19 23 Q3 34 19 54 Q0 72 17 85 Q33 98 52 69 Q96 61 147 70 Q166 94 184 80 Q196 68 178 54 Q197 36 180 23 Q161 13 147 39 Q99 48 52 39Z','#e6b779');
      g.strokeStyle='#fff0c9';g.beginPath();g.moveTo(65,50);g.quadraticCurveTo(91,54,120,49);g.stroke();
    }else{
      shape('M18 53 L11 29 Q28 29 44 42 Q105 4 168 50 Q175 54 166 60 Q109 98 45 66 L13 85Z','#e4ae68');
      oval(145,51,3.5,3.5,'#493c38',false);
      g.beginPath();g.moveTo(127,36);g.quadraticCurveTo(115,53,127,68);g.stroke();
    }
    const tex=new THREE.CanvasTexture(canvas);textures.set(kind,tex);return tex;
  }
  return {
    update(kind,x,y,width,strength,tilt,lap=0,lip=null){
      plane.visible=Boolean(kind)&&strength>.02;if(!plane.visible)return;
      const map=texture(kind);
      if(material.map!==map){material.map=map;material.needsUpdate=true;}
      material.opacity=strength;plane.scale.set(width,width*.55,1);plane.rotation.z=tilt;
      plane.position.set(x,y,.025);plane.userData.kind=kind;
      ripple.visible=tongue.visible=kind==='water'&&lap>.05&&Boolean(lip);
      if(ripple.visible){
        const mx=K.clamp((lip.x-x)/width,-.27,.27),height=width*.55;
        ripple.position.set(mx,.15,.005);
        ripple.scale.set(.06+.13*(1-lap),.035+.045*(1-lap),1);
        ripple.material.opacity=strength*lap*.9;
        const top=K.clamp((lip.y-y)/height,.16,.54),bottom=top-(top-.12)*lap;
        tongue.position.set(mx,(top+bottom)*.5,.010);
        tongue.scale.set(.027,(top-bottom)*.5+.009,1);
        tongue.material.opacity=strength*lap;
      }
    },
    dispose(){for(const p of [tongue,ripple]){p.material.dispose();p.geometry.dispose();}geometry.dispose();material.dispose();textures.forEach(t=>t.dispose());}
  };
};
