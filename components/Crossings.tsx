// @lat: [[lat.md/scenery#Scenery#The railway]]
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, type Particle, type TerrainObject } from '../types';
import { railX, ticksUntil, TRAIN_WARN_TICKS, type GoldTrain } from '../goldTrain';
import { crossingsOf } from '../utils/relief';
import { Blasts, COMING, HOME, LIES, carry, hurl, recall } from './loose';
import { Works, luck, type Bits, type Block } from './Works';
import type { V3 } from './kit';

// ── Where a road crosses the line ───────────────────────────────────────────
// The rules stop whoever wants over the rails TRAIN_WARN_TICKS before the train is there. So that
// is when the bars are down: what one sees is the reason why a column stands still. The lamps
// start a little earlier. At either end of the field stands a signal, and the one the train will
// come from goes up as soon as there is a train.
// All of it is loose pieces: a shell takes a bar away, and somebody puts it back (Works.tsx).

const LOOK: Record<MapType, { board: string; post: string; bar: [string, string] }> = {
    [MapType.COUNTRYSIDE]: { board: '#8a6a45', post: '#e9e4d8', bar: ['#f2eee4', '#b3241c'] },
    [MapType.URBAN]: { board: '#70757c', post: '#c9ced4', bar: ['#f2eee4', '#b3241c'] },
    [MapType.DESERT]: { board: '#a07a4c', post: '#dccba6', bar: ['#efe3c8', '#a5361f'] },
    [MapType.ARCHIPELAGO]: { board: '#9c8763', post: '#cbb98f', bar: ['#f4edda', '#b8352a'] },
    [MapType.WINTER]: { board: '#6a5440', post: '#8d5a3a', bar: ['#f6f8fa', '#b3241c'] },
    [MapType.VOLCANO]: { board: '#4d4540', post: '#8f8782', bar: ['#e8b62c', '#211d1b'] },
    [MapType.MOON]: { board: '#8c929b', post: '#d4d8de', bar: ['#f2c230', '#2a2d33'] },
};
/** How far the lamps are ahead of the bars, and how many ticks those take to come down */
const AHEAD = 150, FALLS = 70;
const PIVOT = 9, UP = 1.28, ARM = 27, NORTH = 92, SOUTH = 463;
interface Gate { x: number; z: number; way: 1 | -1 } // `way`: where its bar points, along the line
interface Mast { x: number; z: number; dir: 1 | -1 } // `dir`: for trains that run this way

