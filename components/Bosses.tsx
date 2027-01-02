// @lat: [[lat.md/battle-systems#Battle systems#The bosses]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Team, UnitType } from '../types';
import { THROES_TICKS, ZEPPELIN_ALT, BOSSES, MOLE, WALKER, type BossType, type Coil, type Dig, type Throes } from '../bosses';
import { Flame } from './FireFx';
import { Kit, type V3 } from './kit';

// What the bosses look like: the Leviathan (a battleship on four tracks), the
// Zeppelin, the Iron Mole and the Storm Walker. Vertex-coloured primitives merged per moving part, facing +x like
// every hull. `paint` is the side's colour. The rules are in bosses.ts.

const PALETTE = {
    [Team.WEST]: { hull: '#5d6a78', dark: '#3b4550', deck: '#717d89', skin: '#aeb6bd', rib: '#8b949c' },
    [Team.EAST]: { hull: '#76655a', dark: '#483c36', deck: '#887668', skin: '#b8ab9b', rib: '#938574' },
};
const TRACK = '#211f1d', IRON = '#2f3338', PIT = '#0f1215', STEEL = '#8d949b', BRASS = '#c39a4a';

const lying = (r0: number, r1: number, len: number, seg = 14) => new THREE.CylinderGeometry(r0, r1, len, seg).rotateZ(-Math.PI / 2); // along +x, r0 in front
const wheel = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 14).rotateX(Math.PI / 2);

