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
  if(kind==='drag'){
    cat.mouseMove(-55,12);
    cat.mouseButton(true,0);
  }else if(kind==='play'){
    K.reactToItem('play:yarn');
    K.shopItems.use('yarn');
  }else cat.test(kind);
  const model=K.cat.art.mesh;
  const point=name=>model.getObjectByName(name).getWorldPosition(K.V());
  window.reviewLog=[];
  let step=0;
  window.reviewStep=()=>{
    if(kind==='drag'){
      if(step===17)cat.mouseMove(-70,22);
      if(step===23)cat.mouseMove(95,-35);
      if(step===40)cat.mouseButton(false,0);
    }
    if(kind==='knead' && step===144)cat.pet(false);
    step++;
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
  return {annoy:123,turnaround:247,resting:252,sidelying:306,yawn:96,drag:64,groom:100,knead:160,drink:196,snack:180,tail:40,stretch:155,play:137}[kind];
};
true;
