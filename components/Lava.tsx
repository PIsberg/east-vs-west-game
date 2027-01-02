// @lat: [[lat.md/scenery#Scenery#The volcano]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CANVAS_HEIGHT, HORIZON_Y } from '../constants';
import { lcg } from './groundTexture';
import type { Channel } from './River';

// ── Lava ────────────────────────────────────────────────────────────────────
// The river of the Volcano map, the mountain it comes from, and the smoke over
// it. All of it is unlit: lava is its own light, so its colours go past 1 and
// bloom does the rest. No point lights, because one that comes or goes would
// recompile every shader in the scene; the glow on the banks is painted.

/** How angry the mountain is, 0..1. The eruption (Forces.tsx) raises it, everything here reads it. */
export const FURY = { level: 0 };

/** What a landmark has done to the river, 0..1 each (components/Landmarks.tsx sets it): how dry the
 *  water's bed is, how cold the lava, and how far its crust has cracked before it comes back */
export const TIDE = { dry: 0, cool: 0, crack: 0, gate: 0, fore: 0, back: 0 }; // it is cold from `gate` down to `fore`, and hot again down to `back`

const NOISE = `
    float lh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float ln(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), f.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), f.x), f.y); }
    float lf(vec2 p) { return 0.6 * ln(p) + 0.28 * ln(p * 2.3 + 7.0) + 0.12 * ln(p * 5.1 + 3.0); }`;

// Plates of black crust drifting on something much brighter: the cracks between
// them are the ridges of a noise that is bent by a second one.
const lavaMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFury: { value: 0 }, uWide: { value: 46 }, uOn: { value: 0 }, uCrack: { value: 0 }, uStill: { value: 0 }, uCold: { value: new THREE.Vector3() } },
    vertexShader: 'attribute float aFade; varying vec2 vUv; varying float vFade, vDown; void main() { vUv = uv; vFade = aFade; vDown = (modelMatrix * vec4(position, 1.0)).z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime, uFury, uWide, uOn, uCrack, uStill; uniform vec3 uCold; varying vec2 vUv; varying float vFade, vDown;
        ${NOISE}
        void main() {
            float uCool = uOn * smoothstep(uCold.x - 1.0, uCold.x + 2.0, vDown) * smoothstep(uCold.y + 20.0, uCold.y - 20.0, vDown) * smoothstep(uCold.z - 20.0, uCold.z + 20.0, vDown); // here
            vec2 p = vec2(vUv.x * uWide * 0.05, vUv.y * 6.5 - mix(uTime, uStill, uCool) * (0.07 + 0.09 * uFury));
            float bend = lf(p * 0.8 + vec2(uTime * 0.015, 0.0));
            float ridge = 1.0 - abs(2.0 * lf(p * 1.5 + bend * 1.9) - 1.0);
            float edge = min(vUv.x, 1.0 - vUv.x);
            float mid = smoothstep(0.02, 0.42, edge);
            float heat = pow(ridge, 7.0 - 3.5 * uFury) * (0.55 + 0.6 * mid) + 0.24 * bend * mid + 0.1 * sin(uTime * 0.7 + p.y) * mid;
            heat += 0.3 * uFury * mid;
            heat *= 1.0 - 0.97 * uCool; // a landmark let it run off: crust, and nothing under it
            vec3 c = mix(vec3(0.055, 0.02, 0.016), vec3(0.85, 0.07, 0.01), smoothstep(0.08, 0.38, heat));
            c = mix(c, vec3(1.9, 0.52, 0.05), smoothstep(0.32, 0.66, heat));
            c = mix(c, vec3(2.9, 1.9, 0.5), smoothstep(0.66, 1.0, heat));
            c = mix(c, vec3(0.022, 0.017, 0.016) * (0.5 + bend), uCool);
            c += vec3(2.4, 0.62, 0.08) * uCool * uCrack * smoothstep(1.0 - 0.32 * uCrack, 1.0, ridge);
            gl_FragColor = vec4(c, smoothstep(0.0, 0.06, edge + (bend - 0.5) * 0.05) * vFade);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});

