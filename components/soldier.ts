import { mergeBufferGeometries } from 'three-stdlib';
import * as THREE from 'three';
import type { V3 } from './kit';
import { leanRig, type Rig, type Stiff } from './rig';

// The soldier the game draws, made out of the soldier the file holds.
//
// The model is an unarmed civilian of a figure whose clips hold a pistol in one
// hand. Two things happen to it here, once per kind of soldier and side:
//
//  - The tailor. Shoulders and sleeves get some width, the hair goes under a
//    helmet, and everything he carries (helmet, webbing, pack, gun) is sewn into
//    the one skinned mesh, so a man in full kit is still one draw call. Colours
//    are vertex colours; their alpha says how much of the team's coat a vertex
//    takes (paint.ts).
//  - The drill sergeant. The clips keep their legs, but the arms are worked out
//    again: the gun is put where that kind of man would carry it, and both hands
//    are brought to it by inverse kinematics. Done once and written into new
//    clips, so it costs nothing while the battle runs.
//
// All measures are metres, seen from the man himself: +X his left, +Y up, +Z
// ahead. The gun has its own frame: +Z the muzzle, +Y the sights, the origin at
// the trigger.

export type Side = 'W' | 'E';
export interface Trooper extends Rig {
    /** Where the round leaves the gun, per clip */
    muzzle: Record<string, V3>;
    /** How fast the ground goes by under a clip, in metres a second. 0: he stands */
    pace: Record<string, number>;
}

// The hands of the rig hold something in every clip, so the fingers can stay as they are
export const GRIP: Stiff = { bones: /^(Index|Middle|Ring|Pinky|Thumb)\d/, clip: 'CharacterArmature|Idle_Gun' };

// ── The tailor ──────────────────────────────────────────────────────────────

const K = 0.8246;       // metres to a unit of the bind pose
const FLOOR = 1.6256;   // how far below its origin he stands
const metres = (x: number, y: number, z: number) => new THREE.Vector3(x * K, (z + FLOOR) * K, -y * K);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const HUE = {
    cloth: '#8a8a8a', web: '#5a5238', skin: '#d8a67c', brow: '#2b2018', boot: '#4a3220', sole: '#1c1815', glove: '#3a3227',
    canvas: '#7d7050', olive: '#4c5433', steel: '#30343a', bright: '#aab0b6', wood: '#8a5228', gold: '#e0b840', dark: '#1d1f22',
} as const;

// The file's cells of colour, by the first digit of the texture coordinate
const CELL = { web: 0, cloth: 1, skin: 2, boot: 3, hair: 4, brow: 5 };
// How much thicker he gets where, in metres
const BULK: Record<string, number> = {
    ShoulderL: 0.022, ShoulderR: 0.022, UpperArmL: 0.024, UpperArmR: 0.024, LowerArmL: 0.017, LowerArmR: 0.017,
    Chest: 0.012, Torso: 0.02, Abdomen: 0.022, Hips: 0.016, Body: 0.014, UpperLegL: 0.014, UpperLegR: 0.014, LowerLegL: 0.012, LowerLegR: 0.012, FootL: 0.008, FootR: 0.008,
};
// Broader shoulders and longer arms: the figure's 45 cm reach no rifle
const SPREAD = 0.024, REACH = 0.15, JOINT = 0.1174;
const widen = (x: number, y: number) => {
    const a = Math.abs(x);
    return Math.sign(x) * (a + (SPREAD * smooth(0.04, JOINT, a) + REACH * Math.max(0, a - JOINT)) * smooth(1.2, 1.36, y));
};

/** Sews pieces of kit onto bones. Everything is placed on a man who stands with his arms spread. */
class Tailor {
    parts: THREE.BufferGeometry[] = [];
    constructor(private slot: (bone: string) => number) {}
    /** `coat`: how much of the team's colour the piece takes, 0 to 1 */
    put(bone: string, g: THREE.BufferGeometry, hue: string, coat: number, at: V3, rot: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) {
        g.deleteAttribute('uv');
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)));
        const P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute;
        const c = new THREE.Color(hue), col = new Float32Array(P.count * 4), I = new Uint16Array(P.count * 4), W = new Float32Array(P.count * 4), slot = this.slot(bone);
        for (let i = 0; i < P.count; i++) {
            const [x, y, z, a, b, d] = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)];
            if (bone === 'Gun') P.setXYZ(i, x / K, y / K, z / K);
            else { P.setXYZ(i, widen(x, y) / K, -z / K, y / K - FLOOR); N.setXYZ(i, a, -d, b); }
            col.set([c.r, c.g, c.b, coat], i * 4);
            I[i * 4] = slot; W[i * 4] = 1;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 4));
        g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
        this.parts.push(g);
        return this;
    }
    box(bone: string, size: V3, hue: string, coat: number, at: V3, rot?: V3) { return this.put(bone, new THREE.BoxGeometry(...size), hue, coat, at, rot); }
    ball(bone: string, size: V3, hue: string, coat: number, at: V3, rot?: V3) { return this.put(bone, new THREE.SphereGeometry(1, 10, 7), hue, coat, at, rot, size); }
    /** A tube along Z, from `r0` behind to `r1` in front */
    tube(bone: string, r0: number, r1: number, len: number, hue: string, coat: number, at: V3, rot: V3 = [0, 0, 0], seg = 8) {
        return this.put(bone, new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2), hue, coat, at, rot);
    }
}

