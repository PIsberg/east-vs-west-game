// @lat: [[lat.md/scenery#Scenery#Bridges]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CANVAS_HEIGHT, getMoveClass } from '../constants';
import { MapType, Particle, TerrainObject, Unit } from '../types';
import { SPANS, Span } from '../utils/relief';
import { burnAt } from './FireFx';
import { lcg } from './groundTexture';
import { channelsOf } from './River';
import { FLOW, splash } from './Water';
import { DEPTH } from './kit';
import { AFLOAT, AIR, Bit, bitOf, Blasts, carry, COMING, fly, GEO, GONE, HOME, hurl, isThere, LIES, lost, Piece, recall, seedOf, settle, show, thick } from './loose';

// ── Bridges, plank by plank ─────────────────────────────────────────────────
// A bridge is a kit of stiff pieces, and what the rules know as its health is how many of
// them are still where they belong. A shell knocks out those next to it; they fall, and the
// river takes them along. At the end the span folds and only its ends and some piles are
// left. Mended, it is laid again from both banks, piece by piece. Planks give under whoever
// crosses, and an old timber bridge smokes before it goes.
//
// All pieces of all bridges are two instanced meshes, boxes and round posts (loose.ts). A piece
// that lies still costs nothing. The deck arches (SPANS in relief.ts), and whoever is on it is
// drawn up there. For the eye only: the rules know a rectangle and a number.

interface Part extends Piece {
    back: number;    // a broken bridge gets it back once this share of its skin is there
    t: number;       // where along it, -1 to 1
}
interface Style { rise: number; pieces: Part[]; burns?: boolean }

const TIMBER: Partial<Record<MapType, { plank: string[]; rail: string; pile: string; stone: string; rope?: boolean; snow?: boolean }>> = {
    [MapType.COUNTRYSIDE]: { plank: ['#a87c50', '#96693f', '#b98d5d', '#8d633c'], rail: '#7a5636', pile: '#5b4128', stone: '#8d867a' },
    [MapType.DESERT]:      { plank: ['#cfae7c', '#bd9763', '#dabd8e', '#b18b58'], rail: '#a07d4f', pile: '#8a6a42', stone: '#c08c5c', rope: true },
    [MapType.ARCHIPELAGO]: { plank: ['#a3957e', '#8d7f69', '#b3a58c', '#7f725e'], rail: '#8b7c66', pile: '#6a5d4b', stone: '#968f80', rope: true },
    [MapType.WINTER]:      { plank: ['#7f6246', '#735739', '#dfe7ee', '#8a6c4e'], rail: '#5d452f', pile: '#4a3726', stone: '#93a0ad', snow: true },
};

