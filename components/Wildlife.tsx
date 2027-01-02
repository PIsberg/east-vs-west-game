// @lat: [[lat.md/scenery#Scenery#Wildlife]]
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../constants';
import { MapType, type Particle, type TerrainObject, type Unit } from '../types';
import { DEPTH, Kit } from './kit';
import { lcg } from './groundTexture';

// Who lived here before the war: a herd that grazes at the edge of the field and
// a flock of birds. They run and rise from blasts and from soldiers who come too
// close, and settle again when it is quiet. Nobody can hit them.
//
// Presentation only. No rule and no unit knows they exist, they read the units
// the player can see (so nothing takes off over an army in the fog), and they
// are two draw calls: one instanced herd, one instanced flock, with the legs and
// wings moved in the vertex shader.

type Spot = { x: number; z: number };
const HERD_MAX = 9, FLOCK_MAX = 22;

// ── Models, nose toward +X, feet at y = 0 ──────────────────────────────────
// aPart: x = which way a leg swings (0 = not a leg) or how far out on the wing
// a vertex is; y = how far this part turns down to graze, in radians, about the
// neck at (z, w).
const BALL = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 9, 7).scale(x, y, z);
class Beast extends Kit {
    mark(swing: number, nod = 0, neckX = 0, neckY = 0) {
        for (const g of this.parts) {
            if (g.getAttribute('aPart')) continue;
            const n = g.getAttribute('position').count, a = new Float32Array(n * 4);
            for (let i = 0; i < n; i++) a.set([swing, nod, neckX, neckY], i * 4);
            g.setAttribute('aPart', new THREE.BufferAttribute(a, 4));
        }
        return this;
    }
    legs(x: number, z: number, h: number, r: number, color: string) {
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            this.post(r, r * 0.8, h, color, [sx * x, h / 2, sz * z], 5);
            this.mark(sx * sz);
        }
        return this;
    }
}
const sheep = () => {
    const k = new Beast(), wool = '#ece7da';
    k.add(BALL(5, 3.5, 3.5), wool, [0, 6.2, 0]).add(BALL(2.6, 2.4, 2.6), wool, [-3.2, 6.9, 0]).add(BALL(2.7, 2.5, 2.8), wool, [2.6, 7.1, 0]).mark(0);
    k.add(BALL(2.1, 1.5, 1.4), '#2f2a28', [6, 7.6, 0]).add(BALL(1.3, 1, 1.5), wool, [4.9, 8.8, 0]);
    k.box(0.7, 0.5, 4.2, '#2f2a28', [5.2, 8, 0]).mark(0, 1.15, 3.6, 6.6);
    return k.legs(2.7, 1.7, 3.8, 0.65, '#2f2a28').done();
};
const deer = () => {
    const k = new Beast(), hide = '#8f6038';
    k.add(BALL(5.4, 2.7, 2.3), hide, [0, 9.4, 0]).add(BALL(1.5, 1.7, 1.7), '#efe6d6', [-4.6, 9.9, 0]).mark(0);
    k.add(new THREE.CylinderGeometry(1, 1.6, 5.4, 6), hide, [5.2, 12.2, 0], [0, 0, -0.6]).add(BALL(2.2, 1.3, 1.2), hide, [7.6, 14.6, 0]);
    k.box(0.5, 0.5, 3.6, hide, [6.6, 15.4, 0]);
    for (const s of [1, -1]) k.box(0.4, 4, 0.4, '#d9c9a8', [6.2, 17.2, s * 1.4], [s * 0.45, 0, 0.35]).box(0.35, 2.2, 0.35, '#d9c9a8', [6.9, 17.6, s * 1.9], [s * 0.3, 0, -0.8]);
    k.mark(0, 2.2, 4.4, 10);
    return k.legs(3.4, 1.2, 7.8, 0.6, '#6d472a').done();
};
const camel = () => {
    const k = new Beast(), hide = '#b98d52';
    k.add(BALL(6.4, 3.1, 2.8), hide, [0, 11.4, 0]).add(BALL(2.2, 2.6, 1.8), '#a97e46', [-2.4, 14.2, 0]).add(BALL(2.2, 2.6, 1.8), '#a97e46', [2.2, 14.2, 0]).mark(0);
    k.add(new THREE.CylinderGeometry(1.1, 1.6, 7.5, 6), hide, [7.4, 13.6, 0], [0, 0, -0.55]).add(BALL(2.6, 1.4, 1.3), hide, [10.2, 17.4, 0]).box(0.5, 1, 2.6, '#a97e46', [8.8, 18.6, 0]).mark(0, 2.1, 5.6, 11.4);
    return k.legs(4, 1.5, 9.4, 0.8, '#a97e46').done();
};
const pig = () => {
    const k = new Beast(), hide = '#e8a09b';
    k.add(BALL(5, 3.2, 3), hide, [0, 5, 0]).add(BALL(1.8, 1.4, 1.8), '#7c5a50', [-1.4, 6.9, 1.4]).mark(0);
    k.add(BALL(2.4, 2.1, 2.1), hide, [4.9, 5.7, 0]).add(new THREE.CylinderGeometry(0.95, 1.05, 1.4, 7), '#d98680', [7.3, 5.3, 0], [0, 0, Math.PI / 2]);
    k.box(0.5, 1.6, 1.2, '#d98680', [4.8, 7.8, 1.2]).box(0.5, 1.6, 1.2, '#d98680', [4.8, 7.8, -1.2]).mark(0, 0.55, 3.4, 5.6);
    return k.legs(2.6, 1.6, 2.6, 0.75, '#d98680').done();
};
const bird = (body: string, wing: string, tip: string, head: string, span: number) => {
    const k = new Beast(), s = span / 10;
    k.add(BALL(2.3 * s, 0.85 * s, 0.85 * s), body, [0, 1.3 * s, 0]).add(BALL(0.8 * s, 0.7 * s, 0.7 * s), head, [2.3 * s, 1.8 * s, 0]);
    k.box(1.8 * s, 0.15 * s, 1.1 * s, tip, [-2.8 * s, 1.4 * s, 0]).box(1 * s, 0.25 * s, 0.3 * s, '#d9a441', [3.3 * s, 1.7 * s, 0]).mark(0);
    // One flat triangle fan per wing; aPart.x is the distance from the body
    const tri: number[] = [], col: number[] = [], part: number[] = [], a = new THREE.Color(wing), b = new THREE.Color(tip);
    for (const side of [1, -1]) {
        const P: [number, number, THREE.Color][] = [[1.2, 0.5, a], [-1.3, 0.5, a], [0.5, 2.8, a], [-1.2, 2.8, a], [-1.4, 5, b]];
        for (const t of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) for (const i of t) {
            const [x, z, c] = P[i];
            tri.push(x * s, 1.7 * s, z * side * s); col.push(c.r, c.g, c.b); part.push(z / 5, 0, 0, 0);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
    g.computeVertexNormals();
    k.parts.push(g);
    return k.done();
};

// Nobody lives on the Moon. There are survey rovers, still at it, and lights nobody has explained
const rover = () => {
    const k = new Beast();
    k.box(8, 2, 5, '#d6d9df', [0, 4.2, 0]).box(5, 0.4, 7.4, '#27406e', [-1.6, 6, 0]).box(0.5, 4.2, 0.5, '#9aa0aa', [3, 7.2, 1.4]).box(1.6, 1.1, 2.2, '#3b424d', [3.2, 9.6, 1.4]);
    k.add(new THREE.SphereGeometry(1.5, 10, 5, 0, Math.PI * 2, 0, 1.2), '#eceef2', [-2.6, 6.4, -1.4], [2.6, 0, 0]);
    for (const x of [-3.2, 0, 3.2]) for (const z of [-3.1, 3.1]) k.add(new THREE.CylinderGeometry(1.5, 1.5, 1, 10), '#3a3f48', [x, 1.5, z], [Math.PI / 2, 0, 0]);
    return k.mark(0).done();
};
const saucer = () => {
    const k = new Beast();
    k.add(BALL(8, 1.5, 8), '#b9c2cf', [0, 0, 0]).add(BALL(3.2, 2.6, 3.2), '#7be3c8', [0, 1.1, 0]).add(new THREE.CylinderGeometry(3.4, 2.4, 0.9, 16), '#6c7683', [0, -1.4, 0]);
    for (let i = 0; i < 8; i++) k.ball(0.6, '#fff3a8', [Math.cos(i * Math.PI / 4) * 6.8, -0.5, Math.sin(i * Math.PI / 4) * 6.8]);
    return k.mark(0).done();
};

interface Fauna { herd?: { model: () => THREE.BufferGeometry; n: number; size: number; run: number }; birds: { n: number; make: () => THREE.BufferGeometry; soar?: boolean } }
const FAUNA: Record<MapType, Fauna> = {
    [MapType.COUNTRYSIDE]: { herd: { model: sheep, n: 9, size: 1, run: 58 }, birds: { n: 12, make: () => bird('#23232a', '#2c2c36', '#15151a', '#23232a', 11) } },
    [MapType.WINTER]: { herd: { model: deer, n: 6, size: 1, run: 84 }, birds: { n: 10, make: () => bird('#23232a', '#2c2c36', '#15151a', '#23232a', 11) } },
    [MapType.DESERT]: { herd: { model: camel, n: 4, size: 1, run: 66 }, birds: { n: 5, soar: true, make: () => bird('#3a2c22', '#463528', '#201812', '#d99a86', 26) } },
    [MapType.ARCHIPELAGO]: { herd: { model: pig, n: 6, size: 1, run: 60 }, birds: { n: 14, make: () => bird('#f4f4f2', '#e4e8ec', '#4b5560', '#f4f4f2', 12) } },
    [MapType.VOLCANO]: { birds: { n: 7, soar: true, make: () => bird('#1f1a1c', '#2a2325', '#120e10', '#8a3a26', 22) } }, // nothing grazes on cinders
    [MapType.MOON]: { herd: { model: rover, n: 3, size: 1, run: 30 }, birds: { n: 3, soar: true, make: saucer } },
    [MapType.URBAN]: { birds: { n: 22, make: () => bird('#8791a1', '#9aa5b5', '#4f5868', '#5b6f80', 8) } },
};

// aMove, per animal: herd = (phase of the legs, how far they swing, head down);
// bird = (phase of the wings, how hard they beat, how far they are spread)
const alive = (legs: boolean) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: legs ? THREE.FrontSide : THREE.DoubleSide });
    m.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPart;\nattribute vec3 aMove;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (legs ? `
    transformed.x += aPart.x * sin(aMove.x) * aMove.y * max(0.0, 6.0 - position.y) * 0.32;
    transformed.y += abs(sin(aMove.x)) * aMove.y * 0.9 * (1.0 - abs(aPart.x));
    float nod = -aPart.y * aMove.z;
    transformed.xy = aPart.zw + mat2(cos(nod), sin(nod), -sin(nod), cos(nod)) * (transformed.xy - aPart.zw);` : `
    float out_ = aPart.x * length(vec2(position.z, position.x));
    transformed.z *= mix(1.0, aMove.z, step(0.01, aPart.x));
    transformed.x -= aPart.x * (1.0 - aMove.z) * abs(position.z) * 0.8;
    transformed.y += sin(aMove.x - aPart.x * 0.9) * aMove.y * out_ * aMove.z;`));
    };
    m.customProgramCacheKey = () => 'wildlife' + legs;
    return m;
};
const HERD_MAT = alive(true), BIRD_MAT = alive(false);
const MODELS: Partial<Record<MapType, { herd: THREE.BufferGeometry | null; birds: THREE.BufferGeometry }>> = {};

