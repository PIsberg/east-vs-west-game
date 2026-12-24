
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, SoftShadows, useTexture, ContactShadows, useGLTF, useAnimations } from '@react-three/drei';
import { SkeletonUtils, mergeBufferGeometries } from 'three-stdlib';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { ChromaticAberrationEffect, Effect, HueSaturationEffect, VignetteEffect } from 'postprocessing';
import * as THREE from 'three';
import { Team, Unit, UnitType, UnitState, Projectile, Particle, TerrainObject, Vector2D, MapType, CapturePoint, LaserStrike, SupplyCrate, SmokeZone } from '../types';
import { CANVAS_WIDTH, CANVAS_HEIGHT, HORIZON_Y, UNIT_CONFIG, BUNKER_BUILD_MS, BUNKER_GARRISON_MAX, getFireFx, getRoundFx, DEFAULT_ROUND_FX, flashTicks, HILL_RANGE_BONUS, FOW_W, FOW_H, FOW_CELL } from '../constants';
import { FireLayer, Flame } from './FireFx';
import { COLOSSUS } from '../warCards';


interface GameSceneProps {
    units: Unit[];
    projectiles: Projectile[];
    particles: Particle[];
    terrain: TerrainObject[];
    flyovers: any[]; // Using any for now to match the internal logic refs
    missiles: any[];
    lasers?: LaserStrike[];
    crates?: SupplyCrate[];
    smokes?: SmokeZone[];
    selectedIds?: string[];
    // Imperative camera controls for the on-screen zoom/scroll buttons
    onCameraApi?: (api: { zoom: (factor: number) => void; pan: (dx: number) => void; reset: () => void; state: () => { dist: number, tx: number, tz: number } | null; panTo: (x: number) => void }) => void;
    onCanvasClick: (x: number, y: number) => void;
    // Drag-to-select: the human team's units can be boxed with a left-drag
    selectTeam?: Team | null;
    onBoxSelect?: (team: Team, ids: string[]) => void;
    onMarquee?: (m: Marquee) => void;
    onDragStart?: () => void;
    targetingInfo: { team: Team, type: UnitType } | null;
    weather: 'clear' | 'rain' | 'snow' | 'fog' | 'storm';
    fx?: 'high' | 'low'; // low: no shadows/bloom/clouds, dpr 1 — for weak GPUs
    cb?: boolean; // colorblind-assist: East identity color becomes amber
    mapType: MapType;
    shake?: React.MutableRefObject<number>;
    shock?: React.MutableRefObject<number>; // shell-shock post weight (0..1), decays here
    fogGrid?: Uint8Array; // viewer's fog-of-war layer (FOW_W×FOW_H); undefined = fog off
    capture?: CapturePoint;
    flanks?: CapturePoint[];
    mines?: CapturePoint[]; // goldmines — extra-income capture sites
    ctfFlags?: CapturePoint[]; // Capture the Flag mode's flag grid
    onUnitClick?: (unit: Unit) => void;
    focusIds?: string[];
    // Sim clock of the frame being rendered (ms). Unit time-stamps (spawnTime,
    // lastHitTime, buildUntil, suppressedUntil) are SIM time — comparing them
    // against Date.now() breaks under pause/speed and reads garbage online.
    simNow?: number;
}

// Day cycle WITHOUT the night: brightness breathes between full noon (1) and
// a bright late afternoon (0.65) every 4 minutes. Real night made the
// battlefield too dark to read, so the factor never drops below 0.65 —
// night-only touches (building windows light up under 0.35) stay dormant.
const DAY_CYCLE_MS = 240000;
const getDayFactor = () => {
    const t = (Date.now() % DAY_CYCLE_MS) / DAY_CYCLE_MS;
    return 0.825 + 0.175 * Math.sin(t * Math.PI * 2 + Math.PI / 2);
};

// Mid-map capture point: flag + capture-progress ring
// A goldmine dig site: rock mound with glinting ore, a timber portal, and the
// same capture ring/progress conventions as the flags. Emissive nuggets ride
// bloom instead of a light (per the no-per-entity-pointLight rule).
const GoldmineSite = ({ cap }: { cap: CapturePoint }) => {
    const ownerColor = cap.owner === Team.WEST ? '#60a5fa' : cap.owner === Team.EAST ? eastColor('#f87171') : '#fbbf24';
    const leading = cap.progress > 0 ? '#3b82f6' : cap.progress < 0 ? eastColor('#ef4444') : '#a8a29e';
    const pct = Math.min(1, Math.abs(cap.progress) / 300);
    return (
        <group position={[cap.x, 0, cap.y]}>
            <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[cap.radius - 3, cap.radius, 32]} />
                <meshBasicMaterial color={ownerColor} transparent opacity={cap.owner ? 0.5 : 0.35} toneMapped={false} depthWrite={false} />
            </mesh>
            {pct > 0.02 && (
                <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[cap.radius * 0.35, cap.radius * 0.35 + 4, 32, 1, 0, Math.PI * 2 * pct]} />
                    <meshBasicMaterial color={leading} transparent opacity={0.8} depthWrite={false} />
                </mesh>
            )}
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
            {cap.owner && (
                <group position={[-10, 0, -8]}>
                    <mesh position={[0, 7, 0]} castShadow><cylinderGeometry args={[0.4, 0.4, 14]} /><meshStandardMaterial color="#57534e" /></mesh>
                    <mesh position={[3.2, 11.5, 0]}><boxGeometry args={[6, 4, 0.4]} /><meshStandardMaterial color={ownerColor} emissive={ownerColor} emissiveIntensity={0.3} side={THREE.DoubleSide} /></mesh>
                </group>
            )}
        </group>
    );
};

const CapturePoint3D = ({ cap, small }: { cap: CapturePoint, small?: boolean }) => {
    const ownerColor = cap.owner === Team.WEST ? '#1d4ed8' : cap.owner === Team.EAST ? eastColor('#b91c1c') : '#a8a29e';
    const leading = cap.progress > 0 ? '#3b82f6' : cap.progress < 0 ? eastColor('#ef4444') : '#a8a29e';
    const pct = Math.min(1, Math.abs(cap.progress) / 300);
    const poleH = small ? 40 : 58;
    const bannerW = small ? 9 : 13, bannerH = small ? 6 : 8.5;
    // Sandbag ring around the foot: the objective reads as a dug-in position
    const bags = small ? 6 : 8;
    return (
        <group position={[cap.x, 0, cap.y]}>
            {/* Held ground: a faint owner-tinted wash inside the zone */}
            <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[cap.radius - 2, 40]} />
                <meshBasicMaterial color={ownerColor} transparent opacity={cap.owner ? 0.13 : 0.05} depthWrite={false} />
            </mesh>
            {/* Zone marker */}
            <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[cap.radius - 3.5, cap.radius, 48]} />
                <meshBasicMaterial color={ownerColor} transparent opacity={0.55} depthWrite={false} toneMapped={false} />
            </mesh>
            {/* Capture dial: an unlit track with the leader's arc filling it */}
            <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[cap.radius * 0.34, cap.radius * 0.34 + 5, 40]} />
                <meshBasicMaterial color="#0c0a09" transparent opacity={0.35} depthWrite={false} />
            </mesh>
            {pct > 0.02 && (
                <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[cap.radius * 0.34, cap.radius * 0.34 + 5, 40, 1, Math.PI / 2, Math.PI * 2 * pct]} />
                    <meshBasicMaterial color={leading} transparent opacity={0.95} depthWrite={false} toneMapped={false} />
                </mesh>
            )}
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
            {cap.owner && !small && <pointLight position={[0, 30, 0]} color={ownerColor} distance={70} intensity={1.5} />}
        </group>
    );
};

// Jitters the whole world with an absolute, decaying offset. Absolute offsets
// (not camera deltas) stay compatible with OrbitControls — nothing accumulates.
const ShakeRig = ({ shake, children }: { shake?: React.MutableRefObject<number>, children: React.ReactNode }) => {
    const ref = useRef<THREE.Group>(null!);
    useFrame(() => {
        if (!ref.current) return;
        const mag = shake?.current || 0;
        if (mag > 0.05) {
            ref.current.position.set(
                (Math.random() - 0.5) * mag,
                (Math.random() - 0.5) * mag * 0.4,
                (Math.random() - 0.5) * mag
            );
            if (shake) shake.current = mag * 0.88;
        } else if (ref.current.position.lengthSq() > 0) {
            ref.current.position.set(0, 0, 0);
        }
    });
    return <group ref={ref}>{children}</group>;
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
    useFrame(() => {
        const s = shock?.current || 0;
        fx.chroma.offset.set(0.0016 * s, 0.001 * s);
        const sat = fx.hue.uniforms.get('saturation');
        if (sat) sat.value = GRADE_SATURATION - (0.55 + GRADE_SATURATION) * s;
        const dark = fx.vig.uniforms.get('darkness');
        if (dark) dark.value = GRADE_VIGNETTE + (0.5 - GRADE_VIGNETTE) * Math.min(1, s * 1.25);
        if (shock && s > 0.002) shock.current = s * 0.975; // ~2s clear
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

const RainEffect = ({ storm = false }: { storm?: boolean }) => {
    // Create 1000 rain drops
    const count = 1500;
    const positions = useMemo(() => {
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            pos[i * 3] = (Math.random() - 0.5) * 1600 + 400; // X: Centered at 400, spread +/- 800
            pos[i * 3 + 1] = Math.random() * 400 + 200;      // Y: Start high
            pos[i * 3 + 2] = (Math.random() - 0.5) * 1200 + 400; // Z: Centered at 400, spread +/- 600
        }
        return pos;
    }, []);

    // Each drop is a short streak (two vertices) rather than a dot: rain at
    // this speed reads as lines, and a storm leans them with the wind.
    const segs = useMemo(() => new Float32Array(count * 6), []);
    const rainRef = useRef<THREE.LineSegments>(null!);
    const lean = storm ? 0.35 : 0.12;
    const len = storm ? 16 : 11;

    useFrame((state, delta) => {
        if (!rainRef.current) return;
        const speed = (storm ? 620 : 450) * delta;
        const drift = speed * lean;
        for (let i = 0; i < count; i++) {
            positions[i * 3] += drift;
            positions[i * 3 + 1] -= speed;
            if (positions[i * 3 + 1] < 0) {
                positions[i * 3 + 1] = 400 + Math.random() * 200; // Reset to top with variation
                positions[i * 3] = (Math.random() - 0.5) * 1600 + 400;
            }
            const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
            segs[i * 6] = x; segs[i * 6 + 1] = y; segs[i * 6 + 2] = z;
            segs[i * 6 + 3] = x - len * lean; segs[i * 6 + 4] = y + len; segs[i * 6 + 5] = z;
        }
        rainRef.current.geometry.attributes.position.needsUpdate = true;
    });

    return (
        <lineSegments ref={rainRef} frustumCulled={false}>
            <bufferGeometry>
                <bufferAttribute attach="attributes-position" args={[segs, 3]} />
            </bufferGeometry>
            <lineBasicMaterial color="#bfe3f5" transparent opacity={storm ? 0.5 : 0.42} depthWrite={false} />
        </lineSegments>
    );
};

// Soft round dot for snowflakes (PointsMaterial draws hard squares otherwise)
let DOT_TEX: THREE.CanvasTexture | null | undefined;
const softDotTexture = (): THREE.CanvasTexture | null => {
    if (DOT_TEX !== undefined) return DOT_TEX;
    DOT_TEX = null;
    if (typeof document !== 'undefined') {
        const cv = document.createElement('canvas');
        cv.width = 32; cv.height = 32;
        const ctx = cv.getContext('2d');
        if (ctx) {
            const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
            g.addColorStop(0, 'rgba(255,255,255,1)');
            g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 32, 32);
            DOT_TEX = new THREE.CanvasTexture(cv);
        }
    }
    return DOT_TEX;
};

const SnowEffect = () => {
    const count = 900;
    const positions = useMemo(() => {
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            pos[i * 3]     = (Math.random() - 0.5) * 1600 + 400;
            pos[i * 3 + 1] = Math.random() * 500;
            pos[i * 3 + 2] = (Math.random() - 0.5) * 1200 + 400;
        }
        return pos;
    }, []);
    const snowRef = useRef<THREE.Points>(null!);
    useFrame((_, delta) => {
        if (!snowRef.current) return;
        const p = snowRef.current.geometry.attributes.position.array as Float32Array;
        const speed = 55 * delta;
        for (let i = 0; i < count; i++) {
            p[i * 3]     += Math.sin(Date.now() * 0.001 + i) * 0.15;
            p[i * 3 + 1] -= speed;
            if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 480 + Math.random() * 80;
        }
        snowRef.current.geometry.attributes.position.needsUpdate = true;
    });
    return (
        <points ref={snowRef}>
            <bufferGeometry>
                <bufferAttribute attach="attributes-position" args={[positions, 3]} />
            </bufferGeometry>
            <pointsMaterial color="#eef2f6" size={4.5} transparent opacity={0.8} sizeAttenuation={false} map={softDotTexture()} depthWrite={false} />
        </points>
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
const GEO_TRUNK = new THREE.CylinderGeometry(5, 8, 30, 10);
const GEO_PINE_1 = new THREE.ConeGeometry(22, 28, 10);
const GEO_PINE_2 = new THREE.ConeGeometry(16, 24, 10);
const GEO_PINE_3 = new THREE.ConeGeometry(10, 20, 10);
const GEO_CLUMP = new THREE.DodecahedronGeometry(1, 0); // oak canopies + boulders
// Foliage carries a baked vertical gradient (dark skirts, sunlit crowns) in
// vertex colours, so one flat green still reads as a volume with depth.
const shadeFoliage = (src: THREE.BufferGeometry, faceted = true): THREE.BufferGeometry => {
    const g = faceted && src.index ? src.toNonIndexed() : src;
    if (faceted) g.computeVertexNormals();
    g.computeBoundingBox();
    const pos = g.getAttribute('position'), bb = g.boundingBox!;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - bb.min.y) / Math.max(0.001, bb.max.y - bb.min.y);
        const v = 0.55 + 0.75 * t;
        col[i * 3] = v * (1 + 0.18 * t); col[i * 3 + 1] = v; col[i * 3 + 2] = v * (1 - 0.12 * t);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
};
// Displace along the radius by a hash of the vertex position, so shared corners
// move together and the shell stays closed.
const lumpy = (src: THREE.BufferGeometry, amount: number): THREE.BufferGeometry => {
    const pos = src.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const h = Math.sin(Math.round(x * 50) * 12.9898 + Math.round(y * 50) * 78.233 + Math.round(z * 50) * 37.719) * 43758.5453;
        const k = 1 + (h - Math.floor(h) - 0.5) * 2 * amount;
        pos.setXYZ(i, x * k, y * k, z * k);
    }
    return src;
};
const LEAF_PINE_1 = shadeFoliage(GEO_PINE_1.clone());
const LEAF_PINE_2 = shadeFoliage(GEO_PINE_2.clone());
const LEAF_PINE_3 = shadeFoliage(GEO_PINE_3.clone());
const LEAF_CANOPY = shadeFoliage(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.13));
// A poplar is a tall flame of leaves. It was an untapered cylinder, which from
// the battle camera read as a green drainpipe standing in the field.
const LEAF_POPLAR = shadeFoliage(new THREE.LatheGeometry([
    [0.5, -30], [6.5, -27], [10.5, -16], [11.5, -4], [9.5, 9], [6, 21], [2.5, 29], [0, 33],
].map(([x, y]) => new THREE.Vector2(x, y)), 9));
const GEO_BOULDER = shadeFoliage(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.2));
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

