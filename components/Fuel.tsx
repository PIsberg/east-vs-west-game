// @lat: [[lat.md/scenery#Scenery#Landmarks up close]]
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Particle } from '../types';
import { Team } from '../types';
import { DRUMS, LANDMARK_HP, THROW_R, drumAt, type Landmark } from '../landmarks';
import { railX, type Rail } from '../goldTrain';
import { burnAt } from './FireFx';
import { stamp } from './Meadow';
import { Blasts, GONE, HOME, LIES, hurl, lost } from './loose';
import { fume, type Fume } from './Smoke';
import { Works, luck, over, strew, wear, type Bits, type Block } from './Works';

// ── The depot ───────────────────────────────────────────────────────────────
//
// Three fuel tanks on Earth, a rocket on its pad on the Moon. Both are vessels of plates under
// pressure: what is shot out of them burns, the valves on top blow off more the less is left, and
// at the end the tanks shake in their saddles. It goes up in one go, as in the rules. One vessel
// takes off and comes down somewhere else, and the nine drums fly to where they will go off
// (`pools`): whoever sees one lie there burning knows where not to stand.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v)), ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
const WORN = 0.5, LEAKS = [1, 5, 10, 16, 23], BURNS = 900; // how many plates can go; how many are gone for the next fire; how long the pad burns

/** Something round made of plates: lying along z, standing, or a ball */
interface Vessel { x: number; y: number; z: number; r: number; long: number; rings: number; round: number; way: 'lies' | 'stands' | 'ball'; paint: (ring: number, k: number) => string }
type Put = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => void;
const vessel = (put: Put, v: Vessel, tag: string) => {
    const chord = 2 * v.r * Math.sin(Math.PI / v.round) * 1.04;
    for (let n = 0; n < v.rings; n++) for (let k = 0; k < v.round; k++) {
        const a = (k + (n % 2) * 0.5) / v.round * Math.PI * 2, c = Math.cos(a) * v.r, s = Math.sin(a) * v.r, step = v.long / v.rings, off = (n - (v.rings - 1) / 2) * step, color = v.paint(n, k);
        if (v.way === 'lies') put({ size: [0.9, chord, step - 0.15], at: [v.x + c, v.y + s, v.z + off], rot: [0, 0, a], color, tag, skin: s > -v.r * 0.6 });
        else if (v.way === 'stands') put({ size: [0.9, step - 0.15, chord], at: [v.x + c, v.y + off, v.z + s], rot: [0, -a, 0], color, tag, skin: true });
        else { const f = (n - (v.rings - 1) / 2) * 0.62, w = Math.cos(f); put({ size: [0.9, v.r * 0.66, chord * Math.min(1, w + 0.12)], at: [v.x + c * w, v.y + Math.sin(f) * v.r, v.z + s * w], rot: [0, -a, f], color, tag, skin: n > 0 }); }
    }
};

