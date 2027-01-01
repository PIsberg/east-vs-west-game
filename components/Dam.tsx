import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Particle } from '../types';
import { CANVAS_HEIGHT, HORIZON_Y } from '../constants';
import { FLOOD, LANDMARK_HP, Landmark, floodAt } from '../landmarks';
import type { Rail } from '../goldTrain';
import { BACK, DAM_H, EMPTY, FULL, basinOf, type Basin } from '../utils/reservoir';
import { Blasts, GONE, HOME, LIES, hurl, isThere, lost } from './loose';
import { landMaterial, worldUV } from './Landscape';
import { TIDE, ribbon, type Channel } from './River';
import { LOOK, NOISE, spill } from './Water';
import { MOOD } from './Weather';
import { Works, type Bits, type Block } from './Works';

// ── The dam ─────────────────────────────────────────────────────────────────
//
// It holds a lake back, and every shell makes that harder. Its health is the stones that are still
// in their place: one that is knocked out leaves a hole, and the water finds it, the harder the
// deeper the hole lies. When it gives, the middle goes first, the lake runs out through the gap
// and sinks, and what was under it is mud.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
const noise = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const ROWS = 8, RH = (DAM_H + 1) / ROWS;
const GATES = [-17, 0, 17], GATE_Y = 6.5;
/** Where its face is at a height: it is thicker at the foot */
const faceAt = (y: number) => 5 + 9 * Math.pow(1 - clamp01((y + 1) / (DAM_H + 1)), 1.5);
const GREYS = ['#a9a89f', '#9c9b94', '#b3b1a6', '#a2a39f', '#98968d'];
/** How far from its middle it goes: a V, wider at the top, with teeth */
const gapAt = (y: number) => 21 + 15 * clamp01(y / DAM_H);

