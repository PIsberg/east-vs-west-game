// @lat: [[lat.md/battle-systems#Battle systems#The forces of nature]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, TerrainObject, Unit } from '../types';
import { CANVAS_HEIGHT, HORIZON_Y, SIM_MS_PER_TICK } from '../constants';
import { shadesOf } from '../lunar';
import { MOOD } from './Weather';
import { BOMB_FLIGHT, FLARE_SWEEP, FORCE_OF, Force, POOL_R, SNOW_FROM, SNOW_HALF, SNOW_TICKS, SNOW_TO, SLAM_R, TWISTER_R, WORM_R, flareAt, snowAt, twisterAt } from '../forces';
import { Flame } from './FireFx';
import { lcg } from './groundTexture';
import { Kit } from './kit';
import { FURY, VOLCANO } from './Lava';

// What the forces of nature (forces.ts) look like. Each map mounts the one it
// has and keeps it mounted, out of sight while nothing happens, so the first
// one costs no shader compile. Everything here reads the engine's refs and
// writes nothing back; the moment is the sim's tick, so a pause stops it too.

type Props = { forceRef: React.MutableRefObject<Force | null>; tickRef: React.MutableRefObject<number>; units: Unit[]; terrain: TerrainObject[]; lift: (x: number, z: number) => number };
const HIDE = new THREE.Matrix4().makeTranslation(0, -900, 0);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };

// Drawn a few frames at the start with nothing to show, then only when it is on
const useStage = (forceRef: Props['forceRef'], tickRef: Props['tickRef'], after: number) => {
    const root = useRef<THREE.Group>(null!), last = useRef<Force | null>(null), warm = useRef(0);
    /** The force at work, or the one that just left (its `end` says when) */
    const look = () => {
        if (forceRef.current) last.current = forceRef.current;
        else if (last.current && tickRef.current > last.current.end + after) last.current = null;
        root.current.visible = !!last.current || warm.current++ < 4;
        return last.current;
    };
    return { root, look };
};

// ── Warning rings: the outer one is the reach of the blow, the inner one closes on it ─────

const MAX_RINGS = 24;
const GEO_RING = new THREE.RingGeometry(0.9, 1, 44).rotateX(-Math.PI / 2);
const GEO_THIN = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2);
const Rings = ({ forceRef, tickRef, lift, r, lead }: Props & { r: number, lead: number }) => {
    const rings = useRef<THREE.InstancedMesh>(null!), fills = useRef<THREE.InstancedMesh>(null!);
    const m = useMemo(() => new THREE.Matrix4(), []);
    useFrame(() => {
        const tick = tickRef.current, spots = forceRef.current?.spots ?? [];
        let n = 0;
        for (const s of spots) {
            const left = s.at - tick;
            if (left > lead || n + 2 > MAX_RINGS) continue;
            const y = Math.max(lift(s.x, s.y), lift(s.x - r * 0.7, s.y), lift(s.x + r * 0.7, s.y), lift(s.x, s.y - r * 0.7), lift(s.x, s.y + r * 0.7)) + 1.6;
            const put = (mesh: THREE.InstancedMesh, i: number, k: number, dy: number) => mesh.setMatrixAt(i, m.makeScale(k, 1, k).setPosition(s.x, y + dy, s.y));
            put(fills.current, n / 2, r * (0.92 + 0.05 * Math.sin(tick * 0.35)), 0);
            put(rings.current, n++, r, 0.2);
            put(rings.current, n++, r * clamp01(left / lead), 0.3);
        }
        rings.current.count = n; fills.current.count = n / 2;
        rings.current.instanceMatrix.needsUpdate = fills.current.instanceMatrix.needsUpdate = true;
    });
    return (
        <>
            <instancedMesh ref={rings} name="force-rings" args={[GEO_RING, undefined, MAX_RINGS]} frustumCulled={false} renderOrder={3}>
                <meshBasicMaterial color="#ff4a26" transparent opacity={0.95} depthWrite={false} toneMapped={false} fog={false} />
            </instancedMesh>
            <instancedMesh ref={fills} args={[GEO_THIN, undefined, MAX_RINGS / 2]} frustumCulled={false} renderOrder={2}>
                <meshBasicMaterial color="#d61f0c" transparent opacity={0.24} depthWrite={false} fog={false} />
            </instancedMesh>
        </>
    );
};

const NOISE = `
    float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
`;

// ── Twister ─────────────────────────────────────────────────────────────────

