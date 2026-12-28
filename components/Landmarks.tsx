import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Team, TerrainObject } from '../types';
import { CANVAS_HEIGHT, HORIZON_Y } from '../constants';
import { BLAZE_TICKS, CRUST, FLOOD, LANDMARK_HP, Landmark, landmarkText, TOPPLE, floodAt } from '../landmarks';
import { Flame } from './FireFx';
import { Kit } from './kit';
import { landMaterial, worldUV } from './Landscape';
import { TIDE, channelsOf, ribbon, type Channel } from './River';

// What the landmarks (landmarks.ts) look like, standing, falling and fallen.
// Everything reads the engine's ref against the sim's tick, so a pause stops it.
// Both states are mounted from the start and only shown or hidden: the first
// thing that blows up must not wait for a shader to compile.

type LmProps = { lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number> };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
/** Ticks since it went, or -1 while it stands */
const since = (p: LmProps) => p.lmRef.current?.fell ? p.tickRef.current - p.lmRef.current.fell : -1;

const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
const Part = ({ geo, ...rest }: { geo: THREE.BufferGeometry } & Record<string, unknown>) => <mesh geometry={geo} material={PAINT} castShadow receiveShadow {...rest} />;

// Shows one child while it stands and the other once it is gone (`at` ticks later)
const Fate = ({ at = 1, stand, ruin, ...p }: LmProps & { at?: number, stand: React.ReactNode, ruin: React.ReactNode }) => {
    const a = useRef<THREE.Group>(null!), b = useRef<THREE.Group>(null!);
    useFrame(() => { const t = since(p); a.current.visible = t < at; b.current.visible = t >= at; });
    return <><group ref={a} name="landmark-stands">{stand}</group><group ref={b} name="landmark-ruin" visible={false}>{ruin}</group></>;
};

const NOISE = `
    float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }
`;

// ── The dam ─────────────────────────────────────────────────────────────────

const DAM_H = 42;
const wallKit = (gap: boolean) => {
    const k = new Kit(), grey = '#a3a8ab', dark = '#7d8388';
    const slab = (x: number, w: number, h = DAM_H) => {
        k.box(w, h, 10, grey, [x, h / 2 - 1, 0]);
        k.box(w, h * 0.55, 7, dark, [x, h * 0.27 - 1, 7]);           // it is thicker at the foot
        k.box(w + 0.6, 2.4, 14, '#c3c7c9', [x, h, 0]);
        k.box(w, 3, 1, '#8b9196', [x, h + 2.6, 6.4]);
    };
    if (!gap) {
        slab(0, 128);
        for (let i = -3; i <= 3; i++) k.box(4, DAM_H - 4, 9, '#8f9599', [i * 17, DAM_H / 2 - 3, 8]);
        for (const x of [-25.5, -8.5, 8.5, 25.5]) { k.box(8, 9, 2, '#2f3a42', [x, 12, 11.5]); k.box(9.5, 1.6, 3, '#d8b04a', [x, 17.4, 12]); }
        for (const x of [-42, 42]) { k.box(12, DAM_H + 17, 17, '#959b9f', [x, DAM_H / 2 + 7, 0]); k.box(14, 3, 19, '#5c6368', [x, DAM_H + 16.5, 0]); k.box(5, 4, 0.6, '#ffe9a8', [x, DAM_H + 9, 8.8]); }
        k.box(5, 12, 5, '#c05040', [0, DAM_H + 6, 0]);
    } else {
        for (const s of [-1, 1]) {
            slab(s * 47, 34);
            k.box(12, DAM_H + 17, 17, '#959b9f', [s * 42, DAM_H / 2 + 7, 0]); k.box(14, 3, 19, '#5c6368', [s * 42, DAM_H + 16.5, 0]);
            k.box(12, 27, 10, grey, [s * 26, 12, 1], [0.1, 0, s * 0.16]);
            k.box(9, 13, 9, dark, [s * 17, 5, 12], [0.5, s * 0.4, s * 0.5]);
            k.box(7, 6, 8, grey, [s * 9, 2, 27 + s * 5], [0.4, 0.8 * s, 0.2]);
            k.box(11, 7, 6, '#8f9599', [s * 34, 2, 24], [0.2, 0.5 * s, 0.35 * s]);
        }
    }
    return k.done();
};

// The reservoir is a hill with a lake in it, cut from the same turf as the land
const bankOf = (map: MapType, x: number, z: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 10, 4, 10).toNonIndexed(), p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2, v = p.getZ(i) * 2, up = p.getY(i) + 0.5, wide = 1 - 0.42 * up;
        const bump = 1 + 0.07 * Math.sin(u * 4 + v * 7);
        p.setXYZ(i, u * 172 * wide * bump, up * (DAM_H - 3) - 0.5, -92 + v * (v > 0 ? 92 : 128 * wide));
    }
    g.computeVertexNormals();
    return worldUV(g, x, z);
};

const floodMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFront: { value: 0 }, uFade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime, uFront, uFade; varying vec2 vUv; varying vec3 vAt;
        ${NOISE}
        void main() {
            float back = uFront - vAt.z; if (back < 0.0) discard;
            float n = mn(vec2(vUv.x * 7.0, vUv.y * 16.0 - uTime * 2.6)) * 0.6 + mn(vec2(vUv.x * 19.0, vUv.y * 40.0 - uTime * 4.2)) * 0.4;
            vec3 c = mix(vec3(0.13, 0.095, 0.05), vec3(0.34, 0.29, 0.2), n);
            float foam = smoothstep(0.62, 0.86, n + 0.42 * exp(-back / 26.0));
            c = mix(c, vec3(0.86, 0.88, 0.84), foam * 0.85);
            float edge = min(vUv.x, 1.0 - vUv.x);
            gl_FragColor = vec4(c, uFade * smoothstep(0.0, 0.13, edge + (n - 0.5) * 0.12) * 0.94);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
// The wave itself: a sheet across the valley, bent into a breaker by the vertex shader
const crestMaterial = () => new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uHigh: { value: 0 } },
    vertexShader: `
        uniform float uTime, uHigh; varying vec2 vUv; varying float vUp;
        ${NOISE}
        void main() {
            vUv = uv;
            float side = sin(uv.x * 3.14159), k = uv.y, h = uHigh * (0.45 + 0.55 * side) * (0.8 + 0.4 * mn(vec2(uv.x * 9.0, uTime * 2.4)));
            vUp = k;
            // Up its back, over the top and down its face
            vec3 p = vec3(position.x, sin(k * 2.5) * h, mix(-30.0, 9.0 + h * 0.35, k * k) - (1.0 - side) * 12.0);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
    fragmentShader: `
        uniform float uTime, uHigh; varying vec2 vUv; varying float vUp;
        ${NOISE}
        void main() {
            float n = mn(vec2(vUv.x * 16.0, vUp * 7.0 - uTime * 3.0)) * 0.6 + mn(vec2(vUv.x * 44.0, vUp * 15.0 - uTime * 5.0)) * 0.4;
            vec3 c = mix(vec3(0.11, 0.09, 0.055), vec3(0.4, 0.36, 0.27), n * (0.4 + 0.6 * vUp));
            c = mix(c, vec3(0.95, 0.97, 0.95), smoothstep(0.42, 0.8, n * 0.8 + vUp * 0.5));
            gl_FragColor = vec4(c, smoothstep(0.0, 0.25, vUp) * smoothstep(0.0, 0.08, min(vUv.x, 1.0 - vUv.x)) * step(0.5, uHigh));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});

