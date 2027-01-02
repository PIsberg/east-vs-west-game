// @lat: [[lat.md/scenery#Scenery#Supply drops]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, SupplyCrate, TerrainObject } from '../types';
import { CANOPY } from './Canopies';
import { downwind } from './cloth';
import { standing } from './Flags';
import { AIR as SKY } from './Forest';
import { lcg } from './groundTexture';
import { DEPTH, Kit, type V3 } from './kit';
import { AIR, Bit, bitOf, fly, GEO, GONE, HOME, hurl, LIES, lost, Piece, settle, show, thick } from './loose';
import { stamp } from './Meadow';
import { ripple, splash } from './Water';

// ── The supply drop ─────────────────────────────────────────────────────────
// The rules let something down over the middle of the field and give it to whoever is the first
// to stand beside it. What is in it one sees by its shape: a strongbox, a long case of rifles, a
// dressing chest. It swings under its canopy, which fills, falls over and blows along the
// ground. Coloured smoke marks the place and grows thin as its time runs out. Whoever gets
// there breaks it open, and if nobody does it is gone. Where there is no air it comes down on
// a rocket and has a lamp. For the eye only.

export type Parcel = Exclude<SupplyCrate['type'], 'gold'>;
/** What colour says what is in it. No side's: blue and red are taken */
export const PRIZE: Record<SupplyCrate['type'], string> = { cash: '#ffc12e', squad: '#c98bff', medkit: '#3ddc76', gold: '#ffc12e' };
const KINDS: Parcel[] = ['cash', 'squad', 'medkit'], MAX = 4, HIGH = 230, TOP = 9.5; // so high it leaves the plane, and where the lines are made fast

