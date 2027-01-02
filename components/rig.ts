// @lat: [[lat.md/unit-models#Unit models#One skinned mesh]]
import { SkeletonUtils, mergeBufferGeometries } from 'three-stdlib';
import * as THREE from 'three';

// One mesh and one skeleton for a skinned model, however its file splits it up.
//
// Every skinned mesh of a clone brings its own skeleton: its own copy of all the
// bone matrices, worked out and sent to the GPU as a texture every frame, and a
// draw call in the picture and another in the shadow. The soldier is four meshes
// over 62 bones, the tank seven over 45, so an army of thirty paid for 150 of
// them. A lean rig pays once.
//
// Two things make that possible:
//  - The skins of a file list the same bones and differ by one constant matrix,
//    which the exporter hid in their inverse bind matrices (that is why binding
//    them all to one skeleton as they are tears the model apart). Bake it into
//    the vertices and one skeleton fits them all.
//  - A finger is a pixel wide at best, and a hand has nineteen bones. `stiff`
//    bones are frozen in the pose they have at the start of a clip and handed to
//    the nearest bone that still moves; they leave the skeleton, the scene graph
//    and the clips.

export interface Rig { scene: THREE.Object3D; clips: THREE.AnimationClip[]; }
export interface Stiff { bones: RegExp; clip: string; }

// The files are KHR_mesh_quantization: positions and normals are normalized
// Int16, weights normalized Uint8. They have to be read through the accessors
// (getX applies the normalization). Copying the raw arrays gave positions in the
// tens of thousands and exploded the soldier off-screen.
const floats = (att: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number): Float32Array => {
    const out = new Float32Array(att.count * size);
    for (let i = 0, j = 0; i < att.count; i++) {
        out[j++] = att.getX(i);
        if (size > 1) out[j++] = att.getY(i);
        if (size > 2) out[j++] = att.getZ(i);
        if (size > 3) out[j++] = att.getW(i);
    }
    return out;
};

const same = (a: THREE.Matrix4, b: THREE.Matrix4): boolean => {
    const size = Math.max(...a.elements.map(Math.abs));
    return a.elements.every((e, i) => Math.abs(e - b.elements[i]) <= 1e-4 * size);
};

