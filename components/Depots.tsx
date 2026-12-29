import React from 'react';
import * as THREE from 'three';
import { Team } from '../types';
import type { DepotState } from '../depots';
import { Flame } from './FireFx';
import { Kit, type V3 } from './kit';

// What lies behind a flag that is held: a tent in the side's colour and a crate
// stack for every load that can still arrive. The rules are in depots.ts.

const WOOD = ['#8a6f45', '#79603a', '#94794e'], DRAB = '#4f5a3a', BAND = '#3a2e1f';
const SLOTS: V3[] = [[-9, 0, -4], [0, 0, -4], [9, 0, -4], [-9, 0, 5], [0, 0, 5], [9, 0, 5], [-4.5, 6, 0], [4.5, 6, 0]];

const piles: THREE.BufferGeometry[] = [];
const pileOf = (stock: number, charred: boolean) => {
    const key = charred ? 20 : Math.min(SLOTS.length, stock);
    if (piles[key]) return piles[key];
    const k = new Kit();
    k.box(32, 0.9, 21, charred ? '#241f1b' : '#5d4c35', [0, 0.5, 0]);
    if (charred) for (let i = 0; i < 9; i++) k.box(5 + i % 3 * 2, 1.6, 2.4, i % 2 ? '#1a1714' : '#332a22', [-12 + i * 3, 1.4 + i % 2, (i * 37 % 13) - 6], [0.2 * (i % 3), i * 0.9, 0.3 * (i % 2)]);
    else for (let i = 0; i < key; i++) {
        const [x, y, z] = SLOTS[i], c = i % 3 === 2 ? DRAB : WOOD[i % 3];
        k.box(8, 6, 7.4, c, [x, y + 3.9, z], [0, (i * 29 % 7 - 3) * 0.03, 0]).box(8.3, 1, 7.7, BAND, [x, y + 2.6, z]).box(8.3, 1, 7.7, BAND, [x, y + 5.4, z]);
    }
    return piles[key] = k.done();
};
// A ridge tent beside it, white: the material brings the colour
const TENT = (() => {
    const s = new THREE.Shape([[-7, 0], [7, 0], [0, 9]].map(([x, y]) => new THREE.Vector2(x, y)));
    return new Kit().add(new THREE.ExtrudeGeometry(s, { depth: 17, bevelEnabled: false }).translate(0, 0, -8.5), '#ffffff', [0, 0, 0]).done();
})();
const DOOR = new THREE.PlaneGeometry(4, 5.4).translate(0, 2.7, 8.65);
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const MAT_DOOR = new THREE.MeshStandardMaterial({ color: '#15120f', roughness: 1 });
const CLOTH = new Map<string, THREE.MeshStandardMaterial>();
const cloth = (color: string) => { let m = CLOTH.get(color); if (!m) CLOTH.set(color, m = new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(color).lerp(new THREE.Color('#6b6a55'), 0.35), roughness: 1 })); return m; };

const SAYS: Partial<Record<DepotState, string>> = { shut: 'enemy near', cut: 'cut off', blown: 'burnt out' };

export const DepotSite = React.memo(({ x, y, ground, team, stock, state, paint, label }: {
    x: number, y: number, ground: number, team: Team, stock: number, state: DepotState, paint: string, label: (text: string, color: string) => THREE.SpriteMaterial,
}) => {
    const blown = state === 'blown', out = team === Team.WEST ? -1 : 1;
    const badge = label(SAYS[state] && (blown || !stock) ? SAYS[state]! : SAYS[state] ? `${stock} · ${SAYS[state]}` : `${stock}`, state === 'open' ? paint : '#f59e0b');
    return (
        <group position={[x, ground, y]}>
            <mesh geometry={pileOf(stock, blown)} material={MAT} castShadow receiveShadow />
            {!blown && <group position={[out * 25, 0, -3]} rotation={[0, out * 0.35, 0]}>
                <mesh geometry={TENT} material={cloth(paint)} castShadow receiveShadow />
                <mesh geometry={DOOR} material={MAT_DOOR} />
            </group>}
            {blown && <><Flame size={15} position={[-5, 2, 1]} /><Flame size={11} position={[8, 2, -3]} /></>}
            <sprite material={badge} position={[0, 25, 0]} scale={[badge.userData.w * 0.8, badge.userData.h * 0.8, 1]} raycast={() => null} />
        </group>
    );
});