const Dam = ({ mapType, channel, x, y, ...p }: LmProps & { mapType: MapType, channel: Channel, x: number, y: number }) => {
    const wide = channel.width + FLOOD.half * 2;
    const [whole, broken, bank, sheet, crestGeo] = useMemo(() => [wallKit(false), wallKit(true), bankOf(mapType, x, y),
        ribbon(channel, [{ d: -wide / 2, y: 1.6, a: 1 }, { d: 0, y: 2.8, a: 1 }, { d: wide / 2, y: 1.6, a: 1 }], undefined, HORIZON_Y - 20, CANVAS_HEIGHT + 240),
        new THREE.PlaneGeometry(wide + 8, 1, 40, 12)], [mapType, channel, wide, x, y]);
    const flood = useMemo(floodMaterial, []), wave = useMemo(crestMaterial, []);
    const crest = useRef<THREE.Mesh>(null!), lake = useRef<THREE.Mesh>(null!), jets = useRef<THREE.Group>(null!);
    const lakeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f6f93', roughness: 0.22 }), []);
    const BLUE = useMemo(() => new THREE.Color('#2f6f93'), []), MUD = useMemo(() => new THREE.Color('#5d4a2e'), []);
    useEffect(() => () => { flood.dispose(); wave.dispose(); lakeMat.dispose(); TIDE.dry = 0; }, [flood, wave, lakeMat]);
    useFrame(({ clock }) => {
        const t = since(p), front = t < 0 ? -1e4 : floodAt(p.lmRef.current!, p.tickRef.current);
        const over = t - FLOOD.from - FLOOD.run;
        flood.uniforms.uTime.value = wave.uniforms.uTime.value = clock.elapsedTime;
        flood.uniforms.uFront.value = t < FLOOD.from ? -1e4 : front;
        flood.uniforms.uFade.value = 1 - ease(over / FLOOD.dry);
        const high = t < FLOOD.from ? 0 : 25 * ease((t - FLOOD.from) / 26) * (1 - ease((over + 20) / 50));
        wave.uniforms.uHigh.value = high;
        crest.current.position.set(channel.xAt(front), 0, front);
        crest.current.visible = high > 0.5 || clock.elapsedTime < 1;
        TIDE.dry = ease((over - FLOOD.dry * 0.35) / (FLOOD.dry * 0.65));
        const empty = ease((t - FLOOD.from) / 260);
        lake.current.position.y = DAM_H - 2.2 - 0.5 * empty; // it lies on the bank's flat top, and leaves mud there
        lakeMat.color.copy(BLUE).lerp(MUD, empty); lakeMat.roughness = 0.22 + 0.7 * empty;
        jets.current.visible = t < 0;
        jets.current.children.forEach((c, i) => { c.scale.y = 1 + 0.06 * Math.sin(clock.elapsedTime * 7 + i * 2); });
    });
    return (
        <>
            <group position={[x, 0, y]}>
                <Fate {...p} at={FLOOD.from} stand={<Part geo={whole} />} ruin={<Part geo={broken} />} />
                <mesh geometry={bank} material={landMaterial(mapType, false)} receiveShadow castShadow />
                <mesh ref={lake} material={lakeMat} position={[0, DAM_H - 2.2, -78]} rotation={[-Math.PI / 2, 0, 0]} scale={[90, 72, 1]}><circleGeometry args={[1, 40]} /></mesh>
                <group ref={jets}>
                    {[-25.5, -8.5, 8.5, 25.5].map(jx => <mesh key={jx} position={[jx, 6, 14.5]} rotation={[-0.35, 0, 0]}><planeGeometry args={[6, 13]} /><meshBasicMaterial color="#d7e8ef" transparent opacity={0.75} side={THREE.DoubleSide} /></mesh>)}
                </group>
            </group>
            <mesh geometry={sheet} material={flood} renderOrder={1} name="flood" />
            <mesh ref={crest} geometry={crestGeo} material={wave} frustumCulled={false} renderOrder={2} />
        </>
    );
};

// ── The sluice ──────────────────────────────────────────────────────────────

const Sluice = ({ x, y, width, ...p }: LmProps & { x: number, y: number, width: number }) => {
    const [frame, gate] = useMemo(() => {
        const k = new Kit(), h = width / 2;
        for (const s of [-1, 1]) {
            k.box(17, 46, 22, '#4a403d', [s * (h + 8), 21, 0]); k.box(21, 5, 26, '#332c2a', [s * (h + 8), 45, 0]);
            k.box(24, 13, 30, '#3d3533', [s * (h + 11), 5, 3]);
            k.post(3.4, 3.4, 8, '#8a6d3b', [s * (h - 2), 52, 0], 10);
            k.box(4, 7, 0.8, '#ff9a3c', [s * (h + 8), 26, 11.3]);
        }
        k.box(width + 30, 6, 13, '#5b4b45', [0, 50, 0]); k.box(width + 34, 1.4, 16, '#7a5a38', [0, 53.6, 0]);
        k.add(new THREE.TorusGeometry(6, 1, 6, 16), '#a88245', [0, 59, 0]);
        const g = new Kit();
        g.box(width + 2, 30, 4, '#5f4a3e', [0, 15, 0]);
        for (let i = -2; i <= 2; i++) g.box(2.4, 30, 6, '#3c2f29', [i * width / 5, 15, 0]);
        for (const yy of [4, 15, 26]) g.box(width + 2, 2.4, 6, '#8a6d3b', [0, yy, 0]);
        for (const s of [-1, 1]) g.box(1.2, 22, 1.2, '#2b2422', [s * width * 0.3, 41, 0]);
        return [k.done(), g.done()];
    }, [width]);
    const door = useRef<THREE.Group>(null!);
    useFrame(() => {
        const t = since(p);
        door.current.rotation.set(t < 0 ? 0 : 1.35 * ease(t / 40), 0, t < 0 ? 0 : 0.12 * ease(t / 30));
        door.current.position.set(0, t < 0 ? 0 : -3 * ease(t / 40), t < 0 ? 0 : 4 * ease(t / 40));
        // How cold the river is: black while the crust carries, cracking towards the end
        const on = ease((t - CRUST.from + 90) / 90), left = CRUST.from + CRUST.ticks - t;
        TIDE.cool = t < 0 ? 0 : on * ease((left + 40) / 60);
        TIDE.crack = t < 0 ? 0 : clamp01(1 - left / CRUST.crack) * (left > -40 ? 1 : 0);
    });
    useEffect(() => () => { TIDE.cool = TIDE.crack = 0; }, []);
    return <group position={[x, 0, y]}><Part geo={frame} /><group ref={door}><Part geo={gate} /></group></group>;
};

