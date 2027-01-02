// @lat: [[lat.md/unit-models#Unit models#Machines]]
import { mergeBufferGeometries } from 'three-stdlib';
import * as THREE from 'three';
import type { V3 } from './kit';
import { ROCKETS, rocketRise } from '../constants';

// The machines, built out of plates and tubes. What soldier.ts is for a man.
//
// A machine is one skinned mesh over a handful of stiff joints: a turret, a barrel, a
// hatch, every wheel, every straight and every bend of its tracks. So all of them move,
// and it is still one draw call and one shader with the men (paint.ts reads the alpha of
// the vertex colours as how much of the team's coat a part takes).
//
// Measures are pixels of the field: +X ahead, +Y up, +Z to its right. Every piece is
// placed where it is on a machine at rest, whatever joint it hangs on.

export type Side = 'W' | 'E';

export const HUE = {
    coat: '#8f8f8f', pale: '#b4b4b0', shade: '#6e6e6c', steel: '#3a3e44', dark: '#1b1c1f', bright: '#a9adb2', rubber: '#1d1c1b', track: '#4b4740', pad: '#2c2a27',
    canvas: '#75694a', olive: '#4c5433', wood: '#7a522c', glass: '#24384a', lamp: '#fff2c4', red: '#c02a20', skin: '#d8a67c', web: '#5a5238', gold: '#d8b03c', white: '#e8e8e4',
} as const;
const PI = Math.PI;
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Joint { on?: string; at: V3 }
/** One run of a track: a straight that slides along `way`, or a bend that turns by `turn`, for every link that passes */
interface Run { joint: string; way?: [number, number]; turn?: number }
interface Track { side: 1 | -1; pitch: number; runs: Run[] }

/** Puts a machine together: joints first, then pieces on them */
export class Yard {
    parts: THREE.BufferGeometry[] = [];
    names: string[] = [];
    joints: Record<string, Joint> = {};
    wheels: { joint: string; r: number; side: number }[] = [];
    tracks: Track[] = [];
    /** Where rounds leave it. `air`: what goes up at a plane leaves it elsewhere */
    tips: { joint: string; at: V3; air: boolean }[] = [];
    constructor() { this.joint('Frame', [0, 0, 0]); }
    joint(name: string, at: V3, on?: string) { this.names.push(name); this.joints[name] = { on: on ?? (name === 'Frame' ? undefined : 'Frame'), at }; return this; }
    put(joint: string, g: THREE.BufferGeometry, hue: string, coat: number, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) {
        const slot = this.names.indexOf(joint);
        if (slot < 0) throw new Error('no such joint: ' + joint);
        const flat = g.index ? g.toNonIndexed() : g;
        for (const k of Object.keys(flat.attributes)) if (k !== 'position' && k !== 'normal') flat.deleteAttribute(k);
        flat.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)));
        const n = flat.getAttribute('position').count, c = new THREE.Color(hue), col = new Float32Array(n * 4), I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b, coat], i * 4); I[i * 4] = slot; W[i * 4] = 1; }
        flat.setAttribute('color', new THREE.BufferAttribute(col, 4));
        flat.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
        flat.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
        this.parts.push(flat);
        return this;
    }
    box(joint: string, size: V3, hue: string, coat: number, at: V3, rot?: V3) { return this.put(joint, new THREE.BoxGeometry(...size), hue, coat, at, rot); }
    ball(joint: string, size: V3, hue: string, coat: number, at: V3, rot?: V3) { return this.put(joint, new THREE.SphereGeometry(1, 12, 8), hue, coat, at, rot, size); }
    /** A tube between two points, `r0` at the first and `r1` at the second */
    tube(joint: string, a: V3, b: V3, r0: number, r1: number, hue: string, coat: number, seg = 10) {
        const A = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(A), turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
        return this.put(joint, new THREE.CylinderGeometry(r1, r0, way.length(), seg), hue, coat, A.addScaledVector(way, 0.5).toArray() as V3, [turn.x, turn.y, turn.z]);
    }
    /** Plates from one convex outline to another with as many corners: hulls, turrets, wedges */
    loft(joint: string, a: V3[], b: V3[], hue: string, coat: number) {
        const mid = [...a, ...b].reduce((s, p) => s.add(new THREE.Vector3(...p)), new THREE.Vector3()).divideScalar(a.length * 2), pos: number[] = [];
        const tri = (...p: V3[]) => {
            const [u, v, w] = p.map(q => new THREE.Vector3(...q)), n = v.clone().sub(u).cross(w.clone().sub(u));
            const out = n.dot(u.clone().add(v).add(w).divideScalar(3).sub(mid)) >= 0 ? [u, v, w] : [u, w, v];
            if (n.lengthSq() > 1e-9) for (const q of out) pos.push(q.x, q.y, q.z);
        };
        a.forEach((p, i) => { const j = (i + 1) % a.length; tri(p, a[j], b[j]); tri(p, b[j], b[i]); });
        for (let i = 1; i < a.length - 1; i++) { tri(a[0], a[i], a[i + 1]); tri(b[0], b[i], b[i + 1]); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        return this.put(joint, g, hue, coat);
    }
    /** An outline seen from above at the height `y0`, and what it has become at `y1` */
    slab(joint: string, y0: number, low: [number, number][], y1: number, top: [number, number][], hue: string, coat: number) { return this.loft(joint, low.map(([x, z]) => [x, y0, z]), top.map(([x, z]) => [x, y1, z]), hue, coat); }
    /** An outline seen from the side, from `z0` to `z1` */
    side(joint: string, outline: [number, number][], z0: number, z1: number, hue: string, coat: number) { return this.loft(joint, outline.map(([x, y]) => [x, y, z0]), outline.map(([x, y]) => [x, y, z1]), hue, coat); }
    /** A joint of its own that turns with the way it goes. Bolts, or nobody would see it turn */
    wheel(name: string, at: V3, r: number, wide: number, look: 'tyre' | 'road' | 'cog', on = 'Frame', twin = true) {
        const steers = on !== 'Frame';
        this.joint(name, [at[0], at[1], steers ? at[2] : 0], on);
        this.wheels.push({ joint: name, r, side: steers || !twin ? Math.sign(at[2]) : 0 });
        for (const s of twin ? [1, -1] : [Math.sign(at[2]) || 1]) {
            const z = twin ? s * Math.abs(at[2]) : at[2], disc = (R: number, w: number, hue: string, coat: number, out = 0, seg = 14) => this.put(name, new THREE.CylinderGeometry(R, R, w, seg).rotateX(PI / 2), hue, coat, [at[0], at[1], z + s * out]);
            if (look === 'tyre') { disc(r, wide, HUE.rubber, 0, 0, 16); disc(r * 0.58, wide * 0.5, HUE.coat, 0.8, wide * 0.28); disc(r * 0.22, wide * 0.3, HUE.steel, 0, wide * 0.5, 8); }
            else { disc(r, wide, look === 'cog' ? HUE.steel : HUE.rubber, 0); disc(r * 0.78, wide * 0.5, HUE.coat, 0.75, wide * 0.3); disc(r * 0.3, wide * 0.4, HUE.steel, 0, wide * 0.48, 8); }
            for (let i = 0; i < (look === 'cog' ? 9 : 5); i++) {
                const a = i / (look === 'cog' ? 9 : 5) * PI * 2, d = look === 'cog' ? r * 1.02 : r * 0.42;
                this.box(name, look === 'cog' ? [r * 0.3, r * 0.3, wide * 0.5] : [r * 0.16, r * 0.16, wide * 0.3], look === 'cog' ? HUE.bright : HUE.dark, 0, [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d, z + (look === 'cog' ? 0 : s * wide * 0.5)], [0, 0, a]);
            }
        }
        return this;
    }
    /** A track round these circles, given clockwise as seen from its right, starting with the hindmost upper one */
    track(z: number, wide: number, round: { x: number; y: number; r: number }[], tag = '', pitch = 2.2, thick = 0.9) { // `tag`: for a second one on the same side
        const side = Math.sign(z) as 1 | -1, S = (side > 0 ? 'R' : 'L') + tag, runs: Run[] = [], N = round.length;
        // Where the straights touch the circles: all of them are left on the outside
        const line = round.map((c, i) => {
            const d = round[(i + 1) % N], dx = d.x - c.x, dy = d.y - c.y, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.acos((c.r - d.r) / l);
            return { n: a, from: [c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r], to: [d.x + Math.cos(a) * d.r, d.y + Math.sin(a) * d.r] };
        });
        const link = (joint: string, x: number, y: number, a: number, len: number) => {
            this.box(joint, [len * 0.84, thick, wide], HUE.track, 0, [x, y, z], [0, 0, a]).box(joint, [len * 0.4, thick * 0.55, wide * 0.92], HUE.pad, 0, [x - Math.sin(a) * thick * 0.6, y + Math.cos(a) * thick * 0.6, z], [0, 0, a]);
        };
        round.forEach((c, i) => {
            // Round the circle, from where the last straight ends to where the next begins
            const a0 = line[(i + N - 1) % N].n, a1 = line[i].n;
            let sweep = (a0 - a1) % (PI * 2); if (sweep < 0) sweep += PI * 2;
            const bends = Math.max(1, Math.round(sweep * c.r / pitch)), bend = `Bend${S}${i}`;
            this.joint(bend, [c.x, c.y, z]);
            for (let k = 0; k < bends; k++) { const a = a0 - (k + 0.5) * sweep / bends; link(bend, c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r, a - PI / 2, sweep * c.r / bends); }
            runs.push({ joint: bend, turn: -sweep / bends });
            const { from, to, n } = line[i], len = Math.hypot(to[0] - from[0], to[1] - from[1]), count = Math.max(1, Math.round(len / pitch)), way: [number, number] = [(to[0] - from[0]) / count, (to[1] - from[1]) / count], run = `Run${S}${i}`;
            this.joint(run, [0, 0, 0]);
            for (let k = 0; k < count; k++) link(run, from[0] + way[0] * (k + 0.5), from[1] + way[1] * (k + 0.5), n - PI / 2, len / count);
            runs.push({ joint: run, way });
        });
        if (side > 0 && !this.joints.Shed) {
            // Thrown: it ran off its wheels and lies in the grass, crooked
            const last = round[N - 1], from = last.x + 5;
            this.joint('Shed', [0, 0, 0]);
            for (let k = 0; k < 13; k++) { const bend = Math.max(0, k - 6) * 0.5; link('Shed', from - k * pitch, 0.6, -PI, pitch); this.parts.slice(-2).forEach(g => g.translate(0, 0, 3.4 + bend * bend * 0.5)); }
        }
        this.tracks.push({ side, pitch, runs });
        return this;
    }
    tip(joint: string, at: V3, air = false) { this.tips.push({ joint, at, air }); return this; }
    /** A whole man, small: `hip` is where he sits or what he stands on his legs from, `hands` where they hold on (left, right) */
    man(joint: string, hip: V3, { look = 'helmet', legs = 'sit', hands, lean = 0 }: { look?: 'helmet' | 'steel' | 'cap'; legs?: 'sit' | 'stand' | 'none'; hands?: [V3, V3]; lean?: number } = {}) {
        const [x, y, z] = hip, c = Math.cos(lean), s = Math.sin(lean), up = (h: number, f = 0, w = 0): V3 => [x + h * s + f * c, y + h * c - f * s, z + w];
        this.box(joint, [2.3, 5.4, 3.9], HUE.coat, 1, up(2.9), [0, 0, -lean]).box(joint, [2.6, 1, 4], HUE.web, 0, up(0.7), [0, 0, -lean]).ball(joint, [1.1, 1.3, 1], HUE.skin, 0, up(7.1, 0.2));
        if (look === 'cap') this.put(joint, new THREE.CylinderGeometry(1.2, 1.25, 0.9, 10), HUE.coat, 1, up(8.2)).box(joint, [1.2, 0.18, 1.7], HUE.coat, 0.8, up(7.9, 1.4));
        else this.put(joint, new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI * 0.55), look === 'helmet' ? HUE.dark : HUE.shade, look === 'helmet' ? 0.2 : 1, up(7.4), [0, 0, -lean - 0.05], [1.5, 1.35, 1.4]);
        for (const [i, w] of [[0, -1], [1, 1]]) {
            const hand = hands?.[i] ?? up(1.2, 2.6, w * 1.2), top = up(5, 0, w * 2.3), mid: V3 = [(top[0] + hand[0]) / 2 - 0.3, (top[1] + hand[1]) / 2 - 1.1, (top[2] + hand[2]) / 2 + w * 0.8];
            this.tube(joint, top, mid, 0.85, 0.7, HUE.coat, 1, 6).tube(joint, mid, hand, 0.7, 0.55, HUE.coat, 1, 6).ball(joint, [0.6, 0.6, 0.6], HUE.skin, 0, hand);
            const knee: V3 = legs === 'sit' ? [x + 4, y + 0.5, z + w * 1.3] : [x + 0.8, y - 3.8, z + w * 1.2], foot: V3 = legs === 'sit' ? [x + 4.6, y - 3.4, z + w * 1.3] : [x, y - 7.8, z + w * 1.3];
            if (legs !== 'none') this.tube(joint, [x, y + 0.4, z + w], knee, 1.1, 0.9, HUE.coat, 0.9, 6).tube(joint, knee, foot, 0.9, 0.7, HUE.coat, 0.9, 6).box(joint, [2.2, 0.9, 1.2], HUE.dark, 0, [foot[0] + 0.5, foot[1], foot[2]]);
        }
        return this;
    }
    /** Somebody looking out of a hatch: shoulders, head, helmet. `at` is his collar */
    crew(joint: string, at: V3, look: 'helmet' | 'cap' | 'soft' = 'helmet', k = 1) {
        const [x, y, z] = at, p = (dx: number, dy: number, dz: number): V3 => [x + dx * k, y + dy * k, z + dz * k];
        this.box(joint, [2.3 * k, 4 * k, 4.3 * k], HUE.coat, 1, p(0, -2, 0)).box(joint, [1.5 * k, 2.6 * k, 1.3 * k], HUE.coat, 1, p(0.5, -2, 2.5)).box(joint, [1.5 * k, 2.6 * k, 1.3 * k], HUE.coat, 1, p(0.5, -2, -2.5));
        this.ball(joint, [1.15 * k, 1.35 * k, 1.05 * k], HUE.skin, 0, p(0.15, 1.2, 0));
        if (look === 'helmet') this.put(joint, new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI * 0.55), HUE.dark, 0.2, p(0, 1.45, 0), [0, 0, -0.08], [1.45 * k, 1.35 * k, 1.4 * k]).box(joint, [0.5 * k, 0.9 * k, 3 * k], HUE.dark, 0, p(0, 1.2, 0)).box(joint, [0.3 * k, 0.5 * k, 2 * k], HUE.glass, 0, p(1.2, 1.75, 0));
        else if (look === 'cap') this.put(joint, new THREE.CylinderGeometry(1.2, 1.25, 0.9, 10), HUE.coat, 1, p(0, 2.3, 0), [0, 0, 0], [k, k, k]).box(joint, [1.3 * k, 0.18 * k, 1.7 * k], HUE.coat, 0.8, p(1.4, 1.95, 0));
        return this;
    }
}

export interface Plan { geometry: THREE.BufferGeometry; names: string[]; joints: Record<string, Joint>; wheels: Yard['wheels']; tracks: Track[]; tips: Yard['tips']; pose: Pose; wreck: Wreck; springs: number }
/** What it is doing right now, as far as one can see it */
export interface Duty {
    dt: number; now: number;    // seconds of the picture, sim ms
    go: number; turn: number;   // px ahead and radians to the left since the last picture
    speed: number;              // px a second, less than 0 backwards
    slip: number;               // and sideways, to its right
    yaw: number;                // its gun against its hull
    shot: number;               // sim ms since it fired
    shots: number;              // and how often, for a gun with two barrels
    pod: { yaw: number; shot: number; far: number; high: number } | null; // the launcher of a Mammoth: against its hull, ms since it fired, and at what
    hit: number;                // and since it was hit
    alert: boolean;             // there is something to shoot at
    far: number;                // how far away that is
    high: number;               // and how high up
    luck: number;
    load: number;               // who rides in it
    lame: boolean;              // a track or a wheel is off
    built: number;              // 0 to 1: a bunker is poured
    charge: number;             // 0 to 1: how far the gun has reloaded
    salvo: number | null;       // rockets it still has to send off, while it does
    age: number;                // sim ms since it came
}
/** The paint shader takes a coat of 2 for a lamp: it glows in its own colour */
export const GLOW = 2;
export interface Sway { podYaw: number; fan: number; door: number; tilt: number; load: number; gate: number; set: number; steer: number; spun: number; left: number; right: number; pitch: number; dPitch: number; roll: number; dRoll: number; speed: number; shot: number; open: number; x: number; y: number }
export const atRest = (): Sway => ({ podYaw: 0, fan: 0, door: 0, tilt: 0, load: 0, gate: -1e9, set: 0, steer: 0, spun: 0, left: 0, right: 0, pitch: 0, dPitch: 0, roll: 0, dRoll: 0, speed: 0, shot: 1e9, open: 1, x: 0, y: 0 });
type Bones = Record<string, THREE.Bone>;
type Pose = (b: Bones, d: Duty, s: Sway) => void;
/** How it lies there once it has burnt out. `k` from 0 to 1, no two alike */
type Wreck = (b: Bones, k: number) => void;

/** How far a barrel is back: out of the way at once, home at leisure */
export const kick = (ms: number, home = 260) => ms < 0 ? 0 : ms < 50 ? ms / 50 : Math.exp(-(ms - 50) / home);
const near = (from: number, to: number, k: number) => from + (to - from) * Math.min(1, k);