// ── The Leviathan ───────────────────────────────────────────────────────────
const TURRET: V3 = [19, 23.5, 0];
const buildLeviathan = (team: Team) => {
    const c = PALETTE[team];
    const hull = new Kit();
    for (const z of [-20, 20]) {
        // Two bogies a side, so it bends over a crater without looking like a brick
        for (const [x0, x1] of [[-47, -3], [3, 45]]) {
            const len = x1 - x0, mid = (x0 + x1) / 2;
            hull.box(len - 9, 2, 10, TRACK, [mid, 1, z]).box(len - 6, 2, 10, TRACK, [mid, 11.6, z])
                .add(wheel(5.6, 10), TRACK, [x0 + 5.4, 6, z]).add(wheel(5.6, 10), TRACK, [x1 - 5.4, 6.6, z]);
            for (let x = x0 + 5.4; x <= x1 - 4; x += (len - 10.8) / 3) hull.add(wheel(4.3, 10.6), IRON, [x, 5.4, z]).add(wheel(1.6, 11.4), STEEL, [x, 5.4, z]);
            for (let x = x0 + 2; x < x1; x += 3.1) hull.box(1.3, 0.9, 10.4, IRON, [x, 12.8, z]);
        }
        // Skirts with gaps between the plates
        for (let i = 0; i < 5; i++) hull.box(15.4, 7.5, 1.6, i % 2 ? c.hull : c.deck, [-37 + i * 17.6, 12.4, z * 1.28], [z > 0 ? -0.1 : 0.1, 0, 0]);
        // A sponson with a machine gun on either side
        hull.box(13, 8, 5, c.hull, [2, 20, z * 1.02]).add(new THREE.SphereGeometry(3.6, 12, 8), c.dark, [9, 20, z * 1.12]).add(lying(0.7, 0.7, 12, 8), IRON, [16, 20, z * 1.12]);
        // Lifeboat, because somebody in the design office insisted
        hull.box(13, 2.6, 4, '#7c5a35', [-30, 27.6, z * 0.62]).box(11, 0.5, 3, PIT, [-30, 29, z * 0.62]);
    }
    hull.box(86, 10, 33, c.hull, [-2, 15, 0])
        .box(20, 10.4, 32, c.hull, [44, 12.4, 0], [0, 0, -0.42]).box(5, 9, 34, c.dark, [51.5, 8, 0], [0, 0, 0.3])   // the bow, and what it rams with
        .box(84, 1.4, 36, c.deck, [-2, 20.4, 0])
        .box(46, 8, 25, c.hull, [-20, 25, 0]).box(48, 1.2, 28, c.deck, [-20, 29.4, 0])
        .box(19, 11, 17, c.deck, [-9, 35, 0]).box(20.5, 2.6, 18.4, PIT, [-8.6, 37.4, 0]).box(22, 1.3, 21, c.hull, [-9, 41, 0])
        .box(11, 5, 11, c.hull, [-10, 44, 0]).box(11.6, 1.6, 11.6, PIT, [-10, 44.6, 0]).box(13, 1, 13, c.deck, [-10, 47, 0])
        .post(0.5, 0.8, 21, IRON, [-15, 57, 0], 6).box(0.6, 0.6, 12, IRON, [-15, 61, 0]).box(0.6, 0.6, 7, IRON, [-15, 65, 0])
        .add(new THREE.SphereGeometry(2.7, 12, 8), STEEL, [-5, 49.4, 0]);
    // Funnels, leaning back
    for (const x of [-28, -38]) hull.add(new THREE.CylinderGeometry(3.7, 4.3, 17, 14), c.dark, [x, 37, 0], [0, 0, 0.16]).add(new THREE.CylinderGeometry(4, 4, 2.4, 14), PIT, [x - 1.4, 45.4, 0], [0, 0, 0.16]);
    // Twin flak behind them, on its platform
    hull.post(6, 7, 3, c.dark, [-49, 23, 0]).box(5, 4, 7, c.deck, [-49, 26, 0]);
    for (const z of [-2, 2]) hull.add(new THREE.CylinderGeometry(0.7, 0.8, 15, 8), IRON, [-44, 32, z], [0, 0, -0.85]);
    // The back: engine louvres where the plates are thin
    hull.box(3, 12, 28, PIT, [-46.4, 14.6, 0]);
    for (let i = 0; i < 6; i++) hull.box(1.6, 1, 27, i % 2 ? '#5a2a14' : IRON, [-48.2, 9.6 + i * 2, 0]);
    // Anchor chain and portholes
    for (const z of [-16.8, 16.8]) for (let x = -36; x <= 26; x += 7) hull.add(new THREE.CylinderGeometry(1, 1, 0.6, 8).rotateX(Math.PI / 2), BRASS, [x, 17.4, z]);

    const turret = new Kit()
        .post(11.5, 12.5, 4, c.dark, [0, 0, 0], 20)
        .box(19, 9, 20, c.deck, [-3, 5.6, 0]).box(10, 8, 18, c.hull, [9, 4.8, 0], [0, 0, -0.42])
        .box(12, 1, 14, c.hull, [-4, 10.5, 0]).post(2.4, 2.4, 2, c.dark, [-6, 11.6, 5]).box(4, 3, 23, c.dark, [-9, 7.6, 0]);
    const guns = new Kit();
    for (const z of [-4.6, 4.6]) guns.add(lying(1.9, 2.5, 34), IRON, [28, 5, z]).add(lying(2.8, 2.8, 4), c.dark, [44, 5, z]).add(lying(3.4, 3.4, 7), c.dark, [13, 5, z]);
    // White, painted by the material: whose it is
    const trim = new Kit()
        .box(9, 1, 36.6, '#ffffff', [36, 20.7, 0], [0, 0, -0.03]).box(5, 1, 28.4, '#ffffff', [-39, 29.7, 0]).box(22.4, 1.5, 21.4, '#ffffff', [-9, 42.2, 0]);
    for (const z of [-1, 1]) trim.box(52, 3, 0.8, '#ffffff', [-10, 17.4, z * 16.7]).box(15.6, 7.7, 0.5, '#ffffff', [-1.8, 12.4, z * 26.5], [z > 0 ? -0.1 : 0.1, 0, 0]);
    trim.add(new THREE.PlaneGeometry(13, 7, 1, 1).translate(-6.5, 0, 0), '#ffffff', [-15.4, 63.4, 0]).add(new THREE.PlaneGeometry(13, 7, 1, 1).translate(-6.5, 0, 0).rotateY(Math.PI).translate(-13, 0, 0), '#ffffff', [-15.4, 63.4, 0]);
    const cap = new Kit().box(9, 1, 20.6, '#ffffff', [-4, 10.7, 0]).box(19.4, 1, 5, '#ffffff', [-3, 10.8, 0]);
    return { hull: hull.done(), turret: turret.done(), guns: guns.done(), trim: trim.done(), cap: cap.done() };
};

