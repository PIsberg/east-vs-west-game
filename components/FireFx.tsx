// @lat: [[lat.md/rendering#Rendering performance#Fire]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Particle } from '../types';
import { FIREBALL_LIFE } from '../constants';

// ── Procedural fire ─────────────────────────────────────────────────────────
// Fire used to be flat-shaded cones and spheres swapping between two oranges:
// a burning tree read as a yellow paper cut-out and an explosion as a handful
// of dots. Everything that burns is now one InstancedMesh of camera-facing
// quads whose fragment shader grows the flame out of scrolling noise, so the
// whole battlefield's fire costs ONE draw call however much of it is alight.
//
// Three ways in:
//   <Flame/>              an anchor. Mount it anywhere in the scene graph
//                         (roofline, wreck, treetop) and that spot burns.
//   openJet(nozzle)       burning fuel out of a hose.
//   Particle.isFireball   a one-shot blast, spawned by the engine.

interface FlameAnchor { obj: THREE.Object3D; size: number; seed: number }
const ANCHORS = new Set<FlameAnchor>();
let anchorSeq = 0;

/** A fire that catches or dies down: `obj.userData.heat`, 0 to 1, is how much of its size it has. `userData.wide`: so many times wider, for whatever burns along the ground */
const heatOf = (a: FlameAnchor) => a.size * (a.obj.userData.heat ?? 1);
/** Sets fire to a spot that moves with `obj`. Returns what puts it out. */
export const burnAt = (obj: THREE.Object3D, size: number) => {
    const a: FlameAnchor = { obj, size, seed: (anchorSeq++ * 0.618034) % 1 };
    ANCHORS.add(a);
    return () => { ANCHORS.delete(a); };
};
export const Flame = ({ size = 10, position }: { size?: number, position?: [number, number, number] }) => {
    const ref = useRef<THREE.Group>(null!);
    useEffect(() => burnAt(ref.current, size), [size]);
    return <group ref={ref} position={position} />;
};

// A flamethrower throws burning liquid. Each gush leaves the nozzle where the nozzle
// is at that moment and flies on by itself, so a lance that sweeps draws a whip, and
// the last of it still arrives after the valve is shut. It is a streak at first and
// a rolling ball where it lands.
interface Gush { at: number; from: THREE.Vector3; way: THREE.Vector3; seed: number }
export interface Jet {
    nozzle: THREE.Object3D;     // its +Z is where it points
    /** How far the fuel gets, in field pixels. 0: shut. Whoever holds the hose writes it every frame */
    reach: number;
    gushes: Gush[]; last: number; shut: boolean;
}
const JETS = new Set<Jet>();
const JET_RATE = 34, JET_SPEED = 215, JET_SPLASH = 0.3; // gushes a second, pixels a second, seconds it burns on the ground
export const openJet = (nozzle: THREE.Object3D): Jet => { const j: Jet = { nozzle, reach: 0, gushes: [], last: 0, shut: false }; JETS.add(j); return j; };
/** What is in the air still comes down */
export const closeJet = (j: Jet) => { j.reach = 0; j.shut = true; };

const KIND_FLAME = 0, KIND_BALL = 1, KIND_GLOW = 2;
const MAX_FIRE = 1024;

const fireMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    // Premultiplied: rgb is light added, alpha is how much of the background the
    // soot hides. One blend mode covers both the glow and the smoke around it.
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    toneMapped: false,
    vertexShader: /* glsl */`
        attribute vec4 aData; // kind, progress/intensity, seed, width if it is a streak
        varying vec2 vUv;
        varying vec4 vData;
        void main() {
            vUv = uv;
            vData = aData;
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float s = length(instanceMatrix[0].xyz);
            vec2 q = position.xy;
            if (aData.w > 0.0) {
                // Drawn out along its flight, which is the first column. Seen end on it is round
                vec2 a = (modelViewMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xy;
                float l = length(a);
                a = l > 0.001 ? a / l : vec2(1.0, 0.0);
                mv.xy += a * q.x * max(l, aData.w) + vec2(-a.y, a.x) * q.y * aData.w;
                s = aData.w;
            } else {
                if (aData.x < 0.5) { q.y += 0.40; q.x *= 1.0 + aData.y; } // a flame stands on its origin
                mv.xy += q * s;
            }
            vec4 clip = projectionMatrix * mv;
            // Test depth a little nearer than the quad really is, so a flame does
            // not get sliced in half by the roof or hull it is burning on.
            vec4 near = projectionMatrix * vec4(mv.xy, mv.z + s * 0.6, 1.0);
            clip.z = near.z / near.w * clip.w;
            gl_Position = clip;
        }
    `,
    fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vData;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                       mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float fbm(vec2 p) {
            float s = 0.0, a = 0.5;
            for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
            return s / 0.875;
        }
        // Black-body-ish: soot red, orange, amber, white-hot
        vec3 ramp(float h) {
            vec3 c = mix(vec3(0.30, 0.03, 0.0), vec3(1.0, 0.20, 0.02), smoothstep(0.05, 0.35, h));
            c = mix(c, vec3(1.0, 0.55, 0.10), smoothstep(0.30, 0.65, h));
            return mix(c, vec3(1.0, 0.90, 0.58), smoothstep(0.65, 1.05, h));
        }
        void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float seed = vData.z * 31.7;
            vec4 o = vec4(0.0);
            if (vData.x < 0.5) {
                // A wide one is a hedge of tongues, each as high as it happens to be
                float wide = vData.y, tongue = wide > 0.0 ? 0.3 + 0.95 * fbm(vec2(p.x * (1.0 + wide) * 1.5 + seed, uTime * 0.8 + seed)) : 1.0;
                float y = vUv.y / tongue;
                if (wide > 0.0) p.x *= 1.0 + wide;
                float t = uTime * 1.6 + seed;
                float n = fbm(vec2(p.x * 1.8 + seed, y * 1.6 - t));
                float n2 = fbm(vec2(p.x * 3.4 - seed, y * 2.4 - t * 1.7));
                float sway = (n - 0.5) * 1.1 * y;
                float w = mix(0.60, 0.06, pow(y, 0.75));
                float body = wide > 0.0 ? 1.0 - smoothstep(0.5, 1.0, abs(p.x + sway) / (1.0 + wide) + y * 0.22) : 1.0 - smoothstep(0.25, 1.0, abs(p.x + sway) / w);
                body *= smoothstep(0.0, wide > 0.0 ? 0.55 : 0.14, y) * (1.0 - smoothstep(0.42, 0.98, y + (n2 - 0.5) * 0.7));
                float heat = body * (0.45 + n2 * 0.95) * (1.2 - y * 0.6);
                float a = smoothstep(0.05, 0.42, heat);
                o = vec4(ramp(heat * 0.82) * (0.75 + heat * 0.8) * a, a * 0.62);
                if (wide > 0.0) o = vec4(ramp(heat * 0.7) * (0.55 + heat * 0.55) * a, a * 0.7); // there are many of them, one behind the other
            } else if (vData.x < 1.5) {
                float t = vData.y;
                float n = fbm(p * 1.9 + seed + vec2(0.0, -t * 1.4));
                float n2 = fbm(p * 4.3 - seed + vec2(t, -t * 2.0));
                float d = length(p) + (n - 0.5) * 0.8 + (n2 - 0.5) * 0.3;
                float body = 1.0 - smoothstep(0.30, 0.82, d);
                // The ball burns from the outside in, then the smoke is eaten away
                float eat = smoothstep(0.30, 1.0, t);
                float mask = body * smoothstep(eat * 0.95 - 0.15, eat * 0.95 + 0.2, n * 0.65 + n2 * 0.35 + (1.0 - eat) * 0.35);
                float heat = mask * (1.35 - t * 1.75) + (n2 - 0.5) * 0.5 * mask;
                vec3 soot = mix(vec3(0.16, 0.13, 0.11), vec3(0.05, 0.045, 0.04), n2);
                float hot = smoothstep(0.04, 0.34, heat);
                vec3 col = mix(soot, ramp(heat) * (0.95 + 1.3 * max(0.0, heat)), hot);
                float a = mask * (1.0 - smoothstep(0.62, 1.0, t));
                o = vec4(col * a, a * mix(0.72, 0.6, hot));
            } else {
                float g = pow(max(0.0, 1.0 - length(p)), 2.4);
                o = vec4(vec3(1.0, 0.50, 0.16) * g * vData.y, 0.0);
            }
            if (o.r + o.g + o.b + o.a < 0.004) discard;
            gl_FragColor = o;
            #include <colorspace_fragment>
        }
    `,
});

const idHash = (id: string) => {
    let h = 7;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return (h % 1000) / 1000;
};

// `lift` answers how much higher than its nominal altitude something at a field
// position has to be drawn, so a blast on a hill does not go off inside it.
/** `douse` says how much of a blast is fire: over a river little of it (the rest is water, Water.tsx) */
export const FireLayer = ({ particles, lift, douse }: { particles: Particle[], lift: (x: number, z: number, alt: number) => number, douse: (p: Particle) => number }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    const geo = useMemo(() => {
        const g = new THREE.PlaneGeometry(1, 1);
        g.setAttribute('aData', new THREE.InstancedBufferAttribute(new Float32Array(MAX_FIRE * 4), 4));
        return g;
    }, []);
    useEffect(() => () => geo.dispose(), [geo]);
    const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), x: new THREE.Vector3() }), []);
    useEffect(() => () => { JETS.clear(); }, []); // the clock of the next battle starts at nought

    useFrame(({ clock }) => {
        const mesh = ref.current;
        if (!mesh) return;
        const time = clock.elapsedTime;
        fireMaterial.uniforms.uTime.value = time;
        const data = geo.getAttribute('aData') as THREE.InstancedBufferAttribute;
        let n = 0;
        const put = (x: number, y: number, z: number, s: number, kind: number, progress: number, seed: number) => {
            if (n >= MAX_FIRE) return;
            tmp.m.makeScale(s, s, s).setPosition(x, y, z);
            mesh.setMatrixAt(n, tmp.m);
            data.setXYZW(n, kind, progress, seed, 0);
            n++;
        };

        // Glows first: they are the light the fire throws, everything else sits on top
        for (const a of ANCHORS) {
            const e = a.obj.matrixWorld.elements, size = heatOf(a);
            if (size < 0.4) continue;
            const flick = 0.75 + 0.25 * Math.sin(time * 11 + a.seed * 40) * Math.sin(time * 7.3 + a.seed * 9);
            put(e[12], e[13] + size * 0.4, e[14], size * 4.2, KIND_GLOW, 0.17 * flick, a.seed);
        }
        for (const p of particles) {
            if (!p.isFireball) continue;
            const t = 1 - Math.max(0, p.life) / FIREBALL_LIFE;
            const flash = Math.max(0, 1 - t * 2.2);
            if (flash > 0) put(p.position.x, (p.alt ?? 8) + p.size * 0.3 + lift(p.position.x, p.position.y, p.alt ?? 8), p.position.y, p.size * 6.5 * douse(p), KIND_GLOW, 1.2 * flash * flash, 0);
        }

        const streak = (p: THREE.Vector3, along: THREE.Vector3, long: number, wide: number, progress: number, seed: number) => {
            if (n >= MAX_FIRE) return;
            const l = along.length() || 1;
            tmp.m.identity().setPosition(p);
            tmp.m.elements[0] = along.x / l * long; tmp.m.elements[1] = along.y / l * long; tmp.m.elements[2] = along.z / l * long;
            mesh.setMatrixAt(n, tmp.m);
            data.setXYZW(n, KIND_BALL, progress, seed, wide);
            n++;
        };
        for (const j of JETS) {
            const e = j.nozzle.matrixWorld.elements;
            if (j.reach > 0) {
                // As many as are due since the last picture, each with its own age
                j.last = Math.max(j.last, time - 0.12);
                const level = Math.hypot(e[8], e[10]) || 1;
                for (; j.last < time; j.last += 1 / JET_RATE) {
                    const far = j.reach * (0.94 + 0.12 * Math.random()), aside = (Math.random() - 0.5) * 0.09;
                    const dx = (e[8] - e[10] * aside) / level * far, dz = (e[10] + e[8] * aside) / level * far;
                    const from = new THREE.Vector3(e[12], e[13], e[14]);
                    j.gushes.push({ at: j.last, from, way: new THREE.Vector3(dx, 5 + lift(from.x + dx, from.z + dz, 5) - from.y, dz), seed: Math.random() });
                }
                put(e[12], e[13], e[14], 18, KIND_GLOW, 0.22, 0);
                put(e[12] + e[8] / level * j.reach * 0.8, e[13], e[14] + e[10] / level * j.reach * 0.8, 70, KIND_GLOW, 0.26 + 0.06 * Math.sin(time * 23), 0);
            } else j.last = time;
            j.gushes = j.gushes.filter(g => {
                const far = Math.hypot(g.way.x, g.way.z), fly = far / JET_SPEED, k = (time - g.at) / fly, burn = (time - g.at - fly) / JET_SPLASH;
                if (burn >= 1 || k < 0) return burn < 1;
                const u = Math.min(1, k), sag = far * 0.07;
                tmp.p.copy(g.from).addScaledVector(g.way, u); tmp.p.y += sag * 4 * u * (1 - u);
                tmp.x.copy(g.way); tmp.x.y += sag * 4 * (1 - 2 * u);
                if (burn < 0) { const wide = (3.2 + 12 * Math.pow(u, 1.25)) * (0.75 + 0.5 * g.seed); streak(tmp.p, tmp.x, Math.max(16, wide * 1.45), wide, 0.2 + 0.3 * u + 0.12 * g.seed, g.seed); }
                else { tmp.p.y += 9 * burn; const wide = (15.2 + 9 * burn) * (0.75 + 0.5 * g.seed); streak(tmp.p, tmp.x, wide * (1.45 - 0.45 * burn), wide, 0.5 + 0.12 * g.seed + 0.36 * burn, g.seed); }
                return true;
            });
            if (j.shut && !j.gushes.length) JETS.delete(j);
        }

        for (const a of ANCHORS) {
            const e = a.obj.matrixWorld.elements, size = heatOf(a);
            if (size < 0.4) continue;
            put(e[12], e[13], e[14], size * 2.2, KIND_FLAME, a.obj.userData.wide ?? 0, a.seed);
            put(e[12] + size * 0.32, e[13], e[14] + size * 0.2, size * 1.5, KIND_FLAME, 0, (a.seed + 0.41) % 1);
        }

        for (const p of particles) {
            if (!p.isFireball) continue;
            const t = 1 - Math.max(0, p.life) / FIREBALL_LIFE;
            const seed = idHash(p.id), some = douse(p), big = p.size * some;
            if (some < 0.1) continue;
            // Four lobes on a rising cluster: a single quad reads as a decal
            const grow = 1 - Math.pow(1 - Math.min(1, t * 1.5), 3);
            const base = (p.alt ?? 8) + lift(p.position.x, p.position.y, p.alt ?? 8);
            for (let i = 0; i < 4; i++) {
                const ang = seed * 6.28 + i * 1.9;
                const r = i === 0 ? 0 : big * 0.42 * grow;
                const lag = Math.min(1, Math.max(0, t * 1.12 - i * 0.04));
                put(p.position.x + Math.cos(ang) * r, base + big * (0.25 + 0.55 * t) + (i % 2) * big * 0.22, p.position.y + Math.sin(ang) * r * 0.7,
                    big * (i === 0 ? 2.5 : 1.8) * (0.35 + 0.75 * grow), KIND_BALL, lag, (seed + i * 0.29) % 1);
            }
        }

        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        data.needsUpdate = true;
    });

    return <instancedMesh ref={ref} name="fire" args={[geo, fireMaterial, MAX_FIRE]} frustumCulled={false} renderOrder={5} />;
};