interface Animal { x: number; z: number; dir: number; want: number; v: number; panic: number; busy: number; walk: boolean; gait: number; dip: number; size: number }
interface Bird { x: number; y: number; z: number; vx: number; vy: number; vz: number; spot: Spot; down: number; up: boolean; beat: number; spread: number; turn: number; far: number; alt: number; way: 1 | -1; peck: number }

const turnTo = (a: number, b: number, by: number) => {
    const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + Math.max(-by, Math.min(by, d));
};

export const Wildlife = ({ mapType, terrain, units, particles, lift, shadows }: { mapType: MapType, terrain: TerrainObject[], units: Unit[], particles: Particle[], lift: (x: number, z: number) => number, shadows: boolean }) => {
    const fauna = FAUNA[mapType];
    const model = MODELS[mapType] ??= { herd: fauna.herd?.model() ?? null, birds: fauna.birds.make() };
    const group = useRef<THREE.Group>(null!), herdMesh = useRef<THREE.InstancedMesh>(null), birdMesh = useRef<THREE.InstancedMesh>(null!);
    // The engine hands over a new terrain array whenever a prop breaks; the animals stay
    const live = useRef({ terrain, units, particles });
    live.current = { terrain, units, particles };

    const world = useMemo(() => {
        const rnd = lcg(Math.round(terrain.reduce((s, t) => s + t.x * 7 + t.y * 13, 11)) >>> 0);
        const solid = (x: number, z: number, room = 5) => {
            for (const t of live.current.terrain) {
                if (t.type === 'hill' || t.type === 'rail' || t.type === 'bed' || t.type === 'tree' || t.type === 'crater' || t.state === 'broken') continue;
                const r = (t.type === 'building' ? t.size : t.type === 'river' ? (t.width ?? 60) / 2 : t.type === 'rock' ? t.size * 0.8 : 12) + room;
                if (Math.abs(t.x - x) < r && Math.abs(t.y - z) < r) return true;
            }
            return false;
        };
        const clear = (near?: Spot, spread = 40, margin = false): Spot => {
            for (let i = 0; i < 60; i++) {
                const s = near ? { x: near.x + (rnd() - 0.5) * 2 * spread, z: near.z + (rnd() - 0.5) * 2 * spread * 0.6 }
                    : { x: 110 + rnd() * (CANVAS_WIDTH - 220), z: margin ? (rnd() < 0.7 ? CANVAS_HEIGHT - 14 - rnd() * 26 : 14 + rnd() * 26) : 40 + rnd() * (CANVAS_HEIGHT - 80) };
                if (s.z > -20 && s.z < CANVAS_HEIGHT + 18 && s.x > 15 && s.x < CANVAS_WIDTH - 15 && !solid(s.x, s.z, near ? 5 : 26)) return s;
            }
            return near ?? { x: CANVAS_WIDTH * 0.3, z: CANVAS_HEIGHT - 16 };
        };
        const home = clear(undefined, 0, true);
        const herd: Animal[] = Array.from({ length: fauna.herd?.n ?? 0 }, () => {
            const s = clear(home, 42);
            return { ...s, dir: rnd() * 6.28, want: 0, v: 0, panic: 0, busy: rnd() * 5, walk: false, gait: rnd() * 6, dip: 1, size: 0.86 + rnd() * 0.28 };
        });
        const roost = clear();
        const birds: Bird[] = Array.from({ length: fauna.birds.n }, (_, i) => {
            const s = clear(roost, 34), up = !!fauna.birds.soar, a = (i / fauna.birds.n) * 6.28;
            return { x: up ? 400 + Math.cos(a) * 80 : s.x, y: up ? 100 + i * 5 : lift(s.x, s.z), z: up ? 225 + Math.sin(a) * 80 : s.z, vx: up ? 20 : 0, vy: 0, vz: 0, spot: s, down: Infinity, up, beat: rnd() * 6, spread: up ? 1 : 0.12, turn: rnd() * 6.28, far: 55 + rnd() * 60, alt: 48 + rnd() * 42, way: 1, peck: rnd() * 6 };
        });
        return { rnd, solid, clear, home, herd, roost, birds, t: 0, fled: -9, landAt: 0, scares: 0, heard: new Set<string>() };
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    const herdMoves = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(HERD_MAX * 3), 3), []);
    const birdMoves = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(FLOCK_MAX * 3), 3), []);
    const geos = useMemo(() => {
        const own = (g: THREE.BufferGeometry | null, a: THREE.InstancedBufferAttribute) => { if (!g) return null; const c = g.clone(); c.setAttribute('aMove', a); return c; };
        return { herd: own(model.herd, herdMoves), birds: own(model.birds, birdMoves)! };
    }, [model, herdMoves, birdMoves]);
    const put = useMemo(() => new THREE.Object3D(), []);

    useFrame((_, delta) => {
        const w = world, dt = Math.min(delta, 0.1), { units, particles, terrain } = live.current, rnd = w.rnd;
        w.t += dt;
        // Blasts nobody has heard yet: by id, because on a slow machine a fireball can
        // be half burnt out by the first frame that shows it
        const bangs: { x: number; z: number; r: number }[] = [];
        const burning = new Set<string>();
        for (const p of particles) if (p.isFireball) {
            burning.add(p.id);
            if (!w.heard.has(p.id)) bangs.push({ x: p.position.x, z: p.position.y, r: 90 + Math.min(120, p.size * 2.4) });
        }
        w.heard = burning;
        // The nearest thing to run from, as a direction, or null
        const fright = (x: number, z: number, boots: number): { a: number; bang: boolean } | null => {
            for (const b of bangs) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < b.r * b.r) return { a: Math.atan2(dz, dx), bang: true }; }
            let best = boots * boots, a: number | null = null;
            for (const u of units) {
                if (u.health <= 0) continue;
                const dx = x - u.position.x, dz = z - u.position.y, d = dx * dx + dz * dz;
                if (d < best) { best = d; a = Math.atan2(dz, dx); }
            }
            return a === null ? null : { a, bang: false };
        };

        w.herd.forEach((o, i) => {
            const f = fright(o.x, o.z, 36);
            if (f) {
                if (o.panic <= 0) { w.scares++; o.want = f.a + (rnd() - 0.5) * 0.7; }
                else if (f.bang) o.want = turnTo(o.want, f.a, 0.4);
                o.panic = Math.max(o.panic, f.bang ? 2.6 + rnd() * 1.4 : 0.9);
            }
            if (o.panic > 0) o.panic -= dt;
            else if ((o.busy -= dt) < 0) {
                o.walk = !o.walk;
                o.busy = o.walk ? 1.5 + rnd() * 2.5 : 2.5 + rnd() * 6;
                if (o.walk) { const to = w.clear(w.home, 46); o.want = Math.atan2(to.z - o.z, to.x - o.x); }
            }
            const run = o.panic > 0;
            o.v += ((run ? fauna.herd!.run * (0.85 + 0.3 * (o.size - 0.8)) : o.walk ? 7 : 0) - o.v) * Math.min(1, dt * (run ? 7 : 3));
            o.dir = turnTo(o.dir, o.want, dt * (run ? 9 : 2.2));
            const nx = o.x + Math.cos(o.dir) * o.v * dt, nz = o.z + Math.sin(o.dir) * o.v * dt;
            const off = nx < 12 || nx > CANVAS_WIDTH - 12 || nz < -24 || nz > CANVAS_HEIGHT + 22;
            if (off) o.want = Math.atan2(CANVAS_HEIGHT / 2 - o.z, CANVAS_WIDTH / 2 - o.x) + (rnd() - 0.5);
            else if (w.solid(nx, nz) && !w.solid(o.x, o.z)) o.want += (i % 2 ? 1 : -1) * 1.1; // around it, not through it
            else { o.x = nx; o.z = nz; }
            o.gait += dt * (run ? 15 : 7);
            o.dip += ((o.v < 1.5 ? 1 : 0) - o.dip) * Math.min(1, dt * 4);
            put.position.set(o.x, lift(o.x, o.z), o.z);
            put.rotation.set(0, -o.dir, 0);
            put.scale.setScalar(o.size * fauna.herd!.size);
            put.updateMatrix();
            herdMesh.current?.setMatrixAt(i, put.matrix);
            // Heads come up now and then to look around
            herdMoves.setXYZ(i, o.gait, Math.min(1, o.v / 30), o.dip * (Math.sin(w.t * 0.5 + i * 2.1) > 0.75 ? 0.1 : 0.9 + 0.08 * Math.sin(w.t * 5 + i)));
        });

        // Vultures wait over the newest wreck
        let over: Spot = w.roost;
        if (fauna.birds.soar) { over = { x: 400, z: 225 }; for (const t of terrain) if (t.type === 'wreck') over = { x: t.x, z: t.y }; }
        // Quiet again: down they come, one after the other, where the fewest soldiers are
        if (w.landAt && w.t > w.landAt) {
            w.landAt = 0;
            let best = -1;
            for (let k = 0; k < 12; k++) {
                const s = w.clear();
                let d = 1e9;
                for (const u of units) d = Math.min(d, Math.hypot(u.position.x - s.x, u.position.y - s.z));
                if (d > best) { best = d; w.roost = s; }
            }
            for (const o of w.birds) if (o.up) { o.spot = w.clear(w.roost, 34); o.down = w.t + rnd() * 4; }
        }
        w.birds.forEach((b, i) => {
            if (!fauna.birds.soar && (!b.up || w.t > b.down)) {
                const f = fright(b.x, b.z, 32) ?? (w.t - w.fled < 0.7 && !b.up && rnd() < dt * 7 ? { a: rnd() * 6.28, bang: true } : null); // one goes, all go
                if (f) {
                    if (w.t - w.fled > 3) { w.fled = w.t; w.scares++; w.roost = { x: b.x, z: b.z }; }
                    w.landAt = w.t + 9 + rnd() * 5;
                    b.up = true; b.down = Infinity;
                    b.vx = Math.cos(f.a) * 34; b.vz = Math.sin(f.a) * 34; b.vy = 26 + rnd() * 12;
                    b.way = Math.sin(f.a) > 0 ? 1 : -1;
                }
            }
            let roll = 0, hard = 0, nose = 0;
            if (b.up) {
                const land = w.t > b.down;
                let tx: number, ty: number, tz: number;
                if (land) {
                    tx = b.spot.x - b.x; ty = lift(b.spot.x, b.spot.z) - b.y; tz = b.spot.z - b.z;
                    const d = Math.hypot(tx, tz);
                    ty = d > 40 ? Math.max(ty, 14 - b.y + d * 0.35) : ty;
                    if (d < 3 && b.y - lift(b.spot.x, b.spot.z) < 3) { b.up = false; b.y = lift(b.x, b.z); b.vx = b.vy = b.vz = 0; }
                    const n = Math.max(1, Math.hypot(tx, ty, tz)), v = Math.min(46, 8 + n);
                    tx *= v / n; ty *= v / n; tz *= v / n;
                } else {
                    // Round and round
                    const dx = b.x - over.x, dz = b.z - over.z, d = Math.max(1, Math.hypot(dx, dz)), far = b.far * (fauna.birds.soar ? 0.8 : 1);
                    const inward = (d - far) / far, v = fauna.birds.soar ? 26 : 48;
                    tx = (-dz / d * b.way - dx / d * inward) * v; tz = (dx / d * b.way - dz / d * inward) * v;
                    ty = ((fauna.birds.soar ? 92 + (b.alt - 48) * 0.7 : b.alt) + Math.sin(w.t * 0.7 + i) * 6 - b.y) * 0.8;
                }
                const k = Math.min(1, dt * (land ? 4 : 1.6));
                b.vx += (tx - b.vx) * k; b.vy += (ty - b.vy) * k; b.vz += (tz - b.vz) * k;
                b.x += b.vx * dt; b.y = Math.max(lift(b.x, b.z), b.y + b.vy * dt); b.z += b.vz * dt;
                const heading = Math.atan2(b.vz, b.vx), was = b.turn;
                b.turn = turnTo(b.turn, heading, dt * 6);
                roll = Math.max(-0.7, Math.min(0.7, (b.turn - was) / Math.max(dt, 0.001) * 0.5));
                nose = Math.max(-0.5, Math.min(0.7, b.vy * 0.018));
                // Climbing is work, going round is mostly gliding
                hard = fauna.birds.soar ? (Math.sin(w.t * 0.4 + i * 1.9) > 0.86 ? 0.5 : 0.05) : Math.max(0.12, Math.min(0.8, 0.3 + b.vy * 0.03 + (Math.sin(w.t * 0.9 + i * 2.3) > 0 ? 0.25 : -0.2)));
            } else {
                // Pecking, and a hop to the side
                nose = Math.sin(w.t * 2 + b.peck * 9) > 0.3 ? -0.55 * Math.abs(Math.sin(w.t * 9 + b.peck)) : 0;
                if (rnd() < dt * 0.25) { b.turn += (rnd() - 0.5) * 2; b.x += Math.cos(b.turn) * 2; b.z += Math.sin(b.turn) * 2; b.y = lift(b.x, b.z); }
            }
            b.spread += ((b.up ? 1 : 0.12) - b.spread) * Math.min(1, dt * 8);
            b.beat += dt * (fauna.birds.soar ? 7 : 17) * (0.9 + 0.02 * i);
            put.position.set(b.x, b.y, b.z);
            put.rotation.set(roll, -b.turn, nose, 'YZX');
            put.scale.setScalar(1);
            put.updateMatrix();
            birdMesh.current.setMatrixAt(i, put.matrix);
            birdMoves.setXYZ(i, b.beat, hard, b.spread);
        });

        if (herdMesh.current) { herdMesh.current.instanceMatrix.needsUpdate = true; herdMoves.needsUpdate = true; }
        birdMesh.current.instanceMatrix.needsUpdate = true; birdMoves.needsUpdate = true;
        group.current.userData.now = w; // for the e2e test
    });

    return (
        <group ref={group} name="wildlife">
            {geos.herd && <instancedMesh ref={herdMesh} args={[geos.herd, HERD_MAT, fauna.herd!.n]} frustumCulled={false} customDepthMaterial={DEPTH.instanced} castShadow={shadows} />}
            <instancedMesh ref={birdMesh} args={[geos.birds, BIRD_MAT, fauna.birds.n]} frustumCulled={false} />
        </group>
    );
};
