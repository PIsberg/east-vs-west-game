// @lat: [[lat.md/scenery#Scenery#Landmarks up close]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Team, type Particle } from '../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH, HORIZON_Y } from '../constants';
import { LANDMARK_HP, WAVE, waveAt, type Landmark } from '../landmarks';
import type { Rail } from '../goldTrain';
import { burnAt } from './FireFx';
import { stamp } from './Meadow';
import { AIR, Blasts, HOME, LIES, hurl, lost } from './loose';
import { fume, type Fume } from './Smoke';
import { NOISE } from './Water';
import { Works, luck, wear, type Bits, type Block } from './Works';

// ── The ammunition ship ─────────────────────────────────────────────────────
//
// On the slip with shells in her hold, and a crane that gets them out. What is shot out of her
// side leaves a hole with fire in it, the boxes on deck go off one by one, and with every prop
// that goes she lists further.
// Then the hold goes: she breaks in two, and round her a wave runs out as far and as fast as the
// rules have it.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v)), ease = (v: number) => { const p = clamp01(v); return p * p * (3 - 2 * p); };
const YAW = 0.32, LIST = 0.015, AFT = -40, FORE = 36, FRAMES = 10, CRANE = new THREE.Vector3(0, 14, 15);
/** Half as wide as the ship is, so far along */
const beam = (z: number) => z < -28 ? 8.4 + 3 * ease((z - AFT) / 12) : z < 6 ? 11.4 : 11.4 * (1 - ((z - 6) / (FORE - 6)) ** 2.1);
/** From the ship's own measures to where she lies */
const LAID = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02, YAW, LIST, 'YXZ')), AHEAD = new THREE.Vector3(0, 0, 1).applyQuaternion(LAID), UPRIGHT = new THREE.Vector3(0, 1, 0).applyQuaternion(LAID), PLUMB = new THREE.Vector3(0, 1, 0);
const ABEAM = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), FLAT_YAW = new THREE.Quaternion().setFromAxisAngle(PLUMB, YAW);

