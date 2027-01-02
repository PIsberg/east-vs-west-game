// @lat: [[lat.md/scenery#Scenery#Ground textures and small stones]]
import * as THREE from 'three';

// Shared boulder shape: one geometry, however many lie about. What grows is in trees.ts.
// A baked vertical gradient (dark skirts, sunlit tops) in vertex colours, so one flat
// tone still reads as a volume with depth.
const P = new THREE.Vector3();
export const shadeFoliage = (src: THREE.BufferGeometry, faceted = true): THREE.BufferGeometry => {
    const g = faceted && src.index ? src.toNonIndexed() : src;
    if (faceted) g.computeVertexNormals();
    g.computeBoundingBox();
    const pos = g.getAttribute('position'), bb = g.boundingBox!;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - bb.min.y) / Math.max(0.001, bb.max.y - bb.min.y);
        const v = 0.55 + 0.75 * t;
        col[i * 3] = v * (1 + 0.18 * t); col[i * 3 + 1] = v; col[i * 3 + 2] = v * (1 - 0.12 * t);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
};
// Displace along the radius by a hash of the vertex position, so shared corners
// move together and the shell stays closed.
export const lumpy = (src: THREE.BufferGeometry, amount: number): THREE.BufferGeometry => {
    const pos = src.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const h = Math.sin(Math.round(x * 50) * 12.9898 + Math.round(y * 50) * 78.233 + Math.round(z * 50) * 37.719) * 43758.5453;
        const k = 1 + (h - Math.floor(h) - 0.5) * 2 * amount;
        pos.setXYZ(i, x * k, y * k, z * k);
    }
    return src;
};
/** A ball, or a block, with a few slices taken off it, which is what a boulder is */
export const cut = (g: THREE.BufferGeometry, rnd: () => number, size: [number, number, number], cuts: number, rough: number) => {
    const planes = Array.from({ length: cuts }, () => { const a = rnd() * 6.283, y = rnd() * 1.5 - 0.45, r = Math.sqrt(Math.max(0, 1 - y * y)); return { n: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize(), d: 0.58 + rnd() * 0.3 }; });
    const p = g.getAttribute('position'), w = [rnd() * 6, rnd() * 6, rnd() * 6];
    for (let i = 0; i < p.count; i++) {
        P.fromBufferAttribute(p, i);
        P.multiplyScalar(1 + rough * (Math.sin(P.x * 3.1 + w[0]) + Math.sin(P.y * 3.7 + w[1]) + Math.sin(P.z * 3.3 + w[2])) / 3);
        for (const { n, d } of planes) { const over = P.dot(n) - d; if (over > 0) P.addScaledVector(n, -over); }
        p.setXYZ(i, P.x * size[0], P.y * size[1], P.z * size[2]);
    }
    return g;
};
// One geometry for all the small ones, which are strewn by the hundred: two sizes of face, no more
let dice = 9; const roll = () => { dice = (dice * 16807) % 2147483647; return dice / 2147483647; };
export const GEO_BOULDER = shadeFoliage(cut(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.08), roll, [1, 1, 1], 9, 0.1));
export const GEO_PEBBLE = shadeFoliage(lumpy(new THREE.IcosahedronGeometry(1, 0), 0.14)); // a quarter of the work, for machines that need it