// -- River Shader & Component --

import { extend } from '@react-three/fiber';
import { shaderMaterial } from '@react-three/drei';

const RiverMaterial = shaderMaterial(
    { uTime: 0, uColor: new THREE.Color('#3b82f6'), uFoamColor: new THREE.Color('#e0f2fe') },
    // Vertex Shader
    `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    // Fragment Shader
    `
    uniform float uTime;
    uniform vec3 uColor;
    uniform vec3 uFoamColor;
    varying vec2 vUv;

    // Simple pseudo-random noise
    float random(vec2 st) {
        return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
    }

    float noise(vec2 st) {
        vec2 i = floor(st);
        vec2 f = fract(st);
        float a = random(i);
        float b = random(i + vec2(1.0, 0.0));
        float c = random(i + vec2(0.0, 1.0));
        float d = random(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a)* u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
    }

    // Two-octave fractal noise — a richer, less regular surface than one layer
    float fbm(vec2 p) { return 0.62 * noise(p) + 0.38 * noise(p * 2.3 + 5.0); }

    void main() {
      // Two surface layers drifting downstream at different scales and speeds,
      // so the water reads as a moving body rather than a field of static specks.
      float s1 = fbm(vec2(vUv.x * 6.0,  vUv.y * 10.0 - uTime * 0.45));
      float s2 = fbm(vec2(vUv.x * 3.0 + uTime * 0.12, vUv.y * 5.0 - uTime * 0.22));
      float surf = mix(s1, s2, 0.5);

      // Rounded cross-section: darker/deeper down the middle, lighter at the banks
      float centre = 1.0 - abs(vUv.x - 0.5) * 2.0;      // 1 mid-channel → 0 at a bank
      vec3 deep    = uColor * 0.72;
      vec3 shallow = mix(uColor, uFoamColor, 0.12);
      vec3 water   = mix(shallow, deep, smoothstep(0.15, 0.8, centre));

      // Soft ripple highlights — smooth bands, not a hard threshold
      float ripple = smoothstep(0.55, 0.95, surf);
      water = mix(water, uFoamColor, ripple * 0.32);

      // Foam: a line where the water meets the bank, plus the brightest crests.
      // Kept restrained — heavy bank foam turned the whole channel milky.
      float edgeDist = min(vUv.x, 1.0 - vUv.x);
      // The band's inner edge wanders with the surface noise; as a straight
      // gradient it read as a white stripe painted down each bank.
      float bankFoam = smoothstep(0.15, 0.035, edgeDist + (surf - 0.5) * 0.13) * (0.35 + 0.65 * s1);
      float crest    = smoothstep(0.86, 0.99, surf);
      water = mix(water, uFoamColor, clamp(bankFoam * 0.4 + crest * 0.4, 0.0, 1.0));

      // Sparse moving sun-glints
      float glint = smoothstep(0.9, 1.0, noise(vec2(vUv.x * 13.0, vUv.y * 22.0 - uTime * 0.8)));
      water += glint * 0.22;

      // Soft edges so the channel melts into its banks
      float edgeAlpha = smoothstep(0.0, 0.055, edgeDist + (s2 - 0.5) * 0.03);
      gl_FragColor = vec4(water, 0.92 * edgeAlpha);
    }
  `
);

extend({ RiverMaterial });

// Register the custom shader material with R3F's JSX types (React 19 style)
declare module '@react-three/fiber' {
    interface ThreeElements {
        riverMaterial: any;
    }
}

// Build a triangle-strip geometry for one ordered list of river segments
const buildChannelGeo = (points: TerrainObject[]): THREE.BufferGeometry | null => {
    if (points.length < 2) return null;
    const halfWidth = (points[0].width || 65) / 2;
    const vertices: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < points.length; i++) {
        const p = points[i];
        let nX = 1, nZ = 0;
        if (i < points.length - 1) {
            const nx = points[i + 1].x - p.x, ny = points[i + 1].y - p.y;
            const len = Math.sqrt(nx * nx + ny * ny) || 1;
            nX = -ny / len; nZ = nx / len;
        } else if (i > 0) {
            const px = p.x - points[i - 1].x, py = p.y - points[i - 1].y;
            const len = Math.sqrt(px * px + py * py) || 1;
            nX = -py / len; nZ = px / len;
        }
        const v = i / (points.length * 0.1);
        vertices.push(p.x - nX * halfWidth, 0.2, p.y - nZ * halfWidth); uvs.push(0, v);
        vertices.push(p.x + nX * halfWidth, 0.2, p.y + nZ * halfWidth); uvs.push(1, v);
        if (i < points.length - 1) {
            const b = i * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
};

// One animated water mesh (flow shader) with its own uTime driver
const AnimatedWater = ({ geo, color, foam }: { geo: THREE.BufferGeometry, color: string, foam: string }) => {
    const ref = useRef<any>(null);
    const uColor = useMemo(() => new THREE.Color(color), [color]);
    const uFoam = useMemo(() => new THREE.Color(foam), [foam]);
    useFrame(({ clock }) => { if (ref.current) ref.current.uTime = clock.getElapsedTime(); });
    return (
        <mesh geometry={geo} receiveShadow>
            <riverMaterial ref={ref} transparent side={THREE.DoubleSide} uColor={uColor} uFoamColor={uFoam} />
        </mesh>
    );
};

const RiverRenderer = React.memo(({ terrain, mapType }: { terrain: TerrainObject[], mapType: MapType }) => {
    const riverPoints = useMemo(() => terrain.filter(t => t.type === 'river'), [terrain]);

    // Group segments by channel — segments whose X is within 150px of a group's first segment
    const channelGroups = useMemo((): TerrainObject[][] => {
        const groups: TerrainObject[][] = [];
        for (const seg of riverPoints) {
            const grp = groups.find(g => Math.abs(g[0].x - seg.x) < 150);
            if (grp) grp.push(seg);
            else groups.push([seg]);
        }
        return groups;
    }, [riverPoints]);

    const geometries = useMemo(
        () => channelGroups.map(g => buildChannelGeo(g)),
        [channelGroups]
    );

    // Urban: render as concrete wall segments
    if (mapType === MapType.URBAN) {
        return (
            <group>
                {riverPoints.map((p, i) => (
                    <mesh key={i} position={[p.x, 6, p.y]} receiveShadow castShadow>
                        <boxGeometry args={[(p.width || 18), 12, 12]} />
                        <meshStandardMaterial color="#767f8c" roughness={0.95} bumpMap={bumpTexture()} bumpScale={0.4} />
                    </mesh>
                ))}
            </group>
        );
    }

    // Desert: sandy wadi per channel
    if (mapType === MapType.DESERT) {
        return (
            <group>
                {geometries.map((geo, i) => geo && (
                    <mesh key={i} geometry={geo} receiveShadow>
                        {/* Dry riverbed: paler, greyer silt than the surrounding sand */}
                        <meshStandardMaterial color="#c7a574" roughness={1} />
                    </mesh>
                ))}
            </group>
        );
    }

    // Winter: the river is frozen solid — a pale ice sheet, no flow. A faint
    // second pass tightens the sheen so it reads as ice, not paint.
    if (mapType === MapType.WINTER) {
        return (
            <group>
                {geometries.map((geo, i) => geo && (
                    <group key={i}>
                        <mesh geometry={geo} receiveShadow>
                            <meshStandardMaterial color="#9ec4dd" roughness={0.25} metalness={0.15} />
                        </mesh>
                        <mesh geometry={geo} position={[0, 0.4, 0]}>
                            <meshStandardMaterial color="#eef6fa" transparent opacity={0.22} roughness={0.1} depthWrite={false} />
                        </mesh>
                    </group>
                ))}
            </group>
        );
    }

    // Archipelago: wide sea straits with animated deep-ocean shader
    if (mapType === MapType.ARCHIPELAGO) {
        // Sea straits: deeper than the countryside river, with a softer foam —
        // at the old near-white the channels read as bright cyan ribbons
        // rather than water.
        return (
            <group>
                {geometries.map((geo, i) => geo && (
                    <AnimatedWater key={i} geo={geo} color="#0e5a7c" foam="#a9dbef" />
                ))}
            </group>
        );
    }

    // Countryside: animated water shader, one mesh per channel. River blue is
    // a muted teal-blue rather than UI blue — it used to match the West team
    // colour almost exactly, which made the channel read as a giant West ring.
    return (
        <group>
            {geometries.map((geo, i) => geo && (
                <AnimatedWater key={i} geo={geo} color="#2a6f9e" foam="#d9ecf6" />
            ))}
        </group>
    );
});


// Placeholder to force view terrain height at a given X, Z (Game Y)
const getTerrainHeight = (x: number, z: number, terrain: TerrainObject[]) => {
    let height = 0;
    for (const t of terrain) {
        if (t.type === 'hill') {
            const dx = x - t.x;
            const dz = z - t.y;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < t.size) {
                // Plateau Logic:
                // Flat top until 50% radius, then slope down.
                const plateauRadius = t.size * 0.5;
                const maxH = 40; // Fixed height for plateaus

                if (dist < plateauRadius) {
                    height = Math.max(height, maxH);
                } else {
                    // Linear slope from plateauRadius to t.size
                    // dist goes from 0.5*size to 1.0*size
                    // pct goes from 0 to 1
                    const slopeRange = t.size - plateauRadius;
                    const pct = (dist - plateauRadius) / slopeRange;
                    height = Math.max(height, maxH * (1 - pct));
                }
            }
        }
    }
    return height;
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
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#fff3d6'), 0.35).multiplyScalar(2.4), map: flashTexture(), transparent: true, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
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
// Sim clock for this frame — stamped in the GameScene body each render (same
// synchronous module-level pattern as CB_MODE) so deeply nested unit visuals
// can read it without threading a prop through every layer.
let SIM_NOW = 0;
const eastColor = (normal: string, cbAlt = '#f59e0b') => CB_MODE ? cbAlt : normal;
const teamTint = (team: Team) => team === Team.WEST ? TEAM_TINT_WEST : eastColor(TEAM_TINT_EAST, '#fbbf24');

// Clone a GLB per unit (SkeletonUtils handles skinned meshes) and recolor its
// materials: each rule lerps matching materials toward a color. `'*'` matches
// every material — which is what the current model pack needs, since all of its
// GLBs ship a single atlas material (`PaletteMaterial001`) rather than the named
// `Swat`/`Main` slots the rules were originally written against. Matching by
// those old names silently tinted nothing, so both sides rendered identical.
type TintRule = { materials: string[], color: string, strength: number };

// The turret pack (artillery/tesla/bunker) is the one set of models that ships
// two named materials instead of a single atlas: 'Light' takes the team color,
// 'Dark' is tinted far less so the shadowed plating stays readable as depth.
const emplacementTint = (team: Team): TintRule[] => [
    { materials: ['Light'], color: teamTint(team), strength: 0.55 },
    { materials: ['Dark'], color: teamTint(team), strength: 0.22 },
];

// Paint a model in its team's colour and lift it off the ground it stands on.
//
// The pack's GLBs ship metallicFactor 0.4 and the scene has no environment map,
// so 40% of every surface was reflecting pure black; multiplying a tint into
// that left soldiers as dark silhouettes and tanks as grey-green lumps, and the
// ground ring was the only thing telling the sides apart. Now: no metalness, and
// instead of multiplying, the atlas's LUMINANCE is kept as shading and the team
// colour supplies the hue, so panel lines and webbing survive while the hull
// reads blue or red at a glance. The rim term outlines each unit against the
// turf the way a backlight would (a fragment term, no extra light or pass).
const withTeamPaint = (mat: THREE.Material, color: string, strength: number): THREE.Material => {
    const m = mat as THREE.MeshStandardMaterial;
    if (!m.isMeshStandardMaterial) return mat;
    m.metalness = 0;
    m.roughness = Math.max(0.62, m.roughness);
    const uTeam = { value: new THREE.Color(color) };
    const uPaint = { value: strength };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
        prev?.call(m, shader, renderer);
        shader.uniforms.uTeam = uTeam;
        shader.uniforms.uPaint = uPaint;
        shader.fragmentShader = 'uniform vec3 uTeam;\nuniform float uPaint;\n' + shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
                float paintLum = sqrt(max(0.0, dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))));
                diffuseColor.rgb = mix(diffuseColor.rgb * 1.5, uTeam * (0.32 + 1.15 * paintLum), uPaint);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
                totalEmissiveRadiance += mix(uTeam, vec3(1.0), 0.35) * rim * 0.55;`);
    };
    m.customProgramCacheKey = () => 'teampaint';
    return m;
};

// Tinted materials are shared across every unit that wants the same look —
// a battle of 80 units used to allocate ~4 cloned materials each.
const TINT_CACHE = new Map<string, THREE.Material>();
const tintedMaterial = (base: THREE.Material, color: string, strength: number): THREE.Material => {
    const key = `${base.uuid}|${color}|${strength}`;
    let m = TINT_CACHE.get(key);
    if (!m) {
        m = withTeamPaint(base.clone(), color, strength);
        TINT_CACHE.set(key, m);
    }
    return m;
};

