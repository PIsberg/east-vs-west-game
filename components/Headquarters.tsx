import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Team } from '../types';
import { CANVAS_WIDTH, HQ_OUT, HQ_Y } from '../constants';
import { Flame } from './FireFx';
import { Kit, type V3 } from './kit';
import { Baked } from './Scenery';

// ── The headquarters ────────────────────────────────────────────────────────
// What stands behind each side's edge, and what the points are about: every
// quarter of a win the enemy gains takes a piece out of it (`hqStage`), and the
// side that loses sees it go up. Scenery only: units pass it by, nothing in the
// sim asks about it. The engine supplies the blasts (`hqBlast`).
//
// Built facing +x, the enemy; East's is turned round.

const LOOKS: Record<MapType, { wall: string; dark: string; roof: string; pad: string; hut: string; bag: string }> = {
    [MapType.COUNTRYSIDE]: { wall: '#9a9a8c', dark: '#6d6d62', roof: '#7f8275', pad: '#77766c', hut: '#66705a', bag: '#a89468' },
    [MapType.URBAN]: { wall: '#8b8f96', dark: '#5d6168', roof: '#74787f', pad: '#565a61', hut: '#6a7078', bag: '#8f8772' },
    [MapType.DESERT]: { wall: '#c9a877', dark: '#957448', roof: '#b8935f', pad: '#a88557', hut: '#a58a5c', bag: '#b99a63' },
    [MapType.ARCHIPELAGO]: { wall: '#b9b39d', dark: '#7d7a69', roof: '#99957f', pad: '#8f8b79', hut: '#6d7c68', bag: '#b6a276' },
    [MapType.WINTER]: { wall: '#9aa4af', dark: '#66717d', roof: '#eef3f8', pad: '#8b97a4', hut: '#dfe7ef', bag: '#97917f' },
    [MapType.VOLCANO]: { wall: '#8d8682', dark: '#524c4a', roof: '#6d6663', pad: '#55504d', hut: '#615c54', bag: '#94836a' },
    [MapType.MOON]: { wall: '#c9ccd3', dark: '#7b818c', roof: '#dfe1e6', pad: '#85888f', hut: '#b7bbc4', bag: '#9a9ba0' },
};
const PIT = '#12161b', IRON = '#3a4048', RUST = '#5b4a3f', SOOT = '#2a2624';