const FUNNEL_H = 300;
const funnelMaterial = (inner: boolean) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uDrop: { value: 1 }, uInner: { value: inner ? 1 : 0 } },
    vertexShader: `
        uniform float uTime, uDrop, uInner; varying vec2 vUv; varying float vUp; varying float vRim;
        void main() {
            vUv = uv; vUp = uv.y;
            float up = uv.y, r = mix(9.0, 118.0, pow(up, 1.9)) * (uInner > 0.5 ? 0.62 : 1.0);
            r += 26.0 * exp(-up * 16.0);
            vec3 p = vec3(position.x * r, up * ${FUNNEL_H}.0, position.z * r);
            // It leans and snakes, less where it touches down
            p.x += (sin(up * 4.2 - uTime * 1.7) * 17.0 + sin(up * 9.0 + uTime * 2.3) * 5.0) * up + up * up * 34.0;
            p.z += cos(up * 3.6 - uTime * 1.3) * 12.0 * up - up * up * 46.0;
            p.y = mix(${FUNNEL_H}.0, p.y, uDrop) ;
            vec3 n = normalize(normalMatrix * vec3(position.x, 0.25, position.z));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vRim = abs(dot(n, normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: `
        uniform float uTime, uShow, uInner; varying vec2 vUv; varying float vUp; varying float vRim;
        ${NOISE}
        void main() {
            // Noise read round a circle, so there is no seam; the bands wind upward
            float a = vUv.x * 6.28318 + vUp * 9.0 - uTime * (5.2 - 2.6 * vUp);
            vec2 o = vec2(cos(a), sin(a));
            float s = fn(o * 1.6 + vec2(vUp * 11.0 - uTime * 0.6, vUp * 5.0)) * 0.55 + fn(o * 4.2 + vec2(vUp * 26.0, uTime * 0.9)) * 0.45;
            s = smoothstep(0.22, 0.78, s);
            vec3 dust = mix(vec3(0.115, 0.088, 0.062), vec3(0.19, 0.18, 0.175), vUp);
            vec3 c = mix(dust * 0.42, dust * 1.75, s);
            float alpha = (0.42 + 0.6 * s) * smoothstep(0.02, 0.5, vRim) * smoothstep(1.0, 0.62, vUp);
            alpha = mix(alpha, alpha * 0.8, uInner) + 0.35 * exp(-vUp * 22.0) * s;
            gl_FragColor = vec4(c, clamp(alpha, 0.0, 0.94) * uShow);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
const DEBRIS = 64, TRACK = 7;
const Twister = (p: Props) => {
    const { forceRef, tickRef, lift } = p;
    const { root, look } = useStage(forceRef, tickRef, 0);
    const funnel = useRef<THREE.Group>(null!), debris = useRef<THREE.InstancedMesh>(null!), track = useRef<THREE.InstancedMesh>(null!);
    const made = useMemo(() => {
        const rnd = lcg(7411);
        return {
            geo: new THREE.CylinderGeometry(1, 1, 1, 40, 30, true).translate(0, 0.5, 0),
            outer: funnelMaterial(false), inner: funnelMaterial(true), m: new THREE.Object3D(),
            bits: Array.from({ length: DEBRIS }, () => ({ up: rnd() ** 1.6, a: rnd() * 6.28, v: 0.7 + rnd() * 0.6, k: 0.7 + rnd() * 1.6, r: 0.85 + rnd() * 0.7, climb: 0.25 + rnd() * 0.5 })),
        };
    }, []);
    useEffect(() => () => { made.geo.dispose(); made.outer.dispose(); made.inner.dispose(); }, [made]);
    useFrame(() => {
        const f = look(), tick = tickRef.current;
        if (!f) return;
        const t = tick / 75, show = ease((tick - f.born) / 260) * ease((f.end - tick) / 150), drop = ease((tick - f.born - 120) / 420);
        const at = twisterAt(f, Math.max(tick, f.live));
        funnel.current.position.set(at.x, lift(at.x, at.y), at.y);
        for (const mat of [made.outer, made.inner]) { mat.uniforms.uTime.value = t; mat.uniforms.uShow.value = show; mat.uniforms.uDrop.value = drop; }
        const d = made.m;
        made.bits.forEach((b, i) => {
            const up = (b.up + t * b.climb * 0.35) % 1, r = (12 + 74 * up ** 1.7) * b.r + 12 * Math.exp(-up * 14), a = b.a + t * 7.5 * b.v / (0.6 + up * 1.8);
            if (drop < 0.95) d.position.set(0, -900, 0);
            else d.position.set(Math.cos(a) * r + (Math.sin(up * 4.2 - t * 1.7) * 17) * up + up * up * 34, 3 + up * 190, Math.sin(a) * r - up * up * 46);
            d.rotation.set(a * 2.1, a, b.a * 3); d.scale.setScalar(b.k * show); d.updateMatrix();
            debris.current.setMatrixAt(i, d.matrix);
        });
        debris.current.instanceMatrix.needsUpdate = true;
        // Where it is headed, for the next three seconds
        for (let i = 0; i < TRACK; i++) {
            const q = twisterAt(f, Math.max(tick, f.live) + 44 * (i + 1)), on = q.y > HORIZON_Y - 10 && q.y < CANVAS_HEIGHT + 10;
            const k = on ? (TWISTER_R * (0.42 - i * 0.045)) * (0.94 + 0.08 * Math.sin(tick * 0.2 - i)) : 0;
            d.position.set(q.x, on ? lift(q.x, q.y) + 1.6 : -900, q.y); d.rotation.set(0, 0, 0); d.scale.set(k, 1, k); d.updateMatrix();
            track.current.setMatrixAt(i, d.matrix);
        }
        track.current.instanceMatrix.needsUpdate = true;
    });
    return (
        <group ref={root} name="twister">
            <group ref={funnel} position={[0, -900, 0]}>
                <mesh geometry={made.geo} material={made.inner} frustumCulled={false} renderOrder={6} />
                <mesh geometry={made.geo} material={made.outer} frustumCulled={false} renderOrder={7} />
                <instancedMesh ref={debris} args={[undefined, undefined, DEBRIS]} frustumCulled={false}>
                    <boxGeometry args={[3.2, 0.7, 1.4]} />
                    <meshStandardMaterial color="#5b4630" roughness={1} />
                </instancedMesh>
            </group>
            <instancedMesh ref={track} args={[GEO_RING, undefined, TRACK]} frustumCulled={false} renderOrder={3}>
                <meshBasicMaterial color="#ff4a26" transparent opacity={0.75} depthWrite={false} toneMapped={false} fog={false} />
            </instancedMesh>
        </group>
    );
};

// ── Avalanche ───────────────────────────────────────────────────────────────

const COLS = 14, ROWS = 34, BILLOWS = 90, MOUNDS = 60;
const slopeMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uWarn: { value: 0 }, uFront: { value: 0 }, uLeft: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying float vZ; void main() { vUv = uv; vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime, uWarn, uFront, uLeft; varying vec2 vUv; varying float vZ;
        ${NOISE}
        void main() {
            float side = min(vUv.x, 1.0 - vUv.x) * ${(SNOW_HALF * 2).toFixed(1)};
            // Chevrons running down the slope while it is still coming
            float chev = step(0.5, fract((vZ - abs(vUv.x - 0.5) * 60.0) / 34.0 - uTime * 0.9));
            float mark = uWarn * (0.13 + 0.3 * chev) + uWarn * 0.6 * smoothstep(3.4, 1.4, side);
            // What it leaves lying
            float lumps = fn(vec2(vUv.x * 17.0, vZ * 0.085)) * 0.65 + fn(vec2(vUv.x * 46.0, vZ * 0.24)) * 0.35;
            float snow = smoothstep(uFront, uFront - 14.0, vZ) * smoothstep(1.0, 20.0, side + 16.0 * (lumps - 0.5)) * smoothstep(${(SNOW_FROM - 28).toFixed(1)}, ${(SNOW_FROM + 40).toFixed(1)}, vZ + 34.0 * (lumps - 0.5)) * smoothstep(0.0, 0.25, uLeft - (1.0 - lumps) * 0.5);
            vec3 c = mix(vec3(0.60, 0.68, 0.79) * (0.62 + 0.5 * lumps), vec3(0.86, 0.10, 0.04), uWarn > 0.0 ? 1.0 - snow : 0.0);
            gl_FragColor = vec4(c, max(mark * (1.0 - snow), snow * 0.96));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
const Avalanche = (p: Props) => {
    const { forceRef, tickRef, units, lift } = p;
    const { root, look } = useStage(forceRef, tickRef, 2300);
    const slope = useRef<THREE.Mesh>(null!), roll = useRef<THREE.InstancedMesh>(null!), mounds = useRef<THREE.InstancedMesh>(null!);
    const laid = useRef<Force | null>(null);
    const made = useMemo(() => {
        const rnd = lcg(5120);
        return {
            geo: new THREE.PlaneGeometry(SNOW_HALF * 2, SNOW_TO - SNOW_FROM + 60, COLS, ROWS).rotateX(-Math.PI / 2), mat: slopeMaterial(), d: new THREE.Object3D(),
            lumps: Array.from({ length: BILLOWS }, () => ({ x: rnd() * 2 - 1, back: rnd() ** 1.5, r: 7 + rnd() * 13, spin: rnd() * 6, w: 2 + rnd() * 3 })),
        };
    }, []);
    useEffect(() => () => { made.geo.dispose(); made.mat.dispose(); }, [made]);
    useFrame(() => {
        const f = look(), tick = tickRef.current, d = made.d;
        // Whoever is up to the neck in it
        let n = 0;
        for (const u of units) {
            const left = (u.downUntil ?? 0) / SIM_MS_PER_TICK - tick;
            if (left <= 0 || n >= MOUNDS) continue;
            const k = u.width * 0.62 * (0.55 + 0.45 * ease(left / 90));
            d.position.set(u.position.x, lift(u.position.x, u.position.y) + k * 0.1, u.position.y); d.rotation.set(0, u.position.x, 0); d.scale.set(k * 1.25, k * 0.75, k); d.updateMatrix();
            mounds.current.setMatrixAt(n++, d.matrix);
        }
        mounds.current.count = n; mounds.current.instanceMatrix.needsUpdate = true;
        if (!f) return;
        if (laid.current !== f) { // lay the sheet over this stretch of ground
            laid.current = f;
            const pos = made.geo.getAttribute('position') as THREE.BufferAttribute;
            for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
                const x = f.a + (c / COLS - 0.5) * SNOW_HALF * 2, z = SNOW_FROM - 30 + (r / ROWS) * (SNOW_TO - SNOW_FROM + 60);
                pos.setXYZ(r * (COLS + 1) + c, x, (z < HORIZON_Y - 20 ? 0 : lift(x, z)) + 1.3, z);
            }
            pos.needsUpdate = true;
        }
        const front = snowAt(f, tick), rolling = tick >= f.live - 40 && tick < f.live + SNOW_TICKS + 50;
        const u = made.mat.uniforms;
        u.uTime.value = tick / 75;
        u.uWarn.value = tick < f.live ? (0.75 + 0.25 * Math.sin(tick * 0.16)) * ease((tick - f.born) / 60) : 0;
        u.uFront.value = tick < f.live ? -999 : front;
        u.uLeft.value = 1.5 * clamp01((f.end + 2300 - tick) / 1500);
        const spent = clamp01((tick - f.live - SNOW_TICKS) / 50);
        made.lumps.forEach((l, i) => {
            if (!rolling) { roll.current.setMatrixAt(i, HIDE); return; }
            const z = front - 6 - l.back * 72 + (1 - Math.abs(l.x)) * 16 - (tick < f.live ? (f.live - tick) * 3 : 0), x = f.a + l.x * (SNOW_HALF + 4);
            const bob = Math.abs(Math.sin(tick * 0.09 * l.w + l.spin)), k = l.r * (1.25 - 0.7 * l.back) * (1 - spent);
            d.position.set(x, (z < HORIZON_Y ? 0 : lift(x, z)) + k * 0.35 + bob * 13 * (1 - l.back), z);
            d.rotation.set(tick * 0.11 + l.spin, l.spin, 0); d.scale.set(k, k * 0.85, k); d.updateMatrix();
            roll.current.setMatrixAt(i, d.matrix);
        });
        roll.current.instanceMatrix.needsUpdate = true;
    });
    return (
        <group ref={root} name="avalanche">
            <mesh ref={slope} geometry={made.geo} material={made.mat} frustumCulled={false} renderOrder={1} />
            <instancedMesh ref={roll} args={[undefined, undefined, BILLOWS]} frustumCulled={false} castShadow>
                <icosahedronGeometry args={[1, 1]} />
                <meshStandardMaterial color="#e6edf6" roughness={1} emissive="#9fb4cc" emissiveIntensity={0.12} />
            </instancedMesh>
            <instancedMesh ref={mounds} args={[undefined, undefined, MOUNDS]} frustumCulled={false} castShadow>
                <icosahedronGeometry args={[1, 1]} />
                <meshStandardMaterial color="#eef4fb" roughness={1} flatShading />
            </instancedMesh>
        </group>
    );
};

// ── Gas main ────────────────────────────────────────────────────────────────

const Gas = (p: Props) => {
    const { forceRef, tickRef, lift } = p;
    const { root, look } = useStage(forceRef, tickRef, 0);
    const leaks = useRef<(THREE.Group | null)[]>([]);
    useFrame(() => {
        const f = look(), tick = tickRef.current;
        leaks.current.forEach((g, i) => {
            const s = f?.spots[i];
            if (s && s.at - tick < 400) g?.position.set(s.x, lift(s.x, s.y), s.y); else g?.position.set(0, -900, 0);
        });
    });
    return (
        <group ref={root} name="gas-main">
            {Array.from({ length: 9 }, (_, i) => <group key={i} ref={el => { leaks.current[i] = el; }} position={[0, -900, 0]}><Flame size={13} /></group>)}
            <Rings {...p} r={40} lead={600} />
        </group>
    );
};

// ── Sandworm ────────────────────────────────────────────────────────────────

const wormRing = () => new Kit()
    .add(new THREE.CylinderGeometry(1, 1.06, 0.62, 16), '#8a5f3c', [0, 0, 0]).add(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 16), '#a87a50', [0, 0.32, 0])
    .add(new THREE.ConeGeometry(0.13, 0.5, 5), '#4a301d', [0, 0.3, 1.12], [1.1, 0, 0]).add(new THREE.ConeGeometry(0.13, 0.5, 5), '#4a301d', [0.97, 0.3, -0.56], [-0.55, 0, -0.95]).add(new THREE.ConeGeometry(0.13, 0.5, 5), '#4a301d', [-0.97, 0.3, -0.56], [-0.55, 0, 0.95])
    .done();
const wormHead = () => {
    const k = new Kit().add(new THREE.CylinderGeometry(1.32, 1, 0.9, 16, 1, true), '#8a5f3c', [0, 0, 0]).add(new THREE.CylinderGeometry(1.2, 0.5, 0.9, 16, 1, true), '#7a1f1a', [0, 0.02, 0]).add(new THREE.CircleGeometry(0.62, 14), '#2a0806', [0, -0.3, 0], [-Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) { // three petals of jaw
        const a = i / 3 * Math.PI * 2;
        k.add(new THREE.ConeGeometry(0.85, 1.7, 7, 1).scale(1, 1, 0.34), '#9b6d45', [Math.sin(a) * 1.32, 1, Math.cos(a) * 1.32], [0.42 * Math.cos(a), 0, -0.42 * Math.sin(a)]);
    }
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 15; i++) {
        const a = (i + ring * 0.5) / 15 * Math.PI * 2, r = ring ? 0.88 : 1.16;
        k.add(new THREE.ConeGeometry(0.075, 0.5, 4), '#f3e6cd', [Math.sin(a) * r, 0.42 - ring * 0.24, Math.cos(a) * r], [-0.6 * Math.cos(a), 0, 0.6 * Math.sin(a)]);
    }
    return k.done();
};
const RINGS = 17, BREACH = 150, WORM_SIZE = 15;
const Worm = (p: Props) => {
    const { forceRef, tickRef, lift } = p;
    const { root, look } = useStage(forceRef, tickRef, 160);
    const body = useRef<THREE.InstancedMesh>(null!), head = useRef<THREE.Mesh>(null!), humps = useRef<THREE.InstancedMesh>(null!);
    const made = useMemo(() => ({ ring: wormRing(), head: wormHead(), d: new THREE.Object3D(), up: new THREE.Vector3(0, 1, 0), dir: new THREE.Vector3(), trail: [] as { x: number; y: number }[] }), []);
    useEffect(() => () => { made.ring.dispose(); made.head.dispose(); }, [made]);
    useFrame(() => {
        const f = look(), tick = tickRef.current, d = made.d;
        if (!f) { made.trail.length = 0; return; }
        const s = f.last, since = s ? tick - s.at : 1e9, out = since >= 0 && since < BREACH;
        // The breach: straight up through the prey, over, and down again
        const turn = s ? s.x * 0.37 + s.y : 0, cx = Math.cos(turn), cz = Math.sin(turn), LONG = 96, HIGH = 104;
        const at = (q: number, v: THREE.Vector3) => { const h = HIGH * (1 - (2 * q - 1) ** 2) - 34; return v.set(s!.x + cx * LONG * q * q, h, s!.y + cz * LONG * q * q * 0.6); };
        const lead = since / BREACH * 1.75;
        for (let i = -1; i < RINGS; i++) {
            const q = lead - (i + 1) * 0.044, obj = i < 0 ? head.current : d;
            if (!out || q < -0.05 || q > 1.04) { if (i < 0) obj.position.set(0, -900, 0); else body.current.setMatrixAt(i, HIDE); continue; }
            at(q, obj.position); at(q + 0.02, made.dir).sub(obj.position).normalize();
            obj.position.y += lift(s!.x, s!.y);
            obj.quaternion.setFromUnitVectors(made.up, made.dir);
            const k = WORM_SIZE * (i < 0 ? 1.02 : 1.05 - 0.7 * (Math.max(0, i) / RINGS) ** 2);
            obj.scale.set(k, WORM_SIZE, k);
            if (i >= 0) { d.updateMatrix(); body.current.setMatrixAt(i, d.matrix); }
        }
        body.current.instanceMatrix.needsUpdate = true;
        // On the hunt: sand heaped up over its back
        const under = tick > f.born + 150 && tick < f.end - 60 && !(out && since < 90);
        const t0 = made.trail[0];
        if (!t0 || Math.hypot(t0.x - f.x, t0.y - f.y) > 5) { made.trail.unshift({ x: f.x, y: f.y }); made.trail.length = Math.min(made.trail.length, 9); }
        for (let i = 0; i < 9; i++) {
            const q = made.trail[i];
            if (!under || !q) { humps.current.setMatrixAt(i, HIDE); continue; }
            const k = (15 - i * 1.3) * (0.85 + 0.15 * Math.sin(tick * 0.2 - i));
            d.position.set(q.x, lift(q.x, q.y) - k * 0.3, q.y); d.rotation.set(0, i, 0); d.scale.set(k, k * 0.72, k); d.updateMatrix();
            humps.current.setMatrixAt(i, d.matrix);
        }
        humps.current.instanceMatrix.needsUpdate = true;
    });
    return (
        <group ref={root} name="worm">
            <mesh ref={head} geometry={made.head} position={[0, -900, 0]} castShadow frustumCulled={false}><meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} /></mesh>
            <instancedMesh ref={body} args={[made.ring, undefined, RINGS]} castShadow receiveShadow frustumCulled={false}><meshStandardMaterial vertexColors roughness={0.9} /></instancedMesh>
            <instancedMesh ref={humps} args={[undefined, undefined, 9]} castShadow receiveShadow frustumCulled={false}>
                <icosahedronGeometry args={[1, 2]} />
                <meshStandardMaterial color="#c99b62" roughness={1} />
            </instancedMesh>
            <Rings {...p} r={WORM_R} lead={85} />
        </group>
    );
};

