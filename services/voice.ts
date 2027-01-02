// @lat: [[lat.md/interface#Interface#Commanders on the radio]]
import type { Mood } from '../commanders';

// How the people on the radio sound. No recordings: a line of text becomes a
// row of syllables (`speech`, pure), and a voice is a buzz at somebody's pitch
// pushed through two filters that sit where the vowels of that line sit, all of
// it squeezed through a field radio (`utter`). You cannot understand a word,
// but it has the length, the rhythm and the vowels of what the caption says.

export interface Voice {
  pitch: number;  // Hz
  pace: number;   // 1 = an unhurried officer
  sway: number;   // how far the pitch wanders from syllable to syllable
  rough: number;  // 0 clean .. 1 gravel
  breath: number; // 0 none .. 1 whispers
  tract: number;  // under 1 a bigger man, over 1 a smaller head: shifts the vowels
}

export interface Syllable { at: number; dur: number; f: number; from: [number, number]; to: [number, number]; loud: number; onset: '' | 'hiss' | 'stop' }

// First and second formant in Hz
const VOWELS: Record<string, [number, number]> = { a: [740, 1250], e: [530, 1850], i: [310, 2250], o: [500, 900], u: [340, 800], y: [320, 2050] };
const PAUSE: Record<string, number> = { ',': 0.13, ':': 0.18, ';': 0.18, '.': 0.24, '!': 0.24, '?': 0.24 };
const LEAD = 0.13; // the click of the key comes first
const MOOD: Record<Mood, { pitch: number; pace: number; sway: number; loud: number }> = {
  calm: { pitch: 1, pace: 1, sway: 1, loud: 1 }, glad: { pitch: 1.07, pace: 1.04, sway: 1.5, loud: 1 }, angry: { pitch: 1.14, pace: 1.12, sway: 1.35, loud: 1.2 },
};

/** The syllables of a line, in seconds from the start. The same line always sounds the same. */
export const speech = (text: string, v: Voice, mood: Mood = 'calm'): Syllable[] => {
  const m = MOOD[mood], out: Syllable[] = [];
  const bits = text.toLowerCase().replace(/\d/g, 'na').replace(/([aeiouy][a-z]*[^aeiouy\W])e\b/g, '$1').match(/[a-z]*?[aeiouy]+|[a-z]+|[,:;.!?]+|\s+/g) ?? [];
  let at = LEAD, first = 0;
  const pace = v.pace * m.pace;
  bits.forEach((bit, i) => {
    const stop = PAUSE[bit[0]];
    if (stop) {
      // The end of a sentence: the voice falls, or asks
      const last = out[out.length - 1];
      if (last && stop > 0.2) { last.f *= bit[0] === '?' ? 1.28 : bit[0] === '!' ? 1.1 : 0.84; last.dur *= 1.35; last.loud *= bit[0] === '!' ? 1.25 : 1; at = last.at + last.dur; }
      at += stop / pace;
      if (stop > 0.2) first = out.length;
      return;
    }
    if (bit[0] === ' ') { at += 0.012 / pace; return; }
    const vowels = bit.match(/[aeiouy]+$/)?.[0], onset = vowels ? bit.slice(0, -vowels.length) : bit;
    if (!vowels) { at += (/[sxzf]/.test(onset) ? 0.05 : 0.02) / pace; return; } // the tail of a word
    const kind = /[sfzxchj]/.test(onset) ? 'hiss' : /[ptkbdgq]/.test(onset) ? 'stop' : '';
    const dur = (0.075 + 0.026 * Math.min(3, vowels.length)) / pace;
    const wander = Math.sin(bit.charCodeAt(0) * 12.9 + bit.length * 4.1 + i * 7.7);
    const n = out.length - first;
    if (kind) at += 0.032 / pace;
    const shift = (l: string): [number, number] => [VOWELS[l][0] * v.tract, VOWELS[l][1] * v.tract];
    out.push({ at, dur, f: v.pitch * m.pitch * (1.1 - Math.min(0.2, n * 0.018)) * (1 + v.sway * m.sway * wander), from: shift(vowels[0]), to: shift(vowels[vowels.length - 1]), loud: m.loud * (0.82 + 0.18 * Math.abs(wander)), onset: kind });
    at += dur + 0.012 / pace;
  });
  return out;
};

