// @lat: [[lat.md/scenery#Scenery#Landmarks up close]]
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { railX, type Rail } from '../goldTrain';
import { DEPTH } from './kit';
import { AIR, GEO, GONE, LIES, bitOf, fly, isThere, settle, show, thick, type Bit, type Piece, type Shape } from './loose';
import { NOISE } from './Water';

// ── What a landmark is made of ──────────────────────────────────────────────
// Loose pieces (loose.ts), all of them in a few instanced meshes. `think` says what becomes of
// them, once a picture; what is in the air falls and lies down by itself.

export interface Block extends Piece { tag?: string }
export type Bits = Bit<Block>[];
const SHAPES = ['box', 'log', 'bag', 'stone', 'spire'] as const satisfies readonly Shape[];

/** Knocks pieces out of it until `want` of them are gone, one at a time and the nearest to `hit` first */
export const wear = (shell: Bits, want: number, hit: readonly [x: number, y: number, z: number], out: (o: Bits[number]) => void) => {
    let gone = shell.reduce((n, o) => n + (isThere(o) ? 0 : 1), 0);
    for (; gone < want; gone++) {
        const far = (o: Bits[number]) => Math.hypot(o.p.at[0] - hit[0], (o.p.at[1] - hit[1]) * 0.6, o.p.at[2] - hit[2]) + 14 * luck(o.i * 7 + gone);
        out(shell.filter(isThere).reduce((a, c) => far(c) < far(a) ? c : a));
    }
};
const TILT = new THREE.Quaternion(), CLEAR = 13; // and how far things are pulled off the tracks
/** The same number for the same piece, 0 to 1 */
export const luck = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const LEAN = new THREE.Quaternion(), AXIS = new THREE.Vector3(), ARM = new THREE.Vector3();
/** Turns a piece in its place about a foot, over towards (dx, dz) */
export const over = (o: Bits[number], x: number, y: number, z: number, dx: number, dz: number, a: number) => {
    const l = Math.hypot(dx, dz) || 1; LEAN.setFromAxisAngle(AXIS.set(dz / l, 0, -dx / l), a); o.pos.copy(ARM.set(o.p.at[0] - x, o.p.at[1] - y, o.p.at[2] - z).applyQuaternion(LEAN)); o.pos.x += x; o.pos.y += y; o.pos.z += z; o.q.copy(o.home).premultiply(LEAN);
};
/** The scene was built anew: it has been lying there for a while, flung away from (cx, cz) */
export const strew = (o: Bits[number], cx: number, cz: number, far: number, floor: (x: number, z: number) => number) => {
    o.mode = LIES; o.age = 1; o.pos.x = cx + (o.p.at[0] - cx) * (1 + far * (0.4 + luck(o.i))) + 6 * (luck(o.i + 7) - 0.5); o.pos.z = cz + (o.p.at[2] - cz) * (1 + far * (0.4 + luck(o.i + 1)));
    o.pos.y = floor(o.pos.x, o.pos.z) + 0.6; o.q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, luck(o.i) * 6));
};

/** Built things out in the weather: blotches, streaks down the walls, damp and moss at the foot */
const weathered = (damp: number) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
    m.onBeforeCompile = s => {
        s.uniforms.uDamp = { value: damp };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWall;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wallAt = vec4(position, 1.0);\n#ifdef USE_INSTANCING\nwallAt = instanceMatrix * wallAt;\n#endif\nvWall = (modelMatrix * wallAt).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWall; uniform float uDamp;\n${NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                float blotch = 0.6 * wn(vec2(vWall.x + vWall.z, vWall.y - vWall.z * 0.4) * 0.3) + 0.4 * wn(vec2(vWall.x - vWall.z, vWall.y + vWall.z * 0.3) * 1.15), run = wn(vec2((vWall.x + vWall.z) * 0.85, vWall.y * 0.045));
                diffuseColor.rgb *= (0.8 + 0.34 * blotch) * (1.0 - 0.24 * smoothstep(0.58, 0.92, run));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.1, 0.045), uDamp * (0.35 + 0.65 * blotch) * smoothstep(13.0 * (0.4 + blotch), 0.0, vWall.y));`);
    };
    m.customProgramCacheKey = () => 'weathered';
    return m;
};

export const Works = ({ plan, x, z, floor, think, damp = 0, name = 'works', up = 0, g = 78, rail, tell }: {
    plan: Block[]; x: number; z: number; up?: number; /* how high it stands, `floor` counts from there */ floor: (x: number, z: number) => number; think: (bits: Bits, dt: number) => void; damp?: number; g?: number; /* how fast things fall */ name?: string; rail?: Rail; /* nothing stays lying on it */ tell?: Record<string, unknown>;
}) => {
    const made = useMemo(() => {
        const n = Object.fromEntries(SHAPES.map(s => [s, 0])) as Record<Shape, number>;
        return { bits: plan.map(p => bitOf(p, n[p.shape]++)) as Bits, n };
    }, [plan]);
    const mesh = useRef<Partial<Record<Shape, THREE.InstancedMesh | null>>>({});
    const mat = useMemo(() => weathered(damp), [damp]);
    const first = useRef(true), line = (lz: number) => rail ? railX(rail, z + lz) - x : 1e5;
    useLayoutEffect(() => { first.current = true; for (const o of made.bits) { o.shown = -1; show(mesh.current[o.p.shape] ?? null, o, 0, 0, 0); } return () => mat.dispose(); }, [made, mat]);
    useFrame((_, delta) => {
        const dt = Math.min(0.05, delta), there = new Set<Shape>(); think(made.bits, dt);
        for (const o of made.bits) {
            if (o.mode === AIR) { if (fly(o, dt, g, floor(o.pos.x, o.pos.z) + thick(o))) {
                // On top of others, never quite flat
                const n = luck(o.i * 5 + 1), tip = Math.min(0.9, 9 / Math.max(...o.p.size)); o.flat.multiply(TILT.setFromEuler(new THREE.Euler((n - 0.5) * tip, n * 5, (luck(o.i + 8) - 0.5) * tip)));
                o.mode = LIES; o.pos.y = floor(o.pos.x, o.pos.z) + thick(o) * (0.7 + n) - 0.3;
            } }
            else if (o.mode === LIES) {
                if (o.age < 1) settle(o, dt);
                // The line is cleared first
                const off = o.pos.x - line(o.pos.z); if (Math.abs(off) < CLEAR + 7 * luck(o.i + 2)) o.pos.x += Math.sign(off || 1) * 34 * dt;
            }
            show(mesh.current[o.p.shape] ?? null, o, 0, 0, 0); if (o.mode !== GONE) there.add(o.p.shape);
        }
        // The wreck of a train that has not derailed, the heap of a house that stands: nothing of it is there, nothing of it is drawn
        for (const s of SHAPES) { const m = mesh.current[s]; if (m) m.visible = there.has(s); }
    });
    return <group position={[x, up, z]} name={name} userData={{ bits: made.bits, line, ...tell }}>
        {SHAPES.map(s => made.n[s] > 0 && <instancedMesh key={s} name={s} ref={m => { mesh.current[s] = m; }} args={[GEO[s], mat, made.n[s]]} frustumCulled={false} raycast={() => {}} castShadow receiveShadow customDepthMaterial={DEPTH.tinted} />)}
    </group>;
};
