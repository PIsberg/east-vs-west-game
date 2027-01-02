// @lat: [[lat.md/scenery#Scenery#Ground textures and small stones]]
import * as THREE from 'three';
import { MapType } from '../types';

// Tiny seeded generator: the same procedural texture on every machine, every
// mount. Anything here that calls it at import time must be declared below it.
export const lcg = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// -- Ground texture --
// Procedural, painted once per map on a canvas: a base tone, soft large and
// medium blotches (what used to be 46 separate flat "spot" meshes — now baked,
// 46 fewer draw calls and no hard circle edges) and fine grain. A shared small
// grey noise tile rides as bumpMap so the sun catches relief. One colour tile
// spans GROUND_TILE world units — more than the playfield — so no repeat is
// visible where the player looks; tiles wrap seamlessly beyond it.
export const GROUND_TILE = 1000;
// `contrast` scales every blotch's alpha: snow wants whisper-soft shading
// (strong patches read as dirty slush), turf can take more.
export const GROUND_PALETTE: Record<MapType, { base: string; light: string; dark: string; accent: string; grain: number; contrast: number; streaks?: boolean; craters?: number }> = {
    [MapType.COUNTRYSIDE]: { base: '#4a7d25', light: '#65a035', dark: '#32591a', accent: '#7d8c38', grain: 14, contrast: 1.1 },
    [MapType.URBAN]:       { base: '#666d76', light: '#777f89', dark: '#525962', accent: '#7c807f', grain: 10, contrast: 0.8 },
    [MapType.DESERT]:      { base: '#bf8a4e', light: '#dcab6c', dark: '#9a6a36', accent: '#d29a58', grain: 12, contrast: 0.9, streaks: true },
    [MapType.ARCHIPELAGO]: { base: '#2c8449', light: '#3fa359', dark: '#1f6937', accent: '#c9ab69', grain: 12, contrast: 1.0 },
    [MapType.WINTER]:      { base: '#dfe6ec', light: '#f4f8fb', dark: '#c6d2dc', accent: '#d3dde5', grain: 5, contrast: 0.45, streaks: true },
    [MapType.VOLCANO]:     { base: '#6a605c', light: '#83776f', dark: '#4a4240', accent: '#8f5c46', grain: 14, contrast: 1.0 },
    [MapType.MOON]:        { base: '#8a8b90', light: '#9fa0a5', dark: '#717277', accent: '#97989c', grain: 12, contrast: 0.7, craters: 230 },
};


/** An impact seen from above, sun in the south-east: the far wall is lit, the near one dark, and the rim the other way round */
export const paintCrater = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a = 1) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.PI / 4); // +x is where the sun is now
    const disc = (cx: number, rad: number, stops: [number, string][]) => {
        const g = ctx.createRadialGradient(cx, 0, 0, cx, 0, rad);
        for (const [at, c] of stops) g.addColorStop(at, c);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.42, 0, 6.2832); ctx.fill();
    };
    ctx.globalAlpha = a;
    disc(0, r * 1.42, [[0, 'rgba(214,215,220,0)'], [0.62, 'rgba(214,215,220,0)'], [0.72, 'rgba(214,215,220,0.5)'], [1, 'rgba(214,215,220,0)']]);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.clip();
    const bowl = ctx.createLinearGradient(-r, 0, r, 0);
    bowl.addColorStop(0, 'rgba(226,227,232,0.95)'); bowl.addColorStop(0.3, 'rgba(150,151,156,0.8)'); bowl.addColorStop(0.55, 'rgba(84,85,90,0.85)'); bowl.addColorStop(1, 'rgba(24,25,30,0.96)');
    ctx.fillStyle = bowl; ctx.fillRect(-r, -r, r * 2, r * 2);
    disc(-r * 0.12, r * 0.62, [[0, 'rgba(112,113,118,0.9)'], [0.6, 'rgba(112,113,118,0.65)'], [1, 'rgba(112,113,118,0)']]);
    ctx.restore();
};