export interface Machine { root: THREE.Group; mesh: THREE.SkinnedMesh; bones: Bones; tips: THREE.Object3D[]; air: THREE.Object3D[]; plan: Plan }
/** One of them, with joints of its own. The geometry is the plan's */
export const assemble = (plan: Plan, paint: THREE.Material, depth: THREE.Material): Machine => {
    const root = new THREE.Group(), bones: Bones = {}, list: THREE.Bone[] = [], inverse: THREE.Matrix4[] = [];
    for (const n of plan.names) {
        const { on, at } = plan.joints[n], up = on ? plan.joints[on].at : [0, 0, 0], b = bones[n] = new THREE.Bone();
        b.name = n;
        b.position.set(at[0] - up[0], at[1] - up[1], at[2] - up[2]);
        (on ? bones[on] : root).add(b);
        list.push(b);
        inverse.push(new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
    }
    const [tips, air] = [false, true].map(up => plan.tips.filter(t => t.air === up).map(({ joint, at }) => { const o = new THREE.Group(), j = plan.joints[joint].at; o.name = 'Tip'; o.position.set(at[0] - j[0], at[1] - j[1], at[2] - j[2]); bones[joint].add(o); return o; }));
    const mesh = new THREE.SkinnedMesh(plan.geometry, paint);
    mesh.name = 'Machine';
    mesh.castShadow = true;
    mesh.customDepthMaterial = depth;
    mesh.boundingSphere = plan.geometry.boundingSphere!.clone();
    root.add(mesh);
    mesh.bind(new THREE.Skeleton(list, inverse), new THREE.Matrix4());
    return { root, mesh, bones, tips, air, plan };
};

/** Wheels, tracks and springs, the same for everything that drives. Then whatever is its own */
export const run = ({ plan, bones, root }: Machine, d: Duty, s: Sway) => {
    const half = 10;
    if (bones.SteerL) {
        // The front wheels show where it wants to go before it gets there
        s.steer = near(s.steer, THREE.MathUtils.clamp(d.turn / Math.max(d.dt, 0.008) * 0.3 * Math.sign(d.speed || 1), -0.55, 0.55), d.dt * 9);
        bones.SteerL.rotation.y = bones.SteerR.rotation.y = s.steer;
    }
    // With a track off it sits on its wheels on that side, and what was the track lies behind it
    root.rotation.x = d.lame && plan.tracks.length ? 0.075 : 0; // to its right
    root.position.y = d.lame && plan.tracks.length ? -0.5 : 0;
    s.spun += d.go; s.left += d.go - d.turn * half; s.right += d.go + d.turn * half;
    for (const w of plan.wheels) bones[w.joint].rotation.z = -(w.side ? (w.side > 0 ? s.right : s.left) : s.spun) / w.r;
    for (const t of plan.tracks) {
        const on = (t.side > 0 ? s.right : s.left) / t.pitch, f = on - Math.floor(on);
        const off = d.lame && t.side > 0;
        for (const r of t.runs) { const b = bones[r.joint]; b.scale.setScalar(off ? 1e-3 : 1); if (r.way) b.position.set(r.way[0] * f, r.way[1] * f, 0); else b.rotation.z = r.turn! * f; }
    }
    // The hull on its springs: the nose up when it sets off, down when it stops, and away from its own gun
    if (bones.Shed) bones.Shed.scale.setScalar(d.lame ? 1 : 1e-3);
    const body = bones.Body;
    if (body && plan.springs) {
        const dt = Math.min(0.05, d.dt), pull = dt > 0 ? THREE.MathUtils.clamp((d.speed - s.speed) / dt, -160, 160) : 0;
        if (dt > 0) s.speed = d.speed;
        if (d.shot < s.shot) { s.dPitch += Math.cos(d.yaw) * plan.springs; s.dRoll += Math.sin(d.yaw) * plan.springs; }
        s.shot = d.shot;
        for (let k = 0; k < 2; k++) {
            const h = dt / 2;
            s.dPitch += (-90 * s.pitch - 9 * s.dPitch + pull * 0.03) * h; s.pitch += s.dPitch * h;
            s.dRoll += (-90 * s.roll - 9 * s.dRoll + d.turn / Math.max(dt, 0.008) * d.speed * 0.01) * h; s.roll += s.dRoll * h;
        }
        const rough = Math.min(1, Math.abs(d.speed) / 40) * 0.008;
        body.position.y = plan.joints.Body.at[1] + 0.07 * Math.sin(d.now * 0.071 + d.luck * 30); // the engine
        body.rotation.z = THREE.MathUtils.clamp(s.pitch, -0.16, 0.16) + rough * Math.sin(s.spun * 0.31 + d.luck * 9);
        body.rotation.x = THREE.MathUtils.clamp(s.roll, -0.16, 0.16) + rough * Math.sin(s.spun * 0.23 + d.luck * 5);
    }
    plan.pose(bones, d, s);
};

/** Head out while nothing happens; when it does, he is gone and the lid is shut */
const hatch = (b: Bones, d: Duty, s: Sway, down = 6) => {
    s.open = near(s.open, d.alert || d.hit < 3500 ? 0 : 1, d.dt * 4);
    const up = smooth(0.35, 1, s.open);
    b.Crew.position.y = b.Crew.userData.y ??= b.Crew.position.y;
    b.Crew.position.y -= down * (1 - up);
    b.Crew.rotation.y = 0.7 * Math.sin(d.now * 0.0007 + d.luck * 9) * up;
    b.Crew.scale.setScalar(up > 0.02 ? 1 : 1e-3); // one mesh: a joint cannot be hidden, only shrunk
    b.Lid.rotation.z = 1.9 * smooth(0, 0.6, s.open);
};
/** An aerial is a whip */
const whip = (b: THREE.Bone, d: Duty, s: Sway, n = 0) => { b.rotation.z = -s.dPitch * 0.12 + THREE.MathUtils.clamp(d.speed * 0.004, -0.22, 0.22) + 0.03 * Math.sin(d.now * 0.011 + n); b.rotation.x = s.dRoll * 0.12 + 0.03 * Math.sin(d.now * 0.009 + n * 2 + 1); };

// ── The tank ────────────────────────────────────────────────────────────────
//
// The West's is all angles: a wedge of a turret, skirts over its wheels, a basket of
// kit behind. The East's is low and round: a dome hung with explosive bricks, big
// bare wheels, two drums of fuel on its back.

const HULL_Y = 9.6;
const tank = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat;
    y.joint('Body', [0, 6, 0]).joint('Turret', [-1.5, HULL_Y, 0], 'Body').joint('Gun', [6, 13.1, 0], 'Turret').joint('Barrel', [8, 13.1, 0], 'Gun');
    const road = W ? [-12.6, -8.4, -4.2, 0, 4.2, 8.4, 12.6] : [-12, -7.2, -2.4, 2.4, 7.2, 12], r = W ? 2.1 : 2.45, low = r + 1.35;
    road.forEach((x, i) => y.wheel('Road' + i, [x, low, 10.4], r, 3.6, 'road'));
    y.wheel('Idler', [16.6, 6.1, 10.4], 2, 3.4, 'road').wheel('Cog', [-16.8, 6.3, 10.4], 2.1, 3.2, 'cog');
    for (const s of [1, -1]) y.track(s * 10.4, 4.9, [{ x: -16.8, y: 6.3, r: 2.6 }, { x: 16.6, y: 6.1, r: 2.5 }, { x: road[road.length - 1], y: low, r: r + 0.5 }, { x: road[0], y: low, r: r + 0.5 }]);
    // Hull: the tub between the tracks, the deck over them, the glacis
    y.side('Body', [[-18.4, 8.6], [-17, 3], [13.4, 2.8], [19.6, 6.8], [18, 8.6]], -7.7, 7.7, C, 1);
    y.side('Body', W ? [[-19, HULL_Y + 0.5], [-19, 9.2], [16.5, 9.2], [18.6, 8.2], [10, HULL_Y + 0.7]] : [[-18.4, HULL_Y + 0.2], [-18.4, 9.1], [15, 9.1], [19.4, 7.4], [12, HULL_Y + 0.4]], -13, 13, C, 1);
    // Engine deck: grilles, and what comes out of them
    for (const x of [-16.6, -15, -13.4, -11.8]) y.box('Body', [0.9, 0.5, 12], HUE.dark, 0.1, [x, HULL_Y + 0.75, 0]);
    y.box('Body', [0.7, 2.6, 13], HUE.dark, 0, [-18.7, 7.2, 0]);
    for (const s of [1, -1]) {
        y.box('Body', [0.5, 1.1, 1.8], HUE.lamp, 0, [W ? 16.8 : 17.2, W ? 9.2 : 8.9, s * 7.2], [0, 0, 0.35]).box('Body', [0.7, 0.8, 2.4], HUE.steel, 0, [W ? 16.3 : 16.7, W ? 9.7 : 9.4, s * 7.2])
            .box('Body', [0.4, 0.8, 1.6], HUE.red, 0, [-19.2, 9, s * 11]).box('Body', [1.6, 1, 0.8], HUE.steel, 0, [18.6, 5.6, s * 4]).box('Body', [0.5, 3.4, 4.9], HUE.rubber, 0, [-19.6, 7, s * 10.4]);
        if (W) for (let i = 0; i < 6; i++) y.box('Body', [5.1, i % 5 ? 4.6 : 3.8, 0.55], C, i % 2 ? 1 : 0.92, [-13.4 + i * 5.35, i % 5 ? 7.1 : 7.5, s * 13.3]);
        else { y.box('Body', [30, 1.5, 0.4], HUE.rubber, 0, [-1, 8.6, s * 13.2]); for (const x of [-9, -3.4, 2.2]) y.box('Body', [5, 1.7, 3.4], C, 0.9, [x, HULL_Y + 1, s * 11.2]); }
    }
    y.put('Body', new THREE.CylinderGeometry(1.9, 1.9, 0.5, 12), HUE.shade, 1, [11, HULL_Y + 0.5, W ? 0 : 0], [0, 0, W ? -0.1 : -0.1]).box('Body', [0.5, 0.7, 2.6], HUE.glass, 0, [13, HULL_Y + 0.4, 0]);
    if (W) y.box('Body', [3.6, 0.5, 0.5], HUE.steel, 0, [14.6, 9.6, 4]).box('Body', [6.5, 0.35, 0.35], HUE.wood, 0, [-6, HULL_Y + 1, 12]);
    else {
        // The board that keeps the mud off, drums, and the log for when that was not enough
        y.box('Body', [0.4, 1.6, 9], C, 1, [14.4, 9.9, 4.2], [0, 0.35, 0]).box('Body', [0.4, 1.6, 9], C, 1, [14.4, 9.9, -4.2], [0, -0.35, 0]);
        for (const s of [1, -1]) y.tube('Body', [-20.6, 9.8, s * 0.7], [-20.6, 9.8, s * 9], 2.1, 2.1, C, 0.9, 12).tube('Body', [-20.6, 9.8, s * 2.5], [-20.6, 9.8, s * 2.9], 2.25, 2.25, HUE.steel, 0, 12).tube('Body', [-20.6, 9.8, s * 6.8], [-20.6, 9.8, s * 7.2], 2.25, 2.25, HUE.steel, 0, 12);
        y.tube('Body', [-19.6, 6.4, -9], [-19.6, 6.4, 9], 0.9, 0.9, HUE.wood, 0, 8);
    }

    const T = 'Turret', deck = HULL_Y + 0.6;
    y.put(T, new THREE.CylinderGeometry(7.4, 7.6, 1, 20), HUE.dark, 0.2, [-1.5, deck, 0]);
    let roof: number;
    if (W) {
        roof = 15.9;
        const out: [number, number][] = [[8.8, 3.2], [3.6, 8.9], [-9.4, 9.1], [-11.4, 7.6], [-11.4, -7.6], [-9.4, -9.1], [3.6, -8.9], [8.8, -3.2]], top: [number, number][] = [[5.4, 2.8], [1.8, 6.9], [-9, 7.3], [-10.9, 6.4], [-10.9, -6.4], [-9, -7.3], [1.8, -6.9], [5.4, -2.8]];
        y.slab(T, deck + 0.4, out.map(([x, z]) => [x * 0.93, z * 0.9]), 12.4, out, C, 1).slab(T, 12.4, out, roof, top, C, 1);
        // The basket: rolled canvas, boxes, a rail round them
        y.box(T, [3.4, 0.3, 14], HUE.steel, 0, [-13, 12.4, 0]).tube(T, [-14.6, 14.8, -7.2], [-14.6, 14.8, 7.2], 0.22, 0.22, HUE.steel, 0, 5).tube(T, [-11, 14.8, -7.2], [-14.6, 14.8, -7.2], 0.22, 0.22, HUE.steel, 0, 5).tube(T, [-11, 14.8, 7.2], [-14.6, 14.8, 7.2], 0.22, 0.22, HUE.steel, 0, 5);
        for (const z of [-7.2, -2.4, 2.4, 7.2]) y.tube(T, [-14.6, 12.4, z], [-14.6, 14.8, z], 0.2, 0.2, HUE.steel, 0, 5);
        y.tube(T, [-12.8, 13.7, -6.6], [-12.8, 13.7, 0.4], 1.2, 1.2, HUE.canvas, 0.1, 9).box(T, [2.4, 2, 2.8], HUE.olive, 0.1, [-12.8, 13.6, 2.6]).box(T, [2.2, 1.6, 2.2], HUE.web, 0.1, [-12.8, 13.4, 5.5]);
        y.box(T, [2.4, 1.3, 2.2], HUE.shade, 1, [1.6, roof + 0.6, -3.6]).box(T, [0.3, 0.9, 1.6], HUE.glass, 0, [2.9, roof + 0.7, -3.6]);
        for (const s of [1, -1]) for (let i = 0; i < 4; i++) y.tube(T, [1 - i * 1.25, 14, s * 8.2], [2 - i * 1.25, 15, s * 9.6], 0.5, 0.5, HUE.steel, 0, 7);
        y.box('Gun', [3.2, 3.1, 6], C, 1, [8.2, 13.1, 0]).box('Gun', [1.4, 2.4, 3.6], HUE.steel, 0.2, [10, 13.1, 0]);
    } else {
        roof = 15.1;
        y.put(T, new THREE.SphereGeometry(1, 18, 8, 0, PI * 2, 0, PI * 0.5), C, 1, [-1.5, deck + 0.4, 0], [0, 0, 0], [9.8, roof - deck - 0.4, 8.8]).put(T, new THREE.CylinderGeometry(4.4, 5.6, 0.6, 14), C, 1, [-2.6, roof - 0.35, 0]);
        // Bricks in a wedge across its face, and along its cheeks
        for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const a = 0.36 + i * 0.3; for (const [h, k] of [[deck + 1.3, 1.03], [deck + 3.1, 0.93]]) y.box(T, [1, 1.6, 2.5], HUE.pale, 1, [-1.5 + Math.cos(a) * 9.8 * k, h, s * Math.sin(a) * 8.9 * k], [0, -s * a, 0.28]); }
        y.tube(T, [-9.6, 13.4, -6], [-9.6, 13.4, 6], 1, 1, C, 0.9, 10).box(T, [2.6, 2.4, 5], C, 1, [-9.8, 12, -4.6]).box(T, [2.6, 2.2, 3.4], HUE.canvas, 0.1, [-9.8, 11.9, 4.2]);
        y.tube('Gun', [6, 14.6, -3], [8.6, 14.6, -3], 1.2, 1.35, HUE.steel, 0.2, 12).tube('Gun', [8.55, 14.6, -3], [8.7, 14.6, -3], 1.1, 1.1, '#8a1f1a', 0, 12);
        for (let i = 0; i < 4; i++) for (const s of [1, -1]) y.tube(T, [4 - i * 1.3, 13.4, s * (6.6 + i * 0.5)], [5.6 - i * 1.3, 14.4, s * (7.5 + i * 0.5)], 0.45, 0.45, HUE.steel, 0, 7);
        y.box('Gun', [2.8, 2.6, 3.6], HUE.steel, 0.4, [8, 13.1, 0]);
    }
    // The gun itself, with its sleeve, the bulge that sucks the smoke out and the ring at the end
    const end = W ? 31 : 32;
    y.tube('Barrel', [8, 13.1, 0], [end, 13.1, 0], 1.05, 0.8, HUE.shade, 0.7, 12).tube('Barrel', [10.6, 13.1, 0], [W ? 17.6 : 15, 13.1, 0], 1.32, 1.2, C, 1, 12).tube('Barrel', [W ? 18.4 : 20.6, 13.1, 0], [W ? 21.6 : 24, 13.1, 0], 1.5, 1.5, C, 0.9, 12)
        .tube('Barrel', [W ? 22.6 : 25, 13.1, 0], [end - 1.6, 13.1, 0], 1.1, 0.98, C, 1, 12).tube('Barrel', [end - 1.2, 13.1, 0], [end + 0.1, 13.1, 0], 1.12, 1.12, HUE.steel, 0, 12).tube('Barrel', [end + 0.05, 13.1, 0], [end + 0.2, 13.1, 0], 0.7, 0.7, '#050505', 0, 10);
    y.tip('Barrel', [end + 0.6, 13.1, 0]);
    // Two hatches. The commander looks out of the right one
    const cx = W ? -3.6 : -3.4, cz = 3.2;
    y.put(T, new THREE.CylinderGeometry(2.5, 2.7, 1, 14, 1, true), HUE.shade, 1, [cx, roof + 0.4, cz]).put(T, new THREE.CylinderGeometry(2.1, 2.1, 0.1, 12), '#0a0a0a', 0, [cx, roof + 0.3, cz]).put(T, new THREE.CylinderGeometry(1.8, 1.9, 0.5, 12), HUE.shade, 1, [cx, roof + 0.25, -3.1]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; y.box(T, [0.5, 0.5, 1], HUE.glass, 0, [cx + Math.cos(a) * 2.55, roof + 0.5, cz + Math.sin(a) * 2.55], [0, -a, 0]); }
    y.joint('Crew', [cx, roof + 3.2, cz], T).crew('Crew', [cx, roof + 3.2, cz], W ? 'helmet' : 'helmet');
    y.joint('Lid', [cx - 2.4, roof + 0.95, cz], T).put('Lid', new THREE.CylinderGeometry(2.3, 2.3, 0.45, 12), HUE.shade, 1, [cx, roof + 1.1, cz]);
    // His machine gun
    y.box(T, [0.5, 1.6, 0.5], HUE.steel, 0, [cx + 3, roof + 1.2, cz]).box(T, [3.4, 0.9, 0.8], HUE.dark, 0, [cx + 3.6, roof + 2.2, cz]).tube(T, [cx + 5, roof + 2.3, cz], [cx + 9, roof + 2.3, cz], 0.24, 0.2, HUE.steel, 0, 6).box(T, [1.4, 1.1, 0.9], HUE.olive, 0, [cx + 3.6, roof + 1.9, cz + 0.9]);
    y.joint('Aerial', [-9, roof - 0.6, -5.8], T).tube('Aerial', [-9, roof - 0.6, -5.8], [-9, roof + 11, -5.8], 0.16, 0.06, HUE.dark, 0, 4).tube('Aerial', [-9, roof - 0.7, -5.8], [-9, roof + 0.6, -5.8], 0.4, 0.3, HUE.steel, 0, 6);
    if (W) y.box('Aerial', [2.4, 1.5, 0.08], C, 1, [-10.2, roof + 9.6, -5.8]);
};
const poseTank: Pose = (b, d, s) => {
    b.Turret.rotation.y = d.yaw;
    // The barrel is kept level whatever the hull does under it
    b.Gun.rotation.z = -THREE.MathUtils.clamp(b.Body.rotation.z * Math.cos(d.yaw) + b.Body.rotation.x * Math.sin(d.yaw), -0.12, 0.12) + 0.012 * Math.sin(d.now * 0.0012 + d.luck * 7);
    b.Barrel.position.x = 2 - 3.6 * kick(d.shot);
    hatch(b, d, s);
    whip(b.Aerial, d, s, d.luck * 9);
};

// Burnt out: the ammunition went up, the turret sits crooked, half off its ring
const wreckTank: Wreck = (b, k) => {
    b.Turret.rotation.set(0.17, k * 4 - 2, -0.13); b.Turret.position.y += 1.6; b.Turret.position.x -= 2.5;
    b.Gun.rotation.z = -0.13; b.Barrel.position.x = 0.4;
    b.Crew.scale.setScalar(1e-3); b.Lid.rotation.z = 2.3;
    b.Aerial.rotation.set(0.9, 0, 0.7);
};

// ── The Mammoth ─────────────────────────────────────────────────────────────
//
// Half as long again as a tank and it stands on four tracks, two to a side, because no
// single one would carry it. Two barrels that take turns. Over the turret, on a post of
// its own, the launcher: it turns to whatever flies while the guns look elsewhere. The
// West's is a wedge with boxes, the East's a dome with pipes and a searchlight.
const mammoth = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, deck = 12.6, gunY = 17.4;
    y.joint('Body', [0, 7.5, 0]).joint('Turret', [-2, deck, 0], 'Body').joint('Gun', [8, gunY, 0], 'Turret');
    for (const [tag, at] of [['', -14.4], ['F', 14.4]] as const) {
        [-7, -2.35, 2.35, 7].forEach((x, i) => y.wheel(`Road${tag}${i}`, [at + x, 3.75, 15], 2.4, 4.6, 'road'));
        y.wheel('Cog' + tag, [at + (tag ? 8.2 : -8.2), 8, 15], 2.5, 4.2, 'cog').wheel('Idler' + tag, [at + (tag ? -8.2 : 8.2), 8, 15], 2.3, 4.4, 'road');
        for (const s of [1, -1]) {
            y.track(s * 15, 6.4, [{ x: at - 8.2, y: 8, r: 3 }, { x: at + 8.2, y: 8, r: 3 }, { x: at + 7, y: 3.75, r: 2.9 }, { x: at - 7, y: 3.75, r: 2.9 }], tag);
            // A hood over each of them, and the arm it hangs on
            y.slab('Body', 11.4, [[at + 11, s * 11], [at + 11, s * 18.6], [at - 11, s * 18.6], [at - 11, s * 11]], 13.2, [[at + 9, s * 11], [at + 9, s * 17.4], [at - 9, s * 17.4], [at - 9, s * 11]], C, 1);
            if (W) y.box('Body', [20.4, 3.6, 0.6], C, 0.92, [at, 10, s * 18.7]).box('Body', [0.3, 3.7, 0.7], HUE.dark, 0, [at - 3.4, 10, s * 18.75]).box('Body', [0.3, 3.7, 0.7], HUE.dark, 0, [at + 3.4, 10, s * 18.75]);
            else { y.box('Body', [20.4, 1.6, 0.5], HUE.rubber, 0, [at, 10.8, s * 18.6]); for (const x of [-6, 0, 6]) y.box('Body', [5, 1.5, 4], C, 0.9, [at + x, 13.8, s * 14.4]); }
            y.tube('Frame', [at, 6, s * 8], [at, 6, s * 13], 2.4, 2, HUE.steel, 0.2, 10);
        }
    }
    // The hull between them: tub, glacis, deck
    y.side('Body', [[-26, 11.6], [-24, 4.4], [19, 4.2], [27, 9.4], [25.4, 11.6]], -10.6, 10.6, C, 1);
    y.side('Body', W ? [[-26.6, deck + 0.6], [-26.6, 11.2], [24, 11.2], [26.6, 10], [15, deck + 0.8]] : [[-26, deck + 0.3], [-26, 11.2], [23, 11.2], [27.2, 9], [16.5, deck + 0.5]], -11.2, 11.2, C, 1);
    for (const x of [-24.4, -22.6, -20.8, -19]) y.box('Body', [1, 0.6, 15], HUE.dark, 0.1, [x, deck + 0.75, 0]);
    y.box('Body', [0.8, 3.4, 17], HUE.dark, 0, [-26.4, 9, 0]);
    for (const s of [1, -1]) {
        y.tube('Body', [-26.4, 11.8, s * 7], [-29.6, 13.4, s * 7], 1.5, 1.6, HUE.steel, 0, 10).tube('Body', [-29.5, 13.35, s * 7], [-29.8, 13.5, s * 7], 1.2, 1.2, '#050505', 0, 10);
        y.box('Body', [0.6, 1.5, 2.4], HUE.lamp, GLOW, [24.4, 11.4, s * 8.6], [0, 0, 0.4]).box('Body', [0.9, 1, 3.2], HUE.steel, 0, [23.6, 12.3, s * 8.6]).box('Body', [0.4, 1, 2], HUE.red, 0, [-26.9, 11.2, s * 9.4]).box('Body', [2.2, 1.4, 1.2], HUE.steel, 0, [25.8, 7.4, s * 5.4]);
    }
    y.put('Body', new THREE.CylinderGeometry(2.2, 2.2, 0.6, 12), HUE.shade, 1, [16.4, deck + 0.7, -5]).box('Body', [0.5, 0.9, 3], HUE.glass, 0, [18.8, deck + 0.5, -5]);
    if (W) {
        // What one tows a broken one home with: a cable along the side of the deck
        y.tube('Body', [14, deck + 1, 9.6], [-14, deck + 1, 9.6], 0.35, 0.35, HUE.steel, 0, 5).box('Body', [7, 0.4, 0.5], HUE.wood, 0, [-12, 13.5, -13]).box('Body', [3.4, 2, 3.4], HUE.olive, 0.1, [-9, 14.1, 14]);
        for (let i = -2; i <= 2; i++) y.box('Body', [1.6, 1.4, 3.2], C, 0.9, [22 - Math.abs(i) * 0.4, deck - 0.1, i * 3.9], [0, 0, 0.72]);
    } else {
        y.box('Body', [0.5, 2, 13], C, 1, [20, 13.2, 0], [0, 0, 0.2]);
        for (const s of [1, -1]) y.tube('Body', [-28.2, 15, s * 1], [-28.2, 15, s * 11], 2.5, 2.5, C, 0.9, 12).tube('Body', [-28.2, 15, s * 3], [-28.2, 15, s * 3.5], 2.68, 2.68, HUE.steel, 0, 12).tube('Body', [-28.2, 15, s * 8.4], [-28.2, 15, s * 8.9], 2.68, 2.68, HUE.steel, 0, 12);
        y.tube('Body', [-27.4, 7.6, -12], [-27.4, 7.6, 12], 1.2, 1.2, HUE.wood, 0, 8);
    }
    // Turret
    const T = 'Turret', roof = W ? 21.4 : 20.8;
    y.put(T, new THREE.CylinderGeometry(10.4, 10.8, 1.2, 22), HUE.dark, 0.2, [-2, deck + 0.9, 0]);
    if (W) {
        const out: [number, number][] = [[12.4, 7], [6, 12.4], [-13.4, 12.8], [-16.4, 10.4], [-16.4, -10.4], [-13.4, -12.8], [6, -12.4], [12.4, -7]], top: [number, number][] = [[8, 5.8], [3.4, 9.8], [-12.8, 10.4], [-15.4, 8.8], [-15.4, -8.8], [-12.8, -10.4], [3.4, -9.8], [8, -5.8]];
        y.slab(T, deck + 1.3, out.map(([x, z]) => [x * 0.93, z * 0.9]), 16.4, out, C, 1).slab(T, 16.4, out, roof, top, C, 1);
        y.box(T, [4, 0.3, 19], HUE.steel, 0, [-18.4, 16.4, 0]).tube(T, [-20.3, 19.2, -9.6], [-20.3, 19.2, 9.6], 0.26, 0.26, HUE.steel, 0, 5);
        for (const z of [-9.6, -3.2, 3.2, 9.6]) y.tube(T, [-20.3, 16.4, z], [-20.3, 19.2, z], 0.24, 0.24, HUE.steel, 0, 5);
        y.tube(T, [-18.2, 17.9, -8.8], [-18.2, 17.9, 0], 1.45, 1.45, HUE.canvas, 0.1, 9).box(T, [3, 2.6, 3.4], HUE.olive, 0.1, [-18.2, 17.9, 3]).box(T, [2.8, 2, 3], HUE.web, 0.1, [-18.2, 17.6, 7]);
        for (const s of [1, -1]) { for (let i = 0; i < 4; i++) y.tube(T, [2 - i * 1.6, 18.4, s * 11], [3.2 - i * 1.6, 19.6, s * 12.8], 0.62, 0.62, HUE.steel, 0, 7); y.box(T, [7, 3, 0.6], C, 0.9, [-7, 18.8, s * 11.9], [s * 0.38, 0, 0]); }
        y.box('Gun', [4.4, 4.6, 14], C, 1, [11.2, gunY, 0]).box('Gun', [1.4, 3.4, 12], HUE.steel, 0.2, [13.6, gunY, 0]);
        y.box(T, [3, 1.7, 3], HUE.shade, 1, [2.4, roof + 0.8, -5]).box(T, [0.3, 1.2, 2.2], HUE.glass, 0, [4, roof + 0.9, -5]);
    } else {
        y.put(T, new THREE.SphereGeometry(1, 20, 8, 0, PI * 2, 0, PI * 0.5), C, 1, [-2, deck + 1.3, 0], [0, 0, 0], [14, roof - deck - 1.2, 12.6]).put(T, new THREE.CylinderGeometry(6.4, 8.2, 0.9, 16), C, 1, [-3.4, roof - 0.6, 0]);
        for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const a = 0.55 + i * 0.27; for (const [h, k] of [[deck + 2.3, 1.03], [deck + 4.7, 0.94]]) y.box(T, [1.3, 2.1, 3.1], HUE.pale, 1, [-2 + Math.cos(a) * 14 * k, h, s * Math.sin(a) * 12.7 * k], [0, -s * a, 0.28]); }
        y.box(T, [3.4, 3.2, 8], C, 1, [-14.4, 16.6, -5]).box(T, [3.4, 3, 6], HUE.canvas, 0.1, [-14.4, 16.5, 4.6]);
        for (const s of [1, -1]) for (let i = 0; i < 4; i++) y.tube(T, [5 - i * 1.7, 18.4, s * (9.6 + i * 0.6)], [6.8 - i * 1.7, 19.6, s * (10.9 + i * 0.6)], 0.58, 0.58, HUE.steel, 0, 7);
        y.box('Gun', [3.8, 4, 12.6], HUE.steel, 0.5, [11, gunY, 0]).tube('Gun', [10, 20.4, 0], [13.2, 20.4, 0], 1.6, 1.9, HUE.steel, 0.2, 12).tube('Gun', [13.1, 20.4, 0], [13.35, 20.4, 0], 1.55, 1.55, HUE.lamp, GLOW, 12);
    }
    // The pair. Each has a joint of its own: only the one that fired comes back
    const end = W ? 40 : 41;
    [-4.2, 4.2].forEach((z, i) => {
        const B = 'Barrel' + i;
        y.joint(B, [12, gunY, z], 'Gun').tube(B, [11, gunY, z], [end, gunY, z], 1.45, 1.1, HUE.shade, 0.7, 12).tube(B, [14.4, gunY, z], [W ? 24 : 20, gunY, z], 1.85, 1.65, C, 1, 12).tube(B, [W ? 25.4 : 28, gunY, z], [W ? 29.4 : 32, gunY, z], 2.1, 2.1, C, 0.9, 12)
            .tube(B, [W ? 30.4 : 33, gunY, z], [end - 3.4, gunY, z], 1.5, 1.35, C, 1, 12).tube(B, [end - 3.4, gunY, z], [end, gunY, z], W ? 2 : 1.6, W ? 2 : 1.9, HUE.steel, 0, 12).tube(B, [end - 0.05, gunY, z], [end + 0.2, gunY, z], 1, 1, '#050505', 0, 10);
        if (W) y.box(B, [1, 1.3, 4.5], '#0a0a0a', 0, [end - 1.8, gunY, z]);
        y.tip(B, [end + 0.8, gunY, z]);
    });
    // The commander, in front of the launcher
    const cx = W ? -1.6 : -1.2, cz = 5;
    y.put(T, new THREE.CylinderGeometry(2.9, 3.1, 1.2, 14, 1, true), HUE.shade, 1, [cx, roof + 0.4, cz]).put(T, new THREE.CylinderGeometry(2.4, 2.4, 0.1, 12), '#0a0a0a', 0, [cx, roof + 0.3, cz]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; y.box(T, [0.6, 0.6, 1.2], HUE.glass, 0, [cx + Math.cos(a) * 2.95, roof + 0.6, cz + Math.sin(a) * 2.95], [0, -a, 0]); }
    y.joint('Crew', [cx, roof + 3.3, cz], T).crew('Crew', [cx, roof + 3.3, cz], W ? 'helmet' : 'cap', 1.05);
    y.joint('Lid', [cx - 2.8, roof + 1, cz], T).put('Lid', new THREE.CylinderGeometry(2.6, 2.6, 0.5, 12), HUE.shade, 1, [cx, roof + 1.2, cz]);
    // The launcher: a post, a yoke, and a rack to either side of it
    const px = -8.6, py = roof + 5.6;
    y.joint('Pod', [px, roof, 0], T).tube('Pod', [px, roof - 0.6, 0], [px, roof + 1, 0], 3.6, 3, HUE.steel, 0.2, 12).tube('Pod', [px, roof + 1, 0], [px, py, 0], 1.7, 1.4, C, 1, 10).box('Pod', [2.6, 2.2, 8], C, 1, [px, py, 0]);
    y.joint('Rack', [px, py, 0], 'Pod').tube('Rack', [px, py, -5.4], [px, py, 5.4], 1, 1, HUE.steel, 0.2, 9);
    for (const s of [1, -1]) {
        const z = s * 7.6;
        if (W) {
            y.box('Rack', [12.4, 5.4, 5.6], C, 1, [px + 0.6, py + 0.3, z]).box('Rack', [0.8, 5.9, 6.1], HUE.shade, 1, [px + 6.6, py + 0.3, z]).box('Rack', [0.8, 5.9, 6.1], HUE.shade, 1, [px - 5.4, py + 0.3, z]).box('Rack', [8, 0.4, 1], HUE.gold, 0.2, [px + 0.6, py + 3.15, z]);
            for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) y.tube('Rack', [px + 6.9, py + 0.3 + a * 1.35, z + b * 1.35], [px + 7.2, py + 0.3 + a * 1.35, z + b * 1.35], 1.05, 1.05, '#0a0a0a', 0, 10).ball('Rack', [0.9, 0.6, 0.6], HUE.white, 0, [px + 7.2, py + 0.3 + a * 1.35, z + b * 1.35]).tip('Rack', [px + 8, py + 0.3 + a * 1.35, z + b * 1.35], true);
        } else {
            for (const [a, b] of [[1.5, 0], [-0.9, 1.45], [-0.9, -1.45]]) y.tube('Rack', [px - 5.6, py + a, z + b], [px + 6.4, py + a, z + b], 1.35, 1.35, HUE.olive, 0.5, 10).tube('Rack', [px + 6.4, py + a, z + b], [px + 7, py + a, z + b], 1.45, 1.45, HUE.red, 0, 10).tip('Rack', [px + 7.8, py + a, z + b], true);
            for (const x of [-3.4, 3.4]) y.box('Rack', [1, 5.4, 5.8], HUE.steel, 0.3, [px + x, py + 0.2, z]);
        }
    }
    // Something has to find the thing first
    y.joint('Radar', [px - 2.2, py + 3, 0], 'Pod').tube('Radar', [px - 2.2, py + 1, 0], [px - 2.2, py + 3.4, 0], 0.5, 0.4, HUE.steel, 0, 6);
    if (W) y.box('Radar', [0.9, 2, 6.4], HUE.pale, 0.8, [px - 2, py + 4, 0], [0, 0, 0.16]).box('Radar', [0.3, 1.5, 5.8], HUE.dark, 0, [px - 1.5, py + 4, 0], [0, 0, 0.16]);
    else y.put('Radar', new THREE.SphereGeometry(2.6, 12, 5, 0, PI * 2, 0, PI * 0.36), HUE.pale, 0.6, [px - 0.4, py + 4.4, 0], [0, 0, PI / 2 + 0.2]).tube('Radar', [px - 2.2, py + 4, 0], [px + 1, py + 4.6, 0], 0.25, 0.25, HUE.steel, 0, 5);
    y.joint('Aerial', [-13, roof - 0.8, -8.6], T).tube('Aerial', [-13, roof - 0.8, -8.6], [-13, roof + 15, -8.6], 0.2, 0.07, HUE.dark, 0, 4).tube('Aerial', [-13, roof - 1, -8.6], [-13, roof + 0.8, -8.6], 0.5, 0.36, HUE.steel, 0, 6);
    if (W) y.box('Aerial', [3, 1.8, 0.1], C, 1, [-14.5, roof + 13.6, -8.6]);
};
const poseMammoth: Pose = (b, d, s) => {
    b.Turret.rotation.y = d.yaw;
    b.Gun.rotation.z = -THREE.MathUtils.clamp(b.Body.rotation.z * Math.cos(d.yaw) + b.Body.rotation.x * Math.sin(d.yaw), -0.12, 0.12) + 0.009 * Math.sin(d.now * 0.001 + d.luck * 7);
    for (const i of [0, 1]) b['Barrel' + i].position.x = 4 - 4.4 * kick(d.shots % 2 === i ? d.shot : 1e9, 300);
    // The launcher goes its own way while there is something up there, and comes back to the guns
    const p = d.pod, turned = THREE.MathUtils.euclideanModulo((p ? p.yaw : d.yaw) - s.podYaw + PI, PI * 2) - PI;
    s.podYaw += THREE.MathUtils.clamp(turned, -4 * d.dt, 4 * d.dt);
    b.Pod.rotation.y = s.podYaw - d.yaw;
    s.tilt = near(s.tilt, p ? THREE.MathUtils.clamp(Math.atan2(p.high - 26, Math.max(20, p.far)), -0.1, 1.2) : 0.3, d.dt * 6);
    b.Rack.rotation.z = s.tilt; b.Rack.position.x = -0.9 * kick(p ? p.shot : 1e9, 160);
    b.Radar.rotation.y = d.now * 0.0026 + d.luck * 6;
    hatch(b, d, s, 7);
    whip(b.Aerial, d, s, d.luck * 9);
};
const wreckMammoth: Wreck = (b, k) => {
    b.Turret.rotation.set(0.13, k * 3 - 1.5, -0.1); b.Turret.position.y += 1.8; b.Turret.position.x -= 3;
    b.Barrel0.rotation.z = -0.16; b.Barrel1.rotation.z = 0.05; b.Barrel0.position.x = 1;
    b.Pod.rotation.set(0.5, k * 4, 0.34); b.Pod.position.y -= 1.5; b.Rack.rotation.z = -0.5; b.Radar.scale.setScalar(1e-3);
    b.Crew.scale.setScalar(1e-3); b.Lid.rotation.z = 2.3; b.Aerial.rotation.set(0.9, 0, 0.7);
};

