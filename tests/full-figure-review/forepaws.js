// Native CatPanel review driver. Pass "reach recline" after the driver path.
window.beginReview = async function(scene) {
  let seed = 1709;
  Math.random = () => (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  cat.freeze();
  cat.releaseInputs();
  cat.reset();
  cat.options({coat:'inkpaw', deskKit:{layout:'108'}, collar:'red', role:'both',
    sleepAfter:120, festival:false, tune:{nightOn:false}});
  await K.cat.art.pending;
  cat.state.nextAct = cat.state.nextBlink = cat.state.nextTwitch = 1e8;
  cat.step(.6);
  const model = K.cat.art.mesh;
  const point = name => model.getObjectByName(name).getWorldPosition(K.V());
  window.reviewLog = [];
  window.reviewStep = n => {
    if(scene === 'reach') {
      if(n === 6) cat.key('F1', true);
      if(n === 16) cat.key('F1', false);
      if(n === 31) cat.mouseMove(-120, 18);
      if(n === 47) cat.mouseButton(true, 0);
      if(n >= 48 && n < 58) cat.mouseMove(-60, 45);
      if(n >= 58 && n < 67) cat.mouseMove(75, -70);
      if(n === 68) cat.mouseButton(false, 0);
    } else if(scene === 'recline') {
      if(n === 4) cat.options({sleepAfter:.15});
      // Skip the quiet interval between settling on the chest and rolling.
      if(n === 80) for(let i=0; i<31; i++) cat.step(.5);
      if(n === 163) { cat.options({sleepAfter:120}); cat.mouseMove(40, 14); }
    } else throw Error('Unknown forepaw review: '+scene);
    cat.step(1/30);
    const toe = point('ToeContact.R'), wrist = point('ForePaw.R');
    const restingPads = toe.clone().lerp(point('ToeContact.L'), .5);
    const palm = toe.clone().sub(wrist);
    reviewLog.push({n, lie:K.cat.lying.amount, roll:K.cat.art.rolling,
      mouthAbovePads:point('Mark.Mouth').y-restingPads.y,
      tailAboveHip:point('TailContact').y-point('Pelvis').y,
      mouseError:toe.distanceTo(K.mouseProp.top(K.V())),
      elbows:[point('ForeLower.R').toArray(), point('ForeLower.L').toArray()],
      palmPitch:Math.atan2(palm.y,Math.hypot(palm.x,palm.z))*180/Math.PI});
  };
  return scene === 'reach' ? 90 : 210;
};
true;
