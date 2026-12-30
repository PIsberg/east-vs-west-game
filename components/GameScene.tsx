
import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, SoftShadows, useTexture, ContactShadows, useGLTF, useAnimations } from '@react-three/drei';
import { SkeletonUtils, mergeBufferGeometries } from 'three-stdlib';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { ChromaticAberrationEffect, Effect, HueSaturationEffect, VignetteEffect } from 'postprocessing';
import * as THREE from 'three';
import { Team, Unit, UnitType, UnitState, Projectile, Particle, TerrainObject, Vector2D, MapType, CapturePoint, LaserStrike, SupplyCrate, SmokeZone } from '../types';
import { SIM_MS_PER_TICK, C4_FUSE_TICKS, CANVAS_WIDTH, CANVAS_HEIGHT, HORIZON_Y, UNIT_CONFIG, BUNKER_BUILD_MS, BUNKER_GARRISON_MAX, facingOf, FALLEN_LIFE, getFireFx, getMoveClass, getRoundFx, DEFAULT_ROUND_FX, GRENADE_FX, flashTicks, HILL_RANGE_BONUS, FOW_W, FOW_H, FOW_CELL, HQ_OUT, HQ_Y, isMechanical } from '../constants';
import { burnAt, closeJet, FireLayer, Flame, openJet, type Jet } from './FireFx';
import { leanRig } from './rig';
import { GRIP, trooper, UNIFORM, type Ground, type Role } from './soldier';
import { tintedMaterial, withTeamPaint, coatKey, type TintRule } from './paint';
import { bumpTexture, lcg } from './groundTexture';
import { GEO_BOULDER, GEO_PINE_1, GEO_PINE_2, GEO_PINE_3, GEO_TRUNK, LEAF_CANOPY, LEAF_PINE_1, LEAF_PINE_2, LEAF_PINE_3, LEAF_POPLAR } from './flora';
import { Country, HillMesh, cityBlock, facadeTexture, landMaterial, setPlainLand, worldUV } from './Landscape';
import { Baked, SceneryLayer, settle } from './Scenery';
import { DEPTH } from './kit';
import { GoldHeap, Railway, Train, TrainWreck } from './Railway';
import { Headquarters } from './Headquarters';
import { Wildlife } from './Wildlife';
import { Atmosphere, Clouds, getDayFactor, Precipitation, SkyDome, type WeatherKind } from './Weather';
import { railX, type GoldTrain } from '../goldTrain';
import type { Force } from '../forces';
import { Forces } from './Forces';
import { BossThroes, BossWreck, IronMole, Leviathan, StormWalker, Zeppelin } from './Bosses';
import { DepotSite } from './Depots';
import { stateOf, type Depot } from '../depots';
import { BannerFlag, BannerStand } from './Banners';
import { stateOfBanner, type Banner } from '../ctf';
import { ZEPPELIN_ALT, buried, isBoss, type Throes } from '../bosses';
import { volcanoX } from './Lava';
import { Habitat, MeteorFall, MoonCrater, MoonSky, TrussBridge, helmetGeo } from './Moon';
import { FALL_TICKS, airless, leapHeight } from '../lunar';
import { channelsOf, RiverRenderer } from './River';
import { Landmarks } from './Landmarks';
import type { Landmark } from '../landmarks';
import { Relief, reliefOf } from '../utils/relief';
import { COLOSSUS } from '../warCards';
import type { Chase } from '../wheel';


interface GameSceneProps {
    units: Unit[];
    projectiles: Projectile[];
    particles: Particle[];
    terrain: TerrainObject[];
    flyovers: any[]; // Using any for now to match the internal logic refs
    missiles: any[];
    lasers?: LaserStrike[];
    crates?: SupplyCrate[];
    trainRef?: React.MutableRefObject<GoldTrain | null>; // read every frame by <Train>
    forceRef?: React.MutableRefObject<Force | null>; // and this by <Forces>, against the sim's tick
    lmRef?: React.MutableRefObject<Landmark | null>; // and the landmark, by <Landmarks>
    onLandmark?: (x: number, y: number) => void;
    tickRef?: React.MutableRefObject<number>;
    throes?: Throes[]; // bosses on their way down (bosses.ts)
    smokes?: SmokeZone[];
    selectedIds?: string[];
    hq?: { west: number, east: number }; // how far each headquarters is gone, 0..4 (Headquarters.tsx)
    finale?: Team | null; // the battle is over: watch this side's headquarters go up
    chase?: React.MutableRefObject<Chase | null>; // somebody is driving a unit: the camera rides along (wheel.ts)
    // Imperative camera controls for the on-screen zoom/scroll buttons
    onCameraApi?: (api: { zoom: (factor: number) => void; pan: (dx: number) => void; reset: () => void; state: () => { dist: number, tx: number, tz: number, az: number, pol: number } | null; onScreen: (x: number, y: number) => { x: number, y: number } | null; unitNear: (px: number, py: number, slack: number) => Unit | null; panTo: (x: number) => void }) => void;
    onCanvasClick: (x: number, y: number) => void;
    // Drag-to-select: the human team's units can be boxed with a left-drag
    selectTeam?: Team | null;
    onBoxSelect?: (team: Team, ids: string[]) => void;
    onMarquee?: (m: Marquee) => void;
    onDragStart?: () => void;
    targetingInfo: { team: Team, type: UnitType } | null;
    weather: WeatherKind;
    fx?: 'high' | 'low'; // low: no shadows/bloom/clouds, dpr 1 — for weak GPUs
    cb?: boolean; // colorblind-assist: East identity color becomes amber
    mapType: MapType;
    shake?: React.MutableRefObject<number>;
    shock?: React.MutableRefObject<number>; // shell-shock post weight (0..1), decays here
    fogGrid?: Uint8Array; // viewer's fog-of-war layer (FOW_W×FOW_H); undefined = fog off
    capture?: CapturePoint;
    flanks?: CapturePoint[];
    mines?: CapturePoint[]; // goldmines — extra-income capture sites
    flagGrid?: CapturePoint[]; // the nine flags of a battle for the flags
    banners?: Banner[]; // Capture the Flag: the two flags, as far as the viewer can see them (ctf.ts)
    depots?: Depot[]; // the flags as supply depots (depots.ts); empty while they are off
    onUnitClick?: (unit: Unit) => void;
    focusIds?: string[];
    // Sim clock of the frame being rendered (ms). Unit time-stamps (spawnTime,
    // lastHitTime, buildUntil, suppressedUntil) are SIM time — comparing them
    // against Date.now() breaks under pause/speed and reads garbage online.
    simNow?: number;
}

// Mid-map capture point: flag + capture-progress ring
// A goldmine dig site: rock mound with glinting ore, a timber portal, and the
// same capture ring/progress conventions as the flags. Emissive nuggets ride
// bloom instead of a light (see GroundGlow: no light may come and go).
const MineWorks = React.memo(({ x, y, r, ownerColor, held }: { x: number, y: number, r: number, ownerColor: string, held: boolean }) => (
    <Baked>
        <group position={[x, lift(x, y), y]}>
            <Drape cx={x} cz={y} r0={r - 3} r1={r} y={0.3} segs={32}>
                <meshBasicMaterial color={ownerColor} transparent opacity={held ? 0.5 : 0.35} toneMapped={false} depthWrite={false} />
            </Drape>
            {/* Rock mound */}
            {([[0, 0], [7, -5], [-6, 4], [3, 6], [-5, -6]] as const).map(([lx, lz], i) => (
                <mesh key={i} position={[lx, 2 + (i % 3), lz]} rotation={[i, i * 2, 0]} castShadow>
                    <dodecahedronGeometry args={[5 - (i % 3), 0]} />
                    <meshStandardMaterial color="#57534e" roughness={1} />
                </mesh>
            ))}
            {/* Ore glints */}
            {([[2, 6, -2], [-3, 4.5, 3], [5, 3.5, 4], [-1, 7, 0]] as const).map(([lx, ly, lz], i) => (
                <mesh key={`o${i}`} position={[lx, ly, lz]} rotation={[i * 2, i, 0]}>
                    <octahedronGeometry args={[1.4, 0]} />
                    <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.5} toneMapped={false} />
                </mesh>
            ))}
            {/* Timber portal into the dig */}
            <group position={[11, 0, 0]}>
                <mesh position={[0, 4, -4]} castShadow><boxGeometry args={[2, 8, 2]} /><meshStandardMaterial color="#7c5f46" roughness={1} /></mesh>
                <mesh position={[0, 4, 4]} castShadow><boxGeometry args={[2, 8, 2]} /><meshStandardMaterial color="#7c5f46" roughness={1} /></mesh>
                <mesh position={[0, 8.5, 0]} castShadow><boxGeometry args={[2, 2, 12]} /><meshStandardMaterial color="#6b5238" roughness={1} /></mesh>
                <mesh position={[-0.6, 3.5, 0]}><boxGeometry args={[1, 7, 8]} /><meshBasicMaterial color="#0c0a09" /></mesh>
            </group>
            {/* Holder's pennant */}
            {held && (
                <group position={[-10, 0, -8]}>
                    <mesh position={[0, 7, 0]} castShadow><cylinderGeometry args={[0.4, 0.4, 14]} /><meshStandardMaterial color="#57534e" /></mesh>
                    <mesh position={[3.2, 11.5, 0]}><boxGeometry args={[6, 4, 0.4]} /><meshStandardMaterial color={ownerColor} emissive={ownerColor} emissiveIntensity={0.3} side={THREE.DoubleSide} /></mesh>
                </group>
            )}
        </group>
    </Baked>
));

const GoldmineSite = ({ cap }: { cap: CapturePoint }) => {
    const ownerColor = cap.owner === Team.WEST ? '#60a5fa' : cap.owner === Team.EAST ? eastColor('#f87171') : '#fbbf24';
    const leading = cap.progress > 0 ? '#3b82f6' : cap.progress < 0 ? eastColor('#ef4444') : '#a8a29e';
    const pct = Math.min(1, Math.abs(cap.progress) / 300);
    return <>
        <MineWorks x={cap.x} y={cap.y} r={cap.radius} ownerColor={ownerColor} held={!!cap.owner} />
        {pct > 0.02 && (
            <group position={[cap.x, lift(cap.x, cap.y), cap.y]}>
                <Drape cx={cap.x} cz={cap.y} r0={cap.radius * 0.35} r1={cap.radius * 0.35 + 4} y={0.4} segs={32} sweep={Math.PI * 2 * pct}>
                    <meshBasicMaterial color={leading} transparent opacity={0.8} depthWrite={false} />
                </Drape>
            </group>
        )}
    </>;
};

const CapturePoint3D = ({ cap, small }: { cap: CapturePoint, small?: boolean }) => {
    const ownerColor = cap.owner === Team.WEST ? '#1d4ed8' : cap.owner === Team.EAST ? eastColor('#b91c1c') : '#a8a29e';
    const leading = cap.progress > 0 ? '#3b82f6' : cap.progress < 0 ? eastColor('#ef4444') : '#a8a29e';
    const pct = Math.min(1, Math.abs(cap.progress) / 300);
    return <>
        <FlagSite x={cap.x} y={cap.y} r={cap.radius} ownerColor={ownerColor} held={!!cap.owner} small={!!small} />
        {pct > 0.02 && (
            <group position={[cap.x, lift(cap.x, cap.y), cap.y]}>
                <Drape cx={cap.x} cz={cap.y} r0={cap.radius * 0.34} r1={cap.radius * 0.34 + 5} y={0.5} segs={40} start={Math.PI / 2} sweep={Math.PI * 2 * pct}>
                    <meshBasicMaterial color={leading} transparent opacity={0.95} depthWrite={false} toneMapped={false} />
                </Drape>
            </group>
        )}
    </>;
};

// Capture the Flag: the ring round a stand, and the one under a flag that is not on it
const FlagHome = React.memo(({ x, y, color }: { x: number, y: number, color: string }) => <>
    <Drape cx={x} cz={y} r0={18} r1={21} y={0.4} segs={40}>
        <meshBasicMaterial color={color} transparent opacity={0.7} depthWrite={false} toneMapped={false} />
    </Drape>
    <BannerStand x={x} y={y} ground={groundAt(x, y)} />
</>);
const MARK = new THREE.RingGeometry(8, 10.5, 28).rotateX(-Math.PI / 2);
const FlagMark = ({ x, y, color }: { x: number, y: number, color: string }) => (
    <mesh geometry={MARK} position={[x, groundAt(x, y) + 1.2, y]} raycast={() => null}>
        <meshBasicMaterial color={color} transparent opacity={0.9} depthWrite={false} depthTest={false} toneMapped={false} />
    </mesh>
);

const FlagSite = React.memo(({ x, y, r, ownerColor, held, small }: { x: number, y: number, r: number, ownerColor: string, held: boolean, small: boolean }) => {
    const poleH = small ? 40 : 58;
    const bannerW = small ? 9 : 13, bannerH = small ? 6 : 8.5;
    // Sandbag ring around the foot: the objective reads as a dug-in position
    const bags = small ? 6 : 8;
    return (
        <Baked><group position={[x, lift(x, y), y]}>
            {/* Held ground: a faint owner-tinted wash inside the zone */}
            <Drape cx={x} cz={y} r0={0} r1={r - 2} y={0.2} segs={40}>
                <meshBasicMaterial color={ownerColor} transparent opacity={held ? 0.13 : 0.05} depthWrite={false} />
            </Drape>
            {/* Zone marker */}
            <Drape cx={x} cz={y} r0={r - 3.5} r1={r} y={0.3} segs={48}>
                <meshBasicMaterial color={ownerColor} transparent opacity={0.55} depthWrite={false} toneMapped={false} />
            </Drape>
            {/* Capture dial: an unlit track with the leader's arc filling it */}
            <Drape cx={x} cz={y} r0={r * 0.34} r1={r * 0.34 + 5} y={0.4} segs={40}>
                <meshBasicMaterial color="#0c0a09" transparent opacity={0.35} depthWrite={false} />
            </Drape>
            {/* Earth berm + sandbags at the foot of the pole */}
            <mesh position={[0, 1, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[small ? 6 : 8, small ? 7.5 : 10, 2.4, 12]} />
                <meshStandardMaterial color="#6b5a41" roughness={1} />
            </mesh>
            {Array.from({ length: bags }, (_, i) => {
                const a = (i / bags) * Math.PI * 2;
                const rr = small ? 6.5 : 8.5;
                return (
                    <mesh key={i} position={[Math.cos(a) * rr, 2.6, Math.sin(a) * rr]} rotation={[0, -a, 0]} scale={[3.4, 1.5, 2.4]} castShadow>
                        <sphereGeometry args={[1, 8, 6]} />
                        <meshStandardMaterial color={i % 2 ? '#7c6142' : '#8a6f4d'} roughness={1} />
                    </mesh>
                );
            })}
            {/* Flag pole with a finial */}
            <mesh position={[0, poleH / 2 + 2, 0]} castShadow>
                <cylinderGeometry args={[0.7, 0.9, poleH, 8]} />
                <meshStandardMaterial color="#9ca3af" roughness={0.5} metalness={0.35} />
            </mesh>
            <mesh position={[0, poleH + 3, 0]} castShadow>
                <sphereGeometry args={[1.6, 10, 8]} />
                <meshStandardMaterial color="#d6b45a" roughness={0.35} metalness={0.6} />
            </mesh>
            {/* Banner: two panels at a slight angle so the cloth reads as
                hanging rather than as a signboard, with a darker shadowed half */}
            <group position={[0, poleH - bannerH / 2, 0]}>
                <mesh position={[bannerW * 0.26, 0, bannerW * 0.05]} rotation={[0, 0.13, 0]} castShadow>
                    <boxGeometry args={[bannerW * 0.55, bannerH, 0.4]} />
                    <meshStandardMaterial color={ownerColor} roughness={0.85} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[bannerW * 0.78, -0.4, -bannerW * 0.06]} rotation={[0, -0.16, 0.04]} castShadow>
                    <boxGeometry args={[bannerW * 0.5, bannerH * 0.92, 0.4]} />
                    <meshStandardMaterial color={ownerColor} roughness={0.85} side={THREE.DoubleSide} />
                </mesh>
            </group>
        </group></Baked>
    );
});

// Jitters the whole world with an absolute, decaying offset. Absolute offsets
// (not camera deltas) stay compatible with OrbitControls — nothing accumulates.
const ShakeRig = ({ shake, children }: { shake?: React.MutableRefObject<number>, children: React.ReactNode }) => {
    const ref = useRef<THREE.Group>(null!);
    useFrame(({ invalidate }) => {
        if (!ref.current) return;
        const mag = shake?.current || 0;
        if (mag > 0.05) {
            ref.current.position.set(
                (Math.random() - 0.5) * mag,
                (Math.random() - 0.5) * mag * 0.4,
                (Math.random() - 0.5) * mag
            );
            ref.current.updateMatrix();
            if (shake) shake.current = mag * 0.88;
            invalidate(); // a pause in the middle of it must not leave the world askew
        } else if (ref.current.position.lengthSq() > 0) {
            ref.current.position.set(0, 0, 0);
            ref.current.updateMatrix();
        }
    });
    // By hand: a parent that recomputes its matrix every frame makes everything under it do the same
    return <group ref={ref} matrixAutoUpdate={false}>{children}</group>;
};

// Shell-shock post effects: constructed directly from `postprocessing` and
// mounted as <primitive>s — the @react-three/postprocessing prop wrappers
// JSON.stringify their props for memoization, which chokes on anything
// carrying r3f's circular __r3f state (and per-frame prop changes would
// recreate the effects anyway). The driver mutates uniforms in useFrame from
// a decaying 0..1 ref set by the engine when heavy ordnance bursts in view;
// the effects stay MOUNTED at weight 0 — swapping composer passes mid-battle
// causes hitches.
interface ShockFx { chroma: ChromaticAberrationEffect; grade: GradeEffect; hue: HueSaturationEffect; vig: VignetteEffect }
// <EffectComposer> forces the renderer to NoToneMapping while it is mounted, and
// nothing put a tone curve back: the high-FX path clipped every highlight at 1.0
// and left the midtones where raw linear lighting put them, which is why the
// battlefield read as murky next to the low-FX path (which kept ACES all along).
// Filmic shoulder for fire and flashes, lifted mids, and a slight split tone
// (cool shadows, warm highlights) so the field has depth.
class GradeEffect extends Effect {
    constructor(exposure: number) {
        super('GradeEffect', /* glsl */`
            uniform float exposure;
            void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
                vec3 x = max(inputColor.rgb, 0.0) * exposure;
                x = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
                float l = dot(x, vec3(0.2126, 0.7152, 0.0722));
                x *= mix(vec3(0.93, 1.0, 1.10), vec3(1.05, 1.0, 0.94), smoothstep(0.03, 0.55, l));
                outputColor = vec4(x, inputColor.a);
            }`, { uniforms: new Map([['exposure', new THREE.Uniform(exposure)]]) });
    }
}
const GRADE_EXPOSURE = 1.08;
// Resting grade: a light vignette and a touch of saturation — the frame gets
// a focal centre and the field's greens/team colours a little more punch.
// Shell shock pushes both from these rest values, never from zero.
const GRADE_SATURATION = -0.04;
const GRADE_VIGNETTE = 0.26;
const makeShockFx = (): ShockFx => ({
    chroma: new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: false, modulationOffset: 0.15 }),
    grade: new GradeEffect(GRADE_EXPOSURE),
    hue: new HueSaturationEffect({ saturation: GRADE_SATURATION }),
    vig: new VignetteEffect({ offset: 0.32, darkness: GRADE_VIGNETTE }),
});
const ShockDriver = ({ shock, fx }: { shock?: React.MutableRefObject<number>, fx: ShockFx }) => {
    useFrame(({ invalidate }) => {
        const s = shock?.current || 0;
        fx.chroma.offset.set(0.0016 * s, 0.001 * s);
        const sat = fx.hue.uniforms.get('saturation');
        if (sat) sat.value = GRADE_SATURATION - (0.55 + GRADE_SATURATION) * s;
        const dark = fx.vig.uniforms.get('darkness');
        if (dark) dark.value = GRADE_VIGNETTE + (0.5 - GRADE_VIGNETTE) * Math.min(1, s * 1.25);
        if (shock && s > 0.002) { shock.current = s * 0.975; invalidate(); } // ~2s clear
        else if (shock) shock.current = 0;
    });
    return null;
};

// Fog-of-war overlay: one FOW_W×FOW_H DataTexture draped on the ground —
// hidden cells dark, explored dim, visible clear. Updated imperatively a few
// times a second; LinearFilter smooths the coarse cells into a soft fog line.
// Sits just above the ground plane, so remembered terrain stays readable while
// the ground itself goes dark (units in hidden cells never reach the renderer
// at all — the engine filters them out before the scene sees them).
const FogOverlay = ({ grid }: { grid: Uint8Array }) => {
    const dataRef = useRef<Uint8Array>(new Uint8Array(FOW_W * FOW_H * 4));
    const tex = useMemo(() => {
        const t = new THREE.DataTexture(dataRef.current, FOW_W, FOW_H);
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearFilter;
        t.needsUpdate = true;
        return t;
    }, []);
    const frame = useRef(0);
    useFrame(() => {
        if ((frame.current++ % 8) !== 0) return;
        const data = dataRef.current;
        for (let cy = 0; cy < FOW_H; cy++) {
            for (let cx = 0; cx < FOW_W; cx++) {
                const v = grid[cy * FOW_W + cx];
                // Plane UV v runs opposite to sim y — write rows flipped
                const di = ((FOW_H - 1 - cy) * FOW_W + cx) * 4;
                data[di] = 8; data[di + 1] = 10; data[di + 2] = 14;
                data[di + 3] = v === 2 ? 0 : v === 1 ? 96 : 190;
            }
        }
        tex.needsUpdate = true;
    });
    return (
        <mesh position={[CANVAS_WIDTH / 2, 1.8, CANVAS_HEIGHT / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
            <planeGeometry args={[CANVAS_WIDTH, CANVAS_HEIGHT]} />
            <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
    );
};

// -- Assets & Materials --
const MAT_WEST = new THREE.MeshStandardMaterial({ color: '#1d4ed8' });
const MAT_EAST = new THREE.MeshStandardMaterial({ color: '#b91c1c' });
const MAT_GROUND = new THREE.MeshStandardMaterial({ color: '#365314' });
const MAT_SKY_GROUND = new THREE.MeshStandardMaterial({ color: '#7dd3fc' }); // For the horizon background
const MAT_TREE_TRUNK = new THREE.MeshStandardMaterial({ color: '#451a03' });
const MAT_TREE_LEAVES = new THREE.MeshStandardMaterial({ color: '#14532d' });
const MAT_HILL = new THREE.MeshStandardMaterial({ color: '#4d7c0f' });

// Shared prop geometries — every tree/rock reuses these, scaled at the mesh,
// instead of allocating its own vertex buffers (trees alone were ~4 each)
// Cached standard materials keyed by color/emissive — safe to share since
// props never animate their materials (burning flicker swaps cache entries)
const MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();
// Same cache, for geometry that carries baked vertex colours (foliage, boulders)
const shadedMat = (color: string, emissive = '#000000') => {
    const key = `v|${color}|${emissive}`;
    let m = MAT_CACHE.get(key);
    if (!m) {
        m = new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.95, vertexColors: true });
        MAT_CACHE.set(key, m);
    }
    return m;
};
const stdMat = (color: string, emissive = '#000000') => {
    const key = `${color}|${emissive}`;
    let m = MAT_CACHE.get(key);
    if (!m) {
        m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 1.4 });
        MAT_CACHE.set(key, m);
    }
    return m;
};

const ClickableGroup = ({ onCanvasClick, children, ...props }: any) => {
    return (
        <group
            {...props}
            onClick={(e) => {
                e.stopPropagation();
                if (onCanvasClick) onCanvasClick(e.point.x, e.point.z);
            }}
        >
            {children}
        </group>
    );
};

// -- Reusable Geometries & Materials --
// A flash is one draw call: three crossed quads merged into a single geometry,
// painted from a two-cell atlas (left: the tongue of gas leaving the bore,
// right: the star burst around it). It used to be cones and a sphere, whose
// hard silhouettes read as white paper triangles taped to the barrel.
const flashQuad = (w: number, h: number, u0: number, u1: number, place: (g: THREE.BufferGeometry) => void) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + (u1 - u0) * uv.getX(i));
    place(g);
    return g;
};
const GEO_FLASH_LIGHT = mergeBufferGeometries([
    flashQuad(5.4, 2.6, 0, 0.5, g => g.translate(2.2, 0, 0)),
    flashQuad(5.4, 2.6, 0, 0.5, g => g.rotateX(-Math.PI / 2).translate(2.2, 0, 0)),
])!;
const GEO_FLASH_HEAVY = mergeBufferGeometries([
    GEO_FLASH_LIGHT.clone(),
    flashQuad(4.6, 4.6, 0.5, 1, g => g.rotateX(-Math.PI / 2).translate(1.1, 0.2, 0)),
    flashQuad(3.8, 3.8, 0.5, 1, g => g.rotateY(Math.PI / 2).translate(0.9, 0, 0)),
])!;
const flashTexture = (() => {
    let tex: THREE.CanvasTexture | null | undefined;
    return (): THREE.CanvasTexture | null => {
        if (tex !== undefined) return tex;
        tex = null;
        if (typeof document === 'undefined') return tex;
        const S = 128;
        const cv = document.createElement('canvas');
        cv.width = S * 2; cv.height = S;
        const ctx = cv.getContext('2d');
        if (!ctx) return tex;
        ctx.globalCompositeOperation = 'lighter';
        const blob = (x: number, y: number, rx: number, ry: number, a: number) => {
            ctx.save();
            ctx.translate(x, y); ctx.scale(rx, ry);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
            g.addColorStop(0, `rgba(255,255,255,${a})`);
            g.addColorStop(0.35, `rgba(255,255,255,${a * 0.45})`);
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2);
            ctx.restore();
        };
        // Tongue: hot at the bore (left), tapering forward
        blob(26, S / 2, 26, 30, 1); blob(46, S / 2, 46, 20, 0.9); blob(74, S / 2, 52, 11, 0.7);
        // Star: soft core with uneven blades
        ctx.save();
        ctx.beginPath(); ctx.rect(S, 0, S, S); ctx.clip();
        blob(S * 1.5, S / 2, 34, 34, 1);
        for (let i = 0; i < 6; i++) {
            ctx.save();
            ctx.translate(S * 1.5, S / 2); ctx.rotate(i * Math.PI / 3 + (i % 2) * 0.25); ctx.translate(-S * 1.5, -S / 2);
            blob(S * 1.5 + 22, S / 2, 40 - (i % 3) * 8, 5, 0.75);
            ctx.restore();
        }
        ctx.restore();
        tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    };
})();
const FLASH_MAT_CACHE = new Map<string, THREE.Material>();
const flashMaterial = (color: string) => {
    const key = color;
    let m = FLASH_MAT_CACHE.get(key);
    if (!m) {
        // Additive: a muzzle flash is light, not paint. As a normal-blended
        // solid it read as an opaque orange leaf lying on the hull from the
        // default top-down camera.
        // Pushed past 1.0 so the grade rolls it off to white-hot and bloom sees it.
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#fff3d6'), 0.35).multiplyScalar(2.4), map: flashTexture(), transparent: true, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
        FLASH_MAT_CACHE.set(key, m);
    }
    return m;
};

// A muzzle flash is burning gas, not a decal: it flickers hard, it is never the
// same shape twice, and on a big bore it blooms into a star. Anything at or
// above `size` 2 (tank, artillery, gunboat, AA, bunker) gets the star burst
// around the bore; a rifle keeps the plain tongue.
// Still no pointLight — dynamic lights are expensive per-fragment, so bloom on
// the toneMapped-off geometry sells the light instead.
const MuzzleFlash = ({ size = 1, color = 'orange' }: { size?: number, color?: string }) => {
    const grp = useRef<THREE.Group>(null);
    const seed = useMemo(() => Math.random(), []);
    const mat = useMemo(() => flashMaterial(color), [color]);
    const heavy = size >= 2;

    useFrame(() => {
        const g = grp.current;
        if (!g) return;
        // Flicker + roll: consecutive shots from the same gun must not stamp an
        // identical sprite, which is what made sustained fire look static.
        const t = Date.now() * 0.045 + seed * 12;
        g.scale.setScalar(size * (0.72 + Math.abs(Math.sin(t)) * 0.5));
        g.rotation.x = seed * Math.PI * 2 + t * 0.25;
    });

    return (
        <group ref={grp}>
            <mesh geometry={heavy ? GEO_FLASH_HEAVY : GEO_FLASH_LIGHT} material={mat} />
        </group>
    );
};

// Animated infantry legs — swing from the hip while walking
const InfantryLegs = ({ walking, phase, color = '#333', transparent, opacity }: { walking: boolean, phase: number, color?: string, transparent?: boolean, opacity?: number }) => {
    const t = Date.now() * 0.013 + phase;
    const s = walking ? Math.sin(t) : 0;
    return (
        <group>
            {[-1, 1].map(side => (
                <group key={side} position={[0, 6.5, side * 1.6]} rotation={[0, 0, s * side * 0.55]}>
                    <mesh position={[0, -4.5, 0]} castShadow>
                        <boxGeometry args={[2.5, 9, 2.5]} />
                        <meshStandardMaterial color={color} transparent={transparent} opacity={opacity} />
                    </mesh>
                </group>
            ))}
        </group>
    );
};

// Shared Assets
const GEO_HEALTH_BAR = new THREE.BoxGeometry(1, 3, 1);

// ── GLB unit models (Quaternius, CC0 — see README credits) ──────────────────
// Loaded once via useGLTF; every unit gets a SkeletonUtils clone (required for
// skinned meshes) with team-marked materials tinted toward its side's color.
// Relative paths resolve against the page URL, which works both on the Vite
// dev server and under the GitHub Pages base path.
const MODEL_URL = {
    soldier: 'models/soldier.glb',
    tank: 'models/tank.glb',
    jeep: 'models/jeep.glb',
    truck: 'models/truck.glb',
    apc: 'models/apc.glb',
    antiair: 'models/antiair.glb',
    helicopter: 'models/helicopter.glb',
    fighter: 'models/fighter.glb',
    drone: 'models/drone.glb',
    gunboat: 'models/gunboat.glb',
    artillery: 'models/artillery.glb',
    tesla: 'models/tesla.glb',
    bunker: 'models/bunker.glb',
};
Object.values(MODEL_URL).forEach(u => useGLTF.preload(u));

const TEAM_TINT_WEST = '#4a93ff';
const TEAM_TINT_EAST = '#ff5a4d';
// Colorblind-assist: East's identity color becomes amber. Set synchronously in
// the GameScene body before children render; the Canvas remounts on toggle so
// every tinted clone and flag re-evaluates.
let CB_MODE = false;
// No air on this battlefield (lunar.ts): helmets on, and everybody walks in long hops
let AIRLESS = false;
// Sim clock for this frame — stamped in the GameScene body each render (same
// synchronous module-level pattern as CB_MODE) so deeply nested unit visuals
// can read it without threading a prop through every layer.
let SIM_NOW = 0;

