import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, TerrainObject } from '../types';
import { CARS, GOLD_CARS, SACKS_PER_WAGON, GoldTrain, Rail, railX } from '../goldTrain';
import { Channel, channelsOf, ribbon } from './River';
import { countryHeight, TUNNEL } from './Landscape';
import { DEPTH, Kit, type V3 } from './kit';
import { mergeBufferGeometries } from 'three-stdlib';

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
    const tmp = useMemo(() => ({ m: new THREE.Matrix4(), l: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0) }), []);
    useFrame(() => {
        const t = trainRef.current;
        // Drawn once out of sight at the start, so its shaders are ready and the
        // first train does not cost a hitch
        root.current.visible = !!t || warm.current++ < 4;
        if (!t) return;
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
                    {c.kind === 'engine' && <mesh geometry={GEO_LAMP} material={MAT_LAMP} position={[0, 19.4, 22.6]} frustumCulled={false} />}
                    {c.kind === 'engine' && [0, 1].map(k => <mesh key={k} ref={el => { rods.current[k] = el; }} geometry={GEO_ROD} material={MAT_ROD} frustumCulled={false} />)}
                </group>
            ))}
            <instancedMesh ref={axles} args={[g.axle, MAT_TRAIN, AXLES.length]} frustumCulled={false} customDepthMaterial={DEPTH.instanced} castShadow />
        </group>
    );
});

// What a derailment leaves: the car on its side, burnt out
export const TrainWreck = ({ of }: { of: 'locomotive' | 'wagon' }) => {
    const g = geos();
    return (
        <group position={[0, 4.6, 0]} rotation={[0.05, 0, 1.32]}>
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
const GEO_SLEEPER = new THREE.BoxGeometry(14.5, 1, 2.8);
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
        const steel = mergeBufferGeometries([-4.9, 4.9].map(d => ribbon(line, [{ d: d - 0.55, y: 1.4, a: 1 }, { d: d - 0.45, y: RAIL_TOP, a: 1 }, { d: d + 0.45, y: RAIL_TOP, a: 1 }, { d: d + 0.55, y: 1.4, a: 1 }], new THREE.Color('#aab3bd'))))!;
        const d = new THREE.Object3D();
        const along = (step: number, ok: (z: number) => boolean, at: (z: number, x: number) => void) => {
            const out: THREE.Matrix4[] = [];
            for (let z = NORTH; z < SOUTH; ) {
                const x = railX(rail, z), m = (railX(rail, z + 2) - railX(rail, z - 2)) / 4;
                if (ok(z)) { d.position.set(x, 0, z); d.rotation.set(0, Math.atan2(m, 1), 0); at(z, x); d.updateMatrix(); out.push(d.matrix.clone()); }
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
            sleepers: along(7.4, z => z > (mapType === MapType.VOLCANO ? mouth : -760) && z < 700, z => { d.position.y = 1.25; d.rotation.y += jitter(z) * 0.05; }),
            poles: along(118, z => !wet(z) && (z < 70 || z > 470) && (mapType !== MapType.VOLCANO || z > mouth + 14), (z, x) => { d.position.x = x + side * 21; d.rotation.z = jitter(z) * 0.08; }),
            bents: along(26, wet, () => {}),
            pole: poleGeo(), bent: bentGeo(),
            portal: mapType === MapType.VOLCANO ? { geo: portalGeo(), at: [railX(rail, mouth), 0, mouth + 6] as [number, number, number], turn: Math.atan2(railX(rail, mouth + 2) - railX(rail, mouth - 2), 4) } : null,
        };
    }, [rail, channels, mapType, look]);
    useEffect(() => () => { if (parts) [parts.bed, parts.steel, parts.pole, parts.bent, ...(parts.portal ? [parts.portal.geo] : [])].forEach(p => p.dispose()); }, [parts]);
    if (!parts) return null;
    return (
        <group name="railway">
            <mesh geometry={parts.bed} receiveShadow renderOrder={-1}>
                <meshStandardMaterial vertexColors transparent depthWrite={false} roughness={1} />
            </mesh>
            <Many at={parts.sleepers} geo={fx === 'low' ? GEO_SLEEPER_FLAT : GEO_SLEEPER} color={look.sleeper} />
            <mesh geometry={parts.steel} receiveShadow>
                <meshStandardMaterial vertexColors roughness={0.35} side={THREE.DoubleSide} />
            </mesh>
            <Many at={parts.poles} geo={parts.pole} shadow />
            <Many at={parts.bents} geo={parts.bent} />
            {parts.portal && <mesh name="tunnel" geometry={parts.portal.geo} position={parts.portal.at} rotation={[0, parts.portal.turn, 0]} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={1} /></mesh>}
        </group>
    );
}, (a, b) => a.mapType === b.mapType && a.fx === b.fx && a.terrain.find(t => t.type === 'rail')?.rail === b.terrain.find(t => t.type === 'rail')?.rail);

const Many = ({ at, geo, color, shadow }: { at: THREE.Matrix4[], geo: THREE.BufferGeometry, color?: string, shadow?: boolean }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    useEffect(() => {
        if (!ref.current) return;
        at.forEach((m, i) => ref.current.setMatrixAt(i, m));
        ref.current.instanceMatrix.needsUpdate = true;
    }, [at]);
    if (!at.length) return null;
    return (
        <instancedMesh key={at.length} ref={ref} args={[geo, undefined as any, at.length]} frustumCulled={false} customDepthMaterial={DEPTH.instanced} castShadow={shadow} receiveShadow>
            <meshStandardMaterial vertexColors={!color} color={color ?? '#ffffff'} roughness={1} />
        </instancedMesh>
    );
};
