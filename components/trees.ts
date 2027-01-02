// @lat: [[lat.md/scenery#Scenery#Trees]]
import * as THREE from 'three';
import { mergeVertices } from 'three-stdlib';
import { MapType } from '../types';
import { lcg } from './groundTexture';

// What grows. A tree is wood that carries leaves: a trunk with limbs that reach into
// the crown, and the crown is clusters of leaves (cards cut out of one painted sheet)
// over a dark core that keeps daylight from showing through. That is why a tree can
// burn: the leaves go, and what is left was there all along.
//
// Pure geometry. Who stands where, and what the wind and the war do with them, is in
// Forest.tsx. Every vertex says in `foil` how it takes part: how far it bends (0 at the
// root), a number of its own for the flutter and for when it burns, what it is (WOOD,
// CORE, LEAF, TWIG, and whether white on it is snow) and which way its corner of the card goes.

export type V3 = [number, number, number];
export const WOOD = 0, TWIG = 0.25, SNOWY_TWIG = 0.3, CORE = 0.6, LEAF = 1, SNOWY_LEAF = 1.2;

// ── The sheet ───────────────────────────────────────────────────────────────
// Four by four cells. Leaves are painted in grey, because the colour belongs to the tree.
const CELL = 256, COLS = 4, ROWS = 4;
export const SHEET = { w: CELL * COLS, h: CELL * ROWS };
export const CELLS = { oak: 0, birch: 1, spray: 2, snowSpray: 3, frond: 4, bark: 5, birchBark: 6, thick: 7, single: 8, twigs: 9, snowTwigs: 10, blades: 11, bloom: 12 };
export type Cell = keyof typeof CELLS;

type Ctx = CanvasRenderingContext2D;
const grey = (v: number, a = 1) => { const n = Math.round(Math.max(0, Math.min(0.9, v)) * 255); return `rgba(${n},${n},${n},${a})`; };
/** One leaf from its stalk at 0,0 along +x */
const leaf = (g: Ctx, long: number, wide: number, tone: number, lobes: number) => {
    const edge = (side: number) => {
        for (let i = 1; i <= 12; i++) {
            const t = i / 12, k = side > 0 ? t : 1 - t;
            const w = Math.pow(Math.sin(Math.PI * Math.pow(k, 0.72)), 0.8) * (lobes ? 0.78 + 0.22 * Math.cos(k * Math.PI * 2 * lobes) : 1);
            g.lineTo(k * long, side * w * wide / 2);
        }
    };
    g.beginPath(); g.moveTo(0, 0); edge(1); edge(-1); g.closePath();
    g.fillStyle = grey(tone); g.fill();
    g.save(); g.clip();
    g.fillStyle = grey(tone * 0.8); g.fillRect(0, 0, long, wide); // the half that is turned away
    g.strokeStyle = grey(tone * 1.22); g.lineWidth = Math.max(0.8, wide * 0.07);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(long, 0); g.stroke();
    g.restore();
};
const at = (g: Ctx, x: number, y: number, a: number, f: () => void) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };

const PAINT: Record<Cell, (g: Ctx, rnd: () => number) => void> = {
    oak: (g, r) => {
        // A ragged clump, not a rosette: from the air a star is a palm
        g.translate(128, 128);
        for (let i = 0; i < 74; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (100 - 34 * i / 74) * (0.86 + 0.14 * Math.sin(a * 3 + 1)); at(g, Math.cos(a) * d, Math.sin(a) * d, a + (r() - 0.5) * 3.6, () => leaf(g, 31 + r() * 13, 20, 0.5 + 0.34 * (i / 74) + (r() - 0.5) * 0.12, 3)); }
    },
    birch: (g, r) => {
        g.translate(128, 128);
        for (let i = 0; i < 64; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 100; at(g, Math.cos(a) * d, Math.sin(a) * d, 1.4 + (r() - 0.5) * 1.8, () => leaf(g, 24 + r() * 10, 17, 0.56 + 0.4 * (i / 64) + (r() - 0.5) * 0.12, 0)); }
    },
    spray: (g, r) => needles(g, r, false),
    snowSpray: (g, r) => needles(g, r, true),
    frond: (g, r) => {
        g.translate(6, 128);
        for (const side of [-1, 1]) for (let i = 0; i < 30; i++) {
            const t = i / 30, long = 112 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) + 8;
            at(g, 8 + t * 226, 0, side * (1.12 - t * 0.62) + (r() - 0.5) * 0.09, () => leaf(g, long, 10.5, 0.62 + 0.3 * r(), 0));
        }
        g.fillStyle = grey(0.95); g.beginPath(); g.moveTo(0, -4); g.lineTo(240, -1); g.lineTo(240, 1); g.lineTo(0, 4); g.fill();
    },
    bark: (g, r) => {
        g.fillStyle = grey(0.8); g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 240; i++) { const x = r() * 256, y = r() * 256, h = 24 + r() * 70; g.fillStyle = grey(r() < 0.5 ? 0.46 : 0.9, 0.55); g.fillRect(x, y, 2 + r() * 5, h); g.fillRect(x, y - 256, 2 + r() * 5, h); }
    },
    birchBark: (g, r) => {
        g.fillStyle = grey(0.95); g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 60; i++) { g.fillStyle = grey(0.16 + r() * 0.3, 0.85); g.fillRect(r() * 256, r() * 256, 12 + r() * 46, 2 + r() * 6); }
    },
    thick: (g, r) => {
        g.fillStyle = grey(0.4); g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 150; i++) at(g, r() * 256, r() * 256, r() * 6.283, () => leaf(g, 30, 19, 0.42 + 0.5 * (i / 150), 0));
    },
    single: g => { at(g, 26, 128, 0, () => leaf(g, 204, 120, 0.86, 3)); },
    twigs: (g, r) => twigs(g, r, false),
    snowTwigs: (g, r) => twigs(g, r, true),
    bloom: g => { for (let i = 0; i < 6; i++) at(g, 128, 128, i * 1.047, () => leaf(g, 118, 84, 0.86, 0)); g.fillStyle = grey(0.4); g.beginPath(); g.arc(128, 128, 26, 0, 6.3); g.fill(); },
    blades: (g, r) => {
        for (let i = 0; i < 26; i++) {
            const x = 62 + i * 5.3 + (r() - 0.5) * 8, h = 120 + r() * 116, lean = (x - 128) * 0.85 + (r() - 0.5) * 60, w = 4 + r() * 5, y = 256 - Math.pow((x - 128) / 66, 2) * 34;
            const fade = g.createLinearGradient(0, 256, 0, 256 - h); fade.addColorStop(0, grey(0.4)); fade.addColorStop(1, grey(0.78 + r() * 0.22)); g.fillStyle = fade;
            g.beginPath(); g.moveTo(x - w * 0.5, y); g.quadraticCurveTo(x - w * 0.9 + lean * 0.2, 256 - h * 0.6, x + lean, 256 - h); g.quadraticCurveTo(x + w + lean * 0.2, 256 - h * 0.5, x + w * 0.5, y); g.fill();
        }
    },
};
// A branch of spruce: a twig from left to right, and what hangs on it
function needles(g: Ctx, r: () => number, snow: boolean) {
    g.translate(4, 128); g.lineCap = 'round';
    const dim = snow ? 0.72 : 1; // what is not snow stays well below white
    const comb = (long: number, tone: number, n: number) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = i / n * long, l = 17 * (1 - 0.45 * i / n) * (0.8 + r() * 0.4); g.strokeStyle = grey(dim * tone * (0.8 + r() * 0.4)); g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + l * 0.75, s * l); g.stroke(); } };
    const arms: [number, number, number][] = [];
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) arms.push([10 + i * 17.5, s * (1.02 - i * 0.035), 104 * Math.sin(Math.PI * Math.min(1, 0.3 + i / 13 * 0.72)) + 12]);
    for (const [x, a, l] of arms) at(g, x, 0, a + (r() - 0.5) * 0.12, () => comb(l, 0.52 + r() * 0.3, Math.ceil(l / 6)));
    comb(238, 0.84, 34);
    if (snow) { g.fillStyle = '#fff'; for (const [x, a, l] of arms) if (r() < 0.62) at(g, x, 0, a, () => { const from = 0.25 + r() * 0.35, to = 0.7 + r() * 0.3; for (let k = from; k < to; k += 0.09) { g.beginPath(); g.ellipse(k * l, (r() - 0.5) * 3, 8 + r() * 5, 5 + r() * 5, 0, 0, 6.3); g.fill(); } }); for (let k = 6; k < 20; k++) { g.beginPath(); g.ellipse(8 + k * 11.5, 0, 9, 4 + r() * 5, 0, 0, 6.3); g.fill(); } }
}
function twigs(g: Ctx, r: () => number, snow: boolean) {
    g.translate(128, 252); g.lineCap = 'round';
    const grow = (long: number, wide: number, deep: number) => {
        g.strokeStyle = grey(0.55 + r() * 0.2); g.lineWidth = wide; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -long); g.stroke();
        if (snow) { g.strokeStyle = '#fff'; g.lineWidth = wide * 0.7; g.beginPath(); g.moveTo(-wide * 0.3, -2); g.lineTo(-wide * 0.3, -long); g.stroke(); }
        if (deep) for (const [k, a] of [[0.38, 0.75], [0.6, -0.7], [0.82, 0.5], [1, -0.28]]) at(g, 0, -long * k, a + (r() - 0.5) * 0.4, () => grow(long * (0.66 - k * 0.1), wide * 0.62, deep - 1));
    };
    grow(96, 7, 4);
}