// The high ground of the current map, set with the two above. Everything drawn
// at a field position asks it how high the ground is there: lift() for things
// that stand up, seat() for things that lie flat and have to lean with it.
let RELIEF: Relief = reliefOf([]);
const lift = (x: number, z: number) => RELIEF.height(x, z);
// Ordnance and smoke ride over a hill instead of through it. The effect fades
// with altitude, so a plane's contrail does not bump along with the terrain.
const liftAt = (x: number, z: number, alt: number) => alt >= 120 ? 0 : RELIEF.height(x, z) * (1 - Math.max(0, alt) / 120);
const groundAt = (x: number, z: number) => RELIEF.height(x, z);
const UP = new THREE.Vector3(0, 1, 0);
const MOVE_CLASS_LEANS = new Set(['wheeled', 'tracked']);
const TMP_NORMAL = new THREE.Vector3();
const TMP_TILT = new THREE.Quaternion();
const TMP_YAW = new THREE.Quaternion();
const seat = (x: number, z: number, out = TMP_TILT): THREE.Quaternion => {
    RELIEF.normal(x, z, TMP_NORMAL);
    return out.setFromUnitVectors(UP, TMP_NORMAL);
};
// A flat ring or disc on the ground, following it over a hill
const Drape = ({ cx, cz, r0, r1, y, segs = 48, start = 0, sweep = Math.PI * 2, children }: { cx: number, cz: number, r0: number, r1: number, y: number, segs?: number, start?: number, sweep?: number, children: React.ReactNode }) => {
    const relief = RELIEF;
    const geo = useMemo(() => {
        const g = new THREE.RingGeometry(r0, r1, segs, r1 - r0 > 12 ? 6 : 1, start, sweep).rotateX(-Math.PI / 2);
        const pos = g.getAttribute('position'), base = relief.height(cx, cz);
        for (let i = 0; i < pos.count; i++) pos.setY(i, relief.height(cx + pos.getX(i), cz + pos.getZ(i)) - base + y);
        return g;
    }, [relief, cx, cz, r0, r1, y, segs, start, sweep]);
    useEffect(() => () => geo.dispose(), [geo]);
    return <mesh geometry={geo}>{children}</mesh>;
};
const eastColor = (normal: string, cbAlt = '#f59e0b') => CB_MODE ? cbAlt : normal;
const teamTint = (team: Team) => team === Team.WEST ? TEAM_TINT_WEST : eastColor(TEAM_TINT_EAST, '#fbbf24');

// The turret pack (artillery/tesla/bunker) is the one set of models that ships
// two named materials instead of a single atlas: 'Light' takes the team color,
// 'Dark' is tinted far less so the shadowed plating stays readable as depth.
const emplacementTint = (team: Team): TintRule[] => [
    { materials: ['Light'], color: teamTint(team), strength: 0.55 },
    { materials: ['Dark'], color: teamTint(team), strength: 0.22 },
];


// The renderer walks every visible object looking for something to draw, and most
// of what a unit is made of is bones. A bone nothing hangs on need not be asked;
// it moves the skin all the same.
const restBones = (o: THREE.Object3D): boolean => {
    let holds = !!(o as any).isMesh || !!(o as any).isSprite;
    for (const c of o.children) if (restBones(c)) holds = true;
    if ((o as any).isBone) o.visible = holds;
    return holds;
};
const hang = (bone: THREE.Object3D, thing: THREE.Object3D) => {
    bone.add(thing);
    for (let b: THREE.Object3D | null = bone; b && (b as any).isBone; b = b.parent) b.visible = true;
};

function useTintedClone(url: string, rules: TintRule[], template?: THREE.Object3D) {
    const { scene } = useGLTF(url);
    const src = template ?? scene;
    const key = rules.map(r => r.materials.join('.') + coatKey(r)).join('|');
    const obj = useMemo(() => {
        const root = SkeletonUtils.clone(src);
        root.traverse((o: any) => {
            if (o.isMesh || o.isSkinnedMesh) {
                o.castShadow = true;
                if (o.isSkinnedMesh) o.customDepthMaterial = DEPTH.skinned;
                o.frustumCulled = !!o.boundingSphere; // skinned bounds lag the armature, except where leanRig left room
                if (o.material) {
                    const rule = rules.find(r => r.materials.some(m => m === '*' || o.material.name.includes(m)));
                    if (rule) o.material = tintedMaterial(o.material, rule, !!o.isSkinnedMesh);
                }
            }
        });
        restBones(root);
        return root;
    }, [src, key]); // eslint-disable-line react-hooks/exhaustive-deps

    // Every clone of a skinned model gets its own Skeleton, and a Skeleton
    // allocates a bone texture on the GPU. Clones are mounted through
    // <primitive>, which R3F deliberately never disposes — so each unit that
    // died left its bone texture behind and GPU memory climbed for the whole
    // match (measured: ~8 textures leaked per spawn, 1400+ in 40 seconds).
    // Geometry and materials are shared with the template, so only the skeleton
    // is ours to free.
    useEffect(() => () => {
        obj.traverse((o: any) => { if (o.isSkinnedMesh && o.skeleton?.dispose) o.skeleton.dispose(); });
    }, [obj]);

    return obj;
}

// GLTF sanitizes node names ('Wrist.R' can arrive as 'Wrist_R'), so match loosely.
const findBone = (root: THREE.Object3D, want: string): THREE.Object3D | undefined => {
    const norm = (s: string) => s.replace(/[._\s]/g, '').toLowerCase();
    const target = norm(want);
    let hit: THREE.Object3D | undefined;
    root.traverse(o => { if (!hit && norm(o.name) === target) hit = o; });
    return hit;
};

// The Quaternius soldier ships unarmed — its clips are named Idle_Gun/Run but
// the mesh is only body/head/legs/feet. Bolt a low-poly rifle onto the right
// wrist bone so the squad actually holds what it's firing. One merged geometry
// and a shared material per accent colour: one extra draw call per soldier.
const GEO_RIFLE = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const push = (g: THREE.BufferGeometry, x: number, y: number, z: number, rz = 0) => {
        g.rotateZ(rz); g.translate(x, y, z); parts.push(g);
    };
    push(new THREE.BoxGeometry(0.62, 0.05, 0.05), 0.1, 0, 0);      // receiver + barrel
    push(new THREE.BoxGeometry(0.20, 0.10, 0.05), -0.20, -0.01, 0); // stock
    push(new THREE.BoxGeometry(0.05, 0.13, 0.04), 0.02, -0.09, 0);  // magazine
    push(new THREE.BoxGeometry(0.16, 0.04, 0.04), 0.30, 0.05, 0);   // fore sight rail
    return mergeBufferGeometries(parts, false)!;
})();

const GEO_HELMET = helmetGeo();
const MAT_HELMET = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
// Floating bounty labels ("+$110") as sprites off a cached canvas texture. The
// set of distinct amounts in a match is tiny, so each one is rasterized once and
// reused — unlike drei's <Text>, which allocated (and leaked) a geometry plus a
// texture per popup.
const BOUNTY_CACHE = new Map<string, THREE.SpriteMaterial>();
const bountyMaterial = (text: string): THREE.SpriteMaterial => {
    let m = BOUNTY_CACHE.get(text);
    if (!m) {
        // Same badge treatment as the occupancy labels, in payout green: as
        // bare stroked text at 26 units tall a single "+$17" was the largest
        // thing on the battlefield.
        const padX = 15, padY = 8, font = 42;
        const c = document.createElement('canvas');
        const measure = c.getContext('2d')!;
        measure.font = `bold ${font}px system-ui, sans-serif`;
        c.width = Math.ceil(measure.measureText(text).width) + padX * 2;
        c.height = font + padY * 2;
        const g = c.getContext('2d')!;
        const r = c.height / 2;
        g.beginPath();
        g.moveTo(r, 0);
        g.arcTo(c.width, 0, c.width, c.height, r);
        g.arcTo(c.width, c.height, 0, c.height, r);
        g.arcTo(0, c.height, 0, 0, r);
        g.arcTo(0, 0, c.width, 0, r);
        g.closePath();
        g.fillStyle = 'rgba(6,20,12,0.8)';
        g.fill();
        g.lineWidth = 4;
        const pay = text.startsWith('+'); // money is green, bad news amber
        g.strokeStyle = pay ? '#22c55e' : '#f59e0b';
        g.stroke();
        g.font = `bold ${font}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = pay ? '#7ef0a6' : '#fcd34d';
        g.fillText(text, c.width / 2, c.height / 2 + 1);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
        // World size for the sprite, scaled off the canvas aspect
        const h = pay ? 15 : 8;
        m.userData = { w: (c.width / c.height) * h, h };
        BOUNTY_CACHE.set(text, m);
    }
    return m;
};

// Small white-on-black label sprites (e.g. a building's "5/30" occupancy). Same
// cached-canvas approach as the bounty labels — the set of distinct strings is
// tiny, so each is rasterized once and shared.
const LABEL_CACHE = new Map<string, THREE.SpriteMaterial>();
// A label keeps its size on the field until the camera comes close; then it
// shrinks, or it fills half the driver's view
const FieldLabel = ({ y, material }: { y: number, material: THREE.SpriteMaterial }) => {
    const ref = useRef<THREE.Sprite>(null!);
    const at = useMemo(() => new THREE.Vector3(), []);
    useFrame(({ camera }) => {
        const k = Math.max(0.22, Math.min(1, ref.current.getWorldPosition(at).distanceTo(camera.position) / 420));
        ref.current.scale.set(material.userData.w * k, material.userData.h * k, 1);
    });
    return <sprite ref={ref} position={[0, y, 0]} material={material} />;
};
// The wall under a gable: a prism one long, two deep, one high, ridge along X
const GEO_GABLE = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 0, 1, 0.5, 0, -1, 0.5, 1, 0, -0.5, 0, -1, -0.5, 0, 1, -0.5, 1, 0], 3));
    g.computeVertexNormals();
    return g;
})();
const labelMaterial = (text: string, color = '#ffffff'): THREE.SpriteMaterial => {
    const key = `${text}|${color}`;
    let m = LABEL_CACHE.get(key);
    if (!m) {
        // A HUD badge, not bare letters: dark rounded pill, owner-coloured
        // hairline border, white text. Bare stroked text over a bright field
        // read as debris.
        const padX = 16, padY = 9, font = 40;
        const c = document.createElement('canvas');
        const measure = c.getContext('2d')!;
        measure.font = `bold ${font}px system-ui, sans-serif`;
        const tw = Math.ceil(measure.measureText(text).width);
        c.width = tw + padX * 2;
        c.height = font + padY * 2;
        const g = c.getContext('2d')!;
        const r = c.height / 2;
        g.beginPath();
        g.moveTo(r, 0);
        g.arcTo(c.width, 0, c.width, c.height, r);
        g.arcTo(c.width, c.height, 0, c.height, r);
        g.arcTo(0, c.height, 0, 0, r);
        g.arcTo(0, 0, c.width, 0, r);
        g.closePath();
        g.fillStyle = 'rgba(12,10,9,0.82)';
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = color;
        g.stroke();
        g.font = `bold ${font}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = color === '#ffffff' ? '#ffffff' : '#f5f5f4';
        g.fillText(text, c.width / 2, c.height / 2 + 1);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
        m.userData = { w: (c.width / c.height) * 13, h: 13 };
        LABEL_CACHE.set(key, m);
    }
    return m;
};

// Rifle length in the soldier's own units (he stands ~1.8 tall), before the
// wrist bone's baked armature scale is cancelled out.
const RIFLE_LENGTH = 0.85;

const RIFLE_MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();
const rifleMaterial = (color: string): THREE.MeshStandardMaterial => {
    let m = RIFLE_MAT_CACHE.get(color);
    if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.35 });
        RIFLE_MAT_CACHE.set(color, m);
    }
    return m;
};

// ── Which way things point ──────────────────────────────────────────────────
// Every ground unit used to look straight at the enemy's edge for life: a tank
// slid sideways round a rock and fired at a flanker through its own flank, and a
// rifleman ran on the spot while he shot. Hulls now turn to where they drive
// (facingOf, the same answer the armor rule uses), guns to where they fire.
const AIM_HOLD = 1100;                    // sim ms a gun stays on what it last fired at
const HULL_TURN = { foot: 10, wheeled: 3.4, tracked: 1.9 } as const; // radians a second
const GUN_TURN = 5;
const HAS_TURRET = new Set<UnitType>([UnitType.TANK, UnitType.ARTILLERY, UnitType.BUNKER, UnitType.LEVIATHAN]);
const BOLTED_DOWN = new Set<UnitType>([UnitType.BUNKER, UnitType.TESLA, UnitType.GUNBOAT, UnitType.MINE_PERSONAL, UnitType.MINE_TANK, UnitType.NAPALM]);
const turnToward = (from: number, to: number, step: number) => {
    const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
};
// A sniper keeps his eye on the mark while he reloads, all two and a half seconds of it
const isShooting = (u: Unit) => u.aimAt !== undefined && SIM_NOW - u.aimAt < (u.type === UnitType.SNIPER ? 3400 : u.type === UnitType.ENGINEER ? 1300 : AIM_HOLD);
const isPointing = (u: Unit) => u.aim !== undefined && (!!u.byHand || isShooting(u)); // a driver's gun follows his eyes
// How each man on foot was last seen: his clip, and which way he faced. He falls accordingly
const POSTURE = new Map<string, { clip: string, flat: boolean, face: number }>();
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
const TMP_FACE = new THREE.Quaternion();
/** Turns `hull` to the unit's heading, seated on the slope, and returns the gun's angle against the hull. */
const useBearing = (unit: Unit, hull: React.RefObject<THREE.Group>): { current: number } => {
    const gunYaw = useRef(0);
    const at = useRef<{ hull: number, gun: number } | null>(null);
    useFrame((_, dt) => {
        const g = hull.current;
        if (!g || (UNIT_CONFIG[unit.type] as any).isFlying) return; // aircraft carry their own heading
        const cls = getMoveClass(unit.type), home = unit.team === Team.WEST ? 0 : Math.PI;
        const pose = POSTURE.get(unit.id);
        const busy = unit.type === UnitType.MEDIC && pose?.clip !== 'Treat'; // on the way he throws over his shoulder
        const step = Math.min(0.1, dt) * (pose?.flat ? 0.25 : 1), shooting = isPointing(unit) && !busy, turret = HAS_TURRET.has(unit.type); // on his belly he shuffles round
        let want = BOLTED_DOWN.has(unit.type) ? home : facingOf(unit);
        // Without a turret the whole man (or gun carriage) turns; a car only when it stands
        if (shooting && !turret && !BOLTED_DOWN.has(unit.type) && (cls === 'foot' || want === home)) want = unit.aim!;
        const s = at.current ??= { hull: want, gun: want };
        s.hull = turnToward(s.hull, want, HULL_TURN[cls] * step);
        s.gun = turret ? turnToward(s.gun, shooting ? unit.aim! : s.hull, GUN_TURN * step) : s.hull;
        if (pose) pose.face = s.hull;
        gunYaw.current = s.hull - s.gun; // map angles run clockwise seen from above, yaw the other way
        // The slope is in map space; East's units stand in a frame turned about
        if (MOVE_CLASS_LEANS.has(cls)) g.quaternion.copy(seat(unit.position.x, unit.position.y)); else g.quaternion.identity();
        g.quaternion.multiply(TMP_FACE.setFromAxisAngle(UP, -s.hull));
        if (home) g.quaternion.premultiply(HALF_TURN);
    });
    return gunYaw;
};
/** A number from 0 to 1 that is this unit's own. Every character counts: the first ids of a battle have one or two, and asking for the third made the clip's time NaN, so those men slid over the field in a frozen pose. */
const luckOf = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i) * 17) % 997; return h / 997; };
const ORIGIN: [number, number, number] = [0, 0, 0];
/** Hangs the named top-level nodes of a cloned model on a pivot, so they traverse with `yaw` while the hull stays put. */
const useTurret = (obj: THREE.Object3D, names: string[] | undefined, pivot: [number, number, number], yaw?: { current: number }) => {
    const head = useMemo(() => {
        const had = obj.getObjectByName('TurretPivot');
        if (had || !names) return had;
        const parts = obj.children.filter(c => names.some(n => c.name.includes(n)));
        const p = new THREE.Group(), inner = new THREE.Group();
        p.name = 'TurretPivot';
        p.position.set(...pivot);
        inner.position.set(-pivot[0], -pivot[1], -pivot[2]);
        p.add(inner);
        obj.add(p);
        inner.add(...parts);
        return p;
    }, [obj]); // eslint-disable-line react-hooks/exhaustive-deps
    useFrame(() => { if (head && yaw) head.rotation.y = yaw.current; });
    return head;
};
/** A frame that turns with the gun: muzzle flashes live in here. */
const GunFrame = ({ yaw, x = 0, children }: { yaw: { current: number }, x?: number, children: React.ReactNode }) => {
    const g = useRef<THREE.Group>(null!);
    useFrame(() => { if (g.current) g.current.rotation.y = yaw.current; });
    return <group ref={g} position={[x, 0, 0]}>{children}</group>;
};

// Static (unskinned) model: runtime bounding-box auto-fit IS reliable here
// (unlike the armature-driven soldier/tank), plus optional spinning rotor
// nodes and a yaw to map the model's native forward onto the game's +X.
const StaticModel = ({ url, tints, targetLen, axis = 'z', yaw = Math.PI / 2, spinNodes, gunNodes, gunYaw }: {
    url: string, tints: TintRule[], targetLen: number, axis?: 'x' | 'y' | 'z', yaw?: number, spinNodes?: string[],
    gunNodes?: string[], gunYaw?: { current: number },
}) => {
    const obj = useTintedClone(url, tints);
    useTurret(obj, gunNodes, ORIGIN, gunYaw);
    const fit = useMemo(() => {
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        box.getSize(size);
        const s = targetLen / (size[axis] || 1);
        return { s, groundY: -box.min.y * s };
    }, [obj, targetLen, axis]);
    const spinners = useMemo(() => {
        const found: THREE.Object3D[] = [];
        if (spinNodes) obj.traverse((o: any) => { if (spinNodes.some(n => o.name.includes(n))) found.push(o); });
        return found;
    }, [obj, spinNodes]); // eslint-disable-line react-hooks/exhaustive-deps
    useFrame((_, dt) => { for (const r of spinners) r.rotation.y += dt * 30; });
    return (
        <group position={[0, fit.groundY, 0]} rotation={[0, yaw, 0]} scale={fit.s}>
            <primitive object={obj} />
        </group>
    );
};

// Empirical model scales: skinned bind-pose bounding boxes are useless here
// (the Quaternius armatures carry large transforms), so these were calibrated
// visually against the world's tree/rock/unit sizes.
// (probe-measured: soldier is human-scale 1.8 units tall; the tank armature
// bakes a large scale; it faces -X, so TankModel yaws it by PI)
const SOLDIER_SCALE = 11;
const TANK_SCALE = 2.7;

// Role accents: the soldier model's 'Grey' vest material takes a per-role
// color so specialists stay readable while 'Swat' (body) carries the team.
const INFANTRY_ACCENT: Partial<Record<UnitType, string>> = {
    [UnitType.MORTAR]: '#78350f',       // powder brown
    [UnitType.AIRBORNE]: '#374151',     // drop-suit slate
};

// Animated infantry (all foot units reuse the rifleman): runs, aims and
// fires using the model's own clips.
const InfantryModel = ({ unit, scale = SOLDIER_SCALE }: { unit: Unit, scale?: number }) => {
    const { scene, animations } = useGLTF(MODEL_URL.soldier);
    const lean = leanRig(scene, animations, GRIP);
    const accent = INFANTRY_ACCENT[unit.type];
    // The model has one atlas material, so the team colour rides on it directly;
    // the role accent goes on the rifle, which keeps specialists readable up
    // close without costing an extra mesh.
    const obj = useTintedClone(
        MODEL_URL.soldier,
        // 0.78, not 0.5: the atlas material is near-white and its colour
        // MULTIPLIES the texture, so a half-lerp to the team tint came out
        // #ccdcfd — practically white, i.e. no visible tint at all. Both sides
        // read as the same khaki and only the ground ring told them apart.
        [{ materials: ['*'], color: teamTint(unit.team), strength: 0.8, skin: true }],
        lean.scene,
    );
    // Kit the clone out once: a weapon on the right wrist (so it tracks the hand
    // through the run/aim/fire clips).
    useMemo(() => {
        if (obj.getObjectByName('Rifle')) return;
        // The armature bakes a large scale into its bones, so anything parented
        // to a bone inherits it — a naively-sized rifle came out ~780 world units
        // long, i.e. slabs flying across the battlefield. Cancel the bone's scale
        // and size the kit against the soldier himself (~1.8 units tall).
        obj.updateWorldMatrix(false, true);
        const boneScale = (bone: THREE.Object3D) => {
            const s = new THREE.Vector3();
            bone.getWorldScale(s);
            return (s.x + s.y + s.z) / 3 || 1;
        };

        const wrist = findBone(obj, 'Wrist.R');
        if (wrist) {
            const k = RIFLE_LENGTH / boneScale(wrist);
            const gun = new THREE.Mesh(GEO_RIFLE, rifleMaterial(accent ?? '#2f3437'));
            gun.name = 'Rifle'; // throws no shadow: it would be half a shadow texel wide
            gun.frustumCulled = false;
            gun.scale.setScalar(k);
            gun.position.set(0.05 * k, 0.02 * k, 0);
            gun.rotation.set(0, 0, -Math.PI / 2);
            hang(wrist, gun);
        }

        const skull = AIRLESS ? findBone(obj, 'Head') : undefined;
        if (skull) {
            const k = 1 / boneScale(skull), helmet = new THREE.Mesh(GEO_HELMET, MAT_HELMET);
            helmet.name = 'Helmet';
            helmet.castShadow = true;
            helmet.frustumCulled = false;
            helmet.scale.setScalar(k);
            helmet.position.set(0, 0.07 * k, 0);
            hang(skull, helmet);
        }

    }, [obj, accent]);
    const group = useRef<THREE.Group>(null!);
    const { actions } = useAnimations(lean.clips, group);
    // What he does is read off what he is doing: the sim has no state for it
    // (everybody on the field counts as MOVING, so they all used to run on the spot).
    const pace = unit.vel ? Math.hypot(unit.vel.x, unit.vel.y) : 0;
    const going = useRef(false);
    going.current = pace > (going.current ? 0.06 : 0.1); // a medic does 0.2 and a mortar 0.16: at 0.26 they glided along at attention
    const shooting = isShooting(unit);
    const backing = isPointing(unit) && going.current && Math.cos(unit.aim! - Math.atan2(unit.vel!.y, unit.vel!.x)) < -0.3;
    const clip = 'CharacterArmature|' + (
        going.current ? (backing ? 'Run_Back' : shooting ? 'Run_Shoot' : pace < 0.36 ? 'Walk' : 'Run')
        : shooting ? 'Idle_Gun_Shoot'
        : unit.type === UnitType.SNIPER ? 'Idle_Gun_Pointing'
        : 'Idle_Gun');
    useEffect(() => {
        const a = actions[clip];
        if (!a) return;
        a.reset();
        // Desync squads so they don't march in lockstep
        a.time = luckOf(unit.id) * a.getClip().duration;
        a.fadeIn(0.12).play();
        return () => { a.fadeOut(0.12); };
    }, [actions, clip, unit.id]);
    // Told to hold (or already dug in) → hunker down: the soldier drops into a
    // low crouch, so a held line reads as a line of men gone to ground rather
    // than standing around. Squashing toward the feet keeps his boots planted.
    // Behind a rock he does the same, and comes up to shoot; behind a tank he ducks.
    const stoop = useRef(1), low = going.current ? (unit.escort ? 0.86 : 1)
        : unit.orders === 'hold' || unit.isEntrenched ? 0.62
        : unit.isInCover && !shooting ? 0.66 : unit.escort && !shooting ? 0.8 : 1;
    useFrame((_, dt) => {
        if (stoop.current === low) return;
        stoop.current = Math.abs(low - stoop.current) < 0.01 ? low : stoop.current + (low - stoop.current) * Math.min(1, dt * 11);
        group.current.scale.y = scale * stoop.current;
    });
    return (
        <group ref={group} userData={{ clip }} rotation={[0, Math.PI / 2, 0]} scale={scale}>
            <primitive object={obj} />
        </group>
    );
};

// The foot units with a kit and a drill of their own (soldier.ts). What such a man
// does is read off him in every frame, so React has nothing to do with it.
const ROLE_OF: Partial<Record<UnitType, Role>> = { [UnitType.SOLDIER]: 'rifleman', [UnitType.SNIPER]: 'sniper', [UnitType.SPECIAL_FORCES]: 'commando', [UnitType.FLAMETHROWER]: 'flamer', [UnitType.MEDIC]: 'medic', [UnitType.ENGINEER]: 'engineer' };
// The commando stands head and shoulders above the rest
const TROOPER_SCALE = (t: UnitType) => SOLDIER_SCALE * (t === UnitType.SPECIAL_FORCES ? 1.18 : 1);
const SPIN = 34, SPIN_UP = 9, SPIN_DOWN = 1.6; // radians a second, and how fast the barrels get there and run down
const GROUND_OF: Record<MapType, Ground> = {
    [MapType.COUNTRYSIDE]: 'green', [MapType.ARCHIPELAGO]: 'green', [MapType.URBAN]: 'city', [MapType.DESERT]: 'sand', [MapType.WINTER]: 'snow', [MapType.VOLCANO]: 'ash', [MapType.MOON]: 'vac',
};
let GROUND: Ground = 'green';
// The water of the map on show, for who lies down in it
let WATERS: TerrainObject[] = [], watered: TerrainObject[] | null = null;
const wadesAt = (x: number, y: number) => WATERS.some(r => Math.abs(y - r.y) < 12 && Math.abs(x - r.x) < (r.width ?? 60) / 2);
const THROW_MS = 950;     // sim ms a grenade takes him
// How high up the gun of a man on foot is right now: his rounds leave from there
const MUZZLE_ALT = new Map<string, number>();
// A sniper gone to ground among the trees: what is left of his side's colour
const HIDDEN_PAINT = 0.22;
const REST_MS = 2600;     // stood this long with nothing to do, he takes a knee
const Trooper = ({ unit, role, flash = 1, flashColor }: { unit: Unit, role: Role, flash?: number, flashColor?: string }) => {
    const scale = TROOPER_SCALE(unit.type);
    const { scene, animations } = useGLTF(MODEL_URL.soldier);
    const man = trooper(scene, animations, role, unit.team === Team.WEST ? 'W' : 'E', GROUND);
    const coat = { materials: ['*'], color: teamTint(unit.team), strength: 0.8, rim: 0.7, camo: 7 };
    const obj = useTintedClone(MODEL_URL.soldier, [coat], man.scene);
    const group = useRef<THREE.Group>(null!), muzzle = useRef<THREE.Group>(null!), tilt = useRef<THREE.Group>(null!), glint = useRef<THREE.Sprite>(null), seam = useRef<THREE.Sprite>(null);
    const { actions } = useAnimations(man.clips, group);
    const barrels = useMemo(() => man.spins ? obj.getObjectByName('Spin') : undefined, [obj, man]);
    const luck = luckOf(unit.id);
    // The hose of a flamethrower, and the little flame at its end that never goes out
    const jet = useRef<Jet | null>(null);
    useEffect(() => {
        const gun = man.nozzle && obj.getObjectByName('Gun');
        if (!gun) return;
        const tip = new THREE.Object3D();
        tip.position.set(...man.nozzle!);
        gun.add(tip);
        const j = jet.current = openJet(tip), out = burnAt(tip, 1);
        return () => { out(); closeJet(j); jet.current = null; tip.removeFromParent(); };
    }, [obj, man]);
    const own = useRef<THREE.Material | null>(null);
    useEffect(() => () => { MUZZLE_ALT.delete(unit.id); POSTURE.delete(unit.id); own.current?.dispose(); }, [unit.id]);
    const s = useRef({ bolt: 0, paint: 1, spin: 0, clip: '', act: null as THREE.AnimationAction | null, going: false, speed: 0, x: unit.position.x, y: unit.position.y, since: SIM_NOW, shot: unit.aimAt, hit: SIM_NOW, on: [0, 0], now: SIM_NOW });
    useFrame((_, dt) => {
        const m = s.current, was = m.going, gone = SIM_NOW - m.now;
        if (gone > 0) { // where he got to in the last third of a second, in px a tick
            m.now = SIM_NOW;
            m.on = [unit.position.x - m.x, unit.position.y - m.y].map((d, i) => m.on[i] + (d * SIM_MS_PER_TICK / gone - m.on[i]) * Math.min(1, gone / 350));
        }
        const c = man.steady ? Math.hypot(m.on[0], m.on[1]) : unit.vel ? Math.hypot(unit.vel.x, unit.vel.y) : 0;
        m.going = c > (was ? 0.06 : 0.1); // making room for the next man is no walk
        if (was || m.going) m.since = SIM_NOW;
        // How fast he really gets on: at double speed, on ice and uphill his feet keep up
        if (dt > 0) m.speed += (Math.min(140, Math.hypot(unit.position.x - m.x, unit.position.y - m.y) / dt) - m.speed) * Math.min(1, dt * 5);
        m.x = unit.position.x; m.y = unit.position.y;

        const shooting = isShooting(unit), ducks = (unit.suppressedUntil ?? 0) > SIM_NOW || !!unit.escort;
        const clip = man.pick({
            going: m.going, slow: c < 0.36, shooting, ducks, task: unit.task, still: SIM_NOW - m.since,
            charging: (unit.abilityUntil ?? 0) > SIM_NOW / SIM_MS_PER_TICK,
            backwards: m.going && isPointing(unit) && Math.cos(unit.aim! - Math.atan2(unit.vel!.y, unit.vel!.x)) < -0.3,
            throwing: SIM_NOW - (unit.threwAt ?? -1e9) < THROW_MS,
            low: ducks && !(unit.escort && shooting) || unit.orders === 'hold' || !!unit.isEntrenched || !!unit.isInCover || (luck < 0.7 && SIM_NOW - m.since > REST_MS + luck * 1500),
            upright: !!unit.byHand || wadesAt(unit.position.x, unit.position.y),
        });
        const now = actions[clip];
        if (now && (now !== m.act || (clip !== 'Throw' && !now.isRunning()))) { // React's strict mode stops them once behind our back
            now.reset();
            // A squad does not march in step
            now.time = clip === 'Throw' ? 0 : luck * now.getClip().duration;
            const ease = clip === 'Throw' ? 0.05 : Math.max(man.ease[clip] ?? 0.16, man.ease[m.clip] ?? 0); // up again takes as long as down
            now.setLoop(clip === 'Throw' ? THREE.LoopOnce : THREE.LoopRepeat, Infinity).fadeIn(ease).play();
            now.clampWhenFinished = true;
            if (m.act !== now) m.act?.fadeOut(ease);
            m.act = now;
            POSTURE.set(unit.id, { clip, flat: man.flat.has(clip), face: POSTURE.get(unit.id)?.face ?? facingOf(unit) });
            m.clip = group.current.userData.clip = clip;
            const place = (o: THREE.Object3D, [x, y, z]: number[]) => o.position.set(z * scale, y * scale, -x * scale);
            place(muzzle.current, man.muzzle[clip]);
            if (glint.current) place(glint.current, man.glass[clip]);
            MUZZLE_ALT.set(unit.id, man.muzzle[clip][1] * scale);
        }
        if (now && man.pace[clip]) now.timeScale = THREE.MathUtils.clamp(m.speed / scale / man.pace[clip], 0.25, 1.8);
        if (unit.aimAt !== m.shot) { m.shot = unit.aimAt; if (clip !== 'Throw' && flash && !man.nozzle) actions.Kick?.reset().setLoop(THREE.LoopOnce, 1).play(); m.bolt = SIM_NOW + man.lag; }
        if (m.bolt && SIM_NOW >= m.bolt) { m.bolt = 0; actions[man.work[clip]]?.reset().setLoop(THREE.LoopOnce, 1).play(); }
        // Gone to ground among the trees, his side's colour drains out of him
        if (unit.camouflaged ? m.paint > HIDDEN_PAINT : m.paint < 1) {
            m.paint = THREE.MathUtils.clamp(m.paint + (unit.camouflaged ? -dt : dt * 5), HIDDEN_PAINT, 1);
            const mine = own.current ??= withTeamPaint(UNIFORM.clone(), coat);
            mine.userData.paint.value = coat.strength * m.paint;
            mine.userData.rim.value = coat.rim * m.paint;
            obj.traverse((o: any) => { if (o.isSkinnedMesh) o.material = mine; });
        }
        // Flat on the ground he lies on the slope, not across it
        const flat = man.flat.has(clip), lean = tilt.current.rotation;
        if (flat || lean.x || lean.z) {
            const { x: fx, z: fz } = group.current.getWorldDirection(TMP_AHEAD), { x, y: z } = unit.position, k = Math.min(1, dt * 8);
            lean.z += ((flat ? Math.atan2(lift(x + fx * 9, z + fz * 9) - lift(x - fx * 9, z - fz * 9), 18) : 0) - lean.z) * k;
            lean.x += ((flat ? Math.atan2(lift(x + fz * 5, z - fx * 5) - lift(x - fz * 5, z + fx * 5), 10) : 0) - lean.x) * k;
            if (!flat && Math.abs(lean.x) + Math.abs(lean.z) < 0.01) lean.set(0, 0, 0);
        }
        if (glint.current && man.welds) {
            // The arc: a point at the torch, a glare on what he welds. It stutters
            const lit = clip === 'Weld' && Math.random() < 0.86, hot = Math.random();
            glint.current.visible = lit; glint.current.scale.setScalar(5 + 4 * hot);
            if (seam.current) { seam.current.visible = lit; seam.current.scale.setScalar(12 + 12 * hot); seam.current.position.set(unit.aimFar ?? 30, 7, 0); }
            arcMaterial().rotation = hot * 6;
        } else if (glint.current) {
            const wink = shooting || flat ? Math.sin(Math.PI * Math.min(1, ((SIM_NOW + luck * 2400) % 2400) / 260)) : 0;
            glint.current.visible = wink > 0.02 && !unit.camouflaged;
            glint.current.scale.setScalar(7 * wink);
        }
        if (unit.lastHitTime && unit.lastHitTime > m.hit + 450) { m.hit = unit.lastHitTime; actions.Flinch?.reset().setLoop(THREE.LoopOnce, 1).play(); }
        muzzle.current.visible = unit.attackCooldown > (UNIT_CONFIG[unit.type] as any).attackSpeed - flashTicks(unit.type);
        if (barrels) {
            // One stream, not a shot four times a second. The barrels start turning before the first round and run down after the last
            const pours = unit.aimAt !== undefined && SIM_NOW - unit.aimAt < 360;
            m.spin += ((pours || clip === 'Charge' ? SPIN : 0) - m.spin) * Math.min(1, dt * (pours || clip === 'Charge' ? SPIN_UP : SPIN_DOWN));
            barrels.rotation.z += Math.min(m.spin * dt, 0.9);
            muzzle.current.visible = pours && (SIM_NOW + luck * 400) % 90 < 62;
        }
        if (jet.current) {
            // Open while he hits something. Then the pressure goes, and the last of it falls at his feet
            const pours = unit.aimAt !== undefined && SIM_NOW - unit.aimAt < 300, far = Math.max(26, unit.aimFar ?? 60);
            jet.current.reach = pours ? far : jet.current.reach > 12 ? jet.current.reach - dt * 260 : 0;
        }
    });
    return (
        <group ref={tilt}>
            <group ref={group} rotation={[0, Math.PI / 2, 0]} scale={scale}><primitive object={obj} /></group>
            <group ref={muzzle} visible={false}>{!man.nozzle && flash > 0 && <MuzzleFlash size={flash} color={flashColor} />}</group>
            {man.glass.Stand && <sprite ref={glint} visible={false} material={man.welds ? arcMaterial() : glintMaterial()} />}
            {man.welds && <sprite ref={seam} name="arc" visible={false} material={arcMaterial()} />}
        </group>
    );
};

