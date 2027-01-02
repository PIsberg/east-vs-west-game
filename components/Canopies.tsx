// @lat: [[lat.md/unit-models#Unit models#Paratroopers in the air]]
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { Team, Unit, UnitType } from '../types';
import { flyAltitude } from '../constants';
import { DEPTH, Kit } from './kit';

// What a stick of paratroopers hangs under, and the plane they jump from.
//
// All canopies are one instanced mesh that is mounted from the start: a drop costs one
// draw call, and the first one no shader. They stream out of the pack, fill, swing, and
// when he is down they fall over beside him and are gone.

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Sim ms from the plane's door to the ground. The rules know it as 3000, too: until then he neither moves nor shoots */
export const DROP_MS = 3000;
const OPENS = 160, FULL = 900, LIES = 2600;
const HIGH = flyAltitude(UnitType.AIRBORNE) - 8;
/** The line his plane flies along, as in spawnUnit */
const LINE = 45;
/** How high he hangs. Each comes down at a pace of his own, and all of them arrive on time */
export const dropAltitude = (since: number, luck: number) => since >= DROP_MS ? 0 : HIGH * (1 - Math.max(0, since) / DROP_MS) ** (1 + 0.32 * luck);
/** He leaves by the plane's door and glides to where the rules have had him all along: how far from there he still is */
export const drift = (since: number, y: number) => since >= DROP_MS ? 0 : (LINE - y) * (1 - smooth(0, DROP_MS * 0.8, since));
/** How far he swings under it, in radians */
export const swing = (since: number, luck: number) => since >= DROP_MS ? 0 : 0.17 * Math.sin(since * 0.0031 + luck * 6.3) * Math.min(1, since / FULL) * (1 - 0.6 * since / DROP_MS);

const GORES = 16, WIDE = 15, RISE = 9.5, LINES = 25;
const canopyGeo = () => {
    const pos: number[] = [], col: number[] = [], rings = 6;
    // Every gore bulges between its two seams, and the hem is pulled up between the lines
    const at = (round: number, ring: number) => {
        const k = 0.09 + 0.91 * ring / rings, a = round / 4 / GORES * Math.PI * 2, puff = Math.sin(Math.PI * ((round % 4) / 4));
        const r = WIDE * Math.sin(k * 1.62) * (1 + 0.05 * puff * k);
        return [Math.cos(a) * r, LINES + RISE * Math.cos(k * 1.62) * 1.05 + 1.5 * puff * k ** 5, Math.sin(a) * r];
    };
    for (let g = 0; g < GORES; g++) for (let s = 0; s < 4; s++) for (let r = 0; r < rings; r++) {
        const a = at(g * 4 + s, r), b = at(g * 4 + s + 1, r), c = at(g * 4 + s + 1, r + 1), d = at(g * 4 + s, r + 1);
        const shade = (g % 4 === 0 ? 0.5 : g % 2 ? 1 : 0.82) * (r === rings - 1 ? 0.86 : 1);
        for (const p of [a, c, b, a, d, c]) { pos.push(...p); col.push(shade, shade, shade); }
    }
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cloth.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    cloth.computeVertexNormals();
    // The lines run together in two bunches, one over each shoulder
    const parts: THREE.BufferGeometry[] = [cloth], up = new THREE.Vector3(0, 1, 0);
    for (let g = 0; g < GORES; g += 1) {
        const top = new THREE.Vector3(...at(g * 4, rings) as [number, number, number]), foot = new THREE.Vector3(0, 0, top.z > 0 ? 1.6 : -1.6), way = top.clone().sub(foot);
        const line = new THREE.CylinderGeometry(0.09, 0.09, way.length(), 3, 1, true).toNonIndexed();
        line.deleteAttribute('uv');
        line.applyMatrix4(new THREE.Matrix4().compose(foot.clone().addScaledVector(way, 0.5), new THREE.Quaternion().setFromUnitVectors(up, way.clone().normalize()), new THREE.Vector3(1, 1, 1)));
        line.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(line.getAttribute('position').count * 3).fill(1), 3));
        parts.push(line);
    }
    return mergeBufferGeometries(parts)!;
};
const MAX = 64;
export const CANOPY = canopyGeo();
const GEO = CANOPY, MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
MAT.dispose = () => {}; GEO.dispose = () => {};

