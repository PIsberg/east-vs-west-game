import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Particle, Team } from '../types';
import type { Rail } from '../goldTrain';
import { railX } from '../goldTrain';
import { LANDMARK_HP, Landmark, TOPPLE } from '../landmarks';
import { Blasts, HOME, LIES, hurl, lost } from './loose';
import { Works, luck, wear, type Bits, type Block } from './Works';

// ── The tower on the wall ───────────────────────────────────────────────────
//
// A shaft in storeys, eight plates to each, and the guards' cabin on top. Shells take plates out
// of it on the side they come from. The rules drop it away from whoever did more of that, and it
// leans that way long before: who looks up knows on whom it will come down. It breaks in the
// fall, the top lagging behind, and what it leaves across the wall is low enough to walk over.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
const FOOT = 18, STOREYS = 10, RISE = 7.8, CABIN = FOOT + STOREYS * RISE; // where the shaft starts, and the cabin
const round = (y: number) => 12.6 - 4.2 * (y - FOOT) / (CABIN - FOOT);
const CONCRETE = ['#9aa0a5', '#8d9399', '#a5aaad', '#949a9c'];

const plan = (): Block[] => {
    const out: Block[] = []; let n = 0;
    const put = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); n++; };
    /** One of eight round the middle, its face outwards */
    const round8 = (k: number, r: number, y: number, size: [number, number, number], color: string, more: Partial<Block> = {}) => { const a = (k + 0.5) * Math.PI / 4; put({ size, at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0, a, 0], color, ...more }); };
    // The block it stands on, in courses, with a door on either side and sandbags beside it
    put({ size: [33, 16, 29], at: [0, 7, 0], color: '#22272b' });
    for (let r = 0; r < 3; r++) {
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) put({ size: [9.6 + 0.3 * (r % 2), 4.9, 3 + luck(n) * 0.6], at: [(k - 1.5) * 9.9, 1.6 + r * 5.1, s * 15.6], color: CONCRETE[n % 4] });
        for (const s of [-1, 1]) for (const k of r < 2 ? [-1, 1] : [-1, 0, 1]) put({ size: [3 + luck(n) * 0.6, 4.9, 9.9], at: [s * 18, 1.6 + r * 5.1, k * 10.2], color: CONCRETE[(n + 1) % 4] });
    }
    for (const s of [-1, 1]) { put({ size: [1, 9, 7.4], at: [s * 18.2, 4, 0], color: '#3d4a45' }); put({ size: [2.2, 1.4, 11], at: [s * 18.6, 9.3, 0], color: '#c9a13c' }); for (let k = 0; k < 7; k++) put({ shape: 'bag', size: [3, 1.9, 5], at: [s * (23 + (k > 3 ? 0.4 : 0)), 0.8 + (k > 3 ? 1.5 : 0), -14 + k % 4 * 4.7 + (k > 3 ? 2.3 : 0)], rot: [0, 0.2 * luck(k), 0], color: '#a3946c' }); }
    put({ size: [39, 2.2, 35], at: [0, 16.6, 0], color: '#b3b7b8' });
    // The shaft
    for (let s = 0; s < STOREYS; s++) {
        const y = FOOT + (s + 0.5) * RISE, r = round(y), tag = s < 2 ? 'stump' : 'shaft', band = s === 3 || s === 6 || s === 9;
        put({ shape: 'log', size: [(r - 0.9) * 2, RISE, (r - 0.9) * 2], at: [0, y, 0], color: '#262b2f', tag: s < 1 ? undefined : 'core' });
        // Its bars, to be seen where a plate is missing, and lying about afterwards
        if (s % 2 === 0) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.15; put({ shape: 'log', size: [0.6, RISE * 2, 0.6], at: [Math.sin(a) * (r - 0.75), y + RISE / 2, Math.cos(a) * (r - 0.75)], rot: [0, 0, 0], color: '#7a5238', tag: s < 2 ? 'stump' : 'shaft' }); }
        for (let k = 0; k < 8; k++) {
            round8(k, r, y, [r * 0.84 - 0.2, RISE - 0.3, 1.9], band ? k % 2 ? '#d8d6cf' : '#b23c2c' : CONCRETE[(k * 3 + s) % 4], { tag, skin: true });
            if (!band && (k + s * 3) % 4 === 1) round8(k, r + 0.75, y + 0.4, [1.5, 4, 0.8], '#171b1e', { tag });
        }
    }
    for (let k = 0; k < 15; k++) { const y = FOOT + 2.5 + k * 5; put({ shape: 'log', size: [0.5, 4, 0.5], at: [0, y, round(y) + 1.9], rot: [0, 0, Math.PI / 2], color: '#4c5358', tag: y < FOOT + 15 ? 'stump' : 'shaft' }); }
    // The cabin: a collar, a floor that juts out, glass all round, a flat roof with a rail
    put({ shape: 'log', size: [25, 4.4, 25], at: [0, CABIN + 1.8, 0], color: '#7d848a', tag: 'cabin' }); put({ shape: 'log', size: [39, 1.7, 39], at: [0, CABIN + 4.8, 0], color: '#c2c6c7', tag: 'cabin' });
    for (let k = 0; k < 8; k++) {
        round8(k, 15, CABIN + 7.3, [12.2, 3.4, 1.4], '#8f979c', { tag: 'cabin', skin: true }); round8(k, 15.2, CABIN + 11.4, [11.4, 4.9, 0.8], k % 3 ? '#3b6276' : '#4b7d90', { tag: 'cabin', skin: true });
        const a = k * Math.PI / 4; put({ size: [1.3, 5.2, 1.3], at: [Math.sin(a) * 16, CABIN + 11.4, Math.cos(a) * 16], rot: [0, a, 0], color: '#d8dbdc', tag: 'cabin' });
        put({ size: [0.5, 3.6, 0.5], at: [Math.sin(a) * 18.4, CABIN + 7.3, Math.cos(a) * 18.4], color: '#565d62', tag: 'cabin' }); round8(k, 17, CABIN + 9, [14.2, 0.5, 0.5], '#565d62', { tag: 'cabin' });
    }
    put({ shape: 'log', size: [26, 9, 26], at: [0, CABIN + 10, 0], color: '#1d2226', tag: 'cabin' });
    put({ shape: 'log', size: [37, 2, 37], at: [0, CABIN + 14.9, 0], color: '#b23c2c', tag: 'cabin' }); put({ shape: 'log', size: [25, 2.6, 25], at: [0, CABIN + 16.9, 0], color: '#8b9297', tag: 'cabin' });
    // On the roof: two lamps, a radar that turns, the mast
    for (const s of [-1, 1]) { put({ size: [0.9, 2.6, 0.9], at: [s * 12, CABIN + 17, 9], color: '#565d62', tag: 'cabin' }); put({ size: [4.6, 3.4, 3], at: [s * 12, CABIN + 19, 9], rot: [0, s * 0.5, 0], color: '#4a5257', tag: 'cabin' }); put({ size: [3.9, 2.7, 0.5], at: [s * (12 + 0.8), CABIN + 19, 10.5], rot: [0, s * 0.5, 0], color: '#fff3c8', tag: 'cabin' }); }
    put({ shape: 'log', size: [1.6, 5, 1.6], at: [-7, CABIN + 20, -5], color: '#565d62', tag: 'cabin' }); put({ size: [13, 3.6, 1], at: [-7, CABIN + 23.4, -5], color: '#c6cacb', tag: 'radar' });
    put({ shape: 'log', size: [2, 15, 2], at: [5, CABIN + 25, -2], color: '#d8dbdc', tag: 'cabin' }); put({ shape: 'log', size: [1.2, 11, 1.2], at: [5, CABIN + 37, -2], color: '#b23c2c', tag: 'cabin' });
    for (const [y, w] of [[27, 9], [31, 6.5]]) put({ size: [w, 0.6, 0.6], at: [5, CABIN + y, -2], color: '#c6cacb', tag: 'cabin' }); put({ shape: 'stone', size: [2.8, 2.8, 2.8], at: [5, CABIN + 43, -2], color: '#ff5a48', tag: 'lamp' });
    return out;
};

