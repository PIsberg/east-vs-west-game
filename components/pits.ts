// @lat: [[lat.md/scenery#Scenery#Craters]]
import * as THREE from 'three';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../constants';
import { MapType, type TerrainObject } from '../types';
import { PITS, PIT_EDGE, type Pit } from '../utils/relief';

// ── Where the ground has holes ──────────────────────────────────────────────
// A crater of the rules is a real hole. Three things have to agree on where it is: the height
// everything stands at (PITS in utils/relief.ts), the land, which is not drawn there (a small
// map of the field that its shader reads), and the bowl in its place (Craters.tsx).

const CELL = 3, PAD = 90, W = Math.ceil((CANVAS_WIDTH + PAD * 2) / CELL), H = Math.ceil((CANVAS_HEIGHT + PAD * 2) / CELL); // PAD: a hill reaches out beyond the field, and one can aim there
const inside = new Uint8Array(W * H), map = new THREE.DataTexture(inside, W, H, THREE.RedFormat); // how far inside a hole, 32 units over its range, half is the edge
map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
export const HOLES = { uPits: { value: map }, uDug: { value: 0 } }; // uDug: is there any? A field nobody has shot at pays nothing
export const PIT_HEAD = 'uniform sampler2D uPits; uniform float uDug;';
/** GLSL: is the place `at` (in field units) in a hole? Needs PIT_HEAD and the uniforms in HOLES */
export const IN_PIT = (at: string) => `(uDug > 0.0 && ${at}.x > -${PAD}.0 && ${at}.x < ${CANVAS_WIDTH + PAD}.0 && ${at}.y > -${PAD}.0 && ${at}.y < ${CANVAS_HEIGHT + PAD}.0 && texture2D(uPits, (${at} + ${PAD}.0) / vec2(${W * CELL}.0, ${H * CELL}.0)).r > 0.5)`;

export interface Hole extends Pit { t: TerrainObject; natural: boolean; fresh: boolean; closing: boolean }
const holes = new Map<TerrainObject, Hole>();
let seen = new WeakSet<TerrainObject>(), list: TerrainObject[] | null = null;
/** Goes up whenever a hole opens, closes or changes */
export const WORKS = { version: 0 };
export const holesNow = () => holes;

const paint = () => {
    inside.fill(0);
    for (const p of holes.values()) {
        const edge = p.r * PIT_EDGE - 1.2, far = edge + 17;
        for (let j = Math.max(0, Math.floor((p.z + PAD - far) / CELL)); j <= Math.min(H - 1, Math.floor((p.z + PAD + far) / CELL)); j++) for (let i = Math.max(0, Math.floor((p.x + PAD - far) / CELL)); i <= Math.min(W - 1, Math.floor((p.x + PAD + far) / CELL)); i++) {
            const v = 127.5 + (edge - Math.hypot((i + 0.5) * CELL - PAD - p.x, (j + 0.5) * CELL - PAD - p.z)) * 8, q = j * W + i;
            if (v > inside[q]) inside[q] = Math.min(255, v);
        }
    }
    HOLES.uDug.value = holes.size; map.needsUpdate = true; WORKS.version++;
    PITS.length = 0; PITS.push(...holes.values());
};
/** What stands beside it stays where it is, on ground of its own */
const footing = (t: TerrainObject): number => t.state === 'broken' && t.type !== 'tree' ? 0 : t.type === 'rock' ? 13 : t.type === 'tree' ? 4 : t.type === 'wreck' ? 15 : t.type === 'building' ? Math.max(t.width || t.size * 2.6, t.height || t.size * 2) / 2 + 3 : t.type === 'crate' || t.type === 'barrel' ? t.size : 0;

/** Compares the holes with the craters of the rules. Called while the scene renders, before anything asks how high it stands */
export const dig = (terrain: TerrainObject[], mapType: MapType, posts: { x: number; y: number; r: number }[]) => {
    let changed = false;
    if (terrain !== list) {
        if (!terrain.some(t => seen.has(t))) { changed = holes.size > 0; holes.clear(); seen = new WeakSet(); } // another battlefield
        for (const t of terrain) seen.add(t);
        list = terrain;
    }
    let open = 0;
    for (const t of terrain) {
        if (t.type !== 'crater') continue;
        open++; if (holes.has(t)) continue;
        const r = t.size, natural = !!t.natural, keep: Pit['keep'] = [];
        for (const o of terrain) { const k = footing(o); if (k && Math.hypot(o.x - t.x, o.y - t.y) < r * PIT_EDGE + k + 7) keep.push([o.x, o.y, k]); }
        for (const p of posts) if (Math.hypot(p.x - t.x, p.y - t.y) < r * PIT_EDGE + p.r + 7) keep.push([p.x, p.y, p.r]);
        holes.set(t, { t, x: t.x, z: t.y, r, natural, fresh: !natural, closing: false, level: 1, keep, turn: Math.abs(Math.sin(t.x * 12.9 + t.y * 78.2) * 43758.5) % 6.283, deep: Math.min(12, r * (natural ? 0.25 : 0.28)), rim: r * (natural ? 0.09 : mapType === MapType.URBAN ? 0.03 : 0.065) });
        changed = true;
    }
    // The oldest is filled in when there are too many: it closes, and does not just vanish
    if (open < holes.size) for (const h of holes.values()) if (!h.closing && !terrain.includes(h.t)) { h.closing = true; WORKS.version++; }
    if (changed) paint();
};
/** Time goes by for the ones that close. True when anything changed */
export const settleHoles = (dt: number): boolean => {
    let any = false, gone = false;
    for (const h of holes.values()) if (h.closing) { h.level = Math.max(0, h.level - dt / 2.5); any = true; if (!h.level) { holes.delete(h.t); gone = true; } }
    if (gone) paint(); else if (any) WORKS.version++;
    return any;
};
/** For whatever lies flat on the ground and is no part of it (a road, a painted ring): not over a hole */
export const cutByPits = (s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => {
    Object.assign(s.uniforms, HOLES);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPitAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPitAt = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec2 vPitAt; ${PIT_HEAD}\nvoid main() {\nif (${IN_PIT('vPitAt')}) discard;`);
};