/** The river itself, on the ribbon that water would have been drawn on */
export const LavaFlow = ({ geo, width, name, tidal = false }: { geo: THREE.BufferGeometry, width: number, name?: string, tidal?: boolean }) => {
    const mat = useMemo(lavaMaterial, []);
    useEffect(() => () => mat.dispose(), [mat]);
    useFrame((_, dt) => {
        const u = mat.uniforms, on = tidal && TIDE.cool > 0;
        u.uTime.value += Math.min(dt, 0.1); if (!on) u.uStill.value = u.uTime.value; // crust does not flow
        u.uFury.value = FURY.level; u.uWide.value = width; u.uOn.value = on ? 1 : 0; u.uCrack.value = TIDE.crack; u.uCold.value.set(TIDE.gate, TIDE.fore, TIDE.back);
    });
    return <mesh name={name} geometry={geo} material={mat} renderOrder={-1} />;
};

// What it throws on its banks: painted light, stronger when the mountain is angry
export const LavaGlow = ({ geo }: { geo: THREE.BufferGeometry }) => {
    const mat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), []);
    useEffect(() => () => mat.dispose(), [mat]);
    useFrame(({ clock }) => { mat.opacity = (0.34 + 0.05 * Math.sin(clock.elapsedTime * 1.7) + 0.4 * FURY.level) * (1 - TIDE.cool * (1 - 0.5 * TIDE.crack)); });
    return <mesh geometry={geo} material={mat} renderOrder={-1} />;
};

// Sparks that rise from the river, one draw call, moved in the vertex shader
export const Embers = ({ channel, n }: { channel: Channel, n: number }) => {
    const [geo, mat] = useMemo(() => {
        const rnd = lcg(6021), g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), seed = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            const z = HORIZON_Y - 60 + rnd() * (CANVAS_HEIGHT - HORIZON_Y + 90);
            pos.set([channel.xAt(z) + (rnd() - 0.5) * channel.width * 0.9, 1, z], i * 3);
            seed.set([rnd(), rnd()], i * 2);
        }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
        return [g, new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            uniforms: { uTime: { value: 0 }, uFury: { value: 0 }, uPx: { value: 1 } },
            vertexShader: `
                uniform float uTime, uFury, uPx; attribute vec2 aSeed; varying float vLife;
                void main() {
                    float life = fract(uTime * (0.16 + 0.2 * aSeed.x) + aSeed.y);
                    vec3 p = position;
                    p.y += life * (22.0 + 42.0 * aSeed.x) * (1.0 + 1.6 * uFury);
                    p.x += sin(uTime * 1.3 + aSeed.y * 40.0) * 5.0 * life + life * 9.0;
                    vLife = life;
                    vec4 v = modelViewMatrix * vec4(p, 1.0);
                    gl_PointSize = (1.6 + 1.9 * aSeed.x) * uPx * (420.0 / -v.z) * (1.0 - 0.6 * life);
                    gl_Position = projectionMatrix * v;
                }`,
            fragmentShader: 'varying float vLife; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(2.6, 1.05, 0.24) * smoothstep(0.5, 0.1, d) * (1.0 - vLife), 1.0); }',
        })];
    }, [channel, n]);
    useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
    const dots = useRef<THREE.Points>(null!);
    useFrame(({ clock, gl }) => { dots.current.visible = TIDE.cool < 0.5; mat.uniforms.uTime.value = clock.elapsedTime; mat.uniforms.uFury.value = FURY.level; mat.uniforms.uPx.value = gl.getPixelRatio(); });
    return <points ref={dots} geometry={geo} material={mat} frustumCulled={false} />;
};

// ── The mountain ────────────────────────────────────────────────────────────
// Its shape is part of the country (countryHeight in Landscape.tsx). These are
// the numbers both sides need, and what burns on it.

export const VOLCANO = { r: 470, h: 370, crater: 74, z: -488 };
export const volcanoX = (channels: Channel[]) => Math.max(250, Math.min(550, channels[0]?.xAt(-20) ?? 400));