// ── The tower on the wall ───────────────────────────────────────────────────

const TOWER_H = 138;
const towerKit = () => {
    const k = new Kit(), c = '#8f959c', d = '#6d737a';
    k.box(38, 15, 34, d, [0, 7, 0]); k.box(32, 5, 29, c, [0, 17, 0]);
    k.post(8.5, 12.5, 78, c, [0, 57, 0], 8);
    for (const y of [32, 52, 72]) k.post(12.2 - y * 0.05, 12.6 - y * 0.05, 2.4, '#b9402f', [0, y, 0], 8);
    k.post(17, 9, 8, d, [0, 98, 0], 8); k.post(17.5, 17.5, 9, '#33414c', [0, 106, 0], 8); k.post(18.6, 18.6, 1.6, '#d9dde0', [0, 111, 0], 8); k.post(15, 17, 4, c, [0, 113.5, 0], 8);
    k.post(1.2, 1.8, 24, '#c7cbd0', [0, TOWER_H - 11, 0], 6); k.ball(1.9, '#ff5648', [0, TOWER_H + 1, 0]);
    k.box(0.8, 12, 0.8, '#c7cbd0', [7, 121, 0]); k.box(7, 0.7, 0.7, '#c7cbd0', [0, 126, 0]); k.box(5, 0.7, 0.7, '#c7cbd0', [0, 131, 0]);
    for (const s of [-1, 1]) { k.box(5, 5, 4, '#2c3137', [s * 12, 118, 5]); k.box(4, 4, 0.6, '#fff2c2', [s * 12, 118, 7.3]); }
    return k.done();
};
const Tower = ({ x, y, ...p }: LmProps & { x: number, y: number }) => {
    const [whole, stump, body] = useMemo(() => {
        const s = new Kit(), c = '#8f959c', d = '#6d737a';
        s.box(38, 11, 34, d, [0, 4, 0], [0, 0, 0.04]);
        s.box(13, 9, 11, c, [-9, 12, 8], [0.4, 0.5, 0.3]); s.box(10, 8, 9, d, [8, 12, -9], [0.2, 0.9, 0.5]);
        // The body, flat on the ground in pieces and low enough to walk over
        const b = new Kit();
        for (let i = 0; i < 5; i++) b.box(23, 2.6, 17 - i, i % 2 ? c : '#7d838a', [40 + i * 25, 0.7, (i % 2 ? 1.6 : -1.4)], [0.05 * (i % 3 - 1), 0.12 * (i % 2 ? 1 : -1), 0.03]);
        b.box(13, 3, 17, '#33414c', [165, 1, 1], [0, 0.4, 0.06]); b.box(30, 0.9, 0.9, '#c7cbd0', [184, 1, 5], [0, 0.35, 0]);
        for (let i = 0; i < 12; i++) b.box(4 + i % 3, 2.4, 3 + i % 4, i % 2 ? d : '#a2a8ae', [30 + i * 13, 0.8, (i % 2 ? 13 : -14) + (i % 3) * 2], [0.3, i, 0.2]);
        return [towerKit(), s.done(), b.done()];
    }, []);
    const lean = useRef<THREE.Group>(null!), lying = useRef<THREE.Group>(null!);
    useFrame(() => {
        const l = p.lmRef.current, t = since(p), dir = l?.dir ?? 1;
        const k = clamp01(t / TOPPLE.ticks);
        // It hangs for a moment, then goes with all its weight
        lean.current.rotation.z = t < 0 ? 0 : -dir * (Math.PI / 2) * (0.08 * ease(k / 0.35) + 0.92 * Math.pow(k, 3.2));
        lean.current.position.x = t < 0 ? 0 : dir * 10 * k * k;
        lean.current.visible = t < TOPPLE.ticks;
        lying.current.rotation.y = dir > 0 ? 0 : Math.PI;
    });
    return (
        <group position={[x, 0, y]}>
            <group ref={lean}><Part geo={whole} /></group>
            <Fate {...p} at={TOPPLE.ticks} stand={null} ruin={<><Part geo={stump} /><group ref={lying}><Part geo={body} /></group></>} />
        </group>
    );
};

// ── The refinery ────────────────────────────────────────────────────────────

