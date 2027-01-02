// @lat: [[lat.md/scenery#Scenery#Depots on the ground]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { type Depot, type DepotState, stateOf } from '../depots';
import { MapType, Particle, Team, TerrainObject } from '../types';
import { burnAt } from './FireFx';
import { standing, type Taken } from './Flags';
import { lcg } from './groundTexture';
import { AIR, Bit, bitOf, Blasts, carry, COMING, fly, GEO, GONE, HOME, hurl, LIES, lost, Piece, recall, settle, show, thick } from './loose';
import { DEPTH, Kit, type V3 } from './kit';
import { stamp } from './Meadow';

// ── What lies behind a flag that is held ────────────────────────────────────
// The rules (depots.ts) know how many loads are there, whether the road to it is open and what
// happens when it is hit. What one sees of that: every load that comes up is carried from the
// tent to the pile, and every purchase that arrives takes one away. With the enemy near they
// pull a net over it. The lamp on the mast says how it stands. The wounded mend beside it, so
// it is a dressing station too. Hit, it goes up with what is in it and burns until the road is
// clear. For the eye only.

const LOADS = 8, MAX = 3; // what fits on the boards, and how many depots there can be
const TENT_X = -26, MAST: V3 = [-13.5, 0, -9.5]; // the West's; the East's stands the other way round
const SLOTS: V3[] = [[-9.5, 0, -5], [0, 0, -5], [9.5, 0, -5], [-9.5, 0, 5], [0, 0, 5], [9.5, 0, 5], [-4.8, 6, -0.6], [4.8, 6, 0.4]];
interface Goods extends Piece { slot?: number }

interface Look { wood: string[]; drab: string; band: string; boards: string[]; sack: string[]; canvas: string; net: string; snow?: boolean; dome?: boolean }
const LOOK: Record<MapType, Look> = {
    [MapType.COUNTRYSIDE]: { wood: ['#a07c4c', '#8f6d40', '#ab8857'], drab: '#56613d', band: '#3a2e1f', boards: ['#7d6443', '#6f5838', '#8a7050'], sack: ['#a08a5e', '#ab9468'], canvas: '#6b6a55', net: '#4c5a33' },
    [MapType.URBAN]: { wood: ['#9b7d54', '#876b46', '#a88a60'], drab: '#4f5a63', band: '#2b2f33', boards: ['#7c8085', '#6d7176', '#888c91'], sack: ['#8a8d92', '#7d8189'], canvas: '#6c7177', net: '#565c60' },
    [MapType.DESERT]: { wood: ['#b8935c', '#a6824f', '#c4a06b'], drab: '#a08a58', band: '#5d4a2e', boards: ['#a98656', '#9a784a', '#b69466'], sack: ['#cdb184', '#c0a273'], canvas: '#b59a6a', net: '#b39a66' },
    [MapType.ARCHIPELAGO]: { wood: ['#b08e58', '#9c7b48', '#bd9c67'], drab: '#56663f', band: '#4a3a22', boards: ['#c6ab62', '#b89a52', '#a89055'], sack: ['#b9a97e', '#ab9b70'], canvas: '#7c8158', net: '#4f6a34' },
    [MapType.WINTER]: { wood: ['#8a6a45', '#7a5b39', '#977650'], drab: '#7d8a84', band: '#3c3024', boards: ['#6b4d33', '#5d422b', '#775739'], sack: ['#b3ada0', '#a39d90'], canvas: '#8d959b', net: '#dfe6ec', snow: true },
    [MapType.VOLCANO]: { wood: ['#7f6246', '#6f543a', '#8b6e50'], drab: '#5a4f48', band: '#2a2320', boards: ['#5b4c40', '#4e4137', '#67574a'], sack: ['#7a6e64', '#6d625a'], canvas: '#5f5750', net: '#4b423c' },
    [MapType.MOON]: { wood: ['#e6e9ee', '#d9dde3', '#f0f2f5'], drab: '#c9cdd4', band: '#b6473a', boards: ['#aeb4bc', '#a2a8b0', '#b9bec6'], sack: ['#c9a227', '#b8932a'], canvas: '#c7ccd3', net: '#c9a94a', dome: true },
};

