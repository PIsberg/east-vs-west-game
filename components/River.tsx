// @lat: [[lat.md/scenery#Scenery#The river]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, TerrainObject } from '../types';
import { bumpTexture, lcg } from './groundTexture';
import { landMaterial, worldUV } from './Landscape';
import { MOOD } from './Weather';
import { CLOCK, midOf, NOISE, RiverWater } from './Water';
import { ICE_OPEN, shoreline, type Relief } from '../utils/relief';
import { DEPTH } from './kit';
import { Embers, LavaFlow, LavaGlow, TIDE } from './Lava';
export { TIDE };
import { COAST, channelsOf, type Channel } from '../utils/channels';
export { channelsOf, type Channel };
import { Chasm } from './Moon';

// A ribbon along the channel. `across` lists the cross-section from bank to
// bank: distance from the middle, height, and opacity at that point.
export const ribbon = (ch: Channel, across: { d: number; y: number; a: number }[], color?: THREE.Color, from = -Infinity, to = Infinity): THREE.BufferGeometry => {
    const pts = ch.pts.filter(p => p.z >= from && p.z <= to);
    const n = across.length;
    const pos: number[] = [], uv: number[] = [], fade: number[] = [], col: number[] = [], idx: number[] = [];
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], p = pts[i];
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
        if (i > 0) run += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        // An open end (a strait running into the sea) dissolves over a few points
        // and a river runs into the haze instead of shining out of it (the water
        // shader knows nothing of fog)
        const open = Math.min(from === -Infinity ? 1 : i / 2.5, to === Infinity ? 1 : (pts.length - 1 - i) / 2.5, 1)
            * Math.max(0, Math.min(1, (p.z + 1500) / 900));
        for (let k = 0; k < n; k++) {
            const c = across[k];
            pos.push(p.x + nx * c.d, c.y, p.z + nz * c.d);
            uv.push((c.d - across[0].d) / (across[n - 1].d - across[0].d), run * 0.008);
            fade.push(open);
            if (color) col.push(color.r, color.g, color.b, c.a * open);
        }
        if (i < pts.length - 1) for (let k = 0; k < n - 1; k++) {
            const v = i * n + k;
            idx.push(v, v + n, v + 1, v + 1, v + n, v + n + 1);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
    if (color) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
};

const sheet = (ch: Channel, from?: number, to?: number, mouth = false) => {
    const h = ch.width / 2 + (mouth ? 34 : 5); // the bank stands on its edges; where it runs into the sea it gets wider
    return ribbon(ch, [{ d: -h, y: 0.2, a: 1 }, { d: h, y: 0.2, a: 1 }], undefined, from, to);
};
// The worn strip along both banks: solid at the water's edge, gone 20px out
const banks = (ch: Channel, color: string, reach: number, from?: number, to?: number) => {
    const h = ch.width / 2;
    return ribbon(ch, [
        { d: -h - reach, y: 0.02, a: 0 }, { d: -h - reach * 0.45, y: 0.05, a: 0.55 }, { d: -h + 4, y: 0.08, a: 1 },
        { d: h - 4, y: 0.08, a: 1 }, { d: h + reach * 0.45, y: 0.05, a: 0.55 }, { d: h + reach, y: 0.02, a: 0 },
    ], new THREE.Color(color), from, to);
};

// What is under the water once the dam is gone. Its shader is compiled in the
// first second, while nobody looks, and it is out of sight until then.
const DryBed = ({ geo }: { geo: THREE.BufferGeometry }) => {
    const ref = useRef<THREE.Mesh>(null!), mat = useRef<THREE.MeshStandardMaterial>(null!);
    useFrame(({ clock }) => { ref.current.visible = TIDE.dry > 0.001 || clock.elapsedTime < 1; mat.current.opacity = Math.min(1, TIDE.dry * 4); });
    return (
        <mesh ref={ref} name="dry-bed" geometry={geo} renderOrder={-1.5} receiveShadow>
            <meshStandardMaterial ref={mat} map={bedTexture('silt')} color="#a08a68" roughness={1} transparent depthWrite={false} />
        </mesh>
    );
};

