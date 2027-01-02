// @lat: [[lat.md/unit-models#Unit models#Troopers]]
import { mergeBufferGeometries, SkeletonUtils } from 'three-stdlib';
import * as THREE from 'three';
import type { V3 } from './kit';
import { leanRig, type Rig, type Stiff } from './rig';
import { lcg } from './groundTexture';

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
/** What he hides on. The sniper's rags are cut to it; on 'vac' heads go under glass */
export type Ground = 'green' | 'sand' | 'snow' | 'ash' | 'city' | 'vac';
/** What a man is up to, as far as his choice of clip goes */
export interface Doing {
    going: boolean; slow: boolean; charging: boolean; backwards: boolean; throwing: boolean;
    shooting: boolean;
    task?: string;      // what an engineer is at: 'weld', 'mend' (a bridge) or 'mine'
    ducks: boolean;     // under fire, or behind a tank
    low: boolean;       // ordered to stay, dug in, in cover, or here for a while
    still: number;      // how long he has been standing here, in sim ms
    drop?: number;      // a paratrooper: sim ms since he touched down, less than 0 while he hangs in the air
    rolls?: boolean;    // and whether he went over his shoulder
    upright: boolean;   // driven by hand or up to his knees in a river: he does not lie down
    wades?: boolean;    // up to his hips in one: whoever has a rifle holds it over his head
}
export interface Trooper extends Rig {
    pick: (d: Doing) => string;
    /** How long he takes to get into a clip, in seconds, if not 0.16 */
    ease: Record<string, number>;
    /** The clips he lies down in */
    flat: Set<string>;
    /** Where the glass of his scope is, or the arc of his torch, per clip */
    glass: Record<string, V3>;
    /** Something on his gun spins, and it fires a stream rather than shots */
    spins: boolean;
    /** He has a torch, and `glass` is where it burns */
    welds: boolean;
    /** What comes out of it is fire: where the nozzle is, in the frame of the bone 'Gun' */
    nozzle?: V3;
    /** The clips that begin with every shot */
    once: Set<string>;
    /** What his hands do after a shot, by the clip he is in: the name of one that is laid over it */
    work: Record<string, string>;
    /** and how long after it, in sim ms */
    lag: number;
    steady: boolean;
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
const widener = (broad = 0) => (x: number, y: number) => {
    const a = Math.abs(x);
    return Math.sign(x) * (a + ((SPREAD + broad) * smooth(0.04, JOINT, a) + REACH * Math.max(0, a - JOINT)) * smooth(1.2, 1.36, y) * (1 - smooth(1.54, 1.6, y))); // not the head
};

// What moves by itself: the gun, what spins on it, the links of a belt or hose
const OWN_FRAME = /^(Gun|Spin|Link|Tool)/;
/** Sews pieces of kit onto bones. Everything is placed on a man who stands with his arms spread. */
class Tailor {
    parts: THREE.BufferGeometry[] = [];
    constructor(private slot: (bone: string) => number, private widen: (x: number, y: number) => number) {}
    /** `coat`: how much of the team's colour the piece takes, 0 to 1 */
    put(bone: string, g: THREE.BufferGeometry, hue: string, coat: number, at: V3, rot: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) {
        g.deleteAttribute('uv');
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)));
        const P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute;
        const c = new THREE.Color(hue), col = new Float32Array(P.count * 4), I = new Uint16Array(P.count * 4), W = new Float32Array(P.count * 4), slot = this.slot(bone);
        for (let i = 0; i < P.count; i++) {
            const [x, y, z, a, b, d] = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)];
            if (OWN_FRAME.test(bone)) P.setXYZ(i, x / K, y / K, z / K);
            else { P.setXYZ(i, this.widen(x, y) / K, -z / K, y / K - FLOOR); N.setXYZ(i, a, -d, b); }
            col.set([c.r, c.g, c.b, coat], i * 4);
            I[i * 4] = slot; W[i * 4] = 1;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 4));
        g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
        this.parts.push(g);
        return this;
    }
    /** Shades the last piece as if it lay on something round that faces this way: rags and leaves, which glitter otherwise */
    soft(out: V3) {
        const N = this.parts[this.parts.length - 1].getAttribute('normal') as THREE.BufferAttribute, l = Math.hypot(...out) || 1;
        for (let i = 0; i < N.count; i++) N.setXYZ(i, out[0] / l, -out[2] / l, out[1] / l);
        return this;
    }
    box(bone: string, size: V3, hue: string, coat: number, at: V3, rot?: V3) { return this.put(bone, new THREE.BoxGeometry(...size), hue, coat, at, rot); }
    ball(bone: string, size: V3, hue: string, coat: number, at: V3, rot?: V3) { return this.put(bone, new THREE.SphereGeometry(1, 10, 7), hue, coat, at, rot, size); }
    /** A tube along Z, from `r0` behind to `r1` in front */
    tube(bone: string, r0: number, r1: number, len: number, hue: string, coat: number, at: V3, rot: V3 = [0, 0, 0], seg = 8) {
        return this.put(bone, new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2), hue, coat, at, rot);
    }
}

/** Where a thing is, which way its front points, and what is up for it */
interface Place { at: V3; aim: V3; up?: V3 }
export interface Outfit {
    hair?: boolean;
    face?: string;
    /** Metres of shoulder and shares of flesh more than the figure has, and arms without sleeves */
    broad?: number;
    brawn?: number;
    bare?: boolean;
    /** Something on the gun that turns about its own long axis: where that is. Its pieces go on the bone 'Spin' */
    spin?: V3;
    /** A belt or hose from a place on his back to one on the gun. Its links are bones of their own, laid along a curve in every pose */
    hose?: { from: V3; out: V3; to: V3; into: V3; links: number; link: (t: Tailor, bone: string) => void };
    /** What else he carries: a bone of its own each, called 'Tool' and a name. Where it hangs, given on a man who stands with his arms spread */
    tools?: Record<string, { on: string; home: Place; make: (t: Tailor, bone: string) => void }>;
    /** Where the left hand holds the gun, if not under the fore-end */
    fore?: { at: THREE.Vector3; turn: THREE.Matrix4 };
    /** Set if the kit is cut to the ground he fights on */
    local?: boolean;
    kit: (t: Tailor, side: Side, ground: Ground) => void;
    pick?: (d: Doing) => string;
    gun: (t: Tailor, side: Side) => void;
    /** Where the round leaves the gun */
    bore: V3;
    /** It throws fire, not rounds */
    burns?: boolean;
    /** The front of the scope, if there is one */
    glass?: V3;
    /** The end of a torch: which tool, and where on it */
    arc?: { tool: string; at: V3 };
    /** He walks when he gets somewhere, not when the engine says so: a medic's speed pulses with every fourth tick */
    steady?: boolean;
    /** The hand that keeps what he carries when he falls, if not the right one */
    keeps?: 'L';
    /** How long after a shot he starts to work on his gun, in sim ms, if not 420 */
    lag?: number;
    drill: Record<string, Drill>;
}

const tailored = (base: Rig, outfit: Outfit, side: Side, ground: Ground, grade = 0): { scene: THREE.Object3D, clips: THREE.AnimationClip[] } => {
    const scene = base.scene.clone(true); // skeletons are bound again below
    let old!: THREE.SkinnedMesh;
    scene.traverse((o: any) => { if (o.isSkinnedMesh) old = o; });
    const byName = new Map<string, THREE.Object3D>();
    scene.traverse(o => { byName.set(o.name, o); });
    const names = old.skeleton.bones.map(b => b.name), bind = old.skeleton.boneInverses.map(m => m.clone());

    // The bones move out with the arms
    const widen = widener(outfit.broad), seat = bind.map(m => m.clone().invert()), moved = seat.map(m => { const p = new THREE.Vector3().setFromMatrixPosition(m), at = metres(p.x, p.y, p.z); return m.clone().setPosition(widen(at.x, at.y) / K, p.y, p.z); });
    names.forEach((n, i) => {
        const up = names.indexOf(byName.get(n)!.parent!.name);
        if (/Shoulder|Arm|Wrist/.test(n) && up >= 0) byName.get(n)!.position.setFromMatrixPosition(moved[up].clone().invert().multiply(moved[i]));
        bind[i] = moved[i].clone().invert();
    });
    const extra = (name: string, on: string, at: V3 = [0, 0, 0]) => {
        const b = new THREE.Bone();
        b.name = name;
        b.position.set(...at).multiplyScalar(0.01); // the armature is in centimetres
        byName.get(on)!.add(b);
        byName.set(name, b);
        names.push(name);
        bind.push(new THREE.Matrix4().makeScale(K / 100, K / 100, K / 100));
    };
    extra('Gun', 'Chest');
    if (outfit.spin) extra('Spin', 'Gun', outfit.spin);
    for (let i = 0; i < (outfit.hose?.links ?? 0); i++) extra('Link' + i, 'Chest');
    for (const [name, { on }] of Object.entries(outfit.tools ?? {})) extra('Tool' + name, on);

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
        const p = new THREE.Vector3(P.getX(v), P.getY(v), P.getZ(v)).addScaledVector(out, bulk * (outfit.brawn ?? 1) / K), at = metres(p.x, p.y, p.z);
        p.x = widen(at.x, at.y) / K;
        p.toArray(pos, v * 3);
        cut[v] = (cell === CELL.hair && !outfit.hair) || (cell === CELL.skin && /Wrist/.test(bone)) ? 1 : 0; // forty triangles of glove for a thousand of fingers
        const leg = /Leg|Foot/.test(bone), low = /Lower|Foot/.test(bone) && leg;
        const [hue, coat] = cell === CELL.cloth ? [HUE.cloth, 1]
            : cell === CELL.skin ? (/Arm/.test(bone) && (!outfit.bare || ground === 'vac') ? [HUE.cloth, 1] : [outfit.face ?? HUE.skin, 0])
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

    const t = new Tailor(b => { const i = names.indexOf(b.replace(/[._]/g, '')); if (i < 0) throw new Error('no such bone: ' + b); return i; }, widen);
    outfit.kit(t, side, ground);
    outfit.gun(t, side);
    if (grade) decorate(t, outfit, grade);
    for (let i = 0; i < (outfit.hose?.links ?? 0); i++) outfit.hose!.link(t, 'Link' + i);
    for (const [name, tool] of Object.entries(outfit.tools ?? {})) tool.make(t, 'Tool' + name);
    const whole = mergeBufferGeometries([body, ...t.parts], false)!;
    [body, ...t.parts].forEach(x => x.dispose());

    const mesh = new THREE.SkinnedMesh(whole, UNIFORM);
    mesh.name = 'Trooper';
    old.parent!.add(mesh);
    old.removeFromParent();
    mesh.position.copy(old.position); mesh.quaternion.copy(old.quaternion); mesh.scale.copy(old.scale);
    scene.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(names.map(n => byName.get(n) as THREE.Bone), bind), new THREE.Matrix4());
    mesh.computeBoundingSphere(); // see leanRig
    mesh.boundingSphere!.radius *= 1.5;
    return { scene, clips: base.clips };
};
export const UNIFORM = new THREE.MeshStandardMaterial({ name: 'Uniform', vertexColors: true, roughness: 0.85, metalness: 0 });

// ── The drill sergeant ──────────────────────────────────────────────────────

/** How he holds himself at one moment. Angles are [forward, to his left, onto his left side] */
interface Bearing {
    chest: V3;              // which way the chest looks
    loose?: number;         // how much of the clip's own chest shows through, 0 to 1
    bend?: number;          // leaning from the hips
    head?: V3;
    gun: V3;                // the trigger, from the middle of the chest
    stands?: boolean;       // the gun stands on the ground: `gun` is from the spot he stands on
    aim: V3;                // where the muzzle points
    sights?: V3;            // which way is up for the gun
    left?: V3;              // his left hand somewhere else than on the gun, from the middle of the chest
    right?: V3;             // and his right
    grip?: V3;              // his right hand off its place on the gun, in the gun's own frame
    neck?: V3;
    kneel?: number;         // 0 standing, 1 down on the right knee
    feet?: [V3, V3];        // where he plants his left and right foot, on the ground
    crouch?: number;        // how much lower his hips are than in the clip, in metres
    lie?: number;           // 1: flat on his belly
    use?: Place & { tool: string }; // a tool in his right hand, from the middle of the chest
    wear?: Record<string, Place>;   // a tool that hangs somewhere else than at home, on the same bone
    lay?: Record<string, Place>;    // or lies about: where, from the spot he stands on
}
interface Drill {
    legs: string;                                   // the clip of the file it is made from
    span?: number;                                  // seconds, if not as long as that one
    tempo?: number;                                 // how much faster its legs go
    hold?: boolean;                                 // legs as they are at its first moment
    ease?: number;                                  // seconds to get into it
    work?: string;                                  // what is laid over it after a shot
    once?: boolean;                                 // it starts with every shot, and he waits in its last moment for the next
    over?: boolean;                                 // it is such a thing: only what the right arm does differently from its first moment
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

