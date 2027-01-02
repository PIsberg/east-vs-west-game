// @lat: [[lat.md/rendering#Rendering performance#Baked scenery]]
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { cutByPits } from './pits';

// ── Scenery in a handful of draw calls ──────────────────────────────────────
// A battlefield is some two hundred trees, rocks, crates, houses and shell holes
// of three to thirty meshes each, and every mesh is a draw call, twice where it
// throws a shadow. None of them move. <Baked> copies what it holds into shared
// buffers (one per kind of material, see kindOf) and stops drawing the originals.
//
// The originals stay in the scene, invisible: a click still hits them (three's
// raycaster does not ask about visibility), and the next render of the component
// bakes them again. So whatever is written inside <Baked> is ordinary JSX.
//
// Left alone, and drawn as before: skinned and instanced meshes, sprites,
// patched materials, materials with maps other than `map`, and whatever sits
// under a group with userData.moves.

const isLit = (m: THREE.Material): m is THREE.MeshStandardMaterial => (m as any).isMeshStandardMaterial && !(m as any).isMeshPhysicalMaterial;
const isFlat = (m: THREE.Material): m is THREE.MeshBasicMaterial => (m as any).isMeshBasicMaterial;

/** What two meshes must have in common to share a draw call. null: draw it by itself */
const kindOf = (o: THREE.Mesh): string | null => {
    const m = o.material as THREE.MeshStandardMaterial;
    if (Array.isArray(m) || !(isLit(m) || isFlat(m)) || !o.geometry.getAttribute('position')) return null;
    const cut = m.onBeforeCompile === cutByPits; // the one patch that is known here: gone where a crater is
    if (!cut && Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return null;
    if (m.bumpMap || m.normalMap || m.alphaMap || m.aoMap || m.lightMap || m.emissiveMap || m.roughnessMap || m.metalnessMap || m.envMap) return null;
    if (m.alphaTest > 0 || m.wireframe || m.polygonOffset || !m.depthTest || m.blending !== THREE.NormalBlending) return null;
    if (Math.max(m.color.r, m.color.g, m.color.b) > 1) return null; // glows past white: colours are stored up to 2
    return [isLit(m) ? 'lit' : 'flat', cut, o.castShadow, o.receiveShadow, m.side, m.shadowSide, m.transparent, m.depthWrite, m.toneMapped, m.fog, !!m.flatShading, m.map?.uuid ?? '', o.renderOrder].join('|');
};

/** Hands out stretches of a buffer and takes them back */
class Shelf {
    holes: [number, number][];
    constructor(public size: number) { this.holes = [[0, size]]; }
    take(n: number): number {
        const i = this.holes.findIndex(h => h[1] >= n);
        if (i < 0) return -1;
        const h = this.holes[i], at = h[0];
        if (h[1] === n) this.holes.splice(i, 1); else { h[0] += n; h[1] -= n; }
        return at;
    }
    give(at: number, n: number) {
        let i = this.holes.findIndex(h => h[0] > at);
        if (i < 0) i = this.holes.length;
        this.holes.splice(i, 0, [at, n]);
        for (const k of [i, i - 1]) {
            const a = this.holes[k], b = this.holes[k + 1];
            if (a && b && a[0] + a[1] === b[0]) { a[1] += b[1]; this.holes.splice(k + 1, 1); }
        }
    }
    grow(size: number) { const more = size - this.size, at = this.size; this.size = size; this.give(at, more); }
    /** Where the last thing on the shelf ends */
    get end() { const h = this.holes[this.holes.length - 1]; return h && h[0] + h[1] === this.size ? h[0] : this.size; }
}

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
const u16 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 65535);

interface Piece { slab: Slab; v: number; vn: number; i: number; in: number }

/** One draw call: everything of one kind, wherever on the field it stands */
class Slab {
    geo = new THREE.BufferGeometry();
    mesh: THREE.Mesh;
    verts = new Shelf(2048);
    tris = new Shelf(4096);

    constructor(like: THREE.Mesh) {
        const m = like.material as THREE.MeshStandardMaterial;
        // Colours are stored halved, so foliage painted brighter than white fits (color: 2)
        const shared = { color: new THREE.Color(2, 2, 2), vertexColors: true, side: m.side, shadowSide: m.shadowSide, transparent: m.transparent, depthWrite: m.depthWrite, toneMapped: m.toneMapped, fog: m.fog, map: m.map ?? null };
        const mat = isLit(m) ? surfaced(new THREE.MeshStandardMaterial({ ...shared, flatShading: m.flatShading })) : new THREE.MeshBasicMaterial(shared);
        if (m.onBeforeCompile === cutByPits) {
            const own = mat.onBeforeCompile, key = mat.customProgramCacheKey();
            mat.onBeforeCompile = (s, gl) => { own.call(mat, s, gl); cutByPits(s); }; mat.customProgramCacheKey = () => key + 'cut';
        }
        this.mesh = new THREE.Mesh(this.geo, mat);
        this.mesh.name = 'scenery';
        this.mesh.castShadow = like.castShadow;
        this.mesh.receiveShadow = like.receiveShadow;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        // Flat discs first among what is see-through: smoke and rings belong over them
        this.mesh.renderOrder = m.transparent && like.renderOrder === 0 ? -0.5 : like.renderOrder;
        this.mesh.raycast = () => {};
        this.fit(null);
    }