// ── The Zeppelin ────────────────────────────────────────────────────────────
const LEN = 136, GIRTH = 18.5;
const girth = (u: number) => GIRTH * Math.sqrt(Math.max(0, 1 - Math.abs(u * 2 - 0.9) ** (u < 0.45 ? 2.6 : 2.1) / (u < 0.45 ? 0.9 ** 2.6 : 1.1 ** 2.1))); // u from the nose back
const buildZeppelin = (team: Team) => {
    const c = PALETTE[team];
    const part = (u0: number, u1: number, k = 1) => {
        const pts: THREE.Vector2[] = [];
        for (let i = 0; i <= 5; i++) { const u = u0 + (u1 - u0) * i / 5; pts.push(new THREE.Vector2(girth(u) * k, LEN * (u - 0.45))); }
        return new THREE.LatheGeometry(pts, 26).rotateZ(Math.PI / 2); // nose toward +x
    };
    const skin = new Kit(), N = 12;
    for (let i = 1; i < N; i++) skin.add(part(i / N, (i + 1) / N), i % 2 ? c.skin : c.rib, [0, 0, 0]);
    // Lengthwise seams
    for (let a = 0; a < 8; a++) {
        const t = a * Math.PI / 4 + Math.PI / 8;
        skin.box(44, 0.7, 0.7, c.dark, [2, Math.cos(t) * GIRTH * 0.985, Math.sin(t) * GIRTH * 0.985], [t, 0, 0]);
    }
    const under = new Kit()
        .box(36, 6, 7, c.dark, [20, -GIRTH - 3.4, 0]).box(31, 2.4, 7.4, '#ffdf94', [21, -GIRTH - 2.8, 0]).box(38, 1, 8.4, c.rib, [20, -GIRTH - 0.2, 0])
        .add(new THREE.SphereGeometry(3.5, 12, 8), c.dark, [38, -GIRTH - 3.6, 0]).box(26, 3, 9, c.dark, [-16, -GIRTH - 1, 0]);
    for (let i = 0; i < 4; i++) under.add(lying(0.2, 1.7, 5, 8), '#4b5a3c', [-26 + i * 6.6, -GIRTH - 3.6, 0], [0, 0, -Math.PI / 2]); // what it brought
    for (const x of [30, -34]) for (const z of [-1, 1]) under
        .box(1, 11, 1, IRON, [x, -13, z * 15.5], [z * 0.7, 0, 0]).add(new THREE.SphereGeometry(3.6, 12, 8).scale(2, 1, 1), c.dark, [x, -16, z * 19.5]).add(lying(1, 1, 3), STEEL, [x - 8, -16, z * 19.5]);
    // Gunners' nests
    for (const x of [44, -44]) under.add(new THREE.SphereGeometry(2.7, 10, 8), c.dark, [x, -13.5, 0]).add(lying(0.5, 0.5, 9, 6), IRON, [x + 5, -15.6, 0], [0, 0, -0.4]);

    const fin = new THREE.Shape([[0, 0], [23, 0], [15, 17], [2, 21], [-5, 18]].map(([x, y]) => new THREE.Vector2(x, y)));
    const trim = new Kit().add(part(0, 1 / N, 1), '#ffffff', [0, 0, 0]).add(part(3 / N, 3.7 / N, 1.012), '#ffffff', [0, 0, 0]).add(part(8.4 / N, 9 / N, 1.02), '#ffffff', [0, 0, 0]);
    for (let a = 0; a < 4; a++) trim.add(new THREE.ExtrudeGeometry(fin, { depth: 1.4, bevelEnabled: false }).translate(-LEN * 0.55 + 7, 8, -0.7), '#ffffff', [0, 0, 0], [a * Math.PI / 2, 0, 0]);
    const prop = new Kit().box(0.7, 15, 1.8, '#3a2a1c', [0, 0, 0]).add(new THREE.SphereGeometry(1.3, 8, 6), BRASS, [0, 0, 0]);
    // What is left of it on the ground: the ribs
    const bones = new Kit();
    for (let i = 1; i < N; i++) {
        const u = i / N, r = girth(u) * (0.72 + (i * 37 % 5) * 0.06);
        bones.add(new THREE.TorusGeometry(r, 0.8, 5, 18, Math.PI * (0.55 + (i * 53 % 7) * 0.07)).rotateY(Math.PI / 2), i % 2 ? '#4a4038' : '#332d29', [LEN * (0.45 - u) * 0.86, 0, 0], [0.24 * ((i * 29 % 5) - 2), 0, 0.09 * ((i * 31 % 7) - 3)]);
    }
    for (let a = 0; a < 5; a++) { const t = 0.2 + a * 0.62; bones.box(70 - a * 9, 0.9, 0.9, '#2a2521', [a * 3 - 5, Math.sin(t) * 13, Math.cos(t) * 15], [0, 0.05 * (a - 2), 0.04 * (a % 3 - 1)]); }
    bones.box(34, 4, 8, '#2a2521', [18, 2, 3], [0.2, 0.15, 0.06]).box(20, 12, 1, '#3b332d', [-50, 7, 0], [0.4, 0.1, 0.2]);
    return { skin: skin.done(), under: under.done(), trim: trim.done(), prop: prop.done(), bones: bones.done() };
};

