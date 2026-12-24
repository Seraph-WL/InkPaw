'use strict';
// Run in the offline page on screenshots of the two solo views and an even split.
module.exports=async function splitPixels({images,edge=0,columns=1}){
  const frames=await Promise.all(images.map(async raw=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
    const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0);
    return {width:c.width,pixels:new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)};
  }));
  // Fractional layout can add a column when Chromium rounds a screenshot.
  const w=frames[0].width,cell=w/columns,scans=frames.map(f=>f.pixels);
  let count=0,changes=0;
  for(let i=0;i<scans[2].length;i++){
    const x=i%w%cell,dx=x-cell/2;
    if(Math.abs(dx)<38 || x<edge || x>=cell-edge)continue;
    if(scans[0][i]!==scans[1][i])changes++;
    if(scans[2][i]!==scans[dx<0?0:1][i])count++;
  }
  return {count,changes};
};
