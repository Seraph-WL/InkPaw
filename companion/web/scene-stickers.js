// Local canvas artwork for the transient overlays. Only non-input symbols are cached.
(() => {
  const ink = '#302b29', paper = '#fffaf1';
  const uiFont = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
  function surface(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    return {ctx, tex:new THREE.CanvasTexture(canvas)};
  }
  function caption(ctx, text, x, y, width, size) {
    ctx.fillStyle = ink;
    ctx.font = 'bold ' + size + 'px ' + uiFont;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, width);
  }
  function pill(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }
  K.createKeyHint = () => {
    const {ctx, tex} = surface(128, 64);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({map:tex, transparent:true, depthTest:false});
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 40;
    sprite.userData.base = K.V();
    function clear() {
      ctx.clearRect(0, 0, 128, 64);
      tex.needsUpdate = true;
    }
    return {sprite, clear, draw(text) {
      clear();
      const width = text.length === 1 ? 64 : 128;
      pill(ctx, 4, 8, width - 8, 49, 13);
      ctx.fillStyle = '#756c60';
      ctx.fill();
      pill(ctx, 4, 4, width - 8, 48, 13);
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = ink;
      ctx.stroke();
      caption(ctx, text, width / 2, 29, width - 15, width === 64 ? 31 : 23);
      tex.repeat.x = width / 128;
      sprite.userData.aspect = width / 64;
      mat.opacity = 1;
    }, dispose() {
      clear();
      tex.dispose();
      mat.dispose();
      ctx.canvas.width = ctx.canvas.height = 1;
    }};
  };

  const symbols = new Map();
  K.labelTexture = (text, style) => {
    const id = JSON.stringify([style, text]);
    if (!symbols.has(id)) {
      const {ctx, tex} = surface(128, 128);
      ctx.font = 'bold 88px ' + uiFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = ink;
      ctx.strokeText(text, 64, 67);
      ctx.fillStyle = paper;
      ctx.fillText(text, 64, 67);
      symbols.set(id, {tex, aspect:1});
    }
    return symbols.get(id);
  };
  const badges = {
    anger:['M49 20 Q51 48 23 48 M80 20 Q78 47 106 48 M103 80 Q78 79 80 106 M23 80 Q49 79 48 106', '#e65443'],
    marks:['M26 79 L55 94 M49 40 L71 74 M92 23 L96 63', '#f4bb59'],
    heart:['M64 105 C42 92 13 68 18 46 C24 20 53 19 64 39 C81 14 109 24 112 48 C114 70 84 95 64 105Z', '#e8798c'],
    note:['M41 78V29L109 13V85 C109 106 74 113 70 96 C67 80 86 73 95 75 V44 L55 54V93 C55 114 20 120 16 103 C12 89 28 77 41 78Z','#914e34'],
    bell:['M58 17A7 7 0 1 1 70 17V23 Q96 29 97 62 Q97 76 110 86 V95 H78 C78 114 50 114 50 95 H18 V86 Q31 76 31 62 Q32 29 58 23Z','#f8be51'],
    sweat:['M69 13 C63 36 33 57 33 82 C33 120 95 121 96 84 C97 61 77 31 69 13Z', '#73bee8'],
    card:['M34 15 H80 L100 36 V112 H30 V20 Q30 15 34 15Z', '#fffbf0'],
    check:['M63 13 A51 51 0 1 1 62.9 13Z', '#85bb61'],
    bang:['M63 6 L74 36 L97 16 L92 45 L122 44 L100 65 L119 85 L89 84 L91 113 L68 95 L52 122 L46 91 L17 105 L30 77 L4 66 L32 53 L16 28 L45 38Z', '#ffe7a2'],
    dust:['M27 95 C11 81 21 58 38 58 C29 30 68 20 77 42 C106 31 120 66 102 77 C112 112 60 113 49 99 Q34 106 27 95Z', '#efe8d7']
  };
  K.fxTexture = kind => {
    if (symbols.has(kind)) return symbols.get(kind);
    const {ctx, tex} = surface(128, 128);
    const [definition, color] = badges[kind] || badges.dust;
    const path = new Path2D(definition);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (['anger', 'marks'].includes(kind)) {
      ctx.strokeStyle = paper;
      ctx.lineWidth = 23;
      ctx.stroke(path);
      ctx.strokeStyle = color;
      ctx.lineWidth = 12;
      ctx.stroke(path);
    } else {
      ctx.fillStyle = color;
      ctx.fill(path);
      ctx.strokeStyle = ['bang','card','bell'].includes(kind) ? ink : paper;
      ctx.lineWidth = 7;
      ctx.stroke(path);
      const details = {bell:'M48 42 Q42 47 42 63 M32 84 H96',card:'M80 17 V37 H98 M44 57 H85 M44 72 H80 M44 87 H67', check:'M38 65 L55 82 L91 46',
        heart:'M32 48 Q34 39 44 37', sweat:'M48 75 Q44 84 49 88'};
      if (details[kind]) {
        ctx.lineWidth = kind === 'check' ? 12 : 5;
        ctx.strokeStyle = kind === 'card' ? '#aaa192' : paper;
        ctx.stroke(new Path2D(details[kind]));
      }
    }
    symbols.set(kind, tex);
    return tex;
  };

  K.bubbleTexture = text => {
    const font = '600 46px ' + uiFont;
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = font;
    const width = Math.max(128, Math.ceil(measure.measureText(text).width + 76));
    const {ctx, tex} = surface(width, 132);
    tex.anisotropy = 4;
    let previous = NaN;
    function pointTo(fraction) {
      const tip = K.clamp(Math.round(width * fraction / 4) * 4, 12, width - 12);
      if (previous === tip) return;
      previous = tip;
      const joint = K.clamp(tip + (tip < width / 2 ? 13 : -13), 44, width - 44);
      ctx.clearRect(0, 0, width, 132);
      const shape = new Path2D();
      shape.moveTo(joint + 14, 100);
      shape.lineTo(tip, 125);
      shape.lineTo(joint - 14, 100);
      shape.arcTo(8, 100, 8, 54, 40);
      shape.arcTo(8, 8, width / 2, 8, 40);
      shape.arcTo(width - 8, 8, width - 8, 54, 40);
      shape.arcTo(width - 8, 100, width - 54, 100, 40);
      shape.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 6;
      ctx.fillStyle = paper; ctx.strokeStyle = ink;
      ctx.fill(shape); ctx.stroke(shape);
      caption(ctx, text, width / 2, 55, width - 44, 46);
      tex.needsUpdate = true;
    }
    pointTo(.24);
    return {tex, aspect:width / 132, pointTo};
  };

  let clock, selected = '', picture = null, generation = 0;
  K.setClockImage = value => {
    const src = value || '';
    if (src === selected) return;
    selected = src;
    picture = null;
    const request = ++generation;
    if (clock) clock.key = '';
    if (src) DeskStudio.localImage(src, image => {
      if (request !== generation) return;
      picture = image;
      if (clock) clock.key = '';
      window.dispatchEvent(new Event('inkpaw-desk-art'));
    });
  };
  K.badgeTexture = (text, phase, style = 'classic') => {
    if (!clock) clock = {...surface(480, 280), aspect:12/7, key:''};
    const state = JSON.stringify([text, phase, style]);
    if (state !== clock.key) {
      clock.ctx.setTransform(2, 0, 0, 2, 0, 0);
      clock.ctx.clearRect(0, 0, 240, 140);
      DeskStudio.paintClock(clock.ctx, text, phase, style, picture);
      clock.tex.needsUpdate = true;
      clock.key = state;
    }
    return clock;
  };
})();
