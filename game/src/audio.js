// All sound is synthesised in the browser, so the game ships no audio files and asks the network
// for nothing. A low ambient pad sits under the engine noise; the interface and the discoveries
// are short shaped tones. The context starts on the first real gesture, as browsers require.

export function createAudio() {
  let context = null;
  let master = null;
  let ambientGain = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;
  let thrust = 0;
  let lastTick = 0;
  let alarmAt = 0;

  function noiseBuffer(seconds) {
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      last = last * 0.94 + (Math.random() * 2 - 1) * 0.06;
      data[i] = last * 8;
    }
    return buffer;
  }

  function start() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(context.destination);

    // Ambient: two slow detuned drones, a filtered noise wash, and a heartbeat below them.
    ambientGain = context.createGain();
    ambientGain.gain.value = 0.0;
    ambientGain.connect(master);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.8;
    filter.connect(ambientGain);
    for (const [freq, detune, level] of [[55, -6, 0.11], [82.5, 5, 0.07], [110, 3, 0.035]]) {
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const gain = context.createGain();
      gain.gain.value = level;
      osc.connect(gain).connect(filter);
      osc.start();
    }
    const wash = context.createBufferSource();
    wash.buffer = noiseBuffer(3);
    wash.loop = true;
    const washFilter = context.createBiquadFilter();
    washFilter.type = 'bandpass';
    washFilter.frequency.value = 680;
    washFilter.Q.value = 0.5;
    const washGain = context.createGain();
    washGain.gain.value = 0.018;
    wash.connect(washFilter).connect(washGain).connect(ambientGain);
    wash.start();
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(washGain.gain);
    lfo.start();
    ambientGain.gain.setTargetAtTime(0.9, context.currentTime, 2.5);

    // Engine: looped noise through a lowpass that follows the throttle.
    const engine = context.createBufferSource();
    engine.buffer = noiseBuffer(1.6);
    engine.loop = true;
    engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 160;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engine.connect(engineFilter).connect(engineGain).connect(master);
    engine.start();
  }

  function tone(freq, at, duration, level, type = 'sine', slide = 0) {
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  function noiseHit(at, duration, level, cutoff) {
    if (!context) return;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(duration);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(90, at + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(at);
    source.stop(at + duration);
  }

  return {
    start,
    setMuted(value) {
      muted = value;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, context.currentTime, 0.08);
    },
    isMuted: () => muted,
    /** Called every frame: throttle 0..1, speed in world units, whether the scanner is running. */
    flight(throttle, speed, scanning, hullLow) {
      if (!context) return;
      const now = context.currentTime;
      thrust += (throttle - thrust) * 0.15;
      engineGain.gain.setTargetAtTime(0.02 + thrust * 0.16, now, 0.08);
      engineFilter.frequency.setTargetAtTime(150 + thrust * 360 + Math.min(260, speed * 0.5), now, 0.1);
      if (scanning && now - lastTick > 0.19) {
        lastTick = now;
        tone(780 + Math.random() * 260, now, 0.06, 0.035, 'sine', 120);
      }
      if (hullLow && now - alarmAt > 1.4) {
        alarmAt = now;
        tone(330, now, 0.16, 0.05, 'square', -80);
        tone(294, now + 0.2, 0.2, 0.04, 'square', -70);
      }
    },
    click() {
      if (!context) return;
      tone(520, context.currentTime, 0.06, 0.06, 'triangle', 120);
    },
    scanStart() {
      if (!context) return;
      const at = context.currentTime;
      tone(420, at, 0.18, 0.05, 'sine', 260);
    },
    discovered() {
      if (!context) return;
      const at = context.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => tone(freq, at + index * 0.1, 0.8 - index * 0.08, 0.085, 'triangle', 8));
      tone(261.63, at, 1.4, 0.05, 'sine');
    },
    damaged() {
      if (!context) return;
      noiseHit(context.currentTime, 0.35, 0.28, 900);
      tone(88, context.currentTime, 0.3, 0.1, 'sine', -40);
    },
    docked() {
      if (!context) return;
      const at = context.currentTime;
      noiseHit(at, 0.25, 0.12, 600);
      tone(196, at + 0.08, 0.5, 0.06, 'sine', -50);
      tone(392, at + 0.16, 0.6, 0.04, 'triangle', -20);
    },
    victory() {
      if (!context) return;
      const at = context.currentTime;
      [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, index) => {
        tone(freq, at + index * 0.14, 1.6, 0.07, 'triangle', 6);
      });
      tone(130.81, at, 2.6, 0.06, 'sine');
    },
    failed() {
      if (!context) return;
      const at = context.currentTime;
      [330, 277, 220, 165].forEach((freq, index) => {
        tone(freq, at + index * 0.22, 0.9, 0.06, 'sine', -30);
      });
    },
    ping() {
      if (!context) return;
      tone(880, context.currentTime, 0.3, 0.05, 'sine', -220);
    },
  };
}