    private fit(old: THREE.BufferGeometry | null) {
        const attr = (name: string, make: (n: number) => THREE.BufferAttribute) => {
            const a = make(this.verts.size), was = old?.getAttribute(name) as THREE.BufferAttribute | undefined;
            if (was) (a.array as any).set(was.array);
            this.geo.setAttribute(name, a);
        };
        const lit = isLit(this.mesh.material as THREE.Material);
        attr('position', n => new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        attr('color', n => new THREE.BufferAttribute(new Uint16Array(n * 4), 4, true));
        if (lit) {
            attr('normal', n => new THREE.BufferAttribute(new Int16Array(n * 4), 4, true));
            attr('aGlow', n => new THREE.BufferAttribute(new Uint16Array(n * 4), 4, true));
            attr('aSurf', n => new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true));
        }
        if ((this.mesh.material as THREE.MeshStandardMaterial).map) attr('uv', n => new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        const index = new Uint32Array(this.tris.size);
        if (old?.index) index.set(old.index.array as Uint32Array);
        this.geo.setIndex(new THREE.BufferAttribute(index, 1));
    }

    private room(vn: number, tn: number) {
        let v = this.verts.take(vn), i = this.tris.take(tn);
        if (v >= 0 && i >= 0) return [v, i];
        const old = this.geo;
        if (v < 0) this.verts.grow(Math.max(this.verts.size * 2, this.verts.size + vn));
        if (i < 0) this.tris.grow(Math.max(this.tris.size * 2, this.tris.size + tn));
        this.geo = new THREE.BufferGeometry();
        this.fit(old);
        this.mesh.geometry = this.geo;
        old.dispose();
        if (v < 0) v = this.verts.take(vn);
        if (i < 0) i = this.tris.take(tn);
        return [v, i];
    }

    private touch(name: string, at: number, n: number) {
        const a = (name === 'index' ? this.geo.index : this.geo.getAttribute(name)) as THREE.BufferAttribute;
        a.addUpdateRange(at * a.itemSize, n * a.itemSize);
        a.needsUpdate = true;
    }

    add(o: THREE.Mesh, at: THREE.Matrix4): Piece {
        const src = o.geometry, m = o.material as THREE.MeshStandardMaterial, lit = isLit(m);
        const pos = src.getAttribute('position'), nor = src.getAttribute('normal'), tint = m.vertexColors ? src.getAttribute('color') : undefined, uv = src.getAttribute('uv');
        const vn = pos.count, tn = src.index ? src.index.count : vn;
        const [v, i] = this.room(vn, tn);
        const P = this.geo.getAttribute('position').array as Float32Array, C = this.geo.getAttribute('color').array as Uint16Array;
        const N = lit ? this.geo.getAttribute('normal').array as Int16Array : null;
        const G = lit ? this.geo.getAttribute('aGlow').array as Uint16Array : null, S = lit ? this.geo.getAttribute('aSurf').array as Uint8Array : null;
        const U = this.geo.getAttribute('uv')?.array as Float32Array | undefined;
        _nm.getNormalMatrix(at);
        if (lit) _c.copy(m.emissive).multiplyScalar(m.emissiveIntensity / 2);
        for (let k = 0; k < vn; k++) {
            const q = v + k;
            _p.fromBufferAttribute(pos, k).applyMatrix4(at).toArray(P, q * 3);
            C[q * 4] = u16(m.color.r * (tint ? tint.getX(k) : 1) / 2);
            C[q * 4 + 1] = u16(m.color.g * (tint ? tint.getY(k) : 1) / 2);
            C[q * 4 + 2] = u16(m.color.b * (tint ? tint.getZ(k) : 1) / 2);
            C[q * 4 + 3] = u16(m.transparent ? m.opacity : 1);
            if (N && G && S) {
                if (nor) _n.fromBufferAttribute(nor, k).applyMatrix3(_nm).normalize(); else _n.set(0, 1, 0);
                N[q * 4] = Math.round(_n.x * 32767); N[q * 4 + 1] = Math.round(_n.y * 32767); N[q * 4 + 2] = Math.round(_n.z * 32767);
                G[q * 4] = u16(_c.r); G[q * 4 + 1] = u16(_c.g); G[q * 4 + 2] = u16(_c.b);
                S[q * 4] = Math.round(m.roughness * 255); S[q * 4 + 1] = Math.round(m.metalness * 255);
            }
            if (U && uv) { U[q * 2] = uv.getX(k); U[q * 2 + 1] = uv.getY(k); }
        }
        const I = this.geo.index!.array as Uint32Array, mirrored = at.determinant() < 0;
        for (let k = 0; k < tn; k++) {
            const from = mirrored ? k - (k % 3) + (2 - (k % 3)) : k;
            I[i + k] = v + (src.index ? src.index.getX(from) : from);
        }
        for (const name of Object.keys(this.geo.attributes)) this.touch(name, v, vn);
        this.touch('index', i, tn);
        this.geo.setDrawRange(0, this.tris.end);
        this.mesh.visible = true;
        return { slab: this, v, vn, i, in: tn };
    }

    remove(p: Piece) {
        // Triangles of three times the same corner cost next to nothing until the gap is filled
        (this.geo.index!.array as Uint32Array).fill(0, p.i, p.i + p.in);
        this.touch('index', p.i, p.in);
        this.verts.give(p.v, p.vn);
        this.tris.give(p.i, p.in);
        this.geo.setDrawRange(0, this.tris.end);
        this.mesh.visible = this.tris.end > 0;
    }
}

/** Roughness, metalness and glow per vertex instead of per material */
const surfaced = (m: THREE.MeshStandardMaterial) => {
    m.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aGlow;\nattribute vec4 aSurf;\nvarying vec3 vGlow;\nvarying vec2 vSurf;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow.rgb * 2.0;\nvSurf = aSurf.xy;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;\nvarying vec2 vSurf;')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vGlow;');
    };
    m.customProgramCacheKey = () => 'scenery';
    return m;
};