/** How long a line takes, with the clicks at both ends */
export const speechMs = (text: string, v: Voice, mood?: Mood): number => {
  const s = speech(text, v, mood), last = s[s.length - 1];
  return last ? Math.round((last.at + last.dur + 0.15) * 1000) : 0;
};

let hissLoop: AudioBuffer | null = null;
let squash: Float32Array<ArrayBuffer> | null = null;

/** Plays it. Returns what cuts the speaker off. */
export const utter = (ctx: AudioContext, dest: AudioNode, said: Syllable[], v: Voice): (() => void) => {
  if (!said.length) return () => {};
  const t0 = ctx.currentTime + 0.02, last = said[said.length - 1], end = t0 + last.at + last.dur + 0.15;
  const gain = (g: number, to: AudioNode) => { const n = ctx.createGain(); n.gain.value = g; n.connect(to); return n; };
  const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };

  // The radio: a narrow band and an overdriven little amplifier
  const out = gain(0.2, dest);
  const box = ctx.createWaveShaper();
  squash ??= Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6));
  box.curve = squash;
  box.connect(filter('highpass', 380, 0.7, filter('lowpass', 3300, 0.9, out)));

  // The mouth
  const f1 = filter('bandpass', said[0].from[0], 5, gain(2.2, box)), f2 = filter('bandpass', said[0].from[1], 9, gain(1.8, box));
  const f3 = filter('bandpass', 2600 * v.tract, 8, gain(0.5, box));
  const throat = ctx.createGain();
  throat.gain.value = 0;
  for (const f of [f1, f2, f3]) throat.connect(f);
  const buzz = ctx.createOscillator(), growl = ctx.createOscillator();
  buzz.type = growl.type = 'sawtooth';
  buzz.connect(gain(1 - 0.75 * v.breath, throat));
  growl.connect(gain(0.8 * v.rough, throat));

  // Air: breath in the throat, hisses past the teeth, static on the line
  if (!hissLoop || hissLoop.sampleRate !== ctx.sampleRate) {
    hissLoop = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hissLoop.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const air = ctx.createBufferSource();
  air.buffer = hissLoop; air.loop = true;
  air.connect(gain(0.9 * v.breath + 0.03, throat));
  const teeth = gain(0, filter('highpass', 2100, 0.7, box)), line = gain(0, box);
  air.connect(teeth); air.connect(line);
  line.gain.setValueAtTime(0.35, t0); line.gain.setTargetAtTime(0.022, t0 + 0.05, 0.015); // key down
  line.gain.setValueAtTime(0.3, end - 0.07); line.gain.linearRampToValueAtTime(0, end);   // and up

  for (const s of said) {
    const t = t0 + s.at, stop = t + s.dur;
    buzz.frequency.setValueAtTime(s.f, t); buzz.frequency.linearRampToValueAtTime(s.f * 0.94, stop);
    growl.frequency.setValueAtTime(s.f / 2, t); growl.frequency.linearRampToValueAtTime(s.f * 0.47, stop);
    f1.frequency.setTargetAtTime(s.from[0], t - 0.015, 0.008); f1.frequency.setTargetAtTime(s.to[0], t + s.dur * 0.45, s.dur * 0.2);
    f2.frequency.setTargetAtTime(s.from[1], t - 0.015, 0.008); f2.frequency.setTargetAtTime(s.to[1], t + s.dur * 0.45, s.dur * 0.2);
    throat.gain.setTargetAtTime(s.loud, t, s.onset === 'stop' ? 0.003 : 0.01);
    throat.gain.setTargetAtTime(0, stop - 0.02, 0.012);
    if (s.onset === 'hiss') { teeth.gain.setTargetAtTime(0.5, t - 0.035, 0.006); teeth.gain.setTargetAtTime(0, t, 0.008); }
    if (s.onset === 'stop') { teeth.gain.setValueAtTime(0.6, t - 0.006); teeth.gain.setTargetAtTime(0, t, 0.004); }
  }
  for (const n of [buzz, growl, air]) { n.start(t0); n.stop(end + 0.02); }
  return () => {
    const now = ctx.currentTime;
    if (now >= end) return;
    out.gain.setTargetAtTime(0, now, 0.012);
    for (const n of [buzz, growl, air]) n.stop(now + 0.08);
  };
};
