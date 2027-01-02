// @lat: [[lat.md/scenery#Scenery#Rocks]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { MapType, type Particle, type TerrainObject } from '../types';
import { cut } from './flora';
import { lcg } from './groundTexture';
import { DEPTH, type V3 } from './kit';
import { AIR, Blasts, GEO, GONE, LIES, bitOf, fly, hurl, lost, seedOf, settle, show, thick, type Bit } from './loose';

// ── The rocks of the field ──────────────────────────────────────────────────
// What men hide behind. The rules give every rock the same girth (vehicles keep 13 px off its
// middle, a man in cover stands at 15), so `size` only says how high it is. What it is made
// of depends on the country. All of them are one mesh, and it remembers: a round that was meant
// for the man behind takes a chip off, a blast blackens it and knocks a piece out, and what is as
// big as a house drives over it and leaves the pieces.

type Paint = (up: number, y: number, x: number, z: number) => THREE.Color; // how far a face looks up, and where it is
interface Part { g: THREE.BufferGeometry; at: V3; rot: V3; paint: Paint }
const GIRTH = 11.5, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);
let grain = 0; // a number of its own for every broken face, 0 to 1: triangles that look the same way are one face
export const heightOf = (size: number) => 5 + size * 0.5;

const ball = (rnd: () => number, size: V3, cuts = 7, rough = 0.12, detail = 3) => cut(new THREE.IcosahedronGeometry(1, detail), rnd, size, cuts, rough);
const block = (rnd: () => number, size: V3) => cut(new THREE.BoxGeometry(1.5, 1.5, 1.5, 5, 4, 3).toNonIndexed(), rnd, [size[0] / 1.5, size[1] / 1.5, size[2] / 1.5], 4, 0.05);

/** Rings of [height, radius] on top of each other, all with the same corners, and a lid */
const pillar = (rnd: () => number, rows: [number, number][]) => {
    const n = 13, a0 = rnd() * 6, wide = Array.from({ length: n }, (_, k) => 1 + 0.16 * Math.sin(k / n * 12.566 + a0) + (rnd() - 0.5) * 0.24), out: number[] = [];
    const at = (j: number, k: number) => { const [y, r] = rows[j], q = k % n, a = (q + 0.3 * Math.sin(q * 5.1 + a0)) / n * 6.283, w = r * wide[q]; return [Math.cos(a) * w, y, Math.sin(a) * w * 0.86]; };
    for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < n; k++) out.push(...at(j, k), ...at(j + 1, k), ...at(j, k + 1), ...at(j + 1, k), ...at(j + 1, k + 1), ...at(j, k + 1));
    const last = rows.length - 1, [y] = rows[last]; for (let k = 0; k < n; k++) out.push(0, y + 0.7, 0, ...at(last, k + 1), ...at(last, k));
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
};