const half = (r: number, len: number) => new THREE.CylinderGeometry(r, r, len, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
const HUT_Z = 37;

type Parts = Record<'ground' | 'bunker' | 'broken' | 'ruin' | 'hut' | 'hutRuin' | 'mast' | 'dish' | 'tanks' | 'trim' | 'pole', THREE.BufferGeometry>;
const build = (map: MapType): Parts => {
    const c = LOOKS[map];
    const ground = new Kit().box(66, 2, 112, c.pad, [-3, -0.4, 0]).box(70, 1.2, 40, c.pad, [1, -0.3, 0]);
    // Sandbags in front, tank traps before them, crates behind
    for (let row = 0; row < 3; row++) for (let i = 0; i < 12 - row; i++) {
        const z = (i - (11 - row) / 2) * 5.2;
        if (Math.abs(z) > 5) ground.box(4.6, 2.2, 5, i % 2 ? c.bag : c.dark, [23, 1.6 + row * 2.1, z], [0, (i % 3 - 1) * 0.08, 0]);
    }
    for (const z of [-48, -40, 40, 48]) for (const r of [[0, 0, 0.8], [0.8, 0.4, 0], [-0.8, 0, 0.5]] as V3[]) ground.box(1.3, 13, 1.3, RUST, [26, 4, z], r);
    ground.box(6, 6, 6, '#7a5a35', [9, 3.6, -30]).box(5, 5, 5, '#8a6a40', [9, 3, 30]).box(5, 5, 7, '#6b4f2e', [15, 3, 31]);

    const base = (k: Kit) => {
        k.box(34, 15, 44, c.wall, [-6, 7.5, 0])
            .box(9, 15.5, 38, c.wall, [11, 5.4, 0], [0, 0, 0.42])   // the sloping front
            .box(38, 2, 48, c.roof, [-5, 15.4, 0])
            .box(1.2, 3.4, 30, PIT, [13.4, 9.6, 0], [0, 0, 0.42]);
        for (const z of [-16, -5.4, 5.4, 16]) k.box(6, 14, 2.6, c.dark, [13.6, 5, z], [0, 0, 0.42]);
        for (const z of [-22.3, 22.3]) k.box(8, 10, 0.8, PIT, [-8, 5.5, z]).box(11, 1.6, 3, c.dark, [-8, 11.4, z]);
        return k;
    };
    const bunker = base(new Kit())
        .box(24, 11, 28, c.wall, [-8, 21.5, 0]).box(28, 2, 32, c.roof, [-8, 27.6, 0])
        .box(0.8, 3, 21, PIT, [4.2, 22.6, 0]).box(10, 3, 0.8, PIT, [-8, 22.6, 14.2]).box(10, 3, 0.8, PIT, [-8, 22.6, -14.2])
        .box(5, 5, 5, c.dark, [-14, 31, 9]).box(4, 3, 6, c.dark, [-15, 30, -9]);
    const broken = base(new Kit())
        .box(24, 11, 13, c.wall, [-8, 21.5, -7.5]).box(20, 6, 12, SOOT, [-9, 18.6, 6])
        .box(28, 2, 17, c.roof, [-8, 27.6, -8]).box(18, 2, 15, c.roof, [-4, 20.5, 9], [0.5, 0.2, -0.3])
        .box(0.8, 3, 9, PIT, [4.2, 22.6, -8]).box(5, 4, 6, SOOT, [6, 18, 8], [0.4, 0.6, 0.2]).box(4, 3, 4, SOOT, [2, 18, 14], [0.7, 0.2, 0.9]);
    const ruin = new Kit()
        .box(3, 9, 40, c.dark, [-22, 4.5, 0]).box(26, 6, 3, c.dark, [-10, 3, -20.5]).box(16, 11, 3, c.dark, [-14, 5.5, 20.5])
        .box(36, 5, 40, SOOT, [-6, 1.6, 0], [0.04, 0.1, -0.05])
        .box(24, 2, 26, c.roof, [-6, 8, -5], [0.42, 0.3, 0.24]).box(20, 2, 18, c.roof, [3, 6, 11], [-0.35, 0.5, -0.4])
        .box(10, 9, 8, c.wall, [8, 4, -12], [0.5, 0.4, 0.3]).box(7, 6, 9, c.wall, [12, 3, 6], [0.2, 0.9, 0.5]).box(8, 5, 6, c.wall, [-12, 9, 12], [0.6, 0.1, 0.4]);
    for (let i = 0; i < 9; i++) ruin.box(1, 13 + (i * 5) % 8, 1, RUST, [-20 + i * 4.4, 8, ((i * 17) % 30) - 15], [0.5 - (i % 3) * 0.4, 0, 0.4 - (i % 4) * 0.25]);

    const hut = new Kit().add(half(10, 32), c.hut, [-6, 0.6, 0]).box(1, 9, 6, PIT, [10.2, 4.8, 0]).box(0.8, 3, 3, PIT, [10.2, 5.6, 6]).box(0.8, 3, 3, PIT, [10.2, 5.6, -6]);
    for (let x = -21; x <= 9; x += 6) hut.add(half(10.4, 0.9), c.dark, [x, 0.6, 0]);
    const hutRuin = new Kit().box(32, 2.4, 18, SOOT, [-6, 1.2, 0]).box(15, 1, 12, c.hut, [-12, 4, 2], [0.5, 0.2, 0.2]).box(12, 1, 11, c.hut, [3, 3.4, -2], [-0.6, 0.5, 0.1]).box(1, 7, 14, c.dark, [-21, 4, 0]);
    for (let x = -18; x <= 8; x += 5.2) hutRuin.box(0.9, 8 + Math.abs(x % 5), 0.9, RUST, [x, 4.5, x % 2 ? 7 : -7], [x % 2 ? -0.5 : 0.5, 0, 0.1]);

    // Standing on its foot, so it can topple
    const mast = new Kit(), H = 66;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) mast.add(new THREE.CylinderGeometry(0.45, 0.6, H, 5), IRON, [sx * 2.1, H / 2, sz * 2.1], [-sz * 0.042, 0, sx * 0.042]);
    for (let y = 5; y < H - 4; y += 8) { const w = 7.4 * (1 - y / (H * 1.18)); mast.box(w, 0.7, 0.7, IRON, [0, y, w / 2]).box(w, 0.7, 0.7, IRON, [0, y, -w / 2]).box(0.7, 0.7, w, IRON, [w / 2, y, 0]).box(0.7, 0.7, w, IRON, [-w / 2, y, 0]); }
    mast.box(0.7, 0.7, 17, IRON, [0, H - 10, 0]).box(0.7, 0.7, 12, IRON, [0, H - 4, 0]);

    const dish = new Kit().post(0.9, 1.4, 7, IRON, [0, 3.5, 0])
        .add(new THREE.SphereGeometry(9, 16, 6, 0, Math.PI * 2, 0, 0.95).rotateZ(Math.PI / 2 - 0.35).translate(9.5, -1.5, 0), '#c9ced4', [0, 9, 0])
        .box(9, 0.6, 0.6, IRON, [-3.6, 12.6, 0], [0, 0, -0.35]).box(2, 2, 2, IRON, [-7.6, 14, 0]);
    const tanks = new Kit();
    for (const z of [-7, 7]) tanks.add(new THREE.CylinderGeometry(5, 5, 11, 14), c.hut, [0, 6, z]).add(new THREE.CylinderGeometry(5.2, 5.2, 1, 14), c.dark, [0, 11.6, z]).add(new THREE.CylinderGeometry(5.2, 5.2, 0.8, 14), c.dark, [0, 4, z]);
    tanks.box(1, 1, 14, IRON, [4.4, 3, 0]);
    // White, painted by the material: whose it is
    const trim = new Kit().box(38.6, 1.1, 48.6, '#ffffff', [-5, 14.2, 0]).box(28.6, 1, 32.6, '#ffffff', [-8, 26.4, 0]);
    const pole = new Kit().post(0.7, 1.1, 62, '#c9ced4', [0, 31, 0]).ball(1.8, '#e0a93a', [0, 62.5, 0]).post(4, 5, 2.4, c.dark, [0, 1.6, 0]);
    return {
        ground: ground.done(), bunker: bunker.done(), broken: broken.done(), ruin: ruin.done(), hut: hut.done(), hutRuin: hutRuin.done(),
        mast: mast.done(), dish: dish.done(), tanks: tanks.done(), trim: trim.done(), pole: pole.done(),
    };
};
const PARTS = new Map<MapType, Parts>();
const partsOf = (map: MapType) => { let p = PARTS.get(map); if (!p) PARTS.set(map, p = build(map)); return p; };

