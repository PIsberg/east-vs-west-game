import React, { useEffect, useMemo, useRef } from 'react';
import { extend, useFrame } from '@react-three/fiber';
import { shaderMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { MapType, TerrainObject } from '../types';
import { bumpTexture, lcg } from './groundTexture';
import { MOOD } from './Weather';
import { DEPTH } from './kit';
import { Embers, LavaFlow, LavaGlow, TIDE } from './Lava';
export { TIDE };
import { Chasm } from './Moon';

// ── Channels ────────────────────────────────────────────────────────────────
// The engine lays a river as a column of segments a little longer than the
// field. A channel is that column in order, carried on past both ends so the
// water runs out into the hills instead of stopping dead behind the treeline.

export interface Channel {
    pts: { x: number; z: number }[]; // north to south
    width: number;
    xAt: (z: number) => number;
}

const NORTH = -1700, SOUTH = 1250;

const buildChannel = (segs: TerrainObject[]): Channel => {
    const core = [...segs].sort((a, b) => a.y - b.y).map(s => ({ x: s.x, z: s.y }));
    // Leave each end on the bearing it had, easing into a lazy meander
    const carry = (end: { x: number; z: number }, prev: { x: number; z: number }, dir: number, limit: number) => {
        const slope = (end.x - prev.x) / 20;
        const out: { x: number; z: number }[] = [];
        for (let d = 40; Math.abs(d) <= Math.abs(limit - end.z); d += 40)
            out.push({ x: end.x + slope * 260 * (1 - Math.exp(-d / 260)) + 46 * Math.sin(d / 190) * Math.min(1, d / 300), z: end.z + dir * d });
        return out;
    };
    const north = carry(core[0], core[1] ?? core[0], -1, NORTH).reverse();
    const south = carry(core[core.length - 1], core[core.length - 2] ?? core[0], 1, SOUTH);
    const pts = [...north, ...core, ...south];
    const xAt = (z: number) => {
        if (z <= pts[0].z) return pts[0].x;
        let lo = 0, hi = pts.length - 1;
        if (z >= pts[hi].z) return pts[hi].x;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].z <= z) lo = m; else hi = m; }
        const t = (z - pts[lo].z) / (pts[hi].z - pts[lo].z || 1);
        return pts[lo].x + (pts[hi].x - pts[lo].x) * t;
    };
    return { pts, width: segs[0].width || 65, xAt };
};

// Rivers never move, so the same Channel objects are handed back for as long
// as the segments are the same (the terrain array itself is replaced often).
let lastKey = '', lastChannels: Channel[] = [];
export const channelsOf = (terrain: TerrainObject[]): Channel[] => {
    const groups: TerrainObject[][] = [];
    for (const seg of terrain) {
        if (seg.type !== 'river' && seg.type !== 'bed') continue; // dry or not, it runs where it ran
        // Segments whose X is within 150px of a group's first belong to it
        const grp = groups.find(g => Math.abs(g[0].x - seg.x) < 150);
        if (grp) grp.push(seg); else groups.push([seg]);
    }
    const key = groups.map(g => `${g.length}:${g[0].x.toFixed(2)}:${g[g.length - 1].x.toFixed(2)}:${g[0].width}`).join('|');
    if (key !== lastKey) { lastKey = key; lastChannels = groups.filter(g => g.length > 1).map(buildChannel); }
    return lastChannels;
};

// ── Water ───────────────────────────────────────────────────────────────────

