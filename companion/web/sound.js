// Local instruments for the desktop scene. Each impact is a set of damped resonances.
// The animal calls use a moving fundamental and vocal resonances of their own.
'use strict';
(() => {
  const tau = 2 * Math.PI;
  // Each partial specifies Hz, decay in seconds, amplitude, sweep in Hz/s and onset in seconds.
  const keys = new Map([
    ['blue',       {length: .095, strike: .28, modes: [[2200,.008,.35],[710,.018,.32],[3200,.005,.28,0,.015]]}],
    ['red',        {length: .105, strike: .08, modes: [[430,.021,.50,-800],[900,.012,.18],[178,.025,.14]]}],
    ['typewriter', {length: .19, strike: .31, modes: [[1170,.027,.36],[410,.022,.26],[2500,.014,.32,0,.041],[630,.02,.27,0,.05]]}],
    ['pad',        {length: .14, strike: 0, modes: [[156,.028,.62,-430],[340,.020,.18,-500]]}],
    ['bubble',     {length: .20, strike: 0, modes: [[390,.046,.57,5400],[790,.020,.19,10500]]}],
    ['musicbox',   {length: .82, strike: .03, modes: [[1046.5,.24,.38],[2093,.12,.21],[2852,.08,.18],[4186,.05,.07]]}],
    ['ceramic',    {length: .26, strike: .046, modes: [[1185,.057,.39],[2640,.035,.21],[3870,.023,.095],[643,.016,.18]]}],
  ]);
  const calls = new Map([
    ['catcall',   {length:.43, low:390, rise:270, fall:115, shake:6, peaks:[1150,2450]}],
    ['dogcall',   {length:.25, low:165, rise:145, fall:65, shake:24, peaks:[630,1530]}],
    ['whalecall', {length:.69, low:280, rise:115, fall:135, shake:3, peaks:[550,1170]}],
  ]);
  const unit = value => Number.isFinite(value) ? Math.max(0, Math.min(value, 1)) : 0;
  let context, waking, purrChannel;
  const clips = new Map();

  function audio() {
    if (!context) {
      const Device = window.AudioContext || window.webkitAudioContext;
      if (!Device) return null;
      try { context = new Device(); } catch { return null; }
    }
    return context;
  }

  function wake() {
    if (!waking) {
      waking = context.resume().catch(() => {}).finally(() => { waking = null; });
    }
    return waking;
  }

  function strike(patch, pcm, rate) {
    let seed = 767;
    for (let i = 0; i < pcm.length; i++) {
      const t = i / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      let sample = (seed / 2147483648 - 1) * patch.strike * Math.exp(-t / .004);
      for (const [pitch, decay, amount, sweep = 0, onset = 0] of patch.modes) {
        const age = t - onset;
        if (age < 0) continue;
        const phase = tau * age * (pitch + sweep * age / 2);
        sample += amount * Math.sin(phase) * Math.exp(-age / decay) * Math.min(1, age / .0015);
      }
      pcm[i] = Math.tanh(sample) * Math.min(1, (pcm.length - 1 - i) / (.006 * rate));
    }
  }

  function sing(patch, pcm, rate) {
    let phase = 0;
    for (let i = 0; i < pcm.length; i++) {
      const u = i / (pcm.length - 1);
      const pitch = patch.low + patch.rise * Math.sin(Math.PI * u) - patch.fall * u
        + patch.shake * Math.sin(6 * Math.PI * u);
      phase += tau * pitch / rate;
      let sample = Math.sin(phase) * .54;
      for (let harmonic = 2; harmonic <= 9; harmonic++) {
        const hz = harmonic * pitch;
        const resonance = patch.peaks.reduce((sum, peak) => sum + 1 / (1 + ((hz - peak) / 190) ** 2), 0);
        sample += (.42 * resonance + .13) / Math.sqrt(harmonic) * Math.sin(harmonic * phase);
      }
      pcm[i] = .80 * Math.tanh(sample) * Math.sin(Math.PI * u) ** .65;
    }
  }

  function clip(id) {
    if (clips.has(id)) return clips.get(id);
    const rate = context.sampleRate;
    const patch = keys.get(id) || calls.get(id);
    const buffer = context.createBuffer(1, Math.round(rate * (patch?.length || 1)), rate);
    const pcm = buffer.getChannelData(0);
    if (keys.has(id)) strike(patch, pcm, rate);
    else if (calls.has(id)) sing(patch, pcm, rate);
    else {
      // A one-second seamless loop of voiced pulses with a little cyclic irregularity.
      for (let i = 0; i < pcm.length; i++) {
        const t = tau * i / pcm.length;
        const cycle = 26 * t + .11 * Math.sin(3 * t);
        const throat = .48 * Math.sin(2 * cycle) + .25 * Math.sin(3 * cycle) + .12 * Math.sin(5 * cycle);
        pcm[i] = throat * (.65 + .35 * Math.cos(cycle)) * (.85 + .15 * Math.sin(2 * t));
      }
    }
    clips.set(id, buffer);
    return buffer;
  }

  function play(id, volume, loop = false) {
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = clip(id);
    source.loop = loop;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(context.destination);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
    return {source, gain, target: volume};
  }

  function keystroke(id, volume) {
    const gain = unit(volume);
    if (!gain || !(keys.has(id) || calls.has(id)) || !audio()) return;
    if (context.state === 'running') {
      play(id, gain);
    } else if (!waking) {
      const requested = performance.now();
      wake().then(() => {
        if (context.state === 'running' && performance.now() - requested < 150) play(id, gain);
      });
    }
  }

  K.sound = {
    enabled: false, volume: .6, keystroke,
    voice(species, volume) {
      const id = {dog:'dogcall', whale:'whalecall', whalegirl:'whalecall'}[species] || 'catcall';
      keystroke(id, volume);
    },
    purr(strength, breath) {
      const pressure = this.enabled && unit(strength) > .01 ? unit(strength) * unit(this.volume) : 0;
      if (pressure === 0) {
        if (purrChannel) {
          purrChannel.gain.gain.setTargetAtTime(0, context.currentTime, .035);
          purrChannel.source.stop(context.currentTime + .2);
          purrChannel = null;
        }
        return;
      }
      if (!audio()) return;
      if (context.state !== 'running') wake();
      if (!purrChannel) purrChannel = play('purr', 0, true);
      const phase = Number.isFinite(breath) ? breath : 0;
      const target = pressure * (.67 + .23 * Math.sin(phase * tau));
      if (Math.abs(target - purrChannel.target) > .001) {
        purrChannel.gain.gain.setTargetAtTime(target, context.currentTime, .04);
        purrChannel.target = target;
      }
    },
  };
})();