function useTintedClone(url: string, rules: TintRule[], template?: THREE.Object3D) {
    const { scene } = useGLTF(url);
    const src = template ?? scene;
    const key = rules.map(r => r.materials.join('.') + r.color + r.strength).join('|');
    const obj = useMemo(() => {
        const root = SkeletonUtils.clone(src);
        root.traverse((o: any) => {
            if (o.isMesh || o.isSkinnedMesh) {
                o.castShadow = true;
                o.frustumCulled = false; // skinned bounds lag the armature
                if (o.material) {
                    const rule = rules.find(r => r.materials.some(m => m === '*' || o.material.name.includes(m)));
                    if (rule) o.material = tintedMaterial(o.material, rule.color, rule.strength);
                }
            }
        });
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

// One shared soldier template, merged. The GLB is four skinned meshes
// (body/head/legs/feet) split across ~8 primitives, each carrying its own skin —
// so a cloned soldier used to bring 8 skeletons, 8 bone textures and 8 draw
// calls with it. All four skins list the same joints in the same order and share
// a skeleton root, so the geometry can be merged and bound to a single skeleton:
// one mesh, one skeleton, one draw call per soldier.
const SOLDIER_TEMPLATE = new WeakMap<THREE.Object3D, THREE.Object3D>();

// Normalize a skinned primitive so several of them can be merged: the pack's
// primitives disagree on index/attribute types, and — crucially — the GLBs are
// KHR_mesh_quantization: positions/normals arrive as NORMALIZED Int16, uv as
// normalized Uint16 and skin weights as normalized Uint8. Attributes must be
// rebuilt through the accessors (getX/getY/... apply the normalization), NOT
// by copying the raw integer arrays: the raw copy produced positions in the
// tens of thousands and skin weights of 0..255, which exploded the merged
// soldier off-screen while its bone indices stayed perfectly sane — so the
// sanity guard passed and every infantry model rendered as just the bolt-on
// rifle dangling from an invisible wrist.
const toFloatAttr = (att: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number): THREE.Float32BufferAttribute => {
    const out = new Float32Array(att.count * size);
    for (let i = 0, j = 0; i < att.count; i++) {
        out[j++] = att.getX(i);
        if (size > 1) out[j++] = att.getY(i);
        if (size > 2) out[j++] = att.getZ(i);
        if (size > 3) out[j++] = att.getW(i);
    }
    return new THREE.Float32BufferAttribute(out, size);
};
const normalizeSkinned = (g: THREE.BufferGeometry): THREE.BufferGeometry | null => {
    const src = g.index ? g.toNonIndexed() : g;
    const pos = src.getAttribute('position'), nrm = src.getAttribute('normal');
    const uv = src.getAttribute('uv');
    const si = src.getAttribute('skinIndex'), sw = src.getAttribute('skinWeight');
    if (!pos || !nrm || !uv || !si || !sw) return null;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', toFloatAttr(pos, 3));
    out.setAttribute('normal', toFloatAttr(nrm, 3));
    out.setAttribute('uv', toFloatAttr(uv, 2));
    // Bone indices are plain integers (never normalized) — keep them integral
    const idx = new Uint16Array(si.count * 4);
    for (let i = 0, j = 0; i < si.count; i++) {
        idx[j++] = si.getX(i); idx[j++] = si.getY(i); idx[j++] = si.getZ(i); idx[j++] = si.getW(i);
    }
    out.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    out.setAttribute('skinWeight', toFloatAttr(sw, 4));
    return out;
};

const soldierTemplate = (scene: THREE.Object3D): THREE.Object3D => {
    let t = SOLDIER_TEMPLATE.get(scene);
    if (t) return t;
    t = SkeletonUtils.clone(scene);
    const skinned: THREE.SkinnedMesh[] = [];
    t.traverse((o: any) => { if (o.isSkinnedMesh) skinned.push(o); });

    // The GLB splits the soldier into four skinned meshes (body/head/legs/feet)
    // across ~11 primitives — 11 draw calls per soldier, doubled by the shadow
    // pass. Every primitive of a given mesh shares that mesh's skin and material,
    // so their geometry can be merged safely: 11 meshes become 4.
    //
    // Merging across the four *meshes* is NOT safe: each skin bakes its own node
    // scale into its inverse bind matrices (feet 0.26, legs 0.50, head 0.18), so
    // binding them all to one skeleton tears the model apart. Left alone.
    const byParent = new Map<THREE.Object3D, THREE.SkinnedMesh[]>();
    for (const m of skinned) {
        if (!m.parent) continue;
        const group = byParent.get(m.parent) ?? [];
        group.push(m);
        byParent.set(m.parent, group);
    }
    for (const [parent, group] of byParent) {
        if (group.length < 2) continue;
        const first = group[0];
        // Same skin only — different skins have incompatible bind matrices.
        const sameSkin = group.every(m => m.skeleton === first.skeleton || m.skeleton.boneInverses[0].equals(first.skeleton.boneInverses[0]));
        if (!sameSkin) continue;
        const parts = group.map(m => normalizeSkinned(m.geometry));
        if (!parts.every(Boolean)) continue;
        const merged = mergeBufferGeometries(parts as THREE.BufferGeometry[], false);
        if (!merged) continue;

        // A bad merge silently deforms the model rather than failing, so only
        // adopt it when every bone index still addresses a real bone.
        const bones = first.skeleton.bones.length;
        const idx = merged.getAttribute('skinIndex');
        const arr = idx?.array as ArrayLike<number> | undefined;
        let sane = !!arr && Number.isInteger(merged.getAttribute('position').count);
        if (sane && arr) for (let i = 0; i < arr.length; i++) if (arr[i] >= bones) { sane = false; break; }
        if (!sane) continue;

        const one = new THREE.SkinnedMesh(merged, first.material);
        one.name = `${first.name}_merged`;
        one.castShadow = true;
        one.frustumCulled = false;
        parent.add(one);
        one.bind(first.skeleton, first.bindMatrix);
        for (const m of group) m.removeFromParent();
    }
    SOLDIER_TEMPLATE.set(scene, t);
    return t;
};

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

// Special Forces carry a squad machine gun instead: longer barrel, drum magazine and
// an ammo belt hanging off it. He also stands 18% taller than a rifleman, so at
// a glance he reads as the heavy.
const GEO_HMG = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const push = (g: THREE.BufferGeometry, x: number, y: number, z: number) => { g.translate(x, y, z); parts.push(g); };
    push(new THREE.BoxGeometry(0.95, 0.08, 0.08), 0.22, 0, 0);        // heavy receiver + long barrel
    push(new THREE.BoxGeometry(0.26, 0.13, 0.07), -0.26, -0.02, 0);   // stock
    push(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10).rotateX(Math.PI / 2), 0.02, -0.12, 0); // drum mag
    push(new THREE.BoxGeometry(0.22, 0.05, 0.03), 0.30, -0.14, 0.03); // ammo belt
    push(new THREE.BoxGeometry(0.10, 0.06, 0.06), 0.68, 0.06, 0);     // muzzle brake
    return mergeBufferGeometries(parts, false)!;
})();

