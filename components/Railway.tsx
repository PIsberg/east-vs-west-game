// @lat: [[lat.md/scenery#Scenery#The railway]]
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, TerrainObject } from '../types';
import { CARS, GOLD_CARS, SACKS_PER_WAGON, GoldTrain, Rail, railX, TRAIN_HP } from '../goldTrain';
import { Channel, channelsOf, ribbon } from './River';
import { countryHeight, TUNNEL } from './Landscape';
import { DEPTH, Kit, type V3 } from './kit';
import { mergeBufferGeometries } from 'three-stdlib';
import { lcg } from './groundTexture';
import { AIR, GEO, GONE, LIES, hurl, lost } from './loose';
import { Works, luck, type Bits, type Block } from './Works';
import { fume, type Fume } from './Smoke';
import { burnAt } from './FireFx';

// ── Building blocks ─────────────────────────────────────────────────────────
// Everything on rails is vertex-coloured primitives merged into one geometry
// per car: a train is a dozen draw calls, and none while there is no train.

const BLACK = '#1d1f24', IRON = '#30343b', RED = '#a32a20', DEEP = '#6d1a15', BRASS = '#e0a93a', WOOD = '#8a5a30', PALE = '#d9c49a', STEEL = '#8f98a3';

// Front is +z. A "4-4-0", the engine of the 1860s: big stack, brass domes,
// a red cab and a cowcatcher.
const buildEngine = () => {
    const k = new Kit()
        .box(8, 2.4, 41, IRON, [0, 5.4, 0])
        .barrel(5, 5, 25, BLACK, [0, 12, 4])
        .barrel(5.6, 5.6, 5, IRON, [0, 12, 18])
        .barrel(4.4, 4.4, 0.8, RED, [0, 12, 20.8])
        .barrel(1, 1, 1, BRASS, [0, 12, 21.5])
        .post(2, 2, 7, BLACK, [0, 20, 17])
        .post(4.3, 2, 5, IRON, [0, 25.5, 17])
        .post(4.6, 4.6, 0.9, BRASS, [0, 28.2, 17])
        .post(2.3, 2.6, 4, BRASS, [0, 18.5, 9]).ball(2.3, BRASS, [0, 20.4, 9])
        .post(2.3, 2.6, 4, RED, [0, 18.5, -0.5]).ball(2.3, BRASS, [0, 20.4, -0.5])
        // Cab
        .box(12, 10, 9.5, RED, [0, 13.5, -13])
        .box(12.4, 4, 4.2, '#26313c', [0, 16, -12.4])
        .box(8.4, 3.6, 9.9, '#26313c', [0, 16, -13])
        .box(14, 1.1, 13.5, DEEP, [0, 19.2, -13.2])
        .box(12.2, 0.7, 9.7, BRASS, [0, 9.6, -13])
        // Running boards, headlamp box
        .box(12.4, 0.8, 28, RED, [0, 7.6, 3])
        .box(3.6, 4.2, 3, BRASS, [0, 19.3, 21])
        .box(11, 2.6, 1.6, RED, [0, 5, 21.5]);
    for (const z of [-4, 4, 13]) k.barrel(5.25, 5.25, 0.9, BRASS, [0, 12, z]);
    // Cowcatcher: slats fanning down from the beam
    for (let i = -4; i <= 4; i++) k.box(0.9, 6.4, 0.9, RED, [i * 1.25, 2.9, 24.6 - Math.abs(i) * 0.75], [-0.72, 0, i * 0.03]);
    k.box(10.5, 0.8, 0.9, IRON, [0, 0.9, 25.4]);
    return k.done();
};
const buildTender = () => new Kit()
    .box(8, 2.2, 21, IRON, [0, 5.2, 0])
    .box(11.6, 7.4, 19, BLACK, [0, 9.8, 0])
    .box(11.9, 0.7, 19.3, BRASS, [0, 12.4, 0])
    .box(11.9, 0.7, 19.3, RED, [0, 7, 0])
    .barrel(1.3, 1.3, 14, WOOD, [-3.2, 14, 0]).barrel(1.3, 1.3, 14, '#744a26', [0, 14, 0.6]).barrel(1.3, 1.3, 14, WOOD, [3.2, 14, -0.4])
    .barrel(1.3, 1.3, 13, '#744a26', [-1.6, 16, 0.3]).barrel(1.3, 1.3, 13, WOOD, [1.6, 16, -0.2])
    .done();