const planOf = (gates: Gate[], masts: Mast[], over: { x: number; y: number }[], turn: (z: number) => number, map: MapType): Block[] => {
    const l = LOOK[map], plan: Block[] = [], put = (shape: Block['shape'], size: V3, at: V3, color: string, tag: string, rot: V3 = [0, 0, 0], firm = false) => plan.push({ shape, size, at, rot, color, tag, firm });
    const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
    for (const c of over) { // boards between the rails and a ramp on either side
        const a = turn(c.y);
        for (const [d, w, tip] of [[-13.2, 4.2, 0.5], [-9.4, 3.4, 0], [-6.9, 1.7, 0], [-3.1, 1.9, 0], [-1.03, 1.9, 0], [1.03, 1.9, 0], [3.1, 1.9, 0], [6.9, 1.7, 0], [9.4, 3.4, 0], [13.2, 4.2, -0.5]] as const) for (const half of [-1, 1]) {
            const k = luck(plan.length + c.y); put('box', [w, 0.7, 11.6 + 0.8 * k], [c.x + Math.cos(a) * d + Math.sin(a) * half * 5.9, (tip ? 1.05 : 2.02) + 0.12 * k, c.y - Math.sin(a) * d + Math.cos(a) * half * 5.9], shade(l.board, 0.78 + 0.4 * k), 'board', [0, a + (k - 0.5) * 0.03, tip]);
        }
    }
    gates.forEach((g, i) => {
        put('box', [4.4, 1.6, 4.4], [g.x, 0.6, g.z], shade(l.board, 0.7), 'foot', [0, 0, 0], true);
        put('log', [1.5, 19, 1.5], [g.x, 9.5, g.z], l.post, 'post' + i);
        for (const s of [-1, 1]) put('box', [11, 1.9, 0.5], [g.x, 17.4, g.z + 1 + 0.25 * s], s > 0 ? l.bar[0] : shade(l.bar[0], 0.92), 'cross' + i, [0, 0.3 * Math.sign(g.way), 0.62 * s]);
        put('box', [7.4, 3, 1], [g.x, 12.8, g.z + 0.9], '#1c1e22', 'box' + i, [0, 0.3 * Math.sign(g.way), 0]); // what the lamps sit in
        put('box', [1.9, 2.6, 4.2], [g.x + 1.4, PIVOT, g.z - g.way * 3.4], '#2b2e33', 'bar' + i);
        for (let k = 0; k < 6; k++) put('box', [1, 1.5 - k * 0.1, ARM / 6], [g.x + 1.4, PIVOT, g.z + g.way * (k + 0.5) * ARM / 6], l.bar[k % 2], 'bar' + i);
    });
    masts.forEach((m, i) => {
        put('box', [4, 1.6, 4], [m.x, 0.6, m.z], shade(l.board, 0.7), 'foot', [0, 0, 0], true);
        put('log', [1.5, 34, 1.5], [m.x, 17, m.z], l.post, 'mast'); put('log', [2.1, 1.6, 2.1], [m.x, 34.6, m.z], l.bar[1], 'mast');
        for (let k = 0; k < 7; k++) put('box', [0.5, 0.5, 2.2], [m.x, 4 + k * 4.2, m.z - 1.4], '#3a3d42', 'mast');
        for (let k = 0; k < 3; k++) put('box', [4.4, 2.6, 0.6], [m.x + (k + 0.5) * 4.4, 30.5, m.z + 1.1], l.bar[k === 1 ? 0 : 1], 'arm' + i);
        put('box', [2.8, 3.6, 2], [m.x - 2, 30.5, m.z + 0.4], '#1c1e22', 'arm' + i);
    });
    return plan;
};
const Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), O = new THREE.Object3D(), RED = new THREE.Color('#ff2a14').multiplyScalar(3.2), GREEN = new THREE.Color('#3dff7a').multiplyScalar(2.6), OFF = new THREE.Color('#3b0e0a'), DIM = new THREE.Color('#ff2a14').multiplyScalar(0.8);
const LAMP = new THREE.SphereGeometry(1, 10, 8);