const TIN = ['#d3d6d3', '#c4c8c6', '#dcdedb'], OCHRE = '#c9962e', DARK = '#17120f';
const TANKS: Vessel[] = [-19, 0, 19].map((x, i) => ({ x, y: 10.4, z: -4, r: 7, long: 28, rings: 4, round: 9, way: 'lies', paint: (n, k) => n === 1 ? '#b8402f' : TIN[(n * 5 + k * 3 + i) % 3] }));
const tanks = (): Block[] => {
    const out: Block[] = [], put: Put = b => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); };
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) put({ size: [12.8, 1.6, 12], at: [(i - 2) * 13, 0.4, (k - 1.5) * 12.2], color: ['#8f8b80', '#86827a', '#989387'][(i * 2 + k) % 3], tag: 'pad' });
    // A wall round the tanks that would hold what leaks, if nobody shot at it
    for (let i = 0; i < 10; i++) put({ size: [6.3, 3.4, 1.4], at: [(i - 4.5) * 6.4, 2.6, -23.4], color: i % 2 ? '#a19c90' : '#97928a', tag: 'rim' }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put({ size: [1.4, 3.4, 6.3], at: [s * 32, 2.6, -19.6 + i * 6.4], color: i % 2 ? '#a19c90' : '#97928a', tag: 'rim' });
    TANKS.forEach((v, i) => {
        vessel(put, v, 'v' + i); put({ shape: 'log', size: [13, 27.4, 13], at: [v.x, v.y, v.z], rot: [Math.PI / 2, 0, 0], color: DARK, tag: 'core' + i });
        for (const s of [-1, 1]) { for (const [w, out_] of [[13.9, 14.4], [11.2, 15.7], [6.6, 16.7]]) put({ shape: 'log', size: [w, 1.5, w], at: [v.x, v.y, v.z + s * out_], rot: [Math.PI / 2, 0, 0], color: w > 13 ? '#8f9592' : TIN[(i + (w > 8 ? 0 : 1)) % 3], tag: 'lid' + i }); put({ size: [12.5, 5, 2.6], at: [v.x, 3.4, v.z + s * 8.6], color: '#62676a', tag: 'saddle' }); put({ size: [15, 1.2, 4], at: [v.x, 1.6, v.z + s * 8.6], color: '#55595b', tag: 'saddle' }); }
        // Manhole, and the valve the pressure goes out of
        put({ shape: 'log', size: [4, 1.6, 4], at: [v.x, 18, -10], color: '#8d9391', tag: 'top' + i }); put({ shape: 'log', size: [1.3, 6, 1.3], at: [v.x, 20, 1], color: '#a23b2c', tag: 'top' + i });
        put({ shape: 'log', size: [1.5, 8, 1.5], at: [v.x - 3, 6.4, 11.6], color: OCHRE, tag: 'pipe' }); put({ shape: 'log', size: [3, 0.6, 3], at: [v.x - 3, 7.4, 13], rot: [Math.PI / 2, 0, 0], color: '#a8261d', tag: 'pipe' });
        put({ size: [0.3, 5.4, 5.4], at: [v.x + 7.6, 10.4, 7.6], rot: [Math.PI / 4, 0, 0], color: '#d8632c', tag: 'top' + i });
    });
    for (let i = 0; i < 4; i++) { put({ shape: 'log', size: [1.9, 12.6, 1.9], at: [(i - 1.5) * 12.6, 3, 13], rot: [0, 0, Math.PI / 2], color: OCHRE, tag: 'pipe' }); put({ size: [12.4, 0.5, 3.4], at: [(i - 1.5) * 12.6, 18.6, -5], color: '#5b6165', tag: 'walk' }); for (const s of [-1, 1]) put({ size: [12.4, 0.4, 0.4], at: [(i - 1.5) * 12.6, 21.6, -5 + s * 1.6], color: '#d7a62e', tag: 'walk' }); put({ size: [0.4, 3, 0.4], at: [(i - 1.5) * 12.6, 20, -3.4], color: '#d7a62e', tag: 'walk' }); }
    for (let k = 0; k < 7; k++) put({ size: [0.5, 0.5, 3], at: [27.8, 2.6 + k * 2.5, -5], color: '#d7a62e', tag: 'walk' });
    // The guard's hut, and a pump with its hose
    for (let c = 0; c < 4; c++) for (const s of [-1, 1]) { for (let k = 0; k < 2; k++) put({ size: [5.4, 2.3, 1.2], at: [-22 + (k - 0.5) * 5.6 + (c % 2 ? 0.5 : -0.5), 2.4 + c * 2.4, 18 + s * 3.8], color: ['#a5553a', '#96492f', '#b06245'][(c + k) % 3], tag: c ? 'hut' : 'rim' }); put({ size: [1.2, 2.3, 6.6], at: [-22 + s * 5.2, 2.4 + c * 2.4, 18], color: ['#96492f', '#a5553a'][c % 2], tag: c ? 'hut' : 'rim' }); }
    put({ size: [3, 5.4, 0.5], at: [-23.6, 4, 22.6], color: '#3c4a3a', tag: 'hut' }); put({ size: [3, 2.2, 0.5], at: [-19, 7, 22.6], color: '#2a3a44', tag: 'hut' }); for (const s of [-1, 1]) put({ size: [13.4, 0.6, 5.8], at: [-22, 12.2, 18 + s * 2.6], rot: [s * 0.22, 0, 0], color: '#5d6a5a', tag: 'hut' });
    put({ size: [3.6, 7, 2.6], at: [-7, 4.6, 19], color: '#c43a2b', tag: 'pump' }); put({ size: [3, 2, 2.8], at: [-7, 6.6, 19], color: '#ece9dd', tag: 'pump' }); put({ shape: 'log', size: [0.7, 5, 0.7], at: [-4.6, 4, 19], rot: [0, 0, 0.3], color: '#1c1a19', tag: 'pump' });
    for (let i = 0; i < DRUMS.n; i++) put({ shape: 'log', size: [4, 5.6, 4], at: [5 + (i % 5) * 4.9 + (i > 4 ? 2.4 : 0), 4, 17.4 + Math.floor(i / 5) * 4.6], color: i % 3 ? '#a23b2c' : '#35617c', tag: 'drum' + i });
    return out;
};

