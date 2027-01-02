// @lat: [[lat.md/scenery#Scenery#Trees]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Particle, TerrainObject, Unit, UnitType } from '../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH, facingOf, getMoveClass } from '../constants';
import type { Wind } from '../wildfire';
import { burnAt } from './FireFx';
import { MOOD } from './Weather';
import { CORE, LEAF, SHEET, VARIANTS, leafSheet, plant, speciesOn } from './trees';
import { HOLES, IN_PIT, PIT_HEAD } from './pits';

// ── Trees that take part ────────────────────────────────────────────────────
// Every tree on the field is one mesh, so the lot is a draw call and one more for the
// shadow. What becomes of each is a column in a small texture the vertex shader reads:
// how far a blast has bent it, which way it fell, how much of it the fire has eaten.
//
//   Wind     the game's own (wildfire.ts), the one that carries the flames: gusts cross
//            the field in its direction, and harder in a storm
//   Blasts   whip it away from them, it swings back and sheds leaves; so does a
//            helicopter that hangs over it
//   Felled   the way it was pushed (TerrainObject.rot, set by the engine). A splintered
//            stump stays behind for the rest of the battle
//   Fire     climbs from the root to the crown, and what it leaves are the limbs that
//            were inside, which glow for a while. Put out by the rain it stays scorched
//
// For the eye only. The rules know a tree as a point with a state, and nothing here
// writes to it. The woods behind the field (Landscape.tsx) are instanced and share the
// material: they have the wind, not the war.

/** Uniforms of whatever grows, here, behind the field and in the grass */
export const AIR = { uTime: { value: 0 }, uBreeze: { value: new THREE.Vector4(1, 0, 0.3, 0) } };
/** Where the field has been walked, driven and burnt on (Meadow.tsx writes it, the land reads it too),
 *  the last blasts as rings that run through the grass, and who hangs over it */
export const TREAD = {
    uTread: { value: null as THREE.Texture | null },
    ...HOLES,
    uWaves: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 99, 0)) }, // where, how old, how hard
    uChop: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },             // where, how low
};