export interface Outfit {
    hair?: boolean;
    /** `vac`: on the Moon, where a head goes under glass */
    kit: (t: Tailor, side: Side, vac: boolean) => void;
    gun: (t: Tailor, side: Side) => void;
    /** Where the round leaves the gun */
    bore: V3;
    drill: Record<string, Drill>;
}

const tailored = (base: Rig, outfit: Outfit, side: Side, vac: boolean): { scene: THREE.Object3D, clips: THREE.AnimationClip[] } => {
    const scene = base.scene.clone(true); // skeletons are bound again below
    let old!: THREE.SkinnedMesh;
    scene.traverse((o: any) => { if (o.isSkinnedMesh) old = o; });
    const byName = new Map<string, THREE.Object3D>();
    scene.traverse(o => { byName.set(o.name, o); });
    const names = old.skeleton.bones.map(b => b.name), bind = old.skeleton.boneInverses.map(m => m.clone());

    // The bones move out with the arms
    const seat = bind.map(m => m.clone().invert()), moved = seat.map(m => { const p = new THREE.Vector3().setFromMatrixPosition(m), at = metres(p.x, p.y, p.z); return m.clone().setPosition(widen(at.x, at.y) / K, p.y, p.z); });
    names.forEach((n, i) => {
        const up = names.indexOf(byName.get(n)!.parent!.name);
        if (/Shoulder|Arm|Wrist/.test(n) && up >= 0) byName.get(n)!.position.setFromMatrixPosition(moved[up].clone().invert().multiply(moved[i]));
        bind[i] = moved[i].clone().invert();
    });
    const gun = new THREE.Bone();
    gun.name = 'Gun';
    byName.get('Chest')!.add(gun);
    names.push('Gun');
    bind.push(new THREE.Matrix4().makeScale(K / 100, K / 100, K / 100)); // the armature is in centimetres

    const g = old.geometry, [P, N, U, I, W] = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].map(k => g.getAttribute(k) as THREE.BufferAttribute);
    const chief = (v: number) => { let best = 0; for (let c = 1; c < 4; c++) if (W.getComponent(v, c) > W.getComponent(v, best)) best = c; return names[I.getComponent(v, best)]; };
    // Seams are doubled vertices with a normal each: fattened one by one they would gape
    const seam = new Map<string, THREE.Vector3>(), key = (v: number) => [P.getX(v), P.getY(v), P.getZ(v)].map(n => Math.round(n * 2000)).join();
    for (let v = 0; v < P.count; v++) { const k = key(v), sum = seam.get(k) ?? new THREE.Vector3(); seam.set(k, sum.add(new THREE.Vector3(N.getX(v), N.getY(v), N.getZ(v)))); }
    const cut = new Uint8Array(P.count), pos = new Float32Array(P.count * 3), col = new Float32Array(P.count * 4), tone = new THREE.Color();
    for (let v = 0; v < P.count; v++) {
        const bone = chief(v), cell = Math.floor(U.getX(v) * 8), out = seam.get(key(v))!.clone().normalize();
        let bulk = 0;
        for (let c = 0; c < 4; c++) bulk += W.getComponent(v, c) * (BULK[names[I.getComponent(v, c)]] ?? 0);
        const p = new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)).addScaledVector(out, bulk / K), at = metres(p.x, p.y, p.z);
        p.x = widen(at.x, at.y) / K;
        p.toArray(pos, v * 3);
        cut[v] = (cell === CELL.hair && !outfit.hair) || (cell === CELL.skin && /Wrist/.test(bone)) ? 1 : 0; // forty triangles of glove for a thousand of fingers
        const leg = /Leg|Foot/.test(bone), low = /Lower|Foot/.test(bone) && leg;
        const [hue, coat] = cell === CELL.cloth ? [HUE.cloth, 1]
            : cell === CELL.skin ? (/Arm/.test(bone) ? [HUE.cloth, 1] : [HUE.skin, 0])
            : cell === CELL.web ? (low && at.y < 0.42 ? [HUE.sole, 0] : leg ? [HUE.web, 0.25] : [HUE.web, 0.2])
            : cell === CELL.boot ? [HUE.boot, 0] : [HUE.brow, 0];
        tone.set(hue).multiplyScalar(leg ? 0.62 + 0.38 * smooth(0.25, 0.9, at.y) : 1); // the field sticks to his legs
        col.set([tone.r, tone.g, tone.b, coat as number], v * 4);
    }
    const body = new THREE.BufferGeometry(), slotOf = new Int32Array(P.count).fill(-1), kept: number[] = [], index: number[] = [];
    for (let i = 0; i < g.index!.count; i += 3) {
        const tri = [0, 1, 2].map(k => g.index!.getX(i + k));
        if (tri.some(v => cut[v])) continue;
        for (const v of tri) { if (slotOf[v] < 0) { slotOf[v] = kept.length; kept.push(v); } index.push(slotOf[v]); }
    }
    const take = (from: ArrayLike<number>, n: number, to: Float32Array | Uint16Array) => { kept.forEach((v, i) => { for (let c = 0; c < n; c++) to[i * n + c] = from[v * n + c]; }); return new THREE.BufferAttribute(to, n); };
    body.setAttribute('position', take(pos, 3, new Float32Array(kept.length * 3)));
    body.setAttribute('normal', take(N.array, 3, new Float32Array(kept.length * 3)));
    body.setAttribute('color', take(col, 4, new Float32Array(kept.length * 4)));
    body.setAttribute('skinIndex', take(I.array, 4, new Uint16Array(kept.length * 4)));
    body.setAttribute('skinWeight', take(W.array, 4, new Float32Array(kept.length * 4)));
    body.setIndex(index);

    const t = new Tailor(b => { const i = names.indexOf(b.replace(/[._]/g, '')); if (i < 0) throw new Error('no such bone: ' + b); return i; });
    outfit.kit(t, side, vac);
    outfit.gun(t, side);
    const whole = mergeBufferGeometries([body, ...t.parts], false)!;
    [body, ...t.parts].forEach(x => x.dispose());

    const mesh = new THREE.SkinnedMesh(whole, UNIFORM);
    mesh.name = 'Trooper';
    old.parent!.add(mesh);
    old.removeFromParent();
    mesh.position.copy(old.position); mesh.quaternion.copy(old.quaternion); mesh.scale.copy(old.scale);
    scene.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(names.map(n => (n === 'Gun' ? gun : byName.get(n)) as THREE.Bone), bind), new THREE.Matrix4());
    mesh.computeBoundingSphere(); // see leanRig
    mesh.boundingSphere!.radius *= 1.5;
    return { scene, clips: base.clips };
};
const UNIFORM = new THREE.MeshStandardMaterial({ name: 'Uniform', vertexColors: true, roughness: 0.85, metalness: 0 });