const ROCKET: Vessel = { x: 0, y: 27.6, z: 0, r: 6.6, long: 40, rings: 6, round: 9, way: 'stands', paint: (n, k) => n === 2 ? (k % 3 ? '#e9ebed' : '#1f2227') : n === 5 ? '#c04a34' : n === 0 && k % 2 ? '#2a2d33' : ['#eceef0', '#e0e3e7', '#f3f4f5'][(n * 4 + k) % 3] };
const BALLS: Vessel[] = [[18, -17], [23, 7]].map(([x, z]) => ({ x, y: 12, z, r: 8.8, long: 0, rings: 5, round: 10, way: 'ball', paint: (n, k) => n === 2 ? '#5e95b8' : ['#e2e6ea', '#d8dce1'][(n + k) % 2] }));
const LEGS = [[-14, -4], [-14, 4], [-22, -4], [-22, 4]], FLOORS = 5;
const pad = (): Block[] => {
    const out: Block[] = [], put: Put = b => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); };
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4; put({ size: [13, 2.8, 21.6], at: [Math.cos(a) * 20.5, 1, Math.sin(a) * 20.5], rot: [0, -a, 0], color: k % 2 ? '#8d9097' : '#9a9da4', tag: 'pad' }); put({ size: [0.9, 1, 3], at: [Math.cos(a) * 26.2, 2.9, Math.sin(a) * 26.2], rot: [0, -a, 0], color: k % 2 ? '#d7a62e' : '#23262b', tag: 'pad' }); }
    put({ shape: 'log', size: [29, 2.2, 29], at: [0, 0.9, 0], color: '#2a2b30', tag: 'pad' }); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; put({ size: [2.4, 4.6, 2.4], at: [Math.cos(a) * 7.4, 3.6, Math.sin(a) * 7.4], rot: [0, -a, 0.3], color: '#6d727b', tag: 'clamp' }); }
    vessel(put, ROCKET, 'v0'); put({ shape: 'log', size: [12.2, 39.6, 12.2], at: [0, 27.6, 0], color: '#1b1d22', tag: 'core0' });
    // The nose: three courses of plates, each leaning further in than the one below
    ([[6.6, 5.6, 5, 0], [5.6, 3.6, 5, 1], [3.6, 0.9, 5, 2]] as const).forEach(([r0, r1, high, n]) => { const in_ = Math.atan2(r0 - r1, high), mid = (r0 + r1) / 2; for (let k = 0; k < 9; k++) { const a = (k + (n % 2) * 0.5) / 9 * Math.PI * 2; put({ size: [0.8, high / Math.cos(in_) + 0.3, 2 * mid * Math.sin(Math.PI / 9) * 1.12 + 0.3], at: [Math.cos(a) * mid, 50.1 + n * 4.9, Math.sin(a) * mid], rot: [0, -a, in_], color: n === 1 ? (k % 2 ? '#eceef0' : '#e0e3e7') : '#c04a34', tag: 'lid0' }); } });
    put({ shape: 'log', size: [0.8, 9, 0.8], at: [0, 66, 0], color: '#8d939b', tag: 'lid0' }); put({ shape: 'log', size: [10.8, 9, 10.8], at: [0, 51, 0], color: '#1b1d22', tag: 'lid0' });
    for (const a of [1.2, 1.95]) put({ size: [0.8, 2.2, 1.9], at: [Math.cos(a) * 4.9, 55.4, Math.sin(a) * 4.9], rot: [0, -a, 0.38], color: '#26323d', tag: 'lid0' });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); put({ size: [6, 12, 0.9], at: [c * 9, 12.6, s * 9], rot: [0, -a, 0], color: '#c04a34', tag: 'fin0' }); put({ shape: 'log', size: [4.4, 4.4, 4.4], at: [c * 3.4, 5.4, s * 3.4], color: '#3a3d44', tag: 'fin0' }); }
    // The tower, storey by storey, and the arms it holds the rocket with
    for (let f = 0; f < FLOORS; f++) {
        const y = 2.4 + f * 12; for (const [x, z] of LEGS) put({ size: [1.3, 12, 1.3], at: [x, y + 6, z], color: '#c04a34', tag: 'leg' + f });
        put({ size: [9.8, 0.8, 9.8], at: [-18, y + 11.6, 0], color: f % 2 ? '#a83f2c' : '#b84631', tag: 'leg' + f }); for (const s of [-1, 1]) { put({ size: [0.8, 14, 0.8], at: [-18, y + 6, s * 4.1], rot: [0, 0, (f % 2 ? 1 : -1) * 0.6], color: '#a83f2c', tag: 'leg' + f }); put({ size: [0.8, 14, 0.8], at: [-18 + s * 4.1, y + 6, 0], rot: [(f % 2 ? 1 : -1) * 0.6, 0, 0], color: '#a83f2c', tag: 'leg' + f }); }
    }
    put({ size: [1, 9, 1], at: [-18, 67, 0], color: '#8d939b', tag: 'leg4' }); put({ shape: 'bag', size: [2.4, 2.4, 2.4], at: [-18, 72, 0], color: '#ff5a3c', tag: 'leg4' });
    [20, 34, 47].forEach((y, i) => { put({ size: [8, 1.6, 2.6], at: [-10.4, y, 0], color: '#7b808a', tag: 'arm' + i }); put({ size: [1.4, 3.4, 4.6], at: [-7.2, y, 0], color: '#d7a62e', tag: 'arm' + i }); put({ shape: 'log', size: [0.9, 8, 0.9], at: [-10.4, y - 1.6, 1.4], rot: [0, 0, Math.PI / 2], color: '#23262b', tag: 'arm' + i }); });
    BALLS.forEach((v, i) => {
        vessel(put, v, 'v' + (i + 1)); put({ shape: 'bag', size: [13.4, 13.4, 13.4], at: [v.x, v.y, v.z], color: '#30353c', tag: 'core' + (i + 1) }); for (const s of [-1, 1]) put({ shape: 'log', size: [8, 1.2, 8], at: [v.x, v.y + s * 8.3, v.z], color: '#d5dade', tag: 'lid' + (i + 1) });
        put({ shape: 'log', size: [1.2, 5, 1.2], at: [v.x, v.y + 11, v.z], color: '#c04a34', tag: 'top' + (i + 1) }); for (let k = 0; k < 4; k++) put({ shape: 'log', size: [1.4, 9, 1.4], at: [v.x + Math.cos(k * 1.571 + 0.785) * 6.4, 5, v.z + Math.sin(k * 1.571 + 0.785) * 6.4], color: '#6d727b', tag: 'saddle' });
        const a = Math.atan2(v.z, v.x), d = Math.hypot(v.x, v.z); for (let k = 0; k < 2; k++) put({ shape: 'log', size: [1.4, 6, 1.4], at: [v.x - Math.cos(a) * (d * 0.3 + k * 6), 3.6, v.z - Math.sin(a) * (d * 0.3 + k * 6)], rot: [0, -a, Math.PI / 2], color: OCHRE, tag: 'pipe' });
    });
    for (let i = 0; i < DRUMS.n; i++) put({ shape: 'log', size: [3.6, 6, 3.6], at: [-7 + (i % 5) * 4.3 + (i > 4 ? 2 : 0), 5.2, 19.4 + Math.floor(i / 5) * 4.2], color: i % 3 ? '#c8ccd2' : '#c04a34', tag: 'drum' + i });
    return out;
};