// Huts are open shells, hence both sides; shadows only from the far one, or flat ground gets stripes
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
const MAT_CHARRED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.BackSide, color: '#7a716a' });
const MAT_BEACON = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3020').multiplyScalar(3), toneMapped: false });
const GEO_BEACON = new THREE.SphereGeometry(1.3, 8, 6);

/** The colours over the roof: a field in the side's own, with a white star on a bar */
const flagTexture = (color: string) => {
    const cv = document.createElement('canvas');
    cv.width = 192; cv.height = 112;
    const g = cv.getContext('2d');
    if (g) {
        g.fillStyle = color; g.fillRect(0, 0, 192, 112);
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 0, 192, 14); g.fillRect(0, 98, 192, 14);
        g.fillStyle = '#ffffff'; g.beginPath();
        for (let i = 0; i < 10; i++) { const r = i % 2 ? 14 : 34, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(96 + Math.cos(a) * r, 58 + Math.sin(a) * r); }
        g.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
};

const Colours = ({ color, torn }: { color: string, torn: boolean }) => {
    const geo = useMemo(() => new THREE.PlaneGeometry(34, 20, 14, 3).translate(17, 0, 0), []);
    const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: flagTexture(color), side: THREE.DoubleSide, roughness: 0.85, emissive: new THREE.Color(color), emissiveIntensity: 0.25 }), [color]);
    useEffect(() => () => geo.dispose(), [geo]);
    useEffect(() => () => { mat.map?.dispose(); mat.dispose(); }, [mat]);
    useFrame(({ clock }) => {
        const p = geo.getAttribute('position') as THREE.BufferAttribute, t = clock.elapsedTime;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 0.3 - t * 5) * x * 0.09); }
        p.needsUpdate = true;
    });
    return <mesh geometry={geo} material={mat} scale={torn ? [0.62, 0.8, 1] : 1} castShadow />;
};

