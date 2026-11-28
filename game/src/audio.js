// Every sound in UNDERGROW is synthesised at run time with the Web Audio API — no files, no
// borrowed audio. Mining is a filtered noise crunch, building is a wooden knock, a core is a small
// rising arpeggio, the stone healing is a soft swell, and the deep has a low drone with wind over it.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let ambient = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * 1.4);
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, duration, { type = 'sine', gain = 0.16, to = freq, delay = 0, attack = 0.006 } = {}) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function crunch(duration, centre, gain, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centre, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(90, centre * 0.45), t0 + duration);
    filter.Q.value = 1.1;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(amp).connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  }

  function mineSound(block) {
    const hard = block === 4 || block === 8 ? 0.06 : 0;
    crunch(0.13, 900 - block * 40 + Math.random() * 160, 0.18, 0);
    tone(150 - block * 4, 0.11, { type: 'triangle', gain: 0.1, to: 62 + hard * 100 });
  }

  function placeSound(block) {
    crunch(0.07, 640, 0.12);
    tone(210 - block * 6, 0.09, { type: 'square', gain: 0.055, to: 120 });
  }

  function coreSound() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => tone(freq, 0.34, { type: 'triangle', gain: 0.13, delay: i * 0.075, to: freq }));
    tone(261.63, 0.7, { type: 'sine', gain: 0.07, delay: 0.02, to: 261.63 });
  }

  function regrowSound() {
    tone(150, 0.42, { type: 'sine', gain: 0.05, to: 330, attack: 0.18 });
    crunch(0.26, 380, 0.05);
  }

  function pinSound() {
    tone(880, 0.16, { type: 'square', gain: 0.1, to: 520 });
    tone(660, 0.2, { type: 'square', gain: 0.09, to: 420, delay: 0.16 });
  }

  function freedSound() {
    crunch(0.1, 1200, 0.16);
    tone(330, 0.22, { type: 'triangle', gain: 0.12, to: 620 });
  }

  function winSound() {
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((freq, i) => tone(freq, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.13, to: freq }));
    tone(196, 1.4, { type: 'sine', gain: 0.08, delay: 0.1, to: 196 });
  }

  function loseSound() {
    tone(220, 1.2, { type: 'sawtooth', gain: 0.11, to: 48 });
    crunch(0.9, 240, 0.16);
  }

  function gateSound() {
    [261.63, 392, 523.25].forEach((freq, i) => tone(freq, 1.1, { type: 'sine', gain: 0.08, delay: i * 0.08, to: freq }));
  }

  function startAmbient() {
    if (!ensure() || ambient) return;
    const drone = ctx.createGain();
    drone.gain.value = 0.0001;
    drone.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    drone.connect(filter).connect(master);

    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = 55;
    const fifth = ctx.createOscillator();
    fifth.type = 'sine';
    fifth.frequency.value = 82.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(drone.gain);
    low.connect(drone);
    fifth.connect(drone);
    low.start();
    fifth.start();
    lfo.start();

    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 240;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.035;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();

    ambient = { drone, low, fifth, lfo, wind };
  }

  function stopAmbient() {
    if (!ambient || !ctx) return;
    const now = ctx.currentTime;
    ambient.drone.gain.cancelScheduledValues(now);
    ambient.drone.gain.setValueAtTime(ambient.drone.gain.value, now);
    ambient.drone.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    for (const key of ['low', 'fifth', 'lfo', 'wind']) {
      try {
        ambient[key].stop(now + 0.7);
      } catch {
        // already stopped
      }
    }
    ambient = null;
  }

  return {
    resume: ensure,
    mine: mineSound,
    place: placeSound,
    core: coreSound,
    regrow: regrowSound,
    pin: pinSound,
    freed: freedSound,
    win: winSound,
    lose: loseSound,
    gate: gateSound,
    startAmbient,
    stopAmbient,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
      return muted;
    },
  };
}