const RiverMaterial = shaderMaterial(
    { uTime: 0, uDry: 0, uColor: new THREE.Color('#3b82f6'), uFoamColor: new THREE.Color('#e0f2fe') },
    // Vertex Shader
    `
    attribute float aFade;
    varying vec2 vUv;
    varying float vFade;
    void main() {
      vUv = uv;
      vFade = aFade;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    // Fragment Shader
    `
    uniform float uTime;
    uniform float uDry;
    uniform vec3 uColor;
    uniform vec3 uFoamColor;
    varying vec2 vUv;
    varying float vFade;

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
      // Running dry: it draws back from the banks and is gone from the middle last
      float left = 1.0 - smoothstep(0.0, 0.2, uDry * 1.2 - centre + (s2 - 0.5) * 0.3 * uDry);
      gl_FragColor = vec4(water, 0.92 * edgeAlpha * vFade * (uDry > 0.0 ? left : 1.0));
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

// A ribbon along the channel. `across` lists the cross-section from bank to
// bank: distance from the middle, height, and opacity at that point.
export const ribbon = (ch: Channel, across: { d: number; y: number; a: number }[], color?: THREE.Color, from = -Infinity, to = Infinity): THREE.BufferGeometry => {
    const pts = ch.pts.filter(p => p.z >= from && p.z <= to);
    const n = across.length;
    const pos: number[] = [], uv: number[] = [], fade: number[] = [], col: number[] = [], idx: number[] = [];
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], p = pts[i];
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
        if (i > 0) run += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        // An open end (a strait running into the sea) dissolves over a few points
        // and a river runs into the haze instead of shining out of it (the water
        // shader knows nothing of fog)
        const open = Math.min(from === -Infinity ? 1 : i / 2.5, to === Infinity ? 1 : (pts.length - 1 - i) / 2.5, 1)
            * Math.max(0, Math.min(1, (p.z + 1500) / 900));
        for (let k = 0; k < n; k++) {
            const c = across[k];
            pos.push(p.x + nx * c.d, c.y, p.z + nz * c.d);
            uv.push((c.d - across[0].d) / (across[n - 1].d - across[0].d), run * 0.008);
            fade.push(open);
            if (color) col.push(color.r, color.g, color.b, c.a * open);
        }
        if (i < pts.length - 1) for (let k = 0; k < n - 1; k++) {
            const v = i * n + k;
            idx.push(v, v + n, v + 1, v + 1, v + n, v + n + 1);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
    if (color) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
};

const sheet = (ch: Channel, from?: number, to?: number) => {
    const h = ch.width / 2;
    return ribbon(ch, [{ d: -h, y: 0.2, a: 1 }, { d: h, y: 0.2, a: 1 }], undefined, from, to);
};
// The worn strip along both banks: solid at the water's edge, gone 20px out
const banks = (ch: Channel, color: string, reach: number, from?: number, to?: number) => {
    const h = ch.width / 2;
    return ribbon(ch, [
        { d: -h - reach, y: 0.02, a: 0 }, { d: -h - reach * 0.45, y: 0.05, a: 0.55 }, { d: -h + 4, y: 0.08, a: 1 },
        { d: h - 4, y: 0.08, a: 1 }, { d: h + reach * 0.45, y: 0.05, a: 0.55 }, { d: h + reach, y: 0.02, a: 0 },
    ], new THREE.Color(color), from, to);
};

const GREY_WATER = new THREE.Color('#4a5b66');
const AnimatedWater = ({ geo, color, foam }: { geo: THREE.BufferGeometry, color: string, foam: string }) => {
    const ref = useRef<any>(null);
    const uColor = useMemo(() => new THREE.Color(color), [color]);
    const uFoam = useMemo(() => new THREE.Color(foam), [foam]);
    useFrame(({ clock }) => {
        const m = ref.current;
        if (!m) return;
        m.uTime = clock.getElapsedTime();
        m.uDry = TIDE.dry;
        // The water is unlit, so it has to be told that the sky is grey
        m.uColor.set(color).lerp(GREY_WATER, 0.8 * MOOD.gloom).lerp(MOOD.horizon, 0.3 * MOOD.flash);
        m.uFoamColor.set(foam).multiplyScalar(1 - 0.3 * MOOD.gloom);
    });
    return (
        <mesh geometry={geo} renderOrder={-1}>
            <riverMaterial ref={ref} transparent depthWrite={false} side={THREE.DoubleSide} uColor={uColor} uFoamColor={uFoam} />
        </mesh>
    );
};

// What is under the water once the dam is gone. Its shader is compiled in the
// first second, while nobody looks, and it is out of sight until then.
const DryBed = ({ geo }: { geo: THREE.BufferGeometry }) => {
    const ref = useRef<THREE.Mesh>(null!), mat = useRef<THREE.MeshStandardMaterial>(null!);
    useFrame(({ clock }) => { ref.current.visible = TIDE.dry > 0.001 || clock.elapsedTime < 1; mat.current.opacity = Math.min(1, TIDE.dry * 4); });
    return (
        <mesh ref={ref} name="dry-bed" geometry={geo} renderOrder={-1.5} receiveShadow>
            <meshStandardMaterial ref={mat} map={bedTexture('silt')} color="#a08a68" roughness={1} transparent depthWrite={false} />
        </mesh>
    );
};

// Ice that a shell broke: black water with floes round the edge
const IceHole = ({ seg }: { seg: TerrainObject }) => {
    const w = (seg.width ?? 60) / 2;
    return (
        <group position={[seg.x, 0, seg.y]} name="ice-hole">
            <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, seg.y]} scale={[w * 0.98, w * 0.98, 1]} renderOrder={-0.8}><circleGeometry args={[1, 9]} /><meshBasicMaterial color="#d8ecf6" depthWrite={false} transparent opacity={0.85} /></mesh>
            <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, seg.y * 1.7]} scale={[w * 0.84, w * 0.84, 1]} renderOrder={-0.7}><circleGeometry args={[1, 8]} /><meshBasicMaterial color="#123247" depthWrite={false} transparent opacity={0.95} /></mesh>
        </group>
    );
};