const refineryKit = (burnt: boolean) => {
    const k = new Kit(), tin = burnt ? '#2e2a28' : '#dcdad2', pipe = burnt ? '#1f1c1b' : '#b9892f', dark = burnt ? '#1a1817' : '#6c6f73';
    k.box(74, 1.6, 52, burnt ? '#1d1a19' : '#a89c86', [0, 0.4, 0]);
    for (const [x, z, r, h] of [[-21, -9, 14, 17], [11, -13, 11, 14]] as const) {
        k.post(r, r, burnt ? h * 0.55 : h, tin, [x, (burnt ? h * 0.55 : h) / 2, z], 20);
        if (!burnt) { k.post(r + 0.3, r + 0.3, 2.2, '#b9402f', [x, h * 0.72, z], 20); k.post(r * 0.2, r, 2.6, '#c9c6bc', [x, h + 1.2, z], 20); k.box(1.4, h, 1.4, dark, [x + r + 0.4, h / 2, z]); }
    }
    for (const [x, h] of [[-8, 42], [2, 34]] as const) {
        k.post(3.4, 3.8, burnt ? h * 0.5 : h, burnt ? '#26211f' : '#c4c9cc', [x, (burnt ? h * 0.5 : h) / 2, 13], 12);
        if (!burnt) for (let y = 8; y < h; y += 8) k.post(4.9, 4.9, 0.8, dark, [x, y, 13], 12);
    }
    for (let i = 0; i < 4; i++) k.box(56, 1.3, 1.3, pipe, [-2, 4 + i * 1.8, 2 + i * 1.7], [0, 0, burnt ? 0.09 * (i - 1.5) : 0]);
    for (const x of [-26, -10, 6, 22]) k.box(1.4, 9, 8, dark, [x, 4.5, 4.4]);
    k.box(13, 9, 10, burnt ? '#25201e' : '#7d8f98', [22, 4.5, 15]);
    if (!burnt) { k.box(14, 1.4, 11, '#4c565c', [22, 9.6, 15]); k.box(5, 3, 0.4, '#ffe9a8', [22, 5, 20.2]); }
    return k.done();
};
const FLARE_X = 31, FLARE_H = 62;
const Refinery = ({ x, y, lift, ...p }: LmProps & { x: number, y: number, lift: (x: number, z: number) => number }) => {
    const [whole, burnt, stack] = useMemo(() => {
        const k = new Kit();
        k.post(1.1, 1.7, FLARE_H, '#8d9297', [FLARE_X, FLARE_H / 2, -14], 8); k.post(2, 1.4, 3, '#5b5f63', [FLARE_X, FLARE_H, -14], 8);
        for (let i = 1; i < 4; i++) k.post(2.2, 2.2, 0.8, '#b9402f', [FLARE_X, i * 15, -14], 8);
        return [refineryKit(false), refineryKit(true), k.done()];
    }, []);
    const [, redraw] = React.useReducer((n: number) => n + 1, 0);
    const lit = useRef(false);
    useFrame(() => { const t = since(p), on = t >= 0 && t < BLAZE_TICKS; if (on !== lit.current) { lit.current = on; redraw(); } });
    return (
        <>
            <group position={[x, lift(x, y), y]}>
                <Fate {...p} stand={<><Part geo={whole} /><Part geo={stack} /></>} ruin={<Part geo={burnt} />} />
                {since(p) < 0 && <Flame position={[FLARE_X, FLARE_H + 1, -14]} size={8} />}
            </group>
            {lit.current && p.lmRef.current!.pools.map((q, i) => <Flame key={i} position={[q.x, lift(q.x, q.y), q.y]} size={i ? 15 + (i * 5) % 8 : 30} />)}
        </>
    );
};

// ── The ammunition ship ─────────────────────────────────────────────────────

