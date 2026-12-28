import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Particle, TerrainObject } from '../types';
import { METEOR } from '../lunar';
import { lcg, paintCrater } from './groundTexture';
import { Kit } from './kit';
import { ribbon, type Channel } from './River';

// What the Moon looks like: the chasm, the sky over it with the Earth in it, and
// what people have built there. The rules are in lunar.ts.

const NOISE = `
    float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

// ── The chasm ───────────────────────────────────────────────────────────────
// The ground is a flat sheet, so the depth is worked out per pixel: the line of
// sight goes on down from the surface until it meets a wall. That is why the far
// side shifts against the near one when the camera moves. One draw call, no light.

const chasmMaterial = (steps: number) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uHalf: { value: 23 } },
    vertexShader: 'attribute vec2 aMid; attribute float aFade; varying vec3 vW; varying vec2 vMid; varying float vFade; void main() { vW = position; vMid = aMid; vFade = aFade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uHalf; varying vec3 vW; varying vec2 vMid; varying float vFade;
        const float DEEP = 118.0;
        ${NOISE}
        // How far out of the middle a spot is, with the bites the edge has taken out of it
        float edge(vec2 p) {
            float side = p.x < 0.0 ? 3.0 : 11.0;
            return abs(p.x) + (n3(vec3(p.y * 0.045, side, 0.5)) - 0.5) * 0.3 + (n3(vec3(p.y * 0.17, side, 7.5)) - 0.5) * 0.13;
        }
        float ground(vec2 p) {
            float d = smoothstep(1.0, 0.26, edge(p)), s = d * 5.0;
            return -DEEP * mix(d, (floor(s) + smoothstep(0.5, 1.0, fract(s))) / 5.0, 0.6); // ledges
        }
        void main() {
            float u = (vW.x - vMid.x) / uHalf, e = edge(vec2(u, vW.z));
            float inside = 1.0 - smoothstep(0.985, 1.02, e);
            if (inside * vFade < 0.004) discard;
            vec3 d = normalize(vW - cameraPosition);
            vec2 go = vec2((d.x - vMid.y * d.z) / uHalf, d.z);
            float dt = DEEP / max(0.12, -d.y) / float(${steps}), t = 0.0, over = 0.0;
            vec2 p = vec2(u, vW.z);
            for (int i = 0; i < ${steps}; i++) {
                float gap = d.y * (t + dt) - ground(p + go * (t + dt));
                if (gap < 0.0) { t += dt * over / max(0.001, over - gap); break; }
                over = gap; t += dt;
            }
            p += go * t;
            float y = max(-DEEP, d.y * t), g = ground(p);
            float gx = (ground(p + vec2(0.05, 0.0)) - g) / (0.05 * uHalf), gz = (ground(p + vec2(0.0, 1.5)) - g) / 1.5;
            vec3 n = normalize(vec3(-gx, 1.0, -(gz - vMid.y * gx)));
            float lit = max(0.0, dot(n, normalize(vec3(0.6, 0.62, 0.42))));
            float strata = 0.72 + 0.5 * n3(vec3(p.x * 0.8, y * 0.3, p.y * 0.05)) + 0.18 * n3(vec3(p.x * 9.0, y * 0.9, p.y * 0.4));
            vec3 c = vec3(0.40, 0.40, 0.42) * strata * (0.10 + 1.25 * lit) * exp(y / 40.0);
            c += vec3(0.004, 0.017, 0.034) * smoothstep(-0.55 * DEEP, -DEEP, y) * (0.5 + n3(vec3(p.x * 3.0, p.y * 0.08, 2.0))); // old ice, far down
            c += vec3(0.2) * smoothstep(0.93, 1.0, e) * (0.35 + 0.65 * step(u, 0.0)); // the lip catches the sun
            gl_FragColor = vec4(c, inside * vFade);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
export const Chasm = ({ channel, fx }: { channel: Channel, fx: 'high' | 'low' }) => {
    const [geo, mat] = useMemo(() => {
        const h = channel.width / 2 + 9;
        const g = ribbon(channel, [{ d: -h, y: 0.12, a: 1 }, { d: 0, y: 0.12, a: 1 }, { d: h, y: 0.12, a: 1 }]);
        const pos = g.getAttribute('position'), mid = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
            const z = pos.getZ(i);
            mid[i * 2] = channel.xAt(z); mid[i * 2 + 1] = (channel.xAt(z + 6) - channel.xAt(z - 6)) / 12;
        }
        g.setAttribute('aMid', new THREE.BufferAttribute(mid, 2));
        const m = chasmMaterial(fx === 'low' ? 9 : 26);
        m.uniforms.uHalf.value = channel.width / 2;
        return [g, m];
    }, [channel, fx]);
    useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
    return <mesh name="chasm" geometry={geo} material={mat} renderOrder={-1} frustumCulled={false} />;
};

// ── The sky ─────────────────────────────────────────────────────────────────

const starGeo = () => {
    const rnd = lcg(1969), pos: number[] = [], col: number[] = [], size: number[] = [];
    for (let i = 0; i < 1500; i++) {
        // A band of them, the rest anywhere
        const a = rnd() * Math.PI * 2, y = i % 3 ? rnd() : Math.min(1, Math.abs(0.32 + 0.4 * Math.sin(a + 0.6) + (rnd() - 0.5) * 0.22)), r = Math.sqrt(Math.max(0, 1 - y * y)), b = 0.35 + rnd() ** 3 * 1.1, warm = rnd();
        pos.push(Math.cos(a) * r * 2540, y * 2540, Math.sin(a) * r * 2540);
        col.push(b * (0.86 + 0.14 * warm), b * 0.92, b * (1 - 0.18 * warm));
        size.push(1.1 + rnd() ** 6 * 2.6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    return g;
};
const starMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 aCol; attribute float aSize; varying vec3 vC; void main() { vC = aCol; gl_PointSize = aSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
});
// Everybody who is fighting comes from there
const earthMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTurn: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vN = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `
        uniform float uTurn; varying vec3 vN; varying vec3 vV;
        ${NOISE}
        float cloud(vec3 q) { return n3(q) * 0.5 + n3(q * 2.1 + 3.0) * 0.3 + n3(q * 4.7 + 9.0) * 0.2; }
        void main() {
            vec3 n = normalize(vN); float c = cos(uTurn), s = sin(uTurn);
            vec3 q = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
            float land = smoothstep(0.50, 0.56, cloud(q * 1.9 + 4.2)), green = n3(q * 5.0 + 1.0);
            vec3 col = mix(vec3(0.012, 0.07, 0.24), mix(vec3(0.06, 0.16, 0.05), vec3(0.34, 0.25, 0.13), green), land);
            col = mix(col, vec3(0.8, 0.86, 0.9), smoothstep(0.80, 0.90, abs(q.y) + 0.12 * n3(q * 7.0)));
            col = mix(col, vec3(0.95), smoothstep(0.50, 0.72, cloud(q * vec3(2.6, 4.4, 2.6) + 20.0)) * 0.92);
            float day = smoothstep(-0.12, 0.35, dot(n, normalize(vec3(0.74, 0.42, 0.52))));
            float rim = 1.0 - max(0.0, dot(n, vV));
            col = col * (0.012 + 1.5 * day) + vec3(0.12, 0.34, 0.85) * pow(rim, 2.6) * (0.05 + 1.3 * day);
            gl_FragColor = vec4(col, 1.0 - smoothstep(0.93, 1.0, rim));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
export const EARTH_AT = new THREE.Vector3(-0.3, 0.17, -0.94).normalize().multiplyScalar(2300);
export const MoonSky = () => {
    const root = useRef<THREE.Group>(null!);
    const made = useMemo(() => ({ stars: starGeo(), dots: starMaterial(), ball: new THREE.SphereGeometry(1, 48, 32), earth: earthMaterial() }), []);
    useEffect(() => () => { made.stars.dispose(); made.dots.dispose(); made.ball.dispose(); made.earth.dispose(); }, [made]);
    useFrame(({ camera, clock }) => {
        root.current.position.copy(camera.position); // as far away as ever, wherever you go
        made.earth.uniforms.uTurn.value = clock.getElapsedTime() * 0.008;
    });
    return (
        <group ref={root} name="moon-sky">
            <points geometry={made.stars} material={made.dots} frustumCulled={false} renderOrder={1000} />
            <mesh name="earth" geometry={made.ball} material={made.earth} position={EARTH_AT} scale={215} renderOrder={1001} />
        </group>
    );
};

// ── Craters ─────────────────────────────────────────────────────────────────
// Painted, light and shade included: the sun never moves. A fresh one has thrown
// bright dust about, the old ones are worn.
const CRATER_TEX = new Map<boolean, THREE.CanvasTexture | null>();
const craterTexture = (fresh: boolean) => {
    if (CRATER_TEX.has(fresh)) return CRATER_TEX.get(fresh)!;
    let tex: THREE.CanvasTexture | null = null;
    const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null, ctx = cv?.getContext('2d');
    if (cv && ctx) {
        cv.width = cv.height = 256;
        const rnd = lcg(fresh ? 31 : 77);
        if (fresh) for (let i = 0; i < 26; i++) {
            const a = rnd() * 6.283, l = 70 + rnd() * 56, w = 0.03 + rnd() * 0.07;
            const g = ctx.createRadialGradient(128, 128, 40, 128, 128, l);
            g.addColorStop(0, 'rgba(224,225,230,0.7)'); g.addColorStop(1, 'rgba(224,225,230,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(128, 128); ctx.arc(128, 128, l, a - w, a + w); ctx.fill();
        }
        paintCrater(ctx, 128, 128, fresh ? 62 : 84, fresh ? 1 : 0.85);
        tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    }
    CRATER_TEX.set(fresh, tex);
    return tex;
};
const GEO_DISC = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
export const MoonCrater = ({ item }: { item: TerrainObject }) => {
    const fresh = !item.natural, k = item.size * (fresh ? 128 / 62 : 128 / 84), seed = Math.abs((item.x * 7919) ^ (item.y * 104729));
    return (
        <group position={[item.x, 0, item.y]}>
            <mesh geometry={GEO_DISC} position={[0, 0.16 + (seed % 7) * 0.012, 0]} scale={k} renderOrder={-2} receiveShadow>
                <meshStandardMaterial map={craterTexture(fresh)} transparent depthWrite={false} roughness={1} />
            </mesh>
            {!fresh && [0.4, 1.5, 2.7, 3.9, 5.3].map((a, i) => (
                <mesh key={i} position={[Math.cos(a + seed % 5) * item.size * 1.02, 0.7, Math.sin(a + seed % 5) * item.size * 1.02]} rotation={[a, a * 2, 0]} castShadow>
                    <dodecahedronGeometry args={[0.9 + ((seed + i * 5) % 4) * 0.5, 0]} />
                    <meshStandardMaterial color="#8d8e93" roughness={1} />
                </mesh>
            ))}
        </group>
    );
};

// ── What people have built ──────────────────────────────────────────────────

const STEEL = '#8f96a1', DARK = '#4d535d', HAZARD = '#e0a526';
const truss = (w: number, h: number) => {
    const k = new Kit().box(w, 1.6, h, '#70767f', [0, 0, 0]).box(w, 1.4, h * 0.34, '#7f8690', [0, 0.2, 0]);
    const bays = 6, step = (w - 6) / bays;
    for (let i = 0; i <= bays; i++) k.box(1.1, 0.5, h - 3, DARK, [-w / 2 + 3 + i * step, 0.75, 0]);
    for (const s of [-1, 1]) {
        const z = s * (h / 2 - 0.8);
        k.box(w, 1.3, 1.3, STEEL, [0, 0.8, z]).box(w - 10, 1.2, 1.2, STEEL, [0, 11, z]);
        for (let i = 0; i <= bays; i++) if (i > 0 && i < bays) k.box(1, 10.5, 1, STEEL, [-w / 2 + 3 + i * step, 5.8, z]);
        for (let i = 0; i < bays; i++) {
            const up = i % 2 ? -1 : 1, len = Math.hypot(step, 10.2);
            k.box(len, 0.9, 0.9, DARK, [-w / 2 + 3 + (i + 0.5) * step, 5.9, z], [0, 0, up * Math.atan2(10.2, step)]);
        }
        for (const e of [-1, 1]) k.box(5, 1.7, 1.8, HAZARD, [e * (w / 2 - 2.6), 1, z]);
        // Struts down into the wall of the chasm
        for (const e of [-1, 1]) k.box(20, 1.4, 1.4, DARK, [e * (w / 2 - 14), -4.5, z], [0, 0, e * 0.5]);
    }
    return k.done();
};
const TRUSS = new Map<string, THREE.BufferGeometry>();
export const TrussBridge = ({ w, h, damaged }: { w: number, h: number, damaged: boolean }) => {
    const key = w + ':' + h;
    if (!TRUSS.has(key)) TRUSS.set(key, truss(w, h));
    return <mesh geometry={TRUSS.get(key)} castShadow receiveShadow><meshStandardMaterial vertexColors color={damaged ? '#a08a80' : '#ffffff'} roughness={0.7} /></mesh>;
};

// A pressure dome with an airlock, where another country has a farmhouse
const habitat = () => {
    const k = new Kit().add(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#e3e5ea', [0, 0.12, 0]).add(new THREE.CylinderGeometry(1.05, 1.1, 0.24, 28), '#9aa0aa', [0, 0.12, 0]);
    for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(1.004, 0.022, 5, 20, Math.PI), '#a6acb6', [0, 0.12, 0], [0, i * Math.PI / 6, 0]);
    k.add(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 14).rotateX(Math.PI / 2), '#c4c8d0', [0, 0.3, 1.12]).add(new THREE.CylinderGeometry(0.33, 0.33, 0.08, 14).rotateX(Math.PI / 2), HAZARD, [0, 0.3, 1.4]).box(0.34, 0.44, 0.04, '#3b424d', [0, 0.28, 1.45]);
    k.add(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), '#b7bcc6', [-1.02, 0.3, 0.55]).ball(0.16, '#b7bcc6', [-1.02, 0.55, 0.55]).add(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), '#b7bcc6', [-1.12, 0.3, 0.2]).ball(0.16, '#b7bcc6', [-1.12, 0.55, 0.2]);
    return k.done();
};
const panes = () => {
    const k = new Kit();
    for (let i = 0; i < 9; i++) { const a = Math.PI * 0.5 + (i - 4) * 0.5; if (i !== 4) k.box(0.2, 0.13, 0.05, '#ffd58a', [Math.cos(a) * 0.93, 0.5, Math.sin(a) * 0.93], [0, Math.PI / 2 - a, 0]); }
    return k.done();
};
let DOME: { shell: THREE.BufferGeometry; panes: THREE.BufferGeometry } | null = null;
export const Habitat = ({ w, d, state }: { w: number, d: number, state?: string }) => {
    DOME ??= { shell: habitat(), panes: panes() };
    const r = Math.max(w, d) / 2 + 2;
    return (
        <group scale={[r, r * 0.86, r]}>
            <mesh geometry={DOME.shell} castShadow receiveShadow><meshStandardMaterial vertexColors color={state === 'burning' ? '#5d5753' : state === 'broken' ? '#a39c94' : '#ffffff'} roughness={0.55} /></mesh>
            <mesh geometry={DOME.panes}><meshBasicMaterial color={state === 'burning' ? '#ff7a2a' : state === 'broken' ? '#6b5a3a' : '#ffd58a'} toneMapped={false} /></mesh>
        </group>
    );
};