    // The belt: a curve from his back to the gun, the links laid along it
    let skin!: THREE.SkinnedMesh;
    scene.traverse((o: any) => { if (o.isSkinnedMesh) skin = o; });
    const home = skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(by.Chest)], wide = widener(outfit.broad);
    const onChest = ([x, y, z]: V3) => new THREE.Vector3(wide(x, y) / K, -z / K, y / K - FLOOR).applyMatrix4(home).applyMatrix4(by.Chest.matrixWorld);
    const boneOf = (name: string) => skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(by[name])];
    /** Tools hang on him wherever they belong, and turn with the bone they hang on */
    const hangTools = (how?: Bearing) => {
        for (const [name, tool] of Object.entries(outfit.tools ?? {})) {
            if (how?.use?.tool === name) continue;
            const down = how?.lay?.[name];
            if (down) {
                const z = V(down.aim).normalize(), x = new THREE.Vector3().crossVectors(V(down.up ?? [0, 1, 0]), z).normalize();
                moveTo(by['Tool' + name], V(down.at)); turnTo(by['Tool' + name], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)));
                continue;
            }
            const { at, aim, up = [0, 1, 0] } = how?.wear?.[name] ?? tool.home, on = (v: V3) => new THREE.Vector3(wide(v[0], v[1]) / K, -v[2] / K, v[1] / K - FLOOR).applyMatrix4(boneOf(tool.on)).applyMatrix4(by[tool.on].matrixWorld);
            const way = (d: V3) => on(at.map((v, i) => v + d[i] * 0.01) as V3).sub(on(at)).normalize(), z = way(aim), x = new THREE.Vector3().crossVectors(way(up), z).normalize();
            moveTo(by['Tool' + name], on(at));
            turnTo(by['Tool' + name], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)));
        }
    };
    const layHose = () => {
        const h = outfit.hose;
        if (!h) return;
        const on = (v: V3) => V(v).multiplyScalar(0.01).applyMatrix4(by.Gun.matrixWorld), add = (a: V3, b: V3) => a.map((v, i) => v + b[i]) as V3;
        const curve = new THREE.CubicBezierCurve3(onChest(h.from), onChest(add(h.from, h.out)), on(add(h.to, h.into)), on(h.to)), up = new THREE.Vector3().setFromMatrixColumn(by.Chest.matrixWorld, 1).normalize();
        for (let i = 0; i < h.links; i++) {
            const u = (i + 0.5) / h.links, z = curve.getTangentAt(u), x = new THREE.Vector3().crossVectors(up, z).normalize();
            moveTo(by['Link' + i], curve.getPointAt(u));
            turnTo(by['Link' + i], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)));
        }
    };

    const out: THREE.AnimationClip[] = [], muzzle: Record<string, V3> = {}, pace: Record<string, number> = {}, ease: Record<string, number> = {}, work: Record<string, string> = {}, glass: Record<string, V3> = {}, flat = new Set<string>(), once = new Set<string>();
    for (const [name, d] of Object.entries(outfit.drill)) {
        if (d.ease) ease[name] = d.ease;
        if (d.work) work[name] = d.work;
        if (d.once) once.add(name);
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
                if (how.crouch || how.feet) {
                    const feet = (['L', 'R'] as const).map((s, i) => { const at = spot(by['Foot' + s]); return { s, at: how.feet ? V(how.feet[i]).setY(at.y + how.feet[i][1]) : at, turn: turnOf(by['Foot' + s]) }; });
                    moveTo(by.Body, spot(by.Body).add(V([0, -(how.crouch ?? 0), 0])));
                    for (const f of feet) {
                        moveTo(by['Foot' + f.s], f.at); turnTo(by['Foot' + f.s], f.turn);
                        reach(by['UpperLeg' + f.s], by['LowerLeg' + f.s], 'leg', f.at, V([f.s === 'L' ? 0.2 : -0.2, 0.2, 1]), 1);
                    }
                }
                if (how.lie) {
                    // Hips on the ground, one leg straight, the other knee drawn out to the side
                    const k = how.lie, flat = (b: THREE.Bone, r: V3) => turnTo(b, turnOf(b).slerp(lean(r), k));
                    moveTo(by.Body, spot(by.Body).lerp(V([0.03, 0.14, -0.42]), k));
                    flat(by.Body, [1.55, 0.12, 0]); flat(by.Abdomen, [1.45, 0.06, 0]); flat(by.Torso, [1.28, 0, 0]);
                    for (const [s, at, knee, toe] of [['L', [0.24, 0.07, -1.2], [0.3, -1, 0], [0.45, -0.25, -0.85]], ['R', [-0.36, 0.07, -1.0], [-1, -0.15, 0.3], [-0.8, -0.2, -0.55]]] as [string, V3, V3, V3][]) {
                        const to = spot(by['Foot' + s]).lerp(V(at), k), turn = turnOf(by['Foot' + s]).slerp(new THREE.Quaternion().setFromRotationMatrix(frame(V(toe), V([0, 1, 0]))), k);
                        moveTo(by['Foot' + s], to); turnTo(by['Foot' + s], turn);
                        reach(by['UpperLeg' + s], by['LowerLeg' + s], 'leg', to, V(knee), 1);
                    }
                }
                if (how.bend) turnTo(by.Abdomen, lean([how.bend, 0, 0]).multiply(turnOf(by.Abdomen)));
                turnTo(by.Chest, lean(how.chest).slerp(turnOf(by.Chest), how.loose ?? 0));
                if (how.head) { turnTo(by.Neck, lean(how.neck ?? [how.head[0] * 0.5, how.head[1] * 0.6, how.head[2] * 0.5])); turnTo(by.Head, lean(how.head)); }
                const heart = spot(by.Chest), z = V(how.aim).normalize(), x = new THREE.Vector3().crossVectors(V(how.sights ?? [0, 1, 0]), z).normalize();
                const hold = new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z).setPosition(how.stands ? V(how.gun) : heart.clone().add(V(how.gun)));
                moveTo(by.Gun, new THREE.Vector3().setFromMatrixPosition(hold));
                turnTo(by.Gun, new THREE.Quaternion().setFromRotationMatrix(hold));
                const held = hold.clone(); // what his right hand is on: the gun, or a tool
                if (how.use) {
                    const z = V(how.use.aim).normalize(), x = new THREE.Vector3().crossVectors(V(how.use.up ?? [0, 1, 0]), z).normalize(), it = by['Tool' + how.use.tool];
                    held.makeBasis(x, new THREE.Vector3().crossVectors(z, x), z).setPosition(heart.clone().add(V(how.use.at)));
                    moveTo(it, new THREE.Vector3().setFromMatrixPosition(held));
                    turnTo(it, new THREE.Quaternion().setFromRotationMatrix(held));
                }
                for (const s of ['R', 'L'] as const) {
                    const own = s === 'R' ? how.right : how.left, h = s === 'L' && outfit.fore || HOLD[s], at = h.at.clone(), on = s === 'R' ? held : hold;
                    if (s === 'L') at.z += outfit.fore ? 0 : FORE; else if (how.grip) at.add(V(how.grip));
                    const to = own ? heart.clone().add(V(own)) : at.applyMatrix4(on);
                    reach(by['UpperArm' + s], by['LowerArm' + s], 'arm', to, s === 'R' ? V([-0.75, -0.8, -0.25]) : V([0.45, -1, 0.1]), s === 'R' ? 1 : -1);
                    if (!own) turnTo(by['Wrist' + s], new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(on).multiply(h.turn)));
                    else by['Wrist' + s].quaternion.identity();
                }
            } else {
                // The clip's own arms, as in death: the gun stays in his right hand until he hits the ground
                const s = outfit.keeps ?? 'R', wrist = new THREE.Matrix4().makeRotationFromQuaternion(turnOf(by['Wrist' + s])), hold = wrist.multiply(HOLD[s].turn.clone().invert());
                hold.setPosition(spot(by['Wrist' + s]).sub(HOLD[s].at.clone().applyMatrix4(hold)));
                const fall = smooth(0.35, 0.8, t);
                const p = new THREE.Vector3().setFromMatrixPosition(hold), q = new THREE.Quaternion().setFromRotationMatrix(hold);
                moveTo(by.Gun, p.lerp(V([s === 'R' ? -0.55 : 0.55, 0.04, -0.35]), fall));
                turnTo(by.Gun, q.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.9, Math.PI / 2, 'YXZ')), fall));
            }
            layHose();
            hangTools(how);
            soles[0].push(spot(by.FootL)); soles[1].push(spot(by.FootR));
            bones.forEach((b, k) => { P[k].push(...b.position.toArray()); Q[k].push(...b.quaternion.toArray()); });
            if (!i) {
                const onGun = (v: V3) => V(v).multiplyScalar(0.01).applyMatrix4(by.Gun.matrixWorld).toArray() as V3;
                muzzle[name] = onGun(outfit.bore);
                if (outfit.glass) glass[name] = onGun(outfit.glass);
                if (outfit.arc) glass[name] = V(outfit.arc.at).multiplyScalar(0.01).applyMatrix4(by['Tool' + outfit.arc.tool].matrixWorld).toArray() as V3;
                if (how?.lie) flat.add(name);
            }
        });
        // A boot on the ground goes back exactly as fast as he goes forward
        const tread = soles.flatMap(foot => { const floor = Math.min(...foot.map(p => p.y)); return foot.slice(1).flatMap((p, i) => Math.max(p.y, foot[i].y) < floor + 0.035 ? [Math.abs(p.z - foot[i].z) * (n - 1) / span] : []); }).sort((a, b) => a - b);
        pace[name] = /Run|Walk|Stoop|Charge|Back|Wade$/.test(name) ? tread[Math.floor(tread.length * 0.6)] ?? 0 : 0;
        const tracks: THREE.KeyframeTrack[] = [];
        const still = (v: number[], size: number) => v.every((x, i) => Math.abs(x - v[i % size]) < 1e-5);
        bones.forEach((b, k) => {
            if (b.name === 'Spin') return; // turned by whoever fires it
            const same = rest[k].p.toArray();
            if (!still(P[k], 3)) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', times, P[k]));
            else if (same.some((x, i) => Math.abs(x - P[k][i]) > 1e-6)) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', [0], P[k].slice(0, 3)));
            tracks.push(still(Q[k], 4) ? new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', [0], Q[k].slice(0, 4)) : new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, Q[k]));
        });
        const clip = new THREE.AnimationClip(name, span, d.over ? tracks.filter(t => /(Shoulder|Arm|Wrist)R\./.test(t.name) && t.times.length > 1) : tracks);
        out.push(d.over ? THREE.AnimationUtils.makeClipAdditive(clip) : clip);
    }
    reset();
    scene.updateMatrixWorld(true);

    // Laid over whatever he is doing: the kick of the gun, and a hit
    const jolt = (name: string, span: number, r: V3, back: number) => new THREE.AnimationClip(name, span, [
        new THREE.QuaternionKeyframeTrack('Chest.quaternion', [0, span * 0.2, span], [...new THREE.Quaternion().toArray(), ...lean(r).toArray(), ...new THREE.Quaternion().toArray()]),
        ...(back ? [new THREE.VectorKeyframeTrack('Gun.position', [0, span * 0.2, span], [0, 0, 0, 0, 0, -back / 100, 0, 0, 0])] : []),
    ], THREE.AdditiveAnimationBlendMode);
    out.push(jolt('Kick', 0.17, [-0.075, 0, 0.01], 0.035), jolt('Flinch', 0.34, [0.26, 0.3, -0.12], 0));
    return { scene, clips: out, muzzle, pace, ease, work, lag: outfit.lag ?? 420, steady: !!outfit.steady, glass, flat, once, spins: !!outfit.spin, welds: !!outfit.arc, nozzle: outfit.burns ? outfit.bore.map(v => v * 0.01) as V3 : undefined, pick: d => { const p = (outfit.pick ?? footSoldier)(d); return d.wades && /^(Walk|Run|Stoop|Charge|Stand)$/.test(p) && outfit.drill.Wade ? d.going ? 'Wade' : 'WadeStand' : p; } };
};

// ── Who carries what ────────────────────────────────────────────────────────

const PI = Math.PI, sin = Math.sin, wave = (t: number, n = 1, at = 0) => sin((t * n + at) * 2 * PI);

