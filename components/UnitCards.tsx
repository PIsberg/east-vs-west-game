// @lat: [[lat.md/interface#Interface#The buy panel]]
import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Team, UnitType } from '../types';
import { UNIT_CONFIG } from '../constants';
import { UnitPicture } from './UnitPicture';
import { gainAt, stepsOf, tell, UPGRADE, upgradePrice } from '../upgrades';

// The buy panel's cards, and what a card tells when the mouse rests on it.

const T = UnitType;
/**
 * What a unit is for, whom it beats and whom it should avoid. Between units that
 * fight, the last two are measured, not believed: scripts/duel-matrix.cjs lets them
 * fight for the same money and names every entry here that is not borne out.
 */
const INTEL: Partial<Record<UnitType, { role: string; beats?: UnitType[]; fears?: UnitType[] }>> = {
  [T.SOLDIER]: { role: 'Three riflemen. They take houses, man bunkers and rob trains. Up close they throw grenades.', beats: [T.SNIPER, T.ANTI_AIR, T.TANK], fears: [T.HELICOPTER, T.SPECIAL_FORCES, T.FLAMETHROWER] },
  [T.SNIPER]: { role: 'One shot from very far away. Told to hold in the woods, he vanishes.', beats: [T.FIGHTER], fears: [T.SOLDIER, T.APC, T.TESLA] },
  [T.SPECIAL_FORCES]: { role: 'Fires almost three times as fast as a rifleman and takes five times the punishment.', beats: [T.ARTILLERY, T.FLAMETHROWER, T.SOLDIER], fears: [T.HELICOPTER, T.TANK, T.TESLA] },
  [T.FLAMETHROWER]: { role: 'Has to get close. Cover is no help against fire, neither is a house, and a wood burns down.', beats: [T.ARTILLERY, T.SOLDIER], fears: [T.TANK, T.SPECIAL_FORCES, T.HELICOPTER] },
  [T.MEDIC]: { role: 'Goes to whoever is hurt worst and patches them up. Unarmed.', fears: [T.SNIPER, T.JEEP] },
  [T.ENGINEER]: { role: 'Repairs bridges, vehicles, thrown tracks and bunkers, clears mines, sets C4.', beats: [T.MINE_PERSONAL, T.MINE_TANK, T.BUNKER], fears: [T.SNIPER, T.SOLDIER] },
  [T.MORTAR]: { role: 'Lobs shells over whatever stands in between. Keep somebody in front.', beats: [T.SNIPER, T.SOLDIER], fears: [T.TANK, T.JEEP, T.APC] },
  [T.MINE_PERSONAL]: { role: 'Buried where you click. The first boot finds it, or the next train.', beats: [T.SOLDIER, T.SPECIAL_FORCES], fears: [T.ENGINEER] },
  [T.JEEP]: { role: 'A quick machine gun with a seat for one passenger.', beats: [T.ANTI_AIR, T.MORTAR, T.ARTILLERY], fears: [T.HELICOPTER, T.TANK, T.SOLDIER] },
  [T.TRANSPORT]: { role: 'Picks up infantry on the way and drops them at the front.', fears: [T.TANK, T.HELICOPTER] },
  [T.TANK]: { role: 'The backbone. Counts for three points at the far edge.', beats: [T.TESLA, T.ARTILLERY, T.JEEP], fears: [T.HELICOPTER, T.DRONE, T.MINE_TANK] },
  [T.MAMMOTH]: { role: 'Two big guns for the ground, and a launcher on its roof that looks after the sky by itself. Slow. Counts for six points at the far edge.', beats: [T.HELICOPTER, T.TESLA, T.APC], fears: [T.DRONE, T.MINE_TANK, T.MISSILE_STRIKE] },
  [T.TESLA]: { role: 'Lightning that jumps from man to man, up to six of them, more and further in water. Vehicles leave it cold.', beats: [T.FLAMETHROWER, T.SNIPER, T.SPECIAL_FORCES], fears: [T.TANK, T.JEEP, T.HELICOPTER] },
  [T.APC]: { role: 'Armored, with three riflemen inside who get out when the shooting starts. A point each at the far edge.', beats: [T.ARTILLERY, T.MORTAR, T.SNIPER], fears: [T.HELICOPTER, T.MINE_TANK] },
  [T.ARTILLERY]: { role: 'The longest reach on the field. Helpless up close.', beats: [T.MORTAR, T.ANTI_AIR, T.BUNKER], fears: [T.TANK, T.APC, T.SPECIAL_FORCES] },
  [T.ROCKET_LAUNCHER]: { role: 'Six rockets over everybody\'s head, then half a dozen seconds to load. Deadly for whoever stands still, useless against what is close.', beats: [T.MORTAR, T.BUNKER], fears: [T.TANK, T.JEEP, T.HELICOPTER] },
  [T.ANTI_AIR]: { role: 'Shoots down aircraft, drones and the planes that bring strikes.', beats: [T.HELICOPTER, T.FIGHTER, T.DRONE], fears: [T.TANK, T.JEEP, T.SOLDIER] },
  [T.MINE_TANK]: { role: 'Waits for something heavy. Throws trains off the rails too.', beats: [T.TANK, T.APC, T.ARTILLERY], fears: [T.ENGINEER] },
  [T.OBSTACLE]: { role: 'Three in a row, in your own half. Their vehicles have to go round or push through, yours and everybody on foot walk past. Men take cover behind them.', beats: [T.JEEP, T.APC, T.TANK], fears: [T.ENGINEER, T.ARTILLERY, T.MAMMOTH] },
  [T.BUNKER]: { role: 'Takes 9 seconds to set. Riflemen told to hold nearby walk in and man it.', beats: [T.SOLDIER, T.JEEP], fears: [T.ARTILLERY] },
  [T.GUNBOAT]: { role: 'Anchors on open water and covers both banks.', beats: [T.SOLDIER, T.JEEP], fears: [T.HELICOPTER, T.ARTILLERY] },
  [T.HELICOPTER]: { role: 'Goes over everything. Hunts Tesla coils before anything else.', beats: [T.SOLDIER, T.TANK, T.TESLA], fears: [T.ANTI_AIR, T.FIGHTER] },
  [T.FIGHTER]: { role: 'Finds enemy aircraft anywhere on the map.', beats: [T.DRONE, T.HELICOPTER, T.TANK], fears: [T.ANTI_AIR, T.SNIPER, T.SOLDIER] },
  [T.DRONE]: { role: 'Finds a target by itself, hangs over it and drops one bomb after another.', beats: [T.ARTILLERY, T.JEEP, T.TANK], fears: [T.FIGHTER, T.ANTI_AIR, T.HELICOPTER] },
  [T.AIRBORNE]: { role: 'Four paratroopers, dropped where you click. Aim behind the front.', beats: [T.ARTILLERY, T.MORTAR, T.SNIPER], fears: [T.ANTI_AIR] },
  [T.SMOKE]: { role: 'Nobody can aim through the cloud for 13 seconds.', beats: [T.SNIPER, T.ARTILLERY, T.MORTAR] },
  [T.AIRSTRIKE]: { role: 'A line of napalm. It keeps burning, and houses burn down.', beats: [T.SOLDIER, T.SNIPER], fears: [T.ANTI_AIR] },
  [T.MISSILE_STRIKE]: { role: 'One heavy hit where you point.', beats: [T.TANK, T.BUNKER, T.ARTILLERY], fears: [T.ANTI_AIR] },
  [T.CRUISE]: { role: 'Flies low and levels buildings.', beats: [T.BUNKER, T.TANK] },
  [T.GUNSHIP]: { role: 'Circles above the spot and keeps shooting.', beats: [T.SOLDIER, T.TANK], fears: [T.ANTI_AIR] },
  [T.SATELLITE]: { role: 'A beam from orbit. The red light marks the spot first, for them too.', beats: [T.TANK, T.BUNKER] },
  [T.NUKE]: { role: 'Only on their half of the field, and your own men there burn as well.' },
};