const buildWagon = () => {
    const k = new Kit()
        .box(8, 2, 33, IRON, [0, 5.2, 0])
        .box(12, 1.4, 32, WOOD, [0, 6.9, 0]);
    for (const x of [-5.7, 5.7]) k.box(0.8, 3.4, 32, '#7a4c26', [x, 9, 0]).box(1, 0.7, 32.2, BRASS, [x, 10.9, 0]);
    for (const z of [-15.7, 15.7]) k.box(12, 3.4, 0.8, '#7a4c26', [0, 9, z]);
    for (const z of [-15.6, -7.8, 0, 7.8, 15.6]) for (const x of [-6.2, 6.2]) k.box(0.7, 4.6, 1.1, IRON, [x, 8.8, z]);
    return k.done();
};
const buildVan = () => {
    const k = new Kit()
        .box(8, 2, 27, IRON, [0, 5.2, 0])
        .box(11.4, 10, 22, RED, [0, 11.6, 0])
        .box(13, 1.2, 27, DEEP, [0, 17.2, 0])
        .box(7, 4, 8, RED, [0, 19.6, 0]).box(8.2, 0.9, 9.4, DEEP, [0, 22, 0])
        .box(7.4, 1.9, 6, '#ffdf94', [0, 19.8, 0])
        .box(11.7, 0.6, 22.3, PALE, [0, 8.4, 0]);
    for (const z of [-6.5, 0, 6.5]) k.box(11.8, 3.6, 3, '#ffdf94', [0, 12.8, z]);
    for (const z of [-12.8, 12.8]) for (const x of [-5.4, 5.4]) k.box(0.6, 10, 0.6, IRON, [x, 11.6, z]);
    return k.done();
};
// Bars stacked in the middle, open chests at the ends, and coins over it all
const buildGold = () => {
    const k = new Kit();
    for (let layer = 0; layer < 3; layer++) for (let ix = 0; ix < 3 - layer; ix++) for (let iz = 0; iz < 7 - layer; iz++)
        k.box(2.9, 1.5, 3.3, (ix + iz + layer) % 2 ? '#f6b92c' : '#ffd65a', [(ix - (2 - layer) / 2) * 3.2, 8.4 + layer * 1.6, (iz - (6 - layer) / 2) * 3.7], [0, 0, 0]);
    for (const z of [-13.4, 13.4]) k.ball(2.2, '#ffd65a', [-2.6, 8.8, z]).ball(2.4, '#f6b92c', [1.9, 9, z * 0.98]).ball(1.8, '#ffe58a', [0, 10.6, z]);
    return k.done();
};
// One axle: two spoked wheels of radius 1, so an instance scales to its size
const buildAxle = () => {
    const k = new Kit().add(new THREE.CylinderGeometry(0.16, 0.16, 9.6, 6), IRON, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (const x of [-4.9, 4.9]) {
        k.add(new THREE.CylinderGeometry(0.9, 0.9, 0.7, 18), '#241f20', [x, 0, 0], [0, 0, Math.PI / 2]);
        k.add(new THREE.TorusGeometry(0.93, 0.1, 6, 20), STEEL, [x, 0, 0], [0, Math.PI / 2, 0]);
        for (let s = 0; s < 3; s++) k.add(new THREE.BoxGeometry(0.95, 1.7, 0.17), RED, [x, 0, 0], [(s * Math.PI) / 3, 0, 0]);
    }
    return k.done();
};

let GEOS: Record<'engine' | 'tender' | 'gold' | 'van' | 'load' | 'axle', THREE.BufferGeometry> | null = null;
const geos = () => GEOS ??= { engine: buildEngine(), tender: buildTender(), gold: buildWagon(), van: buildVan(), load: buildGold(), axle: buildAxle() };
const MAT_TRAIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
const MAT_GOLD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: '#c07a10', emissiveIntensity: 0.75 });
const MAT_CHARRED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, color: '#6f6862' });
const MAT_LAMP = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0bf').multiplyScalar(2.2), toneMapped: false });
const GEO_LAMP = new THREE.CircleGeometry(1.6, 14);
const GEO_ROD = new THREE.BoxGeometry(0.7, 1.1, 12.4);
const MAT_ROD = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.4 });

// Where the axles sit under each car: along it, and wheel radius
const AXLES: { car: number; z: number; r: number }[] = [
    { car: 0, z: 17, r: 2.7 }, { car: 0, z: 10.5, r: 2.7 }, { car: 0, z: 1.5, r: 4.7 }, { car: 0, z: -11, r: 4.7 },
    ...CARS.slice(1).flatMap((c, i) => [-1, 1].map(s => ({ car: i + 1, z: s * c.len * 0.31, r: 2.8 }))),
];
const RAIL_TOP = 2.3;