const quarry = (map: MapType, rnd: () => number, h: number): Part[] => {
    const parts: Part[] = [], R = GIRTH, turn = rnd() * 6.283, tone = (list: string[]) => { const l = list.map(c => new THREE.Color(c)); return () => C.copy(l[Math.floor(grain * l.length)]).multiplyScalar(0.96 + ((grain * 7) % 1) * 0.08); };
    const put = (g: THREE.BufferGeometry, at: V3, rot: V3, paint: Paint) => parts.push({ g, at, rot, paint }), round = (a: number, d: number, y: number): V3 => [Math.cos(turn + a) * d, y, Math.sin(turn + a) * d];
    const top = new THREE.Color(), blotch = (x: number, z: number) => Math.sin(x * 0.55 + turn) + Math.sin(z * 0.6 - turn * 2) + Math.sin((x + z) * 0.31);
    if (map === MapType.DESERT) { // sandstone: bed upon bed, and the wind has eaten the soft ones
        const tones = ['#a9603a', '#cb935e', '#96502f', '#bf7c4b', '#d8a972'].map(c => new THREE.Color(c)), rows: [number, number][] = [], ends: number[] = [], beds = 4 + Math.floor(rnd() * 3); let y = -1;
        for (let i = 0; i < beds; i++) { const soft = i % 2 === 1, t = (h + 1) / beds * (soft ? 0.7 : 1.3) * (0.8 + rnd() * 0.4), r = R * (soft ? 0.7 + rnd() * 0.08 : 0.86 + rnd() * 0.12) * (1 - 0.16 * i / beds); rows.push([y, r * 1.02], [y + t * 0.5, r], [y + t, r * (soft ? 1 : 0.93)]); y += t; ends.push(y); }
        const bed = (y: number) => tones[(Math.max(0, ends.findIndex(e => y < e - 0.01)) + Math.floor(turn)) % 5];
        put(pillar(rnd, rows), [0, 0, 0], [0, turn, 0], (up, y) => top.copy(bed(up > 0.6 ? y - 0.3 : y)).multiplyScalar(0.94 + grain * 0.12 + Math.max(0, up) * 0.14));
        put(ball(rnd, [4.4, 3, 3.6], 7, 0.12, 1), round(2, R + 0.5, 0.9), [0, 1, 0], tone(['#a9603a', '#bf7c4b'])); put(ball(rnd, [2.6, 2, 2.2], 6, 0.12, 1), round(2.6, R + 2, 0.5), [0, 2, 0], tone(['#cb935e']));
    } else if (map === MapType.WINTER) { // slate on edge, snow on whatever looks up
        const stone = tone(['#59636f', '#4b545f', '#67727f']);
        for (let i = 0; i < 4; i++) { const k = i - 1.5; put(ball(rnd, [R * (0.95 - Math.abs(k) * 0.12), h * (0.72 - Math.abs(k) * 0.12), R * 0.27], 6, 0.08), round(Math.PI / 2, k * R * 0.42, h * 0.36), [0.2 + rnd() * 0.12, -turn, (rnd() - 0.5) * 0.3], up => up > 0.42 ? top.set('#eef4fa').multiplyScalar(0.94 + rnd() * 0.06) : stone()); }
        put(ball(rnd, [R * 1.05, 2.4, R * 0.95], 2, 0.2, 2), [0, 0, 0], [0, turn, 0], () => top.set('#e3ebf3').multiplyScalar(0.95 + rnd() * 0.05)); // drifted up against it
    } else if (map === MapType.VOLCANO) { // basalt: columns, broken off at whatever height
        const side = tone(['#3a3435', '#443d3d', '#302b2c']), lid = tone(['#6b625e', '#5b534f']), s = 4.1;
        for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
            const x = s * 1.5 * q, z = s * 1.732 * (r + q / 2), d = Math.hypot(x, z); if (d > R) continue;
            const high = Math.max(2.5, h * (1.02 - 0.5 * (d / R) ** 2) - rnd() * h * 0.34);
            put(new THREE.CylinderGeometry(s * 0.97, s, high, 6, 4).toNonIndexed(), [x, high / 2, z], [0, Math.PI / 2, 0], up => up > 0.7 ? lid() : side());
        }
        for (let i = 0; i < 2; i++) { const a = rnd() * 6; put(new THREE.CylinderGeometry(2.6, 2.8, 8, 6, 2).toNonIndexed(), round(a, R + 1, 1.9), [Math.PI / 2, 0, rnd() * 6], () => side()); } // one that fell over
    } else if (map === MapType.URBAN) { // what is left of a wall: slabs that lean on each other, iron sticking out
        const grey = tone(['#8b8e92', '#7d8085', '#979a9e']), inside = tone(['#a59f94', '#99938a']), rust = tone(['#7a4a30', '#69402b']);
        const slab = (w: number, hh: number, at: V3, rot: V3) => {
            put(block(rnd, [w, hh, 4.6]), at, rot, up => Math.abs(up) > 0.6 ? inside() : grey());
            for (let i = 0; i < 4; i++) { const rod = new THREE.CylinderGeometry(0.28, 0.28, 6 + rnd() * 4, 4, 2), p = rod.getAttribute('position'), bend = (rnd() - 0.5) * 2.4; for (let k = 0; k < p.count; k++) if (p.getY(k) > 1) p.setX(k, p.getX(k) + bend); M.compose(P.set((i - 1.5) * w * 0.22, hh * 0.46, (rnd() - 0.5) * 2), Q.identity(), ONE); rod.applyMatrix4(M); put(rod.toNonIndexed(), at, rot, () => rust()); }
        };
        slab(R * 1.75, h * 0.95, round(Math.PI / 2, 2.4, h * 0.4), [-0.3, -turn, 0.1]); slab(R * 1.5, h * 0.72, round(-Math.PI / 2, 4, h * 0.27), [0.55, -turn + 0.25, -0.14]);
        for (let i = 0; i < 4; i++) put(block(rnd, [4 + rnd() * 3, 3, 3 + rnd() * 2]), round(rnd() * 6, R * (0.6 + rnd() * 0.4), 1), [rnd(), rnd() * 6, rnd()], i % 2 ? () => top.set('#8a5140').multiplyScalar(0.9 + rnd() * 0.2) : () => grey());
    } else if (map === MapType.ARCHIPELAGO) { // the sea has had it for a while
        const like = (c: string) => () => top.set(c), stone = like('#978f7f'), wet = like('#474d47'), weed = like('#55723d');
        const paint: Paint = (_, y, x, z) => y < 2.4 ? blotch(x, z) > 0.4 ? weed() : wet() : stone().multiplyScalar(1 + blotch(x + y, z * 1.3) * 0.07);
        put(ball(rnd, [R * 0.9, h * 0.62, R * 0.78], 1, 0.16), [0, h * 0.36, 0], [0, turn, 0], paint); put(ball(rnd, [R * 0.55, h * 0.4, R * 0.5], 0, 0.14), round(0.4, R * 0.6, h * 0.22), [0, 1, 0], paint); put(ball(rnd, [R * 0.36, h * 0.24, R * 0.34], 0, 0.12, 2), round(2.8, R * 0.85, h * 0.1), [0, 2, 0], paint);
    } else if (map === MapType.MOON) { // thrown here by something that fell, sharp ever since
        const stone = tone(['#8d9098', '#80838b', '#9a9da5']), dust = tone(['#96989e', '#8c8e94']);
        put(ball(rnd, [R * 0.92, h * 0.66, R * 0.8], 13, 0.1), [0, h * 0.4, 0], [rnd() * 0.3, turn, rnd() * 0.3], () => stone()); put(ball(rnd, [R * 0.45, h * 0.4, R * 0.5], 9, 0.1, 2), round(1, R * 0.72, h * 0.2), [0.3, 1, 0], () => stone());
        for (let i = 0; i < 5; i++) put(ball(rnd, [1.4 + rnd() * 1.6, 1.3, 1.4 + rnd()], 6, 0.1, 1), round(rnd() * 6, R * (0.9 + rnd() * 0.35), 0.4), [0, rnd() * 6, 0], () => dust());
    } else { // granite, moss on its back
        const stone = tone(['#8a857c', '#7d786f', '#958f85']), moss = tone(['#6f8a3f', '#5f7a37', '#7f9548']);
        const paint: Paint = (up, y, x, z) => up > 0.5 && blotch(x, z) > 0.1 ? moss() : y < 2.2 ? stone().multiplyScalar(0.72) : stone();
        put(ball(rnd, [R * 0.92, h * 0.64, R * 0.76], 8, 0.12), [0, h * 0.37, 0], [0, turn, (rnd() - 0.5) * 0.3], paint); put(ball(rnd, [R * 0.55, h * 0.44, R * 0.5], 7, 0.12, 2), round(0.5, R * 0.62, h * 0.22), [0, 1, 0.2], paint); put(ball(rnd, [R * 0.34, h * 0.26, R * 0.3], 6, 0.1, 2), round(2.9, R * 0.86, h * 0.1), [0, 2, 0], paint);
    }
    return parts;
};
/** Where it breaks: the colour of the inside */
const FRESH: Record<MapType, string> = { [MapType.COUNTRYSIDE]: '#c9c4ba', [MapType.URBAN]: '#c4bfb4', [MapType.DESERT]: '#efc795', [MapType.ARCHIPELAGO]: '#d3ccbc', [MapType.WINTER]: '#97a5b4', [MapType.VOLCANO]: '#7d726e', [MapType.MOON]: '#c9ccd3' };
const CHIP: Record<MapType, string[]> = { [MapType.COUNTRYSIDE]: ['#8a857c', '#a8a297'], [MapType.URBAN]: ['#8b8e92', '#a59f94', '#8a5140'], [MapType.DESERT]: ['#b4693f', '#d29b66'], [MapType.ARCHIPELAGO]: ['#97907f', '#b5ae9e'], [MapType.WINTER]: ['#59636f', '#7f8c9a'], [MapType.VOLCANO]: ['#322d2e', '#5d5552'], [MapType.MOON]: ['#8d9098', '#b0b3bb'] };

