// @lat: [[lat.md/scenery#Scenery#Sky, light and rain]]
import React, { useEffect, useMemo, useRef } from 'react';
import { extend, useFrame, useThree } from '@react-three/fiber';
import { shaderMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../constants';
import { soundService } from '../services/audio';
import { airless } from '../lunar';
import { MapType, Particle } from '../types';

// ── Sky, light and weather ──────────────────────────────────────────────────
// A LOOK is a table row per kind of weather: what the sky, the haze, the sun
// and the clouds are like. <Atmosphere> walks the light from one row to the
// next, so weather arrives instead of being switched on, and leaves the result
// in MOOD, which the sky, the clouds, the ground and the river read. None of it
// is sim state: what rain does to a unit is the engine's business.
//
// The lights stay mounted whatever happens. Only their numbers change, because
// a light that comes or goes recompiles every shader in the scene.

export type WeatherKind = 'clear' | 'rain' | 'snow' | 'fog' | 'storm';

// Day cycle WITHOUT the night: brightness breathes between full noon (1) and
// a bright late afternoon (0.65) every 4 minutes. Real night made the
// battlefield too dark to read, so the factor never drops below 0.65 —
// night-only touches (building windows light up under 0.35) stay dormant.
const DAY_CYCLE_MS = 240000;
export const getDayFactor = () => {
    const t = (Date.now() % DAY_CYCLE_MS) / DAY_CYCLE_MS;
    return 0.825 + 0.175 * Math.sin(t * Math.PI * 2 + Math.PI / 2);
};

export const MOOD = {
    horizon: new THREE.Color('#87CEEB'), zenith: new THREE.Color('#3a7fc6'), sun: new THREE.Color('#fff3df'), cloud: new THREE.Color('#ffffff'),
    corona: 1, clouds: 1,
    gloom: 0,   // 0 blue sky .. 1 heavy cloud
    rain: 0,    // how hard it rains, 0..1
    snow: 0,
    wind: 0,    // leans the rain
    flash: 0,   // lightning, 1 at its brightest
    strikes: 0, // flashes so far, for the tests
    flare: 0,   // the sun boiling over (Forces.tsx), 0..1
};
/** The ground's share of it: uniforms, because every piece of land has its own material (Landscape.tsx) */
export const WET = { uWet: { value: 0 }, uPool: { value: new THREE.Color() }, uRainT: { value: 0 } };

interface Look {
    horizon: string; zenith: string; cloud: string; sunTint: string; fill: string;
    sun: number; ambient: number; hemi: number; near: number; far: number;
    corona: number; clouds: number; gloom: number; rain: number; snow: number; wind: number;
}
const CLEAR: Look = {
    horizon: '#87CEEB', zenith: '#3a7fc6', cloud: '#ffffff', sunTint: '#fff3df', fill: '',
    // Clear haze starts beyond the playfield, so the battlefield stays saturated
    // and only the backdrop softens
    sun: 1.55, ambient: 0.45, hemi: 0.54, near: 880, far: 2300,
    corona: 1, clouds: 1, gloom: 0, rain: 0, snow: 0, wind: 0,
};
// Each map's own sky. The haze inherits it, so the desert reads as dust and the city as smog.
const CLEAR_SKY: Record<MapType, [string, string]> = {
    [MapType.COUNTRYSIDE]: ['#87CEEB', '#3a7fc6'],
    [MapType.DESERT]:      ['#dfc08f', '#6f9fd2'],
    [MapType.URBAN]:       ['#9fb2c0', '#5a7a9c'],
    [MapType.ARCHIPELAGO]: ['#6fd0e8', '#2a7fc4'],
    [MapType.WINTER]:      ['#b9cfdd', '#6d8fb4'],
    [MapType.VOLCANO]:     ['#cf9a78', '#5f5670'],
    [MapType.MOON]:        ['#08090d', '#010103'],
};
// Under cloud the light comes from everywhere: less sun, so the shadows go
// soft, and more fill, so the field stays readable. It used to be the sunny
// picture turned down.
const LOOKS: Record<Exclude<WeatherKind, 'clear'>, Look> = {
    rain:  { horizon: '#7d8a96', zenith: '#525f6e', cloud: '#96a1ae', sunTint: '#cfdae6', fill: '#b9bfc4', sun: 0.75, ambient: 0.72, hemi: 1.25, near: 620, far: 1700, corona: 0, clouds: 0.9, gloom: 0.75, rain: 0.65, snow: 0, wind: 0.14 },
    storm: { horizon: '#4d5865', zenith: '#232c38', cloud: '#5b6676', sunTint: '#a8b9d6', fill: '#a3abb6', sun: 0.5, ambient: 0.62, hemi: 1.15, near: 560, far: 1600, corona: 0, clouds: 1, gloom: 1, rain: 1, snow: 0, wind: 0.42 },
    fog:   { horizon: '#94a3b8', zenith: '#8391a5', cloud: '#ffffff', sunTint: '#eef1f4', fill: '#b9c4d2', sun: 0.95, ambient: 0.35, hemi: 0.6, near: 380, far: 1250, corona: 0, clouds: 0, gloom: 0.45, rain: 0, snow: 0, wind: 0 },
    snow:  { horizon: '#cbd5e1', zenith: '#8d9db0', cloud: '#e8edf2', sunTint: '#f3f4f8', fill: '#d3deea', sun: 1.1, ambient: 0.42, hemi: 0.62, near: 880, far: 2300, corona: 0.3, clouds: 0.8, gloom: 0.3, rain: 0, snow: 1, wind: 0.05 },
};
const EARTH: Record<MapType, string> = {
    [MapType.COUNTRYSIDE]: '#3a4a1e', [MapType.URBAN]: '#3b4048', [MapType.DESERT]: '#8a5a2a', [MapType.ARCHIPELAGO]: '#2b5a3a', [MapType.WINTER]: '#9aa8b4', [MapType.VOLCANO]: '#5a3222', [MapType.MOON]: '#5c5d62',
};
// Ash instead of water: over the volcano it drifts down in any weather, and the
// clouds are brown underneath
const ASH: Record<WeatherKind, Partial<Look>> = {
    clear: { snow: 0.3, cloud: '#c9b0a4', corona: 0.6, near: 980, far: 2700 },
    fog: { snow: 0.9, horizon: '#8f8078', zenith: '#6f6460', cloud: '#a89a92', fill: '#b5a59b', near: 420, far: 1500 },
    storm: { snow: 0.6, rain: 0, horizon: '#5f4f4c', zenith: '#2b2430', cloud: '#5d4c4a', fill: '#a8998f' },
    rain: {}, snow: {},
};
// No air: a black sky at noon, hard light, hardly any fill, and every weather is this one
const VACUUM: Look = { ...CLEAR, horizon: CLEAR_SKY[MapType.MOON][0], zenith: CLEAR_SKY[MapType.MOON][1], sunTint: '#fffaf0', fill: '#8fa3c4', sun: 2.15, ambient: 0.3, hemi: 0.42, near: 1500, far: 4200, corona: 0.9, clouds: 0 };
const lookOf = (weather: WeatherKind, map: MapType): Look => {
    if (airless(map)) return VACUUM;
    const [horizon, zenith] = CLEAR_SKY[map];
    const look = weather !== 'clear' ? LOOKS[weather] : { ...CLEAR, horizon, zenith, fill: horizon };
    return map === MapType.VOLCANO ? { ...look, ...ASH[weather] } : look;
};

const NIGHT_SKY = new THREE.Color('#0b1026'), SUNSET = new THREE.Color('#ffc98a'), FLASH = new THREE.Color('#dfe8ff'), FLARE = new THREE.Color('#ffc46a');
const NUMBERS = ['sun', 'ambient', 'hemi', 'near', 'far', 'corona', 'clouds', 'gloom', 'rain', 'snow', 'wind'] as const;
const COLORS = ['horizon', 'zenith', 'cloud', 'sunTint', 'fill'] as const;
const CHANGE_SEC = 1.3; // the time constant: after three of these the new weather is there

/** A flash flickers: bright, almost gone, bright again, and out. */
const flicker = (t: number) => t < 0 ? 0 : t < 0.07 ? 1 : t < 0.13 ? 0.25 : t < 0.2 ? 0.85 : Math.max(0, 0.85 - (t - 0.2) * 2.6);

export const Atmosphere = ({ weather, mapType, particles }: { weather: WeatherKind, mapType: MapType, particles: Particle[] }) => {
    const sun = useRef<THREE.DirectionalLight>(null!);
    const ambient = useRef<THREE.AmbientLight>(null!);
    const hemi = useRef<THREE.HemisphereLight>(null!);
    const fog = useRef<THREE.Fog>(null!);
    const sky = useRef<THREE.Color>(null!);
    const target = useMemo(() => new THREE.Object3D(), []);
    const s = useMemo(() => {
        const look = lookOf(weather, mapType);
        return {
            ...Object.fromEntries(NUMBERS.map(k => [k, look[k]])) as Record<typeof NUMBERS[number], number>,
            c: Object.fromEntries(COLORS.map(k => [k, new THREE.Color(look[k])])) as Record<typeof COLORS[number], THREE.Color>,
            want: new THREE.Color(), t: 0, wet: look.rain > 0 ? 1 : 0, flashAt: -9, power: 0, nextSheet: 4, bolts: new Set<string>(),
            still: typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        };
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(delta, 0.1), k = 1 - Math.exp(-dt / CHANGE_SEC);
        const look = lookOf(weather, mapType);
        s.t += dt;
        for (const n of NUMBERS) s[n] += (look[n] - s[n]) * k;
        for (const n of COLORS) s.c[n].lerp(s.want.set(look[n]), k);
        // The ground gets wet faster than it dries
        s.wet += ((look.rain > 0 ? 1 : 0) - s.wet) * (1 - Math.exp(-dt / (look.rain > 0 ? 3 : 9)));

        // Lightning: the bolts of the battle, and between them sheet lightning far off
        if (weather === 'storm' && !airless(mapType)) {
            const seen = new Set<string>();
            for (const p of particles) if (p.isBolt) {
                seen.add(p.id);
                if (!s.bolts.has(p.id)) { s.flashAt = s.t; s.power = 1; MOOD.strikes++; }
            }
            s.bolts = seen;
            if (s.t > s.nextSheet) {
                s.nextSheet = s.t + 4 + Math.random() * 6;
                if (s.t - s.flashAt > 1.5) {
                    s.flashAt = s.t; s.power = 0.3 + Math.random() * 0.25; MOOD.strikes++;
                    soundService.playThunder(undefined, 0.35, 0.7 + Math.random() * 1.6);
                }
            }
        }
        // Someone who asked for less motion gets a glow, not a strobe
        const t = s.t - s.flashAt;
        const flash = s.power * (s.still ? 0.25 * Math.max(0, 1 - t) : flicker(t));

        const day = airless(mapType) ? 1 : getDayFactor(), noon = 0.3 + 0.7 * day;
        MOOD.horizon.copy(s.c.horizon).lerp(NIGHT_SKY, 1 - day).lerp(FLASH, flash * 0.45);
        MOOD.zenith.copy(s.c.zenith).lerp(NIGHT_SKY, 1 - day).lerp(FLASH, flash * 0.3);
        // Warm white at noon, amber in the late afternoon, neither under cloud
        MOOD.sun.copy(s.c.sunTint).lerp(SUNSET, (1 - day) * (1 - s.gloom));
        MOOD.cloud.copy(s.c.cloud).lerp(FLASH, flash * 0.7);
        MOOD.corona = s.corona; MOOD.clouds = s.clouds; MOOD.gloom = s.gloom;
        MOOD.rain = s.rain < 0.01 ? 0 : s.rain; MOOD.snow = s.snow < 0.01 ? 0 : s.snow; MOOD.wind = s.wind; MOOD.flash = flash;
        WET.uWet.value = s.wet < 0.01 ? 0 : s.wet;
        WET.uPool.value.copy(MOOD.horizon).lerp(MOOD.cloud, 0.45);
        WET.uRainT.value = s.t;

        sky.current.copy(MOOD.horizon);
        fog.current.color.copy(MOOD.horizon); fog.current.near = s.near; fog.current.far = s.far;
        ambient.current.intensity = s.ambient * noon + flash * 0.9;
        hemi.current.intensity = s.hemi * noon + flash * 1.1;
        hemi.current.color.copy(s.c.fill).lerp(FLASH, flash);
        sun.current.intensity = s.sun * (0.18 + 0.82 * day) * (1 + 1.1 * MOOD.flare);
        sun.current.color.copy(MOOD.sun).lerp(FLARE, 0.55 * MOOD.flare);
    });

    return (
        <>
            {/* The clear colour is what low graphics has for a sky; the dome covers it otherwise */}
            <color ref={sky} attach="background" args={[CLEAR.horizon]} />
            <fog ref={fog} attach="fog" args={[CLEAR.horizon, CLEAR.near, CLEAR.far]} />
            <ambientLight ref={ambient} />
            <hemisphereLight ref={hemi} groundColor={EARTH[mapType]} />
            {/* The map stays 1024: at this distance 2048 looks the same once
                shadow-radius softens the edge, and doubles the shadow pass on a
                software rasterizer. Aimed at the middle of the field, or the
                shadow box misses its far corners. */}
            <directionalLight
                ref={sun}
                position={[CANVAS_WIDTH / 2 + 200, 500, CANVAS_HEIGHT / 2 + 200]}
                target={target}
                castShadow
                shadow-mapSize={[1024, 1024]}
                shadow-camera-left={-560}
                shadow-camera-right={560}
                shadow-camera-top={560}
                shadow-camera-bottom={-560}
                shadow-bias={-0.0002}
                shadow-radius={1.7}
            />
            <primitive object={target} position={[CANVAS_WIDTH / 2, 0, CANVAS_HEIGHT / 2]} />
        </>
    );
};

// ── Rain ────────────────────────────────────────────────────────────────────
// Streaks that the vertex shader drops: every one has a place in a box and
// falls through it forever. The big box is the weather over the field, the
// small one goes with the camera, for whoever stands in it (wheel.ts).

const rainMaterial = (box: [number, number, number], len: number, opacity: number) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uWind: { value: 0 }, uMid: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uBox: { value: new THREE.Vector3(...box) }, uLen: { value: len }, uOpacity: { value: opacity } },
    vertexShader: `
        uniform float uTime, uWind, uLen; uniform vec3 uMid, uBox;
        attribute float aEnd; varying float vEnd;
        void main() {
            vec3 p = position * uBox;
            float fell = uTime * (520.0 + 160.0 * fract(position.x * 91.7));
            p.y -= fell; p.x += fell * uWind;
            p = mod(p - uMid + uBox * 0.5, uBox) - uBox * 0.5 + uMid;
            p += vec3(-uWind, 1.0, 0.0) * uLen * aEnd;
            vEnd = aEnd;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
    fragmentShader: `
        uniform float uAlpha, uOpacity; varying float vEnd;
        void main() { gl_FragColor = vec4(vec3(0.78, 0.88, 0.96), uAlpha * uOpacity * (1.0 - 0.75 * vEnd)); }`,
});
const rainGeometry = (n: number) => {
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
        const p = [Math.random(), Math.random(), Math.random()];
        pos.set([...p, ...p], i * 6); end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    return g;
};
const FALL = [ // over the field, and around the camera
    { n: 3200, box: [1900, 620, 1300] as [number, number, number], len: 15, opacity: 0.5, near: false },
    { n: 700, box: [260, 200, 260] as [number, number, number], len: 7, opacity: 0.3, near: true },
];

const Rain = ({ many }: { many: boolean }) => {
    const layers = useMemo(() => FALL.map(f => ({ ...f, n: many ? f.n : f.n >> 1, geo: rainGeometry(many ? f.n : f.n >> 1), mat: rainMaterial(f.box, f.len, f.opacity) })), [many]);
    useEffect(() => () => layers.forEach(l => { l.geo.dispose(); l.mat.dispose(); }), [layers]);
    const refs = useRef<(THREE.LineSegments | null)[]>([]);
    const { camera } = useThree();
    useFrame((_, delta) => layers.forEach((l, i) => {
        const o = refs.current[i], u = l.mat.uniforms;
        if (!o) return;
        // The small box is for the driver's seat; from above it would rain on the lens
        const near = l.near ? THREE.MathUtils.clamp((190 - camera.position.y) / 90, 0, 1) : 1;
        o.visible = MOOD.rain * near > 0;
        if (!o.visible) return;
        u.uTime.value = (u.uTime.value + Math.min(delta, 0.1)) % 5000;
        u.uWind.value = MOOD.wind;
        u.uAlpha.value = near * Math.min(1, MOOD.rain * 1.6);
        if (l.near) u.uMid.value.copy(camera.position); else u.uMid.value.set(CANVAS_WIDTH / 2, l.box[1] / 2 - 10, 300);
        l.geo.setDrawRange(0, 2 * Math.round(l.n * Math.min(1, MOOD.rain)));
    }));
    return <>{layers.map((l, i) => <lineSegments key={i} ref={el => { refs.current[i] = el; }} geometry={l.geo} material={l.mat} frustumCulled={false} visible={false} />)}</>;
};

// Where a drop lands: a small ring on whatever is there, hills and water included
const Splashes = ({ lift, n }: { lift: (x: number, z: number) => number, n: number }) => {
    const ref = useRef<THREE.Mesh>(null!);
    const { geo, mat, at, left } = useMemo(() => {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
        g.setIndex([0, 2, 1, 0, 3, 2]);
        const spots = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aSpot', spots);
        g.instanceCount = 0;
        return {
            geo: g, at: spots, left: Float32Array.from({ length: n }, Math.random),
            mat: new THREE.ShaderMaterial({
                transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uAlpha: { value: 0 } },
                vertexShader: 'attribute vec4 aSpot; varying vec2 vP; varying float vT; void main() { vP = position.xz; vT = aSpot.w; gl_Position = projectionMatrix * viewMatrix * vec4(aSpot.xyz + position * (0.7 + 2.5 * vT), 1.0); }',
                fragmentShader: 'uniform float uAlpha; varying vec2 vP; varying float vT; void main() { float d = length(vP); float ring = smoothstep(0.55, 0.8, d) * smoothstep(1.0, 0.85, d) + smoothstep(0.35, 0.0, d) * smoothstep(0.35, 0.0, vT); gl_FragColor = vec4(vec3(0.82, 0.9, 0.97), ring * uAlpha * (1.0 - vT)); }',
            }),
        };
    }, [n]);
    useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
    useFrame((_, delta) => {
        ref.current.visible = MOOD.rain > 0;
        if (!MOOD.rain) return;
        const count = Math.round(n * Math.min(1, MOOD.rain)), dt = Math.min(delta, 0.1) / 0.42;
        for (let i = 0; i < count; i++) {
            left[i] -= dt;
            if (left[i] <= 0) {
                left[i] = 1 - Math.random() * 0.1;
                const x = -90 + Math.random() * (CANVAS_WIDTH + 180), z = Math.random() * (CANVAS_HEIGHT + 60);
                at.setXYZW(i, x, lift(x, z) + 0.7, z, 0);
            }
            at.setW(i, 1 - left[i]);
        }
        at.needsUpdate = true;
        geo.instanceCount = count;
        mat.uniforms.uAlpha.value = 0.42 * Math.min(1, MOOD.rain * 1.5);
    });
    return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} visible={false} />;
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

const SNOWFLAKES = 1100;
const Snow = ({ ash }: { ash: boolean }) => {
    const positions = useMemo(() => Float32Array.from({ length: SNOWFLAKES * 3 }, (_, i) => i % 3 === 0 ? (Math.random() - 0.5) * 1600 + 400 : i % 3 === 1 ? Math.random() * 500 : (Math.random() - 0.5) * 1200 + 400), []);
    const ref = useRef<THREE.Points>(null!);
    useFrame((_, delta) => {
        ref.current.visible = MOOD.snow > 0;
        if (!MOOD.snow) return;
        const p = positions, dt = Math.min(delta, 0.1), fall = 55 * dt, now = performance.now() * 0.001;
        for (let i = 0; i < SNOWFLAKES; i++) {
            p[i * 3] += Math.sin(now + i) * 9 * dt;
            p[i * 3 + 1] -= fall;
            if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 480 + Math.random() * 80;
        }
        ref.current.geometry.attributes.position.needsUpdate = true;
        (ref.current.material as THREE.PointsMaterial).opacity = 0.8 * MOOD.snow;
    });
    return (
        <points ref={ref} frustumCulled={false} visible={false}>
            <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
            <pointsMaterial color={ash ? '#8d827d' : '#eef2f6'} size={ash ? 3.6 : 4.5} transparent opacity={0} sizeAttenuation={false} map={softDotTexture()} depthWrite={false} />
        </points>
    );
};

export const Precipitation = ({ lift, fx, ash = false }: { lift: (x: number, z: number) => number, fx: 'high' | 'low', ash?: boolean }) => (
    <group name="weather" userData={{ mood: MOOD, wet: WET }}>
        <Rain many={fx !== 'low'} />
        <Splashes lift={lift} n={fx === 'low' ? 200 : 800} />
        <Snow ash={ash} />
    </group>
);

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
export const SkyDome = () => {
    const meshRef = useRef<THREE.Mesh>(null!);
    const matRef = useRef<any>(null);
    const { camera } = useThree();
    useFrame(() => {
        if (meshRef.current) meshRef.current.position.copy(camera.position);
        const m = matRef.current;
        if (!m) return;
        m.uHorizon.copy(MOOD.horizon);
        m.uZenith.copy(MOOD.zenith);
        m.uSunColor.copy(MOOD.sun);
        m.uSunStrength = MOOD.corona;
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
// decoration, not sim state). Tinted by weather; gone in fog, where the haze
// owns the sky.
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

export const Clouds = React.memo(() => {
    const tex = cloudTexture();
    const refs = useRef<(THREE.Sprite | null)[]>([]);
    useFrame(() => {
        const t = Date.now();
        for (let i = 0; i < CLOUD_DEFS.length; i++) {
            const s = refs.current[i];
            if (!s) continue;
            const c = CLOUD_DEFS[i];
            s.position.x = ((c.base + t * c.speed) % 2400) - 800;
            s.material.color.copy(MOOD.cloud);
            s.material.opacity = c.op * MOOD.clouds;
        }
    });
    if (!tex) return null;
    return (
        <group>
            {CLOUD_DEFS.map((c, i) => (
                <sprite key={i} ref={el => { refs.current[i] = el; }} position={[0, c.y, c.z]} scale={[c.w, c.w * 0.5, 1]} frustumCulled={false}>
                    <spriteMaterial map={tex} transparent depthWrite={false} />
                </sprite>
            ))}
        </group>
    );
});
