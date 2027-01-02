// @lat: [[lat.md/units#Units#Tank obstacles]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getMoveClass, UNIT_CONFIG } from '../constants';
import { OBSTACLES, stands } from '../obstacles';
import { MapType, Team, type Particle, type TerrainObject, type Unit } from '../types';
import { lcg } from './groundTexture';
import { DEPTH, type V3 } from './kit';
import { AIR, Blasts, COMING, GEO, GONE, LIES, bitOf, carry, fly, hurl, lost, recall, seedOf, settle, show, thick, type Bit, type Piece } from './loose';

// ── Tank obstacles ──────────────────────────────────────────────────────────
// What one sees of them (the rules are in obstacles.ts). The West bolts three steel beams
// together, the East pours a concrete tooth, and a band of paint says whose it is. They
// are put up piece by piece, lean the way a hull is pushing them, and come apart when they
// give. Their own side's vehicles get through because its men roll them out of the way,
// which is for the eye: the rules simply do not ask those vehicles.

interface Part extends Piece { bin: Bin }
const BINS = ['box', 'tooth'] as const; type Bin = typeof BINS[number];
const CAP: Record<Bin, number> = { box: 620, tooth: 48 };
const TOOTH = (() => { const g = new THREE.CylinderGeometry(0.3 * Math.SQRT2, 0.5 * Math.SQRT2, 1, 4).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); return g; })();
interface Row { t: TerrainObject; parts: Bit<Part>[]; home: { at: THREE.Vector3, q: THREE.Quaternion }[]; x: number; z: number; lean: THREE.Vector2; was: number; shake: number; broken: boolean; up: boolean }
interface Store { map: MapType; rows: Map<TerrainObject, Row>; bits: Record<Bin, Bit<Part>[]>; next: Record<Bin, number>; done: WeakSet<TerrainObject> }

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), T = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0), AXIS = new THREE.Vector3();
const STEEL: Record<MapType, string> = { [MapType.COUNTRYSIDE]: '#6d5546', [MapType.URBAN]: '#5f5a58', [MapType.DESERT]: '#8a6548', [MapType.ARCHIPELAGO]: '#7c5138', [MapType.WINTER]: '#5c5f66', [MapType.VOLCANO]: '#57463f', [MapType.MOON]: '#a3a7b0' };
const STONE: Record<MapType, string> = { [MapType.COUNTRYSIDE]: '#a3a195', [MapType.URBAN]: '#9a9a98', [MapType.DESERT]: '#c0a982', [MapType.ARCHIPELAGO]: '#b1ab99', [MapType.WINTER]: '#aab0b6', [MapType.VOLCANO]: '#85807c', [MapType.MOON]: '#b6b7bc' };
// A corner of a cube pointing up: that is how three crossed beams stand, on three of their ends
const STOOD = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), UP);
const BEAM = 23, SNOW = '#f1f5f8';

const plan = (t: TerrainObject, map: MapType, paint: string): Part[] => {
    const rnd = lcg(seedOf(t)), out: Part[] = [], yaw = R.setFromAxisAngle(UP, (rnd() - 0.5) * 0.9).clone();
    const box = (size: V3, at: V3, q: THREE.Quaternion, color: string) => { E.setFromQuaternion(q, 'YXZ'); out.push({ bin: 'box', shape: 'box', size, at, rot: [E.x, E.y, E.z], color }); };
    if (t.owner === Team.WEST) {
        const frame = yaw.clone().multiply(STOOD), high = BEAM / 2 / Math.sqrt(3) + 0.4, turns: V3[] = [[0, 0, 0], [0, 0, Math.PI / 2], [0, Math.PI / 2, 0]];
        turns.forEach((r, i) => {
            // Along its own X, and off the middle by a hand, or they would run through each other
            const q = frame.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r))), off = (i - 1) * 1.1, c = new THREE.Color(STEEL[map]).multiplyScalar(0.86 + rnd() * 0.28).getStyle();
            const put = (x: number, y: number, z: number): V3 => { V.set(x, y, z + off).applyQuaternion(q); return [V.x, V.y + high, V.z]; };
            box([BEAM, 2.3, 0.6], put(0, 0, 0), q, c);
            for (const s of [-1, 1]) box([BEAM, 0.6, 2.4], put(0, s * 1.35, 0), q, c);
            // The band, on the half that points up
            V.set(1, 0, 0).applyQuaternion(q); const end = V.y > 0 ? 1 : -1;
            box([3.6, 3.7, 2.8], put(end * BEAM * 0.33, 0, 0), q, paint);
            if (map === MapType.WINTER) box([BEAM * 0.28, 0.5, 2.2], put(end * BEAM * 0.1, 1.8, 0), q, SNOW);
        });
        box([4.6, 4.6, 4.6], [0, high, 0], frame, '#3f3b39'); // what bolts them together
    } else {
        const c = new THREE.Color(STONE[map]).multiplyScalar(0.92 + rnd() * 0.16).getStyle(), put = (x: number, y: number, z: number): V3 => { V.set(x, y, z).applyQuaternion(yaw); return [V.x, V.y, V.z]; };
        box([17, 1.6, 17], put(0, 0.8, 0), yaw, new THREE.Color(c).multiplyScalar(0.82).getStyle());
        E.setFromQuaternion(yaw, 'YXZ');
        out.push({ bin: 'tooth', shape: 'box', size: [13.5, 10.5, 13.5], at: put(0, 6.8, 0), rot: [E.x, E.y, E.z], color: c });
        box([8.6, 2.2, 8.6], put(0, 12.6, 0), yaw, paint);
        if (map === MapType.WINTER) box([8, 0.7, 8], put(0, 14, 0), yaw, SNOW);
        for (const [x, z] of [[-1, -1], [1, 1], [-1, 1]]) box([0.55, 4.6, 0.55], put(x * 2.6, 14.6, z * 2.6), yaw.clone().multiply(Q.setFromEuler(new THREE.Euler(z * 0.16, 0, x * 0.2))), '#4b3a31'); // the iron in it
    }
    return out;
};

