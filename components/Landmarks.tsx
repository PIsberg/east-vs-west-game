// @lat: [[lat.md/scenery#Scenery#Landmarks up close]]
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MapType, Particle, Team, TerrainObject } from '../types';
import { LANDMARK_HP, Landmark, landmarkText } from '../landmarks';
import type { Rail } from '../goldTrain';
import { Dam } from './Dam';
import { Fuel } from './Fuel';
import { Refinery } from './Refinery';
import { Ship } from './Ship';
import { Sluice } from './Sluice';
import { Tower } from './Tower';
import { channelsOf } from './River';

// What a battlefield's landmark (landmarks.ts) looks like: each has a file of its own, here is
// only which one it is, the sign over it and what the pointer hits. All of them read the engine's
// ref against the sim's tick, so a pause stops them, and all are loose pieces (Works.tsx).

type LmProps = { lmRef: React.MutableRefObject<Landmark | null>; tickRef: React.MutableRefObject<number> };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ── What is left of it, and whose guns are on it ────────────────────────────

const TAG_W = 256, TAG_H = 84;
const Tag = ({ map, viewer, high, x, y, tint, ...p }: LmProps & { map: MapType, viewer: Team | null, high: number, x: number, y: number, tint: (t: Team) => string }) => {
    const [cv, tex, mat] = useMemo(() => {
        const c = document.createElement('canvas'); c.width = TAG_W; c.height = TAG_H;
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        return [c, t, new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })] as const;
    }, []);
    useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);
    const ref = useRef<THREE.Sprite>(null!), key = useRef('');
    useFrame(({ clock }) => {
        const l = p.lmRef.current;
        // The other side's aim is its own business
        const by = l ? [Team.WEST, Team.EAST].filter(t => l.marked[t] && (viewer === null || viewer === t)) : [];
        const show = !!l && !l.fell && !l.away && (by.length > 0 || l.hp < LANDMARK_HP);
        ref.current.scale.setScalar(1e-4); // never out of the picture, or its shader is built when it is first wanted
        if (!l || !show) return;
        const pulse = by.length ? 1 + 0.05 * Math.sin(clock.elapsedTime * 6) : 1;
        ref.current.scale.set(76 * pulse, 76 * TAG_H / TAG_W * pulse, 1);
        const k = `${by.join()}${Math.ceil(l.hp / LANDMARK_HP * 40)}`;
        if (k === key.current) return;
        key.current = k;
        const g = cv.getContext('2d')!;
        g.clearRect(0, 0, TAG_W, TAG_H);
        const edge = by.length ? tint(by[0]) : '#d6d3d1';
        g.fillStyle = 'rgba(12,10,9,0.82)'; g.strokeStyle = edge; g.lineWidth = 4;
        g.beginPath(); g.roundRect(3, 3, TAG_W - 6, TAG_H - 6, 14); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${by.length ? '⌖ ' : ''}${landmarkText(l.kind, map).name}`, TAG_W / 2, 28, TAG_W - 24);
        g.fillStyle = '#292524'; g.fillRect(18, 52, TAG_W - 36, 14);
        const left = clamp01(l.hp / LANDMARK_HP);
        g.fillStyle = left > 0.5 ? '#fbbf24' : left > 0.25 ? '#fb923c' : '#ef4444'; g.fillRect(18, 52, (TAG_W - 36) * left, 14);
        tex.needsUpdate = true;
    });
    return <sprite ref={ref} material={mat} position={[x, high, y]} renderOrder={20} />;
};

const HIGH: Partial<Record<Landmark['kind'], [high: number, w: number, h: number, d: number]>> = {
    dam: [92, 130, 56, 30], tower: [158, 40, 135, 36], refinery: [82, 78, 46, 56], ship: [66, 46, 44, 86], sluice: [92, 92, 70, 34], depot: [80, 66, 60, 56],
};

const Hit = ({ at, size, onPick }: { at: [number, number, number], size: [number, number, number], onPick: () => void }) => {
    const aim = (on: boolean) => { document.body.style.cursor = on ? 'crosshair' : ''; };
    useEffect(() => () => aim(false), []); // it can go from under the pointer
    return (
        <mesh name="landmark-hit" position={at} onClick={e => { e.stopPropagation(); onPick(); }} onPointerOver={() => aim(true)} onPointerOut={() => aim(false)}>
            <boxGeometry args={size} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
    );
};

export const Landmarks = ({ mapType, terrain, lift, viewer, tint, onPick, particles, rail, ...p }: LmProps & { particles: Particle[]; rail?: Rail;
    mapType: MapType; terrain: TerrainObject[]; lift: (x: number, z: number) => number; viewer: Team | null; tint: (t: Team) => string; onPick: (x: number, y: number) => void;
}) => {
    const l = p.lmRef.current;
    if (!l) return null;
    const ch = channelsOf(terrain)[0], { x, y, kind } = l;
    const [high, w, h, d] = HIGH[kind]!;
    const ground = kind === 'dam' || kind === 'sluice' ? 0 : lift(x, y);
    return (
        <group name="landmark">
            {kind === 'dam' && ch && <Dam lmRef={p.lmRef} tickRef={p.tickRef} particles={particles} ground={lift} mapType={mapType} channel={ch} rail={rail} />}
            {kind === 'sluice' && ch && <Sluice {...p} rail={rail} particles={particles} ground={lift} x={x} y={y} width={ch.width} />}
            {kind === 'tower' && <Tower {...p} particles={particles} ground={lift} rail={rail} x={x} y={y} />}
            {kind === 'refinery' && <Refinery {...p} rail={rail} particles={particles} ground={lift} x={x} y={y} />}
            {kind === 'ship' && <Ship {...p} rail={rail} particles={particles} ground={lift} x={x} y={y} />}
            {kind === 'depot' && <Fuel {...p} rail={rail} particles={particles} ground={lift} x={x} y={y} moon={mapType === MapType.MOON} />}
            <Tag {...p} map={mapType} viewer={viewer} high={ground + high} x={x} y={y} tint={tint} />
            {/* What the pointer hits: a plain box, or one would have to aim between the pipes */}
            {!l.fell && <Hit at={[x, ground + h / 2, y]} size={[w, h, d]} onPick={() => onPick(x, y)} />}
        </group>
    );
};
