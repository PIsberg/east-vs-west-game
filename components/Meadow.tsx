// @lat: [[lat.md/scenery#Scenery#Grass and trodden ground]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CANVAS_HEIGHT, CANVAS_WIDTH, HORIZON_Y, UNIT_CONFIG, getMoveClass } from '../constants';
import { MapType, Particle, TerrainObject, Unit, UnitType } from '../types';
import { railX } from '../goldTrain';
import { TREAD, foliage, foliageShadow } from './Forest';
import { GEO_BOULDER, GEO_PEBBLE } from './flora';
import { lcg } from './groundTexture';
import { DEPTH } from './kit';
import { HOLES, IN_PIT, PIT_HEAD } from './pits';
import { Species, sprig } from './trees';
import { channelsOf } from '../utils/channels';
import { shoreline } from '../utils/relief';

// ── The ground remembers ────────────────────────────────────────────────────
// A small map of the field, three units to a cell, says where it has been trodden on, which
// way, and where it is burnt. Whatever stands no higher than a man reads it: grass lies
// flat in the direction a tank went, gets up again slowly where only men walked, and does
// not come back where it burnt. The land reads it too (soak in Landscape.tsx), so there is
// a worn path under the grass, a trail in the snow, and black earth where a tree stood in
// flames. Two things pass without leaving a mark: the ring a blast sends through the grass,
// and the wash under a helicopter.
//
// For the eye only: the rules have no grass. It knows the units the player can see, so
// nobody in the fog gives himself away by a trail that grows.

const CELL = 3, W = Math.ceil(CANVAS_WIDTH / CELL), H = Math.ceil(CANVAS_HEIGHT / CELL);
const marks = new Uint8Array(W * H * 4); // which way (128 is nowhere), how flat, how burnt
const tread = new THREE.DataTexture(marks, W, H);
tread.minFilter = tread.magFilter = THREE.LinearFilter;
TREAD.uTread.value = tread;
const wipe = () => { for (let i = 0; i < marks.length; i += 4) { marks[i] = marks[i + 1] = 128; marks[i + 2] = marks[i + 3] = 0; } tread.needsUpdate = true; };
wipe();
/** For the tests: how flat and how burnt it is at a place, 0 to 1, and which way it lies */
export const treadAt = (x: number, y: number) => { const i = (Math.floor(y / CELL) * W + Math.floor(x / CELL)) * 4; return { flat: marks[i + 2] / 255, burnt: marks[i + 3] / 255, x: marks[i] / 127.5 - 1, y: marks[i + 1] / 127.5 - 1 }; };

/** Presses the ground down, or burns it, in a round spot. The outermost cells stay clean: beyond them the land is untouched */
export const stamp = (x: number, y: number, r: number, flat: number, burnt: number, dx: number, dy: number, away = false) => {
    for (let j = Math.max(1, Math.floor((y - r) / CELL)); j <= Math.min(H - 2, Math.floor((y + r) / CELL)); j++) for (let i = Math.max(1, Math.floor((x - r) / CELL)); i <= Math.min(W - 2, Math.floor((x + r) / CELL)); i++) {
        const ox = (i + 0.5) * CELL - x, oy = (j + 0.5) * CELL - y, d = Math.hypot(ox, oy);
        if (d > r + 1) continue;
        const k = Math.min(1, 1.6 * (1 - d / (r + 1)) + 0.25), q = (j * W + i) * 4;
        // Fire licks further here than there, so a burnt patch has no clean edge
        const a = Math.atan2(oy, ox), lick = r < 7 ? k : Math.min(1, Math.max(0, 1.9 * (1 - d / (r + 1) * (1.12 + 0.13 * Math.sin(a * 5 + x) + 0.1 * Math.sin(a * 9 + y) + 0.12 * Math.sin(i * 2.1 + j * 1.3)))));
        const f = flat * k * 255, b = burnt * lick * 255;
        if (f >= marks[q + 2] * 0.8) { const ux = away ? ox / (d || 1) * 0.7 : dx, uy = away ? oy / (d || 1) * 0.7 : dy; /* short of 1: nobody drove here, so no prints */ marks[q] = 127.5 + ux * 127; marks[q + 1] = 127.5 + uy * 127; }
        if (f > marks[q + 2]) marks[q + 2] = f;
        if (b > marks[q + 3]) marks[q + 3] = b;
    }
    tread.needsUpdate = true;
};