const gloves = (t: Tailor, hue: string) => {
    for (const s of [1, -1]) t.ball(s > 0 ? 'Wrist.L' : 'Wrist.R', [0.05, 0.034, 0.042], hue, 0, [s * 0.612, 1.436, 0.002]).ball(s > 0 ? 'Wrist.L' : 'Wrist.R', [0.03, 0.03, 0.04], hue, 0, [s * 0.633, 1.41, 0.004]);
};
const helmet = (t: Tailor, side: Side, ground: Ground, hue: string = HUE.cloth, coat = 1) => {
    if (ground === 'vac') { t.put('Head', new THREE.SphereGeometry(0.2, 14, 10), '#eceef2', 0, [0, 1.69, -0.01]).put('Head', new THREE.SphereGeometry(0.17, 12, 8), '#d9a02c', 0, [0, 1.695, 0.08], [0, 0, 0], [1, 0.82, 0.72]); return; }
    const at: V3 = [0, 1.692, -0.008];
    if (side === 'W') {
        // A steel pot in its cloth cover, band and all
        t.put('Head', new THREE.SphereGeometry(1, 14, 6, 0, PI * 2, 0, PI * 0.5), hue, coat, at, [0.04, 0, 0], [0.142, 0.152, 0.166])
            .put('Head', new THREE.CylinderGeometry(1, 1.1, 0.034, 14, 1, true), hue, coat, [0, at[1] - 0.014, at[2] + 0.004], [0.04, 0, 0], [0.143, 1, 0.167])
            .put('Head', new THREE.CylinderGeometry(1.02, 1.03, 0.02, 14, 1, true), HUE.dark, 0, [0, at[1] + 0.022, at[2] + 0.001], [0.04, 0, 0], [0.142, 1, 0.166]);
    } else {
        // Deeper and steeper, a star on the front
        t.put('Head', new THREE.SphereGeometry(1, 14, 7, 0, PI * 2, 0, PI * 0.5), hue, coat, [0, at[1] - 0.005, at[2]], [-0.05, 0, 0], [0.144, 0.172, 0.163])
            .put('Head', new THREE.CylinderGeometry(1, 1.17, 0.052, 14, 1, true), hue, coat, [0, at[1] - 0.03, at[2]], [-0.05, 0, 0], [0.144, 1, 0.163]);
        if (coat) t.put('Head', new THREE.CylinderGeometry(0.03, 0.03, 0.012, 5), HUE.gold, 0, [0, at[1] + 0.058, at[2] + 0.158], [PI / 2 - 0.35, 0, 0]);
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

/** In the river: the gun stays dry, whatever else gets wet */
const wading = (t: number, more: Partial<Bearing> = {}): Bearing => ({
    bend: 0.16, chest: [0.16, 0.12 * wave(t), 0.05 * wave(t)], loose: 0.1, gun: [-0.2, 0.36 + 0.02 * wave(t, 2), 0.2], aim: [0.97, 0.1 + 0.05 * wave(t), 0.18], head: [0.05, 0.1 * wave(t), 0], ...more,
});
const WADES: Outfit['drill'] = {
    Wade: { legs: 'Walk', at: t => wading(t) },
    WadeStand: { legs: 'Idle_Gun', at: t => wading(t, { bend: 0.06, chest: [0.08, 0.05 * wave(t), 0], gun: [-0.18, 0.2 + 0.01 * wave(t), 0.22], head: [0.02, 0.35 * wave(t), 0] }) },
};

/** What most of them do */
const footSoldier = (d: Doing): string => d.throwing ? 'Throw'
    : d.going ? (d.charging ? 'Charge' : d.backwards ? 'Back' : d.shooting ? 'RunFire' : d.ducks ? 'Stoop' : d.slow ? 'Walk' : 'Run')
    : (d.low ? 'Kneel' : d.shooting ? '' : 'Stand') + (d.shooting ? 'Fire' : '');

const RIFLEMAN: Outfit = {
    kit: (t, side, ground) => { helmet(t, side, ground); webbing(t); pack(t, side); grenades(t); gloves(t, HUE.glove); },
    gun: rifle,
    bore: [0, 0.026, 0.62],
    drill: {
        ...WADES,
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

// ── The sniper ──────────────────────────────────────────────────────────────
//
// One shot from very far away, at a walk. So he stalks: hips low, rifle ahead,
// looking left and right. Where he stops, he lies down behind the rifle's two
// legs, and after every shot he works the bolt.

// His rags, by the ground: half of them take the team's coat, or nobody knows whose he is
const RAGS: Record<Ground, string[]> = {
    green: ['#55602c', '#6c7436', '#8b8148', '#3a4322'], sand: ['#b39a62', '#8f7a4a', '#c9b27a', '#75633c'], snow: ['#e4e8ec', '#c3ccd4', '#f4f6f8', '#8d979f'],
    ash: ['#4a4644', '#6b6460', '#332f2e', '#7d5a48'], city: ['#77767a', '#5b5c60', '#96918a', '#444549'], vac: ['#a3a3a6', '#7f7f84', '#c4c4c8', '#606066'],
};
/** `n` strips of rag round the line from `a` to `b`, pointing along it and standing off by `tilt`. `dome`: the line starts at the top of a head */
const shag = (t: Tailor, bone: string, a: V3, b: V3, wide: [number, number], n: number, len: number, tilt: number, rnd: () => number, hues: string[], bare?: (round: number, along: number) => boolean, dome = false) => {
    const from = V(a), axis = V(b).sub(from), dir = axis.clone().normalize(), u = Math.abs(dir.x) > 0.7 ? V([0, 1, 0]) : V([1, 0, 0]), v = new THREE.Vector3().crossVectors(u, dir).normalize();
    for (let i = 0; i < n; i++) {
        // Evenly round and along, then shaken: thrown at random they leave bald spots
        const k = (i + rnd()) / n, round = (i * 0.382 + 0.12 * rnd()) * PI * 2, l = len * (0.75 + 0.5 * rnd()), w = len * (0.21 + 0.1 * rnd()), girth = dome ? Math.sqrt(1 - (1 - k) ** 2) : 1;
        if (bare?.(round, k)) continue;
        const off = u.clone().multiplyScalar(Math.cos(round) * wide[0] * girth).addScaledVector(v, sin(round) * wide[1] * girth);
        const away = dome ? tilt + 1.25 * (1 - k) : tilt; // on top of a head they lie flat, too
        const point = dir.clone().multiplyScalar(Math.cos(away)).addScaledVector(off.clone().normalize(), sin(away) * (dome ? 1 : 0.6 + 0.8 * rnd())).addScaledVector(new THREE.Vector3().crossVectors(dir, off).normalize(), (rnd() - 0.5) * 0.6).normalize();
        const at = from.clone().addScaledVector(axis, k).add(off).addScaledVector(point, l * 0.4), turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), point));
        const own = rnd() < 0.32;
        t.put(bone, new THREE.ConeGeometry(w, l, 3, 1, true), own ? '#4c4c4c' : hues[Math.floor(rnd() * hues.length)], own ? 0.9 : 0.05, at.toArray() as V3, [turn.x, turn.y, turn.z]).soft(off.addScaledVector(dir, -0.4 * off.length()).toArray() as V3);
    }
};
const ghillie = (t: Tailor, side: Side, ground: Ground) => {
    const rnd = lcg(side === 'W' ? 11 : 23), hues = RAGS[ground];
    if (ground === 'vac') helmet(t, side, ground);
    else {
        // The hood: closed on top, open in front of the face
        const wide: V3 = [0.135, 0.158, 0.15], at: V3 = [0, 1.665, -0.014], open = 0.72;
        t.put('Head', new THREE.SphereGeometry(1, 12, 4, 0, PI * 2, 0, PI * 0.36), '#454545', 0.8, at, [0.1, 0, 0], wide)
            .put('Head', new THREE.SphereGeometry(1, 12, 5, PI / 2 + open, PI * 2 - open * 2, PI * 0.34, PI * 0.42), '#454545', 0.8, at, [0.1, 0, 0], wide);
        // Its rags fall back and to the sides, a few over his brow
        shag(t, 'Head', [0, 1.842, -0.02], [0, 1.68, -0.02], [0.145, 0.16], 40, 0.1, 0.12, rnd, hues, (round, k) => sin(round) < -0.6 && k > 0.62, true);
        shag(t, 'Head', [0, 1.7, -0.02], [0, 1.56, -0.03], [0.142, 0.155], 30, 0.13, 0.22, rnd, hues, round => sin(round) < -0.55);
    }
    // The cape over shoulders and back, then sleeves and thighs
    shag(t, 'Chest', [0, 1.56, -0.01], [0, 1.32, -0.03], [0.18, 0.13], 46, 0.17, 0.3, rnd, hues, (round, k) => sin(round) < -0.5 && k > 0.3);
    shag(t, 'Torso', [0, 1.32, -0.03], [0, 1.16, -0.02], [0.155, 0.125], 26, 0.17, 0.26, rnd, hues, round => sin(round) < -0.55);
    shag(t, 'Abdomen', [0, 1.16, -0.02], [0, 1.02, -0.02], [0.16, 0.13], 22, 0.18, 0.24, rnd, hues, round => sin(round) < -0.7);
    for (const s of [1, -1]) {
        const S = s > 0 ? 'L' : 'R';
        shag(t, 'UpperArm.' + S, [s * 0.17, 1.436, 0], [s * 0.36, 1.436, 0], [0.05, 0.05], 18, 0.12, 0.35, rnd, hues);
        shag(t, 'LowerArm.' + S, [s * 0.39, 1.436, 0], [s * 0.53, 1.436, 0], [0.042, 0.042], 10, 0.1, 0.3, rnd, hues);
        shag(t, 'UpperLeg.' + S, [s * 0.09, 0.93, 0], [s * 0.09, 0.62, 0], [0.085, 0.085], 16, 0.16, 0.24, rnd, hues);
    }
};
const longRifle = (t: Tailor, side: Side) => {
    const G = 'Gun', rnd = lcg(5), stock = side === 'W' ? HUE.olive : HUE.wood;
    // Stock with a cheek piece, action, and a barrel that does not end
    t.box(G, [0.044, 0.09, 0.17], stock, 0, [0, -0.028, -0.25], [-0.08, 0, 0]).box(G, [0.04, 0.06, 0.16], stock, 0, [0, -0.012, -0.11]).box(G, [0.046, 0.115, 0.024], HUE.dark, 0, [0, -0.032, -0.345]).box(G, [0.036, 0.03, 0.13], stock, 0, [0, 0.03, -0.23])
        .box(G, [0.052, 0.056, 0.52], stock, 0, [0, -0.004, 0.2]).box(G, [0.034, 0.09, 0.042], stock, 0, [0, -0.06, -0.045], [0.45, 0, 0])
        .tube(G, 0.021, 0.021, 0.27, HUE.steel, 0, [0, 0.034, 0.05]).tube(G, 0.017, 0.012, side === 'W' ? 0.62 : 0.68, HUE.steel, 0, [0, 0.034, 0.5]).box(G, [0.03, 0.05, 0.07], HUE.dark, 0, [0, -0.045, 0.08]);
    if (side === 'W') t.tube(G, 0.024, 0.024, 0.12, HUE.dark, 0, [0, 0.034, 0.84]);
    else t.box(G, [0.01, 0.03, 0.02], HUE.steel, 0, [0, 0.055, 0.8]).box(G, [0.058, 0.062, 0.02], HUE.steel, 0, [0, -0.002, 0.3]).box(G, [0.058, 0.062, 0.02], HUE.steel, 0, [0, -0.002, 0.42]);
    // The scope, its two rings, and the bolt handle
    t.tube(G, 0.016, 0.016, 0.24, HUE.dark, 0, [0, 0.1, 0.04]).tube(G, 0.02, 0.03, 0.08, HUE.dark, 0, [0, 0.1, 0.19], [0, 0, 0], 10).tube(G, 0.025, 0.018, 0.06, HUE.dark, 0, [0, 0.1, -0.09], [0, 0, 0], 10)
        .put(G, new THREE.CylinderGeometry(0.026, 0.026, 0.004, 10).rotateX(PI / 2), '#7fb4d8', 0, [0, 0.1, 0.232])
        .box(G, [0.012, 0.05, 0.02], HUE.steel, 0, [0, 0.073, 0.1]).box(G, [0.012, 0.05, 0.02], HUE.steel, 0, [0, 0.073, -0.02])
        .box(G, [0.05, 0.012, 0.012], HUE.bright, 0, [-0.038, 0.022, -0.04], [0, 0, 0.5]).ball(G, [0.013, 0.013, 0.013], HUE.bright, 0, [-0.062, 0.008, -0.04]);
    // Two legs under the fore-end
    for (const s of [1, -1]) t.tube(G, 0.008, 0.007, 0.25, HUE.steel, 0, [s * 0.05, -0.135, 0.47], [PI / 2 - 0.12, 0, 0].map((v, i) => i === 1 ? s * 0.38 : v) as V3);
    shag(t, G, [0, 0.01, 0.12], [0, 0.03, 0.62], [0.026, 0.028], 12, 0.07, 0.4, rnd, [HUE.olive, HUE.canvas]);
};
/** Flat behind it, elbows down, his eye at the scope */
const prone = (t: number, more: Partial<Bearing> = {}): Bearing => ({
    lie: 1, chest: [1.12, -0.16, 0.05], neck: [0.72, -0.06, -0.1], head: [0.16, -0.06, -0.2],
    gun: [-0.1, 0.055 + 0.003 * wave(t), 0.3], aim: [0, -0.02, 1], ...more,
});
/** The bolt: up, back, forward, down. Then the finger goes back where it was */
const bolt = (t: number): V3 => {
    const go = smooth(0, 0.16, t) * (1 - smooth(0.84, 1, t)), up = smooth(0.16, 0.28, t) * (1 - smooth(0.7, 0.82, t)), back = smooth(0.28, 0.45, t) * (1 - smooth(0.52, 0.7, t));
    return [-0.055 * go, 0.05 * go + 0.055 * up, 0.045 * go - 0.13 * back];
};
const stalk = (t: number, more: Partial<Bearing> = {}): Bearing => ({
    crouch: 0.13, bend: 0.22, chest: [0.42, -0.34 + 0.05 * wave(t), 0], loose: 0.1, gun: [-0.12, -0.1 + 0.01 * wave(t, 2), 0.28], aim: [0.38, -0.24, 0.9], head: [0.08, 0.42 * wave(t), 0], neck: [0.3, 0.15 * wave(t), 0], ...more,
});
const SNIPER: Outfit = {
    face: '#7c6a4c', // greasepaint
    local: true,
    kit: (t, side, ground) => { ghillie(t, side, ground); webbing(t); gloves(t, HUE.glove); },
    gun: longRifle,
    bore: [0, 0.034, 0.92],
    glass: [0, 0.1, 0.24],
    pick: d => d.going ? (d.backwards ? 'Back' : d.shooting ? 'WalkFire' : d.ducks ? 'Stoop' : d.slow ? 'Walk' : 'Run')
        : !d.upright && d.still > 240 ? 'Prone' : d.shooting ? 'Fire' : 'Stand',
    drill: {
        ...WADES,
        Stand: { legs: 'Idle_Gun', at: t => ready(t, { crouch: 0.05, gun: [-0.1, -0.12 + 0.006 * wave(t), 0.24] }) },
        Walk: { legs: 'Walk', at: t => stalk(t) },
        Stoop: { legs: 'Walk', tempo: 1.2, at: t => stalk(t, { crouch: 0.24, bend: 0.4, chest: [0.8, -0.3, 0], gun: [-0.1, -0.12, 0.3], aim: [0.3, 0.02, 0.95], head: [0.2, 0, 0], neck: [0.6, 0, 0] }) },
        Run: { legs: 'Run', at: t => port(t) },
        WalkFire: { legs: 'Walk', work: 'Bolt', at: t => aimed(0.14, { crouch: 0.09, bend: 0.12, gun: [-0.085, 0.09 + 0.006 * wave(t, 2), 0.345] }) },
        Back: { legs: 'Run_Back', work: 'Bolt', at: t => aimed(0.04, { gun: [-0.085, 0.09 + 0.008 * wave(t, 2), 0.345] }) },
        Fire: { legs: 'Idle_Gun', work: 'Bolt', at: t => aimed(0.05 + 0.006 * wave(t), { gun: [-0.085, 0.09, 0.345] }) },
        Prone: { legs: 'Idle_Gun', hold: true, ease: 0.42, span: 3.2, work: 'BoltLow', at: t => prone(t) },
        Bolt: { legs: 'Idle_Gun', hold: true, over: true, span: 0.95, at: t => aimed(0.05, { gun: [-0.085, 0.09, 0.345], grip: bolt(t) }) },
        BoltLow: { legs: 'Idle_Gun', hold: true, over: true, span: 0.95, at: t => prone(0, { grip: bolt(t) }) },
        Death: { legs: 'Death' },
        // Hit where he lies: up on his elbows, then his face goes into the grass and the rifle over
        DeathLow: {
            legs: 'Idle_Gun', hold: true, span: 1.1, at: t => {
                const jerk = sin(PI * smooth(0, 0.4, t)), down = smooth(0.25, 0.75, t);
                return prone(0, {
                    chest: [1.12 - 0.3 * jerk + 0.38 * down, -0.16 + 0.2 * down, 0.05 + 0.3 * down], neck: [0.72 - 0.2 * jerk + 0.85 * down, 0.2 * down, 0], head: [0.16 - 0.4 * jerk + 1.4 * down, 0.5 * down, -0.2 + 0.4 * down],
                    gun: [-0.1 - 0.06 * down, 0.055 - 0.1 * down, 0.3 + 0.04 * down], sights: [-1.6 * down, 1 - 0.7 * down, 0], aim: [-0.1 * down, -0.02 - 0.06 * down, 1],
                });
            },
        },
    },
};

// ── The commando ────────────────────────────────────────────────────────────
//
// One man who does the work of five: he walks into fire with a minigun at his hip
// and does not stop shooting. Big arms, no sleeves, a headband, and the drum on
// his back that feeds the thing.

const commando = (t: Tailor, side: Side, ground: Ground) => {
    if (ground === 'vac') helmet(t, side, ground);
    else {
        // Cropped hair, a beard for the East, and the headband with its two ends flying
        const band = side === 'W' ? '#c8202a' : '#e8b93a', hair = side === 'W' ? '#5a4024' : '#1a1512';
        t.put('Head', new THREE.SphereGeometry(1, 14, 7, 0, PI * 2, 0, PI * 0.5), hair, 0, [0, 1.71, -0.016], [-0.12, 0, 0], [0.1, 0.112, 0.122])
            // The figure's own hair is cut off with the scalp under it, for the helmets: a skull to close it
            .ball('Head', [0.086, 0.118, 0.104], HUE.skin, 0, [0, 1.69, -0.012]).ball('Head', [0.09, 0.09, 0.075], hair, 0, [0, 1.675, -0.055])
            .put('Head', new THREE.CylinderGeometry(1, 1.02, 0.036, 14, 1, true), band, 0, [0, 1.742, -0.01], [-0.14, 0, 0], [0.106, 1, 0.128]).ball('Head', [0.026, 0.024, 0.02], band, 0, [0.012, 1.73, -0.14]);
        for (const [x, tilt, len] of [[0.03, 0.55, 0.2], [-0.012, 0.3, 0.16]]) t.box('Head', [0.036, len, 0.008], band, 0, [x + 0.02 * tilt, 1.72 - len * 0.38, -0.165 - len * 0.22], [0.5, 0, tilt * 0.5]);
        if (side === 'E') t.put('Head', new THREE.SphereGeometry(1, 12, 5, 0, PI * 2, PI * 0.5, PI * 0.5), hair, 0, [0, 1.608, 0.036], [-0.2, 0, 0], [0.069, 0.075, 0.074]).box('Head', [0.06, 0.014, 0.02], hair, 0, [0, 1.634, 0.092]);
    }
    // Plates front and back, over the shirt
    t.box('Chest', [0.27, 0.2, 0.06], HUE.web, 0.55, [0, 1.385, 0.118], [-0.1, 0, 0]).box('Torso', [0.25, 0.13, 0.05], HUE.web, 0.55, [0, 1.245, 0.122]).box('Chest', [0.3, 0.3, 0.04], HUE.web, 0.55, [0, 1.36, -0.125]);
    for (const s of [1, -1]) {
        t.box('Chest', [0.056, 0.05, 0.26], HUE.web, 0.4, [s * 0.088, 1.515, -0.005]).box('Torso', [0.03, 0.12, 0.17], HUE.web, 0.4, [s * 0.158, 1.23, 0])
            .box(s > 0 ? 'LowerLeg.L' : 'LowerLeg.R', [0.105, 0.13, 0.05], HUE.dark, 0, [s * 0.095, 0.545, 0.062]) // knee pads
            // Fists in short gloves and a strap round each wrist
            .put(s > 0 ? 'LowerArm.L' : 'LowerArm.R', new THREE.CylinderGeometry(0.047, 0.043, 0.075, 9), HUE.dark, 0, [s * 0.545, 1.436, 0], [0, 0, PI / 2]);
        for (const y of [1.25, 1.2]) t.box('Torso', [0.07, 0.055, 0.045], HUE.canvas, 0.1, [s * 0.075, y - 0.02, 0.158]);
    }
    webbing(t);
    // A knife on one thigh, a pistol on the other
    t.box('UpperLeg.L', [0.03, 0.17, 0.045], HUE.dark, 0, [0.185, 0.8, 0.0]).box('UpperLeg.L', [0.024, 0.08, 0.03], HUE.wood, 0, [0.185, 0.92, 0.0])
        .box('UpperLeg.R', [0.045, 0.16, 0.09], HUE.dark, 0, [-0.19, 0.8, 0.01]).box('UpperLeg.R', [0.032, 0.08, 0.04], HUE.steel, 0, [-0.195, 0.9, -0.03], [0.3, 0, 0]);
    // The drum: rounds for all of it
    t.put('Chest', new THREE.CylinderGeometry(0.155, 0.155, 0.2, 16), HUE.olive, 0.12, [0, 1.34, -0.265], [0, 0, PI / 2]).box('Chest', [0.24, 0.36, 0.07], HUE.steel, 0, [0, 1.36, -0.175]);
    for (const x of [0.105, -0.105]) t.put('Chest', new THREE.CylinderGeometry(0.165, 0.165, 0.016, 16), HUE.dark, 0, [x, 1.34, -0.265], [0, 0, PI / 2]).put('Chest', new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), HUE.bright, 0, [x, 1.34, -0.265], [0, 0, PI / 2]);
    t.box('Chest', [0.07, 0.07, 0.09], HUE.steel, 0, [-0.13, 1.42, -0.2]);
    grenades(t);
    gloves(t, HUE.dark);
};
const minigun = (t: Tailor, side: Side) => {
    const G = 'Gun', S = 'Spin';
    // Motor, feed, the grip behind and the handle on top
    t.tube(G, 0.066, 0.066, 0.2, HUE.steel, 0, [0, 0.03, 0.07], [0, 0, 0], 12).tube(G, 0.05, 0.066, 0.07, HUE.dark, 0, [0, 0.03, -0.065], [0, 0, 0], 12).tube(G, 0.072, 0.072, 0.024, HUE.dark, 0, [0, 0.03, 0.17], [0, 0, 0], 12)
        .box(G, [0.075, 0.075, 0.11], HUE.dark, 0, [-0.075, 0.03, 0.06]).box(G, [0.034, 0.1, 0.044], HUE.dark, 0, [0, -0.062, -0.075], [0.3, 0, 0])
        .box(G, [0.02, 0.1, 0.02], HUE.steel, 0, [0, 0.135, 0.04]).box(G, [0.02, 0.1, 0.02], HUE.steel, 0, [0, 0.135, 0.17]).tube(G, 0.017, 0.017, 0.17, HUE.dark, 0, [0, 0.19, 0.105])
        .box(G, [0.08, 0.03, 0.09], side === 'W' ? HUE.olive : HUE.wood, 0, [0, -0.045, 0.06]);
    // Six barrels in two rings
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; t.tube(S, 0.0135, 0.0125, 0.52, i % 2 ? HUE.steel : '#4a4f56', 0, [Math.cos(a) * 0.036, sin(a) * 0.036, 0.26], [0, 0, 0], 6); }
    t.tube(S, 0.056, 0.056, 0.022, HUE.dark, 0, [0, 0, 0.2], [0, 0, 0], 12).tube(S, 0.056, 0.056, 0.03, HUE.dark, 0, [0, 0, 0.46], [0, 0, 0], 12).tube(S, 0.018, 0.018, 0.4, HUE.dark, 0, [0, 0, 0.2]);
};
/** At the hip, the left fist on the handle, feet apart */
const hip = (more: Partial<Bearing> = {}): Bearing => ({
    chest: [0.02, -0.5, 0], bend: 0.04, gun: [-0.17, -0.27, 0.2], aim: [0, 0.02, 1], head: [0.1, -0.05, 0], ...more,
});
const COMMANDO: Outfit = {
    broad: 0.035, brawn: 2.1, bare: true,
    kit: commando, gun: minigun,
    bore: [0, 0.03, 0.74], spin: [0, 0.03, 0.18],
    fore: { at: V([0.012, 0.215, 0.105]), turn: frame(V([-0.8, -0.45, 0.1]), V([-0.45, 0.9, 0])) },
    hose: {
        from: [-0.15, 1.42, -0.2], out: [-0.2, -0.1, 0.02], to: [-0.11, 0.03, 0.06], into: [-0.16, 0.02, -0.04], links: 11,
        link: (t, b) => { t.box(b, [0.052, 0.012, 0.03], HUE.dark, 0, [0, 0, 0]); for (const z of [-0.011, 0.011]) t.put(b, new THREE.CylinderGeometry(0.0085, 0.0085, 0.085, 5), HUE.gold, 0, [0, 0.008, z], [0, 0, PI / 2]); },
    },
    drill: {
        Stand: { legs: 'Idle_Gun', at: t => hip({ feet: [[0.17, 0, 0.1], [-0.17, 0, -0.06]], crouch: 0.03, chest: [0.03 + 0.012 * wave(t), -0.3, 0], gun: [-0.13, -0.33 + 0.008 * wave(t), 0.2], aim: [0.3, -0.42, 0.85], head: [0.02, 0.4 * sin(2 * PI * t) * Math.abs(sin(PI * t)), 0] }) },
        Walk: { legs: 'Walk', at: t => hip({ chest: [0.08, -0.3 + 0.06 * wave(t), 0], gun: [-0.13, -0.32 + 0.014 * wave(t, 2), 0.2], aim: [0.3, -0.3, 0.9], head: [0.02, 0, 0] }) },
        Run: { legs: 'Run', at: t => hip({ bend: 0.16, chest: [0.26, -0.28 + 0.12 * wave(t), 0.04 * wave(t)], gun: [-0.13 + 0.012 * wave(t), -0.3 + 0.024 * wave(t, 2), 0.2], aim: [0.42, -0.16 + 0.05 * wave(t, 2), 0.9], head: [0.02, 0, 0] }) },
        Stoop: { legs: 'Run', at: t => hip({ bend: 0.36, crouch: 0.08, chest: [0.62, -0.28 + 0.08 * wave(t), 0], gun: [-0.12, -0.27 + 0.016 * wave(t, 2), 0.22], aim: [0.3, 0.02, 0.95], head: [0.06, 0, 0] }) },
        // Nothing left to hide: straight at them, the barrels already turning
        Charge: { legs: 'Run', tempo: 1.3, at: t => hip({ bend: 0.24, chest: [0.36, -0.5 + 0.08 * wave(t), 0], gun: [-0.17, -0.22 + 0.018 * wave(t, 2), 0.26], aim: [0.02, 0.04 + 0.03 * wave(t, 2), 1], head: [-0.05, 0, 0] }) },
        // The whole man shakes with it
        Fire: { legs: 'Idle_Gun', span: 1, at: t => hip({ feet: [[0.21, 0, 0.24], [-0.21, 0, -0.2]], crouch: 0.1, chest: [-0.04 + 0.008 * wave(t, 9), -0.55 + 0.01 * wave(t, 7), 0], gun: [-0.17 + 0.004 * wave(t, 11), -0.27 + 0.005 * wave(t, 10), 0.2] }) },
        RunFire: { legs: 'Run_Shoot', at: t => hip({ bend: 0.08, crouch: 0.05, chest: [0.08 + 0.008 * wave(t, 7), -0.5 + 0.04 * wave(t), 0], gun: [-0.17, -0.27 + 0.012 * wave(t, 2) + 0.004 * wave(t, 8), 0.2] }) },
        Back: { legs: 'Run_Back', at: t => hip({ chest: [-0.02, -0.5, 0], gun: [-0.17, -0.27 + 0.012 * wave(t, 2), 0.2] }) },
        Kneel: { legs: 'Idle_Gun', hold: true, at: t => hip({ kneel: 1, chest: [0.1 + 0.01 * wave(t), -0.35, 0], gun: [-0.14, -0.27, 0.22], aim: [0.2, 0.06, 0.95], head: [0.02, 0.35 * wave(t), 0] }) },
        KneelFire: { legs: 'Idle_Gun', hold: true, span: 1, at: t => hip({ kneel: 1, chest: [0.06 + 0.008 * wave(t, 9), -0.5, 0], gun: [-0.17 + 0.004 * wave(t, 11), -0.25 + 0.005 * wave(t, 10), 0.22] }) },
        // The right hand stays on the gun, the left one throws
        Throw: {
            legs: 'Idle_Gun', hold: true, span: 0.95, at: t => {
                const over = smooth(0, 0.28, t), back = smooth(0.58, 1, t), swing: V3 = [0.34 - 0.36 * over, 0.42 + 0.1 * sin(PI * over) - 0.5 * smooth(0.24, 0.5, t), -0.22 + 0.68 * over], home: V3 = [0.0, -0.06, 0.32];
                return hip({
                    feet: [[0.2, 0, 0.22], [-0.2, 0, -0.18]], crouch: 0.06, chest: [0.02 + 0.28 * over * (1 - back), 0.6 - 1.2 * over * (1 - back) - 1.1 * back, 0], bend: 0.1 * over * (1 - back), gun: [-0.2, -0.3, 0.12], aim: [0.2, -0.3 + 0.2 * back, 0.9], head: [0, 0, 0],
                    left: t > 0.97 ? undefined : swing.map((v, i) => v + (home[i] - v) * back) as V3,
                });
            },
        },
        Death: { legs: 'Death' },
    },
};

