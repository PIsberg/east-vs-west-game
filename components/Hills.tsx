// @lat: [[lat.md/scenery#Scenery#Hills]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { MapType, Team, type Particle, type TerrainObject, type Unit } from '../types';
import { UNIT_CONFIG, getMoveClass } from '../constants';
import { railX } from '../goldTrain';
import { CRAG, HILL_HEIGHT, chance, type Cliff, type Hill } from '../utils/hills';
import type { Relief } from '../utils/relief';
import { landMaterial, plainLand, vnoise, worldUV } from './Landscape';
import { GROUND_TILE, lcg } from './groundTexture';
import { DEPTH, Kit } from './kit';
import { Blasts, GEO } from './loose';
import { cutByPits } from './pits';

// ── The hills of the field ──────────────────────────────────────────────────
// What a hill is for, in the rules: whoever is on it shoots further and faster, and pays for it
// with a slow climb. Its shape is in utils/hills.ts. Here is what it is made of, what comes
// loose on it under fire and under tracks, and the glass that stands up there while it is held.

const LOOK: Record<MapType, { crown: string; mix: number; flank: string; flankMix: number }> = {
    [MapType.COUNTRYSIDE]: { crown: '#8fae48', mix: 0.42, flank: '#3a4f1c', flankMix: 0.3 },
    [MapType.URBAN]:       { crown: '#7b746c', mix: 0.75, flank: '#4b4641', flankMix: 0.8 },
    [MapType.DESERT]:      { crown: '#ecc386', mix: 0.55, flank: '#a56f36', flankMix: 0.35 },
    [MapType.ARCHIPELAGO]: { crown: '#7fbf62', mix: 0.42, flank: '#1f5c30', flankMix: 0.3 },
    [MapType.WINTER]:      { crown: '#ffffff', mix: 0.6, flank: '#a9bfd2', flankMix: 0.55 },
    [MapType.VOLCANO]:     { crown: '#b09f93', mix: 0.72, flank: '#2b2120', flankMix: 0.72 },
    [MapType.MOON]:        { crown: '#c3c4c9', mix: 0.55, flank: '#5f6066', flankMix: 0.5 },
};
/** The rock: its faces, its level tops (`bare`: the share of them nothing grows on) and the band half way up a face, which stands out by `notch` */
const STONE: Record<MapType, { face: string[]; top: string[]; cover: string; bare: number; veil: number; band?: string[]; notch: number }> = {
    [MapType.COUNTRYSIDE]: { face: ['#9a948a', '#8a847a', '#a8a196'], top: ['#a19b8f', '#938d82'], cover: '#7f9a42', bare: 0.35, veil: 0.35, notch: 0.5 },
    [MapType.URBAN]:       { face: ['#4f4744', '#7c5345', '#5a514d', '#6c4a3e'], top: ['#8f9195', '#85817c', '#9b9da1'], cover: '#7b746c', bare: 0.8, veil: 0.6, band: ['#b0b2b6', '#a3a5aa'], notch: 1.3 },
    [MapType.DESERT]:      { face: ['#b4693f', '#9c5631', '#c27f4d'], top: ['#dcae76', '#d0a069'], cover: '#e2b87f', bare: 0.55, veil: 0.6, band: ['#dcb07c', '#cf9a63'], notch: -1.1 },
    [MapType.ARCHIPELAGO]: { face: ['#c2bbaa', '#a59e8c', '#7f7b6c', '#d0cabb'], top: ['#b9b2a0', '#a9a28f'], cover: '#4f9a4a', bare: 0.3, veil: 0.4, notch: -1 },
    [MapType.WINTER]:      { face: ['#5d6875', '#4d5763', '#6d7986', '#a5c6dc'], top: ['#f2f7fc'], cover: '#f6fafe', bare: 0, veil: 0.92, notch: 0.4 },
    [MapType.VOLCANO]:     { face: ['#3f3839', '#4b4342', '#352f30'], top: ['#6f6561', '#5f5652', '#7c716c'], cover: '#5f5652', bare: 1, veil: 1, notch: 0 },
    [MapType.MOON]:        { face: ['#8f929a', '#7e8189', '#9da0a8'], top: ['#b5b7bd', '#a6a8ae'], cover: '#a9abb0', bare: 0.5, veil: 0.5, notch: 0.6 },
};

const smoothstep = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Color();