// ── What grows where ────────────────────────────────────────────────────────

interface Sowing { kind: Species; n: number; from: number; to: number; tones: string[]; wide?: number; shadow?: boolean; patches?: boolean; bank?: [number, number] }
const SOWN: Partial<Record<MapType, Sowing[]>> = {
    [MapType.COUNTRYSIDE]: [
        { kind: 'grass', n: 2600, from: 3.4, to: 7.6, tones: ['#5c9a30', '#6aa838', '#79b040', '#8fae48'], patches: true },
        { kind: 'poppy', n: 150, from: 5, to: 7, tones: ['#e5392b', '#f2f2ec', '#f5cf3a', '#d94a7a'], patches: true },
        { kind: 'bush', n: 26, from: 8, to: 13, tones: ['#ffffff', '#e2f0c8', '#cfe6d2'], shadow: true },
        { kind: 'fern', n: 34, from: 3.4, to: 5.4, tones: ['#ffffff', '#e8ffd8'] },
        { kind: 'reed', n: 210, from: 9, to: 17, tones: ['#7f9c3c', '#8fa748', '#6f9038'], bank: [-4.5, 3] },
    ],
    [MapType.ARCHIPELAGO]: [
        { kind: 'grass', n: 2100, from: 3.4, to: 7.2, tones: ['#3f9a50', '#4fae58', '#63b657'], patches: true },
        { kind: 'poppy', n: 110, from: 5, to: 7.5, tones: ['#f0568a', '#f7f3ea', '#f6a93b'], patches: true },
        { kind: 'fern', n: 74, from: 4.5, to: 8, tones: ['#ffffff', '#d8ffe0', '#f0ffd0'], shadow: true },
        { kind: 'bush', n: 14, from: 8, to: 13, tones: ['#dff5df', '#ffffff'], shadow: true },
        { kind: 'reed', n: 70, from: 6, to: 11, tones: ['#7fae4c', '#8fbb58'], bank: [2, 9] },
    ],
    [MapType.DESERT]: [
        { kind: 'grass', n: 520, from: 3, to: 6.4, tones: ['#c9a35a', '#d8b56a', '#a98a48'], patches: true },
        { kind: 'scrub', n: 34, from: 6, to: 10, tones: ['#ffffff', '#e8d8b8'], shadow: true },
        { kind: 'agave', n: 22, from: 6, to: 9, tones: ['#ffffff', '#e8f0d8'], shadow: true },
        { kind: 'cactus', n: 15, from: 14, to: 21, tones: ['#ffffff', '#e4f2d6'], shadow: true },
    ],
    [MapType.WINTER]: [
        { kind: 'grass', n: 620, from: 3.4, to: 7, tones: ['#b9a878', '#c8b98c', '#a2946a'], patches: true },
        { kind: 'juniper', n: 20, from: 6, to: 10, tones: ['#ffffff'], shadow: true },
        { kind: 'scrub', n: 14, from: 7, to: 10, tones: ['#b8a89a', '#a09488'] },
        { kind: 'reed', n: 130, from: 8, to: 14, tones: ['#cdb17a', '#bfa068', '#d8c08c'], bank: [-3.5, 3] },
    ],
    [MapType.VOLCANO]: [
        { kind: 'grass', n: 240, from: 3, to: 5.6, tones: ['#7a6552', '#5e4d42', '#8a6f52'], patches: true },
        { kind: 'stalk', n: 30, from: 8, to: 13, tones: ['#ffffff', '#d8ccc2'], shadow: true },
    ],
};
/** Loose stones: cinders on the Volcano, pebbles on the Moon */
const STONES: Partial<Record<MapType, { n: number; size: number; tones: string[]; bank?: number }>> = {
    [MapType.COUNTRYSIDE]: { n: 150, size: 2.3, tones: ['#7c7a70', '#918d80', '#676860', '#8a7f6a'], bank: 1 },
    [MapType.ARCHIPELAGO]: { n: 90, size: 2, tones: ['#8f897c', '#a69c88', '#6f6d68'], bank: 1 },
    [MapType.WINTER]: { n: 90, size: 2.2, tones: ['#8b95a0', '#a5afb8', '#717c88'], bank: 1 },
    [MapType.VOLCANO]: { n: 70, size: 1.9, tones: ['#3a3230', '#2a2423', '#4c4039'] },
    [MapType.MOON]: { n: 130, size: 1.5, tones: ['#8f9096', '#7b7c82', '#a0a1a6'] },
    [MapType.DESERT]: { n: 130, size: 1.7, tones: ['#b98a55', '#a57746', '#cfa06a'], bank: 0.6 },
};
const MAT_STONE = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true });
MAT_STONE.onBeforeCompile = s => { // none over a hole
    Object.assign(s.uniforms, HOLES);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PIT_HEAD).replace('#include <begin_vertex>', `#include <begin_vertex>\nif (${IN_PIT('instanceMatrix[3].xz')}) transformed = vec3(0.0);`);
};