let sheet: THREE.DataTexture | null | undefined;
/** The sheet itself. What lies outside a leaf keeps a leaf's grey, or every edge would fade to black from afar */
export const leafSheet = (): THREE.DataTexture | null => {
    if (sheet !== undefined) return sheet;
    if (typeof document === 'undefined') return sheet = null;
    const cv = document.createElement('canvas'); cv.width = SHEET.w; cv.height = SHEET.h;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    (Object.keys(CELLS) as Cell[]).forEach(name => {
        const n = CELLS[name];
        g.save(); g.translate((n % COLS) * CELL, Math.floor(n / COLS) * CELL);
        g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip();
        PAINT[name](g, lcg(900 + n * 77));
        g.restore();
    });
    const px = new Uint8Array(g.getImageData(0, 0, SHEET.w, SHEET.h).data.buffer);
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 8) px[i] = px[i + 1] = px[i + 2] = 150;
    sheet = new THREE.DataTexture(px, SHEET.w, SHEET.h);
    sheet.colorSpace = THREE.SRGBColorSpace;
    sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4;
    sheet.needsUpdate = true;
    return sheet;
};
/** Where u, v (0 to 1, v down) of a cell lie on the sheet */
const spot = (cell: Cell, u: number, v: number): [number, number] => {
    const n = CELLS[cell], in01 = (k: number) => 0.012 + 0.976 * Math.max(0, Math.min(1, k));
    return [((n % COLS) + in01(u)) / COLS, (Math.floor(n / COLS) + in01(v)) / ROWS];
};

// ── Growing one ─────────────────────────────────────────────────────────────

export interface Plant { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array; foil: Float32Array; idx: Uint32Array; high: number }

const ICO = (() => { const g = new THREE.IcosahedronGeometry(1, 1); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return mergeVertices(g, 1e-3); })();
const v3 = (p: V3) => new THREE.Vector3(...p);
const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color('#ffffff');

class Grower {
    pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; foil: number[] = []; idx: number[] = [];
    constructor(public rnd: () => number, public far = false) {}
    vert(p: THREE.Vector3, n: THREE.Vector3, cell: Cell, u: number, v: number, c: THREE.Color, seed: number, kind: number, flap = 0) {
        this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(...spot(cell, u, v)); this.col.push(c.r, c.g, c.b); this.foil.push(0, seed, cell === 'snowSpray' ? SNOWY_LEAF : cell === 'snowTwigs' ? SNOWY_TWIG : kind, flap);
        return this.pos.length / 3 - 1;
    }

