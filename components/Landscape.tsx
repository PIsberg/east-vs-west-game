// @lat: [[lat.md/scenery#Scenery#The country around the field]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, TerrainObject } from '../types';
import { CANVAS_WIDTH, CANVAS_HEIGHT, HQ_OUT, HQ_Y } from '../constants';
import { basinOf } from '../utils/reservoir';
import { COAST } from '../utils/channels';
import { shoreline } from '../utils/relief';
import { Channel, channelsOf } from './River';
import { Rail, railX } from '../goldTrain';
import { WET } from './Weather';
import { GROUND_TILE, bumpTexture, groundTexture, lcg } from './groundTexture';
import { HOLES, IN_PIT, PIT_HEAD } from './pits';
import { DEPTH } from './kit';
import { VOLCANO, Volcano, volcanoHeight, volcanoX } from './Lava';
import { TREAD, foliage, foliageShadow } from './Forest';
import { Species, VARIANTS, plant } from './trees';

// ── The land ────────────────────────────────────────────────────────────────
// The battlefield used to be a flat rectangle with cones on it, standing on an
// endless flat plane. Now the hills (Hills.tsx) are in the ground's own texture, and
// the field lies in country of its own: rolling hills and
// mountains, dunes and mesas, a city, or the sea.
//
// Everything here is built once per map and never touched again, so it costs a
// handful of draw calls and no per-frame work.

const smoothstep = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (ix: number, iz: number) => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const vnoise = (x: number, z: number) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x: number, z: number) => 0.58 * vnoise(x, z) + 0.28 * vnoise(x * 2.1 + 17, z * 2.1 + 9) + 0.14 * vnoise(x * 4.3 + 5, z * 4.3 + 31);
const ridge = (x: number, z: number) => 1 - Math.abs(2 * (0.7 * vnoise(x, z) + 0.3 * vnoise(x * 2.3 + 11, z * 2.3 + 4)) - 1);

// Mountains run out beside the field: cut off at its south edge they ended in a
// cliff, which the driver of a tank could see
const northern = (z: number) => 1 - smoothstep(0, CANVAS_HEIGHT, z);

// ── Material ────────────────────────────────────────────────────────────────
// Every piece of land samples the ground texture by world position, so a hill
// and the turf around it are one continuous surface. aTint paints over it where
// the ground is something else (rock, snow, sand): rgb, and how much of it.

export const worldUV = (geo: THREE.BufferGeometry, ox = 0, oz = 0) => {
    const pos = geo.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) + ox) / GROUND_TILE;
        uv[i * 2 + 1] = -(pos.getZ(i) + oz) / GROUND_TILE;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
};

// Rain on the land: it darkens, and where it is level the water stands in
// puddles with the sky in them and rings on them. Dry land skips all of it.
// Under it, what the war has done to it (Meadow.tsx): worn where they went, black where it burnt.
const WORN: Record<MapType, [worn: string, much: number, burnt: string]> = {
    [MapType.COUNTRYSIDE]: ['#5e4a28', 0.8, '#17130e'],
    [MapType.URBAN]:       ['#4a4c50', 0.16, '#1c1c1e'],
    [MapType.DESERT]:      ['#6e4520', 0.6, '#33251a'],
    [MapType.ARCHIPELAGO]: ['#6f5f36', 0.72, '#17150f'],
    [MapType.WINTER]:      ['#7f93a6', 0.72, '#3a362c'], // burnt snow is wet earth
    [MapType.VOLCANO]:     ['#3f3632', 0.5, '#161211'],
    [MapType.MOON]:        ['#5c5d63', 0.62, '#4a4b50'],
};
const soak = (s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, plain: boolean, map: MapType, seep: number | null) => {
    const [worn, much, burnt] = WORN[map], bowl = seep !== null; // the land has holes in it (pits.ts), and what is drawn in those (Craters.tsx) has not
    Object.assign(s.uniforms, HOLES, { uTread: TREAD.uTread, uWorn: { value: new THREE.Vector4(...new THREE.Color(worn).toArray(), much) }, uBurnt: { value: new THREE.Color(burnt) } });
    s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vField;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvField = (modelMatrix * vec4(position, 1.0)).xz / vec2(${CANVAS_WIDTH}.0, ${CANVAS_HEIGHT}.0);`);
    s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vField; ${PIT_HEAD} uniform sampler2D uTread; uniform vec4 uWorn; uniform vec3 uBurnt;`)
        .replace('#include <map_fragment>', `${bowl ? '' : `\n#ifdef DUG\nif (${IN_PIT(`(vField * vec2(${CANVAS_WIDTH}.0, ${CANVAS_HEIGHT}.0))`)}) discard;\n#endif`}
#include <map_fragment>
            if (vField.x > 0.0 && vField.x < 1.0 && vField.y > 0.0 && vField.y < 1.0) {
                vec4 tread = texture2D(uTread, vField);
                float crumb = 0.55 + 1.3 * smoothstep(0.02, 0.3, dot(diffuseColor.rgb, vec3(0.4))); // the grain of the ground breaks up the edges
                float worn = min(1.0, smoothstep(0.06, 0.9, tread.b) * crumb) * uWorn.a;
                // Where a hull went, the prints of its links, across the way it was going
                vec2 way = tread.rg * 2.0 - 1.0, at = vField * vec2(${CANVAS_WIDTH}.0, ${CANVAS_HEIGHT}.0);
                float turn = floor(atan(way.y, way.x + 0.0001) * 2.5465 + 0.5) / 2.5465; // one of sixteen ways, or the prints swim
                float link = dot(at, vec2(cos(turn), sin(turn))) / 2.3, blur = length(fwidth(at)) / 2.3;
                worn *= 1.0 + smoothstep(0.55, 0.8, tread.b) * smoothstep(0.8, 0.95, length(way)) * smoothstep(0.35, 0.1, tread.a) * smoothstep(0.9, 0.3, blur) * 0.65 * (smoothstep(0.2, 0.5, abs(fract(link) - 0.5) * 2.0) - 0.6);
                diffuseColor.rgb = mix(diffuseColor.rgb, uWorn.rgb, clamp(worn, 0.0, 0.95)${bowl ? ' * (1.0 - 0.7 * vTint.a)' : ''});
                diffuseColor.rgb = mix(diffuseColor.rgb, uBurnt, min(1.0, smoothstep(0.08, 0.75, tread.a * crumb)) * ${bowl ? 'mix(0.88, 0.36, vTint.a)' : '0.88'});
            }`);
    s.uniforms.uWet = WET.uWet;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;');
    if (plain) {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb *= 1.0 - 0.25 * uWet;`);
        return;
    }
    s.uniforms.uPool = WET.uPool; s.uniforms.uRainT = WET.uRainT;
    s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSoak;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoak = vec3((modelMatrix * vec4(position, 1.0)).xz, smoothstep(0.985, 0.998, normalize(mat3(modelMatrix) * normal).y));');
    s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
            uniform vec3 uPool; uniform float uRainT; varying vec3 vSoak;
            float wh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
            float pool = 0.0;
            if (uWet > 0.0) {
                float low = 0.66 * wn(vSoak.xy * vec2(0.026, 0.045)) + 0.34 * wn(vSoak.xy * vec2(0.09, 0.14));
                pool = smoothstep(0.985 - 0.33 * uWet, 1.02 - 0.33 * uWet, low) * vSoak.z;
                diffuseColor.rgb *= 1.0 - 0.18 * uWet - 0.2 * smoothstep(0.07, 0.0, abs(low - 0.985 + 0.33 * uWet)) * vSoak.z * uWet;
                vec2 cell = floor(vSoak.xy / 9.0), at = fract(vSoak.xy / 9.0) - 0.5;
                float beat = uRainT * 1.4 + wh(cell) * 7.0, age = fract(beat);
                at -= 0.5 * (vec2(wh(cell + floor(beat)), wh(cell - floor(beat))) - 0.5);
                float ring = smoothstep(0.05, 0.0, abs(length(at) - age * 0.3)) * (1.0 - age);
                diffuseColor.rgb = mix(diffuseColor.rgb, uPool * (0.8 + 0.5 * ring), pool * 0.7);
            }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.18, pool);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, pool));');
};