// ── Artillery ───────────────────────────────────────────────────────────────
//
// Six seconds from one shot to the next, and one sees what they are for: the tube goes
// up, the shot throws it back half its length, it comes down to be loaded, a shell goes
// in, up again. A spade digs in behind so that the whole thing stays where it is. The
// West's crew does all that inside a big box of a turret; the East's stands round a gun
// that is all barrel.

const howitzer = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat;
    y.joint('Body', [0, 6, 0]).joint('Spade', [-17.4, 7.5, 0], 'Body').joint('Turret', [W ? -4 : -5, 9.6, 0], 'Body').joint('Gun', [W ? 1.5 : -3, W ? 15.5 : 16, 0], 'Turret').joint('Barrel', [4, W ? 15.5 : 16, 0], 'Gun').joint('Shell', [W ? -2 : -14, W ? 15.5 : 16, 0], 'Gun');
    const road = W ? [-11.5, -7, -2.5, 2, 6.5, 11] : [-12, -8, -4, 0, 4, 8, 12], r = W ? 2.1 : 1.8, low = r + 1.35;
    road.forEach((x, i) => y.wheel('Road' + i, [x, low, 9.8], r, 3.2, 'road'));
    y.wheel('Cog', [15.4, 6.1, 9.8], 2.1, 3, 'cog').wheel('Idler', [-15.6, 5.4, 9.8], 1.9, 3, 'road');
    for (const s of [1, -1]) y.track(s * 9.8, 4.2, [{ x: -15.6, y: 5.4, r: 2.4 }, { x: 15.4, y: 6.1, r: 2.6 }, { x: road[road.length - 1], y: low, r: r + 0.5 }, { x: road[0], y: low, r: r + 0.5 }]);
    y.side('Body', [[-17.4, 9.4], [-16, 3.2], [13, 3], [18.4, 7], [W ? 12 : 15, 9.6]], -7.4, 7.4, C, 1).side('Body', [[-17.4, 9.6], [-17.4, 8.7], [15.5, 8.7], [17.6, 8.3], [W ? 11 : 14, 9.8]], -12, 12, C, 1);
    for (const s of [1, -1]) y.box('Body', [0.5, 1.1, 1.7], HUE.lamp, GLOW, [16.7, 8.9, s * 6.6]).box('Body', [0.7, 0.8, 2.2], HUE.steel, 0, [16.2, 9.4, s * 6.6]).box('Body', [0.4, 0.8, 1.4], HUE.red, 0, [-17.6, 9, s * 10.5]).box('Body', [5, 1.5, 2.6], W ? HUE.olive : C, W ? 0.1 : 0.9, [9, 10.4, s * 10]);
    y.put('Body', new THREE.CylinderGeometry(1.7, 1.7, 0.5, 12), HUE.shade, 1, [9.5, 9.9, -4]).box('Body', [0.5, 0.7, 2.2], HUE.glass, 0, [11.4, 9.7, -4]);
    for (const x of [6, 7.4, 8.8]) y.box('Body', [0.8, 0.5, 6], HUE.dark, 0, [x, 9.9, 3.5]);
    // The spade: folded up behind it on the road
    y.box('Spade', [1, 7.6, 15], HUE.steel, 0.25, [-18.4, 11, 0]).box('Spade', [2.2, 0.9, 15], HUE.bright, 0, [-18.4, 15, 0]);
    for (const s of [1, -1]) y.box('Spade', [2.4, 6, 0.8], C, 0.9, [-18, 10, s * 5]);
    const T = 'Turret', end = W ? 34 : 38, h = W ? 15.5 : 16;
    if (W) {
        const out: [number, number][] = [[3.4, 6], [0, 9.6], [-14, 9.6], [-14, -9.6], [0, -9.6], [3.4, -6]];
        y.put(T, new THREE.CylinderGeometry(7.6, 7.8, 0.9, 20), HUE.dark, 0.2, [-4, 9.9, 0]).slab(T, 10.3, out, 17, out.map(([x, z]) => [x * 0.98 - 0.2, z * 0.98]), C, 1).slab(T, 17, out.map(([x, z]) => [x * 0.98 - 0.2, z * 0.98]), 20.2, out.map(([x, z]) => [x * 0.8 - 2, z * 0.76]), C, 1);
        // Doors, a stowage box each side, tubes for smoke, the net on the roof
        y.box(T, [0.4, 7, 6.4], HUE.shade, 1, [-14.2, 14, 0]).box(T, [0.5, 1, 0.5], HUE.steel, 0, [-14.5, 14, 2.2]);
        for (const s of [1, -1]) { y.box(T, [6, 3.4, 1.2], HUE.shade, 1, [-8.4, 14.4, s * 10]); for (let i = 0; i < 3; i++) y.tube(T, [-0.6 - i * 1.3, 17, s * 8.8], [0.4 - i * 1.3, 18.2, s * 10], 0.5, 0.5, HUE.steel, 0, 7); }
        y.tube(T, [-12.2, 20.6, -5], [-12.2, 20.6, 5], 1.1, 1.1, HUE.canvas, 0.1, 9);
        y.box('Gun', [4, 4.6, 5.2], C, 1, [3.6, h, 0]).box('Gun', [2, 3.4, 3.4], HUE.steel, 0.2, [6, h, 0]).tube('Gun', [4, h + 1.9, 0], [13, h + 1.9, 0], 0.75, 0.75, HUE.steel, 0.2, 8);
        const cx = -5, cz = 3.4, roof = 20.2;
        y.put(T, new THREE.CylinderGeometry(2.4, 2.6, 0.9, 14, 1, true), HUE.shade, 1, [cx, roof + 0.3, cz]).put(T, new THREE.CylinderGeometry(2, 2, 0.1, 12), '#0a0a0a', 0, [cx, roof + 0.2, cz]);
        y.joint('Crew', [cx, roof + 3.1, cz], T).crew('Crew', [cx, roof + 3.1, cz]).joint('Lid', [cx - 2.3, roof + 0.8, cz], T).put('Lid', new THREE.CylinderGeometry(2.2, 2.2, 0.4, 12), HUE.shade, 1, [cx, roof + 1, cz]);
        y.joint('Aerial', [-11, 19.6, -6], T).tube('Aerial', [-11, 19.6, -6], [-11, 32, -6], 0.16, 0.06, HUE.dark, 0, 4);
    } else {
        // A turntable, a cradle, a shield, and a gun on it that is longer than all the rest
        y.put(T, new THREE.CylinderGeometry(9.4, 9.6, 0.8, 22), HUE.shade, 1, [-5, 10, 0]).put(T, new THREE.CylinderGeometry(5, 6, 2.4, 16), HUE.steel, 0.4, [-3, 11.4, 0]);
        for (const s of [1, -1]) y.side(T, [[-6, 10.4], [0.5, 10.4], [-1.6, 18], [-4.6, 18]], s * 2.6, s * 3.6, C, 1).loft(T, [[3, 11, s * 2.8], [2, 11, s * 8.6], [0.4, 18, s * 7.4], [1.4, 19.6, s * 2.8]], [[2.4, 11, s * 2.8], [1.4, 11, s * 8.6], [-0.2, 18, s * 7.4], [0.8, 19.6, s * 2.8]], C, 1);
        y.box('Gun', [13, 3.4, 4], C, 1, [-3, h - 0.4, 0]).tube('Gun', [-8, h + 2.2, 0], [9, h + 2.2, 0], 0.9, 0.9, HUE.steel, 0.2, 8).box('Barrel', [3.4, 3.4, 3.4], HUE.steel, 0, [-9.4, h, 0]);
        // Two at the gun: one lays it, one feeds it
        y.joint('Crew', [-6, 14.2, -5.4], T).man('Crew', [-6, 14.2, -5.4], { look: 'steel', hands: [[-2.6, 16.6, -4.4], [-2.6, 15, -3.8]] }).box(T, [2.4, 0.6, 2.6], HUE.steel, 0, [-6.4, 13.6, -5.4]).box(T, [0.5, 3.4, 0.5], HUE.steel, 0, [-6.4, 12, -5.4]).tube(T, [-3.4, 16, -4.6], [-1.6, 16, -4.6], 0.5, 0.7, HUE.dark, 0, 7);
        y.joint('Loader', [-12.4, 18.2, 3.6], T).man('Loader', [-12.4, 18.2, 3.6], { look: 'steel', legs: 'stand', lean: 0.18, hands: [[-10.6, 17.2, 0.9], [-12.6, 17, 1]] });
        for (let i = 0; i < 4; i++) y.tube(T, [-9 - i * 1.5, 10.6, 7.6 - i * 0.7], [-9 - i * 1.5, 15.2, 7.6 - i * 0.7], 0.65, 0.65, HUE.gold, 0, 8).tube(T, [-9 - i * 1.5, 15.2, 7.6 - i * 0.7], [-9 - i * 1.5, 16.8, 7.6 - i * 0.7], 0.65, 0.12, HUE.steel, 0, 8);
    }
    y.tube('Barrel', [4, h, 0], [end - 3, h, 0], 1.45, 1.05, HUE.shade, 0.8, 12).tube('Barrel', [7, h, 0], [W ? 17 : 14, h, 0], 1.8, 1.65, C, 1, 12).tube('Barrel', [W ? 19 : 20, h, 0], [W ? 24 : 21, h, 0], W ? 2.1 : 1.5, W ? 2.1 : 1.5, C, 0.9, 12);
    y.box('Barrel', [4.4, 2.4, 4], HUE.steel, 0.1, [end - 2.2, h, 0]).box('Barrel', [0.8, 2.8, 4.8], HUE.dark, 0, [end - 1.4, h, 0]).box('Barrel', [0.8, 2.8, 4.8], HUE.dark, 0, [end - 3.4, h, 0]).tube('Barrel', [end, h, 0], [end + 0.2, h, 0], 0.9, 0.9, '#050505', 0, 10);
    y.tip('Barrel', [end + 0.6, h, 0]);
    const sx = W ? -2 : -14;
    y.tube('Shell', [sx - 2.4, h, 0], [sx + 1.6, h, 0], 0.95, 0.95, HUE.gold, 0, 9).tube('Shell', [sx + 1.6, h, 0], [sx + 3.8, h, 0], 0.95, 0.15, HUE.steel, 0, 9);
};
const LOADS = [600, 1500, 3300, 4700]; // sim ms after the shot: the tube goes down, is down, goes up, is up
const poseHowitzer: Pose = (b, d, s) => {
    if (d.shot < 100) s.set = 1; // whoever fires is set up, however fast that went
    s.set = near(s.set, d.shot < 9000 && Math.abs(d.speed) < 5 ? 1 : 0, d.dt * 1.6);
    const down = smooth(LOADS[0], LOADS[1], d.shot) * (1 - smooth(LOADS[2], LOADS[3], d.shot)), k = kick(d.shot, 420);
    b.Turret.rotation.y = d.yaw;
    b.Gun.rotation.z = 0.07 + s.set * (0.6 - 0.44 * down);
    b.Barrel.position.x = (b.Barrel.userData.x ??= b.Barrel.position.x) - 7.5 * k;
    b.Body.position.x = -1.8 * kick(d.shot, 700) * Math.cos(d.yaw);
    b.Spade.rotation.z = 2.55 * smooth(0, 1, s.set);
    // The shell: on the tray while the tube is down, then in with it
    const feed = smooth(LOADS[1] + 200, LOADS[2] - 300, d.shot), seen = d.shot > LOADS[1] - 200 && d.shot < LOADS[2] - 250;
    b.Shell.scale.setScalar(seen ? 1 : 1e-3);
    b.Shell.position.x = (b.Shell.userData.x ??= b.Shell.position.x) + (b.Loader ? 7 : 5) * feed;
    if (b.Loader) {
        // He fetches it, shoves it in, and holds his ears while the other one pulls the cord
        const fetch = smooth(700, 1100, d.shot) * (1 - smooth(LOADS[1] - 300, LOADS[1], d.shot));
        b.Loader.position.x = (b.Loader.userData.x ??= b.Loader.position.x) + 4 * feed * (1 - smooth(LOADS[2], LOADS[2] + 500, d.shot)) - 0.8 * k;
        b.Loader.rotation.set(0, -1.9 * fetch, -0.3 * fetch - 0.25 * feed * (1 - smooth(LOADS[2], LOADS[2] + 500, d.shot)));
        b.Crew.rotation.z = -0.16 * k;
    } else { d.alert = d.shot < 9000; hatch(b, d, s); } // he does not look out between two shots
    if (b.Aerial) whip(b.Aerial, d, s, d.luck * 9);
};
const wreckHowitzer: Wreck = (b, k) => {
    b.Turret.rotation.set(-0.12, k * 5 - 2.5, 0.1); b.Turret.position.y += 0.6;
    b.Gun.rotation.z = -0.22; b.Barrel.position.x -= 3; b.Shell.scale.setScalar(1e-3); b.Spade.rotation.z = 1.4;
    for (const n of ['Crew', 'Loader']) b[n]?.scale.setScalar(1e-3);
    if (b.Lid) b.Lid.rotation.z = 2.2;
    b.Aerial?.rotation.set(0.8, 0, 0.8);
};

// ── Jeep ────────────────────────────────────────────────────────────────────
//
// All of its crew can be seen, because that is what it is: somebody at the wheel,
// somebody on his feet behind a machine gun that swings all the way round, and a seat
// that is empty until it picks somebody up. The front wheels point where it is going,
// and it bounces.

const jeep = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, r = 3;
    y.joint('Body', [0, 4.4, 0]).joint('SteerL', [8.8, r, -5.8]).joint('SteerR', [8.8, r, 5.8]).joint('Turret', [-6.4, 5, 0], 'Body').joint('Gun', [-6.4, 15, 0], 'Turret');
    y.wheel('FL', [8.8, r, -5.8], r, 2.3, 'tyre', 'SteerL', false).wheel('FR', [8.8, r, 5.8], r, 2.3, 'tyre', 'SteerR', false).wheel('Rear', [-8.6, r, 5.8], r, 2.3, 'tyre');
    y.tube('Frame', [8.8, r, -5], [8.8, r, 5], 0.45, 0.45, HUE.steel, 0, 6).tube('Frame', [-8.6, r, -5], [-8.6, r, 5], 0.45, 0.45, HUE.steel, 0, 6).box('Body', [24, 0.9, 6], HUE.steel, 0.2, [0, 3.9, 0]);
    // Tub, bonnet, wings
    y.side('Body', [[-13, 9.4], [-13, 4.4], [3, 4.4], [3, 8.4], [0.6, 6.6], [-3.6, 6.6], [-4.8, 9.4]], -5, -4.5, C, 1).side('Body', [[-13, 9.4], [-13, 4.4], [3, 4.4], [3, 8.4], [0.6, 6.6], [-3.6, 6.6], [-4.8, 9.4]], 4.5, 5, C, 1);
    y.box('Body', [0.5, 5, 9.6], C, 1, [-13, 6.9, 0]).box('Body', [16, 0.5, 9.4], HUE.shade, 0.9, [-5, 4.7, 0]).slab('Body', 4.4, [[2.8, 4], [13, 3.4], [13, -3.4], [2.8, -4]], 9.2, [[2.8, 4], [12.6, 3.2], [12.6, -3.2], [2.8, -4]], C, 1);
    y.box('Body', [0.5, 4.6, 9.4], C, 1, [2.8, 7, 0]);
    for (const s of [1, -1]) y.box('Body', [8.4, 0.5, 2.9], C, 1, [8.6, 7.1, s * 5.4]).box('Body', [0.5, 2.6, 2.9], C, 1, [4.5, 5.9, s * 5.4]).box('Body', [6.6, 0.5, 1.6], C, 1, [-8.6, 7.6, s * 5.6]);
    for (let i = -2; i <= 2; i++) y.box('Body', [0.2, 3, 0.55], HUE.dark, 0, [13.05, 6.6, i * 0.95]);
    y.box('Body', [1, 1.3, 11], HUE.steel, 0, [14, 4.2, 0]);
    for (const s of [1, -1]) y.tube('Body', [12.8, 7, s * (W ? 2.7 : 4.2)], [13.3, 7, s * (W ? 2.7 : 4.2)], W ? 0.7 : 1, W ? 0.7 : 1, HUE.lamp, GLOW, 10).box('Body', [0.2, 0.7, 0.9], HUE.red, 0, [-13.3, 6, s * 4]);
    // Windscreen, wheel, seats
    y.box('Body', [0.35, 0.4, 9], HUE.steel, 0.4, [2, 13.4, 0], [0, 0, 0.18]).box('Body', [0.1, 3.7, 8.4], HUE.glass, 0, [2.4, 11.4, 0], [0, 0, 0.18]);
    for (const s of [-1, 0, 1]) y.box('Body', [0.4, 4.4, 0.4], HUE.steel, 0.4, [2.4, 11.4, s * 4.4], [0, 0, 0.18]);
    y.put('Body', new THREE.TorusGeometry(1.5, 0.22, 5, 14), HUE.dark, 0, [0.9, 9.4, -2.4], [0, PI / 2, 0.5]).tube('Body', [0.9, 9.4, -2.4], [2.8, 7.6, -2.4], 0.2, 0.2, HUE.dark, 0, 5);
    for (const s of [1, -1]) y.box('Body', [3.4, 1.2, 3.4], HUE.canvas, 0.1, [-2.6, 5.7, s * 2.4]).box('Body', [0.9, 4.4, 3.4], HUE.canvas, 0.1, [-4.5, 8.2, s * 2.4], [0, 0, 0.14]);
    y.joint('Driver', [-2.6, 6.8, -2.4], 'Body').man('Driver', [-2.6, 6.8, -2.4], { look: W ? 'steel' : 'cap', hands: [[0.7, 9.8, -3.6], [0.7, 9.8, -1.2]] });
    y.joint('Rider', [-2.6, 6.8, 2.4], 'Body').man('Rider', [-2.6, 6.8, 2.4], { look: 'steel', hands: [[-0.2, 9, 2], [-0.6, 7.8, 3.2]] }).tube('Rider', [-1.6, 7, 3.4], [1.6, 13.6, 1.4], 0.4, 0.25, HUE.dark, 0, 6);
    // The gun on its post, and who swings it
    y.tube('Turret', [-6.4, 4.8, 0], [-6.4, 14.4, 0], 0.75, 0.5, HUE.steel, 0.2, 8).tube('Turret', [-6.4, 4.9, 0], [-6.4, 5.7, 0], 2.4, 1.2, HUE.steel, 0.2, 10);
    y.box('Gun', [5, 1.5, 1.2], HUE.dark, 0, [-6.6, 15, 0]).tube('Gun', [-4.2, 15.2, 0], [W ? 4.4 : 3.4, 15.2, 0], 0.42, 0.34, HUE.steel, 0, 8).tube('Gun', [-4, 15.2, 0], [-0.6, 15.2, 0], 0.62, 0.62, HUE.dark, 0, 8).box('Gun', [2, 1.8, 1.6], HUE.olive, 0, [-6.2, 14.7, 1.5]).box('Gun', [1.2, 0.3, 1.2], HUE.gold, 0, [-6, 15.6, 0.7]).box('Gun', [0.8, 1.2, 1.8], HUE.dark, 0, [-9.3, 14.8, 0]);
    if (!W) for (const s of [1, -1]) y.box('Gun', [0.35, 4.4, 2.8], C, 1, [-3.4, 15.2, s * 2], [0, s * 0.18, 0]);
    y.tip('Gun', [W ? 5 : 4, 15.2, 0]);
    y.joint('Gunner', [-11.2, 12.6, 0], 'Turret').man('Gunner', [-11.2, 12.6, 0], { look: 'helmet', legs: 'stand', lean: 0.14, hands: [[-9.5, 14.8, -0.7], [-9.5, 14.8, 0.7]] });
    y.joint('Aerial', [-12.4, 9, 4.4], 'Body').tube('Aerial', [-12.4, 9, 4.4], [-12.4, 22, 4.4], 0.14, 0.05, HUE.dark, 0, 4);
    if (W) {
        // Spare wheel and a can behind, a spade along the side
        y.put('Body', new THREE.CylinderGeometry(2.6, 2.6, 1.8, 14).rotateZ(PI / 2), HUE.rubber, 0, [-14.2, 7.2, 1.4]).put('Body', new THREE.CylinderGeometry(1.4, 1.4, 1.9, 10).rotateZ(PI / 2), C, 0.9, [-14.3, 7.2, 1.4]).box('Body', [1.5, 3.4, 2.4], HUE.olive, 0.2, [-14.1, 6.9, -2.9]).box('Body', [6, 0.3, 0.3], HUE.wood, 0, [-2, 5.4, -5.3]);
        y.box('Aerial', [2.2, 1.4, 0.08], C, 1, [-13.5, 20.8, 4.4]);
    } else {
        // Spare wheel on the bonnet, a bar to roll on, a roll of canvas
        y.put('Body', new THREE.CylinderGeometry(2.6, 2.6, 1.6, 14), HUE.rubber, 0, [7.8, 10, 0]).put('Body', new THREE.CylinderGeometry(1.4, 1.4, 1.7, 10), C, 0.9, [7.8, 10.1, 0]).tube('Body', [-13.8, 9.6, -4], [-13.8, 9.6, 4], 1, 1, HUE.canvas, 0.1, 9);
        for (const s of [1, -1]) y.tube('Body', [-4.9, 9, s * 4.7], [-5.2, 13, s * 4.3], 0.35, 0.35, HUE.steel, 0, 6);
    }
};
const poseJeep: Pose = (b, d, s) => {
    b.Turret.rotation.y = d.yaw;
    const k = kick(d.shot, 60); // a machine gun: it hammers, it does not slide
    b.Gun.position.x = -0.7 * k; b.Gun.rotation.z = 0.02 * k + 0.015 * Math.sin(d.now * 0.0017 + d.luck * 9);
    b.Gunner.rotation.z = 0.05 * k - s.pitch * 1.5; b.Gunner.rotation.x = -s.roll * 1.5;
    b.Rider.scale.setScalar(d.load ? 1 : 1e-3);
    b.Driver.rotation.x = s.steer * 0.3; b.Driver.rotation.z = -s.pitch;
    // It never quite lies flat on the ground at that speed
    b.Body.position.y += Math.min(1, Math.abs(d.speed) / 70) * 0.5 * Math.abs(Math.sin(s.spun * 0.13 + d.luck * 6));
    whip(b.Aerial, d, s, d.luck * 9);
};
const wreckJeep: Wreck = (b, k) => {
    for (const n of ['Driver', 'Rider', 'Gunner', 'FR']) b[n].scale.setScalar(1e-3);
    b.Body.rotation.set(0.16, 0, 0.07); b.Body.position.y -= 0.6;
    b.Turret.rotation.y = k * 5; b.Gun.rotation.z = -0.5; b.SteerL.rotation.y = 0.5; b.Aerial.rotation.set(0.6, 0, 0.9);
};