const build = (hill: Hill, relief: Relief, map: MapType, plain: boolean): THREE.BufferGeometry => {
    const { rail } = relief, pos: number[] = [], tint: number[] = [], skin: number[] = [], idx: number[] = [], look = LOOK[map], stone = STONE[map], crown = new THREE.Color(look.crown), flank = new THREE.Color(look.flank);
    // Turf. Rings that follow its foot, close together where a cliff breaks off and where the railway cuts through
    const cut = !!rail && Math.abs(railX(rail, hill.z) - hill.x) < hill.r + 45, edges = hill.cliffs.length ? hill.cliffs[0].rows : [];
    const rings = (cut ? Array.from({ length: plain ? 22 : 34 }, (_, i) => 1.1 * ((i + 1) / (plain ? 22 : 34)) ** 0.9) : [0.12, 0.24, 0.35, 0.44, 0.52, 0.62, 0.72, 0.82, 0.92, 1, 1.05, 1.1]).concat(edges.length ? [edges[0] - 0.006, edges[0] + 0.014, edges[edges.length - 1] - 0.01, edges[edges.length - 1] + 0.012] : []).sort((a, b) => a - b);
    const segs = cut ? (plain ? 72 : 110) : plain ? 44 : 76;
    const put = (t: number, a: number) => {
        const d = t * hill.r * hill.edge(a), x = hill.x + Math.cos(a) * d, z = hill.z + Math.sin(a) * d, rock = hill.crag(x, z), h = rock ? Math.max(0, relief.swell(x, z) - 3.5) : relief.bare(x, z);
        // The foot dips under the ground plane (y -1), so the hill has no edge
        pos.push(x - hill.x, h - 1.2 * (1 - Math.min(1, h / 4)), z - hill.z);
        const k = h / HILL_HEIGHT, top = smoothstep(0.45, 0.95, k), side = smoothstep(0.02, 0.3, k) * (1 - smoothstep(0.5, 0.9, k));
        const grain = 0.75 + 0.5 * vnoise(x / 13, z / 13), wTop = top * look.mix * grain, wSide = side * look.flankMix * grain, w = Math.min(0.95, wTop + wSide + (rock ? 0.35 : 0));
        C.copy(flank).lerp(crown, wTop + wSide > 0 ? wTop / (wTop + wSide) : 0); tint.push(C.r, C.g, C.b, w);
    };
    put(0, 0); for (const t of rings) for (let s = 0; s < segs; s++) put(t, s / segs * Math.PI * 2);
    for (let s = 0; s < segs; s++) idx.push(0, 1 + (s + 1) % segs, 1 + s);
    for (let r = 1; r < rings.length; r++) for (let s = 0; s < segs; s++) { const a = 1 + (r - 1) * segs + s, b = 1 + (r - 1) * segs + (s + 1) % segs; idx.push(a, b, a + segs, b, b + segs, a + segs); }
    // And the blocks of its cliffs
    for (const c of hill.cliffs) ledges(c);

    function ledges(c: Cliff) {
        const n = c.rows.length - 1, tones = (list: string[], luck: number) => C.set(list[Math.floor(luck * list.length) % list.length]).multiplyScalar(1.16 * (0.92 + 0.16 * ((luck * 7) % 1)));
        const quad = (p: THREE.Vector3[], out: THREE.Vector3, alpha: number) => { // one face, one shade, the right way round
            N.crossVectors(A.subVectors(p[1], p[0]), B.subVectors(p[2], p[0])); const l = N.dot(out) < 0 ? [p[0], p[3], p[2], p[1]] : p, at = pos.length / 3;
            for (const v of l) { pos.push(v.x, v.y, v.z); tint.push(C.r, C.g, C.b, alpha); if (Math.abs(out.y) < 0.5) skin.push(at + l.indexOf(v), v.x * out.z - v.z * out.x + hill.x, v.y + hill.z); } idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
        };
        const corner = (i: number, k: number) => { const at = (i * (c.cols + 1) + k) * 2; return { x: c.corners[at], z: c.corners[at + 1] }; };
        const ground = (x: number, z: number) => Math.max(0, relief.swell(hill.x + x, hill.z + z) - 3);
        for (let i = 0; i < n; i++) for (let k = 0; k < c.cols; k++) {
            const top = c.top[i * c.cols + k]; if (top !== top) continue;
            const q = [corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k)], mine = chance(c.seed, k, i + 31), tip = (j: number) => (chance(c.seed + j, k, i) - 0.5) * 0.9 - (j > 1 ? 0.5 : 0);
            const up = q.map((v, j) => new THREE.Vector3(v.x, top + tip(j), v.z)), bare = mine < stone.bare, { bevel } = CRAG[map], mx = (q[0].x + q[2].x) / 2, mz = (q[0].z + q[2].z) / 2;
            const lid = bevel ? up.map(v => { const far = Math.hypot(mx - v.x, mz - v.z) || 1, k = Math.min(0.4, bevel * 1.3 / far); return new THREE.Vector3(v.x + (mx - v.x) * k, v.y, v.z + (mz - v.z) * k); }) : up;
            if (bare) tones(stone.top, (mine * 9.7) % 1); else C.set(stone.cover).multiplyScalar(0.94 + 0.12 * ((mine * 13) % 1));
            quad(lid, UP, bare ? 1 : stone.veil);
            if (bevel) { // its edges, worn off
                for (const v of up) v.y -= bevel * (0.7 + 0.5 * mine);
                for (let j = 0; j < 4; j++) { tones(stone.top, chance(c.seed + j, k, i + 3)); quad([lid[j], lid[(j + 1) % 4], up[(j + 1) % 4], up[j]], UP, 1); }
            }
            // Its faces: to the block below, to the ones beside it, and to the one above where that is lower
            for (const [j, di, dk] of [[2, 1, 0], [1, 0, 1], [3, 0, -1], [0, -1, 0]] as const) {
                const u = up[j], v = up[(j + 1) % 4], ni = i + di, nk = k + dk, other = ni >= 0 && ni < n && nk >= 0 && nk < c.cols ? c.top[ni * c.cols + nk] : NaN;
                const low = (w: THREE.Vector3) => Math.min(w.y - 0.1, (other === other ? other : ground(w.x, w.z)) - 1.4), lu = low(u), lv = low(v), drop = Math.max(u.y - lu, v.y - lv) - 1.4; if (drop < 0.3) continue;
                const out = N2.set((u.x + v.x) / 2 - (up[0].x + up[2].x) / 2, 0, (u.z + v.z) / 2 - (up[0].z + up[2].z) / 2).normalize().clone(), down = (w: THREE.Vector3, y: number, o: number) => new THREE.Vector3(w.x + out.x * o, y, w.z + out.z * o);
                const luck = chance(c.seed + j, i, k + 5), bed = map === MapType.DESERT ? chance(c.seed, i, 99) : luck; // a bed of sandstone is one colour all the way round
                if (drop > 3.2 && stone.notch) {
                    const share = map === MapType.URBAN ? 2.6 / drop : map === MapType.DESERT ? 0.58 : 0.35 + 0.3 * luck, mu = u.y + (lu - u.y) * share, mv = v.y + (lv - v.y) * share, o = stone.notch * (0.6 + 0.6 * luck);
                    if (stone.band && map === MapType.URBAN) { // the floors of what stood here
                        const a = down(u, u.y, o), b = down(v, v.y, o), a2 = down(u, mu, o), b2 = down(v, mv, o);
                        tones(stone.band, luck); quad([u, v, b, a], UP, 1); quad([a, b, b2, a2], out, 1); C.multiplyScalar(0.4); quad([a2, b2, down(v, mv, 0), down(u, mu, 0)], DOWN, 1);
                        tones(stone.face, bed); quad([down(u, mu, 0), down(v, mv, 0), down(v, lv, 0), down(u, lu, 0)], out, 1);
                    } else {
                        const a = down(u, mu, o), b = down(v, mv, o);
                        tones(stone.face, bed); quad([u, v, b, a], out, 1); if (stone.band) tones(stone.band, chance(c.seed, i, 98)); else C.multiplyScalar(0.8); quad([a, b, down(v, lv, o * 0.4), down(u, lu, o * 0.4)], out, 1);
                    }
                } else { tones(stone.face, bed); quad([u, v, down(v, lv, 0), down(u, lu, 0)], out, 1); }
            }
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 4)); geo.setIndex(idx); geo.computeVertexNormals(); worldUV(geo, hill.x, hill.z);
    // What stands upright takes its grain from the way it faces, or it would be drawn out to the length of the face
    const uv = geo.getAttribute('uv'); for (let i = 0; i < skin.length; i += 3) uv.setXY(skin[i], skin[i + 1] / GROUND_TILE, skin[i + 2] / GROUND_TILE);
    return geo;
};
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), N2 = new THREE.Vector3();