const TMP_AHEAD = new THREE.Vector3();
// A welder's arc: a hard point with rays, blue round the edge
let MAT_ARC: THREE.SpriteMaterial | null = null;
const arcMaterial = () => {
    if (MAT_ARC) return MAT_ARC;
    const c = document.createElement('canvas'), S = c.width = c.height = 64, g = c.getContext('2d')!, halo = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2), rnd = lcg(7);
    halo.addColorStop(0, 'rgba(255,255,255,1)'); halo.addColorStop(0.1, 'rgba(200,226,255,0.75)'); halo.addColorStop(0.3, 'rgba(90,150,255,0.2)'); halo.addColorStop(1, 'rgba(60,110,255,0)');
    g.fillStyle = halo; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(215,234,255,0.8)';
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, l = S * (0.22 + 0.27 * rnd()); g.beginPath(); g.moveTo(S / 2 + Math.cos(a) * l, S / 2 + Math.sin(a) * l); g.lineTo(S / 2 + Math.cos(a + 1.57) * 1.5, S / 2 + Math.sin(a + 1.57) * 1.5); g.lineTo(S / 2 - Math.cos(a + 1.57) * 1.5, S / 2 - Math.sin(a + 1.57) * 1.5); g.fill(); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    return MAT_ARC = new THREE.SpriteMaterial({ map, color: new THREE.Color('#ffffff').multiplyScalar(1.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
};
let MAT_GLINT: THREE.SpriteMaterial | null = null;
const glintMaterial = () => (MAT_GLINT ??= new THREE.SpriteMaterial({ map: puffTexture(), color: new THREE.Color('#dff1ff').multiplyScalar(2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));

// Tank with animated tracks while rolling.
const TANK_GUN = ['Tank_Gun'], CANNON_GUN = ['_Gun_', '_Mid_'];
const TANK_PIVOT: [number, number, number] = [1.45, 0, -0.043]; // the turret ring, in the model's own units
const TankModel = ({ unit, gunYaw }: { unit: Unit, gunYaw?: { current: number } }) => {
    const { scene, animations } = useGLTF(MODEL_URL.tank);
    const lean = leanRig(scene, animations);
    const obj = useTintedClone(MODEL_URL.tank, [{ materials: ['*'], color: teamTint(unit.team), strength: 0.86, camo: 3.2 }], lean.scene);
    useTurret(obj, TANK_GUN, TANK_PIVOT, gunYaw);
    const rolling = !!unit.vel && Math.hypot(unit.vel.x, unit.vel.y) > 0.1;
    const group = useRef<THREE.Group>(null!);
    const { actions } = useAnimations(lean.clips, group);
    useEffect(() => {
        const a = actions['TankArmature|Tank_Forward'];
        if (!a) return;
        // Keep the clip PLAYING even when stationary (paused) — a stopped
        // action reverts the skinned tracks to their coiled bind pose.
        a.play();
        a.paused = !rolling;
    }, [actions, rolling]);
    // The tank GLB faces -X, not +X: its barrel sits on the model's -X side.
    // Unit3D only rotates East by PI, so with no yaw of its own the tank drove
    // gun-backwards on both sides (measured: barrel +5.1 on x from the hull
    // centre while the unit advanced -x). Yaw by PI to put the gun up front.
    return (
        <group ref={group} scale={TANK_SCALE} rotation={[0, Math.PI, 0]}>
            <primitive object={obj} />
        </group>
    );
};

// One shared material: hits land dozens of times a second, and each flash used to
// allocate its own. Faint on purpose, since a unit under fire has to stay visible.
let MAT_HIT_FLASH: THREE.SpriteMaterial | null = null;
const hitFlashMaterial = () => (MAT_HIT_FLASH ??= new THREE.SpriteMaterial({
    map: puffTexture(), color: '#ffc890', transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
}));

// Napalm pool: tongue offsets and heights, denser and taller toward the middle
const NAPALM_TONGUES: [number, number, number][] = [
    [0, 0, 27], [12, 8, 21], [-13, 6, 22], [6, -12, 20], [-9, -12, 21], [25, -3, 16], [-26, -2, 17], [15, 20, 16], [-13, 21, 17], [20, -18, 14], [-21, -17, 14],
];

// The selected unit's reach, laid over the ground it covers. It hangs in the
// unit's own (turned, leaning) frame, so it undoes both before it drapes.
const REACH_SEGS = 72;
const ReachRing = ({ unit, y, r }: { unit: Unit, y: number, r: number }) => {
    const geo = useMemo(() => new THREE.RingGeometry(0.985, 1, REACH_SEGS), []);
    useEffect(() => () => geo.dispose(), [geo]);
    const face = unit.team === Team.WEST ? 1 : -1;
    useEffect(() => {
        const pos = geo.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
            const a = ((i % (REACH_SEGS + 1)) / REACH_SEGS) * Math.PI * 2, k = r - (i <= REACH_SEGS ? 2 : 0);
            const lx = Math.cos(a) * k, lz = Math.sin(a) * k;
            pos.setXYZ(i, lx, y + lift(unit.position.x + lx * face, unit.position.y + lz * face), lz);
        }
        pos.needsUpdate = true;
    });
    return (
        <mesh geometry={geo} frustumCulled={false}>
            <meshBasicMaterial
                color={unit.isOnHill ? '#fbbf24' : '#a3e635'}
                transparent
                opacity={unit.isOnHill ? 0.6 : 0.36}
                toneMapped={false}
                depthWrite={false}
                side={THREE.DoubleSide}
            />
        </mesh>
    );
};

/** How far above the ground a unit is drawn */
const altitudeOf = (unit: Unit): number => {
    if (unit.type === UnitType.AIRBORNE) {
        const lifeTime = SIM_NOW - (unit.spawnTime || 0);
        return lifeTime < 3000 ? 200 * (1 - Math.min(1, lifeTime / 3000)) : 0;
    }
    if (unit.type === UnitType.DRONE) return 25;
    if (unit.type === UnitType.FIGHTER) return 42;
    if (unit.type === UnitType.ZEPPELIN) return ZEPPELIN_ALT + Math.sin(SIM_NOW * 0.0009) * 2.4;
    return unitYOffset(unit);
};

// Units whose looks change only when something happens to them. All the others
// have a part that runs on the clock (a rotor, a blinking lamp, a pilot flame).
const CALM = new Set<UnitType>([
    UnitType.SOLDIER, UnitType.SPECIAL_FORCES, UnitType.AIRBORNE, UnitType.SNIPER, UnitType.FLAMETHROWER, UnitType.ENGINEER, UnitType.MORTAR, UnitType.MEDIC,
    UnitType.TANK, UnitType.ARTILLERY, UnitType.JEEP, UnitType.TRANSPORT, UnitType.APC,
]);
let restless = 0;
// Everything UnitBody and the models in it read off a calm unit while rendering,
// in one string: while it stays the same, React has nothing to do but move the
// unit. Where he looks and points, his clip and his flash run in useFrame.
// Read another field of the unit in there, and it has to be named here.
const looksOf = (u: Unit, focused: boolean, selected: boolean): string => {
    if (!CALM.has(u.type) || focused || selected || u.byHand || u.falling !== undefined
        || (u.type === UnitType.AIRBORNE && SIM_NOW - (u.spawnTime || 0) < 3100)) return 'r' + restless++;
    if (ROLE_OF[u.type]) return [u.lastHitTime && SIM_NOW - u.lastHitTime < 140 ? 1 : 0, u.orders ?? '', u.isEntrenched ? altitudeOf(u) + 1 : 0, u.veterancy ?? 0, u.width, u.height].join(); // the rest runs in Trooper
    const pace = u.vel ? Math.hypot(u.vel.x, u.vel.y) : 0;
    const firing = u.attackCooldown > ((UNIT_CONFIG[u.type] as any).attackSpeed - flashTicks(u.type));
    return [
        pace > 0.36 ? 3 : pace > 0.1 ? 2 : pace > 0.06 ? 1 : 0, // where InfantryModel and TankModel change their minds
        isShooting(u) ? 1 : 0,
        isPointing(u) && u.vel && Math.cos(u.aim! - Math.atan2(u.vel.y, u.vel.x)) < -0.3 ? 1 : 0,
        firing ? u.attackCooldown : '', // recoil
        u.lastHitTime && SIM_NOW - u.lastHitTime < 140 ? 1 : 0,
        u.isInCover ? 1 : 0, u.escort ? 1 : 0, u.orders ?? '', u.isEntrenched ? altitudeOf(u) + 1 : 0, u.veterancy ?? 0, u.colossus ? 1 : 0,
        u.jobX !== undefined ? 1 : 0, u.passengers?.length ?? 0, u.width, u.height,
    ].join();
};

const Unit3D = ({ unit, onCanvasClick, onUnitClick, focused, selected }: { unit: Unit, onCanvasClick: (x: number, y: number) => void, onUnitClick?: (unit: Unit) => void, focused?: boolean, selected?: boolean }) => {
    // Gone over the edge of a chasm: smaller and smaller, end over end
    const fall = unit.falling !== undefined ? Math.min(1, unit.falling / FALL_TICKS) : 0;
    const turn = unit.team === Team.WEST ? 0 : Math.PI;
    const list = (unit.lamedUntil ?? 0) > SIM_NOW ? 0.16 : 0; // a track off: it leans on that side
    return (
        <ClickableGroup
            position={[unit.position.x, lift(unit.position.x, unit.position.y) + altitudeOf(unit), unit.position.y]}
            rotation={fall ? [fall * 1.9, turn, fall * 2.6] : [list, turn, 0]}
            scale={fall ? Math.max(0.02, 1 - fall * fall * 0.55 - fall * 0.42) : 1}
            onCanvasClick={onUnitClick ? () => onUnitClick(unit) : onCanvasClick}
        >
            <UnitBody unit={unit} focused={!!focused} selected={!!selected} looks={looksOf(unit, !!focused, !!selected)} />
        </ClickableGroup>
    );
};

const UnitBody = React.memo(({ unit, focused, selected }: { unit: Unit, focused: boolean, selected: boolean, looks: string }) => {
    const config = UNIT_CONFIG[unit.type] as any;
    const terrainH = lift(unit.position.x, unit.position.y);
    const isHit = !!(unit.lastHitTime && (SIM_NOW - unit.lastHitTime) < 140);
    const yOffset = altitudeOf(unit);

    const color = unit.team === Team.WEST ? config.colorWest : config.colorEast;
    const isWest = unit.team === Team.WEST;
    // An aircraft's heading is a direction on the map, but East's units already
    // stand in a frame turned about. Their models have the nose at -Z.
    const heading = (unit.rotation ?? (isWest ? 0 : Math.PI)) - Math.PI / 2 - (isWest ? 0 : Math.PI);

    // Everything in this group turns with the unit and climbs with its nose up
    // (foot soldiers stay upright). What must not turn stands outside it.
    const hull = useRef<THREE.Group>(null!);
    const gunYaw = useBearing(unit, hull);

    // The muzzle-flash window scales with the weapon's cadence (flashTicks): fast
    // guns strobe, slow guns linger. Recoil rides the same window and the unit's
    // firing signature, so a howitzer heaves where a rifle twitches.
    const fireFx = getFireFx(unit.type);
    const flashWin = flashTicks(unit.type);
    const firing = unit.attackCooldown > (config.attackSpeed - flashWin);
    const recoil = firing ? (unit.attackCooldown - (config.attackSpeed - flashWin)) * 0.11 * fireFx.recoil : 0;

    // Visual cue for Cover
    const opacity = (unit as any).isInCover ? 0.6 : 1.0;
    const transparent = (unit as any).isInCover;
    const matProps = { color, transparent, opacity };

    return (
        <>
            <group ref={hull} name={'hull:' + unit.id}>
                {/* Health bar, team ring and aircraft shadow blob are drawn by
                    <InstancedUnitOverlays> — one draw call each for the whole
                    field instead of ~4 per unit. */}

                {/* Geometry based on Type */}
                {
                    unit.type === UnitType.SOLDIER && (
                        <Suspense fallback={null}><Trooper unit={unit} role="rifleman" flash={0.8} /></Suspense>
                    )
                }
                {
                    unit.type === UnitType.TANK && (
                        <group scale={unit.colossus ? COLOSSUS.scale : 1}>
                            <group position={[-recoil, 0, 0]}>
                                <Suspense fallback={null}>
                                    <TankModel unit={unit} gunYaw={gunYaw} />
                                </Suspense>
                            </group>
                            {/* Muzzle Flash at the barrel tip */}
                            <GunFrame yaw={gunYaw} x={-3.9}>
                                {firing && (
                                    <group position={[37.9, 15, 0]}>
                                        <MuzzleFlash size={4} />
                                    </group>
                                )}
                            </GunFrame>
                        </group>
                    )
                }
                {
                    unit.type === UnitType.LEVIATHAN && (
                        <group>
                            <Leviathan team={unit.team} paint={teamTint(unit.team)} stage={unit.bossStage ?? 0} gunYaw={gunYaw} recoil={recoil * 1.4} />
                            <GunFrame yaw={gunYaw} x={19}>
                                {firing && <><group position={[49, 29, 4.6]}><MuzzleFlash size={8} /></group><group position={[49, 29, -4.6]}><MuzzleFlash size={7} /></group></>}
                            </GunFrame>
                        </group>
                    )
                }
                {unit.type === UnitType.MOLE && <IronMole team={unit.team} paint={teamTint(unit.team)} stage={unit.bossStage ?? 0} dig={unit.dig} tick={SIM_NOW / SIM_MS_PER_TICK} />}
                {unit.type === UnitType.WALKER && <StormWalker team={unit.team} paint={teamTint(unit.team)} stage={unit.bossStage ?? 0} coil={unit.coil} tick={SIM_NOW / SIM_MS_PER_TICK} walked={unit.team === Team.WEST ? unit.position.x : -unit.position.x} />}
                {unit.type === UnitType.ZEPPELIN && <Zeppelin team={unit.team} paint={teamTint(unit.team)} stage={unit.bossStage ?? 0} seed={unit.id.charCodeAt(0)} />}
                {
                    unit.type === UnitType.GUNBOAT && (
                        <group position={[0, 1.5 + Math.sin(Date.now() * 0.0022 + unit.position.x) * 0.7, 0]} rotation={[Math.sin(Date.now() * 0.0017 + unit.position.y) * 0.03, 0, 0]}>
                            <Suspense fallback={null}>
                                <StaticModel url={MODEL_URL.gunboat} targetLen={36} axis="x" yaw={0} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.6 }]} />
                            </Suspense>
                            {/* Team pennant — the textured hull resists tinting, so fly the colors */}
                            <group position={[-13, 13, 0]}>
                                <mesh>
                                    <cylinderGeometry args={[0.3, 0.3, 10]} />
                                    <meshStandardMaterial color="#57534e" />
                                </mesh>
                                <mesh position={[2.6, 3.4, 0]} rotation={[0, Math.sin(Date.now() * 0.003) * 0.25, 0]}>
                                    <boxGeometry args={[5, 3.2, 0.3]} />
                                    <meshStandardMaterial color={isWest ? '#3b82f6' : eastColor('#ef4444')} emissive={isWest ? '#3b82f6' : eastColor('#ef4444')} emissiveIntensity={0.3} side={THREE.DoubleSide} />
                                </mesh>
                            </group>
                            {firing && (
                                <group position={[20, 10, 0]}>
                                    <MuzzleFlash size={3} />
                                </group>
                            )}
                            {/* Wake foam */}
                            <mesh position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                                <ringGeometry args={[16, 19, 20]} />
                                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.18 + 0.08 * Math.sin(Date.now() * 0.003)} depthWrite={false} />
                            </mesh>
                        </group>
                    )
                }
                {
                    unit.type === UnitType.TESLA && (
                        <group>
                            {/* Emitter crown (GLB); the arc FX below sit above its spikes */}
                            <Suspense fallback={null}>
                                <StaticModel url={MODEL_URL.tesla} targetLen={34} axis="x" yaw={0} tints={emplacementTint(unit.team)} />
                            </Suspense>
                            {/* Charge core sitting in the crown */}
                            <mesh position={[0, 30, 0]} castShadow>
                                <sphereGeometry args={[5, 16, 16]} />
                                <meshStandardMaterial color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={2.6} />
                            </mesh>
                            {/* Orbiting charge sparks */}
                            <group position={[0, 30, 0]} rotation={[0, Date.now() * 0.008, 0]}>
                                {[0, Math.PI].map((a, i) => (
                                    <mesh key={i} position={[Math.cos(a) * 7.5, Math.sin(Date.now() * 0.01 + a) * 2, Math.sin(a) * 7.5]}>
                                        <sphereGeometry args={[0.9, 6, 6]} />
                                        <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
                                    </mesh>
                                ))}
                            </group>
                            {/* Stray arc crackling down the coil, flickers in and out */}
                            {Math.sin(Date.now() * 0.017) > 0.55 && (
                                <mesh position={[3.5, 23, 3.5]} rotation={[0.5, Date.now() * 0.02 % (Math.PI * 2), 0.9]}>
                                    <cylinderGeometry args={[0.25, 0.25, 14]} />
                                    <meshBasicMaterial color="#bae6fd" toneMapped={false} transparent opacity={0.85} />
                                </mesh>
                            )}
                            {/* Pulsing charge glow on the ground */}
                            <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={1 + 0.12 * Math.sin(Date.now() * 0.005)}>
                                <ringGeometry args={[16, 19, 28]} />
                                <meshBasicMaterial color="#0ea5e9" transparent opacity={0.16 + 0.1 * Math.sin(Date.now() * 0.005)} toneMapped={false} depthWrite={false} />
                            </mesh>
                        </group>
                    )
                }
                {
                    unit.type === UnitType.ARTILLERY && (
                        <group>
                            {/* Towed gun (GLB), rolled back along its firing line by recoil */}
                            <group position={[-recoil, 0, 0]}>
                                <Suspense fallback={null}>
                                    <StaticModel url={MODEL_URL.artillery} targetLen={42} axis="z" yaw={-Math.PI / 2} tints={emplacementTint(unit.team)} gunNodes={CANNON_GUN} gunYaw={gunYaw} />
                                </Suspense>
                            </group>
                            <GunFrame yaw={gunYaw}>
                                {firing && (
                                    <group position={[30, 26, 0]}>
                                        <MuzzleFlash size={7} />
                                    </group>
                                )}
                            </GunFrame>
                        </group>
                    )
                }

                {
                    unit.type === UnitType.SPECIAL_FORCES && (
                        <Suspense fallback={null}><Trooper unit={unit} role="commando" flash={1.7} /></Suspense>
                    )
                }

                {
                    (unit.type === UnitType.AIRBORNE) && (
                        <group>
                            <Suspense fallback={null}>
                                <InfantryModel unit={unit} />
                            </Suspense>
                            {firing && (
                                <group position={[10, 12, 1]}>
                                    <MuzzleFlash size={0.8} />
                                </group>
                            )}

                            {/* Parachute Check */}
                            {(SIM_NOW - (unit.spawnTime || 0) < 3000) && (
                                <group position={[0, 40, 0]}>
                                    <mesh position={[0, 5, 0]}>
                                        <sphereGeometry args={[15, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                                        <meshStandardMaterial color="white" side={THREE.DoubleSide} />
                                    </mesh>
                                    {/* Lines */}
                                    <mesh position={[-10, 0, 0]} rotation={[0, 0, -0.2]}>
                                        <cylinderGeometry args={[0.2, 0.2, 20]} />
                                        <meshBasicMaterial color="white" />
                                    </mesh>
                                    <mesh position={[10, 0, 0]} rotation={[0, 0, 0.2]}>
                                        <cylinderGeometry args={[0.2, 0.2, 20]} />
                                        <meshBasicMaterial color="white" />
                                    </mesh>
                                </group>
                            )}
                        </group>
                    )
                }

                {
                    unit.type === UnitType.ANTI_AIR && (
                        <group>
                            <Suspense fallback={null}>
                                <StaticModel url={MODEL_URL.antiair} targetLen={30} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.8, camo: 2.6 }]} />
                            </Suspense>
                            {firing && (
                                <group position={[8, 26, 0]} rotation={[0, 0, Math.PI / 4]}>
                                    <MuzzleFlash size={3} color={fireFx.flashColor} />
                                </group>
                            )}
                            {/* Spinning search radar */}
                            <group position={[0, 30, -8]}>
                                <mesh>
                                    <cylinderGeometry args={[0.8, 0.8, 6]} />
                                    <meshStandardMaterial color="#52525b" />
                                </mesh>
                                <group position={[0, 4, 0]} rotation={[0, Date.now() * 0.004, 0]}>
                                    <mesh rotation={[0, 0, Math.PI / 2]}>
                                        <boxGeometry args={[1.5, 12, 4]} />
                                        <meshStandardMaterial color="#71717a" />
                                    </mesh>
                                </group>
                            </group>
                        </group>
                    )
                }

                {
                    unit.type === UnitType.DRONE && (
                        <group>
                            <Suspense fallback={null}>
                                <StaticModel url={MODEL_URL.drone} targetLen={18} tints={[{ materials: ['ColourPalette'], color: teamTint(unit.team), strength: 0.35 }]} spinNodes={['Rotor']} />
                            </Suspense>
                            {/* Blinking status LED */}
                            <mesh position={[0, 6, 0]}>
                                <sphereGeometry args={[1, 8, 8]} />
                                <meshBasicMaterial color={Math.floor(Date.now() / 400) % 2 === 0 ? '#ef4444' : '#450a0a'} toneMapped={false} />
                            </mesh>
                        </group>
                    )
                }

                {
                    unit.type === UnitType.MINE_PERSONAL && (
                        <mesh position={[0, 1, 0]}>
                            <cylinderGeometry args={[3, 3, 2]} />
                            <meshStandardMaterial color="black" />
                            {/* Armed indicator LED */}
                            <mesh position={[0, 1.3, 0]}>
                                <sphereGeometry args={[0.6, 6, 6]} />
                                <meshBasicMaterial color={Date.now() % 1400 < 140 ? '#ef4444' : '#450a0a'} toneMapped={Date.now() % 1400 >= 140} />
                            </mesh>
                        </mesh>
                    )
                }
                {
                    unit.type === UnitType.MINE_TANK && (
                        <mesh position={[0, 1, 0]}>
                            <cylinderGeometry args={[5, 5, 3]} />
                            <meshStandardMaterial color="#222" />
                            <mesh position={[0, 1.8, 0]}>
                                <sphereGeometry args={[0.8, 6, 6]} />
                                <meshBasicMaterial color={Date.now() % 1400 < 140 ? '#ef4444' : '#450a0a'} toneMapped={Date.now() % 1400 >= 140} />
                            </mesh>
                        </mesh>
                    )
                }

                {
                    unit.type === UnitType.HELICOPTER && (
                        <group position={[0, 15, 0]} rotation={[0, heading, 0]}>
                            <group position={[0, -12, 0]} rotation={[0, Math.PI, 0]}>
                                <Suspense fallback={null}>
                                    <StaticModel url={MODEL_URL.helicopter} targetLen={38} axis="x" yaw={0} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.86, camo: 3.2 }]} />
                                </Suspense>
                            </group>
                            {/* Rotor blur disc (the model's rotor is static), on the model's hub */}
                            <group position={[0, -1.4, 0]} rotation={[0, (Date.now() / 40), 0]}>
                                <mesh>
                                    <boxGeometry args={[38, 0.4, 2.2]} />
                                    <meshStandardMaterial color="#111" />
                                </mesh>
                                <mesh rotation={[0, Math.PI / 2, 0]}>
                                    <boxGeometry args={[38, 0.4, 2.2]} />
                                    <meshStandardMaterial color="#111" />
                                </mesh>
                            </group>
                            <mesh position={[0, -1.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                                <circleGeometry args={[19, 24]} />
                                <meshBasicMaterial color="#94a3b8" transparent opacity={0.13} side={THREE.DoubleSide} forceSinglePass depthWrite={false} />
                            </mesh>

                            {/* Muzzle Flashes (Missiles/Guns) */}
                            {firing && (
                                <group>
                                    <group position={[6, -2, -4]} rotation={[0, Math.PI / 2, 0]}><MuzzleFlash size={2} /></group>
                                    <group position={[-6, -2, -4]} rotation={[0, Math.PI / 2, 0]}><MuzzleFlash size={2} /></group>
                                </group>
                            )}
                        </group>
                    )
                }
                {
                    unit.type === UnitType.SNIPER && (
                        // A pale crack, not a fireball: his tells are the dust it lifts and the glint of his scope
                        <Suspense fallback={null}><Trooper unit={unit} role="sniper" flash={1.5} flashColor={fireFx.flashColor} /></Suspense>
                    )
                }

                {
                    unit.type === UnitType.NAPALM && (
                        <group>
                            {/* A burning sheet: scorched ground under a scatter of tongues */}
                            <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                                <circleGeometry args={[44, 32]} />
                                <meshBasicMaterial color="#1a0d06" opacity={0.6} transparent depthWrite={false} />
                            </mesh>
                            {NAPALM_TONGUES.map(([x, z, s], i) => <Flame key={i} position={[x, 0, z]} size={s} />)}
                        </group>
                    )
                }

                {unit.type === UnitType.FLAMETHROWER && <Suspense fallback={null}><Trooper unit={unit} role="flamer" /></Suspense>}

                {unit.type === UnitType.MEDIC && <Suspense fallback={null}><Trooper unit={unit} role="medic" flash={0} /></Suspense>}

                {unit.type === UnitType.ENGINEER && <Suspense fallback={null}><Trooper unit={unit} role="engineer" flash={0} /></Suspense>}

                {/* MORTAR — crewman kneeling beside an angled tube on a baseplate */}
                {unit.type === UnitType.MORTAR && (
                    <group>
                        {/* Crewman */}
                        <group position={[-5, 0, 0]}>
                            <Suspense fallback={null}>
                                <InfantryModel unit={unit} />
                            </Suspense>
                        </group>
                        {/* Mortar tube on baseplate, angled forward */}
                        <group position={[5, 0, 0]}>
                            <mesh position={[0, 0.8, 0]}>
                                <cylinderGeometry args={[4.2, 4.6, 1.4, 10]} />
                                <meshStandardMaterial color="#292524" />
                            </mesh>
                            <mesh position={[2.5, 6.5, 0]} rotation={[0, 0, -Math.PI / 3.4]} castShadow>
                                <cylinderGeometry args={[1.5, 1.9, 15, 10]} />
                                <meshStandardMaterial color="#3f3f46" />
                            </mesh>
                            {/* Bipod */}
                            <mesh position={[-1.5, 4, 1.6]} rotation={[0.35, 0, 0.3]}>
                                <cylinderGeometry args={[0.35, 0.35, 8]} />
                                <meshStandardMaterial color="#52525b" />
                            </mesh>
                            <mesh position={[-1.5, 4, -1.6]} rotation={[-0.35, 0, 0.3]}>
                                <cylinderGeometry args={[0.35, 0.35, 8]} />
                                <meshStandardMaterial color="#52525b" />
                            </mesh>
                            {firing && (
                                <group position={[7, 13, 0]} rotation={[0, 0, Math.PI / 5]}>
                                    <MuzzleFlash size={2.2} />
                                </group>
                            )}
                        </group>
                    </group>
                )}

                {/* JEEP — fast recon 4x4 with roll cage and mounted MG */}
                {unit.type === UnitType.JEEP && (
                    <group>
                        <Suspense fallback={null}>
                            <StaticModel url={MODEL_URL.jeep} targetLen={28} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.86, camo: 3.2 }]} />
                        </Suspense>
                        {firing && (
                            <group position={[12, 14, 0]}>
                                <MuzzleFlash size={1.2} />
                            </group>
                        )}
                        {/* Rider pip: the jeep's single seat, same cue as the truck's */}
                        {(unit.passengers?.length || 0) > 0 && (
                            <mesh position={[-2, 15.5, 0]}>
                                <sphereGeometry args={[1.3, 6, 6]} />
                                <meshBasicMaterial color="#fbbf24" toneMapped={false} />
                            </mesh>
                        )}
                    </group>
                )}

                {/* TRANSPORT — canvas-topped troop truck; pips show riders aboard */}
                {unit.type === UnitType.TRANSPORT && (
                    <group>
                        <Suspense fallback={null}>
                            <StaticModel url={MODEL_URL.truck} targetLen={40} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.86, camo: 3.2 }]} />
                        </Suspense>
                        {/* Passenger pips over the canvas */}
                        {Array.from({ length: unit.passengers?.length || 0 }).map((_, i) => (
                            <mesh key={i} position={[-14 + (i % 6) * 4, 21.5, 0]}>
                                <sphereGeometry args={[1.3, 6, 6]} />
                                <meshBasicMaterial color="#fbbf24" toneMapped={false} />
                            </mesh>
                        ))}
                    </group>
                )}

                {/* FIGHTER — swept-wing jet at altitude */}
                {unit.type === UnitType.FIGHTER && (
                    <group rotation={[0, heading, 0]}>
                        <group position={[0, -4, 0]}>
                            <Suspense fallback={null}>
                                <StaticModel url={MODEL_URL.fighter} targetLen={30} axis="z" yaw={Math.PI} tints={[{ materials: ['mat21'], color: teamTint(unit.team), strength: 0.8, camo: 0.5 }]} />
                            </Suspense>
                        </group>
                        {/* Afterburner glow */}
                        <mesh position={[0, 0, 13]}>
                            <sphereGeometry args={[1.8, 8, 8]} />
                            <meshBasicMaterial color="#fb923c" toneMapped={false} />
                        </mesh>
                        {firing && (
                            <group position={[0, -1.5, -14]} rotation={[0, Math.PI / 2, 0]}>
                                <MuzzleFlash size={1.5} />
                            </group>
                        )}
                    </group>
                )}

                {/* APC — boxy armored carrier */}
                {unit.type === UnitType.APC && (
                    <group>
                        <Suspense fallback={null}>
                            <StaticModel url={MODEL_URL.apc} targetLen={42} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.86, camo: 3.2 }]} />
                        </Suspense>
                        {firing && (
                            <group position={[22, 14, 0]}>
                                <MuzzleFlash size={1.5} />
                            </group>
                        )}
                    </group>
                )}

                {/* BUNKER — concrete fortification */}
                {unit.type === UnitType.BUNKER && (() => {
                    // Under construction: the structure rises out of the ground over
                    // the build time, wrapped in scaffolding, with no gun yet.
                    const building = !!unit.buildUntil && SIM_NOW < unit.buildUntil;
                    const progress = building
                        ? Math.max(0.08, 1 - (unit.buildUntil! - SIM_NOW) / BUNKER_BUILD_MS)
                        : 1;
                    const manned = Math.min(unit.garrison || 0, BUNKER_GARRISON_MAX);
                    return (
                    <group scale={[1, progress, 1]}>
                        {building && (
                            <group>
                                {/* Scaffold poles + a hazard banner, so a site reads as a site */}
                                {([[-17, -15], [17, -15], [-17, 15], [17, 15]] as const).map(([sx, sz], i) => (
                                    <mesh key={i} position={[sx, 11 / progress * 0.5, sz]} scale={[1, 1 / Math.max(progress, 0.08), 1]}>
                                        <cylinderGeometry args={[0.5, 0.5, 22]} />
                                        <meshStandardMaterial color="#a16207" roughness={0.9} />
                                    </mesh>
                                ))}
                                <mesh position={[0, 20 / Math.max(progress, 0.08), 0]} scale={[1, 1 / Math.max(progress, 0.08), 1]}>
                                    <boxGeometry args={[30, 2, 1]} />
                                    <meshBasicMaterial color="#fbbf24" toneMapped={false} />
                                </mesh>
                            </group>
                        )}
                        {/* Garrison pips: one per soldier manning a firing slit */}
                        {!building && manned > 0 && Array.from({ length: manned }).map((_, i) => (
                            <mesh key={`g${i}`} position={[-9 + i * 6, 16.5 / progress, 12]}>
                                <boxGeometry args={[3.6, 1.6, 1.6]} />
                                <meshBasicMaterial color={isWest ? '#60a5fa' : eastColor('#f87171')} toneMapped={false} />
                            </mesh>
                        ))}
                        {/* Occupancy readout, e.g. "2/4" — the strongpoints' cached-sprite
                            label, so a bunker's capacity reads at a glance like a house's */}
                        {!building && (() => {
                            const m = labelMaterial(`${manned}/${BUNKER_GARRISON_MAX}`, isWest ? '#60a5fa' : eastColor('#f87171'));
                            return <sprite position={[0, 34, 0]} scale={[m.userData.w, m.userData.h, 1]} material={m} />;
                        })()}
                        {/* Emplacement (GLB): the gun the garrison mans */}
                        <Suspense fallback={null}>
                            <StaticModel url={MODEL_URL.bunker} targetLen={46} axis="z" yaw={-Math.PI / 2} tints={emplacementTint(unit.team)} gunNodes={CANNON_GUN} gunYaw={gunYaw} />
                        </Suspense>
                        {/* Radio mast with blinking tip */}
                        <mesh position={[-13, 22, 9]}>
                            <cylinderGeometry args={[0.35, 0.5, 14]} />
                            <meshStandardMaterial color="#1f2937" />
                        </mesh>
                        <mesh position={[-13, 29.5, 9]}>
                            <sphereGeometry args={[0.9, 6, 6]} />
                            <meshBasicMaterial color="#f87171" toneMapped={false} transparent opacity={0.35 + 0.65 * Math.abs(Math.sin(Date.now() * 0.004))} />
                        </mesh>
                        {/* Team flag on a corner pole */}
                        <group position={[-13, 20, -12]}>
                            <mesh>
                                <cylinderGeometry args={[0.4, 0.4, 16]} />
                                <meshStandardMaterial color="#57534e" />
                            </mesh>
                            <mesh position={[3.5, 5.5, 0]} rotation={[0, Math.sin(Date.now() * 0.003) * 0.25, 0]}>
                                <boxGeometry args={[7, 4.5, 0.4]} />
                                <meshStandardMaterial color={isWest ? '#3b82f6' : eastColor('#ef4444')} emissive={isWest ? '#3b82f6' : eastColor('#ef4444')} emissiveIntensity={0.25} side={THREE.DoubleSide} />
                            </mesh>
                        </group>
                        {/* Sandbag perimeter guarding the firing arc */}
                        {([[22, -14], [24, -7], [25, 0], [24, 7], [22, 14], [14, -18], [14, 18]] as const).map(([sx, sz], i) => (
                            <group key={i} position={[sx, 0, sz]} rotation={[0, (i * 37) % 7 * 0.15, 0]}>
                                <mesh position={[0, 2.2, 0]} scale={[1, 0.55, 0.8]} castShadow>
                                    <sphereGeometry args={[4.2, 8, 6]} />
                                    <meshStandardMaterial color="#7c6142" roughness={1} />
                                </mesh>
                                <mesh position={[0.8, 5, 0]} scale={[0.85, 0.5, 0.7]} castShadow>
                                    <sphereGeometry args={[4.2, 8, 6]} />
                                    <meshStandardMaterial color="#6b5238" roughness={1} />
                                </mesh>
                            </group>
                        ))}
                        <GunFrame yaw={gunYaw}>
                            {!building && firing && (
                                <group position={[26, 17, 0]}>
                                    <MuzzleFlash size={2} />
                                </group>
                            )}
                        </GunFrame>
                    </group>
                    );
                })()}

            </group>
            <group>
                {/* Hit flash: a brief additive bloom over the hull. This used to
                    be a solid red box at 45% opacity, which swallowed the unit
                    whole every time it was shot. */}
                {isHit && !isBoss(unit.type) && (
                    // A man flinches (Trooper); at the size a hull needs, the glow hid him altogether
                    <sprite position={[0, POSTURE.get(unit.id)?.flat ? 4 : 11, 0]} scale={ROLE_OF[unit.type] ? 11 : unit.width * 1.3 + 8} material={hitFlashMaterial()} />
                )}

                {/* Focus-fire marker: spinning red diamond + pulsing ground ring */}
                {focused && (
                    <group>
                        <group position={[0, (unit.height || 16) + 30, 0]} rotation={[0, Date.now() * 0.006, 0]}>
                            <mesh>
                                <octahedronGeometry args={[4.5]} />
                                <meshBasicMaterial color="#ef4444" toneMapped={false} />
                            </mesh>
                        </group>
                        <mesh
                            position={[0, -yOffset + 0.7, 0]}
                            rotation={[-Math.PI / 2, 0, 0]}
                            scale={(1 + 0.15 * Math.sin(Date.now() * 0.012)) * (unit.width * 0.9 + 10)}
                        >
                            <ringGeometry args={[0.8, 1, 24]} />
                            <meshBasicMaterial color="#ef4444" transparent opacity={0.8} toneMapped={false} depthWrite={false} />
                        </mesh>
                    </group>
                )}

                {/* Selection ring + per-unit order indicator */}
                {selected && (
                    <mesh
                        position={[0, -yOffset + 0.6, 0]}
                        rotation={[-Math.PI / 2, 0, 0]}
                        scale={unit.width * 0.9 + 8}
                    >
                        <ringGeometry args={[0.82, 1, 24]} />
                        <meshBasicMaterial color="#a3e635" transparent opacity={0.9} toneMapped={false} depthWrite={false} />
                    </mesh>
                )}
                {/* Reach: the range you are actually buying. Range was invisible —
                    you could not see that a sniper out-ranges a tank, nor that the
                    hill a unit is standing on is lengthening its reach right now
                    (HILL_RANGE_BONUS), which is the whole reason to take the hill. */}
                {selected && (config.range || 0) > 0 && (
                    <ReachRing unit={unit} y={-yOffset - terrainH + 0.6} r={config.range * (unit.isOnHill ? HILL_RANGE_BONUS : 1)} />
                )}
                {/* Per-unit order badge: a shape you can read at a glance, not just
                    a coloured dot. A chevron points the way the unit is ordered to
                    move (forward = advance, back = fall back); a diamond means hold.
                    A dark backing plate keeps it legible against any terrain. */}
                {unit.orders && (() => {
                    const oc = unit.orders === 'advance' ? '#22c55e' : unit.orders === 'hold' ? '#f59e0b' : '#ef4444';
                    const oy = (unit.height || 16) + 17;
                    if (unit.orders === 'hold') {
                        // Pause symbol — two upright bars — reads as "stop here".
                        return (
                            <group position={[0, oy, 0]}>
                                {[-1.4, 1.4].map((dx, i) => (
                                    <mesh key={i} position={[dx, 0, 0]}>
                                        <boxGeometry args={[1.5, 5.4, 1.5]} />
                                        <meshBasicMaterial color={oc} toneMapped={false} />
                                    </mesh>
                                ))}
                            </group>
                        );
                    }
                    // advance / retreat → a chevron pointing where it's headed
                    // (+X is forward for both sides: East stands in a frame turned about)
                    return (
                        <mesh position={[0, oy, 0]} rotation={[0, 0, unit.orders === 'advance' ? -Math.PI / 2 : Math.PI / 2]}>
                            <coneGeometry args={[2.8, 6, 4]} />
                            <meshBasicMaterial color={oc} toneMapped={false} />
                        </mesh>
                    );
                })()}
                {/* Foxhole: dug-in ground ring + sandbag parapet facing the enemy */}
                {unit.isEntrenched && (
                    <group position={[0, -yOffset, 0]}>
                        <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                            <ringGeometry args={[unit.width * 0.55, unit.width * 0.55 + 4, 16]} />
                            <meshBasicMaterial color="#44403c" transparent opacity={0.85} depthWrite={false} />
                        </mesh>
                        {[-0.55, 0, 0.55].map((a, i) => (
                            <mesh
                                key={i}
                                position={[
                                    Math.cos(a) * (unit.width * 0.55 + 4), // +X is forward for both sides
                                    2.2,
                                    Math.sin(a) * (unit.width * 0.55 + 4),
                                ]}
                                castShadow
                            >
                                <sphereGeometry args={[3, 6, 5]} />
                                <meshStandardMaterial color="#7c6f43" roughness={1} />
                            </mesh>
                        ))}
                    </group>
                )}

                {/* Veteran stars */}
                {(unit.veterancy || 0) > 0 && (
                    <group position={[0, unit.height + 10, 0]}>
                        {Array.from({ length: unit.veterancy || 0 }).map((_, i) => (
                            <mesh key={i} position={[(i - ((unit.veterancy || 0) - 1) / 2) * 5, 0, 0]}>
                                <sphereGeometry args={[1.6, 5, 4]} />
                                <meshBasicMaterial color="#fbbf24" />
                            </mesh>
                        ))}
                    </group>
                )}

            </group>
        </>
    );
});