const wall = ({ ends, endAt }: Basin): Block[] => {
    const out: Block[] = []; let n = 0;
    // From the middle outwards: what may go, a tower, the wall behind it where there is room for one
    const ways = ([-1, 1] as const).map((s, i) => { const end = ends[i], tower = Math.min(44.3, end - 6.5); return { s, end, tower, mid: tower - 6.1, wing: (k: number) => Math.min(end, endAt(-15 - k * 11, s), endAt(-5 - k * 11, s)) - 4.5, outer: end - tower > 12 }; }), [west, east] = ways, shaky = ends[0] < ends[1] ? 1 : -1;
    const put = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); n++; };
    const course = (r: number, x0: number, x1: number, width: number, tag?: string) => {
        const y = -1 + (r + 0.5) * RH, face = faceAt(y), cut = [x0];
        for (let x = x0 + (r % 2 ? width / 2 : width); x < x1 - width * 0.3; x += width) cut.push(x); cut.push(x1);
        for (let i = 1; i < cut.length; i++) {
            const w = cut[i] - cut[i - 1], out0 = (noise(n) - 0.5) * 0.9;
            put({ size: [w - 0.35, RH - 0.35, face + 5 + out0], at: [(cut[i] + cut[i - 1]) / 2, y, (face + out0 - 5) / 2], color: GREYS[Math.floor(noise(n + 5) * 5)], skin: tag === 'mid' && r > 0, tag: r > 0 ? tag : undefined });
        }
    };
    for (let r = 0; r < ROWS; r++) {
        if (r === 1 || r === 2) for (const [a, b] of [[-west.mid, -21], [-13, -4], [4, 13], [21, east.mid]]) course(r, a, b, 8.5, 'mid');
        else course(r, -west.mid, east.mid, 8.5, 'mid');
        for (const w of ways) if (w.outer) { if (w.s > 0) course(r, w.tower + 6, w.end, 8); else course(r, -w.end, -w.tower - 6, 8); }
        // The walls that go back from its ends and hold the earth
        if (r % 2 === 0) for (const w of ways) for (let k = 0; k < 5; k++) put({ size: [9, RH * 2 - 0.35, 10.6], at: [w.s * w.wing(k), -1 + (r + 1) * RH, -10 - k * 11], color: GREYS[(n * 3) % 5] });
    }
    // Dark behind the joints, and what one looks into where a stone is missing
    { const w = (west.mid + east.mid) / 4; for (let i = 0; i < 4; i++) put({ size: [w, DAM_H - 1, 5], at: [(i + 0.5) * w - west.mid, DAM_H / 2 - 0.5, -1.5], color: '#1d2224', tag: 'core' }); }
    // Piers between the gates
    for (const x of [-25.5, -8.5, 8.5, 25.5]) for (let k = 0; k < 4; k++) { const y = 3.6 + k * 9.2; put({ size: [4.6 - k * 0.3, 9, faceAt(y) + 3.6 - k * 0.5], at: [x, y, (faceAt(y) + 3.6 - k * 0.5) / 2], color: k % 2 ? '#bdbbb0' : '#b4b2a8', tag: 'mid' }); }
    // The gates: a steel shutter in its rails, and the hoist that lifts it
    for (const x of GATES) {
        const f = faceAt(10) + 0.6;
        put({ size: [7.6, 5, 1.2], at: [x, 12.6, f - 1.6], color: '#3f5a66', tag: 'mid' }); for (const y of [11.2, 13.8]) put({ size: [7.8, 0.8, 1.8], at: [x, y, f - 1.4], color: '#2f454f', tag: 'mid' });
        put({ size: [10.4, 1.9, 3.4], at: [x, 16, f - 0.6], color: '#d9a63c', tag: 'mid' }); for (const s of [-1, 1]) put({ size: [1, 12, 1.6], at: [x + s * 4.5, 10, f + 0.2], color: '#c08f2e', tag: 'mid' });
        for (const s of [-1, 1]) put({ shape: 'log', size: [0.8, 25, 0.8], at: [x + s * 2.6, 29, faceAt(28) + 1.6], rot: [-0.13, 0, 0], color: '#565f64', tag: 'mid' });
        put({ size: [7.4, 5.4, 6], at: [x, DAM_H + 4, 1], color: '#a8483a', tag: 'top' }); put({ shape: 'spire', size: [9, 2.6, 7.6], at: [x, DAM_H + 8, 1], color: '#54605f', tag: 'top' });
        put({ shape: 'log', size: [4.4, 0.9, 4.4], at: [x, DAM_H + 4, 4.6], rot: [Math.PI / 2, 0, 0], color: '#d9a63c', tag: 'top' });
    }
    // The road along the top, its walls and lamps
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 8.5; if (x < -west.mid - 1 || x > east.mid + 1) continue; put({ size: [8.3, 1.9, 14.5], at: [x, DAM_H + 0.4, 0.4], color: i % 2 ? '#c9c6b9' : '#bfbcb0', tag: 'top', skin: true }); for (const z of [-6, 7]) put({ size: [8.3, 2.6, 1.3], at: [x, DAM_H + 2.5, z], color: '#aeaca1', tag: 'top' }); }
    for (const { s, end, tower, wing, outer } of ways) {
        const w = end - tower - 5.6, x = s * (end - w / 2 + 0.3);
        if (outer) { put({ size: [w, 1.9, 14.5], at: [x, DAM_H + 0.4, 0.4], color: '#c4c1b5' }); for (const z of [-6, 7]) put({ size: [w, 2.6, 1.3], at: [x, DAM_H + 2.5, z], color: '#aeaca1' }); }
        for (let k = 0; k < 5; k++) put({ size: [10.4, 1.6, 10.8], at: [s * wing(k), DAM_H + 0.3, -10 - k * 11], color: k % 2 ? '#bfbcb0' : '#c6c3b7' });
    }
    for (const x of [-25.5, -8.5, 8.5, 25.5, ...ways.filter(w => w.outer).map(w => w.s * 60)]) { const tag = Math.abs(x) < 40 ? 'top' : undefined; put({ shape: 'log', size: [0.7, 9, 0.7], at: [x, DAM_H + 7.5, 6.6], color: '#3c4347', tag }); put({ size: [1.9, 1.5, 1.9], at: [x, DAM_H + 12.4, 6.6], color: '#ffeebc', tag }); }
    // A tower on either side of the gap
    for (const { s, tower } of ways) {
        const x = s * tower;
        for (let k = 0; k < 6; k++) put({ size: [12.4 + (k % 2 ? 0 : 0.5), 9.9, 17.6 + (k % 2 ? 0 : 0.5)], at: [x, 4 + k * 10, 0.6], color: GREYS[(k * 2 + (s > 0 ? 1 : 0)) % 5], tag: k > 4 && s === shaky ? 'high' : undefined });
        for (const y of [DAM_H + 1, 59]) put({ size: [14.6, 1.7, 20], at: [x, y, 0.6], color: '#c9c6b9', tag: y > 50 && s === shaky ? 'high' : undefined });
        for (const [dx, dz] of [[0, 9.6], [-s * 6.5, 0]]) { const side = !dz; put({ size: side ? [0.6, 7, 4.4] : [4.4, 7, 0.6], at: [x + dx, 50.5, 0.6 + dz], color: '#2a3034', tag: s === shaky ? 'high' : undefined }); put({ size: side ? [0.9, 2.6, 2.8] : [2.8, 2.6, 0.9], at: [x + dx, 49.6, 0.6 + dz], color: '#ffe3a0', tag: s === shaky ? 'high' : undefined }); }
        for (const y of [14, 30]) put({ size: [2.2, 5.6, 0.6], at: [x, y, 9.7], color: '#22282b' });
        put({ shape: 'spire', size: [17, 11, 22], at: [x, 65.3, 0.6], color: '#4f7c70', tag: s === shaky ? 'high' : undefined }); put({ shape: 'log', size: [0.7, 7, 0.7], at: [x, 72, 0.6], color: '#d9a63c', tag: s === shaky ? 'high' : undefined });
    }
    return out;
};