// ── Kraken ──────────────────────────────────────────────────────────────────

const ARMS = 7, JOINTS = 30;
const krakenHead = () => {
    const k = new Kit().add(new THREE.SphereGeometry(1, 20, 16).scale(1, 1.35, 1.05), '#8c2f3f', [0, 0.75, -0.25], [-0.45, 0, 0]).add(new THREE.SphereGeometry(0.86, 16, 10).scale(1.1, 0.62, 1), '#a3424d', [0, 0.1, 0.25]);
    for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.27, 12, 10), '#f6d35b', [s * 0.62, 0.5, 0.72]).add(new THREE.SphereGeometry(0.13, 8, 8).scale(0.6, 1.5, 1), '#140a08', [s * 0.68, 0.5, 0.94]).add(new THREE.SphereGeometry(0.33, 10, 8).scale(1, 0.42, 1), '#6b2031', [s * 0.62, 0.74, 0.7], [0.2, 0, s * -0.35]);
    for (let i = 0; i < 11; i++) k.ball(0.1 + (i * 7 % 5) * 0.028, '#6f2435', [Math.sin(i * 2.4) * 0.72, 1.15 + Math.cos(i * 1.7) * 0.5, -0.4 + Math.cos(i * 2.4) * 0.6]);
    return k.done();
};
const jointGeo = () => new Kit().add(new THREE.SphereGeometry(1, 10, 8), '#98384a', [0, 0, 0]).add(new THREE.SphereGeometry(0.26, 6, 5).scale(1, 0.5, 1), '#e7b7a6', [0, 0, 0.84]).done();
const Kraken = (p: Props) => {
    const { forceRef, tickRef } = p;
    const { root, look } = useStage(forceRef, tickRef, 130);
    const head = useRef<THREE.Mesh>(null!), arms = useRef<THREE.InstancedMesh>(null!);
    const made = useMemo(() => ({ head: krakenHead(), joint: jointGeo(), d: new THREE.Object3D(), a: new THREE.Vector3(), b: new THREE.Vector3(), z: new THREE.Vector3(0, 1, 0) }), []);
    useEffect(() => () => { made.head.dispose(); made.joint.dispose(); }, [made]);
    useFrame(() => {
        const f = look(), tick = tickRef.current, { d, a, b } = made;
        if (!f) return;
        const up = ease((tick - f.live + 70) / 100) * (1 - ease((tick - f.end) / 110)), t = tick / 75, sink = (1 - up) * -95;
        const sore = f.hp > 0 ? 0 : 1;
        head.current.position.set(f.x, -7 + sink + Math.sin(t * 1.6) * 1.6, f.y);
        head.current.rotation.set(Math.sin(t * 1.1) * 0.06 - sore * 0.4, Math.sin(t * 0.5) * 0.35, Math.sin(t * 0.8) * 0.07);
        // The blow that is coming, or the one that has just landed
        const next = f.spots[0], fell = f.last && tick - f.last.at < 34 ? f.last : null, aim = next ?? fell;
        const swing = next ? 1 - (next.at - tick) / 75 : fell ? 1 + (tick - fell.at) / 34 : 0;
        const point = (arm: number, q: number, v: THREE.Vector3) => {
            const ang = Math.PI / 2 + 0.85 + arm / (ARMS - 1) * (Math.PI * 2 - 1.7) /* the face looks out through the gap */, sway = Math.sin(t * 1.4 + arm * 1.9 + q * 2.6) * q;
            const bx = Math.cos(ang) * 15, bz = Math.sin(ang) * 12;
            // At rest: out of the water in a curl
            let x = bx * (1 + 1.35 * q) + sway * 9, z = bz * (1 + 1.1 * q) + Math.cos(t * 1.1 + arm + q * 3) * q * 7, y = -12 + 78 * Math.sin(q * 1.75) * (0.62 + 0.12 * (arm * 5 % 4)) - 26 * q * q * q;
            if (arm === 0 && aim) { // the arm that strikes: up over the mark, and down on it
                const dx = aim.x - f.x, dz = aim.y - f.y, raise = swing < 0.86 ? ease(swing / 0.6) : 1 - ease((swing - 0.86) / 0.14), k = ease(Math.min(swing, 1) / 0.55) * (swing > 1 ? 1 - ease((swing - 1.4) / 0.6) : 1);
                const rx = bx * 0.4 * (1 - q) + dx * q * (0.82 + 0.18 * (1 - raise)), rz = bz * 0.4 * (1 - q) + dz * q * (0.82 + 0.18 * (1 - raise)), ry = -8 + (34 + 96 * raise) * Math.sin(Math.min(1, q * 1.05) * Math.PI * (0.98 - 0.42 * raise)) + 8 * q;
                x += (rx - x) * k; y += (ry - y) * k; z += (rz - z) * k;
            }
            return v.set(f.x + x, y + sink, f.y + z);
        };
        let n = 0;
        for (let arm = 0; arm < ARMS; arm++) for (let j = 0; j < JOINTS; j++) {
            const q = j / (JOINTS - 1);
            point(arm, q, a); point(arm, Math.min(1, q + 1 / JOINTS), b);
            d.position.copy(a); b.sub(a);
            const len = Math.max(3, b.length());
            d.quaternion.setFromUnitVectors(made.z, b.normalize());
            const r = 5.6 * (1 - 0.86 * q) + 0.5;
            d.scale.set(r, len * 1.1 + r * 0.55, r); d.updateMatrix();
            arms.current.setMatrixAt(n++, d.matrix);
        }
        arms.current.instanceMatrix.needsUpdate = true;
    });
    return (
        <group ref={root} name="kraken">
            <mesh ref={head} geometry={made.head} position={[0, -900, 0]} scale={20} castShadow frustumCulled={false}><meshStandardMaterial vertexColors roughness={0.38} /></mesh>
            <instancedMesh ref={arms} args={[made.joint, undefined, ARMS * JOINTS]} castShadow frustumCulled={false}><meshStandardMaterial vertexColors roughness={0.42} /></instancedMesh>
            <Rings {...p} r={SLAM_R} lead={75} />
        </group>
    );
};