// ── The drill sergeant ──────────────────────────────────────────────────────

/** How he holds himself at one moment. Angles are [forward, to his left, onto his left side] */
interface Bearing {
    chest: V3;              // which way the chest looks
    loose?: number;         // how much of the clip's own chest shows through, 0 to 1
    bend?: number;          // leaning from the hips
    head?: V3;
    gun: V3;                // the trigger, from the middle of the chest
    aim: V3;                // where the muzzle points
    sights?: V3;            // which way is up for the gun
    left?: V3;              // his left hand somewhere else than on the gun, from the middle of the chest
    right?: V3;             // and his right
    kneel?: number;         // 0 standing, 1 down on the right knee
}
interface Drill {
    legs: string;                                   // the clip of the file it is made from
    span?: number;                                  // seconds, if not as long as that one
    tempo?: number;                                 // how much faster its legs go
    hold?: boolean;                                 // legs as they are at its first moment
    at?: (t: number, s: number) => Bearing;         // t: 0 to 1 through the clip, s: seconds
}
const FPS = 24;
const V = (v: V3) => new THREE.Vector3(...v);
const frame = (y: THREE.Vector3, z: THREE.Vector3) => { // a hand: along the fingers, out of its back
    const a = y.clone().normalize(), c = z.clone().addScaledVector(a, -z.dot(a)).normalize();
    return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(a, c), a, c);
};
// Where the hands sit on the gun
const HOLD = {
    R: { at: V([0.005, -0.045, -0.075]), turn: frame(V([0.18, -0.12, 1]), V([-1, 0.25, 0])) },
    L: { at: V([0.05, -0.05, -0.055]), turn: frame(V([-0.45, 0.35, 0.8]), V([0.55, -0.8, 0.1])) },
};
const FORE = 0.25; // how far ahead of the trigger the left hand goes
const lean = (r: V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ'));

const drilled = (scene: THREE.Object3D, clips: THREE.AnimationClip[], outfit: Outfit): Trooper => {
    const bones: THREE.Bone[] = [], by: Record<string, THREE.Bone> = {};
    scene.traverse((o: any) => { if (o.isBone) { bones.push(o); by[o.name] = o; } });
    const rest = bones.map(b => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
    const reset = () => bones.forEach((b, i) => { b.position.copy(rest[i].p); b.quaternion.copy(rest[i].q); b.scale.copy(rest[i].s); });
    scene.updateMatrixWorld(true);
    const spot = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
    const turnOf = (b: THREE.Object3D) => b.getWorldQuaternion(new THREE.Quaternion());
    const turnTo = (b: THREE.Object3D, q: THREE.Quaternion) => { b.quaternion.copy(turnOf(b.parent!).invert().multiply(q)); b.updateMatrixWorld(true); };
    const moveTo = (b: THREE.Object3D, p: THREE.Vector3) => { b.position.copy(b.parent!.worldToLocal(p.clone())); b.updateMatrixWorld(true); };
    const along = { arm: [spot(by.UpperArmR).distanceTo(spot(by.LowerArmR)), spot(by.LowerArmR).distanceTo(spot(by.WristR))], leg: [spot(by.UpperLegR).distanceTo(spot(by.LowerLegR)), spot(by.LowerLegR).distanceTo(spot(by.FootR))] };

    /** Two bones and a joint between them, so that the end of the second comes to `to` and the joint points at `pole` */
    const reach = (upper: THREE.Bone, lower: THREE.Bone, kind: 'arm' | 'leg', to: THREE.Vector3, pole: THREE.Vector3, hinge: 1 | -1) => {
        const from = spot(upper), [a, b] = along[kind], dir = to.clone().sub(from), d = Math.min(dir.length(), (a + b) * 0.995);
        dir.normalize();
        const c = (a * a + d * d - b * b) / (2 * a * d), side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
        const joint = from.clone().addScaledVector(dir, a * c).addScaledVector(side, a * Math.sqrt(Math.max(0, 1 - c * c))), end = from.clone().addScaledVector(dir, d);
        const one = joint.clone().sub(from).normalize(), two = end.sub(joint).normalize(), n = new THREE.Vector3().crossVectors(one, two).normalize().multiplyScalar(hinge);
        for (const [bone, y] of [[upper, one], [lower, two]] as const) {
            const m = kind === 'arm' ? new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, n), y, n) : new THREE.Matrix4().makeBasis(n, y, new THREE.Vector3().crossVectors(n, y));
            turnTo(bone, new THREE.Quaternion().setFromRotationMatrix(m));
        }
    };

    const out: THREE.AnimationClip[] = [], muzzle: Record<string, V3> = {}, pace: Record<string, number> = {};
    for (const [name, d] of Object.entries(outfit.drill)) {
        const src = clips.find(c => c.name === 'CharacterArmature|' + d.legs)!, span = d.span ?? src.duration / (d.tempo ?? 1), n = Math.max(2, Math.round(span * FPS) + 1);
        const lanes = src.tracks.map(t => { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name); return { bone: by[nodeName] as any, prop: propertyName, at: (t as any).createInterpolant() as THREE.Interpolant }; }).filter(l => l.bone);
        const times = Array.from({ length: n }, (_, i) => span * i / (n - 1)), P = bones.map(() => [] as number[]), Q = bones.map(() => [] as number[]);
        const soles: THREE.Vector3[][] = [[], []];
        times.forEach((s, i) => {
            const t = i / (n - 1);
            reset();
            for (const l of lanes) if (l.prop !== 'position' || !/Shoulder|Arm|Wrist/.test(l.bone.name)) l.bone[l.prop].fromArray(l.at.evaluate(d.hold ? 0 : (s * (d.tempo ?? 1)) % (src.duration + 1e-6)));
            scene.updateMatrixWorld(true);
            const how = d.at?.(t, s);
            if (how) {
                if (how.kneel) {
                    const k = how.kneel, hips = spot(by.Body), low = hips.clone().setY(THREE.MathUtils.lerp(hips.y, hips.y - 0.47, k));
                    const L = spot(by.FootL).lerp(V([0.13, 0.024, 0.24]), k), R = spot(by.FootR).lerp(V([-0.13, 0.13, -0.42]), k);
                    const flat = turnOf(by.FootL), toes = turnOf(by.FootR).slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V([1, 0, 0]), V([0, -0.86, 0.5]), V([0, -0.5, -0.86]))), k);
                    moveTo(by.Body, low.setX(0).setZ(-0.06 * k));
                    turnTo(by.Body, turnOf(by.Body).slerp(lean([0, -0.3, 0]), k));
                    moveTo(by.FootL, L); turnTo(by.FootL, flat.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V([1, 0, 0]), V([0, 0, 1]), V([0, -1, 0]))), k));
                    moveTo(by.FootR, R); turnTo(by.FootR, toes);
                    reach(by.UpperLegL, by.LowerLegL, 'leg', L, V([0.25, 0.4, 1]), 1);
                    reach(by.UpperLegR, by.LowerLegR, 'leg', R, V([-0.2, -0.6, 1]), 1);
                }
                if (how.bend) turnTo(by.Abdomen, lean([how.bend, 0, 0]).multiply(turnOf(by.Abdomen)));
                turnTo(by.Chest, lean(how.chest).slerp(turnOf(by.Chest), how.loose ?? 0));
                if (how.head) { turnTo(by.Neck, lean([how.head[0] * 0.5, how.head[1] * 0.6, how.head[2] * 0.5])); turnTo(by.Head, lean(how.head)); }
                const heart = spot(by.Chest), z = V(how.aim).normalize(), x = new THREE.Vector3().crossVectors(V(how.sights ?? [0, 1, 0]), z).normalize();
                const hold = new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z).setPosition(heart.clone().add(V(how.gun)));
                moveTo(by.Gun, new THREE.Vector3().setFromMatrixPosition(hold));
                turnTo(by.Gun, new THREE.Quaternion().setFromRotationMatrix(hold));
                for (const s of ['R', 'L'] as const) {
                    const own = s === 'R' ? how.right : how.left, h = HOLD[s], at = h.at.clone();
                    if (s === 'L') at.z += FORE;
                    const to = own ? heart.clone().add(V(own)) : at.applyMatrix4(hold);
                    reach(by['UpperArm' + s], by['LowerArm' + s], 'arm', to, s === 'R' ? V([-0.75, -0.8, -0.25]) : V([0.45, -1, 0.1]), s === 'R' ? 1 : -1);
                    if (!own) turnTo(by['Wrist' + s], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(hold).multiply(h.turn)));
                    else by['Wrist' + s].quaternion.identity();
                }
            } else {
                // The clip's own arms, as in death: the gun stays in his right hand until he hits the ground
                const wrist = new THREE.Matrix4().makeRotationFromQuaternion(turnOf(by.WristR)), hold = wrist.multiply(HOLD.R.turn.clone().invert());
                hold.setPosition(spot(by.WristR).sub(HOLD.R.at.clone().applyMatrix4(hold)));
                const fall = smooth(0.35, 0.8, t);
                const p = new THREE.Vector3().setFromMatrixPosition(hold), q = new THREE.Quaternion().setFromRotationMatrix(hold);
                moveTo(by.Gun, p.lerp(V([-0.55, 0.04, -0.35]), fall));
                turnTo(by.Gun, q.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.9, Math.PI / 2, 'YXZ')), fall));
            }
            soles[0].push(spot(by.FootL)); soles[1].push(spot(by.FootR));
            bones.forEach((b, k) => { P[k].push(...b.position.toArray()); Q[k].push(...b.quaternion.toArray()); });
            if (!i) muzzle[name] = V(outfit.bore).multiplyScalar(0.01).applyMatrix4(by.Gun.matrixWorld).toArray() as V3;
        });
        // A boot on the ground goes back exactly as fast as he goes forward
        const tread = soles.flatMap(foot => { const floor = Math.min(...foot.map(p => p.y)); return foot.slice(1).flatMap((p, i) => Math.max(p.y, foot[i].y) < floor + 0.035 ? [Math.abs(p.z - foot[i].z) * (n - 1) / span] : []); }).sort((a, b) => a - b);
        pace[name] = /Run|Walk|Stoop|Charge|Back/.test(name) ? tread[Math.floor(tread.length * 0.6)] ?? 0 : 0;
        const tracks: THREE.KeyframeTrack[] = [];
        const still = (v: number[], size: number) => v.every((x, i) => Math.abs(x - v[i % size]) < 1e-5);
        bones.forEach((b, k) => {
            const same = rest[k].p.toArray();
            if (!still(P[k], 3)) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', times, P[k]));
            else if (same.some((x, i) => Math.abs(x - P[k][i]) > 1e-6)) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', [0], P[k].slice(0, 3)));
            tracks.push(still(Q[k], 4) ? new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', [0], Q[k].slice(0, 4)) : new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, Q[k]));
        });
        out.push(new THREE.AnimationClip(name, span, tracks));
    }
    reset();
    scene.updateMatrixWorld(true);

    // Laid over whatever he is doing: the kick of the gun, and a hit
    const jolt = (name: string, span: number, r: V3, back: number) => new THREE.AnimationClip(name, span, [
        new THREE.QuaternionKeyframeTrack('Chest.quaternion', [0, span * 0.2, span], [...new THREE.Quaternion().toArray(), ...lean(r).toArray(), ...new THREE.Quaternion().toArray()]),
        ...(back ? [new THREE.VectorKeyframeTrack('Gun.position', [0, span * 0.2, span], [0, 0, 0, 0, 0, -back / 100, 0, 0, 0])] : []),
    ], THREE.AdditiveAnimationBlendMode);
    out.push(jolt('Kick', 0.17, [-0.075, 0, 0.01], 0.035), jolt('Flinch', 0.34, [0.26, 0.3, -0.12], 0));
    return { scene, clips: out, muzzle, pace };
};