const Sown = React.memo(({ mapType, terrain, site, fx, lift, rock }: { mapType: MapType, terrain: TerrainObject[], site: string, fx: 'high' | 'low', lift: (x: number, z: number) => number, rock: (x: number, z: number) => boolean }) => {
    const group = useRef<THREE.Group>(null!);
    const plots = useMemo(() => (SOWN[mapType] ?? []).map(s => ({ ...s, n: fx === 'low' && s.kind === 'grass' ? s.n >> 1 : s.n, shape: sprig(s.kind) })), [mapType, fx]), stones = STONES[mapType];
    const made = useMemo(() => ({ paint: foliage({ meadow: true, plain: true }), shade: foliageShadow(undefined, true) }), [fx]);
    useEffect(() => () => made.paint.dispose(), [made]);
    useEffect(() => () => plots.forEach(p => p.shape.dispose()), [plots]);

    useEffect(() => {
        const rnd = lcg(5150 + mapType.length * 97), d = new THREE.Object3D(), c = new THREE.Color();
        const wet = terrain.filter(t => t.type === 'river' || t.type === 'bed').map(t => ({ x: t.x, y: t.y, w: (t.width || 40) / 2 + 8, h: (t.height || 22) / 2 + 8 }));
        const built = terrain.filter(t => t.type === 'bridge' || t.type === 'building').map(t => t.type === 'bridge'
            ? { x: t.x, y: t.y, w: (t.width || 85) / 2 + 120, h: (t.height || 40) * 0.3 + 2 }                    // the road that leads up to it, too
            : { x: t.x, y: t.y, w: (t.width || t.size * 2.6) / 2 + 3, h: (t.height || t.size * 2) / 2 + 3 });
        const stands = terrain.filter(t => t.type === 'rock' || t.type === 'tree');
        const rail = terrain.find(t => t.type === 'rail')?.rail, inside = (l: typeof wet, x: number, z: number, more: number) => l.some(b => Math.abs(x - b.x) < b.w + more && Math.abs(z - b.y) < b.h + more);
        const free = (x: number, z: number, more = 0) => !(rail && Math.abs(x - railX(rail, z)) < 13 + more) && !inside(wet, x, z, more) && !inside(built, x, z, more);
        const lush = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 0.021 + 1.7) * Math.cos(z * 0.027 - 0.4) + 0.22 * Math.sin(x * 0.053 + z * 0.041); // where it grows thick
        const sow = (mesh: THREE.InstancedMesh, n: number, from: number, to: number, tones: string[], patches: boolean, stone: boolean, p0 = 0.02, bank?: [number, number], share = bank ? 1 : 0) => {
            let k = 0;
            for (let tries = 0; tries < n * 9 && k < n; tries++) {
                let x = 12 + rnd() * (CANVAS_WIDTH - 24), z = HORIZON_Y + 12 + rnd() * (CANVAS_HEIGHT - HORIZON_Y - 20);
                if (patches && stands.length && rnd() < 0.16) { const s = stands[Math.floor(rnd() * stands.length)], a = rnd() * 6.283, r = 7 + rnd() * 13; x = s.x + Math.cos(a) * r; z = s.y + Math.sin(a) * r; } // nobody mows round a rock
                const thick = lush(x, z), wade = !!bank && channels.length > 0 && (share === 1 || rnd() < share);
                if (wade) { // along the water, in stands with room between them
                    const ch = channels[Math.floor(rnd() * channels.length)], side = rnd() < 0.5 ? -1 : 1, d = bank![0] + rnd() * (bank![1] - bank![0]);
                    if (!stone && Math.sin(z * 0.041 + side * 2 + ch.width) + Math.sin(z * 0.093 - side) * 0.7 < 0.25) continue;
                    x = ch.xAt(z) + side * (ch.width / 2 + d - shoreline(z, side));
                    if (rail && Math.abs(x - railX(rail, z)) < 11 || inside(built, x, z, 3)) continue;
                } else
                if (patches && rnd() > thick * thick * 1.5 + 0.06) continue;
                if (z < HORIZON_Y + 8 || z > CANVAS_HEIGHT - 4 || (!wade && (!free(x, z, patches || stone ? 0 : 9) || rock(x, z)))) continue;
                const s = from + (to - from) * (patches ? 0.65 * thick + 0.35 * rnd() : rnd());
                d.position.set(x, lift(x, z) - (stone ? s * 0.2 : p0 * s), z); d.rotation.set(0, rnd() * 6.283, 0); d.scale.set(s, s * (stone ? 0.6 : 0.88 + rnd() * 0.24), s);
                d.updateMatrix(); mesh.setMatrixAt(k, d.matrix);
                mesh.setColorAt(k++, c.set(tones[Math.floor(rnd() * tones.length)]).multiplyScalar(0.86 + rnd() * 0.24));
            }
            mesh.count = k; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        };
        const channels = mapType === MapType.URBAN || mapType === MapType.MOON || mapType === MapType.VOLCANO ? [] : channelsOf(terrain);
        const beds = group.current.children as THREE.InstancedMesh[];
        plots.forEach((p, i) => sow(beds[i], p.n, p.from, p.to, p.tones, !!p.patches, false, p.kind === 'grass' ? 0.12 : 0.02, p.bank));
        if (stones) sow(beds[plots.length], stones.n, stones.size * 0.5, stones.size * 1.5, stones.tones, false, true, 0, stones.bank ? [-6.5, 5] : undefined, stones.bank);
    }, [mapType, plots, stones, site, lift]); // eslint-disable-line react-hooks/exhaustive-deps

    return <group ref={group} name="meadow" userData={{ treadAt, waves: TREAD.uWaves.value, chop: TREAD.uChop.value }}>
        {plots.map(p => <instancedMesh key={p.kind} name={p.kind} args={[p.shape, made.paint, p.n]} frustumCulled={false} raycast={() => {}} receiveShadow castShadow={!!p.shadow} customDepthMaterial={made.shade} />)}
        {stones && <instancedMesh name="stones" args={[fx === 'low' ? GEO_PEBBLE : GEO_BOULDER, MAT_STONE, stones.n]} frustumCulled={false} raycast={() => {}} receiveShadow castShadow customDepthMaterial={DEPTH.tinted} />}
    </group>;
}, (a, b) => a.site === b.site && a.mapType === b.mapType && a.fx === b.fx && a.lift === b.lift);