// ── The flamer ──────────────────────────────────────────────────────────────
//
// He has to get close, so he walks into rifle fire dressed for his own: a heat suit
// with a pane of glass for the West, a rubber mask under the helmet for the East,
// leather over all of it. Two tanks on his back, a hose, and a lance he holds low
// and sweeps like a man who waters a garden.

const BURN = { tank: '#c14d0e', band: '#e8dcc0', leather: '#56381f', rubber: '#242220', glass: '#31404a', valve: '#c22418' };
const flamer = (t: Tailor, side: Side, ground: Ground) => {
    const round = (r0: number, r1: number, h: number, seg = 14, open = false) => new THREE.CylinderGeometry(r1, r0, h, seg, 1, open);
    if (ground === 'vac') helmet(t, side, ground);
    else if (side === 'W') {
        // The hood, down over his shoulders, and the pane he looks through
        t.put('Head', new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, 0, PI * 0.6), HUE.cloth, 0.9, [0, 1.692, -0.008], [0.04, 0, 0], [0.136, 0.166, 0.152])
            .put('Head', round(0.136, 0.128, 0.12, 14, true), HUE.cloth, 0.9, [0, 1.592, -0.002])
            .put('Chest', round(0.225, 0.128, 0.1, 14, true), HUE.cloth, 0.75, [0, 1.512, -0.012], [0, 0, 0], [1, 1, 0.78])
            .box('Head', [0.186, 0.112, 0.05], HUE.bright, 0, [0, 1.69, 0.122]).box('Head', [0.156, 0.084, 0.03], BURN.glass, 0, [0, 1.69, 0.138])
            .box('Head', [0.05, 0.012, 0.006], '#a9c6d4', 0, [-0.036, 1.712, 0.155], [0, 0, 0.5])
            .tube('Head', 0.034, 0.034, 0.05, BURN.rubber, 0, [0, 1.597, 0.142], [0.35, 0, 0], 10).tube('Head', 0.024, 0.024, 0.012, HUE.bright, 0, [0, 1.588, 0.169], [0.35, 0, 0], 10);
    } else {
        helmet(t, side, ground);
        // The mask: two round eyes and a tin for a nose
        t.ball('Head', [0.096, 0.118, 0.1], BURN.rubber, 0, [0, 1.636, 0.026]).put('Neck', round(0.1, 0.085, 0.1, 12, true), HUE.cloth, 0.8, [0, 1.525, -0.005]);
        for (const s of [1, -1]) t.tube('Head', 0.034, 0.036, 0.034, HUE.bright, 0, [s * 0.042, 1.668, 0.112], [0, s * 0.22, 0], 10).tube('Head', 0.026, 0.026, 0.008, '#d8c890', 0, [s * 0.046, 1.668, 0.131], [0, s * 0.22, 0], 10);
        t.tube('Head', 0.032, 0.036, 0.07, HUE.olive, 0, [0, 1.583, 0.138], [0.55, 0, 0], 10).tube('Head', 0.038, 0.038, 0.014, HUE.steel, 0, [0, 1.563, 0.17], [0.55, 0, 0], 10);
    }
    // The apron: chest, belly, and a flap on each thigh, or it would not let him walk
    t.box('Chest', [0.21, 0.16, 0.034], BURN.leather, 0, [0, 1.395, 0.118], [-0.08, 0, 0]).box('Torso', [0.27, 0.16, 0.034], BURN.leather, 0, [0, 1.25, 0.13]).box('Abdomen', [0.3, 0.15, 0.036], BURN.leather, 0, [0, 1.1, 0.13], [0.06, 0, 0])
        .put('Abdomen', round(1, 1, 0.05, 14, true), HUE.web, 0.1, [0, 1.148, -0.005], [0, 0, 0], [0.162, 1, 0.152]).box('Abdomen', [0.055, 0.052, 0.016], HUE.bright, 0, [0, 1.148, 0.152])
        .box('Abdomen', [0.07, 0.1, 0.06], HUE.canvas, 0.1, [0.168, 1.12, 0.03]).box('Abdomen', [0.06, 0.12, 0.06], HUE.canvas, 0.1, [-0.168, 1.11, 0.03]);
    for (const s of [1, -1]) {
        const S = s > 0 ? 'L' : 'R';
        t.box('UpperLeg.' + S, [0.155, 0.36, 0.03], BURN.leather, 0, [s * 0.092, 0.85, 0.098], [-0.03, 0, 0])
            .put('LowerLeg.' + S, round(0.07, 0.086, 0.2, 10, true), BURN.leather, 0, [s * 0.095, 0.4, -0.004]).box('LowerLeg.' + S, [0.105, 0.12, 0.05], HUE.dark, 0, [s * 0.095, 0.545, 0.062])
            // Gauntlets to the elbow, wide at the cuff
            .put('LowerArm.' + S, round(0.05, 0.07, 0.17, 10).rotateZ(s * PI / 2), BURN.leather, 0, [s * 0.5, 1.436, 0])
            .box('Chest', [0.036, 0.26, 0.014], HUE.web, 0.1, [s * 0.105, 1.4, 0.128], [-0.08, 0, s * -0.06]);
    }
    // Two tanks of fuel, a bottle of pressure between them, and the wheel that lets it out
    t.box('Chest', [0.3, 0.42, 0.036], HUE.steel, 0, [0, 1.335, -0.152]);
    for (const s of [1, -1]) {
        const x = s * 0.096;
        t.put('Chest', round(0.09, 0.09, 0.34, 14), BURN.tank, 0, [x, 1.33, -0.25]).ball('Chest', [0.09, 0.062, 0.09], BURN.tank, 0, [x, 1.5, -0.25]).ball('Chest', [0.09, 0.062, 0.09], BURN.tank, 0, [x, 1.16, -0.25])
            .put('Chest', round(0.0925, 0.0925, 0.05, 14, true), BURN.band, 0, [x, 1.415, -0.25]).put('Chest', round(0.0925, 0.0925, 0.022, 14, true), HUE.dark, 0, [x, 1.235, -0.25])
            .put('Chest', round(0.02, 0.02, 0.05, 8), HUE.bright, 0, [x, 1.572, -0.25]);
    }
    t.put('Chest', round(0.042, 0.042, 0.3, 10), HUE.bright, 0, [0, 1.36, -0.335]).ball('Chest', [0.042, 0.03, 0.042], HUE.bright, 0, [0, 1.51, -0.335])
        .put('Chest', round(0.015, 0.015, 0.21, 8).rotateZ(PI / 2), HUE.steel, 0, [0, 1.59, -0.25]).put('Chest', new THREE.TorusGeometry(0.04, 0.011, 6, 12).rotateX(PI / 2), BURN.valve, 0, [0, 1.625, -0.25]).put('Chest', round(0.009, 0.009, 0.05, 6), HUE.steel, 0, [0, 1.605, -0.25])
        // Beware: a black flame in a yellow square on each tank would be read by nobody; the square is
        .box('Chest', [0.062, 0.062, 0.008], HUE.gold, 0, [0.096, 1.32, -0.342], [0, 0, PI / 4]).box('Chest', [0.062, 0.062, 0.008], HUE.gold, 0, [-0.096, 1.32, -0.342], [0, 0, PI / 4]);
    gloves(t, BURN.leather);
};
const lance = (t: Tailor, side: Side) => {
    const G = 'Gun';
    // Valve block, trigger, two pipes, a sleeve to hold it by, and the shroud round the hot end
    t.tube(G, 0.034, 0.034, 0.11, HUE.steel, 0, [0, 0.012, -0.12], [0, 0, 0], 10).box(G, [0.05, 0.075, 0.15], HUE.steel, 0, [0, 0.012, -0.01]).box(G, [0.034, 0.1, 0.044], HUE.dark, 0, [0, -0.062, -0.045], [0.3, 0, 0]).box(G, [0.012, 0.05, 0.012], HUE.bright, 0, [0, -0.045, 0.02], [-0.4, 0, 0])
        .put(G, new THREE.TorusGeometry(0.03, 0.009, 6, 10), BURN.valve, 0, [0, 0.07, -0.1]).tube(G, 0.019, 0.019, 0.6, HUE.bright, 0, [0, 0.012, 0.36]).tube(G, 0.009, 0.009, 0.56, '#a8622c', 0, [0, -0.02, 0.36], [0, 0, 0], 6)
        .tube(G, 0.034, 0.034, 0.19, side === 'W' ? HUE.dark : HUE.wood, 0, [0, 0.0, 0.2], [0, 0, 0], 10)
        .tube(G, 0.036, 0.036, 0.15, HUE.dark, 0, [0, 0.006, 0.62], [0, 0, 0], 12).tube(G, 0.022, 0.042, 0.06, HUE.steel, 0, [0, 0.012, 0.73], [0, 0, 0], 12);
    for (const z of [0.56, 0.6, 0.64, 0.68]) t.tube(G, 0.041, 0.041, 0.012, HUE.bright, 0, [0, 0.006, z], [0, 0, 0], 12);
    // The lighter
    t.tube(G, 0.01, 0.008, 0.13, '#a8622c', 0, [0, -0.045, 0.69], [-0.16, 0, 0], 6);
};
/** Low and ahead, the hose over his right hip */
const pour = (more: Partial<Bearing> = {}): Bearing => ({
    chest: [0.02, -0.45, 0], bend: 0.05, gun: [-0.16, -0.25, 0.21], aim: [0, 0.02, 1], head: [0.1, -0.04, 0], ...more,
});
const FLAMER: Outfit = {
    broad: 0.014, brawn: 1.7,
    kit: flamer, gun: lance,
    bore: [0, 0.012, 0.79], burns: true,
    hose: {
        from: [-0.12, 1.17, -0.25], out: [-0.16, -0.16, 0.03], to: [0, 0.0, -0.17], into: [-0.03, -0.06, -0.24], links: 15,
        link: (t, b) => { t.tube(b, 0.018, 0.018, 0.066, BURN.rubber, 0, [0, 0, 0], [0, 0, 0], 7); if (+b.slice(4) % 5 === 0) t.tube(b, 0.024, 0.024, 0.02, HUE.bright, 0, [0, 0, 0], [0, 0, 0], 8); },
    },
    drill: {
        Stand: { legs: 'Idle_Gun', at: t => pour({ feet: [[0.17, 0, 0.12], [-0.17, 0, -0.08]], crouch: 0.03, chest: [0.05 + 0.012 * wave(t), -0.3, 0], gun: [-0.13, -0.3 + 0.008 * wave(t), 0.21], aim: [0.32, -0.3, 0.9], head: [0.04, 0.4 * sin(2 * PI * t) * Math.abs(sin(PI * t)), 0] }) },
        Walk: { legs: 'Walk', at: t => pour({ bend: 0.12, chest: [0.14, -0.3 + 0.07 * wave(t), 0.03 * wave(t)], gun: [-0.13, -0.29 + 0.014 * wave(t, 2), 0.21], aim: [0.28, -0.2, 0.93], head: [0.04, 0, 0] }) },
        // Forty kilos on his back: he leans into it and rolls from side to side
        Run: { legs: 'Run', at: t => pour({ bend: 0.24, crouch: 0.03, chest: [0.36, -0.3 + 0.1 * wave(t), 0.07 * wave(t)], gun: [-0.13 + 0.014 * wave(t), -0.27 + 0.026 * wave(t, 2), 0.23], aim: [0.3, -0.12 + 0.05 * wave(t, 2), 0.95], head: [0.02, 0, 0] }) },
        Stoop: { legs: 'Run', at: t => pour({ bend: 0.42, crouch: 0.09, chest: [0.72, -0.28 + 0.08 * wave(t), 0.04 * wave(t)], gun: [-0.12, -0.24 + 0.018 * wave(t, 2), 0.25], aim: [0.26, 0.04, 0.96], head: [0.08, 0, 0] }) },
        Charge: { legs: 'Run', tempo: 1.25, at: t => pour({ bend: 0.3, crouch: 0.03, chest: [0.44, -0.48 + 0.07 * wave(t), 0.05 * wave(t)], gun: [-0.16, -0.18 + 0.018 * wave(t, 2), 0.29], aim: [0.02, 0.06 + 0.03 * wave(t, 2), 1], head: [-0.05, 0, 0] }) },
        // Feet dug in, leaning against the pressure, from left to right and back
        Fire: { legs: 'Idle_Gun', span: 1.8, at: t => pour({ feet: [[0.21, 0, 0.27], [-0.21, 0, -0.22]], crouch: 0.1, bend: 0.12, chest: [0.1 + 0.006 * wave(t, 13), -0.48 + 0.15 * wave(t), 0], gun: [-0.16 + 0.03 * wave(t), -0.23 + 0.004 * wave(t, 16), 0.22], aim: [0.2 * wave(t), 0.05 + 0.03 * wave(t, 2), 1], head: [0.12, -0.02 + 0.12 * wave(t), 0] }) },
        RunFire: { legs: 'Run_Shoot', at: t => pour({ bend: 0.16, crouch: 0.06, chest: [0.2, -0.46 + 0.08 * wave(t), 0.03 * wave(t)], gun: [-0.16, -0.23 + 0.014 * wave(t, 2) + 0.003 * wave(t, 8), 0.23], aim: [0.14 * wave(t), 0.05, 1] }) },
        Back: { legs: 'Run_Back', at: t => pour({ chest: [0.02, -0.46, 0], gun: [-0.16, -0.23 + 0.012 * wave(t, 2), 0.22], aim: [0.12 * wave(t), 0.04, 1] }) },
        Kneel: { legs: 'Idle_Gun', hold: true, at: t => pour({ kneel: 1, chest: [0.18 + 0.01 * wave(t), -0.34, 0], gun: [-0.13, -0.24, 0.24], aim: [0.2, 0.02, 0.96], head: [0.04, 0.35 * wave(t), 0] }) },
        KneelFire: { legs: 'Idle_Gun', hold: true, span: 1.8, at: t => pour({ kneel: 1, chest: [0.14, -0.46 + 0.13 * wave(t), 0], gun: [-0.15 + 0.02 * wave(t), -0.22 + 0.004 * wave(t, 16), 0.24], aim: [0.18 * wave(t), 0.08 + 0.02 * wave(t, 2), 1], head: [0.08, 0.1 * wave(t), 0] }) },
        Death: { legs: 'Death' },
    },
};