// ── Who carries what ────────────────────────────────────────────────────────

const PI = Math.PI, sin = Math.sin, wave = (t: number, n = 1, at = 0) => sin((t * n + at) * 2 * PI);

const gloves = (t: Tailor, hue: string) => {
    for (const s of [1, -1]) t.ball(s > 0 ? 'Wrist.L' : 'Wrist.R', [0.05, 0.034, 0.042], hue, 0, [s * 0.612, 1.436, 0.002]).ball(s > 0 ? 'Wrist.L' : 'Wrist.R', [0.03, 0.03, 0.04], hue, 0, [s * 0.633, 1.41, 0.004]);
};
const helmet = (t: Tailor, side: Side, vac: boolean) => {
    if (vac) { t.put('Head', new THREE.SphereGeometry(0.2, 14, 10), '#eceef2', 0, [0, 1.69, -0.01]).put('Head', new THREE.SphereGeometry(0.17, 12, 8), '#d9a02c', 0, [0, 1.695, 0.08], [0, 0, 0], [1, 0.82, 0.72]); return; }
    const at: V3 = [0, 1.692, -0.008];
    if (side === 'W') {
        // A steel pot in its cloth cover, band and all
        t.put('Head', new THREE.SphereGeometry(1, 14, 6, 0, PI * 2, 0, PI * 0.5), HUE.cloth, 1, at, [0.04, 0, 0], [0.142, 0.152, 0.166])
            .put('Head', new THREE.CylinderGeometry(1, 1.1, 0.034, 14, 1, true), HUE.cloth, 1, [0, at[1] - 0.014, at[2] + 0.004], [0.04, 0, 0], [0.143, 1, 0.167])
            .put('Head', new THREE.CylinderGeometry(1.02, 1.03, 0.02, 14, 1, true), HUE.dark, 0, [0, at[1] + 0.022, at[2] + 0.001], [0.04, 0, 0], [0.142, 1, 0.166]);
    } else {
        // Deeper and steeper, a star on the front
        t.put('Head', new THREE.SphereGeometry(1, 14, 7, 0, PI * 2, 0, PI * 0.5), HUE.cloth, 1, [0, at[1] - 0.005, at[2]], [-0.05, 0, 0], [0.144, 0.172, 0.163])
            .put('Head', new THREE.CylinderGeometry(1, 1.17, 0.052, 14, 1, true), HUE.cloth, 1, [0, at[1] - 0.03, at[2]], [-0.05, 0, 0], [0.144, 1, 0.163])
            .put('Head', new THREE.CylinderGeometry(0.03, 0.03, 0.012, 5), HUE.gold, 0, [0, at[1] + 0.058, at[2] + 0.158], [PI / 2 - 0.35, 0, 0]);
    }
    t.box('Head', [0.012, 0.13, 0.014], HUE.web, 0, [0.112, 1.625, 0.02], [0.25, 0, 0]).box('Head', [0.012, 0.13, 0.014], HUE.web, 0, [-0.112, 1.625, 0.02], [0.25, 0, 0]);
};
const webbing = (t: Tailor) => {
    t.put('Abdomen', new THREE.CylinderGeometry(1, 1, 0.052, 14, 1, true), HUE.web, 0.1, [0, 1.128, -0.01], [0, 0, 0], [0.152, 1, 0.128])
        .box('Abdomen', [0.05, 0.05, 0.016], HUE.bright, 0, [0, 1.128, 0.121]);
    for (const s of [1, -1]) {
        t.box('Abdomen', [0.078, 0.092, 0.055], HUE.canvas, 0.1, [s * 0.082, 1.118, 0.112], [0, s * 0.25, 0]).box('Abdomen', [0.084, 0.03, 0.062], HUE.web, 0.1, [s * 0.082, 1.156, 0.113], [0, s * 0.25, 0])
            .box('Abdomen', [0.05, 0.085, 0.07], HUE.canvas, 0.1, [s * 0.158, 1.112, 0.035], [0, s * 0.2, 0])
            .box('Torso', [0.036, 0.3, 0.014], HUE.canvas, 0.1, [s * 0.07, 1.33, 0.106], [-0.05, 0, s * -0.1]);
    }
    t.ball('Body', [0.052, 0.07, 0.042], HUE.olive, 0.1, [-0.15, 1.05, -0.1]).box('Body', [0.03, 0.03, 0.03], HUE.dark, 0, [-0.15, 1.125, -0.1]);
};
const pack = (t: Tailor, side: Side) => {
    t.box('Chest', [0.27, 0.31, 0.13], HUE.canvas, 0.04, [0, 1.345, -0.19]).box('Chest', [0.285, 0.1, 0.145], HUE.web, 0.04, [0, 1.47, -0.192], [0.12, 0, 0])
        .box('Chest', [0.15, 0.13, 0.05], HUE.web, 0.04, [0, 1.29, -0.27]);
    for (const s of [1, -1]) t.box('Chest', [0.055, 0.19, 0.095], HUE.web, 0.04, [s * 0.155, 1.3, -0.185]).box('Chest', [0.026, 0.34, 0.012], HUE.dark, 0, [s * 0.075, 1.36, -0.258]);
    const roll: [number, V3] = [0.056, [0, 1.565, -0.185]];
    t.put('Chest', new THREE.CylinderGeometry(roll[0], roll[0], 0.36, 10), side === 'W' ? HUE.olive : HUE.cloth, side === 'W' ? 0.15 : 0.8, roll[1], [0, 0, PI / 2]);
    for (const s of [1, -1]) t.put('Chest', new THREE.CylinderGeometry(0.06, 0.06, 0.022, 10), HUE.dark, 0, [s * 0.09, 1.565, -0.185], [0, 0, PI / 2]);
    // The spade, handle up
    t.box('Chest', [0.02, 0.26, 0.02], HUE.wood, 0, [-0.2, 1.36, -0.2]).box('Chest', [0.085, 0.11, 0.014], HUE.steel, 0, [-0.2, 1.2, -0.2]);
};
const grenades = (t: Tailor) => {
    for (const [x, y] of [[0.105, 1.395], [-0.105, 1.395], [0.108, 1.31]]) t.ball('Chest', [0.028, 0.036, 0.028], HUE.olive, 0, [x, y, 0.113]).box('Chest', [0.012, 0.022, 0.012], HUE.bright, 0, [x, y + 0.042, 0.113]);
};