// ── The ground it stands in ─────────────────────────────────────────────────

const earth = (b: Basin) => {
    const xs: number[] = [], zs: number[] = [], pos: number[] = [], tint: number[] = [], idx: number[] = [];
    for (let x = -200; x <= 200; x += Math.abs(x) >= 110 && !(x === -110) ? 10 : 5) xs.push(x);
    for (let z = -2; z >= -290; z -= z > -170 ? 5 : 10) zs.push(z);
    for (const z of zs) for (const x of xs) {
        const h = b.height(x, z), under = Math.abs(x) < b.shore(z, x < 0 ? -1 : 1) + 6 && z > -BACK - 6 ? clamp01((FULL + 1.8 - h) / 3.4) : 0; pos.push(x, h, z);
        const deep = clamp01((FULL - h) / 24), n = 0.85 + 0.3 * noise(x * 3 + z); tint.push((0.42 - 0.22 * deep) * n, (0.33 - 0.17 * deep) * n, (0.2 - 0.1 * deep) * n, 0.94 * under);
    }
    const w = xs.length;
    for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < w; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 4)); g.setIndex(idx); g.computeVertexNormals();
    return worldUV(g, b.x, b.z);
};
/** The water in it. Every corner knows how high the ground under it is */
const lakeGeo = (b: Basin) => {
    const g = new THREE.PlaneGeometry(216, BACK, 48, 36).rotateX(-Math.PI / 2).translate(0, 0, -BACK / 2 - 2), p = g.getAttribute('position'), bed = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); bed[i] = Math.abs(x) > b.shore(z, x < 0 ? -1 : 1) + 3 ? 60 : b.height(x, z); }
    g.setAttribute('aBed', new THREE.BufferAttribute(bed, 1)); return g;
};
const lakeMaterial = () => {
    const look = LOOK[MapType.COUNTRYSIDE]!;
    return new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uTime: { value: 0 }, uLevel: { value: FULL }, uRush: { value: 0 }, uMud: { value: 0 }, uGloom: { value: 0 }, uBed: { value: new THREE.Color(look.bed) }, uDeep: { value: new THREE.Color(look.deep) }, uClear: { value: new THREE.Vector3(...look.clear) }, uHorizon: { value: MOOD.horizon }, uZenith: { value: MOOD.zenith } },
        vertexShader: 'attribute float aBed; uniform float uLevel; varying float vDeep; varying vec3 vAt; varying vec2 vIn; void main() { vIn = position.xz; vDeep = uLevel - aBed; vAt = (modelMatrix * vec4(position.x, uLevel, position.z, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
        fragmentShader: `
            uniform float uTime, uRush, uMud, uGloom; uniform vec3 uBed, uDeep, uClear, uHorizon, uZenith; varying float vDeep; varying vec3 vAt; varying vec2 vIn;
            ${NOISE}
            float swell(vec2 p) { return wn(p * 0.11 + vec2(uTime * 0.16, uTime * 0.1)) + 0.5 * wn(p * 0.27 + vec2(-uTime * 0.3, uTime * 0.22)); }
            void main() {
                if (vDeep < 0.0) discard;
                float deep = smoothstep(0.0, 20.0, vDeep), away = length(vIn * vec2(1.0, 0.8));
                vec3 V = normalize(cameraPosition - vAt); vec2 at = vAt.xz + uRush * normalize(vIn + 0.001) * uTime * 14.0;
                float h = swell(at); vec3 N = normalize(vec3((h - swell(at + vec2(1.1, 0.0))) * 0.5, 1.0, (h - swell(at + vec2(0.0, 1.1))) * 0.5)), R = reflect(-V, N);
                float tilt = 1.0 - max(dot(N, V), 0.0), face = 0.12 + 0.66 * tilt * tilt;
                vec3 through = exp(-uClear * deep * 1.5), water = uBed * (0.5 + 0.8 * wn(vAt.xz * 0.35)) * through + uDeep * (1.0 - through);
                water = mix(water, vec3(0.15, 0.115, 0.06), uMud * 0.9); vec2 up = vAt.xz * 0.01 + R.xz * 1.4; vec3 sky = mix(uHorizon, uZenith, smoothstep(0.2, 0.95, R.y)) * 0.82 + 0.2 * (1.0 - uGloom) * smoothstep(0.42, 0.85, 0.6 * wn(up + 3.0) + 0.4 * wn(up * 2.3));
                water = mix(water, sky, face * (0.35 + 0.65 * deep) * (1.0 - 0.6 * uMud)) * (0.9 + 0.2 * wn(vAt.xz * vec2(0.03, 0.14)));
                water += 0.5 * (1.0 - uGloom) * smoothstep(0.9, 1.0, wn(at * vec2(0.7, 0.9)) * (0.7 + 0.35 * h));
                float foam = smoothstep(1.3, 0.1, abs(vDeep - 0.9 - 0.5 * sin(uTime * 1.1 + vIn.x * 0.2))) * smoothstep(0.35, 0.8, wn(vAt.xz * 0.4)) * 0.5;
                // Running out, it is torn white towards the gap
                foam = max(foam, uRush * smoothstep(75.0, 8.0, away) * smoothstep(0.35, 0.8, wn(at * 0.3)));
                water = mix(water, vec3(0.88, 0.93, 0.94), foam) * (1.0 - 0.32 * uGloom);
                gl_FragColor = vec4(water, smoothstep(0.0, 1.6, vDeep) * 0.97);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
};

// ── Water that falls ────────────────────────────────────────────────────────

const JETS = 20, FALLS = 105;
/** Out of the gates, and out of every hole: a curtain that bends down as it falls */
const jetMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uGloom: { value: 0 } },
    vertexShader: `
        attribute vec4 aFrom; attribute vec3 aHow; varying vec2 vU; varying vec2 vHow; varying float vDrop;
        void main() {
            vU = vec2(position.x * 2.0, uv.y); vHow = aHow.yz;
            float fall = sqrt(2.0 * max(aFrom.y - 0.5, 0.1) / ${FALLS}.0), t = uv.y * fall, wide = aFrom.w * (0.5 + 0.3 * uv.y);
            vDrop = aFrom.y; vec3 p = aFrom.xyz + vec3(vU.x * wide, -0.5 * ${FALLS}.0 * t * t, aHow.x * t + (1.0 - vU.x * vU.x) * aFrom.w * 0.22);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(aHow.y > 0.01 ? p : vec3(0.0), 1.0);
        }`,
    fragmentShader: `
        uniform float uTime, uGloom; varying vec2 vU; varying vec2 vHow; varying float vDrop;
        ${NOISE}
        void main() {
            float run = vU.y * (1.4 + vDrop * 0.11) - uTime * (2.6 + vHow.y);
            float n = 0.55 * wn(vec2(vU.x * 3.2 + vHow.y * 31.0, run * 1.5)) + 0.45 * wn(vec2(vU.x * 7.5, run * 4.2 + vHow.y * 17.0));
            float foam = smoothstep(0.25, 0.75, n + 0.45 * vU.y * vU.y), edge = 1.0 - smoothstep(0.55, 1.0, abs(vU.x) + 0.35 * (n - 0.5));
            gl_FragColor = vec4(mix(vec3(0.25, 0.47, 0.55), vec3(0.92, 0.97, 0.98), foam) * (1.0 - 0.35 * uGloom), vHow.x * edge * (0.5 + 0.45 * foam) * smoothstep(0.0, 0.05, vU.y));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
const jetGeo = () => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 6, 14) as unknown as THREE.InstancedBufferGeometry); g.instanceCount = JETS;
    for (const [k, n] of [['aFrom', 4], ['aHow', 3]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(JETS * n), n).setUsage(THREE.DynamicDrawUsage));
    return g;
};