// ── The medic ───────────────────────────────────────────────────────────────
//
// No gun. White where the others are painted, green crosses (the red one is not ours
// to use), one of them on top of the helmet, where the player looks from. He trots
// along behind with his case, goes down on a knee where somebody bleeds, and throws
// him what he needs: he mends at ninety pixels, so the dressings have to fly.

const LINEN = '#d9dcd3', CROSS = '#1c9a4a';
const cross = (t: Tailor, bone: string, at: V3, size: number, rot?: V3) => t.box(bone, [size, size * 0.32, 0.01], CROSS, 0, at, rot).box(bone, [size * 0.32, size, 0.01], CROSS, 0, at, rot);
const medic = (t: Tailor, side: Side, ground: Ground) => {
    helmet(t, side, ground, LINEN, 0);
    if (ground !== 'vac') {
        const y = side === 'W' ? 1.848 : 1.862;
        cross(t, 'Head', [0, y, -0.012], 0.13, [PI / 2, 0, 0]);
        cross(t, 'Head', [0, 1.768, 0.137], 0.085, [-0.55, 0, 0]);
        for (const s of [1, -1]) cross(t, 'Head', [s * 0.136, 1.76, -0.01], 0.085, [0, s * PI / 2, s * 0.32]);
    }
    webbing(t);
    for (const s of [1, -1]) {
        const S = s > 0 ? 'L' : 'R';
        // A white band on each arm. With his arms spread the outer side is on top
        t.put('UpperArm.' + S, new THREE.CylinderGeometry(0.068, 0.068, 0.105, 10, 1, true).rotateZ(PI / 2), LINEN, 0, [s * 0.285, 1.436, 0]);
        cross(t, 'UpperArm.' + S, [s * 0.285, 1.506, 0], 0.075, [PI / 2, 0, 0]);
        t.box('Abdomen', [0.12, 0.15, 0.075], LINEN, 0, [s * 0.172, 1.06, 0.03], [0, s * 0.3, 0]);
        cross(t, 'Abdomen', [s * 0.214, 1.06, 0.044], 0.075, [0, s * (PI / 2 + 0.3), 0]);
    }
    // The pack, and a rolled stretcher across it
    t.box('Chest', [0.3, 0.33, 0.14], LINEN, 0, [0, 1.35, -0.195]).box('Chest', [0.31, 0.07, 0.152], '#c4c6ba', 0, [0, 1.5, -0.196], [0.1, 0, 0]).box('Chest', [0.31, 0.016, 0.148], HUE.web, 0, [0, 1.2, -0.196]);
    cross(t, 'Chest', [0, 1.345, -0.27], 0.2);
    const tilt = 0.5, up = (l: number, x: number): V3 => [x * Math.cos(tilt) - l * sin(tilt), 1.43 + l * Math.cos(tilt) + x * sin(tilt), -0.315];
    for (const x of [0.045, -0.045]) t.put('Chest', new THREE.CylinderGeometry(0.014, 0.014, 1.02, 7), HUE.wood, 0, up(0, x), [0, 0, tilt]);
    t.put('Chest', new THREE.CylinderGeometry(0.05, 0.05, 0.74, 9), HUE.olive, 0, up(0, 0), [0, 0, tilt], [1.5, 1, 0.8]);
    for (const l of [0.24, -0.24]) t.put('Chest', new THREE.CylinderGeometry(0.053, 0.053, 0.03, 9), HUE.dark, 0, up(l, 0), [0, 0, tilt], [1.5, 1, 0.82]);
    gloves(t, LINEN);
};
const doctorsCase = (t: Tailor) => {
    const G = 'Gun';
    t.tube(G, 0.013, 0.013, 0.12, HUE.dark, 0, [0, 0, 0]).box(G, [0.014, 0.04, 0.014], HUE.dark, 0, [0, -0.02, 0.06]).box(G, [0.014, 0.04, 0.014], HUE.dark, 0, [0, -0.02, -0.06])
        .box(G, [0.12, 0.2, 0.31], LINEN, 0, [0, -0.14, 0]).box(G, [0.126, 0.014, 0.316], HUE.canvas, 0, [0, -0.09, 0]).box(G, [0.03, 0.03, 0.33], HUE.steel, 0, [0, -0.088, 0]);
    for (const s of [1, -1]) cross(t, G, [s * 0.062, -0.155, 0], 0.13, [0, PI / 2, 0]);
};
/** The case in his left hand, the right one free. Both are given from the middle of the chest */
const nurse = (more: Partial<Bearing> & { case: V3 }): Bearing => ({ chest: [0.04, -0.08, 0], aim: [0, 0, 1], head: [0.02, 0, 0], ...more, gun: more.case, left: more.left ?? more.case });
const treating = (t: number, more: Partial<Bearing> = {}): Bearing => nurse({
    kneel: 1, chest: [0.26 + 0.01 * wave(t), -0.1, 0], head: [0.3, 0.05 * wave(t), 0], case: [0.27, -0.6, 0.33], left: [0.12 + 0.015 * wave(t, 2), -0.24, 0.4 + 0.02 * wave(t, 2, 0.25)], right: [-0.09 + 0.02 * wave(t, 2, 0.5), -0.22 + 0.02 * wave(t, 2, 0.25), 0.4], ...more,
});
const MEDIC: Outfit = {
    kit: medic, gun: doctorsCase, bore: [0, 0, 0], keeps: 'L', lag: 0, steady: true,
    pick: d => d.going ? (d.ducks ? 'Stoop' : d.slow ? 'Walk' : 'Run') : d.shooting ? 'Treat' : d.low ? 'Kneel' : 'Stand',
    drill: {
        Stand: { legs: 'Idle_Gun', work: 'Toss', at: t => nurse({ feet: [[0.12, 0, 0.03], [-0.13, 0, -0.03]], chest: [0.03 + 0.01 * wave(t), -0.1, 0], case: [0.27, -0.44, 0.04], right: [-0.12, -0.12 + 0.006 * wave(t), 0.17], head: [0.05, 0.5 * sin(2 * PI * t) * Math.abs(sin(PI * t)), 0] }) },
        Walk: { legs: 'Walk', work: 'Toss', at: t => nurse({ chest: [0.08, 0.08 * wave(t), 0], case: [0.28, -0.44, 0.04 - 0.05 * wave(t)], right: [-0.25, -0.4 + 0.03 * wave(t, 2), 0.08 + 0.16 * wave(t)], head: [0.03, 0.3 * wave(t), 0] }) },
        Run: { legs: 'Run', work: 'Toss', at: t => nurse({ bend: 0.16, chest: [0.28, 0.12 * wave(t), 0], case: [0.31, -0.4 + 0.02 * wave(t, 2), 0.1 - 0.08 * wave(t)], right: [-0.22, -0.2 + 0.08 * wave(t), 0.16 + 0.2 * wave(t)], head: [0.02, 0, 0] }) },
        // Under fire: bent double, a hand on his helmet
        Stoop: { legs: 'Run', work: 'Toss', at: t => nurse({ bend: 0.42, crouch: 0.07, chest: [0.78, 0.08 * wave(t), 0], case: [0.29, -0.36 + 0.02 * wave(t, 2), 0.16 - 0.06 * wave(t)], right: [-0.13, 0.27, 0.24], head: [0.3, 0, 0] }) },
        Kneel: { legs: 'Idle_Gun', hold: true, work: 'Toss', at: t => nurse({ kneel: 1, chest: [0.1 + 0.01 * wave(t), -0.1, 0], case: [0.4, -0.6, 0.12], left: [0.14, -0.31, 0.34], right: [-0.16, -0.4, 0.2], head: [0.06, 0.5 * wave(t), 0] }) },
        Treat: { legs: 'Idle_Gun', hold: true, work: 'Toss', at: t => treating(t) },
        // Out of the case and over to him, underhand would not get there
        Toss: {
            legs: 'Idle_Gun', hold: true, over: true, span: 0.5, at: t => {
                const go = smooth(0, 0.3, t), back = smooth(0.45, 1, t), from: V3 = [-0.09, -0.22, 0.4], hand: V3 = [-0.14, 0.02 + 0.22 * sin(PI * 0.75 * go), 0.2 + 0.36 * go];
                return treating(0, { right: from.map((v, i) => v + (hand[i] - v) * smooth(0, 0.12, t) * (1 - back)) as V3 });
            },
        },
        Death: { legs: 'Death' },
    },
};