interface Silk { x: number, y: number, born: number, west: boolean, luck: number, turn: number }
export const Canopies = ({ units, now, lift, tint, luckOf }: { units: Unit[], now: () => number, lift: (x: number, z: number) => number, tint: (t: Team) => string, luckOf: (id: string) => number }) => {
    const mesh = useRef<THREE.InstancedMesh>(null!), silk = useMemo(() => new Map<string, Silk>(), []);
    const o = useMemo(() => new THREE.Object3D(), []), c = useMemo(() => new THREE.Color(), []);
    useFrame(() => {
        const t = now();
        // Where he hangs is where it is. Once he is down it stays behind, whatever becomes of him
        for (const u of units) if (u.type === UnitType.AIRBORNE && u.spawnTime !== undefined && t - u.spawnTime < DROP_MS) {
            const s = silk.get(u.id);
            if (s) { s.x = u.position.x; s.y = u.position.y; }
            else { const luck = luckOf(u.id); silk.set(u.id, { x: u.position.x, y: u.position.y, born: u.spawnTime, west: u.team === Team.WEST, luck, turn: luck * 3 }); }
        }
        let n = 0;
        for (const [id, s] of silk) {
            const age = t - s.born;
            if (age > DROP_MS + LIES || age < 0) { silk.delete(id); continue; }
            if (age < OPENS || n >= MAX) continue;
            const open = smooth(OPENS, FULL, age), over = smooth(DROP_MS - 60, DROP_MS + 1100, age), gone = smooth(DROP_MS + 1500, DROP_MS + LIES, age), back = s.west ? -1 : 1;
            const alt = dropAltitude(age, s.luck), breath = 1 + 0.035 * Math.sin(age * 0.009 + s.luck * 9) * open;
            // Falling over: it tips away behind him, loses its air and spreads out on the grass
            const wide = (0.1 + 0.9 * open) * breath * (1 + 0.12 * over) * (1 - 0.5 * gone), x = s.x + back * 3 * over;
            o.position.set(x, lift(x, s.y) + alt + 17 * (1 - over) + 0.6 - 1.6 * gone, s.y + drift(age, s.y));
            o.rotation.set(swing(age, s.luck) * 1.1, s.turn * 0.12, -back * 1.42 * over);
            o.scale.set(wide * (1 - 0.82 * over) * (1 - 0.6 * gone), (0.55 + 0.45 * open) * (2 - breath), wide);
            o.updateMatrix();
            mesh.current.setMatrixAt(n, o.matrix);
            mesh.current.setColorAt(n++, c.set(tint(s.west ? Team.WEST : Team.EAST)).lerp(WHITE, 0.12));
        }
        mesh.current.count = n;
        if (!n) return;
        mesh.current.instanceMatrix.needsUpdate = true;
        if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    });
    return <instancedMesh ref={mesh} name="canopies" args={[GEO, MAT, MAX]} count={0} frustumCulled={false} castShadow customDepthMaterial={DEPTH.tinted} />;
};
const WHITE = new THREE.Color('#ffffff');