/** How high the deck is over the banks, at t from -1 to 1 along it */
export const archOf = (rise: number, t: number) => rise * 0.5 * (1 + Math.cos(Math.PI * Math.max(-1, Math.min(1, t))));
const build = (map: MapType, w: number, h: number, seed: number): Style => {
    const rnd = lcg(seed), p: Part[] = [], put = (o: Partial<Part> & Pick<Part, 'size' | 'at' | 'color' | 't'>) => { p.push({ shape: 'box', rot: [0, 0, 0], back: 0, ...o }); };
    const pick = (l: string[]) => l[Math.floor(rnd() * l.length)], half = w / 2;
    const metal = map === MapType.VOLCANO || map === MapType.MOON, rise = map === MapType.URBAN || map === MapType.MOON ? 0 : metal ? 5 : 7;
    const y = (t: number) => archOf(rise, t) + 0.6, lean = (t: number) => Math.atan2(y(t + 0.02) - y(t - 0.02), 0.04 * half);
    // A run of short pieces along the curve
    const run = (n: number, z: number, up: number, thick: number, deep: number, color: string, back: (t: number) => number, o: Partial<Part> = {}) => {
        for (let i = 0; i < n; i++) { const t = -1 + (2 * i + 1) / n; put({ size: [w / n / Math.cos(lean(t)) + 0.4, thick, deep], at: [t * half, y(t) + up, z], rot: [0, 0, lean(t)], color, back: back(t), t, ...o }); }
    };

    if (map === MapType.URBAN) {
        // A gate through the wall: two piers, a lintel over them and the road under it
        const pale = ['#9aa1ab', '#8b929c', '#a6acb5'];
        for (const x of [-1, 1]) put({ size: [half, 0.5, h + 2], at: [x * half / 2, 0.25, 0], color: '#3c3f45', firm: true, t: x });
        for (let i = 0; i < 4; i++) put({ size: [9, 0.1, 1.4], at: [-half + (i + 0.5) * w / 4, 0.56, 0], color: '#e0b43a', firm: true, t: 0 });
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) for (const x of [-1, 1]) put({ size: [w * 0.19, 5.4, 9], at: [x * w * 0.1, 2.7 + k * 5.4, s * (h / 2 + 5)], color: pick(pale), skin: k > 1, firm: k < 2, t: 0.1 * x });
        for (let i = 0; i < 4; i++) for (const x of [-1, 1]) put({ size: [4.6, 4.4, h / 4 + 0.1], at: [x * w * 0.16, 19.4, (i - 1.5) * h / 4], color: pick(pale), skin: true, t: 0.1 * x });
        for (const x of [-1, 1]) for (let i = 0; i < 8; i++) put({ size: [0.5, 1.9, h / 8], at: [x * (w * 0.16 + 2.5), 18.4, (i - 3.5) * h / 8], color: i % 2 ? '#22252a' : '#e8b62e', back: 0.95, t: 0.2 * x });
        for (const s of [-1, 1]) for (const x of [-1, 1]) { // the doors stand open, a lamp over each
            put({ size: [15, 13, 1.2], at: [x * (w * 0.19 + 8.5), 6.9, s * (h / 2 + 1)], rot: [0, -x * s * 0.35, 0], color: '#56646f', back: 0.9, t: 0.3 * x });
            for (const y of [3, 10]) put({ size: [14, 1, 1.7], at: [x * (w * 0.19 + 8.5), y, s * (h / 2 + 1)], rot: [0, -x * s * 0.35, 0], color: '#3f4a53', back: 0.9, t: 0.3 * x });
            put({ size: [2, 1.8, 2], at: [x * w * 0.16, 22.4, s * h / 3], color: '#ff5a3c', back: 0.97, t: 0.1 * x });
        }
        return { rise, pieces: p };
    }
    if (metal) {
        const moon = map === MapType.MOON, plate = moon ? ['#a7adb8', '#969ca8', '#b4bac4'] : ['#6b625d', '#5d5551', '#786e68'], beam = moon ? '#c7ccd5' : '#4d4643', n = 11;
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const t = -1 + (2 * i + 1) / n; put({ size: [w / n - 0.35, 0.8, h / 2 - 1.3], at: [t * half, y(t), s * (h / 4 - 0.4)], rot: [0, 0, lean(t)], color: pick(plate), skin: true, t }); }
        for (const z of [-h / 2 + 0.6, 0, h / 2 - 0.6]) run(6, z, -1.2, 1.8, 1.3, beam, t => 0.55 - 0.4 * Math.abs(t));
        for (const s of [-1, 1]) {
            const z = s * (h / 2 - 0.4), high = 7.5;
            run(6, z, high, 1.1, 1.1, beam, t => 0.9 - 0.4 * Math.abs(t));
            for (let i = 0; i <= 6; i++) { const t = -1 + i / 3; put({ size: [0.9, high, 0.9], at: [t * half * 0.985, y(t) + high / 2, z], color: beam, back: 0.85 - 0.4 * Math.abs(t), t }); }
            for (let i = 0; i < 6; i++) { const t = -1 + (2 * i + 1) / 6, l = w / 6; put({ size: [Math.hypot(l, high) - 0.6, 0.6, 0.6], at: [t * half, y(t) + high / 2, z], rot: [0, 0, (i % 2 ? -1 : 1) * Math.atan2(high, l) + lean(t)], color: beam, back: 0.88 - 0.4 * Math.abs(t), t }); }
            for (const x of [-1, 1]) put({ size: [2.2, high + 2, 2.2], at: [x * (half - 1), high / 2, z], color: '#e0a92e', firm: true, t: x });
        }
        return { rise, pieces: p };
    }

    const look = TIMBER[map] ?? TIMBER[MapType.COUNTRYSIDE]!, n = Math.round(w / 4.3);
    for (let i = 0; i < n; i++) {
        const t = -1 + (2 * i + 1) / n, cut = (rnd() - 0.5) * h * 0.4, long = (a: number, b: number) => put({ size: [w / n - 0.35, 0.8, b - a - 0.2], at: [t * half, y(t) + (rnd() - 0.5) * 0.22, (a + b) / 2], rot: [0, (rnd() - 0.5) * 0.03, lean(t)], color: pick(look.plank), skin: true, t });
        long(-h / 2 - rnd() * 0.8, cut); long(cut, h / 2 + rnd() * 0.8);
    }
    for (const z of [-h / 2 + 2.4, 0, h / 2 - 2.4]) run(5, z, -1.3, 1.7, 1.6, look.pile, t => 0.5 - 0.35 * Math.abs(t));
    for (const t of [-0.56, 0, 0.56]) {
        const top = y(t) - 1.4;
        for (const z of [-h / 2 + 1, 0, h / 2 - 1]) put({ shape: 'log', size: [2.3, top + 5, 2.3], at: [t * half, (top - 5) / 2, z], rot: [Math.sign(z) * -0.05, 0, 0], color: look.pile, back: 0.28, t, firm: t !== 0 });
        for (const s of [-1, 1]) put({ size: [0.7, 0.9, h * 0.5], at: [t * half + 1.4, top * 0.55, s * h / 4], rot: [s * 0.16, 0, 0], color: look.pile, back: 0.3, t });
    }
    for (const s of [-1, 1]) {
        const z = s * (h / 2 - 0.9), posts = 7;
        for (let i = 0; i < posts; i++) {
            const t = -1 + (2 * i) / (posts - 1), end = i === 0 || i === posts - 1, back = 0.92 - 0.3 * Math.abs(t);
            put({ shape: 'log', size: [end ? 2.4 : 1.5, end ? 8 : 5.6, end ? 2.4 : 1.5], at: [t * half * 0.98, y(t) + (end ? 2.4 : 2.7), z], color: look.rail, back, t, firm: end });
            if (look.snow) put({ size: [end ? 2.6 : 1.8, 0.8, end ? 2.6 : 1.8], at: [t * half * 0.98, y(t) + (end ? 6.7 : 5.8), z], color: '#f3f7fa', back, t, firm: end });
        }
        if (look.rope) for (let i = 0; i < posts - 1; i++) for (let k = 0; k < 3; k++) { // it sags between the posts
            const t = -1 + (2 * (i + (k + 0.5) / 3)) / (posts - 1), l = w / (posts - 1) / 3;
            put({ size: [l + 0.5, 0.55, 0.55], at: [t * half * 0.98, y(t) + (k === 1 ? 3.6 : 4.2), z], rot: [0, 0, lean(t) + (k - 1) * 0.28], color: '#d9c49a', back: 0.95 - 0.3 * Math.abs(t), t });
        } else {
            run(6, z, 5, 0.9, 0.9, look.rail, t => 0.95 - 0.3 * Math.abs(t)); run(6, z, 2.9, 0.7, 0.6, look.rail, t => 0.94 - 0.3 * Math.abs(t));
            if (look.snow) run(6, z, 5.7, 0.6, 1.2, '#f3f7fa', t => 0.97 - 0.3 * Math.abs(t));
        }
        for (const x of [-1, 1]) for (let k = 0; k < 3; k++) put({ size: [5 + rnd() * 3, 3 + rnd() * 1.6, 4.5 + rnd() * 2], at: [x * (half + 0.5 + k * 2.2), 0.3 - k * 0.5, s * (h / 2 + 1.6 + rnd())], rot: [rnd() * 0.3, rnd() * 3, rnd() * 0.3], color: look.stone, firm: true, t: x });
    }
    return { rise, pieces: p, burns: true };
};