// Smoke screen: a slowly-churning clump of soft grey billows. Deterministic
// per-zone layout (seeded by id) so puffs don't jump between frames.
const SmokeCloud3D = ({ smoke }: { smoke: SmokeZone }) => {
    const puffs = useMemo(() => {
        let seed = 0;
        for (let i = 0; i < smoke.id.length; i++) seed = (seed * 31 + smoke.id.charCodeAt(i)) % 100000;
        const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        return Array.from({ length: 9 }, () => ({
            a: rnd() * Math.PI * 2,
            d: rnd() * smoke.radius * 0.75,
            r: 13 + rnd() * 11,
            h: 6 + rnd() * 14,
            spin: 0.2 + rnd() * 0.5,
            phase: rnd() * Math.PI * 2,
            light: rnd() > 0.5,
        }));
    }, [smoke.id, smoke.radius]);
    // Roll in over ~1.5s, thin out over the last ~2.5s
    const age = smoke.maxLife - smoke.life;
    const fade = Math.min(1, age / 90) * Math.min(1, smoke.life / 150);
    if (fade <= 0) return null;
    const t = Date.now() * 0.001;
    return (
        <group position={[smoke.x, lift(smoke.x, smoke.y), smoke.y]}>
            {puffs.map((p, i) => {
                const drift = p.a + t * 0.05 * p.spin;
                return (
                    <mesh
                        key={i}
                        position={[Math.cos(drift) * p.d, p.h + Math.sin(t * p.spin + p.phase) * 2, Math.sin(drift) * p.d]}
                        scale={fade * (1 + 0.08 * Math.sin(t * 1.7 + p.phase))}
                    >
                        <sphereGeometry args={[p.r, 8, 6]} />
                        <meshStandardMaterial color={smoke.dark ? (p.light ? '#3b3430' : '#1c1917') : p.light ? '#d6d3d1' : '#a8a29e'} transparent opacity={(smoke.dark ? 0.72 : 0.55) * fade} depthWrite={false} roughness={1} />
                    </mesh>
                );
            })}
        </group>
    );
};

// To and from the airship: how far above the usual 15 a round is by now
const climbOf = (p: Projectile) => p.flightDist && (p.altFrom || p.altTo) ? (p.altFrom ?? 15) - 15 + ((p.altTo ?? 15) - (p.altFrom ?? 15)) * Math.min(1, p.distanceTraveled / p.flightDist) : 0;
const Projectile3D = ({ proj }: { proj: Projectile }) => {
    if (proj.isMissile) {
        const angle = -Math.atan2(proj.velocity.y, proj.velocity.x);
        return (
            <group position={[proj.position.x, 15 + climbOf(proj) + liftAt(proj.position.x, proj.position.y, 15), proj.position.y]} rotation={[0, angle, 0]}>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[2, 2, 12]} />
                    <meshStandardMaterial color="#cbd5e1" />
                </mesh>
                <mesh position={[-5, 0, 0]} rotation={[0, 0, Math.PI / 2]}> {/* Trail/Fins */}
                    <boxGeometry args={[4, 8, 1]} />
                    <meshStandardMaterial color="#94a3b8" />
                </mesh>
                {/* Engine Glow (emissive + bloom instead of a point light) */}
                <mesh position={[-7, 0, 0]}>
                    <sphereGeometry args={[1.6, 6, 6]} />
                    <meshBasicMaterial color="#fb923c" toneMapped={false} />
                </mesh>
            </group>
        );
    }
    return (
        <mesh position={[proj.position.x, 15, proj.position.y]}>
            <sphereGeometry args={[3, 8, 8]} />
            <meshStandardMaterial color={proj.targetType === 'air' ? '#f43f5e' : '#fbbf24'} emissive="#fbbf24" emissiveIntensity={2} />
        </mesh>
    );
};

// -- Instanced rendering for high-count entities --
// Regular particles and projectiles are drawn via a single InstancedMesh each,
// updated imperatively in useFrame. Special cases (beams, text, decals, missiles)
// stay as individual components — they are rare.

const isSpecialParticle = (p: Particle) => !!(p.isFireball || p.targetPos || p.text || p.isGroundDecal || p.isBolt || p.isMeteor || p.isSatchel || p.isCorpse || p.isShockwave || p.isSkid);

// Light thrown on the ground by something far too bright, painted instead of
// lit. No real light may come and go during a battle: three.js builds the number
// of lights into every shader, so one appearing recompiles them all. Taking the
// centre flag used to do that, and froze the picture for seconds on a laptop.
const GEO_GLOW = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const GroundGlow = ({ radius, color, opacity }: { radius: number, color: string, opacity: number }) => (
    <mesh geometry={GEO_GLOW} position={[0, 1.2, 0]} scale={radius}>
        <meshBasicMaterial map={puffTexture()} color={color} transparent opacity={opacity} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
);

// Jagged vertical lightning bolt from the sky to a strike point
const LightningBolt = ({ p }: { p: Particle }) => {
    // Random jag offsets, stable for this bolt's lifetime
    const segments = useMemo(() => {
        const segs: { x: number, z: number, y: number, h: number }[] = [];
        const SEG_COUNT = 6;
        const TOP = 380;
        let ox = 0, oz = 0;
        for (let i = 0; i < SEG_COUNT; i++) {
            const h = TOP / SEG_COUNT;
            segs.push({ x: ox, z: oz, y: TOP - h * (i + 0.5), h: h + 6 });
            ox += (Math.random() - 0.5) * 26;
            oz += (Math.random() - 0.5) * 16;
        }
        return segs;
    }, []);

    const flicker = p.life % 4 < 2 ? 1 : 0.4;
    return (
        <group position={[p.position.x, lift(p.position.x, p.position.y), p.position.y]}>
            {segments.map((s, i) => (
                <mesh key={i} position={[s.x, s.y, s.z]}>
                    <cylinderGeometry args={[1.4, 1.4, s.h, 5]} />
                    <meshBasicMaterial color={p.color} toneMapped={false} transparent opacity={flicker * Math.min(1, p.life / 6)} />
                </mesh>
            ))}
            <GroundGlow radius={150} color="#bae6fd" opacity={0.75 * flicker} />
        </group>
    );
};


// ── Instanced alpha ───────────────────────────────────────────────────────────
// Three has no per-instance opacity, so alpha comes in as an instanced
// attribute the shader multiplies into the fragment. Used by the ground flats
// (scorch decals, crater rims, tread marks), the unit overlays and particles.
// NOTE: every patch here composes onto whatever onBeforeCompile is already set
// (see withBillboard) — assigning it outright would silently drop the others.
const withInstanceAlpha = <T extends THREE.Material>(mat: T): T => {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
        prev?.call(mat, shader, renderer);
        shader.vertexShader = 'attribute float aAlpha;\nvarying float vAlpha;\n' +
            shader.vertexShader.replace('void main() {', 'void main() {\n\tvAlpha = aAlpha;');
        shader.fragmentShader = 'varying float vAlpha;\n' +
            shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= vAlpha;');
    };
    return mat;
};

const MAX_PARTICLE_INSTANCES = 2048;
// Particles were unit cubes: smoke, dust and fire all read as tumbling boxes.
// They are camera-facing quads now, textured with a soft puff and faded by a
// per-instance alpha (the old code could only fade by shrinking). Still ONE
// instanced draw call — the billboard is a vertex-shader patch, not CPU work.
const INST_PARTICLE_GEO = new THREE.PlaneGeometry(1, 1);
const puffTexture = (() => {
    let tex: THREE.CanvasTexture | null | undefined;
    return (): THREE.CanvasTexture | null => {
        if (tex !== undefined) return tex;
        tex = null;
        if (typeof document !== 'undefined') {
            const S = 64;
            const cv = document.createElement('canvas');
            cv.width = S; cv.height = S;
            const ctx = cv.getContext('2d');
            if (ctx) {
                const rnd = lcg(9081);
                // A few overlapping soft lobes: a perfect circle reads as a
                // bubble, a lumpy one reads as smoke
                for (let i = 0; i < 5; i++) {
                    const cx = S / 2 + (rnd() - 0.5) * S * 0.22;
                    const cy = S / 2 + (rnd() - 0.5) * S * 0.22;
                    const r = S * (0.3 + rnd() * 0.16);
                    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                    g.addColorStop(0, 'rgba(255,255,255,0.5)');
                    g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
                    g.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.fillStyle = g;
                    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
                }
                tex = new THREE.CanvasTexture(cv);
                tex.colorSpace = THREE.SRGBColorSpace;
            }
        }
        return tex;
    };
})();
// Camera-facing billboard for an InstancedMesh: keep the instance's translation
// and uniform scale, drop its rotation, and offset in view space.
const withBillboard = <T extends THREE.Material>(mat: T): T => {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
        prev?.call(mat, shader, renderer);
        shader.vertexShader = shader.vertexShader
            .replace('#include <begin_vertex>', `
                vec4 iOrigin = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                float iScale = length(instanceMatrix[0].xyz);
                vec4 mvPosition = iOrigin;
                mvPosition.xy += position.xy * iScale;
                vec3 transformed = vec3(position);
            `)
            .replace('#include <project_vertex>', 'gl_Position = projectionMatrix * mvPosition;');
    };
    mat.customProgramCacheKey = () => 'billboard';
    return mat;
};
// An alpha past 2 says: this one is a cross (what a medic sends). Goes on top of withInstanceAlpha
const withCrosses = <T extends THREE.Material>(mat: T): T => {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
        prev?.call(mat, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('diffuseColor.a *= vAlpha;', `
            if (vAlpha > 1.5) {
                vec2 arm = abs(vMapUv - 0.5);
                diffuseColor.a = min(arm.x, arm.y) < 0.12 && max(arm.x, arm.y) < 0.36 ? vAlpha - 2.0 : 0.0;
            } else diffuseColor.a *= vAlpha;`);
    };
    return mat;
};
const INST_PARTICLE_MAT = withBillboard(withCrosses(withInstanceAlpha(new THREE.MeshBasicMaterial({
    color: 'white', map: puffTexture(), transparent: true, depthWrite: false, toneMapped: false,
}))));

