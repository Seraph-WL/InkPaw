// A portable palette repaints the Blender atlas only when a pigment changes.
// The artist's eye sockets, whiskers and mouth have independent paint and keys.
'use strict';
(() => {
  const {clamp,smooth,mix}=K;
  const rgb=value=>value && new THREE.Color(value).toArray().map(x=>x*255);
  const colorKeys=['fur','light','paw','inner','nose','pad'];
  const markKeys=['tabby','point','patchA','patchB','striped','tuxedo','bib','muzzle','spots',
    'van','socks','calico','points','ragdollV','tipping','innerAmt'];
  // Indices in the optional masks are baked by tools/bake-breed-pigments.py.
  const pigments=['fur','light','tabby','paw','pad','inner','nose','patchA','patchB'];
  K.profilePalette=c=>{
    if(!c)return null;
    if(!c.base){
      const palette={};
      for(const name of [...colorKeys,...markKeys])palette[name]=c[name];
      return palette;
    }
    const palette={};
    for(const name of [...pigments,'point']){
      if(c[name] && c[name]!==c.base[name])palette[name]=c[name];
    }
    if(c.alteredPattern)palette.stripes=!!c.striped;
    if(!Object.keys(palette).length)return null;
    if(c.inkPaw)palette.inkPaw=true;
    return palette;
  };

  function dyeBreed(image,tiles,profile,source,mask){
    // Use pigment weights from the actual portrait and the procedural paint
    // layers. Two identical whites in the source can belong to the bib and
    // toes independently. The original drawn shadows survive every edit.
    if(!mask || mask.length!==image.data.length)throw Error('Missing or mismatched coat mask');
    const table=new Float32Array(256*3);
    const target={...profile};
    if(target.point)target.tabby=target.point;
    if(target.stripes===false)target.tabby=target.fur||source.fur;
    pigments.forEach((name,index)=>{
      if(!source[name]||!target[name])return;
      const before=rgb(source[name]),after=rgb(target[name]);
      for(let w=1;w<16;w++)for(let k=0;k<3;k++)
        table[3*(16*(index+1)+w)+k]=(after[k]-before[k])*w/15;
    });
    const pixels=image.data;
    for(let i=0;i<pixels.length;i+=4){
      const a=3*mask[i],b=3*mask[i+1],c=3*mask[i+2];
      if(a)for(let k=0;k<3;k++)pixels[i+k]+=table[a+k]+table[b+k]+table[c+k];
    }
    if(!target.stripes)return;
    // Optional stripes on an originally solid coat follow the unwrapped
    // body and tail. The face, lining, socks and ear pigment stay separate.
    const stripe=rgb(target.tabby||source.tabby);
    for(const [tile,[x,y,w,h]] of Object.entries(tiles)){
      if(!/^(Torso|Haunch\.|Tail$|Foreleg\.)/.test(tile))continue;
      for(let j=-3;j<h+3;j++)for(let i=-3;i<w+3;i++){
        const index=4*((y+j)*image.width+x+i);
        if(mask[index]>>4!==1)continue;
        const u=clamp((i+.5)/w,0,1),v=clamp((j+.5)/h,0,1);
        const t=tile==='Tail'?32*v:27*v+1.75*Math.sin(6.283*u);
        const amount=.86*smooth(.5,.78,Math.cos(t));
        for(let k=0;k<3;k++)pixels[index+k]=mix(pixels[index+k],stripe[k],amount);
      }
    }
  }
  K.paintProfile=(image,tiles,profile,source,mask)=>{
    if(source)return dyeBreed(image,tiles,profile,source,mask);
    const pixels=image.data;
    const colors={};
    for(const key of [...colorKeys,'tabby','point','patchA','patchB'])colors[key]=rgb(profile[key]);
    const {fur,light,paw,inner,pad,nose,tabby,point,patchA,patchB}=colors;
    const original=profile.inkPaw;
    for(const [tile,[x,y,w,h]] of Object.entries(tiles)){
      if(/^(Eye|Iris|Mouth|Oral|Whiskers)/.test(tile))continue;
      const head=tile==='Head',chin=tile==='Chin',ear=tile.startsWith('Ear.');
      const torso=tile==='Torso',tail=tile==='Tail',fore=tile.startsWith('Foreleg.');
      const sole=tile.startsWith('Paw pads.'),hind=tile.startsWith('HindPaw.');
      const thigh=tile.startsWith('Haunch.');
      // Include the three-texel bleed to prevent dark seams at desktop size.
      for(let j=-3;j<h+3;j++){
        const v=clamp((j+.5)/h,0,1);
        const wrist=fore?smooth(.735,.82,v):0;
        for(let i=-3;i<w+3;i++){
          const offset=4*((y+j)*image.width+x+i);
          const r=pixels[offset],g=pixels[offset+1],b=pixels[offset+2];
          const u=clamp((i+.5)/w,0,1),a=Math.abs(u-.5)*2;
          const face=head && a<.13 && v>.596 && v<.761;
          const pink=(sole || ear) && r-g>31;
          const pale=smooth(64,199,g);
          const sock=sole||hind?1:wrist;
          let ink=fur,cream=light,blend=pale;
          // Preserve the nose and toe ink at their original atlas coordinates.
          if(face&&g<110){if(!nose)continue;ink=nose;}
          else if(pink){
            const color=sole?pad:inner;
            if(!color)continue;
            for(let k=0;k<3;k++)pixels[offset+k]=color[k]+(r-221)*.45;
            continue;
          }else if(!original){
            if(head){
              const center=a<.20 && v>.59;
              const blaze=a<.027+.09*(v-.37) && v>.37;
              const cheeks=a>.207&&a<.39&&v>.56&&v<.72;
              if(profile.points && a<.27 && v>.31)ink=point||ink;
              if(profile.calico && v<.54)ink=(u<.5?patchA:patchB)||ink;
              if(profile.striped && ((a<.128 && v<.36 && Math.cos(a*74)>.58) ||
                 (cheeks && Math.cos(v*77-a*12)>.58)))ink=tabby||ink;
              if(profile.tipping&&v<.35)ink=tabby||ink;
              blend=pale*Number(!!(profile.tuxedo || profile.van || (profile.muzzle && center)));
              if((profile.ragdollV && a<.32*(v-.23) && v>.23) || (profile.tuxedo && blaze))blend=1;
            }else if(chin){
              blend=pale*Number(!!(profile.tuxedo||profile.bib||profile.muzzle||profile.van));
            }else if(ear){
              if(profile.points || profile.ragdollV)ink=point||ink;
              if(profile.calico)ink=(tile.endsWith('R')?patchA:patchB)||ink;
              blend=0;
            }else if(sole || hind || fore){
              if(profile.points)ink=point||ink;
              if(profile.striped && v<.71 && Math.cos(21*v+a)>.65)ink=tabby||ink;
              if(sole || hind || wrist>.05){
                // The toe separators stay drawn on the dyed foot.
                if(pale<.10)continue;
                cream=paw||light||fur;
              }
              blend=pale*Math.max(sock,profile.tuxedo||profile.socks||profile.van||profile.bib?1:0);
            }else{
              const stripe=tail?Math.cos(25*v):Math.cos(29*v+2.4*Math.sin(a*5));
              if((profile.striped&&stripe>.58)||(profile.spots&&stripe>.27&&Math.cos(18*a+3*v)>.48))ink=tabby||ink;
              if(profile.tipping&&a>.58)ink=tabby||ink;
              if(tail && profile.points)ink=point||ink;
              if(profile.calico && (tail||thigh||a>.43))ink=(u<.5?patchA:patchB)||ink;
              blend=torso?pale*Number(!!(profile.bib||profile.tuxedo||profile.van)):0;
            }
          }
          const old=[r,g,b];
          for(let k=0;k<3;k++){
            const base=ink?ink[k]+(1-pale)*clamp(r-26,-15,18)*.72:old[k];
            const shade=pale>.93 ? .7*(r-247) : 0;
            const source=cream?cream[k]+shade:old[k];
            const white=original&&sock&&paw?mix(source,paw[k]+shade,sock):source;
            pixels[offset+k]=mix(base,white,blend);
          }
        }
      }
    }
  };
})();
