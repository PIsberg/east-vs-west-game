// @lat: [[lat.md/scenery#Scenery#Gold mines at work]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType } from '../types';
import type { Site, Works } from './Flags';
import { HOME, hurl } from './loose';
import { DEPTH, Kit, type V3 } from './kit';

// ── The gold mines ──────────────────────────────────────────────────────────
// A mine pays whoever holds it, and one sees it being worked: the wheel in the tower turns, a
// bucket comes up, a cart is filled, runs out and tips its load on the heap, where the gold
// piles up. Nobody works there while it is nobody's, while the enemy stands in the circle or
// while the tower lies in pieces. The tower is made of loose pieces and belongs to <Flags>,
// with the pole, the flag and the mending; here is its plan, and whatever moves.

const SHAFT = { x: -4, z: -4 }, TOP = 25, TRACK = 7, TIP = 7.5, HEAP: V3 = [14, 0, TRACK]; // from the middle of it
const WHEEL = 4.4, ROUND = 6.5 /* seconds from one cart to the next */, NUGGETS = 16;
interface Look { leg: string[]; shape: 'log' | 'box'; rock: string[]; collar: string; plank: string; wheel: string; snow?: boolean; drill?: boolean }
const LOOK: Record<MapType, Look> = {
    [MapType.COUNTRYSIDE]: { leg: ['#8f6d46', '#80603d', '#997650'], shape: 'log', rock: ['#8b857b', '#77716a', '#9a9388'], collar: '#6b4f33', plank: '#8a6a45', wheel: '#4b4a48' },
    [MapType.URBAN]: { leg: ['#5f6b75', '#6b7883'], shape: 'box', rock: ['#8d9094', '#7a7d82', '#9b9ea2'], collar: '#9a9ea3', plank: '#7d848b', wheel: '#b8402e' },
    [MapType.DESERT]: { leg: ['#b08a5e', '#9c764d', '#a67f55'], shape: 'log', rock: ['#b07a4a', '#9c6a40', '#c08a58'], collar: '#c2a271', plank: '#b59467', wheel: '#6a5136' },
    [MapType.ARCHIPELAGO]: { leg: ['#c6ab62', '#b89a52', '#d2ba78'], shape: 'log', rock: ['#8f897c', '#7f796d', '#9d978a'], collar: '#8a6f3e', plank: '#a8895a', wheel: '#5d4a30' },
    [MapType.WINTER]: { leg: ['#6b4d33', '#5d422b', '#775739'], shape: 'log', rock: ['#7f8a94', '#6b757f', '#8c97a1'], collar: '#553d28', plank: '#6f5238', wheel: '#3f4448', snow: true },
    [MapType.VOLCANO]: { leg: ['#5b534e', '#6a605a'], shape: 'box', rock: ['#3b3431', '#453d39', '#504742'], collar: '#322b29', plank: '#57493f', wheel: '#9a5230' },
    [MapType.MOON]: { leg: ['#d5d9df', '#c2c7ce'], shape: 'box', rock: ['#8f9095', '#7d7e84', '#a0a1a6'], collar: '#b9bdc4', plank: '#c9cdd4', wheel: '#c9a227', drill: true },
};
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0);