// ── Truck ───────────────────────────────────────────────────────────────────
//
// It carries people, so one has to see how many: they sit on two benches facing each
// other, and every seat fills as somebody climbs aboard. The tailboard drops when they
// get in and out.

const SEATS: V3[] = [[-16.4, 9.6, -4.6], [-16.4, 9.6, 4.6], [-10.9, 9.6, -4.6], [-10.9, 9.6, 4.6], [-5.4, 9.6, -4.6], [-5.4, 9.6, 4.6]];
const truck = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, r = 3.3;
    y.joint('Body', [0, 6, 0]).joint('SteerL', [12.4, r, -6.4]).joint('SteerR', [12.4, r, 6.4]).joint('Gate', [-20.6, 7.6, 0], 'Body');
    y.wheel('FL', [12.4, r, -6.4], r, 2.6, 'tyre', 'SteerL', false).wheel('FR', [12.4, r, 6.4], r, 2.6, 'tyre', 'SteerR', false).wheel('Mid', [-7.4, r, 6.6], r, 3.2, 'tyre').wheel('Rear', [-14.8, r, 6.6], r, 3.2, 'tyre');
    for (const x of [12.4, -7.4, -14.8]) y.tube('Frame', [x, r, -6], [x, r, 6], 0.55, 0.55, HUE.steel, 0, 6);
    y.box('Body', [40, 1.3, 5], HUE.steel, 0.1, [-1, 5.6, 0]).box('Body', [4, 2.4, 2], HUE.olive, 0.2, [1.6, 5, 6]).box('Body', [4, 2.4, 2], HUE.steel, 0.2, [1.6, 5, -6]).tube('Body', [3, 5, 7.2], [0.4, 5, 7.2], 1, 1, HUE.steel, 0, 9);
    // The load bed: floor, boards, hoops, benches
    y.box('Body', [24.4, 0.8, 14.6], HUE.wood, 0.2, [-8.6, 6.9, 0]);
    for (const s of [1, -1]) {
        y.box('Body', [24.4, 1.3, 0.5], C, 1, [-8.6, 8.2, s * 7.2]).box('Body', [24.4, 1.3, 0.5], C, 1, [-8.6, 10, s * 7.2]).box('Body', [22, 0.5, 2.6], HUE.wood, 0, [-9.4, 9.2, s * 5.4]);
        for (const x of [-20.2, -14.4, -8.6, -2.8, 3]) y.box('Body', [0.6, 4, 0.7], HUE.steel, 0.4, [x, 8.8, s * 7.4]);
        for (const x of [-11, 9.6]) y.box('Body', [x < 0 ? 15 : 7.4, 0.5, 3], C, 1, [x < 0 ? -11 : 12.4, x < 0 ? 6.9 : 7.4, s * 6.6]);
    }
    y.box('Body', [0.5, 6, 14.4], C, 1, [3.4, 9.8, 0]);
    y.box('Gate', [0.5, 3.4, 14.2], C, 1, [-20.8, 9.2, 0]).box('Gate', [0.6, 0.7, 2], HUE.steel, 0, [-21, 8, 4]).box('Gate', [0.6, 0.7, 2], HUE.steel, 0, [-21, 8, -4]);
    const bows = W ? [-19, -13.6, -8.2, -2.8, 2.6] : [-19, -13.6, -8.2, -2.8];
    for (const x of bows) for (const s of [1, -1]) y.tube('Body', [x, 10.4, s * 7.2], [x, 18.4, s * 6.8], 0.32, 0.32, HUE.steel, 0.2, 5).tube('Body', [x, 18.4, s * 6.8], [x, 20.6, 0], 0.32, 0.32, HUE.steel, 0.2, 5);
    // The West's canvas is rolled up over the cab end, the East's covers what lies behind the cab
    if (W) y.tube('Body', [3, 20.4, -5.6], [3, 20.4, 5.6], 1.5, 1.5, HUE.canvas, 0.35, 10);
    else y.loft('Body', [[-1.8, 11, -7.4], [-1.8, 18.6, -7], [-1.8, 21, 0], [-1.8, 18.6, 7], [-1.8, 11, 7.4]], [[3.2, 11, -7.4], [3.2, 18.6, -7], [3.2, 21, 0], [3.2, 18.6, 7], [3.2, 11, 7.4]], HUE.canvas, 0.45);
    // The cab: a long bonnet for the West, a flat nose for the East
    const n = W ? 11 : 17.6, h = 17.6;
    y.side('Body', W ? [[4, 7], [4, h], [9, h], [11.2, 12.6], [11.4, 7]] : [[4.4, 7], [4.4, h + 0.4], [15, h + 0.4], [17.8, 12.6], [18, 6.4]], -6, 6, C, 1);
    y.box('Body', [0.2, 4, 10.4], HUE.glass, 0, W ? [10.4, 15.1, 0] : [16.7, 15.6, 0], [0, 0, W ? 0.42 : 0.45]).box('Body', [0.35, 4.4, 0.6], C, 1, W ? [10.5, 15.1, 0] : [16.8, 15.6, 0], [0, 0, W ? 0.42 : 0.45]);
    for (const s of [1, -1]) y.box('Body', [W ? 3.6 : 5.6, 3.6, 0.2], HUE.glass, 0, [W ? 7 : 10.8, 15, s * 6.05]).box('Body', [0.3, 7.6, 0.1], HUE.dark, 0, [W ? 5 : 7.4, 11.6, s * 6.05]).box('Body', [1.4, 0.4, 0.2], HUE.steel, 0, [W ? 6 : 8.6, 12.2, s * 6.15]).box('Body', [0.4, 2.2, 1.4], HUE.dark, 0, [n + 0.4, 14.6, s * 7.4]).tube('Body', [n, 13.4, s * 6], [n + 0.4, 14, s * 7.4], 0.2, 0.2, HUE.steel, 0, 4);
    if (W) {
        y.slab('Body', 6.8, [[11, 4.6], [19, 3.8], [19, -3.8], [11, -4.6]], 12.6, [[11, 4.4], [18.4, 3.5], [18.4, -3.5], [11, -4.4]], C, 1).box('Body', [0.5, 4.4, 6], HUE.dark, 0.1, [19, 9.4, 0]);
        for (let i = -2; i <= 2; i++) y.box('Body', [0.4, 4.6, 0.4], C, 1, [19.2, 9.4, i * 1.3]);
    } else { y.box('Body', [0.4, 2.6, 8], HUE.dark, 0, [18.1, 9.6, 0]); for (let i = 0; i < 3; i++) y.box('Body', [0.5, 0.35, 8.2], C, 1, [18.2, 8.8 + i * 0.8, 0]); y.box('Body', [1, 0.8, 2.4], HUE.shade, 1, [9, h + 0.8, 0]); }
    y.box('Body', [1.4, 1.6, 14], HUE.steel, 0.1, [W ? 20.4 : 19, 5.4, 0]);
    for (const s of [1, -1]) y.tube('Body', [W ? 18.8 : 18, 8.4, s * (W ? 5 : 5.2)], [W ? 19.6 : 18.5, 8.4, s * (W ? 5 : 5.2)], 1, 1, HUE.lamp, GLOW, 10).box('Body', [0.3, 0.8, 1], HUE.red, 0, [-20.7, 6.6, s * 6]);
    if (W) for (const s of [1, -1]) y.box('Body', [1.4, 1.8, 2.2], C, 1, [18.4, 8.4, s * 5]);
    y.tube('Body', [3.2, 9, 6.9], [3.2, 19.4, 6.9], 0.5, 0.5, HUE.steel, 0, 7);
    // Six seats, a man for each. They look at each other
    SEATS.forEach(([x, h0, z], i) => {
        y.joint('Seat' + i, [x, h0, z], 'Body');
        const from = y.parts.length, s = Math.sign(z);
        y.man('Seat' + i, [0, 0, 0], { look: 'steel', hands: [[2.6, 2.2, -0.6], [2.8, 1.4, 0.8]] }).tube('Seat' + i, [3, -3, 0.6], [2, 6.4, 0.2], 0.4, 0.25, HUE.dark, 0, 6);
        y.parts.slice(from).forEach(g => g.rotateY(s * PI / 2).translate(x, h0, z));
    });
};
const poseTruck: Pose = (b, d, s) => {
    if (s.load !== d.load) { s.load = d.load; s.gate = d.now; }
    s.door = near(s.door, d.now - s.gate < 1500 && d.now > 2000 ? 1 : 0, d.dt * 7);
    b.Gate.rotation.z = 2.7 * smooth(0, 1, s.door);
    for (let i = 0; i < SEATS.length; i++) {
        const m = b['Seat' + i], k = i < d.load ? near(m.scale.x, 1, d.dt * 9) : 1e-3;
        m.scale.setScalar(k);
        m.rotation.z = -s.pitch * 1.4 + 0.03 * Math.sin(s.spun * 0.2 + i * 1.7); m.rotation.x = -s.roll * 1.4;
    }
    b.Body.position.y += Math.min(1, Math.abs(d.speed) / 60) * 0.35 * Math.abs(Math.sin(s.spun * 0.1 + d.luck * 6));
};
const wreckTruck: Wreck = (b, k) => {
    for (let i = 0; i < SEATS.length; i++) b['Seat' + i].scale.setScalar(1e-3);
    b.Gate.rotation.z = 2.6; b.FL.scale.setScalar(1e-3); b.Body.rotation.set(-0.12, 0, -0.07); b.SteerR.rotation.y = -0.4;
};

// ── APC ─────────────────────────────────────────────────────────────────────
//
// Three riflemen and a way to get them there. One sees that they are aboard: the West's
// look out of the roof behind a small turret, the East's sit on top and hold on. Then the
// ramp (or the two doors) at the back drops, and they are gone from up there.

const carrier = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat;
    y.joint('Body', [0, 6, 0]).joint('Turret', [W ? 3 : 4, W ? 16.4 : 13.4, 0], 'Body').joint('Gun', [W ? 5.4 : 6, W ? 18.4 : 15, 0], 'Turret').joint('Barrel', [W ? 7 : 7.6, W ? 18.4 : 15, 0], 'Gun');
    const road = W ? [-12.4, -7.4, -2.4, 2.6, 7.6] : [-13.4, -8.4, -3.4, 1.6, 6.6, 11.6], r = W ? 2.4 : 2.2, low = r + 1.35;
    road.forEach((x, i) => y.wheel('Road' + i, [x, low, 9.4], r, 3, 'road'));
    y.wheel('Cog', [W ? 14 : 17, 6, 9.4], 2, 2.8, 'cog').wheel('Idler', [-17, 5.6, 9.4], 1.9, 2.8, 'road');
    for (const s of [1, -1]) y.track(s * 9.4, 4, [{ x: -17, y: 5.6, r: 2.4 }, { x: W ? 14 : 17, y: 6, r: 2.5 }, { x: road[road.length - 1], y: low, r: r + 0.5 }, { x: road[0], y: low, r: r + 0.5 }]);
    if (W) {
        // A box with one slanted face, and boxes hung on the box
        y.side('Body', [[-18.6, 9], [-18, 3.4], [12.6, 3.2], [17.4, 6.6], [17, 9]], -7.2, 7.2, C, 1).side('Body', [[-18.8, 16.4], [-18.8, 8.7], [17.6, 8.7], [18, 9.4], [8.4, 16.4]], -11.4, 11.4, C, 1);
        for (const s of [1, -1]) { for (let i = 0; i < 4; i++) y.box('Body', [6.2, 5.4, 0.8], HUE.shade, 1, [-14.6 + i * 6.6, 12.6, s * 11.8]); y.box('Body', [32, 1.7, 0.4], C, 0.9, [-1, 8.2, s * 11.6]).box('Body', [0.5, 1.2, 1.8], HUE.lamp, GLOW, [17.8, 10, s * 8.6]).box('Body', [0.3, 1, 1.2], HUE.red, 0, [-19, 14.8, s * 10.2]); }
        y.box('Body', [0.5, 5.4, 9], HUE.shade, 1, [13.4, 13, 0], [0, 0, 0.95]).box('Body', [3.4, 1.8, 8], HUE.olive, 0.2, [-1, 17.2, -7]).tube('Body', [-7, 17.6, 9.4], [3, 17.6, 9.4], 1, 1, HUE.canvas, 0.1, 9);
        y.box('Body', [8.4, 0.3, 9], '#0a0a0a', 0, [-12, 16.5, 0]).box('Body', [0.4, 5, 9], C, 1, [-16.6, 18.6, 0], [0, 0, 0.3]); // the roof hatch, open
        y.joint('Ramp', [-18.8, 4.2, 0], 'Body').box('Ramp', [0.8, 11.6, 14], C, 1, [-19.2, 10, 0]).box('Ramp', [0.4, 8, 5], HUE.shade, 1, [-19.7, 10.2, 0]).box('Body', [0.3, 11, 13.6], '#101010', 0, [-18.75, 10, 0]);
        const T = 'Turret';
        y.slab(T, 16.4, [[8.4, 2.6], [5, 4.8], [-1.6, 4.8], [-2.6, 3], [-2.6, -3], [-1.6, -4.8], [5, -4.8], [8.4, -2.6]], 20.4, [[6, 1.8], [4, 3.4], [-1, 3.4], [-1.8, 2.2], [-1.8, -2.2], [-1, -3.4], [4, -3.4], [6, -1.8]], C, 1).box(T, [4.4, 2.6, 2.4], C, 1, [1.6, 18.6, -5.8]).box(T, [0.2, 1.8, 1.8], HUE.dark, 0, [3.9, 18.6, -5.8]).box(T, [1.4, 1.2, 1.4], HUE.shade, 1, [4, 21, 1.4]).box(T, [0.2, 0.8, 1], HUE.glass, 0, [4.8, 21, 1.4]);
        y.box('Gun', [2.4, 2.2, 2.4], HUE.steel, 0.3, [6.6, 18.4, 0]).tube('Barrel', [7, 18.4, 0], [20.4, 18.4, 0], 0.55, 0.42, HUE.steel, 0.1, 8).tube('Barrel', [19.4, 18.4, 0], [21, 18.4, 0], 0.75, 0.75, HUE.dark, 0, 8).tube('Barrel', [7, 18.4, 0], [12, 18.4, 0], 0.85, 0.75, C, 0.9, 8);
        y.tip('Barrel', [21.5, 18.4, 0]);
        for (let i = 0; i < 3; i++) { const at: V3 = [-9.6 - i * 2.4, 18.6, [2.6, -2.6, 1.4][i]]; y.joint('Man' + i, at, 'Body').crew('Man' + i, [at[0], at[1] + 1, at[2]], 'helmet'); }
    } else {
        // A wedge with a small cone of a turret on it
        y.side('Body', [[-18.6, 8.6], [-17.6, 3.2], [13, 3], [20.4, 8], [20, 8.8]], -7.2, 7.2, C, 1).side('Body', [[-18.8, 13.6], [-18.8, 8.4], [18, 8.4], [20.8, 8.4], [8, 13.6]], -11.2, 11.2, C, 1);
        for (let i = 0; i < 5; i++) y.box('Body', [0.5, 0.3, 14], C, 0.9, [18.4 - i * 1.7, 9.8 + i * 0.72, 0], [0, 0, 0.4]);
        for (const s of [1, -1]) { y.box('Body', [34, 1.6, 0.4], C, 0.9, [0, 7.8, s * 11.4]).tube('Body', [16.2, 10.6, s * 8.6], [17, 10.4, s * 8.6], 0.9, 0.9, HUE.lamp, GLOW, 9).box('Body', [0.3, 0.9, 1.1], HUE.red, 0, [-19, 12.4, s * 10]); for (let i = 0; i < 3; i++) y.box('Body', [1.6, 0.8, 0.5], HUE.glass, 0, [-14 + i * 5, 11.8, s * 11.3]); }
        y.joint('Ramp', [-18.8, 9, 8], 'Body').joint('Door', [-18.8, 9, -8], 'Body');
        for (const [j, s] of [['Ramp', 1], ['Door', -1]] as const) y.box(j, [1.6, 8, 7.4], C, 1, [-19.6, 8.6, s * 4]).box(j, [0.3, 1.2, 0.5], HUE.steel, 0, [-20.6, 9, s * 1.4]);
        y.box('Body', [0.3, 7.6, 14.6], '#101010', 0, [-18.75, 8.6, 0]);
        const T = 'Turret';
        y.put(T, new THREE.CylinderGeometry(3.4, 6, 3.6, 16), C, 1, [4, 15.2, 0]).put(T, new THREE.CylinderGeometry(1.5, 1.6, 0.6, 12), HUE.shade, 1, [2.8, 17.2, 0]).box(T, [1, 1, 1.2], HUE.shade, 1, [5.4, 17.3, -1.6]).box(T, [0.2, 0.7, 0.8], HUE.lamp, 0, [6, 17.4, -1.6]);
        y.box('Gun', [2, 1.8, 2], HUE.steel, 0.3, [7.4, 15, 0]).tube('Barrel', [7.6, 15, 0], [17.6, 15, 0], 0.95, 0.8, C, 0.9, 10).tube('Barrel', [17, 15, 0], [18.4, 15, 0], 1.05, 1.05, HUE.dark, 0, 10);
        // A rocket on its rail over the gun
        y.box('Gun', [7, 0.4, 0.6], HUE.steel, 0, [8.6, 17.4, 0]).tube('Gun', [6, 18.2, 0], [13, 18.2, 0], 0.6, 0.6, HUE.olive, 0, 8).tube('Gun', [13, 18.2, 0], [14.8, 18.2, 0], 0.6, 0.1, HUE.red, 0, 8);
        for (const s of [1, -1]) y.box('Gun', [1.6, 0.2, 1.6], HUE.olive, 0, [6.8, 18.2, s * 0.9]);
        y.tip('Barrel', [19, 15, 0]);
        const ride: [V3, number][] = [[[-5, 14.6, 8.4], -PI / 2], [[-11.6, 14.6, 8.4], -PI / 2], [[-9, 14.6, -8.4], PI / 2]];
        ride.forEach(([at, a], i) => {
            y.joint('Man' + i, at, 'Body');
            const from = y.parts.length;
            y.man('Man' + i, [0, 0, 0], { look: 'steel', hands: [[2.4, 1.6, -1], [2.6, 2.6, 1]] }).tube('Man' + i, [2.2, 1.4, -2.2], [2.8, 3.6, 3.6], 0.45, 0.25, HUE.dark, 0, 6);
            y.parts.slice(from).forEach(g => g.rotateY(a).translate(...at));
        });
    }
    const roof = W ? 16.4 : 13.6;
    y.joint('Aerial', [-16.6, roof, W ? -9.4 : 9.6], 'Body').tube('Aerial', [-16.6, roof, W ? -9.4 : 9.6], [-16.6, roof + 13, W ? -9.4 : 9.6], 0.16, 0.06, HUE.dark, 0, 4);
};
const poseCarrier: Pose = (b, d, s) => {
    b.Turret.rotation.y = d.yaw;
    b.Barrel.position.x = (b.Barrel.userData.x ??= b.Barrel.position.x) - 1.8 * kick(d.shot, 90);
    b.Gun.rotation.z = -THREE.MathUtils.clamp(b.Body.rotation.z * Math.cos(d.yaw) + b.Body.rotation.x * Math.sin(d.yaw), -0.12, 0.12);
    if (s.load !== d.load) { s.load = d.load; s.gate = d.now; }
    // Open for as long as it takes three men to get out, then it drives on with it shut
    s.door = near(s.door, d.now - s.gate < 2600 && !d.load ? 1 : 0, d.dt * 6);
    const o = smooth(0, 1, s.door);
    if (b.Door) { b.Ramp.rotation.y = 2 * o; b.Door.rotation.y = -2 * o; } else b.Ramp.rotation.z = 1.95 * o;
    for (let i = 0; i < 3; i++) {
        const m = b['Man' + i];
        m.scale.setScalar(i < d.load ? 1 : 1e-3);
        if (b.Door) m.rotation.set(0.05 * Math.sin(s.spun * 0.17 + i * 2) - s.roll, 0, -s.pitch * 1.4);
        else { m.position.y = (m.userData.y ??= m.position.y) - (d.alert ? 1.8 : 0) + 0.25 * Math.sin(s.spun * 0.2 + i * 2); m.rotation.y = 0.8 * Math.sin(d.now * 0.0006 + i * 2.4 + d.luck * 9); }
    }
    whip(b.Aerial, d, s, d.luck * 9);
};
const wreckCarrier: Wreck = (b, k) => {
    b.Turret.rotation.set(0.12, k * 5 - 2.5, 0.16); b.Turret.position.y += 0.8; b.Gun.rotation.z = -0.2;
    for (let i = 0; i < 3; i++) b['Man' + i].scale.setScalar(1e-3);
    if (b.Door) { b.Ramp.rotation.y = 1.7; b.Door.rotation.y = -0.6; } else b.Ramp.rotation.z = 1.9;
    b.Aerial.rotation.set(0.5, 0, 0.9);
};

// ── Anti-air ────────────────────────────────────────────────────────────────
//
// It looks for something in the sky, and one sees it look: the search radar never stops,
// the arms go up to whatever it has found and follow it. Missiles against what flies,
// guns against men when nothing does.