const rifle = (t: Tailor, side: Side) => {
    const G = 'Gun';
    if (side === 'W') {
        // Black, straight stock, carrying handle
        t.box(G, [0.046, 0.078, 0.25], HUE.steel, 0, [0, 0.016, 0.0]).box(G, [0.04, 0.1, 0.2], HUE.dark, 0, [0, -0.012, -0.21]).box(G, [0.044, 0.12, 0.024], HUE.dark, 0, [0, -0.02, -0.315])
            .box(G, [0.06, 0.062, 0.24], HUE.dark, 0, [0, 0.022, 0.24]).tube(G, 0.014, 0.012, 0.24, HUE.steel, 0, [0, 0.026, 0.46]).tube(G, 0.02, 0.018, 0.055, HUE.dark, 0, [0, 0.026, 0.575])
            .box(G, [0.02, 0.018, 0.17], HUE.steel, 0, [0, 0.1, 0.0]).box(G, [0.018, 0.05, 0.02], HUE.steel, 0, [0, 0.075, -0.07]).box(G, [0.018, 0.05, 0.02], HUE.steel, 0, [0, 0.075, 0.07])
            .box(G, [0.012, 0.055, 0.016], HUE.steel, 0, [0, 0.06, 0.38]).box(G, [0.028, 0.13, 0.062], HUE.bright, 0, [0, -0.085, 0.075], [-0.12, 0, 0]);
    } else {
        // Wood, and the magazine bent like a banana
        t.box(G, [0.048, 0.074, 0.25], HUE.steel, 0, [0, 0.016, 0.0]).box(G, [0.04, 0.085, 0.21], HUE.wood, 0, [0, -0.026, -0.215], [-0.16, 0, 0]).box(G, [0.044, 0.105, 0.02], HUE.steel, 0, [0, -0.045, -0.318], [-0.16, 0, 0])
            .box(G, [0.062, 0.06, 0.2], HUE.wood, 0, [0, 0.014, 0.22]).tube(G, 0.018, 0.018, 0.2, HUE.wood, 0, [0, 0.062, 0.22]).tube(G, 0.013, 0.012, 0.26, HUE.steel, 0, [0, 0.02, 0.45]).tube(G, 0.018, 0.022, 0.045, HUE.steel, 0, [0, 0.02, 0.585])
            .box(G, [0.012, 0.06, 0.016], HUE.steel, 0, [0, 0.05, 0.5]).box(G, [0.03, 0.09, 0.062], HUE.wood, 0, [0, -0.06, 0.085], [-0.15, 0, 0]).box(G, [0.03, 0.09, 0.058], HUE.wood, 0, [0, -0.135, 0.115], [-0.5, 0, 0]);
    }
    t.box(G, [0.032, 0.095, 0.042], side === 'W' ? HUE.dark : HUE.wood, 0, [0, -0.062, -0.035], [0.35, 0, 0]);
    // The bayonet stays on: he is the one who charges
    t.box(G, [0.007, 0.026, 0.2], HUE.bright, 0, [0, -0.004, 0.68]).box(G, [0.02, 0.03, 0.05], HUE.dark, 0, [0, -0.004, 0.565]);
};