// One small greyscale noise tile, painted over each ground texture through a
// repeating pattern. Built once for every map.
let GRAIN_TILE: HTMLCanvasElement | null = null;
const grainTile = (): HTMLCanvasElement => {
    if (GRAIN_TILE) return GRAIN_TILE;
    const N = 128;
    const cv = document.createElement('canvas');
    cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    const rnd = lcg(24680);
    for (let i = 0; i < img.data.length; i += 4) {
        const v = 108 + Math.round(rnd() * 40);
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    GRAIN_TILE = cv;
    return cv;
};

const GROUND_TEX_CACHE = new Map<MapType, THREE.CanvasTexture | null>();
export const groundTexture = (map: MapType): THREE.CanvasTexture | null => {
    if (GROUND_TEX_CACHE.has(map)) return GROUND_TEX_CACHE.get(map)!;
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
        const S = 1024;
        const cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        const ctx = cv.getContext('2d');
        if (ctx) {
            const p = GROUND_PALETTE[map];
            const rnd = lcg(0x9e3779b9 ^ (map.length * 977));
            ctx.fillStyle = p.base;
            ctx.fillRect(0, 0, S, S);
            // Soft blotch, drawn wrapped so the tile seams vanish
            const blot = (x: number, y: number, r: number, color: string, a: number, sx = 1, sy = 1) => {
                for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
                    const cx = x + ox * S, cy = y + oy * S;
                    if (cx + r * sx < 0 || cx - r * sx > S || cy + r * sy < 0 || cy - r * sy > S) continue;
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.scale(sx, sy);
                    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
                    g.addColorStop(0, color);
                    g.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.globalAlpha = Math.min(1, a * p.contrast);
                    ctx.fillStyle = g;
                    ctx.fillRect(-r, -r, r * 2, r * 2);
                    ctx.restore();
                }
            };
            // Large patches: broad light/dark ground variation
            for (let i = 0; i < 26; i++)
                blot(rnd() * S, rnd() * S, 90 + rnd() * 150, i % 2 ? p.light : p.dark, 0.35 + rnd() * 0.2, 1 + rnd() * 0.6, 1);
            // Medium patches: turf clumps / worn earth
            for (let i = 0; i < 160; i++)
                blot(rnd() * S, rnd() * S, 18 + rnd() * 40, rnd() < 0.5 ? p.light : p.dark, 0.25 + rnd() * 0.25);
            // Accent flecks (straw / sand / frost)
            for (let i = 0; i < 90; i++)
                blot(rnd() * S, rnd() * S, 6 + rnd() * 14, p.accent, 0.2 + rnd() * 0.25);
            // Wind streaks for sand and snow: long low ellipses
            if (p.streaks)
                for (let i = 0; i < 70; i++)
                    blot(rnd() * S, rnd() * S, 40 + rnd() * 90, rnd() < 0.5 ? p.light : p.dark, 0.18 + rnd() * 0.18, 2.2 + rnd() * 1.6, 0.18);
            // Four thousand million years of small impacts
            for (let i = 0; i < (p.craters ?? 0); i++) paintCrater(ctx, 20 + rnd() * (S - 40), 20 + rnd() * (S - 40), 1.6 + rnd() ** 4 * 12, 0.2 + rnd() * 0.3);
            // Fine grain, painted through a small cached noise tile rather than
            // a per-pixel pass: the old loop walked 1M pixels (plus a
            // getImageData/putImageData round trip) on the first mount of a
            // map, which is dead time before the first frame.
            ctx.globalCompositeOperation = 'overlay';
            ctx.globalAlpha = Math.min(1, p.grain / 14);
            const pat = ctx.createPattern(grainTile(), 'repeat');
            if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, S, S); }
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
            tex = new THREE.CanvasTexture(cv);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
            tex.anisotropy = 8; // the camera looks across the ground at ~45°
        }
    }
    GROUND_TEX_CACHE.set(map, tex);
    return tex;
};

let BUMP_TEX: THREE.CanvasTexture | null | undefined;
export const bumpTexture = (): THREE.CanvasTexture | null => {
    if (BUMP_TEX !== undefined) return BUMP_TEX;
    BUMP_TEX = null;
    if (typeof document !== 'undefined') {
        const S = 256;
        const cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        const ctx = cv.getContext('2d');
        if (ctx) {
            const rnd = lcg(12345);
            ctx.fillStyle = '#808080';
            ctx.fillRect(0, 0, S, S);
            // Wrapped soft bumps at two scales, then grain
            const bump = (x: number, y: number, r: number, v: number, a: number) => {
                for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
                    const cx = x + ox * S, cy = y + oy * S;
                    if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
                    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                    g.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',' + a + ')');
                    g.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
                    ctx.fillStyle = g;
                    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
                }
            };
            for (let i = 0; i < 120; i++) bump(rnd() * S, rnd() * S, 10 + rnd() * 26, rnd() < 0.5 ? 40 : 215, 0.5);
            for (let i = 0; i < 400; i++) bump(rnd() * S, rnd() * S, 3 + rnd() * 7, rnd() < 0.5 ? 30 : 225, 0.5);
            const img = ctx.getImageData(0, 0, S, S);
            const d = img.data;
            for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 40; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
            ctx.putImageData(img, 0, 0);
            BUMP_TEX = new THREE.CanvasTexture(cv);
            BUMP_TEX.wrapS = BUMP_TEX.wrapT = THREE.RepeatWrapping;
            BUMP_TEX.anisotropy = 4;
        }
    }
    return BUMP_TEX;
};