export interface Baking { pieces: Piece[]; hidden: THREE.Object3D[] }

export class Scenery {
    root = new THREE.Group();
    slabs = new Map<string, Slab>();

    bake(group: THREE.Object3D): Baking {
        const out: Baking = { pieces: [], hidden: [] };
        // Where the group stands on the field: the root's parent is the frame both share
        const frame = new THREE.Matrix4();
        for (let o: THREE.Object3D | null = group.parent; o && o !== this.root.parent; o = o.parent) { o.updateMatrix(); frame.premultiply(o.matrix); }
        let moves = false;
        // True when nothing under o is left to draw
        const walk = (o: THREE.Object3D, above: THREE.Matrix4): boolean => {
            if (!o.visible) return true;
            if (o.userData.moves) { moves = true; return false; }
            if (o.matrixAutoUpdate) o.updateMatrix();
            const at = new THREE.Matrix4().multiplyMatrices(above, o.matrix);
            let done = true;
            for (const c of o.children) if (!walk(c, at)) done = false;
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh) {
                // Hiding an object hides what hangs on it as well
                const kind = !done || (mesh as any).isSkinnedMesh || (mesh as any).isInstancedMesh ? null : kindOf(mesh);
                if (!kind) return false;
                let slab = this.slabs.get(kind);
                if (!slab) { this.slabs.set(kind, slab = new Slab(mesh)); this.root.add(slab.mesh); }
                out.pieces.push(slab.add(mesh, at));
                o.visible = false;
                out.hidden.push(o);
                return true;
            }
            if ((o as any).isSprite || (o as any).isPoints || (o as any).isLine) return false;
            if (done && o.children.length) { o.visible = false; out.hidden.push(o); }
            return done;
        };
        walk(group, frame);
        group.updateWorldMatrix(true, true);
        if (!moves) settle(group);
        return out;
    }

    undo(group: THREE.Object3D | null, b: Baking) {
        for (const p of b.pieces) p.slab.remove(p);
        for (const o of b.hidden) o.visible = true;
        if (group) delete (group as any).updateMatrixWorld;
    }

    dispose() { for (const s of this.slabs.values()) { s.geo.dispose(); (s.mesh.material as THREE.Material).dispose(); } }
}

/** Nothing under here moves by itself: work its matrices out again only when something above it did */
export const settle = (o: THREE.Object3D) => {
    o.updateMatrixWorld = function (force?: boolean) { if (force) THREE.Object3D.prototype.updateMatrixWorld.call(this, true); };
};

const Ctx = createContext<Scenery | null>(null);

export const SceneryLayer = ({ children }: { children: React.ReactNode }) => {
    const scenery = useMemo(() => new Scenery(), []);
    useEffect(() => () => scenery.dispose(), [scenery]);
    return <Ctx.Provider value={scenery}><primitive object={scenery.root} />{children}</Ctx.Provider>;
};

/** Bakes its children whenever it renders, so put it under something memoized */
export const Baked = ({ children }: { children: React.ReactNode }) => {
    const scenery = useContext(Ctx), ref = useRef<THREE.Group>(null!);
    useLayoutEffect(() => {
        if (!scenery) return;
        const group = ref.current, baking = scenery.bake(group);
        return () => scenery.undo(group, baking);
    });
    return <group ref={ref}>{children}</group>;
};