// ── The Iron Mole ───────────────────────────────────────────────────────────
const buildMole = (team: Team) => {
    const c = PALETTE[team];
    const hull = new Kit()
        .add(lying(12.4, 13.6, 34, 20), c.hull, [-6, 15, 0]).add(lying(13.8, 12, 9, 20), c.dark, [-27.5, 15, 0]).add(new THREE.SphereGeometry(12, 18, 10).scale(0.5, 1, 1), IRON, [-32, 15, 0])
        .add(lying(14.6, 14.6, 3), IRON, [11.5, 15, 0]).add(lying(14.2, 14.2, 2.2), c.dark, [-4, 15, 0]).add(lying(14.6, 14.6, 2.2), c.dark, [-18, 15, 0]);
    // Tracks below on either side, and two along its back that grip the roof of the tunnel
    for (const z of [-11, 11]) {
        hull.box(36, 9, 7, TRACK, [-8, 5, z]).add(wheel(4.6, 7), TRACK, [10, 5, z]).add(wheel(4.6, 7), TRACK, [-26, 5, z]);
        for (let x = -24; x <= 9; x += 6.6) hull.add(wheel(3.2, 7.8), IRON, [x, 5, z]).add(wheel(1.2, 8.4), STEEL, [x, 5, z]);
        for (let x = -26; x <= 10; x += 3) hull.box(1.2, 0.9, 7.4, IRON, [x, 9.8, z]);
        hull.box(26, 3, 5, TRACK, [-8, 27.4, z * 0.42]);
        for (let x = -19; x <= 4; x += 3) hull.box(1.2, 0.8, 5.4, IRON, [x, 29.2, z * 0.42]);
        hull.add(new THREE.SphereGeometry(3, 12, 8), c.deck, [2, 17, z * 1.2]).add(lying(0.7, 0.7, 11, 8), IRON, [9, 17, z * 1.24]); // the machine guns
        hull.box(8, 5, 0.8, PIT, [-15, 17, z * 1.22]); // the hatch the riflemen come out of
    }
    for (let a = 0; a < 10; a++) { const t = a * Math.PI / 5; hull.add(new THREE.SphereGeometry(0.9, 6, 5), BRASS, [11.6, 15 + Math.cos(t) * 13.4, Math.sin(t) * 13.4]); }
    for (const z of [-4, 4]) hull.add(new THREE.CylinderGeometry(1.5, 1.9, 11, 10), c.dark, [-29, 27, z], [0, 0, 0.5]).add(new THREE.CylinderGeometry(1.7, 1.7, 1.4, 10), PIT, [-31.6, 31.6, z], [0, 0, 0.5]);
    // The drill, on an axis of its own: a cone with a ridge winding round it
    const drill = new Kit().add(lying(0.6, 13.6, 30, 20), STEEL, [15, 0, 0]).add(lying(13.8, 13.8, 2.4, 20), IRON, [0.6, 0, 0]);
    for (let i = 0; i < 46; i++) {
        const u = i / 46, r = 13.6 * (1 - u) + 0.8, t = u * Math.PI * 7;
        drill.box(2.4, 2.6, 4.4 * (1 - u * 0.5), i % 3 ? '#5d646b' : '#a7adb3', [1.5 + u * 27, Math.cos(t) * r, Math.sin(t) * r], [t, 0, 0.4]);
    }
    const trim = new Kit().add(lying(14, 14, 3.4, 20), '#ffffff', [5.5, 15, 0]).add(lying(14.2, 14.2, 2, 20), '#ffffff', [-11, 15, 0]);
    // What shows of it while it is down: a ridge of broken earth
    const mound = new Kit().add(new THREE.SphereGeometry(16, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.25, 0.42, 0.9), '#6b5138', [0, -0.5, 0]);
    for (let i = 0; i < 16; i++) { const t = i * 2.4, r = 6 + i % 5 * 3; mound.add(new THREE.DodecahedronGeometry(2 + i % 3), i % 2 ? '#7d6144' : '#4a3826', [Math.cos(t) * r * 1.2, 5.4 - r * 0.32, Math.sin(t) * r * 0.9], [i, i * 2, 0]); }
    return { hull: hull.done(), drill: drill.done(), trim: trim.done(), mound: mound.done() };
};