const LAND_MATS = new Map<string, THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>();
// Low graphics: the land fills the screen, so it is lit per pixel with neither
// bumps nor a highlight. Set in the GameScene body, like CB_MODE; the Canvas
// remounts when the setting changes.
let PLAIN = false;
export const setPlainLand = (on: boolean) => { PLAIN = on; };
export const plainLand = () => PLAIN;
// Being able to leave something out costs the land half a millisecond on a weak machine, holes or
// not. So it can only once there are any; `twin` is a second one that always can, drawn by nobody
// (Craters.tsx mounts it), so the first shell finds its shader compiled.
let dug = false;
export const openLand = (on: boolean) => {
    if (on === dug) return; dug = on;
    for (const [k, m] of LAND_MATS) if (k.endsWith(':null')) { m.defines ??= {}; if (on) m.defines.DUG = ''; else delete m.defines.DUG; m.needsUpdate = true; }
};
export const landMaterial = (map: MapType, tinted: boolean, seep: number | null = null, twin = false): THREE.MeshLambertMaterial | THREE.MeshStandardMaterial => {
    const key = `${map}:${tinted}:${PLAIN}:${seep}${twin ? ':twin' : ''}`;
    let m: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial | undefined = LAND_MATS.get(key);
    if (m) return m;
    const bump = PLAIN ? null : bumpTexture()?.clone() ?? null; // its own repeat: the tile is 40 units
    if (bump) { bump.repeat.set(GROUND_TILE / 40, GROUND_TILE / 40); bump.needsUpdate = true; }
    m = PLAIN ? new THREE.MeshLambertMaterial({ map: groundTexture(map) }) : new THREE.MeshStandardMaterial({
        map: groundTexture(map),
        bumpMap: bump,
        bumpScale: map === MapType.WINTER ? 0.35 : map === MapType.URBAN ? 0.3 : 0.7,
        // Snow is the one ground that should catch a little light
        roughness: map === MapType.WINTER ? 0.82 : 1,
    });
    const plain = PLAIN;
    m.onBeforeCompile = s => {
        if (seep !== null) { // how deep a place lies in its hole says whether the water has reached it
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSink; varying float vSink;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSink = aSink;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSink;').replace('#include <map_fragment>', `float full = 0.5 * max(uWet, ${seep.toFixed(2)}), pond = full > 0.01 ? smoothstep(1.0 - full, 1.04 - full, vSink) : 0.0;\n#include <map_fragment>`);
        }
        if (tinted) {
            s.vertexShader = s.vertexShader
                .replace('#include <common>', '#include <common>\nattribute vec4 aTint; varying vec4 vTint;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint;');
            s.fragmentShader = s.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying vec4 vTint;')
                .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb * (0.55 + 0.45 * smoothstep(0.0, 0.5, dot(diffuseColor.rgb, vec3(0.6)))), vTint.a);');
        }
        soak(s, plain, map, seep);
        if (seep !== null) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            // Over everything else, the water: wet earth above it, the ground still to be seen where it is shallow
            float under = smoothstep(1.0 - full, 1.5 - full, vSink), lap = ${plain ? '0.5' : '0.5 + 0.5 * wn(vSoak.xy * 0.22 + uRainT * 0.35)'};
            diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.86 - full, 1.0 - full, vSink) * step(0.01, full);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.1, 0.095, 0.06), vec3(0.04, 0.065, 0.06), under) * (0.7 + 0.6 * lap)${plain ? '' : ' + uPool * (0.12 + 0.2 * lap)'}, pond * (0.5 + 0.42 * under));${plain ? '' : ' pool = pond * 0.9;'}`);
    };
    m.customProgramCacheKey = () => `land-${tinted}-${plain}-${seep}`;
    if (twin || dug) m.defines = { ...m.defines, DUG: '' };
    LAND_MATS.set(key, m);
    return m;
};

// ── The country around the field ────────────────────────────────────────────

const X0 = -1900, X1 = 2700, Z0 = -2000, Z1 = 1300;
// Distance outside the playfield, 0 on it. The margin keeps the outer slopes
// clear of the hills that stand near its edge.
const outside = (x: number, z: number) =>
    Math.hypot(Math.max(0, -30 - x, x - CANVAS_WIDTH - 30), Math.max(0, 34 - z, z - CANVAS_HEIGHT - 45));

const SEA_LEVEL = -2;
/** How far a place is from the edge of the strait nearest to it, as that widens towards the sea, and how far beyond its mouth */
const strait = (x: number, z: number, channels: Channel[]) => {
    const beyond = Math.max(COAST[0] - z, z - COAST[1]), open = smoothstep(-14, 40, beyond); let k = Infinity;
    for (const c of channels) { const off = x - c.xAt(z); k = Math.min(k, Math.abs(off) - c.width / 2 - 26 * open + shoreline(z, off < 0 ? -1 : 1)); }
    return { k, beyond, open };
};
// How far past the field the home island reaches before the beach
const shoreAt = (x: number, z: number) => 104 + (fbm(x / 130 + 3, z / 130 + 8) - 0.5) * 130;

// How far a spot is from the nearer headquarters (Headquarters.tsx)
const fromHq = (x: number, z: number) => Math.hypot(Math.min(Math.abs(x + HQ_OUT), Math.abs(x - CANVAS_WIDTH - HQ_OUT)), z - HQ_Y);

export const countryHeight = (map: MapType, x: number, z: number, channels: Channel[], rail?: Rail): number =>
    // Both headquarters stand on level ground, on an island if need be
    wildHeight(map, x, z, channels, rail) * smoothstep(62, 118, fromHq(x, z));

// The railway enters the volcano in a cutting, and from TUNNEL on in a tunnel
export const TUNNEL = 26;
const coneHeight = (x: number, z: number, channels: Channel[], rail?: Rail): number => {
    const cx = volcanoX(channels), h = volcanoHeight(x, z, cx);
    if (!h || !rail || z < VOLCANO.z + 150) return h;
    const rx = railX(rail, z);
    return volcanoHeight(rx, z, cx) < TUNNEL ? h * smoothstep(12, 36, Math.abs(x - rx)) : h;
};

// One big crater to a square of the map, somewhere in it: a bowl inside a raised rim
const CELL = 430;
const impacts = (x: number, z: number) => {
    let h = 0;
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
        const r = 70 + 120 * hash(i * 3 + 1, j), k = Math.hypot(x - (i + 0.2 + 0.6 * hash(i, j)) * CELL, z - (j + 0.2 + 0.6 * hash(i, j + 77)) * CELL) / r;
        if (k < 2.2) h = Math.max(h, r * 0.34 * (k < 1 ? Math.pow(k, 4) : Math.exp(-(k - 1) * 3.6)));
    }
    return h;
};

const wildHeight = (map: MapType, x: number, z: number, channels: Channel[], rail?: Rail): number => {
    const d = outside(x, z);
    if (d <= 0) return 0;
    // The camera stands to the south: nothing there may rise into the view
    const south = z > CANVAS_HEIGHT + 45 ? 0.16 : 1;
    // Rivers keep their valley
    let valley = 1;
    if (map !== MapType.ARCHIPELAGO) for (const c of channels) valley = Math.min(valley, smoothstep(c.width / 2 + 12, c.width / 2 + 150, Math.abs(x - c.xAt(z))));

    // and so does the railway: a vale through the hills, wider in the mountains
    if (rail && (map !== MapType.ARCHIPELAGO || d > 190)) valley = Math.min(valley, smoothstep(60, 170 + Math.max(0, -z) * 0.2, Math.abs(x - railX(rail, z))));

    if (map === MapType.ARCHIPELAGO) {
        // Home island: turf out to a ragged coast, then sand running under water
        const shore = shoreAt(x, z);
        const cutting = rail ? smoothstep(42, 84, Math.abs(x - railX(rail, z))) : 1;
        const home = 7 * smoothstep(4, 50, d) * (0.4 + fbm(x / 90, z / 90)) * cutting - 26 * smoothstep(shore - 30, shore + 44, d);
        // and its neighbours out to sea
        const n = fbm(x / 420 + 21, z / 420 + 5);
        const isle = d > 210 ? smoothstep(210, 330, d) * (n - 0.56) * 520 * south : -99;
        const land = Math.max(home, Math.min(170, isle) - 6);
        // The straits run out between beaches, over a bed that is deep enough for the surf to stay on the sand
        const { k, beyond } = strait(x, z, channels), floor = -9 - 5 * smoothstep(-5, 60, beyond); valley = Math.min(valley, smoothstep(-26, 0, k));
        return land > floor ? land * valley + floor * (1 - valley) : land;
    }
    if (map === MapType.DESERT) {
        const dunes = smoothstep(8, 330, d) * (6 + 52 * Math.pow(ridge(x / 330 + 2, z / 170 + z / 900), 1.6));
        const mesa = smoothstep(0.53, 0.575, fbm(x / 390 + 40, z / 390 + 7)) * smoothstep(150, 330, d) * (95 + 150 * smoothstep(300, 1500, d));
        return (dunes + mesa) * south * valley;
    }
    if (map === MapType.VOLCANO) {
        // Broken lava country, kept low so that nothing stands beside the mountain
        const crags = smoothstep(6, 380, d) * (10 + 74 * Math.pow(ridge(x / 210 + 7, z / 210 + 3), 1.6));
        const back = Math.max(0, 34 - z) + Math.max(0, Math.abs(x - CANVAS_WIDTH / 2) - 700) * 0.7;
        const range = northern(z) * smoothstep(520, 1350, back) * (60 + 260 * Math.pow(ridge(x / 520 + 3, z / 520 + 1), 1.5));
        return Math.max((crags + range) * south * valley, coneHeight(x, z, channels, rail));
    }
    if (map === MapType.MOON) {
        // Worn round by impacts: old highlands to the north, and craters everywhere
        const back = Math.max(0, 34 - z) + Math.max(0, Math.abs(x - CANVAS_WIDTH / 2) - 700) * 0.7;
        const high = northern(z) * smoothstep(420, 1300, back) * (70 + 420 * Math.pow(fbm(x / 520 + 9, z / 520 + 2), 1.4));
        return (smoothstep(6, 300, d) * 26 * fbm(x / 240 + 7, z / 240 + 3) + high + smoothstep(20, 190, d) * impacts(x, z)) * south * valley;
    }
    const cold = map === MapType.WINTER;
    const roll = smoothstep(6, 380, d) * (14 + (cold ? 92 : 80) * fbm(x / 270 + 7, z / 270 + 3));
    // Mountains to the north, coming forward on the flanks
    const back = Math.max(0, 34 - z) + Math.max(0, Math.abs(x - CANVAS_WIDTH / 2) - 700) * 0.7;
    const range = smoothstep(420, 1250, back) * (110 + 640 * Math.pow(ridge(x / 560 + 3, z / 560 + 1), 1.5) * (0.55 + 0.45 * vnoise(x / 130, z / 130)));
    return (roll + range * northern(z)) * south * valley;
};

// The lines of its grid. Round the home island they lie close together, for the sake of the beaches
interface Grid { far: number; near?: { x0: number; x1: number; z0: number; z1: number; step: number } }
const NEAR = { x0: -228, x1: 1032, z0: -192, z1: 684, step: 7.5 };
const linesOf = (from: number, to: number, far: number, a?: number, b?: number, near = 1): { at: number[]; cells: [number, number, number] } => {
    if (a === undefined || b === undefined) { const n = Math.ceil((to - from) / far); return { at: Array.from({ length: n + 1 }, (_, i) => from + i * far), cells: [0, n, 0] }; }
    const n0 = Math.ceil((a - from) / far), n1 = Math.round((b - a) / near), n2 = Math.ceil((to - b) / far), at: number[] = [];
    for (let i = 0; i < n0; i++) at.push(from + (a - from) * i / n0);
    for (let i = 0; i < n1; i++) at.push(a + (b - a) * i / n1);
    for (let i = 0; i <= n2; i++) at.push(b + (to - b) * i / n2);
    return { at, cells: [n0, n1, n2] };
};
/** What the sea has to know: how deep it is, on the very grid the land is built on, so that the surf lies where the beach is */
interface Shoals { map: THREE.DataTexture; x: [number, number, number]; z: [number, number, number] }
const SAND = new THREE.Color('#e6d2a0'), WET_SAND = new THREE.Color('#a48753');
const buildCountry = (map: MapType, channels: Channel[], grid: Grid, rail?: Rail): { geo: THREE.BufferGeometry; shoals: Shoals | null } => {
    const { far, near } = grid, LX = linesOf(X0, X1, far, near?.x0, near?.x1, near?.step), LZ = linesOf(Z0, Z1, far, near?.z0, near?.z1, near?.step), xs = LX.at, zs = LZ.at, nx = xs.length - 1, nz = zs.length - 1;
    const H = new Float32Array((nx + 1) * (nz + 1));
    const at = (i: number, j: number) => j * (nx + 1) + i;
    const peak = map === MapType.VOLCANO ? volcanoX(channels) : null;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = xs[i], z = zs[j];
        H[at(i, j)] = countryHeight(map, x, z, channels, rail);
        // The mountain has a finer mesh of its own (Cone); this one passes under it
        if (peak !== null && H[at(i, j)] > 0) H[at(i, j)] = Math.max(0.01, H[at(i, j)] - 34 * smoothstep(VOLCANO.r - 20, VOLCANO.r - 130, Math.hypot(x - peak, z - VOLCANO.z)));
    }

    const rock = new THREE.Color(), pale = new THREE.Color(), c = new THREE.Color();
    if (map === MapType.DESERT) { rock.set('#a3613a'); pale.set('#cf9566'); }
    else if (map === MapType.VOLCANO) { rock.set('#2b2424'); pale.set('#7d6f69'); }
    else if (map === MapType.MOON) { rock.set('#6b6c71'); pale.set('#b4b5ba'); }
    else if (map === MapType.ARCHIPELAGO) { rock.set('#dcc490'); pale.set('#6f7466'); }
    else { rock.set(map === MapType.WINTER ? '#6d7c8f' : '#6e7480'); pale.set('#f2f6fa'); }

    const pos: number[] = [], tint: number[] = [], idx: number[] = [];
    const island = map === MapType.ARCHIPELAGO;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = xs[i], z = zs[j], h = H[at(i, j)], i0 = Math.max(0, i - 1), i1 = Math.min(nx, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz, j + 1);
        const gx = (H[at(i1, j)] - H[at(i0, j)]) / (xs[i1] - xs[i0]), gz = (H[at(i, j1)] - H[at(i, j0)]) / (zs[j1] - zs[j0]);
        const slope = Math.hypot(gx, gz), n = vnoise(x / 45, z / 45);
        pos.push(x, island ? h - 1.15 : h - 1.2 * (1 - Math.min(1, Math.max(0, h) / 4)), z);
        let w = 0;
        if (map === MapType.DESERT) {
            // Mesa walls show their strata, the dunes stay sand
            w = smoothstep(0.42, 0.85, slope) * 0.95;
            c.copy(rock).lerp(pale, 0.5 + 0.5 * Math.sin(h * 0.16));
        } else if (island) {
            const d = outside(x, z);
            w = d < 260 ? smoothstep(shoreAt(x, z) - 46, shoreAt(x, z) - 22, d + n * 14) : 1 - smoothstep(1.5, 7, h + n * 3);
            // Along the straits the strip of sand from the field (River.tsx, buildBank) goes on, and gets wider
            const { k, open } = strait(x, z, channels), sand = 0.95 * (1 - smoothstep(11 + 20 * open, 24 + 34 * open, k + n * 4)); w = Math.max(w, sand);
            c.copy(rock).lerp(SAND, smoothstep(40, 0, k)).lerp(WET_SAND, 0.85 * smoothstep(0.1, -1.9, h) * (d > 0 ? 1 : 0)); // and where the waves get to it is dark
            if (h < 0.1 && d > 0) w = Math.max(w, 0.95 * smoothstep(0.1, -1, h));
            if (h > 40) { const k = smoothstep(0.5, 0.9, slope); c.lerp(pale, k); w = Math.max(w, k * 0.8); }
        } else {
            const bare = smoothstep(0.45, 0.8, slope) * smoothstep(60, 150, h) + smoothstep(170, 300, h + n * 50) * 0.7;
            const snow = smoothstep(map === MapType.WINTER ? 120 : 300, map === MapType.WINTER ? 260 : 400, h + n * 90 - slope * 60);
            w = Math.min(1, bare * 0.95 + snow);
            c.copy(rock).lerp(pale, Math.min(1, snow));
        }
        tint.push(c.r, c.g, c.b, w);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = at(i, j), b = a + 1, d = at(i, j + 1), e = d + 1;
        // Nothing under the field itself: the flat ground plane owns that. On the island it ends with the field, and
        // what is level beyond it (beside the railway) has to be drawn, or one looks through into the sea
        if (island ? outside(xs[i], zs[j]) === 0 && outside(xs[i + 1], zs[j + 1]) === 0 && outside(xs[i], zs[j + 1]) === 0 && outside(xs[i + 1], zs[j]) === 0 : H[a] === 0 && H[b] === 0 && H[d] === 0 && H[e] === 0) continue;
        idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    let shoals: Shoals | null = null;
    if (island) { // 32 px of depth in a byte, from 4 above the water down
        const d = new Uint8Array((nx + 1) * (nz + 1)); for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, Math.round((SEA_LEVEL - H[i] + 4) / 32 * 255)));
        const t = new THREE.DataTexture(d, nx + 1, nz + 1, THREE.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; shoals = { map: t, x: LX.cells, z: LZ.cells };
    }
    return { geo: worldUV(geo), shoals };
};

// The volcano itself, in rings round its crater: black flanks, rust and pale
// ash toward the rim
const buildCone = (channels: Channel[], rail?: Rail): THREE.BufferGeometry => {
    const cx = volcanoX(channels), RINGS = 54, SEGS = 200, pos: number[] = [], tint: number[] = [], idx: number[] = [];
    const rock = new THREE.Color('#2a2322'), rust = new THREE.Color('#6b3524'), ash = new THREE.Color('#8b7d77'), c = new THREE.Color();
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SEGS; s++) {
        // Half of the rings lie round the crater, where the shape is
        const k = r / RINGS, d = k < 0.4 ? VOLCANO.crater * 1.25 * k / 0.4 : VOLCANO.crater * 1.25 + (VOLCANO.r - VOLCANO.crater * 1.25) * Math.pow((k - 0.4) / 0.6, 1.25);
        const a = s / SEGS * Math.PI * 2, x = cx + Math.sin(a) * d, z = VOLCANO.z + Math.cos(a) * d, h = coneHeight(x, z, channels, rail);
        const n = vnoise(x / 26, z / 26), up = h / VOLCANO.h;
        pos.push(x, h - 3 * (1 - Math.min(1, h / 5)), z);
        c.copy(rock).lerp(rust, smoothstep(0.35, 0.8, up + (n - 0.5) * 0.5) * 0.8).lerp(ash, smoothstep(0.62, 0.98, up + (n - 0.5) * 0.35) * 0.75);
        if (d < VOLCANO.crater * 0.95) c.set('#1a1212');
        tint.push(c.r, c.g, c.b, 0.86 * smoothstep(VOLCANO.r, VOLCANO.r - 150, d));
    }
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEGS; s++) {
        const a = r * SEGS + s, b = r * SEGS + (s + 1) % SEGS;
        idx.push(a, a + SEGS, b, b, a + SEGS, b + SEGS);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return worldUV(geo);
};
const Cone = ({ channels, rail, fx }: { channels: Channel[], rail?: Rail, fx: 'high' | 'low' }) => {
    const geo = useMemo(() => buildCone(channels, rail), [channels, rail]);
    const heightAt = useMemo(() => (x: number, z: number) => countryHeight(MapType.VOLCANO, x, z, channels, rail), [channels, rail]);
    useEffect(() => () => geo.dispose(), [geo]);
    return (
        <group>
            <mesh geometry={geo} material={landMaterial(MapType.VOLCANO, true)} receiveShadow />
            <Volcano channels={channels} heightAt={heightAt} fx={fx} />
        </group>
    );
};

// ── Woods ───────────────────────────────────────────────────────────────────

// The field's own trees (trees.ts) with a fifth of the triangles, three of each kind.
// They have the wind, and no war to take part in.
const farTree = (kind: Species, variant: number): THREE.BufferGeometry => {
    const p = plant(kind, variant, true), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(p.col, 3)); g.setAttribute('aFoil', new THREE.BufferAttribute(p.foil, 4));
    g.setIndex(new THREE.BufferAttribute(p.idx, 1));
    return g;
};

/** How many of what. Snow on them all, or none */
const WOODS: Partial<Record<MapType, Partial<Record<Species, number>>>> = {
    [MapType.COUNTRYSIDE]: { spruce: 300, oak: 130, birch: 90 },
    [MapType.ARCHIPELAGO]: { palm: 150, oak: 190 },
    [MapType.WINTER]: { snowSpruce: 400, bareBirch: 60 },
};

const Woods = ({ mapType, channels, rail }: { mapType: MapType, channels: Channel[], rail?: Rail }) => {
    const plan = WOODS[mapType]!, group = useRef<THREE.Group>(null!);
    const made = useMemo(() => ({ paint: foliage({ solid: true }), shade: foliageShadow() }), []);
    const kinds = useMemo(() => (Object.keys(plan) as Species[]).flatMap(kind => Array.from({ length: VARIANTS }, (_, v) => ({ kind, v, n: Math.ceil(plan[kind]! / VARIANTS), shape: farTree(kind, v) }))), [plan]);
    useEffect(() => () => made.paint.dispose(), [made]);
    useEffect(() => () => kinds.forEach(k => k.shape.dispose()), [kinds]);
    useEffect(() => {
        const rnd = lcg(777 + mapType.length);
        const dummy = new THREE.Object3D(), col = new THREE.Color(), basin = mapType === MapType.COUNTRYSIDE && channels[0] ? basinOf(channels[0], rail) : null;
        const grow = (mesh: THREE.InstancedMesh, count: number) => {
            let n = 0;
            for (let tries = 0; tries < count * 14 && n < count; tries++) {
                // Thickest just behind the field, thinning out into the hills
                const far = rnd();
                const x = -760 + rnd() * 2320, z = 60 - far * far * 900 + (rnd() < 0.35 ? rnd() * 440 : 0);
                const d = outside(x, z);
                if (d < 14 || z > 500 || fromHq(x, z) < 96) continue;
                // Woods have edges: trees gather where the noise says forest
                if (fbm(x / 150 + 60, z / 150 + 2) < 0.47 && rnd() > 0.1) continue;
                if (channels.some(c => Math.abs(x - c.xAt(z)) < c.width / 2 + 24)) continue;
                if (rail && Math.abs(x - railX(rail, z)) < 34) continue;
                const y = countryHeight(mapType, x, z, channels, rail);
                if (basin && z < basin.z && basin.height(x - basin.x, z - basin.z) > y + 1) continue; // the reservoir, and the earth round it
                if (y > 210 || (mapType === MapType.ARCHIPELAGO && y < 3)) continue;
                const s = 0.6 + rnd() * 0.6;
                dummy.position.set(x, y - 2, z);
                dummy.rotation.set((rnd() - 0.5) * 0.08, rnd() * 6.28, (rnd() - 0.5) * 0.08);
                dummy.scale.set(s, s * (0.85 + rnd() * 0.4), s);
                dummy.updateMatrix();
                mesh.setMatrixAt(n, dummy.matrix);
                const k = 0.8 + rnd() * 0.3;
                mesh.setColorAt(n, col.setRGB(k * (0.92 + rnd() * 0.16), k, k * (0.92 + rnd() * 0.12)));
                n++;
            }
            mesh.count = n;
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        };
        kinds.forEach((k, i) => grow(group.current.children[i] as THREE.InstancedMesh, k.n));
    }, [mapType, kinds, channels, rail]);
    return (
        <group ref={group}>
            {kinds.map(k => <instancedMesh key={k.kind + k.v} args={[k.shape, made.paint, k.n]} frustumCulled={false} raycast={() => {}} customDepthMaterial={made.shade} castShadow />)}
        </group>
    );
};

// ── The city ────────────────────────────────────────────────────────────────
// Streets of blocks on three sides of the urban field. Three facade heights so
// a window stays the size of a window; one draw call each.

const FLOORS = [5, 9, 15];
let FACADE: THREE.CanvasTexture | null | undefined;
const facadeTexture = () => {
    if (FACADE !== undefined) return FACADE;
    FACADE = null;
    const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (cv) { cv.width = 256; cv.height = 512; }
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return FACADE;
    const rnd = lcg(90210), rows = 15, cols = 6, rh = 512 / rows, cw = 256 / cols;
    ctx.fillStyle = '#d9d6d0'; ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 240; i++) { // soot and rain streaks
        ctx.globalAlpha = 0.05 + rnd() * 0.07; ctx.fillStyle = rnd() < 0.6 ? '#4a4a4a' : '#ffffff';
        ctx.fillRect(rnd() * 256, rnd() * 512, 3 + rnd() * 12, 20 + rnd() * 90);
    }
    ctx.globalAlpha = 1;
    for (let r = 0; r < rows; r++) {
        ctx.fillStyle = 'rgba(40,40,45,0.28)'; ctx.fillRect(0, r * rh, 256, 2);
        for (let c = 0; c < cols; c++) {
            const k = rnd();
            ctx.fillStyle = k < 0.03 ? '#e8b96a' : k < 0.16 ? '#11151c' : k < 0.55 ? '#4a5a6e' : '#364354';
            ctx.fillRect(c * cw + cw * 0.22, r * rh + rh * 0.24, cw * 0.56, rh * 0.56);
            ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(c * cw + cw * 0.22, r * rh + rh * 0.24, cw * 0.56, 3);
        }
    }
    FACADE = new THREE.CanvasTexture(cv);
    FACADE.colorSpace = THREE.SRGBColorSpace;
    FACADE.anisotropy = 4;
    return FACADE;
};
const blockGeo = (floors: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const uv = g.getAttribute('uv'), n = g.getAttribute('normal');
    for (let i = 0; i < uv.count; i++) {
        if (n.getY(i) > 0.5) uv.setXY(i, 0.02, 0.985); // roof: plain wall, no windows
        else uv.setXY(i, uv.getX(i), uv.getY(i) * floors / 15);
    }
    return g;
};
const BLOCK_GEOS = FLOORS.map(blockGeo);

const City = ({ wallX, rail }: { wallX: number, rail?: Rail }) => {
    const refs = [useRef<THREE.InstancedMesh>(null!), useRef<THREE.InstancedMesh>(null!), useRef<THREE.InstancedMesh>(null!)];
    const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.9 }), []);
    useEffect(() => () => mat.dispose(), [mat]);
    useEffect(() => {
        const rnd = lcg(4711), n = [0, 0, 0], d = new THREE.Object3D(), col = new THREE.Color();
        const tones = ['#8d929b', '#a08e80', '#7a8190', '#96705c', '#b0a898', '#6f7680'];
        const build = (x: number, z: number, tall: number) => {
            const pick = tall + rnd() * 0.55 < 0.5 ? 0 : tall + rnd() * 0.5 < 1 ? 1 : 2;
            const mesh = refs[pick].current;
            if (!mesh || n[pick] >= 130 || Math.abs(x - wallX) < 62 || fromHq(x, z) < 100 || (rail && Math.abs(x - railX(rail, z)) < 54)) return;
            d.position.set(x + (rnd() - 0.5) * 14, -1, z + (rnd() - 0.5) * 12);
            d.scale.set(44 + rnd() * 24, FLOORS[pick] * (8.5 + rnd() * 3), 40 + rnd() * 20);
            d.updateMatrix();
            mesh.setMatrixAt(n[pick], d.matrix);
            mesh.setColorAt(n[pick]++, col.set(tones[Math.floor(rnd() * tones.length)]).offsetHSL(0, 0, (rnd() - 0.5) * 0.08));
        };
        for (let row = 0; row < 9; row++) for (let x = -900 + (row % 2) * 40; x < 1750; x += 86)
            build(x, 26 - row * 92 - row * row * 6, row * 0.16);
        for (let c = 0; c < 6; c++) for (let z = 110; z < 560; z += 80) { build(-104 - c * 90, z, 0.05 + c * 0.13); build(CANVAS_WIDTH + 104 + c * 90, z, 0.05 + c * 0.13); }
        refs.forEach((r, i) => { if (!r.current) return; r.current.count = n[i]; r.current.instanceMatrix.needsUpdate = true; if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true; });
    }, [wallX, rail]);
    return <group>{BLOCK_GEOS.map((g, i) => <instancedMesh key={i} ref={refs[i]} args={[g, mat, 130]} frustumCulled={false} customDepthMaterial={DEPTH.tinted} castShadow receiveShadow />)}</group>;
};

// ── The sea ─────────────────────────────────────────────────────────────────

// Open water, dark and slow. Towards every beach one sees the sand through it, and the swell
// runs up as lines of surf. How deep it is anywhere it reads from `Shoals`.
const Sea = ({ shoals, fx }: { shoals: Shoals, fx: 'high' | 'low' }) => {
    const time = useRef({ value: 0 }), depths = useRef<{ value: THREE.Texture | null }>({ value: null }); depths.current.value = shoals.map;
    useEffect(() => () => shoals.map.dispose(), [shoals]);
    const mat = useMemo(() => {
        const m = new THREE.MeshStandardMaterial({ color: '#0f6287', roughness: 0.32 }), n = (v: number) => v.toFixed(1);
        // From field units to the grid: three stretches, the middle one finer
        const line = (v: string, from: number, a: number, b: number, to: number, [n0, n1, n2]: number[]) => `((${v} < ${n(a)} ? (${v} - ${n(from)}) * ${(n0 / (a - from)).toFixed(7)} : ${v} < ${n(b)} ? ${n(n0)} + (${v} - ${n(a)}) * ${(n1 / (b - a)).toFixed(7)} : ${n(n0 + n1)} + (${v} - ${n(b)}) * ${(n2 / (to - b)).toFixed(7)}) + 0.5) / ${n(n0 + n1 + n2 + 1)}`;
        m.onBeforeCompile = s => {
            s.uniforms.uTime = time.current; s.uniforms.uShoals = depths.current; Object.assign(s.uniforms, HOLES);
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xz;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                uniform float uTime; uniform sampler2D uShoals; varying vec2 vSea; ${PIT_HEAD}
                float sh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
                float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(sh(i), sh(i + vec2(1.0, 0.0)), f.x), mix(sh(i + vec2(0.0, 1.0)), sh(i + vec2(1.0, 1.0)), f.x), f.y); }`)
                .replace('#include <map_fragment>', `#include <map_fragment>
                if (${IN_PIT('vSea')}) discard; // it lies under the island too, and a hole has water of its own
                float swell = sn(vSea * vec2(0.012, 0.03) + vec2(uTime * 0.05, uTime * 0.22));
                float chop = sn(vSea * vec2(0.045, 0.11) - vec2(uTime * 0.2, uTime * 0.35));
                diffuseColor.rgb *= 0.75 + 0.6 * swell;
                diffuseColor.rgb += vec3(0.5, 0.62, 0.68) * smoothstep(0.8, 0.97, chop * 0.62 + swell * 0.42) * 0.5;
                float depth = 28.0;
                if (vSea.x > ${n(X0)} && vSea.x < ${n(X1)} && vSea.y > ${n(Z0)} && vSea.y < ${n(Z1)}) depth = texture2D(uShoals, vec2(${line('vSea.x', X0, NEAR.x0, NEAR.x1, X1, shoals.x)}, ${line('vSea.y', Z0, NEAR.z0, NEAR.z1, Z1, shoals.z)})).r * 32.0 - 4.0;
                if (depth < 27.0) {
                    float grit = 0.6 * sn(vec2(vSea.x * 0.8 + vSea.y * 0.6, vSea.y * 0.8 - vSea.x * 0.6) * 0.23) + 0.4 * sn(vSea * 0.71), weed = smoothstep(0.55, 0.8, sn(vSea * 0.035 + 9.0));
                    vec3 clear = exp(-vec3(4.4, 1.15, 0.9) * smoothstep(-0.5, 15.0, depth));
                    vec3 shoal = vec3(0.78, 0.63, 0.34) * (0.84 + 0.26 * grit) * (1.0 - 0.45 * weed * smoothstep(2.0, 8.0, depth)) * clear + vec3(0.015, 0.4, 0.56) * (1.0 - clear);
                    diffuseColor.rgb = mix(shoal * (0.86 + 0.3 * swell), diffuseColor.rgb, smoothstep(8.0, 26.0, depth));
                    // Waves that come in, steeper the shallower it gets, and what is left of them on the sand
                    float luck = sn(vSea * 0.028), roll = fract(depth * 0.2 + uTime * 0.13 + luck * 1.7), wave = smoothstep(0.72, 0.9, roll) * smoothstep(1.0, 0.95, roll) * smoothstep(8.5, 2.5, depth) * smoothstep(0.3, 0.55, sn(vSea * 0.06 + uTime * 0.05));
                    float lap = smoothstep(1.5, 0.3, depth - 0.7 * sin(uTime * 0.82 + luck * 9.0)) * (0.55 + 0.45 * sn(vSea * 0.5 - uTime * 0.2));
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.97, 0.98), clamp(wave * 0.75 + lap * 0.85, 0.0, 0.92));
                }`);
        };
        m.customProgramCacheKey = () => 'sea' + [...shoals.x, ...shoals.z].join();
        return m;
    }, [fx]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => mat.dispose(), [mat]);
    useFrame(({ clock }) => { time.current.value = clock.elapsedTime; });
    return (
        <mesh name="sea" rotation={[-Math.PI / 2, 0, 0]} position={[CANVAS_WIDTH / 2, SEA_LEVEL - 1.15, 0]} material={mat} receiveShadow>
            <planeGeometry args={[9000, 9000]} />
        </mesh>
    );
};