// ── The engineer ────────────────────────────────────────────────────────────
//
// The one who builds things on a battlefield, and dressed for a building site: a yellow
// hard hat, a vest that says do not run me over, bottles and planks on his back. He
// sweeps the ground before him as he goes. What he is at decides what he has in his
// hand: a torch for a machine (and the mask comes down), a hammer for a bridge, his
// bare hands for a mine.

const SITE = { hat: '#e8ae16', vest: '#c9cf28', band: '#e6e9e6', oxygen: '#2f6f9e', gas: '#a8401f', leather: '#6b4a2e', mask: '#26282b' };
const engineer = (t: Tailor, side: Side, ground: Ground) => {
    const round = (r0: number, r1: number, h: number, seg = 12, open = false) => new THREE.CylinderGeometry(r1, r0, h, seg, 1, open);
    helmet(t, side, ground, SITE.hat, 0);
    if (ground !== 'vac') t.box('Head', [0.034, 0.03, 0.25], SITE.hat, 0, [0, side === 'W' ? 1.842 : 1.856, -0.012]).box('Head', [0.19, 0.014, 0.07], SITE.hat, 0, [0, 1.688, 0.172], [0.2, 0, 0]);
    webbing(t);
    // The vest, with two bright bands round it and one over each shoulder
    t.box('Chest', [0.27, 0.19, 0.032], SITE.vest, 0, [0, 1.4, 0.104], [-0.1, 0, 0]).box('Torso', [0.28, 0.17, 0.032], SITE.vest, 0, [0, 1.245, 0.12]).box('Chest', [0.3, 0.38, 0.03], SITE.vest, 0, [0, 1.34, -0.125])
        .box('Torso', [0.286, 0.032, 0.034], SITE.band, 0, [0, 1.285, 0.122]).box('Torso', [0.286, 0.032, 0.034], SITE.band, 0, [0, 1.205, 0.122]);
    for (const s of [1, -1]) {
        const S = s > 0 ? 'L' : 'R';
        t.box('Torso', [0.03, 0.17, 0.2], SITE.vest, 0, [s * 0.15, 1.245, 0]).box('Torso', [0.032, 0.032, 0.21], SITE.band, 0, [s * 0.151, 1.285, 0]).box('Torso', [0.032, 0.032, 0.21], SITE.band, 0, [s * 0.151, 1.205, 0])
            .box('Chest', [0.085, 0.022, 0.24], SITE.vest, 0, [s * 0.098, 1.508, -0.005], [0, 0, s * -0.22]).box('Chest', [0.034, 0.024, 0.242], SITE.band, 0, [s * 0.098, 1.51, -0.005], [0, 0, s * -0.22]).box('Chest', [0.034, 0.17, 0.034], SITE.band, 0, [s * 0.098, 1.405, 0.106], [-0.1, 0, 0])
            .put('LowerArm.' + S, round(0.058, 0.058, 0.035, 10, true).rotateZ(PI / 2), SITE.band, 0, [s * 0.47, 1.436, 0])
            .box('LowerLeg.' + S, [0.11, 0.13, 0.05], HUE.dark, 0, [s * 0.095, 0.545, 0.062]);
    }
    // Belt of tools: a bag, a spanner, a roll of tape
    t.box('Abdomen', [0.09, 0.15, 0.13], SITE.leather, 0, [0.185, 1.06, 0.0], [0, 0, 0.06]).box('Abdomen', [0.02, 0.2, 0.024], HUE.bright, 0, [0.2, 1.11, 0.03], [0.2, 0, 0.1]).box('Abdomen', [0.02, 0.17, 0.02], SITE.gas, 0, [0.19, 1.12, -0.03], [-0.2, 0, 0])
        .put('Abdomen', new THREE.TorusGeometry(0.036, 0.016, 6, 10).rotateY(PI / 2), SITE.band, 0, [-0.17, 1.06, 0.06]);
    // On his back the two bottles of the torch, its hose in a coil, and planks for the next bridge
    for (const [x, hue, r] of [[0.075, SITE.oxygen, 0.062], [-0.06, SITE.gas, 0.056]] as [number, string, number][]) {
        t.put('Chest', round(r, r, 0.3), hue, 0, [x, 1.32, -0.205]).ball('Chest', [r, 0.05, r], hue, 0, [x, 1.47, -0.205]).put('Chest', round(0.016, 0.016, 0.06, 7), HUE.bright, 0, [x, 1.54, -0.205]).put('Chest', round(r + 0.003, r + 0.003, 0.024, 12, true), HUE.dark, 0, [x, 1.25, -0.205]);
    }
    t.put('Chest', new THREE.TorusGeometry(0.1, 0.02, 6, 14), HUE.dark, 0, [0.02, 1.33, -0.285], [0, 0, 0], [1, 1.1, 1]).put('Chest', new THREE.TorusGeometry(0.075, 0.018, 6, 12), '#8a2f1c', 0, [0.02, 1.33, -0.29], [0, 0, 0], [1, 1.1, 1]);
    for (const [x, l] of [[-0.165, 0.86], [-0.195, 0.74]]) t.box('Chest', [0.024, l, 0.1], x < -0.18 ? '#a87442' : HUE.wood, 0, [x, 1.33, -0.21], [0.1, 0, 0.04]);
    gloves(t, SITE.leather);
};
/** Held at an angle, its ring flat over the ground ahead of him */
const detector = (t: Tailor) => {
    const G = 'Gun', flat: V3 = [0.715, 0, 0];
    t.tube(G, 0.017, 0.015, 1.56, HUE.bright, 0, [0, 0, 0.46], [0, 0, 0], 7).box(G, [0.03, 0.1, 0.036], HUE.dark, 0, [0, -0.06, -0.045], [0.2, 0, 0]).box(G, [0.075, 0.085, 0.16], HUE.olive, 0, [0, 0.03, -0.24]).box(G, [0.05, 0.012, 0.06], '#bfe8a8', 0, [0, 0.076, -0.24])
        .box(G, [0.09, 0.05, 0.05], HUE.dark, 0, [0, 0.02, -0.35]).tube(G, 0.024, 0.024, 0.14, HUE.dark, 0, [0, 0, 0.24], [0, 0, 0], 9)
        .put(G, new THREE.TorusGeometry(0.14, 0.024, 6, 18), HUE.dark, 0, [0, 0, 1.25], flat).put(G, new THREE.TorusGeometry(0.14, 0.012, 5, 18), SITE.hat, 0, [0, 0.014, 1.234], flat).box(G, [0.26, 0.02, 0.014], HUE.dark, 0, [0, 0, 1.25], flat).box(G, [0.05, 0.05, 0.05], SITE.hat, 0, [0, 0.01, 1.2], flat);
};
const sweeping = (more: Partial<Bearing> = {}): Bearing => ({ chest: [0.08, -0.28, 0], gun: [-0.17, -0.33, 0.15], aim: [0, -0.755, 0.656], head: [0.3, 0, 0], ...more });
/** Down on his knee with the detector beside him, and something else in his hand */
const kneeling = (more: Partial<Bearing>): Bearing => ({ kneel: 1, chest: [0.24, -0.1, 0], gun: [-0.42, -0.78, -0.1], aim: [-0.22, 0.02, 1], head: [0.3, 0, 0], ...more });
const MASK_DOWN: Place = { at: [0, 1.65, 0.15], aim: [0, -0.06, 1] };
const ENGINEER: Outfit = {
    kit: engineer, gun: detector, bore: [0, 0, 1.25],
    arc: { tool: 'Torch', at: [0, -0.05, 0.31] },
    tools: {
        Torch: {
            on: 'Chest', home: { at: [0.17, 1.3, -0.2], aim: [0, -1, 0.05], up: [0, 0, 1] },
            make: (t, b) => { t.tube(b, 0.02, 0.018, 0.2, HUE.steel, 0, [0, -0.045, -0.02]).tube(b, 0.009, 0.009, 0.18, HUE.gold, 0, [0, -0.038, 0.16], [0, 0, 0], 6).tube(b, 0.009, 0.009, 0.18, HUE.gold, 0, [0, -0.056, 0.16], [0, 0, 0], 6).tube(b, 0.018, 0.011, 0.06, '#a8622c', 0, [0, -0.05, 0.27], [0.2, 0, 0], 8); },
        },
        Hammer: {
            on: 'Abdomen', home: { at: [-0.2, 1.06, 0.0], aim: [0, 1, 0], up: [0, 0, 1] },
            make: (t, b) => { t.tube(b, 0.016, 0.014, 0.4, HUE.wood, 0, [0, -0.045, 0.06], [0, 0, 0], 7).box(b, [0.05, 0.15, 0.055], HUE.steel, 0, [0, -0.045, 0.26]); },
        },
        Mask: {
            on: 'Head', home: { at: [0, 1.85, 0.115], aim: [0, 1, 0.42] },
            make: (t, b) => {
                t.box(b, [0.17, 0.2, 0.018], SITE.mask, 0, [0, -0.01, 0.02]).box(b, [0.105, 0.05, 0.01], '#2f5a44', 0, [0, 0.025, 0.032]).box(b, [0.13, 0.075, 0.008], HUE.bright, 0, [0, 0.025, 0.027]);
                for (const s of [1, -1]) t.box(b, [0.02, 0.19, 0.1], SITE.mask, 0, [s * 0.098, -0.005, -0.025], [0, s * 0.35, 0]);
            },
        },
    },
    pick: d => d.throwing ? 'Throw' : d.going ? (d.ducks ? 'Stoop' : d.slow ? 'Walk' : 'Run') : d.shooting && d.task ? (d.task === 'weld' ? 'Weld' : d.task === 'mend' ? 'Mend' : 'Mine') : d.low ? 'Kneel' : 'Stand',
    drill: {
        Stand: { legs: 'Idle_Gun', span: 3.2, at: t => sweeping({ feet: [[0.15, 0, 0.08], [-0.15, 0, -0.06]], chest: [0.1, -0.28 + 0.22 * wave(t), 0], aim: [0.5 * wave(t), -0.755, 0.62], head: [0.34, 0.25 * wave(t), 0] }) },
        Walk: { legs: 'Walk', at: t => sweeping({ chest: [0.12, -0.28 + 0.2 * wave(t), 0], aim: [0.46 * wave(t), -0.755, 0.64], head: [0.32, 0.2 * wave(t), 0] }) },
        Run: { legs: 'Run', at: t => sweeping({ bend: 0.16, chest: [0.28, -0.28 + 0.14 * wave(t), 0], gun: [-0.17, -0.3 + 0.02 * wave(t, 2), 0.18], aim: [0.3 * wave(t), -0.66, 0.76], head: [0.16, 0, 0] }) },
        // Under fire he looks for nothing: the thing in one hand, the other on his hat
        Stoop: { legs: 'Run', at: t => sweeping({ bend: 0.42, crouch: 0.07, chest: [0.78, 0.08 * wave(t), 0], gun: [-0.29, -0.4 + 0.02 * wave(t, 2), 0.02 + 0.05 * wave(t)], aim: [0.08, 0.05, 1], left: [0.13, 0.27, 0.24], head: [0.3, 0, 0] }) },
        Kneel: { legs: 'Idle_Gun', hold: true, at: t => sweeping({ kneel: 1, chest: [0.12 + 0.01 * wave(t), -0.28, 0], gun: [-0.18, -0.33, 0.2], aim: [0.25, -0.38, 0.9], head: [0.06, 0.5 * wave(t), 0] }) },
        // Small circles along the seam, the other hand steadying him
        Weld: { legs: 'Idle_Gun', hold: true, span: 1.6, at: t => kneeling({ use: { tool: 'Torch', at: [-0.05 + 0.03 * wave(t), -0.1 + 0.012 * wave(t, 4), 0.38 + 0.012 * wave(t, 4, 0.25)], aim: [0.12, -0.3, 0.95] }, left: [0.16, -0.36, 0.33], wear: { Mask: MASK_DOWN }, head: [0.16, 0.06 * wave(t), 0] }) },
        Mend: {
            legs: 'Idle_Gun', hold: true, span: 0.72, at: t => {
                const up = t < 0.62 ? smooth(0, 0.62, t) : 1 - Math.min(1, ((t - 0.62) / 0.14) ** 2);
                return kneeling({ chest: [0.32 - 0.16 * up, -0.1 - 0.2 * up, 0], use: { tool: 'Hammer', at: [-0.12 - 0.05 * up, -0.38 + 0.66 * up, 0.42 - 0.3 * up], aim: [0, -0.12 + 1.2 * up, 1 - 0.75 * up], up: [0, 1, 0.9 * up - 0.1] }, left: [0.1, -0.47, 0.42], head: [0.4, 0, 0] });
            },
        },
        // Nose over it, both hands on it, very slowly
        Mine: { legs: 'Idle_Gun', hold: true, span: 1.5, at: t => kneeling({ chest: [0.62, -0.05, 0], bend: 0.12, right: [-0.07 + 0.012 * wave(t, 2), -0.42 + 0.01 * wave(t), 0.34 + 0.02 * wave(t)], left: [0.08, -0.43, 0.33 + 0.014 * wave(t, 2, 0.3)], head: [0.62, 0.06 * wave(t), 0] }) },
        Throw: {
            legs: 'Idle_Gun', hold: true, span: 0.95, at: t => {
                // Something heavy: from below, both knees in it
                const go = smooth(0.12, 0.4, t), back = smooth(0.62, 1, t), swing: V3 = [-0.24 + 0.1 * go, -0.42 + 0.55 * go, -0.2 + 0.72 * go], home: V3 = [-0.17, -0.38, 0.1];
                return sweeping({ feet: [[0.16, 0, 0.2], [-0.16, 0, -0.14]], crouch: 0.08 * (1 - go), bend: 0.14 * (1 - go), chest: [0.2 - 0.1 * go, -0.5 + 0.7 * go * (1 - back), 0], gun: [0.12, -0.36, 0.12], aim: [0.5, -0.72, 0.5], sights: [0, 1, 0], left: [0.17, -0.42, 0.16], right: swing.map((v, i) => v + (home[i] - v) * back) as V3, head: [0.05, 0, 0] });
            },
        },
        Death: { legs: 'Death' },
    },
};