const shipKit = (part: 'whole' | 'bow' | 'stern') => {
    const k = new Kit(), dead = part !== 'whole';
    const hull = dead ? '#2b2624' : '#48565f', keel = dead ? '#1f1a19' : '#8c3a2c', deck = dead ? '#241f1d' : '#9b7b55', white = dead ? '#3a3533' : '#dfe2df';
    const z0 = part === 'bow' ? 2 : -40, z1 = part === 'stern' ? -4 : 34, mid = (z0 + z1) / 2, len = z1 - z0;
    k.box(23, 7, len, hull, [0, 9.5, mid]); k.box(21, 6, len, keel, [0, 4, mid]); k.box(21.6, 0.8, len, deck, [0, 13.2, mid]);
    for (const s of [-1, 1]) k.box(0.9, 2.4, len, white, [s * 11.2, 14.4, mid]);
    if (part !== 'stern') {
        const prow = (y0: number, h: number, w: number, c: string, reach: number) => {
            const g = new THREE.CylinderGeometry(1, 1, h, 3).rotateY(Math.PI); g.scale(w / 1.732, 1, reach / 1.5); k.add(g, c, [0, y0, 34 + reach / 3]);
        };
        prow(9.5, 7, 23, hull, 24); prow(4, 6, 21, keel, 19); prow(13.2, 0.8, 21.6, deck, 23);
        k.post(0.9, 1.2, 24, white, [0, 25, 20], 8); k.box(1, 1, 24, dead ? '#2a2523' : '#d8a43a', [0, 30, 10], [0.35, 0, 0]);
        for (let i = 0; i < (dead ? 3 : 9); i++) k.box(6, 5, 7, dead ? '#332d2a' : i % 2 ? '#6b7a45' : '#5c6a3b', [(i % 3 - 1) * 6.6, 16 + (i > 5 ? 5 : 0), 6 + Math.floor(i / 3) % 2 * 8], dead ? [0.3 * i, i, 0.2] : [0, 0, 0]);
        if (!dead) for (let i = 0; i < 6; i++) k.box(6.1, 1.2, 1.6, '#d9a520', [(i % 3 - 1) * 6.6, 16.6, 5.6 + Math.floor(i / 3) * 8]);
    }
    if (part !== 'bow') {
        k.box(17, 9, 15, white, [0, 18, -28], dead ? [0.1, 0, 0.14] : [0, 0, 0]);
        if (!dead) { k.box(15, 6, 10, white, [0, 25, -29]); k.box(15.4, 2.2, 10.4, '#27404f', [0, 25.6, -29]); k.box(19, 0.9, 12, '#8c3a2c', [0, 28.4, -29]); }
        k.post(2.8, 3.2, dead ? 6 : 13, dead ? '#231e1c' : '#c4482f', [0, dead ? 24 : 34, -33], 12);
        if (!dead) k.post(3.3, 3.3, 2, '#22262a', [0, 40, -33], 12);
    }
    return k.done();
};
const Ship = ({ x, y, lift, ...p }: LmProps & { x: number, y: number, lift: (x: number, z: number) => number }) => {
    const [whole, bow, stern] = useMemo(() => [shipKit('whole'), shipKit('bow'), shipKit('stern')], []);
    return (
        <group position={[x, lift(x, y) - 2, y]} rotation={[0, 0.32, 0]}>
            <Fate {...p} stand={<group rotation={[0.03, 0, 0.13]}><Part geo={whole} /></group>}
                ruin={<><group position={[7, -3, 12]} rotation={[-0.22, 0.34, 0.5]}><Part geo={bow} /></group><group position={[-6, -3, -9]} rotation={[0.24, -0.3, -0.42]}><Part geo={stern} /></group></>} />
        </group>
    );
};

// ── The depot: fuel tanks on Earth, a rocket on the Moon ────────────────────