const plan = (): Block[] => {
    const out: Block[] = []; let n = 0; const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
    const raw = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => { out.push({ shape: 'box', rot: [0, 0, 0], ...b }); n++; };
    const put = (b: Partial<Block> & Pick<Block, 'size' | 'at' | 'color'>) => {
        q.setFromEuler(e.set(...(b.rot ?? [0, 0, 0]), 'YXZ')).premultiply(LAID); e.setFromQuaternion(q, 'YXZ'); v.set(...b.at).applyQuaternion(LAID);
        raw({ tag: b.at[2] > 7 ? 'bow' : b.at[2] < -9 ? 'stern' : 'mid', ...b, at: [v.x, v.y, v.z], rot: [e.x, e.y, e.z] });
    };
    // Plates along her frames: red below, grey above, a bulwark on top
    const step = (FORE - AFT) / FRAMES;
    for (let i = 0; i < FRAMES; i++) for (const s of [-1, 1]) for (const [y, h, k, color] of [[3.6, 6.6, 0.84, i % 3 ? '#8c3a2c' : '#7d3326'], [9.9, 6.4, 1, i % 3 ? '#4d5c65' : '#45535c'], [14.3, 2.6, 1.02, '#cfd3cf']] as const) {
        const z0 = AFT + i * step, a = Math.max(0.3, beam(z0)) * k, c = Math.max(0.3, beam(z0 + step)) * k;
        put({ size: [0.9, h, Math.hypot(step, c - a) + 0.25], at: [s * (a + c) / 2, y, z0 + step / 2], rot: [0, s * Math.atan2(c - a, step), y < 5 ? -s * 0.1 : 0], color, skin: h > 3 });
    }
    put({ size: [1.6, 15, 2], at: [0, 8, FORE - 0.5], rot: [-0.12, 0, 0], color: '#3a464d' }); put({ size: [16.4, 13, 1], at: [0, 7.4, AFT + 0.3], color: '#45535c' }); put({ size: [17, 2.4, 1], at: [0, 14.3, AFT + 0.3], color: '#cfd3cf' });
    for (const [z, l] of [[-34, 11], [-21, 14], [-4, 20], [12, 12], [22, 8]] as const) put({ size: [beam(z + (z > 7 ? l / 2 + 1 : 0)) * 1.6, 11.4, l], at: [0, 6.4, z], color: '#15120f', tag: z > 7 ? 'bow' : z < -9 ? 'stern' : 'hold' });
    for (let i = 0; i < 12; i++) { const z = AFT + 3.4 + i * 6.3; if (z > -12 && z < 6) for (const s of [-1, 1]) put({ size: [4.4, 0.9, 6.1], at: [s * 9, 13, z], color: '#96784f' }); else put({ size: [Math.max(3, beam(z) * 1.94), 0.9, 6.1], at: [0, 13, z], color: ['#9b7b55', '#8f7049', '#a3835c'][i % 3] }); }
    // What holds her up: blocks under the keel, rails, and a row of props on either side
    for (let i = 0; i < 9; i++) raw({ size: [13, 2.6, 3.4], at: [AHEAD.x * (AFT + 6 + i * 8), -1.2, AHEAD.z * (AFT + 6 + i * 8)], rot: [0, YAW, 0], color: i % 2 ? '#6d5336' : '#7c6041', tag: 'slip' });
    for (const s of [-1, 1]) { raw({ size: [1.6, 1.4, 82], at: [ABEAM.x * s * 8.6 - AHEAD.x * 2, -1.9, ABEAM.z * s * 8.6 - AHEAD.z * 2], rot: [0, YAW, 0], color: '#8a5a3c', tag: 'slip' });
        for (let i = 0; i < 7; i++) { const z = -34 + i * 9.6, w = beam(z); q.setFromAxisAngle(AHEAD, s * 0.62).multiply(FLAT_YAW); e.setFromQuaternion(q, 'YXZ'); v.copy(ABEAM).multiplyScalar(s * (w + 3.4)).addScaledVector(AHEAD, z); raw({ shape: 'log', size: [1.5, 11, 1.5], at: [v.x, 2.5, v.z], rot: [e.x, e.y, e.z], color: i % 2 ? '#a58253' : '#94744a', tag: s < 0 ? 'propW' : 'propE' }); } }
    // The open hatch: a coaming, and the shells under it, nose up
    for (const s of [-1, 1]) { put({ size: [0.9, 2.4, 19], at: [s * 6.8, 14.2, -3], color: '#a8503a' }); put({ size: [14.4, 2.4, 0.9], at: [0, 14.2, -3 + s * 9.4], color: '#a8503a' }); }
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 3.1, z = -10 + i * 3.5; put({ shape: 'log', size: [2.3, 5, 2.3], at: [x, 12.2, z], color: '#66713a', tag: 'shell' }); put({ shape: 'log', size: [2.4, 0.7, 2.4], at: [x, 13.9, z], color: '#c9992f', tag: 'shell' }); put({ shape: 'spire', size: [1.9, 2.6, 1.9], at: [x, 15.9, z], color: '#3a3f2c', tag: 'shell' }); }
    // Boxes of it along the rails, a yellow band on each
    for (const [x, y, z] of [[-9, 15, -7], [-9, 15, 0], [9, 15, -8], [9, 15, -1], [9, 18.6, -4.6], [-5, 15, 10], [4.5, 15, 11], [-3.6, 15, 21], [3.6, 15, 21], [0, 18.6, 21]] as const) { put({ size: [5, 3.5, 5.8], at: [x, y, z], rot: [0, luck(n) * 0.16 - 0.08, 0], color: n % 2 ? '#6b7a45' : '#5c6a3b', tag: 'box' }); put({ size: [5.1, 0.8, 5.9], at: [x, y + 0.2, z], rot: [0, luck(n - 1) * 0.16 - 0.08, 0], color: '#d9a520', tag: 'box' }); }
    // The crane, and what hangs on it
    put({ shape: 'log', size: [2.2, 27, 2.2], at: [0, 27, 15], color: '#dfe2df' }); put({ size: [9, 0.9, 0.9], at: [0, 36, 15], color: '#dfe2df' }); put({ size: [4.6, 3, 0.25], at: [2.6, 42, 15], color: '#c0392b' });
    put({ shape: 'log', size: [1.3, 26, 1.3], at: [0, 24.4, 6.6], rot: [-0.9, 0, 0], color: '#d8a43a', tag: 'boom' }); put({ size: [0.3, 0.3, 20], at: [0, 37, 6], rot: [0.28, 0, 0], color: '#2b2f31', tag: 'boom' });
    put({ size: [0.35, 9, 0.35], at: [0, 27.2, -3.4], color: '#2b2f31', tag: 'rope' }); put({ size: [5, 3.5, 5.8], at: [0, 21.4, -3.4], color: '#6b7a45', tag: 'load' }); put({ size: [5.1, 0.8, 5.9], at: [0, 21.6, -3.4], color: '#d9a520', tag: 'load' });
    // The bridge, aft
    put({ size: [16, 7.6, 14], at: [0, 17.2, -28], color: '#dfe2df' }); put({ size: [17.6, 0.8, 16], at: [0, 21.3, -28], color: '#b9beba' }); put({ size: [13, 2, 9.6], at: [0, 22.6, -28.6], color: '#dfe2df' }); put({ size: [13.3, 2.8, 9.9], at: [0, 25, -28.6], color: '#26404f' });
    for (let k = 0; k < 4; k++) put({ size: [0.7, 2.9, 0.4], at: [(k - 1.5) * 4, 25, -23.5], color: '#dfe2df' });
    put({ size: [18.4, 0.9, 11.6], at: [0, 26.9, -28.6], color: '#a8503a' }); for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) put({ shape: 'log', size: [2, 0.4, 2], at: [s * 8.1, 17.6, -32 + k * 4.2], rot: [0, 0, Math.PI / 2], color: '#26404f' }); put({ shape: 'bag', size: [3.4, 3, 9], at: [s * 9.9, 23.2, -28], color: '#d8632c' }); put({ size: [0.5, 1.2, 8], at: [s * 9.9, 24.6, -28], color: '#e9e6dd' }); }
    put({ size: [3, 5.6, 0.4], at: [-3, 16.3, -20.9], color: '#5b4632' }); put({ size: [3.4, 2.2, 0.4], at: [3.6, 17.6, -20.9], color: '#ffe3a0' });
    put({ shape: 'log', size: [6, 10, 6], at: [0, 31.6, -32], rot: [-0.08, 0, 0], color: '#c4482f' }); put({ shape: 'log', size: [6.4, 2.2, 6.4], at: [0, 36.6, -32.4], rot: [-0.08, 0, 0], color: '#22262a' }); put({ shape: 'log', size: [0.7, 12, 0.7], at: [4, 32, -26], color: '#8d9397' });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) put({ size: [0.4, 2.6, 0.4], at: [s * 7.6, 16.4, -40 + k * 2.2], color: '#8d9397' });
    put({ shape: 'log', size: [4, 7, 4], at: [0, 15.6, 28], rot: [0, 0, Math.PI / 2], color: '#4a5257' }); for (const s of [-1, 1]) put({ size: [1, 4.6, 3], at: [s * 4.6, 9.4, 31], rot: [0, -s * 0.55, 0], color: '#23282b' });
    // What they have carried ashore, down a plank
    raw({ size: [4, 0.6, 21], at: [20, 6, 3], rot: [0, Math.PI / 2, 0], color: '#9b7b55', tag: 'shore' });
    for (const [x, y, z] of [[30, 3.6, 4], [31, 3.6, 11], [30.4, 7.1, 7.4]] as const) { raw({ size: [5, 3.5, 5.8], at: [x, y, z], rot: [0, 0.2 + z, 0], color: '#6b7a45', tag: 'shore' }); raw({ size: [5.1, 0.8, 5.9], at: [x, y + 0.2, z], rot: [0, 0.2 + z, 0], color: '#d9a520', tag: 'shore' }); }
    return out;
};