// In the city a hill is what is left of a block: broken masonry on top, iron sticking out of the floors
const BOX = new THREE.BoxGeometry(1, 1, 1);
const masonry = (hill: Hill, relief: Relief): THREE.BufferGeometry | null => {
    const rnd = lcg(Math.abs(Math.round(hill.x * 7919 + hill.z * 104729))), kit = new Kit(), tones = ['#5f6168', '#4c4a49', '#7a5647', '#83878d'];
    for (let i = 0; i < 34; i++) {
        const a = rnd() * Math.PI * 2, d = hill.r * (0.08 + rnd() * 0.84), lx = Math.cos(a) * d, lz = Math.sin(a) * d, s = 2.4 + rnd() * 6, tone = tones[Math.floor(rnd() * tones.length)], rx = (rnd() - 0.5) * 1.1, ry = rnd() * 6.28, rz = (rnd() - 0.5) * 1.1, w = 1 + rnd(), h = 0.3 + rnd() * 0.5, l = 0.6 + rnd() * 0.6;
        if (relief.rail && Math.abs(railX(relief.rail, hill.z + lz) - hill.x - lx) < 16 + s) continue;
        const y = relief.bare(hill.x + lx, hill.z + lz); kit.box(s * w, s * h, s * l, tone, [lx, y + s * h * 0.12, lz], [rx, ry, rz]);
        if (i % 3 === 0) for (let k = 0; k < 3; k++) kit.post(0.24, 0.24, 7 + rnd() * 5, '#7a4a30', [lx + (rnd() - 0.5) * s, y + 3, lz + (rnd() - 0.5) * s], 4);
    }
    return kit.parts.length ? kit.done() : null;
};
const MAT_DRESS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
// Its shadow has the same holes as the hill, or it would lie in them
const HILL_SHADOW = new THREE.MeshDepthMaterial(); HILL_SHADOW.onBeforeCompile = cutByPits; HILL_SHADOW.dispose = () => {};