// ── Who treads on it ────────────────────────────────────────────────────────

export const Meadow = ({ terrain, units, particles, mapType, lift, rock, fx }: {
    terrain: TerrainObject[], units: Unit[], particles: Particle[], mapType: MapType, lift: (x: number, z: number) => number, rock: (x: number, z: number) => boolean, fx: 'high' | 'low',
}) => {
    const live = useRef({ terrain, units, particles }); live.current = { terrain, units, particles };
    const my = useMemo(() => ({ was: new Map<string, { x: number; y: number; n: number }>(), heard: new Set<string>(), wave: 0, row: 0, n: 0, burn: 0 }), [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    // The lie of the land, which stays the same for a whole battle: the list of what stands on it
    // is a new one whenever a bridge falls, and the grass must not jump about then
    const site = useMemo(() => mapType + terrain.filter(t => t.type === 'rail' || t.type === 'hill' || t.type === 'river' || t.type === 'bed').map(t => `${Math.round(t.x)},${Math.round(t.y)}`).join(' '), [mapType, terrain]);
    const keeps = mapType === MapType.WINTER || mapType === MapType.MOON;
    useEffect(wipe, [my, site]);
    useFrame((_, delta) => {
        const { terrain, units, particles } = live.current, dt = Math.min(0.1, delta);
        my.n++;
        let over = 0;
        for (const u of units) {
            if (u.type === UnitType.HELICOPTER && over < 3) TREAD.uChop.value[over++].set(u.position.x, u.position.y, 0.62, 0);
            const kind = getMoveClass(u.type), { x, y } = u.position;
            if (u.boarded || u.leap || u.health <= 0 || (UNIT_CONFIG[u.type] as { isFlying?: boolean }).isFlying) continue;
            const was = my.was.get(u.id);
            if (!was) { my.was.set(u.id, { x, y, n: my.n }); continue; }
            was.n = my.n;
            const mx = x - was.x, my_ = y - was.y, l = Math.hypot(mx, my_);
            if (l < (kind === 'foot' ? 2.4 : 1.4)) continue;
            was.x = x; was.y = y;
            if (l > 40) continue; // put there, not walked
            const dx = mx / l, dy = my_ / l;
            for (let k = 0; k <= l; k += CELL) {
                const px = x - dx * k, py = y - dy * k;
                if (kind === 'foot') stamp(px, py, 2.2, 0.5, 0, dx, dy);
                else { const off = Math.max(5, u.height * 0.36); for (const s of [-1, 1]) stamp(px - dy * off * s, py + dx * off * s, 2.6, kind === 'tracked' ? 1 : 0.8, 0, dx, dy); stamp(px, py, off, 0.7, 0, dx, dy); }
            }
        }
        for (; over < 3; over++) TREAD.uChop.value[over].z = 0;
        if (my.n % 300 === 0) for (const [id, w] of my.was) if (my.n - w.n > 200) my.was.delete(id);

        for (const p of particles) {
            if (p.isGroundDecal && !my.heard.has(p.id)) { // scorched: the heavy ones as wide as they reach, a shell only where it struck
                my.heard.add(p.id); stamp(p.position.x, p.position.y, p.size * (p.life >= 890 ? 0.4 : 0.2), 0, 0.85, 0, 0);
            }
            if (!p.isFireball || my.heard.has(p.id)) continue;
            my.heard.add(p.id); if (my.heard.size > 400) my.heard = new Set([...my.heard].slice(-150));
            if ((p.alt ?? 0) > 16) continue;
            stamp(p.position.x, p.position.y, p.size * 1.15, 1, 0, 0, 0, true); stamp(p.position.x, p.position.y, p.size * 0.72, 0, 0.95, 0, 0);
            TREAD.uWaves.value[my.wave = (my.wave + 1) % 4].set(p.position.x, p.position.y, 0, Math.min(1.3, 0.35 + p.size / 22));
        }
        for (const w of TREAD.uWaves.value) { w.z += dt; w.w *= Math.exp(-dt * 2.6); }

        // What burns blackens the ground under it, a little at a time
        if ((my.burn += dt) > 0.25) {
            my.burn = 0;
            for (const t of terrain) if (t.state === 'burning' && t.type !== 'building') {
                const r = t.type === 'tree' || t.type === 'bush' ? 13 : t.size * 1.1, had = treadAt(Math.max(3, Math.min(CANVAS_WIDTH - 4, t.x)), Math.max(3, Math.min(CANVAS_HEIGHT - 4, t.y))).burnt;
                stamp(t.x, t.y, 4 + (r - 4) * Math.min(1, had + 0.12), 0, Math.min(0.9, had + 0.09), 0, 0);
            }
            for (const u of units) if (u.type === UnitType.NAPALM) stamp(u.position.x, u.position.y, 18, 0.6, 0.95, 0, 0);
            else if (u.type === UnitType.FLAMETHROWER && u.aim !== undefined && u.aimFar && u.attackCooldown > 0) stamp(u.position.x + Math.cos(u.aim) * u.aimFar, u.position.y + Math.sin(u.aim) * u.aimFar, 7, 0.4, 0.7, Math.cos(u.aim), Math.sin(u.aim));
        }
        // It gets up again: in eight seconds where men went, a minute later where a hull did.
        // Snow and dust have nothing to get up with. An eighth of the field with every picture
        for (let j = my.row; j < H; j += 8) for (let q = j * W * 4 + 2, end = q + W * 4; q < end; q += 4) { const f = marks[q]; if (f) marks[q] = Math.max(0, f - Math.floor((f > 150 || keeps ? 1.75 : 19) * dt * 8 + Math.random())); }
        my.row = (my.row + 1) % 8;
        if (my.n % 6 === 0) tread.needsUpdate = true;
    });
    return <Sown mapType={mapType} terrain={terrain} site={site} fx={fx} lift={lift} rock={rock} />;
};