// Painted beds for the two rivers that do not flow: ice and cracked silt
const BED_CACHE = new Map<string, THREE.CanvasTexture | null>();
const bedTexture = (kind: 'ice' | 'silt'): THREE.CanvasTexture | null => {
    if (BED_CACHE.has(kind)) return BED_CACHE.get(kind)!;
    let tex: THREE.CanvasTexture | null = null;
    const W = 256, H = 512;
    const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (cv) { cv.width = W; cv.height = H; }
    const ctx = cv?.getContext('2d');
    if (cv && ctx) {
        const ice = kind === 'ice';
        const rnd = lcg(ice ? 5150 : 7171);
        ctx.fillStyle = ice ? '#8fbbd6' : '#c49f6d';
        ctx.fillRect(0, 0, W, H);
        // Soft patches, wrapped along the flow so the tile repeats cleanly
        const blot = (x: number, y: number, r: number, c: string, a: number) => {
            for (const oy of [-H, 0, H]) {
                const g = ctx.createRadialGradient(x, y + oy, 0, x, y + oy, r);
                g.addColorStop(0, c); g.addColorStop(1, c + '00'); // same hue: fading to transparent black leaves a dirty rim
                ctx.globalAlpha = a; ctx.fillStyle = g;
                ctx.fillRect(x - r, y + oy - r, r * 2, r * 2);
            }
        };
        for (let i = 0; i < 26; i++) blot(rnd() * W, rnd() * H, 24 + rnd() * 60, ice ? (i % 3 ? '#5f97ba' : '#d8ebf5') : (i % 2 ? '#a88252' : '#dcbd8b'), 0.5);
        // Cracks: random walks that fork
        ctx.lineCap = 'round';
        const crack = (x: number, y: number, a: number, len: number, w: number) => {
            for (let s = 0; s < len; s++) {
                const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
                ctx.globalAlpha = ice ? 0.75 : 0.5;
                ctx.strokeStyle = ice ? '#f2fafe' : '#7d5c34';
                ctx.lineWidth = w;
                for (const oy of [-H, 0, H]) { ctx.beginPath(); ctx.moveTo(x, y + oy); ctx.lineTo(nx, ny + oy); ctx.stroke(); }
                x = nx; y = ny; a += (rnd() - 0.5) * 0.9;
                if (w > 0.8 && rnd() < 0.12) crack(x, y, a + (rnd() < 0.5 ? 1 : -1) * 0.9, Math.floor(len * 0.5), w * 0.6);
            }
        };
        for (let i = 0; i < (ice ? 9 : 16); i++) crack(rnd() * W, rnd() * H, rnd() * 6.3, 8 + Math.floor(rnd() * 12), ice ? 1.6 : 1.3);
        if (ice) for (const x of [0, W]) for (let y = 0; y < H; y += 14) blot(x, y, 26 + rnd() * 34, '#eef6fb', 0.7); // snow blown in from the banks
        else for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.6; ctx.fillStyle = i % 2 ? '#8f7650' : '#e0c79b'; ctx.beginPath(); ctx.ellipse(rnd() * W, rnd() * H, 2 + rnd() * 4, 1.5 + rnd() * 3, rnd() * 3, 0, 6.3); ctx.fill(); }
        ctx.globalAlpha = 1;
        tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        tex.repeat.set(1, 0.55);
    }
    BED_CACHE.set(kind, tex);
    return tex;
};

const BANK: Partial<Record<MapType, { color: string; reach: number }>> = {
    [MapType.COUNTRYSIDE]: { color: '#6b5a34', reach: 17 },
    [MapType.DESERT]: { color: '#a3773f', reach: 22 },
    [MapType.ARCHIPELAGO]: { color: '#d8bd84', reach: 24 },
    [MapType.WINTER]: { color: '#b4c6d4', reach: 16 },
    [MapType.VOLCANO]: { color: '#191211', reach: 26 },
    [MapType.MOON]: { color: '#a5a6ab', reach: 13 },
};

// Where the straits of the archipelago open into the sea
const COAST_NORTH = -20, COAST_SOUTH = 510;
// and where the volcano's own stream meets the river (Lava.tsx)
const SPRING = -100;