// ── The Storm Walker ────────────────────────────────────────────────────────
const HIPS: V3[] = [[17, 0, 11], [0, 0, 14], [-17, 0, 11], [17, 0, -11], [0, 0, -14], [-17, 0, -11]];
const THIGH = 26, SHIN = 40, HIP_Y = 34;
const buildWalker = (team: Team) => {
    const c = PALETTE[team];
    const body = new Kit()
        .add(new THREE.SphereGeometry(17, 20, 12).scale(1.45, 0.62, 1), c.hull, [0, 0, 0]).add(new THREE.CylinderGeometry(15, 17, 5, 18).scale(1.35, 1, 1), c.deck, [0, 6.5, 0])
        .add(new THREE.SphereGeometry(8, 14, 10).scale(1.2, 0.8, 1), c.dark, [22, -0.5, 0])
        .add(lying(1.1, 1.6, 9, 8), IRON, [30, -3, 3.6]).add(lying(1.1, 1.6, 9, 8), IRON, [30, -3, -3.6])
        .box(15, 4, 17, IRON, [-20, 2, 0]);
    for (const z of [-4.4, -1.5, 1.5, 4.4]) body.add(new THREE.SphereGeometry(1.7, 8, 6), '#ffcf70', [28.4, 2.4 - Math.abs(z) * 0.24, z]); // eyes
    for (let i = 0; i < 5; i++) body.box(1.3, 5, 15, i % 2 ? c.dark : STEEL, [-25 + i * 2.6, 3, 0]);
    for (const [x, , z] of HIPS) body.add(new THREE.SphereGeometry(4.6, 12, 8), IRON, [x * 1.05, -1, z * 1.12]);
    // The mast: insulators, windings, and two horns the arc runs between
    body.post(5.5, 8, 5, c.dark, [-2, 11, 0], 16);
    for (let i = 0; i < 6; i++) body.post(4.6 - i * 0.3, 5 - i * 0.3, 1.5, i % 2 ? '#8a3f22' : '#d8d2c4', [-2, 14.5 + i * 2.7, 0], 16).post(2.6, 2.6, 1.3, BRASS, [-2, 15.8 + i * 2.7, 0], 12);
    const trim = new Kit().add(new THREE.CylinderGeometry(15.4, 16, 2, 18).scale(1.36, 1, 1), '#ffffff', [0, 8, 0]).box(9, 1, 5, '#ffffff', [13, 9.6, 0]);
    for (const z of [-1, 1]) trim.box(20, 4, 1, '#ffffff', [-2, 0.5, z * 16.6]);
    // Legs: thigh and shin both hang from their joint along -y
    const thigh = new Kit().add(new THREE.CylinderGeometry(3.2, 2.5, THIGH, 10).translate(0, -THIGH / 2, 0), c.hull, [0, 0, 0]).box(2, THIGH * 0.7, 6.4, c.dark, [0, -THIGH * 0.45, 0]).add(new THREE.SphereGeometry(3.7, 12, 8), IRON, [0, -THIGH, 0]);
    const shin = new Kit().add(new THREE.CylinderGeometry(2.5, 1.2, SHIN - 5, 10).translate(0, -(SHIN - 5) / 2, 0), c.deck, [0, 0, 0]).add(new THREE.CylinderGeometry(1.4, 0.3, 6, 8), STEEL, [0, -SHIN + 3, 0]).add(new THREE.CylinderGeometry(3, 3.6, 2.4, 10), IRON, [0, -SHIN + 6.4, 0]).add(lying(0.9, 0.9, 7, 6), STEEL, [0, -7, 0], [0, 0, Math.PI / 2]);
    return { body: body.done(), trim: trim.done(), thigh: thigh.done(), shin: shin.done() };
};

const once = <T,>(make: (t: Team) => T) => { const had: Partial<Record<Team, T>> = {}; return (t: Team) => (had[t] ??= make(t)); };
const leviathan = once(buildLeviathan), zeppelin = once(buildZeppelin), mole = once(buildMole), walker = once(buildWalker);

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
const MAT_CHARRED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.BackSide, color: '#5a514b' });
const PAINT = new Map<string, THREE.MeshStandardMaterial>();
const paintOf = (color: string) => { let m = PAINT.get(color); if (!m) PAINT.set(color, m = new THREE.MeshStandardMaterial({ vertexColors: true, color, roughness: 0.66, side: THREE.DoubleSide, shadowSide: THREE.BackSide })); return m; };
const MAT_EMBER = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(1.7), toneMapped: false });
const GEO_LOUVRE = new THREE.BoxGeometry(0.6, 9, 24);
const MAT_WARN = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a1f').multiplyScalar(1.4), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
const GEO_WARN = new THREE.RingGeometry(0.95, 1, 48).rotateX(-Math.PI / 2);