const depotKit = (burnt: boolean) => {
    const k = new Kit(), tin = burnt ? '#2c2725' : '#d5d9db', leg = burnt ? '#1b1817' : '#5e6468';
    k.box(62, 1.4, 48, burnt ? '#1c1918' : '#8f8b80', [0, 0.3, 0]);
    for (const [x, i] of [[-18, 0], [0, 1], [18, 2]] as const) {
        if (burnt) { k.add(new THREE.CylinderGeometry(7, 7, 28, 14, 1, true, 0, 3.6), tin, [x, 3, (i - 1) * 5], [Math.PI / 2, i * 0.6, 0.4 * (i - 1)]); continue; }
        k.barrel(7, 7, 27, tin, [x, 9.5, -4]); k.ball(6.8, tin, [x, 9.5, 9.6]); k.ball(6.8, tin, [x, 9.5, -17.6]);
        k.barrel(7.15, 7.15, 3.4, '#c43a2b', [x, 9.5, -4]);
        for (const z of [-13, 5]) k.box(11, 5, 2.4, leg, [x, 3, z]);
        k.post(1, 1, 3, leg, [x, 17.4, -4], 8);
    }
    k.box(54, 1.1, 1.1, burnt ? '#231f1d' : '#c9962e', [0, burnt ? 2 : 17.8, -4], [0, 0, burnt ? 0.05 : 0]);
    if (!burnt) { k.box(12, 9, 9, '#b06a3b', [-20, 5, 18]); k.box(14, 1.4, 11, '#5b3a26', [-20, 10, 18]); k.box(4, 5, 0.4, '#3a2a1e', [-20, 3, 22.6]); }
    for (let i = 0; i < 9; i++) k.post(1.9, 1.9, 5, burnt ? '#2b2422' : i % 3 ? '#a23b2c' : '#3c6e8f', [4 + (i % 5) * 4.6, burnt ? 1.6 : 3, 16 + Math.floor(i / 5) * 4.6], 10);
    return k.done();
};
// The pad with its tower and tanks, and the rocket itself, which may leave
const rocketKit = () => {
    const k = new Kit();
    k.post(6.6, 6.6, 40, '#eceef0', [0, 27, 0], 18); k.post(6.7, 6.7, 3, '#23262b', [0, 21, 0], 18); k.post(6.7, 6.7, 3, '#c04a34', [0, 39, 0], 18);
    k.post(4, 6.6, 7, '#eceef0', [0, 50.5, 0], 18); k.post(0.5, 4, 9, '#c04a34', [0, 58.5, 0], 18); k.post(5.4, 3.4, 4, '#3a3d44', [0, 5, 0], 14);
    for (let i = 0; i < 4; i++) k.box(0.9, 11, 7, '#c04a34', [Math.cos(i * 1.571) * 7.6, 11, Math.sin(i * 1.571) * 7.6], [0, -i * 1.571 + 1.571, 0]);
    return k.done();
};
const padKit = (burnt: boolean) => {
    const k = new Kit(), pad = burnt ? '#26262a' : '#8d9097', steel = burnt ? '#2b2b2f' : '#c04a34';
    k.post(27, 31, 3, pad, [0, 1, 0], 8); k.post(13, 13, 1.2, '#2a2b30', [0, 2.6, 0], 20);
    if (!burnt) {
        for (const y of [18, 33, 46]) k.box(9, 1.2, 1.2, '#7b808a', [-11, y, 0]);
    }
    const tall = burnt ? 26 : 62;
    for (const [x, z] of [[-14, -4], [-14, 4], [-22, -4], [-22, 4]]) k.box(1.2, tall, 1.2, steel, [x, tall / 2 + 2, z], burnt ? [0.08 * z, 0, 0.12] : [0, 0, 0]);
    for (let y = 8; y < tall; y += 9) { k.box(9, 0.9, 9, steel, [-18, y, 0]); k.box(0.7, 11, 0.7, steel, [-18, y + 4, 4.2], [0, 0, 0.8]); }
    for (const [x, z] of [[17, -17], [22, 7]]) {
        if (burnt) { k.add(new THREE.SphereGeometry(9, 12, 6, 0, 4), '#313136', [x, 4, z], [0.6, x, 0]); continue; }
        k.ball(9, '#e2e6ea', [x, 12, z]); k.post(9.1, 9.1, 1, '#5e95b8', [x, 12, z], 18);
        for (let i = 0; i < 4; i++) k.post(0.7, 0.7, 9, '#6d727b', [x + Math.cos(i * 1.571 + 0.785) * 6.5, 5, z + Math.sin(i * 1.571 + 0.785) * 6.5], 6);
        k.box(x, 1, 1, '#c9962e', [x / 2, 4, z * 0.5], [0, 0.5 * Math.sign(z), 0]);
    }
    return k.done();
};
/** It stands there until it leaves, slowly at first */
const Rocket = (p: LmProps) => {
    const geo = useMemo(() => rocketKit(), []), ref = useRef<THREE.Group>(null!), lit = useRef(false);
    const [, redraw] = React.useReducer((n: number) => n + 1, 0);
    useFrame(() => {
        const off = p.lmRef.current?.away, t = off ? p.tickRef.current - off : 0;
        ref.current.position.y = t < 40 ? 0 : 0.0042 * (t - 40) ** 2;
        ref.current.position.x = t < 20 ? 0 : t < 90 ? Math.sin(t * 1.9) * 0.35 : 0; // it shakes itself loose
        ref.current.visible = ref.current.position.y < 1500;
        if (!!off !== lit.current) { lit.current = !!off; redraw(); }
    });
    return (
        <group ref={ref} name="rocket">
            <Part geo={geo} />
            {lit.current && [[0, 2, 0, 30], [0, -14, 0, 24], [0, -27, 0, 17], [5, -3, 4, 15], [-5, -3, -4, 15]].map(([fx, fy, fz, s], i) => <Flame key={i} position={[fx, fy, fz]} size={s} />)}
        </group>
    );
};
const Depot = ({ x, y, moon, lift, ...p }: LmProps & { x: number, y: number, moon: boolean, lift: (x: number, z: number) => number }) => {
    const [whole, burnt] = useMemo(() => moon ? [padKit(false), padKit(true)] : [depotKit(false), depotKit(true)], [moon]);
    const [, redraw] = React.useReducer((n: number) => n + 1, 0);
    const lit = useRef(false);
    useFrame(() => { const t = since(p), on = t >= 0 && t < 900; if (on !== lit.current) { lit.current = on; redraw(); } });
    return (
        <group position={[x, lift(x, y), y]}>
            <Fate {...p} stand={<><Part geo={whole} />{moon && <Rocket {...p} />}</>} ruin={<Part geo={burnt} />} />
            {lit.current && [[0, 0, 24], [17, -8, 13], [-15, 9, 15]].map(([fx, fz, s], i) => <Flame key={i} position={[fx, 2, fz]} size={s} />)}
        </group>
    );
};

// ── What is left of it, and whose guns are on it ────────────────────────────