    /** A tapering limb along a path. snow: it lies on whatever faces up */
    limb(path: V3[], r: number[], color: string, o: { cell?: Cell; sides?: number; kind?: number; snow?: boolean } = {}) {
        const { cell = 'bark', sides = 7, kind = WOOD, snow = false } = o, P = path.map(v3), base = new THREE.Color(color), c = new THREE.Color(), seed = this.rnd();
        const dir = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), first = this.pos.length / 3;
        P.forEach((at, i) => {
            dir.copy(P[Math.min(P.length - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize();
            a.set(1, 0, 0); if (Math.abs(dir.x) > 0.9) a.set(0, 0, 1);
            b.crossVectors(dir, a).normalize(); a.crossVectors(b, dir).normalize();
            for (let k = 0; k <= sides; k++) {
                const w = k / sides * Math.PI * 2;
                n.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w));
                p.copy(at).addScaledVector(n, r[i]);
                c.copy(base).multiplyScalar(0.78 + 0.4 * i / (P.length - 1));
                if (snow) c.lerp(WHITE, THREE.MathUtils.smoothstep(n.y, 0.1, 0.6) * 0.95);
                this.vert(p, n, cell, k / sides, i / (P.length - 1), c, seed, kind);
            }
        });
        const w = sides + 1;
        for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < sides; k++) { const q = first + i * w + k; this.idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); }
    }

    /** A cloud of leaves: a dark lump with cards all over it */
    cloud(center: V3, r: V3, cards: number, size: number, cell: Cell, tones: THREE.Color[], o: { core?: number; from?: number; to?: number; hang?: number } = {}) {
        const { rnd } = this, { core = 0.8, from = 0, to = 90, hang = 0 } = o, C = v3(center), p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
        const light = (y: number) => THREE.MathUtils.clamp((y - from) / (to - from), 0, 1); // how high in the crown
        if (core > 0) {
            const first = this.pos.length / 3, src = ICO.getAttribute('position'), seed = rnd(), tone = tones[0];
            for (let i = 0; i < src.count; i++) {
                n.fromBufferAttribute(src, i); const bump = 0.86 + 0.24 * rnd();
                p.set(n.x * r[0], n.y * r[1], n.z * r[2]).multiplyScalar(core * bump).add(C);
                c.copy(tone).multiplyScalar(0.42 + 0.5 * light(p.y));
                this.vert(p, n, 'thick', 0.5 + (n.x + n.y * 0.7) * 0.4, 0.5 + (n.z - n.y * 0.7) * 0.4, c, (seed + i * 0.13) % 1, CORE); // a slanting look, so that no side of it is all streaks
            }
            for (let i = 0; i < ICO.index!.count; i++) this.idx.push(first + ICO.index!.getX(i));
        }
        const d = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), face = new THREE.Vector3(), q = new THREE.Vector3();
        for (let i = 0; i < cards; i++) {
            const h = 1 - 1.72 * (i + 0.5) / cards, turn = i * 2.39996 + rnd() * 0.5, s = Math.sqrt(1 - h * h); // from the top down, and little underneath
            d.set(Math.cos(turn) * s, h, Math.sin(turn) * s);
            p.set(d.x * r[0], d.y * r[1], d.z * r[2]).multiplyScalar(0.84 + rnd() * 0.18).add(C);
            face.copy(d).add(q.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.5)).normalize();
            x.crossVectors(face, UP).normalize(); y.crossVectors(x, face).normalize();
            if (!hang) x.applyAxisAngle(face, rnd() * 6.283), y.crossVectors(x, face).normalize();
            const half = size * (0.8 + rnd() * 0.45) / 2, seed = rnd(), pick = tones[Math.floor(rnd() * tones.length)];
            const first = this.pos.length / 3;
            for (const [a, b] of this.far ? [[-0.8, 0], [0, -0.6], [0.8, 0], [0, 0.6]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
                q.copy(p).addScaledVector(x, a * half).addScaledVector(y, b * half);
                if (hang && b > 0) q.y -= hang * half;
                n.copy(d).multiplyScalar(0.9).addScaledVector(x, a * 0.28).addScaledVector(y, b * 0.28).addScaledVector(UP, 0.35).normalize();
                c.copy(pick).multiplyScalar(0.72 + 0.62 * light(q.y));
                this.vert(q, n, cell, (a + 1) / 2, (b + 1) / 2, c, seed, LEAF, a * b * 0.5);
            }
            this.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
    }

    /** A branch with leaves on both sides that arches out and hangs over, folded along its rib */
    bough(from: V3, turn: number, long: number, wide: number, rise: number, sag: number, fold: number, cell: Cell, tone: THREE.Color, shade: [number, number], steps = 2, kind = LEAF) {
        const F = v3(from), out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)), side = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn));
        const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), first = this.pos.length / 3, seed = this.rnd();
        if (this.far) { // a kite, folded along the same rib: nothing to cut out of it
            for (const [t, s, u] of [[0, 0, 0.1], [0.62, -1, 0.6], [1, 0, 0.9], [0.62, 1, 0.6]]) {
                p.copy(F).addScaledVector(out, long * t).addScaledVector(side, s * wide * 0.42); p.y += rise * t - sag * t * t - Math.abs(s) * fold;
                n.copy(UP).addScaledVector(out, 0.5).addScaledVector(side, s * 0.55).normalize();
                this.vert(p, n, cell, u, 0.5 + s * 0.3, c.copy(tone).multiplyScalar(shade[0] + (shade[1] - shade[0]) * t), seed, kind);
            }
            this.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
            return;
        }
        for (let i = 0; i <= steps; i++) {
            const t = i / steps, y = rise * t - sag * t * t, w = wide / 2;
            for (const s of [-1, 0, 1]) {
                p.copy(F).addScaledVector(out, long * t * (1 - 0.12 * t * Math.max(0, sag - rise) / long)).addScaledVector(side, s * w); p.y += y - Math.abs(s) * fold;
                n.copy(UP).addScaledVector(out, 0.35 + 0.35 * t).addScaledVector(side, s * 0.55).normalize();
                c.copy(tone).multiplyScalar(shade[0] + (shade[1] - shade[0]) * t);
                this.vert(p, n, cell, t, (s + 1) / 2, c, seed, kind, s * 0.4 + t * 0.6);
            }
        }
        for (let i = 0; i < steps; i++) for (const k of [0, 1]) { const q = first + i * 3 + k; this.idx.push(q, q + 1, q + 4, q, q + 4, q + 3); }
    }

    done(): Plant {
        let high = 0;
        for (let i = 1; i < this.pos.length; i += 3) high = Math.max(high, this.pos[i]);
        for (let i = 0; i < this.pos.length / 3; i++) this.foil[i * 4] = Math.pow(Math.max(0, this.pos[i * 3 + 1]) / high, 1.5);
        return { pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), uv: new Float32Array(this.uv), col: new Float32Array(this.col), foil: new Float32Array(this.foil), idx: new Uint32Array(this.idx), high };
    }
}

const tones = (...c: string[]) => c.map(x => new THREE.Color(x));
export type Species = 'oak' | 'birch' | 'spruce' | 'snowSpruce' | 'bareBirch' | 'palm' | 'snag'
    | 'grass' | 'reed' | 'poppy' | 'bush' | 'fern' | 'agave' | 'cactus' | 'scrub' | 'juniper' | 'stalk';