const PIVOT = 9, TURN = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Euler();
/** How far over it is, so many ticks after it went: it hangs for a moment, then goes with all its weight */
const tilt = (t: number) => { const k = clamp01(t / TOPPLE.ticks); return Math.PI / 2 * (0.08 * ease(k / 0.35) + 0.92 * Math.pow(k, 3.2)); };
const LEAN = 0.055, WORN = 0.4, DUST = 0.15, CLEAR = 13; // how far it leans, how many plates it can lose, how many are only dust afterwards, and how far they are pulled off the tracks

export const Tower = ({ x, y, rail, lmRef, tickRef, particles, ground }: {
    x: number; y: number; rail?: Rail; lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number>; particles: Particle[]; ground: (x: number, z: number) => number;
}) => {
    const blocks = useMemo(plan, []), sight = useRef(particles); sight.current = particles;
    const mem = useRef({ blasts: new Blasts(), lean: 0, down: false, fresh: true, clock: 0 }).current;
    const line = (lz: number) => rail ? railX(rail, y + lz) - x : 1e5, beside = (lx: number, lz: number) => Math.abs(lx - line(lz));
    useFrame(({ clock }) => { mem.clock = clock.elapsedTime; });
    const think = (bits: Bits, dt: number) => {
        const l = lmRef.current; if (!l) return;
        const t = l.fell ? tickRef.current - l.fell : -1, hp = l.hp / LANDMARK_HP, b = mem.blasts, dir = t >= 0 ? l.dir : l.hurt[Team.WEST] >= l.hurt[Team.EAST] ? 1 : -1;
        b.hear(sight.current, dt, () => {});
        const falls = (o: Bits[number]) => o.p.tag && (o.p.tag !== 'stump' || luck(o.i * 3) < 0.45 && o.p.at[1] > FOOT + RISE);
        if (t < 0) {
            const shell = bits.filter(o => o.p.skin), want = Math.floor(shell.length * WORN * (1 - hp)), near = b.age < 3;
            wear(shell, want, near ? [b.x - x, 30 + 45 * Math.random(), b.y - y] : [0, 50, 0], o => { if (mem.fresh) lost(o); else hurl(o, o.p.at[0], o.p.at[2], 0.9); });
            const to = dir * LEAN * ease((1 - hp) / 0.9); mem.lean += mem.fresh ? to - mem.lean : (to - mem.lean) * Math.min(1, dt * 2.5);
        }
        if (t < TOPPLE.ticks) {
            const a = t < 0 ? mem.lean : dir * (Math.abs(mem.lean) + (Math.PI / 2 - Math.abs(mem.lean)) * tilt(t) / (Math.PI / 2)), k = clamp01(t / TOPPLE.ticks);
            for (const o of bits) if (o.mode === HOME && falls(o)) {
                // It breaks on the way: what is further up comes after, storey by storey
                const [px, py, pz] = o.p.at, up = Math.max(0, py - FOOT), late = 0.7 * Math.max(0, Math.abs(a) - Math.abs(mem.lean)) * Math.sqrt(1 - k) * clamp01(up / 90) * (0.85 + 0.3 * luck(o.i)), turn = a - Math.sign(a) * late, gap = 1 + 0.16 * k * k * luck(Math.floor(up / RISE));
                const cx = Math.sign(a || 1) * PIVOT * (t < 0 ? 0 : 1), rx = (px - cx), ry = up * gap, c = Math.cos(turn), s = Math.sin(turn);
                o.pos.set(cx + rx * c + ry * s, Math.max(1.5, FOOT * (1 - 0.9 * k * k * k) + (py < FOOT ? py - FOOT : 0) + ry * c - rx * s), pz);
                o.q.copy(o.home); if (o.p.tag === 'radar') o.q.premultiply(TURN.setFromAxisAngle(UP, mem.clock * 1.3)); o.q.premultiply(TURN.setFromAxisAngle(Z, -turn));
                if (o.p.tag === 'lamp') o.size = t < 0 && Math.sin(mem.clock * 3) < -0.3 ? 0.55 : 1;
            }
        } else if (!mem.down) {
            mem.down = true;
            for (const o of bits) if (falls(o) && o.mode === HOME) {
                if (o.p.tag === 'core' || o.p.tag === 'lamp' || luck(o.i * 11 + 3) < DUST) { lost(o); continue; }
                if (!mem.fresh) { hurl(o, dir * 0.7 + luck(o.i) - 0.5, (luck(o.i + 5) - 0.5) * 2.4, 0.4 + 0.5 * luck(o.i + 9)); continue; }
                // The scene was built anew: it has been lying there for a while
                o.mode = LIES; o.age = 1; o.pos.set(l.dir * (24 + (o.p.at[1] - FOOT) * 1.15 + 9 * luck(o.i)), 0, o.p.at[2] * 1.3 + 8 * (luck(o.i + 5) - 0.5)); o.pos.y = ground(x + o.pos.x, y + o.pos.z) + 1; o.q.setFromEuler(FLAT.set(Math.PI / 2, luck(o.i) * 6, 0));
                if (beside(o.pos.x, o.pos.z) < CLEAR) o.pos.x += Math.sign(o.pos.x - line(o.pos.z)) * CLEAR;
            }
        } else for (const o of bits) if (o.mode === LIES && beside(o.pos.x, o.pos.z) < CLEAR + 7 * luck(o.i + 2)) o.pos.x += Math.sign(o.pos.x - line(o.pos.z) || 1) * 34 * dt; // the line is cleared first
        mem.fresh = false;
    };
    return <Works plan={blocks} x={x} z={y} floor={(lx, lz) => Math.abs(lx) < 20 && Math.abs(lz) < 18 ? 14 : ground(x + lx, y + lz)} think={think} damp={0.15} name="tower" tell={{ line }} />;
};
