'use strict';

// Decorative stickers carry only artwork and positions in the scene.
K.createTransientArt = function createTransientArt({state, clock}) {
  const {scene, cat, V} = K;
  const particles = new Set();
  const head = V();
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = n => { const u = clamp(n); return u * u * (3 - 2 * u); };
  const allowed = new Set(['anger','bang','dust','heart','check','card','marks','sweat','note','quaver','semiquaver','crotchet','bell']);

  function makeSprite(map, layer, depthTest = false) {
    const material = new THREE.SpriteMaterial({map, transparent:true, depthTest, depthWrite:false});
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = layer;
    return sprite;
  }

  function fxSprite(kind, layer) {
    // Sparks originate at the point of contact. From behind, the body
    // can hide that spot. Expression stickers and notes stay readable.
    return makeSprite(K.fxTexture(allowed.has(kind) ? kind : 'dust'), layer, kind === 'bang');
  }

  function removeSprite(sprite) {
    sprite.parent?.remove(sprite);
    sprite.material.dispose();
  }

  function effect(kind, position, duration, width, velocity, layer) {
    if (!(duration > 0 && width > 0)) return;
    const sprite = fxSprite(kind, layer);
    sprite.position.copy(position);
    sprite.scale.setScalar(width * .56);
    scene.add(sprite);
    particles.add({kind, sprite, born:clock(), duration, width, origin:position.clone(), velocity:velocity.clone()});
  }

  function snore(t) {
    state.nextZ = t + 1.3;
    const sprite = makeSprite(K.labelTexture('Z','z').tex, 40);
    cat.head.getWorldPosition(sprite.position);
    sprite.position.add(head.set(.45, .55, 0));
    sprite.material.opacity = 0;
    scene.add(sprite);
    particles.add({kind:'sleep',sprite,born:t,duration:2.6,width:.17,origin:sprite.position.clone()});
  }

  function updateStickers(t) {
    for (const stamp of particles) {
      const age = Math.max(0, t - stamp.born), u = age / stamp.duration;
      const {kind, sprite, origin, width} = stamp;
      const interrupted = (kind === 'sleep' && !state.asleep) || (kind === 'heart' && state.cross);
      if (interrupted && stamp.fadeAt === undefined) stamp.fadeAt = t;
      const fade = stamp.fadeAt === undefined ? 1 : 1 - ease((t-stamp.fadeAt)/.12);
      if (u >= 1 || fade === 0) {
        removeSprite(sprite);
        particles.delete(stamp);
        continue;
      }
      sprite.position.copy(origin);
      let scale, opacity;
      if (kind === 'sleep') {
        sprite.position.x += age * .12 + Math.sin(2.4 * age) * .085;
        sprite.position.y += age * .32;
        scale = width + age * .078;
        opacity = ease(age / .3) * ease((stamp.duration - age) / .58);
      } else {
        sprite.position.addScaledVector(stamp.velocity, age);
        const dust = kind === 'dust';
        const bang = kind === 'bang';
        const expansion = dust ? .57 + .92 * u : bang ? .52 + .71 * ease(u / .28) : .62 + .38 * ease(u / .17);
        scale = width * expansion;
        opacity = dust ? .9 * (1-u) : ease((1-u) / (bang ? .51 : .39));
      }
      sprite.scale.set(scale, scale, 1);
      sprite.material.opacity = opacity * fade;
    }
  }

  function releaseCard() {
    if (state.clip) removeSprite(state.clip.sprite);
    state.clip = null;
  }

  function updateCard(t) {
    const card = state.clip;
    if (!card) return;
    const {sprite, from} = card;
    if (card.pasteAt < 0) {
      const age = Math.max(0, t - card.t0);
      if (age >= 13) { releaseCard(); return; }
      cat.head.getWorldPosition(head);
      head.x += .62; head.y += .42 + .022 * Math.sin(2.7*t); head.z += .1;
      sprite.position.lerpVectors(from, head, ease(age / .51));
      sprite.scale.setScalar(.24 * ease(age / .14));
      sprite.material.opacity = ease(13-age);
    } else {
      const u = Math.max(0, t - card.pasteAt) / .35;
      if (!card.landed && u >= 1) {
        card.landed = true;
        head.copy(card.to); head.y += .2;
        effect('check', head, .60, .14, V(0,.25,0), 44);
      }
      if (u >= 1.4) { releaseCard(); return; }
      sprite.position.lerpVectors(from, card.to, ease(u));
      sprite.position.y += .78 * clamp(u) * (1-clamp(u));
      sprite.material.opacity = ease((1.4-u)/.5);
    }
    state.busyUntil = Math.max(state.busyUntil, t + .5);
  }

  function tick(t) {
    if (state.asleep && state.sleep > .7 && t >= state.nextZ) snore(t);
    updateStickers(t);
    updateCard(t);
  }

  function reset() {
    for (const item of particles) removeSprite(item.sprite);
    particles.clear();
    releaseCard();
  }

  return {fxSprite, removeSprite, effect, tick, reset, get active() { return particles.size > 0 || !!state.clip; }};
};