type Yaw = { current: number };
export const Leviathan = ({ team, paint, stage = 0, gunYaw, recoil = 0, charred }: { team: Team, paint: string, stage?: number, gunYaw?: Yaw, recoil?: number, charred?: boolean }) => {
    const g = leviathan(team), mat = charred ? MAT_CHARRED : MAT, coat = charred ? MAT_CHARRED : paintOf(paint);
    const head = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!);
    useFrame(({ clock }) => {
        if (charred) return;
        if (gunYaw) head.current.rotation.y = gunYaw.current;
        body.current.position.y = Math.sin(clock.elapsedTime * 23) * 0.12; // eight engines
    });
    return (
        <group ref={body}>
            <mesh geometry={g.hull} material={mat} castShadow receiveShadow />
            <mesh geometry={g.trim} material={coat} castShadow />
            {!charred && <mesh geometry={GEO_LOUVRE} material={MAT_EMBER} position={[-47.2, 14.6, 0]} />}
            <group ref={head} position={TURRET} rotation={charred ? [0.12, 0.7, -0.1] : [0, 0, 0]}>
                <mesh geometry={g.turret} material={mat} castShadow receiveShadow />
                <mesh geometry={g.cap} material={coat} />
                <mesh geometry={g.guns} material={mat} position={[-recoil, 0, 0]} rotation={charred ? [0, 0, -0.16] : [0, 0, 0]} castShadow />
            </group>
            {stage >= 1 && <><Flame size={17} position={[-34, 30, 6]} /><Flame size={12} position={[6, 24, 17]} /></>}
            {stage >= 2 && <><Flame size={26} position={[-20, 32, -8]} /><Flame size={16} position={[4, 23, -18]} /><Flame size={18} position={[-46, 22, 4]} /></>}
        </group>
    );
};

const PROPS: V3[] = [[21.5, -16, 19.5], [21.5, -16, -19.5], [-42.5, -16, 19.5], [-42.5, -16, -19.5]];
export const Zeppelin = ({ team, paint, stage = 0, charred, seed = 0 }: { team: Team, paint: string, stage?: number, charred?: boolean, seed?: number }) => {
    const g = zeppelin(team), mat = charred ? MAT_CHARRED : MAT, coat = charred ? MAT_CHARRED : paintOf(paint);
    const body = useRef<THREE.Group>(null!), props = useRef<(THREE.Mesh | null)[]>([]);
    useFrame(({ clock }) => {
        const t = clock.elapsedTime + seed;
        props.current.forEach((p, i) => { if (p) p.rotation.x = t * (stage === 2 ? 9 : 21) + i; });
        if (!charred) body.current.rotation.set(Math.sin(t * 0.6) * 0.02, Math.sin(t * 0.37) * 0.035, Math.sin(t * 0.5) * 0.02 - stage * 0.045);
    });
    return (
        <group ref={body}>
            <mesh geometry={g.skin} material={mat} castShadow />
            <mesh geometry={g.under} material={mat} castShadow />
            <mesh geometry={g.trim} material={coat} castShadow />
            {PROPS.map((at, i) => <mesh key={i} ref={m => { props.current[i] = m; }} geometry={g.prop} material={mat} position={at} />)}
            {stage >= 1 && <Flame size={20} position={[-28, 15, 4]} />}
            {stage >= 2 && <><Flame size={34} position={[-14, 16, 0]} /><Flame size={26} position={[14, 15, -5]} /><Flame size={22} position={[-44, 9, 2]} /><Flame size={18} position={[34, 11, 4]} /></>}
        </group>
    );
};