// Forks again and again. Bare it is the tree in winter; under leaves, what the fire leaves of it
const branch = (g: Grower, from: V3, way: THREE.Vector3, long: number, r: number, deep: number, color: string, o: { cell?: Cell; snow?: boolean; tip?: Cell; tipSize?: number; sides?: number }) => {
    const { rnd } = g, mid = way.clone().multiplyScalar(long * 0.5).add(v3(from)).add(new THREE.Vector3((rnd() - 0.5) * long * 0.2, long * 0.04, (rnd() - 0.5) * long * 0.2));
    const end = way.clone().multiplyScalar(long).add(v3(from)); end.y += long * 0.1;
    g.limb([from, mid.toArray(), end.toArray()], [r, r * 0.74, r * 0.46], color, { cell: o.cell, snow: o.snow, sides: o.sides ?? Math.max(4, 3 + deep) });
    if (deep > 0) for (let i = 0; i < 3; i++) {
        const w = way.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.7, rnd() * 0.5, (rnd() - 0.5) * 1.7)).normalize(), k = 0.45 + 0.27 * i;
        branch(g, v3(from).lerp(end, Math.min(1, k)).toArray(), w, long * (0.62 - 0.06 * i), r * 0.5, deep - 1, color, o);
    } else if (o.tip) {
        const first = g.pos.length / 3, s = o.tipSize ?? 9, x = new THREE.Vector3().crossVectors(way, new THREE.Vector3(rnd() - 0.5, 0.2, rnd() - 0.5)).normalize(), n = new THREE.Vector3(0, 0.7, 0.7), c = new THREE.Color(color).multiplyScalar(1.1), seed = rnd(), root = v3(from).lerp(end, 0.55);
        for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) g.vert(root.clone().addScaledVector(x, a * s).addScaledVector(way, b * s), n, o.tip, a + 0.5, 1 - b, c, seed, TWIG, a);
        g.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
};

