// Every sound is synthesised live with WebAudio, so the game ships no audio files.
import { store } from './core.js';

let ac = null, master = null, noiseBuf = null;
export const settings = { sound: store.get('sound', true), voice: store.get('voice', true) };

export function unlockAudio() {
  try {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      ac = new C();
      master = ac.createGain();
      master.gain.value = 0.55;
      master.connect(ac.destination);
      const len = ac.sampleRate;
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  } catch { /* audio unavailable */ }
}

const ok = () => ac && settings.sound && ac.state === 'running';

function env(g, t, a, d, v) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function tone({ f = 440, to = 0, dur = 0.15, type = 'sine', vol = 0.2, delay = 0, a = 0.005 }) {
  if (!ok()) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
  env(g, t, a, dur, vol);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + a + dur + 0.05);
}

function noise({ dur = 0.2, vol = 0.3, f = 1200, to = 0, q = 1, type = 'lowpass', delay = 0, a = 0.003 }) {
  if (!ok()) return;
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  const fl = ac.createBiquadFilter();
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ac.createGain();
  env(g, t, a, dur, vol);
  s.connect(fl); fl.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
}

export const sfx = {
  swing() { noise({ dur: 0.09, vol: 0.16, f: 3200, to: 700, q: 2, type: 'bandpass' }); },
  hit(p = 1) { tone({ f: 160, to: 55, dur: 0.13, vol: 0.45 * p }); noise({ dur: 0.07, vol: 0.32 * p, f: 2400, to: 500 }); },
  heavy() { tone({ f: 120, to: 35, dur: 0.28, vol: 0.6 }); noise({ dur: 0.16, vol: 0.5, f: 1800, to: 200 }); tone({ f: 60, to: 30, dur: 0.3, type: 'square', vol: 0.1 }); },
  block() { tone({ f: 1300, to: 900, dur: 0.06, type: 'square', vol: 0.07 }); noise({ dur: 0.05, vol: 0.15, f: 5000, type: 'highpass' }); },
  jump() { tone({ f: 260, to: 520, dur: 0.09, type: 'triangle', vol: 0.12 }); },
  land() { noise({ dur: 0.07, vol: 0.13, f: 500 }); },
  explode() { noise({ dur: 0.9, vol: 0.8, f: 1400, to: 60 }); tone({ f: 90, to: 28, dur: 0.6, vol: 0.7 }); },
  ki() { tone({ f: 500, to: 1400, dur: 0.1, type: 'sawtooth', vol: 0.06 }); noise({ dur: 0.08, vol: 0.1, f: 3000, to: 6000, type: 'bandpass', q: 3 }); },
  pop() { tone({ f: 900, to: 200, dur: 0.08, type: 'square', vol: 0.07 }); },
  teleport() { tone({ f: 1800, to: 200, dur: 0.12, vol: 0.15 }); tone({ f: 200, to: 2200, dur: 0.14, vol: 0.12, delay: 0.12 }); },
  power() {
    for (let i = 0; i < 4; i++) tone({ f: 110 * (i + 1), to: 330 * (i + 1), dur: 0.8, type: 'sawtooth', vol: 0.045, delay: i * 0.05 });
    noise({ dur: 1, vol: 0.22, f: 300, to: 3000, type: 'bandpass' });
  },
  charge() { tone({ f: 120, to: 700, dur: 0.75, type: 'sawtooth', vol: 0.08 }); noise({ dur: 0.75, vol: 0.12, f: 400, to: 4000, type: 'bandpass', q: 2 }); },
  bow() { tone({ f: 180, to: 90, dur: 0.12, type: 'triangle', vol: 0.2 }); noise({ dur: 0.05, vol: 0.15, f: 4000, type: 'highpass' }); },
  thunk() { noise({ dur: 0.06, vol: 0.25, f: 700, to: 300 }); tone({ f: 110, to: 70, dur: 0.07, type: 'square', vol: 0.05 }); },
  crumble() { noise({ dur: 0.25, vol: 0.3, f: 900, to: 200, type: 'bandpass', q: 0.7 }); },
  clang() { tone({ f: 620, to: 600, dur: 0.5, type: 'triangle', vol: 0.18 }); tone({ f: 1240, dur: 0.3, vol: 0.08 }); noise({ dur: 0.1, vol: 0.3, f: 3000 }); },
  fuse() { noise({ dur: 0.04, vol: 0.05, f: 6000, type: 'highpass' }); },
  ko() { tone({ f: 300, to: 40, dur: 1.1, type: 'sawtooth', vol: 0.22 }); noise({ dur: 0.6, vol: 0.4, f: 2000, to: 100 }); },
  ui() { tone({ f: 660, to: 880, dur: 0.05, type: 'square', vol: 0.05 }); },
  confirm() { tone({ f: 523, dur: 0.08, type: 'square', vol: 0.07 }); tone({ f: 784, dur: 0.12, type: 'square', vol: 0.07, delay: 0.07 }); },
  coin() { tone({ f: 988, dur: 0.06, type: 'square', vol: 0.07 }); tone({ f: 1319, dur: 0.22, type: 'square', vol: 0.07, delay: 0.06 }); },
  bell() { tone({ f: 880, dur: 0.6, vol: 0.15 }); tone({ f: 1760, dur: 0.4, vol: 0.05 }); },
  lose() { tone({ f: 392, dur: 0.15, type: 'square', vol: 0.06 }); tone({ f: 311, dur: 0.3, type: 'square', vol: 0.06, delay: 0.15 }); },
};

// A held, wobbling roar for energy beams. Returns a handle with stop().
export function beamLoop() {
  if (!ok()) return { stop() {} };
  const t = ac.currentTime;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.08);
  g.connect(master);
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 900; fl.Q.value = 0.8;
  s.connect(fl); fl.connect(g); s.start();
  const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 70;
  const og = ac.createGain(); og.gain.value = 0.25; o.connect(og); og.connect(g); o.start();
  const lfo = ac.createOscillator(); lfo.frequency.value = 9;
  const lg = ac.createGain(); lg.gain.value = 300; lfo.connect(lg); lg.connect(fl.frequency); lfo.start();
  let stopped = false;
  return {
    stop() {
      if (stopped) return; stopped = true;
      const n = ac.currentTime;
      g.gain.cancelScheduledValues(n);
      g.gain.setValueAtTime(Math.max(g.gain.value, 0.0002), n);
      g.gain.exponentialRampToValueAtTime(0.0001, n + 0.25);
      s.stop(n + 0.3); o.stop(n + 0.3); lfo.stop(n + 0.3);
    },
  };
}

// The announcer: the browser's own speech voice, pitched down.
export function say(text, pitch = 0.65, rate = 1) {
  if (!settings.sound || !settings.voice) return;
  try {
    const ss = window.speechSynthesis;
    if (!ss) return;
    ss.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate; u.pitch = pitch; u.volume = 0.9;
    ss.speak(u);
  } catch { /* no voice */ }
}

export function setSound(on) {
  settings.sound = on;
  store.set('sound', on);
  if (!on) try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
}