const MAX_FLATS = 220;
const GEO_FLAT_DISC = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const GEO_FLAT_RIM = new THREE.TorusGeometry(1, 0.098, 6, 24).rotateX(-Math.PI / 2);
const GEO_FLAT_STRIP = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const MAT_FLAT_LIT = withInstanceAlpha(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1 }));
const MAT_FLAT_UNLIT = withInstanceAlpha(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
// Scorch discs get the soft puff as an alpha ramp so they melt into the ground
// instead of stamping a hard-edged coloured ellipse on it (an ember-orange
// scorch used to read as a plastic disc lying in the grass). Built lazily —
// the disc geometry's UVs run 0..1 across the circle, so the radial ramp lines
// up without any UV work.
let MAT_FLAT_DISC: THREE.Material | null = null;
const discMaterial = () => (MAT_FLAT_DISC ??= withInstanceAlpha(new THREE.MeshStandardMaterial({
    map: puffTexture(), transparent: true, depthWrite: false, roughness: 1,
})));

const useAlphaGeometry = (base: THREE.BufferGeometry, max: number) => useMemo(() => {
    const g = base.clone();
    g.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
    return g;
}, [base, max]);

const InstancedDecals = ({ particles }: { particles: Particle[] }) => {
    const discRef = useRef<THREE.InstancedMesh>(null!);
    const rimRef = useRef<THREE.InstancedMesh>(null!);
    const stripRef = useRef<THREE.InstancedMesh>(null!);
    const discGeo = useAlphaGeometry(GEO_FLAT_DISC, MAX_FLATS);
    const rimGeo = useAlphaGeometry(GEO_FLAT_RIM, MAX_FLATS);
    const stripGeo = useAlphaGeometry(GEO_FLAT_STRIP, MAX_FLATS);
    const dummy = useMemo(() => new THREE.Object3D(), []);
    const col = useMemo(() => new THREE.Color(), []);

    useFrame(() => {
        const disc = discRef.current, rim = rimRef.current, strip = stripRef.current;
        if (!disc || !rim || !strip) return;
        const discA = disc.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        const rimA = rim.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        const stripA = strip.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        let d = 0, r = 0, s = 0;

        const put = (mesh: THREE.InstancedMesh, i: number, color: string, alpha: number, attr: THREE.InstancedBufferAttribute) => {
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            mesh.setColorAt(i, col.set(color));
            attr.setX(i, alpha);
        };

        for (const p of particles) {
            if (!p.isGroundDecal && !p.isSkid) continue;
            // A flat disc on a curved slope cuts into it, so steep ground holds
            // the mark a little clear
            const tilt = seat(p.position.x, p.position.y);
            const gy = lift(p.position.x, p.position.y) + (1 - TMP_NORMAL.y) * p.size * 1.2;
            if (p.isGroundDecal) {
                const alpha = Math.min(0.85, p.life / 600);
                if (d < MAX_FLATS) {
                    dummy.position.set(p.position.x, gy + 0.2, p.position.y);
                    dummy.quaternion.copy(tilt);
                    dummy.scale.set(p.size, 1, p.size);
                    put(disc, d++, p.color, alpha, discA);
                }
                if (p.size >= 30) {
                    if (d < MAX_FLATS) { // burnt core
                        dummy.position.set(p.position.x, gy + 0.35, p.position.y);
                        dummy.scale.set(p.size * 0.38, 1, p.size * 0.38);
                        put(disc, d++, '#0c0a09', alpha, discA);
                    }
                    if (r < MAX_FLATS) { // raised earth rim
                        dummy.position.set(p.position.x, gy + 0.6, p.position.y);
                        dummy.quaternion.copy(tilt);
                        // The lip of the hole itself, not of the whole scorch: at
                        // 0.92 an artillery mark drew a 100-unit torus that read
                        // as a dark ring road laid across the battlefield.
                        dummy.scale.setScalar(p.size * 0.3);
                        put(rim, r++, '#44403c', alpha * 0.8, rimA);
                    }
                }
            } else {
                const alpha = Math.min(0.14, p.life / 2800);
                for (const side of [-1, 1]) {
                    if (s >= MAX_FLATS) break;
                    const rot = p.rot ?? 0;
                    const off = side * p.size * 0.34;
                    dummy.position.set(
                        p.position.x - Math.sin(-rot) * off,
                        gy + 0.15,
                        p.position.y + Math.cos(-rot) * off,
                    );
                    dummy.rotation.set(0, -rot, 0);
                    dummy.quaternion.premultiply(tilt);
                    dummy.scale.set(p.size * 1.8, 1, p.size * 0.22);
                    put(strip, s++, p.color, alpha, stripA);
                }
            }
        }

        for (const [mesh, count, attr] of [[disc, d, discA], [rim, r, rimA], [strip, s, stripA]] as const) {
            mesh.count = count;
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            attr.needsUpdate = true;
        }
    });

    return (
        <>
            <instancedMesh ref={discRef} args={[discGeo, discMaterial(), MAX_FLATS]} frustumCulled={false} receiveShadow />
            <instancedMesh ref={rimRef} args={[rimGeo, MAT_FLAT_LIT, MAX_FLATS]} frustumCulled={false} receiveShadow />
            <instancedMesh ref={stripRef} args={[stripGeo, MAT_FLAT_UNLIT, MAX_FLATS]} frustumCulled={false} />
        </>
    );
};

// Per-unit overlays — team ring, health bar, shadow blob under aircraft. These
// are pure decoration but there is one set per unit, so as loose meshes they
// grew the draw call count linearly with army size (~4 per unit, doubled by the
// shadow pass). Instanced, the whole field costs four draw calls no matter how
// many units are fighting.
const MAX_UNIT_INSTANCES = 400;
const GEO_RING_FLAT = new THREE.RingGeometry(0.89, 1, 32).rotateX(-Math.PI / 2); // slim team ring — a marker, not a hula hoop
const GEO_BLOB_FLAT = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const MAT_INST_RING = withInstanceAlpha(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
const MAT_INST_BLOB = withInstanceAlpha(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
const MAT_INST_BAR = new THREE.MeshBasicMaterial();

// Airborne units hang under a parachute on the way in; drones and fighters fly.
const unitYOffset = (unit: Unit) => {
    if (unit.leap) return leapHeight(unit.leap, unit.position.x, unit.position.y);
    // A sixth of the weight: a walk is a string of hops
    if (AIRLESS && unit.vel && getMoveClass(unit.type) === 'foot' && !isMechanical(unit.type) && Math.hypot(unit.vel.x, unit.vel.y) > 0.2) return Math.abs(Math.sin((unit.position.x + unit.position.y) * 0.085 + unit.id.charCodeAt(0))) * 5.5;
    if (unit.type === UnitType.AIRBORNE) {
        const t = SIM_NOW - (unit.spawnTime || 0);
        return t < 3000 ? 200 * (1 - Math.min(1, t / 3000)) : 0;
    }
    if (unit.type === UnitType.DRONE) return 25;
    if (unit.type === UnitType.FIGHTER) return 42;
    if (unit.type === UnitType.ZEPPELIN) return ZEPPELIN_ALT;
    return 0;
};

const InstancedUnitOverlays = ({ units, terrain, cbMode }: { units: Unit[], terrain: TerrainObject[], cbMode: boolean }) => {
    const ringRef = useRef<THREE.InstancedMesh>(null!);
    const blobRef = useRef<THREE.InstancedMesh>(null!);
    const barRef = useRef<THREE.InstancedMesh>(null!);
    const ringGeo = useAlphaGeometry(GEO_RING_FLAT, MAX_UNIT_INSTANCES);
    const blobGeo = useAlphaGeometry(GEO_BLOB_FLAT, MAX_UNIT_INSTANCES);
    const dummy = useMemo(() => new THREE.Object3D(), []);
    const col = useMemo(() => new THREE.Color(), []);

    useFrame(({ camera }) => {
        const ring = ringRef.current, blob = blobRef.current, bar = barRef.current;
        if (!ring || !blob || !bar) return;
        const ringA = ring.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        const blobA = blob.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        let r = 0, b = 0, h = 0;
        // Health bars turn to the camera, which from the driver's seat looks along the field
        const e = camera.matrixWorld.elements, rx = e[0] / (Math.hypot(e[0], e[2]) || 1), rz = e[2] / (Math.hypot(e[0], e[2]) || 1);

        for (const u of units) {
            if (buried(u)) continue; // the Mole, of which there is only a mound to see
            const cfg = UNIT_CONFIG[u.type] as any;
            const groundY = lift(u.position.x, u.position.y);
            const yOff = unitYOffset(u);

            // Team ring (hidden traps have none)
            if (r < MAX_UNIT_INSTANCES &&
                u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM) {
                const s = u.width * 0.5 + 4;
                dummy.position.set(u.position.x, groundY + 0.5, u.position.y);
                dummy.quaternion.copy(seat(u.position.x, u.position.y));
                dummy.scale.set(s, 1, s);
                dummy.updateMatrix();
                ring.setMatrixAt(r, dummy.matrix);
                ring.setColorAt(r, col.set(u.team === Team.WEST ? '#3b82f6' : (cbMode ? '#f59e0b' : '#ef4444')));
                ringA.setX(r, u.camouflaged ? 0.1 : 0.32);
                r++;
            }

            // Shadow blob under aircraft
            if (b < MAX_UNIT_INSTANCES && cfg.isFlying) {
                const s = u.width * 0.5, long = isBoss(u.type);
                dummy.position.set(u.position.x, groundY + 0.3, u.position.y);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(long ? 66 : s, 1, long ? 20 : s);
                dummy.updateMatrix();
                blob.setMatrixAt(b, dummy.matrix);
                blob.setColorAt(b, col.set('#000000'));
                blobA.setX(b, 0.25);
                b++;
            }

            // Health bar: background + fill, only once damaged
            if (u.health < u.maxHealth && h + 1 < MAX_UNIT_INSTANCES) {
                const frac = Math.max(0, Math.min(1, u.health / u.maxHealth));
                const y = groundY + yOff + (isBoss(u.type) ? (cfg.isFlying ? 30 : 74) : u.colossus ? 42 : 20);
                const far = Math.hypot(u.position.x - camera.position.x, y - camera.position.y, u.position.y - camera.position.z);
                if (u.byHand && far < 110) continue; // the driver has his own on the panel
                const near = Math.max(0.4, Math.min(1, far / 300)); // no planks in his face either
                const len = (isBoss(u.type) ? 74 : u.colossus ? 46 : 20) * near, off = (len / 2) * (1 - frac);
                dummy.rotation.set(0, Math.atan2(-rz, rx), 0);

                dummy.position.set(u.position.x, y, u.position.y);
                dummy.scale.set(len, near, near);
                dummy.updateMatrix();
                bar.setMatrixAt(h, dummy.matrix);
                bar.setColorAt(h, col.set('#1c1917'));
                h++;

                dummy.position.set(u.position.x - rx * off - rz * 0.5, y, u.position.y - rz * off + rx * 0.5);
                dummy.scale.set(Math.max(0.01, len * frac), near, near);
                dummy.updateMatrix();
                bar.setMatrixAt(h, dummy.matrix);
                bar.setColorAt(h, col.set(frac > 0.6 ? '#22c55e' : frac > 0.3 ? '#eab308' : '#ef4444'));
                h++;
            }
        }

        ring.count = r; blob.count = b; bar.count = h;
        for (const [m, a] of [[ring, ringA], [blob, blobA]] as const) {
            m.instanceMatrix.needsUpdate = true;
            if (m.instanceColor) m.instanceColor.needsUpdate = true;
            a.needsUpdate = true;
        }
        bar.instanceMatrix.needsUpdate = true;
        if (bar.instanceColor) bar.instanceColor.needsUpdate = true;
    });

    return (
        <>
            <instancedMesh ref={ringRef} args={[ringGeo, MAT_INST_RING, MAX_UNIT_INSTANCES]} frustumCulled={false} />
            <instancedMesh ref={blobRef} args={[blobGeo, MAT_INST_BLOB, MAX_UNIT_INSTANCES]} frustumCulled={false} />
            <instancedMesh ref={barRef} args={[GEO_HEALTH_BAR, MAT_INST_BAR, MAX_UNIT_INSTANCES]} frustumCulled={false} />
        </>
    );
};

/** Where a spot `alt` above the ground is in the window, and how many pixels a unit of length takes there */
const inWindow = (cam: THREE.PerspectiveCamera, el: HTMLElement, x: number, z: number, alt = 8) => {
    const at = new THREE.Vector3(x, lift(x, z) + alt, z);
    const dist = at.distanceTo(cam.position);
    at.project(cam);
    if (at.z > 1) return null; // behind the camera
    const r = el.getBoundingClientRect();
    return { x: r.left + (at.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - at.y * 0.5) * r.height, px: r.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * dist) };
};
/** The same for a unit: on its hill, at its altitude */
const unitInWindow = (cam: THREE.PerspectiveCamera, el: HTMLElement, u: Unit) => inWindow(cam, el, u.position.x, u.position.y, 8 + unitYOffset(u));
const isTrap = (u: Unit) => u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK || u.type === UnitType.NAPALM;

// Drag a box over your own army to select it — the RTS gesture that was simply
// missing (left-drag orbited the camera instead, so no marquee ever appeared).
// Lives inside the Canvas because picking needs the live camera to project each
// unit's field position to the screen.
export type Marquee = { x1: number, y1: number, x2: number, y2: number } | null;

const BoxSelect = ({ units, selectTeam, disabled, onBoxSelect, onMarquee, onDragStart }: {
    units: Unit[],
    selectTeam?: Team | null,
    disabled?: boolean,
    onBoxSelect?: (team: Team, ids: string[]) => void,
    onMarquee?: (m: Marquee) => void,
    onDragStart?: () => void,
}) => {
    const { camera, gl } = useThree();
    // Units churn every frame; read them through a ref so the listeners below
    // aren't torn down and re-attached 60 times a second.
    const unitsRef = useRef(units);
    unitsRef.current = units;
    const stateRef = useRef({ selectTeam, disabled });
    stateRef.current = { selectTeam, disabled };

    const start = useRef<{ x: number, y: number } | null>(null);
    const dragging = useRef(false);

    useEffect(() => {
        const el = gl.domElement;
        // A canvas mid-teardown (match-transition remount) can hand out a
        // renderer whose DOM element is already gone — nothing to listen on.
        if (!el) return;
        const DRAG_SLOP = 6; // below this it's a click, and clicks still select single units

        const down = (e: PointerEvent) => {
            const { selectTeam: team, disabled: off } = stateRef.current;
            if (e.button !== 0 || e.pointerType !== 'mouse' || !team || off) return;
            start.current = { x: e.clientX, y: e.clientY };
            dragging.current = false;
            onDragStart?.();
        };

        const move = (e: PointerEvent) => {
            if (!start.current) return;
            if (!dragging.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < DRAG_SLOP) return;
            dragging.current = true;
            onMarquee?.({ x1: start.current.x, y1: start.current.y, x2: e.clientX, y2: e.clientY });
        };

        const up = (e: PointerEvent) => {
            const team = stateRef.current.selectTeam;
            if (start.current && dragging.current && team) {
                const minX = Math.min(start.current.x, e.clientX), maxX = Math.max(start.current.x, e.clientX);
                const minY = Math.min(start.current.y, e.clientY), maxY = Math.max(start.current.y, e.clientY);
                const ids = unitsRef.current.filter(u => {
                    if (u.team !== team || u.health <= 0 || u.boarded || isTrap(u)) return false;
                    const at = unitInWindow(camera as THREE.PerspectiveCamera, el, u);
                    return !!at && at.x >= minX && at.x <= maxX && at.y >= minY && at.y <= maxY;
                }).map(u => u.id);
                onBoxSelect?.(team, ids);
            }
            start.current = null;
            dragging.current = false;
            onMarquee?.(null);
        };

        el.addEventListener('pointerdown', down);
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        return () => {
            el.removeEventListener('pointerdown', down);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
        };
    }, [camera, gl, onBoxSelect, onMarquee, onDragStart]);

    return null;
};

// @lat: [[lat.md/rendering#Rendering performance#Instanced particles and projectiles]]
const HOT_COLORS = new Set(['#f97316', '#fbbf24', '#ef4444', '#fb923c', '#fde68a', '#fed7aa', '#fef08a', '#facc15']);
const SOOT = new THREE.Color('#1c1512');
const InstancedParticles = ({ particles }: { particles: Particle[] }) => {
    const meshRef = useRef<THREE.InstancedMesh>(null!);
    const geo = useAlphaGeometry(INST_PARTICLE_GEO, MAX_PARTICLE_INSTANCES);
    const dummy = useMemo(() => new THREE.Object3D(), []);
    const colorObj = useMemo(() => new THREE.Color(), []);

    useFrame(() => {
        const mesh = meshRef.current;
        if (!mesh) return;
        const alphaAttr = mesh.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        let count = 0;
        for (const p of particles) {
            if (isSpecialParticle(p)) continue;
            if (count >= MAX_PARTICLE_INSTANCES) break;
            const fade = Math.max(0, Math.min(1, p.life / 30));
            // Puffs expand a little as they die and fade out on alpha. They used
            // to shrink to nothing instead, which read as debris being sucked in.
            const s = Math.max(0.01, p.size * (1.35 - 0.35 * fade) * 2.1);
            const y = p.alt !== undefined ? p.alt : 10 + (30 - p.life);
            dummy.position.set(p.position.x, y + liftAt(p.position.x, p.position.y, y), p.position.y);
            dummy.scale.set(s, s, s);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(count, dummy.matrix);
            colorObj.set(p.color);
            // Burning puffs start white-hot (past 1.0, so they bloom) and cool to
            // soot; they used to hold one flat orange until they vanished.
            if (HOT_COLORS.has(p.color)) colorObj.multiplyScalar(0.25 + 2.6 * fade * fade).lerp(SOOT, (1 - fade) * 0.7);
            mesh.setColorAt(count, colorObj);
            // Ease in over the first few ticks of life so a burst blooms
            if (p.isCross) { colorObj.multiplyScalar(1.5); mesh.setColorAt(count, colorObj); }
            alphaAttr.setX(count, p.isCross ? 2 + Math.min(1, fade * 2) : p.fall ? 1 : Math.min(1, (1 - fade) * 6) * (0.25 + 0.75 * fade) * 0.95); // what is thrown does not fade
            count++;
        }
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        alphaAttr.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={meshRef}
            name="particles"
            args={[geo, INST_PARTICLE_MAT, MAX_PARTICLE_INSTANCES]}
            frustumCulled={false}
        />
    );
};

const MAX_PROJECTILE_INSTANCES = 512;
// Rounds are light, not painted lozenges: a low-poly sphere stretched along
// the flight path, drawn additively so it blooms over whatever it crosses
// (as an opaque basic material a tank shell read as an orange leaf lying on
// the grass). 12x8 segments so the stretched slug keeps a round silhouette.
const INST_PROJECTILE_GEO = new THREE.SphereGeometry(3, 12, 8);
// A round glows at the nose and trails off behind, and its edge fades with the
// viewing angle. As a flat-coloured ellipsoid a shell had a hard white outline
// and read as a grain of rice.
const INST_PROJECTILE_MAT = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vCol;
        void main() {
            vT = position.x / 6.0 + 0.5;
            mat3 im = mat3(instanceMatrix);
            vec3 inv = normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
            vN = normalize(normalMatrix * (im * inv));
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            vV = normalize(-mv.xyz);
            #ifdef USE_INSTANCING_COLOR
                vCol = instanceColor;
            #else
                vCol = vec3(1.0);
            #endif
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: /* glsl */`
        varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vCol;
        void main() {
            float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
            float nose = vT * vT;
            float a = pow(f, 1.7) * (0.08 + 0.92 * nose);
            vec3 c = mix(vCol, vec3(1.0, 0.97, 0.88), pow(f, 5.0) * nose * 0.85) * 2.6;
            gl_FragColor = vec4(c, a);
            #include <colorspace_fragment>
        }`,
});
const COLOR_PROJ_AIR = new THREE.Color('#f43f5e');
const COLOR_PROJ_GROUND = new THREE.Color('#fbbf24');
// setColorAt runs per projectile per frame — cache the Color objects rather than
// allocating one per round in flight.
const ROUND_COLOR_CACHE = new Map<string, THREE.Color>();
const roundColor = (hex: string) => {
    let c = ROUND_COLOR_CACHE.get(hex);
    if (!c) { c = new THREE.Color(hex); ROUND_COLOR_CACHE.set(hex, c); }
    return c;
};

const InstancedProjectiles = ({ projectiles }: { projectiles: Projectile[] }) => {
    const meshRef = useRef<THREE.InstancedMesh>(null!);
    const dummy = useMemo(() => new THREE.Object3D(), []);

    useFrame(() => {
        const mesh = meshRef.current;
        if (!mesh) return;
        let count = 0;
        for (const proj of projectiles) {
            if (proj.isMissile) continue; // rendered as Projectile3D
            if (count >= MAX_PROJECTILE_INSTANCES) break;
            // Indirect fire LOBS: the shell climbs and falls across its flight,
            // which is the whole reason it out-ranges everything and clears cover.
            // Flat-trajectory rounds keep the old fixed height.
            let alt = 15;
            if (proj.arcH && proj.flightDist) {
                const t = Math.min(1, proj.distanceTraveled / proj.flightDist);
                alt = 15 + Math.sin(Math.PI * t) * proj.arcH;
            }
            alt += climbOf(proj);
            const from = proj.sourceUnitId && proj.distanceTraveled < 70 && !proj.grenade ? MUZZLE_ALT.get(proj.sourceUnitId) : undefined;
            if (from !== undefined) alt = from + (alt - from) * proj.distanceTraveled / 70;
            dummy.position.set(proj.position.x, alt + liftAt(proj.position.x, proj.position.y, alt), proj.position.y);
            // Stretch into a tracer along the flight direction. Size and color come
            // from the shot: a tank shell is a fat glowing slug, a sniper round a
            // thin pale streak — they used to be the same 3.4x0.65 dash.
            const round = proj.grenade ? GRENADE_FX : proj.sourceType ? getRoundFx(proj.sourceType) : DEFAULT_ROUND_FX;
            dummy.rotation.set(0, -Math.atan2(proj.velocity.y, proj.velocity.x), 0);
            let long = round.len;
            if (round.trail) { // its nose is the round, the rest lies behind it as far as it has come
                const px = Math.min(round.trail, proj.distanceTraveled), v = Math.hypot(proj.velocity.x, proj.velocity.y) || 1;
                long = Math.max(1, px / 6);
                dummy.position.x -= proj.velocity.x / v * px / 2;
                dummy.position.z -= proj.velocity.y / v * px / 2;
            }
            dummy.scale.set(long, round.girth, round.girth);
            // A minigun's rounds come in strings, the later ones still on their way out of the barrel
            const vx = proj.velocity.x, vz = proj.velocity.y, gap = 17 / (Math.hypot(vx, vz) || 1);
            for (let k = 0; k < (round.burst ?? 1) && count < MAX_PROJECTILE_INSTANCES && (!k || proj.distanceTraveled > k * 17 + 8); k++) {
                if (k) { dummy.position.x -= vx * gap; dummy.position.z -= vz * gap; }
                dummy.updateMatrix();
                mesh.setMatrixAt(count, dummy.matrix);
                mesh.setColorAt(count, proj.targetType === 'air'
                    ? COLOR_PROJ_AIR
                    : roundColor(round.color));
                count++;
            }
        }
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={meshRef}
            name="rounds"
            args={[INST_PROJECTILE_GEO, INST_PROJECTILE_MAT, MAX_PROJECTILE_INSTANCES]}
            frustumCulled={false}
        />
    );
};

// An engineer's charge: a canvas bag with a clock on it, thrown underhand. The lamp
// blinks faster towards the end, which is all the warning anybody gets.
const GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
const MAT_BAG = new THREE.MeshStandardMaterial({ color: '#6b6a45', roughness: 1 }), MAT_STICK = new THREE.MeshStandardMaterial({ color: '#c9bd8e', roughness: 0.8 }), MAT_TAPE = new THREE.MeshStandardMaterial({ color: '#1f2023', roughness: 0.7 });
const MAT_LAMP = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3020').multiplyScalar(3), toneMapped: false });
const Satchel = ({ p }: { p: Particle }) => {
    const bag = useRef<THREE.Group>(null!), lamp = useRef<THREE.Mesh>(null!);
    useFrame(() => {
        const t = C4_FUSE_TICKS - p.life, k = Math.min(1, t / 34), from = p.from ?? p.position;
        const x = from.x + (p.position.x - from.x) * k, z = from.y + (p.position.y - from.y) * k;
        bag.current.position.set(x, lift(x, z) + 1 + 11 * Math.sin(Math.PI * k) + 7 * (1 - k), z);
        bag.current.rotation.set(k < 1 ? k * 7 : 0, 0.6, 0);
        lamp.current.visible = k === 1 && p.life % (p.life > 150 ? 24 : p.life > 60 ? 12 : 6) < (p.life > 60 ? 6 : 3);
    });
    return (
        <group ref={bag} name="satchel">
            <mesh geometry={GEO_BOX} material={MAT_BAG} scale={[3.9, 2, 2.9]} castShadow />
            <mesh geometry={GEO_BOX} material={MAT_STICK} scale={[3, 0.9, 2.2]} position={[0, 1.3, 0]} />
            <mesh geometry={GEO_BOX} material={MAT_TAPE} scale={[0.8, 1.1, 2.4]} position={[0, 1.3, 0]} />
            <mesh ref={lamp} geometry={GEO_BOX} material={MAT_LAMP} scale={0.8} position={[0, 2.2, 0]} />
        </group>
    );
};
// A soldier going down: he used to be a flat box in his team's colour. The model
// has a death animation, a blast throws him first, and he sinks away at the end.
const TOSS_TICKS = 44;
/** Stops the clockwork of a model that keeps its pose, or starts it again */
const hold = (o: THREE.Object3D, on: boolean) => {
    if (on) { o.updateMatrixWorld(true); settle(o); } else delete (o as any).updateMatrixWorld;
    o.traverse((c: any) => {
        if (!c.isSkinnedMesh) return;
        if (on) { c.skeleton.update(); c.skeleton.update = () => {}; } else delete c.skeleton.update;
    });
};
const Fallen = React.memo(({ p }: { p: Particle }) => {
    const { scene, animations } = useGLTF(MODEL_URL.soldier);
    const role = ROLE_OF[p.fallen!.type], lean = role ? trooper(scene, animations, role, p.fallen!.team === Team.WEST ? 'W' : 'E', GROUND) : leanRig(scene, animations, GRIP);
    // From the pose he was hit in: flat he stays flat, off his knee he starts half way down
    const [was] = useState(() => p.toss ? undefined : POSTURE.get(p.fallen!.id)), flat = !!was?.flat;
    const death = !role ? 'CharacterArmature|Death' : flat ? 'DeathLow' : 'Death';
    const obj = useTintedClone(MODEL_URL.soldier, [{ materials: ['*'], color: teamTint(p.fallen!.team), strength: 0.8, rim: 0.5, skin: !role, camo: role ? 7 : 0 }], lean.scene);
    const rig = useRef<THREE.Group>(null!), tumble = useRef<THREE.Group>(null!);
    const { actions } = useAnimations(lean.clips, rig);
    useLayoutEffect(() => { // before the first picture, or he stands up once more
        const a = actions[death];
        if (!a) return;
        a.reset().setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
        a.timeScale = flat ? 1 : 1.5;
        // The fall begins at attention: out of the pose he was hit in, he goes over into the middle of it
        const pose = was && !flat ? actions[was.clip] : undefined;
        if (pose) {
            a.time = (was!.clip.startsWith('Kneel') ? 0.3 : 0.12) * a.getClip().duration;
            pose.reset().play().fadeOut(0.22);
            a.fadeIn(0.22);
        }
        a.play();
        a.getMixer().update(0);
        return () => { a.stop(); pose?.stop(); };
    }, [actions, death, flat, was]);
    const turn = was && !flat ? Math.atan2(Math.sin((p.rot ?? 0) - was.face), Math.cos((p.rot ?? 0) - was.face)) : 0;
    const site = useRef<THREE.Group>(null!), lies = useRef(false);
    useFrame(() => {
        const g = tumble.current;
        if (!g) return;
        // Once he lies there he is scenery until he sinks: no matrices, no bones
        const a = actions[death];
        const rest = !!a?.paused && p.life > 70 && FALLEN_LIFE - p.life > TOSS_TICKS;
        if (rest !== lies.current) { lies.current = rest; hold(site.current, rest); }
        if (rest) return;
        const t = Math.min(1, (FALLEN_LIFE - p.life) / TOSS_TICKS);
        g.position.y = (p.toss ? 4 * p.toss * t * (1 - t) : 0) - Math.max(0, 1 - p.life / 70) * 7;
        g.rotation.x = p.toss ? -t * Math.PI * 2 : 0; // one somersault, back on his feet as the fall ends
        g.rotation.y = turn * (1 - t * t * (3 - 2 * t)); // he turns to where he will lie while he goes down, not before
    });
    const scale = TROOPER_SCALE(p.fallen!.type);
    return (
        <group ref={site} position={[p.position.x, lift(p.position.x, p.position.y), p.position.y]} rotation={[0, Math.PI / 2 - (flat ? was!.face : p.rot ?? 0), 0]}>
            <group ref={tumble}>
                <group ref={rig} scale={scale}><primitive object={obj} /></group>
            </group>
        </group>
    );
});

// What a dead vehicle leaves: its own model, burnt black, off its springs, the
// turret unseated. They used to be two boxes and a tube whatever had died.
const HULK_PAINT = '#4a4038';
const HULK: Partial<Record<UnitType, { url: string, len: number, axis?: 'z', yaw?: number }>> = {
    [UnitType.ARTILLERY]: { url: MODEL_URL.artillery, len: 42, axis: 'z', yaw: -Math.PI / 2 },
    [UnitType.APC]: { url: MODEL_URL.apc, len: 42 },
    [UnitType.JEEP]: { url: MODEL_URL.jeep, len: 28 },
    [UnitType.TRANSPORT]: { url: MODEL_URL.truck, len: 40 },
    [UnitType.ANTI_AIR]: { url: MODEL_URL.antiair, len: 30 },
};
const CHARRED: TintRule[] = [{ materials: ['*'], color: HULK_PAINT, strength: 0.9, rim: 0.12 }];
const HulkTank = ({ seed }: { seed: number }) => {
    const { scene, animations } = useGLTF(MODEL_URL.tank);
    const lean = leanRig(scene, animations);
    const obj = useTintedClone(MODEL_URL.tank, CHARRED, lean.scene);
    const head = useTurret(obj, TANK_GUN, TANK_PIVOT);
    const group = useRef<THREE.Group>(null!);
    const { actions } = useAnimations(lean.clips, group);
    useEffect(() => {
        const a = actions['TankArmature|Tank_Forward']; // the tracks need a pose
        if (a) { a.play(); a.paused = true; }
        // The ammunition went up: the turret sits crooked, half off its ring
        head?.rotation.set(0.16, (seed % 40) / 10 - 2, -0.14);
        if (head) head.position.y = 0.55;
    }, [actions, head, seed]);
    return <group ref={group} scale={TANK_SCALE} rotation={[0, Math.PI, 0]}><primitive object={obj} /></group>;
};
const Hulk = ({ of, seed }: { of?: UnitType, seed: number }) => {
    const m = of && HULK[of];
    const roll = ((seed % 7) - 3) * 0.035;
    return (
        <group position={[0, -1.6, 0]} rotation={[roll, 0, 0.05 + (seed % 3) * 0.03]}>
            <Suspense fallback={null}>
                {m ? <StaticModel url={m.url} targetLen={m.len} axis={m.axis} yaw={m.yaw} tints={CHARRED} /> : <HulkTank seed={seed} />}
            </Suspense>
        </group>
    );
};

const Particle3D = ({ p }: { p: Particle }) => {
    // Sky-to-ground lightning bolt
    if (p.isBolt) return <LightningBolt p={p} />;
    if (p.isSatchel) return <Satchel p={p} />;
    if (p.isMeteor) return <MeteorFall p={p} y={lift(p.position.x, p.position.y)} />;

    // Expanding shockwave ring hugging the ground
    if (p.isShockwave) {
        const SHOCK_LIFE = 18;
        const t = 1 - Math.max(0, p.life) / SHOCK_LIFE; // 0 -> 1
        const radius = Math.max(1, p.size * (0.15 + 0.85 * t));
        const opacity = (1 - t) * 0.75;
        return (
            <mesh position={[p.position.x, 0.8 + lift(p.position.x, p.position.y), p.position.y]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[radius * 0.82, radius, 32]} />
                <meshBasicMaterial color={p.color} transparent opacity={opacity} toneMapped={false} depthWrite={false} />
            </mesh>
        );
    }

    if (p.isCorpse) return <Suspense fallback={null}><Fallen p={p} /></Suspense>;

    // Lightning / Beam Logic
    if (p.targetPos) {
        const dx = p.targetPos.x - p.position.x;
        const dy = p.targetPos.y - p.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const angle = -Math.atan2(dy, dx);
        const midX = (p.position.x + p.targetPos.x) / 2;
        const midY = (p.position.y + p.targetPos.y) / 2;

        return (
            <mesh position={[midX, 20 + (lift(p.position.x, p.position.y) + lift(p.targetPos.x, p.targetPos.y)) / 2, midY]} rotation={[0, angle, Math.atan2(lift(p.targetPos.x, p.targetPos.y) - lift(p.position.x, p.position.y), Math.max(1, dist))]}>
                <boxGeometry args={[dist, p.size, p.size]} />
                <meshBasicMaterial color={p.color} toneMapped={false} />
            </mesh>
        );
    }

    // Floating bounty text ("+$110"). Drawn as a cached canvas-texture sprite
    // rather than drei's <Text>: troika allocates a geometry and a texture per
    // instance and they were never freed, so a long match bled GPU memory
    // (geometries and textures climbed without bound as kills piled up). There
    // are only a handful of distinct amounts, so one texture each covers a
    // whole match.
    if (p.text) {
        const mat = bountyMaterial(p.text);
        return (
            <sprite
                position={[p.position.x, 20 + (90 - p.life) * 0.5 + lift(p.position.x, p.position.y), p.position.y]}
                scale={[mat.userData.w, mat.userData.h, 1]}
                material={mat}
            />
        );
    }

    // Tread marks and scorch decals are drawn by <InstancedDecals>: they are the
    // highest-count objects in a battle and cost a draw call (plus a fresh
    // geometry and material on every mount) as loose meshes.
    if (p.isSkid || p.isGroundDecal) return null;

    return (
        <mesh position={[p.position.x, 10 + (30 - p.life), p.position.y]}>
            <boxGeometry args={[p.size, p.size, p.size]} />
            <meshStandardMaterial color={p.color} transparent opacity={p.life / 30} />
        </mesh>
    );
};

// Blinking indicator light driven by useFrame so it keeps animating inside
// memoized parents that skip React re-renders.
const Blinker = ({ position, size = 0.8, period = 900 }: { position: [number, number, number], size?: number, period?: number }) => {
    const matRef = useRef<THREE.MeshBasicMaterial>(null!);
    useFrame(() => {
        if (matRef.current) matRef.current.color.set(Math.floor(Date.now() / period) % 2 === 0 ? '#ef4444' : '#450a0a');
    });
    return (
        <mesh position={position}>
            <sphereGeometry args={[size, 6, 6]} />
            <meshBasicMaterial ref={matRef} color="#ef4444" toneMapped={false} />
        </mesh>
    );
};

// Bobbing wrench over a broken bridge: "send an engineer here"
const RepairMarker = () => {
    const ref = useRef<THREE.Group>(null!);
    useFrame(() => {
        if (ref.current) {
            ref.current.position.y = 28 + Math.sin(Date.now() * 0.004) * 4;
            ref.current.rotation.y = Date.now() * 0.002;
        }
    });
    return (
        <group ref={ref} position={[0, 28, 0]} userData={{ moves: true }}>
            {/* Wrench: open ring head + angled handle */}
            <mesh rotation={[0, 0, Math.PI / 4]}>
                <torusGeometry args={[3, 1.1, 6, 12, Math.PI * 1.5]} />
                <meshBasicMaterial color="#fbbf24" toneMapped={false} />
            </mesh>
            <mesh position={[3.2, -3.2, 0]} rotation={[0, 0, Math.PI / 4]}>
                <boxGeometry args={[2, 9, 2]} />
                <meshBasicMaterial color="#fbbf24" toneMapped={false} />
            </mesh>
        </group>
    );
};

// Shared fittings of an occupiable strongpoint: ground objective ring,
// sandbag ring, rooftop flag, the "5/30" readout and roofline fire. Used by
// both the urban block and the rural farmhouse.
const StrongpointFittings = ({ w, d, h, flagColor, occupant, burning, label, poleY, labelY }: {
    w: number, d: number, h: number, flagColor: string, occupant: Team | null, burning: boolean,
    label: THREE.SpriteMaterial | null, poleY: number, labelY: number,
}) => {
    const markR = Math.max(w, d) * 0.5;
    const bw = w / 2 + 3, bd = d / 2 + 3, gy = -h / 2 + 2;
    const spots: [number, number][] = [[-bw, -bd], [0, -bd], [bw, -bd], [bw, 0], [bw, bd], [0, bd], [-bw, bd], [-bw, 0]];
    return (
        <group>
            {/* Objective marker ring on the ground — neutral grey while it's up
                for grabs, the holder's colour once taken */}
            <mesh position={[0, -h / 2 + 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[markR + 4, markR + 8, 40]} />
                <meshBasicMaterial color={flagColor} transparent opacity={occupant ? 0.5 : 0.26} toneMapped={false} depthWrite={false} />
            </mesh>
            {/* Sandbag barricade ringing the base — reads as a fortified position */}
            {!burning && spots.map(([sx, sz], i) => (
                <group key={`sb${i}`} position={[sx, gy, sz]} rotation={[0, ((i * 37) % 7) * 0.15, 0]}>
                    <mesh position={[0, 2, 0]} scale={[1.2, 0.5, 0.9]} castShadow>
                        <sphereGeometry args={[4, 8, 6]} />
                        <meshStandardMaterial color="#7c6142" roughness={1} />
                    </mesh>
                    <mesh position={[0.8, 4.4, 0]} scale={[1, 0.45, 0.8]} castShadow>
                        <sphereGeometry args={[4, 8, 6]} />
                        <meshStandardMaterial color="#6b5238" roughness={1} />
                    </mesh>
                </group>
            ))}
            {/* Flag on a rooftop pole — team colours when held, a pale neutral
                pennant when the house is still up for grabs */}
            <group position={[w * 0.34, poleY, d * 0.3]}>
                <mesh position={[0, 9, 0]} castShadow>
                    <cylinderGeometry args={[0.5, 0.5, 18]} />
                    <meshStandardMaterial color="#57534e" />
                </mesh>
                <mesh position={[3.6, 15, 0]}>
                    <boxGeometry args={[7, 4.5, 0.4]} />
                    <meshStandardMaterial color={flagColor} emissive={flagColor} emissiveIntensity={occupant ? 0.35 : 0} side={THREE.DoubleSide} />
                </mesh>
            </group>
            {/* Occupancy readout, e.g. "5/30", above the roof */}
            {label && <FieldLabel y={labelY} material={label} />}
            {/* Fire licking the roofline once the house is burning */}
            {burning && [[-w * 0.25, d * 0.1], [w * 0.2, -d * 0.15], [0, d * 0.2]].map(([lx, lz], i) => (
                <Flame key={`f${i}`} position={[lx, h / 2 + (i % 2 ? 1 : 0), lz]} size={i === 2 ? 14 : 11} />
            ))}
        </group>
    );
};

// Bridge deck planks: a small tileable canvas (boards across the span with
// dark seams and grain), repeated along the deck. Cached per width.
const PLANK_CACHE = new Map<number, THREE.CanvasTexture | null>();
const plankTexture = (width: number): THREE.CanvasTexture | null => {
    const key = Math.round(width);
    if (PLANK_CACHE.has(key)) return PLANK_CACHE.get(key)!;
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
        const W = 128, H = 32;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d');
        if (ctx) {
            const rnd = lcg(4242);
            const boards = 8;
            for (let i = 0; i < boards; i++) {
                const l = 150 + rnd() * 60;
                ctx.fillStyle = `rgb(${l},${l * 0.72},${l * 0.46})`;
                ctx.fillRect(i * (W / boards), 0, W / boards, H);
                ctx.fillStyle = 'rgba(40,25,10,0.9)';
                ctx.fillRect(i * (W / boards), 0, 1.5, H); // seam
                // grain streaks
                ctx.fillStyle = 'rgba(60,40,20,0.25)';
                for (let g = 0; g < 3; g++) ctx.fillRect(i * (W / boards) + 2 + rnd() * (W / boards - 4), 0, 1, H);
            }
            tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(Math.max(1, Math.round(key / 32)), 1);
            tex.anisotropy = 4;
        }
    }
    PLANK_CACHE.set(key, tex);
    return tex;
};
const GEO_POST = new THREE.BoxGeometry(1.4, 5, 1.4);
const MAT_POST = new THREE.MeshStandardMaterial({ color: '#4b3a2a', roughness: 1 });
const BridgePosts = ({ width, height }: { width: number, height: number }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    const n = Math.max(2, Math.round(width / 18)) + 1;
    useEffect(() => {
        const m = ref.current;
        if (!m) return;
        const dummy = new THREE.Object3D();
        let i = 0;
        for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
            dummy.position.set(-width / 2 + (k / (n - 1)) * width, 2.5, s * (height / 2 - 1.2));
            dummy.updateMatrix();
            m.setMatrixAt(i++, dummy.matrix);
        }
        m.count = i;
        m.instanceMatrix.needsUpdate = true;
    }, [width, height, n]);
    return <instancedMesh ref={ref} args={[GEO_POST, MAT_POST, n * 2]} castShadow customDepthMaterial={DEPTH.instanced} frustumCulled={false} />;
};

// Boulders belong to their country: field stone, concrete, sandstone, slate
const ROCK_TONES: Record<MapType, [string, string, string]> = {
    [MapType.COUNTRYSIDE]: ['#7d766c', '#6f685e', '#8a8378'],
    [MapType.URBAN]: ['#6f747c', '#5f646c', '#83888f'],
    [MapType.DESERT]: ['#b0794a', '#97623a', '#c08c5c'],
    [MapType.ARCHIPELAGO]: ['#857f72', '#746e61', '#968f80'],
    [MapType.WINTER]: ['#7f8b99', '#6e7a88', '#93a0ad'],
    [MapType.VOLCANO]: ['#393334', '#2b2627', '#514745'],
    [MapType.MOON]: ['#7f838c', '#6b6f78', '#959aa3'],
};
interface TerrainItemProps { item: TerrainObject, itemState?: TerrainObject['state'], itemHealth?: number, itemOccupant?: Team | null, itemGarrison?: number, onCanvasClick: (x: number, y: number) => void, mapType: MapType }
const TerrainItemBody = ({ item, onCanvasClick, mapType }: TerrainItemProps) => {
    if (item.type === 'bridge') {
        const width = item.width || 85;
        const height = item.height || 40;

        // Collapsed: two charred halves sagging into the water
        if (item.state === 'broken') {
            return (
                <group position={[item.x, 0.5, item.y]}>
                    <mesh position={[-width * 0.28, -1.5, 0]} rotation={[0, 0, 0.35]} castShadow>
                        <boxGeometry args={[width * 0.42, 1, height]} />
                        <meshStandardMaterial color="#292524" roughness={1} />
                    </mesh>
                    <mesh position={[width * 0.28, -1.5, 0]} rotation={[0, 0, -0.35]} castShadow>
                        <boxGeometry args={[width * 0.42, 1, height]} />
                        <meshStandardMaterial color="#292524" roughness={1} />
                    </mesh>
                    <RepairMarker />
                </group>
            );
        }

        // An arch of basalt nobody built, with boulders for a parapet
        if (item.natural) {
            return (
                <group position={[item.x, 0.5, item.y]}>
                    <mesh castShadow receiveShadow>
                        <boxGeometry args={[width, 1.4, height]} />
                        <meshStandardMaterial color="#5a504c" roughness={1} bumpMap={bumpTexture()} bumpScale={0.8} />
                    </mesh>
                    {[-1, 1].map(s => [-0.42, -0.2, 0.02, 0.23, 0.43].map((k, i) => (
                        <mesh key={`${s}${i}`} position={[k * width, -0.6, s * (height / 2 + 1 + (i % 2) * 2)]} rotation={[0, i * 1.7 + s, 0]}
                            scale={[8.5 + (i * 3) % 4, 4 + (i * 5 + s) % 3, 5 + (i % 3)]} castShadow receiveShadow geometry={GEO_BOULDER} material={shadedMat(i % 2 ? '#3a3333' : '#4a403d')} />
                    )))}
                </group>
            );
        }

        const damaged = (item.health ?? 320) < 320;
        if (mapType === MapType.MOON) return <group position={[item.x, 0.5, item.y]}><TrussBridge w={width} h={height} damaged={damaged} /></group>;
        return (
            <group position={[item.x, 0.5, item.y]}>
                {/* Bridge deck: planked timber (darkens when damaged) */}
                <mesh castShadow receiveShadow>
                    <boxGeometry args={[width, 1.4, height]} />
                    <meshStandardMaterial color={damaged ? '#7a5a3a' : '#b48a5c'} roughness={0.95} map={plankTexture(width)} />
                </mesh>
                {/* Stringers under the deck, dark, so the bridge reads as a structure */}
                <mesh position={[0, -1, 0]}>
                    <boxGeometry args={[width, 1.2, height - 6]} />
                    <meshStandardMaterial color="#3f2d1c" roughness={1} />
                </mesh>
                {/* Rails + posts (one instanced mesh for the posts) */}
                {[-1, 1].map(s => (
                    <mesh key={s} position={[0, 3.2, s * (height / 2 - 1.2)]} castShadow>
                        <boxGeometry args={[width, 0.9, 0.9]} />
                        <meshStandardMaterial color="#5a4634" roughness={1} />
                    </mesh>
                ))}
                <BridgePosts width={width} height={height} />
            </group>
        );
    }

    if (item.type === 'wreck') {
        const s = item.size;
        const seed = Math.abs((item.x * 7919) ^ (item.y * 104729));
        const yaw = (seed % 628) / 100;
        const burning = item.state === 'burning';
        const life = item.health ?? 0;
        const fade = Math.min(1, life / 300); // sink + flatten over the last ~5s
        if (item.wreckOf === 'locomotive' || item.wreckOf === 'wagon') return (
            <group position={[item.x, (fade - 1) * s, item.y]} rotation={[0, (seed % 100) / 100 - 0.5, 0]} scale={[1, fade, 1]}>
                <TrainWreck of={item.wreckOf} />
                {burning && <Flame position={[0, s * 0.5, s * 0.7]} size={s * 0.9} />}
                {burning && <Flame position={[s * 0.4, s * 0.4, -s * 0.6]} size={s * 0.6} />}
                <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[s * 1.7, 14]} />
                    <meshBasicMaterial color="#0c0a09" transparent opacity={0.4 * fade} depthWrite={false} />
                </mesh>
            </group>
        );
        const boss = item.wreckOf && isBoss(item.wreckOf) ? item.wreckOf : null;
        return (
            <group position={[item.x, (fade - 1) * s, item.y]} rotation={[0, item.rot === undefined ? yaw : -item.rot, 0]} scale={[1, fade, 1]}>
                {boss ? <BossWreck of={boss} /> : <Hulk of={item.wreckOf as UnitType | undefined} seed={seed} />}
                {boss && burning && <><Flame position={[s * 0.9, s * 0.5, -s * 0.2]} size={s * 0.7} /><Flame position={[-s * 1.2, s * 0.4, 0]} size={s * 0.6} /></>}
                {/* Fire glowing out of the burnt-open core while it burns —
                    crowns above the hull so the blaze reads from any angle */}
                {burning && <Flame position={[0, s * 0.7, 0]} size={s * 0.95} />}
                {burning && <Flame position={[-s * 0.7, s * 0.45, s * 0.3]} size={s * 0.55} />}
                {/* Scorched ground under the kill */}
                <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[s * 1.7, 12]} />
                    <meshBasicMaterial color="#0c0a09" transparent opacity={0.35 * fade} depthWrite={false} />
                </mesh>
            </group>
        );
    }

    if (item.type === 'crater') {
        if (mapType === MapType.MOON) return <MoonCrater item={item} />;
        const s = item.size;
        const seed = Math.abs((item.x * 7919) ^ (item.y * 104729));
        // A shell hole: dark bowl, a raised earthen rim, a few thrown clods.
        // Flat discs (no real depression) — cheap, and reads correctly from the
        // battle camera's height.
        return (
            <group position={[item.x, 0, item.y]} rotation={[0, (seed % 628) / 100, 0]}>
                <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[s, 20]} />
                    <meshBasicMaterial color="#171310" transparent opacity={0.85} depthWrite={false} />
                </mesh>
                <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[s * 0.92, s * 1.22, 20]} />
                    <meshBasicMaterial color="#3f3226" transparent opacity={0.8} depthWrite={false} />
                </mesh>
                {[0.7, 2.1, 3.6, 5.1].map((a, i) => (
                    <mesh key={i} position={[Math.cos(a + seed % 3) * s * 1.05, 1.2, Math.sin(a + seed % 3) * s * 1.05]} rotation={[a, a * 2, 0]} castShadow>
                        <dodecahedronGeometry args={[1.6 + ((seed + i) % 3), 0]} />
                        <meshStandardMaterial color="#44403c" roughness={1} />
                    </mesh>
                ))}
            </group>
        );
    }

    if (item.type === 'crate' || item.type === 'barrel') {
        const s = item.size;
        const seed = Math.abs((item.x * 7919) ^ (item.y * 104729));
        const yaw = (seed % 628) / 100;

        if (item.state === 'broken') {
            return item.type === 'crate' ? (
                // Splintered planks left where the crate stood
                <group position={[item.x, 0.3, item.y]} rotation={[0, yaw, 0]}>
                    {([[-s * 0.4, 0.25], [s * 0.3, -0.5], [0, 1.1]] as const).map(([ox, r], i) => (
                        <mesh key={i} position={[ox, 0.2, (i - 1) * s * 0.3]} rotation={[0, r, 0]}>
                            <boxGeometry args={[s * 1.4, 0.5, s * 0.32]} />
                            <meshStandardMaterial color="#5c4326" roughness={1} />
                        </mesh>
                    ))}
                </group>
            ) : (
                // Burst barrel: charred shell tipped over on a scorch ring
                <group position={[item.x, 0.3, item.y]}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]}>
                        <circleGeometry args={[s * 1.2, 12]} />
                        <meshBasicMaterial color="#1c1917" transparent opacity={0.45} depthWrite={false} />
                    </mesh>
                    <mesh position={[s * 0.4, s * 0.35, 0]} rotation={[0.4, yaw, 1.3]}>
                        <cylinderGeometry args={[s * 0.42, s * 0.42, s * 1.05, 8]} />
                        <meshStandardMaterial color="#450a0a" roughness={1} />
                    </mesh>
                </group>
            );
        }

        return item.type === 'crate' ? (
            <group position={[item.x, 0, item.y]} rotation={[0, yaw, 0]}>
                <mesh position={[0, s * 0.5, 0]} castShadow>
                    <boxGeometry args={[s, s, s]} />
                    <meshStandardMaterial color="#8a6a3b" roughness={0.95} />
                </mesh>
                {/* Lid plank */}
                <mesh position={[0, s + 0.12, 0]}>
                    <boxGeometry args={[s * 1.04, 0.25, s * 0.26]} />
                    <meshStandardMaterial color="#6b4f2a" roughness={1} />
                </mesh>
            </group>
        ) : (
            <group position={[item.x, 0, item.y]}>
                <mesh position={[0, s * 0.7, 0]} castShadow>
                    <cylinderGeometry args={[s * 0.5, s * 0.5, s * 1.4, 10]} />
                    <meshStandardMaterial color="#7f1d1d" roughness={0.7} />
                </mesh>
                {/* Band */}
                <mesh position={[0, s * 0.7, 0]}>
                    <cylinderGeometry args={[s * 0.52, s * 0.52, s * 0.16, 10]} />
                    <meshStandardMaterial color="#450a0a" />
                </mesh>
            </group>
        );
    }

    if (item.type === 'hill') {
        return (
            <ClickableGroup position={[item.x, 0, item.y]} onCanvasClick={onCanvasClick}>
                <HillMesh hill={item} relief={RELIEF} mapType={mapType} />
            </ClickableGroup>
        );
    } else if (item.type === 'rock') {
        const rockSeed = Math.abs((item.x * 73856093) ^ (item.y * 19349663));
        const [tone, tone2, tone3] = ROCK_TONES[mapType];
        return (
            <ClickableGroup position={[item.x, item.size / 2, item.y]} onCanvasClick={onCanvasClick}>
                <mesh castShadow receiveShadow rotation={[0, item.x, 0]} scale={[item.size * 1.05, item.size * 0.6, item.size * 0.95]} geometry={GEO_BOULDER} material={shadedMat(tone)} />
                {/* Smaller companion boulders */}
                <mesh position={[item.size * 0.9, -item.size * 0.25, item.size * 0.4]} rotation={[0, rockSeed % 5, 0]} scale={item.size * 0.45} castShadow geometry={GEO_BOULDER} material={shadedMat(tone2)} />
                {rockSeed % 2 === 0 && (
                    <mesh position={[-item.size * 0.8, -item.size * 0.3, -item.size * 0.35]} rotation={[0, rockSeed % 4, 0]} scale={item.size * 0.35} castShadow geometry={GEO_BOULDER} material={shadedMat(tone3)} />
                )}
                {mapType === MapType.WINTER && (
                    <mesh receiveShadow rotation={[0, item.x, 0]} position={[0, item.size * 0.2, 0]} scale={[item.size * 0.86, item.size * 0.46, item.size * 0.78]} geometry={GEO_BOULDER} material={shadedMat('#e9eff5')} />
                )}
            </ClickableGroup>
        );
    } else if (item.type === 'building') {
        const seed = Math.abs((item.x * 73856093) ^ (item.y * 19349663));
        const h = 30 + (seed % 40); // Varied height 30-70
        const w = item.width || 30;
        const d = item.height || 30;
        const occ = !!item.occupiable;
        const occupant = item.occupant ?? null;
        const filled = item.garrisonUnits?.length ?? 0;
        const capv = item.capacity ?? 0;
        const flagColor = occupant === Team.WEST ? '#3b82f6' : occupant === Team.EAST ? eastColor('#ef4444') : '#d6d3d1';

        // A collapsed strongpoint: a low pile of rubble where the house stood.
        // First collapse leaves a LIVE mound (isRubble, still occupiable — it
        // keeps its objective fittings at ground level); the second collapse
        // ('burnt') is the dead pile.
        const isRubblePile = item.state === 'burnt' || !!item.isRubble;
        if (isRubblePile) {
            const rh = Math.min(14, h * 0.28);
            const live = occ && item.state !== 'burnt';
            const rubbleLabel = live ? labelMaterial(`${filled}/${capv}`, flagColor) : null;
            // The key: a city block's wall is a shared geometry, and taking that from a mesh
            // React keeps leaves it with none. The pile was there and nobody saw it.
            return (
                <ClickableGroup key="rubble" position={[item.x, rh / 2, item.y]} onCanvasClick={onCanvasClick}>
                    <mesh castShadow receiveShadow>
                        <boxGeometry args={[w, rh, d]} />
                        <meshStandardMaterial color="#292524" roughness={1} />
                    </mesh>
                    {/* Broken wall stubs poking out of the debris */}
                    {[[-w * 0.32, -d * 0.28], [w * 0.3, d * 0.22], [w * 0.1, -d * 0.3]].map(([lx, lz], i) => (
                        <mesh key={i} position={[lx, rh * 0.5 + 3 + (seed % 5), lz]} rotation={[0, (seed + i) % 3, (i % 2 ? 0.3 : -0.25)]} castShadow>
                            <boxGeometry args={[w * 0.22, 8 + (seed % 6), d * 0.2]} />
                            <meshStandardMaterial color="#1c1917" roughness={1} />
                        </mesh>
                    ))}
                    {/* Rubble chunks */}
                    {[0.5, 1.8, 3.1, 4.4, 5.6].map((a, i) => (
                        <mesh key={`r${i}`} position={[Math.cos(a) * w * 0.34, rh * 0.5 + 1, Math.sin(a) * d * 0.34]} rotation={[a, a * 2, 0]} castShadow>
                            <dodecahedronGeometry args={[3 + (seed + i) % 3, 0]} />
                            <meshStandardMaterial color="#44403c" roughness={1} />
                        </mesh>
                    ))}
                    {live && (
                        <group>
                            {/* Objective ring survives the collapse — the ground still matters */}
                            <mesh position={[0, -rh / 2 + 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                                <ringGeometry args={[Math.max(w, d) * 0.5 + 4, Math.max(w, d) * 0.5 + 8, 40]} />
                                <meshBasicMaterial color={flagColor} transparent opacity={occupant ? 0.5 : 0.26} toneMapped={false} depthWrite={false} />
                            </mesh>
                            {/* A stubborn flag jammed into the debris */}
                            <group position={[w * 0.2, rh / 2, d * 0.15]}>
                                <mesh position={[0, 7, 0]} castShadow>
                                    <cylinderGeometry args={[0.5, 0.5, 14]} />
                                    <meshStandardMaterial color="#57534e" />
                                </mesh>
                                <mesh position={[3.4, 11.5, 0]}>
                                    <boxGeometry args={[6.5, 4, 0.4]} />
                                    <meshStandardMaterial color={flagColor} emissive={flagColor} emissiveIntensity={occupant ? 0.35 : 0} side={THREE.DoubleSide} />
                                </mesh>
                            </group>
                            {rubbleLabel && (
                                <sprite position={[0, rh / 2 + 18, 0]} scale={[rubbleLabel.userData.w, rubbleLabel.userData.h, 1]} material={rubbleLabel} />
                            )}
                            {item.state === 'burning' && [[-w * 0.2, d * 0.1], [w * 0.15, -d * 0.12]].map(([lx, lz], i) => (
                                <Flame key={`rf${i}`} position={[lx, rh / 2, lz]} size={9} />
                            ))}
                        </group>
                    )}
                </ClickableGroup>
            );
        }

        // Battle damage darkens and scorches the walls as HP falls
        const wallColor = item.state === 'burning' ? '#4a433e'
            : item.state === 'broken' ? '#626775'
            : ['#a3aab5', '#b59a86', '#8f97a5', '#c2b9a8'][seed % 4];
        const roofProp = seed % 4; // 0 water tank, 1 AC units, 2 antenna, 3 bare
        const hasSetback = h > 52;
        // Always show the counter on a strongpoint (pale when it's still neutral),
        // so a house you can take reads as an objective at a glance — even amid a
        // block of ordinary buildings.
        const occLabel = occ ? labelMaterial(`${filled}/${capv}`, flagColor) : null;

        // Rural maps: a farmhouse — plaster or stone walls under a pitched
        // roof with a chimney — instead of the city's office block (the same
        // slate tower used to stand in every countryside field).
        if (mapType === MapType.MOON) {
            const r = Math.max(w, d) / 2 + 2, top = r * 0.96;
            return (
                <ClickableGroup position={[item.x, top / 2, item.y]} onCanvasClick={onCanvasClick}>
                    <group position={[0, -top / 2, 0]}><Habitat w={w} d={d} state={item.state} /></group>
                    {occ && <StrongpointFittings w={w} d={d} h={top} flagColor={flagColor} occupant={occupant} burning={item.state === 'burning'} label={occLabel} poleY={top / 2 - 2} labelY={top / 2 + 24} />}
                </ClickableGroup>
            );
        }
        if (mapType !== MapType.URBAN) {
            const winter = mapType === MapType.WINTER;
            const fh = 22 + (seed % 14); // lower than a city block
            const walls = item.state === 'burning' ? '#4a403a' : item.state === 'broken' ? '#8a7f72'
                : (winter ? ['#d8d1c4', '#c9c2b6', '#bdb3a4'] : ['#d9c9a8', '#c7b089', '#b8a48c'])[seed % 3];
            // Winter roofs stay a blue-grey slate under their snow: at the
            // near-white they used to be, a house vanished into the snowfield
            const roof = item.state === 'burnt' ? '#292524' : winter ? '#b9c7d3' : ['#9a4a34', '#5b5f68', '#6b4a2b'][(seed >> 2) % 3];
            const span = Math.max(w, d);
            const alongX = w >= d; // ridge runs along the longer side
            const half = Math.min(w, d) / 2;
            const pane = getDayFactor() < 0.35 && item.state !== 'burnt' ? '#fbbf24' : '#1f2a37';
            return (
                <ClickableGroup position={[item.x, fh / 2, item.y]} onCanvasClick={onCanvasClick}>
                    <mesh castShadow receiveShadow>
                        <boxGeometry args={[w, fh, d]} />
                        <meshStandardMaterial color={walls} roughness={0.95} />
                    </mesh>
                    {/* Gable roof: two slabs over a wall that runs up into the gable. It was
                        a box turned on edge, which from the driver's seat was a red diamond. */}
                    {item.state !== 'burnt' && (
                        <group position={[0, fh / 2, 0]} rotation={[0, alongX ? 0 : Math.PI / 2, 0]}>
                            <mesh geometry={GEO_GABLE} scale={[span, half, half]}>
                                <meshStandardMaterial color={walls} roughness={0.95} />
                            </mesh>
                            {[1, -1].map(s => (
                                <mesh key={s} position={[0, half / 2 - 0.6, s * (half / 2 + 1.6)]} rotation={[s * Math.PI / 4, 0, 0]} castShadow>
                                    <boxGeometry args={[span + 7, 1.8, half * Math.SQRT2 + 5]} />
                                    <meshStandardMaterial color={roof} roughness={1} />
                                </mesh>
                            ))}
                        </group>
                    )}
                    {/* Chimney */}
                    {item.state !== 'burnt' && (
                        <mesh position={[alongX ? span * 0.25 : Math.min(w, d) * 0.18, fh / 2 + Math.min(w, d) * 0.38, alongX ? Math.min(w, d) * 0.18 : span * 0.25]} castShadow>
                            <boxGeometry args={[4, 10, 4]} />
                            <meshStandardMaterial color="#6b5244" roughness={1} />
                        </mesh>
                    )}
                    {/* Door on the camera-facing wall + a couple of windows */}
                    <mesh position={[-w * 0.25, -fh / 2 + 5, d / 2 + 0.2]}>
                        <boxGeometry args={[6, 10, 0.4]} />
                        <meshStandardMaterial color="#4a2e1a" roughness={1} />
                    </mesh>
                    {/* Windows go right through the house, so every wall has some */}
                    {[[w * 0.1, 5, d + 0.8, 0], [w * 0.32, 5, d + 0.8, 0], [0, w + 0.8, 5, d * 0.22], [0, w + 0.8, 5, -d * 0.22]].map(([wx, bw, bd, wz], i) => (
                        <mesh key={`w${i}`} position={[wx, fh * 0.1, wz]}>
                            <boxGeometry args={[bw, 5, bd]} />
                            <meshBasicMaterial color={pane} toneMapped={!(getDayFactor() < 0.35)} />
                        </mesh>
                    ))}
                    {/* Packed-earth apron */}
                    <mesh position={[0, -fh / 2 + 0.4, 0]} receiveShadow>
                        <boxGeometry args={[w + 10, 0.8, d + 10]} />
                        <meshStandardMaterial color={winter ? '#c9d1d8' : '#8a7553'} roughness={1} />
                    </mesh>
                    {occ && <StrongpointFittings w={w} d={d} h={fh} flagColor={flagColor} occupant={occupant} burning={item.state === 'burning'} label={occLabel} poleY={fh / 2 + Math.min(w, d) * 0.3} labelY={fh / 2 + Math.min(w, d) * 0.5 + 18} />}
                </ClickableGroup>
            );
        }

        return (
            <ClickableGroup position={[item.x, h / 2, item.y]} onCanvasClick={onCanvasClick}>
                {/* Walls and windows are one mesh in the city's own facade. Every
                    window used to be a mesh of its own, on one wall only. */}
                <mesh castShadow receiveShadow position={[0, -h / 2, 0]} scale={[w, h, d]} geometry={cityBlock(h)}>
                    <meshStandardMaterial color={wallColor} map={facadeTexture()} roughness={0.85} />
                </mesh>

                {/* ── Occupiable strongpoint fittings ─────────────────────── */}
                {occ && <StrongpointFittings w={w} d={d} h={h} flagColor={flagColor} occupant={occupant} burning={item.state === 'burning'} label={occLabel} poleY={h / 2 + (hasSetback ? 13 : 1)} labelY={h / 2 + 26} />}
                {/* Sidewalk base */}
                <mesh position={[0, -h / 2 + 0.4, 0]} receiveShadow>
                    <boxGeometry args={[w + 10, 0.8, d + 10]} />
                    <meshStandardMaterial color="#6b7280" roughness={1} />
                </mesh>
                {/* Roof — concrete, a shade lighter than the walls: the camera
                    looks down on roofs, so near-black roofs made the whole city
                    read as a night scene */}
                <mesh position={[0, h / 2 + 1, 0]} receiveShadow>
                    <boxGeometry args={[w + 2, 2, d + 2]} />
                    <meshStandardMaterial color={['#6b7280', '#5b6472', '#7b8491'][(seed >> 3) % 3]} roughness={0.95} />
                </mesh>
                {/* Upper-floor setback on taller buildings */}
                {hasSetback && (
                    <mesh position={[0, h / 2 + 7, 0]} castShadow>
                        <boxGeometry args={[w - 8, 12, d - 8]} />
                        <meshStandardMaterial color={wallColor} roughness={0.85} />
                    </mesh>
                )}
                {/* Rooftop props (seeded) */}
                {item.state !== 'burnt' && roofProp === 0 && (
                    <group position={[w * 0.22, h / 2 + (hasSetback ? 13 : 0), -d * 0.2]}>
                        <mesh position={[0, 6, 0]} castShadow>
                            <cylinderGeometry args={[4, 4, 7, 10]} />
                            <meshStandardMaterial color="#7c5f46" roughness={1} />
                        </mesh>
                        {[[-2.5, -2.5], [2.5, 2.5], [-2.5, 2.5], [2.5, -2.5]].map(([lx, lz], i) => (
                            <mesh key={i} position={[lx, 1.5, lz]}>
                                <cylinderGeometry args={[0.4, 0.4, 5]} />
                                <meshStandardMaterial color="#44403c" />
                            </mesh>
                        ))}
                    </group>
                )}
                {item.state !== 'burnt' && roofProp === 1 && [[-w * 0.2, d * 0.15], [w * 0.18, -d * 0.18]].map(([lx, lz], i) => (
                    <mesh key={i} position={[lx, h / 2 + 3.5, lz]} castShadow>
                        <boxGeometry args={[6, 3.5, 5]} />
                        <meshStandardMaterial color="#9ca3af" roughness={0.8} />
                    </mesh>
                ))}
                {item.state !== 'burnt' && roofProp === 2 && (
                    <group position={[-w * 0.2, h / 2 + (hasSetback ? 13 : 0), d * 0.15]}>
                        <mesh position={[0, 7, 0]}>
                            <cylinderGeometry args={[0.3, 0.5, 14]} />
                            <meshStandardMaterial color="#71717a" />
                        </mesh>
                        <Blinker position={[0, 14, 0]} />
                    </group>
                )}
            </ClickableGroup>
        );
    } else {
        // Tree Variety based on position hash
        const seed = Math.abs((item.x * 73856093) ^ (item.y * 19349663));
        const type = seed % 3; // 0: Pine, 1: Oak, 2: Poplar
        const scaleMod = 1 + (seed % 50) / 100; // 1.0 - 1.5

        let trunkColor = "#451a03";
        // Three foliage tones per species (seeded per tree) so a wood reads as
        // many trees rather than one colour stamped out — still only 9 cached
        // materials across every tree on the map.
        const shade = (seed >> 4) % 3;
        const PINE = ["#14532d", "#1a5f31", "#0f4726"], OAK = ["#166534", "#1f7a3d", "#2b7f36"], POPLAR = ["#15803d", "#2a8c3f", "#4d8f2f"];
        let leavesColor = type === 0 ? PINE[shade] : (type === 1 ? OAK[shade] : POPLAR[shade]);
        let rot: [number, number, number] = [0, 0, 0];
        let yOffset = 0;

        // Winter: cold-desaturated foliage under the snow caps below
        if (mapType === MapType.WINTER) {
            trunkColor = "#3b2a1a";
            leavesColor = type === 0 ? "#2f4a3c" : (type === 1 ? "#3a5544" : "#48604c");
        }

        // Tree State Visuals
        if (item.state === 'burnt') {
            trunkColor = "#1c1917"; // Burnt wood
            leavesColor = "#262626"; // Ash
        } else if (item.state === 'burning') {
            leavesColor = "#2a1a10"; // Charring; the flames themselves are <Flame> anchors below
        } else if (item.state === 'broken') {
            rot = [Math.PI / 2, 0, seed % 3]; // Fallen
            yOffset = -5;
        }
        // Killed by the ash long ago: a bare snag, which still stops a bullet
        if (mapType === MapType.VOLCANO) {
            const bark = stdMat(item.state === 'burnt' ? '#151212' : '#3b302b');
            return (
                <ClickableGroup position={[item.x, 0, item.y]} onCanvasClick={onCanvasClick}>
                    <group position={[0, item.state === 'broken' ? 4 : 0, 0]} rotation={item.state === 'broken' ? [Math.PI / 2, 0, seed % 3] : [((seed % 13) - 6) * 0.02, seed % 7, (((seed >> 3) % 13) - 6) * 0.02]} scale={scaleMod * 1.05}>
                        <mesh position={[0, 16, 0]} scale={[1, 1.15, 1]} castShadow geometry={GEO_TRUNK} material={bark} />
                        {[[0.75, 27, 5, 0.42, 0.62], [-0.85, 33, -5, 0.36, 0.55], [0.4, 41, 2, 0.4, 0.6], [-0.3, 44, 0, 0.3, 0.5]].map(([lean, y, x, w, l], i) => (
                            <mesh key={i} position={[x, y, (i % 2 ? 3 : -3)]} rotation={[(i % 2 ? 0.5 : -0.5), 0, -lean]} scale={[w, l, w]} castShadow geometry={GEO_TRUNK} material={bark} />
                        ))}
                    </group>
                    {item.state === 'burning' && [[0, 22, 2, 13], [-4, 34, 2, 11]].map(([fx, fy, fz, fs], i) => <Flame key={i} position={[fx, fy, fz]} size={fs} />)}
                </ClickableGroup>
            );
        }
        const burning = item.state === 'burning';
        const leafMat = shadedMat(leavesColor, burning ? '#5c1a05' : '#000000'); // embers glowing in the crown
        // A stand of trees was every trunk dead upright at the same proportions.
        // A seeded lean and a slightly squatter or lankier build (both derived
        // from the position hash, so a tree never changes between frames) break
        // the repetition without another material or draw call.
        const lean = item.state === 'broken' ? 0 : ((seed % 13) - 6) * 0.012;
        const lean2 = item.state === 'broken' ? 0 : (((seed >> 3) % 13) - 6) * 0.012;
        const build = 0.88 + ((seed >> 6) % 9) * 0.045; // 0.88..1.24 height-vs-width
        return (
            <ClickableGroup position={[item.x, 0, item.y]} onCanvasClick={onCanvasClick}>
                <group rotation={rot} position={[0, yOffset, 0]} scale={scaleMod}>
                  <group rotation={[lean, (seed % 7) * 0.9, lean2]} scale={[1, build, 1]}>
                    {/* Trunk */}
                    <mesh position={[0, 15, 0]} castShadow geometry={GEO_TRUNK} material={stdMat(trunkColor)} />

                    {/* Leaves */}
                    {type === 0 && ( // Pine — three stacked tiers
                        <group>
                            <mesh position={[0, 34, 0]} castShadow geometry={LEAF_PINE_1} material={leafMat} />
                            <mesh position={[0, 50, 0]} castShadow geometry={LEAF_PINE_2} material={leafMat} />
                            <mesh position={[0, 64, 0]} castShadow geometry={LEAF_PINE_3} material={leafMat} />
                            {/* Snow caps: a white mini-cone flush on each tier's tip
                                (shared geometry, cached white material — cheap) */}
                            {mapType === MapType.WINTER && (!item.state || item.state === 'normal') && (
                                <group>
                                    <mesh position={[0, 42, 0]} scale={0.45} geometry={GEO_PINE_1} material={stdMat('#eef2f7')} />
                                    <mesh position={[0, 57, 0]} scale={0.45} geometry={GEO_PINE_2} material={stdMat('#eef2f7')} />
                                    <mesh position={[0, 69.5, 0]} scale={0.5} geometry={GEO_PINE_3} material={stdMat('#eef2f7')} />
                                </group>
                            )}
                        </group>
                    )}
                    {type === 1 && ( // Oak — clustered canopy
                        <group>
                            <mesh position={[0, 50, 0]} scale={22} castShadow geometry={LEAF_CANOPY} material={leafMat} />
                            <mesh position={[12, 42, 6]} scale={14} castShadow geometry={LEAF_CANOPY} material={leafMat} />
                            <mesh position={[-11, 44, -5]} scale={13} castShadow geometry={LEAF_CANOPY} material={leafMat} />
                        </group>
                    )}
                    {type === 2 && ( // Poplar
                        <mesh position={[0, 45, 0]} castShadow geometry={LEAF_POPLAR} material={leafMat} />
                    )}
                    {burning && ([[0, 26, 8, 15], [-7, 38, 4, 13], [6, 48, 2, 12]] as const).map(([fx, fy, fz, fs], i) => (
                        <Flame key={i} position={[fx, fy, fz]} size={fs * scaleMod} />
                    ))}
                  </group>
                </group>
            </ClickableGroup>
        );
    }
};

// Puts a prop on the ground where it stands. What lies flat (a wreck, a shell
// hole) leans with the slope; a house is dug into it, so its downhill wall
// does not hang in the air.
const TerrainItemInner = (props: TerrainItemProps) => {
    const { item } = props;
    if (item.type === 'hill') return <TerrainItemBody {...props} />;
    // A wreck is a vehicle's model, and sinks at the end: it stays its own object
    if (item.type === 'wreck') return <Seated {...props} />;
    return <Baked><Seated {...props} /></Baked>;
};
const Seated = (props: TerrainItemProps) => {
    const { item } = props;
    if (item.type === 'bridge') return <TerrainItemBody {...props} />;
    let y = lift(item.x, item.y);
    if (item.type === 'building') {
        const w = (item.width || 30) / 2, d = (item.height || 30) / 2;
        y = Math.min(y, lift(item.x - w, item.y - d), lift(item.x + w, item.y - d), lift(item.x - w, item.y + d), lift(item.x + w, item.y + d));
    }
    if (y <= 0) return <TerrainItemBody {...props} />;
    const leans = item.type === 'wreck' || item.type === 'crater' || item.type === 'crate' || item.type === 'barrel';
    return (
        <group position={[item.x, y, item.y]} quaternion={leans ? seat(item.x, item.y, new THREE.Quaternion()) : new THREE.Quaternion()}>
            <group position={[-item.x, 0, -item.y]}><TerrainItemBody {...props} /></group>
        </group>
    );
};

// Terrain only changes on state/health transitions — memoize aggressively.
// Fire is <Flame> anchors animated on the GPU, so a burning tree or house no
// longer opts out: it used to re-render on every frame just to swap two oranges.
const TerrainItem = React.memo(TerrainItemInner, (prev, next) =>
    prev.item === next.item &&
    prev.mapType === next.mapType &&
    prev.onCanvasClick === next.onCanvasClick &&
    prev.itemState === next.itemState &&
    prev.itemHealth === next.itemHealth &&
    prev.itemOccupant === next.itemOccupant &&
    prev.itemGarrison === next.itemGarrison
);
// Health as the renderer cares about it. Burning trees and wrecks use health as
// a burn timer that moves every tick; feeding that raw into the memo compare
// re-rendered them constantly for a number nothing draws. Wrecks only animate
// their final sink (last 300 ticks); trees never read it.
const renderedHealth = (t: TerrainObject) =>
    t.type === 'tree' ? undefined : t.type === 'wreck' ? Math.min(300, t.health ?? 0) : t.health;

// The engine changes the ground in place, and this renders with every tick: two
// hundred items are looked over here for less than React needs to do nothing.
const useTerrainNews = (terrain: TerrainObject[]): number => {
    const seen = useRef<{ list: TerrainObject[], was: unknown[], news: number }>({ list: [], was: [], news: 0 }).current;
    let changed = seen.list !== terrain || seen.was.length !== terrain.length * 6;
    if (changed) { seen.list = terrain; seen.was = new Array(terrain.length * 6); }
    for (let i = 0, k = 0; i < terrain.length; i++, k += 6) {
        const t = terrain[i], w = seen.was, health = renderedHealth(t), men = t.garrisonUnits?.length ?? 0, kind = t.breach ? 'breach' : t.type;
        if (w[k] === t && w[k + 1] === t.state && w[k + 2] === health && w[k + 3] === t.occupant && w[k + 4] === men && w[k + 5] === kind) continue;
        w[k] = t; w[k + 1] = t.state; w[k + 2] = health; w[k + 3] = t.occupant; w[k + 4] = men; w[k + 5] = kind;
        changed = true;
    }
    if (changed) seen.news++;
    return seen.news;
};
const TerrainItems = React.memo(({ terrain, onCanvasClick, mapType }: { terrain: TerrainObject[], news: number, onCanvasClick: (x: number, y: number) => void, mapType: MapType }) => <>
    {terrain.map(t => {
        if (t.type === 'river' || t.type === 'bed' || t.type === 'rail' || t.breach || t.landmark) return null; // drawn whole by RiverRenderer, Railway and Landmarks
        return <TerrainItem key={t.id} item={t} itemState={t.state} itemHealth={renderedHealth(t)} itemOccupant={t.occupant ?? null} itemGarrison={t.garrisonUnits?.length ?? 0} onCanvasClick={onCanvasClick} mapType={mapType} />;
    })}
</>);

const Flyover3D = ({ fly }: { fly: any }) => {
    const altitude = 120; // Plane flight height

    // Calculate bomb drop position if dropping
    let bombJsx = null;
    if (fly.canisterY !== undefined && fly.targetPos) {
        const totalDist = Math.max(1, fly.targetPos.y - fly.altitudeY);
        const distCovered = Math.max(0, fly.canisterY - fly.altitudeY);
        const progress = Math.min(1, distCovered / totalDist);
        const bombH = altitude * (1 - progress);

        bombJsx = (
            <mesh position={[fly.targetPos.x, bombH, fly.canisterY]}>
                <cylinderGeometry args={[3, 3, 8]} />
                <meshStandardMaterial color="#333" />
            </mesh>
        );
    }

    const isGunship = fly.type === UnitType.GUNSHIP;

    return (
        <group>
            {/* Plane / Gunship */}
            <group position={[fly.currentX, altitude, fly.altitudeY]} rotation={[0, fly.speed >= 0 ? 0 : Math.PI, 0]}>
                {isGunship ? (
                    // AC-130 Gunship — wider, darker, with gun pods
                    <group>
                        {/* Wide fuselage */}
                        <mesh castShadow rotation={[0, 0, -Math.PI / 2]}>
                            <coneGeometry args={[14, 50, 8]} />
                            <meshStandardMaterial color="#1e293b" />
                        </mesh>
                        <mesh position={[0, 0, 0]}>
                            <boxGeometry args={[20, 5, 55]} />
                            <meshStandardMaterial color="#0f172a" />
                        </mesh>
                        {/* Wing guns */}
                        <mesh position={[0, -4, -30]} rotation={[0, 0, -Math.PI / 2]}>
                            <cylinderGeometry args={[1.5, 1.5, 18]} />
                            <meshStandardMaterial color="#334155" />
                        </mesh>
                        <mesh position={[0, -4, 30]} rotation={[0, 0, -Math.PI / 2]}>
                            <cylinderGeometry args={[1.5, 1.5, 18]} />
                            <meshStandardMaterial color="#334155" />
                        </mesh>
                        {/* Engine pods */}
                        {[-20, 20].map((z, i) => (
                            <mesh key={i} position={[0, 0, z]}>
                                <cylinderGeometry args={[5, 5, 12]} />
                                <meshStandardMaterial color="#1e293b" />
                            </mesh>
                        ))}
                        {/* Firing flash */}
                        {fly.shotTimer === 1 && (
                            <group position={[-20, -4, 0]} rotation={[0, 0, Math.PI / 2]}>
                                <MuzzleFlash size={4} color="#f97316" />
                            </group>
                        )}
                    </group>
                ) : (
                    // Standard attack plane
                    <group>
                        <mesh castShadow rotation={[0, 0, -Math.PI / 2]}>
                            <coneGeometry args={[10, 40, 8]} />
                            <meshStandardMaterial color="#334155" />
                        </mesh>
                        <mesh position={[0, 0, 0]}>
                            <boxGeometry args={[15, 2, 40]} />
                            <meshStandardMaterial color="#475569" />
                        </mesh>
                    </group>
                )}
                {/* Health bar */}
                {fly.health < 40 && (
                    <mesh position={[0, 15, 0]}>
                        <boxGeometry args={[20 * (fly.health / 40), 2, 2]} />
                        <meshBasicMaterial color="#22c55e" />
                    </mesh>
                )}
            </group>

            {/* Falling Bomb / Canister */}
            {bombJsx}
        </group>
    );
};

// Supply crate: parachutes down, then sits beaconed until claimed or despawned
const CRATE_COLORS: Record<SupplyCrate['type'], string> = { cash: '#fbbf24', squad: '#60a5fa', medkit: '#4ade80', gold: '#fbbf24' };
const SupplyCrate3D = ({ crate }: { crate: SupplyCrate }) => {
    const color = CRATE_COLORS[crate.type];
    const landed = crate.alt <= 0;
    const fading = crate.life < 240 ? (Math.floor(Date.now() / 200) % 2 === 0 ? 0.4 : 1) : 1; // blink before despawn
    return (
        <group position={[crate.x, crate.alt + lift(crate.x, crate.y), crate.y]}>
            {/* Gold off the train is a heap, not a parcel */}
            {crate.type === 'gold' ? <GoldHeap /> : <group rotation={[0, 0.5, 0]}>
                <mesh position={[0, 4, 0]} castShadow>
                    <boxGeometry args={[10, 8, 10]} />
                    <meshStandardMaterial color="#78350f" roughness={1} transparent opacity={fading} />
                </mesh>
                <mesh position={[0, 4, 0]}>
                    <boxGeometry args={[10.3, 2.2, 10.3]} />
                    <meshBasicMaterial color={color} toneMapped={false} transparent opacity={fading} />
                </mesh>
            </group>}
            {/* Down on its own rocket where a parachute has nothing to hold on to */}
            {!landed && AIRLESS && <group rotation={[Math.PI, 0, 0]}><Flame size={13} /></group>}
            {/* Parachute while descending */}
            {!landed && !AIRLESS && (
                <group position={[0, 22, 0]}>
                    <mesh>
                        <sphereGeometry args={[14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                        <meshStandardMaterial color="#e7e5e4" side={THREE.DoubleSide} />
                    </mesh>
                    {[[-8, 0], [8, 0], [0, -8], [0, 8]].map(([lx, lz], i) => (
                        <mesh key={i} position={[lx * 0.5, -7, lz * 0.5]} rotation={[lz !== 0 ? (lz > 0 ? -0.5 : 0.5) : 0, 0, lx !== 0 ? (lx > 0 ? 0.5 : -0.5) : 0]}>
                            <cylinderGeometry args={[0.15, 0.15, 15]} />
                            <meshBasicMaterial color="#d6d3d1" />
                        </mesh>
                    ))}
                </group>
            )}
            {/* Landing beacon */}
            {landed && (
                <group>
                    <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={1 + 0.12 * Math.sin(Date.now() * 0.008)}>
                        <ringGeometry args={[14, 17, 24]} />
                        <meshBasicMaterial color={color} transparent opacity={0.6 * fading} toneMapped={false} depthWrite={false} />
                    </mesh>
                    <mesh position={[0, 20, 0]}>
                        <cylinderGeometry args={[0.6, 1.4, 32, 6]} />
                        <meshBasicMaterial color={color} transparent opacity={0.35 * fading} toneMapped={false} depthWrite={false} />
                    </mesh>
                </group>
            )}
        </group>
    );
};

// Orbital laser: red designator line, then a blinding column from the sky
const SatelliteLaser3D = ({ laser }: { laser: LaserStrike }) => {
    const DESIGNATE = 55;
    const active = laser.maxLife - laser.life > DESIGNATE;
    const endFade = Math.min(1, laser.life / 25); // wind-down
    if (!active) {
        // Thin pulsing designator
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.03);
        return (
            <group position={[laser.x, lift(laser.x, laser.y), laser.y]}>
                <mesh position={[0, 250, 0]}>
                    <cylinderGeometry args={[0.7, 0.7, 500, 6]} />
                    <meshBasicMaterial color="#ef4444" transparent opacity={0.5 + 0.4 * pulse} toneMapped={false} />
                </mesh>
                <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[laser.radius - 2, laser.radius, 32]} />
                    <meshBasicMaterial color="#ef4444" transparent opacity={0.4 + 0.5 * pulse} toneMapped={false} depthWrite={false} />
                </mesh>
            </group>
        );
    }
    const wobble = 1 + 0.12 * Math.sin(Date.now() * 0.02);
    return (
        <group position={[laser.x, lift(laser.x, laser.y), laser.y]}>
            {/* Core beam */}
            <mesh position={[0, 250, 0]}>
                <cylinderGeometry args={[3.2 * wobble, 4.2 * wobble, 500, 10]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.95 * endFade} toneMapped={false} />
            </mesh>
            {/* Outer glow sheath */}
            <mesh position={[0, 250, 0]}>
                <cylinderGeometry args={[8 * wobble, 10 * wobble, 500, 10]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.3 * endFade} toneMapped={false} depthWrite={false} />
            </mesh>
            {/* Impact flare */}
            <mesh position={[0, 3, 0]} scale={wobble}>
                <sphereGeometry args={[laser.radius * 0.35, 12, 10]} />
                <meshBasicMaterial color="#e0f2fe" transparent opacity={0.85 * endFade} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[laser.radius * 0.7, laser.radius, 32]} />
                <meshBasicMaterial color="#bae6fd" transparent opacity={0.5 * endFade} toneMapped={false} depthWrite={false} />
            </mesh>
            <GroundGlow radius={laser.radius * 3} color="#7dd3fc" opacity={0.8 * endFade} />
        </group>
    );
};

