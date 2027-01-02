// @lat: [[lat.md/rendering#Rendering performance#Baked scenery]]
import { mergeBufferGeometries } from 'three-stdlib';
import * as THREE from 'three';

// Models built out of vertex-coloured primitives, merged into one geometry: the
// railway and the headquarters. One Kit is one draw call.

export type V3 = [number, number, number];

// three has one material for every shadow, and looks its program up again each time
// the next thing that throws one is skinned, instanced or tinted and the last was
// not: twice per soldier. Those bring their own (`customDepthMaterial`).
// R3F disposes whatever hangs on an object that leaves, shared or not: not these.
const depth = () => { const m = new THREE.MeshDepthMaterial(); m.dispose = () => {}; return m; };
export const DEPTH = { skinned: depth(), instanced: depth(), tinted: depth() };
export class Kit {
    parts: THREE.BufferGeometry[] = [];
    add(g: THREE.BufferGeometry, color: string, at: V3, rot: V3 = [0, 0, 0]) {
        const out = g.index ? g.toNonIndexed() : g;
        out.deleteAttribute('uv');
        out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
        const n = out.getAttribute('position').count, c = new THREE.Color(color), col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        out.setAttribute('color', new THREE.BufferAttribute(col, 3));
        this.parts.push(out);
        return this;
    }
    box(w: number, h: number, d: number, color: string, at: V3, rot?: V3) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, rot); }
    // Lying along the track
    barrel(r0: number, r1: number, len: number, color: string, at: V3) { return this.add(new THREE.CylinderGeometry(r0, r1, len, 18), color, at, [Math.PI / 2, 0, 0]); }
    post(top: number, bottom: number, h: number, color: string, at: V3, seg = 12) { return this.add(new THREE.CylinderGeometry(top, bottom, h, seg), color, at); }
    ball(r: number, color: string, at: V3) { return this.add(new THREE.SphereGeometry(r, 12, 8), color, at); }
    done() { const g = mergeBufferGeometries(this.parts)!; this.parts.forEach(p => p.dispose()); return g; }
}