/** Everything that comes apart, for the West: the boards and eight loads, each of another kind */
const goods = (map: MapType, m: 1 | -1, rnd: () => number): Goods[] => {
    const l = LOOK[map], list: Goods[] = [], pick = (a: string[]) => a[Math.floor(rnd() * a.length)];
    const put = (shape: Piece['shape'], size: V3, [x, y, z]: V3, color: string, rot: V3 = [0, 0, 0], slot?: number, firm = false) => { list.push({ shape, size, at: [x * m, y, z], rot: [rot[0], rot[1] * m, rot[2] * m], color, slot, firm }); };
    for (let i = 0; i < 9; i++) put('box', [3.3, 0.8, 21 + rnd() * 1.6], [-14.4 + i * 3.6, 0.75, 0], pick(l.boards), [0, (rnd() - 0.5) * 0.04, 0]);
    for (const z of [-7, 7]) put('box', [32.5, 0.7, 1.6], [0, 0.25, z], l.boards[1], [0, 0, 0], undefined, true);
    SLOTS.forEach(([x, y, z], i) => {
        const yaw = (rnd() - 0.5) * 0.24, c = Math.cos(yaw), s = Math.sin(yaw), on = (a: number, h: number, b: number): V3 => [x + a * c + b * s, y + 1.2 + h, z - a * s + b * c];
        if (i % 4 === 2 && !l.dome) { // sacks, two and one and two
            for (const [a, h, b] of [[-2.1, 1.3, -1.8], [-2.1, 1.3, 1.8], [2.1, 1.3, -1.8], [2.1, 1.3, 1.8], [0, 3.7, 0.9], [0, 3.7, -1.7]]) put('bag', [5, 2.9, 3.6], on(a, h, b), pick(l.sack), [0, yaw + (rnd() - 0.5) * 0.3, 0], i);
        } else if (i % 4 === 3) { // two long chests of ammunition, one on the other
            for (const h of [1.5, 4.4]) { put('box', [8.6, 2.8, 5.2], on(0, h, 0), l.drab, [0, yaw, 0], i); for (const a of [-2.9, 2.9]) put('box', [0.7, 3, 5.4], on(a, h, 0), l.band, [0, yaw, 0], i); }
        } else { // a crate of slats
            put('box', [7.6, 5.6, 7], on(0, 2.8, 0), pick(l.wood), [0, yaw, 0], i); for (const h of [1.1, 4.5]) put('box', [7.9, 0.9, 7.3], on(0, h, 0), l.band, [0, yaw, 0], i);
            put('box', [7.8, 0.5, 1.5], on(0, 5.6, 0), pick(l.wood), [0, yaw, 0], i);
        }
    });
    put('log', [0.9, 19, 0.9], [MAST[0], 9.5, MAST[2]], '#4b4a48'); put('box', [3, 2.6, 2.4], [MAST[0], 1.5, MAST[2] - 1.6], l.drab); // the mast and its battery
    for (const z of [-3.2, 3.2]) put('log', [0.5, 11, 0.5], [TENT_X + 13.4, 2, 8.6 + z * 0.5], '#8a6f45', [0, 0, Math.PI / 2]); put('box', [8.6, 0.35, 3], [TENT_X + 13.4, 2.1, 8.6], '#e9e6da'); // a stretcher that waits
    return list;
};