// ── The mortar crew ─────────────────────────────────────────────────────────
//
// Slow, because he has all of it on him: the tube over his shoulder, the plate on his
// back, a box of bombs. Where somebody is in reach he sets it up and goes down beside
// it, and from then on everything he does goes round and round: over the muzzle with
// the bomb, let go, head down and hands on his ears, back to the box for the next one.

const BOMB = { body: '#5d6b2c', nose: '#d8b024', tube: '#3c4438', plate: '#33372f', box: '#6b5a33' };
const loader = (t: Tailor, side: Side, ground: Ground) => {
    helmet(t, side, ground);
    webbing(t);
    if (ground !== 'vac') for (const s of [1, -1]) t.put('Head', new THREE.CylinderGeometry(0.046, 0.05, 0.05, 12).rotateZ(PI / 2), HUE.dark, 0, [s * 0.142, 1.652, 0.004]).put('Head', new THREE.CylinderGeometry(0.03, 0.03, 0.012, 10).rotateZ(PI / 2), BOMB.nose, 0, [s * 0.17, 1.652, 0.004]);
    // The pad his shoulder needs under the tube, and three bombs in a carrier on his chest
    t.box('Chest', [0.14, 0.04, 0.24], HUE.canvas, 0.1, [-0.13, 1.525, -0.01], [0, 0, 0.25]).box('Torso', [0.25, 0.13, 0.06], HUE.canvas, 0.1, [0, 1.235, 0.13]);
    for (const x of [-0.08, 0, 0.08]) bomb(t, 'Torso', [x, 1.3, 0.14], [-PI / 2, 0, 0]);
    t.box('Chest', [0.26, 0.3, 0.09], HUE.canvas, 0.05, [0, 1.34, -0.165]);
    for (const s of [1, -1]) t.box('LowerLeg.' + (s > 0 ? 'L' : 'R'), [0.11, 0.13, 0.05], HUE.dark, 0, [s * 0.095, 0.545, 0.062]);
    gloves(t, HUE.glove);
};
/** Its nose along Z */
const bomb = (t: Tailor, bone: string, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) => {
    const g = (geo: THREE.BufferGeometry, z: number) => geo.rotateX(PI / 2).translate(0, 0, z);
    t.put(bone, g(new THREE.SphereGeometry(1, 9, 7).scale(0.034, 0.075, 0.034), 0.0), BOMB.body, 0, at, rot).put(bone, g(new THREE.CylinderGeometry(0.008, 0.026, 0.045, 8), 0.075), BOMB.nose, 0, at, rot)
        .put(bone, g(new THREE.CylinderGeometry(0.012, 0.01, 0.08, 6), -0.1), HUE.steel, 0, at, rot).put(bone, new THREE.BoxGeometry(0.064, 0.006, 0.045).translate(0, 0, -0.13), HUE.steel, 0, at, rot).put(bone, new THREE.BoxGeometry(0.006, 0.064, 0.045).translate(0, 0, -0.13), HUE.steel, 0, at, rot);
};
const TUBE = 0.92;
const stovepipe = (t: Tailor, side: Side) => {
    const G = 'Gun';
    t.tube(G, 0.05, 0.046, TUBE, side === 'W' ? BOMB.tube : HUE.steel, 0, [0, 0, TUBE / 2], [0, 0, 0], 12).tube(G, 0.056, 0.056, 0.05, HUE.steel, 0, [0, 0, TUBE - 0.03], [0, 0, 0], 12).tube(G, 0.034, 0.034, 0.012, '#0c0c0c', 0, [0, 0, TUBE + 0.002], [0, 0, 0], 12)
        .tube(G, 0.056, 0.05, 0.08, HUE.steel, 0, [0, 0, 0.03], [0, 0, 0], 12).ball(G, [0.035, 0.035, 0.035], HUE.bright, 0, [0, 0, -0.02]).tube(G, 0.053, 0.053, 0.03, '#e8e4d0', 0, [0, 0, 0.7], [0, 0, 0], 12)
        // The sight
        .box(G, [0.03, 0.07, 0.03], HUE.dark, 0, [0.07, 0.02, 0.56]).tube(G, 0.014, 0.014, 0.07, HUE.bright, 0, [0.085, 0.05, 0.56], [0.9, 0, 0], 7);
};
const HERE: V3 = [-0.27, 0.07, 0.3], UPWARD: V3 = [0, 0.93, 0.37];
/** Somewhere along the tube where it stands, `up` metres from its foot, seen from the middle of a kneeling man's chest */
const above = (up: number, out: V3 = [0, 0, 0]): V3 => [HERE[0] + out[0], HERE[1] - 0.84 + UPWARD[1] * up + out[1], HERE[2] - 0.08 + UPWARD[2] * up + out[2]];
const emplaced = (more: Partial<Bearing> = {}): Bearing => ({
    kneel: 1, stands: true, gun: HERE, aim: UPWARD, sights: [0, 0.37, -0.93], chest: [0.22, 0.05, 0], left: [0.16, -0.42, 0.3], head: [0.1, 0, 0],
    lay: { Plate: { at: [HERE[0], 0.03, HERE[2] - 0.02], aim: [0, 1, 0.14], up: [0, 0, -1] }, Legs: { at: [HERE[0] + UPWARD[0] * 0.62, HERE[1] + UPWARD[1] * 0.62, HERE[2] + UPWARD[2] * 0.62], aim: [0, -1, 0.42], up: [0, 0, 1] }, Box: { at: [0.42, 0.1, 0.2], aim: [0.2, 0, 1] } }, ...more,
});
/** The tube over his right shoulder, one hand on it */
const shouldered = (more: Partial<Bearing> = {}): Bearing => ({ chest: [0.12, -0.05, 0], gun: [-0.19, 0.2, -0.34], aim: [0.04, 0.12, 1], right: [-0.2, 0.09, 0.26], left: [0.25, -0.38, 0.1], head: [0.02, 0.1, 0.08], ...more });
const MORTAR: Outfit = {
    kit: loader, gun: stovepipe, bore: [0, 0, TUBE],
    tools: {
        Plate: { on: 'Chest', home: { at: [0, 1.36, -0.235], aim: [0, 0.08, -1], up: [0, 1, 0] }, make: (t, b) => { t.tube(b, 0.17, 0.17, 0.025, BOMB.plate, 0, [0, 0, 0], [0, 0, 0], 12).tube(b, 0.05, 0.04, 0.05, HUE.steel, 0, [0, 0, 0.03], [0, 0, 0], 8); for (const a of [0, PI / 3, -PI / 3]) t.box(b, [0.32, 0.022, 0.03], HUE.steel, 0, [0, 0, 0.012], [0, 0, a]); } },
        // Two legs and the collar that holds the tube. They fold along it
        Legs: { on: 'Chest', home: { at: [0.17, 1.52, -0.2], aim: [-0.25, -1, 0], up: [0, 0, -1] }, make: (t, b) => { t.tube(b, 0.064, 0.064, 0.03, HUE.steel, 0, [0, 0, 0], [PI / 2, 0, 0], 10); for (const s of [1, -1]) t.tube(b, 0.013, 0.013, 0.72, HUE.bright, 0, [s * 0.1, 0, 0.35], [0, s * 0.27, 0], 6).ball(b, [0.03, 0.03, 0.014], HUE.dark, 0, [s * 0.196, 0, 0.7]); t.box(b, [0.19, 0.012, 0.012], HUE.steel, 0, [0, 0, 0.36]); } },
        Box: { on: 'Abdomen', home: { at: [0.23, 0.98, -0.02], aim: [0, 0, 1] }, make: (t, b) => { t.box(b, [0.15, 0.17, 0.27], BOMB.box, 0, [0, 0, 0]).box(b, [0.155, 0.02, 0.275], HUE.dark, 0, [0, 0.03, 0]).box(b, [0.155, 0.17, 0.02], HUE.dark, 0, [0, 0, 0.08]).box(b, [0.155, 0.17, 0.02], HUE.dark, 0, [0, 0, -0.08]); for (const z of [-0.08, 0, 0.08]) bomb(t, b, [0, 0.09, z], [-PI / 2, 0, 0]); } },
        Bomb: { on: 'Abdomen', home: { at: [0.1, 1.17, 0.13], aim: [0, 1, 0], up: [0, 0, 1] }, make: (t, b) => bomb(t, b) },
    },
    pick: d => d.going ? (d.ducks ? 'Stoop' : d.slow ? 'Walk' : 'Run') : d.shooting ? 'Serve' : 'Kneel',
    drill: {
        Walk: { legs: 'Walk', at: t => shouldered({ bend: 0.1, chest: [0.16, 0.05 * wave(t), 0.03 * wave(t)], gun: [-0.19, 0.2 + 0.008 * wave(t, 2), -0.34], right: [-0.2, 0.09 + 0.008 * wave(t, 2), 0.26], left: [0.26, -0.4, 0.06 - 0.14 * wave(t)] }) },
        Run: { legs: 'Run', at: t => shouldered({ bend: 0.18, chest: [0.28, 0.07 * wave(t), 0.04 * wave(t)], gun: [-0.19, 0.2 + 0.014 * wave(t, 2), -0.32], right: [-0.2, 0.09 + 0.014 * wave(t, 2), 0.28], left: [0.25, -0.25, 0.14 - 0.18 * wave(t)] }) },
        Stoop: { legs: 'Run', at: t => shouldered({ bend: 0.4, crouch: 0.08, chest: [0.66, 0.05 * wave(t), 0], gun: [-0.19, 0.22 + 0.01 * wave(t, 2), -0.3], aim: [0.04, -0.12, 1], right: [-0.2, 0.05 + 0.01 * wave(t, 2), 0.3], left: [0.24, -0.3, 0.18 - 0.1 * wave(t)], head: [0.18, 0, 0] }) },
        // Set up, a bomb in his hand, and nobody to send it to
        Kneel: { legs: 'Idle_Gun', hold: true, ease: 0.3, at: t => emplaced({ chest: [0.16 + 0.01 * wave(t), 0, 0], use: { tool: 'Bomb', at: [-0.12, -0.2 + 0.005 * wave(t), 0.36], aim: [-0.2, 0.9, 0.3] }, head: [0.04, 0.45 * wave(t), 0] }) },
        Serve: {
            legs: 'Idle_Gun', hold: true, span: 2.2, once: true, at: t => {
                const s = t * 2.2, mix = (a: V3, b: V3, k: number) => a.map((v, i) => v + (b[i] - v) * k) as V3;
                // Hands off and head down, up again, round to the box, and back over the muzzle
                const duck = smooth(0, 0.09, s) * (1 - smooth(0.55, 0.85, s)), turn = smooth(0.7, 1.05, s) * (1 - smooth(1.2, 1.6, s)), up = smooth(1.2, 1.72, s), drop = smooth(2.02, 2.2, s);
                const top = above(TUBE + 0.17 - 0.13 * drop, [0, 0, 0]), ear: V3 = [-0.17, 0.27, 0.12], box: V3 = [0.24, -0.5, 0.26], from = mix(top, ear, smooth(0, 0.1, s));
                const hand = s < 0.55 ? from : s < 1.15 ? mix(ear, box, smooth(0.55, 1.1, s)) : mix(box, top, up), has = s > 1.1;
                if (has) hand[1] += 0.12 * sin(PI * up);
                return emplaced({
                    chest: [0.22 + 0.62 * duck + 0.2 * turn, 0.05 + 0.35 * duck + 0.65 * turn, 0], bend: 0.38 * duck, head: [0.1 + 0.8 * duck + 0.3 * turn, 0.5 * duck + 0.6 * turn, 0.1 * duck],
                    ...(has ? { use: { tool: 'Bomb', at: hand, aim: mix([0.2, 0.7, 0.4], UPWARD, up), up: [0, 0, -1] as V3 } } : { right: hand }),
                    left: mix([0.16, -0.42, 0.3], [0.18, 0.27, 0.12], duck),
                });
            },
        },
        Death: { legs: 'Death' },
    },
};