/** The pieces of one. What is `skin` holds the wheel up */
export const mine = (map: MapType, w: Works) => {
    const l = LOOK[map], { x: sx, z: sz } = SHAFT, { put, pick, rnd } = w;
    const beam = (a: V3, b: V3, t: number, color = pick(l.leg), shape = l.shape, skin = true) => {
        V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = V.length(); E.setFromQuaternion(Q.setFromUnitVectors(UP, V.normalize()), 'YXZ');
        put(shape, [t, len, t], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], color, [E.x, E.y, E.z], false, skin);
    };
    put('box', [9, 0.5, 9], [sx, 0.35, sz], '#0c0a09', [0, 0, 0], true);
    for (const s of [-1, 1]) { put('box', [12, 2.4, 1.7], [sx, 1.2, sz + s * 5.2], l.collar); put('box', [1.7, 2, 9], [sx + s * 5.2, 1, sz], l.collar); }
    // The tower: four legs, two rounds of braces, a deck, the bearings, and two stays towards the winch
    const at = (a: number, b: number, y: number): V3 => { const k = y / TOP; return [sx + a * (6.4 - 3.8 * k), y, sz + b * (5.6 - 3.2 * k)]; };
    for (const a of [-1, 1]) for (const b of [-1, 1]) beam(at(a, b, 0), at(a, b, TOP), 1.7);
    for (const y of [9, 17.5]) { for (const s of [-1, 1]) { beam(at(-1, s, y), at(1, s, y), 1); beam(at(s, -1, y), at(s, 1, y), 1); } }
    beam(at(-1, 1, 1.5), at(1, 1, 9), 0.8); beam(at(1, 1, 9.2), at(-1, 1, 17.3), 0.8);
    put('box', [8, 1.1, 7], [sx, TOP + 0.5, sz], l.plank, [0, 0, 0], false, true);
    if (l.snow) put('bag', [8, 1.4, 6.8], [sx, TOP + 1.4, sz], '#eef3f8');
    if (!l.drill) {
        for (const s of [-1, 1]) { put('box', [1.5, 6, 1], [sx, TOP + 4, sz + s * 2], l.collar, [0, 0, 0], false, true); beam([sx + 2, TOP, sz + s * 2], [sx + 16, 0, sz + s * 4.2], 1.4); }
        put('log', [4, 5.4, 4], [sx + 16, 3, sz], l.wheel, [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) put('box', [6, 4.6, 1], [sx + 16, 2.3, sz + s * 3.3], l.collar);
        beam([sx + 3, TOP + 8, sz], [sx + 15.4, 4.6, sz], 0.28, '#2a2826', 'log'); // the rope between them
    } else {
        put('box', [5, 4, 4.4], [sx + 13, 2, sz], '#e6e9ee'); put('box', [5.2, 0.8, 4.6], [sx + 13, 2.6, sz], '#b6473a');
        put('log', [0.7, 9, 0.7], [sx + 19, 4.5, sz - 2], '#aeb4bc'); for (const s of [-1, 1]) put('box', [6.4, 0.35, 5], [sx + 19 + s * 3.5, 9.4, sz - 2], '#27407c', [0.3, 0, 0]);
    }
    // Down the chute into the cart, and along the track to the heap
    beam([sx, 9.5, sz + 2.5], [sx, 6.6, TRACK - 1], 0.6, l.plank, 'box', false); put('box', [4.4, 0.5, 6.6], [sx, 7.9, sz + 6], l.plank, [0.42, 0, 0]);
    for (let i = 0; i < 6; i++) put('box', [1.2, 0.6, 5.2], [-9 + i * 3.6, 0.3, TRACK], l.plank); for (const s of [-1, 1]) put('box', [21, 0.5, 0.55], [0, 0.85, TRACK + s * 1.6], '#6c6a68');
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, d = i < 5 ? 1.5 + rnd() * 1.5 : 4 + rnd() * 2.4, s = 3.2 + rnd() * 2.2; put('stone', [s, s * 0.85, s], [HEAP[0] + Math.cos(a) * d, (i < 5 ? 2.8 : 1) + rnd() * 0.6, HEAP[2] + Math.sin(a) * d * 0.8], pick(l.rock), [rnd() * 3, rnd() * 3, 0]); }
};