// Slabs on a continuous footing: it was a row of loose blocks with daylight
// between them, which from above read as a flight of stairs.
// `gaps`: the gates (Bridges.tsx), and where the tower fell and left a way through (landmarks.ts).
const GAP = 27, GATE = 25;
const CityWall = ({ x, width, gaps }: { x: number, width: number, gaps: [z: number, half: number][] }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    const n = 62, z0 = -400, step = 20;
    useEffect(() => {
        const m = new THREE.Matrix4();
        for (let i = 0; i < n; i++) ref.current.setMatrixAt(i, m.makeTranslation(x, gaps.some(([z, half]) => Math.abs(z0 + i * step - z) < half + 9) ? -50 : 9.5, z0 + i * step));
        ref.current.instanceMatrix.needsUpdate = true;
    }, [x, gaps.join()]); // eslint-disable-line react-hooks/exhaustive-deps
    const footing: [number, number][] = []; let from = z0;
    for (const [z, half] of [...gaps].sort((a, b) => a[0] - b[0])) { footing.push([from, z - half]); from = z + half; }
    footing.push([from, z0 + n * step]);
    return (
        <group>
            {footing.map(([a, b]) => (
                <mesh key={a} position={[x, 3.5, (a + b) / 2]} receiveShadow castShadow>
                    <boxGeometry args={[width, 9, b - a]} />
                    <meshStandardMaterial color="#666e79" roughness={0.95} bumpMap={bumpTexture()} bumpScale={0.4} />
                </mesh>
            ))}
            <instancedMesh ref={ref} args={[undefined as any, undefined as any, n]} frustumCulled={false} customDepthMaterial={DEPTH.instanced} castShadow receiveShadow>
                <boxGeometry args={[width * 0.72, 5, step - 1.4]} />
                <meshStandardMaterial color="#8b939e" roughness={0.95} bumpMap={bumpTexture()} bumpScale={0.4} />
            </instancedMesh>
        </group>
    );
};

export const RiverRenderer = React.memo(({ terrain, mapType, fx = 'high' }: { terrain: TerrainObject[], mapType: MapType, fx?: 'high' | 'low' }) => {
    const channels = channelsOf(terrain);
    const parts = useMemo(() => {
        const sea = mapType === MapType.ARCHIPELAGO, lava = mapType === MapType.VOLCANO;
        const bank = BANK[mapType], from = sea ? COAST_NORTH : lava ? SPRING : undefined, to = sea ? COAST_SOUTH : undefined;
        return channels.map(ch => ({
            water: sheet(ch, from, to),
            bank: bank ? banks(ch, bank.color, bank.reach, from, to) : null,
            glow: lava ? ribbon(ch, [
                { d: -ch.width / 2 - 62, y: 0.1, a: 0 }, { d: -ch.width / 2 - 18, y: 0.1, a: 0.28 }, { d: -ch.width / 2 + 5, y: 0.1, a: 1 },
                { d: ch.width / 2 - 5, y: 0.1, a: 1 }, { d: ch.width / 2 + 18, y: 0.1, a: 0.28 }, { d: ch.width / 2 + 62, y: 0.1, a: 0 },
            ], new THREE.Color('#ff5a14'), -20, to) : null,
        }));
    }, [channels, mapType]);

    // Urban: a concrete wall runs where the river would
    if (mapType === MapType.URBAN) {
        return (
            <group>
                {channels.map((ch, i) => <CityWall key={i} x={ch.xAt(0)} width={ch.width} gaps={terrain.filter(t => t.type === 'bridge' && Math.abs(t.x - ch.xAt(t.y)) < 60).map(t => [t.y, t.breach ? GAP : GATE])} />)}
            </group>
        );
    }

    return (
        <group>
            {parts.map((p, i) => (
                <group key={i}>
                    {p.bank && (
                        <mesh geometry={p.bank} renderOrder={-2} receiveShadow>
                            <meshStandardMaterial vertexColors transparent depthWrite={false} roughness={1} />
                        </mesh>
                    )}
                    {p.glow ? (
                        <group name="lava"><LavaGlow geo={p.glow} /><LavaFlow geo={p.water} width={channels[i].width} tidal /><Embers channel={channels[i]} n={150} /></group>
                    ) : mapType === MapType.MOON ? (
                        <Chasm channel={channels[i]} fx={fx} />
                    ) : mapType === MapType.DESERT ? (
                        <mesh geometry={p.water} renderOrder={-1} receiveShadow>
                            <meshStandardMaterial map={bedTexture('silt')} roughness={1} />
                        </mesh>
                    ) : mapType === MapType.WINTER ? (
                        <>
                            <mesh geometry={p.water} renderOrder={-1} receiveShadow>
                                <meshStandardMaterial map={bedTexture('ice')} roughness={0.28} />
                            </mesh>
                            {terrain.filter(t => t.thaw).map(t => <IceHole key={t.id} seg={t} />)}
                        </>
                    ) : (
                        // River blue is a muted teal rather than UI blue: it used to
                        // match the West team colour and read as a giant West ring.
                        <>
                            {mapType === MapType.COUNTRYSIDE && <DryBed geo={p.water} />}
                            <AnimatedWater geo={p.water}
                                color={mapType === MapType.ARCHIPELAGO ? '#0e5a7c' : '#2a6f9e'}
                                foam={mapType === MapType.ARCHIPELAGO ? '#a9dbef' : '#d9ecf6'} />
                        </>
                    )}
                </group>
            ))}
        </group>
    );
});
