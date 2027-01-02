// @lat: [[lat.md/scenery#Scenery#Loose pieces]]
import * as THREE from 'three';
import type { Particle } from '../types';
import { Kit, type V3 } from './kit';

// ── Things that come apart ──────────────────────────────────────────────────
// A bridge or a house is a list of stiff pieces, drawn as instances of a few shapes. Here is
// what can happen to one of them: it sits in its place, flies off, floats, lies about, and is
// carried back. When and why is up to whoever owns it (Bridges.tsx, Houses.tsx).

export type Shape = 'box' | 'log' | 'bag' | 'bay' | 'shop' | 'stone' | 'spire';
export interface Piece {
    shape: Shape; size: V3; at: V3;
    rot: V3;         // turned about Y first, then X, then Z
    color: string;
    skin?: boolean;  // counts for the health one sees
    firm?: boolean;  // stays whatever happens
}
export const HOME = 0, AIR = 1, AFLOAT = 2, LIES = 3, GONE = 4, COMING = 5;
export interface Bit<P extends Piece = Piece> {
    p: P; i: number; mode: number; wait: number; age: number;
    pos: THREE.Vector3; vel: THREE.Vector3; q: THREE.Quaternion; spin: THREE.Vector3; home: THREE.Quaternion;
    from: THREE.Vector3; fromQ: THREE.Quaternion; flat: THREE.Quaternion; size: number;
    dip: number; dv: number; // how far it gives, and how fast
    dark: number;            // how burnt, 0 to 1; its colour is written when this is not `shown`
    shown: number;
}
export const GEO: Record<Shape, THREE.BufferGeometry> = {
    box: new THREE.BoxGeometry(1, 1, 1),
    log: new THREE.CylinderGeometry(0.46, 0.5, 1, 9),
    bag: (() => { // a full sack: a ball that has been sat on
        const g = new THREE.SphereGeometry(0.5, 9, 7), p = g.getAttribute('position'), sq = (v: number) => Math.sign(v) * 0.5 * Math.pow(Math.abs(v) * 2, 0.62);
        for (let i = 0; i < p.count; i++) p.setXYZ(i, sq(p.getX(i)), sq(p.getY(i)), sq(p.getZ(i)));
        g.computeVertexNormals(); return g;
    })(),
    stone: (() => { // a lump with corners
        const g = new THREE.IcosahedronGeometry(0.62, 0), p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.2 * Math.sin(x * 9 + y * 5) * Math.cos(z * 7); p.setXYZ(i, x * k, y * k, z * k); }
        g.computeVertexNormals(); return g;
    })(),
    spire: (() => { const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); return g; })(), // a roof with four sides
    // A bay of a city wall with the hole for its window, and one with a shop front. The glass is
    // a piece of its own. Painted, so their meshes need vertexColors
    bay: new Kit().box(0.24, 1, 0.8, '#dcdcdc', [-0.38, 0, 0]).box(0.24, 1, 0.8, '#dcdcdc', [0.38, 0, 0]).box(0.54, 0.4, 0.8, '#cfcfcf', [0, -0.3, 0]).box(0.54, 0.16, 0.8, '#dcdcdc', [0, 0.42, 0])
        .box(0.62, 0.05, 1, '#ffffff', [0, -0.1, 0.12]).box(0.6, 0.05, 0.96, '#f4f4f4', [0, 0.35, 0.08]).box(0.54, 0.5, 0.1, '#15181d', [0, 0.1, -0.4]).done(),
    shop: new Kit().box(0.12, 1, 0.8, '#d2d2d2', [-0.44, 0, 0]).box(0.12, 1, 0.8, '#d2d2d2', [0.44, 0, 0]).box(0.8, 0.12, 0.8, '#8a8a8a', [0, -0.44, 0]).box(0.8, 0.26, 0.8, '#dcdcdc', [0, 0.37, 0]).box(0.8, 0.66, 0.1, '#17191c', [0, -0.08, -0.4]).done(),
};
const M = new THREE.Matrix4(), V = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
const turned = (r: V3) => new THREE.Quaternion().setFromEuler(E.set(r[0], r[1], r[2], 'YXZ'));

