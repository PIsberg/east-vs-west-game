import React from 'react';
import * as THREE from 'three';
import { stateOfBanner, type Banner } from '../ctf';
import { Team } from '../types';
import { Kit } from './kit';

// Capture the Flag (ctf.ts): the two stands, which are part of the ground, and the
// two flags, each wherever it is: up on its stand, on a man's back, or lying about.

const STAND = (() => {
    const k = new Kit().post(9, 11, 2.2, '#8b8378', [0, 1.1, 0], 8).post(6.4, 7.4, 2, '#a59c8e', [0, 3.2, 0], 8).post(1.6, 1.9, 3, '#4b4640', [0, 5.6, 0]);
    for (let i = 0; i < 4; i++) k.box(3, 3.4, 3, '#6f675c', [Math.cos(i * Math.PI / 2 + Math.PI / 4) * 12.5, 1.7, Math.sin(i * Math.PI / 2 + Math.PI / 4) * 12.5]);
    return k.done();
})();
const POLE = new Kit().post(0.55, 0.7, 40, '#d6d3d1', [0, 20, 0], 8).ball(1.5, '#e0b64a', [0, 40.6, 0]).done();
// The cloth hangs in folds from the pole, white: the material brings the colour
const CLOTH = (() => {
    const g = new THREE.PlaneGeometry(19, 12, 14, 4), at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
        const out = at.getX(i) + 9.5; // from the pole
        at.setXYZ(i, out + 0.5, at.getY(i) + 33 - out * 0.12, Math.sin(out * 0.62) * 0.09 * out);
    }
    g.computeVertexNormals();
    return g;
})();
const STONE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const WOOD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
const DYE = new Map<string, THREE.MeshStandardMaterial>();
const dyed = (color: string) => {
    let m = DYE.get(color);
    if (!m) DYE.set(color, m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.8, side: THREE.DoubleSide, forceSinglePass: true }));
    return m;
};

export const BannerStand = React.memo(({ x, y, ground }: { x: number, y: number, ground: number }) => (
    <mesh geometry={STAND} material={STONE} position={[x, ground, y]} castShadow receiveShadow raycast={() => null} />
));

export const BannerFlag = ({ banner, ground, paint }: { banner: Banner, ground: number, paint: string }) => {
    const state = stateOfBanner(banner), back = banner.team === Team.WEST ? 1 : -1; // carried towards the other side's edge, so it streams behind him
    return (
        <group position={[banner.x, ground + (state === 'home' ? 4.5 : state === 'taken' ? 7 : 1.2), banner.y]}
            rotation={state === 'down' ? [0.25, 0.6, 1.2] : state === 'taken' ? [0, back > 0 ? 0 : Math.PI, 0.22] : [0, back > 0 ? 0 : Math.PI, 0]}
            scale={state === 'home' ? 1 : 0.85}>
            <mesh geometry={POLE} material={WOOD} castShadow raycast={() => null} />
            <mesh geometry={CLOTH} material={dyed(paint)} castShadow raycast={() => null} />
        </group>
    );
};