const flak = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, r = W ? 3.5 : 2.9, front = W ? 10.8 : 12.4;
    y.joint('Body', [0, 6, 0]).joint('SteerL', [front, r, -7]).joint('SteerR', [front, r, 7]);
    y.wheel('FL', [front, r, -7], r, 2.8, 'tyre', 'SteerL', false).wheel('FR', [front, r, 7], r, 2.8, 'tyre', 'SteerR', false).wheel('Rear', [W ? -10.8 : -12, r, 7], r, 2.8, 'tyre');
    if (!W) y.wheel('Mid', [4.4, r, 7], r, 2.8, 'tyre').wheel('Mid2', [-3.8, r, 7], r, 2.8, 'tyre');
    for (const x of W ? [front, -10.8] : [front, 4.4, -3.8, -12]) y.tube('Frame', [x, r, -6.4], [x, r, 6.4], 0.5, 0.5, HUE.steel, 0, 6);
    const tx = W ? -5.6 : -3, ty = W ? 11.8 : 11.4, arm = W ? 5 : 4.6;
    if (W) {
        // A low lorry: cab in front, a flat back with the turret on it
        y.side('Body', [[-16.6, 8], [-15.6, 4], [14.8, 4], [17.4, 6.4], [17, 8]], -5.3, 5.3, C, 1).box('Body', [23, 3, 16], C, 1, [-6, 9.4, 0]).box('Body', [23.4, 0.5, 16.4], HUE.shade, 1, [-6, 11.1, 0]);
        y.slab('Body', 7.8, [[17.2, 7], [5, 8], [5, -8], [17.2, -7]], 11.6, [[16.2, 6.4], [5, 8], [5, -8], [16.2, -6.4]], C, 1).slab('Body', 11.6, [[11.8, 6.8], [4.4, 7.6], [4.4, -7.6], [11.8, -6.8]], 16.4, [[8.8, 5.8], [4.6, 6.4], [4.6, -6.4], [8.8, -5.8]], C, 1);
        y.box('Body', [0.3, 3.4, 9.6], HUE.glass, 0, [10.6, 14.1, 0], [0, 0, 0.56]).box('Body', [0.4, 3.6, 0.5], C, 1, [10.7, 14.1, 0], [0, 0, 0.56]).box('Body', [0.4, 2.2, 7], HUE.dark, 0, [17.2, 9.2, 0]);
        for (const s of [1, -1]) y.box('Body', [3.4, 2.6, 0.3], HUE.glass, 0, [7, 14.2, s * 6.8], [s * -0.2, 0, 0]).box('Body', [7, 0.5, 3], C, 1, [front, 7.7, s * 7]).box('Body', [0.5, 1.2, 1.6], HUE.lamp, GLOW, [17.1, 9.4, s * 5.2]).box('Body', [0.3, 0.9, 1.6], HUE.red, 0, [-17.6, 9.4, s * 6.6]).box('Body', [5, 2.2, 0.6], HUE.olive, 0.2, [-1.6, 9.2, s * 8.3]);
        y.tube('Body', [-16.8, 13, -6.4], [-16.8, 13, 6.4], 1.1, 1.1, HUE.canvas, 0.1, 9);
    } else {
        // Eight wheels and a flat back, its nose like a boat's
        y.side('Body', [[-17.6, 8], [-16.6, 4.4], [14.6, 4.4], [18.8, 7.4], [18.4, 8]], -5.2, 5.2, C, 1).side('Body', [[-17.8, 11.2], [-17.8, 7.8], [18.8, 7.8], [19, 8.4], [12.6, 11.2]], -8.2, 8.2, C, 1);
        y.box('Body', [0.4, 2.4, 11], HUE.shade, 1, [15.8, 9.9, 0], [0, 0, 1.16]);
        for (const s of [1, -1]) { y.box('Body', [0.3, 1.1, 2.4], HUE.glass, 0, [13.7, 10.9, s * 4.4], [0, 0, 1.16]).tube('Body', [16.2, 10.2, s * 6.6], [17, 10, s * 6.6], 0.85, 0.85, HUE.lamp, GLOW, 9).box('Body', [0.3, 0.9, 1.4], HUE.red, 0, [-18, 10.2, s * 6.8]).tube('Body', [-15.4, 9.8, s * 8.8], [-9.4, 9.8, s * 8.8], 0.9, 0.9, HUE.steel, 0.1, 8); for (let i = 0; i < 3; i++) y.box('Body', [3.2, 1.8, 0.4], C, 0.9, [-6 + i * 5, 9.6, s * 8.4]); }
        for (let i = 0; i < 4; i++) y.box('Body', [0.6, 0.4, 10], HUE.dark, 0, [-16.4 + i * 1.4, 11.4, 0]);
    }
    // The turret, and the arms that go up and down on it
    const T = 'Turret', A = 'Arms', ay = ty + arm;
    y.joint(T, [tx, ty, 0], 'Body').joint(A, [tx, ay, 0], T).put(T, new THREE.CylinderGeometry(5.4, 5.8, 1, 18), HUE.dark, 0.2, [tx, ty, 0]);
    if (W) {
        // Whoever aims it sits behind glass between the two boxes
        y.slab(T, ty + 0.4, [[tx + 4.4, 2.6], [tx - 4.6, 3.4], [tx - 4.6, -3.4], [tx + 4.4, -2.6]], ty + 5, [[tx + 3.6, 2.4], [tx - 4.2, 3], [tx - 4.2, -3], [tx + 3.6, -2.4]], C, 1).slab(T, ty + 5, [[tx + 3.6, 2.2], [tx - 1.6, 2.6], [tx - 1.6, -2.6], [tx + 3.6, -2.2]], ty + 8.4, [[tx + 1.6, 1.6], [tx - 1.4, 1.8], [tx - 1.4, -1.8], [tx + 1.6, -1.6]], HUE.glass, 0).box(T, [2.6, 3.4, 5.4], C, 1, [tx - 3, ty + 6.4, 0]);
        y.tube(A, [tx, ay, -5], [tx, ay, 5], 0.9, 0.9, HUE.steel, 0.2, 9);
        for (const s of [1, -1]) {
            const z = s * 6.6;
            y.box(A, [12, 5.2, 5], C, 1, [tx + 0.6, ay + 0.4, z]).box(A, [0.7, 5.6, 5.4], HUE.shade, 1, [tx + 6.2, ay + 0.4, z]).box(A, [0.7, 5.6, 5.4], HUE.shade, 1, [tx - 4.6, ay + 0.4, z]);
            for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) y.tube(A, [tx + 6.4, ay + 0.4 + a * 1.25, z + b * 1.2], [tx + 6.8, ay + 0.4 + a * 1.25, z + b * 1.2], 0.95, 0.95, '#0a0a0a', 0, 10).ball(A, [0.8, 0.5, 0.5], HUE.white, 0, [tx + 6.8, ay + 0.4 + a * 1.25, z + b * 1.2]).tip(A, [tx + 7.6, ay + 0.4 + a * 1.25, z + b * 1.2], true);
        }
        y.joint('Guns', [tx + 2, ay - 3, 6.6], A).box('Guns', [6, 1.6, 1.6], HUE.steel, 0.2, [tx + 2, ay - 3, 6.6]).tube('Guns', [tx + 5, ay - 3, 6.6], [tx + 14, ay - 3, 6.6], 0.42, 0.34, HUE.dark, 0, 7).tip('Guns', [tx + 14.4, ay - 3, 6.6]);
        y.tube(T, [tx - 3.6, ty + 8, 0], [tx - 3.6, ty + 11.6, 0], 0.5, 0.4, HUE.steel, 0, 6).joint('Radar', [tx - 3.6, ty + 12, 0], T).box('Radar', [1, 2.6, 9], HUE.pale, 0.8, [tx - 3.4, ty + 12.8, 0], [0, 0, 0.16]).box('Radar', [0.3, 2, 8.2], HUE.dark, 0, [tx - 2.8, ty + 12.8, 0], [0, 0, 0.16]).box('Radar', [1.6, 1, 1.6], HUE.steel, 0, [tx - 3.8, ty + 11.9, 0]);
    } else {
        y.slab(T, ty + 0.4, [[tx + 6, 3], [tx + 2, 4.4], [tx - 6, 4.4], [tx - 6, -4.4], [tx + 2, -4.4], [tx + 6, -3]], ty + 7, [[tx + 3, 2.6], [tx + 1, 3.4], [tx - 5.4, 3.4], [tx - 5.4, -3.4], [tx + 1, -3.4], [tx + 3, -2.6]], C, 1);
        // The dish that holds on to a target, in its face
        y.tube(T, [tx + 4.4, ty + 4.4, 0], [tx + 6, ty + 4.7, 0], 1.6, 2.5, HUE.shade, 1, 14).tube(T, [tx + 5.98, ty + 4.7, 0], [tx + 6.1, ty + 4.72, 0], 2.2, 2.2, HUE.pale, 0, 14).box(T, [1.6, 1.3, 1.8], HUE.steel, 0.3, [tx + 1.8, ty + 7.6, 1.6]).box(T, [0.2, 0.9, 1.3], HUE.glass, 0, [tx + 2.7, ty + 7.6, 1.6]);
        y.tube(A, [tx, ay, -6], [tx, ay, 6], 0.9, 0.9, HUE.steel, 0.2, 9).joint('Guns', [tx, ay - 0.6, 0], A);
        for (const s of [1, -1]) {
            y.box(A, [6.4, 2.6, 2.6], C, 1, [tx - 0.4, ay - 0.6, s * 6]);
            for (const h of [0.75, -0.75]) y.tube('Guns', [tx + 2, ay - 0.6 + h, s * 6], [tx + 14, ay - 0.6 + h, s * 6], 0.5, 0.38, HUE.steel, 0, 8).tube('Guns', [tx + 13, ay - 0.6 + h, s * 6], [tx + 14.6, ay - 0.6 + h, s * 6], 0.62, 0.7, HUE.dark, 0, 8).tip('Guns', [tx + 15, ay - 0.6 + h, s * 6]);
            for (let i = 0; i < 3; i++) { const z = s * (4.8 + i * 1.7); y.tube(A, [tx - 6.4, ay + 1.9, z], [tx + 7, ay + 1.9, z], 0.78, 0.78, HUE.olive, 0.35, 9).tube(A, [tx + 7, ay + 1.9, z], [tx + 7.5, ay + 1.9, z], 0.84, 0.84, HUE.red, 0, 9).tip(A, [tx + 8, ay + 1.9, z], true); }
        }
        y.tube(T, [tx - 4.6, ty + 7, 0], [tx - 4.6, ty + 10.4, 0], 0.6, 0.45, HUE.steel, 0, 6).joint('Radar', [tx - 4.6, ty + 10.8, 0], T);
        // A bent grid, not a plate: that is what the other side has
        for (let i = -3; i <= 3; i++) y.box('Radar', [0.4, 3.4, 0.4], HUE.steel, 0.2, [tx - 4 - Math.abs(i) * -0.18 * Math.abs(i), ty + 12.4, i * 1.5]);
        for (const h of [0, 1.6, 3.2]) for (const s of [1, -1]) y.tube('Radar', [tx - 4, ty + 10.8 + h, 0], [tx - 2.4, ty + 10.8 + h, s * 4.6], 0.25, 0.25, HUE.steel, 0.2, 5);
        y.box('Radar', [1.6, 1.2, 1.6], HUE.steel, 0, [tx - 4.8, ty + 10.8, 0]);
    }
};
const poseFlak: Pose = (b, d, s) => {
    b.Turret.rotation.y = d.yaw;
    // Nobody about: up at an angle, ready for whoever comes
    s.tilt = near(s.tilt, d.alert ? THREE.MathUtils.clamp(Math.atan2(d.high - b.Arms.position.y - 12, Math.max(20, d.far)), -0.12, 1.25) : 0.42, d.dt * 5);
    b.Arms.rotation.z = s.tilt - THREE.MathUtils.clamp(b.Body.rotation.z * Math.cos(d.yaw) + b.Body.rotation.x * Math.sin(d.yaw), -0.12, 0.12);
    b.Radar.rotation.y = d.now * 0.0034 + d.luck * 6;
    b.Guns.position.x = (b.Guns.userData.x ??= b.Guns.position.x) - (d.high > 20 ? 0 : 1.6 * kick(d.shot, 80));
};
const wreckFlak: Wreck = (b, k) => {
    b.Turret.rotation.set(-0.14, k * 5 - 2.5, 0.1); b.Turret.position.y += 0.5; b.Arms.rotation.z = -0.24;
    b.Radar.rotation.set(0.9, k * 6, 0.5); b.Radar.position.y -= 1.6; b.FL.scale.setScalar(1e-3); b.Body.rotation.set(-0.11, 0, -0.06);
};

// ── The rocket launcher ─────────────────────────────────────────────────────
//
// How many are left is how many one sees. They leave one by one, the rack stands empty,
// and while it loads they come back one by one: whoever counts knows when the next salvo
// is due. Before the first one goes the rack comes up and the props go down. The West
// has six tubes in a box, the East six rails with the rockets lying on them.

const RACK: V3 = [-15, 12, 0]; // what it tips about
const racks = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, r = 3.4, front = 13.2;
    y.joint('Body', [0, 6, 0]).joint('SteerL', [front, r, -6.6]).joint('SteerR', [front, r, 6.6]);
    y.wheel('FL', [front, r, -6.6], r, 2.7, 'tyre', 'SteerL', false).wheel('FR', [front, r, 6.6], r, 2.7, 'tyre', 'SteerR', false).wheel('Mid', [-7, r, 6.7], r, 3.3, 'tyre').wheel('Rear', [-14.6, r, 6.7], r, 3.3, 'tyre');
    for (const x of [front, -7, -14.6]) y.tube('Frame', [x, r, -6.2], [x, r, 6.2], 0.55, 0.55, HUE.steel, 0, 6);
    y.box('Body', [41, 1.5, 5.4], HUE.steel, 0.1, [-0.6, 5.7, 0]).box('Body', [1.5, 1.7, 14.4], HUE.steel, 0.1, [W ? 20.2 : 21, 5.4, 0]);
    // A flat back, and what hangs under it
    y.box('Body', [23.4, 1, 14.6], C, 1, [-9.2, 7.4, 0]).box('Body', [23.8, 0.4, 15], HUE.shade, 1, [-9.2, 7.9, 0]);
    for (const s of [1, -1]) {
        y.box('Body', [15.4, 0.5, 3.2], C, 1, [-10.8, 7.1, s * 6.7]).box('Body', [3.4, 2.4, 2], HUE.olive, 0.2, [0.4, 5.6, s * 6.3]).box('Body', [0.3, 0.8, 1.1], HUE.red, 0, [-21, 7.2, s * 6.2]);
        y.box('Body', [0.4, 2.6, 3.2], HUE.dark, 0, [-18.8, 4.6, s * 6.7]);
    }
    y.put('Body', new THREE.CylinderGeometry(2.9, 2.9, 1.6, 14).rotateZ(PI / 2), HUE.rubber, 0, [1.9, 10.8, -4.2]).put('Body', new THREE.CylinderGeometry(1.5, 1.5, 1.8, 12).rotateZ(PI / 2), C, 0.8, [1.9, 10.8, -4.2]);
    y.box('Body', [1.8, 3.4, 4], HUE.olive, 0.3, [1.8, 9.8, 2.6]).box('Body', [1.8, 1, 4.2], HUE.steel, 0.1, [1.8, 11.8, 2.6]);
    if (W) {
        // An armoured cab over the front wheels, shutters half down
        y.side('Body', [[3.8, 7], [3.8, 18], [13.2, 18], [18.2, 12.2], [19.2, 6]], -6.7, 6.7, C, 1).box('Body', [9.6, 0.5, 13.8], HUE.shade, 1, [8.4, 18.2, 0]);
        for (const s of [1, -1]) y.box('Body', [0.3, 4.6, 5.4], HUE.glass, 0, [16, 15.1, s * 3.1], [0, 0, 0.71]).box('Body', [0.5, 1.3, 5.8], C, 1, [14.7, 16.9, s * 3.1], [0, 0, 0.71]);
        y.box('Body', [0.5, 5.6, 0.7], C, 1, [16.1, 15, 0], [0, 0, 0.71]).box('Body', [0.4, 2.2, 7.6], HUE.dark, 0, [19, 8.9, 0], [0, 0, 0.16]);
        for (let i = -2; i <= 2; i++) y.box('Body', [0.5, 2.3, 0.35], C, 1, [19.1, 8.9, i * 1.5], [0, 0, 0.16]);
        y.tube('Body', [8.2, 18.3, 2.6], [8.2, 19, 2.6], 2, 2, HUE.shade, 1, 12);
    } else {
        // An old lorry with a bonnet and round mudguards, steel plates folded up over its windows
        y.side('Body', [[3.8, 7], [3.8, 17.4], [9.2, 17.4], [11, 12.8], [11.2, 7]], -6.2, 6.2, C, 1).box('Body', [6.4, 0.6, 13], HUE.shade, 1, [6.6, 17.7, 0]);
        y.slab('Body', 6.8, [[10.8, 4.2], [20.4, 3.2], [20.4, -3.2], [10.8, -4.2]], 12.8, [[10.8, 3.8], [19.8, 2.7], [19.8, -2.7], [10.8, -3.8]], C, 1).box('Body', [0.5, 4.6, 4.8], HUE.dark, 0.1, [20.4, 9.4, 0]);
        for (let i = -2; i <= 2; i++) y.box('Body', [0.4, 4.6, 0.35], HUE.bright, 0, [20.6, 9.4, i]);
        for (const s of [1, -1]) {
            for (let k = 0; k < 5; k++) { const a = PI * (0.1 + 0.2 * k); y.box('Body', [3.1, 0.5, 3.2], C, 1, [front + Math.cos(a) * 4.6, r + 0.3 + Math.sin(a) * 4.6, s * 6.5], [0, 0, a - PI / 2]); }
            y.box('Body', [0.3, 3.6, 4.6], HUE.glass, 0, [10.2, 15.2, s * 2.8], [0, 0, 0.37]).box('Body', [3.4, 0.4, 5], C, 1, [11.4, 17.7, s * 2.9], [0, 0, 0.12]);
        }
    }
    for (const s of [1, -1]) {
        const z = s * (W ? 6.75 : 6.25);
        y.box('Body', [W ? 4.4 : 3.2, 3.2, 0.2], HUE.glass, 0, [W ? 9.6 : 7, 15.1, z]).box('Body', [0.25, 8, 0.15], HUE.dark, 0, [W ? 6.4 : 5, 12, z]).box('Body', [1.3, 0.4, 0.3], HUE.steel, 0, [W ? 7.6 : 6.2, 12, z]).box('Body', [3.4, 0.5, 1.6], HUE.steel, 0, [W ? 8.4 : 6.6, 5.8, s * 7]);
        y.tube('Body', [W ? 18.4 : 18.6, W ? 9.6 : 10.8, s * (W ? 5.3 : 4.4)], [W ? 19.5 : 19.8, W ? 9.6 : 10.8, s * (W ? 5.3 : 4.4)], 1, 1, HUE.lamp, GLOW, 10).box('Body', [0.4, 2, 1.3], HUE.dark, 0, [W ? 16 : 11.6, 14.4, s * 8.1]).tube('Body', [W ? 15.6 : 11, 13.6, s * 6], [W ? 16 : 11.6, 14, s * 8.1], 0.2, 0.2, HUE.steel, 0, 4);
    }
    y.joint('Aerial', [4.4, 18, W ? -5 : -4.6], 'Body').tube('Aerial', [4.4, 18, W ? -5 : -4.6], [4.4, 28, W ? -5 : -4.6], 0.18, 0.08, HUE.dark, 0, 4);
    // The props at the back, drawn as they stand on the ground
    y.joint('Props', [-19.4, 6, 0], 'Body');
    for (const s of [1, -1]) y.tube('Props', [-19.6, 8.6, s * 5], [-19.6, 0.8, s * 5], 0.6, 0.6, HUE.bright, 0, 8).box('Props', [3, 0.6, 2.8], HUE.steel, 0.2, [-19.6, 0.5, s * 5]).box('Body', [1.8, 3.4, 1.8], HUE.steel, 0.2, [-19.6, 7, s * 5]);
    // The ring, the two arms it hangs between, and the ram that lifts it
    const T = 'Turret', K = 'Rack', [px, py] = RACK;
    y.joint(T, [-9, 8, 0], 'Body').put(T, new THREE.CylinderGeometry(6.2, 6.6, 1.2, 20), HUE.steel, 0.2, [-9, 8.5, 0]);
    for (const s of [1, -1]) y.side(T, [[px - 3, 9], [px - 1.2, py + 1], [px + 1.2, py + 1], [px + 6, 9]], s * 3.4 - 0.5, s * 3.4 + 0.5, C, 1);
    y.tube(T, [px, py, -4.4], [px, py, 4.4], 0.8, 0.8, HUE.bright, 0, 9).joint('Ram', [px + 10, 9.4, 0], T).tube('Ram', [px + 10, 9.4, 0], [px + 10, 11.4, 0], 0.9, 0.9, HUE.steel, 0, 8).tube('Ram', [px + 10, 11.3, 0], [px + 10, 13.4, 0], 0.55, 0.55, HUE.bright, 0, 8);
    y.joint(K, RACK, T);
    if (W) {
        // Two rows of three in a box with bands round it
        const y0 = py + 4.7, far = 4.2, back = -18.6;
        y.box(K, [far - back, 8.2, 12.6], C, 1, [(far + back) / 2, y0, 0]).box(K, [20, 1, 6], HUE.steel, 0.2, [-7.4, py + 0.3, 0]);
        for (const x of [back + 0.6, -11, -3.4, far - 0.6]) y.box(K, [0.9, 8.8, 13.2], HUE.shade, 1, [x, y0, 0]);
        for (const s of [1, -1]) y.box(K, [3, 1.2, 0.2], HUE.gold, 0, [-7.2, y0 + 2.2, s * 6.35]);
        [[2, -4], [-2, 4], [2, 4], [-2, -4], [2, 0], [-2, 0]].forEach(([h, z], i) => {
            y.tube(K, [far, y0 + h, z], [far + 0.5, y0 + h, z], 1.75, 1.75, HUE.steel, 0, 14).tube(K, [far + 0.4, y0 + h, z], [far + 0.56, y0 + h, z], 1.45, 1.45, '#0a0a0a', 0, 14).tube(K, [back - 0.06, y0 + h, z], [back + 0.4, y0 + h, z], 1.5, 1.5, '#0a0a0a', 0, 14);
            y.joint('R' + i, [far + 0.5, y0 + h, z], K).tube('R' + i, [far + 0.5, y0 + h, z], [far + 1.3, y0 + h, z], 1.15, 1.15, HUE.white, 0, 12).tube('R' + i, [far + 1.3, y0 + h, z], [far + 4, y0 + h, z], 1.15, 0.1, HUE.red, 0, 12).tip(K, [far + 3, y0 + h, z]);
        });
    } else {
        // Six rails side by side, each with a rocket lying on it
        const y0 = py + 2.2;
        for (const x of [-18, -10, -2, 3]) y.box(K, [0.9, 0.9, 13.4], HUE.steel, 0.3, [x, y0 - 0.6, 0]);
        for (const s of [1, -1]) y.box(K, [24, 1.1, 0.9], C, 1, [-7.4, y0 - 1.3, s * 3.2]);
        [-5.75, 5.75, -3.45, 3.45, -1.15, 1.15].forEach((z, i) => {
            y.box(K, [25, 0.5, 0.9], C, 1, [-7.3, y0 + 0.3, z]).box(K, [25, 1, 0.35], HUE.steel, 0.4, [-7.3, y0 - 0.2, z]);
            const R = 'R' + i, h = y0 + 1.5;
            y.joint(R, [-7, h, z], K).tube(R, [-17, h, z], [1.4, h, z], 0.95, 0.95, HUE.white, 0, 10).tube(R, [1.4, h, z], [5, h, z], 0.95, 0.08, HUE.red, 0, 10).tube(R, [-2.2, h, z], [-1.2, h, z], 1, 1, C, 1, 10).tube(R, [-17.6, h, z], [-17, h, z], 0.6, 0.9, HUE.dark, 0, 8).tip(K, [4, h, z]);
            for (const a of [PI / 4, -PI / 4]) y.box(R, [2.6, 2.9, 0.14], HUE.steel, 0, [-15.4, h, z], [a, 0, 0]);
        });
    }
};
const poseRacks: Pose = (b, d, s) => {
    const up = near(s.tilt, d.alert ? rocketRise(Math.max(ROCKETS.near, d.far)) : 0.03, d.dt * 8), full = ROCKETS.salvo;
    s.tilt = up;
    b.Turret.rotation.y = d.yaw;
    b.Rack.rotation.z = up + 0.04 * kick(d.shot, 110) - THREE.MathUtils.clamp(b.Body.rotation.z * Math.cos(d.yaw), -0.1, 0.1);
    // The ram reaches from the ring to the rack's belly, however high that is
    const ax = 10 * Math.cos(up) - 10, ay = 10 * Math.sin(up) + RACK[1] - 9.4;
    b.Ram.rotation.z = Math.atan2(ay, ax) - PI / 2; b.Ram.scale.y = Math.hypot(ax, ay) / 4;
    const there = d.salvo ?? (d.charge >= 1 ? full : Math.floor(full * smooth(0.3, 0.97, d.charge)));
    for (let i = 0; i < full; i++) b['R' + i].scale.setScalar(i < there ? near(b['R' + i].scale.x, 1, d.dt * 12) : 1e-3);
    s.set = near(s.set, d.alert && Math.abs(d.speed) < 3 ? 1 : 0, d.dt * 5);
    b.Props.position.y = (b.Props.userData.y ??= b.Props.position.y) + 3.4 * (1 - s.set);
    whip(b.Aerial, d, s);
};
const wreckRacks: Wreck = (b, k) => {
    b.Turret.rotation.set(0.1, k * 2.4 - 1.2, 0.06); b.Rack.rotation.set(0.16, 0, 0.2 + k * 0.3); b.Ram.scale.setScalar(1e-3);
    for (let i = 0; i < ROCKETS.salvo; i++) if ((i + Math.floor(k * 7)) % 3) b['R' + i].scale.setScalar(1e-3); else b['R' + i].rotation.set(0, 0.2 * (k - 0.5), 0.1 * k);
    b.FR.scale.setScalar(1e-3); b.Body.rotation.set(0.11, 0, -0.07); b.SteerL.rotation.y = 0.5; b.Aerial.rotation.z = 0.9;
};