let kept: Store | null = null; // a switch of the effects builds the scene anew, and what lies about goes on lying there

export const Obstacles = ({ terrain, units, particles, mapType, tick, paint, ground, seat }: {
    terrain: TerrainObject[], units: Unit[], particles: Particle[], mapType: MapType, tick: { current: number }, paint: (team: Team) => string,
    ground: (x: number, z: number) => number, seat: (x: number, z: number, out: THREE.Quaternion) => THREE.Quaternion,
}) => {
    const live = useRef({ terrain, units, particles }); live.current = { terrain, units, particles };
    const mesh = useRef<Partial<Record<Bin, THREE.InstancedMesh | null>>>({}).current, blasts = useRef(new Blasts()).current;
    const store = useMemo((): Store => {
        if (!kept || kept.map !== mapType || ![...kept.rows.keys()].some(t => terrain.includes(t))) kept = { map: mapType, rows: new Map(), bits: { box: [], tooth: [] }, next: { box: 0, tooth: 0 }, done: new WeakSet() };
        return kept;
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps

    const draw = (o: Bit<Part>) => { const m = mesh[o.p.bin]; if (!m) return; m.count = store.bits[o.p.bin].length; show(m, o, 0, 0, 0); };
    const add = (p: Part): Bit<Part> => { const i = store.next[p.bin]++ % CAP[p.bin], o = bitOf(p, i); store.bits[p.bin][i] = o; return o; };
    /** Where a piece of it belongs just now: the whole thing leans, and may have been rolled aside */
    const place = (r: Row, k: number, y: number, tilt: THREE.Quaternion) => {
        const o = r.parts[k], h = r.home[k];
        V.copy(h.at).applyQuaternion(tilt); o.pos.set(r.t.x + r.x + V.x, y + V.y, r.t.y + r.z + V.z); o.q.copy(tilt).multiply(h.q);
    };
    const build = (t: TerrainObject) => {
        store.done.add(t);
        const old = (t.ready ?? 0) - tick.current, r: Row = { t, parts: [], home: [], x: 0, z: 0, lean: new THREE.Vector2(), was: t.health ?? OBSTACLES.health, shake: 0, broken: false, up: old <= 5 };
        store.rows.set(t, r);
        const y = ground(t.x, t.y), list = plan(t, mapType, paint(t.owner!)); seat(t.x, t.y, T);
        list.forEach((p, k) => {
            const at = new THREE.Vector3(...p.at), o = add(p);
            r.parts.push(o); r.home.push({ at, q: o.home.clone() });
            place(r, k, y, T); p.at = [o.pos.x, o.pos.y, o.pos.z]; o.home.copy(o.q);
            if (!r.up) { o.size = 0; recall(o, k / list.length * old / 75 * 0.85); o.size = 0; }
            draw(o);
        });
    };
    const burst = (r: Row) => {
        r.broken = true;
        // Away from the blast, or the way the hull was going
        let cx = r.t.x, cz = r.t.y, hard = 0.55, soot = 0;
        const d = Math.hypot(blasts.x - cx, blasts.y - cz);
        if (blasts.age < 0.5 && d < blasts.r * 2 + 34) { cx = blasts.x; cz = blasts.y; hard = Math.min(1.2, 0.6 + blasts.r / (d + 14)); soot = 0.7; }
        else { cx -= r.lean.x * 40; cz -= r.lean.y * 40; }
        if (mapType === MapType.MOON) hard *= 0.6;
        for (const o of r.parts) { o.size = 1; hurl(o, (o.pos.x - cx) + (o.pos.x - r.t.x) * 0.6, (o.pos.z - cz) + (o.pos.z - r.t.y) * 0.6, hard * (o.p.bin === 'tooth' ? 0.5 : 1)); o.dark = soot * Math.random(); }
    };
    const muster = () => {
        const { terrain } = live.current;
        for (const t of terrain) if (stands(t) && !store.done.has(t)) build(t);
        for (const r of store.rows.values()) if (!terrain.includes(r.t)) { store.rows.delete(r.t); if (!r.broken) for (const o of r.parts) { lost(o); draw(o); } }
    };
    useEffect(() => { muster(); for (const b of BINS) for (const o of store.bits[b]) { o.shown = -1; draw(o); } }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), g = mapType === MapType.MOON ? 14 : 78;
        muster(); blasts.hear(live.current.particles, dt, () => {});
        for (const r of store.rows.values()) {
            if (r.broken) continue;
            const { t } = r;
            if (t.state === 'broken') { burst(r); continue; }
            if (!r.up) {
                let busy = false;
                for (const o of r.parts) if (o.mode === COMING) { busy = true; if (o.wait <= 0) o.size = 1; carry(o, dt); draw(o); }
                if (!busy || tick.current >= (t.ready ?? 0) + 40) { for (const o of r.parts) { o.size = 1; o.mode = 0; } r.up = true; }
                else continue;
            }
            // Who is at it? The enemy's hull makes it lean, one of their own gets it out of the way
            let lx = 0, lz = 0, ax = 0, az = 0;
            for (const u of live.current.units) {
                const dx = t.x - u.position.x, dz = t.y - u.position.y;
                if (Math.abs(dx) > 50 || Math.abs(dz) > 40 || getMoveClass(u.type) === 'foot' || (UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying || u.health <= 0) continue;
                const d = Math.hypot(dx, dz) || 1;
                if (u.team !== t.owner) { if (d < 30) { lx = dx / d; lz = dz / d; } }
                else if (d < 46 && Math.abs(dz) < 22) { az = Math.max(-22, Math.min(22, (dz < 0 ? -1 : 1) * 25 - dz)) * Math.min(1, (46 - d) / 16); ax = 0; }
            }
            const health = t.health ?? OBSTACLES.health; if (health < r.was) r.shake = 1; r.was = health;
            const worn = Math.max(0, 1 - health / (t.maxHealth ?? OBSTACLES.health)), lean = 0.1 * r.shake + 0.42 * worn, k = Math.min(1, dt * 5);
            if (lx || lz) { r.lean.x += (lx * lean - r.lean.x) * k; r.lean.y += (lz * lean - r.lean.y) * k; } else if (worn && !r.lean.lengthSq()) r.lean.set(0.3 * worn, 0);
            const near = Math.min(1, dt * 3.5), mx = (ax - r.x) * near, mz = (az - r.z) * near; r.x += mx; r.z += mz;
            r.shake = Math.max(0, r.shake - dt * 3);
            const jolt = r.shake * 0.05 * Math.sin(performance.now() * 0.05 + t.x);
            // Leaning about the axis across the push, rolling a little as it is moved
            seat(t.x + r.x, t.y + r.z, T);
            const a = r.lean.length() + jolt; if (a) T.premultiply(Q.setFromAxisAngle(AXIS.set(r.lean.y, 0, -r.lean.x).normalize(), a));
            if (Math.abs(r.z) > 0.2) T.multiply(R.setFromAxisAngle(UP, r.z * 0.05));
            const y = ground(t.x + r.x, t.y + r.z);
            for (let i = 0; i < r.parts.length; i++) { place(r, i, y, T); draw(r.parts[i]); }
        }
        for (const b of BINS) for (const o of store.bits[b]) {
            if (o.mode === AIR) { const floor = ground(o.pos.x, o.pos.z) + thick(o) * 0.8; if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; } }
            else if (o.mode === LIES && o.age < 0.6) settle(o, dt);
            else continue;
            draw(o);
        }
        for (const r of store.rows.values()) if (r.broken && r.parts.every(o => o.mode === GONE)) store.rows.delete(r.t);
    });
    return <group name="obstacles" userData={{ store }}>
        {BINS.map(b => <instancedMesh key={b} ref={m => { mesh[b] = m; if (!m) return; if (!m.instanceColor) m.setColorAt(0, new THREE.Color('#fff')); m.count = store.bits[b].length; }} args={[b === 'tooth' ? TOOTH : GEO.box, undefined as any, CAP[b]]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}>
            <meshStandardMaterial roughness={0.85} />
        </instancedMesh>)}
    </group>;
};