const HEAD = /* glsl */`
attribute vec4 aFoil; // bend, its own number, what it is, corner of the card
uniform float uTime;
uniform vec4 uBreeze; // where to, how hard
varying vec4 vFoil;   // what it is, its own number, how far the fire is here, how hot
varying float vCut;
#ifdef MEADOW
uniform sampler2D uTread; ${PIT_HEAD} uniform vec4 uWaves[4]; uniform vec4 uChop[3];
#endif
#ifdef FIELD
attribute float aTree;
uniform highp sampler2D uTrees;
#endif
vec3 grow(vec3 p, inout vec3 n) {
    vec3 root = vec3(0.0); float high = 70.0, burn = 0.0, hot = 0.0, gone = 0.0; vec2 push = vec2(0.0), dir = uBreeze.xy, falls = vec2(1.0, 0.0); float fall = 0.0;
    vCut = 0.0;
    #ifdef FIELD
        ivec2 me = ivec2(int(aTree + 0.5), 0);
        vec4 a = texelFetch(uTrees, me, 0), b = texelFetch(uTrees, me + ivec2(0, 1), 0), c = texelFetch(uTrees, me + ivec2(0, 2), 0);
        root = a.xyz; high = a.w; falls = b.xy; fall = b.z; gone = b.w; push = c.xy; burn = c.z; hot = c.w;
        vec3 stands = root;
    #else
        #ifdef USE_INSTANCING
            vec3 stands = instanceMatrix[3].xyz;
            dir = (transpose(mat3(instanceMatrix)) * vec3(uBreeze.x, 0.0, uBreeze.y)).xz; dir /= max(length(dir), 0.001);
        #else
            vec3 stands = vec3(0.0);
        #endif
    #endif
    vec3 q = p - root;
    // Gusts come across the country as fronts; between them it only stirs
    float own = dot(stands.xz, vec2(0.021, 0.017)), front = 0.5 + 0.5 * sin(uTime * 0.9 - dot(stands.xz, uBreeze.xy) * 0.018);
    float swing = 0.3 * sin(uTime * 1.7 + own * 5.0) + 0.14 * sin(uTime * 2.9 + own * 9.0);
    vec2 lean = dir * uBreeze.z * (0.2 + 0.95 * front * front + 0.6 * swing) + vec2(-dir.y, dir.x) * uBreeze.z * 0.24 * sin(uTime * 1.3 + own * 7.0);
    float give = 0.14;
    #ifdef MEADOW
        high = 1.0; give = 0.42;
        vec4 tread = textureLod(uTread, stands.xz / vec2(${CANVAS_WIDTH}.0, ${CANVAS_HEIGHT}.0), 0.0);
        burn = tread.a;
        vec2 bent = (tread.rg * 2.0 - 1.0) * tread.b * 0.9;
        for (int i = 0; i < 4; i++) { vec2 d = stands.xz - uWaves[i].xy; float r = length(d), k = (r - uWaves[i].z * 210.0) / 17.0; bent += d / max(r, 1.0) * uWaves[i].w * exp(-k * k); }
        for (int i = 0; i < 3; i++) { vec2 d = stands.xz - uChop[i].xy; float r = length(d); bent += d / max(r, 1.0) * uChop[i].z * smoothstep(74.0, 8.0, r) * (0.75 + 0.35 * sin(uTime * 26.0 - r * 0.35)); }
        float size = max(length(instanceMatrix[1].xyz), 0.001);
        push = (transpose(mat3(instanceMatrix)) * vec3(bent.x, 0.0, bent.y)).xz / size;
        push *= min(1.0, 0.95 / max(length(push), 0.001));
        q.y *= 1.0 - 0.8 * (aFoil.z > 0.4 ? smoothstep(0.5, 0.72, tread.b) : tread.b); // a man goes through a bush, a tank goes over it
        if (aFoil.z < 0.4) q *= 1.0 - 0.7 * smoothstep(0.25, 0.9, burn);
        if (${IN_PIT('stands.xz')}) q = vec3(0.0); // blown away, with the ground it stood on
    #endif
    lean = (lean * give * (1.0 - step(0.01, fall)) + push) * high * aFoil.x;
    q.xz += lean; q.y -= dot(lean, lean) / (high * 1.5);
    // And every leaf by itself
    q += n * sin(uTime * (4.0 + 4.0 * aFoil.y) + aFoil.y * 40.0) * aFoil.w * step(0.8, aFoil.z) * (0.35 + 1.5 * uBreeze.z + min(2.5, length(push) * 9.0)) * min(1.0, high / 30.0);
    #ifdef FIELD
        float cut = high * 0.06;
        if (fall > 0.0 && q.y > cut) {
            vec3 r = vec3(q.x, q.y - cut, q.z);
            float s = sin(fall), co = cos(fall), along = dot(r.xz, falls), na = dot(n.xz, falls);
            r.xz += falls * (along * co + r.y * s - along); r.y = r.y * co - along * s;
            n.xz += falls * (na * co + n.y * s - na); n.y = n.y * co - na * s;
            r.y += cut;
            // It lies on its branches: what is underneath is pressed flat
            r.y = mix(r.y, max(r.y, 0.7 + aFoil.y * 3.0), smoothstep(0.8, 1.35, fall));
            r.y -= gone * high * 0.4;
            q = gone < 0.995 ? r : vec3(0.0, cut * (0.86 + 0.3 * aFoil.y), 0.0);
            vCut = step(0.995, gone);
        }
        if (high <= 0.0) q = vec3(0.0);
    #endif
    float up = clamp((p.y - root.y) / max(high, 1.0), 0.0, 1.0);
    vFoil = vec4(aFoil.z, aFoil.y, clamp(burn * 1.75 - up * 0.75, 0.0, 1.0), hot);
    return q + root;
}
`;
const FRAG_HEAD = `varying vec4 vFoil;\nvarying float vCut;\n`;
// Eaten by the fire, or too small from here for its holes: both are a matter of alpha
const FRAG_ALPHA = /* glsl */`
    float isLeaf = step(0.4, vFoil.x), eaten = smoothstep(0.12 + vFoil.y * 0.6, 0.38 + vFoil.y * 0.62, vFoil.z) * isLeaf;
    #if defined( USE_MAP ) && defined( USE_ALPHATEST )
    {
        vec2 px = vMapUv * vec2(${SHEET.w}.0, ${SHEET.h}.0);
        float lod = 0.5 * log2(max(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))), 1.0));
        diffuseColor.a *= 1.0 + min(lod, 5.0) * 0.24;
    }
    #endif
    diffuseColor.a *= 1.0 - eaten;
`;