export const HillMesh = ({ hill, relief, mapType }: { hill: TerrainObject, relief: Relief, mapType: MapType }) => {
    const [geo, dress] = useMemo(() => { const h = relief.hills.find(h => h.x === hill.x && h.z === hill.y)!; return [build(h, relief, mapType, plainLand()), mapType === MapType.URBAN ? masonry(h, relief) : null]; }, [hill, relief, mapType]);
    useEffect(() => () => { geo.dispose(); dress?.dispose(); }, [geo, dress]);
    return <group name="hill">
        <mesh geometry={geo} material={landMaterial(mapType, true)} receiveShadow castShadow customDepthMaterial={HILL_SHADOW} />
        {dress && <mesh geometry={dress} material={MAT_DRESS} receiveShadow castShadow />}
    </group>;
};

// ── What comes loose ────────────────────────────────────────────────────────
// Stones, clods, lumps of snow. A blast sends them down, and so does whoever climbs. They roll
// the way the ground falls, off one ledge and onto the next, and lie where they come to rest.

interface Stone { on: 0 | 1 | 2; wait: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; far: number; q: THREE.Quaternion; shape: THREE.Vector3; tone: number }
const LUMPS: Record<MapType, { rock: string[]; soil: string[]; grows?: number }> = {
    [MapType.COUNTRYSIDE]: { rock: ['#a39d92', '#8a857c'], soil: ['#5a4427', '#6b5230'] },
    [MapType.URBAN]:       { rock: ['#8b8e92', '#8a5140', '#a59f94'], soil: ['#5c5854', '#7a5647'] },
    [MapType.DESERT]:      { rock: ['#b4693f', '#d29b66'], soil: ['#c08a50', '#a8743f'] },
    [MapType.ARCHIPELAGO]: { rock: ['#b5ae9e', '#97907f'], soil: ['#6b5733', '#54452a'] },
    [MapType.WINTER]:      { rock: ['#eaf1f8', '#dfe8f1', '#66717e'], soil: ['#f2f7fc', '#e4ecf4'], grows: 0.05 }, // and snow picks up snow on its way
    [MapType.VOLCANO]:     { rock: ['#3a3334', '#6b625e'], soil: ['#2c2626', '#4a413f'] },
    [MapType.MOON]:        { rock: ['#9a9da5', '#b0b3bb'], soil: ['#8b8d93', '#a3a5ab'] },
};
const PER_HILL = 12, SPARE = 170;
const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), AXIS = new THREE.Vector3();