const GEO_PIT = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), MAT_PIT = new THREE.MeshBasicMaterial({ color: '#1a120a', transparent: true, opacity: 0.45, depthWrite: false });
/** `tick` is the sim's clock: everything it does hangs on that, so a pause stops it */
export const IronMole = ({ team, paint, stage = 0, dig, tick = 0, charred }: { team: Team, paint: string, stage?: number, dig?: Dig, tick?: number, charred?: boolean }) => {
    const g = mole(team), mat = charred ? MAT_CHARRED : MAT, coat = charred ? MAT_CHARRED : paintOf(paint), phase = dig?.phase ?? 'up';
    if (!charred && (phase === 'under' || phase === 'warn')) {
        const left = Math.max(0, dig!.until - tick), shake = phase === 'warn' ? Math.sin(tick * 1.7) * 0.5 : 0;
        return (
            <group>
                <mesh geometry={g.mound} material={MAT} position={[0, shake, 0]} scale={phase === 'warn' ? 1.25 - left / MOLE.warn * 0.25 : 1} castShadow receiveShadow />
                {phase === 'warn' && <>
                    <mesh geometry={GEO_WARN} material={MAT_WARN} position={[0, 1.2, 0]} scale={MOLE.ring} />
                    <mesh geometry={GEO_WARN} material={MAT_WARN} position={[0, 1.3, 0]} scale={MOLE.ring * (0.1 + 0.9 * left / MOLE.warn)} />
                    <mesh geometry={GEO_PIT} material={MAT_PIT} position={[0, 0.9, 0]} scale={MOLE.ring} />
                </>}
            </group>
        );
    }
    // Out of the ground nose first, and nose first back into it
    const since = dig && phase === 'up' ? MOLE.up - (dig.until - tick) : 999, rise = Math.min(1, Math.max(0, since / 34)), sink = phase === 'dive' ? 1 - Math.max(0, dig!.until - tick) / MOLE.dive : 0;
    const y = -30 * (1 - rise) - 44 * sink ** 1.4, pitch = 0.75 * (1 - rise) - 0.62 * Math.min(1, sink * 1.3);
    return (
        <group position={[0, y, 0]} rotation={[0, 0, pitch]}>
            <mesh geometry={g.hull} material={mat} castShadow receiveShadow />
            <mesh geometry={g.trim} material={coat} castShadow />
            <mesh geometry={g.drill} material={mat} position={[13, 15, 0]} rotation={[charred ? 0.4 : tick * (stage === 2 ? 0.02 : phase === 'dive' || rise < 1 ? 0.5 : 0.14), 0, charred ? -0.3 : 0]} castShadow />
            {stage >= 1 && !charred && <Flame size={14} position={[-20, 27, 3]} />}
            {stage >= 2 && !charred && <><Flame size={20} position={[-6, 27, -4]} /><Flame size={13} position={[14, 24, 5]} /></>}
        </group>
    );
};

const COIL = new Map<string, THREE.MeshBasicMaterial>();
const glow = (lit: number) => { // in steps, so that charging needs eight materials and not one a frame
    const k = Math.round(Math.max(0, Math.min(1, lit)) * 7), key = String(k);
    let m = COIL.get(key);
    if (!m) COIL.set(key, m = new THREE.MeshBasicMaterial({ color: k ? new THREE.Color('#7de7ff').multiplyScalar(0.25 + k * 0.3) : new THREE.Color('#23282e'), toneMapped: false }));
    return m;
};
const GEO_BALL = new THREE.SphereGeometry(6.4, 18, 12), GEO_HALO = new THREE.TorusGeometry(9.5, 0.7, 6, 28).rotateX(Math.PI / 2);
/** `walked` is how far it has come: the legs hang on that, so they stand still when it does */
export const StormWalker = ({ team, paint, stage = 0, coil, tick = 0, walked = 0, charred }: { team: Team, paint: string, stage?: number, coil?: Coil, tick?: number, walked?: number, charred?: boolean }) => {
    const g = walker(team), mat = charred ? MAT_CHARRED : MAT, coat = charred ? MAT_CHARRED : paintOf(paint);
    const lit = charred || !coil || coil.phase === 'dark' ? 0 : coil.phase === 'full' ? 0.9 + Math.sin(tick * 0.5) * 0.1 : 0.85 * (1 - Math.max(0, coil.until - tick) / (WALKER.charge * (stage ? WALKER.tired : 1)));
    const low = coil?.phase === 'dark' ? 4 : 0, t = walked * 0.115, high = HIP_Y - low + Math.sin(t * 2) * 0.8;
    return (
        <group>
            <group position={[0, high, 0]} rotation={[Math.sin(t) * 0.02, 0, stage === 2 ? -0.07 : 0]}>
                <mesh geometry={g.body} material={mat} castShadow receiveShadow />
                <mesh geometry={g.trim} material={coat} castShadow />
                <mesh geometry={GEO_BALL} material={glow(lit)} position={[-2, 36, 0]} />
                {lit > 0.3 && <mesh geometry={GEO_HALO} material={glow(lit)} position={[-2, 36 - (tick * 0.35) % 20, 0]} />}
                {stage >= 1 && !charred && <Flame size={14} position={[-17, 8, 5]} />}
                {stage >= 2 && !charred && <><Flame size={20} position={[4, 10, -6]} /><Flame size={12} position={[15, 7, 7]} /></>}
            </group>
            {HIPS.map(([x, , z], i) => {
                // Three and three: one set is off the ground while the other carries
                const s = t + (i % 2 ? Math.PI : 0), out = Math.sign(z), swing = Math.sin(s) * 7, lift = Math.max(0, Math.cos(s)) * 9;
                const fx = x * 1.75 + swing, fz = z * 1.1 + out * 25, dx = fx - x * 1.05, dz = fz - z * 1.12, dy = high - 1 - lift - 1;
                // Two bones between the hip and the foot, knee up
                const flat = Math.hypot(dx, dz), d = Math.min(THIGH + SHIN - 0.5, Math.hypot(flat, dy)), down = Math.atan2(flat, dy);
                const a = Math.acos((THIGH ** 2 + d ** 2 - SHIN ** 2) / (2 * THIGH * d)), k = Math.PI - Math.acos((THIGH ** 2 + SHIN ** 2 - d ** 2) / (2 * THIGH * SHIN));
                return (
                    <group key={i} position={[x * 1.05, high - 1, z * 1.12]} rotation={[0, -Math.atan2(dz, dx), 0]}>
                        <group rotation={[0, 0, down + a]}>
                            <mesh geometry={g.thigh} material={mat} castShadow />
                            <mesh geometry={g.shin} material={mat} position={[0, -THIGH, 0]} rotation={[0, 0, -k]} castShadow />
                        </group>
                    </group>
                );
            })}
        </group>
    );
};