/** What grows is painted with this. field: reads the state texture; meadow: low, and it reads where it has been trodden on; plain: for a weak machine; solid: nothing is cut out of it (far trees) */
export const foliage = (o: { field?: { value: THREE.Texture | null }; meadow?: boolean; plain?: boolean; solid?: boolean } = {}) => {
    const shared = { map: leafSheet(), vertexColors: true, alphaTest: o.solid ? 0 : 0.5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide };
    const m = o.plain ? new THREE.MeshLambertMaterial(shared) : new THREE.MeshStandardMaterial({ ...shared, roughness: 0.92, alphaToCoverage: !o.solid });
    if (o.field) m.defines = { ...m.defines, FIELD: '' };
    if (o.meadow) m.defines = { ...m.defines, MEADOW: '' };
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, AIR, o.meadow && TREAD); if (o.field) shader.uniforms.uTrees = o.field;
        shader.vertexShader = HEAD + shader.vertexShader
            .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 grownAt = grow(position, objectNormal);')
            .replace('#include <begin_vertex>', 'vec3 transformed = grownAt;');
        shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
            .replace('#include <alphatest_fragment>', FRAG_ALPHA + '#include <alphatest_fragment>')
            // A leaf is lit as part of the crown, whichever side of it one sees
            .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vFoil.x > 0.2) normal = normalize(vNormal);')
            .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
                {
                    #ifdef USE_MAP
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.92), smoothstep(0.62, 0.92, sampledDiffuseColor.r) * (step(1.1, vFoil.x) + step(0.28, vFoil.x) * step(vFoil.x, 0.4))); // snow
                    #endif
                    float char_ = smoothstep(0.0, 0.3, vFoil.z);
                    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.012, 0.010, 0.009), vec3(0.035, 0.018, 0.010), isLeaf), char_ * (0.9 + 0.08 * vFoil.y));
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.27, 0.13), smoothstep(0.15, 0.6, vCut) * (1.0 - 0.9 * char_));
                    // Leaves catch at the edge of what is gone; wood glows in the cracks of its bark
                    float due = 0.12 + vFoil.y * 0.6, edge = isLeaf * smoothstep(due - 0.1, due + 0.12, vFoil.z) * smoothstep(0.0, 0.2, vFoil.z);
                    #ifdef USE_MAP
                    edge *= 0.35 + 1.1 * sampledDiffuseColor.r;
                    float crack = (1.0 - isLeaf) * char_ * (1.0 - smoothstep(0.24, 0.42, sampledDiffuseColor.r));
                    #else
                    float crack = 0.0;
                    #endif
                    totalEmissiveRadiance += vec3(1.5, 0.36, 0.05) * vFoil.w * (edge * 1.3 + crack * 1.1);
                    totalEmissiveRadiance += diffuseColor.rgb * isLeaf * 0.10; // light that comes through
                }`);
    };
    m.customProgramCacheKey = () => 'foliage' + !!o.field + !!o.meadow + !!o.plain + !!o.solid;
    return m;
};
/** three asks this one for the shadow, and copies the leaves' holes over itself */
export const foliageShadow = (field?: { value: THREE.Texture | null }, meadow = false) => {
    const m = new THREE.MeshDepthMaterial();
    if (meadow) m.defines = { ...m.defines, MEADOW: '' };
    if (field) m.defines = { ...m.defines, FIELD: '' };
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, AIR, meadow && TREAD); if (field) shader.uniforms.uTrees = field;
        shader.vertexShader = HEAD + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 upward = vec3(0.0, 1.0, 0.0);\nvec3 transformed = grow(position, upward);');
        shader.fragmentShader = FRAG_HEAD + shader.fragmentShader.replace('#include <alphatest_fragment>', FRAG_ALPHA + '#include <alphatest_fragment>');
    };
    m.customProgramCacheKey = () => 'foliageShadow' + !!field + meadow;
    m.dispose = () => {};
    return m;
};

const FALLEN = new Map<string, string>(); // what comes off it, by species
for (const [k, c] of [['oak', '#4f9a3a'], ['birch', '#a3bf4a'], ['spruce', '#2f6d38'], ['palm', '#6bab40'], ['snowSpruce', '#eef4f8'], ['bareBirch', '#eef4f8'], ['snag', '#2a2320']]) FALLEN.set(k, c);

interface Tree {
    t: TerrainObject; i: number; high: number; y: number; kind: string;
    seen: number; known: boolean; cleared: boolean;         // in which picture, for how long, and gone without having been felled
    px: number; pz: number; vx: number; vz: number;         // bent, and on its way back
    fall: number; w: number; dx: number; dz: number; gone: number;
    burn: number; hot: number; flames: { at: THREE.Object3D; h: number; out: () => void }[];
}
const hashOf = (t: TerrainObject) => Math.abs((t.x * 73856093) ^ (t.y * 19349663));
const LEAVES = 260;
interface LooseLeaf { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; spin: number; life: number; size: number; floor: number }

/** All trees as one geometry. Every vertex knows its tree */
const assemble = (trees: Tree[], mapType: MapType): THREE.BufferGeometry => {
    const parts = trees.map(o => { const n = hashOf(o.t); return { o, n, p: plant(speciesOn(mapType, n), (n >> 5) % VARIANTS) }; });
    const vn = parts.reduce((s, q) => s + q.p.pos.length / 3, 0), tn = parts.reduce((s, q) => s + q.p.idx.length, 0);
    const pos = new Float32Array(vn * 3), nor = new Float32Array(vn * 3), uv = new Float32Array(vn * 2), col = new Float32Array(vn * 3), foil = new Float32Array(vn * 4), tree = new Float32Array(vn), idx = new Uint32Array(tn);
    let v = 0, i = 0;
    for (const { o, n, p } of parts) {
        const yaw = (n % 628) / 100, c = Math.cos(yaw), s = Math.sin(yaw), size = 1 + (n % 50) / 125, tall = size * (0.92 + ((n >> 6) % 9) * 0.02);
        const tone = 0.88 + ((n >> 4) % 13) * 0.02, warm = 0.94 + ((n >> 8) % 7) * 0.03, k = p.pos.length / 3;
        o.high = p.high * tall;
        for (let q = 0; q < k; q++) {
            const x = p.pos[q * 3] * size, z = p.pos[q * 3 + 2] * size, nx = p.nor[q * 3], nz = p.nor[q * 3 + 2], leafy = p.foil[q * 4 + 2] >= CORE;
            pos[(v + q) * 3] = x * c + z * s + o.t.x; pos[(v + q) * 3 + 1] = p.pos[q * 3 + 1] * tall + o.y; pos[(v + q) * 3 + 2] = z * c - x * s + o.t.y;
            nor[(v + q) * 3] = nx * c + nz * s; nor[(v + q) * 3 + 1] = p.nor[q * 3 + 1]; nor[(v + q) * 3 + 2] = nz * c - nx * s;
            col[(v + q) * 3] = p.col[q * 3] * tone * (leafy ? warm : 1); col[(v + q) * 3 + 1] = p.col[q * 3 + 1] * tone; col[(v + q) * 3 + 2] = p.col[q * 3 + 2] * tone;
        }
        uv.set(p.uv, v * 2); foil.set(p.foil, v * 4); tree.fill(o.i, v, v + k);
        for (let q = 0; q < p.idx.length; q++) idx[i + q] = p.idx[q] + v;
        v += k; i += p.idx.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aFoil', new THREE.BufferAttribute(foil, 4)); g.setAttribute('aTree', new THREE.BufferAttribute(tree, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
};

const looseMaterial = (() => {
    let m: THREE.MeshStandardMaterial | null = null;
    return () => m ??= new THREE.MeshStandardMaterial({ map: leafSheet(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
})();

export const Forest = ({ terrain, units, particles, mapType, windRef, lift, fx }: {
    terrain: TerrainObject[], units: Unit[], particles: Particle[], mapType: MapType, windRef?: React.MutableRefObject<Wind>, lift: (x: number, z: number) => number, fx: 'high' | 'low',
}) => {
    const mesh = useRef<THREE.Mesh>(null!), loose = useRef<THREE.InstancedMesh>(null!);
    const live = useRef({ terrain, units, particles }); live.current = { terrain, units, particles };
    const made = useMemo(() => {
        const field = { value: null as THREE.Texture | null };
        const single = new THREE.PlaneGeometry(1, 0.8), uv = single.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, (2 + uv.getY(i)) / 4); // the cell 'single'
        return { field, material: foliage({ field, plain: fx === 'low' }), shadow: foliageShadow(field), single };
    }, [fx]);
    const wood = useMemo(() => ({ trees: new Map<string, Tree>(), list: [] as Tree[], state: null as Float32Array | null, tex: null as THREE.DataTexture | null, n: 0, heard: new Set<string>(), leaves: [] as LooseLeaf[], next: 0, first: true }), [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => { for (const o of wood.list) for (const f of o.flames) f.out(); wood.tex?.dispose(); mesh.current?.geometry.dispose(); }, [wood]);
    useEffect(() => () => { made.material.dispose(); made.single.dispose(); }, [made]);

    useFrame(({ clock }, delta) => {
        const { terrain, units, particles } = live.current, dt = Math.min(0.1, delta), time = clock.elapsedTime, rnd = Math.random;
        // The air
        const wind = windRef?.current ?? { dir: 0.4, force: 0.4 }, b = AIR.uBreeze.value, ease = 1 - Math.exp(-dt * 0.8);
        AIR.uTime.value = time;
        b.x += (Math.cos(wind.dir) - b.x) * ease; b.y += (Math.sin(wind.dir) - b.y) * ease;
        b.z += (0.22 + 0.5 * wind.force + 1.3 * MOOD.wind - b.z) * ease;

        // Who stands there
        wood.n++;
        let news = !mesh.current.geometry.getAttribute('aFoil');
        for (const t of terrain) {
            if (t.type !== 'tree' && t.type !== 'bush') continue;
            let o = wood.trees.get(t.id);
            if (!o) {
                const down = t.state === 'broken', out = t.state === 'burnt';
                o = { t, i: 0, high: 70, y: lift(t.x, t.y), kind: speciesOn(mapType, hashOf(t)), seen: 0, known: false, cleared: false, px: 0, pz: 0, vx: 0, vz: 0, fall: down ? 1.42 : 0, w: 0, dx: Math.cos(t.rot ?? 0), dz: Math.sin(t.rot ?? 0), gone: 0, burn: out ? 1 : 0, hot: 0, flames: [] };
                wood.trees.set(t.id, o); wood.list.push(o); news = true;
            }
            o.t = t; o.seen = wood.n;
        }
        if (news && wood.list.some(o => o.seen < wood.n) && !wood.list.some(o => o.seen === wood.n && o.known)) { // another battlefield altogether
            for (const o of wood.list) if (o.seen < wood.n) { for (const f of o.flames) f.out(); wood.trees.delete(o.t.id); }
            wood.list = wood.list.filter(o => o.seen === wood.n);
        }
        if (news) {
            wood.list.forEach((o, i) => { o.i = i; });
            const old = mesh.current.geometry, w = Math.max(1, wood.list.length);
            mesh.current.geometry = assemble(wood.list, mapType); old.dispose();
            wood.tex?.dispose();
            wood.state = new Float32Array(w * 3 * 4);
            wood.tex = new THREE.DataTexture(wood.state, w, 3, THREE.RGBAFormat, THREE.FloatType);
            made.field.value = wood.tex;
        }
        made.field.value = wood.tex;
        mesh.current.visible = wood.list.length > 0;

        const shed = (o: Tree, n: number, vx: number, vz: number, low = 0.45) => {
            for (let k = 0; k < n; k++) {
                const h = o.high * (low + (0.95 - low) * rnd()), a = rnd() * 6.283, r = 4 + rnd() * 14, lying = o.fall > 1;
                const x = o.t.x + Math.cos(a) * r + (lying ? o.dx * h * 0.9 : 0), z = o.t.y + Math.sin(a) * r + (lying ? o.dz * h * 0.9 : 0);
                const l: LooseLeaf = { x, y: o.y + (lying ? 3 + rnd() * 9 : h), z, vx: vx + (rnd() - 0.5) * 18, vy: lying ? 12 + rnd() * 22 : (rnd() - 0.3) * 14, vz: vz + (rnd() - 0.5) * 18, a: rnd() * 6.283, spin: (rnd() - 0.5) * 9, life: 3.5 + rnd() * 3, size: 2.4 + rnd() * 2.2, floor: lift(x, z) + 0.4 };
                wood.leaves[wood.next] = l; colour.set(o.burn > 0.3 ? '#1d1713' : FALLEN.get(o.kind) ?? '#4f9a3a').multiplyScalar(0.8 + rnd() * 0.45);
                loose.current.setColorAt(wood.next, colour); if (loose.current.instanceColor) loose.current.instanceColor.needsUpdate = true;
                wood.next = (wood.next + 1) % LEAVES;
            }
        };
        // Blasts since the last picture
        for (const p of particles) {
            if (!p.isFireball || wood.heard.has(p.id)) continue;
            wood.heard.add(p.id); if (wood.heard.size > 400) wood.heard = new Set([...wood.heard].slice(-150));
            const R = 44 + p.size * 3.6;
            for (const o of wood.list) {
                const dx = o.t.x - p.position.x, dz = o.t.y - p.position.y, d = Math.hypot(dx, dz);
                if (d > R || o.seen !== wood.n || o.fall) continue;
                const k = Math.pow(1 - d / R, 1.1) * Math.min(2.2, 0.5 + p.size / 16), ux = d > 1 ? dx / d : rnd() - 0.5, uz = d > 1 ? dz / d : rnd() - 0.5;
                o.vx += ux * k * 3.2; o.vz += uz * k * 3.2;
                if (o.burn < 0.7) shed(o, Math.round(k * 20), ux * k * 70, uz * k * 70, 0.3);
            }
        }
        // Whoever pushes past, and whoever hangs over them
        for (const u of units) {
            const chop = u.type === UnitType.HELICOPTER;
            if (!chop && getMoveClass(u.type) === 'foot') continue;
            const R = chop ? 52 : 25;
            for (const o of wood.list) {
                const dx = o.t.x - u.position.x, dz = o.t.y - u.position.y;
                if (Math.abs(dx) > R || Math.abs(dz) > R || o.fall || o.seen !== wood.n) continue;
                // A burnt trunk is nothing to a tank. The rules leave it be, and so it stays where it falls
                if (!chop && o.t.state === 'burnt' && Math.hypot(dx, dz) < 15 && getMoveClass(u.type) === 'tracked') { const a = facingOf(u); o.fall = 0.03; o.w = 0.4; o.dx = Math.cos(a); o.dz = Math.sin(a); continue; }
                const d = Math.hypot(dx, dz) || 1; if (d > R) continue;
                const k = (1 - d / R) * dt * (chop ? 3.4 + 2.6 * Math.sin(time * 9 + o.i) : Math.hypot(u.vel?.x ?? 0, u.vel?.y ?? 0) * 1.6);
                o.vx += dx / d * k; o.vz += dz / d * k;
                if (chop && rnd() < dt * 5) shed(o, 1, dx / d * 26, dz / d * 26);
            }
        }
        if (b.z > 0.75 && wood.list.length && rnd() < dt * 5 * b.z) { const o = wood.list[Math.floor(rnd() * wood.list.length)]; if (o.seen === wood.n && !o.fall && o.burn < 0.3) shed(o, 1, b.x * 40, b.y * 40); }

        for (const o of wood.list) {
            const { t } = o, here = o.seen === wood.n;
            // A sapling's spring, stiffer the lower it bends
            for (let k = 0; k < 2; k++) { const h = dt / 2; o.vx += (-34 * o.px - 2.6 * o.vx) * h; o.vz += (-34 * o.pz - 2.6 * o.vz) * h; o.px += o.vx * h; o.pz += o.vz * h; }
            const l = Math.hypot(o.px, o.pz); if (l > 0.42) { o.px *= 0.42 / l; o.pz *= 0.42 / l; }
            if (!here && !o.fall) o.cleared = true; // not felled: somebody tidied up
            o.known = true;
            if (t.state === 'broken' && here && !o.fall) { o.fall = 0.03; o.w = 0.25; o.dx = Math.cos(t.rot ?? 0); o.dz = Math.sin(t.rot ?? 0); }
            if (o.fall && o.fall < 1.42) {
                o.w += (0.5 + 5.2 * Math.sin(o.fall)) * dt; o.fall += o.w * dt;
                if (o.fall >= 1.42) { if (o.w > 0.9) { shed(o, o.burn > 0.5 ? 6 : 26, o.dx * 14, o.dz * 14); o.w *= -0.2; o.fall = 1.4; } else { o.fall = 1.42; o.w = 0; } }
            }
            const going = here ? (t.state === 'broken' ? Math.max(0, 1 - (t.health ?? 720) / 130) : 0) : 1;
            o.gone = !here ? Math.min(1, o.gone + dt * 1.6) : Math.min(0.99, o.gone + (going - o.gone) * Math.min(1, dt * 3));
            // The rules let a fire die down by a hundredth a tick, so its logarithm runs like a clock
            const lit = here && t.state === 'burning';
            if (lit) { o.burn = Math.max(o.burn, Math.min(0.97, 1 - Math.log(((t.health ?? 0) + 10) / 10) / 4.35)); o.hot += (1 - o.hot) * Math.min(1, dt * 3); }
            else { if (t.state === 'burnt') o.burn += (1 - o.burn) * Math.min(1, dt * 2); o.hot *= Math.exp(-dt * (t.state === 'burnt' ? 0.24 : 0.9)); }
            if (lit && !o.flames.length) for (let k = 0; k < 5; k++) {
                const at = new THREE.Object3D(); at.matrixAutoUpdate = false;
                const h = 0.1 + k * 0.19, a = k * 2.4 + o.i; at.matrixWorld.setPosition(t.x + Math.cos(a) * 4, o.y + o.high * h, t.y + Math.sin(a) * 4 + 2); at.userData.heat = 0;
                o.flames.push({ at, h, out: burnAt(at, 15 - k * 0.6) });
            }
            if (o.flames.length) {
                let most = 0;
                for (const f of o.flames) { const want = lit ? Math.min(1, Math.max(0, (o.burn - f.h * 0.45) * 6)) * (1 - THREE.MathUtils.smoothstep(o.burn, 0.62 + 0.2 * f.h, 1)) : 0; f.at.userData.heat += (want - f.at.userData.heat) * Math.min(1, dt * 3); most = Math.max(most, f.at.userData.heat); }
                if (!lit && most < 0.05) { for (const f of o.flames) f.out(); o.flames = []; }
            }
            const s = wood.state!, w = wood.list.length, q = o.i * 4;
            s[q] = t.x; s[q + 1] = o.y; s[q + 2] = t.y; s[q + 3] = o.cleared ? 0 : o.high;
            s[q + w * 4] = o.dx; s[q + w * 4 + 1] = o.dz; s[q + w * 4 + 2] = o.fall; s[q + w * 4 + 3] = o.gone;
            s[q + w * 8] = o.px; s[q + w * 8 + 1] = o.pz; s[q + w * 8 + 2] = o.burn; s[q + w * 8 + 3] = o.hot;
        }
        if (wood.tex) wood.tex.needsUpdate = true;

        // Leaves in the air and on the ground
        let any = false;
        for (let i = 0; i < wood.leaves.length; i++) {
            const l = wood.leaves[i];
            if (l.life <= -1) continue;
            any = true; l.life -= dt;
            if (l.y > l.floor) {
                const drag = Math.exp(-dt * 2.2); l.vx = (l.vx - b.x * b.z * 30) * drag + b.x * b.z * 30; l.vz = (l.vz - b.y * b.z * 30) * drag + b.y * b.z * 30;
                l.vy = Math.max(-17, l.vy - 60 * dt) ; l.a += l.spin * dt;
                l.x += (l.vx + Math.sin(l.a * 1.7) * 9) * dt; l.y += l.vy * dt; l.z += (l.vz + Math.cos(l.a * 1.3) * 7) * dt;
            } else l.y = l.floor;
            const s = l.life <= 0 ? 0 : l.size * Math.min(1, l.life);
            turn.set(l.y > l.floor ? l.a : -1.5, l.a * 0.7, l.y > l.floor ? l.a * 0.6 : 0); quat.setFromEuler(turn);
            loose.current.setMatrixAt(i, mat.compose(where.set(l.x, l.y, l.z), quat, big.set(s, s, s)));
            if (l.life <= 0) l.life = -1;
        }
        if (!loose.current.instanceColor) loose.current.setColorAt(0, colour); // or its shader is built when the first tree is hit
        loose.current.count = any ? wood.leaves.length : 0;
        if (any) loose.current.instanceMatrix.needsUpdate = true;
    });

    return <>
        <mesh ref={mesh} name="forest" material={made.material} customDepthMaterial={made.shadow} castShadow receiveShadow frustumCulled={false} raycast={() => {}} userData={{ wood, air: AIR }} />
        <instancedMesh ref={loose} name="leaves" args={[made.single, looseMaterial(), LEAVES]} frustumCulled={false} raycast={() => {}} />
    </>;
};
const colour = new THREE.Color(), turn = new THREE.Euler(), quat = new THREE.Quaternion(), mat = new THREE.Matrix4(), where = new THREE.Vector3(), big = new THREE.Vector3();