const BROWN = `
    vec3 torrent(float n, float foam) { return mix(mix(vec3(0.13, 0.095, 0.05), vec3(0.34, 0.29, 0.2), n), vec3(0.86, 0.88, 0.84), foam); }`;
/** The lake on its way through the gap: as high as it stands behind it, and down to the river */
const chuteMaterial = () => new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uLevel: { value: FULL }, uOn: { value: 0 }, uWide: { value: 50 } },
    vertexShader: `
        uniform float uTime, uLevel, uOn, uWide; varying vec2 vUv; varying float vSteep;
        ${NOISE}
        void main() {
            vUv = uv; float u = uv.x * 2.0 - 1.0, v = uv.y, fall = smoothstep(0.1, 0.62, v), half_ = mix(25.0, uWide, smoothstep(0.35, 1.0, v));
            float high = mix(uLevel, 1.8, fall); vSteep = fall * (1.0 - smoothstep(0.55, 0.9, v));
            high += (wn(vec2(u * 5.0, v * 9.0 - uTime * 3.4)) - 0.4) * 5.5 * vSteep - 2.0 * u * u * (1.0 - v) + (1.0 - u * u) * 7.0 * smoothstep(0.5, 0.66, v) * (1.0 - smoothstep(0.66, 1.0, v)) * uLevel / ${FULL.toFixed(1)};
            gl_Position = projectionMatrix * modelViewMatrix * vec4(uOn > 0.01 ? vec3(u * half_, high, -24.0 + v * 104.0) : vec3(0.0), 1.0);
        }`,
    fragmentShader: `
        uniform float uTime, uOn; varying vec2 vUv; varying float vSteep;
        ${NOISE} ${BROWN}
        void main() {
            float run = vUv.y * 9.0 - uTime * 3.6, n = 0.6 * wn(vec2(vUv.x * 11.0, run)) + 0.4 * wn(vec2(vUv.x * 29.0, run * 2.6));
            float foam = smoothstep(0.4, 0.8, n * 0.85 + 0.32 * vSteep), edge = min(vUv.x, 1.0 - vUv.x);
            gl_FragColor = vec4(torrent(n, foam * 0.9), uOn * smoothstep(0.0, 0.09, edge + (n - 0.5) * 0.08) * smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y)));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
/** What runs down the valley after it */
const floodMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFront: { value: 0 }, uFade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime, uFront, uFade; varying vec2 vUv; varying vec3 vAt;
        ${NOISE} ${BROWN}
        void main() {
            float back = uFront - vAt.z; if (back < 0.0) discard;
            float n = wn(vec2(vUv.x * 7.0, vUv.y * 16.0 - uTime * 2.6)) * 0.6 + wn(vec2(vUv.x * 19.0, vUv.y * 40.0 - uTime * 4.2)) * 0.4;
            float foam = smoothstep(0.62, 0.86, n + 0.42 * exp(-back / 26.0)), edge = min(vUv.x, 1.0 - vUv.x);
            gl_FragColor = vec4(torrent(n, foam * 0.85), uFade * smoothstep(0.0, 0.13, edge + (n - 0.5) * 0.12) * 0.94);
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
            float side = pow(sin(uv.x * 3.14159), 0.7), k = uv.y, h = uHigh * side * (0.66 + 0.5 * wn(vec2(uv.x * 7.0, uTime * 2.4)) + 0.25 * wn(vec2(uv.x * 23.0, uTime * 4.0)));
            vUp = k;
            // Up its back, over the top and down its face
            vec3 p = vec3(position.x, sin(k * 2.5) * h, mix(-30.0, 9.0 + h * 0.35, k * k) - (1.0 - side) * 26.0 + 5.0 * wn(vec2(uv.x * 12.0, uTime * 1.6)) * k);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
    fragmentShader: `
        uniform float uTime, uHigh; varying vec2 vUv; varying float vUp;
        ${NOISE}
        void main() {
            float n = wn(vec2(vUv.x * 16.0, vUp * 7.0 - uTime * 3.0)) * 0.6 + wn(vec2(vUv.x * 44.0, vUp * 15.0 - uTime * 5.0)) * 0.4;
            vec3 c = mix(vec3(0.08, 0.062, 0.036), vec3(0.3, 0.255, 0.17), n * (0.35 + 0.65 * vUp));
            // Foam where it breaks, and in streaks down its face
            float lip = smoothstep(0.34, 0.5, vUp) * (1.0 - smoothstep(0.62, 0.95, vUp)); c = mix(c, vec3(0.74, 0.74, 0.68), smoothstep(0.5, 0.78, n * 0.75 + lip * 0.5));
            gl_FragColor = vec4(c, smoothstep(0.0, 0.25, vUp) * (1.0 - smoothstep(0.82, 1.0, vUp + 0.3 * (n - 0.5))) * smoothstep(0.0, 0.16, min(vUv.x, 1.0 - vUv.x) + 0.1 * (n - 0.5)) * step(0.5, uHigh));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});

