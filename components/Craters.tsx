// @lat: [[lat.md/scenery#Scenery#Craters]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType } from '../types';
import { PIT_EDGE, intoPit, type Relief } from '../utils/relief';
import { burnAt } from './FireFx';
import { GROUND_TILE } from './groundTexture';
import { DEPTH } from './kit';
import { landMaterial, openLand } from './Landscape';
import { AIR, GEO, GONE, LIES, bitOf, fly, hurl, lost, settle, show, thick, type Bit } from './loose';
import { WORKS, holesNow, settleHoles, type Hole } from './pits';

// ── Craters ─────────────────────────────────────────────────────────────────
// Men lie in them and wheels wallow through them, so they are holes: pits.ts takes the land
// away and tells everybody how deep they stand, and here is the bowl that goes in its place,
// with a lip thrown up around it, bare soil, whatever was thrown out lying about, and rain
// that collects at the bottom. The Moon's old ones are the same, worn by time.

// What the ground is made of: at the bottom, up the side, what was thrown out, and how much the water stands in it without rain
const SOIL: Record<MapType, { low: string; side: string; lip: string; seep: number }> = {
    [MapType.COUNTRYSIDE]: { low: '#33241a', side: '#5d4229', lip: '#7a5a38', seep: 0 },
    [MapType.URBAN]:       { low: '#3f3a34', side: '#7a6c5a', lip: '#4b4d52', seep: 0 },
    [MapType.DESERT]:      { low: '#6f4524', side: '#a87240', lip: '#d3a066', seep: 0 },
    [MapType.ARCHIPELAGO]: { low: '#54452c', side: '#8d7548', lip: '#ab9262', seep: 0.95 }, // dig, and there is the sea
    [MapType.WINTER]:      { low: '#2c2621', side: '#54483c', lip: '#a49d95', seep: 0 },
    [MapType.VOLCANO]:     { low: '#1a1413', side: '#352a27', lip: '#5b4c46', seep: 0 },
    [MapType.MOON]:        { low: '#54565c', side: '#85878e', lip: '#d5d7dd', seep: 0 },
};
const CLODS: Record<MapType, string[]> = { [MapType.COUNTRYSIDE]: ['#4c3521', '#6b4d2f', '#5a4026', '#4c6129'], [MapType.URBAN]: ['#3b3d42', '#4a4d53', '#7a6c5a'], [MapType.DESERT]: ['#b27c48', '#94602f'], [MapType.ARCHIPELAGO]: ['#7c6640', '#977f52', '#6b5735', '#47693a'], [MapType.WINTER]: ['#4b4036', '#e2e8ee', '#6a5e52'], [MapType.VOLCANO]: ['#2b2221', '#463935'], [MapType.MOON]: ['#8b8d95', '#a9acb3'] };

const RINGS = [0.14, 0.26, 0.37, 0.48, 0.58, 0.68, 0.77, 0.86, 0.94, 1.01, 1.08, 1.16, 1.25, PIT_EDGE], SEGS = 34, VERTS = 1 + RINGS.length * SEGS, SLOTS = 28, CLOD = 150, SLAB = 60;
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const grit = (x: number, z: number) => { const h = Math.sin(Math.round(x) * 12.99 + Math.round(z) * 78.23) * 43758.55; return h - Math.floor(h); };

interface Heap { map: MapType; clods: Bit[]; slabs: Bit[]; next: [number, number]; thrown: WeakSet<object> }
let kept: Heap | null = null; // a switch of the effects builds the scene anew, and what was thrown out stays where it is