/** A helmet for everybody on foot: vertex-coloured, in units of the head's own bone */
export const helmetGeo = () => new Kit().add(new THREE.SphereGeometry(0.2, 14, 10), '#eceef2', [0, 0, 0]).add(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.82, 0.72), '#d9a02c', [0, 0.005, 0.09]).done();

// ── Meteors ─────────────────────────────────────────────────────────────────

const GEO_TAIL = new THREE.ConeGeometry(1, 1, 9, 1, true).translate(0, 0.5, 0), GEO_STONE = new THREE.IcosahedronGeometry(1, 0), GEO_MARK = new THREE.RingGeometry(0.9, 1, 36).rotateX(-Math.PI / 2);
const TAIL = new THREE.Vector3(250, 470, -210), TILT = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), TAIL.clone().normalize());
export const MeteorFall = ({ p, y }: { p: Particle, y: number }) => {
    const left = Math.max(0, p.life) / METEOR.flight, near = 1 - left;
    return (
        <group position={[p.position.x, y, p.position.y]} name="meteor">
            <group position={[TAIL.x * left, TAIL.y * left, TAIL.z * left]}>
                <mesh geometry={GEO_STONE} scale={3.4} rotation={[left * 14, left * 9, 0]}><meshBasicMaterial color={[3.2, 2.1, 1.1] as any} toneMapped={false} /></mesh>
                <mesh geometry={GEO_TAIL} quaternion={TILT} scale={[3, 88, 3]}><meshBasicMaterial color="#ffb35c" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
                <mesh geometry={GEO_TAIL} quaternion={TILT} scale={[1.4, 150, 1.4]}><meshBasicMaterial color="#fff1d0" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
            </group>
            <mesh geometry={GEO_MARK} position={[0, 1.4, 0]} scale={METEOR.r * (0.35 + 0.65 * left)}><meshBasicMaterial color="#ff8a3a" transparent opacity={0.2 + 0.7 * near} depthWrite={false} toneMapped={false} /></mesh>
        </group>
    );
};
