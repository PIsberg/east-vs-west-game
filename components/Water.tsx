// @lat: [[lat.md/scenery#Scenery#The river]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Particle, Projectile, Unit, UnitType } from '../types';
import type { Channel } from '../utils/channels';
import { MOOD, WET } from './Weather';
import { TIDE } from './Lava';

// ── What runs in the river, and what it does when something goes into it ────
//
// The water is one flat ribbon at ground level. Its shader knows how far it is to the bank and so
// how deep it is there: in the shallows one sees the bed, seen at a slant as through water, in the
// middle the sky. The bank itself is land (River.tsx), and the line between them is worked out
// twice, there and here: `shoreline` in utils/relief.ts. Whoever changes one has to change both.
//
// Everything that touches it goes through `splash` and `ripple`: drops that fly and fall in the
// vertex shader and rings that widen and drift off with the current. Two draw calls, no particles.

/** How fast it runs, in px a second. The planks of a broken bridge go with it (Bridges.tsx) */
export const FLOW = 15;

export const LOOK: Partial<Record<MapType, { bed: string; deep: string; clear: [number, number, number] }>> = {
    [MapType.COUNTRYSIDE]: { bed: '#8d7748', deep: '#174a5c', clear: [2.9, 1.7, 1.9] },
    [MapType.ARCHIPELAGO]: { bed: '#e0c88c', deep: '#0b5878', clear: [3.4, 1.05, 0.85] },
};
/** The same sum as `shoreline` in utils/relief.ts */
const SHORE = (z: string) => `(2.0 * sin(${z} * 0.113 + side * 2.1) + 1.5 * sin(${z} * 0.047 + side * 5.3))`;
export const CLOCK = { value: 0 };
export const NOISE = `float wh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }`;