/** What takes off in one piece when it blows up: which plates, about what middle, how far, how high, how it turns, how long that takes */
const KIND = {
    earth: { vessels: TANKS, plan: tanks, flies: (b: Block) => b.tag === 'v1' || (b.tag === 'lid1' && b.at[2] < 0), mid: new THREE.Vector3(0, 10.4, -4), off: new THREE.Vector3(56, -3.4, 24), hop: 58, turn: [0.06, 2.1, 6.28], ticks: 74, g: 78, hard: 1, rise: 30 },
    moon: { vessels: [ROCKET, ...BALLS], plan: pad, flies: (b: Block) => b.at[1] > 34 && (b.tag === 'v0' || b.tag === 'lid0'), mid: new THREE.Vector3(0, 46, 0), off: new THREE.Vector3(50, -39.6, 20), hop: 40, turn: [0.1, 0.5, -1.72], ticks: 128, g: 14, hard: 0.55, rise: 46 },
} as const;
const AWAY = 0.0042, HOLD = 40, STAYS = new Set(['pad', 'rim', 'saddle', 'clamp']), SWING = new THREE.Vector3(-14, 0, 0), UPRIGHT = new THREE.Vector3(0, 1, 0);
const TURN = new THREE.Quaternion(), FLAT = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), SPIN = new THREE.Vector3();

