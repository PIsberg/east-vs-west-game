// @lat: [[lat.md/scenery#Scenery#Landmarks up close]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Particle } from '../types';
import type { Rail } from '../goldTrain';
import { CANVAS_HEIGHT } from '../constants';
import { CRUST, LANDMARK_HP, type Landmark } from '../landmarks';
import { burnAt } from './FireFx';
import { LavaFlow, TIDE } from './Lava';
import { Blasts, HOME, hurl, lost } from './loose';
import { Works, luck, wear, type Bits, type Block } from './Works';

// ── The lava sluice ─────────────────────────────────────────────────────────
//
// A gate that hangs open over the river on two chains. What is shot out of its towers lets it
// sag; with the last of them the chains go and it slams shut. The river below it runs off and
// cools to a crust, the lava above it backs up between the walls and heats the gate, and at the
// end of the time the rules give it bursts through. `TIDE` tells the river which part is cold.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v)), ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
const TALL = 54, COURSE = 6.6, GATE = 30, OPEN = 18, SAG = 10, SHUT = 18, BACK = 62; // the towers; the gate, how high it hangs, how far it sags, the tick it is shut; how long the basin is
const END = CRUST.from + CRUST.ticks, BURST = END - 45, WORN = 0.34, LINKS = 9;
const BASALT = ['#4a403d', '#40373a', '#544844', '#3b3331'], IRON = '#33302f', BRASS = '#a88245';

const plan = (half: number): Block[] => {
    const out: Block[] = []; let n = 0;
    const put = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); n++; };
    for (const s of [-1, 1]) {
        const px = s * (half + 9.5);
        put({ size: [13, TALL - 2, 17], at: [px, TALL / 2 - 1, 0], color: '#1b1413' }); put({ size: [25, 7, 29], at: [px + s * 2, 1.5, 0], color: '#332c2a' });
        for (let c = 0; c < 8; c++) for (const i of [-1, 1]) for (const k of [-1, 1]) {
            const long = c % 2 ? 0.8 : -0.8; put({ size: [8.6 + i * s * long, COURSE - 0.25, 10.8 - k * long], at: [px + i * 4.5 + long * 0.5, 7.6 + c * COURSE, k * 5.5], rot: [0, (luck(n) - 0.5) * 0.05, 0], color: BASALT[(n * 7 + c) % 4], tag: 'pier', skin: c > 0 });
        }
        put({ size: [21, 3.4, 25], at: [px, TALL + 7, 0], color: '#2b2523' }); // the cap
        // A slit with light in it, a ladder, a lamp
        put({ size: [3.4, 7, 0.8], at: [px, 30, 11.2], color: '#ff9a3c', tag: 'light' });
        for (let k = 0; k < 9; k++) put({ size: [5, 0.6, 0.6], at: [px + s * 5.6, 8 + k * 5, 11.6], color: BRASS, tag: 'light' });
        // The walls the lava backs up between, into the hillside
        for (let c = 0; c < 4; c++) for (let k = 0; k < 6; k++) put({ size: [7.6, 7.3, 10.2], at: [s * (half + 4.6 + luck(n) * 0.8), 2.4 + c * 7.4, -16 - (k + (c % 2) * 0.5) * 9.6], rot: [0, (luck(n + 9) - 0.5) * 0.06, 0], color: BASALT[(n * 5) % 4], tag: 'wall' });
        // The wheel over the tower that the chain runs across, and the weight on its other end
        for (let k = 0; k < 2; k++) put({ shape: 'log', size: [k ? 5 : 11, k ? 3.4 : 2, k ? 5 : 11], at: [px - s * 5, TALL + 14, 0], rot: [Math.PI / 2, 0, 0], color: k ? IRON : BRASS, tag: 'wheel' }); for (let k = 0; k < 3; k++) put({ size: [10, 1, 2.4], at: [px - s * 5, TALL + 14, 0], rot: [0, 0, k * Math.PI / 3], color: IRON, tag: 'wheel' });
        for (const k of [-1, 1]) put({ size: [2, 9, 1.6], at: [px - s * 5, TALL + 11, k * 3], color: '#3c3432' });
        put({ size: [8, 9, 8], at: [px + s * 14.5, 26, 0], color: '#5f5551', tag: 'weight' }); put({ size: [8.6, 1.6, 8.6], at: [px + s * 14.5, 28.5, 0], color: BRASS, tag: 'weight' }); put({ size: [0.7, 30, 0.7], at: [px + s * 14.5, 45, 0], color: IRON, tag: 'weight' });
    }
    // Across the top: girders, with a stripe of warning on them
    const w = half * 2 + 36; for (let k = 0; k < 5; k++) { const x = (k - 2) * w / 5, tag = k > 0 && k < 4 ? 'span' : 'beam'; put({ size: [w / 5 - 0.3, 6.4, 11], at: [x, TALL + 3.6, 0], color: k % 2 ? '#5b4b45' : '#63524b', tag }); for (let i = 0; i < 3; i++) put({ size: [w / 15 - 0.4, 2.2, 0.5], at: [x + (i - 1) * w / 15, TALL + 3.4, 5.8], color: (k * 3 + i) % 2 ? '#d7a62e' : '#1e1a19', tag }); put({ size: [w / 5 - 0.3, 1, 13], at: [x, TALL + 7.3, 0], color: '#7a5a38', tag }); }
    // The gate: iron on beams
    for (let k = 0; k < 7; k++) put({ size: [(half * 2 + 1) / 7 - 0.2, GATE, 3.4], at: [(k - 3) * (half * 2 + 1) / 7, GATE / 2, 0], color: k % 2 ? '#4f4440' : '#5a4c46', tag: 'gate' });
    for (const y of [3.4, 12, 21, 28]) put({ size: [half * 2 + 1.4, 2.6, 5], at: [0, y, 0], color: y === 12 ? BRASS : IRON, tag: 'gate' }); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) put({ shape: 'log', size: [1.7, 1.2, 1.7], at: [s * half * (0.25 + k * 0.2), 12, 2.9], rot: [Math.PI / 2, 0, 0], color: '#2b2422', tag: 'gate' });
    for (const s of [-1, 1]) for (let k = 0; k < LINKS; k++) put({ size: [k % 2 ? 2.2 : 0.8, 3.1, k % 2 ? 0.8 : 2.2], at: [s * half * 0.62, k, 0], color: IRON, tag: 'chain' });
    return out;
};

