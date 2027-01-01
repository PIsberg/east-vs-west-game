import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Particle } from '../types';
import { BLAZE_TICKS, LANDMARK_HP, type Landmark } from '../landmarks';
import type { Rail } from '../goldTrain';
import { burnAt } from './FireFx';
import { stamp } from './Meadow';
import { Blasts, HOME, LIES, hurl, lost } from './loose';
import { fume, type Fume } from './Smoke';
import { Works, luck, wear, type Bits, type Block } from './Works';

// ── The refinery ────────────────────────────────────────────────────────────
//
// Two tanks of steel plates, two columns, a flare and a pump that nods. Every plate that is shot
// out is a hole the oil burns in, the flare grows with the pressure, and the pump gets slower
// until it stops. The rules blow it up in three places, one after the other, and then the ground
// burns where the oil ran to (`pools`): that is how it comes apart here as well.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v)), ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
export const TANKS = [{ x: -21, z: -11, r: 13, h: 18, go: 62 }, { x: 11, z: -12, r: 11, h: 15, go: 1 }] as const; // `go`: the blast of the rules that takes it
const COLUMNS = [{ x: -9, z: 15, h: 44, go: 8, to: 1, side: 0.5 }, { x: 1, z: 15, h: 35, go: 36, to: -0.5, side: 1 }] as const, FLARE = { x: 31, z: -14, h: 62, go: 30 };
const PUMP = { x: 22, y: 15.4, z: 15 }, SEGMENTS = 14, COURSES = 3, OVER = 48; // ticks a column takes to go over
const SHEET = ['#d9d6cc', '#cfccc2', '#e0ddd4', '#c6c3b8'], STEEL = ['#bfc5c9', '#b3babf', '#c9ced1'];