/** The backdrop of a strike, which has no model to photograph */
const GLOW: Partial<Record<UnitType, string>> = {
  [T.AIRBORNE]: '#5b8f4a', [T.SMOKE]: '#8a939c', [T.AIRSTRIKE]: '#e0701c', [T.MISSILE_STRIKE]: '#c23b32',
  [T.CRUISE]: '#3f8fb8', [T.GUNSHIP]: '#7a5cc0', [T.SATELLITE]: '#25b8c4', [T.NUKE]: '#c9b52a',
};

/** `icon` only for a strike: everything else has its photograph */
export interface CardInfo { type: UnitType; label: string; icon?: React.ReactNode; special?: boolean }
interface Rest { info: CardInfo; box: DOMRect; panel: DOMRect }

/** How far a kind has been upgraded */
const Pips: React.FC<{ level: number; of?: boolean; className?: string }> = ({ level, of, className = '' }) => (
  <span data-testid="grade" data-level={level} className={`flex flex-col-reverse gap-px ${className}`}>
    {Array.from({ length: of ? UPGRADE.max : level }, (_, i) => <svg key={i} viewBox="0 0 10 6" className="w-[9px] h-[5px]" aria-hidden><path d="M0 6 5 0 10 6 7 6 5 3.6 3 6z" fill={i < level ? '#fcd34d' : 'rgba(255,255,255,.28)'} /></svg>)}
  </span>
);