/** Shouldered, cheek on the stock. The left shoulder comes forward, or the arm would not reach. */
const aimed = (chest = 0.05, more: Partial<Bearing> = {}): Bearing => ({ chest: [chest, -0.62, 0], bend: 0.06, gun: [-0.085, 0.115, 0.345], aim: [0, 0, 1], head: [0.16, -0.12, -0.2], ...more });
/** Across the body, muzzle down: ready, not aiming */
const ready = (t: number, more: Partial<Bearing> = {}): Bearing => ({ chest: [0.04, -0.25, 0], gun: [-0.1, -0.13 + 0.006 * wave(t), 0.24], aim: [0.55, -0.5 + 0.02 * wave(t), 0.7], head: [0.02, 0.35 * sin(2 * PI * t) * Math.abs(sin(PI * t)), 0], ...more });
/** Held up in front of him while he runs */
const port = (t: number, more: Partial<Bearing> = {}): Bearing => ({
    chest: [0.2, -0.12 + 0.1 * wave(t), 0], loose: 0.35, bend: 0.1, gun: [-0.11 + 0.012 * wave(t), -0.14 + 0.02 * wave(t, 2), 0.2], aim: [0.62, 0.62 + 0.05 * wave(t, 2), 0.42], head: [0.02, 0, 0], ...more,
});

