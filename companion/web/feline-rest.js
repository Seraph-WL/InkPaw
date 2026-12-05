// Three attachment points pose one side drawing: the shoulder descends first,
// the rib cage follows, and the folded hind leg stays with the pelvis.
'use strict';
(() => {
  const W=256,H=144;
  const longCoats=new Set(['ragdoll','maine']);
  const leanCoats=new Set(['siamese','devon','black','white']);
  const broadCoats=new Set(['inkpaw','grey','golden','shaded','orange']);
  const striped=new Set(['orange','silver','lihua','linuBrown','linuGold','maine']);
  function mix(a,b,t){
    const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
    const left=rgb(a),right=rgb(b);
    return '#'+left.map((v,i)=>Math.round(v+(right[i]-v)*t).toString(16).padStart(2,'0')).join('');
  }
  function draw(canvas,id,fur,tail){
    const g=canvas.getContext('2d');
    const [original,bib,mark,accent]=K.felinePalettes[id];
    const base=fur||original,ink=mix(base,'#33282d',.72);
    const long=longCoats.has(id),dark=['inkpaw','black','tuxedo'].includes(id);
    const fold=mix(base,dark?'#665967':mark,dark?.43:.49),under=mix(base,mark,.27);
    const pale=dark?mix(base,'#897689',.13):mix(base,bib,.38);
    const socks=['inkpaw','tuxedo','ragdoll','calico','white'].includes(id);
    g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,W,H);
    g.lineJoin='round';g.lineCap='round';
    function fill(d,color){g.fillStyle=color;g.fill(new Path2D(d));}
    function stroke(d,color,width){g.lineWidth=width;g.strokeStyle=color;g.stroke(new Path2D(d));}
    if(tail){
      const plume=long?'M211 63 Q234 64 243 82 L241 80 Q250 99 239 112 L241 110 Q223 131 196 129 Q175 132 143 119 L147 119 Q135 116 131 107 Q144 114 157 109 Q174 99 194 105 Q211 110 216 95 Q220 82 211 70Z':
        'M213 63 C231 67 243 83 243 96 C243 114 231 124 208 127 C187 131 164 126 147 120 C136 116 133 110 138 108 Q142 105 154 108 C170 111 186 114 201 110 C216 106 222 96 217 82Z';
      const tipColor=id==='siamese'?mark:dark?base:mix(base,mark,.27);
      stroke(plume,ink,3.3);fill(plume,tipColor);
      g.save();g.clip(new Path2D(plume));
      if(striped.has(id)){
        for(const [x,y] of [[229,84],[230,101],[216,115],[194,118],[173,117],[147,111]]){
          g.save();g.translate(x,y);fill('M-7 -15 C4 -10 5 4 -3 15 L3 18 Q18 -1 5 -15Z',mark);g.restore();
        }
      }
      if(id==='calico'){fill('M135 94H173 Q183 111 176 133H131Z',mark);fill('M199 100 Q217 104 220 124H197Z',accent);}
      if(long)fill('M180 114 Q198 113 211 107 L205 112 Q215 110 222 106 Q209 118 190 119 L195 116 Q182 120 167 118Z',mix(tipColor,bib,.24));
      g.restore();return;
    }
    // The waist is a shallow hollow between two unequal convex curves.
    // The knee turns forwards, with the ankle and small hind toes below it.
    const outline=long?
      'M12 85 C19 63 35 43 57 37 C71 32 79 33 88 34 L85 32 C102 35 109 41 125 40 C145 39 153 26 174 26 C193 25 209 36 216 50 Q222 59 224 68 L220 66 Q227 79 225 90 L222 87 Q221 101 215 107 L216 104 Q207 119 191 121 Q171 129 151 123 C130 122 114 123 94 124 C68 127 45 125 28 118 Q13 111 12 99Z':
      'M12 88 C16 68 33 47 56 39 C67 35 77 33 90 35 C104 37 113 42 127 41 C144 40 155 29 171 27 C193 24 209 36 217 53 C226 69 228 89 221 102 C217 113 206 119 190 122 C173 126 160 124 147 122 C127 123 104 124 85 125 C56 128 32 122 20 113 Q10 104 12 88Z';
    stroke(outline,'#fff9ed',7);stroke(outline,ink,3.5);fill(outline,base);
    g.save();g.clip(new Path2D(outline));
    fill('M6 86 C25 108 55 109 78 107 C102 105 122 98 141 93 Q161 86 175 86 C170 112 187 125 214 102 L239 130 H4Z',under);
    if(id==='ragdoll'||id==='siamese'){
      // A seal-point saddle is on the dorsum; the bib only passes around the neck.
      fill('M46 34 C79 30 100 37 121 36 C153 33 170 10 200 30 Q223 41 223 65 C216 53 208 49 199 49 L203 54 Q189 46 175 48 C159 49 148 57 134 56 Q113 55 98 50 Q78 45 65 58Z',mix(base,mark,id==='ragdoll'?.29:.19));
      if(long)fill('M35 11 C63 24 87 43 93 58 Q89 56 86 56 Q95 64 96 71 Q89 66 85 66 Q93 77 92 83 L84 78 Q89 89 83 101 Q69 113 51 122 L8 124Z',bib);
    }else if(id==='inkpaw'||id==='tuxedo'){
      fill('M0 27 C37 28 63 37 67 54 Q72 67 67 78 Q73 73 75 71 Q75 87 66 95 Q68 94 70 94 Q58 115 29 123 L0 128Z',bib);
    }else if(id==='calico'){
      fill('M68 28 Q91 24 112 32 C121 44 108 45 114 54 Q121 71 101 76 Q80 79 69 69 C65 60 75 53 68 47Z',mark);
      fill('M136 23 C154 27 151 47 166 52 Q183 57 181 74 C179 89 163 95 150 86 Q135 77 137 65 C142 50 121 47 126 33Z',accent);
      fill('M194 18 Q218 14 231 45 L235 97 Q213 93 209 84 C201 75 214 61 202 55 Q191 48 190 39Z',mark);
    }else if(striped.has(id)){
      const darkMark=id==='linuBrown'||id==='linuGold'?CatProfiles.presets[id].colors.stripe:mark;
      fill('M47 31 Q78 25 108 35 T158 25 Q188 12 207 34 C181 24 167 34 151 40 Q125 52 103 43 Q77 33 54 43Z',darkMark);
      for(const [x,y,dx,dy] of [[72,36,20,31],[94,36,18,43],[116,39,11,44],[139,36,5,43],[161,28,-3,39],[182,25,-6,36],[199,32,-8,26]]){
        g.save();g.translate(x,y);g.scale(id==='silver'?1.24:.92,1);
        fill('M-5 -5 Q0 -3 6 0 C'+(dx+12)+' 13 '+(dx+7)+' '+(dy-7)+' '+dx+' '+dy+' Q'+(dx+3)+' '+(dy-16)+' '+(dx-5)+' 15 Q2 7 -5 4Z',darkMark);
        g.restore();
      }
      if(id==='silver'||id==='linuBrown')fill('M153 52 C167 44 182 48 183 58 Q185 72 168 77 Q180 66 176 59 Q171 51 162 56 Q156 61 159 67 Q147 63 153 52Z',darkMark);
    }else if(id==='golden'||id==='shaded'){
      fill('M40 26 C77 22 106 40 134 34 C161 27 181 5 207 33 L222 53 Q207 39 190 39 L194 42 Q183 39 175 40 Q151 49 136 48 Q118 49 98 42 Q76 36 51 47Z',mix(base,mark,.68));
    }else if(id==='devon'){
      for(const [x,y] of [[86,50],[107,65],[147,51],[177,40],[187,63]]){
        g.save();g.translate(x,y);fill('M-9 1 Q-4 -4 3 -1 T15 -2 Q11 4 4 2 Q-4 0 -9 3Z',mix(base,mark,.55));g.restore();
      }
    }
    // Overlapping fur at the shoulder and the line of the folded thigh follow
    // their respective masses. Leave the top line free of interior outlines.
    if(long){
      fill('M70 51 Q77 55 82 65 L78 63 Q85 71 84 79 L80 74 Q81 82 77 88 Q77 78 72 73Z',pale);
      fill('M119 74 Q133 68 147 70 L142 72 Q155 71 165 76 Q148 73 138 79 L142 75 Q131 79 123 83Z',pale);
    }
    g.restore();
    const leg=long?
      'M210 62 Q224 76 220 92 Q220 99 215 104 L216 101 Q210 113 195 117 Q181 121 157 117 C146 116 139 116 136 112 Q134 107 142 103 Q150 99 162 100 Q157 92 160 83 Q162 73 173 68 Q193 59 210 62Z':
      'M209 62 C222 70 226 88 216 102 Q206 117 185 118 C168 119 157 116 145 116 Q132 116 133 110 Q134 102 151 101 L163 101 C157 94 158 82 166 74 Q180 61 199 61Z';
    g.save();g.clip(new Path2D(leg));
    fill(leg,under);
    fill('M133 97 C149 93 170 106 187 104 Q211 101 218 82 Q221 107 202 117 L133 122Z',socks?mix(bib,base,.13):mix(base,mark,.38));
    if(striped.has(id)){
      fill('M184 63 Q195 66 201 76 Q190 71 181 71Z M171 70 Q183 75 185 83 Q174 77 165 77Z',mark);
    }
    if(long)fill('M181 75 Q168 83 168 94 L172 90 Q172 96 179 99 Q168 99 162 93 Q163 82 181 75Z',pale);
    g.restore();
    stroke('M193 64 C180 62 167 71 162 80 Q156 91 163 100',fold,2.5);
    stroke('M161 101 Q146 98 137 105 Q129 112 138 115 Q144 117 155 116',ink,2.1);
    stroke('M144 108 Q140 110 141 114 M151 108 Q147 111 148 115',mix(under,ink,.56),1.5);
    if(long)stroke('M202 98 Q198 104 190 106 M194 99 Q188 103 184 103',fold,1.35);
  }

  // Design coordinates use the shoulder and the hip as registration marks.
  // The two ends descend independently; breathing only lifts the rib cage.
  K.createRestingFlank=(id,fur,registerHit,sampleAlpha)=>{
    function layer(tail){
      const canvas=document.createElement('canvas');canvas.width=W*2;canvas.height=H*2;draw(canvas,id,fur,tail);
      const texture=new THREE.CanvasTexture(canvas),geometry=new THREE.PlaneGeometry(1,1,32,18);
      const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.035,depthWrite:false,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(geometry,material);mesh.name=tail?'restingTail':'restingFlank';
      mesh.frustumCulled=false;mesh.renderOrder=tail?6:5;
      // Include every joint position for picking without rescanning the grid as it breathes.
      geometry.boundingSphere=new THREE.Sphere(K.V(),6);
      const ink=registerHit(mesh,sampleAlpha(canvas));
      return {mesh,pos:geometry.attributes.position,ink,
        repaint(color){draw(canvas,id,color,tail);texture.needsUpdate=true;},
        dispose(){mesh.parent?.remove(mesh);geometry.dispose();texture.dispose();material.dispose();}};
    }
    const flank=layer(false),tail=layer(true),pieces=[flank,tail];
    const uv=flank.mesh.geometry.attributes.uv,count=uv.count;
    const wide=broadCoats.has(id)?1.05:leanCoats.has(id)?.93:1,deep=longCoats.has(id)?1.01:leanCoats.has(id)?.88:1;
    const design=[];
    for(let i=0;i<count;i++){
      const x=uv.getX(i)*W,y=(1-uv.getY(i))*H;
      const rib=Math.exp(-((x-105)**2/1500))*(1-K.smooth(42,115,y));
      // The root stays on the pelvis; the tip may rise off the desk or flick.
      const tip=K.smooth(70,117,y)*(.17+.83*(1-K.smooth(147,227,x)));
      design.push({x,y,hip:K.smooth(57,184,x),rib,tip});
    }
    const tailRoot=K.V(),tailTip=K.V(),prior=new Float64Array(6).fill(Infinity);
    function pose(shoulder,hip,lie,breath,flick,space){
      const fade=K.smooth(.10,.36,lie),curl=K.smooth(.27,.67,lie)*(1-space);
      flank.mesh.visible=fade>.005;flank.mesh.material.opacity=fade;
      tail.mesh.visible=curl>.005;tail.mesh.material.opacity=curl;
      const unit=.0085,width=unit*wide,depth=unit*deep*.66;
      const hx=hip.x-shoulder.x-115*width,hy=hip.y-shoulder.y;
      const values=[shoulder.x,shoulder.y,hx,hy,breath,flick];
      if(values.some((v,i)=>Math.abs(v-prior[i])>.0008)){
        prior.set(values);
        const level=shoulder.y-unit*8;
        for(let i=0;i<count;i++){
          const p=design[i],x=shoulder.x+(p.x-64)*width+hx*p.hip;
          const y=level+(71-p.y)*depth+hy*p.hip+breath*p.rib;
          flank.pos.setXYZ(i,x,y,-.13);
          tail.pos.setXYZ(i,x+.19*flick*p.tip,y+flick*p.tip,-.12);
        }
        for(const p of pieces)p.pos.needsUpdate=true;
        tailRoot.set(shoulder.x+145*width+hx,level-4*depth+hy,-.12);
        const k=K.smooth(57,184,153);
        tailTip.set(shoulder.x+89*width+hx*k,level-45*depth+hy*k+flick,-.12);
      }
      return curl;
    }
    return {pieces,pose,tailRoot,tailTip,hide(){for(const p of pieces)p.mesh.visible=false;},
      repaint(color){for(const p of pieces)p.repaint(color);},dispose(){for(const p of pieces)p.dispose();}};
  };
})();