/** How high the lake stands so many ticks after the wall went */
export const lakeAt = (t: number) => FULL - (FULL - EMPTY) * ease(Math.pow(clamp01((t - FLOOD.from) / (FLOOD.run + FLOOD.dry * 0.7)), 0.8));
/** The most stones it loses before it goes, and how many the flood takes with it for good */
const WORN = 0.42, SWEPT = 0.5, TILT = new THREE.Quaternion();

export const Dam = ({ channel, rail, mapType, lmRef, tickRef, particles, ground }: {
    channel: Channel; rail?: Rail; mapType: MapType; lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number>; particles: Particle[]; ground: (x: number, z: number) => number;
}) => {
    const wide = channel.width + FLOOD.half * 2, half = channel.width / 2;
    const made = useMemo(() => {
        const basin = basinOf(channel, rail);
        return {
            basin, plan: wall(basin), earth: earth(basin), lake: lakeGeo(basin), jets: jetGeo(), chute: new THREE.PlaneGeometry(1, 1, 18, 34),
            sheet: ribbon(channel, [{ d: -wide / 2, y: 1.6, a: 1 }, { d: 0, y: 2.8, a: 1 }, { d: wide / 2, y: 1.6, a: 1 }], undefined, HORIZON_Y + 50, CANVAS_HEIGHT + 240),
            crest: new THREE.PlaneGeometry(wide + 8, 1, 40, 12),
        };
    }, [channel, rail, wide]);
    const mats = useMemo(() => ({ lake: lakeMaterial(), jet: jetMaterial(), chute: chuteMaterial(), flood: floodMaterial(), crest: crestMaterial() }), []);
    useEffect(() => () => { for (const g of [made.earth, made.lake, made.jets, made.chute, made.sheet, made.crest]) g.dispose(); }, [made]);
    useEffect(() => () => { Object.values(mats).forEach(m => m.dispose()); TIDE.dry = 0; }, [mats]);
    const crest = useRef<THREE.Mesh>(null!), sight = useRef(particles); sight.current = particles;
    const mem = useRef({ blasts: new Blasts(), holes: [] as { x: number, y: number, z: number, w: number, on: number }[], burst: false, fresh: true, beat: 0, jet: 0 }).current;
    const since = () => { const l = lmRef.current; return l?.fell ? tickRef.current - l.fell : -1; };
    const { x, z } = made.basin;
    const floor = (lx: number, lz: number) => lz < -4 ? made.basin.height(lx, lz) : Math.abs(x + lx - channel.xAt(z + lz)) < half ? -0.6 : ground(x + lx, z + lz);

    const think = (bits: Bits, dt: number) => {
        const t = since(), hp = lmRef.current ? lmRef.current.hp / LANDMARK_HP : 1;
        mem.blasts.hear(sight.current, dt, () => {});
        const goes = (o: Bits[number]) => o.p.tag === 'core' || o.p.tag === 'top' ? Math.abs(o.p.at[0]) < 34 : o.p.tag === 'mid' ? Math.abs(o.p.at[0]) < gapAt(o.p.at[1]) + 7 * (noise(o.i * 3) - 0.5) : o.p.tag === 'high';
        const shell = bits.filter(o => o.p.skin && o.p.tag === 'mid'), want = Math.floor(shell.length * WORN * (1 - hp)), b = mem.blasts;
        if (t < FLOOD.from) {
            // One stone at a time, the one nearest to where it was hit last
            let gone = shell.reduce((n, o) => n + (isThere(o) ? 0 : 1), 0);
            for (; gone < want && t < 0; gone++) {
                const near = b.age < 3 ? b.x - x : (Math.random() - 0.5) * 60, o = shell.filter(isThere).reduce((a, c) => { const d = (k: Bits[number]) => Math.abs(k.p.at[0] - near) + Math.abs(k.p.at[1] - 22) * 0.5 + 16 * noise(k.i * 7 + gone); return d(c) < d(a) ? c : a; });
                if (mem.fresh) lost(o); else hurl(o, o.p.at[0] * 0.12, 9, 0.8);
                if (mem.holes.length < JETS - GATES.length) mem.holes.push({ x: o.p.at[0], y: o.p.at[1], z: faceAt(o.p.at[1]) - 2, w: Math.min(6, o.p.size[0] * 0.6), on: 0 });
            }
            // It gives: the middle is pushed out, and it spurts from every joint
            if (t >= 0) for (const o of bits) if (o.mode === HOME && goes(o)) { const k = ease(t / FLOOD.from); o.pos.z = o.p.at[2] + k * (1.5 + 3 * noise(o.i)) * (1 - Math.abs(o.p.at[0]) / 60); o.pos.x = o.p.at[0] + k * (noise(o.i + 9) - 0.5); }
        } else if (!mem.burst) {
            mem.burst = true;
            for (const o of bits) if (goes(o)) {
                if (o.p.tag === 'core') { lost(o); continue; }
                if (!mem.fresh && o.mode !== LIES && o.mode !== GONE) { hurl(o, o.p.at[0] * 0.5, 26, 1.15 + 0.7 * noise(o.i), Math.abs(o.p.at[0]) / 70); continue; }
                if (!mem.fresh) continue;
                // The scene was built anew: it lies where it would have come to rest
                if (noise(o.i + 2) < SWEPT) { lost(o); continue; }
                o.mode = LIES; o.age = 9; const lz = 14 + 90 * noise(o.i + 4); o.pos.set(channel.xAt(z + lz) - x + (noise(o.i + 1) - 0.5) * channel.width, 0, lz); o.pos.y = floor(o.pos.x, lz) + 1; o.q.setFromEuler(new THREE.Euler(0, noise(o.i) * 6, 0));
            }
        }
        // What lies in its way goes along with the flood for a while, and some of it is never seen again
        if (t >= FLOOD.from) for (const o of bits) if (o.mode === LIES && o.age < 4 && o.pos.z > 4) {
            const n = noise(o.i * 5 + 1), k = Math.max(0, 1 - o.age / 4), out = channel.xAt(z + o.pos.z) - x; if (o.age > 1) o.age += dt;
            if (o.age <= dt * 2) o.flat.multiply(TILT.setFromEuler(new THREE.Euler((n - 0.5) * 0.9, n * 5, (noise(o.i + 8) - 0.5) * 0.9))); // on top of others, never quite flat
            o.pos.z += 105 * k * dt * n; o.pos.x += Math.sign(out - o.pos.x) * Math.max(0, Math.abs(out - o.pos.x) - half * 0.8 * noise(o.i + 6)) * 0.9 * k * dt; o.pos.y = floor(o.pos.x, o.pos.z) + Math.min(...o.p.size) * (0.15 + 0.3 * n);
            if (o.age >= 4 && noise(o.i + 2) < SWEPT || Math.abs(o.pos.x - made.basin.track(o.pos.z)) < 15) lost(o);
        }
        mem.fresh = false;
    };
    useFrame(({ clock }, delta) => {
        const t = since(), dt = Math.min(0.05, delta), front = t < 0 ? -1e4 : floodAt(lmRef.current!, tickRef.current), over = t - FLOOD.from - FLOOD.run, level = t < 0 ? FULL : lakeAt(t);
        const now = clock.elapsedTime, open = t >= FLOOD.from;
        for (const m of Object.values(mats)) m.uniforms.uTime.value = now;
        mats.lake.uniforms.uLevel.value = level; mats.lake.uniforms.uGloom.value = mats.jet.uniforms.uGloom.value = MOOD.gloom;
        mats.lake.uniforms.uMud.value = clamp01((FULL - level) / 20); mats.lake.uniforms.uRush.value = open ? clamp01((level - EMPTY - 1) / 12) : 0;
        mats.chute.uniforms.uLevel.value = Math.max(level, 5); mats.chute.uniforms.uWide.value = wide / 2 - 4; mats.chute.uniforms.uOn.value = open ? ease((t - FLOOD.from) / 9) * clamp01((level - EMPTY - 0.5) / 5) : 0;
        mats.flood.uniforms.uFront.value = open ? front : -1e4; mats.flood.uniforms.uFade.value = 1 - ease(over / FLOOD.dry);
        const high = open ? 25 * ease((t - FLOOD.from) / 26) * (1 - ease((over + 20) / 50)) : 0;
        mats.crest.uniforms.uHigh.value = high; crest.current.position.set(channel.xAt(front), 0, front); crest.current.visible = high > 0.5 || now < 1;
        TIDE.dry = ease((over - FLOOD.dry * 0.35) / (FLOOD.dry * 0.65));

        // The gates, and the holes: the deeper under the water, the harder it comes
        const from = made.jets.getAttribute('aFrom') as THREE.BufferAttribute, how = made.jets.getAttribute('aHow') as THREE.BufferAttribute; let n = 0;
        const jet = (jx: number, jy: number, jz: number, w: number, on: number) => { const head = Math.max(0, level - jy); from.setXYZW(n, jx, jy, jz, w); how.setXYZ(n, 6 + 0.42 * Math.sqrt(2 * FALLS * head), open ? 0 : on * clamp01(head / 2), noise(n + 1)); n++; };
        for (const gx of GATES) jet(gx, GATE_Y + 2.6, faceAt(8) - 1, 6.8, 1);
        for (const h of mem.holes) { h.on = Math.min(1, h.on + dt * 2.5); jet(h.x, h.y, h.z, h.w, h.on); }
        if (t >= 0) for (let k = n, last = Math.min(JETS, n + 8); k < last; k++) { const jx = (noise(k) - 0.5) * 46, jy = 9 + 20 * noise(k + 3); jet(jx, jy, faceAt(jy) + 1, 3, ease(t / FLOOD.from * 2 - noise(k + 5))); }
        for (; n < JETS; n++) how.setXYZ(n, 0, 0, 0);
        from.needsUpdate = how.needsUpdate = true; mem.jet = mem.holes.length;
        // Where it comes down the river foams
        mem.beat += dt;
        if (!open && mem.beat > 0.16) { mem.beat = 0; const gx = GATES[Math.floor(Math.random() * 3)]; spill(x + gx + (Math.random() - 0.5) * 6, z + 25 + Math.random() * 5, 0.05 + 0.06 * Math.random()); const h = mem.holes[Math.floor(Math.random() * mem.holes.length)]; if (h && Math.random() < 0.6 && Math.abs(x + h.x - channel.xAt(z + 20)) < half - 3) spill(x + h.x, z + 18 + Math.random() * 8, 0.07); }
        else if (open && level > EMPTY + 6 && mem.beat > 0.07) { mem.beat = 0; spill(x + (Math.random() - 0.5) * 54, z + 34 + Math.random() * 30, (0.2 + 0.4 * Math.random()) * level / FULL); }
    });
    return (
        <>
            <Works plan={made.plan} x={x} z={z} floor={floor} think={think} damp={0.5} name="dam" />
            <group position={[x, 0, z]} name="reservoir" userData={{ mem, basin: made.basin, level: mats.lake.uniforms.uLevel, chute: mats.chute.uniforms.uOn }}>
                <mesh geometry={made.earth} material={landMaterial(mapType, true)} receiveShadow castShadow />
                <mesh geometry={made.lake} material={mats.lake} renderOrder={-1} frustumCulled={false} name="lake" />
                <mesh geometry={made.jets} material={mats.jet} renderOrder={1} frustumCulled={false} name="jets" />
                <mesh geometry={made.chute} material={mats.chute} renderOrder={2} frustumCulled={false} name="chute" />
            </group>
            <mesh geometry={made.sheet} material={mats.flood} renderOrder={1} name="flood" />
            <mesh ref={crest} geometry={made.crest} material={mats.crest} frustumCulled={false} renderOrder={2} />
        </>
    );
};