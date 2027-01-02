// @lat: [[lat.md/battle-systems#Battle systems#Capture the Flag]]
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { stateOfBanner, type Banner } from '../ctf';
import { Team } from '../types';
import { clothGeometry, clothMaterial, downwind } from './cloth';
import { Kit } from './kit';

// Capture the Flag (ctf.ts): the two stands, which are part of the ground, and the
// two flags, each wherever it is: up on its stand, on a man's back, or lying about.

const STAND = (() => {
    const k = new Kit().post(9, 11, 2.2, '#8b8378', [0, 1.1, 0], 8).post(6.4, 7.4, 2, '#a59c8e', [0, 3.2, 0], 8).post(1.6, 1.9, 3, '#4b4640', [0, 5.6, 0]);
    for (let i = 0; i < 4; i++) k.box(3, 3.4, 3, '#6f675c', [Math.cos(i * Math.PI / 2 + Math.PI / 4) * 12.5, 1.7, Math.sin(i * Math.PI / 2 + Math.PI / 4) * 12.5]);
    return k.done();
})();
const POLE = new Kit().post(0.55, 0.7, 40, '#d6d3d1', [0, 20, 0], 8).ball(1.5, '#e0b64a', [0, 40.6, 0]).done();
const STONE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const WOOD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
const SHEET = { [Team.WEST]: clothGeometry(1.3, 0, Team.WEST), [Team.EAST]: clothGeometry(1.3, 0, Team.EAST) };
// On its stand it flies down the wind, behind a runner it streams, and on the ground it hardly stirs
const FORCE = { home: undefined, taken: 1.3, down: 0.35 }, DYE = new Map<string, THREE.MeshStandardMaterial>();
const dyed = (color: string, state: keyof typeof FORCE, stiff: boolean) => {
    const key = color + state + stiff; let m = DYE.get(key);
    if (!m) DYE.set(key, m = clothMaterial(stiff, color, FORCE[state]));
    return m;
};

export const BannerStand = React.memo(({ x, y, ground }: { x: number, y: number, ground: number }) => (
    <mesh geometry={STAND} material={STONE} position={[x, ground, y]} castShadow receiveShadow raycast={() => null} />
));

export const BannerFlag = ({ banner, ground, paint, stiff }: { banner: Banner, ground: number, paint: string, stiff: boolean }) => {
    const state = stateOfBanner(banner), back = banner.team === Team.WEST ? 1 : -1; // carried towards the other side's edge, so it streams behind him
    const sheet = useRef<THREE.Mesh>(null!);
    useFrame(() => { if (state === 'home') downwind(sheet.current.quaternion, stiff); else sheet.current.quaternion.identity(); });
    return (
        <group name={`banner:${banner.team}`} position={[banner.x, ground + (state === 'home' ? 4.5 : state === 'taken' ? 7 : 1.2), banner.y]}
            rotation={state === 'down' ? [0.25, 0.6, 1.2] : state === 'taken' ? [0, back > 0 ? Math.PI : 0, 0.22] : [0, 0, 0]}
            scale={state === 'home' ? 1 : 0.85}>
            <mesh geometry={POLE} material={WOOD} castShadow raycast={() => null} />
            <mesh ref={sheet} geometry={SHEET[banner.team]} material={dyed(paint, state, stiff)} position={[0.5, 33, 0]} castShadow raycast={() => null} />
        </group>
    );
};
