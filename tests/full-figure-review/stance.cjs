// Run on the exact pose used for the front photograph. Horizontal cuts
// through the posed triangles keep camera framing and mesh density out
// of the measurements, including on the four much longer coats.
module.exports=function seatedProfile(){
  const {id,mesh}=K.cat.art;
  if(id==='spaniel'||id==='deepseekChan')return;
  function panel(name){
    const points=posedVertices(name);
    const indices=mesh.getObjectByName(name).geometry.index.array;
    const edges=[],seen=new Set();
    for(let i=0;i<indices.length;i++){
      const a=indices[i],b=indices[i-i%3+(i+1)%3];
      const key=points.length*Math.min(a,b)+Math.max(a,b);
      if(!seen.has(key))edges.push([points[a],points[b]]);
      seen.add(key);
    }
    return edges;
  }
  const arms=['Foreleg.R','Foreleg.L'].map(panel);
  const trunk=['Torso','Haunch.L','Haunch.R'].flatMap(panel);
  let floor=Infinity;
  for(const edges of arms)for(const [a,b] of edges)floor=Math.min(floor,a.y,b.y);
  function cut(edges,level){
    let min=Infinity,max=-Infinity;
    for(const [a,b] of edges){
      if((a.y<=level)===(b.y<=level))continue;
      const x=a.x+(b.x-a.x)*(level-a.y)/(b.y-a.y);
      min=Math.min(min,x);max=Math.max(max,x);
    }
    if(min>max)throw Error(id+' empty section at '+level);
    return {min,max};
  }
  function average(lo,hi,measure){
    let sum=0;
    for(let i=0;i<20;i++)sum+=measure(floor+lo+(hi-lo)*(i+.5)/20);
    return sum/20;
  }
  const wrist=average(.17,.26,y=>{
    const [a,b]=arms.map(edges=>cut(edges,y));
    return Math.max(b.min-a.max,a.min-b.max);
  });
  const hip=average(.50,.88,y=>{
    const span=cut(trunk,y);
    return span.max-span.min;
  });
  const chest=mesh.getObjectByName('Chest').getWorldPosition(K.V()).y-floor;
  if(!(chest>0&&hip>0&&wrist>0))throw Error(id+' invalid seated profile '+[chest,hip,wrist]);
  return {chest,hip,wrist};
};