export const Fuel = ({ x, y, moon, rail, lmRef, tickRef, particles, ground }: {
    x: number; y: number; moon: boolean; rail?: Rail; lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number>; particles: Particle[]; ground: (x: number, z: number) => number;
}) => {
    const kind = moon ? KIND.moon : KIND.earth, blocks = useMemo(() => kind.plan(), [kind]), up = useMemo(() => ground(x, y), [x, y]), sight = useRef(particles); sight.current = particles; // eslint-disable-line react-hooks/exhaustive-deps
    const group = useRef<THREE.Group>(null!), side = rail && railX(rail, y) > x ? -1 : 1; // what flies off must not come down on the line
    const fires = useMemo(() => {
        const at = (wide = 0) => { const o = new THREE.Object3D(); o.userData.heat = 0; o.userData.wide = wide; return o; };
        return { leaks: LEAKS.map(() => at()), vents: kind.vessels.map(() => at()), drums: Array.from({ length: DRUMS.n }, () => at()), pad: Array.from({ length: 8 }, (_, i) => at(i % 3 ? 1.4 : 0)), flight: at(), jets: Array.from({ length: 5 }, () => at()) };
    }, [kind]);
    const mem = useRef({ blasts: new Blasts(), fresh: true, clock: 0, lost: [] as Bits, tipped: Array.from({ length: DRUMS.n }, () => 0), lean: 0, shake: 0, rise: 0, blow: 24, smoke: null as Fume | null, beat: 0 }).current;
    useEffect(() => {
        group.current.add(...fires.leaks, ...fires.vents, ...fires.drums, ...fires.pad, fires.flight, ...fires.jets); mem.smoke = fume();
        const out = [...fires.leaks.map((o, i) => burnAt(o, 11 + 4 * luck(i))), ...fires.vents.map(o => burnAt(o, 7)), ...fires.drums.map(o => burnAt(o, 8)), ...fires.pad.map((o, i) => burnAt(o, i ? 10 + 7 * luck(i) : 22)), burnAt(fires.flight, 15), ...fires.jets.map((o, i) => burnAt(o, [30, 24, 17, 15, 15][i]))];
        return () => { out.forEach(f => f()); mem.smoke?.end(); };
    }, [fires]); // eslint-disable-line react-hooks/exhaustive-deps

    const floor = (lx: number, lz: number) => Math.abs(lx) < 31 && Math.abs(lz) < 24 ? 1.6 : ground(x + lx, y + lz) - up;
    const think = (bits: Bits, dt: number) => {
        const l = lmRef.current; if (!l) return;
        const t = l.fell ? tickRef.current - l.fell : -1, off = l.away ? tickRef.current - l.away : -1, hp = l.hp / LANDMARK_HP, b = mem.blasts, glide = Math.min(1, dt * 3), old = mem.fresh; mem.clock += dt; b.hear(sight.current, dt, () => {});
        const of = (o: Bits[number]) => kind.vessels[+o.p.tag!.slice(-1)], go = (o: Bits[number], cx: number, cz: number, hard: number, far = 1) => { if (old) strew(o, cx, cz, far, floor); else hurl(o, o.p.at[0] - cx, o.p.at[2] - cz, hard * kind.hard); };
        if (t < 0) {
            // ── Holes, and what burns in them ──
            const shell = bits.filter(o => o.p.skin);
            if (off < 0) wear(shell, Math.floor(shell.length * WORN * (1 - hp)), b.age < 3 ? [b.x - x, 6 + kind.rise * 0.5 * Math.random(), b.y - y] : [0, 12, 0], o => { mem.lost.push(o); if (old) lost(o); else hurl(o, o.p.at[0] - of(o).x, o.p.at[2] - of(o).z, 0.8 * kind.hard); });
            // The drums fall over, the rocket leans and loses the arms that hold it, the tanks shake
            mem.shake = clamp01((0.35 - hp) / 0.3) * 0.4; const by = l.hurt[Team.WEST] >= l.hurt[Team.EAST] ? 1 : -1, lean = moon && off < 0 ? by * 0.075 * ease((0.9 - hp) / 0.9) : 0; mem.lean += old ? lean - mem.lean : (lean - mem.lean) * Math.min(1, dt * 2);
            // ── It leaves ──
            const rise = mem.rise = off < HOLD ? 0 : AWAY * (off - HOLD) ** 2, rattle = off >= 0 && off < 90 ? Math.sin(off * 1.9) * 0.35 : 0;
            for (const o of bits) if (o.mode === HOME) {
                const tag = o.p.tag ?? '', n = +tag.slice(-1);
                if (moon && /^(v|core|lid|fin)0$/.test(tag)) { over(o, 0, 5, 0, 1, 0, mem.lean); o.pos.y += rise; o.pos.x += rattle; if (rise > 1500) lost(o); }
                else if (tag.startsWith('arm')) {
                    if (off < 0 && hp < 0.72 - n * 0.24) { go(o, -14, 0, 0.5); continue; }
                    TURN.setFromAxisAngle(UPRIGHT, 1.35 * ease(off / 34)); o.pos.set(...o.p.at).sub(SWING).applyQuaternion(TURN).add(SWING); o.q.copy(o.home).premultiply(TURN);
                } else if (tag.startsWith('drum')) { const want = luck(n + 20) * 0.9 > hp ? 1 : 0; mem.tipped[n] = old ? want : Math.min(want, mem.tipped[n] + dt * 2.2); if (want) { const a = luck(n) * 6.283; over(o, o.p.at[0] + Math.cos(a) * 2, 1.2, o.p.at[2] + Math.sin(a) * 2, Math.cos(a), Math.sin(a), Math.PI / 2 * mem.tipped[n] ** 2); } }
                else if (mem.shake && !STAYS.has(tag) && /^(v|core|lid|top)/.test(tag)) { o.pos.set(...o.p.at); o.pos.x += mem.shake * Math.sin(mem.clock * 47 + n * 2); o.pos.y += mem.shake * Math.abs(Math.sin(mem.clock * 39 + n)); }
            }
        } else {
            // ── It goes up in one go ──
            const k = clamp01((t - 1) / kind.ticks), [tx, ty, tz] = kind.turn;
            for (const o of bits) if (o.mode === HOME) {
                const tag = o.p.tag ?? '', n = +tag.slice(-1), a = o.p.at;
                if (tag.startsWith('core')) lost(o);
                else if (tag.startsWith('drum')) {
                    // Thrown to where the rules have it go off, and it burns there until then
                    const p = l.pools[n]; if (!p) continue; if (t >= drumAt(n)) { lost(o); continue; }
                    const d = clamp01((t - 1) / (DRUMS.down - 1)), to = luck(n * 3) * 6.283, px = p.x - x, pz = p.y - y, near = clamp01((t - drumAt(n) + 34) / 34); FLAT.setFromEuler(EU.set(0, to, Math.PI / 2));
                    o.pos.set(a[0] + (px - a[0]) * d, a[1] + (floor(px, pz) + 2 - a[1]) * d + 4 * kind.rise * d * (1 - d) * (0.8 + 0.5 * luck(n + 5)), a[2] + (pz - a[2]) * d); SPIN.set(Math.cos(to), 0.4, Math.sin(to)).normalize(); o.q.copy(FLAT).premultiply(TURN.setFromAxisAngle(SPIN, (1 - d) * 15));
                    if (d >= 1) { o.pos.y += near * 0.5 * Math.abs(Math.sin(mem.clock * 41)); o.pos.x += near * 0.4 * Math.sin(mem.clock * 53); } o.dark = Math.max(o.dark, 0.35 * d);
                } else if (kind.flies(o.p)) {
                    EU.set(tx * k * 2, ty * k * side, tz * k * side); TURN.setFromEuler(EU); o.pos.set(...a).sub(kind.mid).applyQuaternion(TURN).add(kind.mid); o.pos.x += kind.off.x * k * side; o.pos.z += kind.off.z * k; const lands = floor(kind.mid.x + kind.off.x * side, kind.mid.z + kind.off.z); o.pos.y += (kind.off.y + lands) * k + 4 * kind.hop * k * (1 - k); o.q.copy(o.home).premultiply(TURN); o.dark = Math.max(o.dark, Math.min(0.85, 1.4 * k * (0.5 + 0.5 * luck(o.i))));
                } else if (tag.startsWith('leg')) {
                    // The tower is pushed over, away from it
                    const m = clamp01((t - 4) / 120), turn = Math.PI / 2 * (0.1 * ease(m / 0.3) + 0.9 * m ** 2.4) * (n ? 1 : 0.16); over(o, -22, 2.4 + (n ? 11.6 : 0), 0, -1, 0.14, turn); o.pos.y -= (n ? 9 : 0) * m ** 4;
                    if (m >= 1 && n) { o.mode = LIES; o.age = 1; o.pos.y = floor(o.pos.x, o.pos.z) + Math.max(1, (o.pos.y - 2) * 0.9); } o.dark = Math.max(o.dark, Math.min(0.8, m * (0.4 + luck(o.i))));
                } else if (STAYS.has(tag)) {
                    if (tag !== 'pad' && luck(o.i * 5) < 0.42) go(o, 0, -4, 1.1); else { if (tag !== 'pad') over(o, a[0], 1, a[2], a[0] + 0.01, a[2] + 4, 0.25 * luck(o.i + 2)); else if (old || t < 30) o.pos.y = a[1] + (luck(o.i) - 0.6) * 1.1; o.dark = Math.max(o.dark, Math.min(0.92, old ? 0.9 : t / 20)); }
                } else if (/^v/.test(tag) && !moon && a[1] < 6) { o.dark = Math.max(o.dark, Math.min(0.95, old ? 0.9 : t / 25)); over(o, a[0], a[1], a[2], a[0] - of(o).x + 0.01, 0, 0.35 * (luck(o.i) - 0.2)); } // the bellies stay in their saddles
                else { const v = /^(v|lid|top)/.test(tag) ? of(o) : null; go(o, v ? v.x : 0, v ? v.z : 0, v ? 1.9 : 1.2, v ? 2.4 : 1.2); if (!old && tag.startsWith('lid')) o.vel.y = (60 + 45 * Math.random()) * kind.hard; }
            }
            if (!old) for (const o of bits) if (o.mode !== GONE && o.mode !== HOME && o.dark < 0.85) o.dark = Math.min(0.85, o.dark + dt * 0.5 * (0.3 + luck(o.i * 3))); if (old) for (const o of bits) if (o.mode === LIES) o.dark = 0.5 + 0.35 * luck(o.i * 3);
            // The blow that throws people goes through the grass
            const far = old || mem.blow >= THROW_R ? 0 : THROW_R * (1 - (1 - clamp01(t / 20)) ** 2); if (old) mem.blow = THROW_R; for (; mem.blow < far; mem.blow += 12) { const r = mem.blow; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); stamp(x + c * r, y + s * r, 14, 0.75, 0, c * 0.75, s * 0.75); } }
        }
        // ── What burns ──
        fires.leaks.forEach((f, i) => { const o = mem.lost[LEAKS[i]]; if (o) { const v = of(o); f.position.set(o.p.at[0] + (o.p.at[0] - v.x) * 0.08, up + mem.rise + o.p.at[1] - 2, o.p.at[2] + (o.p.at[2] - v.z) * 0.08); } f.userData.heat += ((o && t < 0 && mem.rise < 1500 ? 1 : 0) - f.userData.heat) * glide; });
        fires.vents.forEach((f, i) => { const v = kind.vessels[i], top = moon ? i ? v.y + 13 : v.y + 20 : 22.6; f.position.set(v.x + (moon && !i ? 7 : 0), up + top, moon ? v.z : 1); f.userData.heat += ((t < 0 && off < 0 ? 1.7 * clamp01((1 - hp) * 1.7 - i * 0.4) : 0) - f.userData.heat) * glide * (0.8 + 0.2 * Math.sin(mem.clock * 23 + i)); });
        fires.drums.forEach((f, i) => { const o = bits.find(q => q.p.tag === 'drum' + i)!, on = t > 2 && o.mode === HOME, near = clamp01((t - drumAt(i) + 60) / 60); f.position.copy(o.pos); f.position.y += up; f.userData.heat = on ? t < DRUMS.down ? 0.55 : 0.5 + 1.1 * near : 0; });
        const pyre = t > 1 && t < BURNS ? Math.min(1, (BURNS - t) / 250) : 0; fires.pad.forEach((f, i) => { const a = i * 2.4, r = i ? 8 + 15 * luck(i) : 0; f.position.set(Math.cos(a) * r, up + 1.4, Math.sin(a) * r * 0.8); f.userData.heat += (pyre - f.userData.heat) * glide; });
        const fly = clamp01((t - 1) / kind.ticks); SPIN.copy(kind.mid).addScaledVector(kind.off, fly); fires.flight.position.set(SPIN.x * side, up + SPIN.y + 4 * kind.hop * fly * (1 - fly), SPIN.z); fires.flight.userData.heat = t > 0 && t < kind.ticks + 420 ? t < kind.ticks ? 1.3 : 0.9 * (1 - (t - kind.ticks) / 420) : 0;
        fires.jets.forEach((f, i) => { const [jx, jy, jz] = [[0, 2, 0], [0, -12, 0], [0, -25, 0], [5, -2, 4], [-5, -2, -4]][i]; f.position.set(jx, up + jy + mem.rise, jz); f.userData.heat = off > 6 && mem.rise < 1500 ? 1 : 0; });
        if (mem.smoke) Object.assign(mem.smoke, { x, z: y, y: up + 14, r: 24, k: moon ? 0 : t < 0 ? 1.4 * ease((0.9 - hp) / 0.6) : 1.5 * ease((BURNS + 250 - t) / 400) });
        if ((mem.beat += dt) > 0.6) { mem.beat = 0; if (t > 0 && t < BURNS) stamp(x, y, 40, 0.4, 1, 0, 0, true); }
        mem.fresh = false;
    };
    return <>
        <Works plan={blocks} x={x} z={y} up={up} g={kind.g} floor={floor} think={think} rail={rail} name="fuel" tell={{ fires, mem, side }} />
        <group ref={group} position={[x, 0, y]} />
    </>;
};