interface Part extends Piece { of: Parcel; lid?: boolean; prize?: boolean; line?: boolean }
const parcel = (of: Parcel, rnd: () => number): Part[] => {
    const list: Part[] = [], put = (shape: Piece['shape'], size: V3, at: V3, color: string, rot: V3 = [0, 0, 0], how: Partial<Part> = {}) => { list.push({ shape, size, at, rot, color, of, ...how }); };
    const box = (w: number, h: number, d: number, tone: string, dark: string) => { // floor, four walls and a lid, so that it can fall open
        put('box', [w, 0.6, d], [0, 1.9, 0], dark); for (const s of [-1, 1]) { put('box', [w, h, 0.7], [0, 1.6 + h / 2, s * (d / 2 - 0.35)], tone); put('box', [0.7, h, d - 1.5], [s * (w / 2 - 0.35), 1.6 + h / 2, 0], tone); }
        put('box', [w + 0.5, 1, d + 0.5], [0, 2.1 + h, 0], tone, [0, 0, 0], { lid: true });
    };
    const [w, d] = of === 'squad' ? [18, 8] : of === 'cash' ? [11, 8.4] : [10.5, 8.4];
    for (const z of [-d / 2 + 0.8, d / 2 - 0.8]) put('box', [w + 2, 0.8, 1.3], [0, 0.4, z], '#6d5636'); for (let i = 0; i < 3; i++) put('box', [2, 0.7, d + 1.4], [(i - 1) * (w / 2 - 0.4), 1.1, 0], '#8a6f45');
    if (of === 'cash') {
        box(w, 6, d, '#4a525b', '#2f353b'); for (const x of [-1, 1]) for (const z of [-1, 1]) put('box', [1.1, 6.6, 1.1], [x * (w / 2 - 0.2), 4.7, z * (d / 2 - 0.2)], '#d1a13a');
        put('box', [1.5, 1.3, d + 0.9], [-2.9, 8.2, 0], '#d1a13a', [0, 0, 0], { lid: true }); put('box', [1.5, 1.3, d + 0.9], [2.9, 8.2, 0], '#d1a13a', [0, 0, 0], { lid: true }); put('log', [2.6, 0.9, 2.6], [0, 5, d / 2 + 0.4], '#e2b64c', [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 9; i++) put('box', [3, 1.3, 1.7], [(i % 3 - 1) * 3.1, 2.9 + Math.floor(i / 6) * 1.3, (Math.floor(i / 3) % 2 - 0.5) * 2.6], rnd() < 0.5 ? '#ffc93c' : '#ffb81f', [0, (rnd() - 0.5) * 0.25, 0], { prize: true });
    } else if (of === 'squad') {
        box(w, 5, d, '#56623f', '#3c452d'); for (const x of [-6, 0, 6]) put('box', [1.1, 5.4, d + 0.5], [x, 4.3, 0], '#3c452d'); put('box', [5, 0.35, 5], [0, 7.75, 0], '#c98bff', [0, Math.PI / 4, 0], { lid: true }); put('box', [2.8, 0.4, 2.8], [0, 7.85, 0], '#56623f', [0, Math.PI / 4, 0], { lid: true });
        for (let i = 0; i < 3; i++) { put('log', [0.55, 12, 0.55], [-1, 3.2, (i - 1) * 2], '#2a2c2e', [0, 0, Math.PI / 2], { prize: true }); put('box', [3.6, 1.1, 0.6], [5.2, 3.1, (i - 1) * 2], '#7a5632', [0, 0, 0], { prize: true }); put('bag', [3, 2.2, 3], [(i - 1) * 4, 5, 0.8], '#4d5a38', [0, rnd() * 3, 0], { prize: true }); }
    } else {
        box(w, 6, d, '#eceee9', '#c9ccc6'); const g = '#2f9e5a';
        put('box', [5, 0.3, 1.6], [0, 8.75, 0], g, [0, 0, 0], { lid: true }); put('box', [1.6, 0.3, 5], [0, 8.75, 0], g, [0, 0, 0], { lid: true }); for (const s of [-1, 1]) { put('box', [3.8, 1.2, 0.3], [0, 4.7, s * (d / 2 + 0.05)], g); put('box', [1.2, 3.8, 0.3], [0, 4.7, s * (d / 2 + 0.05)], g); }
        for (let i = 0; i < 6; i++) put('log', [1.9, 1.9, 1.9], [(i % 3 - 1) * 2.7, 3.2, (i < 3 ? -1 : 1) * 1.7], i % 2 ? '#f7f4ea' : '#9fd3b4', [0, 0, 0], { prize: true });
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) { // the four lines it hangs by
        const a = new THREE.Vector3(x * w / 2, 7, z * d / 2), b = new THREE.Vector3(0, TOP + 6, 0), way = b.clone().sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), 'YXZ');
        put('log', [0.3, way.length(), 0.3], [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], '#cfc8b4', [e.x, e.y, e.z], { line: true });
    }
    return list;
};

