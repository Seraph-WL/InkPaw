// Replay each gesture through the native desktop entry point, at 30 Hz.
window.beginReview = async function(kind) {
  let seed=191;
  Math.random=()=>(seed=seed*48271%2147483647)/2147483647;
  cat.freeze();
  cat.reset();
  cat.options({coat:'inkpaw',role:'both',sleepAfter:120,wardrobe:'none',collar:'red',
    persist:false,festival:false,tune:{nightOn:false}});
  await K.cat.art.pending;
  cat.state.nextAct=cat.state.nextTwitch=cat.state.nextBlink=1e8;
  cat.step(.6);
  cat.test(kind);
  const model=K.cat.art.mesh;
  const point=name=>model.getObjectByName(name).getWorldPosition(K.V());
  window.reviewLog=[];
  window.reviewStep=()=>{
    cat.step(1/30);
    const tail=point('TailContact'),mouth=point('Mark.Mouth');
    const paws=['L','R'].map(side=>{
      const at=name=>point(name+'.'+side);
      const elbow=at('ForeLower'),wrist=at('ForePaw'),toe=at('ToeContact');
      const angle=at('ForeUpper').sub(elbow).angleTo(wrist.sub(elbow))*180/Math.PI;
      return {angle,elbow:elbow.toArray(),toe:toe.toArray(),mouthGap:toe.distanceTo(mouth)};
    });
    reviewLog.push({paws,tail:tail.toArray(),lie:K.cat.lying.amount,roll:K.cat.art.rolling});
  };
  return {annoy:123,turnaround:247,resting:252,sidelying:306,yawn:96}[kind];
};
true;