// ── The glass on the crown ──────────────────────────────────────────────────
// What a hill gives is range. So whoever holds one sets up a scissor telescope at the edge that
// looks at the enemy, and it follows whoever is nearest. It folds when nobody is left up there.

const LEGS = (() => { const k = new Kit(); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.add(new THREE.CylinderGeometry(0.34, 0.26, 11.6, 5), '#8b8f78', [Math.cos(a) * 2, 5.3, Math.sin(a) * 2], [Math.sin(a) * 0.36, 0, -Math.cos(a) * -0.36]); } return k.box(4.4, 3.4, 2.6, '#7f8b66', [-5.4, 1.7, 3.4], [0, 0.4, 0]).box(3.4, 0.5, 0.3, '#23261f', [-5, 2.7, 4.7], [0, 0.4, 0]).post(0.1, 0.16, 22, '#5d6158', [-6.6, 13.5, 3], 4).done(); })();
const HEAD = new Kit().ball(1.1, '#8f9680', [0, 0, 0]).box(1.9, 1.7, 3.2, '#c3cbab', [0, 1.2, 0])
    .add(new THREE.CylinderGeometry(0.62, 0.7, 9.5, 8), '#c3cbab', [0.2, 6, 2.5], [0.3, 0, 0]).add(new THREE.CylinderGeometry(0.62, 0.7, 9.5, 8), '#c3cbab', [0.2, 6, -2.5], [-0.3, 0, 0])
    .box(2.1, 1.7, 1.6, '#a5ad90', [0.8, 10.9, 4], [0.3, 0, 0]).box(2.1, 1.7, 1.6, '#a5ad90', [0.8, 10.9, -4], [-0.3, 0, 0]).box(0.16, 1.2, 1.2, '#a9dcf2', [1.9, 10.9, 4], [0.3, 0, 0]).box(0.16, 1.2, 1.2, '#a9dcf2', [1.9, 10.9, -4], [-0.3, 0, 0])
    .add(new THREE.CylinderGeometry(0.42, 0.5, 2.2, 7), '#4a4e48', [-1.6, 1.8, 0.8], [0, 0, 1.3]).add(new THREE.CylinderGeometry(0.42, 0.5, 2.2, 7), '#4a4e48', [-1.6, 1.8, -0.8], [0, 0, 1.3]).done();
interface Glass { hill: Hill; team: Team | null; up: number; yaw: number; x: number; y: number; z: number; gone: number; since: number; tip: number; mark: string | null }

interface Mem { key: string; stones: Stone[]; next: number; glasses: Glass[]; was: Map<string, { x: number; y: number; far: number; n: number }>; n: number }
let kept: Mem | null = null; // a switch of the effects builds the scene anew, and what lies about goes on lying there

