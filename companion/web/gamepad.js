// Local controller prop. Bit positions follow XInput/standard button names on both hosts.
'use strict';
(() => {
  const group=new THREE.Group();
  group.position.set(.18,.08,.94); group.visible=false;K.scene.add(group);
  const oval=(x,y,z,sx,sy,sz,color)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),K.flat(color));
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);group.add(mesh);return mesh;
  };
  oval(0,.04,0,.83,.125,.31,'#43434a');
  for(const side of [-1,1]){const grip=oval(side*.58,0,-.1,.25,.13,.36,'#494951');grip.rotation.y=-side*.33;}
  oval(0,.115,.005,.67,.031,.208,'#535862');
  oval(0,.146,-.03,.13,.014,.088,'#373c44');
  for(let i=0;i<3;i++)oval(-.048+i*.048,.164,-.038,.014,.006,.012,i===0?'#9ad6b1':'#747b7d');
  for(const side of [-1,1])oval(.51*side,.102,.226,.145,.041,.076,'#323640');
  const parts=[];
  function button(bit,x,z,r,color){
    const m=oval(x,.159,z,r,.031,r,color);parts.push({bit,m,color:new THREE.Color(color)});return m;
  }
  // The cat's left thumb is on the right of the image, as on its keyboard.
  for(const [bit,x,z] of [[1,.49,.13],[2,.49,-.07],[4,.59,.03],[8,.39,.03]])button(bit,x,z,.054,'#ddd9cf');
  for(const [bit,x,z,color] of [[4096,-.51,-.085,'#9bbe91'],[8192,-.63,.03,'#e89b88'],[16384,-.39,.03,'#85aaca'],[32768,-.51,.145,'#e2c47c']])button(bit,x,z,.056,color);
  // Leave a full paw width between Start and Back for a two-pad chord.
  for(const [bit,x] of [[16,-.17],[32,.17],[256,.55],[512,-.55],[1024,.69],[2048,-.69]])button(bit,x,bit>=256?.24:.09,.049,'#a39d9a');
  const sticks=[.235,-.235].map(x=>({x,m:oval(x,.16,-.125,.094,.045,.094,'#25262c')}));
  const lit=new THREE.Color('#fff0ad'); let until=-1, bits=0, stickActive=false;
  const pad=K.V(),top=K.V();
  const controls=[-1,1].map(side=>({buttons:parts.filter(p=>side*p.m.position.x>0),tap:null}));
  function press(button,down){
    button.m.material.color.copy(down?lit:button.color);
    button.m.position.y=down?.139:.159;
  }
  K.gamepad={
    input(mask,lx,ly,rx,ry,t){
      const wasActive=!!bits||stickActive;
      const edges=mask&~bits;
      bits=mask;
      stickActive=Math.max(...[lx,ly,rx,ry].map(Math.abs))>.12;
      if(bits||stickActive||wasActive)until=t+2.4;
      for(const [i,pair] of [[0,[lx,ly]],[1,[rx,ry]]]){
        const {x,m}=sticks[i];m.position.x=x-pair[0]*.037;m.position.z=-.125+pair[1]*.037;
      }
      for(const control of controls){
        if(K.cat.art.fullFigure){
          // A press can end before the pickup finishes. Retain the newest
          // tap for each paw until the pad reaches the raised button.
          const button=control.buttons.find(p=>p.bit&edges);
          if(button)control.tap={button,until:t+.5,landed:false};
        }else{
          for(const button of control.buttons)press(button,!!(mask&button.bit));
        }
      }
    },
    release(){
      bits=0;stickActive=false;until=-1;
      for(const control of controls)control.tap=null;
      for(const p of parts)press(p,false);
      for(const s of sticks)s.m.position.set(s.x,.16,-.125);
    },
    active(t){return !!bits||stickActive||t<until;},
    show(on){
      group.visible=on;
      // Match the GLB's shorter desk depth, including the far shoulders.
      group.position.z=K.cat.art.fullFigure?.62:.94;
    },
    grip(side,out,t){
      const control=controls[side<0?0:1];
      const solid=K.cat.art.fullFigure;
      if(control.tap && t>=control.tap.until)control.tap=null;
      const pressed=(solid && control.tap?.button) || control.buttons.find(p=>p.bit&bits);
      if(solid && t!=null){
        let touching=false;
        if(pressed && K.cat.art.playPad(side<0?'L':'R',pad)){
          pressed.m.getWorldPosition(top);
          top.y+=pressed.m.scale.y;
          touching=pad.distanceTo(top)<.032;
          if(touching && control.tap && !control.tap.landed){
            control.tap.landed=true;
            control.tap.until=t+.075;
          }
        }
        for(const button of control.buttons)press(button,button===pressed && touching);
      }
      const target=pressed?.m||sticks[side<0?1:0].m;
      // The solved endpoint of the Blender rig is the sole itself. Other
      // characters use the centre of their painted glove as a target.
      target.getWorldPosition(out);
      out.y+=solid?target.scale.y:.08;
      return out;
    },
  };
})();
