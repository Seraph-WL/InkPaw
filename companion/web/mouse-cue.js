// A single camera-facing mouse cue stays readable beside the paw, including on a small desktop pet.
'use strict';
K.createMouseCue = function(parent) {
  const actions = ['left','right','middle','up','down','both'];
  const words = {
    zh:['左键','右键','中键','上滚','下滚','双键'],
    tw:['左鍵','右鍵','中鍵','上捲','下捲','雙鍵'],
    ko:['왼쪽','오른쪽','가운데','위','아래','양쪽'],
    en:['Left','Right','Middle','Up','Down','L + R'],
    ja:['左','右','中','上へ','下へ','左右'],
  };
  const blue='#68b5ff', orange='#ffa564', teal='#65d7b8', ink='#22323b';
  const w=144, h=64, point=K.V();
  let language='zh', atlasLanguage, atlas, sprite;
  // All six frames share one small texture. Repeated clicks and scrolling only change its UVs.
  function drawAtlas() {
    const canvas=atlas?.image || document.createElement('canvas');
    canvas.width=w*2; canvas.height=h*3;
    const g=canvas.getContext('2d');
    for (const [i,action] of actions.entries()) {
      g.save(); g.translate(i%2*w,Math.floor(i/2)*h);
      g.lineJoin='round'; g.lineCap='round';
      function pill(x,y,width,height,r,fill,stroke) {
        g.beginPath(); g.roundRect(x,y,width,height,r);
        g.fillStyle=fill; g.fill();
        if(stroke){g.strokeStyle=stroke;g.lineWidth=3;g.stroke();}
      }
      pill(3,5,w-6,h-10,22,'#fffdf4',ink);
      if(action==='up' || action==='down'){
        pill(14,13,33,38,10,teal,ink);
        g.save(); g.translate(30.5,32); if(action==='down')g.rotate(Math.PI);
        g.beginPath();g.moveTo(0,10);g.lineTo(0,-9);g.moveTo(-8,-1);g.lineTo(0,-9);g.lineTo(8,-1);
        g.lineWidth=4;g.strokeStyle=ink;g.stroke();g.restore();
      } else {
        pill(16,11,29,42,13,'#fffdf4',ink);
        g.save();g.clip();
        if(action==='left'||action==='both'){g.fillStyle=blue;g.fillRect(16,11,14.5,22);}
        if(action==='right'||action==='both'){g.fillStyle=orange;g.fillRect(30.5,11,14.5,22);}
        g.restore();
        g.beginPath();g.roundRect(16,11,29,42,13);g.moveTo(30.5,12);g.lineTo(30.5,32);
        g.moveTo(16.5,33);g.lineTo(44.5,33);g.strokeStyle=ink;g.lineWidth=3;g.stroke();
        if(action==='middle')pill(25,16,11,17,5,teal,ink);
      }
      g.fillStyle=ink;g.font='bold 30px system-ui, sans-serif';
      g.textAlign='center';g.textBaseline='middle';
      g.fillText(words[language][i],91,33,82);
      g.restore();
    }
    if(!atlas) {
      atlas=new THREE.CanvasTexture(canvas);
      atlas.generateMipmaps=false; atlas.minFilter=THREE.LinearFilter; atlas.repeat.set(.5,1/3);
      sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:atlas,depthTest:false,depthWrite:false}));
      sprite.name='mouseInputCue';sprite.renderOrder=55;parent.add(sprite);
    }
    atlas.needsUpdate=true; atlasLanguage=language;
  }
  return {
    setLanguage(locale) {language=/^zh-(tw|hk|hant)/i.test(locale)?'tw':locale.startsWith('ko')?'ko':locale.startsWith('ja')?'ja':locale.startsWith('en')?'en':'zh';},
    hide() {if(sprite)sprite.visible=false;},
    show(action,opacity) {
      if(!atlas || atlasLanguage!==language)drawAtlas();
      const i=actions.indexOf(action);
      atlas.offset.set(i%2*.5,(2-Math.floor(i/2))/3);
      sprite.visible=true; sprite.material.opacity=opacity;
      const camera=K.camera, projection=camera.projectionMatrix.elements;
      point.copy(parent.position);
      const depth=-point.applyMatrix4(camera.matrixWorldInverse).z;
      const pxPerUnit=innerWidth*projection[0]/(2*depth);
      const width=K.clamp(.57*pxPerUnit,42,108);
      const height=width*h/w;
      sprite.scale.set(width/pxPerUnit,height/pxPerUnit,1);
      point.copy(parent.position).project(camera);
      const mx=(width+4)/innerWidth, my=(height+4)/innerHeight;
      point.x=K.clamp(point.x,-1+mx,1-mx);
      // In the seated InkPaw pose the wrist approaches from above. Place the
      // label below the mouse so its silhouette and contact remain visible.
      const side=K.cat?.art?.id==='inkpaw' && K.cat.art.mesh?.visible?-1:1;
      point.y=K.clamp(point.y+side*(.20*pxPerUnit+height/2+2)*2/innerHeight,-1+my,1-my);
      sprite.position.copy(point.unproject(camera)).sub(parent.position);
    }
  };
};