const Missile3D = ({ m }: { m: any }) => {
    // Sea-launched cruise missile: a BIG one — flies low and level toward the target
    if (m.isCruise) {
        const angle = Math.atan2(m.velocity.y, m.velocity.x);
        const bob = Math.sin(Date.now() * 0.02) * 1.2;
        return (
            <group position={[m.current.x, 24 + bob + liftAt(m.current.x, m.current.y, 24), m.current.y]} rotation={[0, -angle, 0]}>
                {/* Fat fuselage with red warhead band */}
                <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[4, 4, 36, 12]} />
                    <meshStandardMaterial color="#64748b" />
                </mesh>
                <mesh position={[13, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[4.1, 4.1, 3, 12]} />
                    <meshStandardMaterial color="#b91c1c" />
                </mesh>
                <mesh position={[21, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
                    <coneGeometry args={[4, 8, 12]} />
                    <meshStandardMaterial color="#475569" />
                </mesh>
                {/* Air intake under the belly */}
                <mesh position={[-6, -4, 0]}>
                    <boxGeometry args={[8, 2.5, 3.5]} />
                    <meshStandardMaterial color="#334155" />
                </mesh>
                {/* Big stub wings + cruciform tail */}
                <mesh position={[-4, 0, 0]}>
                    <boxGeometry args={[9, 0.8, 24]} />
                    <meshStandardMaterial color="#475569" />
                </mesh>
                <mesh position={[-15, 2.5, 0]}>
                    <boxGeometry args={[5, 7, 0.8]} />
                    <meshStandardMaterial color="#475569" />
                </mesh>
                <mesh position={[-15, 0, 0]}>
                    <boxGeometry args={[5, 0.8, 12]} />
                    <meshStandardMaterial color="#475569" />
                </mesh>
                {/* Exhaust plume */}
                <mesh position={[-20, 0, 0]}>
                    <sphereGeometry args={[2.8, 8, 8]} />
                    <meshBasicMaterial color="#fb923c" toneMapped={false} />
                </mesh>
                <mesh position={[-24, 0, 0]} scale={[2, 0.8, 0.8]}>
                    <sphereGeometry args={[1.8, 6, 6]} />
                    <meshBasicMaterial color="#fde68a" toneMapped={false} transparent opacity={0.7} />
                </mesh>
                {/* Shadow blob racing along the ground below */}
                <mesh position={[0, -23 - bob, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[9, 12]} />
                    <meshBasicMaterial color="black" transparent opacity={0.25} depthWrite={false} />
                </mesh>
            </group>
        );
    }
    if (m.bomb) {
        const k = 1 - Math.max(0, Math.min(1, (m.target.y - m.current.y) / 10)), ground = lift(m.target.x, m.target.y);
        return (
            <group position={[m.current.x, ground + (m.bomb - ground) * (1 - k * k), m.target.y]} rotation={[0, 0, (m.velocity.x < 0 ? 1 : -1) * k * 1.3]}>
                <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[1.9, 1.3, 9, 10]} />
                    <meshStandardMaterial color="#3f4a36" />
                </mesh>
                <mesh position={[-4.6, 0, 0]}><boxGeometry args={[3, 5, 0.6]} /><meshStandardMaterial color="#a8a29e" /></mesh>
                <mesh position={[-4.6, 0, 0]}><boxGeometry args={[3, 0.6, 5]} /><meshStandardMaterial color="#a8a29e" /></mesh>
            </group>
        );
    }
    // Interpolate height for missile dive
    const startZ = 35;
    const totalDist = Math.max(1, m.target.y - startZ);
    const currentDist = Math.max(0, m.current.y - startZ);
    const progress = Math.min(1, currentDist / totalDist);
    // Start height 120 (plane level), End height 0
    const height = 120 * (1 - progress);

    const angle = Math.atan2(m.velocity.y, m.velocity.x); // In X/Z plane

    return (
        <group position={[m.current.x, height, m.current.y]} rotation={[0, -angle, 0]}>
            <group rotation={[Math.PI / 4 * progress, 0, 0]}> {/* Pitch down as it gets closer */}
                <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[4, 4, 15, 8]} />
                    <meshStandardMaterial color="#f97316" emissive="#f97316" />
                </mesh>
            </group>
        </group>
    );
}

// Urban street furniture: faded dashed lane lines splitting the field into the
// three spawn lanes, so the bare asphalt reads as a city street grid.
const UrbanRoadMarkings = React.memo(({ mapType }: { mapType: MapType }) => {
    if (mapType !== MapType.URBAN) return null;
    const span = CANVAS_HEIGHT - HORIZON_Y;
    const lanes = [HORIZON_Y + span / 3, HORIZON_Y + (2 * span) / 3];
    const DASHES = 16;
    return (
        <group>
            {lanes.map((y, li) => (
                <group key={li}>
                    {Array.from({ length: DASHES }, (_, i) => (
                        <mesh key={i} position={[(i + 0.5) * (CANVAS_WIDTH / DASHES), 0.55, y]} rotation={[-Math.PI / 2, 0, 0]}>
                            <planeGeometry args={[26, 2.4]} />
                            <meshBasicMaterial color="#eab308" transparent opacity={0.28} depthWrite={false} />
                        </mesh>
                    ))}
                </group>
            ))}
        </group>
    );
});

// A tuft of blades on an alpha-cut billboard. Two crossed quads read as a 3D
// clump from any angle for two triangles each; the old cone geometry read as a
// scattering of little green pyramids at close zoom.
const grassTuftTexture = (() => {
    let tex: THREE.CanvasTexture | null | undefined;
    return (): THREE.CanvasTexture | null => {
        if (tex !== undefined) return tex;
        tex = null;
        if (typeof document !== 'undefined') {
            const W = 64, H = 64;
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            const ctx = cv.getContext('2d');
            if (ctx) {
                const rnd = lcg(31337);
                ctx.clearRect(0, 0, W, H);
                // Blades fan out from the base; each is a tapered quadratic sliver
                for (let i = 0; i < 9; i++) {
                    const baseX = W * (0.2 + rnd() * 0.6);
                    const tipX = baseX + (rnd() - 0.5) * W * 0.5;
                    const tipY = H * (0.06 + rnd() * 0.42);
                    const wBase = 1.6 + rnd() * 2.2;

                    ctx.beginPath();
                    ctx.moveTo(baseX - wBase, H);
                    ctx.quadraticCurveTo(baseX - wBase * 0.6, (H + tipY) / 2, tipX, tipY);
                    ctx.quadraticCurveTo(baseX + wBase * 0.6, (H + tipY) / 2, baseX + wBase, H);
                    ctx.closePath();
                    // Greyscale: the per-instance colour supplies the hue, so
                    // the texture only carries shading (dark root, bright tip)
                    const v = 150 + Math.floor(rnd() * 40);
                    const g = ctx.createLinearGradient(0, H, 0, tipY);
                    g.addColorStop(0, `rgb(${Math.round(v * 0.5)},${Math.round(v * 0.5)},${Math.round(v * 0.5)})`);
                    g.addColorStop(1, `rgb(${Math.min(255, Math.round(v * 1.5))},${Math.min(255, Math.round(v * 1.5))},${Math.min(255, Math.round(v * 1.5))})`);
                    ctx.fillStyle = g;
                    ctx.fill();
                }
                tex = new THREE.CanvasTexture(cv);
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.anisotropy = 4;
            }
        }
        return tex;
    };
})();
const GEO_GRASS_TUFT = (() => {
    const a = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const b = a.clone().rotateY(Math.PI / 2);
    return mergeBufferGeometries([a, b]) ?? a;
})();
const MAT_GRASS_TUFT = new THREE.MeshStandardMaterial({
    map: grassTuftTexture(), transparent: true, alphaTest: 0.42, side: THREE.DoubleSide, forceSinglePass: true, roughness: 1,
});

// Static instanced ground scatter: grass tufts (countryside) / dry shrubs (desert)
const GroundScatter = React.memo(({ mapType, terrain }: { mapType: MapType, terrain: TerrainObject[] }) => {
    const grassRef = useRef<THREE.InstancedMesh>(null!);
    const bushRef = useRef<THREE.InstancedMesh>(null!);
    const active = mapType !== MapType.URBAN; // city streets stay bare

    // Per-map planting: a handful of tones so the field mottles like real ground
    // instead of reading as one flat slab, plus low bushes for silhouette depth.
    // Kept muted and low so units still pop against it.
    const plan = useMemo(() => {
        if (mapType === MapType.DESERT)
            return { tufts: 170, bushes: 16, grassTones: ['#a16207', '#ca8a04', '#854d0e'], bushTone: '#6b4310' };
        if (mapType === MapType.ARCHIPELAGO)
            return { tufts: 300, bushes: 28, grassTones: ['#2f8a4a', '#3d9c55', '#4fa85a'], bushTone: '#1f6b3a' };
        if (mapType === MapType.MOON) // pebbles
            return { tufts: 0, bushes: 90, grassTones: ['#8b8c91'], bushTone: '#85868b' };
        if (mapType === MapType.VOLCANO) // a few burnt stalks, and cinders
            return { tufts: 60, bushes: 34, grassTones: ['#5b4a3c', '#463a33', '#6b5644'], bushTone: '#2a2423' };
        if (mapType === MapType.WINTER) // dead straw and frost poking through the snow
            return { tufts: 140, bushes: 16, grassTones: ['#9c9270', '#a8b3bc', '#c3ccd3'], bushTone: '#44554d' };
        // COUNTRYSIDE — a shade lighter than the turf texture so tufts read as
        // grass catching the light, not as dark spikes
        return { tufts: 300, bushes: 28, grassTones: ['#4c8a28', '#5a9a36', '#6aa63e'], bushTone: '#2f6b1e' };
    }, [mapType]);

    useEffect(() => {
        if (!active) return;
        const rand = (i: number, salt: number) => {
            const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
            return v - Math.floor(v);
        };
        const dummy = new THREE.Object3D();
        const col = new THREE.Color();

        // Nothing grows in the river. Reject any planting that lands on a water
        // channel or a bridge deck (bridges span the water). Resampling keeps the
        // density up right to the bank instead of leaving a bald strip.
        const blockers = terrain
            .filter(t => t.type === 'river' || t.type === 'bed' || t.type === 'bridge')
            .map(t => ({ x: t.x, y: t.y, hw: (t.width || 40) / 2, hh: (t.height || 22) / 2 }));
        const rail = terrain.find(t => t.type === 'rail')?.rail;
        const inWater = (x: number, z: number, margin: number) =>
            (!!rail && Math.abs(x - railX(rail, z)) < 12 + margin) ||
            blockers.some(b => Math.abs(x - b.x) < b.hw + margin && Math.abs(z - b.y) < b.hh + margin);

        // Grass tufts — dense, colour-varied, some blades standing taller than others
        if (grassRef.current) {
            const tones = plan.grassTones.map(c => new THREE.Color(c));
            for (let i = 0; i < plan.tufts; i++) {
                let x = 0, z = 0;
                for (let tries = 0; tries < 5; tries++) {
                    x = 20 + rand(i, tries === 0 ? 1 : 20 + tries) * (CANVAS_WIDTH - 40);
                    z = HORIZON_Y + 16 + rand(i, tries === 0 ? 2 : 40 + tries) * (CANVAS_HEIGHT - HORIZON_Y - 32);
                    if (!inWater(x, z, 8)) break;
                }
                // The tuft geometry stands ON its origin (base at y=0), so the
                // instance sits on the ground and scale y IS its height
                const s = inWater(x, z, 8) ? 0 : 3.2 + rand(i, 3) * 3.4; // still wet after retries → hide
                dummy.position.set(x, lift(x, z), z);
                dummy.scale.set(s, s * (1.05 + rand(i, 5) * 0.5), s);
                dummy.rotation.set(0, rand(i, 4) * Math.PI * 2, 0);
                dummy.updateMatrix();
                grassRef.current.setMatrixAt(i, dummy.matrix);
                grassRef.current.setColorAt(i, tones[Math.floor(rand(i, 6) * tones.length) % tones.length]);
            }
            grassRef.current.instanceMatrix.needsUpdate = true;
            if (grassRef.current.instanceColor) grassRef.current.instanceColor.needsUpdate = true;
        }

        // Low bushes — faceted green mounds that break the horizon of the field
        // (distinct from the grey rock props by their colour).
        if (bushRef.current) {
            const base = new THREE.Color(plan.bushTone);
            for (let i = 0; i < plan.bushes; i++) {
                let x = 0, z = 0;
                for (let tries = 0; tries < 5; tries++) {
                    x = 30 + rand(i, tries === 0 ? 11 : 50 + tries) * (CANVAS_WIDTH - 60);
                    z = HORIZON_Y + 22 + rand(i, tries === 0 ? 12 : 70 + tries) * (CANVAS_HEIGHT - HORIZON_Y - 44);
                    if (!inWater(x, z, 16)) break;
                }
                const s = inWater(x, z, 16) ? 0 : (3.5 + rand(i, 13) * 3.5) * (mapType === MapType.MOON ? 0.36 : 1); // still wet after retries → hide
                dummy.position.set(x, s * 0.55 + lift(x, z), z);
                dummy.scale.set(s * 1.3, s, s * 1.3);
                dummy.rotation.set(0, rand(i, 14) * Math.PI * 2, 0);
                dummy.updateMatrix();
                bushRef.current.setMatrixAt(i, dummy.matrix);
                bushRef.current.setColorAt(i, col.copy(base).offsetHSL(0, 0, (rand(i, 15) - 0.5) * 0.12));
            }
            bushRef.current.instanceMatrix.needsUpdate = true;
            if (bushRef.current.instanceColor) bushRef.current.instanceColor.needsUpdate = true;
        }
    }, [mapType, active, plan, terrain]);

    if (!active) return null;
    return (
        <group>
            <instancedMesh ref={grassRef} args={[GEO_GRASS_TUFT, MAT_GRASS_TUFT, plan.tufts]} frustumCulled={false} />
            <instancedMesh ref={bushRef} args={[undefined as any, undefined as any, plan.bushes]} frustumCulled={false}>
                <dodecahedronGeometry args={[1, 0]} />
                <meshStandardMaterial roughness={1} flatShading />
            </instancedMesh>
        </group>
    );
});

const GROUND_SIZE = 9000; // far larger than the field: the edge used to show as a hard horizon line once the haze thinned
const GroundPlane = React.memo(({ onCanvasClick, targetingInfo, mapType }: { onCanvasClick: (x: number, y: number) => void, targetingInfo: { team: Team, type: UnitType } | null, mapType: MapType }) => {
    // The archipelago's ground ends at the coast; everywhere else it runs on
    // under the hills far past anything the camera can see.
    const geo = useMemo(() => {
        const [w, d] = mapType === MapType.ARCHIPELAGO ? [CANVAS_WIDTH + 62, 464] : [GROUND_SIZE, GROUND_SIZE];
        return worldUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(CANVAS_WIDTH / 2, -1, mapType === MapType.ARCHIPELAGO ? 264 : CANVAS_HEIGHT / 2));
    }, [mapType]);
    useEffect(() => () => geo.dispose(), [geo]);

    return (
        <mesh
            geometry={geo}
            receiveShadow
            material={landMaterial(mapType, false)}
            onClick={(e) => {
                e.stopPropagation();
                onCanvasClick(e.point.x, e.point.z);
            }}
            onPointerOver={() => {
                if (targetingInfo) document.body.style.cursor = 'crosshair';
            }}
            onPointerMove={(e) => {
                if (targetingInfo && targetingInfo.type === UnitType.NUKE) {
                    const isWest = targetingInfo.team === Team.WEST;
                    const x = e.point.x; // 3D x is logic x
                    const invalid = (isWest && x < 400) || (!isWest && x > 400);
                    document.body.style.cursor = invalid ? 'not-allowed' : 'crosshair';
                } else if (targetingInfo) {
                    document.body.style.cursor = 'crosshair';
                }
            }}
            onPointerOut={() => document.body.style.cursor = 'default'}
        />
    );
});