/** The mountain's shape: a hollow cone with gullies down its sides, broken open to the south, where the lava runs out */
export const volcanoHeight = (x: number, z: number, cx: number): number => {
    const dx = x - cx, dz = z - VOLCANO.z, d = Math.hypot(dx, dz);
    if (d >= VOLCANO.r) return 0;
    const step = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const a = Math.atan2(dx, dz), t = (d - VOLCANO.crater) / (VOLCANO.r - VOLCANO.crater);
    const breach = 0.27 * Math.exp(-((a / 0.34) ** 2)), ragged = 0.035 * Math.sin(a * 7 + 1) + 0.025 * Math.sin(a * 13);
    if (t <= 0) { const rim = 1 + ragged - breach, floor = 0.69; return VOLCANO.h * (floor + Math.max(0, rim - floor) * step(0.7, 1, d / VOLCANO.crater)); }
    const gully = 1 + 0.13 * Math.sin(a * 11 + 1.7 * Math.sin(d / 70)) * Math.sin(Math.min(1, t) * Math.PI);
    return VOLCANO.h * (Math.pow(1 - t, 1.8) * gully + (ragged - breach) * (1 - step(0, 0.34, t)));
};

/** A stream down the flank: from the rim at bearing `from` to where it ends, laid on the ground */
const stream = (cx: number, from: number, to: { x: number, z: number }, w0: number, w1: number, dies: boolean, heightAt: (x: number, z: number) => number) => {
    const N = 34, pos: number[] = [], uv: number[] = [], fade: number[] = [], idx: number[] = [];
    const a = { x: cx + Math.sin(from) * VOLCANO.crater * 0.72, z: VOLCANO.z + Math.cos(from) * VOLCANO.crater * 0.72 };
    const at = (t: number) => ({
        x: a.x + (to.x - a.x) * t + Math.sin(t * 9 + from * 5) * 17 * Math.sin(t * Math.PI),
        z: a.z + (to.z - a.z) * t,
    });
    let run = 0;
    for (let i = 0; i <= N; i++) {
        const t = i / N, p = at(t), q = at(Math.min(1, t + 0.01)), o = at(Math.max(0, t - 0.01));
        const len = Math.hypot(q.x - o.x, q.z - o.z) || 1, nx = (q.z - o.z) / len, nz = -(q.x - o.x) / len, w = (w0 + (w1 - w0) * t) / 2;
        if (i) { const b = at((i - 1) / N); run += Math.hypot(p.x - b.x, p.z - b.z); }
        for (const s of [-1, 1]) {
            const x = p.x + nx * w * s, z = p.z + nz * w * s;
            pos.push(x, Math.max(0.3, heightAt(x, z) + 3.5 * (1 - t) + 1.2), z);
            uv.push(s < 0 ? 0 : 1, run * 0.008);
            fade.push(dies ? Math.min(1, (1 - t) * 4) : 1);
        }
        if (i < N) { const v = i * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
    g.setIndex(idx);
    return g;
};

let SOFT: THREE.CanvasTexture | null | undefined;
const softDot = () => {
    if (SOFT !== undefined) return SOFT;
    SOFT = null;
    const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (cv) { cv.width = cv.height = 64; }
    const ctx = cv?.getContext('2d');
    if (cv && ctx) {
        const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
        SOFT = new THREE.CanvasTexture(cv);
    }
    return SOFT;
};

// The smoke: camera-facing puffs on one endless climb, lit from below
const Plume = ({ at, n }: { at: [number, number, number], n: number }) => {
    const [geo, mat] = useMemo(() => {
        const rnd = lcg(777123), g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const s = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) s.set([rnd(), i / n, rnd(), rnd()], i * 4);
        g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
        g.instanceCount = n;
        return [g, new THREE.ShaderMaterial({
            transparent: true, depthWrite: false,
            uniforms: { uTime: { value: 0 }, uFury: { value: 0 }, uFrom: { value: new THREE.Vector3(...at) } },
            vertexShader: `
                uniform float uTime, uFury; uniform vec3 uFrom; attribute vec4 aSeed; varying vec2 vP; varying float vLife, vSpin;
                void main() {
                    float life = fract(uTime * 0.03 + aSeed.y);
                    vec3 c = uFrom + vec3((aSeed.x - 0.5) * 46.0 * (1.0 + 3.0 * life) + life * life * 330.0, life * (430.0 + 140.0 * aSeed.z), (aSeed.z - 0.5) * 46.0 * (1.0 + 3.0 * life));
                    vec4 v = viewMatrix * vec4(c, 1.0);
                    v.xy += position.xy * mix(74.0, 330.0, life) * (0.75 + 0.5 * aSeed.w) * (1.0 + 0.45 * uFury);
                    vP = position.xy * 2.0; vLife = life; vSpin = aSeed.x * 6.28 + uTime * 0.05 * (aSeed.w - 0.5);
                    gl_Position = projectionMatrix * v;
                }`,
            fragmentShader: `
                uniform float uFury; varying vec2 vP; varying float vLife, vSpin;
                ${NOISE}
                void main() {
                    float d = length(vP);
                    vec2 q = mat2(cos(vSpin), sin(vSpin), -sin(vSpin), cos(vSpin)) * vP;
                    float puff = smoothstep(1.0, 0.25, d + (lf(q * 2.6 + vSpin) - 0.5) * 0.9);
                    float hot = (1.0 - smoothstep(0.0, 0.16 + 0.22 * uFury, vLife)) * (0.7 + 0.5 * uFury);
                    vec3 c = mix(vec3(0.115, 0.1, 0.105) * (0.8 + 0.7 * smoothstep(-0.9, 0.9, vP.y)), vec3(1.5, 0.42, 0.09), hot * smoothstep(0.6, -0.8, vP.y));
                    gl_FragColor = vec4(c, puff * (0.5 + 0.25 * uFury) * smoothstep(0.0, 0.05, vLife) * (1.0 - smoothstep(0.5, 1.0, vLife)));
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        })];
    }, [n, at[0], at[1], at[2]]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
    // The climb speeds up with the mountain's temper; uTime carries it, so it never jumps
    useFrame((_, dt) => { mat.uniforms.uTime.value += Math.min(dt, 0.1) * (1 + 2.2 * FURY.level); mat.uniforms.uFury.value = FURY.level; });
    return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />;
};

export const Volcano = ({ channels, heightAt, fx }: { channels: Channel[], heightAt: (x: number, z: number) => number, fx: 'high' | 'low' }) => {
    const x = volcanoX(channels), glow = useRef<THREE.SpriteMaterial>(null!);
    const parts = useMemo(() => {
        const lake = new THREE.CircleGeometry(VOLCANO.crater * 0.8, 30).rotateX(-Math.PI / 2), n = lake.getAttribute('position').count;
        lake.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
        const head = { x: channels[0]?.xAt(-42) ?? x, z: -42 };
        return {
            lake,
            streams: [
                stream(x, 0.05, head, 26, channels[0]?.width ?? 46, false, heightAt),
                stream(x, -0.85, { x: x - 330, z: -96 }, 20, 34, true, heightAt),
                stream(x, 0.95, { x: x + 300, z: -120 }, 18, 30, true, heightAt),
            ],
        };
    }, [channels, heightAt, x]);
    useEffect(() => () => { parts.lake.dispose(); parts.streams.forEach(g => g.dispose()); }, [parts]);
    useFrame(({ clock }) => { if (glow.current) glow.current.opacity = 0.5 + 0.08 * Math.sin(clock.elapsedTime * 2.1) + 0.4 * FURY.level; });
    const rim = VOLCANO.h * 0.72;
    return (
        <group name="volcano">
            <group position={[x, rim - 16, VOLCANO.z]}><LavaFlow geo={parts.lake} width={VOLCANO.crater * 1.6} /></group>
            {parts.streams.map((g, i) => <LavaFlow key={i} geo={g} width={26} />)}
            <sprite position={[x, rim + 34, VOLCANO.z]} scale={[430, 300, 1]}>
                <spriteMaterial ref={glow} map={softDot()} color={new THREE.Color('#ff6a1c').multiplyScalar(1.5)} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
            </sprite>
            <Plume at={[x, rim - 10, VOLCANO.z]} n={fx === 'low' ? 18 : 40} />
        </group>
    );
};