export const bitOf = <P extends Piece>(p: P, i: number): Bit<P> => {
    const home = turned(p.rot);
    return { p, i, mode: HOME, wait: 0, age: 0, pos: new THREE.Vector3(...p.at), vel: new THREE.Vector3(), q: home.clone(), home, spin: new THREE.Vector3(), from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), flat: new THREE.Quaternion(), size: 1, dip: 0, dv: 0, dark: 0, shown: -1 };
};
export const isThere = (o: Bit) => o.mode === HOME || o.mode === COMING;
/** Off it goes, away from where it was hit; `wait`: in so many seconds */
export const hurl = (o: Bit, dx: number, dz: number, hard: number, wait = 0) => {
    const d = Math.hypot(dx, dz) || 1, k = hard * (0.5 + Math.random());
    o.mode = AIR; o.age = 0; o.wait = wait; o.dip = o.dv = 0;
    o.vel.set(dx / d * 16 * k, (12 + 22 * Math.random()) * k, dz / d * 16 * k);
    o.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(11 * k);
};
/** Somebody carries it back, from where it lies or from above */
export const recall = (o: Bit, wait: number) => {
    o.mode = COMING; o.wait = wait; o.age = 0; o.dark = 0; o.dip = o.dv = 0;
    if (o.size < 1 || o.pos.y < -4) { o.from.set(o.p.at[0], o.p.at[1] + 10, o.p.at[2]); o.fromQ.copy(o.home).multiply(Q.setFromEuler(E.set(0.5, 0.3, 0.2))); } else { o.from.copy(o.pos); o.fromQ.copy(o.q); }
    o.size = 1;
};
export const thick = (o: Bit) => Math.min(...o.p.size) / 2 + 0.2;
/** Through the air. True when it comes down on `floor` */
export const fly = (o: Bit, dt: number, g: number, floor: number): boolean => {
    if (o.wait > 0) { o.wait -= dt; return false; }
    o.age += dt;
    o.vel.y -= g * dt; o.pos.addScaledVector(o.vel, dt);
    o.q.premultiply(Q.setFromEuler(E.set(o.spin.x * dt, o.spin.y * dt, o.spin.z * dt)));
    if (o.pos.y >= floor || o.vel.y >= 0) return false;
    // On its flat side, whichever way it points
    const [x, y, z] = o.p.size, round = o.p.shape === 'log' && y > x;
    o.age = 0; o.fromQ.copy(o.q); E.setFromQuaternion(o.q, 'YXZ');
    if (round || x < Math.min(y, z)) o.flat.setFromEuler(E.set(0, E.y, Math.PI / 2)); else if (z < y) o.flat.setFromEuler(E.set(Math.PI / 2, E.y, 0)); else o.flat.setFromEuler(E.set(0, E.y, 0));
    return true;
};
/** It comes to rest, `lean` off level */
export const settle = (o: Bit, dt: number) => { o.age += dt; o.q.copy(o.fromQ).slerp(o.flat, Math.min(1, o.age * 2.6)); };
/** On its way back. True when it is in place */
export const carry = (o: Bit, dt: number): boolean => {
    if (o.wait > 0) { o.wait -= dt; return false; }
    o.age += dt; const k = Math.min(1, o.age / 0.42), e = 1 - (1 - k) ** 3;
    o.pos.lerpVectors(o.from, V.set(...o.p.at), e); o.pos.y += Math.sin(Math.PI * k) * 5; o.q.copy(o.fromQ).slerp(o.home, e);
    if (k < 1) return false;
    o.mode = HOME; o.pos.set(...o.p.at); o.q.copy(o.home); return true;
};
export const lost = (o: Bit) => { o.mode = GONE; o.size = 0; };
export const show = (mesh: THREE.InstancedMesh | null, o: Bit, x: number, y: number, z: number) => {
    if (!mesh) return;
    mesh.setMatrixAt(o.i, M.compose(V.set(x + o.pos.x, y + o.pos.y + o.dip, z + o.pos.z), o.q, S.set(...o.p.size).multiplyScalar(o.size))); mesh.instanceMatrix.needsUpdate = true;
    if (o.dark !== o.shown) { mesh.setColorAt(o.i, C.set(o.p.color).multiplyScalar(1 - 0.85 * Math.min(1, o.dark))); mesh.instanceColor!.needsUpdate = true; o.shown = o.dark; }
};

/** The last blast on the field, out of the fireballs the eye can see */
export class Blasts {
    x = 0; y = 0; r = 0; age = 9;
    private heard = new Set<string>(); private fresh = true;
    hear(particles: Particle[], dt: number, each: (b: this) => void) {
        this.age += dt;
        for (const p of particles) if (p.isFireball && !this.heard.has(p.id)) {
            this.heard.add(p.id); if (this.fresh) continue; // the scene was built anew: whoever had this one before has dealt with it
            if (this.heard.size > 300) this.heard = new Set([...this.heard].slice(-100));
            if ((p.alt ?? 0) > 30) continue;
            this.x = p.position.x; this.y = p.position.y; this.r = p.size; this.age = 0; each(this);
        }
        this.fresh = false;
    }
}
export const seedOf = (t: { x: number, y: number }) => 1 + Math.abs(Math.round(t.x * 7919 + t.y * 104729)) % 100000;