/** One unit to buy, or its next upgrade. `lock`: seconds until Air Command is ready again. */
const UnitCard: React.FC<{ level: number; upgrading: boolean; info: CardInfo; team: Team; cb: boolean; compact: boolean; money: number; disabled: boolean; armed: boolean; lock: number; onBuy: () => void; onRest: (r: Rest | null) => void }> = ({ info, team, cb, compact, money, disabled, armed, lock, onBuy, onRest, level, upgrading }) => {
  const { type, label, icon, special } = info, next = upgradePrice(type, level), cost = upgrading ? next ?? 0 : UNIT_CONFIG[type].cost;
  return (
    <button
      data-unit={type} data-team={team} aria-label={upgrading ? next === null ? `${label}, fully upgraded` : `Upgrade ${label}, $${cost}` : `${label}, $${cost}`}
      onClick={onBuy} disabled={disabled}
      // Pointer events reach a disabled button's children only, hence the wrapper below.
      // It listens for over, not enter: React drops the enter when the element the
      // mouse was on has been removed, as the menu is when a battle starts.
      className={`unit-card ${team === Team.WEST ? 'uc-west' : cb ? 'uc-cb' : 'uc-east'} ${upgrading ? 'uc-upgrade' : special ? 'uc-special' : ''} ${armed ? 'uc-armed' : ''} relative overflow-hidden rounded text-white ${compact ? 'w-[46px] h-[40px]' : 'w-[60px] h-[50px]'}`}
    >
      <span className="absolute inset-0" onPointerOver={e => { if (e.pointerType === 'mouse') onRest({ info, box: e.currentTarget.getBoundingClientRect(), panel: (e.currentTarget.closest('[data-panel]') ?? e.currentTarget).getBoundingClientRect() }); }} onPointerLeave={() => onRest(null)}>
        {GLOW[type]
          ? <span className={`absolute inset-0 flex items-center justify-center ${compact ? 'pb-2 [&>svg]:w-[18px] [&>svg]:h-[18px]' : 'pb-2.5 [&>svg]:w-6 [&>svg]:h-6'}`} style={{ background: `radial-gradient(circle at 50% 38%, ${GLOW[type]} 0%, transparent 72%)` }}>{icon}</span>
          : <UnitPicture type={type} team={team} className={`mx-auto ${compact ? 'w-[40px]' : 'w-[52px] mt-px'} ${cb && team === Team.EAST ? 'hue-rotate-[38deg]' : ''}`} />}
        <span className={`absolute right-0 top-0 rounded-bl bg-black/70 font-mono score-num font-bold text-amber-300 leading-none ${compact ? 'text-[7px] px-0.5 py-px' : 'text-[9px] px-1 py-0.5'}`}>{upgrading && next === null ? 'MAX' : `$${cost}`}</span>
        {(level > 0 || upgrading) && <Pips level={level} of={upgrading} className={`absolute left-0 top-0 rounded-br bg-black/70 ${compact ? 'p-px' : 'p-[3px]'}`} />}
        <span className={`absolute inset-x-0 bottom-0 text-center font-display font-bold uppercase leading-none whitespace-nowrap bg-gradient-to-t from-black/85 via-black/60 to-transparent ${compact ? 'text-[7px] pt-1.5 pb-[3px]' : 'text-[9px] tracking-wide pt-2 pb-1'}`}>{label}</span>
        {/* How close the purse is to the price */}
        {money < cost && !(upgrading && next === null) && <span className="absolute left-0 bottom-0 h-[2px] bg-amber-400" style={{ width: `${money / cost * 100}%` }} />}
        {lock > 0 && <span data-testid="airops-lock" className="absolute inset-0 flex items-center justify-center bg-black/65 text-amber-300 text-[11px] font-bold">{lock}s</span>}
      </span>
    </button>
  );
};