/** The hulk that stays on the field as cover */
export const BossWreck = ({ of }: { of: BossType }) => of === UnitType.MOLE
    ? <group position={[0, -5, 0]} rotation={[0.35, 0, -0.12]}><IronMole team={Team.EAST} paint="#5a514b" charred /></group>
    : of === UnitType.WALKER
    ? <group position={[0, -21, 0]} rotation={[0.22, 0, 0.1]}><StormWalker team={Team.EAST} paint="#5a514b" charred /></group>
    : of === UnitType.LEVIATHAN
    ? <group position={[0, -2.5, 0]} rotation={[0.07, 0, -0.04]}><Leviathan team={Team.EAST} paint="#5a514b" charred /></group>
    : <mesh geometry={zeppelin(Team.EAST).bones} material={MAT_CHARRED} castShadow />;

/** Between the last hit and the last bang (`throesRef` in the engine) */
const Dying = ({ t, tickRef, lift, paint }: { t: Throes, tickRef: React.MutableRefObject<number>, lift: (x: number, y: number) => number, paint: string }) => {
    const at = useRef<THREE.Group>(null!), ring = useRef<THREE.Mesh>(null!);
    const airship = t.type === UnitType.ZEPPELIN;
    useFrame(() => {
        const k = Math.min(1, Math.max(0, (tickRef.current - t.at) / THROES_TICKS)), ground = lift(t.x, t.y);
        at.current.position.set(t.x, ground + (airship ? 12 + (ZEPPELIN_ALT - 12) * (1 - k * k) : Math.sin(k * 90) * 0.5), t.y);
        // The airship goes down by the stern; the battleship only shakes
        at.current.rotation.set(airship ? k * 0.2 : Math.sin(k * 70) * 0.02, -t.rot, airship ? 0.42 * Math.sin(Math.min(1, k * 1.25) * Math.PI) : Math.sin(k * 55) * 0.02);
        const r = BOSSES[t.type].blast.radius;
        ring.current.position.set(t.x, ground + 1, t.y);
        ring.current.scale.setScalar(r * (1 - 0.06 * Math.sin(k * 60)));
    });
    return (
        <>
            <group ref={at}>{airship ? <Zeppelin team={t.team} paint={paint} stage={2} /> : t.type === UnitType.MOLE ? <IronMole team={t.team} paint={paint} stage={2} /> : t.type === UnitType.WALKER ? <StormWalker team={t.team} paint={paint} stage={2} /> : <Leviathan team={t.team} paint={paint} stage={2} />}</group>
            <mesh ref={ring} geometry={GEO_WARN} material={MAT_WARN} />
        </>
    );
};
export const BossThroes = ({ list, tint, ...p }: { list: Throes[], tint: (t: Team) => string, tickRef: React.MutableRefObject<number>, lift: (x: number, y: number) => number }) =>
    <>{list.map(t => <Dying key={t.id} t={t} paint={tint(t.team)} {...p} />)}</>;
