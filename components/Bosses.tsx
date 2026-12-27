import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Team, UnitType } from '../types';
import { THROES_TICKS, ZEPPELIN_ALT, BOSSES, type BossType, type Throes } from '../bosses';
import { Flame } from './FireFx';
import { Kit, type V3 } from './kit';

// What the bosses look like: the Leviathan (a battleship on four tracks) and the
// Zeppelin. Vertex-coloured primitives merged per moving part, facing +x like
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

const once = <T,>(make: (t: Team) => T) => { const had: Partial<Record<Team, T>> = {}; return (t: Team) => (had[t] ??= make(t)); };
const leviathan = once(buildLeviathan), zeppelin = once(buildZeppelin);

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

/** The hulk that stays on the field as cover */
export const BossWreck = ({ of }: { of: BossType }) => of === UnitType.LEVIATHAN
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
            <group ref={at}>{airship ? <Zeppelin team={t.team} paint={paint} stage={2} /> : <Leviathan team={t.team} paint={paint} stage={2} />}</group>
            <mesh ref={ring} geometry={GEO_WARN} material={MAT_WARN} />
        </>
    );
};
export const BossThroes = ({ list, tint, ...p }: { list: Throes[], tint: (t: Team) => string, tickRef: React.MutableRefObject<number>, lift: (x: number, y: number) => number }) =>
    <>{list.map(t => <Dying key={t.id} t={t} paint={tint(t.team)} {...p} />)}</>;
