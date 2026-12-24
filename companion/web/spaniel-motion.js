// Secondary motion for the English cocker spaniel. The shared figure keeps
// ownership of every input contact, the water surface and the garment skin.
'use strict';
(() => {
  const {clamp, smooth, mix, V} = K;
  const Q = () => new THREE.Quaternion();
  const windowed = (t,a,b,c,d) => smooth(a,b,t)*(1-smooth(c,d,t));
  const beat = (t,center,width) => 1-smooth(0,width,Math.abs(t-center));

  K.spanielMotion = ({root,req,original,faceMorph}) => {
    const head=req('Head'),skull=req('Head Mesh'),nose=req('Nose');
    const mouth=req('Mouth'),tongue=req('Tongue'),lip=req('Mark.Mouth');
    const offeredPaw=req('Foreleg.L');
    const eyes=['L','R'].map(side=>[req('Eye.'+side),req('Iris.'+side)]);
    const feather=Array.from({length:5},(_,i)=>req('Tail.0'+(i+1)));
    const ears=['R','L'].map((side,i)=>{
      const mesh=req('Ear.'+side+' Mesh');
      const joints=['Ear.','EarFold.','EarTip.'].map(name=>req(name+side));
      const tip=joints[2],g=mesh.geometry,vertices=g.attributes.position;
      const folded=g.morphAttributes.position[mesh.morphTargetDictionary.Drape];
      const tucked=g.morphAttributes.position[mesh.morphTargetDictionary.Tuck];
      const supports=[];
      // Cache the lowest rows in the tip frame. A tilted keyboard can
      // meet the front edge of a lock before the lowest point on the desk.
      const joint=mesh.skeleton.bones.indexOf(tip);
      const {skinIndex,skinWeight}=g.attributes;
      for(let k=0;k<vertices.count;k++){
        if(skinIndex.getX(k)!==joint || skinWeight.getX(k)<.999)continue;
        const p=V().fromBufferAttribute(vertices,k),d=V().fromBufferAttribute(folded,k);
        const t=V().fromBufferAttribute(tucked,k);
        if(g.morphTargetsRelative){d.add(p);t.add(p);}
        const rest=tip.worldToLocal(mesh.localToWorld(p));
        const drape=tip.worldToLocal(mesh.localToWorld(d)).sub(rest);
        supports.push({rest,drape,tuck:tip.worldToLocal(mesh.localToWorld(t))});
      }
      // The pinna can swivel quickly. Each lower fold follows the joint
      // above it, retaining its own momentum after the sound has stopped.
      const swivel=[new K.Spring(0,6.5,.82),new K.Spring(0,4.45,.73),new K.Spring(0,3.86,.68)];
      const layer=new THREE.BufferAttribute(new Float32Array(vertices.count*3),3).setUsage(THREE.DynamicDrawUsage);
      layer.name='Shoulder';
      mesh.morphTargetDictionary.Shoulder=g.morphAttributes.position.push(layer)-1;
      mesh.morphTargetInfluences.push(0);
      return {sign:i?1:-1,mesh,layer,joints,supports,swivel,sweep:0};
    });
    // The left wrist brushes the chest feathering on the way down.
    // Register this soft contact alongside the shared forearm corrections.
    const torso=req('Torso'),coat=torso.geometry,fur=coat.attributes.position;
    const ruff=new THREE.BufferAttribute(new Float32Array(fur.count*3),3);
    ruff.name='Ruff';
    for(let i=0;i<fur.count;i++){
      const front=smooth(.34,.48,fur.getZ(i));
      ruff.setZ(i,-.016*front*windowed(fur.getY(i),1.07,1.18,1.34,1.43));
    }
    coat.morphAttributes.position.push(ruff);
    // The nose has its own pigment but follows the atlas on palette changes.
    nose.material=nose.material.clone();
    const rotation=Q(),change=Q(),parent=Q(),target=Q(),local=Q();
    const point=V(),axis=V(),orientation=new THREE.Euler();
    const pendulum=new K.Spring(V(),2.16,.63);
    const tipLag=new K.Spring(V(),1.91,.57);
    const wag=new K.Spring(0,2.65,.83);
    const pant=new K.Spring(0,3.1,.86);
    const offerLook=new K.Spring(0,3.2,.93);
    let tasted=-Infinity,gape=0,brushed=0,breathPhase=0;
    let swish=0,attention=0,playing=0,hoist=0,fresh=true,lids=null,breath=0,bowl=false,bow=false,typing=0,grip=0,tailSweep=0,wakeLift=0;

    // Apply relative to the original scene axes, independent of bone roll.
    function turn(joint,pitch,yaw,roll){
      const basis=original.get(joint).world;
      rotation.setFromEuler(orientation.set(pitch,yaw,roll,'YXZ'));
      local.copy(basis).invert().multiply(rotation).multiply(basis);
      joint.quaternion.multiply(local);
    }

    // Let the eyes acquire the target first and recenter as the nose
    // catches up. Adjust this frame's gaze before the common lid and iris
    // solve. A camera redraw reuses the already adjusted frame.
    function orientEyes(gaze,kind,u){
      switch(kind){
        case 'inkpawLift': {
          const wrist=windowed(u,.15,.32,.53,.76);
          const offer=smooth(.37,.54,u),viewer=1-smooth(.77,.97,u);
          gaze[0]=mix(gaze[0],-.13*viewer,offer);
          gaze[1]=mix(gaze[1]*(1-.26*wrist),-.30*viewer,offer);
          break;
        }
        case 'inkpawTail': {
          const greet=windowed(u,.17,.39,.62,.88);
          gaze[0]*=1-.86*greet;
          gaze[1]=mix(gaze[1],-.18,greet);
          break;
        }
        case 'inkpawListen':
          gaze[0]*=1-.70*windowed(u,.14,.29,.80,.98);
          break;
        case 'look':
          gaze[0]*=1-.48*(windowed(u,.09,.24,.31,.42)+windowed(u,.50,.65,.82,.96));
          break;
        case 'inkpawLook':
          gaze[1]*=1-.39*windowed(u,.19,.41,.80,.95);
          break;
      }
    }

    function prepare(f,{lie,pillow,advance,yawn,wash,wipe,stretching,shield}){
      const state=f.state,act=state.act,age=f.t-(act?.t0??f.t);
      const heard=act?.kind==='inkpawListen' || act?.kind==='curious';
      const scent=act?.kind==='inkpawLook' || heard;
      const sniffAge=scent ? age-.09 : (f.t+1.28)%7.1-3.7;
      const excited=act?.kind==='inkpawTail'||act?.kind==='tail';
      const strength=(1-lie)*(1-wash)*(1-yawn)*(1-shield);
      // Do not launch an idle scent check in the middle of a performance.
      const sample=scent||(!act&&!state.scene&&!f.turn?.standing);
      const sniff=sample?(beat(sniffAge,.18,.14)+.84*beat(sniffAge,.47,.15))*strength:0;
      const offer=act?.kind==='inkpawLift' ? windowed(age/act.dur,.36,.53,.70,.92) : 0;
      const friendly=Math.max(state.rub||0,state.petting?1:0,
        windowed(f.t-(state.friendTapUntil??-10)+.85,.05,.32,1.26,2.1));
      const greeting=act?.kind==='inkpawTail' || act?.kind==='inkpawLift' ?
        windowed(age,0,.42,act.dur-.51,act.dur):0;
      const music=(f.link?.sway||0)*windowed((f.link?.count||0)%8,.7,1.9,4.75,6.9);
      const toy=K.shopItems.playPose;
      const play=toy ? .38+.24*toy.reach+.29*toy.cushion-.15*toy.gather : 0;
      const happy=Math.max(friendly,greeting,music,.7*stretching,play,f.link.smile);
      if(advance){
        // A planted wrist opens a passage for the plume as the hips
        // rise. A short lead-in keeps a surprise wake continuous.
        wakeLift+=((state.lying?.up?1:0)-wakeLift)*K.approach(33,f.dt);
        const wave=excited ? windowed(age,0,.28,act.dur-.32,act.dur):0;
        swish+=(wave-swish)*K.approach(16,f.dt);
        attention+=((state.curiousUntil>f.t ? 1 : 0)-attention)*K.approach(12,f.dt);
        // actingRight spans the whole groom, even before the paw lifts
        // and after it returns. Only the wipe should move the fringe.
        const reaching=state.scene?.kind==='push'||state.boardSlam!=null||K.shopItems.playPose||f.link.tap||f.link.pat||
          act?.kind==='oops'||f.actingLeft||(!wash&&act?.kind!=='groom'&&f.actingRight);
        playing+=((reaching?1:0)-playing)*K.approach(reaching?37:13,f.dt);
        hoist+=((state.boardSlam!=null?1:0)-hoist)*K.approach(34,f.dt);
        wag.step(Math.max(happy,.42*sniff),f.dt);
        pant.step(happy*strength*(1-f.space),f.dt);
        if(act&&!shield&&!wash&&!lie&&!f.mouse)orientEyes(f.gaze,act.kind,age/act.dur);
        // A keypress can interrupt the offer. Let the eyes travel back
        // down to the keyboard while the muzzle is still on its way.
        if(!act&&!state.scene&&offerLook.x>.04){
          const hold=smooth(.04,1,offerLook.x)*strength;
          f.gaze[0]=mix(f.gaze[0],-.13,hold);
          f.gaze[1]=mix(f.gaze[1],-.30,hold);
        }
        // Start each pant with a breath in. Excitement changes the cadence.
        breathPhase=pant.x>.015 ? (breathPhase+f.dt*(10.1+3.1*pant.x))%(2*Math.PI) : 0;
        offerLook.step(offer*strength,f.dt);
        breath+=((sniff>0?sniff:.04)-breath)*K.approach(22,f.dt);
      }
      const inquiry=heard ? windowed(age,.04,.34,.72,1.34) : 0;
      const tilt=act?.kind==='tilt' ? (act.side||1)*windowed(age/act.dur,.024,.25,.57,.94):0;
      // The snout projects farther than the common skull. Tip it towards
      // the active surface and let the nose lead two distinct scent checks.
      const cushion=f.state.lieAt==='board' ? lie:0;
      const support=Math.max(lie*pillow,cushion);
      // Rest the long jaw on folded wrists or raise it clear of the keys
      // and dish rim, including when a profile changes the skull size.
      const feeding=bowl?smooth(.13,.97,lie):0;
      const headGrowth=head.scale.x-1;
      const supportRise=Math.max(support,stretching,lie*(bowl?0:.52));
      // Settle the jaw into the folded paws once the weight has shifted.
      // The profile size correction already supports a longer muzzle.
      const cheek=(!bowl&&!bow)?smooth(.76,.99,lie)*pillow*(1-smooth(0,.14,Math.abs(headGrowth))):0;
      const sink=cheek*(cushion?.032:.016+.029*smooth(.06,.84,K.cat.art.rolling));
      // Draw the muzzle back over the leading shoulder on the broadest
      // part of each step. A larger skull needs a little more neck flexion.
      const {standing=0,yaw=0,lead=0}=f.turn||{};
      const bend=standing*Math.sin(yaw)**2;
      const growth=Math.max(0,headGrowth);
      const draw=(.036+.74*growth)*bend;
      // Ease the muzzle down under the weight of a tall hat or a
      // heavier skull as the shoulders rise to turn away.
      const duck=standing ? (K.cat.hatVisible ? .149 : .71*growth)*standing*smooth(-.38,.77,-Math.cos(yaw)) : 0;
      const upbow=bow ? .08+.43*growth : 0;
      const brace=!bowl ? (.048+upbow)*lie*(1-pillow)*(1-stretching):0;
      // A larger head grows above the brow as well as below the jaw.
      // Keep a comfortable neck when sitting. The turn already brings
      // the larger head forward over the shoulders as the feet lift.
      const settle=(.655+.25*hoist+3.45*Math.max(0,state.rubLift))*growth*(1-standing)*(1-lie);
      const lift=.02*(standing+bend)+.213*support+.007*smooth(.09,.82,K.cat.art.rolling)*support-sink+.358*stretching+.029*cushion+.232*feeding+brace-duck-settle+
        (headGrowth>0?.62:.28*(1-cushion))*headGrowth*supportRise;
      if(lift!==0){
        head.parent.getWorldQuaternion(parent).invert();
        point.set(.013*feeding-draw*Math.sin(yaw),lift,.013*feeding-draw*Math.cos(yaw));
        head.position.add(point.applyQuaternion(parent));
      }
      // Follow the paw up, then offer it to the viewer. The gaze returns
      // first and the heavier muzzle follows before the wrist lowers.
      const reply=offerLook.x*strength;
      const welcome=act?.kind==='inkpawTail'?windowed(age/act.dur,.13,.43,.66,.91)*strength:0;
      const inhale=Math.max(0,breath-.04)*strength;
      turn(head,-.178*reply-.073*welcome-.026*standing+(.079+.011*wash)*(1-lie)-.068*inhale+.026*music-.016*friendly-.079*cushion-.130*support-.027*feeding,
        .040*inhale-.51*lead-.113*reply,.052*inquiry+.019*music+.079*tilt-.038*reply-.061*welcome);
      if(feeding && headGrowth){
        // Keep the lower lip over the same biscuit when a custom muzzle
        // grows away from the neck pivot.
        lip.getWorldPosition(point).sub(head.getWorldPosition(axis));
        head.parent.getWorldQuaternion(parent).invert();
        head.position.addScaledVector(point.applyQuaternion(parent),-headGrowth*feeding/head.scale.x);
      }
      const girth=torso.morphTargetInfluences[torso.morphTargetDictionary.Girth];
      faceMorph(torso,'Ruff',bowl||bow?0:girth*windowed(lie,.66,.77,.91,.98));
      // Protect the eye just before the wrist reaches the brow.
      // Look down at the paw again before the two cleaning licks.
      f.blink=Math.max(f.blink,smooth(.57,.92,stretching),smooth(.09,.54,wipe));
    }

    function drape(f,{advance,lie,pillow,yawn,shield,wipe,stretching}){
      const act=f.state.act,age=f.t-(act?.t0??f.t);
      const sound=act?.kind==='ear' || act?.kind==='inkpawListen';
      const turnPhase=sound ? age/act.dur : -1;
      const swivel=windowed(turnPhase,0,.14,.22,.5)+.29*windowed(turnPhase,.36,.58,.64,.96);
      const glance=act?.kind==='look'?f.gaze[0]*windowed(age/act.dur,.015,.09,.79,.96):0;
      const beat=f.link?.beat||0;
      const hair=f.link?.sway||0;
      const headBasis=original.get(head).world;
      head.getWorldQuaternion(change).multiply(parent.copy(headBasis).invert());
      orientation.setFromQuaternion(change,'YXZ');
      const {x:pitch,y:heading,z:roll}=orientation;
      // Unwrap the yaw through a full turn before applying either spring.
      const yaw=heading+2*Math.PI*Math.round((pendulum.x.y-heading)/(2*Math.PI));
      point.set(pitch,yaw,roll);
      if(fresh){
        pendulum.set(point);
        tipLag.set(point);
      }else if(advance){
        pendulum.step(point,f.dt);
        tipLag.step(pendulum.x,f.dt);
      }
      const settled=lie*(.61+.39*pillow);
      if(advance)brushed=Math.max(wipe,brushed-3.9*f.dt);
      const resting=smooth(.64,.97,lie);
      const crease=clamp(f.cross||0,0,1)*(1-lie);
      const rising=f.state.lying?.up && !bowl && !bow;
      // Clear the forward-reaching wrists before the head comes down
      // between them. Keep the position through a wake or interruption.
      const space=bowl?.070:bow?.252:0;
      const clearance=mix(-.075,space,lie);
      const offer=act?.kind==='inkpawLift' ? windowed(age,0,.34,1.42,1.85):0;
      // Open the folds briefly as the wrists step off the keys, then
      // gather the feathering above the moving paws. The ends still lag.
      const stride=f.turn?.standing||0;
      const opening=3.25-1.42*smooth(0,1,Math.abs(f.turn?.yaw||0));
      const fan=stride*(.52*(1-stride)+.04*Math.abs(f.turn?.lead||0));
      const folded=Math.max(.715*stride*(.76+.24*stride),smooth(.012,.945,lie)*(bowl?.75:1),
        .21*shield,.35*offer,smooth(.12,.98,wipe)*.23);
      const pressed=f.paws.L.down || f.paws.R.down;
      // A queued wake-up key may already be up on the physical keyboard.
      // Follow the wrist until it leaves the cap, not the earlier OS event.
      const released=Math.max(f.state.lastKeyUp,f.paws.L.releasedAt??-Infinity,f.paws.R.releasedAt??-Infinity);
      const waiting=f.paws.L.riseKey || f.paws.R.riseKey;
      const stepIn=waiting ? 1-smooth(.01,.23,lie) : 0;
      const echo=pressed?1:Math.max(stepIn,1-smooth(.15,.34,f.t-released));
      if(advance)typing+=(echo-typing)*K.approach(echo>typing?54:10,f.dt);
      // The supporting wrist rolls under the left fringe while the
      // opposite paw reaches. Gather it, then let it fall only after the
      // shoulder has unloaded. A second click can reverse this motion.
      const holding=f.mouse || f.state.mouseDown;
      if(advance)grip=clamp(grip+(holding?f.dt/.14:-f.dt/.32),0,1);
      const follow=smooth(0,.76,grip),upright=1-smooth(.06,.38,lie);
      // The tail lifts the long locks first. Let them settle a few frames
      // behind the departing plume instead of falling straight through it.
      if(advance)tailSweep=Math.max(f.space,tailSweep+(f.space-tailSweep)*K.approach(20,f.dt));
      for(const ear of ears){
        const {sign,mesh,joints,supports}=ear;
        const size=joints[0].scale.x*head.scale.x;
        // Long folds hang to the desk already. Take up extra length
        // from a custom ear or skull in the waves below the cheek.
        const fullness=.15*(1-Math.exp(-4*Math.max(0,size-1)));
        const passing=sign>0 && rising ? windowed(lie,.34,.56,.79,.99):0;
        const parting=(.462+.21*passing)*Math.max(0,1-head.scale.x)*smooth(.68,1,size);
        if(size>1)joints[0].scale.setScalar((1+fullness)/head.scale.x);
        const side=act?.side ?? 1;
        // Turn towards the sound on one side. A visual scan has a much
        // smaller cue, in the direction the eyes moved before the snout.
        const cue=swivel*(sign===side?(act?.kind==='ear'?1.64:1):.23)+.52*Math.max(0,sign*glance);
        if(advance){
          let goal=cue;
          for(const spring of ear.swivel)goal=spring.step(goal,f.dt);
        }
        // Turn the near pinna towards the sound before stepping around.
        // Let the longer folds trail behind the ear opening.
        const lead=clamp((f.turn?.lead||0)*5,-1,1);
        const alert=lead*(sign===-Math.sign(lead)?1:.24);
        // The leading wrist sweeps the fringe back as the dog reaches.
        // The carried locks take a moment longer to fall back into place.
        const hand=f.paws[sign<0?'L':'R'];
        const carry=sign>0?follow*upright:0;
        // As the mouse approaches the keyboard, the near wrist rotates
        // under the long fringe. Let that lock trail back and out.
        const offset=K.mouseProp.offset;
        const brush=sign<0?follow*upright*smooth(-.03,.075,offset.x)*smooth(.05,.19,-offset.z)*
          (.35+.65*smooth(1,1.24,size)):0;
        // The thick middle of the plume rises past the fringe before
        // the tip lands. Let longer ears clear those two joints early.
        const risingLock=sign>0 && rising ? windowed(lie,.003,.076,.63,.81):0;
        const tailLift=sign>0?Math.max(smooth(.012,.39,tailSweep)*upright,1.02*risingLock):0;
        const fringe=tailLift*smooth(.71,.99,size);
        const counter=sign<0?.054*smooth(.005,.070,tailSweep)*upright*smooth(0,.14,heading):0;
        const plumeTop=tailLift ? tailLift*(.34*fullness+Math.max(
          feather[2].getWorldPosition(point).y+.285,feather[3].getWorldPosition(axis).y+.224)) : -Infinity;
        const curtain=sign>0 ? swish*upright : 0;
        const drag=sign<0 ? follow*upright : 0;
        // The rim sits behind the keys. Swing the trailing lock behind
        // the wrist before it arrives, then release it over the elbow.
        const rim=sign<0?smooth(0,.82,f.link.tap):0;
        const risingMeal=sign<0 && bowl && f.state.lying?.up ? 1.8*lie*(1-lie):0;
        const gathered=Math.max(folded,.22*carry,(.235+.25*fullness)*fringe,
          .18*playing,.28*hoist,.19*curtain,.128*drag,.24*crease);
        const mouse=holding?(sign>0?1.39:.82)*upright:1.39*carry;
        // Even a short reach rolls the supporting wrist under the opposite
        // ear. Fan both fringes slightly until the shoulders settle.
        const active=hand.down?1:Math.max(hand.riseKey?1.14*stepIn:0,.60*echo*Math.max(.25,f.paws.L.edgeLoad||0,f.paws.R.edgeLoad||0));
        // As the shoulders rise, the right wrist rolls out under the ear.
        // Fan that fringe before the paw plants, then follow the mouse.
        const unroll=sign<0 && rising ? (holding?1.68:1.39)*4*lie*(1-lie):0;
        // A stepping wrist passes the near fringe before the muzzle
        // drops. Let the far ear stay down until the next weight shift.
        const step=sign<0 && !bow ? .66*windowed(lie,.046,.17,.39,.57) : 0;
        const reach=Math.max(step,unroll,risingMeal,mouse,active,1.01*playing,.65*smooth(0,.7,stride),.81*wipe,.88*offer,.39*hair);
        // Keep a wide sweep open through the first part of wrist return.
        const release=mix(7.1,4.5,smooth(.91,1.09,ear.sweep));
        if(advance)ear.sweep+=(reach-ear.sweep)*K.approach(reach>ear.sweep?44:release,f.dt);
        const compact=smooth(.01,.16,1-head.scale.x);
        const repose=resting*(bow ? .20-(sign<0?.166:.036)*compact:bowl?.024:.026);
        const easing=sign>0 && !bowl && !bow ?
          (.094*smooth(1.31,1.65,size)+.070*compact*smooth(.98,1.28,size))*windowed(lie,.16,.4,.8,.98)*(rising?0:1):0;
        // Clear the supporting wrist with the outside of each long
        // ear before lowering the jaw. The nearer lock swings forward
        // over the tail as the chest comes down, then opens again.
        const falling=!bowl && !bow ? windowed(lie,.08,.29,.58,.78) : 0;
        const forwardFold=falling*smooth(.966,1.109,size+.073*compact);
        const sweep=forwardFold*(1-smooth(1.05,1.16,head.scale.x));
        // During a bow the right wrist rolls through the longer fringe
        // twice, first under the jaw and again as the foot plants.
        const bowFan=bow && sign<0 ? .45*fullness*smooth(.03,.30,lie) : 0;
        const bat=sign>0 ? (K.shopItems.playPose?.reach||0)*(.07+fullness) : 0;
        // Part the heavy fringe over the outer seam of the dressed
        // shoulder. Keep the root fixed and leave room for a folded paw.
        const seam=.074*smooth(0,1,K.cat.outfit.fit)*(1-.52*lie);
        const spread=seam+.37*bat+bowFan+counter-.117*risingLock-.65*fullness*attention+.114*sweep
          -(rising && sign>0 ? .119 : .046)*compact*forwardFold+easing-.061*curtain-.034*drag-repose+(.03+.045*typing)*tailLift+
          .086+.024*brush+fan*(1+opening*fullness)+clearance+.014*(1-lie)+.145*ear.sweep+
          (bowl&&sign<0?(.026+.085*compact)*lie:0)+.077*yawn+.116*shield+.235*settled+
          .085*stretching+(sign>0 ? (.16-.38*fullness)*wipe : .44*fullness*wipe)+parting-fullness*(.22+.3*ear.sweep);
        // The heavy left lock lags behind a sudden keystroke. Keep its
        // lower waves forward of the tail as the cheek springs upright.
        const releaseLock=sign>0?smooth(1.09,1.49,size)*Math.max(0,brushed-wipe)*typing:0;
        const sway=.022*beat+.018*hair*Math.sin(2*Math.PI*(f.link?.count||0)-.72);
        // The root follows the skull. The heavy ends remain closer to
        // vertical, swing past a sudden stop and settle with a second delay.
        for(let i=0;i<3;i++){
          const joint=joints[i],u=i*.5;
          const lag=i===2?tipLag.x:pendulum.x;
          // The headphone pad holds the pinna against the head but
          // leaves the free folds below it to carry the movement.
          const held=f.link?.phones && i===0;
          const listening=ear.swivel[i].x*upright*(1-shield)*(held?.22:1);
          const x=(.055+.09*typing)*tailLift-(sign>0 ? .326*forwardFold : 0)+.105*curtain+.056*playing+.202*hoist+.218*rim+
                  .031*drag-.092*crease*ear.sweep+
                  .42*(1-u)*pitch-(.15*pitch+.05)*stride+.087*ear.sweep+.125*typing-.30*releaseLock+clamp(lag.x-pitch,-.48,.48)*(.45+.16*u)
                  +.12*carry+.054*brush-.072*listening-(bowl?.057:.17)*settled-.046*(1-lie)+.058*yawn*(1-u)+(bow?.089*lie:0)+sway;
          const y=heading+clamp(lag.y-yaw,-.61,.61)*(.46+.33*u)+sign*(.049*(1-lie)+.18*listening+.081*wipe)
                  -.293*alert*(1-u);
          const z=sign*((spread+.16*releaseLock+.117*listening)*(1+.36*u)+.06*settled*u)+(held?.81:.21)*(1-u)*roll+
                  clamp(lag.z-roll,-.46,.46)*(.54+.38*u)+sway*(1+u);
          target.setFromEuler(orientation.set(x,y,z,'YXZ')).multiply(original.get(joint).world);
          joint.parent.getWorldQuaternion(parent);
          joint.quaternion.copy(parent.invert()).multiply(target);
        }
        const tip=joints[2];
        faceMorph(mesh,'Tuck',gathered);
        faceMorph(mesh,'Part',Math.max(0,(K.cat.proportions.eyes-1)/.3)+Math.max(0,(joints[0].scale.x-1)/.2));
        // At rest gravity lets the gathered feathering down first.
        // The signed Drape key then eases the landing across both
        // support planes, including the higher edge of the keyboard.
        let amount=-resting*(bow?.19:bowl?.28:1);
        {
          tip.updateWorldMatrix(true,false);
          let lift=0;
          for(let pass=0;pass<3;pass++){
            lift=0;
            for(const support of supports){
              point.lerpVectors(support.rest,support.tuck,gathered)
                .addScaledVector(support.drape,amount).applyMatrix4(tip.matrixWorld);
              const supportY=Math.max(plumeTop,K.keyboard.surfaceAt(point.x,point.z)+.010);
              lift=Math.max(lift,supportY-point.y);
            }
            if(!lift || amount===1 || pass===2)break;
            amount=Math.min(1,amount+lift/.19);
          }
          if(lift>0){
            // Raise the fold and tip together so the supporting hairs fan
            // across the desk instead of crossing the keyboard or wrist.
            for(let i=1;i<3;i++){
              const joint=joints[i];
              joint.parent.getWorldQuaternion(parent).invert();
              joint.parent.getWorldScale(point);
              joint.position.add(axis.set(0,lift*(i===1?.64:.36),0).applyQuaternion(parent).divide(point));
            }
          }
        }
        mesh.morphTargetInfluences[mesh.morphTargetDictionary.Drape]=amount;
      }
    }

    // A spaniel carries the tail below its back. Orient each of its five
    // bones in world space so leaning on a key doesn't swing the plume
    // through the thigh. The shared contact solver takes over from here.
    const sky=V(0,1,0),bindTip=req('TailContact').getWorldPosition(V());
    const segments=feather.map((joint,i)=>{
      const end=i===4?bindTip:original.get(feather[i+1]).at;
      const direction=V().subVectors(end,original.get(joint).at);
      const length=direction.length();
      return {joint,length,direction:direction.normalize(),height:end.y};
    });
    const brush=req('Tail');
    const floor=[.193,.181,.165,.131,.063];
    const down=[.303,.275,.211,.165,.111];
    const raised=[.168,.226,.259,.274,.259];
    function tail(f,{lie,curl,boardRest,stretching,standing,atBowl}){
      bowl=atBowl;
      if(!f.state.lying?.up)bow=f.state.scene?.kind==='stretch';
      // Keep a full plume between the low and high points of a bow.
      // Compress just the inner bend when the tip presses Space.
      const slots=brush.morphTargetDictionary,keys=brush.morphTargetInfluences;
      if(bow){
        faceMorph(brush,'Crouch',lie*(1-stretching));
      }
      const posed=keys[slots.Reach]+keys[slots.Loaf]+keys[slots.Crouch]+keys[slots.BoardRest]+keys[slots.SideRest];
      const touch=smooth(0,.85,f.space);
      faceMorph(brush,'Coil',(1-posed)*(1-touch)*(1-.10*f.thump));
      faceMorph(brush,'Press',keys[slots.Plume]*.45*smooth(.01,.78,f.space));
      const act=f.state.act,phase=act?.kind==='tail' ? (f.t-act.t0)/act.dur : 0;
      // On waking to a pat, clear the hock before opening into a wag.
      const mood=clamp(wag.x,0,1)*(1-smooth(.08,.54,lie));
      const wait=act?.kind==='inkpawTail' ? .38:1;
      const music=f.link?.beat||0;
      // Start at the root and quiet the faster wag as the tip nears
      // the key. A sniff can coincide with either half of the swing.
      // The stroke begins quadratically. Fade the fast wag through its
      // first two percent and use the trailing sweep on the way back.
      const reach=Math.min(1,Math.sqrt(50*Math.max(f.space,tailSweep)));
      const show=swish*(1-smooth(0,.32,f.space))*(1-lie)*(1-standing);
      const wagAmp=wait*mood*.237*(1-.70*reach*(1.5-.5*reach))*(1-.80*smooth(.12,.48,f.space));
      const low=lie*(1-stretching);
      const step=(1-low)*standing;
      root.getWorldQuaternion(change);
      const settle=(1-lie)*(1-standing);
      const springBack=.24*(1-Math.exp(-11.8*f.space))+.20*f.space+.085*smooth(.15,.56,f.space);
      const heading=orientation.setFromQuaternion(change,'YXZ').y+.55*boardRest*lie-.23*curl+(.34-springBack)*settle;
      const base=feather[0];
      base.getWorldPosition(point);
      // A long reach draws the pelvis towards the keys. Let the tail
      // continue out through the back of the coat before banking sideways.
      const back=.157*(1-lie)*(1-standing)*smooth(-.74,-.45,point.z)+.099*f.thump+.043*stretching;
      // Follow the pelvis back around the hock. Use the raw support spring
      // so both a keyboard wake and a slower voluntary rise keep the same arc.
      const horizontal=clamp(f.lie,0,1);
      const swingBack=atBowl || bow ? 0:(1-horizontal**5)*smooth(.025,.42,horizontal);
      base.parent.getWorldQuaternion(parent).invert();
      axis.set(0,0,-mix(.142,.045,f.space)*(1-lie)).applyQuaternion(change);
      // Open the root a little when the flank rolls towards the plume.
      // The board supports the wrists higher than the desk. Keep
      // the lower curl closer to the flank until the hips settle.
      const hip=.051*windowed(horizontal,.19,.34,.495,.693)
        -.085*boardRest*windowed(horizontal,.04,.22,.47,.74)
        +wakeLift*(.041+.052*smooth(.18,.42,curl))*windowed(horizontal,.50,.59,.73,.86)
        -.039*wakeLift*(1-boardRest)*(1-smooth(.26,.37,curl))*windowed(horizontal,.25,.385,.57,.66);
      const curlBack=.255*wakeLift*(1-boardRest)*windowed(horizontal,.18,.32,.54,.72);
      axis.x-=(.066-.045*smooth(.08,.43,curl)-hip)*swingBack;
      axis.z-=back;
      base.position.add(axis.applyQuaternion(parent));
      let h=point.y;
      const elevation=h-.54;
      for(let i=0;i<segments.length;i++){
        const {joint,length,direction,height}=segments[i];
        const t=f.t-i*.053;
        const flick=Math.sin(Math.PI*phase)*Math.sin(2*Math.PI*phase-.15*i);
        const swing=(.049*Math.sin(3.65*t)+.032*Math.sin(2.34*t)+
          wagAmp*Math.sin(10.3*t-.36)+.072*music+.28*flick);
        const wave=swing*(1-.86*low)*(.68+i*.155);
        // Swing the heel first and curl the tip close to the moving hock.
        const unfurl=show*(-.29+.16*i);
        const arc=heading+wave+unfurl+(.11-.15*i)*step+.07*low*Math.sin(t*2)+.78*stretching-
          swingBack*(1.40*(1+(.05+.24*boardRest)*(i-2))+curlBack*smooth(0,2,i));
        const free=height+.64*elevation+raised[i]*(stretching+.45*mood+.19*music+.16*flick);
        // Lift through the return arc before crossing the row behind Space.
        // As the desk tap releases, the feathering trails the last joint.
        const clearance=.252*smooth(.3,.82,f.space)+.104*f.thump*(1-f.space);
        const quiet=down[i]+.026*mood;
        const hang=mix(free+.072*(i/4)**2,quiet,.95*settle*(1-.86*mood)*(1-f.space));
        const dance=show*(.18+.144*Math.sin(10.5*t+.13))*(i/4)**1.4;
        const targetY=mix(hang+clearance*(i/4)**2+dance,floor[i],low);
        const dy=clamp((targetY-h)/length,-.87,.87);
        axis.copy(direction).applyAxisAngle(sky,arc);
        point.copy(axis);point.y=0;
        point.setLength(Math.sqrt(1-dy*dy));point.y=dy;
        rotation.setFromAxisAngle(sky,arc);
        change.setFromUnitVectors(axis,point).multiply(rotation);
        target.copy(change).multiply(original.get(joint).world);
        joint.parent.getWorldQuaternion(parent);
        joint.quaternion.copy(parent.invert()).multiply(target);
        h+=length*dy;
      }
    }

    // Lift outside the long muzzle. Brush the brow and cheek with the
    // inside of the forefoot, then lick that edge clean before landing.
    const wipeAt=u=>windowed(u,.194,.378,.425,.62);
    const lickOffset=u=>u-(u<.705?.65:.76);
    function washYaw(u){
      return -(1.55-.033*windowed(u,.20,.35,.45,.59))*windowed(u,.019,.163,.85,.985);
    }
    function washPitch(u){
      return 1.81+.62*windowed(u,.192,.343,.46,.60);
    }
    function groom(out,u,wipe){
      const up=windowed(u,.190,.256,.305,.372);
      const down=windowed(u,.432,.497,.538,.613);
      const brow=windowed(u,.243,.350,.441,.516);
      const clean=smooth(.514,.616,u);
      const brush=windowed(u,.283,.365,.476,.529);
      const grow=Math.max(0,head.scale.x-1);
      const reach=.33*(1-smooth(.103,.232,u))+.25*smooth(.809,.93,u);
      // Slide down the rounded brow before lifting clear of the nose.
      const stroke=windowed(u,.369,.437,.443,.51);
      out.x+=.023*stroke;
      out.y-=.046*stroke;
      out.z-=.039*stroke;
      out.x+=.068+.235*wipe+.006*clean+.069*up+.076*down+.018*brow+grow*(.32*up+.37*down+.012*brow);
      out.y+=.021+.07*wipe+.073*brow-.14*clean;
      out.z+=.20+.115*smooth(0,.52,wipe)-.142*wipe-.124*brush+.107*up+.118*down+
        .043*clean-.019*brow+reach+grow*(.53*up+.42*down-.004*brow);
      return true;
    }

    // Shape the existing tongue only once, when the first dish arrives.
    // It sweeps out in front of the lip and rolls back into the water.
    // The tip retains the shared contact point and ripple timing.
    function lap(lick){
      const {position:p,color}=lick.geometry.attributes;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const u=(y+1)*.5;
        const channel=(1-smooth(0,.19,Math.abs(x)))*windowed(u,0,.21,.65,.96);
        const curl=Math.sin(Math.PI*u)**1.5;
        p.setXYZ(i,x*(.75+.55*u),y,z-2.02*curl+.16*channel);
        const shade=.82+.12*u-.22*channel-.115*z;
        color.setXYZ(i,.97*shade,.36*shade,.44*shade);
      }
      lick.scale.x=.046;
      lick.scale.z=.014;
    }

    function finish(f,pose){
      drape(f,pose);
      if(pose.advance)gape=Math.max(pose.yawn,gape-5.8*f.dt);
      const {act,scene}=f.state;
      // Relax the digits as the upturned paw is offered. The shared
      // flight weight remains zero on contact, even during a short reach.
      if(act?.kind==='inkpawLift'){
        const curl=offeredPaw.morphTargetDictionary.ToeCurl;
        const open=windowed((f.t-act.t0)/act.dur,.34,.53,.64,.75);
        offeredPaw.morphTargetInfluences[curl]*=1-.74*open;
      }
      // A short nose lick after a scent check or the last mouthful.
      // Let the stroke finish even when the dish has already gone.
      const sniff=act?.kind==='inkpawLook' && f.t-act.t0>act.dur*.58;
      const morsel=scene?.kind==='chew' && scene.readyAt!=null && f.t-scene.t0>scene.dur-.34;
      const cue=sniff?act.t0:morsel?scene.t0:-Infinity;
      if(pose.advance && cue>tasted)tasted=f.t;
      const age=f.t-tasted;
      const tasting=windowed(age,0,.118,.353,.476);
      const reach=windowed(age,.038,.157,.315,.453);
      const sweep=windowed(age,.149,.249,.265,.361);
      const pulse=.5-.5*Math.cos(breathPhase);
      const joy=clamp(pant.x,0,1)*(1-pose.lie)*(1-pose.wash)*(1-pose.yawn);
      faceMorph(nose,'Sniff',Math.max(breath,.28*joy*(1-pulse))*(1-tasting));
      const opening=Math.max(.445*tasting,pose.opening,(.415+.135*pulse)*joy)*(.834+.166*gape);
      const frown=clamp(f.cross||0,0,1)*(1-opening)*(1-pose.lie)*(1-pose.wash);
      faceMorph(mouth,'Frown',frown);
      faceMorph(skull,'Frown',frown);
      faceMorph(mouth,'Open',opening);
      faceMorph(skull,'Open',opening);
      const yawn=opening*smooth(.18,.89,gape);
      faceMorph(skull,'Yawn',yawn);
      faceMorph(mouth,'Yawn',yawn);
      const wide=smooth(.34,.96,gape);
      faceMorph(tongue,'Yawn',wide);
      faceMorph(tongue,'Reach',reach*(1-sweep));
      faceMorph(tongue,'Lick',reach*sweep);
      // When a pat interrupts the lick, bring the tongue down before
      // draping it over the chin for a happy pant.
      const freeTip=(1-windowed(age,0,.038,.45,.60))*(1-smooth(0,.32,gape));
      // Let the tongue follow the jaw by about a sixteenth of a second.
      const loll=freeTip*smooth(.20,.89,joy)*(.94-.06*Math.cos(breathPhase-.73));
      const drapeAmount=wide+loll;
      faceMorph(tongue,'Lift',4*drapeAmount*(1-drapeAmount));
      faceMorph(tongue,'Loll',loll);
      tongue.visible=loll>.05 || wide>.01 || reach>.02;
      nose.material.map=skull.material.map;
      lids ??= head.children.filter(o=>o.morphTargetDictionary?.Doze!==undefined);
      for(const lid of lids)lid.material.color.setHex(0x53141d);
      for(const [eye,iris] of eyes)eye.visible=iris.visible;
      fresh=false;
    }

    // Project the shoulder and the rolled hood onto the nine support
    // planes in the ear frame. All planes have unit slope along 'out'.
    const out=V(),up=V(),forward=V(),furPoint=V(),delta=V(),back=new THREE.Matrix3();
    const envelope=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
      .map(([a,b])=>({a,b,axis:V()}));
    // Each section of the wavy fringe has identical skin weights. Blend
    // its joints once per section and reuse the inverse for its inner fold.
    function sections(mesh){
      const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
      const rows=new Map();
      for(let i=0;i<position.count;i++){
        const id=skinIndex.array.subarray(4*i,4*i+4),w=skinWeight.array.subarray(4*i,4*i+4);
        const key=id.join()+'/'+w.join();
        if(!rows.has(key)){
          const joints=[];
          for(let j=0;j<4;j++)if(w[j]){
            const bone=mesh.skeleton.bones[id[j]];
            const bind=mesh.skeleton.boneInverses[id[j]].clone().multiply(mesh.bindMatrix);
            joints.push({bone,bind,weight:w[j]});
          }
          rows.set(key,{joints,indices:[],slide:V()});
        }
        rows.get(key).indices.push(i);
      }
      return {rows:[...rows.values()],push:new Float32Array(position.count),
        gaps:envelope.map(()=>new Float32Array(position.count))};
    }
    const posed=[],blend=new THREE.Matrix4(),jointPose=new THREE.Matrix4();
    function drapeOutfit(cloth,hood){
      if(!cloth){
        for(const {mesh} of ears)mesh.morphTargetInfluences[mesh.morphTargetDictionary.Shoulder]=0;
        return;
      }
      cloth.updateWorldMatrix(true,false);cloth.updateMatrixWorld(true);
      // The keyboard support pass may have just translated the last two
      // joints. Resolve that lift even on ticks skipped by the renderer.
      head.updateWorldMatrix(true,true);
      let count=0;
      for(const panel of [cloth,hood])if(panel){
        for(let i=0;i<panel.geometry.attributes.position.count;i++){
          panel.boneTransform(i,posed[count]??=V()).applyMatrix4(panel.matrixWorld);
          count++;
        }
      }
      for(const ear of ears){
        const {sign,mesh,layer}=ear;
        const {rows,push,gaps}=ear.folds??=sections(mesh);
        forward.setFromMatrixColumn(head.matrixWorld,2).normalize();
        out.setFromMatrixColumn(head.matrixWorld,0).normalize().multiplyScalar(sign).addScaledVector(forward,.67).normalize();
        up.setFromMatrixColumn(head.matrixWorld,1);
        forward.crossVectors(out,up).normalize();
        up.crossVectors(forward,out);
        for(const plane of envelope){
          plane.axis.copy(out).addScaledVector(up,plane.a).addScaledVector(forward,plane.b);
          plane.limit=-Infinity;
          for(let i=0;i<count;i++)plane.limit=Math.max(plane.limit,posed[i].dot(plane.axis));
        }
        const {attributes:{position},morphAttributes,index}=mesh.geometry,weights=mesh.morphTargetInfluences;
        for(const {joints,indices,slide} of rows){
          blend.elements.fill(0);
          for(const {bone,bind,weight} of joints){
            jointPose.multiplyMatrices(bone.matrixWorld,bind);
            for(let j=0;j<16;j++)blend.elements[j]+=weight*jointPose.elements[j];
          }
          slide.copy(out).applyMatrix3(back.setFromMatrix4(blend).invert());
          for(const i of indices){
            furPoint.fromBufferAttribute(position,i);
            for(let k=0;k<weights.length-1;k++)if(weights[k])
              furPoint.addScaledVector(delta.fromBufferAttribute(morphAttributes.position[k],i),weights[k]);
            furPoint.applyMatrix4(blend);
            let d=Infinity;
            for(let j=0;j<envelope.length;j++){
              const {axis,limit}=envelope[j];
              d=Math.min(d,gaps[j][i]=limit-furPoint.dot(axis));
            }
            push[i]=d<-.18?0:(.5*(d+.025+Math.hypot(d+.025,.11))+.12*Math.max(0,d))*smooth(-.18,-.06,d);
          }
        }
        // A long triangle straddling two different tangents can cut
        // through a sleeve even when its three vertices clear the cloth.
        // Move the fold to the nearest common separating plane.
        for(let i=0;i<index.count;i+=3){
          const a=index.array[i],b=index.array[i+1],c=index.array[i+2];
          let plane,best=Infinity;
          for(const gap of gaps){
            const d=Math.max(gap[a]-push[a],gap[b]-push[b],gap[c]-push[c]);
            if(d<best){best=d;plane=gap;}
            if(best<-.008)break;
          }
          if(best<-.008)continue;
          push[a]=Math.max(push[a],plane[a]+.008);
          push[b]=Math.max(push[b],plane[b]+.008);
          push[c]=Math.max(push[c],plane[c]+.008);
        }
        for(const {indices,slide} of rows)for(const i of indices)
          layer.setXYZ(i,slide.x*push[i],slide.y*push[i],slide.z*push[i]);
        layer.needsUpdate=true;
        weights[mesh.morphTargetDictionary.Shoulder]=1;
      }
    }

    function reset(){
      tasted=-Infinity;brushed=0;
      fresh=true;
      bowl=bow=false;
      for(const ear of ears){
        ear.sweep=0;
        for(const spring of ear.swivel)spring.set(0);
      }
      offerLook.set(0);breathPhase=0;
      wag.set(0);pant.set(0);pendulum.set(point.setScalar(0));tipLag.set(point);
      gape=swish=attention=hoist=playing=breath=typing=grip=tailSweep=wakeLift=0;
    }

    // The outer hind paw passes around the broad folded forearm.
    return {prepare,drapeOutfit,tail,groom,wipeAt,lickOffset,washYaw,washPitch,lap,finish,reset,paintProfile,hockArc:.28};
  };

  function paintProfile(image,tiles,palette){
    // Choose pigments from the painted spaniel swatches. Blending in the
    // existing markings keeps the narrow blaze, cheek freckles, toe ink
    // and highlights on a custom-coloured dog.
    const rgb=key=>palette[key]&&new THREE.Color(palette[key]).toArray().map(c=>255*c);
    const fur=rgb('fur'),light=rgb('light'),paw=rgb('paw'),pads=rgb('pad'),nose=rgb('nose');
    const fringe=rgb('point')||fur,inside=rgb('inner'),accent=rgb('tabby');
    const brindle=palette.stripes ? accent||[135,92,64] : null;
    const pixels=image.data;
    for(const [name,[x,y,w,h]] of Object.entries(tiles)){
      if(/^(Eye|Iris|Lash|Mouth|Tongue)/.test(name))continue;
      const planum=name.startsWith('Nose');
      const sole=/^(Paw pads|Hind pads)/.test(name);
      const glove=sole||/^(Foreleg|HindPaw|Foot)\./.test(name);
      const face=name==='Head',ear=name.startsWith('Ear.'),coat=ear?fringe:fur;
      const stream=brindle && /^(Torso|Haunch\.[RL]|Foreleg\.[RL]|Tail)$/.test(name);
      const pigment=glove?paw:light;
      const sign=name==='Ear.L'?1:-1;
      for(let row=-3;row<h+3;row++)for(let col=-3;col<w+3;col++){
        const i=4*((y+row)*image.width+x+col);
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        const pad=sole && g<134;
        if(planum||pad){
          const dye=planum?nose:pads;
          if(!dye)continue;
          const glint=planum?.86*Math.max(0,g-64):0;
          for(let k=0;k<3;k++)pixels[i+k]=dye[k]*(.48+.52*r/(pad?153:135))+.41*(g-(pad?62:34))+glint;
          continue;
        }
        const pale=smooth(121,175,g)*smooth(62,107,b);
        const shadow=face?smooth(75,150,r):smooth(62,132,r);
        const u=clamp(col/(w-1),0,1),v=clamp(row/(h-1),0,1);
        const lining=ear && inside?smooth(.16,.33,sign*(.5-u))*(1-smooth(.74,.97,v)):0;
        const curl=ear && accent?(1-smooth(32,52,g))*.80:0;
        // Optional brindling follows the direction of the guard hairs.
        // Taper it before each panel seam and leave the stockings intact.
        let streak=0;
        if(stream){
          const flow=32*v+2.5*Math.sin(u*6.283)+.8*Math.sin(v*14+u*12);
          const fade=smooth(0,.11,Math.min(u,1-u,v,1-v));
          streak=.66*fade*smooth(.36,.92,Math.cos(flow));
        }
        for(let k=0;k<3;k++){
          const old=pixels[i+k];
          let base=coat?coat[k]*(.36+.64*r/195)+.15*(g-76):old;
          if(lining)base=mix(base,inside[k]*(.4+.6*r/195),lining);
          if(streak)base=mix(base,brindle[k]*(.4+.6*r/195),streak);
          const c=pigment?pigment[k]+.78*(g-205):old;
          const hair=mix(old,mix(base,c,pale),shadow);
          pixels[i+k]=curl?mix(hair,accent[k]*(.18+.56*r/170),curl):hair;
        }
      }
    }
    return true;
  }
})();