// The tent in two halves: the cloth, which takes the colour of its side, and what does not
const X3 = (a: V3, b: V3): [number, V3, V3] => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return [len, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z]]; };
const tents = (dome: boolean, snow: boolean) => {
    const c = new Kit(), f = new Kit(), rope = (a: V3, b: V3) => { const [len, at, rot] = X3(a, b); f.box(0.16, len, 0.16, '#d8d2c0', at, rot); f.box(0.5, 1.4, 0.5, '#6b5238', [b[0], 0.5, b[2]]); };
    if (dome) { // blown up, with a lock in front
        for (let i = 0; i < 6; i++) c.add(new THREE.CylinderGeometry(7.6, 7.6, 3, 18, 1, true, -Math.PI / 2, Math.PI), i % 2 ? '#ffffff' : '#dfe3e8', [-7.5 + i * 3.1, 0, 0], [-Math.PI / 2, 0, Math.PI / 2]);
        c.add(new THREE.SphereGeometry(7.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#eef1f4', [-8.6, 0, 0]); c.add(new THREE.CircleGeometry(7.5, 20, 0, Math.PI), '#e6e9ee', [9.4, 0, 0], [0, Math.PI / 2, 0]);
        f.box(4.4, 7, 6, '#c9cdd4', [10.6, 3.5, 0]).box(0.3, 5.2, 3.6, '#3a4048', [12.9, 2.9, 0]).box(0.35, 1, 1.4, '#9fd8ff', [13, 4.2, 0]);
        f.post(2.9, 2.9, 0.3, '#ffffff', [0, 7.75, 0], 16).box(3.9, 0.35, 1.2, '#2f9e5a', [0, 7.9, 0]).box(1.2, 0.35, 3.9, '#2f9e5a', [0, 7.9, 0]);
        return { cloth: c.done(), fit: f.done() };
    }
    const L = 19, H = 11.4, E = 4.6, B = 7.2, slope = Math.hypot(B + 1, H - E + 0.6), tilt = Math.atan2(H - E + 0.6, B + 1);
    for (const s of [-1, 1]) {
        c.box(L, E, 0.35, '#e4e4e4', [0, E / 2, s * B]);
        for (let i = 0; i < 5; i++) c.box(L / 5 + 0.04, 0.35, slope, i % 2 ? '#ffffff' : '#ececec', [-L / 2 + L / 5 * (i + 0.5), (H + E - 0.6) / 2, s * (B + 1) / 2], [s * tilt, 0, 0]); // strips of cloth, sewn together
        for (const x of [-L / 2, 0, L / 2]) rope([x, E, s * (B + 0.8)], [x * 1.16, 0.2, s * (B + 5.4)]);
        f.box(L + 0.5, 0.3, 0.3, '#5a4630', [0, H - 0.1, 0]);
        // The cross, on both sides of the roof, so that one sees it from above
        const q = (B + 1) * 0.5, up = (H + E - 0.6) / 2, n: V3 = [0, Math.cos(tilt) * 0.3, s * Math.sin(tilt) * 0.3], at = (k: number): V3 => [0, up + n[1] * k, s * q + n[2] * k];
        f.add(new THREE.CylinderGeometry(3, 3, 0.2, 18), '#ffffff', at(1), [s * tilt, 0, 0]).box(4, 0.2, 1.25, '#2f9e5a', at(1.5), [s * tilt, 0, 0]).box(1.25, 0.2, 4, '#2f9e5a', at(1.5), [s * tilt, 0, 0]);
        if (snow) f.box(L * 0.94, 0.8, slope * 0.34, '#eef3f8', [0, H - (H - E) * 0.17 + 0.5, s * (B + 1) * 0.16], [s * tilt, 0, 0]);
    }
    const gable = (x: number, door: boolean) => {
        const sh = new THREE.Shape([[-B, 0], [B, 0], [B, E], [0, H - 0.3], [-B, E]].map(([a, b]) => new THREE.Vector2(a, b)));
        if (door) sh.holes.push(new THREE.Path([[-2.6, 0.02], [2.6, 0.02], [1.9, 6.6], [-1.9, 6.6]].map(([a, b]) => new THREE.Vector2(a, b))));
        c.add(new THREE.ShapeGeometry(sh), '#d4d4d4', [x, 0, 0], [0, Math.PI / 2, 0]);
    };
    gable(-L / 2 + 0.2, false); gable(L / 2 - 0.2, true);
    f.box(0.2, 7, 5.6, '#14120f', [L / 2 - 1.2, 3.5, 0]); for (const s of [-1, 1]) c.box(0.3, 6.4, 2.2, '#c6c6c6', [L / 2 + 0.7, 3.2, s * 3.5], [0, s * 0.7, 0]); // dark inside, the flaps folded back
    for (const x of [-L / 2, L / 2]) rope([x, H, 0], [x * 1.55, 0.2, 0]);
    return { cloth: c.done(), fit: f.done() };
};

// The net: rolled up behind the boards, or pulled over what lies on them
const NET = new THREE.PlaneGeometry(37, 27, 20, 14).rotateX(-Math.PI / 2);
const netMaterial = (color: string, whole: boolean) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide, forceSinglePass: true });
    m.onBeforeCompile = s => {
        s.vertexShader = 'attribute vec2 aOver; varying vec2 vNet;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            { vNet = position.xz; float far = -13.5 + 27.0 * aOver.x, z = min(position.z, far), left = position.z - z; // what has not been pulled yet is the roll
              float in_ = (1.0 - smoothstep(12.5, 17.0, abs(position.x))) * (1.0 - smoothstep(8.0, 12.6, abs(z))), lump = sin(position.x * 0.9) * sin(z * 0.8 + 1.0);
              transformed.z = z + sin(left * 2.6) * min(left, 2.2) * 0.55; transformed.y = 0.5 + in_ * (aOver.y + 0.45 * lump) + (1.0 - in_) * 0.3 * (1.0 + lump) + (1.0 - cos(left * 2.6)) * min(left, 2.2) * 0.55; }`);
        s.fragmentShader = `varying vec2 vNet;
            float nh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }\n` + s.fragmentShader.replace('#include <color_fragment>', whole ? `#include <color_fragment>
            diffuseColor.rgb *= 0.8 + 0.4 * nh(floor(vNet * 0.9));` : `#include <color_fragment>
            { vec2 g = vNet * 0.75 + 0.35 * vec2(sin(vNet.y * 1.7), sin(vNet.x * 1.9)), c = floor(g), f = abs(fract(g) - 0.5); float rag = nh(c);
              if (max(f.x, f.y) < 0.42 && rag < 0.5) discard; // meshes, every second one with a rag in it
              diffuseColor.rgb *= 0.65 + 0.7 * nh(c + 3.0); }`);
    };
    return m;
};

const LAMP = new THREE.SphereGeometry(1.5, 12, 8), SAYS: Partial<Record<DepotState, string>> = { shut: 'enemy near', cut: 'cut off', blown: 'burnt out' };
const GLOW: Record<DepotState, string> = { none: '#000000', open: '#35e06a', cut: '#ffab2e', shut: '#ff3b2a', blown: '#1b1716' };
const SHAPES = ['box', 'log', 'bag'] as const, COAL = new THREE.Color('#1d1815');
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color(), D = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Where the camp is pitched. The rules name a place where men can arrive, which may be on a
 * slope or half in a gold mine; within a few steps of it there is mostly something better
 */
const pitch = (d: Depot, m: 1 | -1, terrain: TerrainObject[], avoid: Taken[], ground: (x: number, z: number) => number) => {
    const taken = standing(terrain, avoid); let best = { x: d.gx, z: d.gy }, least = 1e9;
    for (let r = 0; r <= 36; r += 4) for (let k = 0; k < (r ? 16 : 1); k++) {
        const a = k / 16 * Math.PI * 2, x = d.gx + Math.cos(a) * r, z = d.gy + Math.sin(a) * r, h = [[-15, -9], [15, -9], [-15, 9], [15, 9], [TENT_X * m - 7, -3], [TENT_X * m + 7, -3]].map(([dx, dz]) => ground(x + dx, z + dz));
        const cost = r + (taken(x - 9, z, 10, false) ? 60 : 0) + (taken(x + 9, z, 10, false) ? 60 : 0) + (taken(x + TENT_X * m, z - 3, 9, false) ? 45 : 0) + 7 * Math.max(0, Math.max(...h) - Math.min(...h) - 1);
        if (cost < least) { least = cost; best = { x, z }; }
    }
    return best;
};

/** The sign over it, which is words and so React's */
const Badge = React.memo(({ x, y, ground, stock, state, paint, label }: { x: number, y: number, ground: number, stock: number, state: DepotState, paint: string, label: (text: string, color: string) => THREE.SpriteMaterial }) => {
    const badge = label(SAYS[state] && (state === 'blown' || !stock) ? SAYS[state]! : SAYS[state] ? `${stock} · ${SAYS[state]}` : `${stock}`, state === 'open' ? paint : '#f59e0b');
    return <sprite material={badge} position={[x, ground + 27, y]} scale={[badge.userData.w * 0.8, badge.userData.h * 0.8, 1]} raycast={() => null} />;
});

interface Camp { key: string; m: 1 | -1; x: number; z: number; y: number; bits: Bit<Goods>[]; up: number; net: number; stock: number; blown: boolean; calm: number; burnt: number; flames: { obj: THREE.Object3D; out: () => void; heat: number }[] }
let kept: { key: string; camps: Camp[] } | null = null; // a switch of the effects builds the scene anew

export const Depots = ({ depots, seen, tick, terrain, avoid, particles, mapType, ground, paint, label }: {
    depots: Depot[]; seen: (d: Depot) => boolean; tick: () => number; terrain: TerrainObject[]; avoid: Taken[]; particles: Particle[]; mapType: MapType; ground: (x: number, z: number) => number; paint: (team: Team) => string; label: (text: string, color: string) => THREE.SpriteMaterial;
}) => {
    const live = useRef({ depots, seen, tick, terrain, avoid, particles, ground, paint }); live.current = { depots, seen, tick, terrain, avoid, particles, ground, paint };
    const look = LOOK[mapType], blasts = useRef(new Blasts()).current, group = useRef<THREE.Group>(null!);
    const mesh = { box: useRef<THREE.InstancedMesh>(null!), log: useRef<THREE.InstancedMesh>(null!), bag: useRef<THREE.InstancedMesh>(null!) }, cloth = useRef<THREE.InstancedMesh>(null!), fit = useRef<THREE.InstancedMesh>(null!), net = useRef<THREE.InstancedMesh>(null!), lamp = useRef<THREE.InstancedMesh>(null!);
    const tread = useRef(0), made = useMemo(() => {
        const n = { box: 0, log: 0, bag: 0 } as Record<Piece['shape'], number>, had = kept?.key === mapType ? kept.camps : null;
        const camps = Array.from({ length: MAX }, (_, i): Camp => {
            const old = had?.[i], m = old?.m ?? 1, bits = goods(mapType, m, lcg(41 + i * 7)).map(p => bitOf(p, n[p.shape]++));
            if (old) { old.bits.forEach((o, k) => { const b = bits[k]; b.p = o.p; b.home = o.home; b.mode = o.mode; b.pos.copy(o.pos); b.q.copy(o.q); b.size = o.size; b.dark = o.dark; b.age = 9; b.flat.copy(o.flat); b.fromQ.copy(o.q); if (b.mode === AIR || b.mode === COMING) lost(b); }); return { ...old, bits, flames: [] }; }
            bits.forEach(lost);
            return { key: '', m, x: 0, z: 0, y: 0, bits, up: 0, net: 0, stock: 0, blown: false, calm: 9, burnt: 0, flames: [] };
        });
        kept = { key: mapType, camps };
        const netting = NET.clone(); netting.setAttribute('aOver', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2));
        return { camps, n, netting, ...tents(!!look.dome, !!look.snow), weave: netMaterial(look.net, !!look.dome) };
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => { for (const c of made.camps) c.flames.forEach(f => f.out()); made.netting.dispose(); made.cloth.dispose(); made.fit.dispose(); made.weave.dispose(); }, [made]);
    useEffect(() => { // before the first picture: nothing is there, and everything that will be has its program
        for (const c of made.camps) for (const o of c.bits) { o.shown = -1; show(mesh[o.p.shape as 'box'].current, o, c.x, c.y, c.z); }
        for (const r of [cloth, fit, net, lamp]) for (let i = 0; i < MAX; i++) { r.current.setMatrixAt(i, HIDE); r.current.setColorAt(i, C.set('#ffffff')); }
    }, [made]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame(({ clock }, delta) => {
        const { depots, seen, tick, terrain, avoid, particles, ground, paint } = live.current, dt = Math.min(0.05, delta), g = mapType === MapType.MOON ? 14 : 78, now = tick();
        const off = (c: Camp, o: Bit<Goods>, dx: number, dz: number, hard: number) => { if (!o.p.firm && (o.mode === HOME || o.mode === COMING)) { hurl(o, dx, dz, hard); c.calm = 0; } };
        blasts.hear(particles, dt, b => { for (const c of made.camps) if (c.key) for (const o of c.bits) { const dx = c.x + o.p.at[0] - b.x, dz = c.z + o.p.at[2] - b.y; if (Math.hypot(dx, dz) < b.r * 0.75 + 4) off(c, o, dx, dz, 0.5 + b.r / 60); } });
        if ((tread.current += dt) > 2.5) { tread.current = 0; for (const c of made.camps) if (c.key && !c.blown) { for (const s of [-9, 9]) stamp(c.x + s, c.z, 14, 1, 0, 0, 1); stamp(c.x + TENT_X * c.m, c.z - 3, 13, 1, 0, 0, 1); } }
        // The boards lie level, whatever stands beside them stands on the ground
        const lay = (c: Camp, i: number) => {
            const h = [-16, 0, 16].flatMap(x => [-10, 0, 10].map(z => ground(c.x + x, c.z + z))), low = h.reduce((a, b) => a + b) / h.length; c.y = low + Math.min(2, (Math.max(...h) - low) * 0.6);
            goods(mapType, c.m, lcg(41 + i * 7)).forEach((p, k) => {
                if (Math.abs(p.at[0]) > 17 || p.shape === 'log' || p.slot === undefined && p.at[2] < -10) p.at[1] += Math.max(-4, Math.min(4, ground(c.x + p.at[0], c.z + p.at[2]) - c.y));
                const o = c.bits[k]; o.p = p; o.home = bitOf(p, o.i).home;
            });
        };
        made.camps.forEach((c, i) => {
            const d = depots[i], there = !!d?.owner && seen(d), state = there ? stateOf(depots, i, now) : 'none', key = there ? `${d.owner} ${d.gx} ${d.gy}` : '';
            if (key !== c.key) { // somebody moves in, or is gone with all he had
                c.key = key; c.up = c.net = c.stock = c.burnt = 0; c.calm = 9; c.blown = false; c.bits.forEach(lost);
                if (d && there) {
                    c.m = d.owner === Team.WEST ? 1 : -1; Object.assign(c, pitch(d, c.m, terrain, avoid, ground)); lay(c, i); tread.current = 9;
                    c.bits.forEach((o, k) => { const fresh = bitOf(o.p, o.i); o.q.copy(fresh.q); o.pos.copy(fresh.pos); o.shown = -1; if (o.p.slot === undefined) recall(o, k * 0.03); });
                }
            }
            // ── It goes up ──
            if (state === 'blown' && !c.blown) { c.blown = true; for (const o of c.bits) if (o.mode === HOME || o.mode === COMING) { off(c, o, o.p.at[0] + Math.random() - 0.5, o.p.at[2] + Math.random() - 0.5, 1 + Math.random() * 0.7); o.dark = 0.5 + 0.5 * Math.random(); } }
            if (state !== 'blown' && c.blown) { c.blown = false; lay(c, i); c.up = 0; c.calm = 9; c.stock = 0; for (const o of c.bits) if (o.p.slot !== undefined) lost(o); else if (!o.p.firm) recall(o, Math.random()); else o.dark = 0; }
            c.burnt += ((c.blown ? 1 : 0) - c.burnt) * Math.min(1, dt * (c.blown ? 2.5 : 1));
            if (c.blown && !c.flames.length) for (const [x, z, size] of [[-5, 1, 17], [8, -3, 13], [1, 7, 10], [TENT_X, 0, 15]]) { const obj = new THREE.Object3D(); obj.position.set(c.x + x * c.m, c.y + 1.5, c.z + z); obj.userData.heat = 0; group.current.add(obj); c.flames.push({ obj, heat: 0, out: burnAt(obj, size) }); obj.updateMatrixWorld(true); }
            for (const f of c.flames) { const left = d && c.blown ? Math.min(1, (d.blown - now) / 500) : 0; f.heat += (left - f.heat) * Math.min(1, dt * 1.8); f.obj.userData.heat = f.heat; }
            if (c.flames.length && !c.blown && c.flames[0].heat < 0.03) { c.flames.forEach(f => { f.out(); group.current.remove(f.obj); }); c.flames = []; }
            // ── Loads come and go ──
            c.calm += dt;
            const stock = there && !c.blown ? Math.min(LOADS, d.stock) : 0;
            if (stock > c.stock) for (const o of c.bits) if (o.p.slot !== undefined && o.p.slot >= c.stock && o.p.slot < stock) { recall(o, 0.25); o.from.set(TENT_X * 0.55 * c.m, 3 + o.p.at[1], 0); o.size = 1; } // out of the tent
            c.stock = stock;
            if (c.calm > 5 && state === 'open') { let w = 0; for (const o of c.bits) if ((o.mode === LIES || o.mode === GONE) && (o.p.slot === undefined || o.p.slot < stock)) recall(o, 0.12 * w++); }
            for (const o of c.bits) {
                if (o.mode === AIR) { const floor = ground(c.x + o.pos.x, c.z + o.pos.z) - c.y + thick(o); if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; } }
                else if (o.mode === LIES && o.age < 0.6) settle(o, dt);
                else if (o.mode === COMING) carry(o, dt * (o.p.slot === undefined ? 1 : 0.55)); // that is heavy
                else if (o.mode === HOME && o.p.slot !== undefined && o.p.slot >= stock) { o.size -= dt * 2.6; o.pos.y += dt * 9; o.pos.x += dt * 14 * c.m; if (o.size <= 0) lost(o); } // somebody took it with him
                else if (o.mode === LIES && o.p.slot !== undefined && o.p.slot >= stock && !c.blown) { o.size -= dt; if (o.size <= 0) lost(o); }
                else if (o.shown === o.dark) continue;
                show(mesh[o.p.shape as 'box'].current, o, c.x, c.y, c.z);
            }
            // ── The tent, the net and the lamp ──
            c.up += ((there && !c.blown ? 1 : 0) - c.up) * (1 - Math.exp(-dt * 4)); const wob = 1 + 0.12 * Math.sin(c.up * 9) * (1 - c.up), tall = there ? Math.max(c.blown ? 0.13 : 0.02, c.up * wob) : 0;
            Q.setFromAxisAngle(UP, c.m > 0 ? 0.3 : Math.PI - 0.3); const tx = c.x + TENT_X * c.m, ty = ground(tx, c.z - 3);
            M.compose(P.set(tx, ty, c.z - 3), Q, S.set(there ? 1 : 0, tall, there ? 1 : 0)); cloth.current.setMatrixAt(i, M); fit.current.setMatrixAt(i, M);
            if (d && there) cloth.current.setColorAt(i, C.set(paint(d.owner!)).lerp(D.set(look.canvas), 0.4).lerp(COAL, c.burnt * 0.9)); fit.current.setColorAt(i, C.set('#ffffff').lerp(COAL, c.burnt * 0.85));
            c.net += Math.sign((state === 'shut' ? 1 : 0) - c.net) * Math.min(Math.abs((state === 'shut' ? 1 : 0) - c.net), dt * 0.9);
            const over = made.netting.getAttribute('aOver') as THREE.InstancedBufferAttribute; over.setXY(i, c.net, stock > 6 ? 14.2 : stock > 0 ? 8.4 : 1.6); over.needsUpdate = true;
            net.current.setMatrixAt(i, there && !c.blown ? M.compose(P.set(c.x, c.y, c.z), Q.identity(), S.set(1, 1, 1)) : HIDE);
            const mast = c.bits.find(o => o.p.shape === 'log' && o.p.size[1] === 19)!, lit = there && mast.mode === HOME;
            lamp.current.setMatrixAt(i, lit ? M.compose(P.set(c.x + mast.pos.x, c.y + mast.pos.y + 10.4, c.z + mast.pos.z), Q.identity(), S.setScalar(1)) : HIDE);
            lamp.current.setColorAt(i, C.set(GLOW[state]).multiplyScalar(state === 'shut' && Math.sin(clock.elapsedTime * 9) < 0 ? 0.35 : 1.9));
        });
        // Nobody holds a flag, nothing is drawn: a count of none keeps the shader and spares the work
        let last = MAX; while (last && !made.camps[last - 1].key) last--;
        for (const s of ['box', 'log', 'bag'] as const) mesh[s].current.count = made.n[s] / MAX * last;
        for (const r of [cloth, fit, net, lamp]) { r.current.count = last; r.current.instanceMatrix.needsUpdate = true; if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true; }
    });
    const common = { frustumCulled: false, raycast: () => {}, dispose: null };
    return <group ref={group} name="depots" userData={{ camps: made.camps }}>
        {SHAPES.map(s => <instancedMesh key={s + mapType} name={s} ref={mesh[s]} args={[GEO[s], undefined as any, made.n[s]]} {...common} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial roughness={0.94} /></instancedMesh>)}
        <instancedMesh key={'t' + mapType} name="tent" ref={cloth} args={[made.cloth, undefined as any, MAX]} {...common} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} /></instancedMesh>
        <instancedMesh key={'f' + mapType} ref={fit} args={[made.fit, undefined as any, MAX]} {...common} castShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial vertexColors roughness={0.9} /></instancedMesh>
        <instancedMesh key={'n' + mapType} name="net" ref={net} args={[made.netting, made.weave, MAX]} {...common} receiveShadow />
        <instancedMesh key="lamp" name="lamp" ref={lamp} args={[LAMP, undefined as any, MAX]} {...common}><meshBasicMaterial toneMapped={false} /></instancedMesh>
        {depots.map((d, i) => d.owner && seen(d) && <Badge key={i} x={made.camps[i].key ? made.camps[i].x : d.gx} y={made.camps[i].key ? made.camps[i].z : d.gy} ground={ground(d.gx, d.gy)} stock={d.stock} state={stateOf(depots, i, tick())} paint={paint(d.owner)} label={label} />)}
    </group>;
};