const plan = (): Block[] => {
    const out: Block[] = []; let n = 0;
    const put = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); n++; };
    // The slab, in plates, with a wall round the tanks that would hold the oil if nobody shot at it
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) put({ size: [14.8, 2.6, 17.2], at: [(i - 2) * 15, 0.1 + 0.25 * luck(n), (k - 1) * 17.4], color: ['#a59a85', '#9b907c', '#ada28d'][n % 3] });
    for (let i = 0; i < 6; i++) put({ size: [9.6, 3, 1.6], at: [(i - 2.9) * 9.8, 2.4, -25.4], color: '#b3a994' });
    TANKS.forEach((t, i) => {
        put({ shape: 'log', size: [(t.r - 1) * 2, t.h - 1, (t.r - 1) * 2], at: [t.x, t.h / 2 + 0.8, t.z], color: '#14110f', tag: 'oil' + i });
        for (let c = 0; c < COURSES; c++) for (let k = 0; k < SEGMENTS; k++) {
            const a = (k + 0.5 * (c % 2)) / SEGMENTS * Math.PI * 2, h = t.h / COURSES;
            put({ size: [t.r * 2 * Math.tan(Math.PI / SEGMENTS) + 0.25, h - 0.14, 0.8], at: [t.x + Math.sin(a) * t.r, 1.4 + h * (c + 0.5), t.z + Math.cos(a) * t.r], rot: [0, a, 0], color: c === 1 ? '#b5452f' : SHEET[(k * 3 + c) % 4], tag: (c ? 'tank' : 'stub') + i, skin: c > 0 });
        }
        put({ shape: 'log', size: [t.r * 2.12, 0.9, t.r * 2.12], at: [t.x, t.h + 1.7, t.z], color: '#aeb0aa', tag: 'lid' + i }); put({ shape: 'log', size: [t.r * 1.3, 1.1, t.r * 1.3], at: [t.x, t.h + 2.6, t.z], color: '#c9c8c0', tag: 'lid' + i }); put({ shape: 'log', size: [2.4, 3, 2.4], at: [t.x + 2, t.h + 4, t.z + 1], color: '#8a8f92', tag: 'lid' + i });
        for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; put({ size: [0.45, 3, 0.45], at: [t.x + Math.sin(a) * t.r, t.h + 3.4, t.z + Math.cos(a) * t.r], color: '#5d6367', tag: 'lid' + i }); }
        // Stairs, winding up the front
        for (let k = 0; k < 10; k++) { const a = -0.9 + k * 0.2; put({ size: [2.9, 0.5, 2], at: [t.x + Math.sin(a) * (t.r + 1.4), 2.4 + k * (t.h - 1) / 10, t.z + Math.cos(a) * (t.r + 1.4)], rot: [0, a, 0], color: '#565c60', tag: 'stair' + i }); }
    });
    COLUMNS.forEach((c, i) => {
        const tag = 'column' + i, w = 7.4 - i * 0.8, parts = Math.round(c.h / 8.6);
        put({ shape: 'log', size: [w + 3.4, 3, w + 3.4], at: [c.x, 2, c.z], color: '#8d877a' });
        for (let k = 0; k < parts; k++) {
            const h = (c.h - 4) / parts, y = 3.4 + h * (k + 0.5); put({ shape: 'log', size: [w, h, w], at: [c.x, y, c.z], color: STEEL[k % 3], tag });
            if (k) { put({ shape: 'log', size: [w + 3.8, 0.6, w + 3.8], at: [c.x, y - h / 2, c.z], color: '#4e555a', tag }); for (let a = 0; a < 5; a++) put({ size: [0.35, 2.4, 0.35], at: [c.x + Math.cos(a * 1.257) * (w / 2 + 1.6), y - h / 2 + 1.4, c.z + Math.sin(a * 1.257) * (w / 2 + 1.6)], color: '#c9992f', tag }); }
        }
        put({ shape: 'stone', size: [w * 0.82, w * 0.7, w * 0.82], at: [c.x, c.h - 0.4, c.z], color: STEEL[2], tag }); put({ shape: 'log', size: [1.1, 6, 1.1], at: [c.x, c.h + 3.4, c.z], color: '#8d9397', tag });
        put({ shape: 'log', size: [1.3, c.h - 8, 1.3], at: [c.x + w / 2 + 0.9, c.h / 2, c.z - 1.6], color: '#b9892f', tag });
    });
    // Pipes from the tanks to the columns and on to the pump, on their trestle
    for (let i = 0; i < 3; i++) for (const s of [-1, 0, 1]) put({ shape: 'log', size: [1.5, 20.6, 1.5], at: [-4 + s * 20.4, 6.6 + (i === 1 ? 1.9 : 0), 4.4 + i * 2], rot: [0, 0, Math.PI / 2], color: ['#b9892f', '#8f979b', '#a8503a'][i], tag: 'pipe' });
    for (const x of [-31, -14, 6, 24]) { for (const z of [3.2, 9.6]) put({ size: [1, 7, 1], at: [x, 3.5, z], color: '#5d6367', tag: 'trestle' }); put({ size: [1.2, 0.9, 8], at: [x, 5.5, 6.4], color: '#5d6367', tag: 'trestle' }); }
    for (const [x, z] of [[-9, 11], [1, 11]]) put({ shape: 'log', size: [1.4, 6.5, 1.4], at: [x, 6.6, z], rot: [Math.PI / 2, 0, 0], color: '#b9892f', tag: 'pipe' });
    for (const [x, z] of [[-24, 9.2], [-3, 9.4], [15, 9.2]]) { put({ size: [0.6, 2.6, 0.6], at: [x, 8.4, z - 1], color: '#4e555a', tag: 'pipe' }); put({ shape: 'log', size: [3, 0.5, 3], at: [x, 9.9, z - 1], color: '#c43a2b', tag: 'pipe' }); }
    // The flare
    put({ shape: 'log', size: [6, 3, 6], at: [FLARE.x, 2, FLARE.z], color: '#8d877a' });
    for (let k = 0; k < 5; k++) { put({ shape: 'log', size: [3 - k * 0.3, 11.6, 3 - k * 0.3], at: [FLARE.x, 3.4 + 11.6 * (k + 0.5), FLARE.z], color: k % 2 ? '#b5452f' : '#c6cacb', tag: 'flare' }); if (k) put({ shape: 'log', size: [4.2, 0.6, 4.2], at: [FLARE.x, 3.4 + 11.6 * k, FLARE.z], color: '#4e555a', tag: 'flare' }); }
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; put({ shape: 'log', size: [0.5, 31, 0.5], at: [FLARE.x + Math.cos(a) * 4, 16.5, FLARE.z + Math.sin(a) * 4], rot: [-Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24], color: '#4e555a', tag: 'flare' }); }
    // The pump: a skid, a frame, and what moves on it
    const { x, y, z } = PUMP; put({ size: [27, 1.4, 7.4], at: [x + 1, 2.1, z], color: '#4e555a' }); put({ size: [6, 4.6, 5.4], at: [x - 9.5, 4.8, z], color: '#a8503a', tag: 'pump' }); put({ shape: 'log', size: [3, 5, 3], at: [x + 12.6, 4, z], color: '#8f979b', tag: 'pump' });
    for (const s of [-1, 1]) for (const k of [-1, 1]) put({ size: [1.1, 13.4, 1.1], at: [x + s * 2.4, 8.9, z + k * 1.9], rot: [-k * 0.1, 0, s * 0.34], color: '#3f6f63', tag: 'pump' });
    put({ size: [24, 2.1, 1.9], at: [x + 0.5, y, z], color: '#3f7d6d', tag: 'beam' }); put({ size: [2.6, 7.6, 2.3], at: [x + 12.3, y - 1, z], rot: [0, 0, 0.14], color: '#d0a02e', tag: 'beam' }); put({ size: [3, 1.6, 2.5], at: [x + 11, y + 2, z], color: '#d0a02e', tag: 'beam' });
    for (const s of [-1, 1]) put({ size: [8.4, 2.6, 0.9], at: [x - 9.5, 6.4, z + s * 3.3], color: '#2f3538', tag: 'crank' });
    for (const s of [-1, 1]) put({ size: [0.8, 10, 0.5], at: [x - 10.5, 10.4, z + s * 2.4], color: '#8f979b', tag: 'rod' }); put({ shape: 'log', size: [0.5, 11, 0.5], at: [x + 13.3, 9, z], color: '#c6cacb', tag: 'string' });
    // Who works here
    put({ size: [14, 8.6, 9], at: [-27, 5.4, 18], color: '#8a9aa1', tag: 'hut' }); put({ size: [15.4, 1, 10.6], at: [-27, 10.2, 18], rot: [0.05, 0, 0], color: '#4c565c', tag: 'roof' }); put({ size: [3.4, 6, 0.4], at: [-31, 4.4, 22.6], color: '#3c464b', tag: 'hut' }); put({ size: [5, 2.8, 0.4], at: [-25, 6.4, 22.6], color: '#ffe3a0', tag: 'hut' });
    for (let i = 0; i < 6; i++) put({ shape: 'log', size: [3.4, 4.6, 3.4], at: [-16.4 + i % 3 * 3.7 * 0.9, 3.7, 20.4 + Math.floor(i / 3) * 3.6], color: i % 3 === 1 ? '#3c6e8f' : '#a23b2c', tag: 'drum' });
    return out;
};