interface Stone { soft: boolean; t: TerrainObject; y: number; high: number; from: number; pos: Float32Array; col: Float32Array; nor: Float32Array; full: Float32Array; hit: TerrainObject['hit']; dents: number }
const flatten = (pos: Float32Array, nor: Float32Array) => {
    for (let i = 0; i < pos.length; i += 9) {
        A.set(pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]); B.set(pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]); A.cross(B).normalize();
        for (let k = 0; k < 9; k += 3) { nor[i + k] = A.x; nor[i + k + 1] = A.y; nor[i + k + 2] = A.z; }
    }
};
/** Without edges: corners that meet share the way they look, unless they look very different ways */
const soften = (pos: Float32Array, nor: Float32Array) => {
    const met = new Map<string, number[]>(), was = nor.slice();
    for (let i = 0; i < pos.length; i += 3) { const k = `${Math.round(pos[i] * 50)},${Math.round(pos[i + 1] * 50)},${Math.round(pos[i + 2] * 50)}`, l = met.get(k); if (l) l.push(i); else met.set(k, [i]); }
    for (const l of met.values()) for (const i of l) {
        A.set(0, 0, 0); for (const k of l) if (was[i] * was[k] + was[i + 1] * was[k + 1] + was[i + 2] * was[k + 2] > 0.6) { A.x += was[k]; A.y += was[k + 1]; A.z += was[k + 2]; }
        A.normalize(); nor[i] = A.x; nor[i + 1] = A.y; nor[i + 2] = A.z;
    }
};
const hew = (t: TerrainObject, map: MapType, ground: (x: number, z: number) => number): Stone => {
    const rnd = lcg(seedOf(t)), high = heightOf(t.size), parts = quarry(map, rnd, high), n = parts.reduce((s, p) => s + p.g.getAttribute('position').count, 0);
    for (let i = 0; i < 5; i++) rnd();
    const y = Math.min(ground(t.x, t.y), ...[0, 1, 2, 3].map(k => ground(t.x + Math.cos(k * 1.571) * 9, t.y + Math.sin(k * 1.571) * 9) + 1.5)) - 0.4, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), nor = new Float32Array(n * 3), full = new Float32Array(n);
    const soft = map === MapType.ARCHIPELAGO; let at = 0;
    for (const p of parts) {
        p.g.applyMatrix4(M.compose(P.set(p.at[0], p.at[1], p.at[2]), Q.setFromEuler(E.set(p.rot[0], p.rot[1], p.rot[2])), ONE)); const src = p.g.getAttribute('position');
        for (let i = 0; i < src.count; i += 3) {
            for (let k = 0; k < 3; k++) { pos[(at + i + k) * 3] = src.getX(i + k); pos[(at + i + k) * 3 + 1] = src.getY(i + k); pos[(at + i + k) * 3 + 2] = src.getZ(i + k); }
            const o = (at + i) * 3; A.set(pos[o + 3] - pos[o], pos[o + 4] - pos[o + 1], pos[o + 5] - pos[o + 2]); B.set(pos[o + 6] - pos[o], pos[o + 7] - pos[o + 1], pos[o + 8] - pos[o + 2]); A.cross(B).normalize();
            const h = Math.sin(Math.round(A.x * 5) * 12.99 + Math.round(A.y * 5) * 78.23 + Math.round(A.z * 5) * 37.72) * 43758.55; grain = h - Math.floor(h);
            const my = (pos[o + 1] + pos[o + 4] + pos[o + 7]) / 3;
            for (let k = 0; k < 3; k++) { // one shade to a face, but for what the sea has worn
                const v = o + (soft ? k * 3 : 0), cy = soft ? pos[v + 1] : my, c = p.paint(A.y, cy, pos[v], pos[v + 2]), shade = 0.62 + 0.42 * Math.min(1, Math.max(0, cy / high)) + 0.06 * A.y; // darker towards the ground
                if (k && !soft) { col[o + k * 3] = col[o]; col[o + k * 3 + 1] = col[o + 1]; col[o + k * 3 + 2] = col[o + 2]; continue; }
                col[o + k * 3] = c.r * shade; col[o + k * 3 + 1] = c.g * shade; col[o + k * 3 + 2] = c.b * shade;
            }
        }
        at += src.count; p.g.dispose();
    }
    for (let i = 0; i < n; i++) { full[i] = Math.hypot(pos[i * 3], pos[i * 3 + 1] - high * 0.3, pos[i * 3 + 2]); pos[i * 3] += t.x; pos[i * 3 + 1] += y; pos[i * 3 + 2] += t.y; }
    flatten(pos, nor); if (soft) soften(pos, nor);
    return { soft, t, y, high, from: 0, pos, col, nor, full, hit: t.hit, dents: 0 };
};
/** A piece out of it at (x, y, z): `reach` wide, `deep` deep, black by `soot`. Never more than two fifths of the way in */
const dent = (s: Stone, x: number, y: number, z: number, reach: number, deep: number, soot: number, fresh: THREE.Color) => {
    const { pos, col, full, t } = s, my = s.y + s.high * 0.3; s.dents++;
    for (let q = 0; q < full.length; q += 3) {
        const c = q * 3, away = Math.hypot((pos[c] + pos[c + 3] + pos[c + 6]) / 3 - x, (pos[c + 1] + pos[c + 4] + pos[c + 7]) / 3 - y, (pos[c + 2] + pos[c + 5] + pos[c + 8]) / 3 - z); if (away > reach * 2.2) continue;
        const bare = away < reach * 0.8 ? soot ? 0.6 : 0.85 : 0; // the whole face or none of it
        for (let i = q; i < q + 3; i++) {
            const o = i * 3, d = Math.hypot(pos[o] - x, pos[o + 1] - y, pos[o + 2] - z), f = Math.max(0, 1 - d / reach), dx = t.x - pos[o], dy = my - pos[o + 1], dz = t.y - pos[o + 2], far = Math.hypot(dx, dy, dz) || 1, go = Math.max(0, Math.min(deep * Math.sqrt(f), far - full[i] * 0.6)) / far;
            pos[o] += dx * go; pos[o + 1] = Math.max(s.y - 1, pos[o + 1] + Math.min(0, dy) * go); pos[o + 2] += dz * go;
            const black = 1 - soot * Math.max(0, 1 - d / (reach * 1.8));
            col[o] = (col[o] + (fresh.r - col[o]) * bare) * black; col[o + 1] = (col[o + 1] + (fresh.g - col[o + 1]) * bare) * black; col[o + 2] = (col[o + 2] + (fresh.b - col[o + 2]) * bare) * black;
        }
    }
    flatten(pos, s.nor); if (s.soft) soften(pos, s.nor);
};