const Bar: React.FC<{ name: string; frac: number; text: string | number }> = ({ name, frac, text }) => (
  <div className="flex items-center gap-1.5 text-[10px] leading-none">
    <span className="w-11 font-display uppercase tracking-wide text-stone-400">{name}</span>
    <span className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden"><span className="block h-full bg-amber-400" style={{ width: `${Math.round(Math.min(1, frac) * 100)}%` }} /></span>
    <span className="w-8 text-right font-mono text-stone-200">{text}</span>
  </div>
);

const Row: React.FC<{ title: string; types?: UnitType[]; team: Team; tone: string }> = ({ title, types, team, tone }) => !types ? null : (
  <div className="flex items-center gap-1.5">
    <span className={`w-11 font-display font-bold uppercase tracking-wide text-[10px] ${tone}`}>{title}</span>
    {types.map(t => <UnitPicture key={t} type={t} team={team} className="w-10" />)}
  </div>
);

/** Beside the card, over everything: the panel scrolls, so anything inside it would be cut off */
const UnitIntel: React.FC<{ rest: Rest; team: Team; hotkey?: string; level: number; upgrading: boolean }> = ({ rest, team, hotkey, level, upgrading }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(rest.box.top);
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    setTop(Math.max(8, Math.min(rest.box.top + rest.box.height / 2 - h / 2, window.innerHeight - h - 8)));
  }, [rest, level, upgrading]);
  const { type, label } = rest.info, c = UNIT_CONFIG[type] as { cost: number; health?: number; damage?: number; range?: number; speed?: number; attackSpeed?: number };
  const about = INTEL[type], west = team === Team.WEST, foe = west ? Team.EAST : Team.WEST;
  const fights = !!(c.health && c.damage && c.range), g = gainAt(type, level), steps = stepsOf(type), price = upgradePrice(type, level);
  return createPortal(
    <div ref={ref} data-testid="unit-intel" className="unit-intel fixed z-[9000] w-[236px] pointer-events-none rounded-lg border border-stone-500/70 bg-stone-950/95 p-2.5 flex flex-col gap-2 text-stone-200"
      style={{ top, ...(west ? { left: rest.panel.right + 8 } : { right: window.innerWidth - rest.panel.left + 8 }) }}>
      <div className="flex items-baseline justify-between">
        <span className="font-display font-bold uppercase tracking-wider text-sm text-white">{label}{hotkey && <kbd className="ml-1.5 rounded border border-stone-500 px-1 font-mono text-[10px] text-stone-300">{upgrading ? `Shift ${hotkey}` : hotkey}</kbd>}</span>
        <span className="font-mono font-bold text-amber-300 text-sm">{!upgrading ? `$${c.cost}` : price === null ? 'MAX' : `$${price}`}</span>
      </div>
      {about && !upgrading && <div className="font-sans text-xs leading-snug">{about.role}</div>}
      {upgrading && steps && <div className="flex flex-col gap-1.5 font-sans text-xs leading-snug">
        {steps.map((s, i) => (
          <div key={s.name} className={`flex gap-1.5 ${i < level ? 'text-amber-300' : i > level ? 'text-stone-500' : 'text-white'}`}>
            <span className="w-3 shrink-0 text-center">{i < level ? '✓' : i + 1}</span>
            <span><b>{s.name}</b>{i > level && ` $${upgradePrice(type, i)}`}<br />{tell(s)}</span>
          </div>
        ))}
        <div className="text-stone-400">For those in the field as well, until the battle is over.</div>
      </div>}
      {fights && <div className="flex flex-col gap-1.5">
        <Bar name="Health" frac={Math.sqrt(c.health! * g.hp / 640)} text={Math.round(c.health! * g.hp)} />
        <Bar name="Damage" frac={Math.sqrt(c.damage! * g.damage / 110)} text={Math.round(c.damage! * g.damage)} />
        <Bar name="Range" frac={Math.sqrt(c.range! / 700)} text={c.range!} />
        <Bar name="Speed" frac={(c.speed ?? 0) * g.speed / 1.6} text={!c.speed ? 'none' : c.speed >= 1.1 ? 'fast' : c.speed >= 0.5 ? 'fair' : 'slow'} />
      </div>}
      {!upgrading && <><Row title="Beats" types={about?.beats} team={foe} tone="text-emerald-400" />
      <Row title="Fears" types={about?.fears} team={foe} tone="text-rose-400" /></>}
    </div>, document.body);
};