// Smoke out of a grenade beside it: puffs that rise, grow and drift off down the wind, each worked out from the time alone
const PUFFS = 16, PUFF = new THREE.PlaneGeometry(1, 1);
const plumeMaterial = () => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uBreeze: SKY.uBreeze }, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */`
        attribute vec4 aSmoke; attribute float aPuff; // its colour and how much is left of it; which puff
        uniform float uTime; uniform vec4 uBreeze; varying vec2 vAt; varying vec4 vSmoke; varying float vPuff;
        void main() {
            float age = fract(uTime * 0.23 + aPuff), turn = floor(uTime * 0.23 + aPuff) + aPuff * 37.0, a = turn * 2.4;
            vAt = uv - 0.5; vPuff = turn; vSmoke = vec4(aSmoke.rgb, smoothstep(0.0, 0.1, age) * pow(1.0 - age, 1.3) * smoothstep(0.0, 0.12, aSmoke.w));
            vec3 at = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            at += vec3(cos(a), 0.0, sin(a)) * age * 4.0 + vec3(0.0, (1.0 - pow(1.0 - age, 1.5)) * 44.0 * (0.35 + 0.65 * aSmoke.w), 0.0) + vec3(uBreeze.x, 0.0, uBreeze.y) * age * age * (4.0 + 24.0 * uBreeze.z);
            vec4 mv = viewMatrix * vec4(at, 1.0); mv.xy += position.xy * mix(3.5, 19.0, sqrt(age)) * (0.6 + 0.4 * aSmoke.w);
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: /* glsl */`
        varying vec2 vAt; varying vec4 vSmoke; varying float vPuff;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
            vec2 q = vAt + vPuff; float r = length(vAt) * 2.0, c = 0.6 * n(q * 4.0) + 0.4 * n(q * 9.0);
            float a = smoothstep(1.0, 0.3, r + (0.5 - c) * 0.9) * vSmoke.w * 0.8; if (a < 0.01) discard;
            gl_FragColor = vec4(vSmoke.rgb * (0.62 + 0.55 * c + 0.3 * vAt.y) + 0.05, a); // lit from above
            #include <colorspace_fragment>
        }`,
});
// Four nozzles under it, where a canopy has nothing to fill it
const JETS = (() => { const k = new Kit(); for (const x of [-4, 4]) for (const z of [-3, 3]) k.add(new THREE.ConeGeometry(1.5, 8, 9, 1, true).rotateX(Math.PI), '#ff9a3c', [x, -4, z]).add(new THREE.ConeGeometry(0.8, 5, 7, 1, true).rotateX(Math.PI), '#ffffff', [x, -2.5, z]); return k.done(); })();
const LAMP = new THREE.SphereGeometry(1.1, 10, 8), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), W = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0), WHITE = new THREE.Color('#f4efe2');
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The rules let it down wherever chance has it, in the middle of a house too. One sees it beside the wall, well within reach of where they have it */
const beside = (c: SupplyCrate, terrain: TerrainObject[], map: MapType) => {
    const taken = standing(terrain, []), floats = map !== MapType.URBAN && map !== MapType.VOLCANO; // not in the city wall, nor in the lava
    for (let r = 0; r <= 36; r += 4) for (let k = 0; k < (r ? 16 : 1); k++) { const a = k / 16 * Math.PI * 2, x = c.x + Math.cos(a) * r, z = c.y + Math.sin(a) * r; if (!taken(x, z, 4, floats)) return { x, z }; }
    return { x: c.x, z: c.y };
};
interface Drop { c: SupplyCrate | null; kind: Parcel; x: number; z: number; y: number; bits: Bit<Part>[]; high: number; down: number; open: number; over: number; wet: number; ring: number; luck: number }

export const Supplies = ({ crates, terrain, mapType, ground, lift, wade }: { crates: SupplyCrate[]; terrain: TerrainObject[]; mapType: MapType; ground: (x: number, z: number) => number; lift: (x: number, z: number) => number; wade: (x: number, z: number) => number }) => {
    const live = useRef({ crates, terrain, ground, lift, wade }); live.current = { crates, terrain, ground, lift, wade };
    const airless = mapType === MapType.MOON, group = useRef<THREE.Group>(null!), mesh = { box: useRef<THREE.InstancedMesh>(null!), log: useRef<THREE.InstancedMesh>(null!), bag: useRef<THREE.InstancedMesh>(null!) };
    const silk = useRef<THREE.InstancedMesh>(null!), plume = useRef<THREE.InstancedMesh>(null!), lamp = useRef<THREE.InstancedMesh>(null!), jets = useRef<THREE.InstancedMesh>(null!);
    const made = useMemo(() => {
        const n = { box: 0, log: 0, bag: 0 } as Record<Piece['shape'], number>;
        const drops = Array.from({ length: MAX }, (_, i): Drop => { const bits = KINDS.flatMap(k => parcel(k, lcg(91 + i * 13))).map(p => bitOf(p, n[p.shape]++)); bits.forEach(lost); return { c: null, kind: 'cash', x: 0, z: 0, y: 0, bits, high: 0, down: 0, open: 0, over: 0, wet: 0, ring: 0, luck: 0 }; });
        const card = PUFF.clone(); card.setAttribute('aSmoke', new THREE.InstancedBufferAttribute(new Float32Array(MAX * PUFFS * 4), 4)); card.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(MAX * PUFFS).map((_, i) => (i % PUFFS) / PUFFS), 1)); return { drops, n, card, smoke: plumeMaterial() };
    }, [mapType]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => { made.card.dispose(); made.smoke.dispose(); }, [made]);
    useEffect(() => { // everything has its program before the first one falls
        for (const d of made.drops) for (const o of d.bits) { o.shown = -1; show(mesh[o.p.shape as 'box'].current, o, 0, 0, 0); }
        for (const r of [silk, lamp, jets]) for (let i = 0; i < MAX; i++) r.current.setMatrixAt(i, HIDE); for (let i = 0; i < MAX * PUFFS; i++) plume.current.setMatrixAt(i, HIDE); for (const r of [silk, lamp]) for (let i = 0; i < MAX; i++) r.current.setColorAt(i, WHITE);
    }, [made]); // eslint-disable-line react-hooks/exhaustive-deps

    useFrame(({ clock }, delta) => {
        const { crates, terrain, ground, lift, wade } = live.current, dt = Math.min(0.05, delta), t = clock.elapsedTime, g = airless ? 14 : 78; made.smoke.uniforms.uTime.value = t;
        for (const c of crates) if (c.type !== 'gold' && !made.drops.some(d => d.c === c || d.c?.id === c.id)) {
            const d = made.drops.find(d => !d.c && !d.over); if (!d) continue;
            d.bits.forEach(lost); d.c = c; d.kind = c.type as Parcel; Object.assign(d, beside(c, terrain, mapType)); d.high = c.alt; d.open = d.ring = 0; d.down = c.alt > 0 ? 0 : 9; d.over = 1; d.luck = (c.x * 0.37 + c.y * 0.61) % 6.28;
            for (const o of d.bits) if (o.p.of === d.kind) { const fresh = bitOf(o.p, o.i); o.mode = HOME; o.size = 1; o.dark = 0; o.pos.copy(fresh.pos); o.q.copy(fresh.q); }
        }
        const smoke = made.card.getAttribute('aSmoke') as THREE.InstancedBufferAttribute; let last = 0;
        made.drops.forEach((d, i) => {
            if (!d.over) return; last = i + 1;
            const mine = d.bits.filter(o => o.p.of === d.kind), here = d.c && (crates.includes(d.c) ? d.c : crates.find(c => c.id === d.c!.id));
            // ── Somebody has it, or its time is up ──
            if (d.c && !here) {
                const taken = d.c.life > 0; d.c = null; d.open = taken ? 0.001 : -0.001;
                if (taken) for (const o of mine) { if (o.p.lid) hurl(o, d.luck - 3, 2, 1.1); else if (!o.p.prize && !o.p.line && o.p.at[1] > 1.8) hurl(o, o.p.at[0] + 0.01, o.p.at[2], 0.45); }
            }
            if (here) d.high = here.alt;
            const was = d.down; if (here && here.alt <= 0) d.down += dt;
            const above = lift(d.x, d.z), void_ = airless && !terrain.some(o => o.type === 'bridge' && o.state !== 'broken' && Math.abs(o.x - d.x) < (o.width || 85) / 2 && Math.abs(o.y - d.z) < (o.height || 40) / 2) && terrain.some(o => o.type === 'river' && o.chasm && Math.abs(o.x - d.x) < (o.width || 52) / 2 && Math.abs(o.y - d.z) < 12);
            const deep = above > ground(d.x, d.z) + 0.5 ? 0 : wade(d.x, d.z); d.wet = Math.min(3, deep * 0.45);
            if (!was && d.down) { stamp(d.x, d.z, 11, 1, 0, 0, 0, true); if (deep > 2) splash(d.x, d.z, 0.5); for (const o of mine) if (o.p.line) lost(o); }
            // ── How it hangs: it swings less and less, sets down with a thud, and in the river it floats ──
            const fall = 1 - d.high / HIGH, hangs = d.down ? 0 : 1, thud = d.down && d.down < 0.5 ? -Math.sin(d.down * 12.6) * 1.1 * (1 - d.down * 2) : 0, sway = airless ? 0.03 : 0.2 * (1 - 0.65 * fall);
            d.y = above + d.high - (d.down ? d.wet : 0) + thud * (deep > 2 ? 1 : 0.35) + (void_ ? 4 + Math.sin(t * 2) : 0) + (d.down && deep > 2 ? Math.sin(t * 2.1 + d.luck) * 0.45 : 0);
            E.set(hangs * sway * Math.sin(t * 1.9 + d.luck) + (deep > 2 && d.down ? 0.06 * Math.sin(t * 1.7) : 0), 0.5 + d.luck * 0.2, hangs * sway * 0.8 * Math.cos(t * 1.5 + d.luck) + (deep > 2 && d.down ? 0.07 * Math.sin(t * 1.3 + 1) : 0)); W.setFromEuler(E);
            if (d.down && deep > 2 && here && (d.ring -= dt) < 0) { d.ring = 0.8; ripple(d.x, d.z, 13, 0.4); }
            if (d.open) d.open += Math.sign(d.open) * dt;
            for (const o of mine) {
                const m = mesh[o.p.shape as 'box'].current;
                if (o.mode === HOME) {
                    // What was in it is taken out: up, and gone. If nobody came, all of it goes the way of the crates
                    if (d.open > 0.5 && o.p.prize) { o.size = Math.max(0, 1 - (d.open - 0.5 - (o.i % 5) * 0.09) * 2); } else if (d.open > 4.5 || d.open < 0) o.size = Math.max(0, 1 - Math.abs(d.open > 0 ? d.open - 4.5 : d.open) * 1.6);
                    o.size = Math.min(1, o.size); P.copy(o.pos); Q.copy(o.q); const up = o.p.prize && d.open > 0.5 ? (1 - o.size) * 9 : 0;
                    o.pos.applyQuaternion(W); o.pos.y += up; o.q.premultiply(W); show(m, o, d.x, d.y, d.z); o.pos.copy(P); o.q.copy(Q);
                } else if (o.mode === AIR || o.mode === LIES) {
                    if (o.mode === AIR) { const floor = ground(d.x + o.pos.x, d.z + o.pos.z) - d.y + thick(o); if (fly(o, dt, g, floor)) { o.pos.y = floor; o.mode = LIES; } } else if (o.age < 0.6) settle(o, dt);
                    if (d.open > 4.5) o.size = Math.max(0, 1 - (d.open - 4.5) * 1.2); show(m, o, d.x, d.y, d.z);
                } else show(m, o, 0, 0, 0);
            }
            // ── The canopy: it streams, fills, and once it is down it falls over and creeps off down the wind ──
            const opens = smooth(HIGH, HIGH - 26, d.high), flat = smooth(0, 1.2, d.down), gone = smooth(2, 3.6, d.down) + (d.c ? 0 : d.open < 0 ? 1 : 0);
            if (airless || gone >= 1) silk.current.setMatrixAt(i, HIDE); else {
                downwind(Q); const breath = 1 + 0.04 * Math.sin(t * 8 + d.luck) * opens, wide = (0.14 + 0.86 * opens) * breath * 1.15; P.set(1, 0, 0).applyQuaternion(Q); const off = flat * (5 + d.down * 5), x = d.x + P.x * off, z = d.z + P.z * off;
                if (flat) Q.multiply(new THREE.Quaternion().setFromEuler(E.set(0, 0, -1.42 * flat))); else Q.copy(W);
                silk.current.setMatrixAt(i, M.compose(P.set(x, (d.down ? lift(x, z) : d.y) + (TOP + 5) * (1 - flat) + 0.7 - 2 * gone, z).add(S.set(0, 0, 0)), Q, S.set(wide * (1 - 0.8 * flat) * (1 - 0.5 * gone), (0.55 + 0.45 * opens) * (1 - 0.2 * flat), wide * (1 - 0.5 * gone))));
                silk.current.setColorAt(i, C.set(PRIZE[d.kind]).lerp(WHITE, 0.45));
            }
            // ── Smoke, a lamp, or the rocket it came down on ──
            const left = here && d.down ? Math.min(1, here.life / 1300) * smooth(0.3, 1.4, d.down) : d.c ? 0 : Math.max(0, smoke.getW(i * PUFFS) - dt * 0.8);
            C.set(PRIZE[d.kind]); if (left > 0.01 && !airless) M.makeTranslation(d.x + 8, d.y + d.wet * 0.6 + 0.6, d.z + 7); else M.copy(HIDE);
            for (let k = i * PUFFS; k < (i + 1) * PUFFS; k++) { smoke.setXYZW(k, C.r, C.g, C.b, airless ? 0 : left); plume.current.setMatrixAt(k, M); }
            const blink = here && (d.down ? Math.sin(t * (here.life < 300 ? 16 : 6)) > 0 : true);
            P.set(0, TOP - 0.2, 0).applyQuaternion(W); lamp.current.setMatrixAt(i, here ? M.makeTranslation(d.x + P.x, d.y + P.y, d.z + P.z) : HIDE); lamp.current.setColorAt(i, C.set(PRIZE[d.kind]).multiplyScalar(blink ? 2.6 : 0.3));
            const thrust = airless && here && (!d.down || void_) ? (void_ && d.down ? 0.6 : 0.8 + 0.7 * smooth(60, 0, d.high)) * (0.85 + 0.3 * Math.random()) : 0; // harder towards the ground
            jets.current.setMatrixAt(i, thrust ? M.compose(P.set(d.x, d.y + 0.3, d.z), W, S.set(1, thrust, 1)) : HIDE);
            if (!d.c && (d.open > 5.5 || d.open < -0.9)) { d.over = 0; d.open = 0; d.bits.forEach(o => { lost(o); show(mesh[o.p.shape as 'box'].current, o, 0, 0, 0); }); for (const r of [silk, lamp, jets]) r.current.setMatrixAt(i, HIDE); for (let k = i * PUFFS; k < (i + 1) * PUFFS; k++) plume.current.setMatrixAt(k, HIDE); }
        });
        for (const s of ['box', 'log', 'bag'] as const) mesh[s].current.count = made.n[s] / MAX * last;
        for (const r of [silk, plume, lamp, jets]) { r.current.count = r === plume ? last * PUFFS : last; if (last) { r.current.instanceMatrix.needsUpdate = true; if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true; } } if (last) smoke.needsUpdate = true;
    });
    const common = { frustumCulled: false, raycast: () => {}, dispose: null };
    return <group ref={group} name="supplies" userData={{ drops: made.drops }}>
        {(['box', 'log', 'bag'] as const).map(s => <instancedMesh key={s + mapType} name={s} ref={mesh[s]} args={[GEO[s], undefined as any, made.n[s]]} {...common} castShadow receiveShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial roughness={0.85} /></instancedMesh>)}
        <instancedMesh name="silk" ref={silk} args={[CANOPY, undefined as any, MAX]} {...common} castShadow customDepthMaterial={DEPTH.tinted}><meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} /></instancedMesh>
        <instancedMesh key={'p' + mapType} name="plume" ref={plume} args={[made.card, made.smoke, MAX * PUFFS]} {...common} renderOrder={3} />
        <instancedMesh name="lamp" ref={lamp} args={[LAMP, undefined as any, MAX]} {...common}><meshBasicMaterial toneMapped={false} /></instancedMesh>
        <instancedMesh name="jets" ref={jets} args={[JETS, undefined as any, MAX]} {...common}><meshBasicMaterial vertexColors toneMapped={false} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} forceSinglePass /></instancedMesh>
    </group>;
};