// The ice, and the holes in it. The rules break a stretch of the river from bank to bank, so the
// shader does: a row of numbers says which stretches are open, and there the ice comes apart into
// plates. Some of them float in the black water, some only have cracks round them. The men in it: RELIEF.wade.
const STRETCHES = 64, stretch = (z: number) => Math.round((z + 400) / 20);
const IceSheet = ({ geo, channel, terrain }: { geo: THREE.BufferGeometry, channel: Channel, terrain: TerrainObject[] }) => {
    const row = useMemo(() => { const t = new THREE.DataTexture(new Uint8Array(STRETCHES), STRETCHES, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, []);
    const mat = useMemo(() => {
        const m = new THREE.MeshStandardMaterial({ map: bedTexture('ice'), roughness: 0.28 });
        m.onBeforeCompile = s => {
            Object.assign(s.uniforms, { uOpen: { value: row }, uHalf: { value: channel.width / 2 }, uTime: CLOCK, uSky: { value: MOOD.horizon } });
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMid; varying vec2 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = vec2(position.x - aMid, position.z);');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                uniform sampler2D uOpen; uniform float uHalf, uTime; uniform vec3 uSky; varying vec2 vRun; ${NOISE}
                float isOpen(vec2 p) { return texture2D(uOpen, vec2(((p.y + 400.0) / 20.0 + 0.5) / ${STRETCHES}.0, 0.5)).r - 0.5 - 0.5 * smoothstep(uHalf - 13.0, uHalf - 3.0, abs(p.x)); }`)
                .replace('#include <map_fragment>', `#include <map_fragment>
                float wetIce = 0.0;
                if (texture2D(uOpen, vec2(((vRun.y + 400.0) / 20.0 + 0.5) / ${STRETCHES}.0, 0.5)).r > 0.004) {
                    // The plate one is on, and how far it is to the next
                    vec2 p = vRun / 7.5, cell = floor(p), mine = vec2(0.0); float f1 = 9.0, f2 = 9.0;
                    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
                        vec2 c = cell + vec2(float(i), float(j)), at = c + 0.15 + 0.7 * vec2(wh(c), wh(c + 31.7)); float d = distance(p, at);
                        if (d < f1) { f2 = f1; f1 = d; mine = at; } else if (d < f2) f2 = d;
                    }
                    float luck = wh(floor(mine * 13.0)), o = isOpen(mine * 7.5) + (luck - 0.5) * 0.5, seam = f2 - f1;
                    float floe = step(0.62, fract(luck * 7.3)), bob = 0.5 + 0.5 * sin(uTime * 1.6 + luck * 40.0);
                    float edge = o > 0.0 ? floe * smoothstep(0.24 + 0.05 * bob, 0.3 + 0.05 * bob, seam) : 1.0 - smoothstep(0.07, 0.03, seam) * smoothstep(-0.55, 0.0, o);
                    wetIce = 1.0 - edge;
                    float rim = o > 0.0 ? floe * smoothstep(0.42, 0.3, seam) : smoothstep(0.2, 0.08, seam) * smoothstep(-0.4, -0.02, o);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.94, 0.98), min(1.0, rim + (o > 0.0 ? 0.25 : 0.0)));
                    float wave = wn(vRun * vec2(0.3, 0.45) + vec2(uTime * 0.5, -uTime * 0.7));
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.045, 0.07) + uSky * 0.16 * wave * wave, wetIce);
                }`)
                .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, wetIce);');
        };
        return m;
    }, [row, channel]);
    useMemo(() => midOf(geo, channel), [geo, channel]);
    useEffect(() => () => { mat.dispose(); row.dispose(); ICE_OPEN.clear(); }, [mat, row]);
    useMemo(() => { for (const t of terrain) if (t.thaw && Math.abs(channel.xAt(t.y) - t.x) < 5) ICE_OPEN.set(t.id, { x: t.x, z: t.y, open: 1 }); }, [terrain, channel]);
    const live = useRef(terrain); live.current = terrain;
    useFrame(({ clock }, dt) => {
        CLOCK.value = clock.elapsedTime;
        if (!ICE_OPEN.size) return;
        const data = row.image.data as Uint8Array;
        for (const [id, h] of ICE_OPEN) {
            if (!live.current.some(t => t.id === id && t.thaw)) h.open -= Math.min(0.05, dt) / 2.5; // it grows shut from the edges
            const i = stretch(h.z); if (i >= 0 && i < STRETCHES) data[i] = Math.max(0, Math.min(255, Math.max(h.open * 255, 0)));
            if (h.open <= 0) ICE_OPEN.delete(id);
        }
        row.needsUpdate = true;
    });
    return <mesh name="ice" geometry={geo} material={mat} renderOrder={-1} receiveShadow />;
};

// Painted beds for the two rivers that do not flow: ice and cracked silt
const BED_CACHE = new Map<string, THREE.CanvasTexture | null>();
const bedTexture = (kind: 'ice' | 'silt'): THREE.CanvasTexture | null => {
    if (BED_CACHE.has(kind)) return BED_CACHE.get(kind)!;
    let tex: THREE.CanvasTexture | null = null;
    const W = 256, H = 512;
    const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (cv) { cv.width = W; cv.height = H; }
    const ctx = cv?.getContext('2d');
    if (cv && ctx) {
        const ice = kind === 'ice';
        const rnd = lcg(ice ? 5150 : 7171);
        ctx.fillStyle = ice ? '#8fbbd6' : '#c49f6d';
        ctx.fillRect(0, 0, W, H);
        // Soft patches, wrapped along the flow so the tile repeats cleanly
        const blot = (x: number, y: number, r: number, c: string, a: number) => {
            for (const oy of [-H, 0, H]) {
                const g = ctx.createRadialGradient(x, y + oy, 0, x, y + oy, r);
                g.addColorStop(0, c); g.addColorStop(1, c + '00'); // same hue: fading to transparent black leaves a dirty rim
                ctx.globalAlpha = a; ctx.fillStyle = g;
                ctx.fillRect(x - r, y + oy - r, r * 2, r * 2);
            }
        };
        for (let i = 0; i < 26; i++) blot(rnd() * W, rnd() * H, 24 + rnd() * 60, ice ? (i % 3 ? '#5f97ba' : '#d8ebf5') : (i % 2 ? '#a88252' : '#dcbd8b'), 0.5);
        // Cracks: random walks that fork
        ctx.lineCap = 'round';
        const crack = (x: number, y: number, a: number, len: number, w: number) => {
            for (let s = 0; s < len; s++) {
                const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
                ctx.globalAlpha = ice ? 0.75 : 0.5;
                ctx.strokeStyle = ice ? '#f2fafe' : '#7d5c34';
                ctx.lineWidth = w;
                for (const oy of [-H, 0, H]) { ctx.beginPath(); ctx.moveTo(x, y + oy); ctx.lineTo(nx, ny + oy); ctx.stroke(); }
                x = nx; y = ny; a += (rnd() - 0.5) * 0.9;
                if (w > 0.8 && rnd() < 0.12) crack(x, y, a + (rnd() < 0.5 ? 1 : -1) * 0.9, Math.floor(len * 0.5), w * 0.6);
            }
        };
        for (let i = 0; i < (ice ? 9 : 16); i++) crack(rnd() * W, rnd() * H, rnd() * 6.3, 8 + Math.floor(rnd() * 12), ice ? 1.6 : 1.3);
        if (ice) for (const x of [0, W]) for (let y = 0; y < H; y += 14) blot(x, y, 26 + rnd() * 34, '#eef6fb', 0.7); // snow blown in from the banks
        else for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.6; ctx.fillStyle = i % 2 ? '#8f7650' : '#e0c79b'; ctx.beginPath(); ctx.ellipse(rnd() * W, rnd() * H, 2 + rnd() * 4, 1.5 + rnd() * 3, rnd() * 3, 0, 6.3); ctx.fill(); }
        ctx.globalAlpha = 1;
        tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        tex.repeat.set(1, 0.55);
    }
    BED_CACHE.set(kind, tex);
    return tex;
};

// The bank of a river people fight over: a strip of the land itself (the same material, so the
// turf runs up to its edge without a seam), as high as `relief.bank` says, earth where the water has cut it.
const EARTH: Partial<Record<MapType, { wet: string; cut: string; top: string; topMix: number; reach: number }>> = {
    [MapType.COUNTRYSIDE]: { wet: '#33291a', cut: '#6f5a36', top: '#8a7a3e', topMix: 0.35, reach: 9 },
    [MapType.ARCHIPELAGO]: { wet: '#a48753', cut: '#dcc48c', top: '#e6d2a0', topMix: 0.95, reach: 24 },
    [MapType.DESERT]:      { wet: '#8a5f33', cut: '#a8723c', top: '#d2a468', topMix: 0.4, reach: 14 },
    [MapType.WINTER]:      { wet: '#6f8ea6', cut: '#a9c0d2', top: '#ffffff', topMix: 0.7, reach: 16 },
};
const STEPS = [-9.5, -7, -5, -3, -1, 1, 3, 5.5, 8, 11, 15, 20, 25, 28];
const buildBank = (ch: Channel, relief: Relief, map: MapType, from = -1650, to = 1200): THREE.BufferGeometry => {
    const e = EARTH[map]!, wet = new THREE.Color(e.wet), cut = new THREE.Color(e.cut), top = new THREE.Color(e.top), c = new THREE.Color(), rows: number[] = [], island = map === MapType.ARCHIPELAGO; // its beach lies on the flat ground, where others have turf
    for (let z = from; z < to; z += z > -70 && z < 540 ? 5 : 30) rows.push(z);
    const pos: number[] = [], tint: number[] = [], idx: number[] = [], n = STEPS.length;
    for (const side of [-1, 1]) {
        const first = pos.length / 3;
        rows.forEach((z, r) => { const wide = island ? THREE.MathUtils.smoothstep(Math.max(COAST[0] - z, z - COAST[1]), -14, 40) : 0, near = island ? 11 + 20 * wide : e.reach * 0.45, far = island ? 24 + 34 * wide : e.reach; STEPS.forEach((d, k) => { // the country goes on with the same sum
            const line = d - shoreline(z, side), x = ch.xAt(z) + side * (ch.width / 2 + line), h = relief.bank(x, z);
            // Its outer foot dips under the land, like a hill's
            pos.push(x, h - (island ? 0.85 : 1.2) * (1 - Math.min(1, h / 4)), z);
            const rough = Math.sin(z * 0.61 + side) * Math.sin(z * 0.23 + d) * 2.4, on = THREE.MathUtils.smoothstep(d + rough * 0.5, -0.5, 4.5);
            c.copy(wet).lerp(cut, THREE.MathUtils.smoothstep(d + rough * 0.3, -3.4, -0.4)).lerp(top, on);
            tint.push(c.r, c.g, c.b, (0.96 + (e.topMix - 0.96) * on) * (1 - THREE.MathUtils.smoothstep(d + rough, near, far)) * (island || h > 0.05 || d < 0 ? 1 : 0.35));
            if (r && k) { const v = first + r * n + k; if (side > 0) idx.push(v - n - 1, v - 1, v - n, v - n, v - 1, v); else idx.push(v - n - 1, v - n, v - 1, v - n, v, v - 1); }
        }); });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    return worldUV(geo);
};

const BANK: Partial<Record<MapType, { color: string; reach: number }>> = {
    [MapType.VOLCANO]: { color: '#191211', reach: 26 },
    [MapType.MOON]: { color: '#a5a6ab', reach: 13 },
};

// Where the volcano's own stream meets the river (Lava.tsx)
const SPRING = -100;

// Slabs on a continuous footing: it was a row of loose blocks with daylight
// between them, which from above read as a flight of stairs.
// `gaps`: the gates (Bridges.tsx), and where the tower fell and left a way through (landmarks.ts).
const GAP = 27, GATE = 25;
const CityWall = ({ x, width, gaps }: { x: number, width: number, gaps: [z: number, half: number][] }) => {
    const ref = useRef<THREE.InstancedMesh>(null!);
    const n = 62, z0 = -400, step = 20;
    useEffect(() => {
        const m = new THREE.Matrix4();
        for (let i = 0; i < n; i++) ref.current.setMatrixAt(i, m.makeTranslation(x, gaps.some(([z, half]) => Math.abs(z0 + i * step - z) < half + 9) ? -50 : 9.5, z0 + i * step));
        ref.current.instanceMatrix.needsUpdate = true;
    }, [x, gaps.join()]); // eslint-disable-line react-hooks/exhaustive-deps
    const footing: [number, number][] = []; let from = z0;
    for (const [z, half] of [...gaps].sort((a, b) => a[0] - b[0])) { footing.push([from, z - half]); from = z + half; }
    footing.push([from, z0 + n * step]);
    return (
        <group>
            {footing.map(([a, b]) => (
                <mesh key={a} position={[x, 3.5, (a + b) / 2]} receiveShadow castShadow>
                    <boxGeometry args={[width, 9, b - a]} />
                    <meshStandardMaterial color="#666e79" roughness={0.95} bumpMap={bumpTexture()} bumpScale={0.4} />
                </mesh>
            ))}
            <instancedMesh ref={ref} args={[undefined as any, undefined as any, n]} frustumCulled={false} customDepthMaterial={DEPTH.instanced} castShadow receiveShadow>
                <boxGeometry args={[width * 0.72, 5, step - 1.4]} />
                <meshStandardMaterial color="#8b939e" roughness={0.95} bumpMap={bumpTexture()} bumpScale={0.4} />
            </instancedMesh>
        </group>
    );
};

export const RiverRenderer = React.memo(({ terrain, mapType, relief, fx = 'high' }: { terrain: TerrainObject[], mapType: MapType, relief: Relief, fx?: 'high' | 'low' }) => {
    const channels = channelsOf(terrain);
    const parts = useMemo(() => {
        const sea = mapType === MapType.ARCHIPELAGO, lava = mapType === MapType.VOLCANO;
        const bank = BANK[mapType], from = sea ? COAST[0] - 90 : lava ? SPRING : undefined, to = sea ? COAST[1] + 90 : undefined;
        return channels.map(ch => ({
            water: sheet(ch, from, to, sea),
            bank: bank ? banks(ch, bank.color, bank.reach, from, to) : null,
            glow: lava ? ribbon(ch, [
                { d: -ch.width / 2 - 62, y: 0.1, a: 0 }, { d: -ch.width / 2 - 18, y: 0.1, a: 0.28 }, { d: -ch.width / 2 + 5, y: 0.1, a: 1 },
                { d: ch.width / 2 - 5, y: 0.1, a: 1 }, { d: ch.width / 2 + 18, y: 0.1, a: 0.28 }, { d: ch.width / 2 + 62, y: 0.1, a: 0 },
            ], new THREE.Color('#ff5a14'), -20, to) : null,
        }));
    }, [channels, mapType]);

    const lands = useMemo(() => EARTH[mapType] ? channels.map(ch => buildBank(ch, relief, mapType, mapType === MapType.ARCHIPELAGO ? 30 : undefined, mapType === MapType.ARCHIPELAGO ? 501 : undefined)) : [], [channels, relief, mapType]);
    useEffect(() => () => lands.forEach(g => g.dispose()), [lands]);

    // Urban: a concrete wall runs where the river would
    if (mapType === MapType.URBAN) {
        return (
            <group>
                {channels.map((ch, i) => <CityWall key={i} x={ch.xAt(0)} width={ch.width} gaps={terrain.filter(t => t.type === 'bridge' && Math.abs(t.x - ch.xAt(t.y)) < 60).map(t => [t.y, t.breach ? GAP : GATE])} />)}
            </group>
        );
    }

    return (
        <group>
            {parts.map((p, i) => (
                <group key={i}>
                    {p.bank && (
                        <mesh geometry={p.bank} renderOrder={-2} receiveShadow>
                            <meshStandardMaterial vertexColors transparent depthWrite={false} roughness={1} />
                        </mesh>
                    )}
                    {lands[i] && <mesh name="bank" geometry={lands[i]} material={landMaterial(mapType, true)} receiveShadow frustumCulled={false} />}
                    {p.glow ? (
                        <group name="lava"><LavaGlow geo={p.glow} /><LavaFlow geo={p.water} width={channels[i].width} tidal /><Embers channel={channels[i]} n={150} /></group>
                    ) : mapType === MapType.MOON ? (
                        <Chasm channel={channels[i]} fx={fx} />
                    ) : mapType === MapType.DESERT ? (
                        <mesh geometry={p.water} renderOrder={-1} receiveShadow>
                            <meshStandardMaterial map={bedTexture('silt')} roughness={1} />
                        </mesh>
                    ) : mapType === MapType.WINTER ? (
                        <IceSheet geo={p.water} channel={channels[i]} terrain={terrain} />
                    ) : (
                        <>
                            {mapType === MapType.COUNTRYSIDE && <DryBed geo={p.water} />}
                            <RiverWater geo={p.water} channel={channels[i]} mapType={mapType} fx={fx} coast={mapType === MapType.ARCHIPELAGO ? [COAST[0], COAST[1]] : undefined} />
                        </>
                    )}
                </group>
            ))}
        </group>
    );
});