// Red headband — a flat ring around the skull, the one silhouette cue that
// still reads when the camera is pulled back.
const GEO_BANDANA = new THREE.CylinderGeometry(0.115, 0.115, 0.05, 12, 1, true);
const MAT_BANDANA = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.9, side: THREE.DoubleSide });
// Trailing tail of the knot, so it's visible from behind too.
const GEO_BANDANA_TAIL = new THREE.BoxGeometry(0.03, 0.14, 0.02);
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
        g.strokeStyle = '#22c55e';
        g.stroke();
        g.font = `bold ${font}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#7ef0a6';
        g.fillText(text, c.width / 2, c.height / 2 + 1);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
        // World size for the sprite, scaled off the canvas aspect
        m.userData = { w: (c.width / c.height) * 15, h: 15 };
        BOUNTY_CACHE.set(text, m);
    }
    return m;
};

// Small white-on-black label sprites (e.g. a building's "5/30" occupancy). Same
// cached-canvas approach as the bounty labels — the set of distinct strings is
// tiny, so each is rasterized once and shared.
const LABEL_CACHE = new Map<string, THREE.SpriteMaterial>();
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

// Static (unskinned) model: runtime bounding-box auto-fit IS reliable here
// (unlike the armature-driven soldier/tank), plus optional spinning rotor
// nodes and a yaw to map the model's native forward onto the game's +X.
const StaticModel = ({ url, tints, targetLen, axis = 'z', yaw = Math.PI / 2, spinNodes }: {
    url: string, tints: TintRule[], targetLen: number, axis?: 'x' | 'y' | 'z', yaw?: number, spinNodes?: string[],
}) => {
    const obj = useTintedClone(url, tints);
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
    [UnitType.SNIPER]: '#3f6212',       // camo green
    [UnitType.SPECIAL_FORCES]: '#dc2626',        // hero red
    [UnitType.FLAMETHROWER]: '#ea580c', // burn orange
    [UnitType.MEDIC]: '#f8fafc',        // white
    [UnitType.ENGINEER]: '#facc15',     // hi-vis yellow
    [UnitType.MORTAR]: '#78350f',       // powder brown
    [UnitType.AIRBORNE]: '#374151',     // drop-suit slate
};

// Animated infantry (all foot units reuse the rifleman): runs, aims and
// fires using the model's own clips.
const InfantryModel = ({ unit, scale = SOLDIER_SCALE }: { unit: Unit, scale?: number }) => {
    const { scene, animations } = useGLTF(MODEL_URL.soldier);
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
        [{ materials: ['*'], color: teamTint(unit.team), strength: 0.78 }],
        soldierTemplate(scene),
    );
    // Kit the clone out once: a weapon on the right wrist (so it tracks the hand
    // through the run/aim/fire clips), and the Special Forces headband on the skull.
    const isSpecialForces = unit.type === UnitType.SPECIAL_FORCES;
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
            // The HMG's geometry is already ~1.4x the rifle's, and the Special Forces body is
            // scaled up 18% on top — so no extra length multiplier beyond a nudge,
            // or the gun ends up longer than he is tall.
            const k = (isSpecialForces ? RIFLE_LENGTH * 1.05 : RIFLE_LENGTH) / boneScale(wrist);
            const gun = new THREE.Mesh(isSpecialForces ? GEO_HMG : GEO_RIFLE, rifleMaterial(accent ?? '#2f3437'));
            gun.name = 'Rifle';
            gun.castShadow = true;
            gun.frustumCulled = false;
            gun.scale.setScalar(k);
            gun.position.set(0.05 * k, 0.02 * k, 0);
            gun.rotation.set(0, 0, -Math.PI / 2);
            wrist.add(gun);
        }

        // Red bandana: the silhouette cue that survives a pulled-back camera.
        const head = isSpecialForces ? findBone(obj, 'Head') : undefined;
        if (head) {
            const k = 1 / boneScale(head);
            const band = new THREE.Mesh(GEO_BANDANA, MAT_BANDANA);
            band.name = 'Bandana';
            band.castShadow = true;
            band.frustumCulled = false;
            band.scale.setScalar(k);
            band.position.set(0, 0.10 * k, 0);
            head.add(band);

            const tail = new THREE.Mesh(GEO_BANDANA_TAIL, MAT_BANDANA);
            tail.name = 'BandanaTail';
            tail.frustumCulled = false;
            tail.scale.setScalar(k);
            tail.position.set(-0.10 * k, 0.06 * k, 0);
            tail.rotation.set(0, 0, 0.35);
            head.add(tail);
        }
    }, [obj, accent, isSpecialForces]);
    const group = useRef<THREE.Group>(null!);
    const { actions } = useAnimations(animations, group);
    const clip = unit.state === UnitState.ATTACKING ? 'CharacterArmature|Idle_Gun_Shoot'
        : unit.state === UnitState.MOVING ? 'CharacterArmature|Run'
        : unit.type === UnitType.SNIPER ? 'CharacterArmature|Idle_Gun_Pointing'
        : 'CharacterArmature|Idle_Gun';
    useEffect(() => {
        const a = actions[clip];
        if (!a) return;
        a.reset();
        // Desync squads so they don't march in lockstep
        a.time = ((unit.id.charCodeAt(0) + unit.id.charCodeAt(2)) % 10) / 10 * a.getClip().duration;
        a.fadeIn(0.12).play();
        return () => { a.fadeOut(0.12); };
    }, [actions, clip, unit.id]);
    // Told to hold (or already dug in) → hunker down: the soldier drops into a
    // low crouch, so a held line reads as a line of men gone to ground rather
    // than standing around. Squashing toward the feet keeps his boots planted.
    const hunkered = (unit.orders === 'hold' || unit.isEntrenched) && unit.state !== UnitState.MOVING;
    return (
        <group ref={group} rotation={[0, Math.PI / 2, 0]}
            scale={hunkered ? [scale, scale * 0.62, scale] : scale}>
            <primitive object={obj} />
        </group>
    );
};

// Tank with animated tracks while rolling.
const TankModel = ({ unit }: { unit: Unit }) => {
    const { animations } = useGLTF(MODEL_URL.tank);
    const obj = useTintedClone(MODEL_URL.tank, [{ materials: ['*'], color: teamTint(unit.team), strength: 0.72 }]);
    const group = useRef<THREE.Group>(null!);
    const { actions } = useAnimations(animations, group);
    useEffect(() => {
        const a = actions['TankArmature|Tank_Forward'];
        if (!a) return;
        // Keep the clip PLAYING even when stationary (paused) — a stopped
        // action reverts the skinned tracks to their coiled bind pose.
        a.play();
        a.paused = unit.state !== UnitState.MOVING;
    }, [actions, unit.state]);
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

const Unit3D = ({ unit, terrain, onCanvasClick, onUnitClick, focused, selected }: { unit: Unit, terrain: TerrainObject[], onCanvasClick: (x: number, y: number) => void, onUnitClick?: (unit: Unit) => void, focused?: boolean, selected?: boolean }) => {
    const config = UNIT_CONFIG[unit.type] as any;
    const terrainH = getTerrainHeight(unit.position.x, unit.position.y, terrain);

    const position = [unit.position.x, terrainH, unit.position.y];

    const isHit = !!(unit.lastHitTime && (SIM_NOW - unit.lastHitTime) < 140);

    // Height offset for different units
    let yOffset = 0;
    if (unit.type === UnitType.AIRBORNE) {
        const lifeTime = SIM_NOW - (unit.spawnTime || 0);
        if (lifeTime < 3000) {
            yOffset = 200 * (1 - Math.min(1, lifeTime / 3000));
        }
    } else if (unit.type === UnitType.DRONE) {
        yOffset = 25;
    } else if (unit.type === UnitType.FIGHTER) {
        yOffset = 42;
    } else if (unit.type === UnitType.ANTI_AIR || unit.type === UnitType.TANK || unit.type === UnitType.ARTILLERY) {
        // Vehicle adjustment?
    }

    const color = unit.team === Team.WEST ? config.colorWest : config.colorEast;
    const isWest = unit.team === Team.WEST;
    // Calculate slope rotation? For now just keep them upright or maybe pitch based on normal.
    const rotation = [0, isWest ? 0 : Math.PI, 0];

    // Walk bob for infantry on the move
    const isInfantry = unit.type === UnitType.SOLDIER || unit.type === UnitType.SPECIAL_FORCES || unit.type === UnitType.SNIPER ||
        unit.type === UnitType.FLAMETHROWER || unit.type === UnitType.MEDIC || unit.type === UnitType.AIRBORNE ||
        unit.type === UnitType.ENGINEER || unit.type === UnitType.MORTAR;
    const walkPhase = (unit.id.charCodeAt(0) * 13 + (unit.id.charCodeAt(1) || 0) * 7) % 100;
    // GLB soldiers animate their own run cycle — no procedural bob for them
    const walking = isInfantry && unit.type !== UnitType.SOLDIER && unit.state === UnitState.MOVING && !unit.isInCover && yOffset === 0;
    const bobY = walking ? Math.abs(Math.sin(Date.now() * 0.012 + walkPhase)) * 1.6 : 0;
    const bobTilt = walking ? Math.sin(Date.now() * 0.012 + walkPhase) * 0.05 : 0;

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
        <ClickableGroup
            position={[position[0], position[1] + yOffset + bobY, position[2]]}
            rotation={rotation as any}
            onCanvasClick={onUnitClick ? () => onUnitClick(unit) : onCanvasClick}
        >
            <group receiveShadow castShadow rotation={[0, 0, bobTilt]}>
                {/* Health bar, team ring and aircraft shadow blob are drawn by
                    <InstancedUnitOverlays> — one draw call each for the whole
                    field instead of ~4 per unit. */}

                {/* Geometry based on Type */}
                {
                    unit.type === UnitType.SOLDIER && (
                        <group position={[0, 0, 0]}>
                            <Suspense fallback={null}>
                                <InfantryModel unit={unit} />
                            </Suspense>
                            {firing && (
                                <group position={[10, 12, 1]}>
                                    <MuzzleFlash size={0.8} />
                                </group>
                            )}
                        </group>
                    )
                }
                {
                    unit.type === UnitType.TANK && (
                        <group scale={unit.colossus ? COLOSSUS.scale : 1}>
                            <group position={[-recoil, 0, 0]}>
                                <Suspense fallback={null}>
                                    <TankModel unit={unit} />
                                </Suspense>
                            </group>
                            {/* Muzzle Flash at the barrel tip */}
                            {firing && (
                                <group position={[34, 15, 0]}>
                                    <MuzzleFlash size={4} />
                                </group>
                            )}
                        </group>
                    )
                }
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
                                    <StaticModel url={MODEL_URL.artillery} targetLen={42} axis="z" yaw={-Math.PI / 2} tints={emplacementTint(unit.team)} />
                                </Suspense>
                            </group>
                            {firing && (
                                <group position={[30, 26, 0]}>
                                    <MuzzleFlash size={7} />
                                </group>
                            )}
                        </group>
                    )
                }

                {
                    unit.type === UnitType.SPECIAL_FORCES && (
                        <group position={[0, 0, 0]}>
                            {/* Hero unit runs slightly larger than the rank and file */}
                            <Suspense fallback={null}>
                                <InfantryModel unit={unit} scale={SOLDIER_SCALE * 1.18} />
                            </Suspense>
                            {firing && (
                                <group position={[12, 13, 1]}>
                                    <MuzzleFlash size={1.5} />
                                </group>
                            )}
                        </group>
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
                                <StaticModel url={MODEL_URL.antiair} targetLen={30} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.74 }]} />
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
                        <group position={[0, 15, 0]} rotation={[0, (unit.rotation || 0) - Math.PI / 2, 0]}>
                            <group position={[0, -12, 0]} rotation={[0, -Math.PI / 2, 0]}>
                                <Suspense fallback={null}>
                                    <StaticModel url={MODEL_URL.helicopter} targetLen={38} axis="x" yaw={0} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.72 }]} />
                                </Suspense>
                            </group>
                            {/* Rotor blur disc (the model's rotor is static) */}
                            <group position={[0, 10, 0]} rotation={[0, (Date.now() / 40), 0]}>
                                <mesh>
                                    <boxGeometry args={[42, 0.4, 2.2]} />
                                    <meshStandardMaterial color="#111" />
                                </mesh>
                                <mesh rotation={[0, Math.PI / 2, 0]}>
                                    <boxGeometry args={[42, 0.4, 2.2]} />
                                    <meshStandardMaterial color="#111" />
                                </mesh>
                            </group>
                            <mesh position={[0, 10, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                                <circleGeometry args={[21, 24]} />
                                <meshBasicMaterial color="#94a3b8" transparent opacity={0.13} side={THREE.DoubleSide} depthWrite={false} />
                            </mesh>

                            {/* Muzzle Flashes (Missiles/Guns) */}
                            {firing && (
                                <group>
                                    <group position={[6, -2, 4]} rotation={[0, -Math.PI / 2, 0]}><MuzzleFlash size={2} /></group>
                                    <group position={[-6, -2, 4]} rotation={[0, -Math.PI / 2, 0]}><MuzzleFlash size={2} /></group>
                                </group>
                            )}
                        </group>
                    )
                }
                {
                    unit.type === UnitType.SNIPER && (
                        <group position={[0, 0, 0]}>
                            <Suspense fallback={null}>
                                <InfantryModel unit={unit} />
                            </Suspense>
                            {/* Periodic scope glint */}
                            {(Date.now() % 2400) < 180 && (
                                <mesh position={[8, 13, 1]}>
                                    <sphereGeometry args={[0.9, 6, 6]} />
                                    <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
                                </mesh>
                            )}
                            {firing && (
                                <group position={[11, 12, 1]}>
                                    {/* A pale crack, not a fireball — his tell is the dust it lifts */}
                                    <MuzzleFlash size={1.5} color={fireFx.flashColor} />
                                </group>
                            )}
                        </group>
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

                {/* FLAMETHROWER — soldier body with fuel tank and flame nozzle */}
                {unit.type === UnitType.FLAMETHROWER && (
                    <group>
                        <Suspense fallback={null}>
                            <InfantryModel unit={unit} />
                        </Suspense>
                        {/* Fuel tank on the back */}
                        <mesh position={[-4, 10, 0]} castShadow>
                            <cylinderGeometry args={[2.5, 2.5, 10]} />
                            <meshStandardMaterial color="#b45309" />
                        </mesh>
                        {/* Pilot flame at the muzzle */}
                        <mesh position={[10, 12, 1]} scale={1 + 0.3 * Math.sin(Date.now() * 0.03)}>
                            <sphereGeometry args={[0.8, 6, 6]} />
                            <meshBasicMaterial color={Math.floor(Date.now() / 120) % 2 === 0 ? '#f97316' : '#fbbf24'} toneMapped={false} />
                        </mesh>
                        {/* Flame burst when attacking (emissive, blooms) */}
                        {firing && <Flame position={[12, 11, 1]} size={7} jet={58} />}
                    </group>
                )}

                {/* MEDIC — soldier with green cross on helmet */}
                {unit.type === UnitType.MEDIC && (
                    <group>
                        <Suspense fallback={null}>
                            <InfantryModel unit={unit} />
                        </Suspense>
                        {/* Cross above the head */}
                        <group position={[0, 24, 0]}>
                            <mesh><boxGeometry args={[3, 1, 0.5]} /><meshBasicMaterial color="#16a34a" /></mesh>
                            <mesh><boxGeometry args={[1, 3, 0.5]} /><meshBasicMaterial color="#16a34a" /></mesh>
                        </group>
                        {/* Healing glow (emissive) */}
                        {firing && (
                            <mesh position={[0, 27, 0]}>
                                <sphereGeometry args={[1.4, 6, 6]} />
                                <meshBasicMaterial color="#4ade80" toneMapped={false} />
                            </mesh>
                        )}
                    </group>
                )}

                {/* ENGINEER — soldier with hard hat and mine-detector wand */}
                {unit.type === UnitType.ENGINEER && (
                    <group>
                        <Suspense fallback={null}>
                            <InfantryModel unit={unit} />
                        </Suspense>
                        {/* Detector pole + sweeping disc held forward */}
                        <mesh position={[8, 8, 1]} rotation={[0, 0, -Math.PI / 3]}>
                            <cylinderGeometry args={[0.4, 0.4, 12]} />
                            <meshStandardMaterial color="#78716c" />
                            <mesh position={[0, 7, 0]} rotation={[Math.PI / 2, 0, 0]}>
                                <cylinderGeometry args={[3, 3, 0.8]} />
                                <meshStandardMaterial color="#57534e" />
                            </mesh>
                        </mesh>
                        {/* Defusing glow (emissive) */}
                        {firing && (
                            <mesh position={[13, 3, 1]}>
                                <sphereGeometry args={[1.4, 6, 6]} />
                                <meshBasicMaterial color="#4ade80" toneMapped={false} />
                            </mesh>
                        )}
                    </group>
                )}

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
                            <StaticModel url={MODEL_URL.jeep} targetLen={28} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.72 }]} />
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
                            <StaticModel url={MODEL_URL.truck} targetLen={40} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.72 }]} />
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
                    <group rotation={[0, (unit.rotation || 0) - Math.PI / 2, 0]}>
                        <group position={[0, -4, 0]}>
                            <Suspense fallback={null}>
                                <StaticModel url={MODEL_URL.fighter} targetLen={30} axis="z" yaw={Math.PI} tints={[{ materials: ['mat21'], color: teamTint(unit.team), strength: 0.4 }]} />
                            </Suspense>
                        </group>
                        {/* Afterburner glow */}
                        <mesh position={[0, 0, -14.5]}>
                            <sphereGeometry args={[1.8, 8, 8]} />
                            <meshBasicMaterial color="#fb923c" toneMapped={false} />
                        </mesh>
                        {firing && (
                            <group position={[0, -1.5, 14]} rotation={[0, Math.PI / 2, 0]}>
                                <MuzzleFlash size={1.5} />
                            </group>
                        )}
                    </group>
                )}

                {/* APC — boxy armored carrier */}
                {unit.type === UnitType.APC && (
                    <group>
                        <Suspense fallback={null}>
                            <StaticModel url={MODEL_URL.apc} targetLen={42} tints={[{ materials: ['*'], color: teamTint(unit.team), strength: 0.72 }]} />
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
                            <StaticModel url={MODEL_URL.bunker} targetLen={46} axis="z" yaw={-Math.PI / 2} tints={emplacementTint(unit.team)} />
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
                        {!building && firing && (
                            <group position={[18, 11, 0]} rotation={[0, -Math.PI / 2, 0]}>
                                <MuzzleFlash size={2} />
                            </group>
                        )}
                    </group>
                    );
                })()}

                {/* Hit flash: a brief additive bloom over the hull. This used to
                    be a solid red box at 45% opacity, which swallowed the unit
                    whole every time it was shot. */}
                {isHit && (
                    <sprite position={[0, 11, 0]} scale={[unit.width * 1.3 + 8, unit.width * 1.3 + 8, 1]} material={hitFlashMaterial()} />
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
                            position={[0, -yOffset - bobY + 0.7, 0]}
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
                        position={[0, -yOffset - bobY + 0.6, 0]}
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
                    <mesh
                        position={[0, -yOffset - bobY + 0.4, 0]}
                        rotation={[-Math.PI / 2, 0, 0]}
                        scale={config.range * (unit.isOnHill ? HILL_RANGE_BONUS : 1)}
                    >
                        <ringGeometry args={[0.985, 1, 64]} />
                        <meshBasicMaterial
                            color={unit.isOnHill ? '#fbbf24' : '#a3e635'}
                            transparent
                            opacity={unit.isOnHill ? 0.55 : 0.32}
                            toneMapped={false}
                            depthWrite={false}
                        />
                    </mesh>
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
                    const fwd = unit.team === Team.WEST ? 1 : -1;
                    const dir = unit.orders === 'advance' ? fwd : -fwd;
                    return (
                        <mesh position={[0, oy, 0]} rotation={[0, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2]}>
                            <coneGeometry args={[2.8, 6, 4]} />
                            <meshBasicMaterial color={oc} toneMapped={false} />
                        </mesh>
                    );
                })()}
                {/* Pinned by incoming fire: dust kicked around his boots. Without a
                    cue, suppression is an invisible mechanic — the player just sees
                    his troops mysteriously bog down. */}
                {!!unit.suppressedUntil && SIM_NOW < unit.suppressedUntil && (
                    <group position={[0, -yOffset - bobY, 0]}>
                        {[0, 1, 2].map(i => {
                            const a = (Date.now() * 0.004) + (i * Math.PI * 2) / 3;
                            return (
                                <mesh key={i} position={[Math.cos(a) * 7, 2 + Math.sin(Date.now() * 0.01 + i) * 1.2, Math.sin(a) * 7]}>
                                    <sphereGeometry args={[1.5, 5, 4]} />
                                    <meshBasicMaterial color="#a8a29e" transparent opacity={0.5} depthWrite={false} />
                                </mesh>
                            );
                        })}
                    </group>
                )}

                {/* Foxhole: dug-in ground ring + sandbag parapet facing the enemy */}
                {unit.isEntrenched && (
                    <group position={[0, -yOffset - bobY, 0]}>
                        <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                            <ringGeometry args={[unit.width * 0.55, unit.width * 0.55 + 4, 16]} />
                            <meshBasicMaterial color="#44403c" transparent opacity={0.85} depthWrite={false} />
                        </mesh>
                        {[-0.55, 0, 0.55].map((a, i) => (
                            <mesh
                                key={i}
                                position={[
                                    Math.cos(a) * (unit.width * 0.55 + 4) * (unit.team === Team.WEST ? 1 : -1),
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
        </ClickableGroup >
    );
};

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
        <group position={[smoke.x, 0, smoke.y]}>
            {puffs.map((p, i) => {
                const drift = p.a + t * 0.05 * p.spin;
                return (
                    <mesh
                        key={i}
                        position={[Math.cos(drift) * p.d, p.h + Math.sin(t * p.spin + p.phase) * 2, Math.sin(drift) * p.d]}
                        scale={fade * (1 + 0.08 * Math.sin(t * 1.7 + p.phase))}
                    >
                        <sphereGeometry args={[p.r, 8, 6]} />
                        <meshStandardMaterial color={p.light ? '#d6d3d1' : '#a8a29e'} transparent opacity={0.55 * fade} depthWrite={false} roughness={1} />
                    </mesh>
                );
            })}
        </group>
    );
};

const Projectile3D = ({ proj }: { proj: Projectile }) => {
    if (proj.isMissile) {
        const angle = -Math.atan2(proj.velocity.y, proj.velocity.x);
        return (
            <group position={[proj.position.x, 15, proj.position.y]} rotation={[0, angle, 0]}>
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

const isSpecialParticle = (p: Particle) => !!(p.isFireball || p.targetPos || p.text || p.isGroundDecal || p.isBolt || p.isCorpse || p.isShockwave || p.isSkid);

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
        <group position={[p.position.x, 0, p.position.y]}>
            {segments.map((s, i) => (
                <mesh key={i} position={[s.x, s.y, s.z]}>
                    <cylinderGeometry args={[1.4, 1.4, s.h, 5]} />
                    <meshBasicMaterial color={p.color} toneMapped={false} transparent opacity={flicker * Math.min(1, p.life / 6)} />
                </mesh>
            ))}
            <pointLight position={[0, 40, 0]} color="#bae6fd" intensity={8 * flicker} distance={220} />
        </group>
    );
};

// Tiny seeded generator: the same procedural texture on every machine, every
// mount. Declared up here because module-level texture builders below call it
// (a later `const` would be in its temporal dead zone at that point).
const lcg = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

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
const INST_PARTICLE_MAT = withBillboard(withInstanceAlpha(new THREE.MeshBasicMaterial({
    color: 'white', map: puffTexture(), transparent: true, depthWrite: false, toneMapped: false,
})));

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
            if (p.isGroundDecal) {
                const alpha = Math.min(0.85, p.life / 600);
                if (d < MAX_FLATS) {
                    dummy.position.set(p.position.x, 0.2, p.position.y);
                    dummy.rotation.set(0, 0, 0);
                    dummy.scale.set(p.size, 1, p.size);
                    put(disc, d++, p.color, alpha, discA);
                }
                if (p.size >= 30) {
                    if (d < MAX_FLATS) { // burnt core
                        dummy.position.set(p.position.x, 0.35, p.position.y);
                        dummy.scale.set(p.size * 0.38, 1, p.size * 0.38);
                        put(disc, d++, '#0c0a09', alpha, discA);
                    }
                    if (r < MAX_FLATS) { // raised earth rim
                        dummy.position.set(p.position.x, 0.6, p.position.y);
                        dummy.rotation.set(0, 0, 0);
                        // The lip of the hole itself, not of the whole scorch: at
                        // 0.92 an artillery mark drew a 100-unit torus that read
                        // as a dark ring road laid across the battlefield.
                        dummy.scale.setScalar(p.size * 0.3);
                        put(rim, r++, '#44403c', alpha * 0.8, rimA);
                    }
                }
            } else if (p.isSkid) {
                const alpha = Math.min(0.14, p.life / 2800);
                for (const side of [-1, 1]) {
                    if (s >= MAX_FLATS) break;
                    const rot = p.rot ?? 0;
                    const off = side * p.size * 0.34;
                    dummy.position.set(
                        p.position.x - Math.sin(-rot) * off,
                        0.15,
                        p.position.y + Math.cos(-rot) * off,
                    );
                    dummy.rotation.set(0, -rot, 0);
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
const MAT_INST_RING = withInstanceAlpha(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
const MAT_INST_BLOB = withInstanceAlpha(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
const MAT_INST_BAR = new THREE.MeshBasicMaterial();

// Airborne units hang under a parachute on the way in; drones and fighters fly.
const unitYOffset = (unit: Unit) => {
    if (unit.type === UnitType.AIRBORNE) {
        const t = SIM_NOW - (unit.spawnTime || 0);
        return t < 3000 ? 200 * (1 - Math.min(1, t / 3000)) : 0;
    }
    if (unit.type === UnitType.DRONE) return 25;
    if (unit.type === UnitType.FIGHTER) return 42;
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

    useFrame(() => {
        const ring = ringRef.current, blob = blobRef.current, bar = barRef.current;
        if (!ring || !blob || !bar) return;
        const ringA = ring.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        const blobA = blob.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
        let r = 0, b = 0, h = 0;

        for (const u of units) {
            const cfg = UNIT_CONFIG[u.type] as any;
            const groundY = getTerrainHeight(u.position.x, u.position.y, terrain);
            const yOff = unitYOffset(u);

            // Team ring (hidden traps have none)
            if (r < MAX_UNIT_INSTANCES &&
                u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM) {
                const s = u.width * 0.75 + 6;
                dummy.position.set(u.position.x, groundY + 0.5, u.position.y);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(s, 1, s);
                dummy.updateMatrix();
                ring.setMatrixAt(r, dummy.matrix);
                ring.setColorAt(r, col.set(u.team === Team.WEST ? '#3b82f6' : (cbMode ? '#f59e0b' : '#ef4444')));
                ringA.setX(r, 0.32);
                r++;
            }

            // Shadow blob under aircraft
            if (b < MAX_UNIT_INSTANCES && cfg.isFlying) {
                const s = u.width * 0.5;
                dummy.position.set(u.position.x, 0.3, u.position.y);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(s, 1, s);
                dummy.updateMatrix();
                blob.setMatrixAt(b, dummy.matrix);
                blob.setColorAt(b, col.set('#000000'));
                blobA.setX(b, 0.25);
                b++;
            }

            // Health bar: background + fill, only once damaged
            if (u.health < u.maxHealth && h + 1 < MAX_UNIT_INSTANCES) {
                const frac = Math.max(0, Math.min(1, u.health / u.maxHealth));
                const y = groundY + yOff + (u.colossus ? 42 : 20);
                const len = u.colossus ? 46 : 20;
                dummy.rotation.set(0, 0, 0);

                dummy.position.set(u.position.x, y, u.position.y);
                dummy.scale.set(len, 1, 1);
                dummy.updateMatrix();
                bar.setMatrixAt(h, dummy.matrix);
                bar.setColorAt(h, col.set('#1c1917'));
                h++;

                dummy.position.set(u.position.x - (len / 2) * (1 - frac), y, u.position.y + 0.5);
                dummy.scale.set(Math.max(0.01, len * frac), 1, 1);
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
                const rect = el.getBoundingClientRect();
                const minX = Math.min(start.current.x, e.clientX), maxX = Math.max(start.current.x, e.clientX);
                const minY = Math.min(start.current.y, e.clientY), maxY = Math.max(start.current.y, e.clientY);
                const v = new THREE.Vector3();
                const ids = unitsRef.current.filter(u => {
                    if (u.team !== team || u.health <= 0 || u.boarded) return false;
                    if (u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK || u.type === UnitType.NAPALM) return false;
                    v.set(u.position.x, 8, u.position.y).project(camera);
                    if (v.z > 1) return false; // behind the camera
                    const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
                    const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
                    return sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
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
            dummy.position.set(p.position.x, y, p.position.y);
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
            alphaAttr.setX(count, Math.min(1, (1 - fade) * 6) * (0.25 + 0.75 * fade) * 0.95);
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
            if (proj.isMissile) continue; // rendered as Projectile3D (has pointLight)
            if (count >= MAX_PROJECTILE_INSTANCES) break;
            // Indirect fire LOBS: the shell climbs and falls across its flight,
            // which is the whole reason it out-ranges everything and clears cover.
            // Flat-trajectory rounds keep the old fixed height.
            let alt = 15;
            if (proj.arcH && proj.flightDist) {
                const t = Math.min(1, proj.distanceTraveled / proj.flightDist);
                alt = 15 + Math.sin(Math.PI * t) * proj.arcH;
            }
            dummy.position.set(proj.position.x, alt, proj.position.y);
            // Stretch into a tracer along the flight direction. Size and color come
            // from the shot: a tank shell is a fat glowing slug, a sniper round a
            // thin pale streak — they used to be the same 3.4x0.65 dash.
            const round = proj.sourceType ? getRoundFx(proj.sourceType) : DEFAULT_ROUND_FX;
            dummy.rotation.set(0, -Math.atan2(proj.velocity.y, proj.velocity.x), 0);
            dummy.scale.set(round.len, round.girth, round.girth);
            dummy.updateMatrix();
            mesh.setMatrixAt(count, dummy.matrix);
            mesh.setColorAt(count, proj.targetType === 'air'
                ? COLOR_PROJ_AIR
                : roundColor(round.color));
            count++;
        }
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={meshRef}
            args={[INST_PROJECTILE_GEO, INST_PROJECTILE_MAT, MAX_PROJECTILE_INSTANCES]}
            frustumCulled={false}
        />
    );
};

const Particle3D = ({ p }: { p: Particle }) => {
    // Sky-to-ground lightning bolt
    if (p.isBolt) return <LightningBolt p={p} />;

    // Expanding shockwave ring hugging the ground
    if (p.isShockwave) {
        const SHOCK_LIFE = 18;
        const t = 1 - Math.max(0, p.life) / SHOCK_LIFE; // 0 -> 1
        const radius = Math.max(1, p.size * (0.15 + 0.85 * t));
        const opacity = (1 - t) * 0.75;
        return (
            <mesh position={[p.position.x, 0.8, p.position.y]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[radius * 0.82, radius, 32]} />
                <meshBasicMaterial color={p.color} transparent opacity={opacity} toneMapped={false} depthWrite={false} />
            </mesh>
        );
    }

    // Fallen body / burnt wreck lying on the ground
    if (p.isCorpse) {
        const seed = p.id.charCodeAt(0) * 31 + p.id.charCodeAt(p.id.length - 1) * 7;
        const rotY = (seed % 628) / 100;
        const opacity = Math.min(0.9, p.life / 80);
        const isWreck = p.size > 20;
        return (
            <group position={[p.position.x, isWreck ? 4 : 1.2, p.position.y]} rotation={[0, rotY, 0]}>
                <mesh castShadow>
                    <boxGeometry args={isWreck ? [p.size, 8, p.size * 0.6] : [p.size, 2.5, p.size * 0.35]} />
                    <meshStandardMaterial color={p.color} transparent opacity={opacity} roughness={1} />
                </mesh>
                {isWreck && (
                    /* Charred turret stump + smoke glow */
                    <mesh position={[0, 6, 0]} castShadow>
                        <boxGeometry args={[p.size * 0.4, 5, p.size * 0.35]} />
                        <meshStandardMaterial color="#0c0a09" transparent opacity={opacity} roughness={1} />
                    </mesh>
                )}
            </group>
        );
    }

    // Lightning / Beam Logic
    if (p.targetPos) {
        const dx = p.targetPos.x - p.position.x;
        const dy = p.targetPos.y - p.position.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const angle = -Math.atan2(dy, dx);
        const midX = (p.position.x + p.targetPos.x) / 2;
        const midY = (p.position.y + p.targetPos.y) / 2;

        return (
            <mesh position={[midX, 20, midY]} rotation={[0, angle, 0]}>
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
                position={[p.position.x, 20 + (90 - p.life) * 0.5, p.position.y]}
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
        <group ref={ref} position={[0, 28, 0]}>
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
            {label && <sprite position={[0, labelY, 0]} scale={[label.userData.w, label.userData.h, 1]} material={label} />}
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
    return <instancedMesh ref={ref} args={[GEO_POST, MAT_POST, n * 2]} castShadow frustumCulled={false} />;
};

const TerrainItemInner = ({ item, onCanvasClick, mapType }: { item: TerrainObject, itemState?: TerrainObject['state'], itemHealth?: number, itemOccupant?: Team | null, itemGarrison?: number, onCanvasClick: (x: number, y: number) => void, mapType?: MapType }) => {
    // River handled by RiverRenderer now
    // if (item.type === 'river') { ... } 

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

        const damaged = (item.health ?? 320) < 320;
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
        const tracked = item.wreckOf === UnitType.TANK || item.wreckOf === UnitType.ARTILLERY || item.wreckOf === UnitType.APC;
        return (
            <group position={[item.x, (fade - 1) * s, item.y]} rotation={[0, yaw, 0]} scale={[1, fade, 1]}>
                {/* Charred hull, slumped on a blown track/axle */}
                <mesh position={[0, s * 0.35, 0]} rotation={[0.06, 0, 0.1]} castShadow>
                    <boxGeometry args={[s * 2.1, s * 0.75, s * 1.25]} />
                    <meshStandardMaterial color="#1c1917" roughness={1} />
                </mesh>
                {tracked ? (
                    <group>
                        {/* Turret knocked askew, barrel drooping at the ground */}
                        <mesh position={[-s * 0.2, s * 0.85, s * 0.15]} rotation={[0.12, yaw, -0.1]} castShadow>
                            <boxGeometry args={[s * 0.95, s * 0.5, s * 0.8]} />
                            <meshStandardMaterial color="#292524" roughness={1} />
                        </mesh>
                        <mesh position={[s * 0.6, s * 0.7, s * 0.15]} rotation={[0, 0, Math.PI / 2 - 1.25]} castShadow>
                            <cylinderGeometry args={[s * 0.07, s * 0.09, s * 1.4, 6]} />
                            <meshStandardMaterial color="#292524" roughness={1} />
                        </mesh>
                    </group>
                ) : (
                    /* Blown-open cab shell folded over the hull */
                    <mesh position={[-s * 0.35, s * 0.8, 0]} rotation={[0, 0, 0.22]} castShadow>
                        <boxGeometry args={[s * 0.9, s * 0.55, s * 1.1]} />
                        <meshStandardMaterial color="#292524" roughness={1} />
                    </mesh>
                )}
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
        const radius = item.size;
        const height = 40; // Matches logic
        const plateauRadius = radius * 0.5;
        const hillSeed = Math.abs((item.x * 92837111) ^ (item.y * 689287499));

        // Desert: smooth wind-blown dune (hemisphere squashed to gameplay height)
        if (mapType === MapType.DESERT) {
            return (
                <ClickableGroup position={[item.x, 0, item.y]} onCanvasClick={onCanvasClick}>
                    {/* Sand tones a shade lighter than the textured ground (the old
                        burnt-orange dune read as a blob on the new sand) */}
                    <mesh position={[0, 1, 0]} scale={[radius, height + 4, radius * 0.85]} receiveShadow castShadow>
                        <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
                        <meshStandardMaterial color="#c28d4a" roughness={1} bumpMap={bumpTexture()} bumpScale={0.4} />
                    </mesh>
                    {/* Wind ripple crest */}
                    <mesh position={[radius * 0.25, 1, radius * 0.3]} scale={[radius * 0.55, height * 0.5, radius * 0.4]} castShadow>
                        <sphereGeometry args={[1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
                        <meshStandardMaterial color="#d1a05c" roughness={1} />
                    </mesh>
                </ClickableGroup>
            );
        }

        // Winter: snowdrift — same wind-blown dune shape, buried in white
        if (mapType === MapType.WINTER) {
            return (
                <ClickableGroup position={[item.x, 0, item.y]} onCanvasClick={onCanvasClick}>
                    <mesh position={[0, 1, 0]} scale={[radius, height + 4, radius * 0.85]} receiveShadow castShadow>
                        <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
                        <meshStandardMaterial color="#e6edf3" roughness={0.9} />
                    </mesh>
                    {/* Wind-packed crest catching the light */}
                    <mesh position={[radius * 0.25, 1, radius * 0.3]} scale={[radius * 0.55, height * 0.5, radius * 0.4]} castShadow>
                        <sphereGeometry args={[1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
                        <meshStandardMaterial color="#f4f8fb" roughness={0.85} />
                    </mesh>
                </ClickableGroup>
            );
        }

        // Urban: rubble mound — piled concrete chunks with jutting rebar
        if (mapType === MapType.URBAN) {
            return (
                <ClickableGroup position={[item.x, 0, item.y]} onCanvasClick={onCanvasClick}>
                    <mesh position={[0, height * 0.35, 0]} scale={[radius * 0.95, height * 0.75, radius * 0.85]} receiveShadow castShadow>
                        <dodecahedronGeometry args={[1, 0]} />
                        <meshStandardMaterial color="#57534e" roughness={1} />
                    </mesh>
                    {[0.6, 1.9, 3.3, 4.8].map((a, i) => (
                        <mesh key={i}
                            position={[Math.cos(a) * radius * 0.5, height * (0.18 + (hillSeed >> i) % 3 * 0.08), Math.sin(a) * radius * 0.5]}
                            rotation={[a, a * 2, 0]} castShadow>
                            <boxGeometry args={[radius * 0.3, radius * 0.14, radius * 0.22]} />
                            <meshStandardMaterial color={i % 2 === 0 ? '#44403c' : '#6b7280'} roughness={1} />
                        </mesh>
                    ))}
                    {/* Rebar */}
                    {[1.2, 3.9].map((a, i) => (
                        <mesh key={i} position={[Math.cos(a) * radius * 0.3, height * 0.7, Math.sin(a) * radius * 0.3]} rotation={[0.4, 0, a]}>
                            <cylinderGeometry args={[0.35, 0.35, 16]} />
                            <meshStandardMaterial color="#7c2d12" roughness={1} />
                        </mesh>
                    ))}
                </ClickableGroup>
            );
        }

        // Countryside / archipelago: grassy plateau. Tones sit close to the
        // ground texture (it used to be a lime cone that read as a blob) — the
        // raised slope catches the sun and casts a shadow, which is what makes
        // it read as high ground.
        // The slope and cap wear the map's own ground texture (a brighter
        // patch of it, so the rise still reads as high ground) instead of a
        // flat colour — the old lime cone read as a pancake on the turf.
        const mapKey = mapType === MapType.ARCHIPELAGO ? MapType.ARCHIPELAGO : MapType.COUNTRYSIDE;
        return (
            <ClickableGroup position={[item.x, height / 2 - 1, item.y]} onCanvasClick={onCanvasClick}>
                {/* Truncated Cone for Plateau */}
                <mesh receiveShadow castShadow>
                    <cylinderGeometry args={[plateauRadius, radius, height, 32]} />
                    <meshStandardMaterial map={hillTexture(mapKey, 'slope')} color={HILL_TINT_SLOPE} roughness={1} bumpMap={bumpTexture()} bumpScale={0.5} />
                </mesh>
                {/* Worn plateau cap */}
                <mesh position={[0, height / 2 + 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                    <circleGeometry args={[plateauRadius * 0.85, 24]} />
                    <meshStandardMaterial map={hillTexture(mapKey, 'cap')} color={HILL_TINT_CAP} roughness={1} />
                </mesh>
                {/* Rocky outcrops on the slope */}
                {[0.9, 2.4, 4.1].map((a, i) => (
                    <mesh key={i} position={[Math.cos(a) * radius * 0.75, -height * 0.2, Math.sin(a) * radius * 0.75]} castShadow>
                        <dodecahedronGeometry args={[radius * 0.12, 0]} />
                        <meshStandardMaterial color="#57534e" roughness={1} />
                    </mesh>
                ))}
            </ClickableGroup>
        );
    } else if (item.type === 'rock') {
        const rockSeed = Math.abs((item.x * 73856093) ^ (item.y * 19349663));
        return (
            <ClickableGroup position={[item.x, item.size / 2, item.y]} onCanvasClick={onCanvasClick}>
                <mesh castShadow receiveShadow rotation={[0, item.x, 0]} scale={[item.size * 1.05, item.size * 0.6, item.size * 0.95]} geometry={GEO_BOULDER} material={shadedMat('#7d766c')} />
                {/* Smaller companion boulders */}
                <mesh position={[item.size * 0.9, -item.size * 0.25, item.size * 0.4]} rotation={[0, rockSeed % 5, 0]} scale={item.size * 0.45} castShadow geometry={GEO_BOULDER} material={shadedMat('#6f685e')} />
                {rockSeed % 2 === 0 && (
                    <mesh position={[-item.size * 0.8, -item.size * 0.3, -item.size * 0.35]} rotation={[0, rockSeed % 4, 0]} scale={item.size * 0.35} castShadow geometry={GEO_BOULDER} material={shadedMat('#8a8378')} />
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
            return (
                <ClickableGroup position={[item.x, rh / 2, item.y]} onCanvasClick={onCanvasClick}>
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
        const wallColor = item.state === 'burning' ? '#3f3a36'
            : item.state === 'broken' ? '#3f4451'
            : (seed % 3 === 0 ? '#374151' : seed % 3 === 1 ? '#4b5563' : '#6b7280');
        const roofProp = seed % 4; // 0 water tank, 1 AC units, 2 antenna, 3 bare
        const hasSetback = h > 52;
        // Always show the counter on a strongpoint (pale when it's still neutral),
        // so a house you can take reads as an objective at a glance — even amid a
        // block of ordinary buildings.
        const occLabel = occ ? labelMaterial(`${filled}/${capv}`, flagColor) : null;

        // Rural maps: a farmhouse — plaster or stone walls under a pitched
        // roof with a chimney — instead of the city's office block (the same
        // slate tower used to stand in every countryside field).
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
            const side = (Math.min(w, d) + 6) / Math.SQRT2; // diamond cross-section spans the short side + eaves
            return (
                <ClickableGroup position={[item.x, fh / 2, item.y]} onCanvasClick={onCanvasClick}>
                    <mesh castShadow receiveShadow>
                        <boxGeometry args={[w, fh, d]} />
                        <meshStandardMaterial color={walls} roughness={0.95} />
                    </mesh>
                    {/* Gable roof: a box rotated 45° about the ridge, lower half hidden in the walls */}
                    {item.state !== 'burnt' && (
                        <mesh position={[0, fh / 2, 0]} rotation={alongX ? [Math.PI / 4, 0, 0] : [0, 0, Math.PI / 4]} castShadow>
                            <boxGeometry args={alongX ? [span + 6, side, side] : [side, side, span + 6]} />
                            <meshStandardMaterial color={roof} roughness={1} />
                        </mesh>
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
                    {[w * 0.1, w * 0.32].map((wx, i) => (
                        <mesh key={`w${i}`} position={[wx, fh * 0.1, d / 2 + 0.2]}>
                            <boxGeometry args={[5, 5, 0.4]} />
                            <meshBasicMaterial color={getDayFactor() < 0.35 && item.state !== 'burnt' ? '#fbbf24' : '#1f2a37'} toneMapped={!(getDayFactor() < 0.35)} />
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
                <mesh castShadow receiveShadow>
                    <boxGeometry args={[w, h, d]} />
                    <meshStandardMaterial color={wallColor} roughness={0.85} />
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
                {/* Window grid — rooms light up amber at night */}
                {(() => {
                    const night = getDayFactor() < 0.35 && item.state !== 'burnt';
                    const rows = Math.max(2, Math.floor(h / 16));
                    const cols = 3;
                    const winds = [];
                    for (let r = 0; r < rows; r++) {
                        for (let c = 0; c < cols; c++) {
                            const lit = night && ((seed + r * 7 + c * 13) % 5) < 2;
                            winds.push(
                                // Camera-facing (+Z) wall
                                <mesh key={`${r}-${c}`} position={[(c - 1) * (w / 3.4), (r + 0.7) * (h / (rows + 1)) - h / 2, d / 2 + 0.15]}>
                                    <boxGeometry args={[w * 0.18, 5, 0.4]} />
                                    <meshBasicMaterial color={lit ? '#fbbf24' : '#111827'} toneMapped={!lit} />
                                </mesh>
                            );
                        }
                    }
                    return winds;
                })()}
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
const CRATE_COLORS: Record<SupplyCrate['type'], string> = { cash: '#fbbf24', squad: '#60a5fa', medkit: '#4ade80' };
const SupplyCrate3D = ({ crate }: { crate: SupplyCrate }) => {
    const color = CRATE_COLORS[crate.type];
    const landed = crate.alt <= 0;
    const fading = crate.life < 240 ? (Math.floor(Date.now() / 200) % 2 === 0 ? 0.4 : 1) : 1; // blink before despawn
    return (
        <group position={[crate.x, crate.alt, crate.y]}>
            {/* Crate */}
            <group rotation={[0, 0.5, 0]}>
                <mesh position={[0, 4, 0]} castShadow>
                    <boxGeometry args={[10, 8, 10]} />
                    <meshStandardMaterial color="#78350f" roughness={1} transparent opacity={fading} />
                </mesh>
                <mesh position={[0, 4, 0]}>
                    <boxGeometry args={[10.3, 2.2, 10.3]} />
                    <meshBasicMaterial color={color} toneMapped={false} transparent opacity={fading} />
                </mesh>
            </group>
            {/* Parachute while descending */}
            {!landed && (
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
            <group position={[laser.x, 0, laser.y]}>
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
        <group position={[laser.x, 0, laser.y]}>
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
            <pointLight position={[0, 25, 0]} color="#bae6fd" intensity={6 * endFade} distance={160} />
        </group>
    );
};

const Missile3D = ({ m }: { m: any }) => {
    // Sea-launched cruise missile: a BIG one — flies low and level toward the target
    if (m.isCruise) {
        const angle = Math.atan2(m.velocity.y, m.velocity.x);
        const bob = Math.sin(Date.now() * 0.02) * 1.2;
        return (
            <group position={[m.current.x, 24 + bob, m.current.y]} rotation={[0, -angle, 0]}>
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
                <pointLight intensity={2} distance={50} color="#f97316" />
            </group>
        </group>
    );
}

// Border Line Component
const BorderLine = React.memo(({ onCanvasClick }: { onCanvasClick: (x: number, y: number) => void }) => {
    const dashes = [];
    const centerX = 400;
    // Z range extended for infinite look
    for (let z = -1000; z < 2000; z += 40) {
        dashes.push(
            <mesh key={z} position={[centerX, 0.5, z]} rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); if (onCanvasClick) onCanvasClick(e.point.x, e.point.z); }}>
                <planeGeometry args={[6, 25]} />
                <meshStandardMaterial color="white" opacity={0.42} transparent depthWrite={false} />
            </mesh>
        );
    }
    return <group>{dashes}</group>;
});

// Woodland framing the playfield on three sides (far edge + both flanks):
// instanced pines on the strip between the field and the backdrop, so the
// battlefield sits in a landscape instead of on a bare plane. Two draw calls.
const TREELINE_COUNT = 150;
const GEO_FRAME_CONE = new THREE.ConeGeometry(1, 1, 7);
const GEO_FRAME_TRUNK = new THREE.CylinderGeometry(0.14, 0.2, 1, 6);
const Treeline = React.memo(({ mapType }: { mapType: MapType }) => {
    const coneRef = useRef<THREE.InstancedMesh>(null!);
    const trunkRef = useRef<THREE.InstancedMesh>(null!);
    const winter = mapType === MapType.WINTER;
    useEffect(() => {
        const cone = coneRef.current, trunk = trunkRef.current;
        if (!cone || !trunk) return;
        const rnd = lcg(777 + (winter ? 1 : 0));
        const dummy = new THREE.Object3D();
        const col = new THREE.Color();
        const tones = winter
            ? ['#3b5544', '#2f4a3c', '#46604e']
            : mapType === MapType.ARCHIPELAGO ? ['#1c6b3a', '#237a3f', '#176030'] : ['#14532d', '#1a5f31', '#0f4726'];
        for (let i = 0; i < TREELINE_COUNT; i++) {
            // 60% along the far edge, 20% on each flank; never on the field itself
            const side = rnd();
            let x: number, z: number;
            if (side < 0.6) { x = -320 + rnd() * 1440; z = -40 - rnd() * 150; }
            else if (side < 0.8) { x = -60 - rnd() * 220; z = -40 + rnd() * 520; }
            else { x = CANVAS_WIDTH + 60 + rnd() * 220; z = -40 + rnd() * 520; }
            const h = 34 + rnd() * 40;
            const r = h * (0.26 + rnd() * 0.1);
            dummy.position.set(x, h * 0.5 + 6, z);
            dummy.scale.set(r, h, r);
            dummy.rotation.set(0, rnd() * Math.PI, 0);
            dummy.updateMatrix();
            cone.setMatrixAt(i, dummy.matrix);
            cone.setColorAt(i, col.set(tones[i % 3]).offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
            dummy.position.set(x, 4, z);
            dummy.scale.set(h * 0.28, 10, h * 0.28);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            trunk.setMatrixAt(i, dummy.matrix);
        }
        cone.instanceMatrix.needsUpdate = true;
        if (cone.instanceColor) cone.instanceColor.needsUpdate = true;
        trunk.instanceMatrix.needsUpdate = true;
    }, [mapType, winter]);
    return (
        <group>
            <instancedMesh ref={coneRef} args={[GEO_FRAME_CONE, undefined as any, TREELINE_COUNT]} frustumCulled={false} castShadow>
                <meshStandardMaterial roughness={1} flatShading />
            </instancedMesh>
            <instancedMesh ref={trunkRef} args={[GEO_FRAME_TRUNK, undefined as any, TREELINE_COUNT]} frustumCulled={false}>
                <meshStandardMaterial color={winter ? '#3b2a1a' : '#3f2a14'} roughness={1} />
            </instancedMesh>
        </group>
    );
});

// Horizon backdrop beyond the playfield: mountains, mesas or a city skyline
const Backdrop = React.memo(({ mapType }: { mapType: MapType }) => {
    const items = useMemo(() => {
        const rand = (i: number, s: number) => { const v = Math.sin(i * 91.7 + s * 47.3) * 43758.5453; return v - Math.floor(v); };
        // Set back from the field's far edge so the range sits lower in the
        // default framing and picks up a little haze (it used to fill the top
        // third of the view as a dark wall right behind the battlefield)
        // The city skyline stands closer than the mountain range (it should
        // loom over the streets, not sit on a far horizon)
        const near = mapType === MapType.URBAN;
        return Array.from({ length: 16 }, (_, i) => ({
            x: -350 + rand(i, 1) * 1500,
            z: near ? -110 - rand(i, 2) * 220 : -190 - rand(i, 2) * 260,
            h: 80 + rand(i, 3) * 170,
            w: 50 + rand(i, 4) * 80,
        }));
    }, [mapType]);

    if (mapType === MapType.URBAN) {
        return (
            <group>
                {items.map((m, i) => (
                    <mesh key={i} position={[m.x, m.h / 2, m.z]}>
                        <boxGeometry args={[m.w, m.h, 30]} />
                        {/* Pale enough to separate from the smoggy sky: at the
                            old navy the skyline merged into the backdrop */}
                        <meshStandardMaterial color="#5d6a86" roughness={1} />
                    </mesh>
                ))}
            </group>
        );
    }
    if (mapType === MapType.DESERT) {
        return (
            <group>
                {items.map((m, i) => (
                    <mesh key={i} position={[m.x, m.h * 0.35, m.z]}>
                        <cylinderGeometry args={[m.w * 0.8, m.w * 1.3, m.h * 0.7, 8]} />
                        <meshStandardMaterial color="#a2603a" roughness={1} />
                    </mesh>
                ))}
            </group>
        );
    }
    // Countryside / archipelago / winter: mountain range with snow caps on the
    // tall ones — in winter every peak is snowed in and the rock reads colder
    const winter = mapType === MapType.WINTER;
    return (
        <group>
            {items.map((m, i) => (
                <group key={i} position={[m.x, 0, m.z]}>
                    <mesh position={[0, m.h * 0.8, 0]}>
                        <coneGeometry args={[m.w * 1.5, m.h * 1.6, 7]} />
                        {/* Blue-grey rock: reads as distance now that the haze no longer does it */}
                        <meshStandardMaterial color={winter ? '#66768a' : '#56667c'} roughness={1} />
                    </mesh>
                    {m.h > (winter ? 85 : 150) && (
                        <mesh position={[0, m.h * 1.38, 0]}>
                            <coneGeometry args={[m.w * 0.42, m.h * 0.44, 7]} />
                            <meshStandardMaterial color="#e2e8f0" roughness={0.9} />
                        </mesh>
                    )}
                </group>
            ))}
        </group>
    );
});

// -- Sky --
// A gradient dome replaces the flat clear colour: haze at the horizon, deeper
// blue overhead, plus a soft sun glow on the light's side. One draw call, no
// texture. It follows the camera so the gradient is a pure view direction, and
// it runs through the same tone mapping as the lit scene so the fogged horizon
// (which IS tone mapped) meets the sky without a seam. Weather/map/day colours
// are uniforms updated in place — no material churn.
const SkyMaterial = shaderMaterial(
    {
        uHorizon: new THREE.Color('#87CEEB'),
        uZenith: new THREE.Color('#3b82c4'),
        uSunColor: new THREE.Color('#fff4d6'),
        uSunDir: new THREE.Vector3(0.35, 0.87, 0.35), // matches the directional light's bearing
        uSunStrength: 1.0,
    },
    `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    `
    uniform vec3 uHorizon;
    uniform vec3 uZenith;
    uniform vec3 uSunColor;
    uniform vec3 uSunDir;
    uniform float uSunStrength;
    varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);
      // Haze hugs the horizon, the zenith colour takes over fast overhead
      vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
      // Below the horizon (only seen when the camera tilts low): darken gently
      col = mix(col, uHorizon * 0.82, smoothstep(0.0, -0.25, d.y));
      float s = max(dot(d, uSunDir), 0.0);
      // Disc + wide corona. Kept modest so bloom doesn't run away with it.
      col += uSunColor * uSunStrength * (pow(s, 600.0) * 0.9 + pow(s, 18.0) * 0.22 + pow(s, 3.0) * 0.06);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
);
extend({ SkyMaterial });
declare module '@react-three/fiber' {
    interface ThreeElements {
        skyMaterial: any;
    }
}

const SKY_RADIUS = 2600; // camera far must exceed this — see the Canvas props
const SkyDome = ({ horizon, zenith, sun, sunStrength }: { horizon: number, zenith: number, sun: number, sunStrength: number }) => {
    const meshRef = useRef<THREE.Mesh>(null!);
    const matRef = useRef<any>(null);
    const { camera } = useThree();
    useFrame(() => {
        if (meshRef.current) meshRef.current.position.copy(camera.position);
        const m = matRef.current;
        if (!m) return;
        m.uHorizon.set(horizon);
        m.uZenith.set(zenith);
        m.uSunColor.set(sun);
        m.uSunStrength = sunStrength;
    });
    return (
        // Drawn LAST in the opaque pass, with the depth test on: the dome is
        // the farthest thing in the scene, so every pixel already covered by
        // ground, terrain or units fails the test and is never shaded. Drawing
        // it first (renderOrder -10) shaded the entire screen and then threw
        // most of it away — pure waste on a fill-bound integrated GPU.
        <mesh ref={meshRef} frustumCulled={false} renderOrder={999}>
            <sphereGeometry args={[SKY_RADIUS, 32, 18]} />
            <skyMaterial ref={matRef} side={THREE.BackSide} depthWrite={false} depthTest={true} fog={false} />
        </mesh>
    );
};

// Soft clouds: camera-facing sprites with a procedurally painted puff texture,
// parked high and far beyond the backdrop so they frame the battlefield instead
// of floating through the middle of the view. Drift is wall-clock (pure
// decoration, not sim state). Tinted by weather; hidden in fog where the haze
// already owns the sky.
const makeCloudTexture = (): THREE.CanvasTexture | null => {
    if (typeof document === 'undefined') return null;
    const W = 256, H = 128;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const rnd = (i: number, s: number) => { const v = Math.sin(i * 91.3 + s * 17.7) * 43758.5453; return v - Math.floor(v); };
    // A flat-bottomed heap of soft discs — cumulus reads from the silhouette
    for (let i = 0; i < 18; i++) {
        const x = 40 + rnd(i, 1) * (W - 80);
        const y = H * 0.62 - rnd(i, 2) * H * 0.36 * (1 - Math.abs(x - W / 2) / (W / 2) * 0.6);
        const r = 22 + rnd(i, 3) * 30;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.55)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Shaded underside: a faint grey wash on the lower third
    const sh = ctx.createLinearGradient(0, H * 0.5, 0, H);
    sh.addColorStop(0, 'rgba(150,160,175,0)');
    sh.addColorStop(1, 'rgba(150,160,175,0.25)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = sh;
    ctx.fillRect(0, 0, W, H);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
};
let CLOUD_TEX: THREE.CanvasTexture | null | undefined;
const cloudTexture = () => (CLOUD_TEX === undefined ? (CLOUD_TEX = makeCloudTexture()) : CLOUD_TEX);

const CLOUD_DEFS = Array.from({ length: 9 }, (_, i) => {
    const r = (s: number) => { const v = Math.sin(i * 53.7 + s * 29.1) * 43758.5453; return v - Math.floor(v); };
    return {
        base: r(1) * 2400,
        y: 330 + r(2) * 140,
        z: -260 - r(3) * 640,
        speed: 0.003 + r(4) * 0.004,
        w: 300 + r(5) * 260,
        op: 0.55 + r(6) * 0.3,
    };
});

const Clouds = ({ tint, opacity = 1 }: { tint: string, opacity?: number }) => {
    const tex = cloudTexture();
    const refs = useRef<(THREE.Sprite | null)[]>([]);
    useFrame(() => {
        const t = Date.now();
        for (let i = 0; i < CLOUD_DEFS.length; i++) {
            const s = refs.current[i];
            if (!s) continue;
            const c = CLOUD_DEFS[i];
            s.position.x = ((c.base + t * c.speed) % 2400) - 800;
        }
    });
    if (!tex) return null;
    return (
        <group>
            {CLOUD_DEFS.map((c, i) => (
                <sprite key={i} ref={el => { refs.current[i] = el; }} position={[0, c.y, c.z]} scale={[c.w, c.w * 0.5, 1]} frustumCulled={false}>
                    <spriteMaterial map={tex} color={tint} transparent opacity={c.op * opacity} depthWrite={false} />
                </sprite>
            ))}
        </group>
    );
};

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
    map: grassTuftTexture(), transparent: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1,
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
            .filter(t => t.type === 'river' || t.type === 'bridge')
            .map(t => ({ x: t.x, y: t.y, hw: (t.width || 40) / 2, hh: (t.height || 22) / 2 }));
        const inWater = (x: number, z: number, margin: number) =>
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
                dummy.position.set(x, 0, z);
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
                const s = inWater(x, z, 16) ? 0 : 3.5 + rand(i, 13) * 3.5; // still wet after retries → hide
                dummy.position.set(x, s * 0.55, z);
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

// -- Ground texture --
// Procedural, painted once per map on a canvas: a base tone, soft large and
// medium blotches (what used to be 46 separate flat "spot" meshes — now baked,
// 46 fewer draw calls and no hard circle edges) and fine grain. A shared small
// grey noise tile rides as bumpMap so the sun catches relief. One colour tile
// spans GROUND_TILE world units — more than the playfield — so no repeat is
// visible where the player looks; tiles wrap seamlessly beyond it.
const GROUND_TILE = 1000;
// `contrast` scales every blotch's alpha: snow wants whisper-soft shading
// (strong patches read as dirty slush), turf can take more.
const GROUND_PALETTE: Record<MapType, { base: string; light: string; dark: string; accent: string; grain: number; contrast: number; streaks?: boolean }> = {
    [MapType.COUNTRYSIDE]: { base: '#3f6e1e', light: '#56902a', dark: '#2a4c13', accent: '#6b7a2e', grain: 14, contrast: 1.1 },
    [MapType.URBAN]:       { base: '#4e555e', light: '#5d656f', dark: '#3d434b', accent: '#666a6a', grain: 10, contrast: 0.8 },
    [MapType.DESERT]:      { base: '#bf8a4e', light: '#dcab6c', dark: '#9a6a36', accent: '#d29a58', grain: 12, contrast: 0.9, streaks: true },
    [MapType.ARCHIPELAGO]: { base: '#237543', light: '#32924f', dark: '#195a30', accent: '#bfa060', grain: 12, contrast: 1.0 },
    [MapType.WINTER]:      { base: '#dfe6ec', light: '#f4f8fb', dark: '#c6d2dc', accent: '#d3dde5', grain: 5, contrast: 0.45, streaks: true },
};


// One small greyscale noise tile, painted over each ground texture through a
// repeating pattern. Built once for every map.
let GRAIN_TILE: HTMLCanvasElement | null = null;
const grainTile = (): HTMLCanvasElement => {
    if (GRAIN_TILE) return GRAIN_TILE;
    const N = 128;
    const cv = document.createElement('canvas');
    cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    const rnd = lcg(24680);
    for (let i = 0; i < img.data.length; i += 4) {
        const v = 108 + Math.round(rnd() * 40);
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    GRAIN_TILE = cv;
    return cv;
};

const GROUND_TEX_CACHE = new Map<MapType, THREE.CanvasTexture | null>();
const groundTexture = (map: MapType): THREE.CanvasTexture | null => {
    if (GROUND_TEX_CACHE.has(map)) return GROUND_TEX_CACHE.get(map)!;
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
        const S = 1024;
        const cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        const ctx = cv.getContext('2d');
        if (ctx) {
            const p = GROUND_PALETTE[map];
            const rnd = lcg(0x9e3779b9 ^ (map.length * 977));
            ctx.fillStyle = p.base;
            ctx.fillRect(0, 0, S, S);
            // Soft blotch, drawn wrapped so the tile seams vanish
            const blot = (x: number, y: number, r: number, color: string, a: number, sx = 1, sy = 1) => {
                for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
                    const cx = x + ox * S, cy = y + oy * S;
                    if (cx + r * sx < 0 || cx - r * sx > S || cy + r * sy < 0 || cy - r * sy > S) continue;
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.scale(sx, sy);
                    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
                    g.addColorStop(0, color);
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.globalAlpha = Math.min(1, a * p.contrast);
                    ctx.fillStyle = g;
                    ctx.fillRect(-r, -r, r * 2, r * 2);
                    ctx.restore();
                }
            };
            // Large patches: broad light/dark ground variation
            for (let i = 0; i < 26; i++)
                blot(rnd() * S, rnd() * S, 90 + rnd() * 150, i % 2 ? p.light : p.dark, 0.35 + rnd() * 0.2, 1 + rnd() * 0.6, 1);
            // Medium patches: turf clumps / worn earth
            for (let i = 0; i < 160; i++)
                blot(rnd() * S, rnd() * S, 18 + rnd() * 40, rnd() < 0.5 ? p.light : p.dark, 0.25 + rnd() * 0.25);
            // Accent flecks (straw / sand / frost)
            for (let i = 0; i < 90; i++)
                blot(rnd() * S, rnd() * S, 6 + rnd() * 14, p.accent, 0.2 + rnd() * 0.25);
            // Wind streaks for sand and snow: long low ellipses
            if (p.streaks)
                for (let i = 0; i < 70; i++)
                    blot(rnd() * S, rnd() * S, 40 + rnd() * 90, rnd() < 0.5 ? p.light : p.dark, 0.18 + rnd() * 0.18, 2.2 + rnd() * 1.6, 0.18);
            // Fine grain, painted through a small cached noise tile rather than
            // a per-pixel pass: the old loop walked 1M pixels (plus a
            // getImageData/putImageData round trip) on the first mount of a
            // map, which is dead time before the first frame.
            ctx.globalCompositeOperation = 'overlay';
            ctx.globalAlpha = Math.min(1, p.grain / 14);
            const pat = ctx.createPattern(grainTile(), 'repeat');
            if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, S, S); }
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
            tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.anisotropy = 8; // the camera looks across the ground at ~45°
        }
    }
    GROUND_TEX_CACHE.set(map, tex);
    return tex;
};

// Hill materials reuse the ground texture at a different repeat (a texture's
// repeat is per-texture state, so each use gets its own clone). Colour > 1
// brightens the sampled turf — hills must still read as higher ground.
const HILL_TINT_SLOPE = new THREE.Color(1.32, 1.36, 1.12);
const HILL_TINT_CAP = new THREE.Color(1.12, 1.16, 0.98);
const HILL_TEX_CACHE = new Map<string, THREE.Texture | null>();
const hillTexture = (map: MapType, part: 'slope' | 'cap'): THREE.Texture | null => {
    const key = `${map}:${part}`;
    if (HILL_TEX_CACHE.has(key)) return HILL_TEX_CACHE.get(key)!;
    const base = groundTexture(map);
    let t: THREE.Texture | null = null;
    if (base) {
        t = base.clone();
        // slope: wrap the pattern around the cone a few times, squash it vertically;
        // cap: a single patch of the pattern across the disc
        if (part === 'slope') t.repeat.set(0.7, 0.15); else t.repeat.set(0.12, 0.12);
        t.offset.set(0.31, 0.47);
        t.needsUpdate = true;
    }
    HILL_TEX_CACHE.set(key, t);
    return t;
};

let BUMP_TEX: THREE.CanvasTexture | null | undefined;
const bumpTexture = (): THREE.CanvasTexture | null => {
    if (BUMP_TEX !== undefined) return BUMP_TEX;
    BUMP_TEX = null;
    if (typeof document !== 'undefined') {
        const S = 256;
        const cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        const ctx = cv.getContext('2d');
        if (ctx) {
            const rnd = lcg(12345);
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, S, S);
            // Wrapped soft bumps at two scales, then grain
            const bump = (x: number, y: number, r: number, v: number, a: number) => {
                for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
                    const cx = x + ox * S, cy = y + oy * S;
                    if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
                    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                    g.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',' + a + ')');
                    g.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
                    ctx.fillStyle = g;
                    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
                }
            };
            for (let i = 0; i < 120; i++) bump(rnd() * S, rnd() * S, 10 + rnd() * 26, rnd() < 0.5 ? 40 : 215, 0.5);
            for (let i = 0; i < 400; i++) bump(rnd() * S, rnd() * S, 3 + rnd() * 7, rnd() < 0.5 ? 30 : 225, 0.5);
            const img = ctx.getImageData(0, 0, S, S);
            const d = img.data;
            for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 40; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
            ctx.putImageData(img, 0, 0);
            BUMP_TEX = new THREE.CanvasTexture(cv);
            BUMP_TEX.wrapS = BUMP_TEX.wrapT = THREE.RepeatWrapping;
            BUMP_TEX.anisotropy = 4;
        }
    }
    return BUMP_TEX;
};

const GROUND_SIZE = 9000; // far larger than the field: the edge used to show as a hard horizon line once the haze thinned
const GroundPlane = React.memo(({ onCanvasClick, targetingInfo, mapType }: { onCanvasClick: (x: number, y: number) => void, targetingInfo: { team: Team, type: UnitType } | null, mapType: MapType }) => {
    const material = useMemo(() => {
        const map = groundTexture(mapType);
        const bump = bumpTexture();
        if (map) map.repeat.set(GROUND_SIZE / GROUND_TILE, GROUND_SIZE / GROUND_TILE);
        // The bump tile is ~40 world units, the colour tile 1000: three applies
        // each map's own repeat, so the bump texture gets its own clone
        let bumpMap: THREE.Texture | null = null;
        if (bump) {
            bumpMap = bump.clone();
            bumpMap.repeat.set(GROUND_SIZE / 40, GROUND_SIZE / 40);
            bumpMap.needsUpdate = true;
        }
        return new THREE.MeshStandardMaterial({
            color: map ? '#ffffff' : GROUND_PALETTE[mapType].base,
            map,
            bumpMap,
            bumpScale: mapType === MapType.WINTER ? 0.35 : mapType === MapType.URBAN ? 0.3 : 0.7,
            // Snow is the one ground that should catch a little light
            roughness: mapType === MapType.WINTER ? 0.82 : 1,
        });
    }, [mapType]);
    useEffect(() => () => { material.bumpMap?.dispose(); material.dispose(); }, [material]);

    return (
        <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[CANVAS_WIDTH / 2, -1, CANVAS_HEIGHT / 2]}
            receiveShadow
            material={material}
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
        >
            <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
        </mesh>
    );
});

// -- Main Scene Component --

// Reusable color temps for the day/night blend (avoid per-frame allocation)
const TMP_SKY_COLOR = new THREE.Color();
const TMP_ZENITH_COLOR = new THREE.Color();
const TMP_SUN_COLOR = new THREE.Color();
const NIGHT_SKY_COLOR = new THREE.Color('#0b1026');
const SUNSET_COLOR = new THREE.Color('#ffc98a');

export const GameScene: React.FC<GameSceneProps> = ({ units, projectiles, particles, terrain, flyovers, missiles, lasers, crates, smokes, onCanvasClick, selectTeam, onBoxSelect, onMarquee, onDragStart, targetingInfo, weather, fx = 'high', cb = false, mapType, shake, shock, fogGrid, capture, flanks, mines, ctfFlags, onUnitClick, focusIds, selectedIds, onCameraApi, simNow }) => {
    // Must be set before children render — teamTint/eastColor read it
    CB_MODE = cb;
    // Same contract for the sim clock (unit stamps are sim-time, not wall-time)
    if (simNow !== undefined) SIM_NOW = simNow;

    // Imperative camera API for the on-screen zoom/scroll buttons. Zoom scales
    // the camera's offset from the target (OrbitControls' min/maxDistance
    // clamp it on update); pan slides target + camera along the screen-right
    // axis projected on the ground plane, with the target kept on the map.
    const controlsRef = useRef<any>(null);

    // Shell-shock post effects — one set per mount, uniforms driven by ShockDriver
    const shockFx = useMemo(makeShockFx, []);
    // The sun's aim point (a DirectionalLight shines at its target object)
    const sunTarget = useMemo(() => new THREE.Object3D(), []);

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
            reset: () => { controlsRef.current?.reset(); },
            state: () => { const c = controlsRef.current; return c ? { dist: c.object.position.distanceTo(c.target), tx: c.target.x, tz: c.target.z } : null; },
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
        // Snapshot the initial framing so reset() returns exactly here.
        // OrbitControls mounts async inside the R3F canvas, so retry briefly.
        const save = setInterval(() => {
            if (controlsRef.current) { controlsRef.current.saveState(); clearInterval(save); }
        }, 100);
        onCameraApi?.(api);
        (window as any).__ewCam = api;
        return () => clearInterval(save);
    }, [onCameraApi]);

    // Day/night factor blended on top of the weather palette.
    const dayFactor = getDayFactor();

    // Clear-weather sky carries each map's identity (fog inherits it, so the
    // desert reads as dust haze and the city as smog); weather overrides it.
    // Horizon = the haze/fog colour; zenith = the deeper colour overhead that
    // the sky dome grades into.
    const clearSky =
        mapType === MapType.DESERT      ? '#dfc08f' :
        mapType === MapType.URBAN       ? '#9fb2c0' :
        mapType === MapType.ARCHIPELAGO ? '#6fd0e8' :
        mapType === MapType.WINTER      ? '#b9cfdd' : '#87CEEB';
    const clearZenith =
        mapType === MapType.DESERT      ? '#6f9fd2' :
        mapType === MapType.URBAN       ? '#5a7a9c' :
        mapType === MapType.ARCHIPELAGO ? '#2a7fc4' :
        mapType === MapType.WINTER      ? '#6d8fb4' : '#3a7fc6';
    const weatherSky =
        weather === 'rain'  ? '#334155' :
        weather === 'snow'  ? '#cbd5e1' :
        weather === 'fog'   ? '#94a3b8' :
        weather === 'storm' ? '#1e293b' : clearSky;
    const weatherZenith =
        weather === 'rain'  ? '#1f2937' :
        weather === 'snow'  ? '#8d9db0' :
        weather === 'fog'   ? '#8391a5' :
        weather === 'storm' ? '#0b1220' : clearZenith;
    const skyColor = TMP_SKY_COLOR.set(weatherSky).lerp(NIGHT_SKY_COLOR, 1 - dayFactor).getHex();
    const zenithColor = TMP_ZENITH_COLOR.set(weatherZenith).lerp(NIGHT_SKY_COLOR, 1 - dayFactor).getHex();
    // Sun: warm white at noon, sliding toward a late-afternoon amber as the day
    // factor drops (the old pure-white light read flat and clinical)
    const sunColor = TMP_SUN_COLOR.set('#fff3df').lerp(SUNSET_COLOR, 1 - dayFactor).getHex();
    const overcast = weather === 'rain' || weather === 'storm' || weather === 'fog';
    const cloudTint =
        weather === 'rain'  ? '#aab4c2' :
        weather === 'storm' ? '#7c8797' :
        weather === 'snow'  ? '#e8edf2' : '#ffffff';

    const baseAmbient =
        weather === 'rain' || weather === 'fog' ? 0.3 :
        weather === 'storm' ? 0.15 :
        weather === 'snow'  ? 0.5 : 0.6;
    // Hemisphere fill: sky-tinted from above, earth-tinted from below. Replaces
    // part of the flat ambient so shaded faces pick up colour instead of grey.
    const groundTint =
        mapType === MapType.URBAN       ? '#3b4048' :
        mapType === MapType.DESERT      ? '#8a5a2a' :
        mapType === MapType.ARCHIPELAGO ? '#2b5a3a' :
        mapType === MapType.WINTER      ? '#9aa8b4' : '#3a4a1e';

    // shadows='percentage' (PCFShadowMap), NOT the boolean: three r185
    // deprecated PCFSoftShadowMap and warns on EVERY assignment — R3F
    // re-applies the prop each render, and in dev Vite forwards that
    // per-frame console.warn to the server as network traffic, which keeps
    // networkidle-based e2e waits from ever settling. Three maps soft->PCF
    // internally anyway, so the render output is identical.
    return (
        <Canvas key={`${fx}-${cb ? 'cb' : 'std'}`} shadows={fx !== 'low' ? 'percentage' : false} dpr={fx === 'low' ? 1 : [1, 1.5]} camera={{ position: [CANVAS_WIDTH / 2, 600, CANVAS_HEIGHT + 200], fov: 45, near: 1, far: 6000 }} gl={{ toneMappingExposure: 1.12 }} onCreated={(s) => { (window as any).__ewGL = s.gl; (window as any).__ewScene = s.scene; (window as any).__ewCamObj = s.camera; (window as any).__ewRaycaster = s.raycaster; }}>
            {/* Fallback clear colour behind the dome (near/far widened for it:
                near 1 also buys depth precision for the ground decals) */}
            <color attach="background" args={[skyColor]} />
            {/* Framing extras are the first thing to go on a weak GPU: the dome
                is a full-screen shaded pass and the treeline is 300 more
                instances. Low falls back to the flat clear colour above. */}
            {fx !== 'low' && <SkyDome horizon={skyColor} zenith={zenithColor} sun={sunColor} sunStrength={overcast ? 0 : weather === 'snow' ? 0.3 : 1} />}
            {/* Default camera sits ~735 units out and the far edge of the field
                ~890. Clear-weather haze starts beyond the playfield so the
                battlefield itself stays saturated and readable (it used to be
                ~40% hazed at the far edge) and only the backdrop softens; fog
                weather pulls it in to a heavy haze, never a total whiteout. */}
            <fog attach="fog" args={[
                skyColor,
                weather === 'fog' ? 380 : overcast ? 650 : 880,
                weather === 'fog' ? 1250 : overcast ? 1700 : 2300
            ]} />

            {weather === 'rain'  && <RainEffect />}
            {weather === 'snow'  && <SnowEffect />}
            {weather === 'storm' && <RainEffect storm />}

            <ambientLight intensity={baseAmbient * 0.75 * (0.3 + 0.7 * dayFactor)} />
            <hemisphereLight args={[skyColor, groundTint, baseAmbient * 0.9 * (0.3 + 0.7 * dayFactor)]} />
            {/* Sun aimed at the field centre (same bearing as before — it used
                to aim at the world origin, so the shadow box missed the far
                corners of the field). The map stays 1024: at this camera
                distance a 2048 map is indistinguishable once shadow-radius
                softens the edge, and it doubles the shadow pass on a software
                rasterizer, where it measurably delays the splash handover. */}
            <directionalLight
                position={[CANVAS_WIDTH / 2 + 200, 500, CANVAS_HEIGHT / 2 + 200]}
                target={sunTarget}
                intensity={1.55 * (0.18 + 0.82 * dayFactor)}
                color={sunColor}
                castShadow
                shadow-mapSize={[1024, 1024]}
                shadow-camera-left={-560}
                shadow-camera-right={560}
                shadow-camera-top={560}
                shadow-camera-bottom={-560}
                shadow-bias={-0.0002}
                shadow-radius={1.7}
            />
            <primitive object={sunTarget} position={[CANVAS_WIDTH / 2, 0, CANVAS_HEIGHT / 2]} />

            {/* Backdrop and clouds sit outside the shake rig — the horizon shouldn't rattle */}
            <Backdrop mapType={mapType} />
            {fx !== 'low' && mapType !== MapType.URBAN && mapType !== MapType.DESERT && <Treeline mapType={mapType} />}
            {fx !== 'low' && weather !== 'fog' && <Clouds tint={cloudTint} opacity={weather === 'clear' ? 1 : 0.8} />}

            <ShakeRig shake={shake}>
                <GroundPlane onCanvasClick={onCanvasClick} targetingInfo={targetingInfo} mapType={mapType} />
                <GroundScatter mapType={mapType} terrain={terrain} />
                <UrbanRoadMarkings mapType={mapType} />
                <RiverRenderer terrain={terrain} mapType={mapType} />
                {/* Dirt roads leading up to each bridge */}
                {terrain.filter(t => t.type === 'bridge').map(b => (
                    <mesh key={'road-' + b.id} position={[b.x, 0.25, b.y]} rotation={[-Math.PI / 2, 0, 0]}>
                        <planeGeometry args={[(b.width || 85) + 240, (b.height || 40) * 0.6]} />
                        <meshStandardMaterial
                            color={mapType === MapType.URBAN ? '#3f3f46' : mapType === MapType.DESERT ? '#a16207' : mapType === MapType.WINTER ? '#9fb0bc' : '#6b4f2a'}
                            transparent opacity={0.5} depthWrite={false}
                        />
                    </mesh>
                ))}
                <BorderLine onCanvasClick={onCanvasClick} />
                {capture && <CapturePoint3D cap={capture} />}
                {flanks?.map((f, i) => <CapturePoint3D key={i} cap={f} small />)}
                {mines?.map((m, i) => <GoldmineSite key={`gm${i}`} cap={m} />)}
                {ctfFlags?.map((f, i) => <CapturePoint3D key={`cf${i}`} cap={f} small />)}

                {terrain.map(t => {
                    if (t.type === 'river') return null; // Skip old river segments
                    return <TerrainItem key={t.id} item={t} itemState={t.state} itemHealth={renderedHealth(t)} itemOccupant={t.occupant ?? null} itemGarrison={t.garrisonUnits?.length ?? 0} onCanvasClick={onCanvasClick} mapType={mapType} />;
                })}

                {units.map(u => <Unit3D key={u.id} unit={u} terrain={terrain} onCanvasClick={onCanvasClick} onUnitClick={onUnitClick} focused={focusIds?.includes(u.id)} selected={selectedIds?.includes(u.id)} />)}

                {projectiles.map(p => p.isMissile ? <Projectile3D key={p.id} proj={p} /> : null)}
                <InstancedProjectiles projectiles={projectiles} />

                {particles.map(p => isSpecialParticle(p) && !p.isFireball ? <Particle3D key={p.id} p={p} /> : null)}
                <InstancedParticles particles={particles} />
                <InstancedDecals particles={particles} />
                <InstancedUnitOverlays units={units} terrain={terrain} cbMode={cb} />
                <FireLayer particles={particles} />

                {flyovers.map(f => <Flyover3D key={f.id} fly={f} />)}

                {missiles.map(m => <Missile3D key={m.id} m={m} />)}

                {lasers?.map(l => <SatelliteLaser3D key={l.id} laser={l} />)}
                {smokes?.map(s => <SmokeCloud3D key={s.id} smoke={s} />)}

                {crates?.map(c => <SupplyCrate3D key={c.id} crate={c} />)}
            </ShakeRig>

            {/* Camera can tilt and swing across the front 180° arc, but never
                orbit behind the battlefield — from the far side West/East would
                appear mirrored and disorient the player. */}
            <OrbitControls
                ref={controlsRef}
                target={[CANVAS_WIDTH / 2, 0, CANVAS_HEIGHT / 2]}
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

            <BoxSelect units={units} selectTeam={selectTeam} disabled={!!targetingInfo} onBoxSelect={onBoxSelect} onMarquee={onMarquee} onDragStart={onDragStart} />

            {/* Fog of war sits outside the shake rig — the fog line shouldn't rattle */}
            {fogGrid && <FogOverlay grid={fogGrid} />}

            {/* Bloom only picks up pixels brighter than luminanceThreshold: emissive
                materials (tesla coil, napalm, missiles) and toneMapped=false projectiles */}
            {fx !== 'low' && (
                <>
                    {/* multisampling 2, not the library's default 8. MSAA runs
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