export const Train = React.memo(({ trainRef }: { trainRef: React.MutableRefObject<GoldTrain | null> }) => {
    const root = useRef<THREE.Group>(null!);
    const cars = useRef<(THREE.Group | null)[]>([]);
    const loads = useRef<(THREE.Mesh | null)[]>([]);
    const rods = useRef<(THREE.Mesh | null)[]>([]);
    const axles = useRef<THREE.InstancedMesh>(null!);
    const g = geos();
    const warm = useRef(0);
    // What its hull shows: steam out of the boiler from a third of the damage on, and in the end it burns.
    // In a layout effect: the first picture can come before the others have run
    const hurt = useRef<{ steam: Fume; soot: Fume; out: () => void; fire: THREE.Group } | null>(null), fire = useRef<THREE.Group>(null!);
    useLayoutEffect(() => { const steam = fume(), soot = fume(), out = burnAt(fire.current, 15); fire.current.userData.heat = 0; hurt.current = { steam, soot, out, fire: fire.current }; return () => { steam.end(); soot.end(); out(); }; }, []);
    const tmp = useMemo(() => ({ m: new THREE.Matrix4(), l: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0) }), []);
    useFrame(() => {
        const t = trainRef.current;
        // Drawn once out of sight at the start, so its shaders are ready and the
        // first train does not cost a hitch
        root.current.visible = !!t || warm.current++ < 4;
        const h = hurt.current!, bad = t ? 1 - Math.max(0, t.hp) / TRAIN_HP : 0; h.steam.k = bad > 0.3 && bad < 0.72 ? 0.55 : 0; h.soot.k = bad >= 0.72 ? 0.9 : 0; h.fire.userData.heat = bad > 0.6 ? Math.min(1, (bad - 0.6) * 3) : 0;
        if (!t) return;
        for (const f of [h.steam, h.soot]) { f.x = t.cars[0].x; f.z = t.cars[0].y; f.y = 12; f.r = f === h.soot ? 9 : 7; }
        const run = t.y * t.dir;
        t.cars.forEach((c, i) => {
            const car = cars.current[i];
            if (!car) return;
            // Each car lies along the line between its neighbours
            const a = t.cars[Math.max(0, i - 1)], b = t.cars[Math.min(t.cars.length - 1, i + 1)];
            car.position.set(c.x, RAIL_TOP + 0.12 * Math.sin(run * 0.21 + i * 2), c.y);
            car.rotation.set(0, Math.atan2(a.x - b.x, a.y - b.y), 0.012 * Math.sin(run * 0.13 + i));
            car.updateMatrix();
        });
        GOLD_CARS.forEach((_, k) => {
            const mesh = loads.current[k];
            if (!mesh) return;
            const left = t.sacks[k] / SACKS_PER_WAGON;
            mesh.visible = left > 0;
            mesh.scale.set(1, 1, 0.3 + 0.7 * left);
        });
        AXLES.forEach((ax, i) => {
            const car = cars.current[ax.car];
            if (!car) return;
            tmp.l.compose(tmp.p.set(0, ax.r, ax.z), tmp.q.setFromAxisAngle(tmp.x, run / ax.r), tmp.s.set(1, ax.r, ax.r));
            axles.current.setMatrixAt(i, tmp.m.multiplyMatrices(car.matrix, tmp.l));
        });
        axles.current.instanceMatrix.needsUpdate = true;
        const turn = run / 4.7;
        rods.current.forEach((r, k) => r?.position.set(k ? 5.8 : -5.8, 4.7 - Math.sin(turn + k * 1.57) * 2.4, -4.7 + Math.cos(turn + k * 1.57) * 2.4));
    });
    return (
        <group ref={root} name="gold-train">
            {CARS.map((c, i) => (
                <group key={i} ref={el => { cars.current[i] = el; }} position={[0, -900, 0]}>
                    <mesh geometry={g[c.kind]} material={MAT_TRAIN} castShadow receiveShadow frustumCulled={false} />
                    {c.kind === 'gold' && <mesh ref={el => { loads.current[GOLD_CARS.indexOf(i)] = el; }} geometry={g.load} material={MAT_GOLD} castShadow frustumCulled={false} />}
                    {c.kind === 'engine' && <group ref={fire} position={[2, 15, 4]} />}
                    {c.kind === 'engine' && <mesh geometry={GEO_LAMP} material={MAT_LAMP} position={[0, 19.4, 22.6]} frustumCulled={false} />}
                    {c.kind === 'engine' && [0, 1].map(k => <mesh key={k} ref={el => { rods.current[k] = el; }} geometry={GEO_ROD} material={MAT_ROD} frustumCulled={false} />)}
                </group>
            ))}
            <instancedMesh ref={axles} args={[g.axle, MAT_TRAIN, AXLES.length]} frustumCulled={false} customDepthMaterial={DEPTH.instanced} castShadow />
        </group>
    );
});