const waterMaterial = (map: MapType, half: number, plain: boolean, coast?: [number, number]) => {
    const look = LOOK[map] ?? LOOK[MapType.COUNTRYSIDE]!;
    return new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, defines: plain ? { PLAIN: '' } : {},
        uniforms: {
            uTime: { value: 0 }, uDry: { value: 0 }, uHalf: { value: half }, uGloom: { value: 0 }, uFlash: { value: 0 }, uWet: WET.uWet,
            uBed: { value: new THREE.Color(look.bed) }, uDeep: { value: new THREE.Color(look.deep) }, uClear: { value: new THREE.Vector3(...look.clear) }, uCoast: { value: new THREE.Vector2(...(coast ?? [-1e5, 1e5])) },
            uHorizon: { value: MOOD.horizon }, uZenith: { value: MOOD.zenith },
        },
        vertexShader: `
            attribute float aFade; attribute float aMid; varying float vFade; varying float vOff; varying vec3 vAt;
            void main() { vFade = aFade; vAt = (modelMatrix * vec4(position, 1.0)).xyz; vOff = vAt.x - aMid; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }`,
        fragmentShader: `
            uniform float uTime, uDry, uHalf, uGloom, uFlash, uWet; uniform vec3 uBed, uDeep, uClear, uHorizon, uZenith; uniform vec2 uCoast;
            varying float vFade; varying float vOff; varying vec3 vAt;
            ${NOISE}
            // How high it stands at a place, twice: long swells, and what the wind does to them
            float swell(vec2 p) { return wn(vec2(p.x * 0.15, (p.y - uTime * ${FLOW}.0) * 0.085)) + 0.5 * wn(vec2(p.x * 0.36 + 7.0, (p.y - uTime * ${FLOW * 1.5}) * 0.2)); }
            void main() {
                float side = vOff < 0.0 ? -1.0 : 1.0, z = vAt.z, along = z - uTime * ${FLOW}.0;
                float shore = ${SHORE('z')};
                // Running dry, it draws back from the banks and is gone from the middle last
                float e = uHalf - 2.4 - abs(vOff) - shore - uDry * (uHalf + 8.0);
                float open = smoothstep(-14.0, 40.0, max(uCoast.x - z, z - uCoast.y)); e += 26.0 * open - 7.5 * smoothstep(4.0, 34.0, max(uCoast.x - z, z - uCoast.y)); // a strait runs out into the sea, and stays inside its surf
                float deep = min(1.0, smoothstep(-1.0, 19.0, e) + open);
                vec3 V = normalize(cameraPosition - vAt);
                // The bed, where the eye meets it under water
                vec2 bed = vec2(vOff, z) - V.xz / max(V.y, 0.25) * deep * 7.0;
                float grit = 0.55 * wn(bed * 0.42) + 0.45 * wn(bed * 1.1), weed = smoothstep(0.56, 0.8, wn(vec2(bed.x * 0.13, bed.y * 0.03)));
                vec3 ground = uBed * (0.42 + 0.95 * grit) * (1.0 - 0.5 * weed);
            #ifdef PLAIN
                float n = wn(vec2(vOff * 0.15, along * 0.085)), face = 0.24 + 0.16 * n; vec3 sky = mix(uHorizon, uZenith, 0.35 + 0.5 * n);
            #else
                float net = 1.0 - abs(2.0 * wn(bed * 0.17 + vec2(uTime * 0.35, -uTime * 0.5)) - 1.0); net *= net * net;
                ground += uBed * net * net * 0.9 * (1.0 - deep) * (1.0 - uGloom);
                float h = swell(vec2(vOff, z)); vec3 N = normalize(vec3((h - swell(vec2(vOff + 0.9, z))) * 0.62, 1.0, (h - swell(vec2(vOff, z + 0.9))) * 0.62));
                vec3 R = reflect(-V, N); float tilt = 1.0 - max(dot(N, V), 0.0), face = 0.1 + 0.62 * tilt * tilt;
                vec3 sky = mix(uHorizon, uZenith, smoothstep(0.25, 0.95, R.y));
                vec2 up = mat2(0.8, 0.6, -0.6, 0.8) * vAt.xz * 0.012 + R.xz * 1.5; sky = sky * 0.8 + 0.2 * (1.0 - uGloom) * smoothstep(0.42, 0.85, 0.6 * wn(up + 3.0) + 0.4 * wn(up * 2.3)); // the clouds in it
            #endif
                vec3 through = exp(-uClear * deep * 1.35);
                vec3 water = ground * through + uDeep * (1.0 - through);
                water = mix(water, sky, face * (0.35 + 0.65 * deep));
                // Lines of current, longer than they are wide
                float line = wn(vec2(vOff * 0.24, along * 0.03)); water *= 0.9 + 0.22 * line;
            #ifndef PLAIN
                float spark = smoothstep(0.93, 1.03, wn(vec2(vOff * 0.8, along * 0.42)) * (0.72 + 0.32 * h)); water += spark * 0.5 * (1.0 - uGloom);
                if (uWet > 0.0) {
                    vec2 cell = floor(vAt.xz / 7.0), at = fract(vAt.xz / 7.0) - 0.5; float beat = uTime * 1.7 + wh(cell) * 7.0, age = fract(beat);
                    at -= 0.5 * (vec2(wh(cell + floor(beat)), wh(cell - floor(beat))) - 0.5);
                    water += uHorizon * 0.5 * uWet * smoothstep(0.07, 0.0, abs(length(at) - age * 0.36)) * (1.0 - age);
                }
            #endif
                // It laps at the bank and carries flecks of foam along
                float lap = abs(e - 1.3 - 0.9 * sin(uTime * 1.2 + z * 0.17 + side)), fleck = wn(vec2(vOff * 0.45, along * 0.2));
                float foam = smoothstep(1.1, 0.1, lap) * smoothstep(0.35, 0.85, fleck) * 0.5 + smoothstep(0.82, 0.98, fleck) * smoothstep(9.0, 2.0, e) * 0.25; foam *= 1.0 - open;
                water = mix(water, vec3(0.86, 0.93, 0.95), foam);
                water *= 1.0 - 0.32 * uGloom; water += uHorizon * 0.3 * uFlash;
                gl_FragColor = vec4(water, smoothstep(-0.4, 1.5, e) * vFade * 0.98 * (1.0 - smoothstep(4.0, 74.0, max(uCoast.x - z, z - uCoast.y)))); // the sea takes over
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
};

/** Tells every corner of a ribbon where the middle of the river is */
export const midOf = (geo: THREE.BufferGeometry, channel: Channel) => {
    const pos = geo.getAttribute('position'), mid = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) mid[i] = channel.xAt(pos.getZ(i));
    geo.setAttribute('aMid', new THREE.BufferAttribute(mid, 1));
};
export const RiverWater = ({ geo, channel, mapType, fx, coast }: { geo: THREE.BufferGeometry, channel: Channel, mapType: MapType, fx: 'high' | 'low', coast?: [number, number] }) => {
    const mat = useMemo(() => waterMaterial(mapType, channel.width / 2, fx === 'low', coast), [mapType, channel, fx]); // eslint-disable-line react-hooks/exhaustive-deps
    useMemo(() => midOf(geo, channel), [geo, channel]);
    useEffect(() => () => mat.dispose(), [mat]);
    useFrame(({ clock }) => {
        const u = mat.uniforms;
        u.uTime.value = clock.elapsedTime; u.uDry.value = TIDE.dry; u.uGloom.value = MOOD.gloom; u.uFlash.value = MOOD.flash;
    });
    return <mesh name="water" geometry={geo} material={mat} renderOrder={-1} frustumCulled={false} />;
};

// ── Drops and rings ─────────────────────────────────────────────────────────

const DROPS = 1500, RINGS = 160, FALL = 105; // px a second a second: a man of 1.8 m is 19 px tall
const pool = {
    now: 0, drop: 0, ring: 0, dropsTill: 0, ringsTill: 0, thin: 1,
    go: null as THREE.BufferAttribute | null, at: null as THREE.BufferAttribute | null, drift: null as THREE.BufferAttribute | null, lies: null as THREE.BufferAttribute | null,
    splashes: 0, rings: 0,
    near: null as ((x: number, z: number) => Channel | undefined) | null, room: (_x: number, _z: number) => 1e4, // how far it is to the edge of the ice
    start: null as THREE.BufferAttribute | null,
};
/** One ring that widens to `size` px and drifts off with the current */
export const ripple = (x: number, z: number, size: number, bright = 0.5, life = 1.5) => {
    const ch = pool.near?.(x, z);
    if (!ch || !pool.at || !pool.drift || !pool.lies) return;
    const i = pool.ring++ % RINGS, slope = (ch.xAt(z + 12) - ch.xAt(z - 12)) / 24;
    pool.at.setXYZW(i, x, z, pool.now, size); pool.drift.setXYZW(i, FLOW * 0.7 * slope, FLOW * 0.7, life, bright); pool.lies.setXYZW(i, ch.xAt(z) - x, slope, ch.width / 2, pool.room(x, z));
    pool.at.needsUpdate = pool.drift.needsUpdate = pool.lies.needsUpdate = true; pool.ringsTill = Math.max(pool.ringsTill, pool.now + life); pool.rings++;
};
const toss = (x: number, z: number, out: number, up: number, size: number, white: number) => {
    const i = pool.drop++ % DROPS, a = Math.random() * 6.283, r = Math.sqrt(Math.random());
    pool.start!.setXYZW(i, x + Math.cos(a) * r * out * 0.12, z + Math.sin(a) * r * out * 0.12, pool.now, size);
    pool.go!.setXYZW(i, Math.cos(a) * r * out, up, Math.sin(a) * r * out + FLOW * 0.4, white);
    pool.dropsTill = Math.max(pool.dropsTill, pool.now + 2 * up / FALL);
};
/** Something goes into the water: 0.05 a rifle round, 0.15 a plank, 1 a tank's shell, 2 a bomb */
export const splash = (x: number, z: number, power: number) => {
    if (!pool.start || !pool.go) return;
    pool.splashes++;
    const p = Math.sqrt(power), n = Math.round((power < 0.3 ? 5 + power * 60 : 60 + 130 * power) * pool.thin);
    for (let i = 0; i < n; i++) {
        const t = i / n; // first the column, narrow and high, then the crown round it
        if (t < 0.55) toss(x, z, 9 * p + 5, (35 + 85 * p) * (0.35 + 0.65 * Math.random()), (0.9 + 1.5 * Math.random()) * (0.6 + 0.7 * p), 0.95);
        else if (t < 0.78 && power > 0.3) { const high = Math.random(); toss(x, z, (12 - 7 * high) * p, (22 + 74 * p) * (0.25 + 0.75 * high), (9 - 5 * high) * p, 0.62); } // the body of it, broad at the foot
        else toss(x, z, 46 * p, (22 + 34 * p) * (0.5 + 0.5 * Math.random()), 0.8 + 1.1 * Math.random() * p, 0.8);
    }
    pool.start.needsUpdate = pool.go.needsUpdate = true;
    ripple(x, z, 7 + 30 * p, 0.6, 1.1 + 0.8 * p);
    if (power > 0.3) { ripple(x, z, 20 * p, 0.6, 1); ripple(x, z, 52 * p, 0.4, 2.6); }
};

/** Water that falls into water, at the dam. Not counted with what goes into the river */
export const spill = (x: number, z: number, power: number) => { const { splashes, rings } = pool; splash(x, z, power); pool.splashes = splashes; pool.rings = rings; };

const dropMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uTall: { value: 800 }, uTint: { value: new THREE.Color('#e9f4f8') } },
    vertexShader: `
        attribute vec4 aFrom; attribute vec4 aGo; uniform float uTime, uTall; varying float vA; varying vec2 vTorn;
        void main() {
            float age = uTime - aFrom.z, y = aGo.y * age - ${(FALL / 2).toFixed(1)} * age * age;
            vec4 mv = viewMatrix * vec4(aFrom.x + aGo.x * age, 0.3 + y, aFrom.y + aGo.z * age, 1.0);
            bool gone = age < 0.0 || y < -0.5 || aGo.y <= 0.0;
            vA = gone ? 0.0 : aGo.w * smoothstep(0.0, 6.0, y + 3.0);
            bool body = aFrom.w > 3.2; float grow = body ? 0.6 + 1.1 * age : 1.0;
            vTorn = vec2(body ? 1.0 : 0.0, fract(aGo.x * 0.731 + aGo.z * 0.377) * 40.0 + age * 1.6); if (body) vA *= smoothstep(1.5, 0.5, age);
            gl_Position = gone ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
            gl_PointSize = gone ? 0.0 : clamp(aFrom.w * grow * uTall / max(1.0, -mv.z), 1.2, 60.0);
        }`,
    fragmentShader: `
        uniform vec3 uTint; varying float vA; varying vec2 vTorn;
        ${NOISE}
        void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.35, d);
            // The body of a column is torn water, not a ball: more of it above than there is to see through
            if (vTorn.x > 0.5) { float n = 0.6 * wn(gl_PointCoord * vec2(5.0, 3.2) + vTorn.y) + 0.4 * wn(gl_PointCoord * vec2(13.0, 8.0) - vTorn.y); a = smoothstep(1.0, 0.1, d) * smoothstep(0.34, 0.7, n); }
            gl_FragColor = vec4(uTint * (0.82 + 0.25 * smoothstep(0.6, -0.4, gl_PointCoord.y)), vA * a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});
const ringMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color('#e4f1f6') } },
    vertexShader: `
        attribute vec4 aAt; attribute vec4 aDrift; attribute vec4 aLies; uniform float uTime; varying vec2 vP; varying vec2 vT; varying vec3 vBank; varying float vRoom;
        void main() {
            float age = uTime - aAt.z, t = aDrift.z > 0.0 ? age / aDrift.z : 2.0; vP = position.xz; vT = vec2(t, aDrift.w);
            float r = t < 0.0 || t > 1.0 ? 0.0 : aAt.w;
            vec2 at = aDrift.xy * age + position.xz * r;
            vRoom = aLies.w - abs(at.y);
            vBank = vec3(at.x - aLies.x - aLies.y * at.y, aAt.y + at.y, aLies.z); // how far it is to the middle of the river, for it ends at the bank
            gl_Position = projectionMatrix * viewMatrix * vec4(aAt.x + at.x, 0.32, vBank.y, 1.0);
        }`,
    fragmentShader: `
        uniform vec3 uTint; varying vec2 vP; varying vec2 vT; varying vec3 vBank; varying float vRoom;
        void main() {
            float side = vBank.x < 0.0 ? -1.0 : 1.0, e = vBank.z - 2.4 - abs(vBank.x) - ${SHORE('vBank.y')};
            float d = length(vP), t = vT.x, front = 0.12 + 0.86 * (1.0 - (1.0 - t) * (1.0 - t));
            // Two waves, one behind the other: light on the side the sky falls on, dark behind the crest
            float wide = 0.05 + 0.05 * t, a = (d - front) / wide, b = (d - front * 0.62) / wide;
            float crest = exp(-a * a) + 0.6 * exp(-b * b), trough = exp(-(a + 1.7) * (a + 1.7)) + 0.6 * exp(-(b + 1.7) * (b + 1.7));
            float k = (1.0 - t) * vT.y * smoothstep(1.0, 0.94, d) * smoothstep(0.0, 3.0, e) * smoothstep(0.0, 4.0, vRoom);
            gl_FragColor = vec4(mix(vec3(0.02, 0.09, 0.12), uTint, crest / (crest + trough + 0.001)), clamp((crest + 0.7 * trough) * k, 0.0, 0.9));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});

/** Rings and spray for everybody and everything that is in the water */
export const Spray = ({ units, particles, projectiles, channels, wade, icy, fx }: {
    units: Unit[], particles: Particle[], projectiles: Projectile[], channels: Channel[], wade: (x: number, z: number) => number, icy: boolean, fx: 'high' | 'low',
}) => {
    const live = useRef({ units, particles, projectiles }); live.current = { units, particles, projectiles };
    const made = useMemo(() => {
        const attr = (g: THREE.BufferGeometry, name: string, n: number, inst: boolean) => { const a = inst ? new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4) : new THREE.BufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
        const drops = new THREE.BufferGeometry(); drops.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
        const start = attr(drops, 'aFrom', DROPS, false), go = attr(drops, 'aGo', DROPS, false); drops.setDrawRange(0, 0);
        const rings = new THREE.InstancedBufferGeometry(); rings.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); rings.setIndex([0, 2, 1, 0, 3, 2]);
        const at = attr(rings, 'aAt', RINGS, true), drift = attr(rings, 'aDrift', RINGS, true), lies = attr(rings, 'aLies', RINGS, true); rings.instanceCount = 0;
        return { drops, start, go, rings, at, drift, lies, wet: dropMaterial(), flat: ringMaterial() };
    }, []);
    useEffect(() => {
        Object.assign(pool, { start: made.start, go: made.go, at: made.at, drift: made.drift, lies: made.lies, dropsTill: 0, ringsTill: 0 });
        return () => { pool.start = pool.go = pool.at = pool.drift = pool.lies = null; made.drops.dispose(); made.rings.dispose(); made.wet.dispose(); made.flat.dispose(); };
    }, [made]);
    useEffect(() => { pool.thin = fx === 'low' ? 0.5 : 1; pool.near = (x, z) => channels.reduce((a, c) => Math.abs(c.xAt(z) - x) < Math.abs(a.xAt(z) - x) ? c : a, channels[0]); pool.room = icy ? (x, z) => { for (let d = 4; d < 60; d += 4) if (wade(x, z - d) < 1 || wade(x, z + d) < 1) return d; return 60; } : () => 1e4; }, [channels, fx, wade, icy]);
    const my = useRef({ men: new Map<string, { x: number; y: number; due: number }>(), shots: new Map<string, { x: number; y: number; done: boolean; seen: number }>(), heard: new Set<string>(), n: 0 }).current;

    useFrame(({ clock, camera, gl }) => {
        const now = pool.now = clock.elapsedTime, { units, particles, projectiles } = live.current, n = ++my.n;
        if (channels.length) {
            // Whoever wades pushes a ring in front of him, and his boots throw drops
            for (const u of units) {
                const { x, y } = u.position, boat = u.type === UnitType.GUNBOAT, deep = boat ? 9 : wade(x, y);
                if (deep < 1.2 || u.boarded) { my.men.delete(u.id); continue; }
                const was = my.men.get(u.id);
                if (!was) { my.men.set(u.id, { x, y, due: now + 0.15 }); if (!boat) splash(x, y, 0.06); continue; }
                const far = Math.hypot(x - was.x, y - was.y);
                if (now < was.due || (far < 3 && now < was.due + 0.7)) continue;
                was.x = x; was.y = y; was.due = now + (boat ? 0.55 : 0.32);
                if (boat) { ripple(x, y + 7, 19, 0.35, 1.9); continue; }
                ripple(x, y, far < 3 ? 8 : 11, far < 3 ? 0.4 : 0.7, 1.3);
                if (far >= 3 && pool.start) { for (let i = 0; i < 4 * pool.thin; i++) toss(x, y, 16, 15 + 14 * Math.random(), 0.7 + 0.6 * Math.random(), 0.75); pool.start.needsUpdate = pool.go!.needsUpdate = true; }
            }
            if (n % 90 === 0) { const ids = new Set(units.map(u => u.id)); for (const id of my.men.keys()) if (!ids.has(id)) my.men.delete(id); }
            // A shell throws up a column, and a boat that goes down makes bubbles
            for (const p of particles) {
                if (p.isFireball && (p.alt ?? 8) < 14 && !my.heard.has(p.id)) { my.heard.add(p.id); if (wade(p.position.x, p.position.y) > 2) splash(p.position.x, p.position.y, Math.min(2.2, p.size / 13)); }
                else if (p.downed && p.alt === undefined && n % 9 === 0 && wade(p.position.x, p.position.y) > 2) { ripple(p.position.x + (Math.random() - 0.5) * 20, p.position.y + (Math.random() - 0.5) * 12, 6 + Math.random() * 12, 0.8, 1.2); }
            }
            if (my.heard.size > 400) my.heard = new Set(particles.filter(p => p.isFireball).map(p => p.id));
            // Rounds that end in the water, and some of those that were meant for a man in it
            for (const r of projectiles) {
                if (r.isMissile || r.arcH) continue;
                const { x, y } = r.position, s = my.shots.get(r.id);
                if (!s) { my.shots.set(r.id, { x, y, done: false, seen: n }); continue; }
                s.x = x; s.y = y; s.seen = n;
                if (s.done || wade(x, y) < 3) continue;
                for (const [id, m] of my.men) if (Math.abs(m.x - x) < 15 && Math.abs(m.y - y) < 15 && id !== r.sourceUnitId) { s.done = true; if (Math.random() < 0.5) splash(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16, 0.05); break; }
            }
            for (const [id, s] of my.shots) if (s.seen !== n) { my.shots.delete(id); if (!s.done && wade(s.x, s.y) > 3) splash(s.x, s.y, 0.05); }
        }
        const wet = made.wet.uniforms, tall = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));
        wet.uTime.value = made.flat.uniforms.uTime.value = now; wet.uTall.value = tall;
        wet.uTint.value.set('#e9f4f8').multiplyScalar(1 - 0.3 * MOOD.gloom); made.flat.uniforms.uTint.value.set('#e4f1f6').multiplyScalar(1 - 0.3 * MOOD.gloom);
        made.drops.setDrawRange(0, now < pool.dropsTill ? Math.min(DROPS, pool.drop) : 0); made.rings.instanceCount = now < pool.ringsTill ? Math.min(RINGS, pool.ring) : 0;
    });
    return <group name="spray" userData={pool}>
        <mesh geometry={made.rings} material={made.flat} frustumCulled={false} renderOrder={-0.9} raycast={() => {}} />
        <points geometry={made.drops} material={made.wet} frustumCulled={false} renderOrder={2} raycast={() => {}} />
    </group>;
};
