// Encode the recorder's RGBA snapshots into one looping GIF89a stream.
'use strict';
(() => {
  const rgb = (p, i) => (p[i] << 16) | (p[i + 1] << 8) | p[i + 2];
  const cell = (p, i) => ((p[i] & 248) << 7) | ((p[i + 1] & 248) << 2) | (p[i + 2] >>> 3);

  function region(samples) {
    const sums = [0, 0, 0], squares = [0, 0, 0];
    let count = 0;
    for (const s of samples) {
      count += s.count;
      for (let a = 0; a < 3; a++) {
        sums[a] += s.color[a] * s.count;
        squares[a] += s.color[a] ** 2 * s.count;
      }
    }
    const center = sums.map(v => v / count);
    const errors = squares.map((v, a) => v - sums[a] * center[a]);
    const error = samples.length > 1 ? Math.max(...errors) : 0;
    return {samples, center, error, axis: errors.indexOf(error)};
  }

  function colorTable(frames) {
    // Keep flat artwork lossless, including nearly identical colors. For photographs,
    // partition occupied RGB cells along the direction with greatest color error.
    const counts = new Float64Array(32768), sums = new Float64Array(32768 * 3);
    let exact = new Map(), transparent = false;
    for (const p of frames) {
      for (let i = 0; i < p.length; i += 4) {
        if (p[i + 3] < 128) { transparent = true; continue; }
        if (exact) {
          const key = rgb(p, i);
          if (!exact.has(key)) exact.set(key, exact.size);
          if (exact.size > 256) exact = null;
        }
        const k = cell(p, i);
        counts[k]++;
        sums[k * 3] += p[i];
        sums[k * 3 + 1] += p[i + 1];
        sums[k * 3 + 2] += p[i + 2];
      }
    }
    const offset = Number(transparent), limit = 256 - offset;
    const colors = transparent ? [[0, 0, 0]] : [];
    if (exact && exact.size <= limit) {
      for (const key of exact.keys()) colors.push([key >>> 16, (key >>> 8) & 255, key & 255]);
      return {colors, transparent, index: (p, i) => exact.get(rgb(p, i)) + offset};
    }

    const samples = [];
    for (let k = 0; k < counts.length; k++) {
      if (counts[k]) samples.push({k, count: counts[k], color: [0, 1, 2].map(a => sums[3 * k + a] / counts[k])});
    }
    const regions = [region(samples)];
    while (regions.length < limit) {
      let best = 0;
      for (let n = 1; n < regions.length; n++) if (regions[n].error > regions[best].error) best = n;
      const {samples: points, axis, center, error} = regions[best];
      if (error <= 0) break;
      const lo = [], hi = [];
      for (const p of points) (p.color[axis] < center[axis] ? lo : hi).push(p);
      regions[best] = region(lo);
      regions.push(region(hi));
    }
    const indices = new Uint8Array(counts.length);
    for (const r of regions) {
      const index = colors.push(r.center.map(Math.round)) - 1;
      for (const s of r.samples) indices[s.k] = index;
    }
    return {colors, transparent, index: (p, i) => indices[cell(p, i)]};
  }

  class Stream {
    constructor() { this.bytes = new Uint8Array(8192); this.length = 0; }
    byte(value) {
      if (this.length === this.bytes.length) {
        const expanded = new Uint8Array(this.length * 2);
        expanded.set(this.bytes);
        this.bytes = expanded;
      }
      this.bytes[this.length++] = value;
    }
    word(value) { this.byte(value); this.byte(value >>> 8); }
    ascii(value) { for (const ch of value) this.byte(ch.charCodeAt(0)); }
  }

  function writeRaster(out, pixels, table, depth) {
    const clear = 1 << depth, end = clear + 1;
    const keys = new Int32Array(8192), codes = new Uint16Array(8192);
    let next = end + 1, width = depth + 1, pending = 0, bits = 0;
    // GIF image data is a bit stream split into independently length-prefixed blocks.
    let blockStart = 0, blockLength = 0;
    function octet(value) {
      if (!blockLength) { blockStart = out.length; out.byte(0); }
      out.byte(value);
      out.bytes[blockStart] = ++blockLength;
      if (blockLength === 255) blockLength = 0;
    }
    function writeCode(code) {
      pending |= code << bits;
      bits += width;
      while (bits >= 8) { octet(pending); pending >>>= 8; bits -= 8; }
    }
    function phrase(code) {
      writeCode(code);
      // The decoder learns a phrase one emission later than the encoder.
      if (next === (1 << width) && width < 12) width++;
    }
    const index = i => pixels[i + 3] < 128 ? 0 : table.index(pixels, i);
    out.byte(depth);
    writeCode(clear);
    let prefix = index(0);
    for (let i = 4; i < pixels.length; i += 4) {
      const tail = index(i), key = 1 + prefix * 256 + tail;
      let slot = Math.imul(key, 0x9e3779b1) >>> 19;
      while (keys[slot] && keys[slot] !== key) slot = (slot + 1) & 8191;
      if (keys[slot]) { prefix = codes[slot]; continue; }
      phrase(prefix);
      if (next < 4096) {
        keys[slot] = key;
        codes[slot] = next++;
      } else {
        writeCode(clear);
        keys.fill(0);
        next = end + 1;
        width = depth + 1;
      }
      prefix = tail;
    }
    phrase(prefix);
    writeCode(end);
    if (bits) octet(pending);
    out.byte(0);
  }

  function encode(frames, w, h, delay = 7) {
    if (![w, h].every(v => Number.isInteger(v) && v >= 1 && v <= 65535)) throw new RangeError('Invalid GIF dimensions');
    if (!frames.length || !frames.every(p => p?.length === w * h * 4)) throw new RangeError('Expected complete RGBA frames');
    if (!Number.isFinite(delay) || delay < 0 || delay > 65535) throw new RangeError('Invalid frame delay');
    const table = colorTable(frames), out = new Stream();
    const depth = Math.max(1, Math.ceil(Math.log2(table.colors.length)));
    out.ascii('GIF89a');
    out.word(w); out.word(h);
    out.byte(0xf0 | (depth - 1)); out.byte(0); out.byte(0);
    for (let i = 0; i < (1 << depth); i++) {
      for (const value of table.colors[i] || [0, 0, 0]) out.byte(value);
    }
    out.byte(0x21); out.byte(0xff); out.byte(11); out.ascii('NETSCAPE2.0');
    out.byte(3); out.byte(1); out.word(0); out.byte(0);
    for (const p of frames) {
      out.byte(0x21); out.byte(0xf9); out.byte(4);
      out.byte(table.transparent ? 0x09 : 0x04); // Clear between frames with moving transparent regions.
      out.word(Math.round(delay)); out.byte(0); out.byte(0);
      out.byte(0x2c); out.word(0); out.word(0); out.word(w); out.word(h); out.byte(0);
      writeRaster(out, p, table, Math.max(2, depth));
    }
    out.byte(0x3b);
    return out.bytes.slice(0, out.length);
  }
  K.gif = {encode};
})();
