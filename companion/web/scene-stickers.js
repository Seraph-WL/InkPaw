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
    note:['M37 73V25L109 13V83C109 105 67 113 65 92C64 79 78 72 92 73V43L54 49V94C54 117 12 123 11 102C10 88 24 80 37 82Z','#ed9650'],
    quaver:['M60 78V13Q72 10 76 22C80 38 115 40 105 67Q102 76 96 73Q96 62 77 55V93C76 118 26 123 24 101Q22 78 60 78Z','#eb6381'],
    semiquaver:['M53 82V12H70C71 29 116 26 102 57Q98 47 71 46V54Q108 58 95 85Q90 73 71 72V96C70 115 26 122 23 101Q21 84 53 82Z','#8d75d8'],
    crotchet:['M68 72V16Q68 10 76 10H84Q88 10 88 15V87C88 115 32 127 30 98Q29 75 68 72Z','#25b7b1'],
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
    if (['note','quaver','semiquaver','crotchet'].includes(kind)) {
      // A narrow dark key line under the paper edge reads on both desktop themes.
      ctx.strokeStyle = '#543744';
      ctx.lineWidth = 17;
      ctx.stroke(path);
      ctx.strokeStyle = paper;
      ctx.lineWidth = 13;
      ctx.stroke(path);
      ctx.fillStyle = color;
      ctx.fill(path);
    } else if (['anger', 'marks'].includes(kind)) {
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

  K.bubbleTexture = (text, compact=false, maxLines=3, shortLine=false) => {
    const font = '600 46px ' + uiFont;
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = font;
    const measureLine = line => measure.measureText(line).width;
    const lines = [];
    // On the narrow side of a crest or hat, split a long message at
    // word boundaries, keeping punctuation with the previous word.
    const count = compact ? Math.min(maxLines, Math.ceil(measureLine(text)*maxLines/1380)) : 1;
    if (count > 1) {
      const words = Intl.Segmenter ? Array.from(
        new Intl.Segmenter(undefined, {granularity:'word'}).segment(text), item => item.segment
      ) : Array.from(text);
      const parts = [];
      for (const word of words) {
        if (parts.length && /^[\s，。！？、…,.!?]/u.test(word)) parts[parts.length - 1] += word;
        else if (measureLine(word) > 600) parts.push(...Array.from(word));
        else parts.push(word);
      }
      for (let n = Math.min(count, parts.length); n > 1; n--) {
        const target = measureLine(parts.join('')) / n;
        let cut = 1, best = Infinity;
        for (let i = 1; i <= parts.length - n + 1; i++) {
          const delta = Math.abs(measureLine(parts.slice(0, i).join('').trim()) - target);
          if (delta < best) { best = delta; cut = i; }
        }
        lines.push(parts.splice(0, cut).join('').trim());
      }
      lines.push(parts.join('').trim());
    } else lines.push(text);
    // A short local line can be a pair of closely set rows. Use the space
    // above and below the lettering for ink rather than scaling down both
    // rows to squeeze the old margins between a lifted tail and a forehead.
    const pair = shortLine && lines.length === 2;
    const natural = Math.ceil(Math.max(...lines.map(measureLine))) + (shortLine ? 60 : 76);
    const width = Math.max(128, pair ? Math.min(332,natural) : natural);
    const height = pair ? 162 : 132 + 54 * (lines.length - 1), base = height - 32;
    const {ctx, tex} = surface(width, height);
    tex.anisotropy = 4;
    let previous = NaN;
    function pointTo(fraction) {
      const tip = K.clamp(Math.round(width * fraction / 4) * 4, 12, width - 12);
      if (previous === tip) return;
      previous = tip;
      const joint = K.clamp(tip + (tip < width / 2 ? 13 : -13), 44, width - 44);
      ctx.clearRect(0, 0, width, height);
      const shape = new Path2D();
      shape.moveTo(joint + 14, base);
      shape.lineTo(tip, height - 7);
      shape.lineTo(joint - 14, base);
      shape.arcTo(8, base, 8, 54, 40);
      shape.arcTo(8, 8, width / 2, 8, 40);
      shape.arcTo(width - 8, 8, width - 8, 54, 40);
      shape.arcTo(width - 8, base, width - 54, base, 40);
      shape.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 6;
      ctx.fillStyle = paper; ctx.strokeStyle = ink;
      ctx.fill(shape); ctx.stroke(shape);
      lines.forEach((line, i) => caption(ctx, line, width / 2, pair ? 45 + i * 49 : 55 + i * 54, width - 44, 46));
      tex.needsUpdate = true;
    }
    pointTo(.24);
    return {tex, aspect:width / height, height, pointTo};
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