// ── The paratrooper ─────────────────────────────────────────────────────────
//
// He comes from above. Under the canopy he hangs in his straps with his feet together
// and the carbine down his side, and he does not stand there when he is down: he goes
// over his shoulder and comes up running. After that he fights like a rifleman, with
// less on his back and a shorter gun.

const STRAP = '#cfc39a';
const jumper = (t: Tailor, side: Side, ground: Ground) => {
    helmet(t, side, ground);
    if (ground !== 'vac') {
        // Goggles pushed up on the helmet, and the cup under his chin that keeps it on
        t.put('Head', new THREE.CylinderGeometry(1.03, 1.06, 0.03, 14, 1, true), HUE.dark, 0, [0, 1.725, -0.004], [0.04, 0, 0], [0.143, 1, 0.167]);
        for (const s of [1, -1]) t.put('Head', new THREE.CylinderGeometry(0.036, 0.038, 0.034, 10).rotateX(PI / 2), HUE.dark, 0, [s * 0.042, 1.742, 0.148], [-0.25, s * 0.24, 0]).put('Head', new THREE.CylinderGeometry(0.028, 0.028, 0.006, 10).rotateX(PI / 2), side === 'W' ? '#7fc4e8' : '#e8a84a', 0, [s * 0.046, 1.747, 0.167], [-0.25, s * 0.24, 0]);
        t.box('Head', [0.075, 0.032, 0.035], HUE.web, 0, [0, 1.578, 0.075]);
    }
    // The smock: its skirt hangs over his hips, with big pockets
    t.put('Body', new THREE.CylinderGeometry(0.152, 0.188, 0.17, 14, 1, true), HUE.cloth, 1, [0, 1.03, -0.005], [0, 0, 0], [1, 1, 0.84]).put('Body', new THREE.CylinderGeometry(0.188, 0.186, 0.014, 14, 1, true), HUE.web, 0.3, [0, 0.944, -0.005], [0, 0, 0], [1, 1, 0.84]);
    for (const s of [1, -1]) {
        const S = s > 0 ? 'L' : 'R';
        t.box('UpperLeg.' + S, [0.05, 0.16, 0.13], HUE.cloth, 0.75, [s * 0.178, 0.78, 0.0]).box('UpperLeg.' + S, [0.056, 0.04, 0.135], HUE.web, 0.3, [s * 0.178, 0.85, 0.0])
            // Harness: over the shoulders, round the thighs. Pale, so he can be told from above
            .box('Chest', [0.038, 0.05, 0.27], STRAP, 0, [s * 0.088, 1.532, -0.005]).box('Chest', [0.038, 0.24, 0.018], STRAP, 0, [s * 0.088, 1.41, 0.118], [-0.06, 0, s * 0.06]).box('Torso', [0.038, 0.17, 0.018], STRAP, 0, [s * 0.082, 1.23, 0.124])
            .put('UpperLeg.' + S, new THREE.CylinderGeometry(0.094, 0.09, 0.034, 10, 1, true), STRAP, 0, [s * 0.092, 0.865, 0], [0, 0, s * 0.3])
            .box('Chest', [0.03, 0.07, 0.03], HUE.bright, 0, [s * 0.09, 1.49, 0.108])
            .box('LowerLeg.' + S, [0.105, 0.13, 0.05], HUE.dark, 0, [s * 0.095, 0.545, 0.062]);
    }
    t.box('Chest', [0.2, 0.034, 0.02], STRAP, 0, [0, 1.385, 0.124]).put('Abdomen', new THREE.CylinderGeometry(1, 1, 0.05, 14, 1, true), STRAP, 0, [0, 1.128, -0.01], [0, 0, 0], [0.156, 1, 0.132]);
    // The reserve on his belly, its red handle, and the empty tray on his back with a cross of straps
    t.box('Abdomen', [0.25, 0.13, 0.1], HUE.canvas, 0.1, [0, 1.165, 0.165]).box('Abdomen', [0.26, 0.022, 0.106], HUE.web, 0, [0, 1.165, 0.165]).box('Abdomen', [0.03, 0.05, 0.024], '#d02a20', 0, [0.09, 1.175, 0.222]);
    t.box('Chest', [0.27, 0.32, 0.075], HUE.canvas, 0.1, [0, 1.34, -0.155]).box('Chest', [0.036, 0.4, 0.012], STRAP, 0, [0, 1.34, -0.197], [0, 0, 0.68]).box('Chest', [0.036, 0.4, 0.012], STRAP, 0, [0, 1.34, -0.197], [0, 0, -0.68]).box('Chest', [0.29, 0.04, 0.085], HUE.web, 0, [0, 1.49, -0.153]);
    grenades(t);
    gloves(t, '#4a3a22');
};
/** A rifle for somebody who has to get through a door with it: short, a bent wire for a stock */
const carbine = (t: Tailor, side: Side) => {
    const G = 'Gun', W = side === 'W', body = W ? HUE.dark : HUE.wood;
    t.box(G, [0.046, 0.076, 0.25], HUE.steel, 0, [0, 0.016, 0]).box(G, [0.056, 0.058, 0.19], body, 0, [0, 0.016, 0.215]).tube(G, 0.013, 0.012, 0.15, HUE.steel, 0, [0, 0.024, 0.38]).tube(G, 0.021, 0.026, 0.06, HUE.steel, 0, [0, 0.024, 0.47])
        .box(G, [0.032, 0.095, 0.042], body, 0, [0, -0.062, -0.035], [0.35, 0, 0]).box(G, [0.012, 0.05, 0.016], HUE.steel, 0, [0, 0.055, 0.35]).box(G, [0.016, 0.03, 0.05], HUE.steel, 0, [0, 0.066, -0.05])
        .tube(G, 0.008, 0.008, 0.2, HUE.bright, 0, [0, 0.026, -0.22], [0, 0, 0], 5).tube(G, 0.008, 0.008, 0.21, HUE.bright, 0, [0, -0.03, -0.215], [0.18, 0, 0], 5).box(G, [0.03, 0.12, 0.014], HUE.bright, 0, [0, -0.014, -0.318]);
    // Two magazines taped together
    for (const x of [0, 0.032]) t.box(G, [0.026, 0.12, 0.056], W ? HUE.bright : HUE.wood, 0, [x, -0.08 - x * 0.7, 0.08], [W ? -0.12 : -0.3, 0, 0]);
    t.box(G, [0.062, 0.022, 0.06], '#b8b4a4', 0, [0.016, -0.1, 0.084], [W ? -0.12 : -0.3, 0, 0]);
};
/** Curled up as small as he gets. `k`: how far */
const curled = (k: number): Bearing => ({
    crouch: 0.16 + 0.36 * k, feet: [[0.09, 0.02 * k, 0.1], [-0.09, 0.02 * k, -0.06 + 0.1 * k]], bend: 0.3 + 0.5 * k, chest: [0.5 + 0.95 * k, -0.2, 0], neck: [0.5 + 1.2 * k, 0, 0], head: [0.4 + 1.6 * k, 0, 0],
    gun: [-0.1, -0.16, 0.24], aim: [0.8, 0.25 - 0.5 * k, 0.5],
});
/** How long the roll takes him, in seconds, and how far round he is `s` after he touched down */
export const ROLL = 0.72, ROLL_PIVOT = 0.44;
export const rolled = (s: number) => smooth(0.05, 0.86, s / ROLL);
const PARATROOPER: Outfit = {
    kit: jumper, gun: carbine, bore: [0, 0.024, 0.5],
    pick: d => (d.drop ?? 1e9) < 0 ? 'Hang' : (d.drop ?? 1e9) < ROLL * 1000 ? (d.rolls ? 'Roll' : 'Land') : footSoldier(d),
    drill: {
        ...RIFLEMAN.drill,
        // Hands on the risers, feet together, looking for the spot
        Hang: {
            legs: 'Idle_Gun', hold: true, span: 2.4, at: t => ({
                feet: [[0.052, 0.07, 0.1 + 0.03 * wave(t)], [-0.052, 0.07, 0.09 + 0.03 * wave(t)]], chest: [-0.06, 0.06 * wave(t), 0.03 * wave(t)], head: [0.42, 0.3 * wave(t), 0], neck: [0.2, 0.15 * wave(t), 0],
                gun: [-0.235, -0.16, 0.05], aim: [0.02, -1, 0.12], sights: [-1, 0, 0], left: [0.15, 0.4, 0.05], right: [-0.15, 0.4, 0.05],
            }),
        },
        Roll: { legs: 'Idle_Gun', hold: true, span: ROLL, ease: 0.07, at: t => curled(smooth(0, 0.2, t) * (1 - smooth(0.72, 1, t))) },
        // Nowhere to go: down into his knees, and up again
        Land: { legs: 'Idle_Gun', hold: true, span: ROLL, ease: 0.07, at: t => { const k = smooth(0, 0.2, t) * (1 - smooth(0.4, 1, t)); return ready(0, { crouch: 0.42 * k, feet: [[0.12, 0, 0.12 * k], [-0.12, 0, -0.1 * k]], bend: 0.4 * k, chest: [0.04 + 0.55 * k, -0.25, 0], gun: [-0.1, -0.13, 0.26], aim: [0.6, -0.3 + 0.3 * k, 0.7] }); } },
    },
};

export const OUTFITS = { rifleman: RIFLEMAN, sniper: SNIPER, commando: COMMANDO, flamer: FLAMER, medic: MEDIC, engineer: ENGINEER, mortar: MORTAR, paratrooper: PARATROOPER } satisfies Record<string, Outfit>;
export type Role = keyof typeof OUTFITS;

const READY = new WeakMap<THREE.Object3D, Map<string, Trooper>>();
/** What an upgrade (upgrades.ts) looks like on him: plates, then a heavier muzzle, then shin guards and a gilded armband */
const decorate = (t: Tailor, { bore }: Outfit, grade: number) => {
    t.box('Chest', [0.25, 0.2, 0.034], HUE.steel, 0.45, [0, 1.385, 0.136], [-0.1, 0, 0]).box('Chest', [0.15, 0.03, 0.012], HUE.bright, 0, [0, 1.44, 0.15], [-0.1, 0, 0]);
    for (const s of [1, -1]) {
        const S = s > 0 ? 'L' : 'R';
        t.ball('UpperArm.' + S, [0.075, 0.058, 0.082], HUE.cloth, 0.55, [s * 0.165, 1.5, -0.005]).ball('UpperArm.' + S, [0.022, 0.016, 0.022], HUE.bright, 0, [s * 0.165, 1.553, -0.005]);
        if (grade > 2) t.box('LowerLeg.' + S, [0.1, 0.24, 0.035], HUE.steel, 0.3, [s * 0.095, 0.36, 0.07], [0.06, 0, 0]).box('LowerLeg.' + S, [0.104, 0.03, 0.04], HUE.gold, 0, [s * 0.095, 0.47, 0.068], [0.06, 0, 0])
            .put('UpperArm.' + S, new THREE.CylinderGeometry(0.062, 0.062, 0.035, 12, 1, true), HUE.gold, 0, [s * 0.235, 1.455, -0.005], [0, 0, PI / 2]);
    }
    if (grade > 1) t.tube('Gun', 0.03, 0.03, 0.09, HUE.steel, 0, [bore[0], bore[1], bore[2] - 0.05], [0, 0, 0], 10).tube('Gun', 0.034, 0.034, 0.03, HUE.gold, 0, [bore[0], bore[1], bore[2] - 0.115], [0, 0, 0], 10);
};
/** The model with its kit on and its drill learned, made once per role, side and upgrade */
export const trooper = (scene: THREE.Object3D, animations: THREE.AnimationClip[], role: Role, side: Side, ground: Ground = 'green', grade = 0): Trooper => {
    let made = READY.get(scene);
    if (!made) READY.set(scene, made = new Map());
    const outfit: Outfit = OUTFITS[role], key = role + side + (outfit.local || ground === 'vac' ? ground : '') + (grade || '');
    let t = made.get(key);
    if (!t) {
        const cut = tailored(leanRig(scene, animations, GRIP), outfit, side, ground, grade);
        // His drill is the same, and working it out is most of the work
        made.set(key, t = grade ? { ...trooper(scene, animations, role, side, ground), scene: cut.scene } : drilled(cut.scene, cut.clips, outfit));
    }
    return t;
};

/** The upper half of him in one pose, without bones: for the windows of a house (Houses.tsx), where he is an instance among others */
export const statueOf = (man: Trooper, clip: string, waist: number): THREE.BufferGeometry => {
    const root = SkeletonUtils.clone(man.scene), mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(man.clips.find(c => c.name === clip)!).play(); mixer.setTime(0.01); root.updateMatrixWorld(true);
    const skin = root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh, from = skin.geometry, n = from.getAttribute('position').count, at = new Float32Array(n * 3), v = new THREE.Vector3();
    skin.skeleton.update();
    for (let i = 0; i < n; i++) skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld).toArray(at, i * 3);
    const g = new THREE.BufferGeometry(), keep: number[] = [], index = from.index!;
    for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (t.some(k => at[k * 3 + 1] > waist)) keep.push(...t); }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('color', from.getAttribute('color')); g.setIndex(keep);
    g.computeVertexNormals(); mixer.stopAllAction(); skin.skeleton.dispose();
    return g;
};