export const Crossings = React.memo(({ terrain, mapType, trainRef, particles, ground }: { terrain: TerrainObject[]; mapType: MapType; trainRef: React.MutableRefObject<GoldTrain | null>; particles: Particle[]; ground: (x: number, z: number) => number }) => {
    const rail = terrain.find(t => t.type === 'rail')?.rail, key = rail ? crossingsOf(rail, terrain).map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join() : '';
    const made = useMemo(() => {
        if (!rail) return null;
        const over = crossingsOf(rail, terrain), turn = (z: number) => Math.atan2(railX(rail, z + 2) - railX(rail, z - 2), 4);
        // One on each side, its post where the road is not
        const gates: Gate[] = over.flatMap(c => [-1, 1].map(s => ({ x: railX(rail, c.y + s * 17) + s * 17.5, z: c.y + s * 17, way: -s as 1 | -1 })));
        const masts: Mast[] = [{ x: railX(rail, NORTH) + 15, z: NORTH, dir: 1 }, { x: railX(rail, SOUTH) + 15, z: SOUTH, dir: -1 }];
        return { over, gates, masts, plan: planOf(gates, masts, over, turn, mapType), open: gates.map(() => 1), up: masts.map(() => 0), lamps: gates.length * 2 + masts.length };
    }, [rail, key, mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    const lamps = useRef<THREE.InstancedMesh>(null!), mem = useRef({ blasts: new Blasts(), t: 0, quiet: 99, trains: 0 }), seen = useRef(particles); seen.current = particles;
    const mat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
    const lit = useRef<number[]>([]);
    const think = (bits: Bits, dt: number) => {
        if (!made) return; const m = mem.current, t = trainRef.current; m.t += dt; m.quiet += dt;
        m.blasts.hear(seen.current, dt, b => {
            for (const o of bits) { const dx = o.pos.x - b.x, dz = o.pos.z - b.y, d = Math.hypot(dx, dz); if (o.p.firm || o.mode !== HOME || d > b.r * 0.7 + 4) continue; m.quiet = 0; if (o.p.tag === 'board' && luck(o.i + b.x) < 0.5) continue; hurl(o, dx, dz, 1.1); }
        });
        // Mended when it has been quiet for a while, and in any case before the next train
        if (m.quiet > (t ? 1.5 : 14)) { let n = 0; for (const o of bits) if (o.mode === LIES && o.age >= 0.9) recall(o, 0.07 * n++); }
        for (const o of bits) if (o.mode === COMING) carry(o, dt);
        made.over.forEach((c, k) => { for (const i of [k * 2, k * 2 + 1]) {
            const due = t ? ticksUntil(t, c.y) : Infinity, want = due === Infinity ? 1 : THREE.MathUtils.clamp((due - TRAIN_WARN_TICKS) / FALLS, 0, 1), was = made.open[i];
            made.open[i] = want < was ? want : Math.min(want, was + dt * 0.9); lit.current[i] = due < TRAIN_WARN_TICKS + AHEAD ? 1 : 0;
        } });
        made.masts.forEach((s, i) => { const want = t && t.dir === s.dir && (s.z - t.y) * t.dir > 0 ? 1 : 0; made.up[i] += THREE.MathUtils.clamp(want - made.up[i], -dt * 1.8, dt * 1.8); });
        for (const o of bits) if (o.mode === HOME) {
            const tag = o.p.tag!, i = +tag.slice(3);
            if (tag.startsWith('bar')) { const g = made.gates[i], a = -g.way * UP * made.open[i], x = o.p.at[0], y = o.p.at[1] - PIVOT, z = o.p.at[2] - g.z; o.pos.set(x, PIVOT + y * Math.cos(a) - z * Math.sin(a), g.z + y * Math.sin(a) + z * Math.cos(a)); o.q.copy(o.home).premultiply(Q.setFromAxisAngle(X, a)); }
            else if (tag.startsWith('arm')) { const s = made.masts[i], a = 0.85 * made.up[i], x = o.p.at[0] - s.x, y = o.p.at[1] - 30.5; o.pos.set(s.x + x * Math.cos(a) - y * Math.sin(a), 30.5 + x * Math.sin(a) + y * Math.cos(a), o.p.at[2]); o.q.copy(o.home).premultiply(Q.setFromAxisAngle(Z, a)); }
        }
    };
    useFrame(() => {
        const mesh = lamps.current; if (!made || !mesh) return; const bits = mesh.parent?.children.find(c => c.name === 'crossings')?.userData.bits as Bits | undefined, there = (tag: string) => bits?.find(o => o.p.tag === tag)?.mode === HOME;
        const beat = Math.floor(mem.current.t * 2.6) % 2; let n = 0;
        made.gates.forEach((g, i) => { const ok = there('box' + i); for (const s of [-1, 1]) { O.position.set(g.x + s * 2, 12.8, g.z + 1.6); O.scale.setScalar(ok ? 1.15 : 0); O.updateMatrix(); mesh.setMatrixAt(n, O.matrix); mesh.setColorAt(n++, lit.current[i] && (beat ? s > 0 : s < 0) ? RED : OFF); } });
        made.masts.forEach((s, i) => { O.position.set(s.x - 2, 30.5, s.z + 1.6); O.scale.setScalar(there('arm' + i) ? 1.2 : 0); O.updateMatrix(); mesh.setMatrixAt(n, O.matrix); mesh.setColorAt(n++, made.up[i] > 0.5 ? GREEN : DIM); });
        mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
    });
    if (!made) return null;
    return <group>
        <Works name="crossings" plan={made.plan} x={0} z={0} floor={ground} think={think} rail={rail} g={mapType === MapType.MOON ? 20 : 78} tell={{ gates: made.gates, masts: made.masts, over: made.over, open: made.open, up: made.up, lit: lit.current }} />
        <instancedMesh name="signal-lamps" ref={m => { if (!m) return; lamps.current = m; for (let i = 0; i < made.lamps; i++) m.setColorAt(i, OFF); }} args={[LAMP, mat, made.lamps]} frustumCulled={false} raycast={() => {}} />
    </group>;
});