const TURN = new THREE.Quaternion(), AXIS = new THREE.Vector3(), V = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
/** Turns a piece about a foot, over towards (dx, dz) */
const over = (o: Bits[number], x: number, y: number, z: number, dx: number, dz: number, a: number) => {
    const l = Math.hypot(dx, dz); TURN.setFromAxisAngle(AXIS.set(dz / l, 0, -dx / l), a); o.pos.copy(V.set(o.p.at[0] - x, o.p.at[1] - y, o.p.at[2] - z).applyQuaternion(TURN)); o.pos.x += x; o.pos.y += y; o.pos.z += z; o.q.copy(o.home).premultiply(TURN);
};
const LEAKS = [1, 4, 9, 15, 21], WORN = 0.55, POOL = 23, LICKS = 5; // plates gone for the next fire; how many can go; how wide the rules' oil burns; flames in each

export const Refinery = ({ x, y, rail, lmRef, tickRef, particles, ground }: {
    x: number; y: number; rail?: Rail; lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number>; particles: Particle[]; ground: (x: number, z: number) => number;
}) => {
    const blocks = useMemo(plan, []), up = useMemo(() => ground(x, y), [x, y]), sight = useRef(particles); sight.current = particles;
    const group = useRef<THREE.Group>(null!);
    const fires = useMemo(() => {
        const at = (heat = 0) => { const o = new THREE.Object3D(); o.userData.heat = heat; return o; };
        return { flare: at(0.8), leaks: LEAKS.map(() => at()), oil: Array.from({ length: 8 * LICKS }, (_, i) => { const o = at(); o.userData.wide = i % LICKS ? 1 + 1.6 * luck(i + 3) : 0.8; return o; }) };
    }, []);
    const mem = useRef({ blasts: new Blasts(), fresh: true, clock: 0, phase: 0, lost: [] as Bits, heat: 0.8, beat: 0, smoke: null as Fume | null }).current;
    useEffect(() => {
        group.current.add(fires.flare, ...fires.leaks, ...fires.oil); mem.smoke = fume();
        const out = [burnAt(fires.flare, 9), ...fires.leaks.map((o, i) => burnAt(o, 12 + 4 * luck(i))), ...fires.oil.map((o, i) => burnAt(o, i % LICKS ? 9 + 7 * luck(i) : 19))];
        return () => { out.forEach(f => f()); mem.smoke?.end(); };
    }, [fires]); // eslint-disable-line react-hooks/exhaustive-deps

    const think = (bits: Bits, dt: number) => {
        const l = lmRef.current; if (!l) return;
        const t = l.fell ? tickRef.current - l.fell : -1, hp = l.hp / LANDMARK_HP, b = mem.blasts, glide = Math.min(1, dt * 2); mem.clock += dt; b.hear(sight.current, dt, () => {});
        const all = (tag: string) => bits.filter(o => o.p.tag === tag), here = (o: Bits[number]) => o.mode === HOME;
        // ── It works, as long as it can ──
        if (t < 30) {
            mem.phase += dt * 1.9 * (t < 0 ? clamp01((hp - 0.25) / 0.6) : 0); const c = Math.cos(mem.phase), s = Math.sin(mem.phase), nod = 0.24 * s;
            for (const o of bits) if (here(o)) {
                if (o.p.tag === 'beam') over(o, PUMP.x, PUMP.y, PUMP.z, 1, 0, nod);
                else if (o.p.tag === 'crank') { o.q.setFromAxisAngle(Z, mem.phase); o.pos.set(o.p.at[0] + c * 1.8, o.p.at[1] + s * 1.8, o.p.at[2]); }
                else if (o.p.tag === 'rod') { const x0 = PUMP.x - 9.5 + c * 3.6, y0 = 6.4 + s * 3.6, x1 = PUMP.x - Math.cos(nod) * 11, y1 = PUMP.y + Math.sin(nod) * 11; o.pos.set((x0 + x1) / 2, (y0 + y1) / 2, o.p.at[2]); o.q.setFromAxisAngle(Z, Math.atan2(x0 - x1, y1 - y0)); }
                else if (o.p.tag === 'string') o.pos.y = o.p.at[1] - Math.sin(nod) * 12;
            }
        }
        // ── Holes, and what burns in them ──
        const shell = bits.filter(o => o.p.skin);
        if (t < 0) {
            const near = b.age < 3; wear(shell, Math.floor(shell.length * WORN * (1 - hp)), near ? [b.x - x, 4 + 12 * Math.random(), b.y - y] : [0, 9, 0], o => { mem.lost.push(o); const k = TANKS[+o.p.tag!.slice(4)]; if (mem.fresh) lost(o); else hurl(o, o.p.at[0] - k.x, o.p.at[2] - k.z, 0.8); });
        }
        fires.leaks.forEach((f, i) => {
            const o = mem.lost[LEAKS[i]]; if (o) { const k = TANKS[+o.p.tag!.slice(4)]; f.position.set(o.p.at[0] + (o.p.at[0] - k.x) * 0.08, up + o.p.at[1] - 2, o.p.at[2] + (o.p.at[2] - k.z) * 0.08); }
            f.userData.heat += ((o && t < 0 ? 1 : 0) - f.userData.heat) * glide;
        });
        // The flare burns off what the tanks cannot hold any more
        const tip = bits.find(o => o.p.tag === 'flare' && o.p.at[1] > FLARE.h - 10 && o.p.shape === 'log')!; fires.flare.position.set(0, 6, 0).applyQuaternion(tip.q).add(tip.pos).y += up;
        mem.heat += ((t < 0 ? 0.8 + 1.5 * (1 - hp) : here(tip) ? 2.6 : 0) - mem.heat) * glide; fires.flare.userData.heat = mem.heat * (0.92 + 0.08 * Math.sin(mem.clock * 5));
        // ── Three blasts, and what each of them takes ──
        if (t >= 0) {
            TANKS.forEach((k, i) => { if (t >= k.go) for (const o of bits) if (here(o) && o.p.tag?.endsWith(String(i))) {
                if (o.p.tag === 'oil' + i) lost(o);
                else if (o.p.tag === 'stub' + i) { if (luck(o.i * 5) < 0.35) { if (mem.fresh) lost(o); else hurl(o, o.p.at[0] - k.x, o.p.at[2] - k.z, 1); } else { const a = luck(o.i) * 0.7 - 0.1; over(o, o.p.at[0], 1.4, o.p.at[2], o.p.at[0] - k.x, o.p.at[2] - k.z, a); } } // what stays is peeled outwards
                else if (o.p.tag === 'tank' + i || o.p.tag === 'stair' + i) { if (mem.fresh) rest(o, k.x, k.z, 1.7); else hurl(o, o.p.at[0] - k.x, o.p.at[2] - k.z, 1.5); }
                else if (o.p.tag === 'lid' + i) { if (mem.fresh) rest(o, k.x, k.z, 1.2); else { hurl(o, (i ? 1 : -1) * 3 + o.p.at[0] - k.x, 2 + o.p.at[2] - k.z, 0.7); o.vel.y = o.p.size[0] > 8 ? 92 : 50 + 50 * Math.random(); } }
            } });
            for (const [tag, c, dx, dz] of [...COLUMNS.map((c, i) => ['column' + i, c, c.to * l.dir, c.side] as const), ['flare', FLARE, 1, 0.35] as const]) if (t >= c.go) {
                const k = clamp01((t - c.go) / OVER), a = Math.PI / 2 * (0.06 * ease(k / 0.3) + 0.94 * k ** 2.6);
                for (const o of bits) if (here(o) && o.p.tag === tag) { over(o, c.x, 3.4, c.z, dx, dz, a); if (k >= 1) { o.pos.y = Math.max(1.5, o.pos.y); if (!mem.fresh) hurl(o, dx + luck(o.i) - 0.5, dz + luck(o.i + 3) - 0.5, 0.25); else { o.mode = LIES; o.age = 1; o.pos.y = ground(x + o.pos.x, y + o.pos.z) - up + 1.6; } } }
            }
            if (t >= 30) for (const o of bits) if (here(o) && ['pump', 'beam', 'crank', 'rod', 'string', 'pipe', 'drum', 'roof'].includes(o.p.tag ?? '')) { if (o.p.tag === 'pump' && o.p.size[1] > 9) { over(o, PUMP.x, 2.8, PUMP.z, -1, 0.3, 0.25 + 0.5 * luck(o.i)); o.dark = 1; } else if (mem.fresh) rest(o, 40 - 20, 14, 1); else hurl(o, o.p.at[0] - 8, o.p.at[2] - 4, 0.5 + luck(o.i) * 0.8); }
            const soot = t < 20 ? 0 : mem.fresh ? 1 : dt * 0.35; if (soot) for (const o of bits) if (o.mode !== 4 && o.dark < 0.94) o.dark = Math.min(0.94, o.dark + soot * (0.5 + luck(o.i * 3)));
        }
        // ── The oil runs out and burns where the rules have it ──
        const on = t > 0 && t < BLAZE_TICKS, k = on ? Math.min(1, (BLAZE_TICKS - t) / 350) : 0; mem.beat += dt;
        l.pools.slice(0, 8).forEach((p, i) => {
            const d = Math.hypot(p.x - l.x, p.y - l.y), got = on ? ease((t - 4 - d * 0.7) / 40) : 0;
            for (let j = 0; j < LICKS; j++) { const f = fires.oil[i * LICKS + j], a = j * 2.4 + i, r = j ? POOL * 0.78 * Math.sqrt(j / (LICKS - 1)) * got : 0, px = p.x - x + Math.cos(a) * r, pz = p.y - y + Math.sin(a) * r; f.position.set(px, ground(x + px, y + pz) - 0.5, pz); f.userData.heat += (got * k - f.userData.heat) * glide; }
            if (on && mem.beat > 0.5) stamp(p.x, p.y, POOL * (0.3 + 0.7 * got), 0.5, 1, 0, 0, true);
        });
        if (mem.beat > 0.5) mem.beat = 0;
        if (mem.smoke) { const worst = mem.lost.at(-1); Object.assign(mem.smoke, { x: x + (worst ? worst.p.at[0] : 0), z: y + (worst ? worst.p.at[2] : 0), y: up + 14, r: 23, k: t < 0 ? 1.5 * ease((0.95 - hp) / 0.6) : Math.max(0, 1 - t / 40) }); }
        mem.fresh = false;
    };
    /** The scene was built anew: it has been lying there for a while */
    const rest = (o: Bits[number], cx: number, cz: number, far: number) => { o.mode = LIES; o.age = 1; o.pos.x = cx + (o.p.at[0] - cx) * (1 + far * (0.4 + luck(o.i))) + 6 * (luck(o.i + 7) - 0.5); o.pos.z = cz + (o.p.at[2] - cz) * (1 + far * (0.4 + luck(o.i + 1))); o.pos.y = ground(x + o.pos.x, y + o.pos.z) - up + 0.6; o.q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, luck(o.i) * 6)); };
    return <>
        <Works plan={blocks} x={x} z={y} up={up} floor={(lx, lz) => Math.abs(lx) < 37 && Math.abs(lz) < 26 ? 1.4 : ground(x + lx, y + lz) - up} think={think} rail={rail} name="refinery" tell={{ fires, mem, sunk: () => up - ground(x, y) }} />
        <group ref={group} position={[x, 0, y]} />
    </>;
};