// The transport: high wing, four engines, and a ramp that is down when they go
const hullGeo = () => {
    const k = new Kit(), skin = '#8d959c', dark = '#5d656c', glass = '#1c2733', X: [number, number, number] = [0, 0, -Math.PI / 2];
    const round = (r0: number, r1: number, len: number, hue: string, at: [number, number, number], tip = 0) => k.add(new THREE.CylinderGeometry(r1, r0, len, 16), hue, at, [0, 0, -Math.PI / 2 + tip]);
    round(6, 6, 34, skin, [0, 0, 0]); k.add(new THREE.SphereGeometry(6, 16, 10).scale(1.5, 1, 1), skin, [17, 0, 0]); round(2, 6, 17, skin, [-25, 1.9, 0], -0.2);
    k.box(5, 2.4, 7.6, glass, [21, 3.1, 0], [0, 0, -0.5]).box(13, 0.5, 7, dark, [-22.5, -5.6, 0], [0, 0, 0.42]).box(10, 3.4, 13.4, dark, [0, -4.6, 0]);
    k.box(11, 1.3, 86, skin, [3, 6.2, 0]).box(3, 0.7, 84, dark, [-3.4, 6.1, 0]).box(8, 0.9, 32, skin, [-31, 5, 0]).box(10, 15, 1.1, skin, [-31, 11.5, 0], [0, 0, 0.22]);
    for (const z of [-27, -14, 14, 27]) { k.add(new THREE.CylinderGeometry(1.5, 2, 12, 10), dark, [6, 5, z], X); k.add(new THREE.ConeGeometry(1.3, 3, 8), glass, [13.4, 5, z], X); }
    return k.done();
};
/** The two stripes round the body and the tips of its wings and tail say whose it is */
const badgeGeo = () => new Kit().add(new THREE.CylinderGeometry(6.12, 6.12, 3, 16, 1, true), '#ffffff', [-8, 0, 0], [0, 0, Math.PI / 2]).add(new THREE.CylinderGeometry(6.12, 6.12, 1.6, 16, 1, true), '#ffffff', [-12, 0, 0], [0, 0, Math.PI / 2])
    .box(11.2, 1.5, 9, '#ffffff', [3, 6.2, 38.6]).box(11.2, 1.5, 9, '#ffffff', [3, 6.2, -38.6]).box(8.4, 5, 1.4, '#ffffff', [-32.2, 16.8, 0], [0, 0, 0.22]).done();
const discTexture = () => {
    const c = document.createElement('canvas'), S = c.width = c.height = 64, g = c.getContext('2d')!;
    for (let i = 0; i < 4; i++) { g.save(); g.translate(S / 2, S / 2); g.rotate(i * Math.PI / 2); const f = g.createLinearGradient(0, 0, S * 0.36, S * 0.36); f.addColorStop(0, 'rgba(235,240,245,0.75)'); f.addColorStop(1, 'rgba(235,240,245,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, S / 2, 0, 1.25); g.fill(); g.restore(); }
    return new THREE.CanvasTexture(c);
};
let PLANE: { hull: THREE.BufferGeometry, badge: THREE.BufferGeometry, disc: THREE.BufferGeometry, paint: THREE.Material, blur: THREE.Material } | null = null;
const plane = () => {
    if (PLANE) return PLANE;
    PLANE = {
        hull: hullGeo(), badge: badgeGeo(), disc: new THREE.CircleGeometry(5.6, 20).rotateY(Math.PI / 2),
        paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }),
        blur: new THREE.MeshBasicMaterial({ map: discTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    };
    return PLANE;
};
/** Nose along +X, as big as four men in its belly need it */
export const DropPlane = ({ color, now }: { color: string, now: () => number }) => {
    const p = plane(), props = useRef<THREE.Group>(null!);
    useFrame(() => { props.current.children.forEach((d, i) => { d.rotation.x = now() * 0.031 + i; }); });
    return (
        <group name="dropplane" dispose={null}>
            <mesh geometry={p.hull} material={p.paint} castShadow />
            <mesh geometry={p.badge}><meshStandardMaterial color={color} roughness={0.7} metalness={0} /></mesh>
            <group ref={props}>{[-27, -14, 14, 27].map(z => <mesh key={z} geometry={p.disc} material={p.blur} position={[13, 5, z]} />)}</group>
        </group>
    );
};