const build = (source: THREE.Object3D, animations: THREE.AnimationClip[], stiff?: Stiff): Rig | null => {
    const scene = SkeletonUtils.clone(source);
    const skins: THREE.SkinnedMesh[] = [];
    scene.traverse((o: any) => { if (o.isSkinnedMesh) skins.push(o); });
    const first = skins[0];
    // The loader makes a copy of the material for meshes with vertex colours. The others are white, then
    const dyed = skins.find(m => m.geometry.hasAttribute('color')), shade = dyed?.geometry.getAttribute('color').itemSize ?? 0;
    const coat = (dyed ?? first)?.material as THREE.MeshStandardMaterial;
    if (!first || skins.some(m => { const t = m.material as THREE.MeshStandardMaterial; return t !== coat && (t.name !== coat.name || t.map !== coat.map); })) return null;
    const bones = first.skeleton.bones, bind = first.skeleton.boneInverses;
    const indexOf = new Map(bones.map((b, i) => [b, i]));

    // Where a frozen bone sends its vertices: whom to, and the matrix that puts them in the pose
    const pose = stiff && animations.find(c => c.name === stiff.clip);
    for (const track of pose?.tracks ?? []) {
        const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
        const bone = stiff!.bones.test(nodeName) && scene.getObjectByName(nodeName);
        if (bone) (bone as any)[propertyName].fromArray(track.values);
    }
    scene.updateMatrixWorld(true);
    const heir = bones.map((b, i) => {
        let to: THREE.Object3D | null = b;
        while (pose && to && stiff!.bones.test(to.name)) to = to.parent;
        const at = to ? indexOf.get(to as THREE.Bone) : undefined;
        if (at === undefined || at === i) return { at: i, by: null };
        return { at, by: bind[at].clone().invert().multiply(to!.matrixWorld.clone().invert()).multiply(b.matrixWorld).multiply(bind[i]) };
    });

    const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), turn = new THREE.Matrix3();
    const parts: THREE.BufferGeometry[] = [], used = new Set<number>();
    for (const m of skins) {
        const map = m.skeleton.bones.map(b => indexOf.get(b));
        if (map.length !== bones.length || map.some(i => i === undefined)) return null;
        // What this skin does to its vertices beyond the first one. It has to be the same for every bone
        const bake = map.map((to, i) => bind[to!].clone().invert().multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix));
        if (!bake.every(b => same(b, bake[0]))) return null;

        const g = m.geometry, [pos, nrm, uv, si, sw] = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].map(k => g.getAttribute(k));
        if (!pos || !nrm || !uv || !si || !sw || !g.index) return null;
        const P = floats(pos, 3), N = floats(nrm, 3), W = floats(sw, 4), I = new Uint16Array(si.count * 4);
        turn.getNormalMatrix(bake[0]);
        for (let v = 0; v < pos.count; v++) {
            p.fromArray(P, v * 3).applyMatrix4(bake[0]);
            n.fromArray(N, v * 3).applyMatrix3(turn).normalize();
            const at = p.clone(), up = n.clone(), whose = [si.getX(v), si.getY(v), si.getZ(v), si.getW(v)];
            if (whose.some((b, c) => W[v * 4 + c] > 0 && heir[map[b]!]?.by)) {
                p.set(0, 0, 0); n.set(0, 0, 0);
                whose.forEach((b, c) => {
                    const w = W[v * 4 + c], by = w > 0 ? heir[map[b]!].by : null;
                    p.addScaledVector(by ? q.copy(at).applyMatrix4(by) : q.copy(at), w);
                    n.addScaledVector(by ? q.copy(up).transformDirection(by) : q.copy(up), w);
                });
                n.normalize();
            }
            whose.forEach((b, c) => {
                if (W[v * 4 + c] <= 0) return;
                I[v * 4 + c] = heir[map[b]!].at;
                used.add(I[v * 4 + c]);
            });
            p.toArray(P, v * 3); n.toArray(N, v * 3);
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(P, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
        out.setAttribute('uv', new THREE.BufferAttribute(floats(uv, 2), 2));
        out.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
        out.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
        if (dyed) {
            const own = g.getAttribute('color');
            out.setAttribute('color', new THREE.BufferAttribute(own ? floats(own, shade) : new Float32Array(pos.count * shade).fill(1), shade));
        }
        out.setIndex(Array.from({ length: g.index.count }, (_, i) => g.index!.getX(i)));
        parts.push(out);
    }
    const merged = mergeBufferGeometries(parts, false);
    if (!merged) return null;
    parts.forEach(g => g.dispose());

    // Only the bones that move something stay
    const keep = [...used].sort((a, b) => a - b), slot = new Map(keep.map((b, i) => [b, i]));
    const index = merged.getAttribute('skinIndex').array as Uint16Array;
    for (let i = 0; i < index.length; i++) index[i] = slot.get(index[i]) ?? 0;
    const kept = new Set<THREE.Object3D>(keep.map(i => bones[i]));
    const idle = (b: THREE.Object3D): boolean => !kept.has(b) && b.children.every(c => (c as THREE.Bone).isBone && idle(c));
    for (const b of bones) if (b.parent && idle(b)) b.removeFromParent();

    const one = new THREE.SkinnedMesh(merged, coat);
    one.name = `${first.name}_lean`;
    first.parent!.add(one);
    for (const m of skins) {
        const home = m.parent!;
        m.removeFromParent();
        if (home !== first.parent && home !== scene && !home.children.length) home.removeFromParent();
    }
    scene.updateMatrixWorld(true);
    one.bind(new THREE.Skeleton(keep.map(i => bones[i]), keep.map(i => bind[i].clone())), new THREE.Matrix4());
    // A clone copies this sphere. Without one, three works it out for each of them
    // by posing every vertex, at the first click or the first look at the frustum.
    // Half as much again: arms reach and men fall over.
    one.computeBoundingSphere();
    one.boundingSphere!.radius *= 1.5;

    const names = new Set<string>();
    scene.traverse(o => { names.add(o.name); });
    const clips = animations.map(c => {
        const tracks = c.tracks.filter(t => names.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName));
        return tracks.length === c.tracks.length ? c : new THREE.AnimationClip(c.name, c.duration, tracks);
    });
    return { scene, clips };
};

const RIGS = new WeakMap<THREE.Object3D, Rig>();
/** The model's lean version, made once. A model that cannot be merged comes back as it is. */
export const leanRig = (scene: THREE.Object3D, animations: THREE.AnimationClip[], stiff?: Stiff): Rig => {
    let rig = RIGS.get(scene);
    if (!rig) {
        rig = build(scene, animations, stiff) ?? { scene, clips: animations };
        if (rig.scene === scene) console.warn('leanRig: skins that do not fit one skeleton, drawn as they come');
        RIGS.set(scene, rig);
    }
    return rig;
};