/** Turns a group about its foot to where it lies once `down`, faster as it goes */
const Topple = ({ down, at, to, children }: { down: boolean, at: V3, to: V3, children: React.ReactNode }) => {
    const ref = useRef<THREE.Group>(null!);
    const k = useRef(down ? 1 : 0), v = useRef(0);
    useFrame((_, dt) => {
        if (!down || k.current >= 1) return;
        v.current += dt * 1.9;
        k.current = Math.min(1, k.current + v.current * Math.min(dt, 0.1));
        ref.current.rotation.set(to[0] * k.current, to[1] * k.current, to[2] * k.current);
    });
    return <group ref={ref} position={at} rotation={down && k.current >= 1 ? to : [0, 0, 0]}>{children}</group>;
};

export const Headquarters = React.memo(({ team, stage, mapType, cb }: { team: Team, stage: number, mapType: MapType, cb: boolean }) => {
    const p = partsOf(mapType);
    const color = team === Team.WEST ? '#2f6fe0' : cb ? '#d98a06' : '#cf2f2f';
    const paint = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }), [color]);
    useEffect(() => () => paint.dispose(), [paint]);
    const dish = useRef<THREE.Group>(null!), beacon = useRef<THREE.Mesh>(null!);
    useFrame(({ clock }, dt) => {
        if (stage < 3) dish.current.rotation.y += Math.min(dt, 0.1) * 0.7;
        beacon.current.visible = stage < 2 && clock.elapsedTime % 1.6 < 0.8;
    });
    const mat = stage >= 3 ? MAT_CHARRED : MAT;
    const west = team === Team.WEST;
    const Part = ({ g, at }: { g: keyof Parts, at?: V3 }) => <mesh geometry={p[g]} material={mat} position={at} castShadow receiveShadow />;
    return (
        <group name={`hq:${team}`} userData={{ stage }} position={[west ? -HQ_OUT : CANVAS_WIDTH + HQ_OUT, -0.6, HQ_Y]} rotation={[0, west ? 0 : Math.PI, 0]}>
            <Baked>
                <Part g="ground" />
                <Part g={stage >= 4 ? 'ruin' : stage >= 3 ? 'broken' : 'bunker'} />
                {stage < 3 && <mesh geometry={p.trim} material={paint} castShadow />}
                <Part g={stage >= 1 ? 'hutRuin' : 'hut'} at={[0, 0, -HUT_Z]} />
                <Part g={stage >= 3 ? 'hutRuin' : 'hut'} at={[0, 0, HUT_Z]} />
                <Part g="tanks" at={[-27, 0, -16]} />
            </Baked>
            <group ref={dish} position={[-8, 28.4, -2]} visible={stage < 3}><Part g="dish" /></group>
            <Topple down={stage >= 2} at={[-24, 0, 24]} to={[0.22, 0, -1.36]}>
                <Part g="mast" />
                <mesh ref={beacon} geometry={GEO_BEACON} material={MAT_BEACON} position={[0, 67, 0]} />
            </Topple>
            <Topple down={stage >= 4} at={[19, 0, -14]} to={[1.2, 0, 0.5]}>
                <Part g="pole" />
                <group position={[0.8, 51, 0]} rotation={[0, west ? -0.5 : Math.PI + 0.5, 0]}><Colours color={color} torn={stage >= 3} /></group>
            </Topple>
            {stage >= 1 && <><Flame size={17} position={[-10, 5, -HUT_Z]} /><Flame size={11} position={[4, 4, -HUT_Z + 3]} /></>}
            {stage >= 2 && <><Flame size={26} position={[-27, 10, -20]} /><Flame size={15} position={[-27, 11, -9]} /></>}
            {stage >= 3 && <><Flame size={28} position={[-6, 20, 7]} /><Flame size={16} position={[4, 17, 12]} /><Flame size={18} position={[-8, 5, HUT_Z]} /></>}
            {stage >= 4 && <><Flame size={46} position={[-8, 6, -4]} /><Flame size={34} position={[4, 5, 12]} /><Flame size={26} position={[10, 4, -13]} /></>}
        </group>
    );
});