// ── Eruption ────────────────────────────────────────────────────────────────

const POOLS = 12;
const poolMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'attribute float aHeat; varying vec2 vUv; varying float vHeat; varying vec2 vAt; void main() { vUv = uv; vHeat = aHeat; vAt = instanceMatrix[3].xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime; varying vec2 vUv; varying float vHeat; varying vec2 vAt;
        ${NOISE}
        void main() {
            vec2 q = (vUv - 0.5) * 2.0; float n = fn(q * 2.6 + vAt * 0.13 + uTime * 0.12), e = fn(q * 1.7 + vAt * 0.31);
            float inside = 1.0 - smoothstep(0.62, 0.92, length(q) + (e - 0.5) * 0.55);
            float heat = vHeat * (0.35 + 1.1 * pow(1.0 - abs(2.0 * n - 1.0), 3.0));
            vec3 c = mix(vec3(0.05, 0.03, 0.028), vec3(1.5, 0.22, 0.02), smoothstep(0.1, 0.5, heat));
            c = mix(c, vec3(2.8, 1.5, 0.35), smoothstep(0.6, 1.2, heat));
            gl_FragColor = vec4(c, inside * smoothstep(0.0, 0.1, vHeat));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
const Eruption = (p: Props & { crater: number }) => {
    const { forceRef, tickRef, lift, crater } = p;
    const { root, look } = useStage(forceRef, tickRef, 0);
    const bombs = useRef<(THREE.Group | null)[]>([]), pools = useRef<THREE.InstancedMesh>(null!);
    const made = useMemo(() => ({ geo: (() => { const g = new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2); g.setAttribute('aHeat', new THREE.InstancedBufferAttribute(new Float32Array(POOLS), 1)); return g; })(), mat: poolMaterial(), m: new THREE.Matrix4() }), []);
    useEffect(() => () => { made.geo.dispose(); made.mat.dispose(); FURY.level = 0; }, [made]);
    useFrame((_, dt) => {
        const f = look(), tick = tickRef.current;
        const fury = f ? ease((tick - f.born) / 380) * ease((f.end - tick) / 420) : 0;
        FURY.level += (fury - FURY.level) * Math.min(1, dt * 2.5);
        bombs.current.forEach((g, i) => {
            const s = f?.spots[i];
            if (!g) return;
            if (!s) { g.position.set(0, -900, 0); return; }
            const q = clamp01(1 - (s.at - tick) / BOMB_FLIGHT), x0 = crater, z0 = VOLCANO.z, y0 = VOLCANO.h;
            g.position.set(x0 + (s.x - x0) * q, y0 * (1 - q) + lift(s.x, s.y) * q + 250 * 4 * q * (1 - q) * 0.6, z0 + (s.y - z0) * q);
            g.rotation.set(tick * 0.09 + i, tick * 0.06, 0);
        });
        const heat = made.geo.getAttribute('aHeat') as THREE.InstancedBufferAttribute, live = f?.pools ?? [];
        for (let i = 0; i < POOLS; i++) {
            const s = live[i];
            pools.current.setMatrixAt(i, s ? made.m.makeScale(POOL_R * 1.25, 1, POOL_R * 1.25).setPosition(s.x, lift(s.x, s.y) + 1.4, s.y) : HIDE);
            heat.setX(i, s ? clamp01((s.at - tick) / 260) : 0);
        }
        heat.needsUpdate = pools.current.instanceMatrix.needsUpdate = true;
        made.mat.uniforms.uTime.value = tick / 75;
    });
    return (
        <group ref={root} name="eruption">
            {Array.from({ length: 4 }, (_, i) => (
                <group key={i} ref={el => { bombs.current[i] = el; }} position={[0, -900, 0]}>
                    <mesh castShadow frustumCulled={false}><icosahedronGeometry args={[6.5, 0]} /><meshStandardMaterial color="#2a1a14" emissive="#ff4a0c" emissiveIntensity={1.6} flatShading roughness={1} /></mesh>
                    <Flame size={26} />
                </group>
            ))}
            <instancedMesh ref={pools} args={[made.geo, made.mat, POOLS]} frustumCulled={false} renderOrder={1} />
            <Rings {...p} r={34} lead={BOMB_FLIGHT} />
        </group>
    );
};