// ── The Tesla coil ──────────────────────────────────────────────────────────
//
// It takes two seconds to fill, and one sees it fill: the rings up its neck light one
// after the other, sparks crawl over it when it is full, and with the bolt all of it
// goes dark.

const BOLT = '#4ab8ff', COPPER = '#b5642e';
const coil = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, cx = W ? 1.6 : 2.4, deck = 9.4;
    y.joint('Body', [0, 6, 0]);
    const road = W ? [-10.4, -5.2, 0, 5.2, 10.4] : [-11, -6.6, -2.2, 2.2, 6.6, 11], r = W ? 2.5 : 2.1, low = r + 1.35;
    road.forEach((x, i) => y.wheel('Road' + i, [x, low, 8.8], r, 3, 'road'));
    y.wheel('Cog', [-15, 6, 8.8], 2.1, 2.8, 'cog').wheel('Idler', [15, 5.8, 8.8], 1.9, 2.8, 'road');
    for (const s of [1, -1]) y.track(s * 8.8, 4.2, [{ x: -15, y: 6, r: 2.6 }, { x: 15, y: 5.8, r: 2.4 }, { x: road[road.length - 1], y: low, r: r + 0.5 }, { x: road[0], y: low, r: r + 0.5 }]);
    y.side('Body', [[-16.8, 8.4], [-15.6, 3], [12.4, 3], [17.4, 6.6], [16.6, 8.4]], -6.4, 6.4, C, 1).side('Body', [[-17, deck], [-17, 8.1], [15.8, 8.1], [17.4, 8.3], [11.4, deck]], -11, 11, C, 1);
    for (const s of [1, -1]) y.box('Body', [0.5, 1.1, 1.8], HUE.lamp, GLOW, [16.6, 7.6, s * 5]).box('Body', [0.3, 0.8, 1.4], HUE.red, 0, [-17.2, 8.7, s * 9]).box('Body', [6, 1.6, 2.6], C, 0.9, [9.4, deck + 0.7, s * 8.6]);
    y.box('Body', [0.4, 1.2, 5], HUE.glass, 0, [12.8, 9.1, 0], [0, 0, 0.9]);
    // The generator behind it, its fan, and what carries the current forward
    y.box('Body', [8, W ? 6.4 : 5.4, W ? 13 : 15], C, 1, [-12, deck + (W ? 3.2 : 2.7), 0]);
    for (let i = 0; i < 5; i++) y.box('Body', [0.3, 3.6, 1.2], HUE.dark, 0, [-16.1, deck + 3, -4.4 + i * 2.2]);
    const top = deck + (W ? 6.5 : 5.5);
    y.put('Body', new THREE.CylinderGeometry(3, 3.2, 0.7, 16, 1, true), HUE.shade, 1, [-12, top + 0.2, 0]).put('Body', new THREE.CylinderGeometry(2.8, 2.8, 0.1, 14), '#0a0a0a', 0, [-12, top + 0.05, 0]).joint('Fan', [-12, top + 0.3, 0], 'Body');
    for (let i = 0; i < 4; i++) y.box('Fan', [2.7, 0.12, 0.9], HUE.bright, 0, [-12 + Math.cos(i * PI / 2) * 1.4, top + 0.3, Math.sin(i * PI / 2) * 1.4], [0.3, -i * PI / 2, 0]);
    for (const s of [1, -1]) y.tube('Body', [-8.4, deck + 4, s * 4], [cx - 6.4, deck + 4.6, s * 3.6], 0.7, 0.7, HUE.rubber, 0, 7).tube('Body', [cx - 6.4, deck + 4.6, s * 3.6], [cx - 3.6, deck + 1.6, s * 2.6], 0.7, 0.7, HUE.rubber, 0, 7);
    const ring = (joint: string, h: number, R: number, thick: number, hue: string, coat: number) => y.put(joint, new THREE.TorusGeometry(R, thick, 7, 20).rotateX(PI / 2), hue, coat, [cx, h, 0]);
    const crown = W ? 31 : 30;
    if (W) {
        // Copper wound round a pole, a ring of bright steel on top
        y.put('Body', new THREE.CylinderGeometry(5.4, 6.4, 2, 18), HUE.steel, 0.3, [cx, deck + 1, 0]).tube('Body', [cx, deck + 2, 0], [cx, crown - 1.4, 0], 2.1, 1.5, COPPER, 0, 12);
        for (let i = 0; i < 9; i++) ring('Body', deck + 3 + i * 1.9, 2.3 - i * 0.05, 0.4, '#8e4a20', 0);
        ring('Body', crown, 5, 1.7, HUE.bright, 0.35).put('Body', new THREE.CylinderGeometry(5, 5, 0.5, 18), HUE.bright, 0.35, [cx, crown, 0]);
        for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; y.tube('Body', [cx + Math.cos(a) * 6, deck, Math.sin(a) * 6], [cx + Math.cos(a) * 3.4, deck + 9, Math.sin(a) * 3.4], 0.4, 0.3, C, 0.9, 6); }
    } else {
        // Three bells of brown china, one on the other, a ball on top and claws round it
        for (let i = 0; i < 3; i++) { const h = deck + 1 + i * 5.4; for (let k = 0; k < 3; k++) y.put('Body', new THREE.CylinderGeometry(3 - i * 0.4 - k * 0.3, 4.6 - i * 0.5 - k * 0.4, 1.5, 16), '#7a3b22', 0, [cx, h + 0.75 + k * 1.5, 0]); }
        y.tube('Body', [cx, deck + 16, 0], [cx, crown - 2, 0], 1.2, 1, HUE.bright, 0, 10).ball('Body', [3.4, 3.4, 3.4], HUE.bright, 0.35, [cx, crown, 0]);
        for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, at = (R: number, h: number): V3 => [cx + Math.cos(a) * R, h, Math.sin(a) * R]; y.tube('Body', at(6, deck), at(8, deck + 9), 0.8, 0.6, C, 1, 8).tube('Body', at(8, deck + 9), at(6.4, deck + 17), 0.6, 0.35, C, 1, 8).ball('Body', [0.9, 0.9, 0.9], HUE.bright, 0, at(6.3, deck + 17.4)); }
    }
    for (let i = 0; i < 5; i++) { const h = W ? deck + 4 + i * 3.5 : deck + 3.4 + i * 3; y.joint('Ring' + i, [cx, h, 0], 'Body'); ring('Ring' + i, h, W ? 3.3 - i * 0.1 : 5 - i * 0.45, 0.42, BOLT, GLOW); }
    y.joint('Core', [cx, crown, 0], 'Body').ball('Core', W ? [2.4, 1.6, 2.4] : [3.9, 3.9, 3.9], BOLT, GLOW, [cx, crown + (W ? 1 : 0), 0]);
    // Sparks from the top, each a crooked line. They come and go on joints of their own
    const crooked: [number, number][][] = [[[4, 0], [7.4, 1.6], [8, -3], [10.6, -5], [8.8, -10], [10, -19]], [[4, 1], [6, 4.4], [9.4, 3.4], [11, 6.6], [13.6, 5.2]], [[3.6, -1], [6.6, -3.4], [5.4, -7], [8.4, -10.6], [6.6, -13]]];
    crooked.forEach((line, i) => {
        y.joint('Arc' + i, [cx, crown, 0], 'Body');
        for (let k = 0; k + 1 < line.length; k++) y.tube('Arc' + i, [cx + line[k][0], crown + line[k][1], (k % 2) * 1.2], [cx + line[k + 1][0], crown + line[k + 1][1], ((k + 1) % 2) * 1.2], 0.26, 0.2, '#dff5ff', GLOW, 4);
    });
};
const poseCoil: Pose = (b, d, s) => {
    const c = d.charge, full = c > 0.97;
    for (let i = 0; i < 5; i++) { const k = smooth(i / 5, i / 5 + 0.14, c); b['Ring' + i].scale.setScalar(k > 0.02 ? 0.8 + 0.2 * k + (full ? 0.05 * Math.sin(d.now * 0.02 - i) : 0) : 1e-3); }
    b.Core.scale.setScalar(0.3 + 0.7 * c + (full ? 0.08 * Math.sin(d.now * 0.031 + d.luck * 7) : 0));
    // Now this one, now that one, and most of the time none
    const beat = Math.floor(d.now / 70);
    for (let i = 0; i < 3; i++) {
        const n = Math.abs(Math.sin((beat * 3 + i) * 12.9898 + d.luck * 78) * 43758.5) % 1, on = n < (full ? 0.34 : 0.1 * c);
        b['Arc' + i].scale.setScalar(on ? 1 : 1e-3);
        if (on) b['Arc' + i].rotation.y = n * 97;
    }
    b.Fan.rotation.y = s.fan += d.dt * (4 + 22 * (1 - c)); // it works hardest right after the bolt
};
const wreckCoil: Wreck = (b, k) => {
    for (const n of ['Core', 'Ring0', 'Ring1', 'Ring2', 'Ring3', 'Ring4', 'Arc0', 'Arc1', 'Arc2']) b[n].scale.setScalar(1e-3);
    b.Body.rotation.set(0.14, 0, -0.09 - k * 0.05);
};

// ── The bunker ──────────────────────────────────────────────────────────────
//
// It is poured, not dropped. So first there are planks, a mixer and a wall that grows
// between them; then the roof is lowered on, the planks come off and the gun comes up.
// Through the slit one sees who is in it, one rifle for every man.

const WALL = '#8d8a80';
const SITE = 17;
const pillbox = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat;
    y.joint('Walls', [0, 0, 0]).joint('Roof', [0, 11, 0]).joint('Planks', [0, 0, 0]).joint('Mixer', [-21, 7.4, 13], 'Planks').joint('Flag', [-13, 0, W ? -11 : -9]);
    const slit = 6.6, top = 11;
    // What it stands on, and round it the bags
    const bag = (x: number, h: number, z: number, a: number, k = 1) => y.put('Frame', new THREE.SphereGeometry(1, 8, 5), k > 0.95 ? '#86704e' : '#76623f', 0.12, [x, h, z], [0, a, 0], [2 * k, 1.15 * k, 3.1 * k]);
    for (let i = -3; i <= 3; i++) { const a = i * 0.32, R = 24.5; bag(Math.cos(a) * R - 1, 1, Math.sin(a) * R, -a); if (i < 3) bag(Math.cos(a + 0.16) * R - 1.2, 2.9, Math.sin(a + 0.16) * R, -a - 0.16, 0.94); }
    if (W) {
        // Slanted walls and corners, so that what hits it glances off
        const out = (k: number, d = 0): [number, number][] => [[18, 7.5], [11, 15.5], [-16, 15.5], [-16, -15.5], [11, -15.5], [18, -7.5]].map(([x, z]) => [x * k - d, z * k]);
        y.slab('Walls', 0, out(1.05), slit, out(0.97), WALL, 0.22).slab('Walls', slit, out(0.86), slit + 2.4, out(0.85), '#14130f', 0).slab('Walls', slit + 2.4, out(0.94), top, out(0.91), WALL, 0.22);
        y.slab('Walls', slit - 1.7, out(0.99), slit - 0.2, out(0.985), C, 1);
        for (const [x, z] of out(0.9)) y.box('Walls', [2.2, 2.6, 2.2], WALL, 0.22, [x, slit + 1.2, z]);
        y.slab('Roof', top, out(1), top + 1.5, out(0.97), WALL, 0.22).slab('Roof', top + 1.5, out(0.8, 0.5), top + 2.1, out(0.77, 0.5), C, 1);
    } else {
        // Round, low, with a net thrown over it
        const drum = (joint: string, R0: number, R1: number, h0: number, h1: number, hue: string, coat: number) => y.put(joint, new THREE.CylinderGeometry(R1, R0, h1 - h0, 22), hue, coat, [0, (h0 + h1) / 2, 0]);
        drum('Walls', 18.6, 17, 0, slit, WALL, 0.22); drum('Walls', 15, 15, slit, slit + 2.4, '#14130f', 0); drum('Walls', 16.4, 16, slit + 2.4, top, WALL, 0.22); drum('Walls', 17.35, 17.15, slit - 1.8, slit - 0.3, C, 1);
        for (let i = 0; i < 9; i++) { const a = PI / 9 + i / 9 * PI * 2; y.box('Walls', [2, 2.6, 1.7], WALL, 0.22, [Math.cos(a) * 15.8, slit + 1.2, Math.sin(a) * 15.8], [0, -a, 0]); }
        drum('Roof', 17.2, 16.4, top, top + 1.4, WALL, 0.22);
        y.put('Roof', new THREE.SphereGeometry(1, 22, 5, 0, PI * 2, 0, PI / 2), WALL, 0.22, [0, top + 1.3, 0], [0, 0, 0], [15, 2.6, 15]);
        for (let i = 0; i < 16; i++) { const a = i * 2.4, R = 6 + (i * 5.3) % 9; y.box('Roof', [3.4, 0.4, 2.2], i % 3 ? HUE.olive : C, i % 3 ? 0.25 : 1, [Math.cos(a) * R, top + 1.35 + 2.6 * Math.sqrt(1 - (R / 15.4) ** 2), Math.sin(a) * R], [0, -a, -0.02 * R]); }
    }
    // The way in, at the back
    y.box('Walls', [1.4, 7.4, 5.6], HUE.shade, 1, [-16.4, 3.7, 4]).box('Walls', [0.4, 0.7, 1.6], HUE.steel, 0, [-17.3, 4, 5.4]).box('Walls', [3, 1, 7.6], WALL, 0.22, [-17, 8, 4]);
    // The gun up on it
    const gy = top + (W ? 4.6 : 5.4);
    y.joint('Turret', [1, top + 1.6, 0], 'Roof').joint('Gun', [4, gy, 0], 'Turret').joint('Barrel', [5, gy, 0], 'Gun');
    y.put('Turret', new THREE.CylinderGeometry(6.6, 6.9, 0.8, 18), HUE.dark, 0.2, [1, top + (W ? 2.2 : 3.6), 0]);
    if (W) y.slab('Turret', top + 2.5, [[8, 3], [4, 5.8], [-4.6, 5.4], [-4.6, -5.4], [4, -5.8], [8, -3]], top + 7, [[5.4, 2.2], [2.6, 4.2], [-3.6, 4], [-3.6, -4], [2.6, -4.2], [5.4, -2.2]], C, 1).box('Turret', [2, 0.9, 2], HUE.steel, 0.4, [-0.6, top + 7.4, 2]);
    else y.put('Turret', new THREE.SphereGeometry(1, 18, 7, 0, PI * 2, 0, PI / 2), C, 1, [1, top + 3.6, 0], [0, 0, 0], [6.6, 4.6, 6.4]).put('Turret', new THREE.CylinderGeometry(1.5, 1.6, 0.7, 12), HUE.steel, 0.4, [-1, top + 8.1, 0]);
    y.box('Gun', [2.4, 2.4, 3], HUE.steel, 0.3, [6.6, gy, 0]).tube('Barrel', [7, gy, 0], [20, gy, 0], 0.95, 0.7, HUE.steel, 0.3, 10).tube('Barrel', [7, gy, 0], [12, gy, 0], 1.35, 1.2, C, 1, 10).tube('Barrel', [19.4, gy, 0], [21.4, gy, 0], 1.15, 1.15, HUE.dark, 0, 10);
    y.tip('Barrel', [22, gy, 0]);
    // Four of them can man it
    ([[12.4, -3.4, 0.2], [12.4, 3.6, -0.2], [5, 12.4, -1.1], [5, -12.4, 1.1]] as const).forEach(([x, z, a], i) => {
        const at: V3 = [x, slit + 0.2, z], n = 'Man' + i, cos = Math.cos(a), sin = -Math.sin(a), ahead = (k: number, h: number): V3 => [x + cos * k, slit + h, z + sin * k];
        y.joint(n, at).ball(n, [1.05, 1.25, 1.05], HUE.skin, 0, ahead(0, 0.9)).put(n, new THREE.SphereGeometry(1, 10, 5, 0, PI * 2, 0, PI / 2), C, 1, ahead(0, 1.1), [0, 0, 0], [1.5, 1.3, 1.5]).tube(n, ahead(-1, 0.5), ahead(7.2, 0.7), 0.42, 0.24, HUE.dark, 0, 6).tip(n, ahead(7.6, 0.7), true);
    });
    // The site
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, x = Math.cos(a) * 20.5, z = Math.sin(a) * 18.4; y.box('Planks', [0.7, 8 + (i * 7) % 5, 6.6], i % 2 ? HUE.wood : '#8d6238', 0, [x, 5, z], [0, -Math.atan2(z, x), 0]); }
    for (const [x, z] of [[SITE, SITE - 1], [SITE, 1 - SITE], [-SITE, SITE - 1], [-SITE, 1 - SITE]]) y.tube('Planks', [x, 0, z], [x, 19, z], 0.45, 0.45, HUE.gold, 0, 6);
    for (const s of [1, -1]) y.tube('Planks', [-SITE, 17, s * 16], [SITE, 17, s * 16], 0.35, 0.35, HUE.gold, 0, 5).tube('Planks', [s * SITE, 13, -16], [s * SITE, 13, 16], 0.35, 0.35, HUE.gold, 0, 5);
    y.box('Planks', [0.6, 5, 6], HUE.steel, 0, [-21, 3, 13]).tube('Planks', [-24, 1.6, 13], [-18, 1.6, 13], 0.4, 0.4, HUE.steel, 0, 6).put('Planks', new THREE.ConeGeometry(5, 3.6, 12), '#b9a476', 0, [-22, 1.8, 3]);
    y.put('Mixer', new THREE.CylinderGeometry(1.6, 3.2, 4.4, 9), HUE.gold, 0.3, [-21, 9.4, 13], [0, 0, 0]).put('Mixer', new THREE.CylinderGeometry(3.2, 1.8, 2.6, 9), HUE.gold, 0.3, [-21, 5.9, 13]).box('Mixer', [0.4, 4, 1], HUE.dark, 0, [-18.1, 8.4, 13]);
    // Whose it is
    const fz = W ? -11 : -9;
    y.tube('Flag', [-13, 0, fz], [-13, 28, fz], 0.4, 0.3, HUE.steel, 0, 6);
    for (let i = 0; i < 3; i++) y.joint('Cloth' + i, [-13 + i * 2.8, 25, fz], i ? 'Cloth' + (i - 1) : 'Flag').box('Cloth' + i, [2.9, 4.8, 0.3], C, 1, [-11.6 + i * 2.8, 25, fz]);
};
const posePillbox: Pose = (b, d, s) => {
    const k = d.built, done = k >= 1;
    if (s.set === 0 && done && d.now - s.gate > 1e6) s.set = 1; // it stood there before anybody looked
    if (!done) s.gate = d.now;
    s.set = done ? near(s.set, 1, d.dt * 3) : 0.001;
    b.Walls.scale.set(1, Math.max(0.05, smooth(0, 0.82, k)), 1);
    b.Roof.scale.setScalar(k > 0.82 ? 1 : 1e-3);
    b.Roof.position.y = 11 + 12 * (1 - smooth(0.82, 0.96, k));
    b.Planks.scale.set(1, done ? Math.max(1e-3, 1 - 1.4 * s.set) : 1, 1);
    if (done && s.set > 0.7) b.Planks.scale.setScalar(1e-3);
    b.Mixer.rotation.set(0.5, d.now * 0.005, 0);
    const up = smooth(0.2, 1, s.set);
    b.Turret.scale.setScalar(Math.max(1e-3, up)); b.Turret.position.y = (b.Turret.userData.y ??= b.Turret.position.y) - 4 * (1 - up);
    b.Turret.rotation.y = d.yaw;
    b.Barrel.position.x = (b.Barrel.userData.x ??= b.Barrel.position.x) - 2.2 * kick(d.shot, 130);
    for (let i = 0; i < 4; i++) {
        const m = b['Man' + i], in_ = done && i < d.load, home = (m.userData.x ??= m.position.x);
        m.scale.setScalar(in_ ? 1 : 1e-3);
        m.position.x = home - 0.7 * kick((d.shot + 9e3 - i * 90) % 9e3, 60) * (d.alert ? 1 : 0);
        m.rotation.y = 0.16 * Math.sin(d.now * 0.0009 + i * 2.1 + d.luck * 9);
    }
    b.Flag.scale.setScalar(done ? Math.max(1e-3, up) : 1e-3);
    for (let i = 0; i < 3; i++) b['Cloth' + i].rotation.y = (0.16 + i * 0.12) * Math.sin(d.now * 0.004 - i * 0.9 + d.luck * 6);
};
const wreckPillbox: Wreck = (b, k) => {
    b.Planks.scale.setScalar(1e-3); b.Roof.rotation.set(0.2, 0, -0.16); b.Roof.position.y -= 3; b.Turret.rotation.set(0.2, k * 5, 0.2);
    for (let i = 0; i < 4; i++) b['Man' + i].scale.setScalar(1e-3);
};

// ── The gunboat ─────────────────────────────────────────────────────────────
//
// It lies at anchor and rides the river. When its gun goes off, the whole boat leans
// away from the shot, because water gives.