// -- Main Scene Component --

// ── Home framing ────────────────────────────────────────────────────────────
// The view a battle opens on, and the one "reset" returns to. It used to be one
// fixed point 735 units up and out, which on a wide screen left a third of the
// picture to empty ground and drew the armies small. Now the camera comes as
// close as the shape of the window allows with the whole field still in it.
const FOV = 45;
const HOME_TARGET = [CANVAS_WIDTH / 2, 0, 262] as [number, number, number];
const HOME_PITCH = THREE.MathUtils.degToRad(49);
const homeDistance = (aspect: number): number => {
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const s = Math.sin(HOME_PITCH), c = Math.cos(HOME_PITCH);
    let need = 0;
    // Field corners that have to be in frame, and how far up the picture the
    // far ones may sit (the scoreboard is up there)
    for (const [z, limit] of [[HORIZON_Y - 8, 0.74], [CANVAS_HEIGHT + 4, 0.97]] as const) {
        const back = HOME_TARGET[2] - z; // distance beyond the target, along the ground
        // view-space depth = dist + back * c, height = back * s, half width = 400 + margin
        need = Math.max(need, Math.abs(back) * s / (tan * limit) - back * c, (CANVAS_WIDTH / 2 + 14) / (tan * aspect * 0.985) - back * c);
    }
    return Math.min(1250, need);
};