// ── Solar flare ─────────────────────────────────────────────────────────────
// The light itself does most of it (MOOD.flare, Weather.tsx). What the player has
// to see is where an engine is safe: the shade, marked in blue from the warning on.

const MAX_SHADES = 72;
const Flare = (p: Props) => {
    const { forceRef, tickRef, terrain, lift } = p;
    const { root, look } = useStage(forceRef, tickRef, 0);
    const rims = useRef<THREE.InstancedMesh>(null!), pools = useRef<THREE.InstancedMesh>(null!), front = useRef<THREE.Mesh>(null!);
    const made = useMemo(() => ({ m: new THREE.Matrix4(), curtain: new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uShow: { value: 0 }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uShow, uTime; varying vec2 vUv; ${NOISE}
            void main() { float ray = fn(vec2(vUv.x * 60.0, uTime * 3.0)) * 0.6 + 0.4; float a = pow(1.0 - vUv.y, 2.6) * ray * smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
                gl_FragColor = vec4(vec3(1.6, 0.95, 0.35) * a * uShow, 1.0); }`,
    }) }), []);
    useEffect(() => () => { made.curtain.dispose(); MOOD.flare = 0; }, [made]);
    useFrame(() => {
        const f = look(), tick = tickRef.current;
        if (!f) { MOOD.flare = 0; return; }
        const on = tick >= f.live, warn = ease((tick - f.born) / 200);
        MOOD.flare = on ? (0.88 + 0.12 * Math.sin(tick * 0.13)) * ease((f.end - tick) / 90) : warn * (0.16 + 0.14 * Math.sin(tick * 0.09));
        const show = ease((f.end - tick) / 40) * warn, beat = on ? 1 : 0.94 + 0.06 * Math.sin(tick * 0.16);
        let n = 0;
        for (const s of shadesOf(terrain)) {
            if (n >= MAX_SHADES) break;
            const y = Math.max(lift(s.x, s.y), lift(s.x - s.r * 0.8, s.y), lift(s.x, s.y - s.r * 0.8), Math.min(9, lift(s.x + s.r * 0.6, s.y + s.r * 0.6))) + 1.5, r = s.r * show * beat;
            rims.current.setMatrixAt(n, made.m.makeScale(r, 1, r).setPosition(s.x, y + 0.2, s.y));
            pools.current.setMatrixAt(n++, made.m.makeScale(r, 1, r).setPosition(s.x, y, s.y));
        }
        rims.current.count = pools.current.count = n;
        rims.current.instanceMatrix.needsUpdate = pools.current.instanceMatrix.needsUpdate = true;
        front.current.visible = on && tick < f.live + FLARE_SWEEP;
        front.current.position.z = flareAt(f, tick);
        made.curtain.uniforms.uShow.value = 1; made.curtain.uniforms.uTime.value = tick / 75;
    });
    return (
        <group ref={root} name="flare">
            <instancedMesh ref={pools} args={[GEO_THIN, undefined, MAX_SHADES]} frustumCulled={false} renderOrder={2}><meshBasicMaterial color="#0b3a63" transparent opacity={0.42} depthWrite={false} fog={false} /></instancedMesh>
            <instancedMesh ref={rims} name="shades" args={[GEO_RING, undefined, MAX_SHADES]} frustumCulled={false} renderOrder={3}><meshBasicMaterial color="#6fd3ff" transparent opacity={0.9} depthWrite={false} toneMapped={false} fog={false} /></instancedMesh>
            <mesh ref={front} material={made.curtain} position={[400, 75, -900]} frustumCulled={false} renderOrder={8}><planeGeometry args={[1500, 150]} /></mesh>
        </group>
    );
};

export const Forces = ({ mapType, crater, ...p }: Props & { mapType: MapType, crater: number }) => {
    switch (FORCE_OF[mapType]) {
        case 'twister': return <Twister {...p} />;
        case 'gas': return <Gas {...p} />;
        case 'worm': return <Worm {...p} />;
        case 'kraken': return <Kraken {...p} />;
        case 'avalanche': return <Avalanche {...p} />;
        case 'flare': return <Flare {...p} />;
        case 'eruption': return <Eruption {...p} crater={crater} />;
    }
};