const boat = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, dk = 3.6;
    type Ring = [number, number][];
    const hull: Ring = W ? [[18.5, 0], [12, 4.2], [4, 5.8], [-15, 5.8], [-16.6, 4.6], [-16.6, -4.6], [-15, -5.8], [4, -5.8], [12, -4.2]]
        : [[17, 1.8], [13.5, 5], [6, 6.4], [-13, 6.4], [-17, 3.6], [-17, -3.6], [-13, -6.4], [6, -6.4], [13.5, -5], [17, -1.8]];
    const sized = (r: Ring, a: number, b: number, d = 0): Ring => r.map(([x, z]) => [x * a + d, z * b]);
    y.joint('Foam', [0, 0, 0]).joint('Hull', [0, 0, 0]);
    y.slab('Foam', -0.5, sized(hull, 1.07, 1.2), 0.12, sized(hull, 1.03, 1.1), '#dcebee', 0);
    y.slab('Hull', -2.4, sized(hull, 0.82, 0.7, -1), 0.8, sized(hull, 0.95, 0.94), W ? '#7a2f28' : HUE.shade, W ? 0 : 0.5).slab('Hull', 0.8, sized(hull, 0.95, 0.94), dk, hull, C, 1);
    y.slab('Hull', dk, hull, dk + 0.7, sized(hull, 0.995, 0.99), HUE.steel, 0.4).slab('Hull', dk + 0.6, sized(hull, 0.93, 0.86), dk + 0.8, sized(hull, 0.93, 0.86), W ? '#5b6068' : HUE.wood, W ? 0.15 : 0);
    const f = dk + 0.8;
    // Old tyres to come alongside, and the chain it hangs on
    for (const s of [1, -1]) for (const x of [-10, -3, 3.5]) y.put('Hull', new THREE.TorusGeometry(1.25, 0.5, 6, 12), HUE.dark, 0, [x, 2, s * (W ? 5.9 : 6.5)]);
    y.tube('Hull', [W ? 17 : 16.4, dk + 0.4, 0.8], [W ? 21 : 20.5, -1.6, 2.2], 0.28, 0.28, HUE.steel, 0, 5).box('Hull', [1.6, 1, 2.4], HUE.steel, 0, [13.4, f + 0.4, 0]);
    // The gun on the foredeck
    const tx = W ? 7 : 6.4, gy = f + (W ? 3 : 2.9);
    y.joint('Turret', [tx, f, 0], 'Hull').joint('Gun', [tx + 2.4, gy, 0], 'Turret').joint('Barrel', [tx + 3, gy, 0], 'Gun');
    y.put('Turret', new THREE.CylinderGeometry(3.9, 4.1, 0.8, 16), HUE.dark, 0.2, [tx, f + 0.3, 0]);
    if (W) y.slab('Turret', f + 0.7, [[tx + 4.2, 1.6], [tx + 1.5, 3.4], [tx - 3.4, 3.2], [tx - 3.4, -3.2], [tx + 1.5, -3.4], [tx + 4.2, -1.6]], f + 4.6, [[tx + 2, 1.1], [tx + 0.4, 2.4], [tx - 2.8, 2.3], [tx - 2.8, -2.3], [tx + 0.4, -2.4], [tx + 2, -1.1]], C, 1);
    else y.put('Turret', new THREE.CylinderGeometry(3, 3.9, 3.4, 14), C, 1, [tx, f + 2.4, 0]).put('Turret', new THREE.CylinderGeometry(1.4, 1.4, 0.7, 10), HUE.steel, 0.4, [tx - 1, f + 4.4, 0.9]).box('Turret', [2.4, 2, 3.4], C, 0.9, [tx + 2.6, gy, 0]);
    y.box('Gun', [1.4, 1.7, 1.7], HUE.steel, 0.3, [tx + 3.4, gy, 0]).tube('Barrel', [tx + 3, gy, 0], [tx + 13, gy, 0], 0.75, 0.55, HUE.steel, 0.3, 10).tube('Barrel', [tx + 3, gy, 0], [tx + 7, gy, 0], 1.05, 0.95, C, 1, 10).tube('Barrel', [tx + 12.6, gy, 0], [tx + 14.2, gy, 0], 0.85, 0.85, HUE.dark, 0, 10);
    y.tip('Barrel', [tx + 14.6, gy, 0]);
    // The wheelhouse
    if (W) {
        const house = (a: number, b: number, k: number): Ring => [[1.6 * k, a], [0, b], [-8, b], [-8, -b], [0, -b], [1.6 * k, -a]];
        y.slab('Hull', f, house(3, 4.2, 1), f + 3, house(2.8, 4, 0.6), C, 1).slab('Hull', f + 3, house(2.6, 3.7, 0.4), f + 4.7, house(2.3, 3.4, -0.6), HUE.glass, 0).slab('Hull', f + 4.7, house(2.8, 3.9, 0.2), f + 5.5, house(2.5, 3.5, 0), C, 1);
        for (const [x, z] of [[-0.4, 3.5], [-0.4, -3.5], [-4, 3.6], [-4, -3.6], [-7.7, 3.6], [-7.7, -3.6]]) y.box('Hull', [0.7, 1.8, 0.4], C, 1, [x, f + 3.9, z]);
        y.tube('Hull', [-6, f + 5, 0], [-6, f + 12, 0], 0.5, 0.3, HUE.steel, 0, 6).box('Hull', [0.4, 0.4, 5], HUE.steel, 0, [-6, f + 9.5, 0]).ball('Hull', [1.5, 1.5, 1.5], '#d9dde0', 0, [-2.6, f + 6.4, 1.6]);
        y.joint('Fan', [-6, f + 12.3, 0], 'Hull').box('Fan', [0.8, 1.2, 5.4], '#d9dde0', 0, [-6, f + 12.3, 0]).box('Fan', [0.5, 0.5, 5], HUE.dark, 0, [-5.5, f + 12.3, 0]);
    } else {
        y.box('Hull', [7, 3.6, 7.6], HUE.wood, 0.15, [-4.6, f + 1.8, 0]).box('Hull', [7.2, 1.5, 7.8], HUE.glass, 0, [-4.4, f + 3.4, 0]);
        for (const x of [-8.1, -4.6, -0.9]) for (const s of [1, -1]) y.box('Hull', [0.7, 2, 0.5], HUE.wood, 0.15, [x, f + 3.4, s * 3.8]);
        y.box('Hull', [8.6, 0.7, 9.2], C, 1, [-4.6, f + 4.5, 0], [0, 0, 0.05]).tube('Hull', [-9.8, f, 2.4], [-9.8, f + 7.6, 2.4], 1, 0.9, HUE.dark, 0, 10).tube('Hull', [-9.8, f + 6, 2.4], [-9.8, f + 7, 2.4], 1.15, 1.15, C, 1, 10);
        for (const s of [1, -1]) for (let i = 0; i < 4; i++) y.ball('Hull', [1.6, 0.75, 0.9], '#86704e', 0.1, [-1 - i * 2.4, f + 0.6 + (i % 2) * 0.2, s * 4.7]);
        y.tube('Hull', [-2.4, f + 4.6, -2.6], [-2.4, f + 10, -2.6], 0.35, 0.25, HUE.steel, 0, 6);
        y.joint('Fan', [-2.4, f + 10, -2.6], 'Hull').put('Fan', new THREE.CylinderGeometry(1.5, 1, 1.2, 10), HUE.steel, 0, [-1.8, f + 10, -2.6], [0, 0, -PI / 2]).box('Fan', [0.3, 1.6, 1.6], HUE.lamp, GLOW, [-1.1, f + 10, -2.6]);
    }
    // Somebody at the stern gun
    y.joint('Aft', [-12.6, f, 0], 'Hull').tube('Aft', [-12.6, f, 0], [-12.6, f + 2.6, 0], 0.7, 0.45, HUE.steel, 0, 8).box('Aft', [0.5, 2.6, 3.6], C, 1, [-13.6, f + 3.2, 0]);
    for (const s of W ? [0] : [0.7, -0.7]) y.tube('Aft', [-12.4, f + 3.2, s], [-19, f + 3.6, s], 0.34, 0.22, HUE.dark, 0, 6);
    y.joint('Mate', [-10.9, f + 3.8, 0], 'Aft').crew('Mate', [-10.9, f + 3.8, 0], W ? 'helmet' : 'cap', 1.05);
    // The colours
    y.joint('Flag', [-16, f, 0], 'Hull').tube('Flag', [-16, dk, 0], [-17.6, f + 9, 0], 0.3, 0.22, HUE.steel, 0, 5);
    for (let i = 0; i < 3; i++) y.joint('Cloth' + i, [-17.3 - i * 2.2, f + 7, 0], i ? 'Cloth' + (i - 1) : 'Flag').box('Cloth' + i, [2.3, 3.6, 0.25], C, 1, [-18.4 - i * 2.2, f + 7, 0]);
};
const poseBoat: Pose = (b, d, s) => {
    const t = d.now * 0.001 + d.luck * 40, jolt = kick(d.shot, 420);
    b.Hull.position.y = 0.5 * Math.sin(t * 1.7);
    b.Hull.rotation.set(0.035 * Math.sin(t * 1.3) + 0.11 * Math.sin(d.yaw) * jolt, 0.03 * Math.sin(t * 0.5), 0.02 * Math.sin(t * 1.1 + 1) + 0.055 * Math.cos(d.yaw) * jolt);
    b.Foam.scale.set(1 + 0.02 * Math.sin(t * 1.7) + 0.05 * jolt, 1, 1 + 0.06 * Math.sin(t * 1.7) + 0.14 * jolt);
    b.Turret.rotation.y = d.yaw;
    b.Barrel.position.x = (b.Barrel.userData.x ??= b.Barrel.position.x) - 1.8 * kick(d.shot, 150);
    b.Fan.rotation.y = d.luck * 6 + d.now * (b.Fan.position.x < -5 ? 0.0021 : 0) + (b.Fan.position.x < -5 ? 0 : 0.9 * Math.sin(t * 0.6) - d.luck * 6);
    b.Mate.rotation.y = PI;
    // He keeps an eye on what is behind, and helps out as far as his gun swings
    b.Aft.rotation.y = d.alert ? near(b.Aft.rotation.y, Math.max(-1.3, Math.min(1.3, Math.atan2(-Math.sin(d.yaw), -Math.cos(d.yaw)))), d.dt * 1.5) : near(b.Aft.rotation.y, 0.6 * Math.sin(t * 0.4), d.dt * 0.8);
    for (let i = 0; i < 3; i++) b['Cloth' + i].rotation.y = (0.14 + i * 0.12) * Math.sin(t * 4 - i * 0.9);
};
const wreckBoat: Wreck = (b, k) => { b.Foam.scale.setScalar(1e-3); b.Turret.rotation.set(0.12, k * 5, 0.1); b.Aft.rotation.set(0.5, 1, 0); b.Fan.rotation.set(0.7, 0, 0.4); };

// ── What flies ──────────────────────────────────────────────────────────────

/** A fuselage: eight corners at every [x, middle, half height, half width], hindmost last */
const shell = (y: Yard, joint: string, rings: [number, number, number, number][], hue: string, coat: number, z = 0) => {
    const ring = ([x, cy, h, w]: [number, number, number, number]): V3[] => [[1, 0.42], [0.45, 1], [-0.45, 1], [-1, 0.42], [-1, -0.42], [-0.45, -1], [0.45, -1], [1, -0.42]].map(([a, b]) => [x, cy + b * h, z + a * w]);
    for (let i = 1; i < rings.length; i++) y.loft(joint, ring(rings[i - 1]), ring(rings[i]), hue, coat);
};
/** Eases towards `to`, the same at any frame rate */
const ease = (from: number, to: number, dt: number, rate: number) => from + (to - from) * (1 - Math.exp(-dt * rate));

// The helicopter hangs from its rotor. It puts its nose down to go anywhere, leans into
// its side-slip while it circles a target, and looks at what it shoots at.
const heli = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat;
    y.joint('Body', [0, 9, 0]).joint('Rotor', [-1, W ? 14.4 : 14.8, 0], 'Body').joint('Tail', [-22.6, W ? 11.4 : 12.4, W ? 1.5 : -1.5], 'Body').joint('Chin', [W ? 11.6 : 13, W ? 3.2 : 2.9, 0], 'Body');
    const B = 'Body', blades = W ? 4 : 5;
    if (W) {
        shell(y, B, [[16.4, 5, 0.9, 0.9], [13.4, 5.2, 2, 1.9], [7, 6, 3.2, 2.6], [-5, 6.4, 3.3, 2.7], [-9.5, 7.2, 2.1, 1.7], [-23, 9, 0.95, 0.8]], C, 1);
        // Two of them, one behind and above the other, behind flat panes
        shell(y, B, [[13, 6.6, 0.7, 1.2], [10.4, 8, 1.7, 1.55], [6, 9.2, 2.1, 1.75], [2.4, 9.6, 1.9, 1.7]], HUE.glass, 0);
        for (const [x, cy, h, w] of [[10.2, 8, 1.95, 1.72], [6.1, 9.2, 2.3, 1.95], [2.6, 9.6, 2.1, 1.9]] as const) shell(y, B, [[x + 0.35, cy, h, w], [x - 0.35, cy, h, w]], C, 1);
        for (const s of [1, -1]) {
            shell(y, B, [[2, 9.6, 1.3, 1.2], [0.5, 9.7, 1.7, 1.5], [-6, 9.6, 1.6, 1.4], [-8.6, 9.4, 1.1, 1]], C, 1, s * 3);
            y.tube(B, [2.1, 9.6, s * 3], [2.4, 9.6, s * 3], 1.05, 1.05, HUE.dark, 0, 9).tube(B, [-8.5, 9.4, s * 3], [-9.6, 9.6, s * 3.5], 1, 0.9, HUE.dark, 0, 9);
            // Wings no longer than what hangs from them
            y.box(B, [4, 0.7, 7], C, 1, [-1, 5.6, s * 5.6]).tube(B, [-3.8, 3.6, s * 5.6], [2.6, 3.6, s * 5.6], 1.45, 1.45, HUE.steel, 0.35, 10).tube(B, [2.6, 3.6, s * 5.6], [2.8, 3.6, s * 5.6], 1.15, 1.15, HUE.dark, 0, 10);
            for (const [dy, dz] of [[0.6, 0.6], [0.6, -0.6], [-0.6, 0.6], [-0.6, -0.6]]) y.tube(B, [-2.8, 3.8 + dy, s * 8.4 + dz], [2.4, 3.8 + dy, s * 8.4 + dz], 0.42, 0.42, HUE.white, 0, 6).ball(B, [0.6, 0.42, 0.42], HUE.dark, 0, [2.5, 3.8 + dy, s * 8.4 + dz]);
            y.box(B, [3, 0.5, 1.8], HUE.steel, 0, [-0.6, 5, s * 8.4]).tip(B, [4, 3.6, s * 5.6]);
            y.tube(B, [5.6, 4, s * 2.2], [4.8, 0.9, s * 4], 0.45, 0.35, HUE.steel, 0, 6).put(B, new THREE.CylinderGeometry(1.35, 1.35, 0.9, 12).rotateX(PI / 2), HUE.rubber, 0, [4.8, 1, s * 4.4]);
        }
        y.side(B, [[-20, 8.6], [-23.4, 8.6], [-25.4, 14.6], [-23, 14.6]], -0.35, 0.35, C, 1).box(B, [2.6, 0.4, 9], C, 1, [-22, 8.8, 0]).put(B, new THREE.CylinderGeometry(0.8, 0.8, 0.6, 10).rotateX(PI / 2), HUE.rubber, 0, [-21, 6.2, 0]).tube(B, [-21, 8, 0], [-21, 6.2, 0], 0.3, 0.3, HUE.steel, 0, 5);
        y.ball(B, [1.3, 1.2, 1.4], HUE.steel, 0, [16.4, 5, 0]).box(B, [0.4, 1, 1.2], HUE.glass, 0, [17.5, 5.1, 0]);
    } else {
        shell(y, B, [[17, 4.7, 0.9, 1], [14.4, 4.8, 2.3, 2.1], [8, 5.8, 3.7, 3.1], [-5, 6.2, 3.9, 3.3], [-10, 7.6, 2.4, 1.9], [-23, 9.4, 1.1, 0.9]], C, 1);
        // Two bubbles, a big one for him who flies it
        y.ball(B, [3.5, 2.6, 2], HUE.glass, 0, [12, 7.4, 0]).ball(B, [3.6, 3, 2.3], HUE.glass, 0, [6.4, 9.6, 0]);
        for (const [x, cy, h, w] of [[11.6, 7.4, 2.65, 2.02], [6, 9.6, 3.05, 2.33]] as const) y.put(B, new THREE.TorusGeometry(1, 0.1, 4, 16).rotateY(PI / 2), C, 1, [x, cy, 0], [0, 0, 0], [3, h, w]);
        shell(y, B, [[3, 11.2, 1.7, 2.6], [-6, 11.2, 2.1, 2.8], [-9.6, 10.4, 1.4, 1.8]], C, 1);
        for (const s of [1, -1]) {
            y.tube(B, [2.6, 11.4, s * 1.4], [4.4, 11.4, s * 1.5], 1.3, 1.3, HUE.steel, 0.3, 10).ball(B, [0.9, 1.2, 1.2], HUE.pale, 0.3, [4.5, 11.4, s * 1.5]).tube(B, [-7, 11.6, s * 2.2], [-8, 11.6, s * 3.9], 0.9, 0.9, HUE.dark, 0, 9);
            // Windows for those it could carry, and wings that hang
            for (let i = 0; i < 3; i++) y.put(B, new THREE.CylinderGeometry(0.75, 0.75, 0.2, 10).rotateX(PI / 2), HUE.glass, 0, [3 - i * 2.8, 7.4, s * 3.2]);
            y.box(B, [4.6, 0.6, 7.6], C, 1, [-2.4, 6, s * 6.2], [s * 0.24, 0, 0]);
            for (const [z, h] of [[5.4, 4.3], [8.4, 3.6]]) y.tube(B, [-5, h, s * z], [1, h, s * z], 1.25, 1.25, HUE.steel, 0.35, 10).tube(B, [1, h, s * z], [1.9, h, s * z], 1.25, 0.8, HUE.dark, 0, 10);
            y.box(B, [4, 2.8, 0.4], C, 1, [-2.6, 4.6, s * 10]).tip(B, [2.6, 4.3, s * 5.4]);
            y.tube(B, [-3.4, 3.4, s * 2.6], [-3.8, 1, s * 4], 0.45, 0.35, HUE.steel, 0, 6).put(B, new THREE.CylinderGeometry(1.35, 1.35, 0.9, 12).rotateX(PI / 2), HUE.rubber, 0, [-3.8, 1, s * 4.4]);
        }
        y.tube(B, [10.6, 3, 0], [10.6, 1, 0], 0.4, 0.4, HUE.steel, 0, 6).put(B, new THREE.CylinderGeometry(1, 1, 1.6, 12).rotateX(PI / 2), HUE.rubber, 0, [10.6, 1, 0]);
        y.side(B, [[-19.4, 9.4], [-23.4, 9.4], [-26, 16], [-23.4, 16]], -0.4, 0.4, C, 1).box(B, [3, 0.4, 11], C, 1, [-20.4, 9.6, 0]);
    }
    // Its gun under the chin
    y.ball('Chin', [1.2, 1.1, 1.2], HUE.steel, 0.2, [W ? 11.6 : 13, W ? 2.9 : 2.7, 0]).tube('Chin', W ? [11.6, 2.6, 0] : [13, 2.5, 0], W ? [17.4, 2.6, 0] : [18, 2.5, 0], 0.4, 0.28, HUE.dark, 0, 7);
    // What it hangs from
    const hub = W ? 14.4 : 14.8;
    y.tube(B, [-1, 9, 0], [-1, hub, 0], 0.9, 0.6, HUE.steel, 0, 8).put('Rotor', new THREE.CylinderGeometry(1.5, 1.5, 0.7, 10), HUE.steel, 0, [-1, hub, 0]);
    for (let i = 0; i < blades; i++) {
        const a = i / blades * PI * 2, at = (r: number, h: number): V3 => [-1 + Math.cos(a) * r, hub + h, -Math.sin(a) * r];
        y.box('Rotor', [16, 0.22, 1.7], HUE.dark, 0, at(9.6, 0.1), [0, a, 0.02]).box('Rotor', [1.6, 0.24, 1.7], HUE.gold, 0, at(18.2, 0.28), [0, a, 0.02]);
        y.box('Tail', [0.7, 4.6, 0.2], HUE.dark, 0, [-22.6 + Math.cos(a) * 2.2, (W ? 11.4 : 12.4) + Math.sin(a) * 2.2, W ? 1.5 : -1.5], [0, 0, a - PI / 2]);
    }
    y.put('Tail', new THREE.CylinderGeometry(0.6, 0.6, 0.8, 8).rotateX(PI / 2), HUE.steel, 0, [-22.6, W ? 11.4 : 12.4, W ? 1.2 : -1.2]);
    y.box(B, [0.6, 0.5, 0.5], HUE.red, GLOW, [-24.4, W ? 14.8 : 16.2, 0]);
};
const poseHeli: Pose = (b, d, s) => {
    const t = d.now * 0.001 + d.luck * 40;
    b.Rotor.rotation.y = (d.now * 0.027 + d.luck * 6) % (PI * 2);
    b.Tail.rotation.z = (d.now * 0.043) % (PI * 2);
    s.pitch = ease(s.pitch, THREE.MathUtils.clamp(-d.speed * 0.0024, -0.3, 0.2), d.dt, 3);
    s.roll = ease(s.roll, THREE.MathUtils.clamp(d.slip * 0.0036, -0.38, 0.38), d.dt, 3);
    b.Body.rotation.set(s.roll + 0.02 * Math.sin(t * 1.1), 0, s.pitch + 0.025 * Math.sin(t * 0.8) + 0.05 * kick(d.shot, 260));
    b.Body.position.y = 9 + 0.9 * Math.sin(t * 1.4);
    s.tilt = ease(s.tilt, d.alert ? -Math.atan2(28, Math.max(30, d.far)) : -0.1, d.dt, 5);
    b.Chin.rotation.z = s.tilt - s.pitch;
};
const wreckHeli: Wreck = (b, k) => { b.Rotor.rotation.set(0.3, k * 6, 0.2); };

// The fighter. It never flies level through a turn, and the flame behind it says how fast it goes.
const jet = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, B = 'Body';
    y.joint(B, [0, 2, 0]).joint('Burner', [W ? -15.4 : -14.6, 2, 0], B);
    type Flat = [number, number][];
    const plate = (h: number, thick: number, out: Flat, hue: string = C, coat = 1) => { for (const s of [1, -1]) y.slab(B, h - thick / 2, out.map(([x, z]) => [x, s * z]), h + thick / 2, out.map(([x, z]) => [x, s * z]), hue, coat); };
    const fin = (out: Flat, z: number, lean: number, thick = 0.45) => y.loft(B, out.map(([x, h]) => [x, h, z + lean * (h - out[0][1]) - thick / 2]), out.map(([x, h]) => [x, h, z + lean * (h - out[0][1]) + thick / 2]), C, 1);
    const missile = (x: number, h: number, z: number) => { y.tube(B, [x - 6.4, h, z], [x, h, z], 0.42, 0.42, HUE.white, 0, 7).tube(B, [x, h, z], [x + 1.5, h, z], 0.42, 0.05, HUE.red, 0, 7).box(B, [1, 1.9, 0.12], HUE.steel, 0, [x - 5.8, h, z]).box(B, [1, 0.12, 1.9], HUE.steel, 0, [x - 5.8, h, z]).tip(B, [x + 2, h, z], true); };
    if (W) {
        shell(y, B, [[18, 1.9, 0.12, 0.12], [13.6, 2, 1.1, 1], [8, 2.3, 1.8, 1.5], [2, 2.3, 1.9, 1.8], [-8, 2.1, 1.7, 2.2], [-13, 2, 1.4, 2.6]], C, 1);
        shell(y, B, [[11, 3.2, 0.25, 0.4], [8.4, 3.9, 1.1, 0.95], [4.6, 4.2, 1.25, 1], [0.4, 3.6, 0.6, 0.7]], HUE.glass, 0);
        for (const s of [1, -1]) {
            // An intake on either side, a nozzle for each
            shell(y, B, [[5, 1.7, 1.5, 1.2], [-3, 1.8, 1.5, 1.4], [-13, 2, 1.4, 1.4]], C, 1, s * 2.8);
            y.box(B, [0.3, 2.2, 1.7], HUE.dark, 0, [5.05, 1.7, s * 2.8]).tube(B, [-12.8, 2, s * 1.8], [-15.6, 2, s * 1.8], 1.45, 1.15, HUE.steel, 0, 11).tube(B, [-15.5, 2, s * 1.8], [-15.7, 2, s * 1.8], 0.95, 0.95, '#ff9a3c', GLOW, 10);
            y.tube('Burner', [-15.6, 2, s * 1.8], [-21, 2, s * 1.8], 0.95, 0.08, '#ff8a2a', GLOW, 8).tube('Burner', [-15.6, 2, s * 1.8], [-18.4, 2, s * 1.8], 0.55, 0.05, HUE.lamp, GLOW, 7);
            fin([[-7.6, 3.2], [-12, 8.8], [-15.4, 8.8], [-14.4, 3.2]], s * 3.4, s * 0.22);
            missile(0.4, 1, s * 7.6); missile(-2.4, 1.1, s * 10);
            y.box(B, [0.8, 0.4, 0.4], s > 0 ? '#39d98a' : HUE.red, GLOW, [-8.6, 2.2, s * 13.2]);
        }
        plate(2.2, 0.5, [[4.6, 3], [-6.6, 13], [-10, 13], [-9.4, 3]]); plate(2, 0.4, [[-10.4, 3.6], [-14.8, 8.4], [-17.2, 8.4], [-15.8, 3.6]]);
        y.tip(B, [12, 2.2, 1.4]);
    } else {
        // All engine: it breathes through the nose, round a cone
        shell(y, B, [[15, 2, 1.75, 1.75], [9, 2.1, 2.15, 2.1], [-4, 2.2, 2.3, 2.2], [-13.6, 2, 1.8, 1.8]], C, 1);
        y.tube(B, [14.9, 2, 0], [15.6, 2, 0], 1.85, 1.6, HUE.steel, 0, 14).tube(B, [15.5, 2, 0], [15.65, 2, 0], 1.4, 1.4, HUE.dark, 0, 14).tube(B, [14.6, 2, 0], [18.2, 2, 0], 1, 0.06, C, 0.6, 10).tube(B, [15.4, 0.6, 0], [20, 0.5, 0], 0.14, 0.08, HUE.steel, 0, 5);
        shell(y, B, [[10.4, 3.8, 0.3, 0.6], [8.4, 4.4, 1.05, 1.05], [5.4, 4.7, 1.2, 1.1], [3.2, 4.5, 0.9, 1]], HUE.glass, 0);
        shell(y, B, [[3.4, 4.4, 0.95, 1.02], [-7, 4.1, 0.7, 0.8], [-12, 3.6, 0.3, 0.4]], C, 1);
        y.tube(B, [-13.2, 2, 0], [-15, 2, 0], 1.85, 1.55, HUE.steel, 0, 13).tube(B, [-14.9, 2, 0], [-15.1, 2, 0], 1.3, 1.3, '#ff9a3c', GLOW, 12);
        y.tube('Burner', [-15, 2, 0], [-22.6, 2, 0], 1.3, 0.1, '#ff8a2a', GLOW, 10).tube('Burner', [-15, 2, 0], [-19, 2, 0], 0.75, 0.05, HUE.lamp, GLOW, 8);
        plate(2, 0.45, [[4.4, 1.9], [-7.8, 11.6], [-10, 11.6], [-9.6, 1.9]]); plate(2.2, 0.4, [[-9.6, 1.6], [-14.4, 6.8], [-16.8, 6.8], [-14, 1.6]]);
        fin([[-2.6, 4.2], [-11.4, 10.8], [-15.6, 10.8], [-13.8, 3.4]], 0, 0, 0.6); fin([[-8, 0], [-10, -1.8], [-13, -1.8], [-12.6, 0.4]], 0, 0);
        y.tube(B, [6, -0.9, 0], [-5, -0.9, 0], 0.95, 0.95, HUE.steel, 0.4, 9).tube(B, [6, -0.9, 0], [8.6, -0.9, 0], 0.95, 0.1, HUE.steel, 0.4, 9);
        for (const s of [1, -1]) { missile(-0.6, 0.9, s * 6.4); y.box(B, [0.8, 0.4, 0.4], s > 0 ? '#39d98a' : HUE.red, GLOW, [-8.8, 2, s * 11.8]).box(B, [4.4, 0.8, 0.25], C, 1, [-4, 2.6, s * 6.6]); }
        y.tip(B, [11, 0.2, 1]);
    }
};
const poseJet: Pose = (b, d, s) => {
    const rate = d.dt > 0 ? d.turn / Math.max(d.dt, 0.008) : 0, t = d.now * 0.001 + d.luck * 40;
    s.roll = ease(s.roll, THREE.MathUtils.clamp(-rate * 0.42, -1.25, 1.25), d.dt, 6);
    b.Body.rotation.set(s.roll + 0.03 * Math.sin(t * 1.3), 0, 0.02 * Math.sin(t * 1.9) + 0.03 * kick(d.shot, 90));
    b.Burner.scale.set(0.85 + 0.22 * Math.sin(d.now * 0.09 + d.luck * 9) + 0.12 * Math.sin(d.now * 0.047), 1, 1);
};
const wreckJet: Wreck = b => { b.Burner.scale.setScalar(1e-3); };

