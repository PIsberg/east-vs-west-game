import * as THREE from 'three';

// Shared tree and boulder shapes: one geometry each, however many are planted.
export const GEO_TRUNK = new THREE.CylinderGeometry(2.6, 4.6, 30, 9);
export const GEO_PINE_1 = new THREE.ConeGeometry(22, 28, 10);
export const GEO_PINE_2 = new THREE.ConeGeometry(16, 24, 10);
export const GEO_PINE_3 = new THREE.ConeGeometry(10, 20, 10);
// Foliage carries a baked vertical gradient (dark skirts, sunlit crowns) in
// vertex colours, so one flat green still reads as a volume with depth.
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
export const LEAF_PINE_1 = shadeFoliage(GEO_PINE_1.clone());
export const LEAF_PINE_2 = shadeFoliage(GEO_PINE_2.clone());
export const LEAF_PINE_3 = shadeFoliage(GEO_PINE_3.clone());
export const LEAF_CANOPY = shadeFoliage(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.13));
// A poplar is a tall flame of leaves. It was an untapered cylinder, which from
// the battle camera read as a green drainpipe standing in the field.
export const LEAF_POPLAR = shadeFoliage(new THREE.LatheGeometry([
    [0.5, -30], [6.5, -27], [10.5, -16], [11.5, -4], [9.5, 9], [6, 21], [2.5, 29], [0, 33],
].map(([x, y]) => new THREE.Vector2(x, y)), 9));
export const GEO_BOULDER = shadeFoliage(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.2));
