// @lat: [[lat.md/scenery#Scenery#The flags]]
import * as THREE from 'three';
import { Team } from '../types';
import { AIR } from './Forest';

// The cloth of every flag in the game: over the places one fights for, the houses, the two
// headquarters, and the two that are stolen. It hangs from its left edge, flies down the wind
// of the battle, the one that carries the fire too, and has the sign of its side on it.

const W = 15, H = 9.4; // at a scale of 1
const WAVE = `
attribute vec3 aRag; // how torn, whose sign, a number of its own
uniform float uFlag; uniform vec4 uBreeze; varying vec2 vCloth; varying vec3 vRag;
// How far it blows out, how high the wave is there, and where in it
vec3 inTheWind(float run) {
#ifdef STIFF
    return vec3(1.0, 0.5 * run, run * 17.0 + aRag.z);
#else
    float blow = clamp(uBreeze.z, 0.0, 2.0), full = clamp(0.2 + blow * 1.15, 0.0, 1.0);
    return vec3(full, run * (0.9 + 1.1 * full), uFlag * (4.6 + 3.2 * blow) - run * 7.6 + aRag.z);
#endif
}`;
const SIGN = `
varying vec2 vCloth; varying vec3 vRag;
float fh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }`;
/** White: the instance, or the material, brings the colour. `stiff`: where there is no air, on a rod. `force`: of a wind of its own, for whoever runs with it */
export const clothMaterial = (stiff = false, color?: string, force?: number) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide, forceSinglePass: true, ...(color ? { color } : {}) });
    if (stiff) m.defines = { ...m.defines, STIFF: '' };
    m.onBeforeCompile = s => {
        s.uniforms.uFlag = AIR.uTime; s.uniforms.uBreeze = force === undefined ? AIR.uBreeze : { value: new THREE.Vector4(1, 0, force, 0) };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WAVE)
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
                { vec3 w = inTheWind(uv.x); objectNormal = normalize(vec3(cos(w.z) * w.y * 0.5, 0.0, 1.0)); }`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                { vec3 w = inTheWind(uv.x); float big = position.x / max(uv.x, 1e-3) / ${W.toFixed(1)}; vCloth = uv; vRag = aRag;
                  transformed.x *= mix(0.55, 1.0, w.x); transformed.z += sin(w.z) * w.y * big;
                  transformed.y -= (uv.x * (1.0 - w.x) * 0.8 + uv.x * uv.x * 0.1 * w.x) * ${H.toFixed(1)} * big; }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + SIGN).replace('#include <color_fragment>', `#include <color_fragment>
            { vec2 q = vCloth, p = (q - vec2(0.47, 0.5)) * vec2(${(W / H).toFixed(3)}, 1.0); float torn = vRag.x, ink = 0.0, r = length(p);
              // The West has a star between two stripes, the East a sun beside one
              if (vRag.y < 0.5) {
                  float a = mod(atan(p.x, p.y) + 0.62832, 1.25664) - 0.62832; vec2 k = r * vec2(cos(a), abs(sin(a))), b = vec2(0.0927, 0.0674);
                  ink = max(step(0.0, (b.x - 0.3) * k.y - b.y * (k.x - 0.3)), step(0.405, abs(q.y - 0.5)) * step(abs(q.y - 0.5), 0.455));
              } else ink = max(max(step(r, 0.16), step(r, 0.33) * step(0.2, r) * step(abs(fract(atan(p.y, p.x) * 1.27324) - 0.5), 0.2)), step(0.05, q.x) * step(q.x, 0.11));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.85, 0.8), ink);
              if (torn > 0.01) {
                  float end = 1.0 - torn * (0.06 + 0.5 * fn(vec2(q.y * 8.0 + vRag.z, 1.7)));
                  vec2 g = q * vec2(7.0, 4.5) + vRag.z, c = floor(g); float hole = fh(c) < torn * 0.5 ? 0.16 + 0.24 * fh(c + 9.0) : 0.0, d = length(fract(g) - 0.5 + 0.14 * (fn(g * 5.0) - 0.5));
                  if (q.x > end || d < hole) discard;
                  diffuseColor.rgb *= 1.0 - 0.75 * max(smoothstep(end - 0.07, end, q.x), hole > 0.0 ? 1.0 - smoothstep(hole, hole + 0.16, d) : 0.0);
              } }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;');
    };
    return m;
};
const RAG = { [Team.WEST]: 0, [Team.EAST]: 1 };
/** A piece of cloth that hangs on its left edge. `n`: for so many instances; else for one of this team */
export const clothGeometry = (k: number, n: number, team = Team.WEST, torn = 0) => {
    const g = new THREE.PlaneGeometry(W * k, H * k, 14, 4).translate(W * k / 2, 0, 0);
    if (n) g.setAttribute('aRag', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    else { const a = new Float32Array(g.getAttribute('position').count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = torn; a[i + 1] = RAG[team]; a[i + 2] = 3; } g.setAttribute('aRag', new THREE.BufferAttribute(a, 3)); }
    return g;
};
const UP = new THREE.Vector3(0, 1, 0), ASKEW = 0.9;
let way = 0, side = 1;
/** Once a picture, by <Flags>: which way they all fly. Down the wind, but never so far towards the
 *  player or away from them that one sees a flag from its edge and cannot tell whose it is */
export const steer = (dt: number) => {
    const { x, y } = AIR.uBreeze.value, l = Math.hypot(x, y) || 1;
    if (Math.abs(x) > 0.2 * l) side = Math.sign(x);
    const out = Math.max(-ASKEW, Math.min(ASKEW, Math.atan2(y, Math.abs(x)))), to = (side > 0 ? out : Math.PI - out) - way;
    way += Math.atan2(Math.sin(to), Math.cos(to)) * (1 - Math.exp(-dt * 2));
};
/** Turns cloth downwind. On the Moon it stays as it was put up */
export const downwind = (q: THREE.Quaternion, stiff = false) => q.setFromAxisAngle(UP, stiff ? 0.25 : -way);
/** Sets the sign and the state of one of many */
export const ragged = (g: THREE.BufferGeometry, i: number, torn: number, team: Team) => {
    const a = g.getAttribute('aRag') as THREE.BufferAttribute, s = RAG[team];
    if (a.getY(i) === s && Math.abs(a.getX(i) - torn) < 0.005 && a.getZ(i)) return;
    a.setXYZ(i, torn, s, 1 + i * 2.4); a.needsUpdate = true;
};
