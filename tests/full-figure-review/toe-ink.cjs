// Run on the exported texture. Trace the creases as they turn under the
// toes: the foreleg and plantar panels meet at a cut in the atlas.
module.exports=function checkToeInk(){
  const {id,mesh}=K.cat.art;
  if(id==='deepseekChan')return;
  const tiles=mesh.getObjectByName('InkPawRig').userData.coatTiles;
  const spaniel=id==='spaniel',ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  for(const side of ['R','L']){
    const leg=mesh.getObjectByName('Foreleg.'+side),image=leg.material.map.image;
    // Distances are measured in twelfths of the paw circumference. Detect
    // ink against its two neighbours, including on near-black fur.
    function panel(name){
      const [x,y,w,h]=tiles[name+'.'+side];
      // The image may still be in the GLB even if the mesh has lost its
      // UVs. Require the three centre vertices on this side of the seam.
      const {uv}=leg.geometry.attributes;
      for(const sector of [-1,0,1]){
        const angle=sector*Math.PI/6,sole=name==='Paw pads';
        const u=.5+(sole ? .49*Math.sin(angle):sector/12);
        const v=sole ? .5+.49*Math.cos(angle):spaniel?1:.92;
        const px=x+.5+(w-1)*u,py=y+.5+(h-1)*v;
        let present=false;
        for(let k=0;k<uv.count;k++){
          if(Math.abs(uv.getX(k)*image.width-px)<1&&Math.abs(uv.getY(k)*image.height-py)<1){
            present=true;
            break;
          }
        }
        if(!present)throw Error(id+' '+side+' '+name+' missing rim UV '+sector);
      }
      ctx.canvas.width=w;ctx.canvas.height=h;
      ctx.drawImage(image,x,y,w,h,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h).data;
      return (u,v)=>{
        const i=4*(Math.round(u*(w-1))+w*Math.round(v*(h-1)));
        return (pixels[i]*3+pixels[i+1]*4+pixels[i+2])/8;
      };
    }
    const top=panel(spaniel?'Foot':'Foreleg');
    const scans=(spaniel?[.62,.83,.96]:[.89,.908,.916]).map(v=>s=>top(.5+s/12,v));
    if(!spaniel){
      const sole=panel('Paw pads');
      // Follow the actual straight edges of the twelve-sided plantar rim.
      for(const r of [.481,.46])scans.push(s=>{
        const t=s*Math.PI/6;
        const radius=r*Math.cos(Math.PI/12)/Math.cos((s-Math.floor(s)-.5)*Math.PI/6);
        return sole(.5+radius*Math.sin(t),.5+radius*Math.cos(t));
      });
    }
    let previous;
    for(const [i,read] of scans.entries()){
      const found=[];
      for(let j=-46;j<=46;j++){
        const s=j/32,local=Math.min(read(s-.24),read(s+.24));
        if(local-read(s)<Math.max(10,.26*local))continue;
        if(!found.length||s-found.at(-1).end>.1)found.push({start:s});
        found.at(-1).end=s;
      }
      const marks=found.map(({start,end})=>(start+end)/2);
      if(marks.length!==(spaniel?3:2)||marks[0]>=-.3||marks.at(-1)<=.3||
         previous?.some((s,k)=>Math.abs(marks[k]-s)>.23)){
        throw Error(id+' '+side+' toe ink, section '+i+' at '+marks.join(', '));
      }
      previous=marks;
    }
  }
};