/** The gate gets hot: first the joints between its planks, then all of it */
const glowMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uHeat: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime, uHeat; varying vec2 vUv; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
            float joint = abs(fract(vUv.x * 7.0) - 0.5) * 2.0, rise = 1.15 * uHeat + 0.1 - vUv.y * 0.55 + 0.3 * (n(vUv * vec2(9.0, 6.0)) - 0.5);
            float a = smoothstep(0.0, 0.5, rise) * (0.25 * uHeat + smoothstep(0.78 - 0.3 * uHeat, 1.0, joint)) * (0.75 + 0.25 * n(vec2(vUv.x * 14.0, vUv.y * 5.0 - uTime * 1.6))) * smoothstep(0.0, 0.05, uHeat);
            gl_FragColor = vec4(mix(vec3(0.9, 0.09, 0.01), vec3(2.4, 1.1, 0.25), a * uHeat) * a, 1.0);
        }`,
});
/** The top of what has backed up: level as far as the walls go, and down to the river behind them */
const poolGeo = (w: number) => {
    const g = new THREE.BufferGeometry(), rows = [[-2, 1, 0], [-BACK + 14, 1, 0.5], [-BACK - 8, 0, 0.72]] as const;
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flatMap(([z, y]) => [-w / 2, y, z, w / 2, y, z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(rows.flatMap(([, , v]) => [0.05, -v, 0.95, -v]), 2));
    g.setAttribute('aFade', new THREE.Float32BufferAttribute([1, 1, 1, 1, 0, 0], 1)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]); return g;
};

const TURN = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
export const Sluice = ({ x, y, width, rail, lmRef, tickRef, particles, ground }: {
    x: number; y: number; width: number; rail?: Rail; lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number>; particles: Particle[]; ground: (x: number, z: number) => number;
}) => {
    const half = width / 2, blocks = useMemo(() => plan(half), [half]), sight = useRef(particles); sight.current = particles;
    const group = useRef<THREE.Group>(null!), pool = useRef<THREE.Group>(null!), glow = useRef<THREE.Mesh>(null!);
    const made = useMemo(() => ({ pool: poolGeo(width + 5), glow: new THREE.PlaneGeometry(width + 1, GATE), mat: glowMaterial(), fires: Array.from({ length: 7 }, (_, i) => { const o = new THREE.Object3D(); o.userData.heat = 0; o.userData.wide = i % 2 ? 1 : 0; return o; }) }), [width]);
    useEffect(() => () => { made.pool.dispose(); made.glow.dispose(); made.mat.dispose(); }, [made]);
    useEffect(() => { group.current.add(...made.fires); const out = made.fires.map((o, i) => burnAt(o, 9 + 5 * luck(i))); return () => out.forEach(f => f()); }, [made]);
    useEffect(() => () => { TIDE.cool = TIDE.crack = 0; }, []);
    const mem = useRef({ blasts: new Blasts(), fresh: true, clock: 0, hang: OPEN, turn: 0, level: 0, skew: 0, burst: false }).current;

    const think = (bits: Bits, dt: number) => {
        const l = lmRef.current; if (!l) return;
        const t = l.fell ? tickRef.current - l.fell : -1, hp = l.hp / LANDMARK_HP, b = mem.blasts; mem.clock += dt; b.hear(sight.current, dt, () => {});
        const near = b.age < 3, shell = bits.filter(o => o.p.skin), out = (o: Bits[number]) => { if (mem.fresh) lost(o); else hurl(o, o.p.at[0] - Math.sign(o.p.at[0]) * (half + 9.5), 6 + o.p.at[2], 0.8); };
        wear(shell, Math.floor(shell.length * (t < 0 ? WORN * (1 - hp) : WORN + 0.14)), near ? [b.x - x, 14 + 30 * Math.random(), b.y - y] : [0, 30, 8], out);
        // ── The gate: it hangs, it sags, it falls, it holds as long as it can ──
        if (t < 0) { const to = OPEN - SAG * ease(1 - hp), tip = (l.hurt.WEST >= l.hurt.EAST ? 1 : -1) * 0.07 * ease(1 - hp); mem.hang += mem.fresh ? to - mem.hang : (to - mem.hang) * Math.min(1, dt * 4); mem.skew += mem.fresh ? tip - mem.skew : (tip - mem.skew) * Math.min(1, dt * 4); }
        const hang = t < 0 ? mem.hang : t < SHUT ? mem.hang * (1 - (t / SHUT) ** 2) : 1.6 * Math.abs(Math.sin((t - SHUT) * 0.22)) * Math.exp(-(t - SHUT) / 9), skew = t < 0 ? mem.skew : mem.skew * (1 - clamp01(t / SHUT)), ran = (OPEN - hang) / 5.5;
        const strain = t < 0 ? 0 : clamp01((t - END + CRUST.crack) / (CRUST.crack - 45)), shake = strain * strain * 0.5;
        for (const o of bits) if (o.mode === HOME) {
            const [px, py, pz] = o.p.at;
            if (o.p.tag === 'gate') {
                if (t >= BURST) { if (mem.fresh) lost(o); else hurl(o, px * 0.4 + luck(o.i) - 0.5, 16, 1.7); continue; }
                TURN.setFromAxisAngle(Z, skew); o.pos.set(px, py - GATE, pz).applyQuaternion(TURN); o.pos.y += GATE + hang; o.q.copy(o.home).premultiply(TURN);
                o.pos.z += shake * (1 - (px / half) ** 2) * 3 + shake * Math.sin(mem.clock * 31 + px); // it bulges
            } else if (o.p.tag === 'chain') {
                if (t >= 0) { if (mem.fresh) lost(o); else hurl(o, px, 9, 0.9); continue; }
                const top = TALL + 12, foot = GATE + hang + Math.sin(skew) * px, k = (py + 0.5) / LINKS; o.pos.set(px, foot + (top - foot) * k, 0);
            } else if (o.p.tag === 'wheel') { if (t < 0) { TURN.setFromAxisAngle(Z, -Math.sign(px) * ran); o.q.copy(o.home).premultiply(TURN); } }
            else if (o.p.tag === 'weight') { if (t >= 0) { if (mem.fresh) lost(o); else hurl(o, px, 5, 0.3); continue; } o.pos.y = py + (OPEN - hang); }
            else if (o.p.tag === 'span' && t >= 2) { if (mem.fresh) lost(o); else hurl(o, px * 0.3 + luck(o.i) - 0.5, 9 + 6 * luck(o.i + 4), 0.8); }
        }
        // What lies in the river is gone with it
        for (const o of bits) if (o.mode === 3 && Math.abs(o.pos.x) < half && o.pos.z > -4) { o.dark = Math.min(1, o.dark + dt * 0.5); if (t < 0 || t > END - 40 || t < CRUST.from) { o.size -= dt * 0.5; if (o.size <= 0) lost(o); } }
        // ── What the river does ──
        const shut = t >= SHUT, over = t - BURST; TIDE.gate = y;
        TIDE.fore = y + (CANVAS_HEIGHT - y + 60) * clamp01((t - SHUT) / (CRUST.from - SHUT)); TIDE.back = y - 40 + (CANVAS_HEIGHT - y + 130) * clamp01(over / 50);
        TIDE.cool = !shut || over > 55 ? 0 : ease((t - SHUT) / (CRUST.from - SHUT)) * (1 - ease(over / 50)); TIDE.crack = t < 0 ? 0 : clamp01((t - END + CRUST.crack) / CRUST.crack) * (t < END + 20 ? 1 : 0);
        const level = !shut ? 0 : over < 0 ? (GATE - 5) * Math.pow(clamp01((t - SHUT) / (BURST - SHUT)), 0.6) : (GATE - 5) * (1 - ease(over / 60)); mem.level = level;
        pool.current.scale.y = Math.max(0.02, level); pool.current.visible = level > 0.3 || mem.clock < 1;
        const heat = !shut || over >= 0 ? 0 : clamp01((t - SHUT) / (BURST - SHUT)) * 0.75 + 0.25 * strain; made.mat.uniforms.uHeat.value = heat; made.mat.uniforms.uTime.value = mem.clock; glow.current.position.set(0, GATE / 2 + hang, 2.9 + shake * 3); glow.current.visible = heat > 0 || mem.clock < 1;
        // Where it strikes, where it is hot, and where it breaks
        made.fires.forEach((f, i) => { const px = (i - 3) / 3.4 * half; f.position.set(px, over >= 0 ? 6 : strain > 0 && i % 2 ? 6 + 18 * luck(i) : 1, over >= 0 ? 6 + over * 0.9 : 5); const want = t >= SHUT && t < SHUT + 26 ? 1 : over >= 0 && over < 60 ? 1.7 : strain > 0.3 && over < 0 ? 0.7 * strain : 0; f.userData.heat += (want - f.userData.heat) * Math.min(1, dt * 7); });
        mem.burst = over >= 0; mem.fresh = false;
    };
    return <>
        <Works plan={blocks} x={x} z={y} floor={(lx, lz) => Math.abs(lx) < half + 2 ? 0.2 : ground(x + lx, y + lz)} think={think} rail={rail} name="sluice" tell={{ mem, tide: TIDE, heat: made.mat.uniforms.uHeat }} />
        <group ref={group} position={[x, 0, y]}>
            <group ref={pool} name="backed-up"><LavaFlow geo={made.pool} width={width} /></group>
            <mesh ref={glow} geometry={made.glow} material={made.mat} raycast={() => {}} />
        </group>
    </>;
};