// ── What becomes of a piece ─────────────────────────────────────────────────

interface Bridge { t: TerrainObject; style: Style; bits: Bit<Part>[]; skin: number; broken: boolean; span: Span; fell: number; flames: { obj: THREE.Object3D; out: () => void }[]; busy: number }
type Below = 'water' | 'ground' | 'lava' | 'void';

const GRAIN = (() => { let tex: THREE.CanvasTexture | null = null; return () => {
    if (tex || typeof document === 'undefined') return tex;
    const c = document.createElement('canvas'), g = c.getContext('2d')!, r = lcg(77); c.width = 128; c.height = 128;
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) { const v = 120 + r() * 120; g.strokeStyle = `rgba(${v},${v},${v},0.5)`; g.lineWidth = 0.6 + r() * 2; const x = r() * 128, b = (r() - 0.5) * 10; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + b, 40, x - b, 90, x + b * 0.4, 128); g.stroke(); }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(70,70,70,0.55)'; g.beginPath(); g.ellipse(r() * 128, r() * 128, 3, 6, 0, 0, 7); g.fill(); }
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}; })();

export const Bridges = ({ terrain, units, particles, mapType, fx, marker }: { terrain: TerrainObject[], units: Unit[], particles: Particle[], mapType: MapType, fx: 'high' | 'low', marker: React.ReactNode }) => {
    const live = useRef({ units, particles }); live.current = { units, particles };
    const meshes = { box: useRef<THREE.InstancedMesh>(null!), log: useRef<THREE.InstancedMesh>(null!) }, group = useRef<THREE.Group>(null!);
    const mine = terrain.filter(t => t.type === 'bridge' && !t.natural), key = mapType + mine.map(t => t.id).join();
    const made = useMemo(() => {
        const n = { box: 0, log: 0 }, list: Bridge[] = mine.map(t => {
            const w = t.width || 85, h = t.height || 40, style = build(mapType, w, h, seedOf(t));
            const bits = style.pieces.map(p => bitOf(p, n[p.shape as 'box' | 'log']++));
            // The scene is built anew when somebody changes the effects: what has fallen by then has fallen
            const broken = t.state === 'broken';
            if (broken) for (const o of bits) if (!o.p.firm && Math.abs(o.p.t) < 0.8) lost(o);
            return { t, style, bits, skin: bits.filter(b => b.p.skin).length, broken, span: { x: t.x, z: t.y, w: w / 2, d: h / 2, rise: style.rise, level: broken ? 0 : 1 }, fell: broken ? 9 : 0, flames: [], busy: 2 };
        });
        return { list, n };
    }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
    const blast = useRef(new Blasts()).current;
    const channels = useMemo(() => channelsOf(terrain), [terrain]);
    // What a piece falls into: ice thaws and rivers run dry, so ask the river as it is now
    const beds = useMemo(() => new Map(mine.map(b => {
        const s = terrain.find(r => (r.type === 'river' || r.type === 'bed') && Math.abs(r.y - b.y) < 14 && Math.abs(r.x - b.x) < 60);
        const dry = !s || s.type === 'bed' || s.frozen || mapType === MapType.URBAN || mapType === MapType.DESERT;
        return [b.id, (s?.chasm ? 'void' : dry ? 'ground' : s!.lava ? 'lava' : 'water') as Below];
    })), [terrain, mapType]); // eslint-disable-line react-hooks/exhaustive-deps

    // How high the deck is belongs to whoever asks for the height of the ground. An old scene is
    // cleared away after the new one is up, so it may only take back what is its own.
    useEffect(() => { for (const b of made.list) SPANS.set(b.t.id, b.span); return () => { for (const b of made.list) { if (SPANS.get(b.t.id) === b.span) SPANS.delete(b.t.id); b.flames.forEach(f => f.out()); } }; }, [made]);
    const draw = (b: Bridge, o: Bit<Part>) => show(meshes[o.p.shape as 'box' | 'log'].current, o, b.t.x, 0, b.t.y);
    useEffect(() => { for (const b of made.list) for (const o of b.bits) { o.shown = -1; draw(b, o); } }, [made, fx]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta);
        blast.hear(live.current.particles, dt, p => {
            for (const b of made.list) for (const o of b.bits) { // the whole deck jumps
                const d = Math.hypot(b.t.x + o.p.at[0] - p.x, b.t.y + o.p.at[2] - p.y);
                if (o.mode === HOME && !o.p.firm && d < p.r * 2.6 + 12) { o.dv += (1 - d / (p.r * 2.6 + 12)) * (6 + p.r * 0.5); b.busy = 2; }
            }
        });
        for (const b of made.list) {
            const { t, bits, span } = b, below = beds.get(t.id) ?? 'ground', g = below === 'void' ? 14 : 78, health = Math.max(0, Math.min(1, (t.health ?? 320) / 320)), broken = t.state === 'broken';
            const knock = (o: Bit<Part>, hard: number) => blast.age < 1.2 ? hurl(o, t.x + o.p.at[0] - blast.x, t.y + o.p.at[2] - blast.y, hard) : hurl(o, Math.random() - 0.5, Math.random() - 0.5, hard);
            if (broken && !b.broken) { // the span goes
                b.fell = 0; b.busy = 3;
                for (const o of bits) if (o.mode === HOME && !o.p.firm && (Math.abs(o.p.t) < 0.74 + Math.random() * 0.2)) knock(o, 0.35 + 0.65 * Math.random() * (1 - Math.abs(o.p.t)));
            }
            b.broken = broken;
            const have = bits.reduce((s, o) => s + (o.p.skin && isThere(o) ? 1 : 0), 0), want = Math.round(b.skin * (broken ? 0.2 + 1.1 * Math.min(0.5, health) : 0.5 + 0.5 * health));
            if (!broken && have > want) { // what the last shell was next to
                const at = blast.age < 1.5 ? blast : { x: t.x + (Math.random() - 0.5) * span.w, y: t.y + (Math.random() - 0.5) * span.d };
                const d = (o: Bit<Part>) => Math.hypot(t.x + o.p.at[0] - at.x, t.y + o.p.at[2] - at.y) + Math.random() * 14;
                for (const [, o] of bits.filter(o => o.p.skin && o.mode === HOME).map(o => [d(o), o] as const).sort((p, q) => p[0] - q[0]).slice(0, have - want)) knock(o, 0.8);
                b.busy = 3;
            } else if (have < want && (!broken || b.fell > 1.2)) { // from the banks inwards
                bits.filter(o => o.p.skin && !isThere(o)).sort((p, q) => Math.abs(q.p.t) - Math.abs(p.p.t)).slice(0, want - have).forEach((o, k) => recall(o, k * 0.09));
                b.busy = 3;
            }
            const share = have / b.skin;
            if (b.fell > 1.2 || !broken) for (const o of bits) if (!o.p.skin && !isThere(o) && share >= o.p.back * (broken ? 0.8 : 0)) { recall(o, Math.random() * 0.3); b.busy = 3; }
            // A handrail with nothing under it goes too
            if (!broken && share < 0.8) for (const o of bits) if (o.mode === HOME && !o.p.skin && !o.p.firm && o.p.back > 0.6 && 1 - share > 0.6 * (0.2 + o.p.back % 0.07 / 0.07) && blast.age < 0.5 && Math.hypot(t.x + o.p.at[0] - blast.x, t.y + o.p.at[2] - blast.y) < blast.r + 9) { knock(o, 0.7); b.busy = 3; }
            b.fell += dt;
            const level = broken ? Math.max(0, 1 - b.fell * b.fell * 4.5) : Math.min(1, span.level + dt * 4);
            span.level = level;

            // It gives under whoever crosses
            const loads: [number, number, number][] = [];
            for (const u of live.current.units) { const dx = u.position.x - t.x; if (Math.abs(dx) < span.w + 8 && Math.abs(u.position.y - t.y) < span.d + 4 && !u.boarded && u.health > 0) { const c = getMoveClass(u.type); loads.push([dx, u.position.y - t.y, c === 'tracked' ? 1 : c === 'wheeled' ? 0.6 : 0.14]); } }
            if (loads.length) b.busy = 1.5;
            if (b.busy <= 0) continue;
            b.busy -= dt;
            for (const o of bits) {
                if (o.mode === HOME) {
                    if (o.p.firm) continue;
                    let press = 0;
                    if (o.p.skin && loads.length) for (const [x, z, k] of loads) { const d = Math.abs(x - o.p.at[0]), far = k > 0.5 ? 17 : 4; if (d < far && (k > 0.5 || Math.abs(z - o.p.at[2]) < o.p.size[2] / 2)) press = Math.max(press, k * (1 - d / far)); }
                    if (!press && !o.dip && !o.dv) continue;
                    o.dv += ((-0.62 * press - o.dip) * 420 - o.dv * 9) * dt; o.dip += o.dv * dt;
                    if (!press && Math.abs(o.dip) < 0.01 && Math.abs(o.dv) < 0.2) o.dip = o.dv = 0;
                    o.dip = Math.max(-1.6, Math.min(6, o.dip));
                } else if (o.mode === AIR) {
                    b.busy = Math.max(b.busy, 1);
                    if (fly(o, dt, g, below === 'void' ? -120 : thick(o))) { if (below === 'void') lost(o); else { o.pos.y = below === 'ground' ? thick(o) : 0.35; o.mode = below === 'ground' ? LIES : AFLOAT; if (below === 'water') splash(t.x + o.pos.x, t.y + o.pos.z, 0.04 + Math.min(0.2, o.p.size[0] * o.p.size[2] * 0.0012)); } }
                } else if (o.mode === AFLOAT || o.mode === LIES) {
                    if (o.mode === LIES && o.age > 0.6) continue;
                    b.busy = Math.max(b.busy, 0.5); settle(o, dt);
                    if (o.mode === AFLOAT) {
                        const ch = channels.reduce((a, c) => !a || Math.abs(c.xAt(t.y) - t.x) < Math.abs(a.xAt(t.y) - t.x) ? c : a, channels[0]), z = t.y + o.pos.z, v = below === 'lava' ? 5 : FLOW;
                        if (ch) o.pos.x += ch.xAt(z + v * dt) - ch.xAt(z);
                        o.pos.z += v * dt * (0.8 + 0.4 * ((o.i * 0.618) % 1)); o.pos.y = 0.35 + Math.sin(o.age * 2.4 + o.i) * 0.22;
                        if (below === 'lava') { o.dark = Math.min(1, o.age * 0.9); o.pos.y -= o.age * 0.5; if (o.age > 3) lost(o); }
                        else { const left = Math.min(1, (13 + (o.i % 7) - o.age) / 3, (CANVAS_HEIGHT + 60 - z) / 40); o.pos.y -= (1 - left) * 1.6; if (left <= 0) lost(o); }
                    }
                } else if (o.mode === COMING) { b.busy = Math.max(b.busy, 0.5); if (carry(o, dt)) o.dv = -9; }
                draw(b, o);
                if (o.mode === GONE) o.pos.y = -20;
            }
        }
        // Timber that has had enough burns before it falls
        for (const b of made.list) if (b.style.burns) {
            const h = (b.t.health ?? 320) / 320, heat = b.t.state === 'broken' ? Math.max(0, 0.8 - b.fell * 0.3) : Math.max(0, Math.min(1, (0.42 - h) / 0.25));
            if (heat > 0.05 && !b.flames.length) for (const [dx, dz] of [[-0.45, 0.7], [0.5, -0.6], [0.1, 0.8]]) { const obj = new THREE.Object3D(); obj.position.set(b.t.x + dx * b.span.w, 0, b.t.y + dz * b.span.d); group.current.add(obj); obj.userData.at = dx; b.flames.push({ obj, out: burnAt(obj, 9) }); }
            for (const f of b.flames) { f.obj.userData.heat = heat; f.obj.position.y = 0.6 + archOf(b.span.rise, f.obj.userData.at) * b.span.level; f.obj.updateMatrixWorld(true); }
            if (heat <= 0.05 && b.flames.length) { b.flames.forEach(f => { f.out(); group.current.remove(f.obj); }); b.flames = []; }
        }
    });
    const map = mapType === MapType.URBAN || mapType === MapType.VOLCANO || mapType === MapType.MOON ? null : GRAIN();
    return <group ref={group} name="bridges" userData={{ bridges: made.list }}>
        {(['box', 'log'] as const).map(s => made.n[s] > 0 && <instancedMesh key={s + key} ref={meshes[s]} args={[GEO[s], undefined as any, made.n[s]]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}>
            <meshStandardMaterial map={map} roughness={map ? 0.95 : 0.7} />
        </instancedMesh>)}
        {mine.filter(t => t.state === 'broken').map(t => <group key={t.id} position={[t.x, 0.5, t.y]}>{marker}</group>)}
    </group>;
};