// Applies the framing on mount and again when the window changes shape, unless
// the player has moved the camera since.
const HomeFrame = ({ controls }: { controls: React.MutableRefObject<any> }) => {
    const { camera, size } = useThree();
    const home = useRef<THREE.Vector3 | null>(null);
    useEffect(() => {
        const frame = () => {
            const c = controls.current;
            if (!c) return false;
            const moved = home.current && camera.position.distanceTo(home.current) > 1;
            const d = homeDistance(size.width / Math.max(1, size.height));
            home.current = new THREE.Vector3(HOME_TARGET[0], HOME_TARGET[1] + d * Math.sin(HOME_PITCH), HOME_TARGET[2] + d * Math.cos(HOME_PITCH));
            // What reset() returns to, even when the view itself is left alone
            c.target0.set(...HOME_TARGET);
            c.position0.copy(home.current);
            if (!moved) c.reset();
            return true;
        };
        if (frame()) return;
        // OrbitControls mounts async inside the R3F canvas, so retry briefly
        const t = setInterval(() => { if (frame()) clearInterval(t); }, 50);
        return () => clearInterval(t);
    }, [camera, size.width, size.height, controls]);
    return null;
};

/** The closing shot: from wherever the view is to the headquarters that falls, and slowly
 *  closer. For whoever asked for less motion it is a cut to a still picture instead. */
const FINALE_ANGLES = [40, 55, 25, 70, 8, 85, -25, 105, -50];
const clearAngle = (terrain: TerrainObject[], x: number, inward: number) => {
    // How much stands between the camera and the building, seen from there
    const blocked = (deg: number) => {
        const dx = inward * Math.cos(deg * Math.PI / 180), dz = Math.sin(deg * Math.PI / 180);
        return terrain.filter(t => {
            if ((t.type !== 'tree' && t.type !== 'building') || t.state === 'broken' || t.state === 'burnt') return false;
            const along = (t.x - x) * dx + (t.y - HQ_Y) * dz, aside = Math.abs((t.x - x) * dz - (t.y - HQ_Y) * dx);
            return along > 40 && along < 245 && aside < (t.type === 'tree' ? 24 : t.size * 1.3) + 45 * (1 - along / 245);
        }).length;
    };
    const n = FINALE_ANGLES.map(blocked);
    return FINALE_ANGLES[n.indexOf(Math.min(...n))] * Math.PI / 180;
};
const FinaleCam = ({ loser, terrain, controls }: { loser: Team | null, terrain: TerrainObject[], controls: React.MutableRefObject<any> }) => {
    const { camera } = useThree();
    const from = useRef<{ pos: THREE.Vector3, rot: THREE.Quaternion, fov: number, t: number, a: number } | null>(null);
    const goal = useMemo(() => ({ pos: new THREE.Vector3(), rot: new THREE.Quaternion(), m: new THREE.Matrix4() }), []);
    useFrame(({ invalidate }, dt) => {
        if (!loser) { from.current = null; return; }
        const cam = camera as THREE.PerspectiveCamera;
        const inward = loser === Team.WEST ? 1 : -1, x = loser === Team.WEST ? -HQ_OUT : CANVAS_WIDTH + HQ_OUT;
        const f = from.current ??= { pos: cam.position.clone(), rot: cam.quaternion.clone(), fov: cam.fov, t: 0, a: clearAngle(terrain, x, inward) };
        if (f.t < 4) invalidate();
        f.t += Math.min(dt, 0.25); // a slow machine sees fewer pictures, not a camera that arrives too late
        if (controls.current) controls.current.enabled = false;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const near = still ? 0.85 : 1 - 0.07 * Math.min(f.t, 4);
        goal.pos.set(x + inward * Math.cos(f.a) * 230 * near, 78 * near + 8, HQ_Y + Math.sin(f.a) * 230 * near);
        goal.rot.setFromRotationMatrix(goal.m.lookAt(goal.pos, new THREE.Vector3(x + inward * 6, 24, HQ_Y), cam.up));
        const k = still ? 1 : Math.min(1, f.t / 1.05), e = k * k * (3 - 2 * k);
        cam.position.copy(f.pos).lerp(goal.pos, e);
        cam.quaternion.copy(f.rot).slerp(goal.rot, e);
        cam.fov = f.fov + (45 - f.fov) * e;
        cam.updateProjectionMatrix();
    });
    return null;
};

// ── The chase camera ────────────────────────────────────────────────────────
// While a unit is being driven (wheel.ts) the camera rides behind it, looking
// where the driver looks, and works out what ground the crosshair is on. When he
// gets out it flies back to the view he left.
const CHASE_FOV = 58;
const chaseRig = (t: UnitType): { up: number, back: number } =>
    t === UnitType.HELICOPTER || t === UnitType.FIGHTER ? { up: 24, back: 84 }
    : t === UnitType.ARTILLERY || t === UnitType.BUNKER || t === UnitType.GUNBOAT ? { up: 46, back: 88 }
    : getMoveClass(t) === 'foot' ? { up: 23, back: 46 } : { up: 30, back: 74 };
const ChaseCam = ({ chase, units, terrain, controls }: { chase: React.MutableRefObject<Chase | null>, units: Unit[], terrain: TerrainObject[], controls: React.MutableRefObject<any> }) => {
    const { camera } = useThree();
    const cam = camera as THREE.PerspectiveCamera;
    const left = useRef<{ pos: THREE.Vector3, target: THREE.Vector3 } | null>(null); // the view to go back to
    const glide = useRef({ t: 1, pos: new THREE.Vector3(), rot: new THREE.Quaternion(), id: '' });
    const pivot = useRef(new THREE.Vector3());
    const arm = useRef(74);
    const spot = useRef<THREE.Mesh>(null!);
    const tmp = useMemo(() => ({ dir: new THREE.Vector3(), pos: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion() }), []);
    useFrame(({ invalidate }, dt) => {
        const c = chase.current, ctl = controls.current, g = glide.current;
        if (!ctl) return;
        if (c || left.current) invalidate(); // he looks about, and the view glides, between ticks too
        const from = () => { g.t = 0; g.pos.copy(cam.position); g.rot.copy(cam.quaternion); };
        const place = (pos: THREE.Vector3, rot: THREE.Quaternion, secs: number, fov: number) => {
            g.t = Math.min(1, g.t + Math.min(0.05, dt) / secs);
            const k = g.t * g.t * (3 - 2 * g.t);
            cam.position.lerpVectors(g.pos, pos, k);
            cam.quaternion.slerpQuaternions(g.rot, rot, k);
            if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * (g.t >= 1 ? 1 : Math.min(1, k * 0.5)); cam.updateProjectionMatrix(); }
        };
        if (!c) {
            if (spot.current) spot.current.visible = false;
            if (!left.current) return;
            if (g.id) { g.id = ''; from(); }
            tmp.m.lookAt(left.current.pos, left.current.target, UP);
            place(left.current.pos, tmp.q.setFromRotationMatrix(tmp.m), 0.55, FOV);
            if (g.t >= 1) { ctl.target.copy(left.current.target); ctl.enabled = true; ctl.update(); left.current = null; }
            return;
        }
        if (!left.current) left.current = { pos: cam.position.clone(), target: ctl.target.clone() };
        ctl.enabled = false;
        if (g.id !== c.id) { g.id = c.id; from(); }
        const u = units.find(o => o.id === c.id);
        const rig = u ? chaseRig(u.type) : { up: 30, back: 74 };
        if (u) pivot.current.set(u.position.x, lift(u.position.x, u.position.y) + unitYOffset(u) + rig.up, u.position.y);
        const p = pivot.current, cp = Math.cos(c.pitch);
        tmp.dir.set(Math.cos(c.yaw) * cp, -Math.sin(c.pitch), Math.sin(c.yaw) * cp);
        // A house at your back pushes the camera up to you instead of swallowing it
        let back = rig.back;
        if (u && !(UNIT_CONFIG[u.type] as any).isFlying) {
            for (let d = 8; d < rig.back; d += 5) {
                const x = p.x - Math.cos(c.yaw) * d, z = p.z - Math.sin(c.yaw) * d;
                if (terrain.some(b => b.type === 'building' && Math.abs(b.x - x) < (b.width || b.size * 2.6) / 2 + 7 && Math.abs(b.y - z) < (b.height || b.size * 2) / 2 + 7)) { back = Math.max(14, d - 6); break; }
            }
        }
        arm.current += (back - arm.current) * Math.min(1, dt * (back < arm.current ? 12 : 3));
        tmp.pos.copy(p).addScaledVector(tmp.dir, -arm.current - c.kick * 5);
        tmp.pos.y = Math.max(tmp.pos.y, lift(tmp.pos.x, tmp.pos.z) + 9);
        c.kick = Math.max(0, c.kick - dt * 5);
        tmp.m.lookAt(tmp.pos, tmp.pos.clone().add(tmp.dir), UP);
        place(tmp.pos, tmp.q.setFromRotationMatrix(tmp.m), 0.6, CHASE_FOV);
        ctl.target.set(p.x, 0, p.z); // the minimap bracket and the ears follow

        // Where the crosshair meets the ground: walk down the line of sight
        let hit: { x: number, y: number } | null = null;
        for (let d = rig.back * 0.6, step = 4; d < 1100; d += step, step = 4 + d * 0.012) {
            const x = tmp.pos.x + tmp.dir.x * d, y = tmp.pos.y + tmp.dir.y * d, z = tmp.pos.z + tmp.dir.z * d;
            if (y <= lift(x, z)) { hit = { x, y: z }; break; }
        }
        c.hit = hit;
        if (spot.current) {
            spot.current.visible = !!u && !!hit && c.blast > 0;
            if (hit) { spot.current.position.set(hit.x, lift(hit.x, hit.y) + 1.4, hit.y); spot.current.scale.setScalar(c.blast || 1); }
        }
    });
    return (
        <mesh ref={spot} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[0.9, 1, 48]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.85} depthWrite={false} depthTest={false} toneMapped={false} />
        </mesh>
    );
};

// The picture is drawn on demand: once for every time the scene is rendered, which
// the tick does while the battle runs, and whenever the camera moves (OrbitControls
// asks for its own frames). Behind the menu, on pause and under the end screen
// nothing moves, and nothing is drawn: those used to cost as much as a battle.
// Whatever moves in useFrame without a tick has to call `invalidate` itself.
const Redraw = () => {
    const invalidate = useThree(s => s.invalidate);
    // With the commit, not after the paint: an effect that waits misses the next frame on a busy machine
    useLayoutEffect(() => { invalidate(); });
    // A canvas that is new (or swapped under a pause) has its light and its view to settle
    useEffect(() => { invalidate(60); }, [invalidate]);
    return null;
};
// The scene's clock stands still while nothing is drawn, so water and flags go on
// where they were, instead of getting a whole pause as one step.
const steadyClock = (clock: THREE.Clock) => {
    clock.getDelta = () => {
        const now = performance.now(), dt = Math.min(0.25, Math.max(0, (now - clock.oldTime) / 1000));
        clock.oldTime = now;
        clock.elapsedTime += dt;
        return dt;
    };
};

export const GameScene: React.FC<GameSceneProps> = ({ units, projectiles, particles, terrain, flyovers, missiles, lasers, crates, trainRef, forceRef, lmRef, onLandmark, tickRef, throes, smokes, onCanvasClick, selectTeam, onBoxSelect, onMarquee, onDragStart, targetingInfo, weather, fx = 'high', cb = false, mapType, shake, shock, fogGrid, capture, flanks, mines, flagGrid, depots, banners, onUnitClick, focusIds, selectedIds, onCameraApi, chase, hq, finale, simNow }) => {
    // Must be set before children render — teamTint/eastColor read it
    CB_MODE = cb;
    AIRLESS = airless(mapType);
    GROUND = GROUND_OF[mapType];
    if (terrain !== watered) { watered = terrain; WATERS = terrain.filter(t => t.type === 'river' && !t.frozen); }
    setPlainLand(fx === 'low');
    // Same contract for the sim clock (unit stamps are sim-time, not wall-time)
    if (simNow !== undefined) SIM_NOW = simNow;
    RELIEF = reliefOf(terrain);

    // Imperative camera API for the on-screen zoom/scroll buttons. Zoom scales
    // the camera's offset from the target (OrbitControls' min/maxDistance
    // clamp it on update); pan slides target + camera along the screen-right
    // axis projected on the ground plane, with the target kept on the map.
    const controlsRef = useRef<any>(null);
    const unitsRef = useRef(units);
    unitsRef.current = units;

    // Shell-shock post effects — one set per mount, uniforms driven by ShockDriver
    const shockFx = useMemo(makeShockFx, []);
    // The sun's aim point (a DirectionalLight shines at its target object)

    useEffect(() => {
        const api = {
            zoom: (factor: number) => {
                const c = controlsRef.current;
                if (!c) return;
                const cam = c.object;
                cam.position.sub(c.target).multiplyScalar(factor).add(c.target);
                c.update();
            },
            pan: (dx: number) => {
                const c = controlsRef.current;
                if (!c) return;
                const cam = c.object;
                const right = new THREE.Vector3();
                cam.getWorldDirection(right);
                right.cross(cam.up).setY(0).normalize().multiplyScalar(dx);
                const before = c.target.clone();
                c.target.add(right);
                c.target.x = Math.max(40, Math.min(CANVAS_WIDTH - 40, c.target.x));
                c.target.z = Math.max(40, Math.min(CANVAS_HEIGHT - 40, c.target.z));
                cam.position.add(c.target.clone().sub(before)); // apply the clamped delta
                c.update();
            },
            reset: () => {
                const c = controlsRef.current;
                if (!c) return;
                // OrbitControls keeps its momentum through a reset and swings away again:
                // an update without damping spends it first
                c.enableDamping = false;
                c.update();
                c.reset();
                c.enableDamping = true;
            },
            state: () => { const c = controlsRef.current; return c ? { dist: c.object.position.distanceTo(c.target), tx: c.target.x, tz: c.target.z, az: c.getAzimuthalAngle(), pol: c.getPolarAngle() } : null; },
            // Where a spot on the field is in the window, for HUD that points at it
            onScreen: (x: number, y: number) => {
                const c = controlsRef.current;
                return c?.domElement ? inWindow(c.object, c.domElement, x, y) : null;
            },
            // The unit a click at this window position is meant for: the nearest one,
            // if it is within `slack` pixels or its own size
            unitNear: (px: number, py: number, slack: number) => {
                const c = controlsRef.current;
                if (!c?.domElement) return null;
                let best: Unit | null = null, bestD = Infinity;
                for (const u of unitsRef.current) {
                    if (u.health <= 0 || u.boarded || isTrap(u)) continue;
                    const at = unitInWindow(c.object, c.domElement, u);
                    if (!at) continue;
                    const d = Math.hypot(at.x - px, at.y - py);
                    if (d < bestD && d <= Math.max(slack, u.width * 0.5 * at.px)) { best = u; bestD = d; }
                }
                return best;
            },
            // Jump the view to a world x (minimap click) — world-axis move, so it
            // stays correct however the camera is orbited
            panTo: (x: number) => {
                const c = controlsRef.current;
                if (!c) return;
                const nx = Math.max(40, Math.min(CANVAS_WIDTH - 40, x));
                const dx = nx - c.target.x;
                c.target.x = nx;
                c.object.position.x += dx;
                c.update();
            },
        };
        onCameraApi?.(api);
        (window as any).__ewCam = api;
    }, [onCameraApi]);

    // shadows='percentage' (PCFShadowMap), NOT the boolean: the boolean means
    // PCFSoftShadowMap to R3F, which three deprecated in r185 and warns about
    // whenever it is set. Three maps soft->PCF internally anyway, so the
    // render output is identical. Before fiber 9.8 the prop was re-applied on
    // every render, so the warning came every frame, and in dev Vite forwards
    // it to the server, which kept networkidle-based e2e waits from settling.
    return (
        <Canvas key={`${fx}-${cb ? 'cb' : 'std'}`} shadows={fx !== 'low' ? 'percentage' : false} dpr={fx === 'low' ? 1 : [1, 1.5]} camera={{ position: [CANVAS_WIDTH / 2, 600, CANVAS_HEIGHT + 200], fov: FOV, near: 1, far: 6000 }} frameloop="demand"
            // With the effects on, the picture reaches the canvas as one flat copy: smoothing
            // and a depth buffer there are memory nobody uses (the composer has its own)
            gl={{ toneMappingExposure: 1.12, antialias: fx === 'low', depth: fx === 'low' }}
            onCreated={(s) => { steadyClock(s.clock); s.scene.matrixAutoUpdate = false; // it never moves, see ShakeRig
                (window as any).__ewGL = s.gl; (window as any).__ewScene = s.scene; (window as any).__ewCamObj = s.camera; (window as any).__ewRaycaster = s.raycaster; }}>
            <Redraw />
            {/* Before everything that reads the weather: it sets the light of this frame */}
            <Atmosphere weather={weather} mapType={mapType} particles={particles} />
            {/* Framing extras are the first thing to go on a weak GPU: the dome
                is a full-screen shaded pass. Low has the flat clear colour. */}
            {fx !== 'low' && <SkyDome />}
            <Precipitation lift={groundAt} fx={fx} ash={mapType === MapType.VOLCANO} />

            {/* Backdrop and clouds sit outside the shake rig — the horizon shouldn't rattle */}
            <Country mapType={mapType} terrain={terrain} fx={fx} />
            {fx !== 'low' && !airless(mapType) && <Clouds />}
            {airless(mapType) && <MoonSky />}

            <ShakeRig shake={shake}>
              <SceneryLayer>
                <GroundPlane onCanvasClick={onCanvasClick} targetingInfo={targetingInfo} mapType={mapType} />
                <GroundScatter mapType={mapType} terrain={terrain} />
                <UrbanRoadMarkings mapType={mapType} />
                <RiverRenderer terrain={terrain} mapType={mapType} fx={fx} />
                {/* Dirt roads leading up to each bridge */}
                {terrain.filter(t => t.type === 'bridge' && !t.breach).map(b => (
                    <mesh key={'road-' + b.id} position={[b.x, 0.25, b.y]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-0.6}>
                        <planeGeometry args={[(b.width || 85) + 240, (b.height || 40) * 0.6]} />
                        <meshStandardMaterial
                            color={mapType === MapType.URBAN ? '#3f3f46' : mapType === MapType.DESERT ? '#a16207' : mapType === MapType.WINTER ? '#9fb0bc' : mapType === MapType.VOLCANO ? '#6a5d56' : mapType === MapType.MOON ? '#94959a' : '#6b4f2a'}
                            transparent opacity={0.5} depthWrite={false}
                        />
                    </mesh>
                ))}
                {capture && <CapturePoint3D cap={capture} />}
                {flanks?.map((f, i) => <CapturePoint3D key={i} cap={f} small />)}
                {mines?.map((m, i) => <GoldmineSite key={`gm${i}`} cap={m} />)}
                {flagGrid?.map((f, i) => <CapturePoint3D key={`cf${i}`} cap={f} small />)}
                {depots?.map((d, i) => d.owner && !(fogGrid && selectTeam && d.owner !== selectTeam && fogGrid[Math.floor(d.gy / FOW_CELL) * FOW_W + Math.floor(d.gx / FOW_CELL)] !== 2) &&
                    <DepotSite key={`dp${i}`} x={d.gx} y={d.gy} ground={groundAt(d.gx, d.gy)} team={d.owner} stock={d.stock} state={stateOf(depots, i, tickRef?.current ?? 0)} paint={teamTint(d.owner)} label={labelMaterial} />)}

                {banners?.map(b => <React.Fragment key={`bn${b.team}`}>
                    <FlagHome x={b.home.x} y={b.home.y} color={teamTint(b.team)} />
                    <BannerFlag banner={b} ground={groundAt(b.x, b.y)} paint={teamTint(b.team)} />
                    {stateOfBanner(b) !== 'home' && <FlagMark x={b.x} y={b.y} color={teamTint(b.team)} />}
                </React.Fragment>)}

                <Headquarters team={Team.WEST} stage={hq?.west ?? 0} mapType={mapType} cb={!!cb} />
                <Headquarters team={Team.EAST} stage={hq?.east ?? 0} mapType={mapType} cb={!!cb} />
                <Railway terrain={terrain} mapType={mapType} fx={fx} />
                {trainRef && <Train trainRef={trainRef} />}
                {forceRef && tickRef && <Forces key={`force-${mapType}`} mapType={mapType} forceRef={forceRef} tickRef={tickRef} units={units} terrain={terrain} lift={groundAt} crater={volcanoX(channelsOf(terrain))} />}
                {lmRef && tickRef && <Landmarks key={`landmark-${mapType}`} mapType={mapType} terrain={terrain} lmRef={lmRef} tickRef={tickRef} lift={groundAt} viewer={selectTeam ?? null} tint={teamTint} onPick={onLandmark ?? onCanvasClick} />}
                {throes && tickRef && <BossThroes list={throes} tickRef={tickRef} tint={teamTint} lift={groundAt} />}
                <TerrainItems terrain={terrain} news={useTerrainNews(terrain)} onCanvasClick={onCanvasClick} mapType={mapType} />

                {units.map(u => <Unit3D key={u.id} unit={u} onCanvasClick={onCanvasClick} onUnitClick={onUnitClick} focused={focusIds?.includes(u.id)} selected={selectedIds?.includes(u.id)} />)}

                {projectiles.map(p => p.isMissile ? <Projectile3D key={p.id} proj={p} /> : null)}
                <InstancedProjectiles projectiles={projectiles} />

                {particles.map(p => isSpecialParticle(p) && !p.isFireball ? <Particle3D key={p.id} p={p} /> : null)}
                <InstancedParticles particles={particles} />
                <Wildlife key={mapType} mapType={mapType} terrain={terrain} units={units} particles={particles} lift={groundAt} shadows={fx !== 'low'} />
                <InstancedDecals particles={particles} />
                <InstancedUnitOverlays units={units} terrain={terrain} cbMode={cb} />
                <FireLayer particles={particles} lift={liftAt} />

                {flyovers.map(f => <Flyover3D key={f.id} fly={f} />)}

                {missiles.map(m => <Missile3D key={m.id} m={m} />)}

                {lasers?.map(l => <SatelliteLaser3D key={l.id} laser={l} />)}
                {smokes?.map(s => <SmokeCloud3D key={s.id} smoke={s} />)}

                {crates?.map(c => <SupplyCrate3D key={c.id} crate={c} />)}
              </SceneryLayer>
            </ShakeRig>

            {/* Camera can tilt and swing across the front 180° arc, but never
                orbit behind the battlefield — from the far side West/East would
                appear mirrored and disorient the player. */}
            <OrbitControls
                ref={controlsRef}
                target={HOME_TARGET}
                maxPolarAngle={Math.PI / 2.1}
                minAzimuthAngle={-Math.PI / 2}
                maxAzimuthAngle={Math.PI / 2}
                minDistance={220}
                maxDistance={1250}
                // Left-drag is the selection marquee (RTS convention), so the
                // camera orbits on right-drag. Touch is untouched: one finger
                // still orbits, since a marquee needs a mouse.
                mouseButtons={{ LEFT: undefined as any, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
                onChange={(e) => { if (e) (window as any).__ewCamAz = (e.target as any).getAzimuthalAngle(); }}
            />

            <HomeFrame controls={controlsRef} />
            {chase && <ChaseCam chase={chase} units={units} terrain={terrain} controls={controlsRef} />}
            <FinaleCam loser={finale ?? null} terrain={terrain} controls={controlsRef} />

            <BoxSelect units={units} selectTeam={selectTeam} disabled={!!targetingInfo} onBoxSelect={onBoxSelect} onMarquee={onMarquee} onDragStart={onDragStart} />

            {/* Fog of war sits outside the shake rig — the fog line shouldn't rattle */}
            {fogGrid && <FogOverlay grid={fogGrid} />}

            {/* Bloom only picks up pixels brighter than luminanceThreshold: emissive
                materials (tesla coil, napalm, missiles) and toneMapped=false projectiles */}
            {fx !== 'low' && (
                <>
                    {/* multisampling 2, not the library's default (4 since 3.2, 8 before). MSAA runs
                        on the composer's full-size render target, and on an
                        integrated GPU it was the single most expensive thing in
                        the frame: measured render-only (sim paused) on an Intel
                        Iris Xe at 1884x966, 8x gives 14.8 fps, 4x is the same,
                        2x gives 21.2 and 0x gives 21.3 — but 0x visibly
                        stair-steps the low-poly silhouettes and the capture
                        rings, while 2x is indistinguishable from 8x in a
                        side-by-side crop. So 2x buys +43% for nothing. */}
                    <EffectComposer multisampling={2}>
                        <Bloom mipmapBlur intensity={0.85} luminanceThreshold={1.0} luminanceSmoothing={0.2} />
                        <primitive object={shockFx.chroma} />
                        <primitive object={shockFx.grade} />
                        <primitive object={shockFx.hue} />
                        <primitive object={shockFx.vig} />
                    </EffectComposer>
                    <ShockDriver shock={shock} fx={shockFx} />
                </>
            )}
        </Canvas>
    );
};