const GROW: Record<Species, (g: Grower, far: boolean) => void> = {
    oak: (g, far) => {
        const { rnd } = g, bark = '#75604a', leaves = tones('#4f9234', '#5a9d38', '#46862f', '#6aa83c'), bend = (rnd() - 0.5) * 5, sides = far ? 4 : 8;
        g.limb(far ? [[0, 0, 0], [bend, 34, 0]] : [[0, -2, 0], [0.2, 3, 0], [0.4, 4.6, 0], [0.5, 6, 0], [bend * 0.5, 17, 0.6], [bend, 30, 0]], far ? [4, 2.6] : [6.6, 4.5, 4, 3.8, 3.2, 2.7], bark, { sides });
        const lobes: [V3, V3][] = [[[bend, 53, 0], [19, 16, 18]]], n = far ? 2 : 5, turn = rnd() * 6;
        for (let i = 0; i < n; i++) { const a = turn + i / n * 6.283 + (rnd() - 0.5) * 0.5, d = 13 + rnd() * 3.5; lobes.push([[bend + Math.cos(a) * d, 39 + rnd() * 9, Math.sin(a) * d], [11 + rnd() * 3, 9.5 + rnd() * 2, 11 + rnd() * 3]]); }
        lobes.forEach(([c, r], i) => {
            if (!far) { const to = v3(c).sub(v3([bend * 0.8, 24, 0])), l = to.length(); branch(g, [bend * 0.8, 24, 0], to.normalize(), l * 0.86, i ? 1.7 : 2.3, 1, bark, { tip: 'twigs', tipSize: 13 }); }
            g.cloud(c, r, far ? (i ? 5 : 11) : (i ? 19 : 42), far ? 17 : 13.5, 'oak', leaves, { from: 30, to: 70, core: far ? 0.84 : 0.76 });
        });
    },
    birch: (g, far) => {
        const { rnd } = g, leaves = tones('#7fb23f', '#93bd45', '#6aa23a', '#a9c24c'), lean = (rnd() - 0.5) * 7;
        g.limb(far ? [[0, 0, 0], [lean, 56, 0]] : [[0, -2, 0], [0, 3.6, 0], [0, 4.8, 0], [lean * 0.2, 18, 0.5], [lean * 0.6, 40, -0.4], [lean, 66, 0]], far ? [2.4, 1] : [3.6, 2.7, 2.5, 2.2, 1.6, 0.7], '#e8e4da', { cell: 'birchBark', sides: far ? 4 : 7 });
        const n = far ? 3 : 7;
        for (let i = 0; i < n; i++) {
            const t = i / (n - 1), a = i * 2.4 + rnd(), d = 6.6 * Math.sin(Math.PI * (0.2 + t * 0.75)), y = 27 + t * 40, x = lean * (0.3 + 0.7 * t);
            const c: V3 = [x + Math.cos(a) * d, y, Math.sin(a) * d], r = (far ? 12.5 : 10) * (1 - 0.5 * t * t);
            if (!far) branch(g, [x, y - 7, 0], v3(c).sub(v3([x, y - 7, 0])).normalize(), 11 - 4 * t, 0.85, 1, '#cfc8bb', { cell: 'birchBark', tip: 'twigs', tipSize: 9 });
            g.cloud(c, [r, r * 1.05, r], far ? 6 : 15, far ? 15 : 11.5, 'birch', leaves, { from: 22, to: 74, core: far ? 0.7 : 0.6, hang: 0.5 });
        }
    },
    spruce: (g, far) => conifer(g, far, false),
    snowSpruce: (g, far) => conifer(g, far, true),
    bareBirch: (g, far) => {
        const { rnd } = g, lean = (rnd() - 0.5) * 6;
        g.limb([[0, -2, 0], [0, 3.6, 0], [0, 4.8, 0], [lean * 0.3, 24, 0], [lean, 60, 0]], [3.7, 2.7, 2.5, 2, 0.8], '#ddd8ce', { cell: 'birchBark', sides: far ? 4 : 7, snow: false });
        for (let i = 0; i < (far ? 4 : 9); i++) { const t = i / (far ? 4 : 9), a = i * 2.4 + rnd(); branch(g, [lean * t, 19 + t * 36, 0], new THREE.Vector3(Math.cos(a), 0.85 + t * 0.7, Math.sin(a)).normalize(), 21 - 10 * t, 1.25 - 0.5 * t, 1, '#a89f94', { snow: true, tip: far ? undefined : 'snowTwigs', tipSize: 17, sides: far ? 3 : undefined }); }
    },
    palm: (g, far) => {
        const { rnd } = g, a = rnd() * 6.283, lean = 9 + rnd() * 9, dx = Math.cos(a) * lean, dz = Math.sin(a) * lean, high = 54 + rnd() * 9;
        const steps = far ? 3 : 11, path: V3[] = [], r: number[] = [];
        for (let i = 0; i <= steps; i++) { const t = i / steps; path.push([dx * t * t, t * high - 1, dz * t * t]); r.push((i % 2 && !far ? 2.3 : 2.75) * (1 - 0.3 * t) + (i ? 0 : 2)); }
        g.limb(path, r, '#8f7656', { sides: far ? 4 : 7 });
        const top: V3 = [dx, high - 1, dz], leaves = tones('#5a9c3c', '#6bab40', '#4b8c38'), n = far ? 7 : 12;
        for (let i = 0; i < n; i++) { const up = i % 3 === 0; g.bough(top, i / n * 6.283 + rnd() * 0.3, (up ? 25 : 30) * (0.9 + rnd() * 0.2), 15, up ? 21 : 11, up ? 26 : 25 + rnd() * 7, 3, 'frond', leaves[i % 3], [0.72, 1.12], far ? 2 : 4); }
        if (far) return;
        for (let i = 0; i < 4; i++) g.bough([dx, high - 2, dz], i * 1.7 + rnd(), 13, 9, -1, 21, 2, 'frond', new THREE.Color('#9a7a45'), [0.7, 0.9], 3); // last year's
        for (let i = 0; i < 4; i++) { const w = i * 1.6 + 0.4; g.cloud([dx + Math.cos(w) * 2.9, high - 3.6, dz + Math.sin(w) * 2.9], [2.4, 2.7, 2.4], 0, 0, 'oak', tones('#8a5a2a'), { core: 1, from: 0, to: high }); }
    },
    snag: g => {
        const { rnd } = g, lean = (rnd() - 0.5) * 8, dark = '#85776c';
        g.limb([[0, -2, 0], [0, 3, 0], [0.2, 4.8, 0], [lean * 0.4, 22, 1], [lean, 45 + rnd() * 9, 0]], [6.4, 4.6, 4.2, 3.2, 1.5], dark, { sides: 8 });
        for (let i = 0; i < 6; i++) { const t = i / 6, a = i * 2.4 + rnd(); branch(g, [lean * (0.3 + t * 0.6), 21 + t * 25, 0.5], new THREE.Vector3(Math.cos(a), 0.55 + t, Math.sin(a)).normalize(), 21 - 8 * t, 1.9 - 0.7 * t, 1, dark, { tip: 'twigs', tipSize: 14 }); }
    },

    // ── What stands no higher than a man (Meadow.tsx). Any size: it comes out one unit tall ──
    grass: g => {
        const up: V3 = [0, 1, 0], c = new THREE.Color(), n = v3(up);
        for (let i = 0; i < 3; i++) {
            const a = i * 1.047 + 0.3, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, first = g.pos.length / 3;
            for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) g.vert(v3([x * s - z * t * 0.22, t, z * s + x * t * 0.22]), n, 'blades', (s + 1) / 2, 1 - t, c.setScalar(1.05 + 0.6 * t), i * 0.31, TWIG);
            g.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
    },
    // By the water: blades as tall as a man, and some of them carry a brown head
    reed: g => {
        const { rnd } = g, c = new THREE.Color(), n = v3([0, 1, 0]);
        for (let i = 0; i < 4; i++) {
            const a = i * 0.785 + 0.2, x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3, h = 0.72 + 0.12 * (i % 2), first = g.pos.length / 3;
            for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) g.vert(v3([x * s - z * t * 0.2, t * h, z * s + x * t * 0.2]), n, 'blades', (s + 1) / 2, 1 - t, c.setScalar(0.85 + 0.7 * t), i * 0.23, TWIG);
            g.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
        for (let i = 0; i < 4; i++) {
            const a = i * 1.57 + rnd(), d = 0.05 + 0.14 * rnd(), h = 0.72 + 0.28 * (i % 3) / 2, lean = 0.06 + 0.08 * rnd(), at = (t: number): V3 => [Math.cos(a) * (d + lean * t * t), t * h, Math.sin(a) * (d + lean * t * t)];
            g.limb([at(0), at(1)], [0.011, 0.005], '#e8e8d8', { sides: 3 });
            if (i % 2) g.limb([at(0.72), at(0.8), at(0.92)], [0.006, 0.026, 0.006], '#c87f45', { sides: 4 });
        }
    },
    poppy: g => {
        const { rnd } = g, white = new THREE.Color('#ffffff');
        for (let i = 0; i < 4; i++) {
            const a = i * 1.9 + rnd(), d = 0.12 + 0.3 * rnd(), top: V3 = [Math.cos(a) * d * 1.8, 0.7 + 0.3 * rnd(), Math.sin(a) * d * 1.8], r = 0.17 + rnd() * 0.05;
            g.limb([[Math.cos(a) * d, 0, Math.sin(a) * d], top], [0.018, 0.012], '#2f4a1c', { sides: 3 });
            const first = g.pos.length / 3, n = v3([0, 1, 0.15]).normalize(), tilt = 0.35;
            for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.vert(v3([top[0] + x * r, top[1] - z * r * tilt, top[2] + z * r]), n, 'bloom', (x + 1) / 2, (z + 1) / 2, white, rnd(), TWIG);
            g.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
    },
    bush: g => {
        const { rnd } = g, leaves = tones('#5a9a3c', '#6aac48', '#4c8a36');
        for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(); branch(g, [0, 0, 0], new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)).normalize(), 6, 0.45, 1, '#5d4a37', { tip: 'twigs', tipSize: 5, sides: 4 }); }
        for (let i = 0; i < 4; i++) { const a = i * 2.1 + rnd(), d = i ? 4.4 : 0; g.cloud([Math.cos(a) * d, (i ? 4 : 5.6), Math.sin(a) * d], [i ? 4.4 : 5, i ? 3.7 : 4.6, i ? 4.4 : 5], i ? 13 : 17, 5.4, 'oak', leaves, { from: 0, to: 11, core: 0.8 }); }
    },
    fern: g => { const { rnd } = g, t = tones('#4b9a46', '#3b8a44', '#66ab48'); for (let i = 0; i < 11; i++) g.bough([0, 0.2, 0], i * 0.571 + rnd() * 0.3, 7 + rnd() * 2.6, 4.2, 9 + rnd() * 2, 8 + rnd() * 3, 0.7, 'frond', t[i % 3], [0.6, 1.15], 3); },
    agave: g => { const { rnd } = g; for (let i = 0; i < 17; i++) { const a = i * 2.4, up = 0.35 + 1.3 * (i / 17), l = 6.4 + rnd() * 1.6, h = Math.hypot(1, up); g.limb([[0, 0.3, 0], [Math.cos(a) * l * 0.5 / h, up * l * 0.42 / h, Math.sin(a) * l * 0.5 / h], [Math.cos(a) * l / h, up * l / h, Math.sin(a) * l / h]], [0.8, 0.85, 0.05], i % 3 ? '#8fae7a' : '#a5b983', { sides: 4 }); } },
    cactus: g => {
        const { rnd } = g, skin = '#6d9a55', arm = (y: number, a: number, h: number) => { const x = Math.cos(a), z = Math.sin(a); g.limb([[0, y, 0], [x * 3.6, y + 0.4, z * 3.6], [x * 4.4, y + 2, z * 4.4], [x * 4.5, y + h, z * 4.5], [x * 4.5, y + h + 1, z * 4.5]], [1.2, 1.35, 1.4, 1.3, 0.2], skin, { sides: 7 }); };
        g.limb([[0, -1, 0], [0, 6, 0], [0, 17, 0], [0, 18.6, 0]], [1.9, 2.1, 1.9, 0.3], skin, { sides: 9 });
        const a = rnd() * 6; arm(6.5, a, 6); arm(9, a + 2.7, 4.6);
    },
    scrub: g => { const { rnd } = g; for (let i = 0; i < 9; i++) { const a = i * 2.4 + rnd(); branch(g, [0, 0, 0], new THREE.Vector3(Math.cos(a), 0.55 + rnd() * 0.9, Math.sin(a)).normalize(), 6.5 + rnd() * 2, 0.34, 1, '#b0905e', { tip: 'twigs', tipSize: 6, sides: 4 }); } },
    juniper: g => { const { rnd } = g; for (let i = 0; i < 26; i++) { const t = i / 26; g.bough([0, 0.4 + t * 3.4, 0], i * 2.4 + rnd() * 0.3, 7.6 - 4 * t, 5.4 - 2 * t, 3.4 + 2.6 * t, 3.2, 0.8, 'snowSpray', new THREE.Color(i % 2 ? '#4c7060' : '#56806a'), [0.55, 1.1], 2); } },
    stalk: g => { const { rnd } = g; for (let i = 0; i < 6; i++) { const a = i * 2.4 + rnd(); branch(g, [Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8], new THREE.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(), 7 + rnd() * 4, 0.42, 1, '#4d423c', { tip: 'twigs', tipSize: 4, sides: 4 }); } },
};
function conifer(g: Grower, far: boolean, snow: boolean) {
    const { rnd } = g, tone = snow ? tones('#5b7f6d', '#66897a', '#4f7463') : tones('#2c6b38', '#347640', '#265f33'), cell: Cell = snow ? 'snowSpray' : 'spray', high = 74;
    g.limb(far ? [[0, 0, 0], [0, 60, 0]] : [[0, -2, 0], [0, 3.4, 0], [0, 4.8, 0], [0, 40, 0], [0, high - 3, 0]], far ? [3, 0.6] : [5.2, 3.8, 3.5, 2.1, 0.5], '#5a4030', { sides: far ? 4 : 7 });
    if (!far) for (let i = 0; i < 9; i++) { const y = 15 + i * 6, a = i * 2.4; g.limb([[0, y, 0], [Math.cos(a) * (13 - i), y - 2, Math.sin(a) * (13 - i)]], [0.9, 0.25], '#4a3527', { sides: 4 }); }
    // The dark inside: one narrow cone
    const rows = far ? 7 : 12, wide = (t: number) => 21 * Math.pow(1 - t, 0.9) + 3.4, first = g.pos.length / 3, c = new THREE.Color(), n = new THREE.Vector3(), p = new THREE.Vector3(), seg = far ? 5 : 9;
    for (const [y, k] of [[12, 0.55], [40, 0.27], [high - 12, 0.02]] as const) for (let i = 0; i <= seg; i++) { const a = i / seg * 6.283; n.set(Math.cos(a), 0.4, Math.sin(a)).normalize(); p.set(Math.cos(a) * 21 * k, y, Math.sin(a) * 21 * k); g.vert(p, n, 'thick', i / seg, y / high, c.copy(tone[2]).multiplyScalar(0.5 + 0.45 * y / high), (i * 0.37) % 1, CORE); }
    for (let r = 0; r < 2; r++) for (let i = 0; i < seg; i++) { const q = first + r * (seg + 1) + i; g.idx.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); }
    for (let i = 0; i < rows; i++) {
        const t = i / (rows - 1), y = 17 + t * (high - 20), R = wide(t) * (0.92 + rnd() * 0.14), around = Math.max(4, Math.round((far ? 8 : 10) - (far ? 3 : 5) * t)), turn = rnd() * 6;
        for (let k = 0; k < around; k++) g.bough([0, y, 0], turn + k / around * 6.283 + (rnd() - 0.5) * 0.25, R * (0.9 + rnd() * 0.2), Math.max(6, R * (far ? 1.05 : 0.92)), R * 0.1, R * (0.52 - 0.12 * t), R * 0.17, cell, tone[(i + k) % 3], [0.5 + 0.16 * t, 1.02 + 0.24 * t], 2);
    }
    // The leader: a thin candle, and what sits round its foot
    for (let k = 0; k < 5; k++) g.bough([0, high - 5, 0], k * 1.26, 3.4, 4, 4.5, 3, 0.6, cell, tone[k % 3], [0.9, 1.25], 1);
    g.limb([[0, high - 5, 0], [0, high + 5, 0]], [0.8, 0.12], snow ? '#dfe9ec' : '#4f8a4c', { sides: 4, kind: CORE });
}