const CHIPS = 110;
interface Yard { map: MapType; stones: Map<TerrainObject, Stone>; chips: Bit[]; next: number }
let kept: Yard | null = null; // changing the effects builds the scene anew, and what was knocked off stays off

export const Rocks = ({ terrain, particles, mapType, ground }: { terrain: TerrainObject[], particles: Particle[], mapType: MapType, ground: (x: number, z: number) => number }) => {
    const live = useRef({ terrain, particles }); live.current = { terrain, particles };
    const mesh = useRef<THREE.Mesh>(null!), loose = useRef<THREE.InstancedMesh>(null!), blasts = useRef(new Blasts()).current, fresh = useMemo(() => new THREE.Color(FRESH[mapType]), [mapType]);
    const yard = useMemo((): Yard => {
        if (!kept || kept.map !== mapType || !terrain.some(t => kept!.stones.has(t))) kept = { map: mapType, stones: new Map(), next: 0, chips: Array.from({ length: CHIPS }, (_, i) => { const o = bitOf({ shape: 'stone', size: [1, 1, 1], at: [0, 0, 0], rot: [0, 0, 0], color: '#888888' }, i); lost(o); return o; }) };
        return kept;
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    const geo = useMemo(() => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3)); return g; }, [yard]);
    useEffect(() => () => geo.dispose(), [geo]);

    const write = (s: Stone) => { for (const [k, a] of [['position', s.pos], ['normal', s.nor], ['color', s.col]] as const) { const to = geo.getAttribute(k) as THREE.BufferAttribute; (to.array as Float32Array).set(a, s.from); to.needsUpdate = true; } };
    const chip = (x: number, y: number, z: number, dx: number, dz: number, hard: number, size: number) => {
        const o = yard.chips[yard.next = (yard.next + 1) % CHIPS], k = size * (0.7 + Math.random() * 0.6), tones = CHIP[mapType];
        o.p.size = [k, k * (0.55 + Math.random() * 0.3), k * (0.7 + Math.random() * 0.3)]; o.p.color = tones[Math.floor(Math.random() * tones.length)]; o.shown = -1; o.size = 1; o.pos.set(x, y, z); o.q.random(); hurl(o, dx, dz, hard);
    };
    /** Who is there, who is new, who is gone */
    const muster = () => {
        const now = live.current.terrain.filter(t => t.type === 'rock'); let anew = geo.getAttribute('position').count <= 3;
        const gone = [...yard.stones.values()].filter(s => !now.includes(s.t));
        for (const s of gone) {
            yard.stones.delete(s.t); anew = true;
            if (gone.length < 4) for (let i = 0; i < 16; i++) { const a = i * 2.4, d = Math.sqrt(i / 16) * 9; chip(s.t.x + Math.cos(a) * d, s.y + s.high * (0.2 + Math.random() * 0.6), s.t.y + Math.sin(a) * d, Math.cos(a), Math.sin(a), 0.1 + 0.6 * i / 16 * Math.random(), i < 7 ? 7.5 : 3.5); } // more than that at once is another field
        }
        for (const t of now) if (!yard.stones.has(t)) { yard.stones.set(t, hew(t, mapType, ground)); anew = true; }
        if (!anew) return;
        let n = 0; for (const s of yard.stones.values()) { s.from = n; n += s.pos.length; }
        geo.dispose(); for (const k of ['position', 'normal', 'color']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(Math.max(9, n)), 3));
        for (const s of yard.stones.values()) write(s);
    };
    useEffect(() => { muster(); for (const o of yard.chips) { o.shown = -1; show(loose.current, o, 0, 0, 0); } }, [geo]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), g = mapType === MapType.MOON ? 14 : 78;
        muster();
        blasts.hear(live.current.particles, dt, b => {
            for (const s of yard.stones.values()) {
                const dx = b.x - s.t.x, dz = b.y - s.t.y, far = Math.hypot(dx, dz) || 1, hard = Math.min(1, 1.25 - (far - GIRTH) / (b.r * 1.2 + 6)) * Math.min(1, b.r / 14); if (hard < 0.15) continue; // a grenade only scratches it
                const ux = dx / far, uz = dz / far, x = s.t.x + ux * GIRTH * 0.85, z = s.t.y + uz * GIRTH * 0.85, y = s.y + s.high * 0.5;
                dent(s, x, y, z, 5 + 6 * hard, 4.5 * hard, 0.85 * hard, fresh); write(s);
                for (let i = 0; i < 3 + 6 * hard; i++) chip(x, y + Math.random() * 3, z, ux + (Math.random() - 0.5) * 1.6, uz + (Math.random() - 0.5) * 1.6, 0.4 + 0.6 * hard, 1.5 + 2.4 * hard * Math.random());
            }
        });
        for (const s of yard.stones.values()) if (s.t.hit !== s.hit) { // a round that was meant for whoever is behind it
            s.hit = s.t.hit; if (!s.hit) continue;
            const dx = s.hit.x - s.t.x, dz = s.hit.y - s.t.y, d = Math.hypot(dx, dz) || 1, y = s.y + s.high * (0.45 + Math.random() * 0.45), side = (Math.random() - 0.5) * 1.2, ux = (dx - dz * side) / d, uz = (dz + dx * side) / d, u = Math.hypot(ux, uz);
            let x = s.t.x, z = s.t.y, best = -1; // the face it met: whatever sticks out furthest that way at that height
            for (let i = 0; i < s.full.length; i += 3) { const px = s.pos[i * 3] - s.t.x, pz = s.pos[i * 3 + 2] - s.t.y; if (Math.abs(s.pos[i * 3 + 1] - y) > 2.5 || Math.abs(px * uz - pz * ux) / u > 2.5) continue; const o = (px * ux + pz * uz) / u; if (o > best) { best = o; x = s.pos[i * 3]; z = s.pos[i * 3 + 2]; } }
            dent(s, x, y, z, 2.6, s.dents < 60 ? 0.7 : 0, 0, fresh); write(s);
            chip(x, y, z, ux, uz, 0.45, 1.3); if (Math.random() < 0.5) chip(x, y, z, ux, uz, 0.6, 0.9);
        }
        for (const o of yard.chips) {
            if (o.mode === AIR) { const floor = ground(o.pos.x, o.pos.z) + thick(o) * 0.6; if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; } }
            else if (o.mode === LIES && o.age < 0.6) settle(o, dt);
            else if (o.mode !== GONE || o.shown === o.dark) continue;
            show(loose.current, o, 0, 0, 0);
        }
    });
    return <group name="rocks" userData={{ yard }}>
        <mesh ref={mesh} geometry={geo} castShadow receiveShadow frustumCulled={false} raycast={() => {}}><meshStandardMaterial vertexColors roughness={0.95} /></mesh>
        <instancedMesh ref={loose} args={[GEO.stone, undefined as any, CHIPS]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial roughness={0.95} /></instancedMesh>
    </group>;
};

