// @lat: [[lat.md/scenery#Scenery#Smoke banks]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SmokeZone } from '../types';
import type { Wind } from '../wildfire';

// ── Smoke nobody sees through ───────────────────────────────────────────────
//
// The rules know a circle: no gun on the ground picks a target into it or out of it. So that is
// how wide the bank lies, thick all the way to its edge and thin beyond. What a smoke shell
// leaves is pale and keeps low; burning oil is black, lit red from under, and rises as a pillar
// that leans down the wind. Every puff is worked out in the shader, all clouds are one draw call.

/** A thin pillar over something that is on fire. For the eye: the rules know nothing of it, so it has no bank on the ground */
export interface Fume { x: number; z: number; y: number; r: number; k: number; end: () => void }
const FUMES = new Set<Fume>();
export const fume = (): Fume => { const f: Fume = { x: 0, z: 0, y: 0, r: 10, k: 0, end: () => { FUMES.delete(f); } }; FUMES.add(f); return f; };

const ZONES = 18, BANK = 24, PILLAR = 12, PUFFS = BANK + PILLAR;
const CARD = new THREE.PlaneGeometry(1, 1);
const material = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() } },
    vertexShader: `
        attribute vec4 aZone; attribute vec3 aHow; attribute float aPuff; // x, z, radius, how much of it; ground, oil, a number of its own; which puff
        uniform float uTime; uniform vec3 uWind; varying vec2 vAt; varying float vSeed, vA, vOil, vHigh, vLow;
        void main() {
            float oil = min(aHow.y, 2.0), r = aZone.z, own = fract(sin(aPuff * 91.7 + aHow.z) * 4375.5), turn = aPuff * 2.39996 + aHow.z; vec3 at; float size; vA = aZone.w; vOil = min(oil, 1.0);
            if (aPuff < ${BANK}.0) { // the bank: it lies there and rolls
                float d = r * sqrt((aPuff + 0.5) / ${BANK}.0) * 0.97, sway = turn + uTime * (0.05 + 0.04 * own);
                size = r * (0.62 + 0.3 * own) * (0.55 + 0.45 * aZone.w); vA *= step(oil, 1.5); at = vec3(cos(sway) * d, size * (0.24 + 0.16 * sin(uTime * 0.5 + own * 40.0)) + own * 5.0, sin(sway) * d); vHigh = 0.0;
            } else { // the pillar, for what burns
                float age = fract(uTime * 0.085 + (aPuff - ${BANK}.0) / ${PILLAR}.0);
                size = r * mix(0.5, 1.5, age); at = vec3(cos(turn) * r * 0.25, 8.0 + 120.0 * age, sin(turn) * r * 0.2) + vec3(uWind.x, 0.0, uWind.y) * age * age * (30.0 + 70.0 * uWind.z);
                vA *= min(oil, 1.0) * smoothstep(0.0, 0.1, age) * pow(1.0 - age, 0.6); vHigh = age;
            }
            vAt = uv - 0.5; vSeed = own * 60.0 + aPuff; vec4 mv = viewMatrix * vec4(at + vec3(aZone.x, aHow.x, aZone.y), 1.0); mv.xy += position.xy * size;
            vLow = at.y + position.y * size;
            gl_Position = projectionMatrix * (vA > 0.004 ? mv : vec4(0.0, 0.0, 9.0, 1.0));
        }`,
    fragmentShader: `
        uniform float uTime; varying vec2 vAt; varying float vSeed, vA, vOil, vHigh, vLow;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
            vec2 q = vAt * 2.0; float r = length(q);
            vec2 p = q * 1.7 + vSeed + vec2(0.0, -uTime * 0.16); float c = 0.58 * n(p) + 0.28 * n(p * 2.3 + 5.0) + 0.14 * n(p * 5.1);
            float a = smoothstep(1.0, 0.45, r + (0.5 - c) * 0.9) * smoothstep(1.0, 0.78, r) * vA * smoothstep(-3.0, 9.0, vLow); if (a < 0.01) discard;
            // Round, with the light from above and lumps that throw their own shade
            float up = 0.5 + 0.5 * dot(normalize(vec3(q, sqrt(max(0.0, 1.0 - r * r)) + 0.3)), vec3(-0.2, 0.85, 0.48)), lit = clamp(up * 0.75 + (c - 0.5) * 1.1 + 0.12, 0.0, 1.0);
            vec3 pale = mix(vec3(0.2, 0.205, 0.215), vec3(0.6, 0.595, 0.57), lit * lit), soot = mix(vec3(0.007, 0.006, 0.006), vec3(0.085, 0.07, 0.06), lit * lit);
            soot += vec3(0.5, 0.15, 0.02) * (1.0 - vHigh) * smoothstep(26.0, 0.0, vLow) * (0.3 + 0.7 * n(vec2(uTime * 2.0, vSeed))) * (1.0 - lit);
            gl_FragColor = vec4(mix(pale, soot, vOil), min(0.96, a * mix(0.8, 0.93, vOil)));
            #include <colorspace_fragment>
        }`,
});

export const Smoke = ({ smokes, windRef, ground }: { smokes: SmokeZone[]; windRef?: React.MutableRefObject<Wind>; ground: (x: number, z: number) => number }) => {
    const made = useMemo(() => {
        const g = new THREE.InstancedBufferGeometry(); g.index = CARD.index; g.setAttribute('position', CARD.getAttribute('position')); g.setAttribute('uv', CARD.getAttribute('uv'));
        const zone = new THREE.InstancedBufferAttribute(new Float32Array(ZONES * PUFFS * 4), 4), how = new THREE.InstancedBufferAttribute(new Float32Array(ZONES * PUFFS * 3), 3);
        g.setAttribute('aZone', zone); g.setAttribute('aHow', how); g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(ZONES * PUFFS).map((_, i) => i % PUFFS), 1)); g.instanceCount = 0;
        return { g, zone, how, mat: material() };
    }, []);
    useEffect(() => () => { made.g.dispose(); made.mat.dispose(); }, [made]);
    const live = useRef(smokes); live.current = smokes;
    useFrame(({ clock }) => {
        const all = live.current.slice(-ZONES), w = windRef?.current; made.mat.uniforms.uTime.value = clock.elapsedTime; if (w) made.mat.uniforms.uWind.value.set(Math.cos(w.dir), Math.sin(w.dir), w.force);
        all.forEach((s, k) => {
            // In over a second and a half, thin over the last two and a half
            const fade = Math.min(1, (s.maxLife - s.life) / 90) * Math.min(1, s.life / 150), y = ground(s.x, s.y), own = (s.x * 0.37 + s.y * 0.61) % 6.28;
            for (let i = k * PUFFS; i < (k + 1) * PUFFS; i++) { made.zone.setXYZW(i, s.x, s.y, s.radius, fade); made.how.setXYZ(i, y, s.dark ? 1 : 0, own); }
        });
        let many = all.length;
        for (const f of FUMES) if (f.k > 0.01 && many < ZONES) { for (let i = many * PUFFS; i < (many + 1) * PUFFS; i++) { made.zone.setXYZW(i, f.x, f.z, f.r, f.k); made.how.setXYZ(i, f.y, 2, 1); } many++; }
        made.g.instanceCount = many * PUFFS; if (many) made.zone.needsUpdate = made.how.needsUpdate = true;
    });
    return <mesh name="smoke" geometry={made.g} material={made.mat} frustumCulled={false} renderOrder={3} raycast={() => {}} />;
};