const TAG_W = 256, TAG_H = 84;
const Tag = ({ map, viewer, high, x, y, tint, ...p }: LmProps & { map: MapType, viewer: Team | null, high: number, x: number, y: number, tint: (t: Team) => string }) => {
    const [cv, tex, mat] = useMemo(() => {
        const c = document.createElement('canvas'); c.width = TAG_W; c.height = TAG_H;
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        return [c, t, new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })] as const;
    }, []);
    useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
    const ref = useRef<THREE.Sprite>(null!), key = useRef('');
    useFrame(({ clock }) => {
        const l = p.lmRef.current;
        // The other side's aim is its own business
        const by = l ? [Team.WEST, Team.EAST].filter(t => l.marked[t] && (viewer === null || viewer === t)) : [];
        const show = !!l && !l.fell && !l.away && (by.length > 0 || l.hp < LANDMARK_HP);
        ref.current.visible = show;
        if (!l || !show) return;
        const pulse = by.length ? 1 + 0.05 * Math.sin(clock.elapsedTime * 6) : 1;
        ref.current.scale.set(76 * pulse, 76 * TAG_H / TAG_W * pulse, 1);
        const k = `${by.join()}${Math.ceil(l.hp / LANDMARK_HP * 40)}`;
        if (k === key.current) return;
        key.current = k;
        const g = cv.getContext('2d')!;
        g.clearRect(0, 0, TAG_W, TAG_H);
        const edge = by.length ? tint(by[0]) : '#d6d3d1';
        g.fillStyle = 'rgba(12,10,9,0.82)'; g.strokeStyle = edge; g.lineWidth = 4;
        g.beginPath(); g.roundRect(3, 3, TAG_W - 6, TAG_H - 6, 14); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${by.length ? '⌖ ' : ''}${landmarkText(l.kind, map).name}`, TAG_W / 2, 28, TAG_W - 24);
        g.fillStyle = '#292524'; g.fillRect(18, 52, TAG_W - 36, 14);
        const left = clamp01(l.hp / LANDMARK_HP);
        g.fillStyle = left > 0.5 ? '#fbbf24' : left > 0.25 ? '#fb923c' : '#ef4444'; g.fillRect(18, 52, (TAG_W - 36) * left, 14);
        tex.needsUpdate = true;
    });
    return <sprite ref={ref} material={mat} position={[x, high, y]} renderOrder={20} visible={false} />;
};

const HIGH: Partial<Record<Landmark['kind'], [high: number, w: number, h: number, d: number]>> = {
    dam: [92, 130, 56, 30], tower: [158, 40, 135, 36], refinery: [82, 78, 46, 56], ship: [66, 46, 44, 86], sluice: [80, 92, 60, 34], depot: [80, 66, 60, 56],
};

const Hit = ({ at, size, onPick }: { at: [number, number, number], size: [number, number, number], onPick: () => void }) => {
    const aim = (on: boolean) => { document.body.style.cursor = on ? 'crosshair' : ''; };
    useEffect(() => () => aim(false), []); // it can go from under the pointer
    return (
        <mesh name="landmark-hit" position={at} onClick={e => { e.stopPropagation(); onPick(); }} onPointerOver={() => aim(true)} onPointerOut={() => aim(false)}>
            <boxGeometry args={size} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
    );
};

export const Landmarks = ({ mapType, terrain, lift, viewer, tint, onPick, ...p }: LmProps & {
    mapType: MapType; terrain: TerrainObject[]; lift: (x: number, z: number) => number; viewer: Team | null; tint: (t: Team) => string; onPick: (x: number, y: number) => void;
}) => {
    const l = p.lmRef.current;
    if (!l) return null;
    const ch = channelsOf(terrain)[0], { x, y, kind } = l;
    const [high, w, h, d] = HIGH[kind]!;
    const ground = kind === 'dam' || kind === 'sluice' ? 0 : lift(x, y);
    return (
        <group name="landmark">
            {kind === 'dam' && ch && <Dam {...p} mapType={mapType} channel={ch} x={x} y={y} />}
            {kind === 'sluice' && ch && <Sluice {...p} x={x} y={y} width={ch.width} />}
            {kind === 'tower' && <Tower {...p} x={x} y={y} />}
            {kind === 'refinery' && <Refinery {...p} x={x} y={y} lift={lift} />}
            {kind === 'ship' && <Ship {...p} x={x} y={y} lift={lift} />}
            {kind === 'depot' && <Depot {...p} x={x} y={y} lift={lift} moon={mapType === MapType.MOON} />}
            <Tag {...p} map={mapType} viewer={viewer} high={ground + high} x={x} y={y} tint={tint} />
            {/* What the pointer hits: a plain box, or one would have to aim between the pipes */}
            {!l.fell && <Hit at={[x, ground + h / 2, y]} size={[w, h, d]} onPick={() => onPick(x, y)} />}
        </group>
    );
};