/** The way over the lava that nobody built: basalt, worn flat in the middle, columns along both edges */
export const naturalArch = (w: number, d: number): THREE.BufferGeometry => {
    const rnd = lcg(77), parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, x: number, y: number, z: number, tones: string[]) => {
        const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); f.translate(x, y, z); f.computeVertexNormals();
        const n = f.getAttribute('position').count, up = f.getAttribute('normal'), col = new Float32Array(n * 3), c = new THREE.Color(tones[Math.floor(rnd() * tones.length)]);
        for (let i = 0; i < n; i++) { const k = up.getY(i) > 0.7 ? 1.55 : 0.8; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
        f.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(f);
    };
    const s = 4.4, tones = ['#3a3435', '#443d3d', '#4b4340'];
    for (let q = 0; q * s * 1.5 <= w + s; q++) for (let r = 0; r * s * 1.732 <= d + s * 3; r++) {
        const x = q * s * 1.5 - w / 2, z = (r + (q % 2) / 2) * s * 1.732 - d / 2 - s, edge = Math.abs(z) - (d / 2 - 1); if (edge > s * 1.8) continue;
        const top = edge > 0 ? (rnd() < 0.7 ? 2 + rnd() * 5 : -1.5) : 0.25 + rnd() * 0.45, low = -7 - rnd() * 3 - 5 * Math.abs(x / w);
        add(new THREE.CylinderGeometry(s * 0.985, s * 0.985, top - low, 6).rotateY(Math.PI / 2), x, (top + low) / 2, z, tones);
    }
    const g = mergeBufferGeometries(parts)!; parts.forEach(p => p.dispose()); return g;
};
