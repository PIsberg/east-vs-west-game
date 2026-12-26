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
// Two ways in:
//   <Flame/>              an anchor. Mount it anywhere in the scene graph
//                         (roofline, wreck, treetop) and that spot burns.
//   Particle.isFireball   a one-shot blast, spawned by the engine.

interface FlameAnchor { obj: THREE.Object3D; size: number; seed: number; jet: number }
const ANCHORS = new Set<FlameAnchor>();
let anchorSeq = 0;

// jet > 0 turns the anchor into a flamethrower stream of that length, blown
// along the anchor's local +X.
export const Flame = ({ size = 10, jet = 0, position }: { size?: number, jet?: number, position?: [number, number, number] }) => {
    const ref = useRef<THREE.Group>(null!);
    useEffect(() => {
        const a: FlameAnchor = { obj: ref.current, size, jet, seed: (anchorSeq++ * 0.618034) % 1 };
        ANCHORS.add(a);
        return () => { ANCHORS.delete(a); };
    }, [size, jet]);
    return <group ref={ref} position={position} />;
};

const KIND_FLAME = 0, KIND_BALL = 1, KIND_GLOW = 2;
const MAX_FIRE = 512;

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
        attribute vec4 aData; // kind, progress/intensity, seed, unused
        varying vec2 vUv;
        varying vec4 vData;
        void main() {
            vUv = uv;
            vData = aData;
            vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float s = length(instanceMatrix[0].xyz);
            vec2 q = position.xy;
            if (aData.x < 0.5) q.y += 0.40; // a flame stands on its origin
            mv.xy += q * s;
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
                float y = vUv.y;
                float t = uTime * 1.6 + seed;
                float n = fbm(vec2(p.x * 1.8 + seed, y * 1.6 - t));
                float n2 = fbm(vec2(p.x * 3.4 - seed, y * 2.4 - t * 1.7));
                float sway = (n - 0.5) * 1.1 * y;
                float w = mix(0.60, 0.06, pow(y, 0.75));
                float body = 1.0 - smoothstep(0.25, 1.0, abs(p.x + sway) / w);
                body *= smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.42, 0.98, y + (n2 - 0.5) * 0.7));
                float heat = body * (0.45 + n2 * 0.95) * (1.2 - y * 0.6);
                float a = smoothstep(0.05, 0.42, heat);
                o = vec4(ramp(heat * 0.82) * (0.75 + heat * 0.8) * a, a * 0.62);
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
export const FireLayer = ({ particles, lift }: { particles: Particle[], lift: (x: number, z: number, alt: number) => number }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    const geo = useMemo(() => {
        const g = new THREE.PlaneGeometry(1, 1);
        g.setAttribute('aData', new THREE.InstancedBufferAttribute(new Float32Array(MAX_FIRE * 4), 4));
        return g;
    }, []);
    useEffect(() => () => geo.dispose(), [geo]);
    const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), x: new THREE.Vector3() }), []);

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
            const e = a.obj.matrixWorld.elements;
            const flick = 0.75 + 0.25 * Math.sin(time * 11 + a.seed * 40) * Math.sin(time * 7.3 + a.seed * 9);
            put(e[12], e[13] + a.size * 0.4, e[14], a.size * 4.2, KIND_GLOW, 0.17 * flick, a.seed);
        }
        for (const p of particles) {
            if (!p.isFireball) continue;
            const t = 1 - Math.max(0, p.life) / FIREBALL_LIFE;
            const flash = Math.max(0, 1 - t * 2.2);
            if (flash > 0) put(p.position.x, (p.alt ?? 8) + p.size * 0.3 + lift(p.position.x, p.position.y, p.alt ?? 8), p.position.y, p.size * 6.5, KIND_GLOW, 1.2 * flash * flash, 0);
        }

        for (const a of ANCHORS) {
            const e = a.obj.matrixWorld.elements;
            if (a.jet > 0) {
                // Flamethrower: five overlapping balls blown down the stream
                tmp.x.set(e[0], e[1], e[2]).normalize();
                for (let i = 0; i < 5; i++) {
                    const k = (time * 2.1 + a.seed + i / 5) % 1;
                    const d = k * a.jet;
                    put(e[12] + tmp.x.x * d, e[13] + tmp.x.y * d + k * 3, e[14] + tmp.x.z * d,
                        a.size * (0.5 + k * 2.1), KIND_BALL, 0.12 + k * 0.6, (a.seed + i * 0.37) % 1);
                }
                continue;
            }
            put(e[12], e[13], e[14], a.size * 2.2, KIND_FLAME, 0, a.seed);
            put(e[12] + a.size * 0.32, e[13], e[14] + a.size * 0.2, a.size * 1.5, KIND_FLAME, 0, (a.seed + 0.41) % 1);
        }

        for (const p of particles) {
            if (!p.isFireball) continue;
            const t = 1 - Math.max(0, p.life) / FIREBALL_LIFE;
            const seed = idHash(p.id);
            // Four lobes on a rising cluster: a single quad reads as a decal
            const grow = 1 - Math.pow(1 - Math.min(1, t * 1.5), 3);
            const base = (p.alt ?? 8) + lift(p.position.x, p.position.y, p.alt ?? 8);
            for (let i = 0; i < 4; i++) {
                const ang = seed * 6.28 + i * 1.9;
                const r = i === 0 ? 0 : p.size * 0.42 * grow;
                const lag = Math.min(1, Math.max(0, t * 1.12 - i * 0.04));
                put(p.position.x + Math.cos(ang) * r, base + p.size * (0.25 + 0.55 * t) + (i % 2) * p.size * 0.22, p.position.y + Math.sin(ang) * r * 0.7,
                    p.size * (i === 0 ? 2.5 : 1.8) * (0.35 + 0.75 * grow), KIND_BALL, lag, (seed + i * 0.29) % 1);
            }
        }

        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        data.needsUpdate = true;
    });

    return <instancedMesh ref={ref} args={[geo, fireMaterial, MAX_FIRE]} frustumCulled={false} renderOrder={5} />;
};