// What a derailment leaves: the car on its side, burnt out
let LINE: Rail | null = null; // the line that is there now
const since = new WeakMap<object, number>();
export const TrainWreck = ({ of, item, turn }: { of: 'locomotive' | 'wagon'; item: TerrainObject; turn: number }) => {
    const g = geos(), ref = useRef<THREE.Group>(null!), off = LINE ? item.x - railX(LINE, item.y) : 0, side = Math.sign(off) || 1, bend = LINE ? Math.atan2(railX(LINE, item.y + 2) - railX(LINE, item.y - 2), 4) : 0;
    // It tips off the rails, away from them, slides and rocks itself to rest. One that the scene finds lying (the effects were switched) lies
    useFrame((_, dt) => {
        const had = since.get(item) ?? ((item.health ?? 0) > 1700 ? 0 : 9); if (had > 1.9 && ref.current.userData.still) return;
        const t = Math.min(2, had + Math.min(0.05, dt)); since.set(item, t); ref.current.userData.still = t > 1.9;
        const k = Math.min(1, t / 0.95), fall = k * k, slide = 1 - (1 - Math.min(1, t / 1.5)) ** 2, rock = t > 0.95 ? 0.16 * Math.exp(-(t - 0.95) * 4.5) * Math.sin((t - 0.95) * 15) : 0;
        ref.current.position.set(-off * (1 - slide), 4.6 * fall + Math.sin(Math.PI * k) * 3 + 2.3 * (1 - k), 0); ref.current.rotation.set(0.05 * fall, (bend - turn) * (1 - slide), -side * (1.32 * fall - Math.abs(rock)), 'YXZ'); ref.current.children[0].position.y = -9 * fall; ref.current.updateMatrix();
    });
    return (
        <group ref={ref} name="train-wreck" position={[0, 4.6, 0]} rotation={[0.05, 0, -side * 1.32]}>
            <mesh geometry={of === 'locomotive' ? g.engine : g.van} material={MAT_CHARRED} position={[0, -9, 0]} castShadow receiveShadow />
        </group>
    );
};

// Gold spilled from the wagons, waiting to be fetched
export const GoldHeap = () => <mesh geometry={geos().load} material={MAT_GOLD} position={[0, -4.6, 0]} rotation={[0, 0.5, 0]} scale={[0.95, 0.75, 0.42]} castShadow />;

// ── The line ────────────────────────────────────────────────────────────────