export const Heights = ({ relief, terrain, avoid, units, particles, mapType, paint }: { relief: Relief, terrain: TerrainObject[], avoid: { x: number; y: number; r: number }[], units: Unit[], particles: Particle[], mapType: MapType, paint: (team: Team) => string }) => {
    const live = useRef({ relief, units, particles }); live.current = { relief, units, particles };
    const rocks = useRef<THREE.InstancedMesh>(null!), legs = useRef<THREE.InstancedMesh>(null!), heads = useRef<THREE.InstancedMesh>(null!), blasts = useRef(new Blasts()).current;
    const hills = relief.hills, key = mapType + hills.map(h => `${h.x.toFixed(0)},${h.z.toFixed(0)}`).join(), lumps = LUMPS[mapType], tones = useMemo(() => [...lumps.rock, ...lumps.soil].map(c => new THREE.Color(c)), [lumps]);
    const mem = useMemo((): Mem => {
        if (kept?.key === key) return kept;
        const rnd = lcg(4711 + hills.length * 31 + Math.round(hills[0]?.x ?? 0)), stones: Stone[] = [];
        const lay = (x: number, z: number, r: number, tone: number, on: 0 | 1) => stones.push({ on, wait: 0, x, z, y: 0, vx: 0, vy: 0, vz: 0, r, far: 0, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)), shape: new THREE.Vector3(1, 0.7 + rnd() * 0.3, 0.8 + rnd() * 0.3), tone });
        // What has come down in the years before lies at the foot of the cliffs
        for (const h of hills) for (let i = 0; i < PER_HILL; i++) {
            const c = h.cliffs[i % Math.max(1, h.cliffs.length)], a = c ? c.at + (rnd() - 0.5) * 1.8 * c.half : rnd() * 6.283, d = h.r * h.edge(a) * (0.95 + rnd() * rnd() * 0.24), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
            const free = (!relief.rail || Math.abs(railX(relief.rail, z) - x) > 16) && !terrain.some(t => (t.type === 'building' || t.type === 'bridge' || t.type === 'river') && Math.abs(t.x - x) < (t.width || 40) / 2 + 5 && Math.abs(t.y - z) < (t.height || 30) / 2 + 5);
            lay(x, z, 0.9 + rnd() * rnd() * 2.6, Math.floor(rnd() * lumps.rock.length), free ? 1 : 0);
        }
        for (let i = 0; i < SPARE; i++) lay(0, 0, 1, 0, 0);
        return kept = { key, stones, next: 0, was: new Map(), n: 0, glasses: hills.map(hill => ({ hill, team: null, up: 0, yaw: 0, x: hill.x, y: 0, z: hill.z, gone: 0, since: 0, tip: 0, mark: null })) };
    }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

    const showStone = (i: number) => {
        const s = mem.stones[i], r = s.on && s.wait <= 0 ? s.r : 0;
        rocks.current.setMatrixAt(i, M.compose(P.set(s.x, s.y, s.z), s.q, S.copy(s.shape).multiplyScalar(r * 1.7))); rocks.current.instanceMatrix.needsUpdate = true;
    };
    const showGlass = (i: number) => {
        const g = mem.glasses[i], e = g.up, pop = e > 0 && e < 1 ? 1 + 0.12 * Math.sin(e * Math.PI) : 1;
        Q.setFromAxisAngle(AXIS.set(Math.sin(g.yaw), 0, Math.cos(g.yaw)), -g.tip * 1.5);
        legs.current.setMatrixAt(i, M.compose(P.set(g.x, g.y, g.z), Q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, g.team === Team.EAST ? Math.PI : 0)), S.set(0.3 + 0.7 * e, Math.min(1, e * 1.6) * pop, 0.3 + 0.7 * e).multiplyScalar(e > 0 ? 1 : 0)));
        const k = Math.max(0, (e - 0.45) / 0.55); P.set(0, 10.8 * Math.min(1, e * 1.6), 0).applyQuaternion(Q).add(A.set(g.x, g.y, g.z));
        Q.setFromAxisAngle(AXIS, -g.tip * 1.5).multiply(new THREE.Quaternion().setFromAxisAngle(UP, -g.yaw));
        heads.current.setMatrixAt(i, M.compose(P, Q, S.set(1, k * pop, 0.25 + 0.75 * k).multiplyScalar(k > 0 ? 1 : 0)));
        legs.current.instanceMatrix.needsUpdate = heads.current.instanceMatrix.needsUpdate = true;
    };
    useEffect(() => {
        mem.stones.forEach((s, i) => { if (s.on === 1) s.y = live.current.relief.land(s.x, s.z) + s.r * 0.35; rocks.current.setColorAt(i, tones[s.tone]); showStone(i); });
        mem.glasses.forEach((g, i) => { heads.current.setColorAt(i, C.set(g.team ? paint(g.team) : '#ffffff')); showGlass(i); });
    }, [mem]); // eslint-disable-line react-hooks/exhaustive-deps

    /** Off it goes. `soil`: a clod, not a stone */
    const loosen = (x: number, z: number, r: number, vx: number, vy: number, vz: number, soil: boolean, wait = 0) => {
        const i = mem.next = (mem.next + 1) % SPARE, s = mem.stones[hills.length * PER_HILL + i];
        s.on = 2; s.wait = wait; s.x = x; s.z = z; s.y = live.current.relief.land(x, z) + r; s.vx = vx; s.vy = vy; s.vz = vz; s.r = r; s.far = 0; s.q.random();
        s.tone = soil ? lumps.rock.length + Math.floor(Math.random() * lumps.soil.length) : Math.floor(Math.random() * lumps.rock.length);
        rocks.current.setColorAt(hills.length * PER_HILL + i, tones[s.tone]); rocks.current.instanceColor!.needsUpdate = true;
    };
    /** The way the ground falls there, and how much */
    const falls = (x: number, z: number, e: number) => { const { swell } = live.current.relief; return { x: (swell(x - e, z) - swell(x + e, z)) / (2 * e), z: (swell(x, z - e) - swell(x, z + e)) / (2 * e) }; };

    useFrame((_, delta) => {
        if (!hills.length) return;
        const dt = Math.min(0.05, delta), moon = mapType === MapType.MOON, pull = moon ? 14 : 78, { land, crag, rail, swell } = live.current.relief; mem.n++;
        blasts.hear(live.current.particles, dt, b => {
            if (b.r < 9) return;
            for (const s of mem.stones) if (s.on === 1 && Math.hypot(s.x - b.x, s.z - b.y) < b.r * 0.9) { const dx = s.x - b.x, dz = s.z - b.y, d = Math.hypot(dx, dz) || 1; s.on = 2; s.vx = dx / d * 30; s.vz = dz / d * 30; s.vy = 18 + Math.random() * 16; }
            for (const h of hills) {
                if (Math.hypot(b.x - h.x, b.y - h.z) > h.r * 1.05) continue;
                for (let i = Math.round(THREE.MathUtils.clamp(b.r * 0.6, 5, 20)); i > 0; i--) {
                    const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * b.r * 0.6, x = b.x + Math.cos(a) * d, z = b.y + Math.sin(a) * d, f = falls(x, z, 4), rock = crag(x, z); if (swell(x, z) < 3) continue;
                    loosen(x, z, rock ? 1.2 + Math.random() * 2.8 : 0.8 + Math.random() * 1.6, Math.cos(a) * 9 + f.x * 26, 14 + Math.random() * 20, Math.sin(a) * 9 + f.z * 26, !rock, Math.random() * 0.25);
                }
            }
            for (const g of mem.glasses) if (g.up > 0 && Math.hypot(g.x - b.x, g.z - b.y) < b.r * 0.6 + 8) g.gone = 7; // it has to be fetched anew
        });
        // Whoever climbs kicks something loose: men a pebble now and then, a machine one clod after the other
        const up = mem.glasses.map(() => 0), seen = new Set<string>();
        for (const u of live.current.units) {
            if ((UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying || u.boarded) continue;
            const { x, y: z } = u.position; if (u.isOnHill) { const i = hills.findIndex(h => Math.hypot(h.x - x, h.z - z) < h.r * 0.72); if (i >= 0) up[i] |= u.team === Team.WEST ? 1 : 2; }
            if (swell(x, z) < 1) continue;
            let w = mem.was.get(u.id); if (!w) mem.was.set(u.id, w = { x, y: z, far: 0, n: 0 }); seen.add(u.id);
            const dx = x - w.x, dz = z - w.y, went = Math.hypot(dx, dz); w.x = x; w.y = z; if (!went || went > 20) continue;
            const f = falls(x, z, 5), steep = Math.hypot(f.x, f.z), foot = getMoveClass(u.type) === 'foot'; if (steep < 0.3) continue;
            w.far += went * (foot ? 0.5 : 1); if (w.far < 5) continue; w.far = 0; w.n++;
            const ux = dx / went, uz = dz / went, back = foot ? 2 : u.width * 0.3, off = (w.n % 2 ? 1 : -1) * (foot ? 2 : 6.5);
            loosen(x - ux * back - uz * off, z - uz * back + ux * off, foot ? 0.5 + Math.random() * 0.4 : 0.8 + Math.random() * 0.9, -ux * 8 + f.x * 12, 6 + Math.random() * 8, -uz * 8 + f.z * 12, !crag(x, z));
        }
        if (mem.n % 300 === 0) for (const id of mem.was.keys()) if (!seen.has(id)) mem.was.delete(id);

        mem.stones.forEach((s, i) => {
            if (s.on !== 2) return;
            if (s.wait > 0) { s.wait -= dt; return; }
            s.vy -= pull * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
            const g = land(s.x, s.z) + s.r * 0.4; let rests = false;
            if (s.y <= g) {
                s.y = g; const e = 1.2, hx = (land(s.x + e, s.z) - land(s.x - e, s.z)) / (2 * e), hz = (land(s.x, s.z + e) - land(s.x, s.z - e)) / (2 * e); N.set(-hx, 1, -hz).normalize();
                const into = s.vx * N.x + s.vy * N.y + s.vz * N.z; if (into < 0) { const k = into < -9 ? 1.28 : 1; s.vx -= k * into * N.x; s.vy -= k * into * N.y; s.vz -= k * into * N.z; }
                const slope = Math.hypot(hx, hz), drag = Math.exp(-(slope > 0.35 ? 0.7 : 2.6) * (moon ? 0.5 : 1) * dt); s.vx *= drag; s.vz *= drag;
                const v = Math.hypot(s.vx, s.vz); s.far += v * dt; if (lumps.grows && slope > 0.3 && s.r < 3.4) s.r += v * dt * lumps.grows;
                const off = rail ? s.x - railX(rail, s.z) : 99; if (Math.abs(off) < 9) s.vx += Math.sign(off || 1) * 60 * dt; // nothing stays on the line
                else if (v < 4 && slope < 0.5) rests = true;
            }
            const v = Math.hypot(s.vx, s.vz); if (v > 0.5) s.q.premultiply(Q.setFromAxisAngle(AXIS.set(s.vz / v, 0, -s.vx / v), v * dt / Math.max(0.8, s.r)));
            if (rests) { s.on = 1; s.vx = s.vy = s.vz = 0; }
            if (s.x < 2 || s.x > 798 || s.z < 90 || s.z > 470) s.on = 0;
            showStone(i);
        });

        mem.glasses.forEach((g, i) => {
            const h = g.hill, mine = g.team === Team.WEST ? 1 : g.team === Team.EAST ? 2 : 0, was = [g.up, g.yaw, g.tip];
            g.since = up[i] & mine ? 0 : g.since + dt; if (g.gone > 0) g.gone -= dt;
            if (g.gone > 0) { g.tip = Math.min(1, g.tip + dt * 2.6); if (g.gone < 4) g.up = Math.max(0, g.up - dt * 2); }
            else if (up[i] & mine || g.since < 3 && mine) { if (g.up === 0) g.tip = 0; g.up = Math.min(1, g.up + dt * 0.9); }
            else g.up = Math.max(0, g.up - dt * 1.4);
            if (g.up === 0 && g.gone <= 0 && (up[i] === 1 || up[i] === 2) && !(up[i] & mine)) { // somebody new, and nobody disputes it
                const team = up[i] === 1 ? Team.WEST : Team.EAST, ahead = team === Team.WEST ? 0 : Math.PI, spot = [0, 0.45, -0.45, 0.9, -0.9].flatMap(a => [0.4, 0.3, 0.48].map(k => ({ x: h.x + Math.cos(ahead + a) * h.r * k, z: h.z + Math.sin(ahead + a) * h.r * k })))
                    .find(p => !(rail && Math.abs(railX(rail, p.z) - p.x) < 30) && !avoid.some(a => Math.hypot(a.x - p.x, a.y - p.z) < a.r + 8) && !terrain.some(t => t.type !== 'hill' && t.type !== 'rail' && t.state !== 'broken' && Math.hypot(t.x - p.x, t.y - p.z) < (t.type === 'building' ? 40 : t.type === 'crater' ? t.size + 4 : 15)));
                if (spot) { g.team = team; g.x = spot.x; g.z = spot.z; g.yaw = ahead; g.tip = 0; g.since = 0; heads.current.setColorAt(i, C.set('#ffffff').lerp(A2.set(paint(team)), 0.55)); heads.current.instanceColor!.needsUpdate = true; }
            }
            if (g.up > 0) {
                g.y = land(g.x, g.z);
                let near = 430, want = (g.team === Team.WEST ? 0 : Math.PI) + Math.sin(mem.n * 0.008 + i) * 0.5; g.mark = null;
                for (const u of live.current.units) if (u.team !== g.team && !u.boarded && u.maxHealth > 0) { const d = Math.hypot(u.position.x - g.x, u.position.y - g.z); if (d < near) { near = d; g.mark = u.id; want = Math.atan2(u.position.y - g.z, u.position.x - g.x); } }
                const turn = Math.atan2(Math.sin(want - g.yaw), Math.cos(want - g.yaw)); if (g.tip === 0) g.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 1.1);
            }
            if (was[0] !== g.up || was[1] !== g.yaw || was[2] !== g.tip) showGlass(i);
        });
    });
    const n = Math.max(1, hills.length);
    return <group name="heights" userData={{ mem }}>
        <instancedMesh ref={rocks} args={[GEO.stone, undefined as any, mem.stones.length]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial roughness={0.95} /></instancedMesh>
        <instancedMesh ref={legs} args={[LEGS, undefined as any, n]} frustumCulled={false} raycast={() => {}} castShadow customDepthMaterial={DEPTH.instanced}><meshStandardMaterial vertexColors roughness={0.8} /></instancedMesh>
        <instancedMesh name="heads" ref={heads} args={[HEAD, undefined as any, n]} frustumCulled={false} raycast={() => {}} castShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial vertexColors roughness={0.7} /></instancedMesh>
    </group>;
};
const A2 = new THREE.Color();