const TUB = new Kit().box(5, 0.5, 3.6, '#4d4a47', [0, 1.9, 0]).box(5.6, 2.6, 0.4, '#6b6865', [0, 3.2, 1.8]).box(5.6, 2.6, 0.4, '#6b6865', [0, 3.2, -1.8]).box(0.4, 2.6, 3.6, '#5d5a57', [2.6, 3.2, 0]).box(0.4, 2.6, 3.6, '#5d5a57', [-2.6, 3.2, 0]);
for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) TUB.add(new THREE.CylinderGeometry(1, 1, 0.5, 10), '#33312f', [a, 1, b], [Math.PI / 2, 0, 0]);
const CART = TUB.done();
const BUCKET = new Kit().post(1.9, 1.5, 3.2, '#5a5652', [0, 1.6, 0], 10).post(2, 2, 0.4, '#85807a', [0, 3.1, 0], 10).box(0.25, 2.2, 0.25, '#2a2826', [0, 4.3, 0]).done();
const SPOKED = (() => { const k = new Kit().add(new THREE.TorusGeometry(WHEEL, 0.5, 6, 20), '#ffffff', [0, 0, 0]).post(0.9, 0.9, 3.6, '#8a8782', [0, 0, 0], 8); k.parts[1].rotateX(Math.PI / 2); for (let i = 0; i < 3; i++) k.box(WHEEL * 2, 0.5, 0.5, '#e8e4de', [0, 0, 0], [0, 0, i * Math.PI / 3]); return k.done(); })();
const AUGER = (() => { const k = new Kit().post(0.9, 0.9, 26, '#8d939b', [0, 0, 0], 8); for (let i = 0; i < 22; i++) k.box(5, 0.35, 1.7, i % 2 ? '#c9a227' : '#dfe3e8', [0, -12 + i * 0.95, 0], [0, i * 0.55, 0.12]); return k.done(); })();
const LUMP = new THREE.OctahedronGeometry(1, 0), LOAD = (() => { const k = new Kit(); ([[-1.3, 0, 0.4, 1.3], [0.9, 0.1, -0.6, 1.4], [0.1, 0.6, 0.5, 1.2], [1.6, 0, 0.8, 1]] as const).forEach(([x, y, z, r], i) => k.add(new THREE.IcosahedronGeometry(r, 0), i % 2 ? '#7f7a72' : '#e0a521', [x, 4.2 + y, z], [i, i, 0])); return k.done(); })();
const GOLD = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 1.5, toneMapped: false }), IRON = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
const M = new THREE.Matrix4(), P = new THREE.Vector3(), R = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color(), E2 = new THREE.Euler();
const ramp = (v: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

interface Gear { work: number; t: number; stock: number; fall: number; drop: number; down: boolean; turn: number }
const kept = new WeakMap<Site['cap'], Gear>(); // a switch of the effects builds the scene anew
/** What moves in them, after <Flags> has seen to who holds which */
export const Machinery = ({ list, mapType, ground }: { list: Site[]; mapType: MapType; ground: (x: number, z: number) => number }) => {
    const wheel = useRef<THREE.InstancedMesh>(null!), rope = useRef<THREE.InstancedMesh>(null!), bucket = useRef<THREE.InstancedMesh>(null!), cart = useRef<THREE.InstancedMesh>(null!), load = useRef<THREE.InstancedMesh>(null!), gold = useRef<THREE.InstancedMesh>(null!);
    const n = list.length, look = LOOK[mapType], moon = !!look.drill;
    const gear = useMemo(() => list.map(l => { let g = kept.get(l.cap); if (!g) kept.set(l.cap, g = { work: 0, t: 0, stock: 5, fall: 0, drop: 0, down: false, turn: 0 }); return g; }), [list]);
    useEffect(() => { list.forEach((_, i) => wheel.current.setColorAt(i, C.set(moon ? '#ffffff' : look.wheel).lerp(new THREE.Color('#ffffff'), 0.25))); }, [list, look, moon]);
    useFrame((_, delta) => {
        const dt = Math.min(0.1, delta);
        list.forEach((l, i) => {
            const g = gear[i], frame = l.bits.filter(o => o.p.skin), gone = frame.filter(o => o.mode !== HOME).length / frame.length, x = l.spot.x, z = l.spot.z, sx = x + SHAFT.x, sz = z + SHAFT.z;
            // With a third of its legs away it all comes down
            if (gone > 0.33 && !g.down) { g.down = true; for (const o of frame) if (o.mode === HOME) hurl(o, o.p.at[0] - SHAFT.x + Math.random() - 0.5, o.p.at[2] - SHAFT.z + Math.random() - 0.5, 0.3, Math.random() * 0.25); l.busy = true; }
            if (!gone) g.down = false;
            if (g.down) { g.drop += dt * 3; g.fall = Math.min(1, g.fall + g.drop * dt); } else { g.drop = 0; g.fall = Math.max(0, g.fall - dt * 1.5); }
            g.work += ((l.cap.owner && !l.foe && !gone ? 1 : 0) - g.work) * (1 - Math.exp(-dt * 1.6)); if (g.work < 0.01) g.work = 0;
            const was = g.t; g.t = (g.t + dt * g.work / ROUND) % 1; const p = g.t; if (was < 0.78 && p >= 0.78) g.stock = Math.min(NUGGETS, g.stock + 1);
            const up = ramp(p, 0, 0.35) - ramp(p, 0.55, 0.9), by = -6 + 19 * up, out = ramp(p, 0.5, 0.7) - ramp(p, 0.83, 0.99), tip = ramp(p, 0.7, 0.77) - ramp(p, 0.8, 0.84), full = p > 0.44 && p < 0.78 ? 1 : 0;
            // The wheel, or the drill. When the tower goes it lies beside the shaft
            if (moon) { g.turn += dt * g.work * 7; M.compose(P.set(sx + 7 * g.fall, l.y + 14 - 4 * up * (1 - g.fall) - 11.4 * g.fall, sz + 2 * g.fall), R.setFromEuler(E2.set(0, g.turn, 1.5 * g.fall)), S.setScalar(1)); }
            else M.compose(P.set(sx + 8 * g.fall, l.y + (TOP + 6.5) * (1 - g.fall * g.fall) + 1.2 * g.fall, sz + 9 * g.fall), R.setFromEuler(E2.set(1.45 * g.fall, 0, -by / WHEEL)), S.setScalar(1));
            wheel.current.setMatrixAt(i, M);
            const hang = moon || g.down || gone > 0.2 ? 0 : 1, high = TOP + 6 - by - 5;
            bucket.current.setMatrixAt(i, M.compose(P.set(sx, l.y + by, sz), R.setFromEuler(E2.set(0.9 * (ramp(p, 0.36, 0.41) - ramp(p, 0.47, 0.53)), 0, 0)), S.setScalar(hang)));
            rope.current.setMatrixAt(i, M.compose(P.set(sx, l.y + by + 5 + high / 2, sz), R.identity(), S.set(0.28 * hang, high * hang, 0.28 * hang)));
            const cx = SHAFT.x + (TIP - SHAFT.x) * out, cy = l.y + Math.max(-4, Math.min(4, ground(x + cx, z + TRACK) - l.y)) + 0.9;
            M.compose(P.set(x + cx + 2 * tip, cy + 1.6 * tip, z + TRACK), R.setFromEuler(E2.set(0, 0, -0.95 * tip)), S.setScalar(1)); cart.current.setMatrixAt(i, M);
            load.current.setMatrixAt(i, M.scale(S.setScalar(Math.max(1e-3, full * (1 - 0.8 * tip)))));
            for (let k = 0; k < NUGGETS; k++) {
                const a = k * 2.4, d = Math.sqrt((k + 0.5) / NUGGETS) * 5.6, hx = HEAP[0] + Math.cos(a) * d, hz = HEAP[2] + Math.sin(a) * d * 0.8, s = k < g.stock ? 1.15 + 0.35 * Math.sin(k * 5) : 0;
                gold.current.setMatrixAt(i * NUGGETS + k, M.compose(P.set(x + hx, l.y + Math.max(-4, Math.min(4, ground(x + hx, z + hz) - l.y)) + 1.2 + 4.4 * (1 - d / 6), z + hz), R.setFromEuler(E2.set(k, k * 2, 0)), S.setScalar(s)));
            }
        });
        for (const m of [wheel, rope, bucket, cart, load, gold]) m.current.instanceMatrix.needsUpdate = true;
    });
    const common = { frustumCulled: false, raycast: () => {}, castShadow: true, dispose: null }, k = Math.max(1, n);
    return <group name="mines" userData={{ sites: list, gear }}>
        <instancedMesh key={'w' + k + moon} name="wheel" ref={wheel} args={[moon ? AUGER : SPOKED, IRON, k]} count={n} {...common} customDepthMaterial={DEPTH.tinted} />
        <instancedMesh key={'r' + k} ref={rope} args={[ROPE, IRON, k]} count={n} {...common} customDepthMaterial={DEPTH.instanced} />
        <instancedMesh key={'b' + k} name="bucket" ref={bucket} args={[BUCKET, IRON, k]} count={n} {...common} customDepthMaterial={DEPTH.instanced} />
        <instancedMesh key={'c' + k} name="cart" ref={cart} args={[CART, IRON, k]} count={n} {...common} customDepthMaterial={DEPTH.instanced} />
        <instancedMesh key={'l' + k} name="load" ref={load} args={[LOAD, IRON, k]} count={n} {...common} customDepthMaterial={DEPTH.instanced} />
        <instancedMesh key={'g' + k} name="nuggets" ref={gold} args={[LUMP, GOLD, k * NUGGETS]} count={n * NUGGETS} {...common} castShadow={false} />
    </group>;
};
const ROPE = new Kit().box(1, 1, 1, '#2a2826', [0, 0, 0]).done();