const NORTH = -1500, SOUTH = 1250;
const BALLAST: Record<MapType, { stone: string; sleeper: string }> = {
    [MapType.COUNTRYSIDE]: { stone: '#8d8474', sleeper: '#4b3523' },
    [MapType.URBAN]: { stone: '#53575e', sleeper: '#33291f' },
    [MapType.DESERT]: { stone: '#a5835a', sleeper: '#5a4128' },
    [MapType.ARCHIPELAGO]: { stone: '#a59a82', sleeper: '#54402b' },
    [MapType.WINTER]: { stone: '#8e99a6', sleeper: '#41372f' },
    [MapType.VOLCANO]: { stone: '#7a716c', sleeper: '#2f2722' },
    [MapType.MOON]: { stone: '#a3a4a9', sleeper: '#5a606b' },
};
/** What they are made of. Timber with iron plates, concrete in the city, steel troughs on the Moon; in Winter the ends are white */
const sleeperGeo = (map: MapType, color: string) => {
    const k = new Kit(), pale = new THREE.Color(color).multiplyScalar(1.25).getStyle(), iron = map === MapType.MOON ? '#3c4047' : '#3a3029';
    k.box(14.5, 1, 2.5, color, [0, 0, 0]).box(14.3, 0.25, 1.9, pale, [0, 0.55, 0]);
    for (const s of [-1, 1]) { k.box(2.5, 0.35, 1.9, iron, [s * 4.9, 0.72, 0]); for (const e of [-1, 1]) k.box(0.45, 0.5, 0.45, '#1d1a18', [s * 4.9 + e * 0.95, 1, 0.5 * e]); if (map === MapType.WINTER) k.box(1.9, 0.5, 2.7, '#f4f8fb', [s * 6.5, 0.62, 0]); }
    return k.done();
};
let GRAVEL: THREE.Texture | null = null;
/** Broken stone, 26 px across and 125 along, ragged at both edges. Grey, its colour comes from the strip it lies on */
const gravel = () => {
    if (GRAVEL) return GRAVEL; const W = 160, H = 768, c = document.createElement('canvas'), rnd = lcg(4711); c.width = W; c.height = H; const g = c.getContext('2d')!;
    for (let i = 0; i < 9000; i++) {
        const x = rnd() * W, y = rnd() * H, edge = Math.min(x, W - x) / W; if (rnd() > edge * 9 - 0.25) continue; // few of them roll that far
        const r = 2.2 + rnd() * 3.4, v = Math.round(105 + rnd() * 150), a = rnd() * 6.3;
        for (const dy of [-H, 0, H]) { if (y + dy < -8 || y + dy > H + 8) continue; for (const [o, f] of [[1.1, 'rgba(28,24,20,0.9)'], [0, `rgb(${v},${v - 4},${v - 10})`]] as const) { g.fillStyle = f; g.beginPath(); for (let k = 0; k < 6; k++) { const t = a + k * 1.047, q = r * (0.75 + 0.45 * luck(i * 7 + k)); g[k ? 'lineTo' : 'moveTo'](x + o + Math.cos(t) * q, y + dy + o + Math.sin(t) * q); } g.fill(); } }
    }
    const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return GRAVEL = t;
};
/** Where a derailment has thrown the rails about: where, and how much of it is still to be seen */
const BENT = { value: new THREE.Vector2(0, 0) };
const steelMaterial = () => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { s.uniforms.uBent = BENT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uBent;').replace('#include <begin_vertex>', `#include <begin_vertex>
        float off = transformed.z - uBent.x, much = uBent.y * exp(-off * off / 620.0); transformed.x += much * (7.5 * sin(off * 0.13 + 0.6) + 2.5 * sin(off * 0.31)); transformed.y += much * max(0.0, 5.0 * sin(off * 0.17 + 1.1));`); };
    m.customProgramCacheKey = () => 'rails'; return m;
};
const GEO_SLEEPER_FLAT = new THREE.PlaneGeometry(14.5, 2.8).rotateX(-Math.PI / 2).translate(0, 0.5, 0);
const lineOf = (rail: Rail): Channel => {
    const pts: { x: number; z: number }[] = [];
    for (let z = NORTH; z <= SOUTH; z += z > 80 && z < 480 ? 10 : 20) pts.push({ x: railX(rail, z), z });
    return { pts, width: 20, xAt: z => railX(rail, z) };
};
const poleGeo = () => new Kit()
    .post(0.55, 0.8, 30, '#5b4430', [0, 15, 0], 6)
    .box(9, 0.8, 0.8, '#5b4430', [0, 26.5, 0]).box(7, 0.8, 0.8, '#5b4430', [0, 23.5, 0])
    .post(0.45, 0.45, 1.2, '#cfe6ea', [-4, 27.4, 0], 6).post(0.45, 0.45, 1.2, '#cfe6ea', [4, 27.4, 0], 6)
    .done();
const bentGeo = () => new Kit()
    .box(1.7, 16, 1.7, '#4f3a26', [-6, -7, 0], [0, 0, -0.16]).box(1.7, 16, 1.7, '#4f3a26', [6, -7, 0], [0, 0, 0.16])
    .box(15, 1.6, 2, '#5d4530', [0, 0.1, 0]).box(15, 1, 1, '#5d4530', [0, -2.6, 0.4], [0, 0, 0.2])
    .done();

// Where the line runs into the volcano: a dressed stone mouth, black inside
const portalGeo = () => new Kit()
    .box(5, 30, 10, '#8b827c', [-13, 13, 0]).box(5, 30, 10, '#8b827c', [13, 13, 0]).box(34, 7, 11, '#9a918a', [0, 30, 0])
    .box(40, 3, 13, '#6f6763', [0, 34.5, 0]).box(22, 27, 1, '#0b0908', [0, 13, -4])
    .box(9, 14, 8, '#6f6763', [-20, 6, 1], [0, 0.25, 0.1]).box(9, 14, 8, '#6f6763', [20, 6, 1], [0, -0.25, -0.1])
    .done();

export const Railway = React.memo(({ terrain, mapType, fx }: { terrain: TerrainObject[], mapType: MapType, fx: 'high' | 'low' }) => {
    const rail = terrain.find(t => t.type === 'rail')?.rail;
    const channels = channelsOf(terrain);
    const look = BALLAST[mapType];
    const parts = useMemo(() => {
        if (!rail) return null;
        const line = lineOf(rail), sea = mapType === MapType.ARCHIPELAGO;
        const bed = ribbon(line, [
            { d: -13, y: 0.04, a: 0 }, { d: -10.5, y: 0.1, a: 1 }, { d: -7.8, y: 1, a: 1 }, { d: 7.8, y: 1, a: 1 }, { d: 10.5, y: 0.1, a: 1 }, { d: 13, y: 0.04, a: 0 },
        ], new THREE.Color(look.stone), sea ? -66 : undefined, sea ? 550 : undefined);
        // Rust on the sides, and a head the wheels keep bright. Close rows on the field, so that they can be bent
        const fine = { ...line, pts: line.pts.flatMap((p, i) => { const q = line.pts[i + 1]; if (!q || p.z < 60 || p.z > 500) return [p]; return [0, 1, 2].map(k => { const z = p.z + (q.z - p.z) * k / 3; return { x: railX(rail, z), z }; }); }) };
        const steel = mergeBufferGeometries([-4.9, 4.9].flatMap(d => [
            ribbon(fine, [{ d: d - 0.85, y: 1.35, a: 1 }, { d: d - 0.5, y: 1.6, a: 1 }, { d: d - 0.45, y: RAIL_TOP - 0.05, a: 1 }], new THREE.Color('#6e4a36')), ribbon(fine, [{ d: d + 0.45, y: RAIL_TOP - 0.05, a: 1 }, { d: d + 0.5, y: 1.6, a: 1 }, { d: d + 0.85, y: 1.35, a: 1 }], new THREE.Color('#6e4a36')),
            ribbon(fine, [{ d: d - 0.48, y: RAIL_TOP, a: 1 }, { d: d + 0.48, y: RAIL_TOP, a: 1 }], new THREE.Color('#9aa3ab')),
        ]))!;
        const d = new THREE.Object3D();
        const along = (step: number, ok: (z: number) => boolean, at: (z: number, x: number) => void) => {
            const out: THREE.Matrix4[] = [];
            for (let z = NORTH; z < SOUTH; ) {
                const x = railX(rail, z), m = (railX(rail, z + 2) - railX(rail, z - 2)) / 4;
                if (ok(z)) { d.position.set(x, 0, z); d.rotation.set(0, Math.atan2(m, 1), 0); at(z, x); d.updateMatrix(); out.push(d.matrix.clone()); d.scale.setScalar(1); }
                z += step / Math.sqrt(1 + m * m);
            }
            return out;
        };
        const wet = (z: number) => sea && countryHeight(mapType, railX(rail, z), z, channels, rail) < -1.5;
        // The volcano stands on the line: from where the slope is taller than a train it runs in a tunnel
        let mouth = -20;
        if (mapType === MapType.VOLCANO) while (mouth > -330 && countryHeight(mapType, railX(rail, mouth), mouth, channels, rail) < TUNNEL - 2) mouth -= 2;
        const jitter = (z: number) => Math.sin(z * 12.9898) * 0.5;
        // Poles on the side away from the river, or from the middle of the field
        const side = Math.sign(railX(rail, 275) - (channels.length === 1 ? channels[0].xAt(275) : 400)) || 1;
        return {
            bed, steel,
            sleepers: along(7.4, z => z > (mapType === MapType.VOLCANO ? mouth : -760) && z < 700, z => { d.position.y = 1.05 + jitter(z * 3) * 0.12; d.position.x += jitter(z * 7) * 0.7; d.rotation.y += jitter(z) * 0.07; }),
            // Loose stone on the shoulders
            stones: [-1, 1].flatMap(s => along(5.5, z => z > 78 && z < 480, (z, x) => { const k = jitter(z + s * 31) + 0.5, r = 0.7 + 1.1 * k; d.position.set(x + s * (9.6 + 4.6 * (jitter(z * 5 + s) + 0.5)), 0.35, z + jitter(z * 2) * 4); d.rotation.set(k * 6, k * 9, k * 3); d.scale.setScalar(r); })).map(m => m),
            poles: along(118, z => !wet(z) && (z < 70 || z > 470) && (mapType !== MapType.VOLCANO || z > mouth + 14), (z, x) => { d.position.x = x + side * 21; d.rotation.z = jitter(z) * 0.08; }),
            bents: along(26, wet, () => {}), sleeper: sleeperGeo(mapType, look.sleeper),
            pole: poleGeo(), bent: bentGeo(),
            portal: mapType === MapType.VOLCANO ? { geo: portalGeo(), at: [railX(rail, mouth), 0, mouth + 6] as [number, number, number], turn: Math.atan2(railX(rail, mouth + 2) - railX(rail, mouth - 2), 4) } : null,
        };
    }, [rail, channels, mapType, look]);
    LINE = rail ?? null;
    const wires = useMemo(() => parts ? wiresOf(parts.poles) : null, [parts]), rails = useMemo(steelMaterial, []);
    useEffect(() => () => { wires?.dispose(); }, [wires]); useEffect(() => () => rails.dispose(), [rails]);
    useEffect(() => () => { if (parts) [parts.bed, parts.steel, parts.pole, parts.bent, parts.sleeper, ...(parts.portal ? [parts.portal.geo] : [])].forEach(p => p.dispose()); }, [parts]);
    if (!parts) return null;
    return (
        <group name="railway">
            <mesh name="ballast" geometry={parts.bed} receiveShadow renderOrder={-0.45}>{/* over the rings painted round a house (baked, -0.5) and the roads */}
                <meshStandardMaterial vertexColors map={gravel()} transparent depthWrite={false} roughness={1} />
            </mesh>
            <Many name="sleepers" at={parts.sleepers} geo={fx === 'low' ? GEO_SLEEPER_FLAT : parts.sleeper} color={fx === 'low' ? look.sleeper : undefined} vary />
            {fx !== 'low' && <Many name="gravel" at={parts.stones} geo={GEO.stone} color={look.stone} vary />}
            <mesh name="rails" geometry={parts.steel} material={rails} receiveShadow />
            {wires && <lineSegments name="wires" geometry={wires} frustumCulled={false} raycast={() => {}}><lineBasicMaterial color="#25211d" transparent opacity={0.75} /></lineSegments>}
            <Many at={parts.poles} geo={parts.pole} shadow />
            <Many at={parts.bents} geo={parts.bent} />
            {parts.portal && <mesh name="tunnel" geometry={parts.portal.geo} position={parts.portal.at} rotation={[0, parts.portal.turn, 0]} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={1} /></mesh>}
        </group>
    );
}, (a, b) => a.mapType === b.mapType && a.fx === b.fx && a.terrain.find(t => t.type === 'rail')?.rail === b.terrain.find(t => t.type === 'rail')?.rail);

/** Two wires from pole to pole, with the slack they need. None over the field, where nobody put poles */
const wiresOf = (poles: THREE.Matrix4[]) => {
    const pos: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), at = (m: THREE.Matrix4, s: number, out: THREE.Vector3) => out.set(s * 4, 27.9, 0).applyMatrix4(m);
    for (let i = 1; i < poles.length; i++) for (const s of [-1, 1]) {
        at(poles[i - 1], s, a); at(poles[i], s, b); if (a.distanceTo(b) > 150) continue;
        for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) pos.push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 20 * t * (1 - t), a.z + (b.z - a.z) * t);
    }
    return pos.length ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)) : null;
};
const SHADE = new THREE.Color();
const Many = ({ at, geo, color, shadow, vary, name }: { at: THREE.Matrix4[], geo: THREE.BufferGeometry, color?: string, shadow?: boolean, vary?: boolean, name?: string }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    useLayoutEffect(() => {
        if (!ref.current) return;
        at.forEach((m, i) => { ref.current.setMatrixAt(i, m); if (vary) ref.current.setColorAt(i, SHADE.setScalar(0.72 + 0.5 * luck(i * 3 + 1))); });
        ref.current.instanceMatrix.needsUpdate = true; if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    }, [at, geo]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!at.length) return null;
    return (
        <instancedMesh key={at.length} name={name} ref={ref} args={[geo, undefined as any, at.length]} frustumCulled={false} customDepthMaterial={vary ? DEPTH.tinted : DEPTH.instanced} castShadow={shadow} receiveShadow>
            <meshStandardMaterial vertexColors={!color} color={color ?? '#ffffff'} roughness={1} />
        </instancedMesh>
    );
};

// ── Off the rails ───────────────────────────────────────────────────────────
// The engine and the last car lie there as the rules' wrecks (TrainWreck). The cars between them
// are in nobody's way afterwards, so they must not look as if they were: they burst into boards,
// wheels and barrels, which lie flat and are gone after a while. Where the engine stood the rails
// are bent, and sleepers are missing until somebody has laid them again.

const CARRIED = [1, 2, 3, 4], REST = 42, MEND = 34; // seconds: how long it lies there, and when the line is mended
const debris = (): Block[] => {
    const out: Block[] = [], put = (car: number, shape: Block['shape'], size: V3, at: V3, color: string, rot: V3 = [0, 0, 0]) => out.push({ shape, size, at, rot, color, tag: String(car) });
    for (const car of CARRIED) {
        for (const z of [-0.31, 0.31]) { put(car, 'log', [1.1, 10, 1.1], [0, 2.8, CARS[car].len * z], IRON, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) put(car, 'log', [5.4, 1, 5.4], [s * 4.9, 2.8, CARS[car].len * z], '#3b2b27', [0, 0, Math.PI / 2]); }
        if (car === 1) { for (const s of [-1, 1]) put(car, 'box', [0.7, 7, 18], [s * 5.6, 9.8, 0], BLACK); put(car, 'box', [11, 7, 0.7], [0, 9.8, 9], BLACK); for (let i = 0; i < 7; i++) put(car, 'log', [2.4, 12, 2.4], [(i % 3 - 1) * 3, 11 + (i % 2) * 2, (i - 3) * 0.5], i % 2 ? WOOD : '#744a26', [Math.PI / 2, 0, 0]); continue; }
        for (let i = 0; i < 6; i++) put(car, 'box', [1.9, 1, 29], [(i - 2.5) * 2, 6.9, 0], i % 2 ? WOOD : '#7a4c26');
        for (const s of [-1, 1]) for (const z of [-8, 8]) put(car, 'box', [0.8, 3.4, 15], [s * 5.7, 9, z], i2(s, z)); for (const s of [-1, 1]) put(car, 'box', [11.4, 3.4, 0.8], [0, 9, s * 15.6], '#7a4c26');
    }
    return out;
};
const i2 = (s: number, z: number) => s * z > 0 ? '#7a4c26' : '#8a5a30';
const TURN = new THREE.Quaternion(), UPRIGHT = new THREE.Vector3(0, 1, 0), HID = new THREE.Matrix4().makeScale(0, 0, 0), MT = new THREE.Matrix4(), VT = new THREE.Vector3();
export const Derailment = React.memo(({ trainRef, mapType, rail, ground }: { trainRef: React.MutableRefObject<GoldTrain | null>; mapType: MapType; rail?: Rail; ground: (x: number, z: number) => number }) => {
    const plan = useMemo(debris, []), mem = useRef<{ last: GoldTrain | null; t: number; fresh: boolean; gone: { i: number; m: THREE.Matrix4 }[]; root: THREE.Object3D | null }>({ last: null, t: 99, fresh: true, gone: [], root: null });
    const self = useRef<THREE.Group>(null!);
    const sleepers = () => { let o: THREE.Object3D | null = self.current; while (o?.parent) o = o.parent; return o?.getObjectByName('sleepers') as THREE.InstancedMesh | undefined; };
    const mend = (m: typeof mem.current, some = 1e9) => { const mesh = sleepers(); for (; m.gone.length && some-- > 0;) { const g = m.gone.pop()!; if (mesh && g.i < mesh.count) { mesh.setMatrixAt(g.i, g.m); mesh.instanceMatrix.needsUpdate = true; } } };
    const think = (bits: Bits, dt: number) => {
        const m = mem.current, t = trainRef.current; m.t += dt;
        if (m.fresh) { m.fresh = false; for (const o of bits) lost(o); BENT.value.y = 0; }
        // It is gone, and not because it got through
        const was = m.last; m.last = t; const tail = was?.cars[was.cars.length - 1].y ?? 0;
        if (was && !t && (was.dir === 1 ? tail < 960 : tail > -600)) {
            m.t = 0; const nose = was.cars[0]; if (nose.y > 90 && nose.y < 470) BENT.value.set(nose.y, 0.01);
            for (const o of bits) {
                const k = +o.p.tag!, car = was.cars[k], a = was.cars[k - 1], b = was.cars[k + 1]; TURN.setFromAxisAngle(UPRIGHT, Math.atan2(a.x - b.x, a.y - b.y));
                o.pos.set(...o.p.at).applyQuaternion(TURN); o.pos.x += car.x; o.pos.z += car.y; o.q.copy(o.home).premultiply(TURN); o.size = 1; o.dark = 0.25 + 0.5 * luck(o.i + k);
                // The ones behind run into the ones in front: each goes to its side, and on
                const s = k % 2 ? 1 : -1; hurl(o, s * (0.5 + luck(o.i)) + (o.p.at[0] * 0.05), was.dir * (0.3 + 0.9 * luck(o.i + 3)), 1.15, 0.09 * k);
            }
            mend(m); const mesh = sleepers();
            if (mesh && BENT.value.y > 0) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, MT); VT.setFromMatrixPosition(MT); const off = Math.abs(VT.z - nose.y); if (off < 36 && luck(i) > off / 46) { m.gone.push({ i, m: MT.clone() }); if (luck(i + 5) < 0.45) { mesh.setMatrixAt(i, HID); continue; } MT.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((luck(i + 1) - 0.5) * 0.5, (luck(i + 2) - 0.5) * 2, (luck(i + 3) - 0.5) * 0.5))); MT.setPosition(VT.x + (luck(i + 4) - 0.5) * 22, VT.y + 0.9, VT.z); mesh.setMatrixAt(i, MT); } } if (mesh) mesh.instanceMatrix.needsUpdate = true;
        }
        const over = t && (m.gone.length || BENT.value.y > 0) ? 1e9 : 0; // the next one is on its way
        if (BENT.value.y > 0) { const mended = m.t > MEND || over; BENT.value.y = mended ? Math.max(0, BENT.value.y - dt * (over ? 9 : 0.45)) : Math.min(1, BENT.value.y + dt * 5); }
        if (m.gone.length && (m.t > MEND || over)) { if (over) mend(m); else if (Math.floor(m.t * 5) !== Math.floor((m.t - dt) * 5)) mend(m, 1); }
        if (m.t > REST) for (const o of bits) if (o.mode === LIES) { o.pos.y -= dt * 0.9; if (m.t > REST + 4 + 3 * luck(o.i)) lost(o); }
    };
    return <group ref={self}><Works name="derailment" plan={plan} x={0} z={0} floor={ground} think={think} rail={rail} g={mapType === MapType.MOON ? 20 : 78} tell={{ bent: BENT.value, mem: mem.current }} /></group>;
});