const RIFLEMAN: Outfit = {
    kit: (t, side, vac) => { helmet(t, side, vac); webbing(t); pack(t, side); grenades(t); gloves(t, HUE.glove); },
    gun: rifle,
    bore: [0, 0.026, 0.62],
    drill: {
        Stand: { legs: 'Idle_Gun', at: t => ready(t) },
        Walk: { legs: 'Walk', at: t => ready(t, { gun: [-0.1, -0.13 + 0.012 * wave(t, 2), 0.24], head: [0.02, 0, 0] }) },
        Run: { legs: 'Run', at: t => port(t) },
        Stoop: { legs: 'Run', at: t => port(t, { bend: 0.42, chest: [0.72, -0.15 + 0.08 * wave(t), 0], loose: 0.1, gun: [-0.1, -0.2 + 0.015 * wave(t, 2), 0.24], aim: [0.6, 0.1, 0.75], head: [0.1, 0, 0] }) },
        Charge: { legs: 'Run', tempo: 1.35, at: t => port(t, { bend: 0.2, chest: [0.34, -0.5 + 0.07 * wave(t), 0], loose: 0.1, gun: [-0.15, -0.16 + 0.014 * wave(t, 2), 0.3], aim: [0.04, 0.03 + 0.03 * wave(t, 2), 1] }) },
        Fire: { legs: 'Idle_Gun', at: t => aimed(0.05 + 0.006 * wave(t)) },
        RunFire: { legs: 'Run_Shoot', at: t => aimed(0.12, { gun: [-0.085, 0.11 + 0.008 * wave(t, 2), 0.345], bend: 0.12 }) },
        Back: { legs: 'Run_Back', at: t => aimed(0.02, { gun: [-0.085, 0.11 + 0.008 * wave(t, 2), 0.345] }) },
        Kneel: { legs: 'Idle_Gun', hold: true, at: t => ready(t, { kneel: 1, chest: [0.12, -0.3, 0], gun: [-0.08, -0.1 + 0.006 * wave(t), 0.27], aim: [0.45, -0.12, 0.85] }) },
        KneelFire: { legs: 'Idle_Gun', hold: true, at: t => aimed(0.1 + 0.005 * wave(t), { kneel: 1 }) },
        Throw: {
            legs: 'Idle_Gun', hold: true, span: 0.95, at: t => {
                // From behind his ear, over the top, and through
                const over = smooth(0, 0.28, t), back = smooth(0.58, 1, t), swing: V3 = [-0.3 + 0.32 * over, 0.42 + 0.1 * sin(PI * over) - 0.5 * smooth(0.24, 0.5, t), -0.22 + 0.68 * over];
                const home: V3 = [-0.1, -0.17, 0.17];
                return {
                    chest: [0.02 + 0.3 * over * (1 - back), -0.75 + 1.05 * over * (1 - back) + 0.5 * back, 0], bend: 0.12 * over * (1 - back), gun: [0.1 - 0.2 * back, -0.13, 0.24], aim: [0.5, 0.6 - 1.1 * back, 0.5 + 0.2 * back], head: [0, 0, 0],
                    right: t > 0.97 ? undefined : swing.map((v, i) => v + (home[i] - v) * back) as V3,
                };
            },
        },
        Death: { legs: 'Death' },
    },
};

export const OUTFITS = { rifleman: RIFLEMAN } satisfies Record<string, Outfit>;
export type Role = keyof typeof OUTFITS;

const READY = new WeakMap<THREE.Object3D, Map<string, Trooper>>();
/** The model with its kit on and its drill learned, made once per role and side */
export const trooper = (scene: THREE.Object3D, animations: THREE.AnimationClip[], role: Role, side: Side, vac = false): Trooper => {
    let made = READY.get(scene);
    if (!made) READY.set(scene, made = new Map());
    const key = role + side + vac;
    let t = made.get(key);
    if (!t) {
        const outfit: Outfit = OUTFITS[role], cut = tailored(leanRig(scene, animations, GRIP), outfit, side, vac);
        made.set(key, t = drilled(cut.scene, cut.clips, outfit));
    }
    return t;
};