/** The low ones, one unit tall, so that the size of an instance is its height */
export const sprig = (kind: Species, variant = 0): THREE.BufferGeometry => {
    const p = plant(kind, variant), g = new THREE.BufferGeometry(), pos = p.pos.map(v => v / p.high);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(p.col, 3)); g.setAttribute('aFoil', new THREE.BufferAttribute(p.foil, 4)); g.setIndex(new THREE.BufferAttribute(p.idx, 1));
    return g;
};

/** What grows on a map; the number is a tree's own */
export const speciesOn = (map: MapType, n: number): Species =>
    map === MapType.VOLCANO ? 'snag'
        : map === MapType.WINTER ? (n % 4 === 3 ? 'bareBirch' : 'snowSpruce')
        : map === MapType.ARCHIPELAGO ? (n % 3 === 1 ? 'oak' : 'palm')
        : map === MapType.DESERT ? 'palm'
        : (['spruce', 'oak', 'birch'] as const)[n % 3];

export const VARIANTS = 3;
const grown = new Map<string, Plant>();
/** One of three of its kind. far: for the woods behind the field, a fifth of the triangles */
export const plant = (kind: Species, variant = 0, far = false): Plant => {
    const key = kind + variant + far;
    let p = grown.get(key);
    if (!p) { const g = new Grower(lcg(4000 + variant * 911 + kind.length * 37), far); for (let i = 0; i < 5; i++) g.rnd(); GROW[kind](g, far); grown.set(key, p = g.done()); }
    return p;
};