// The drone hangs over its target and lets go of one bomblet after another. It weighs
// nothing: it tips over to go anywhere, trembles where it hovers, and hops when a bomb is off.
export const PROPS = { W: [45, 135, 225, 315], E: [0, 60, 120, 180, 240, 300], reach: { W: 10.2, E: 10.6 }, r: { W: 5, E: 4.5 }, h: 4.3 };
const quad = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, B = 'Body', R = PROPS.reach[side], blade = PROPS.r[side];
    y.joint(B, [0, 0, 0]).joint('Eye', [W ? 5.6 : 5, -1.1, 0], B).joint('Bomb', [-0.4, -2.2, 0], B).joint('Lamp', [W ? -5.4 : -4.6, 1.7, 0], B);
    PROPS[side].forEach((deg, i) => {
        const a = deg * PI / 180, x = Math.cos(a) * R, z = Math.sin(a) * R;
        y.tube(B, [x * 0.2, 0.6, z * 0.2], [x, 1.1, z], W ? 0.85 : 0.6, W ? 0.55 : 0.6, W ? C : HUE.steel, W ? 0.8 : 0, 7);
        y.tube(B, [x, 0.2, z], [x, 3.4, z], 1.15, 1, HUE.dark, 0, 9).tube(B, [x, 1, z], [x, 2, z], 1.35, 1.35, C, 1, 9);
        // Blades with a painted tip, or nobody would see them go round
        y.joint('Prop' + i, [x, PROPS.h, z], B).tube('Prop' + i, [x, 3.3, z], [x, 4.7, z], 0.4, 0.3, HUE.bright, 0, 6);
        for (const s of [1, -1]) y.box('Prop' + i, [blade * 0.8, 0.14, 0.95], HUE.dark, 0, [x + s * blade * 0.45, PROPS.h, z], [s * 0.2, 0, 0]).box('Prop' + i, [blade * 0.2, 0.16, 1], C, 1, [x + s * blade * 0.92, PROPS.h, z], [s * 0.2, 0, 0]);
    });
    // Fins up, nose down
    const bomb = (joint: string, x: number, z: number, k: number) => {
        y.tube(joint, [x, -2 - 0.6 * k, z], [x, -2 - 3.2 * k, z], 0.95 * k, 0.8 * k, HUE.olive, 0, 8).tube(joint, [x, -2 - 3.2 * k, z], [x, -2 - 4.3 * k, z], 0.8 * k, 0.15 * k, HUE.gold, 0, 8);
        for (const r of [0, PI / 2]) y.box(joint, [1.9 * k, 1.1 * k, 0.16], HUE.bright, 0, [x, -2 - 0.35 * k, z], [0, r, 0]);
    };
    if (W) {
        shell(y, B, [[7, 0.2, 0.5, 0.7], [4.6, 0.6, 1.5, 1.9], [-1, 0.8, 1.7, 2.5], [-5.4, 0.8, 1.1, 1.5]], C, 1);
        y.box(B, [5, 1.5, 2.7], HUE.dark, 0, [-1.4, 3, 0]).box(B, [0.7, 1.7, 3], HUE.canvas, 0, [-2.4, 3.05, 0]).box(B, [0.7, 1.7, 3], HUE.canvas, 0, [0, 3.05, 0]);
        for (const s of [1, -1]) {
            y.tube(B, [2.6, -0.4, s * 1.8], [3.2, -6.4, s * 4], 0.28, 0.28, HUE.steel, 0, 5).tube(B, [-3.4, -0.4, s * 1.8], [-4, -6.4, s * 4], 0.28, 0.28, HUE.steel, 0, 5).tube(B, [5.2, -6.4, s * 4], [-6, -6.4, s * 4], 0.36, 0.36, HUE.rubber, 0, 6);
            y.tube(B, [-4.6, 1.4, s * 0.9], [-7.2, 5.4, s * 1.7], 0.14, 0.1, HUE.dark, 0, 4);
        }
        y.box(B, [5.6, 0.5, 4.2], HUE.steel, 0, [-0.4, -1.5, 0]);
        for (const [x, z] of [[2, 1.5], [2, -1.5], [-2.8, 1.5], [-2.8, -1.5]]) bomb(B, x, z, 0.72);
        bomb('Bomb', -0.4, 0, 0.86);
    } else {
        // A pot with a lid on six arms, and what it carries hangs from a hook
        y.tube(B, [0, -1.2, 0], [0, 1.6, 0], 4, 4.4, C, 1, 12).tube(B, [0, 1.6, 0], [0, 3.1, 0], 4.4, 2.6, C, 1, 12).tube(B, [0, 3, 0], [0, 4.2, 0], 1.5, 1.1, HUE.dark, 0, 9).tube(B, [0, 4.2, 0], [0, 7, 0], 0.16, 0.1, HUE.dark, 0, 4);
        y.box(B, [4.4, 1.7, 3.2], HUE.wood, 0, [-1.6, -2, 0]).box(B, [0.5, 1.9, 3.4], HUE.dark, 0, [-1.6, -2, 0]);
        for (const deg of [30, 150, 210, 330]) { const x = Math.cos(deg * PI / 180), z = Math.sin(deg * PI / 180); y.tube(B, [x * 3.6, -1, z * 3.6], [x * 5.8, -7, z * 5.8], 0.32, 0.32, HUE.steel, 0, 5).tube(B, [x * 5.2, -7, z * 5.2], [x * 6.6, -7, z * 6.6], 0.5, 0.5, HUE.rubber, 0, 6); }
        bomb('Bomb', -0.4, 0, 1.25);
    }
    y.ball('Eye', [1.25, 1.25, 1.25], HUE.dark, 0, [W ? 5.6 : 5, -1.1, 0]).tube('Eye', [W ? 6.2 : 5.6, -1.1, 0], [W ? 7.3 : 6.7, -1.1, 0], 0.75, 0.85, HUE.steel, 0, 8).ball('Eye', [0.3, 0.6, 0.6], '#ff5a3c', GLOW, [W ? 7.3 : 6.7, -1.1, 0]);
    y.ball('Lamp', [0.75, 0.75, 0.75], '#ff3a2a', GLOW, [W ? -5.4 : -4.6, 1.7, 0]);
};
const poseQuad: Pose = (b, d, s) => {
    const t = d.now * 0.001 + d.luck * 50, still = 1 - Math.min(1, Math.abs(d.speed) / 90), hop = kick(d.shot, 110);
    s.pitch = ease(s.pitch, THREE.MathUtils.clamp(-d.speed * 0.0034, -0.52, 0.3), d.dt, 6);
    s.roll = ease(s.roll, THREE.MathUtils.clamp(d.slip * 0.004, -0.45, 0.45), d.dt, 6);
    b.Body.rotation.set(s.roll + still * 0.07 * Math.sin(t * 5.3), 0, s.pitch + still * 0.06 * Math.sin(t * 4.1 + 1));
    b.Body.position.y = 0.6 * Math.sin(t * 2.7) + 2.6 * hop;
    for (let i = 0; b['Prop' + i]; i++) b['Prop' + i].rotation.y = (i % 2 ? 1 : -1) * ((d.now * 0.041 + i) % (PI * 2));
    // The eye on what is under it. The next bomb moves up once the last one is away
    s.tilt = ease(s.tilt, d.alert && d.far < 45 ? -1.35 : -0.25, d.dt, 7);
    b.Eye.rotation.z = s.tilt - b.Body.rotation.z;
    b.Bomb.scale.setScalar(Math.max(1e-3, smooth(0.35, 0.8, d.charge)));
    b.Lamp.scale.setScalar((d.now + d.luck * 700) % 700 < 260 ? 1 : 1e-3);
};
const wreckQuad: Wreck = b => { b.Lamp.scale.setScalar(1e-3); };

// Mines. They fall where they are laid, settle, and the earth closes round them until only
// what has to be stepped on looks out. The lamp says they are live.
const mound = (y: Yard, r: number) => {
    const E = '#6d5535', L = '#8a6d47';
    y.joint('Earth', [0, 0, 0]).tube('Earth', [0, -0.6, 0], [0, 0.75, 0], r * 1.75, r * 1.12, E, 0, 13);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, d = r * (1.35 + 0.55 * ((i * 7) % 5) / 5), k = 0.45 + 0.4 * ((i * 3) % 4) / 4; y.box('Earth', [k * 1.3, k, k], i % 2 ? L : E, 0, [Math.cos(a) * d, 0.35, Math.sin(a) * d], [i, i * 2, 0]); }
};
const minePersonal = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, M = 'Mine';
    mound(y, 3.2); y.joint(M, [0, 0, 0]).joint('Lamp', [0, 0, 0], M);
    if (W) {
        // A tin with a star of rubber on it
        y.tube(M, [0, -0.6, 0], [0, 1.5, 0], 3.2, 3.2, C, 1, 14).tube(M, [0, 1.5, 0], [0, 1.9, 0], 3.2, 2.5, C, 1, 14).tube(M, [0, 0.5, 0], [0, 0.9, 0], 3.35, 3.35, HUE.dark, 0, 14).tube(M, [0, 1.9, 0], [0, 2.4, 0], 1.7, 1.5, HUE.rubber, 0, 10);
        for (let i = 0; i < 4; i++) y.box(M, [2, 0.4, 0.6], HUE.rubber, 0, [Math.cos(i * PI / 2) * 1.5, 2.05, Math.sin(i * PI / 2) * 1.5], [0, -i * PI / 2, 0]);
        y.ball('Lamp', [0.6, 0.6, 0.6], '#ff3a2a', GLOW, [0, 2.6, 0]);
    } else {
        // A pot with three feelers
        y.tube(M, [0, -0.6, 0], [0, 1.9, 0], 2.7, 2.7, C, 1, 8).tube(M, [0, 1.9, 0], [0, 2.4, 0], 2.7, 1.6, C, 1, 8).tube(M, [0, 2.4, 0], [0, 3.1, 0], 0.8, 0.7, HUE.steel, 0, 8);
        for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3; y.tube(M, [0, 3, 0], [Math.cos(a) * 1.9, 4.7, Math.sin(a) * 1.9], 0.2, 0.14, HUE.bright, 0, 5); }
        y.ball('Lamp', [0.55, 0.55, 0.55], '#ff3a2a', GLOW, [0, 3.4, 0]);
    }
};
const mineTank = (y: Yard, side: Side) => {
    const W = side === 'W', C = HUE.coat, M = 'Mine';
    mound(y, W ? 5.4 : 5.2); y.joint(M, [0, 0, 0]).joint('Lamp', [0, 0, 0], M);
    if (W) {
        // A plate as wide as a track, and a handle to carry it by
        y.tube(M, [0, -0.8, 0], [0, 1.7, 0], 5.4, 5.4, C, 1, 18).tube(M, [0, 1.7, 0], [0, 2.2, 0], 5.4, 4.7, C, 1, 18).tube(M, [0, 2.2, 0], [0, 2.9, 0], 3.3, 3.1, C, 1, 16).tube(M, [0, 2.2, 0], [0, 2.45, 0], 3.7, 3.7, HUE.dark, 0, 16).tube(M, [0, 2.9, 0], [0, 3.2, 0], 1.2, 1.1, HUE.steel, 0, 10);
        for (let i = 0; i < 8; i++) y.box(M, [1.3, 0.3, 0.5], HUE.dark, 0, [Math.cos(i * PI / 4) * 4.4, 2.15, Math.sin(i * PI / 4) * 4.4], [0, -i * PI / 4, 0]);
        y.tube(M, [-1.4, 1.2, 5.3], [-1.2, 1.4, 6.7], 0.25, 0.25, HUE.steel, 0, 5).tube(M, [1.4, 1.2, 5.3], [1.2, 1.4, 6.7], 0.25, 0.25, HUE.steel, 0, 5).tube(M, [-1.3, 1.4, 6.7], [1.3, 1.4, 6.7], 0.32, 0.32, HUE.canvas, 0, 6);
        y.ball('Lamp', [0.75, 0.75, 0.75], '#ff3a2a', GLOW, [0, 3.4, 0]);
    } else {
        // A crate with a plank on it, and the plank is what one drives over
        y.box(M, [9, 2.8, 7.4], C, 1, [0, 0.7, 0]).box(M, [9.3, 0.5, 1], HUE.wood, 0, [0, 1.6, 3.3]).box(M, [9.3, 0.5, 1], HUE.wood, 0, [0, 1.6, -3.3]);
        for (const x of [-3.1, 0, 3.1]) y.box(M, [2.7, 0.55, 7.8], C, 1, [x, 2.4, 0]);
        for (const x of [-4.3, 4.3]) y.box(M, [0.5, 3, 7.6], HUE.steel, 0, [x, 0.8, 0]);
        y.tube(M, [0, 2.6, 0], [0, 3.2, 0], 1.3, 1.2, HUE.steel, 0, 9).ball('Lamp', [0.75, 0.75, 0.75], '#ff3a2a', GLOW, [0, 3.5, 0]);
    }
};
/** Sim ms from the hand to the ground, and until it is dug in */
const DROP = 260, DUG = 1100;
const poseMine = (deep: number): Pose => (b, d) => {
    const fall = Math.min(1, d.age / DROP), in_ = smooth(DROP, DUG, d.age);
    b.Mine.position.y = 9 * (1 - fall * fall) + 1.1 * (1 - in_) - deep * in_;
    b.Mine.rotation.set(0.5 * (1 - fall) + 0.05 * (d.luck - 0.5), d.luck * 6.3 + (1 - fall) * 1.4, 0.06 * (d.luck - 0.3));
    b.Earth.scale.setScalar(Math.max(1e-3, in_)); b.Earth.rotation.y = d.luck * 9;
    // Dark while it is being laid, then a blink every 1.4 seconds, never two mines at once
    b.Lamp.scale.setScalar(d.age > DUG && (d.now + d.luck * 1400) % 1400 < 170 ? 1 : 1e-3);
};

/** `springs`: how hard its own shot throws it back, in radians a second. 0: it stands on concrete */
const DESIGNS = {
    TANK: { build: tank, pose: poseTank, wreck: wreckTank, springs: 0.95 },
    MAMMOTH: { build: mammoth, pose: poseMammoth, wreck: wreckMammoth, springs: 0.6 },
    ARTILLERY: { build: howitzer, pose: poseHowitzer, wreck: wreckHowitzer, springs: 1.7 },
    JEEP: { build: jeep, pose: poseJeep, wreck: wreckJeep, springs: 0.12 },
    TRANSPORT: { build: truck, pose: poseTruck, wreck: wreckTruck, springs: 0.1 },
    APC: { build: carrier, pose: poseCarrier, wreck: wreckCarrier, springs: 0.07 },
    ANTI_AIR: { build: flak, pose: poseFlak, wreck: wreckFlak, springs: 0.16 },
    ROCKET_LAUNCHER: { build: racks, pose: poseRacks, wreck: wreckRacks, springs: 0.2 },
    TESLA: { build: coil, pose: poseCoil, wreck: wreckCoil, springs: 0.2 },
    BUNKER: { build: pillbox, pose: posePillbox, wreck: wreckPillbox, springs: 0 },
    GUNBOAT: { build: boat, pose: poseBoat, wreck: wreckBoat, springs: 0 },
    HELICOPTER: { build: heli, pose: poseHeli, wreck: wreckHeli, springs: 0 },
    FIGHTER: { build: jet, pose: poseJet, wreck: wreckJet, springs: 0 },
    DRONE: { build: quad, pose: poseQuad, wreck: wreckQuad, springs: 0 },
    MINE_PERSONAL: { build: minePersonal, pose: poseMine(0.5), wreck: () => {}, springs: 0 },
    MINE_TANK: { build: mineTank, pose: poseMine(0.6), wreck: () => {}, springs: 0 },
} satisfies Record<string, { build: (y: Yard, side: Side) => void; pose: Pose; wreck: Wreck; springs: number }>;
export type Design = keyof typeof DESIGNS;
export const isBuilt = (type: string): type is Design => type in DESIGNS;

/**
 * What an upgrade (upgrades.ts) looks like, for any machine: bricks of extra armor along its
 * sides, a heavier muzzle with a gilded ring, a pair of exhausts. Nobody measured them out for
 * each: a probe looks where the sides and the roof are, and the pieces go there.
 */
const fitOut = (y: Yard, type: Design, grade: number) => {
    const ray = new THREE.Raycaster(), solid = (joint: string) => y.parts.filter(g => g.getAttribute('skinIndex').getX(0) === y.names.indexOf(joint)).map(g => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    const body = y.joints.Body ? 'Body' : 'Frame', hull = solid(body), box = new THREE.Box3();
    for (const m of hull) box.expandByObject(m);
    const hit = (on: THREE.Object3D[], from: V3, way: V3) => { ray.set(new THREE.Vector3(...from), new THREE.Vector3(...way)); return ray.intersectObjects(on, false)[0]?.point; };
    /** A row of bricks on both sides of a joint, from `a` to `b` along it, at the height `h` */
    const bricks = (joint: string, on: THREE.Object3D[], a: number, b: number, h: number, n: number, tall: number, least: number) => {
        const step = (b - a) / n;
        for (const s of [1, -1]) for (let i = 0; i < n; i++) {
            const x = a + (i + 0.5) * step, at = [-0.3, 0, 0.3].map(k => hit(on, [x + k * step, h, s * 60], [0, 0, -s])).filter(Boolean) as THREE.Vector3[];
            if (at.length < 3) continue;
            const z = Math.max(...at.map(p => Math.abs(p.z)));
            if (z < least) continue;
            y.box(joint, [step * 0.84, tall, 1.1], HUE.coat, i % 2 ? 0.8 : 0.62, [x, h, s * (z + 0.45)]).box(joint, [step * 0.5, 0.35, 0.3], HUE.steel, 0, [x, h + tall * 0.28, s * (z + 1.05)]);
        }
    };
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), flies = type === 'HELICOPTER' || type === 'FIGHTER' || type === 'DRONE';
    if (flies) bricks(body, hull, mid.x - size.x * 0.02, mid.x + size.x * 0.3, mid.y, 3, Math.min(2, size.y * 0.3), 0.8);
    else bricks(body, hull, mid.x - size.x * 0.34, mid.x + size.x * 0.34, mid.y + size.y * 0.12, type === 'JEEP' ? 4 : 6, Math.min(2.8, size.y * 0.3), size.z * 0.28);
    if (y.joints.Turret && !flies) {
        const turret = solid('Turret'), t = new THREE.Box3();
        for (const m of turret) t.expandByObject(m);
        const w = t.getSize(new THREE.Vector3()), c = t.getCenter(new THREE.Vector3());
        if (w.x > 10) bricks('Turret', turret, c.x - w.x * 0.18, c.x + w.x * 0.3, c.y, 4, Math.min(2.6, w.y * 0.45), w.z * 0.2);
    }
    if (grade > 1) for (const { joint, at } of y.tips) {
        // The bore runs from the joint the barrel hangs on to the tip
        const tip = new THREE.Vector3(...at), from = new THREE.Vector3(...y.joints[joint].at); from.z = tip.z;
        const way = tip.clone().sub(from);
        if (way.length() < 2.5) way.set(1, 0, 0);
        const far = way.length(); way.normalize();
        let r = 0.45, R = 0.45; // the barrel behind the muzzle, and the muzzle as it is
        const v = new THREE.Vector3(), axis = new THREE.Vector3();
        for (const m of solid(joint)) { const P = m.geometry.getAttribute('position'); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).sub(tip); const d = v.dot(way); axis.copy(v).addScaledVector(way, -d); if (axis.length() > (joint === body ? 0.8 : 2.4) || d > 0.5) continue; if (d > -2.5) R = Math.max(R, axis.length()); else if (d > -far * 0.75 && d < -3.5) r = Math.max(r, axis.length()); } }
        const along = (d: number) => tip.clone().addScaledVector(way, -d).toArray() as V3, len = Math.min(2.6, far * 0.25), wide = Math.max(R * 1.06, Math.min(r * 1.35, R + 0.5));
        y.tube(joint, along(len), along(0.1), wide, wide, HUE.steel, 0.15, 10).tube(joint, along(len + 1.5), along(len + 0.7), wide * 1.02, wide * 1.02, HUE.gold, 0, 10);
    }
    if (grade > 1 && !y.tips.length) for (const s of [1, -1]) { // nothing to shoot with: cans and boxes on the outside
        const x = mid.x + size.x * 0.16, p = hit(hull, [x, mid.y + size.y * 0.1, s * 60], [0, 0, -s]);
        if (p) for (let i = 0; i < 3; i++) y.box(body, [1.9, 2.6, 1.3], i === 1 ? HUE.gold : HUE.olive, 0.1, [x + (i - 1) * 2.3, p.y, p.z + s * 1.4]);
    }
    if (grade > 2) for (const s of [1, -1]) {
        // On a lorry behind the cab, not among the men
        // A box with a rotor in it is wider than the hull: inwards until there is a roof to stand on
        const truck = type === 'TRANSPORT', x = box.min.x + size.x * (truck ? 0.6 : 0.13), p = [0.4, 0.32, 0.24, 0.16, 0.1, 0.05].slice(truck ? 0 : 2).map(k => hit(hull, [x, 90, s * size.z * k], [0, -1, 0])).find(Boolean);
        if (!p) continue;
        const z = p.z;
        if (flies) y.tube(body, [x + 3, p.y + 0.5, z], [x - 2.5, p.y + 0.9, z], 0.8, 1, HUE.steel, 0, 9).tube(body, [x - 2.5, p.y + 0.9, z], [x - 3, p.y + 0.93, z], 1.1, 1.1, HUE.gold, 0, 9);
        else y.tube(body, [x, p.y - 0.5, z], [x - 0.7, p.y + 4.6, z], 0.75, 0.75, HUE.steel, 0, 9).tube(body, [x - 0.7, p.y + 4.4, z], [x - 1.9, p.y + 5.7, z], 0.75, 0.95, HUE.dark, 0, 9).tube(body, [x - 0.28, p.y + 1.6, z], [x - 0.42, p.y + 2.5, z], 0.95, 0.95, HUE.gold, 0, 9);
    }
    for (const m of hull) m.material.dispose();
};

const PLANS = new Map<string, Plan>();
/** Drawn once per type, side and upgrade */
export const planOf = (type: Design, side: Side, grade = 0): Plan => {
    let p = PLANS.get(type + side + grade);
    if (!p) {
        const { build, pose, wreck, springs } = DESIGNS[type], y = new Yard();
        build(y, side);
        if (grade && !type.startsWith('MINE')) fitOut(y, type, grade);
        const geometry = mergeBufferGeometries(y.parts, false)!;
        y.parts.forEach(g => g.dispose());
        geometry.computeBoundingSphere();
        geometry.boundingSphere!.radius *= 1.25;
        PLANS.set(type + side + grade, p = { geometry, names: y.names, joints: y.joints, wheels: y.wheels, tracks: y.tracks, tips: y.tips, pose, wreck, springs });
    }
    return p;
};
/** Leaves it the way it died: off its springs, a track off, nobody in it */
export const burnOut = (m: Machine, k: number) => {
    const { plan, bones } = m;
    for (const t of plan.tracks) if (t.side > 0) for (const r of t.runs) bones[r.joint].scale.setScalar(1e-3);
    if (bones.Body) { bones.Body.position.y -= 1; bones.Body.rotation.set(0.05, 0, 0.03); }
    plan.wreck(bones, k);
};
/** A missile on its way, nose ahead */
let ROCKET: THREE.BufferGeometry | null = null;
export const rocket = (): THREE.BufferGeometry => {
    if (ROCKET) return ROCKET;
    const y = new Yard(), F = 'Frame';
    y.tube(F, [-4.4, 0, 0], [3, 0, 0], 0.7, 0.7, HUE.white, 0, 9).tube(F, [3, 0, 0], [5.4, 0, 0], 0.7, 0.05, HUE.red, 0, 9).tube(F, [1.4, 0, 0], [2, 0, 0], 0.76, 0.76, HUE.steel, 0, 9);
    for (const a of [0, PI / 2]) y.box(F, [1.8, 3.6, 0.16], HUE.steel, 0, [-3.6, 0, 0], [a, 0, 0]).box(F, [1, 2.4, 0.14], HUE.steel, 0, [1.2, 0, 0], [a, 0, 0]);
    return ROCKET = mergeBufferGeometries(y.parts, false)!;
};
export const STEEL = new THREE.MeshStandardMaterial({ name: 'Steel', vertexColors: true, roughness: 0.62, metalness: 0 });