// ── The wave ────────────────────────────────────────────────────────────────

const ROUND = 240, ROWS = [[0, 0.02], [-3, 0.55], [-7, 1], [-13, 0.62], [-25, 0.24], [-46, 0.1]] as const; // so far behind its front, so high
const surgeMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uFade: { value: 0 } },
    vertexShader: 'attribute vec3 aHow; varying vec3 vHow; void main() { vHow = aHow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
        uniform float uTime, uFade; varying vec3 vHow; // how far behind the front, how far round, how much of it is on the field
        ${NOISE}
        void main() {
            float n = 0.6 * wn(vec2(vHow.y * 0.11, vHow.x * 0.16 - uTime * 1.7)) + 0.4 * wn(vec2(vHow.y * 0.37, vHow.x * 0.5 - uTime * 3.1));
            float foam = max(smoothstep(5.0, 1.0, vHow.x), smoothstep(0.55, 0.85, n + 0.25 * smoothstep(40.0, 4.0, vHow.x)));
            vec3 c = mix(mix(vec3(0.03, 0.2, 0.24), vec3(0.12, 0.44, 0.46), smoothstep(14.0, 5.0, vHow.x) * (0.6 + 0.6 * n)), vec3(0.9, 0.96, 0.96), foam * 0.9);
            gl_FragColor = vec4(c, uFade * vHow.z * smoothstep(46.0, 16.0, vHow.x + 14.0 * (n - 0.5)) * (0.72 + 0.28 * foam));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }`,
});

const TURN = new THREE.Quaternion(), HALF = new THREE.Quaternion(), ROLL = new THREE.Quaternion(), V = new THREE.Vector3(), FLAT = new THREE.Euler(), AGROUND = new Set(['shore', 'slip', 'propW', 'propE']), WORN = 0.5, LEAKS = [1, 4, 8, 13, 18], BURNS = 2400;
/** What becomes of either half: where it goes, and how it turns round its own middle */
const HALVES = { bow: { mid: new THREE.Vector3(0, 3, 20).applyQuaternion(LAID), off: new THREE.Vector3(9, 1, 11), turn: new THREE.Euler(-0.3, 0.42, -0.34, 'YXZ') }, stern: { mid: new THREE.Vector3(0, 3, -24).applyQuaternion(LAID), off: new THREE.Vector3(-7, -1, -7), turn: new THREE.Euler(0.24, -0.3, 0.4, 'YXZ') } };

export const Ship = ({ x, y, rail, lmRef, tickRef, particles, ground }: {
    x: number; y: number; rail?: Rail; lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number>; particles: Particle[]; ground: (x: number, z: number) => number;
}) => {
    const blocks = useMemo(plan, []), up = useMemo(() => ground(x, y) + 2.4, [x, y]), sight = useRef(particles); sight.current = particles; // eslint-disable-line react-hooks/exhaustive-deps
    const group = useRef<THREE.Group>(null!), sea = useRef<THREE.Mesh>(null!);
    const fires = useMemo(() => { const at = () => { const o = new THREE.Object3D(); o.userData.heat = 0; return o; }; return { leaks: LEAKS.map(at), wreck: Array.from({ length: 9 }, (_, i) => { const o = at(); o.userData.wide = i % 3 ? 1 : 0; return o; }), tails: Array.from({ length: 8 }, at) }; }, []);
    const surge = useMemo(() => {
        const g = new THREE.BufferGeometry(), idx: number[] = [], w = ROWS.length, n = (ROUND + 1) * w; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aHow', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        for (let i = 0; i < ROUND; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } g.setIndex(idx); return { g, mat: surgeMaterial() };
    }, []);
    useEffect(() => () => { surge.g.dispose(); surge.mat.dispose(); }, [surge]);
    const mem = useRef({ blasts: new Blasts(), fresh: true, clock: 0, lost: [] as Bits, list: 0, swing: 0, smoke: null as Fume | null, r: 0, high: 0, shells: [] as Bits }).current;
    useEffect(() => {
        group.current.add(...fires.leaks, ...fires.wreck, ...fires.tails); mem.smoke = fume();
        const out = [...fires.leaks.map((o, i) => burnAt(o, 12 + 4 * luck(i))), ...fires.wreck.map((o, i) => burnAt(o, 10 + 7 * luck(i + 4))), ...fires.tails.map(o => burnAt(o, 7))];
        return () => { out.forEach(f => f()); mem.smoke?.end(); };
    }, [fires]); // eslint-disable-line react-hooks/exhaustive-deps

    // The wave stands over the ground it runs across, hills and all
    useFrame(({ clock }) => {
        const l = lmRef.current, t = l?.fell ? tickRef.current - l.fell : -1, on = !!l && t > WAVE.from && t < WAVE.from + WAVE.ticks + 30, k = clamp01((t - WAVE.from) / WAVE.ticks), P = surge.g.getAttribute('position') as THREE.BufferAttribute, H = surge.g.getAttribute('aHow') as THREE.BufferAttribute;
        surge.mat.uniforms.uTime.value = clock.elapsedTime; surge.mat.uniforms.uFade.value = on ? ease((t - WAVE.from) / 12) * (1 - ease((t - WAVE.from - WAVE.ticks) / 28)) : 0;
        surge.g.setDrawRange(0, on || mem.clock < 1 ? Infinity : 0); if (!on) { mem.r = 0; return; }
        const r = mem.r = waveAt(l!, Math.min(tickRef.current, l!.fell + WAVE.from + WAVE.ticks)), high = mem.high = 19 - 13 * k;
        for (let i = 0; i <= ROUND; i++) {
            const a = i / ROUND * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), rough = 0.84 + 0.2 * Math.sin(a * 11 + clock.elapsedTime * 2.1) * Math.sin(a * 7 - clock.elapsedTime * 1.3) + 0.07 * Math.sin(a * 23 - clock.elapsedTime * 3);
            for (let j = 0; j < ROWS.length; j++) {
                const [back, h] = ROWS[j], d = Math.max(4, r + back), px = x + c * d, pz = y + s * d, edge = Math.min(px + 30, CANVAS_WIDTH + 30 - px, pz - HORIZON_Y + 24, CANVAS_HEIGHT + 24 - pz) / 30;
                P.setXYZ(i * ROWS.length + j, px, ground(Math.max(1, Math.min(CANVAS_WIDTH - 1, px)), Math.max(HORIZON_Y, Math.min(CANVAS_HEIGHT - 1, pz))) + 0.4 + high * h * rough, pz); H.setXYZ(i * ROWS.length + j, -back, a * 60 / (Math.PI * 2) * Math.max(1, Math.round(r / 60)), clamp01(edge));
            }
            if (i % 6 === 0) { const px = x + c * r, pz = y + s * r; if (px > 8 && px < CANVAS_WIDTH - 8 && pz > HORIZON_Y && pz < CANVAS_HEIGHT - 4) stamp(px, pz, 9, 0.7, 0, c * 0.7, s * 0.7); } // the grass lies the way it went
        }
        P.needsUpdate = H.needsUpdate = true;
    });

    const think = (bits: Bits, dt: number) => {
        const l = lmRef.current; if (!l) return;
        const t = l.fell ? tickRef.current - l.fell : -1, hp = l.hp / LANDMARK_HP, b = mem.blasts, glide = Math.min(1, dt * 2); mem.clock += dt; b.hear(sight.current, dt, () => {});
        if (mem.fresh) mem.shells = bits.filter(o => o.p.tag === 'shell' && o.p.size[1] === 5).filter((_, i) => i % 3 === 0).slice(0, 8);
        const shell = bits.filter(o => o.p.skin), boxes = bits.filter(o => o.p.tag === 'box');
        if (t < 0) {
            const near = b.age < 3, at = near ? [b.x - x, 4 + 8 * Math.random(), b.y - y] as const : [0, 8, 0] as const, side = (o: Bits[number]) => { V.copy(o.pos).addScaledVector(AHEAD, -V.dot(AHEAD)); return V; };
            wear(shell, Math.floor(shell.length * WORN * (1 - hp)), at, o => { mem.lost.push(o); side(o); if (mem.fresh) lost(o); else hurl(o, V.x, V.z, 0.8); });
            wear(boxes, Math.floor(boxes.length * 0.7 * (1 - hp)), at, o => { side(o); if (mem.fresh) lost(o); else { hurl(o, V.x + luck(o.i) - 0.5, V.z, 1.1); o.dark = 0.8; } }); // they go off where they stand
            const side_ = l.hurt[Team.WEST] >= l.hurt[Team.EAST] ? 'propW' : 'propE', props = bits.filter(o => o.p.tag === side_); wear(props, Math.floor(props.length * 0.85 * (1 - hp) + 0.3), at, o => { if (mem.fresh) lost(o); else hurl(o, o.p.at[0], o.p.at[2], 0.7); }); // she goes over towards whoever shoots most
            // She lists, and the crane swings as long as somebody is there to swing it
            const to = (side_ === 'propW' ? 1 : -1) * 0.24 * ease((1 - hp) / 0.9); mem.list += mem.fresh ? to - mem.list : (to - mem.list) * Math.min(1, dt * 1.6); mem.swing += dt * clamp01((hp - 0.35) / 0.4);
            TURN.setFromAxisAngle(AHEAD, mem.list); const turn = 0.85 * Math.sin(mem.swing * 0.45), hang = Math.sin(mem.clock * 1.1) * 0.05;
            for (const o of bits) if (o.mode === HOME && !AGROUND.has(o.p.tag!)) {
                o.pos.set(...o.p.at); o.q.copy(o.home);
                if (o.p.tag === 'boom' || o.p.tag === 'rope' || o.p.tag === 'load') { HALF.setFromAxisAngle(UPRIGHT, turn); V.copy(CRANE).applyQuaternion(LAID); o.pos.sub(V).applyQuaternion(HALF).add(V); o.q.premultiply(HALF); if (o.p.tag === 'load') { o.pos.y += 3 * Math.sin(mem.swing * 0.9); o.q.premultiply(HALF.setFromAxisAngle(PLUMB, hang * 8)); } }
                o.pos.applyQuaternion(TURN); o.q.premultiply(TURN);
            }
        } else {
            // The hold goes, and what stood on it. Either end is thrown clear and comes down on its side
            for (const o of bits) if (o.mode === HOME) {
                const half = o.p.tag === 'bow' ? HALVES.bow : o.p.tag === 'stern' ? HALVES.stern : null;
                if (!half || luck(o.i * 7 + o.p.size[1]) < 0.16) {
                    if (o.p.tag === 'hold') { lost(o); continue; }
                    if (o.p.tag === 'slip') { o.dark = 0.8; continue; }
                    if (mem.fresh) { const a = luck(o.i) * 6.283, d = 18 + 60 * luck(o.i + 3); o.mode = LIES; o.age = 1; o.pos.set(Math.cos(a) * d, 0, Math.sin(a) * d); o.pos.y = ground(x + o.pos.x, y + o.pos.z) - up + 1; o.q.setFromEuler(FLAT.set(Math.PI / 2, luck(o.i) * 6, 0)); o.dark = 0.9; continue; }
                    const light = o.p.tag === 'shell' || o.p.tag === 'box'; hurl(o, o.p.at[0] + 9 * (luck(o.i) - 0.5), o.p.at[2] + 9 * (luck(o.i + 1) - 0.5), light ? 2.2 : 1.5); if (mem.shells.includes(o)) { o.vel.y = 60 + 50 * Math.random(); o.vel.x *= 2; o.vel.z *= 2; } o.dark = 0.5 + 0.4 * luck(o.i); continue;
                }
                const k = ease(t / 42), hop = 15 * Math.sin(Math.PI * clamp01(t / 42)) * (1 - 0.4 * k); HALF.identity().slerp(ROLL.setFromEuler(half.turn), k); TURN.setFromAxisAngle(AHEAD, mem.list * (1 - k));
                o.pos.set(...o.p.at).applyQuaternion(TURN).sub(half.mid).applyQuaternion(HALF).add(half.mid).addScaledVector(half.off, k); o.pos.y += hop; o.q.copy(o.home).premultiply(TURN).premultiply(HALF); o.dark = Math.min(0.88, mem.fresh ? 0.88 : o.dark + dt * 0.5 * (0.5 + luck(o.i * 3)));
            }
        }
        // ── What burns ──
        fires.leaks.forEach((f, i) => { const o = mem.lost[LEAKS[i]]; if (o) { f.position.set(...o.p.at).applyQuaternion(TURN.setFromAxisAngle(AHEAD, mem.list)); f.position.y += up; } f.userData.heat += ((o && t < 0 ? 1 : 0) - f.userData.heat) * glide; });
        fires.wreck.forEach((f, i) => { const h = i % 2 ? HALVES.bow : HALVES.stern, a = i * 2.1; f.position.set(h.mid.x + h.off.x + Math.cos(a) * 7, up + 6 + 5 * luck(i), h.mid.z + h.off.z + Math.sin(a) * 9); f.userData.heat += ((t > 25 && t < BURNS ? 1 : 0) * Math.min(1, (BURNS - t) / 500) - f.userData.heat) * glide; });
        fires.tails.forEach((f, i) => { const o = mem.shells[i]; f.userData.heat = o && t >= 0 && o.mode === AIR ? 1 : 0; if (o) { f.position.copy(o.pos); f.position.y += up; } });
        if (mem.smoke) { const h = HALVES.stern; Object.assign(mem.smoke, t < 0 ? { x, z: y, y: up + 16, r: 24, k: 1.5 * ease((0.95 - hp) / 0.6) } : { x: x + h.mid.x + h.off.x, z: y + h.mid.z + h.off.z, y: up + 12, r: 28, k: 1.5 * ease((BURNS + 300 - t) / 600) }); }
        mem.fresh = false;
    };
    return <>
        <Works plan={blocks} x={x} z={y} up={up} floor={(lx, lz) => ground(x + lx, y + lz) - up} think={think} rail={rail} name="ship" tell={{ fires, mem }} />
        <group ref={group} position={[x, 0, y]} />
        <mesh ref={sea} name="surge" geometry={surge.g} material={surge.mat} frustumCulled={false} renderOrder={2} raycast={() => {}} />
    </>;
};