export const Craters = ({ mapType, relief }: { mapType: MapType, relief: Relief }) => {
    const slots = useRef<(Hole | null)[]>(Array(SLOTS).fill(null)).current, seen = useRef(-1), live = useRef(relief); live.current = relief;
    const stones = useRef<THREE.InstancedMesh>(null!), plates = useRef<THREE.InstancedMesh>(null!);
    const heap = useMemo((): Heap => {
        const make = (n: number, shape: 'stone' | 'box') => Array.from({ length: n }, (_, i) => { const o = bitOf({ shape, size: [1, 1, 1], at: [0, 0, 0], rot: [0, 0, 0], color: '#888888' }, i); lost(o); return o; });
        if (!kept || kept.map !== mapType || !holesNow().size) kept = { map: mapType, clods: make(CLOD, 'stone'), slabs: make(SLAB, 'box'), next: [0, 0], thrown: new WeakSet() };
        return kept;
    }, [mapType]);
    const embers = useMemo(() => Array.from({ length: 4 }, () => { const obj = new THREE.Object3D(); obj.userData.heat = 0; return { obj, age: 9 }; }), []);
    useEffect(() => { const out = embers.map(e => burnAt(e.obj, 10)); return () => out.forEach(f => f()); }, [embers]);
    const geo = useMemo(() => {
        const g = new THREE.BufferGeometry(), n = SLOTS * VERTS, idx: number[] = [];
        for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aTint', 4], ['aSink', 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * size), size));
        for (let s = 0; s < SLOTS; s++) {
            const o = s * VERTS, at = (r: number, k: number) => o + 1 + r * SEGS + k % SEGS;
            for (let k = 0; k < SEGS; k++) idx.push(o, at(0, k + 1), at(0, k));
            for (let r = 0; r + 1 < RINGS.length; r++) for (let k = 0; k < SEGS; k++) idx.push(at(r, k), at(r, k + 1), at(r + 1, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k));
        }
        g.setIndex(idx); return g;
    }, []);
    // Nothing to see, but whoever draws it has the shader ready that the land needs once there is a hole in it
    const speck = useMemo(() => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['aTint', 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * n), n)); return g; }, []);
    useEffect(() => () => { geo.dispose(); speck.dispose(); }, [geo, speck]);

    const write = (s: number) => {
        const h = slots[s], get = (k: string) => geo.getAttribute(k) as THREE.BufferAttribute, pos = get('position'), nor = get('normal'), uv = get('uv'), tint = get('aTint'), sink = get('aSink'), { land, bare } = live.current, from = s * VERTS;
        const near = h ? [...holesNow().values()].filter(o => Math.hypot(o.x - h.x, o.z - h.z) < (o.r + h.r) * PIT_EDGE) : [], c = SOIL[mapType], low = new THREE.Color(c.low), side = new THREE.Color(c.side), lip = new THREE.Color(c.lip), C = new THREE.Color();
        const put = (i: number, x: number, z: number) => {
            if (!h) { pos.setXYZ(i, 0, -50, 0); return; }
            const g0 = bare(x, z), y = land(x, z), e = 1.1, gx = (land(x + e, z) - land(x - e, z)) / (2 * e), gz = (land(x, z + e) - land(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz);
            pos.setXYZ(i, x, Math.max(-1, g0 - 1.2 * (1 - Math.min(1, g0 / 4))) + y - g0, z); // where the land around it is drawn
            nor.setXYZ(i, -gx / l, 1 / l, -gz / l); uv.setXY(i, x / GROUND_TILE, -z / GROUND_TILE);
            // The colour asks for the place and not for the hole, so two that overlap agree
            let t = 9, most = near[0] ?? h; for (const o of near) { const v = intoPit(o, x, z); if (v < t) { t = v; most = o; } }
            const down = Math.max(0, g0 - y), deep = down / most.deep, n = grit(x, z), old = most.natural;
            if (t < 0.97) C.copy(side).lerp(low, soft(0.35, 1, deep + (n - 0.5) * 0.3)); else C.copy(lip).multiplyScalar(0.8 + n * 0.35);
            const w = (t < 0.97 ? 0.94 : 0.9 * (1 - soft(1.04, 1.3, t + (n - 0.5) * 0.22))) * (old ? (t < 0.97 ? 0.5 : 0.32) : 1) * soft(0, 0.35, most.level);
            tint.setXYZW(i, C.r, C.g, C.b, w); sink.setX(i, Math.min(1, deep));
        };
        put(from, h?.x ?? 0, h?.z ?? 0);
        RINGS.forEach((r, j) => { for (let k = 0; k < SEGS; k++) { const a = (k + (j % 2) / 2) / SEGS * Math.PI * 2, d = r * (h?.r ?? 0); put(from + 1 + j * SEGS + k, (h?.x ?? 0) + Math.cos(a) * d, (h?.z ?? 0) + Math.sin(a) * d); } });
        for (const a of [pos, nor, uv, tint, sink]) { a.addUpdateRange(from * a.itemSize, VERTS * a.itemSize); a.needsUpdate = true; }
    };
    const throwOut = (h: Hole) => {
        const { land } = live.current, tones = CLODS[mapType], city = mapType === MapType.URBAN, light = mapType === MapType.MOON ? 0.5 : 1;
        const one = (bits: Bit[], which: 0 | 1, far: number, hard: number, size: [number, number, number], at?: number) => {
            const o = bits[heap.next[which] = (heap.next[which] + 1) % bits.length], a = at ?? Math.random() * 6.283, x = h.x + Math.cos(a) * far, z = h.z + Math.sin(a) * far;
            o.p.size = size; o.p.color = tones[Math.floor(Math.random() * (which ? 2 : tones.length))]; o.shown = -1; o.size = 1; o.dark = Math.random() * 0.35; o.pos.set(x, land(x, z) + 2, z); o.q.random(); hurl(o, Math.cos(a), Math.sin(a), hard * light); return o;
        };
        if (h.natural) return;
        for (let i = 0; i < 9 + h.r * 0.4; i++) { const s = 1.3 + Math.random() ** 2 * 3.4; one(heap.clods, 0, h.r * (0.3 + Math.random() * 0.6), 0.9 + Math.random() * (0.5 + h.r / 26), [s, s * 0.75, s]); }
        // The road breaks into plates, and those lean on the lip
        if (city) for (let i = 0; i < 9; i++) {
            const a = (i + Math.random() * 0.5) / 9 * 6.283, w = h.r * (0.3 + Math.random() * 0.25), o = one(heap.slabs, 1, h.r * 1.02, 0.1, [w, 1.6, w * (0.6 + Math.random() * 0.4)], a);
            o.pos.y = land(o.pos.x, o.pos.z) + 0.6; o.mode = LIES; o.age = 1; o.q.setFromEuler(new THREE.Euler(0, -a, 0.35 + Math.random() * 0.35, 'YXZ')); o.dark = 0.15;
        }
        if (mapType !== MapType.MOON) { const e = embers.reduce((a, b) => b.age > a.age ? b : a); e.age = 0; e.obj.position.set(h.x, land(h.x, h.z), h.z); }
    };
    const muster = () => {
        if (seen.current === WORKS.version) return;
        seen.current = WORKS.version; const now = holesNow(), touched = new Set<number>();
        slots.forEach((h, s) => { if (h && now.get(h.t) !== h) { slots[s] = null; touched.add(s); for (const [i, o] of slots.entries()) if (o && Math.hypot(o.x - h.x, o.z - h.z) < (o.r + h.r) * PIT_EDGE) touched.add(i); } });
        for (const h of now.values()) {
            let s = slots.indexOf(h); const anew = s < 0; if (anew) { s = slots.indexOf(null); if (s < 0) continue; slots[s] = h; }
            if (!anew && !h.closing) continue;
            touched.add(s); slots.forEach((o, i) => { if (o && o !== h && Math.hypot(o.x - h.x, o.z - h.z) < (o.r + h.r) * PIT_EDGE) touched.add(i); });
            if (anew && h.fresh && !heap.thrown.has(h.t)) { heap.thrown.add(h.t); h.fresh = false; throwOut(h); }
        }
        for (const s of touched) write(s);
        // An untouched field draws none of it. Empty and not invisible, or the first shell has to wait for the shaders
        let last = SLOTS; while (last && !slots[last - 1]) last--;
        geo.setDrawRange(0, last * geo.index!.count / SLOTS); openLand(now.size > 0);
        for (const [m, bits] of [[stones, heap.clods], [plates, heap.slabs]] as const) m.current.count = bits.some(o => o.mode !== GONE) ? bits.length : 0;
    };
    useEffect(() => { seen.current = -1; for (let s = 0; s < SLOTS; s++) write(s); muster(); for (const o of heap.clods) { o.shown = -1; show(stones.current, o, 0, 0, 0); } for (const o of heap.slabs) { o.shown = -1; show(plates.current, o, 0, 0, 0); } }, [geo, heap]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), g = mapType === MapType.MOON ? 14 : 78, { land } = live.current;
        settleHoles(dt); muster();
        for (const o of heap.clods) {
            if (o.mode === AIR) { const floor = land(o.pos.x, o.pos.z) + thick(o) * 0.4 - 0.6; if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; } }
            else if (o.mode === LIES && o.age < 0.6) settle(o, dt);
            else if (o.mode !== GONE || o.shown === o.dark) continue;
            show(stones.current, o, 0, 0, 0);
        }
        for (const o of heap.slabs) if (o.shown !== o.dark) show(plates.current, o, 0, 0, 0);
        for (const e of embers) { e.age += dt; e.obj.userData.heat = Math.max(0, 1 - e.age / 2.2); }
    });
    return <group name="craters" userData={{ slots, heap }}>
        {embers.map((e, i) => <primitive key={i} object={e.obj} />)}
        {[true, false].map(t => <mesh key={`${t}`} geometry={speck} material={landMaterial(mapType, t, null, true)} receiveShadow frustumCulled={false} raycast={() => {}} />)}
        <mesh name="bowls" geometry={geo} material={landMaterial(mapType, true, SOIL[mapType].seep)} receiveShadow frustumCulled={false} raycast={() => {}} />
        <instancedMesh ref={stones} args={[GEO.stone, undefined as any, CLOD]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial roughness={1} /></instancedMesh>
        <instancedMesh ref={plates} args={[GEO.box, undefined as any, SLAB]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial roughness={0.95} /></instancedMesh>
    </group>;
};