export const Country = React.memo(({ mapType, terrain, fx }: { mapType: MapType, terrain: TerrainObject[], fx: 'high' | 'low' }) => {
    const channels = channelsOf(terrain);
    const rail = terrain.find(t => t.type === 'rail')?.rail;
    const made = useMemo(() => mapType === MapType.URBAN ? null : buildCountry(mapType, channels, mapType === MapType.ARCHIPELAGO ? { far: fx === 'low' ? 60 : 36, near: fx === 'low' ? { ...NEAR, step: 12 } : NEAR } : { far: fx === 'low' ? 44 : 36 }, rail), [mapType, channels, fx, rail]), geo = made?.geo;
    useEffect(() => () => geo?.dispose(), [geo]);
    return (
        <group>
            {made?.shoals && <Sea shoals={made.shoals} fx={fx} />}
            {mapType === MapType.URBAN && <City wallX={channels[0]?.pts[0].x ?? CANVAS_WIDTH / 2} rail={rail} />}
            {geo && <mesh name="country" geometry={geo} material={landMaterial(mapType, true)} receiveShadow />}
            {mapType === MapType.VOLCANO && <Cone channels={channels} rail={rail} fx={fx} />}
            {WOODS[mapType] && fx !== 'low' && <Woods mapType={mapType} channels={channels} rail={rail} />}
        </group>
    );
});