/** A side's whole catalogue */
export const UnitCatalogue: React.FC<{
  groups: { title: string; units: CardInfo[] }[]; team: Team; cb: boolean; compact: boolean; money: number;
  isLocked: (t: UnitType) => boolean; armed: UnitType | null; airWait: (t: UnitType) => number; hotkeys: Partial<Record<UnitType, string>>;
  onBuy: (t: UnitType) => void;
  levels: Partial<Record<UnitType, number>>; upgrading: boolean; // the same cards sell the next upgrade of each kind
}> = ({ groups, team, cb, compact, money, isLocked, armed, airWait, hotkeys, onBuy, levels, upgrading }) => {
  const [rest, setRest] = useState<Rest | null>(null);
  return (
    <>
      {groups.map(g => (
        <div key={g.title} className="flex flex-col gap-0.5">
          <div className="text-[8px] font-display font-bold text-stone-400 uppercase tracking-[0.2em] text-center border-b border-stone-700/70 pb-0.5">{g.title}</div>
          <div className="grid grid-cols-2 gap-[3px] justify-items-center">
            {g.units.map(u => (
              <UnitCard key={u.type} info={u} team={team} cb={cb} compact={compact} money={money} level={levels[u.type] ?? 0} upgrading={upgrading}
                disabled={isLocked(u.type) || (upgrading ? money < (upgradePrice(u.type, levels[u.type]) ?? Infinity) : money < UNIT_CONFIG[u.type].cost || airWait(u.type) > 0)}
                armed={!upgrading && armed === u.type} lock={upgrading ? 0 : airWait(u.type)} onBuy={() => onBuy(u.type)} onRest={r => setRest(was => r && was?.info.type === r.info.type ? was : r)} />
            ))}
          </div>
        </div>
      ))}
      {rest && <UnitIntel rest={rest} team={team} hotkey={hotkeys[rest.info.type]} level={levels[rest.info.type] ?? 0} upgrading={upgrading} />}
    </>
  );
};
