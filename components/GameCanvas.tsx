import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import {
  ARMOR_HP, cardOf, dealWoes, isWoe, squadOf, WOE, WOE_ANSWER, WOE_STAGE, woeDue, woePick, type CardId,
  barredCards, GRENADIERS, INCENDIARY, MILITIA_TICKS, MINE_LINE, QUARTER_LOADS, STORM_FRONT, TRENCH, cardMods, dealDue, dealCards, cpuPick, DEALS, CPU_PICK_DELAY, COLOSSUS, COLOSSUS_BOUNTY, CHEST_CASH,
  BAILOUT_CREW, FORTRESS_TICKS, STEEL_RAIN_TICKS, STEEL_RAIN, type WarCardId, type CardMods,
} from '../warCards';
import { COUNTER_BARRAGE, COUNTER_FORCE, COUNTER_SURGE_MS, COUNTER_PUSH_TICKS, counterDue, escalationAt } from '../counterOffensive';
import type { BattleReport } from '../career';
import type { CommanderId, Cue, CueKey } from '../commanders';
import { Verdict } from './Commander';
import { Fireworks } from './Fireworks';
import { mulberry32, deriveSeed, randomSeed, DOMAIN_SIM, DOMAIN_TERRAIN, DOMAIN_PERSONA, DOMAIN_WEATHER0, DOMAIN_TRAIN, DOMAIN_FORCE, DOMAIN_LANDMARK, DOMAIN_FIRE, DOMAIN_WOODS, type Rng } from '../utils/rng';
import {
  type GoldTrain, type Rail, railX, pickRail, newTrain, rollTrain, ticksUntil, goldLeft, GOLD_CARS, CARS,
  SACK_VALUE, ROB_TICKS, ROB_REACH, TRAIN_MIN_HIT, TRAIN_FIRST_TICKS, TRAIN_GAP_TICKS, TRAIN_GAP_SPREAD, CRUSH_HALF, TRAIN_WARN_TICKS,
} from '../goldTrain';
import { CTF, errands, flagBattle, setOut, stateOfBanner, tend, type Banner } from '../ctf';
import { LOOK_TICKS, OUTPOST, WAVE_SURGE_MS, direct, muster, newRun, type Operation, type Run, type Sight, type Standing, type Verdict as OpVerdict } from '../operations';
import {
  BOMB, BOSSES, CARD_BOSS_HP, CARD_ZEPPELIN_HP, MOLE, WALKER, CRUSH_FOOT, CRUSH_MACHINE, LEVIATHAN_CRUSH, MAIN_GUN_TIRED, THROES_POP, THROES_TICKS, ZEPPELIN_ALT, ZEPPELIN_BURN, ZEPPELIN_LINGER,
  bossStage, buried, gunsOf, isBoss, moleMark, plateMult, zeppelinDrift, type BossType, type Gun, type Throes,
} from '../bosses';
import { FALL_TICKS, LOB, METEOR, STRIDE, airless, hurled, inShade, leapAt, leapFrom, shadesOf, uselessOn, type Meteor } from '../lunar';
import { CRUST, FLOOD, ICE, LANDMARK_HP, LANDMARK_ID, LANDMARK_TEXT, appetite, crumble, fell, landmarkOf, landmarkText, spotFor, standing, type Landmark } from '../landmarks';
import { camp, canMarch, type Veteran } from '../march';
import { LandmarkChip } from './BattleHud';
import { airFor, catches, dampness, DOUSE, dump, FIRE_EVERY, FUEL, HEAT, LEAP, LIGHTNING, rollWind, SCORCH, WET_BOLT, windTo, wood, WOODS, type Wind } from '../wildfire';
import { CARE, POUCHES_MS, DEPOT_HP, BLOWN_TICKS, DEPOT_LANES, frontFor, NEAR, newDepot, stateOf, supply, travels, upInSmoke, type Depot } from '../depots';
import { FORCE_FIRST, FORCE_GAP, FORCE_GAP_SPREAD, FORCE_OF, FORCE_TEXT, KRAKEN_BOUNTY, KRAKEN_HP, SNOW_HALF, heed, raise, step, type Field, type Force } from '../forces';
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  UNIT_CONFIG,
  roundSpeed,
  arcHeight,
  INDIRECT,
  INITIAL_MONEY,
  MONEY_PER_TICK,
  HORIZON_Y,
  MIN_SCALE,
  MAX_SCALE,
  HILL_RANGE_BONUS,
  HILL_RELOAD_BONUS,
  WIN_SCORE,
  BASE_HP,
  HQ_OUT,
  HQ_Y,
  hqStage,
  FINALE_MS,
  INCOME_UPGRADE_BASE_COST,
  INCOME_UPGRADE_BONUS,
  INCOME_UPGRADE_MAX,
  RALLY_COST,
  RALLY_DURATION_MS,
  RALLY_COOLDOWN_MS,
  RALLY_RELOAD_MULT,
  RALLY_SPEED_MULT,
  MATCH_POINT_FRAC,
  LAST_STAND_MS,
  REPAIR_ZONE,
  OWN_EDGE_MARGIN,
  REPAIR_PER_TICK,
  REPAIR_COMBAT_LOCKOUT_MS,
  ENGINEER_REPAIR,
  ENGINEER_REPAIR_RANGE,
  isMechanical,
  vetOf,
  getFireFx,
  spreadAtRange,
  SUPPRESSION_MS,
  SUPPRESSION_RADIUS,
  SUPPRESSION_SPEED_MULT,
  SUPPRESSION_RELOAD_MULT,
  isSuppressible,
  armorFacingMult,
  AIRBORNE_STICK,
  FIGHTER_VS_AIR,
  HELI_VS_FIGHTER,
  IMPACT_SHAKE_MIN_DAMAGE,
  getMoveClass,
  CLASS_PROFILE,
  ICE_CROSS_MULT,
  LAVA_BURN, LAVA_DRAG,
  WRECK_LIFE_TICKS,
  FALLEN_LIFE,
  SINK_TICKS,
  FALLEN_MAX,
  facingOf,
  FIREBALL_LIFE,
  flyAltitude,
  ALTITUDE,
  climbOf,
  STREAK_WINDOW_TICKS,
  STREAK_TIERS,
  WRECK_SMOLDER_TICKS,
  WRECK_MAX,
  AIR_OPS_COOLDOWN_TICKS,
  AIR_OPS_NUKE_TICKS,
  FAST_FRAME_MS,
  ONLINE_MIN_PACE,
  GAME_TEMPO,
  SIM_MS_PER_TICK,
  AVOID_LOOKAHEAD,
  AVOID_COMMIT_MS,
  STUCK_SAMPLE_TICKS,
  STUCK_MIN_PROGRESS,
  STUCK_ESCALATE,
  APC_SQUAD,
  APC_DEPLOY_RANGE,
  APC_DEPLOY_HP,
  TESLA_CHAIN_MAX,
  TESLA_CHAIN_FALLOFF,
  TESLA_CHAIN_RADIUS,
  MILLISECONDS_PER_FRAME,
  BUNKER_BUILD_MS,
  BUNKER_BUILD_START_HP,
  BUNKER_GARRISON_MAX,
  BUNKER_GARRISON_DAMAGE,
  BUNKER_GARRISON_RELOAD,
  BUNKER_GARRISON_RANGE,
  BUNKER_CALL_RANGE,
  OCCUPIABLE_PER_MAP,
  BUILDING_HP_PER_SIZE,
  BUILDING_ENTRY_RANGE,
  BUILDING_FIRE_RANGE,
  BUILDING_FIRE_COOLDOWN,
  BUILDING_MAX_GUNS,
  BUILDING_GARRISON_DAMAGE,
  BUILDING_COLLAPSE_SURVIVE,
  BUILDING_NAPALM_BURN,
  buildingCapacity,
  OVERDRIVE_DURATION_TICKS,
  OVERDRIVE_COOLDOWN_TICKS,
  OVERDRIVE_SPEED_MULT,
  CAMO_DELAY_TICKS,
  CAMO_REVEAL_TICKS,
  C4_FUSE_TICKS,
  C4_COOLDOWN_TICKS,
  C4_DAMAGE,
  C4_RADIUS,
  RUBBLE_HP,
  BUNKER_SELL_REFUND,
  GOLDMINE_BONUS,
  FLAGS_TICKS,
  FOW_CELL,
  FOW_W,
  FOW_H,
  FOW_BLIND_SCATTER,
  getVision,
  CRATER_MAX,
  CRATER_SLOW,
  FACTION_MODS,
  factionAllowed,
  canPlace,
  WEST_WHEELED_HILL_RELIEF,
  MAMMOTH_POD,
  ROCKETS,
  rocketArc,
  lobOf,
} from '../constants';
import { breadth, cornerOf, CRAFT, elbow, ELBOW, FOLLOWS, halfD, halfW, lee, pickCover, placeBehind, seats, SHIELDS, shelters } from '../fieldcraft';
import { gainAt, tell, stepsOf, upgradable, upgradePrice, wish, type Levels } from '../upgrades';
import { OBSTACLES, bars, fits, pushOf, rowAt, shoulder, stands, wayRound } from '../obstacles';
import { appeal, canLame, CHARGE, CHARGERS, charging, abilityOf, choose, gap, GRENADE, grenadeFor, LAME, THROWERS } from '../gunnery';
import { canDrive, HAND_AIMED, HAND_GRIT, HAND_RANGE, HAND_RELOAD, HAND_REVERSE, HAND_SPEED, markOf, newHelm, nextSeat, pickSeat, type Chase, type Helm, type Stick } from '../wheel';
import { DriverSeat, type SeatView } from './DriverSeat';
import { Team, Unit, UnitState, Projectile, Particle, GameState, GameEvent, Callout, UnitType, TerrainObject, Vector2D, Flyover, Missile, MapType, CapturePoint, GameMode, Stance, LaserStrike, SupplyCrate, SmokeZone, RallyState, TeamCommand, SimCommand } from '../types';
import type { LockstepScheduler } from '../services/lockstep';
import { peerMayIssue } from '../services/online';
import { ASSAULT, beaten, idle, LANES, placeOf, plan, stillUp, type Assault } from '../assault';
import { soundService } from '../services/audio';
import { GameScene, type Marquee } from './GameScene';
import { dropAltitude } from './Canopies';
import { SpatialHash } from '../utils/spatialHash';
import { useState } from 'react';

export type CpuDifficulty = 'easy' | 'normal' | 'hard' | 'brutal';
export type SpawnLane = 'top' | 'mid' | 'bot';

// interval: spawn-cadence multiplier · incomeBonus: extra money per tick · special: tactics-chance multiplier
export const BRIDGE_HP = 320;

// Foot units a Transport can carry
const TRANSPORTABLE = new Set([
  UnitType.SOLDIER, UnitType.SNIPER, UnitType.SPECIAL_FORCES, UnitType.FLAMETHROWER,
  UnitType.MEDIC, UnitType.ENGINEER, UnitType.MORTAR, UnitType.AIRBORNE,
]);

// Foot units that man a bunker's firing slits. The engineer is deliberately not
// one of them: he is the only unit that can repair the bunker (and the armor
// around it), and a bunker standing next to him would otherwise swallow him the
// moment he was told to hold.
const GARRISONS = (t: UnitType) => TRANSPORTABLE.has(t) && t !== UnitType.ENGINEER;

// Foot units that occupy houses. It's the line infantry — riflemen, snipers,
// special forces, paratroopers. Engineers and medics have jobs to do out in the
// open and no business boarding up in a window, so they walk past.
const OCCUPIES_BUILDING = (t: UnitType) =>
  t === UnitType.SOLDIER || t === UnitType.SNIPER ||
  t === UnitType.SPECIAL_FORCES || t === UnitType.AIRBORNE;

// Foot units that can dig in while holding position
const SCRIPTED = typeof location !== 'undefined' && /[?&]spectate\b.*[?&]script\b/.test(location.search);
// `?spectate&depots=WEST`: only that side's purchases arrive at its depots, to measure what they are worth
// The same for tank obstacles: only this computer lays any, 'NONE' for nobody. To measure what they are worth
const OBSTACLES_FOR = typeof location !== 'undefined' && /[?&]spectate\b/.test(location.search) ? location.search.match(/[?&]obstacles=(WEST|EAST|NONE)/)?.[1] : undefined;
// Two computers only upgrade if the address says so, `?spectate&upgrades` or just one side of them with
// `&upgrades=WEST`, so that the harnesses' baselines stay what they were
const UPGRADES_FOR = typeof location !== 'undefined' && /[?&]spectate\b/.test(location.search) ? location.search.match(/[?&]upgrades(?:=(WEST|EAST))?\b/)?.[1] ?? (/[?&]upgrades\b/.test(location.search) ? undefined : 'NONE') : undefined;
const DEPOTS_FOR = typeof location !== 'undefined' && /[?&]spectate\b/.test(location.search) ? location.search.match(/[?&]depots=(WEST|EAST)/)?.[1] : undefined;
const ENTRENCHABLE = new Set([
  UnitType.SOLDIER, UnitType.SNIPER, UnitType.SPECIAL_FORCES, UnitType.FLAMETHROWER,
  UnitType.MEDIC, UnitType.ENGINEER, UnitType.MORTAR, UnitType.AIRBORNE,
]);

// interval: spawn cadence · incomeBonus: economy edge · special: strike frequency
// counterSmart: chance per cycle it reads your army and counter-picks
// commands: how eagerly it buys economy upgrades / sounds the rally (0 = never)
// stanceIQ: dynamically switches its army stance (regroup when weak, push when strong)
// @lat: [[lat.md/cpu-ai#CPU opponent#Difficulty vs personality]]
const CPU_DIFFICULTY: Record<CpuDifficulty, { interval: number, incomeBonus: number, special: number, counterSmart: number, commands: number, stanceIQ: boolean, assault: number, saves: boolean }> = { // assault: ticks from one to the next (assault.ts), 0 is never; saves: see savingRef
  easy:   { interval: 1.9,  incomeBonus: 0,    special: 0.3, counterSmart: 0.3, commands: 0,   stanceIQ: false, assault: 0, saves: false },
  normal: { interval: 1.0,  incomeBonus: 0.05, special: 1.0, counterSmart: 0.8, commands: 0.7, stanceIQ: false, assault: 4200, saves: false },
  hard:   { interval: 0.62, incomeBonus: 0.15, special: 1.5, counterSmart: 1.0, commands: 1.2, stanceIQ: true, assault: 2700, saves: true },
  brutal: { interval: 0.5,  incomeBonus: 0.3,  special: 1.8, counterSmart: 1.0, commands: 1.5, stanceIQ: true, assault: 2100, saves: true },
};

// What getting over the far edge is worth. Everybody else brings one point
const POINTS: Partial<Record<UnitType, number>> = { [UnitType.TANK]: 3, [UnitType.MAMMOTH]: 6 };
// Whoever shoots at a marked landmark (landmarks.ts) before anything else
const SIEGE_GUNS = new Set<UnitType>([UnitType.TANK, UnitType.MAMMOTH, UnitType.ARTILLERY, UnitType.ROCKET_LAUNCHER, UnitType.MORTAR, UnitType.GUNBOAT]);

// Guns (and as many mortars) a CPU commander keeps, half again if they are his taste
const CPU_BATTERY_MAX = 4;
// The dearest thing a commander who saves will wait for, and how long: a Mammoth, 12 seconds
const CPU_SAVE_MAX = 260, CPU_SAVE_TICKS = 900;
// An enemy on foot or wheels this close to the edge, and he buys whatever he can pay for
const CPU_ALARM = 160;

// CPU commander personalities. Personality is taste, difficulty is competence:
// these tables bias WHAT a commander likes to build and WHICH tactics it
// reaches for — never whether its reads are correct (counterSmart/stanceIQ
// stay difficulty-owned). unitBias multiplies the weighted priority map AFTER
// counter-pick logic, so a persona leans into its doctrine but still answers
// an air rush with AA (no bias below 0.3 — a persona may neglect a counter,
// never blind itself to one). `bunker`/`tactic.gunboat` give the defensive
// personas structures the balanced commander never buys.
export type CpuPersonaId = CommanderId; // how they talk and look: commanders.ts, components/Commander.tsx
export type CpuPersona = CpuPersonaId | 'random';
export const CPU_PERSONA_IDS: CpuPersonaId[] = ['balanced', 'ivan', 'anna', 'kenji', 'frederick'];
// @lat: [[lat.md/cpu-ai#CPU opponent#Difficulty vs personality]]
export const CPU_PERSONALITY: Record<CpuPersonaId, {
  name: string;
  blurb: string;
  unitBias: Partial<Record<UnitType, number>>;
  tactic: { airstrike: number, smoke: number, missile: number, cruise: number, satellite: number, airborne: number, gunboat: number, mines: number };
  commandBias: number;   // eagerness multiplier on economy upgrades + rally
  stanceBias?: Stance;   // doctrine tie-break only — never overrides a retreat
  bunker: number;        // per-cycle bunker-pour chance multiplier (0 = never)
}> = {
  balanced: {
    name: 'General Staff', blurb: 'By-the-book combined arms',
    unitBias: {},
    tactic: { airstrike: 1, smoke: 1, missile: 1, cruise: 1, satellite: 1, airborne: 1, gunboat: 1, mines: 1 },
    commandBias: 1, bunker: 0,
  },
  ivan: {
    name: '“Ironclad” Ivan', blurb: 'Armored thrusts behind an early war economy',
    unitBias: { [UnitType.TANK]: 2.2, [UnitType.MAMMOTH]: 2.2, [UnitType.APC]: 2, [UnitType.JEEP]: 1.8, [UnitType.ANTI_AIR]: 0.7, [UnitType.SNIPER]: 0.6, [UnitType.MORTAR]: 0.7 },
    tactic: { airstrike: 0.7, smoke: 0.6, missile: 1, cruise: 1, satellite: 0.6, airborne: 0.5, gunboat: 0.6, mines: 0.6 },
    commandBias: 1.6, stanceBias: 'advance', bunker: 0,
  },
  anna: {
    name: '“Aviator” Anna', blurb: 'Owns the sky and strikes on every rearm',
    unitBias: { [UnitType.DRONE]: 2.2, [UnitType.HELICOPTER]: 2.2, [UnitType.FIGHTER]: 2, [UnitType.ANTI_AIR]: 1.3, [UnitType.TANK]: 0.7, [UnitType.MAMMOTH]: 0.5, [UnitType.ARTILLERY]: 0.7 },
    tactic: { airstrike: 1.9, smoke: 0.7, missile: 1.8, cruise: 1.6, satellite: 1, airborne: 1.3, gunboat: 0.5, mines: 0.5 },
    commandBias: 1, bunker: 0,
  },
  kenji: {
    name: '“Shadow” Kenji', blurb: 'Snipers, smoke and raids behind the lines',
    unitBias: { [UnitType.SNIPER]: 2.4, [UnitType.SPECIAL_FORCES]: 2.2, [UnitType.MORTAR]: 1.5, [UnitType.TANK]: 0.7, [UnitType.MAMMOTH]: 0.5, [UnitType.HELICOPTER]: 0.7 },
    tactic: { airstrike: 0.8, smoke: 2.2, missile: 0.5, cruise: 0.5, satellite: 0.7, airborne: 2.2, gunboat: 0.7, mines: 2 },
    commandBias: 0.8, stanceBias: 'hold', bunker: 0.5,
  },
  frederick: {
    name: '“Fortress” Frederick', blurb: 'Digs in, guards the rivers, sieges from range',
    unitBias: { [UnitType.ARTILLERY]: 2, [UnitType.ROCKET_LAUNCHER]: 2, [UnitType.MORTAR]: 1.8, [UnitType.ANTI_AIR]: 1.4, [UnitType.TESLA]: 1.6, [UnitType.ENGINEER]: 1.4, [UnitType.JEEP]: 0.6, [UnitType.APC]: 0.7 },
    tactic: { airstrike: 0.8, smoke: 0.8, missile: 1, cruise: 0.8, satellite: 0.8, airborne: 0.3, gunboat: 2.2, mines: 1.6 },
    commandBias: 1.2, stanceBias: 'hold', bunker: 2.2,
  },
};

// Tactical minimap: a Canvas-2D overview drawn straight from the engine refs at
// ~7fps. Terrain (river, bridges, hills, buildings), smoke, the capture point and
// every fielded unit as a team-colored dot; air units render as a small cross.
const AIR_TYPES = new Set([UnitType.HELICOPTER, UnitType.FIGHTER, UnitType.DRONE, UnitType.GUNSHIP, UnitType.ZEPPELIN]);
// Air-delivered ordnance governed by the shared Air Command readiness clock
const AIR_OPS_TYPES = new Set([UnitType.AIRSTRIKE, UnitType.AIRBORNE, UnitType.MISSILE_STRIKE,
  UnitType.CRUISE, UnitType.NUKE, UnitType.GUNSHIP]);

// Imperative camera controls handed up by GameScene (buttons + minimap viewport)
const TOUCH = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
export type CamApi = {
  zoom: (f: number) => void;
  pan: (dx: number) => void;
  reset: () => void;
  state: () => { dist: number, tx: number, tz: number, az: number, pol: number } | null;
  onScreen: (x: number, y: number) => { x: number, y: number } | null; // window position of a spot on the field
  unitNear: (px: number, py: number, slack: number) => Unit | null;    // the unit a click there is meant for
  panTo: (x: number) => void;
};

// @lat: [[lat.md/interface#Interface#Minimap]]
const MiniMap: React.FC<{
  unitsRef: React.MutableRefObject<Unit[]>;
  terrainRef: React.MutableRefObject<TerrainObject[]>;
  smokesRef: React.MutableRefObject<SmokeZone[]>;
  trainRef: React.MutableRefObject<GoldTrain | null>;
  forceRef: React.MutableRefObject<Force | null>;
  landmarkRef: React.MutableRefObject<Landmark | null>;
  captureRef: React.MutableRefObject<CapturePoint>;
  flankCapsRef: React.MutableRefObject<CapturePoint[]>;
  depotsRef: React.MutableRefObject<Depot[]>;
  goldMinesRef: React.MutableRefObject<CapturePoint[]>;
  flagGridRef: React.MutableRefObject<CapturePoint[]>;
  mode: GameMode;
  banners: () => Banner[];
  camApiRef: React.MutableRefObject<CamApi | null>;
  compact?: boolean;
  cb?: boolean;
  // Fog of war: the human viewer's visibility layer (undefined = fog off)
  fogGridRef?: React.MutableRefObject<Record<Team, Uint8Array>>;
  fogViewer?: Team | null;
  fogOnRef?: React.MutableRefObject<boolean>;
  mapType?: MapType;
}> = ({ unitsRef, terrainRef, smokesRef, trainRef, forceRef, landmarkRef, depotsRef, captureRef, flankCapsRef, goldMinesRef, flagGridRef, mode, banners, camApiRef, compact, cb, fogGridRef, fogViewer, fogOnRef, mapType }) => {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const W = compact ? 104 : 150;
  const H = compact ? 48 : 68;

  useEffect(() => {
    // Battle happens between the horizon and the bottom edge; map that band.
    const Y0 = HORIZON_Y - 10;
    const sx = W / CANVAS_WIDTH;
    const sy = H / (CANVAS_HEIGHT - Y0);
    const mx = (x: number) => x * sx;
    const my = (y: number) => (y - Y0) * sy;

    const draw = () => {
      const ctx = cvRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      const eastUi = cb ? '#fbbf24' : '#f87171';
      // Ground tone follows the map — the board used to be forest green even
      // on the desert and in the snow
      ctx.fillStyle =
        mapType === MapType.URBAN       ? 'rgba(34, 36, 40, 0.92)' :
        mapType === MapType.DESERT      ? 'rgba(72, 50, 26, 0.92)' :
        mapType === MapType.ARCHIPELAGO ? 'rgba(20, 48, 32, 0.92)' :
        mapType === MapType.WINTER      ? 'rgba(78, 88, 97, 0.92)' :
        mapType === MapType.VOLCANO     ? 'rgba(38, 31, 30, 0.92)' :
        mapType === MapType.MOON        ? 'rgba(74, 75, 80, 0.92)' :
                                          'rgba(28, 37, 26, 0.92)';
      ctx.fillRect(0, 0, W, H);

      for (const t of terrainRef.current) {
        if (t.type === 'river' || t.type === 'bed') {
          ctx.fillStyle = t.type === 'bed' ? (t.lava ? '#2a2020' : '#6f5a3c') : t.frozen ? '#a9c8dc' : t.lava ? '#f0641e' : t.chasm ? '#07080c' : '#27546b';
          ctx.fillRect(mx(t.x - (t.width ?? 40) / 2), my(t.y - (t.height ?? 22) / 2),
            Math.max(1.5, (t.width ?? 40) * sx), Math.max(1.5, (t.height ?? 22) * sy));
        } else if (t.type === 'hill') {
          ctx.fillStyle = mapType === MapType.WINTER ? 'rgba(226, 234, 240, 0.45)'
            : mapType === MapType.DESERT ? 'rgba(190, 140, 78, 0.45)'
            : mapType === MapType.VOLCANO ? 'rgba(130, 112, 104, 0.45)'
            : mapType === MapType.MOON ? 'rgba(190, 191, 196, 0.45)'
            : 'rgba(120, 150, 70, 0.45)';
          ctx.beginPath();
          ctx.arc(mx(t.x), my(t.y), Math.max(1.5, t.size * sx * 0.55), 0, Math.PI * 2);
          ctx.fill();
        } else if (t.type === 'building' && !t.landmark) {
          // Occupied strongpoints fly their holder's color; rubble goes dark
          ctx.fillStyle = t.state === 'burnt' ? 'rgba(41, 37, 36, 0.7)'
            : t.occupant === Team.WEST ? 'rgba(96, 165, 250, 0.8)'
            : t.occupant === Team.EAST ? eastUi
            : t.occupiable ? 'rgba(214, 211, 209, 0.7)'
            : 'rgba(120, 113, 108, 0.55)';
          const s = Math.max(1.5, (t.width ?? t.size) * sx * 0.7);
          ctx.fillRect(mx(t.x) - s / 2, my(t.y) - s / 2, s, s);
        }
      }
      for (const t of terrainRef.current) if (stands(t)) { // a cross, in the colour of whoever laid it
        ctx.strokeStyle = t.owner === Team.WEST ? '#93c5fd' : eastUi; ctx.lineWidth = 0.8;
        const x = mx(t.x), y = my(t.y); ctx.beginPath(); ctx.moveTo(x - 1.5, y - 1.5); ctx.lineTo(x + 1.5, y + 1.5); ctx.moveTo(x + 1.5, y - 1.5); ctx.lineTo(x - 1.5, y + 1.5); ctx.stroke();
      }
      for (const t of terrainRef.current) {
        if (t.type !== 'bridge') continue;
        ctx.fillStyle = '#a8825f';
        ctx.fillRect(mx(t.x - (t.width ?? 85) / 2), my(t.y - (t.height ?? 40) / 2),
          Math.max(2, (t.width ?? 85) * sx), Math.max(2, (t.height ?? 40) * sy));
      }
      for (const t of terrainRef.current) { // what burns, and what would go up
        const lit = t.state === 'burning' && t.type === 'tree';
        if (!lit && (t.type !== 'barrel' || t.state === 'broken')) continue;
        ctx.fillStyle = lit ? '#fb923c' : '#b91c1c';
        ctx.fillRect(mx(t.x) - (lit ? 1.4 : 0.8), my(t.y) - (lit ? 1.4 : 0.8), lit ? 2.8 : 1.6, lit ? 2.8 : 1.6);
      }
      const rail = terrainRef.current.find(t => t.type === 'rail')?.rail;
      if (rail) {
        ctx.strokeStyle = 'rgba(28, 25, 23, 0.85)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let y = Y0; y <= CANVAS_HEIGHT; y += 12) ctx.lineTo(mx(railX(rail, y)), my(y));
        ctx.stroke();
        trainRef.current?.cars.forEach((c, i) => {
          ctx.fillStyle = CARS[i].kind === 'gold' ? '#fcd34d' : '#e7e5e4';
          ctx.fillRect(mx(c.x) - 1.5, my(c.y) - 1.8, 3, 3.6);
        });
      }
      const f = forceRef.current;
      if (f) {
        const mark = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(mx(x), my(y), Math.max(2, r * sx), 0, Math.PI * 2); ctx.stroke(); };
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 1.4;
        if (f.kind === 'avalanche') ctx.strokeRect(mx(f.a - SNOW_HALF), 0.7, SNOW_HALF * 2 * sx, H - 1.4);
        else if (f.kind === 'gas' || f.kind === 'eruption') f.spots.forEach(s => mark(s.x, s.y, 30));
        else mark(f.x, f.y, f.kind === 'twister' ? 44 : 30);
      }
      const lm = landmarkRef.current;
      if (lm) {
        const x = mx(lm.x), y = Math.max(3.5, my(lm.y)), r = lm.fell ? 2 : 3.4;
        ctx.fillStyle = lm.fell ? '#57534e' : '#fde68a'; ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      for (const s of smokesRef.current) {
        ctx.fillStyle = s.dark ? 'rgba(20, 16, 14, 0.6)' : 'rgba(203, 213, 225, 0.3)';
        ctx.beginPath();
        ctx.arc(mx(s.x), my(s.y), Math.max(2, s.radius * sx), 0, Math.PI * 2);
        ctx.fill();
      }

      // a battle for the flags shows its grid instead of the income-point board
      for (const cap of (mode === 'flags' ? flagGridRef.current : mode === 'ctf' ? goldMinesRef.current : [captureRef.current, ...flankCapsRef.current, ...goldMinesRef.current])) {
        ctx.strokeStyle = cap.owner === Team.WEST ? '#60a5fa' : cap.owner === Team.EAST ? eastUi : cb ? '#e7e5e4' : '#fbbf24';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx(cap.x), my(cap.y), Math.max(2.5, cap.radius * sx), 0, Math.PI * 2);
        ctx.stroke();
      }
      // What lies at a depot, as a square that grows with it: hollow while nothing gets through
      depotsRef.current.forEach((d, i) => {
        if (!d.owner || d.stock < 1) return;
        const r = 1 + d.stock * 0.35;
        ctx.fillStyle = ctx.strokeStyle = d.owner === Team.WEST ? '#93c5fd' : eastUi;
        if (stateOf(depotsRef.current, i, 0) === 'open') ctx.fillRect(mx(d.gx) - r, my(d.gy) - r, r * 2, r * 2);
        else ctx.strokeRect(mx(d.gx) - r, my(d.gy) - r, r * 2, r * 2);
      });
      // Goldmines get a solid gold core so they read differently from the flags
      if (mode !== 'flags') for (const m of goldMinesRef.current) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(mx(m.x) - 1.4, my(m.y) - 1.4, 2.8, 2.8);
      }

      // Fog helpers for this frame (fog off → everything lit)
      const fogOn = !!(fogOnRef?.current && fogViewer && fogGridRef);
      const cellAt = (x: number, y: number): number => {
        if (!fogOn) return 2;
        const g = fogGridRef!.current[fogViewer!];
        const cx = Math.max(0, Math.min(FOW_W - 1, (x / FOW_CELL) | 0));
        const cy = Math.max(0, Math.min(FOW_H - 1, (y / FOW_CELL) | 0));
        return g[cy * FOW_W + cx];
      };

      for (const u of unitsRef.current) {
        if (u.boarded) continue;
        if (fogOn && u.team !== fogViewer && cellAt(u.position.x, u.position.y) !== 2) continue;
        const x = mx(u.position.x), y = my(u.position.y);
        ctx.fillStyle = u.team === Team.WEST ? '#60a5fa' : eastUi;
        if (isBoss(u.type)) {
          ctx.fillRect(x - 4, y - 1.7, 8, 3.4);
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8;
          ctx.strokeRect(x - 4, y - 1.7, 8, 3.4);
        } else if (AIR_TYPES.has(u.type)) {
          ctx.fillRect(x - 1.8, y - 0.6, 3.6, 1.2);
          ctx.fillRect(x - 0.6, y - 1.8, 1.2, 3.6);
        } else {
          ctx.fillRect(x - 1, y - 1, 2, 2);
        }
      }

      // Capture the Flag: the stands, and a pennant wherever the two flags are
      for (const b of banners()) {
        const color = b.team === Team.WEST ? '#60a5fa' : eastUi, x = mx(b.x), y = my(b.y);
        ctx.strokeStyle = color; ctx.lineWidth = 1;
        ctx.strokeRect(mx(b.home.x) - 2.5, my(b.home.y) - 2.5, 5, 5);
        ctx.strokeStyle = '#ffffff'; ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x, y - 9); ctx.lineTo(x + 8, y - 6); ctx.lineTo(x, y - 3); ctx.fill(); ctx.stroke();
      }

      // Fog overlay: unseen ground darkens, explored ground dims
      if (fogOn) {
        const cw = (FOW_CELL * sx), ch = (FOW_CELL * sy);
        const g = fogGridRef!.current[fogViewer!];
        for (let iy = 0; iy < FOW_H; iy++) {
          const py = my(iy * FOW_CELL);
          if (py + ch < 0 || py > H) continue;
          for (let ix = 0; ix < FOW_W; ix++) {
            const v = g[iy * FOW_W + ix];
            if (v === 2) continue;
            ctx.fillStyle = v === 1 ? 'rgba(0,0,0,0.32)' : 'rgba(0,0,0,0.6)';
            ctx.fillRect(ix * FOW_CELL * sx, py, cw + 0.5, ch + 0.5);
          }
        }
      }

      // Camera viewport bracket: the horizontal span currently on screen.
      // At the default framing (dist ≈ 735) the whole 800-wide field is
      // visible, so span ≈ dist * 1.09 empirically; pan is x-only.
      const cam = camApiRef.current?.state();
      if (cam) {
        const halfSpan = Math.min(CANVAS_WIDTH, cam.dist * 1.09) / 2;
        const x0 = Math.max(0, mx(cam.tx - halfSpan));
        const x1 = Math.min(W, mx(cam.tx + halfSpan));
        if (x1 - x0 < W - 2) { // hide when everything is visible anyway
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x0 + 0.5, 0.5, x1 - x0 - 1, H - 1);
        }
      }
    };

    draw();
    const id = window.setInterval(draw, 150);
    return () => window.clearInterval(id);
  }, [W, H, unitsRef, terrainRef, smokesRef, captureRef, cb, mapType]);

  // Click-to-pan: jump the camera to the clicked spot (pan is x-only)
  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const worldX = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    camApiRef.current?.panTo(worldX);
  };

  return (
    <canvas
      ref={cvRef}
      width={W}
      height={H}
      data-testid="minimap"
      onClick={onClick}
      title="Click to move the camera"
      className="absolute top-2 right-2 z-30 rounded border border-stone-600/80 shadow-lg opacity-90 cursor-pointer"
    />
  );
};

// Post-match timeline: score (or base HP) per team over the whole battle
const TimelineGraph: React.FC<{ history: { t: number, w: number, e: number }[] }> = ({ history }) => {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const W = 264, H = 72;
  useEffect(() => {
    const ctx = cvRef.current?.getContext('2d');
    if (!ctx || history.length < 2) return;
    ctx.clearRect(0, 0, W, H);
    const maxV = Math.max(1, ...history.map(s => Math.max(s.w, s.e)));
    const maxT = history[history.length - 1].t || 1;
    const px = (t: number) => 4 + (t / maxT) * (W - 8);
    const py = (v: number) => H - 6 - (v / maxV) * (H - 12);
    ctx.strokeStyle = 'rgba(120, 113, 108, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, H - 6);
    ctx.lineTo(W - 4, H - 6);
    ctx.stroke();
    for (const [key, color] of [['w', '#60a5fa'], ['e', '#f87171']] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      history.forEach((s, i) => { const x = px(s.t), y = py(s[key]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
    }
  }, [history]);
  return <canvas ref={cvRef} width={W} height={H} data-testid="timeline" className="rounded border border-stone-700 bg-stone-950/60" />;
};

interface GameCanvasProps {
  onGameStateChange: (state: GameState) => void;
  spawnQueue: { team: Team, type: UnitType, absolutePos?: { x: number, y: number }, lane?: SpawnLane, front?: boolean }[];
  clearSpawnQueue: () => void;
  onCanvasClick: (x: number, y: number) => void;
  targetingInfo: { team: Team, type: UnitType } | null;
  cpuTeams: Team[]; // one entry = normal CPU opponent; two = CPU-vs-CPU spectator/balance mode
  cpuDifficulty: CpuDifficulty;
  /** A level of its own for one side, to measure what a step up is worth (?spectate&west=hard&east=brutal) */
  levelBySide?: Partial<Record<Team, CpuDifficulty>>;
  cpuPersona?: CpuPersona; // 'random' resolves to a named commander once per mount
  fogOfWar?: boolean; // per-team visibility grid; App only enables it for single-human matches
  asymmetry?: boolean; // faction doctrine mode: FACTION_MODS stats + exclusive rosters
  // Campaign plumbing (generic — challenges could use these too):
  onEnded?: (winner: Team) => void; // the closing shot is over and the end screen is up
  onGameOver?: (winner: Team, durSec: number, report: BattleReport | null) => void; // report: null when no single human fought it
  startCards?: WarCardId[]; // war gear both sides open with (Daily Operation)
  briefing?: { title: string; sub: string }; // headline as the battle opens
  operation?: Operation; // a script commands the East and says when it is over (operations.ts)
  rematchAs?: string; // what the Rematch button leaves for App to read after the reload
  debrief?: React.ReactNode; // App's half of the end screen (service record)
  moneyMultByTeam?: Partial<Record<Team, number>>; // opening-funds handicap per side (overrides startMoneyMult)
  bannedUnits?: Partial<Record<Team, UnitType[]>>; // roster locks (e.g. no airbase held → no strikes)
  mapType: MapType;
  paused: boolean;
  gameSpeed: number;
  gameMode: GameMode;
  stances: Record<Team, Stance>;
  commandQueue: { team: Team, cmd: TeamCommand | 'upgrade', type?: UnitType }[];
  clearCommandQueue: () => void;
  // Per-unit orders: null order = clear the override (follow team stance)
  orderQueue: { team: Team, ids: string[], order?: Stance | null, ability?: 'overdrive' | 'c4' | 'sell' | 'charge' | 'wheel' }[];
  clearOrderQueue: () => void;
  /** Somebody at this screen climbed into a unit of theirs, or got out (null) */
  onSeat?: (team: Team | null) => void;
  onSelectUnits?: (team: Team, ids: string[]) => void;
  selectedIds?: string[];
  compact?: boolean; // mobile-landscape layout: slimmer chrome, no 640px floor
  fx?: 'high' | 'low'; // render quality, passed through to GameScene
  cb?: boolean; // colorblind-assist: East reads as amber in UI seams
  // Challenge mode: handicap on the human side's starting money (applied at
  // mount only) and a completion callback when the human wins
  startMoneyMult?: number;
  challengeId?: string | null;
  onChallengeWon?: (id: string, durSec: number) => void;
  // Measured canvas size from App's layout observer. When provided these win
  // over the internal window-based estimate, making the battlefield fit the
  // real space between header, side panels and command bar exactly.
  viewW?: number;
  viewH?: number;
  // Deterministic match seed (terrain, weather, combat rolls, sim ids). Online
  // play passes the host's seed to both clients; omitted = random local match.
  matchSeed?: number;
  // ── Online lockstep ──────────────────────────────────────────────────────
  // When `lockstep` is present the loop advances only through ticks the
  // scheduler has confirmed (both sides' inputs arrived) and every local
  // intent routes through it instead of executing locally.
  lockstep?: LockstepScheduler;
  // Which side THIS client commands online (selection, fog, click ownership).
  // Local play derives it from cpuTeams as before.
  localTeam?: Team;
  // Called at every determinism checkpoint so App can ship the hash to the peer
  onNetChecksum?: (tick: number, hash: number) => void;
  // App writes the peer's incoming checkpoint hashes here; the tick compares
  // them against its own log and calls onDesync on the first mismatch.
  peerChecksumsRef?: React.MutableRefObject<Record<number, number>>;
  onDesync?: (tick: number) => void;
  // True while the menu covers the field: the scene mounts and warms up, but
  // the sim does not tick, so the war starts when the player deploys.
  held?: boolean;
  // War Cards: mid-match drafts (warCards.ts). Both lockstep peers must agree.
  warCards?: boolean;
  /** Counter-offensives and late breakthroughs that count double (counterOffensive.ts) */
  counterRules?: boolean;
  /** Which computer commanders mount assaults (assault.ts); every one unless told otherwise. */
  assaultBy?: Team[];
  /** The gold train (goldTrain.ts). Off in challenges, and never in a battle for the flags. */
  goldTrain?: boolean;
  /** The forces of nature (forces.ts). Off in challenges and boot camp. */
  forces?: boolean;
  /** The landmark (landmarks.ts). Off in challenges, special operations and boot camp. */
  landmarks?: boolean;
  /** Men arrive at the flags a side holds (depots.ts). Off in challenges, operations, boot camp and a battle for the flags. */
  depots?: boolean;
  cardQueue?: { team: Team; stage: number; index: number }[];
  clearCardQueue?: () => void;
}

// @lat: [[lat.md/game-loop#Game loop#Weather]]
// One weather table per map — the climate has to make sense: Winter snows
// instead of raining, the Desert never sees snow (rain is rare, and fog reads
// as dust haze). Used by BOTH roll sites (initial forecast + in-game re-roll)
// so the tables can't drift apart.
// `r` is a uniform [0,1) sample from the caller — weather is sim state, so
// the draw must come from the seeded stream (or a derived one at mount).
const rollNextWeather = (map: MapType, r: number): 'clear' | 'rain' | 'snow' | 'fog' | 'storm' => {
  if (map === MapType.WINTER) return r < 0.48 ? 'snow' : r < 0.60 ? 'fog' : r < 0.68 ? 'storm' : 'clear';
  if (map === MapType.VOLCANO) return r < 0.28 ? 'fog' : r < 0.46 ? 'storm' : 'clear'; // fog is an ash cloud here, and nothing falls that is wet
  if (airless(map)) return r < 0.34 ? 'storm' : 'clear'; // a storm is a shower of meteors (lunar.ts)
  if (map === MapType.DESERT) return r < 0.14 ? 'rain' : r < 0.40 ? 'fog' : r < 0.52 ? 'storm' : 'clear';
  return r < 0.28 ? 'rain' : r < 0.44 ? 'snow' : r < 0.56 ? 'fog' : r < 0.65 ? 'storm' : 'clear';
};

export const GameCanvas: React.FC<GameCanvasProps> = ({
  onGameStateChange,
  spawnQueue,
  clearSpawnQueue,
  onCanvasClick,
  targetingInfo,
  cpuTeams,
  cpuDifficulty,
  cpuPersona,
  fogOfWar,
  asymmetry,
  onGameOver,
  onEnded,
  startCards,
  briefing,
  operation,
  rematchAs,
  debrief,
  moneyMultByTeam,
  bannedUnits,
  mapType,
  paused,
  gameSpeed,
  gameMode,
  stances,
  commandQueue,
  clearCommandQueue,
  orderQueue,
  clearOrderQueue,
  onSeat,
  onSelectUnits,
  selectedIds,
  compact,
  fx,
  cb,
  startMoneyMult,
  challengeId,
  onChallengeWon,
  viewW,
  viewH,
  matchSeed,
  lockstep,
  localTeam,
  onNetChecksum,
  peerChecksumsRef,
  onDesync,
  held,
  warCards,
  counterRules = true,
  assaultBy,
  levelBySide,
  goldTrain = true,
  forces = false,
  landmarks = false,
  depots = false,
  cardQueue,
  clearCardQueue,
}) => {
  const requestRef = useRef<number>(0);
  const [gameOver, setGameOver] = useState<Team | null>(null);

  // Responsive 16:9 viewport — R3F resizes the canvas, clicks stay correct via raycasting
  const [viewSize, setViewSize] = useState({ w: 800, h: 450 });
  useEffect(() => {
    // App measures the real chrome (header/panels/command bar) and passes the
    // exact fit; the window-based estimate below is only a fallback.
    if (viewW && viewH) {
      setViewSize(prev => (prev.w === viewW && prev.h === viewH) ? prev : { w: viewW, h: viewH });
      return;
    }
    const compute = () => {
      const availW = window.innerWidth - (compact ? 200 : 220);
      const availH = window.innerHeight - (compact ? 126 : 285);
      let w = Math.min(availW, availH * (800 / 450));
      w = Math.max(compact ? 300 : 640, Math.min(1440, w));
      setViewSize({ w: Math.round(w), h: Math.round(w * (450 / 800)) });
    };
    compute();
    window.addEventListener('resize', compute);
    window.addEventListener('orientationchange', compute);
    return () => { window.removeEventListener('resize', compute); window.removeEventListener('orientationchange', compute); };
  }, [compact, viewW, viewH]);

  // FX/event ids ONLY (particles, decals, feed entries). Anything the sim
  // reads gets its id from simId() below — FX creation counts legitimately
  // differ between lockstep peers, so a shared counter would drift.
  const generateId = () => Math.random().toString(36).substr(2, 9);

  // ── Determinism kit ──────────────────────────────────────────────────────────
  // One seed defines the whole match. The sim stream (srand) may only be
  // consumed inside the tick/command path, where execution order is identical
  // on every client; mount-time randomness (terrain, persona, opening weather)
  // derives its own pure streams so React re-renders can't advance anything.
  const simSeedRef = useRef<number>(matchSeed ?? randomSeed());
  const simRngRef = useRef<Rng | null>(null);
  if (simRngRef.current === null) simRngRef.current = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_SIM));
  // Draw counter rides along: two clients disagreeing on HOW MANY sim draws
  // happened is the fastest possible desync signal, and it's nearly free.
  const simDrawsRef = useRef(0);
  const srand: Rng = () => { simDrawsRef.current++; return simRngRef.current!(); };
  const simIdRef = useRef(1);
  const simId = () => 'e' + (simIdRef.current++).toString(36);
  // Sim clock: milliseconds of SIMULATION time (tick × SIM_MS_PER_TICK). At 1×
  // speed it advances like the wall clock, but it freezes under pause, doubles
  // under 2×, and — critically — is identical on every lockstep client. All
  // gameplay timers (suppression, builds, rally, weather, cover) live on it;
  // Date.now() below is display/telemetry only.
  const tickCountRef = useRef(0);
  const simNow = () => tickCountRef.current * SIM_MS_PER_TICK;
  // Online lockstep plumbing — FROZEN AT MOUNT, deliberately not synced to the
  // prop. During the lobby->match transition React briefly re-renders the
  // OUTGOING splash canvas with the scheduler prop set; if that stale canvas
  // adopted it, its next rAF would flush the scheduler at its own (huge) tick
  // count, flooding the peer with empty bundles for steps the real match
  // hasn't reached and silently swallowing early commands (the intermittent
  // "guest never saw the host's opening wave" desync). A canvas either owns
  // its scheduler from birth or never touches one.
  const lockstepRef = useRef(lockstep);
  const onNetChecksumRef = useRef(onNetChecksum);
  onNetChecksumRef.current = onNetChecksum;
  const onDesyncRef = useRef(onDesync);
  onDesyncRef.current = onDesync;
  const desyncedRef = useRef(false);

  const terrainRef = useRef<TerrainObject[]>([]);
  const flyoversRef = useRef<Flyover[]>([]);
  const terraformRef = useRef<TerrainObject[]>([]);
  const missilesRef = useRef<Missile[]>([]);
  const lasersRef = useRef<LaserStrike[]>([]);
  const cratesRef = useRef<SupplyCrate[]>([]);
  const nextCrateTickRef = useRef(1500); // first drop ~25s in
  const smokesRef = useRef<SmokeZone[]>([]);
  const mapTypeRef = useRef(mapType);
  mapTypeRef.current = mapType;
  // The gold train (goldTrain.ts): sim state, in the checksum
  const trainOnRef = useRef(goldTrain);
  trainOnRef.current = goldTrain && gameMode !== 'flags';
  const trainRef = useRef<GoldTrain | null>(null);
  const nextTrainRef = useRef(TRAIN_FIRST_TICKS);
  // The forces of nature (forces.ts): sim state too, on a stream of their own
  const forcesOnRef = useRef(forces);
  forcesOnRef.current = forces;
  const forceRef = useRef<Force | null>(null);
  const nextForceRef = useRef(FORCE_FIRST);
  const forceRngRef = useRef<Rng | null>(null);
  if (forceRngRef.current === null) forceRngRef.current = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_FORCE));
  // The flags as depots (depots.ts), top to bottom. Sim state
  const depotsOnRef = useRef(false);
  depotsOnRef.current = depots && !flagBattle(gameMode);
  const depotsRef = useRef<Depot[]>([]);
  const depotStatsRef = useRef({ [Team.WEST]: { came: 0, blown: 0 }, [Team.EAST]: { came: 0, blown: 0 } });
  // Chain reactions (wildfire.ts): the wind, and what is burning this tick. Sim state, on a stream of its own
  const fireRngRef = useRef<Rng | null>(null);
  const windRef = useRef<Wind>({ dir: 0, force: 0 });
  // Once, and not as an argument to useRef: that is evaluated with every render, and would draw from the stream each time
  if (fireRngRef.current === null) { fireRngRef.current = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_FIRE)); windRef.current = rollWind(fireRngRef.current); }
  const firesRef = useRef<TerrainObject[]>([]);
  const fireSaidRef = useRef(-1e9); // the tick the feed last spoke of one
  const forceStatsRef = useRef({ came: 0, blows: 0, hit: 0, killed: { [Team.WEST]: 0, [Team.EAST]: 0 } }); // __ewDebug only
  // The landmark (landmarks.ts): sim state, on a stream of its own. Null on a map without one, and on Winter, where it is the ice
  const landmarksOnRef = useRef(landmarks);
  landmarksOnRef.current = landmarks && gameMode !== 'flags';
  const landmarkRef = useRef<Landmark | null>(null);
  const landmarkRngRef = useRef<Rng | null>(null);
  const landmarkStatsRef = useRef({ hit: 0, killed: { [Team.WEST]: 0, [Team.EAST]: 0 }, holes: 0 }); // __ewDebug only
  const throesRef = useRef<Throes[]>([]); // bosses that are done for (bosses.ts)
  const railRef = useRef<Rail | null>(null);
  // The river nobody fords, lava or a chasm, segment by segment (one every 20 px from y -400, as addChannel lays them)
  const gulfRef = useRef<TerrainObject[]>([]);
  // @lat: [[lat.md/map-system#Map system#The lava river]]
  // @lat: [[lat.md/map-system#Map system#The chasm on the Moon]]
  const inGulf = (x: number, y: number) => {
    const s = gulfRef.current[Math.round((y + 400) / 20)];
    return !!s && Math.abs(s.x - x) < s.width! / 2 && !terrainRef.current.some(b => b.type === 'bridge' && b.state !== 'broken' &&
      Math.abs(y - b.y) < (b.height || 40) / 2 && Math.abs(x - b.x) < (b.width || 60) / 2 + 10);
  };
  // Open water at that point, with no bridge over it: whoever is there stands in it
  const wetAt = (x: number, y: number) => terrainRef.current.find(s => s.type === 'river' && !s.frozen && !s.lava && !s.chasm && Math.abs(s.y - y) <= 11 && Math.abs(s.x - x) < s.width! / 2) &&
    !terrainRef.current.some(b => b.type === 'bridge' && b.state !== 'broken' && Math.abs(y - b.y) < (b.height || 40) / 2 && Math.abs(x - b.x) < (b.width || 60) / 2);
  const meteorsRef = useRef<Meteor[]>([]); // on their way down (lunar.ts)
  const trainStatsRef = useRef({ runs: 0, derailed: 0, crushed: 0, robbed: { [Team.WEST]: 0, [Team.EAST]: 0 } }); // __ewDebug only
  // Armed C4 satchels in the field (engineer ability) — fuse counts down in ticks
  const c4Ref = useRef<{ id: string, team: Team, x: number, y: number, fuse: number, ownerId: string }[]>([]);
  // Craters live in terrainRef (cover-seek finds them there) but are mirrored
  // here so the per-unit wallow check stays O(craters), not O(terrain)
  const cratersRef = useRef<TerrainObject[]>([]);

  // ── Fog of war ────────────────────────────────────────────────────────────
  // One coarse visibility layer per team (0 hidden / 1 explored / 2 visible),
  // restamped every few ticks from unit vision discs. A team's own half starts
  // explored — you know your own ground, you just can't see movement on it.
  const fogOnRef = useRef(!!fogOfWar);
  useEffect(() => { fogOnRef.current = !!fogOfWar; }, [fogOfWar]);
  // Asymmetric doctrine mode (mirrored is the default and the harness baseline)
  const asymOnRef = useRef(!!asymmetry);
  useEffect(() => { asymOnRef.current = !!asymmetry; }, [asymmetry]);
  // Campaign roster locks per team (empty = everything allowed)
  // War Cards. Hands and deals are sim state (checksummed); the mods are what
  // the owned cards add up to, recomputed on each play.
  const cardsOnRef = useRef(!!warCards);
  cardsOnRef.current = !!warCards;
  const assaultByRef = useRef(assaultBy);
  assaultByRef.current = assaultBy;
  // The computer's assaults, one state a side (a human's stays idle)
  const assaultRef = useRef<Record<Team, Assault>>({ [Team.WEST]: idle(0), [Team.EAST]: idle(0) });
  // What a commander is saving for, and until when he bothers. Hard looks into the
  // shop so often that it never had more than small change: it put three times
  // Normal's extra income into riflemen, 67 a minute, bought no more tanks than
  // Normal and beat it in 39 of 84 matches. Making up its mind first: 52 of 84.
  const savingRef = useRef<Record<Team, { type: UnitType, until: number } | null>>({ [Team.WEST]: null, [Team.EAST]: null });
  const counterRulesRef = useRef(counterRules);
  counterRulesRef.current = counterRules && !flagBattle(gameMode);
  const cardsRef = useRef<Record<Team, { owned: CardId[]; offer: { stage: number; ids: CardId[]; at: number; tick: number; until?: number } | null }>>({
    [Team.WEST]: { owned: [], offer: null }, [Team.EAST]: { owned: [], offer: null },
  });
  const cardModsRef = useRef<Record<Team, CardMods>>({ [Team.WEST]: cardMods([]), [Team.EAST]: cardMods([]) });
  const cardStageRef = useRef(0);       // deals opened so far
  const woeStageRef = useRef(0);        // and hard choices
  const cardDealTickRef = useRef(-1e9); // tick the last one of either opened
  const cardClockRef = useRef({         // next run of the repeating legends
    [Team.WEST]: { fortress: 0, rain: 0, militia: 0, spotted: 0, mine: 0, desert: 0 }, [Team.EAST]: { fortress: 0, rain: 0, militia: 0, spotted: 0, mine: 0, desert: 0 },
  });

  // Roster locks: a campaign's or a daily's, and what this battlefield has no use for
  const banned = useMemo(() => {
    const lock = (t: Team) => [...(bannedUnits?.[t] ?? []), ...uselessOn(mapType)];
    return { [Team.WEST]: lock(Team.WEST), [Team.EAST]: lock(Team.EAST) };
  }, [bannedUnits, mapType]);
  const bannedRef = useRef(banned);
  bannedRef.current = banned;
  const fogRef = useRef<Record<Team, Uint8Array>>((() => {
    const make = (team: Team) => {
      const g = new Uint8Array(FOW_W * FOW_H);
      for (let cy = 0; cy < FOW_H; cy++)
        for (let cx = 0; cx < FOW_W; cx++)
          if (team === Team.WEST ? cx < FOW_W / 2 : cx >= FOW_W / 2) g[cy * FOW_W + cx] = 1;
      return g;
    };
    return { [Team.WEST]: make(Team.WEST), [Team.EAST]: make(Team.EAST) };
  })());
  const fogCellState = (team: Team, x: number, y: number): number => {
    const cx = Math.max(0, Math.min(FOW_W - 1, (x / FOW_CELL) | 0));
    const cy = Math.max(0, Math.min(FOW_H - 1, (y / FOW_CELL) | 0));
    return fogRef.current[team][cy * FOW_W + cx];
  };
  // The one visibility question everything asks. With fog off it's always yes.
  const fogVisibleTo = (team: Team, x: number, y: number): boolean =>
    !fogOnRef.current || fogCellState(team, x, y) === 2;
  // @lat: [[lat.md/combat#Combat#Fog of war]]
  // What the human viewer may see — the single choke point feeding BOTH the
  // React snapshot (HUD/minimap) and the 3D scene, so nothing leaks around it.
  const fogFilterUnits = (): Unit[] => {
    if (!fogOnRef.current || !humanTeam) return unitsRef.current;
    return unitsRef.current.filter(u => u.team === humanTeam || fogVisibleTo(humanTeam, u.position.x, u.position.y));
  };
  // A flag the enemy carries, or that lies about, is seen where it is seen
  const seenBanners = (): Banner[] => !fogOnRef.current || !humanTeam ? bannersRef.current
    : bannersRef.current.filter(b => stateOfBanner(b) === 'home' || (!!b.carrier && b.team !== humanTeam) || fogVisibleTo(humanTeam, b.x, b.y));
  const SMOKE_LIFE = 780; // ~13s of concealment
  const ENTRENCH_TICKS = 360; // ~6s stationary under 'hold' orders to dig in
  // Battle-event feed shown in the HUD; new array identity per emit so React sees the change
  const eventsRef = useRef<GameEvent[]>([]);
  // Colorblind flag for tick-side FX colors (the tick reads refs, not props)
  const cbRef = useRef(cb);
  cbRef.current = cb;
  // @lat: [[lat.md/game-loop#Game loop#Events and callouts]]
  const pushEvent = (kind: GameEvent['kind'], text: string, team?: Team) => {
    eventsRef.current = [...eventsRef.current.slice(-7), { id: generateId(), time: Date.now(), kind, text, team }];
  };
  const teamName = (t: Team) => t === Team.WEST ? 'West' : 'East';

  // Callouts: the headline line under the scoreboard. A bigger moment replaces
  // a smaller one; a smaller one never cuts a fresh bigger one off.
  const calloutRef = useRef<Callout | undefined>(undefined);
  const callout = (tier: Callout['tier'], title: string, sub?: string, team?: Team) => {
    const cur = calloutRef.current;
    if (cur && cur.tier > tier && simNow() - cur.at < 2000) return;
    calloutRef.current = { id: (cur?.id ?? 0) + 1, title, sub, team, tier, at: simNow() };
    soundService.playCalloutSound(tier);
  };
  // Cues: what just happened, for the enemy commander's radio (commanders.ts).
  // Presentation only, like callouts: nothing in the sim reads them.
  const cuesRef = useRef<Cue[]>([]);
  const cue = (key: CueKey, team?: Team) => {
    cuesRef.current = [...cuesRef.current.slice(-5), { id: (cuesRef.current[cuesRef.current.length - 1]?.id ?? 0) + 1, key, team }];
  };
  // Kill ticks per side inside the streak window, the tier already announced
  // for the running streak, and the best streak of the match.
  const streakRef = useRef({
    [Team.WEST]: { ticks: [] as number[], tier: 0, best: 0 },
    [Team.EAST]: { ticks: [] as number[], tier: 0, best: 0 },
  });
  const firstBloodRef = useRef(false);
  const creditStreak = (team: Team, victim: UnitType) => {
    const s = streakRef.current[team];
    const now = tickCountRef.current;
    s.ticks = s.ticks.filter(t => now - t < STREAK_WINDOW_TICKS);
    if (s.ticks.length < STREAK_TIERS[0].kills) s.tier = 0; // the last streak has cooled off
    s.ticks.push(now);
    const n = s.ticks.length;
    s.best = Math.max(s.best, n);
    if (!firstBloodRef.current) {
      firstBloodRef.current = true;
      callout(0, 'First blood', `${teamName(team)} draws it: ${unitLabel(victim)}`, team);
    }
    let tier = 0;
    STREAK_TIERS.forEach((row, i) => { if (n >= row.kills) tier = i + 1; });
    // Same tier, higher count: refresh the number without replaying the slam
    if (tier > 0 && tier === s.tier && calloutRef.current?.team === team && calloutRef.current.tier === tier) {
      calloutRef.current = { ...calloutRef.current, sub: `${teamName(team)}: ${n} kills` };
    }
    if (tier > s.tier) {
      s.tier = tier;
      callout(tier as Callout['tier'], STREAK_TIERS[tier - 1].title, `${teamName(team)}: ${n} kills`, team);
      if (tier >= 2) { shakeRef.current = Math.max(shakeRef.current, tier); cue('streak', team); }
    }
  };
  const unitLabel = (t: UnitType) =>
    t === UnitType.ANTI_AIR ? 'Anti-Air' : t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' ');
  const LASER_DESIGNATE = 55; // red targeting beam before the real one fires
  const LASER_LIFE = 235;     // designate + ~3s burn
  const flashOpacity = useRef(0);
  const shakeRef = useRef(0); // camera shake magnitude, decays in GameScene
  const shockRef = useRef(0); // shell-shock post-processing weight (0..1), decays in GameScene
  const weatherRef = useRef<'clear' | 'rain' | 'snow' | 'fog' | 'storm'>('clear');
  const weatherTimerRef = useRef(10000); // sim-ms — first roll ~10s of sim time in
  // Pre-rolled upcoming weather so the HUD can warn the player ahead of time
  const nextWeatherRef = useRef<'clear' | 'rain' | 'snow' | 'fog' | 'storm'>(rollNextWeather(mapType, mulberry32(deriveSeed(simSeedRef.current, DOMAIN_WEATHER0))()));
  const CAPTURE_TICKS = 300; // ~5s of uncontested presence to flip
  // @lat: [[lat.md/game-loop#Game loop#Capture points and income]]
  const captureRef = useRef<CapturePoint>({
    x: CANVAS_WIDTH / 2,
    y: HORIZON_Y + (CANVAS_HEIGHT - HORIZON_Y) / 2,
    radius: 60,
    owner: null,
    progress: 0,
  });
  // Flank posts: smaller income bonuses on the top/bottom lanes, placed
  // point-symmetric about the center so neither side gets a shorter walk
  const flankCapsRef = useRef<CapturePoint[]>([
    { x: 310, y: HORIZON_Y + 62, radius: 42, owner: null, progress: 0, bonus: 0.12 },
    { x: 490, y: CANVAS_HEIGHT - 62, radius: 42, owner: null, progress: 0, bonus: 0.12 },
  ]);
  // Goldmines: extra income for whoever holds the dig. Same CapturePoint
  // machinery, richer bonus, own visuals. These are the initial/fallback
  // positions — the terrain effect RESEEDS them per map (see below) so a dig
  // never lands in a river; the fixed diagonal is only the cramped-map fallback.
  const goldMinesRef = useRef<CapturePoint[]>([
    { x: 310, y: CANVAS_HEIGHT - 84, radius: 40, owner: null, progress: 0, bonus: GOLDMINE_BONUS },
    { x: 490, y: HORIZON_Y + 84, radius: 40, owner: null, progress: 0, bonus: GOLDMINE_BONUS },
  ]);
  // Flags: a 3×3 spread of flags REPLACES the income points in that
  // mode (bonus 0 — flags pay nothing, they ARE the win). An uncontested unit
  // on a flag seizes it INSTANTLY; most flags at the clock wins, ties go to
  // overtime. Point-symmetric layout so neither side starts closer.
  // Set out by the terrain effect, not here: this mounts behind the menu, before
  // anybody has picked a mode. Built here, a battle for the flags that was chosen
  // in the menu had none, stood at 0-0 when the time was up, and never ended.
  const flagGridRef = useRef<CapturePoint[]>([]);
  const flagsOvertimeRef = useRef(false); // the clock has run out on a tie, in either flag battle
  // Capture the Flag (ctf.ts): the two banners, and who has an errand to where. Sim state
  const bannersRef = useRef<Banner[]>([]);
  const questsRef = useRef<Map<string, Vector2D>>(new Map());
  const bannerStatsRef = useRef({ taken: 0, dropped: 0, returned: 0, lapsed: 0, scored: 0 }); // __ewDebug only
  const cpuTimerRef = useRef({ [Team.WEST]: 0, [Team.EAST]: 0 });
  // The commander a lone human fights: nobody in hotseat, spectate or online
  const foe = (): GameState['foe'] => cpuRef.current.teams.length === 1 ? { team: cpuRef.current.teams[0], persona: cpuRef.current.persona, start: simSeedRef.current % 7 } : undefined;
  // Persona resolves once per mount so 'random' picks one commander for the
  // whole match (GameCanvas remounts per battle via App's gameKey)
  const cpuRef = useRef<{ teams: Team[], difficulty: CpuDifficulty, persona: CpuPersonaId }>({
    teams: cpuTeams, difficulty: cpuDifficulty,
    persona: cpuPersona && cpuPersona !== 'random'
      ? cpuPersona
      : CPU_PERSONA_IDS[1 + Math.floor(mulberry32(deriveSeed(simSeedRef.current, DOMAIN_PERSONA))() * (CPU_PERSONA_IDS.length - 1))],
  });
  const speedRef = useRef<{ paused: boolean, speed: number }>({ paused, speed: gameSpeed });
  const statsRef = useRef({
    [Team.WEST]: { built: 0, lost: 0 },
    [Team.EAST]: { built: 0, lost: 0 },
  });
  // Each side's hero: the single unit with the most kills this match, kept
  // after it dies so the victory screen can name the fallen.
  type Hero = { id: string, type: UnitType, kills: number, veterancy: number, alive: boolean };
  // @lat: [[lat.md/game-loop#Game loop#Veterancy and heroes]]
  const heroRef = useRef<Record<Team, Hero | null>>({ [Team.WEST]: null, [Team.EAST]: null });
  // Balance telemetry: per-team, per-unit-type counters (kills, value of kills, losses, spawns)
  const typeStatsRef = useRef<Record<Team, { kills: Record<string, number>, killValue: Record<string, number>, lost: Record<string, number>, spawned: Record<string, number> }>>({
    [Team.WEST]: { kills: {}, killValue: {}, lost: {}, spawned: {} },
    [Team.EAST]: { kills: {}, killValue: {}, lost: {}, spawned: {} },
  });
  const matchStartRef = useRef(Date.now());
  // Time fought: what the scoreboard clock shows, so a pause does not count
  const playedSec = () => Math.round(tickCountRef.current / (60 * GAME_TEMPO));
  // Score-over-time samples for the victory-screen timeline (one every ~5s)
  const scoreHistoryRef = useRef<{ t: number, w: number, e: number }[]>([]);
  // A special operation: the script's own state, and what it last said. Local
  // play only, so not in the checksum.
  const opRef = useRef<{ op: Operation, run: Run, gone: Sight['gone'], seen: number, standing: Standing, next: number | null, over: OpVerdict | null, sortie?: boolean } | null>(
    operation ? { op: operation, run: newRun(), gone: [], seen: 0, standing: { done: 0, note: operation.goal }, next: null, over: null } : null);
  const wholeBase = operation?.line ?? BASE_HP; // what the player's headquarters starts with
  const baseHPRef = useRef({ [Team.WEST]: operation?.lineNow ?? wholeBase, [Team.EAST]: BASE_HP });
  // The Long March: whoever crossed the far edge has gone ahead, and is there again in the next battle
  const aheadRef = useRef<Veteran[]>([]);
  /** Everybody of the West's who can march on when the battle is over */
  // @lat: [[lat.md/modes#Modes#The Long March]]
  const column = (): Veteran[] => {
    const here = unitsRef.current.filter(u => u.team === Team.WEST && u.health > 0 && !u.colossus);
    const housed = terrainRef.current.flatMap(b => b.occupant === Team.WEST ? b.garrisonUnits ?? [] : []);
    return [...aheadRef.current, ...[...here, ...here.flatMap(u => u.passengers ?? []), ...housed].map(u => ({ type: u.type, kills: u.kills ?? 0 }))].filter(v => canMarch(v.type));
  };
  const gameModeRef = useRef<GameMode>(gameMode);
  useEffect(() => { gameModeRef.current = gameMode; }, [gameMode]);
  const stancesRef = useRef<Record<Team, Stance>>(stances);
  useEffect(() => {
    // Stance changes are sim input — they ride the tick-stamped pipeline like
    // every other command. Per-team diff so online clients never write the
    // other side's stance (execInput also shields CPU-steered stances).
    ([Team.WEST, Team.EAST] as Team[]).forEach(t => {
      if (stances[t] !== stancesRef.current[t]) scheduleInput({ kind: 'stance', team: t, stance: stances[t] });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stances]);

  // Double-click detection for own-unit selection (expand to all of a type)
  const lastUnitClickRef = useRef<{ id: string, time: number }>({ id: '', time: 0 });

  // @lat: [[lat.md/units#Units#Driving a unit by hand]]
  // Taking the wheel (wheel.ts). helmRef is sim state; markRef (who the crosshair
  // is on) and hitsRef (hit markers) are only drawn.
  const helmRef = useRef<Record<Team, Helm>>({ [Team.WEST]: newHelm(), [Team.EAST]: newHelm() });
  const wheelKillsRef = useRef<Record<Team, number>>({ [Team.WEST]: 0, [Team.EAST]: 0 }); // the whole battle's, for the record and the sergeant; nothing in the sim reads it
  const markRef = useRef<Record<Team, string | null>>({ [Team.WEST]: null, [Team.EAST]: null });
  const hitsRef = useRef(0);
  const chaseRef = useRef<Chase | null>(null);

  // Focus fire: clicking an enemy unit makes your side prioritize it for a few seconds
  const focusRef = useRef<Record<Team, { targetId: string | null, until: number }>>({
    [Team.WEST]: { targetId: null, until: 0 },
    [Team.EAST]: { targetId: null, until: 0 },
  });

  // Drag-select: the side you actually command (spectator matches have none)
  // Online: the side THIS client commands. Local: the (first) non-CPU side.
  const humanTeam = localTeam ?? (([Team.WEST, Team.EAST] as Team[]).find(t => !cpuTeams.includes(t)) ?? null);
  const [marquee, setMarquee] = useState<Marquee>(null);
  // Releasing a marquee also lands as a click on open ground, and that click
  // clears the selection we just made. Swallow exactly one click after a drag —
  // a time window is no good, because R3F dispatches the click on the next frame
  // and a slow frame can be hundreds of milliseconds wide. The flag is re-armed
  // by the drag and cleared by the next press, so it can never eat a stray click.
  const swallowClickRef = useRef(false);
  const handleBoxSelect = useCallback((team: Team, ids: string[]) => {
    swallowClickRef.current = true;
    onSelectUnits?.(team, ids);
    if (ids.length) soundService.playSpawnSound(team === Team.EAST);
  }, [onSelectUnits]);
  const handleDragStart = useCallback(() => { swallowClickRef.current = false; }, []);
  // Where the pointer last went down on the battlefield. A soldier covers about
  // ten pixels in the opening view: whoever clicks right beside him means him,
  // not the grass. A strike still goes where it is aimed.
  const pressRef = useRef({ x: 0, y: 0, slack: 16 });
  // @lat: [[lat.md/interface#Interface#Selecting and clicking]]
  const handleCanvasClickGuarded = useCallback((x: number, y: number) => {
    if (swallowClickRef.current) { swallowClickRef.current = false; return; }
    const { x: px, y: py, slack } = pressRef.current;
    const meant = targetingInfo ? null : camApiRef.current?.unitNear(px, py, slack);
    if (meant) handleUnitClickRef.current(meant); else onCanvasClick(x, y);
  }, [onCanvasClick, targetingInfo]);

  // A click on the landmark, or on its button: my guns onto it, or off it again
  const markLandmark = (team: Team) => scheduleInput({ kind: 'focus', team, targetId: LANDMARK_ID });
  const handleLandmark = (x: number, y: number) => {
    if (swallowClickRef.current) { swallowClickRef.current = false; return; }
    if (targetingInfo) { onCanvasClick(x, y); return; }
    const meant = camApiRef.current?.unitNear(pressRef.current.x, pressRef.current.y, pressRef.current.slack);
    if (meant) { handleUnitClickRef.current(meant); return; } // a man in front of it
    if (humanTeam) markLandmark(humanTeam); // two at one screen use the buttons
  };

  const handleUnitClick = (clicked: Unit) => {
    // Strike targeting takes priority — drop the strike on the clicked unit
    if (targetingInfo) { onCanvasClick(clicked.position.x, clicked.position.y); return; }
    if (clicked.type === UnitType.MINE_PERSONAL || clicked.type === UnitType.MINE_TANK || clicked.type === UnitType.NAPALM) {
      onCanvasClick(clicked.position.x, clicked.position.y); return;
    }
    // Clicking one of your own units selects it (whole squad for squad-spawned
    // infantry). A quick second click on the same unit expands the selection
    // to every unit of that type on your team. Online, "own" means the local
    // side — both teams are human, but only one is yours to select.
    if (localTeam ? clicked.team === localTeam : !cpuTeams.includes(clicked.team)) {
      const now = Date.now();
      const last = lastUnitClickRef.current;
      const isDouble = last.id === clicked.id && now - last.time < 400;
      lastUnitClickRef.current = { id: clicked.id, time: now };

      const selectable = (u: Unit) => u.team === clicked.team && u.health > 0 && !u.boarded &&
        u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM;
      const ids = isDouble
        ? unitsRef.current.filter(u => selectable(u) && u.type === clicked.type).map(u => u.id)
        : unitsRef.current.filter(u => selectable(u) && (u.id === clicked.id || (!!clicked.squadId && u.squadId === clicked.squadId))).map(u => u.id);
      onSelectUnits?.(clicked.team, ids);
      soundService.playSpawnSound(clicked.team === Team.EAST);
      return;
    }
    const focuser = clicked.team === Team.WEST ? Team.EAST : Team.WEST;
    if (localTeam ? focuser !== localTeam : cpuTeams.includes(focuser)) return; // only your own army takes the order
    // Focus fire changes targeting = sim state, so the click is a command —
    // it must land on the same tick on both lockstep clients.
    scheduleInput({ kind: 'focus', team: focuser, targetId: clicked.id });
    soundService.playHitSound();
  };
  // Latest click handler for the tick closure's test hook (headless runs
  // can't raycast-click 3D unit meshes reliably)
  const handleUnitClickRef = useRef(handleUnitClick);
  handleUnitClickRef.current = handleUnitClick;

  useEffect(() => {
    cpuRef.current = {
      // `?spectate&script`: nobody commands the West, scripts/strategy-harness.cjs does
      teams: SCRIPTED ? cpuTeams.filter(t => t !== Team.WEST) : cpuTeams, difficulty: cpuDifficulty,
      // keep the mount-resolved commander unless an explicit one is chosen
      persona: cpuPersona && cpuPersona !== 'random' ? cpuPersona : cpuRef.current.persona,
    };
  }, [cpuTeams, cpuDifficulty, cpuPersona]);
  useEffect(() => { speedRef.current = { paused, speed: gameSpeed }; }, [paused, gameSpeed]);
  // @lat: [[lat.md/game-loop#Game loop#Behind the menu]]
  const heldRef = useRef(!!held);
  const heldFramesRef = useRef(0);
  useEffect(() => {
    heldRef.current = !!held;
    if (!held) matchStartRef.current = Date.now(); // menu time is not match time
  }, [held]);

  // End-of-game audio: fanfare when a human side wins (or in spectate),
  // a somber sting when the CPU takes it. Both stop the battle music.
  useEffect(() => {
    if (!gameOver) return;
    soundService.setRotorLoop(false);
    soundService.setRain(0);
    // Close the timeline with the final standings (a battle for the flags charts its tallies)
    const hp = gameModeRef.current === 'basehp';
    const stand = (t: Team) => gameModeRef.current === 'flags'
      ? flagGridRef.current.filter(f => f.owner === t).length
      : hp ? baseHPRef.current[t] : scoreRef.current[t];
    scoreHistoryRef.current.push({
      t: simNow(),
      w: stand(Team.WEST),
      e: stand(Team.EAST),
    });
    const humanWon = !cpuRef.current.teams.includes(gameOver);
    if (humanWon && challengeId && cpuRef.current.teams.length === 1) onChallengeWon?.(challengeId, playedSec()); // time fought: a pause does not run the clock down
    const fought = playedSec();
    const human = localTeam ?? (cpuTeams.length === 1 ? (cpuTeams[0] === Team.WEST ? Team.EAST : Team.WEST) : null);
    let report: BattleReport | null = null;
    if (human) {
      const foe = human === Team.WEST ? Team.EAST : Team.WEST;
      const mode = gameModeRef.current;
      const whole = mode === 'flags' ? flagGridRef.current.length || 9 : mode === 'ctf' ? CTF.wins : mode === 'basehp' ? wholeBase : WIN_SCORE;
      report = {
        won: gameOver === human, map: mapType, mode,
        durSec: fought,
        shutout: mode === 'basehp' ? baseHPRef.current[human] >= wholeBase : scoreRef.current[foe] === 0,
        worstDeficit: opRef.current ? 0 : Math.max(0, ...scoreHistoryRef.current.map(s => (human === Team.WEST ? s.e - s.w : s.w - s.e) / whole)),
        kills: Object.values(typeStatsRef.current[human].kills).reduce((n, k) => n + k, 0),
        bestStreak: streakRef.current[human].best,
        heroKills: heroRef.current[human]?.kills ?? 0,
        wheelKills: wheelKillsRef.current[human],
        foeProgress: mode === 'flags' ? stand(foe) / whole : winProgress(foe),
        ...(opRef.current ? { op: { stars: opRef.current.over?.stars ?? 0, why: opRef.current.over?.why ?? 'The headquarters has fallen', ...(opRef.current.op.endless ? { wave: opRef.current.run.wave } : {}),
          ...(opRef.current.op.march ? { march: { line: baseHPRef.current[Team.WEST], cash: moneyRef.current[Team.WEST], army: column(), gear: upgradesRef.current[Team.WEST] } } : {}) } } : {}),
      };
    }
    onGameOver?.(gameOver, fought, report);
    // Record the result for the splash screen's Recent Battles panel
    try {
      const rec = {
        when: Date.now(),
        map: mapType,
        mode: gameModeRef.current,
        winner: gameOver,
        w: stand(Team.WEST),
        e: stand(Team.EAST),
        dur: fought,
        spectate: cpuRef.current.teams.length === 2,
        ...(operation ? { op: operation.name, how: operation.endless ? `wave ${opRef.current!.run.wave}` : gameOver === Team.WEST ? 'won' : 'lost' } : {}),
      };
      const hist = JSON.parse(localStorage.getItem('ewv-history') || '[]');
      hist.unshift(rec);
      localStorage.setItem('ewv-history', JSON.stringify(hist.slice(0, 10)));
    } catch { /* ignore */ }
  }, [gameOver]);

  // The end of a battle: the losing headquarters goes up, and only then does the
  // end screen come. The sim has stopped by now, so this loop is all that moves
  // the particles. Any key or click skips it.
  const [ended, setEnded] = useState(false);
  // Did whoever sits at this screen lose? In hotseat and spectate there is nobody to ask
  const iLost = !!gameOver && (localTeam ? gameOver !== localTeam : cpuTeams.length === 1 && gameOver === cpuTeams[0]);
  // An order that failed on time or on trucks leaves the headquarters standing: nothing to blow up
  const stillStands = !!gameOver && !!operation && gameOver === Team.EAST && baseHPRef.current[Team.WEST] > 0;
  useEffect(() => {
    if (!gameOver || ended) return;
    const lost = gameOver === Team.WEST ? Team.EAST : Team.WEST;
    if (stillStands) { setEnded(true); return; }
    if (document.hidden) { hqRef.current[lost] = 4; setEnded(true); return; }
    for (const u of unitsRef.current) u.vel = { x: 0, y: 0 }; // nobody runs on the spot
    const blasts = [[350, 1], [750, 1], [1200, 4], [1600, 2], [2050, 1], [2600, 1]];
    const t0 = performance.now();
    let last = t0, raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      while (blasts.length && now - t0 >= blasts[0][0]) {
        const power = blasts.shift()![1];
        if (power === 4) hqRef.current[lost] = 4;
        hqBlast(lost, power);
      }
      for (let n = Math.min(12, Math.round((now - last) * 0.06 * GAME_TEMPO)); n > 0; n--) stepParticles();
      last = now;
      setFrame(f => f + 1);
    };
    raf = requestAnimationFrame(frame);
    const over = () => { hqRef.current[lost] = 4; setEnded(true); };
    const skip = (e: Event) => { if (performance.now() - t0 > 900 && !(e as KeyboardEvent).repeat) over(); };
    const t = setTimeout(over, FINALE_MS);
    window.addEventListener('keydown', skip); window.addEventListener('pointerdown', skip);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip); };
  }, [gameOver, ended]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ended) return;
    if (iLost) soundService.playDefeatSound();
    else soundService.playVictorySound();
    onEnded?.(gameOver!);
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { soundService.setAirless(airless(mapType)); return () => soundService.setAirless(false); }, [mapType]);

  // Rotor ambience while any helicopter is fielded (single shared loop)
  useEffect(() => {
    const id = window.setInterval(() => {
      const heliUp = !gameOverRef.current && !speedRef.current.paused &&
        unitsRef.current.some(u => u.type === UnitType.HELICOPTER && !u.boarded);
      soundService.setRotorLoop(heliUp);
      const w = gameOverRef.current || heldRef.current || speedRef.current.paused || airless(mapTypeRef.current) ? 'clear' : weatherRef.current;
      soundService.setRain(w === 'storm' ? 1 : w === 'rain' ? 0.6 : 0);
    }, 1000);
    return () => { window.clearInterval(id); soundService.setRotorLoop(false); soundService.setRain(0); };
  }, []);
  // Latest selection callback for use inside the stale tick closure (debug hook)
  const onSelectUnitsRef = useRef(onSelectUnits);
  useEffect(() => { onSelectUnitsRef.current = onSelectUnits; }, [onSelectUnits]);

  // On-screen camera buttons: GameScene hands us an imperative zoom/pan/reset
  // API; holding a button repeats its action for smooth motion.
  const camApiRef = useRef<CamApi | null>(null);
  const handleCameraApi = useCallback((api: CamApi) => { camApiRef.current = api; }, []);
  const camHoldRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const camHoldStop = () => { if (camHoldRef.current) { clearInterval(camHoldRef.current); camHoldRef.current = null; } };
  const camHoldStart = (fn: () => void, repeat = true) => {
    fn();
    camHoldStop();
    if (repeat) camHoldRef.current = setInterval(fn, 40);
  };

  // ── The driver's seat ─────────────────────────────────────────────────────
  // `seat` is this screen's view of it: which side's unit is being driven here.
  const [seat, setSeat] = useState<Team | null>(null);
  const seatRef = useRef<Team | null>(null);
  const drivenRef = useRef<string | null>(null);
  const sitDown = (team: Team | null) => { seatRef.current = team; setSeat(team); onSeat?.(team); };
  const mount = (team: Team, u: Unit) => {
    const old = chaseRef.current;
    chaseRef.current = { id: u.id, yaw: old?.yaw ?? (team === Team.WEST ? 0 : Math.PI), pitch: old?.pitch ?? 0.17, hit: null, blast: 0, red: false, kick: 0 };
    drivenRef.current = u.id;
    scheduleInput({ kind: 'wheel', team, id: u.id });
    soundService.playSpawnSound(team === Team.EAST);
    if (seatRef.current !== team) sitDown(team);
  };
  /** Climb into one of these units, or into the best one at the front. */
  const takeWheel = (team: Team, ids?: string[]) => {
    if (gameOver || heldRef.current || (localTeam ? team !== localTeam : cpuTeams.includes(team))) return;
    const picked = ids?.length ? unitsRef.current.filter(u => ids.includes(u.id)) : unitsRef.current;
    const u = pickSeat(picked, team, simNow());
    if (u) mount(team, u);
  };
  const takeWheelRef = useRef(takeWheel);
  takeWheelRef.current = takeWheel;
  const nextWheel = () => {
    const team = seatRef.current;
    if (!team) return;
    const from = helmRef.current[team].id;
    const u = from ? nextSeat(unitsRef.current, team, simNow(), from) : pickSeat(unitsRef.current, team, simNow(), drivenRef.current);
    if (u && u.id !== from) mount(team, u);
  };
  const getOut = () => {
    if (!seatRef.current) return;
    scheduleInput({ kind: 'wheel', team: seatRef.current, id: null });
    chaseRef.current = null;
    sitDown(null);
  };
  const seatView = (): SeatView => {
    const team = seatRef.current ?? Team.WEST, helm = helmRef.current[team];
    const unit = helm.id ? unitsRef.current.find(u => u.id === helm.id) ?? null : null;
    return { unit, kills: helm.kills, hits: hitsRef.current, marked: !!markRef.current[team], aimed: !!unit && HAND_AIMED.has(unit.type), tick: tickCountRef.current };
  };
  useEffect(() => { if (gameOver) getOut(); }, [gameOver]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectedRef = useRef(selectedIds);
  selectedRef.current = selectedIds;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || seatRef.current || (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))) return;
      const ids = selectedRef.current, own = ids?.length ? unitsRef.current.find(u => ids.includes(u.id)) : undefined;
      const team = own?.team ?? humanTeam;
      if (team) takeWheelRef.current(team, own ? ids : undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [humanTeam]);

  useEffect(() => {
    // Terrain must be identical on both lockstep clients: layout AND ids come
    // from a stream derived purely from the match seed, so an effect re-run
    // can't disturb the sim stream and ids stay stable for cross-client refs.
    let tid = 1;
    const gid = () => 't' + (tid++).toString(36);
    const trand = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_TERRAIN));
    // What the menu decides about the opening, and what the ground below asks about
    flagGridRef.current = gameMode !== 'flags' ? [] : [160, 400, 640].flatMap(x => [HORIZON_Y + 70, (HORIZON_Y + CANVAS_HEIGHT) / 2, CANVAS_HEIGHT - 70].map(y =>
      ({ x, y, radius: 38, owner: null, progress: 0, bonus: 0 })));
    bannersRef.current = gameMode === 'ctf' ? setOut() : [];
    if (tickCountRef.current === 0) nextWeatherRef.current = rollNextWeather(mapType, mulberry32(deriveSeed(simSeedRef.current, DOMAIN_WEATHER0))());
    const t: TerrainObject[] = [];

    // Helper: add a river channel, return its segments
    let river: { x: number; amp: number; freq: number; phase: number; width: number } | null = null;
    const addChannel = (cx: number, amp: number, freq: number, phase: number, width = 52): TerrainObject[] => {
      river = { x: cx, amp, freq, phase, width };
      const segs: TerrainObject[] = [];
      for (let y = -400; y < CANVAS_HEIGHT + 400; y += 20) {
        const x = cx + Math.sin(y * freq + phase) * amp;
        const s: TerrainObject = { id: gid(), x, y, type: 'river', size: 0, width, height: 22 };
        t.push(s); segs.push(s);
      }
      return segs;
    };

    // Helper: add a bridge snapped to channel at bridgeY
    const addBridge = (segs: TerrainObject[], by: number, w = 85): void => {
      const seg = segs.reduce((a, b) => Math.abs(a.y - by) < Math.abs(b.y - by) ? a : b);
      t.push({ id: gid(), x: seg.x, y: by, type: 'bridge', size: 0, width: w, height: 40 });
    };

    // Whoever looks for a bridge walks along the bank, 16 px off the water: no house may
    // stand in that lane, nor at the head of the bridge, or he treads on the spot there
    const BANK_LANE = 34;

    // The railway. On its own stream, so it leaves the rest of the map alone.
    const layRail = (options: (side: number) => Rail[]) => {
      const side = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_TRAIN))() < 0.5 ? 1 : -1;
      const poles = gameModeRef.current === 'flags' ? flagGridRef.current : [captureRef.current, ...flankCapsRef.current];
      const rail = pickRail(options(side), poles);
      railRef.current = rail;
      t.push({ id: gid(), x: rail.x, y: CANVAS_HEIGHT / 2, type: 'rail', size: 0, rail });
      return rail;
    };
    const offRail = (x: number, y: number, room: number) => !railRef.current || Math.abs(railX(railRef.current, y) - x) > room;
    railRef.current = null;
    gulfRef.current = [];

    // Helper: try placing a terrain object with rejection sampling
    const avoidCheck = (x: number, y: number, size: number, riverSegs: TerrainObject[], rBuf: number) => {
      if (t.some(o => {
        if (o.type === 'bridge' && Math.abs(o.x - x) < 55 && Math.abs(o.y - y) < 40) return true;
        if (o.type === 'hill' && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < size + o.size + 20) return true;
        if (o.type === 'building' && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < size + (o.size || 0) + 18) return true;
        return false;
      })) return true;
      return riverSegs.some(s => Math.abs(s.y - y) < rBuf && Math.abs(s.x - x) < rBuf);
    };

    const placeHills = (n: number, xMin: number, xMax: number, rSegs: TerrainObject[], rBuf = 90) => {
      for (let i = 0; i < n * 4; i++) {
        if (t.filter(o => o.type === 'hill').length >= n + (mapType === MapType.COUNTRYSIDE ? 0 : 0)) break;
        const x = xMin + trand() * (xMax - xMin);
        const y = HORIZON_Y + 40 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 80);
        const size = 65 + trand() * 45;
        if (!avoidCheck(x, y, size, rSegs, rBuf) && !t.some(o => o.type === 'hill' && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < 120))
          t.push({ id: gid(), x, y, type: 'hill', size });
      }
    };

    const placeTrees = (n: number, xMin: number, xMax: number, rSegs: TerrainObject[]) => {
      let placed = 0;
      for (let i = 0; i < n * 5 && placed < n; i++) {
        const x = xMin + trand() * (xMax - xMin);
        const y = HORIZON_Y + 20 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 40);
        if (!avoidCheck(x, y, 40, rSegs, 75) && !t.some(o => o.type === 'tree' && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < 62))
          { t.push({ id: gid(), x, y, type: 'tree', size: 40 + trand() * 28 }); placed++; }
      }
    };

    const placeRocks = (n: number, xMin: number, xMax: number, rSegs: TerrainObject[]) => {
      let placed = 0;
      for (let i = 0; i < n * 5 && placed < n; i++) {
        const x = xMin + trand() * (xMax - xMin);
        const y = HORIZON_Y + 10 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 20);
        if (!avoidCheck(x, y, 15, rSegs, 62) && !t.some(o => o.type === 'rock' && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < 42))
          { t.push({ id: gid(), x, y, type: 'rock', size: 10 + trand() * 18 }); placed++; }
      }
    };

    // @lat: [[lat.md/map-system#Map system#Terrain generation]]
    if (mapType === MapType.COUNTRYSIDE) {
      let rSegs: TerrainObject[] = [];
      if (trand() < 0.55) {
        const cx = CANVAS_WIDTH / 2 + (trand() - 0.5) * 180;
        rSegs = addChannel(cx, 30 + trand() * 40, 0.005 + trand() * 0.005, trand() * Math.PI * 2, 55);
        const span = CANVAS_HEIGHT - HORIZON_Y - 100;
        addBridge(rSegs, HORIZON_Y + 50 + span * 0.35 + (trand() - 0.5) * 30);
        addBridge(rSegs, HORIZON_Y + 50 + span * 0.70 + (trand() - 0.5) * 30);
      }
      placeHills(6, 100, CANVAS_WIDTH - 100, rSegs);
      placeTrees(18, 55, CANVAS_WIDTH - 55, rSegs);
      placeRocks(24, 40, CANVAS_WIDTH - 40, rSegs);

    } else if (mapType === MapType.URBAN) {
      const wallX = CANVAS_WIDTH / 2 + (trand() - 0.5) * 24;
      const wallSegs: TerrainObject[] = [];
      for (let y = -400; y < CANVAS_HEIGHT + 400; y += 20) {
        const s: TerrainObject = { id: gid(), x: wallX, y, type: 'river', size: 0, width: 40, height: 22 };
        t.push(s); wallSegs.push(s);
      }
      layRail(side => [56, -56].map(o => ({ x: wallX + side * o, amp: 0, freq: 0, phase: 0, swing: 0 })));
      const span = CANVAS_HEIGHT - HORIZON_Y - 130;
      t.push({ id: gid(), x: wallX, y: HORIZON_Y + 65 + span * 0.28 + (trand() - 0.5) * 18, type: 'bridge', size: 0, width: 85, height: 40 });
      t.push({ id: gid(), x: wallX, y: HORIZON_Y + 65 + span * 0.72 + (trand() - 0.5) * 18, type: 'bridge', size: 0, width: 85, height: 40 });
      // City blocks both sides. Kept a touch sparser and better-spaced than the
      // old grid: 13-a-side with tight gaps funnelled tanks into dead-ends and
      // wedged them (~11% of 3s windows went nowhere). Wider spacing leaves
      // driveable streets between blocks while still reading as a dense city.
      const placeBuilding = (xMin: number, xMax: number) => {
        for (let attempt = 0; attempt < 14; attempt++) {
          const x = xMin + trand() * (xMax - xMin);
          const y = HORIZON_Y + 22 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 44);
          const size = 18 + trand() * 22;
          if (Math.abs(x - wallX) - size * 1.3 < 20 + BANK_LANE) continue;
          if (!avoidCheck(x, y, size, wallSegs, 34) && offRail(x, y, size * 1.3 + 16) && !t.some(o => o.type === 'building' && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < size + (o.size || 0) + 84))
            { t.push({ id: gid(), x, y, type: 'building', size, width: size * 2.6, height: size * 2.0 }); return; }
        }
      };
      for (let i = 0; i < 10; i++) placeBuilding(22, wallX - 28);
      for (let i = 0; i < 10; i++) placeBuilding(wallX + 28, CANVAS_WIDTH - 22);
      // Rubble mounds (small hills = elevation bonus)
      placeHills(2, 35, wallX - 50, wallSegs, 40);
      placeHills(2, wallX + 50, CANVAS_WIDTH - 35, wallSegs, 40);

    } else if (mapType === MapType.DESERT) {
      const cx = CANVAS_WIDTH / 2 + (trand() - 0.5) * 110;
      const rSegs = addChannel(cx, 20 + trand() * 22, 0.004 + trand() * 0.003, trand() * Math.PI * 2, 48);
      const span = CANVAS_HEIGHT - HORIZON_Y - 100;
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.20 + (trand() - 0.5) * 20, 72);
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.55 + (trand() - 0.5) * 20, 72);
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.85 + (trand() - 0.5) * 20, 72);
      // Sand dunes (bigger hills), no trees
      placeHills(10, 55, CANVAS_WIDTH - 55, rSegs, 95);
      placeRocks(40, 30, CANVAS_WIDTH - 30, rSegs);

    } else if (mapType === MapType.ARCHIPELAGO) {
      // Wide sea straits — nearly straight, prominent channels
      const ch1x = 230 + trand() * 30;
      const ch2x = 540 + trand() * 30;
      const seaWidth = 120;
      const s1 = addChannel(ch1x, 3 + trand() * 4, 0.003, trand() * Math.PI * 2, seaWidth);
      const s2 = addChannel(ch2x, 3 + trand() * 4, 0.003, trand() * Math.PI * 2, seaWidth);
      const span = CANVAS_HEIGHT - HORIZON_Y - 120;
      addBridge(s1, HORIZON_Y + 60 + span * 0.28 + (trand() - 0.5) * 18, seaWidth + 10);
      addBridge(s1, HORIZON_Y + 60 + span * 0.72 + (trand() - 0.5) * 18, seaWidth + 10);
      addBridge(s2, HORIZON_Y + 60 + span * 0.32 + (trand() - 0.5) * 18, seaWidth + 10);
      addBridge(s2, HORIZON_Y + 60 + span * 0.68 + (trand() - 0.5) * 18, seaWidth + 10);
      const allR = [...s1, ...s2];
      // Trees and rocks on each island (staying clear of wide channels)
      placeTrees(5, 25, ch1x - seaWidth / 2 - 20, allR);
      placeTrees(7, ch1x + seaWidth / 2 + 20, ch2x - seaWidth / 2 - 20, allR);
      placeTrees(5, ch2x + seaWidth / 2 + 20, CANVAS_WIDTH - 25, allR);
      placeRocks(12, 25, CANVAS_WIDTH - 25, allR);
      placeHills(2, ch1x + seaWidth / 2 + 30, ch2x - seaWidth / 2 - 30, allR);

    } else if (mapType === MapType.WINTER) {
      // The frozen river is the map's identity, so it's always present (no
      // countryside-style coin flip). Infantry cross the ice anywhere — slowed
      // and in the open — while vehicles still funnel over the two bridges.
      const cx = CANVAS_WIDTH / 2 + (trand() - 0.5) * 160;
      const rSegs = addChannel(cx, 26 + trand() * 36, 0.005 + trand() * 0.004, trand() * Math.PI * 2, 58);
      rSegs.forEach(s => { s.frozen = true; });
      const span = CANVAS_HEIGHT - HORIZON_Y - 100;
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.30 + (trand() - 0.5) * 25);
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.72 + (trand() - 0.5) * 25);
      // Pine forest, snowdrifts (hills) and half-buried boulders
      placeHills(5, 90, CANVAS_WIDTH - 90, rSegs);
      placeTrees(20, 55, CANVAS_WIDTH - 55, rSegs);
      placeRocks(18, 40, CANVAS_WIDTH - 40, rSegs);

    } else if (mapType === MapType.VOLCANO) {
      // A river nobody fords, so the crossings are the battle. Two of the three
      // can be shot from under a column; the one in the middle grew there and
      // stays, so there is always a way over and always somebody holding it.
      const cx = CANVAS_WIDTH / 2 + (trand() - 0.5) * 120;
      const rSegs = addChannel(cx, 24 + trand() * 26, 0.006 + trand() * 0.004, trand() * Math.PI * 2, 46);
      rSegs.forEach(s => { s.lava = true; });
      gulfRef.current = rSegs;
      const span = CANVAS_HEIGHT - HORIZON_Y - 100;
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.14 + (trand() - 0.5) * 18, 78);
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.52 + (trand() - 0.5) * 24, 82);
      t[t.length - 1].natural = true;
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.90 + (trand() - 0.5) * 18, 78);
      placeHills(6, 85, CANVAS_WIDTH - 85, rSegs);
      placeTrees(9, 55, CANVAS_WIDTH - 55, rSegs);
      placeRocks(34, 35, CANVAS_WIDTH - 35, rSegs);

    } else if (mapType === MapType.MOON) {
      // A rille from end to end. Men jump it wherever they stand, so it only
      // holds up what has wheels, and that has two bridges to lose.
      const cx = CANVAS_WIDTH / 2 + (trand() - 0.5) * 130;
      const rSegs = addChannel(cx, 20 + trand() * 30, 0.006 + trand() * 0.004, trand() * Math.PI * 2, 46);
      rSegs.forEach(s => { s.chasm = true; });
      gulfRef.current = rSegs;
      const span = CANVAS_HEIGHT - HORIZON_Y - 100;
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.24 + (trand() - 0.5) * 24, 80);
      addBridge(rSegs, HORIZON_Y + 50 + span * 0.76 + (trand() - 0.5) * 24, 80);
      placeHills(5, 90, CANVAS_WIDTH - 90, rSegs);
      placeRocks(20, 35, CANVAS_WIDTH - 35, rSegs);
    }

    // Along the river bank where there is one river, round the flag where there
    // is none (or where the river is a strait on either side)
    if (!railRef.current) {
      const r = river as { x: number; amp: number; freq: number; phase: number; width: number } | null;
      layRail(side => r && mapType !== MapType.ARCHIPELAGO
        ? [32, -32, 42, -42, 54, -54].map(o => ({ x: r.x + side * (o + Math.sign(o) * r.width / 2), amp: r.amp, freq: r.freq, phase: r.phase, swing: 0 }))
        : [58, -58].map(o => ({ x: CANVAS_WIDTH / 2, amp: 8, freq: 0.006, phase: 0, swing: side * o })));
    }

    // The landmark (landmarks.ts), before the houses and the mines, which keep clear
    // of it as they do of any building. It draws from its own stream, so a match
    // without one is on the very ground it always was.
    landmarkRef.current = null;
    if (landmarksOnRef.current) {
      const rnd = landmarkRngRef.current = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_LANDMARK));
      const water = t.filter(o => o.type === 'river'), kind = landmarkOf(mapType, water.length > 0);
      if (kind !== 'ice') {
        // A ship is narrower than the rest, and its island hardly wider than a shore, a railway and a ship
        const half = kind === 'ship' ? 20 : 33;
        const free = (x: number, y: number, room: number, dig = false) => [-28, 0, 28].every(d => offRail(x, y + d, (kind === 'ship' ? half : Math.max(room, half)) + 16)) && Math.hypot(captureRef.current.x - x, captureRef.current.y - y) > 62 + room &&
          flankCapsRef.current.every(c => Math.hypot(c.x - x, c.y - y) > 40 + room) &&
          !water.some(s => Math.abs(s.y - y) < 40 && Math.abs(s.x - x) < s.width! / 2 + Math.max(room + 4, half + BANK_LANE + Math.min(room, 0))) &&
          !t.some(o => (!dig && o.type === 'hill' && Math.hypot(o.x - x, o.y - y) < o.size * 0.8 + room * 0.7) || (o.type === 'bridge' && Math.abs(o.x - x) < o.width! / 2 + room && Math.abs(o.y - y) < o.height! / 2 + room));
        const { x, y } = spotFor(kind, t, rnd, free);
        landmarkRef.current = standing(kind, x, y);
        // Nothing grows through it
        const w = kind === 'tower' ? 38 : kind === 'ship' ? 40 : 66, h = kind === 'tower' ? 34 : kind === 'ship' ? 62 : 48, onField = kind !== 'dam' && kind !== 'sluice';
        for (let k = t.length - 1; k >= 0; k--) {
          const o = t[k];
          if ((o.type === 'tree' || o.type === 'rock' || o.type === 'bush') && Math.abs(o.x - x) < (onField ? w / 2 : 70) + 16 && Math.abs(o.y - y) < h / 2 + 16) t.splice(k, 1);
          else if (onField && o.type === 'hill' && Math.hypot(o.x - x, o.y - y) < o.size * 0.7) t.splice(k, 1);
        }
        if (onField) t.push({ id: gid(), x, y, type: 'building', size: 20, width: w, height: h, landmark: true });
      }
    }

    // Occupiable buildings: infantry strongpoints seeded across the contested
    // middle band of every map (not in either spawn zone), so both sides can
    // race to garrison them. Sizes vary → capacity and HP vary. On URBAN these
    // sit among the decorative blocks; elsewhere they're the only structures.
    {
      const riverSegs = t.filter(o => o.type === 'river');
      const xMinBand = CANVAS_WIDTH * 0.28, xMaxBand = CANVAS_WIDTH * 0.72;
      const bandTop = HORIZON_Y + 40, bandH = CANVAS_HEIGHT - HORIZON_Y - 80;
      // A house can't sit on water, its bank, a bridge or another building. It CAN sit on
      // open ground near a dune — checking hills too let a dune-heavy map (Desert)
      // reject every spot and place zero strongpoints. Water/building clearance is
      // the only hard rule.
      const clearFor = (x: number, y: number, w2: number, h2: number) => {
        if (riverSegs.some(s => Math.abs(s.x - x) < (s.width ?? 40) / 2 + w2 + BANK_LANE && Math.abs(s.y - y) < (s.height ?? 22) / 2 + h2 + 8)) return false;
        if (t.some(o => o.type === 'bridge' && Math.abs(o.x - x) < (o.width || 60) / 2 + w2 + 12 && Math.abs(o.y - y) < (o.height || 40) / 2 + h2 + 12)) return false;
        if (t.some(o => o.type === 'building' &&
          Math.abs(o.x - x) < (o.width || o.size * 2.6) / 2 + w2 + 26 &&
          Math.abs(o.y - y) < (o.height || o.size * 2.0) / 2 + h2 + 18)) return false;
        if (![y - h2, y, y + h2].every(yy => offRail(x, yy, w2 + 16))) return false;
        // Never on a goldmine's or a flag's capture ring: a house there
        // swallows the line infantry sent to hold it (they garrison instead
        // of capturing)
        if ([...goldMinesRef.current, ...flagGridRef.current].some(m => Math.hypot(m.x - x, m.y - y) < m.radius + Math.max(w2, h2) + 16)) return false;
        return true;
      };
      // Preferred siting also keeps a house off a hillside and clear of any tree
      // or rock that would otherwise punch up through its floor/roof. This is the
      // soft rule — the guarantee pass below drops it so a cramped, hill-choked
      // map (Desert) still gets its strongpoints rather than none.
      const hills = t.filter(o => o.type === 'hill');
      const stumps = t.filter(o => o.type === 'tree' || o.type === 'rock');
      const clearStrict = (x: number, y: number, w2: number, h2: number) => {
        if (!clearFor(x, y, w2, h2)) return false;
        if (hills.some(o => Math.hypot(o.x - x, o.y - y) < (o.size ?? 0) + Math.max(w2, h2) * 0.6)) return false;
        if (stumps.some(o => { const r = o.type === 'rock' ? o.size : 8; return Math.abs(o.x - x) < w2 + r && Math.abs(o.y - y) < h2 + r; })) return false;
        return true;
      };

      // Goldmines: two dig sites, now SEEDED per map (they used to sit at the
      // same fixed diagonal on every map, which could bury one in a river on a
      // water-heavy map — Archipelago did exactly that). trand keeps the roll
      // identical on both lockstep clients. The pair stays point-symmetric about
      // field centre so neither side starts closer. A site is valid only where a
      // unit can actually stand and capture: OFF water, off a building/bridge
      // footprint and off a hill peak — checked for the site AND its mirror. A
      // random scatter tries first; if a cramped map (Urban/Archipelago) starves
      // it, a deterministic grid scan guarantees an on-land pair anyway.
      {
        const GM_R = 40;
        const fcx = CANVAS_WIDTH / 2, fcy = (HORIZON_Y + CANVAS_HEIGHT) / 2;
        // Standable = capturable ground. Tight footprint checks (no big clearance
        // margins) so a flag may sit beside a building or a bank — only its centre
        // must be reachable — which is what lets even Urban find spots.
        const standable = (x: number, y: number) =>
          x > 60 && x < CANVAS_WIDTH - 60 && y > HORIZON_Y + 30 && y < CANVAS_HEIGHT - 30 &&
          !riverSegs.some(s => Math.abs(s.x - x) < (s.width ?? 40) / 2 + 6 && Math.abs(s.y - y) < 14) &&
          !t.some(o => o.type === 'bridge' && Math.abs(o.x - x) < (o.width || 60) / 2 && Math.abs(o.y - y) < (o.height || 40) / 2) &&
          !t.some(o => o.type === 'building' && Math.abs(o.x - x) < (o.width || 60) / 2 + 4 && Math.abs(o.y - y) < (o.height || 40) / 2 + 4) &&
          !hills.some(o => Math.hypot(o.x - x, o.y - y) < (o.size ?? 0)) && offRail(x, y, 30);
        const farFromCaps = (x: number, y: number) =>
          Math.hypot(captureRef.current.x - x, captureRef.current.y - y) > 90 &&
          flankCapsRef.current.every(f => Math.hypot(f.x - x, f.y - y) > 70);
        // A west-side site is good if it AND its point-mirror are both playable.
        const pairOk = (x: number, y: number) => {
          const mx = CANVAS_WIDTH - x, my = 2 * fcy - y;
          return Math.hypot(mx - x, my - y) > 150 && standable(x, y) && standable(mx, my) && farFromCaps(x, y) && farFromCaps(mx, my);
        };
        let gmx = 0, gmy = 0, gmOk = false;
        for (let i = 0; i < 400 && !gmOk; i++) {
          const x = 140 + trand() * (fcx - 175);                              // ~[140, 365], left of centre, off the spawn edge
          const y = HORIZON_Y + 40 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 80); // ~[140, 410]
          if (pairOk(x, y)) { gmx = x; gmy = y; gmOk = true; }
        }
        // Deterministic fallback: sweep the west band on a coarse grid and take
        // the first playable symmetric pair (no RNG, so still lockstep-identical).
        for (let x = 150; x <= fcx - 40 && !gmOk; x += 14)
          for (let y = HORIZON_Y + 45; y <= CANVAS_HEIGHT - 45 && !gmOk; y += 14)
            if (pairOk(x, y)) { gmx = x; gmy = y; gmOk = true; }
        const gm = (x: number, y: number): CapturePoint => ({ x, y, radius: GM_R, owner: null, progress: 0, bonus: GOLDMINE_BONUS });
        goldMinesRef.current = gmOk
          ? [gm(gmx, gmy), gm(CANVAS_WIDTH - gmx, 2 * fcy - gmy)]
          : [gm(310, CANVAS_HEIGHT - 84), gm(490, HORIZON_Y + 84)];           // last-ditch classic diagonal (should never hit)
      }
      let placed = 0;
      for (let i = 0; i < OCCUPIABLE_PER_MAP * 60 && placed < OCCUPIABLE_PER_MAP; i++) {
        // Bias across three vertical lanes so they don't clump on one flank
        const lane = placed % 3;
        const laneTop = bandTop + lane * (bandH / 3);
        const x = xMinBand + trand() * (xMaxBand - xMinBand);
        const y = laneTop + trand() * (bandH / 3);
        const size = 20 + trand() * 22; // 20–42 footprint
        const width = size * 2.6, height = size * 2.0;
        if (!clearStrict(x, y, width / 2, height / 2)) continue;
        const hp = Math.round(size * BUILDING_HP_PER_SIZE);
        t.push({
          id: gid(), x, y, type: 'building', size, width, height,
          occupiable: true, capacity: buildingCapacity(size),
          occupant: null, garrisonUnits: [], state: 'normal',
          health: hp, maxHealth: hp, fireCooldown: 0,
        });
        placed++;
      }
      // Guarantee at least a couple of strongpoints even on a cramped map: relax
      // the lane bias and scan the whole band for any water/building-free spot.
      for (let i = 0; placed < Math.min(2, OCCUPIABLE_PER_MAP) && i < 400; i++) {
        const size = 20 + trand() * 16;
        const width = size * 2.6, height = size * 2.0;
        const x = xMinBand + trand() * (xMaxBand - xMinBand);
        const y = bandTop + trand() * bandH;
        if (!clearFor(x, y, width / 2, height / 2)) continue;
        // Nowhere tidy was left, so the ground is cleared for it: a house used to
        // end up half inside a hill with boulders standing in the parlour
        for (let k = t.length - 1; k >= 0; k--) {
          const o = t[k];
          const r = o.type === 'hill' ? o.size * 0.75 : o.type === 'rock' ? o.size : o.type === 'tree' ? 8 : -1;
          if (r >= 0 && Math.abs(o.x - x) < width / 2 + r && Math.abs(o.y - y) < height / 2 + r) t.splice(k, 1);
        }
        const hp = Math.round(size * BUILDING_HP_PER_SIZE);
        t.push({
          id: gid(), x, y, type: 'building', size, width, height,
          occupiable: true, capacity: buildingCapacity(size),
          occupant: null, garrisonUnits: [], state: 'normal',
          health: hp, maxHealth: hp, fireCooldown: 0,
        });
        placed++;
      }
    }

    // The Moon's craters are older than the war: cover for men, a slow crossing for
    // wheels, like the ones shells dig, and nothing fills them in
    if (mapType === MapType.MOON) {
      const riverSegs = t.filter(o => o.type === 'river');
      for (let i = 0, placed = 0; i < 600 && placed < 11; i++) {
        const x = 70 + trand() * (CANVAS_WIDTH - 140), y = HORIZON_Y + 30 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 60), size = 11 + trand() * trand() * 19;
        if (avoidCheck(x, y, size, riverSegs, 46 + size) || t.some(o => (o.type === 'crater' || o.type === 'rock') && Math.hypot(o.x - x, o.y - y) < size + o.size + 10)) continue;
        t.push({ id: gid(), x, y, type: 'crater', size, natural: true });
        placed++;
      }
    }

    // Battlefield props: a handful of supply crates & fuel barrels scattered
    // over contested ground. Decorative until something breaks them — kept
    // sparse on purpose so they don't clutter the map.
    {
      const riverSegs = t.filter(o => o.type === 'river');
      let placed = 0;
      for (let i = 0; i < 160 && placed < 8; i++) {
        const x = 140 + trand() * (CANVAS_WIDTH - 280);
        const y = HORIZON_Y + 25 + trand() * (CANVAS_HEIGHT - HORIZON_Y - 50);
        if (avoidCheck(x, y, 12, riverSegs, 55)) continue;
        if (t.some(o => (o.type === 'crate' || o.type === 'barrel') && Math.sqrt((o.x - x) ** 2 + (o.y - y) ** 2) < 70)) continue;
        const isBarrel = trand() < 0.3;
        t.push({ id: gid(), x, y, type: isBarrel ? 'barrel' : 'crate', size: 6 + trand() * 4, health: 1 });
        // Crates often sit in pairs — reads as a dropped supply cache
        if (!isBarrel && trand() < 0.4) {
          t.push({ id: gid(), x: x + 9 + trand() * 4, y: y + (trand() - 0.5) * 8, type: 'crate', size: 5 + trand() * 3, health: 1 });
        }
        placed++;
      }
    }

    // The woods, and the fuel (wildfire.ts): trees close enough together for a fire
    // to walk through, and barrels that take each other along. Every one has its
    // twin on the other side of the field, so neither army starts with more. On
    // their own stream: the rest of the map stays the map it was.
    {
      const rnd = mulberry32(deriveSeed(simSeedRef.current, DOMAIN_WOODS)), turned = HORIZON_Y + CANVAS_HEIGHT;
      const poles = [captureRef.current, ...flankCapsRef.current, ...goldMinesRef.current, ...flagGridRef.current];
      const clear = (x: number, y: number, room: number) => x > 60 && x < CANVAS_WIDTH - 60 && y > HORIZON_Y + 16 && y < CANVAS_HEIGHT - 14 && offRail(x, y, 26) &&
        !poles.some(c => Math.hypot(c.x - x, c.y - y) < c.radius + 8) &&
        !t.some(o => {
          const dx = Math.abs(o.x - x), dy = Math.abs(o.y - y);
          if (o.type === 'river') return dx < o.width! / 2 + 14 && dy < 24;
          if (o.type === 'bridge') return dx < o.width! / 2 + 46 && dy < o.height! / 2 + 22; // the road to it stays open
          if (o.type === 'building') return dx < (o.width || o.size * 2.6) / 2 + 20 && dy < (o.height || o.size * 2) / 2 + 20;
          if (o.type === 'hill') return Math.hypot(dx, dy) < o.size * 0.7;
          return Math.hypot(dx, dy) < (o.type === 'rock' ? o.size + 8 : o.type === 'crater' ? o.size : 20) + room;
        });
      const both = (p: { x: number; y: number }, room: number) => clear(p.x, p.y, room) && clear(CANVAS_WIDTH - p.x, turned - p.y, room);
      const pair = (list: { x: number; y: number }[], make: (x: number, y: number, k: number) => TerrainObject) =>
        list.forEach((p, k) => t.push(make(p.x, p.y, k), make(CANVAS_WIDTH - p.x, turned - p.y, k)));
      const xMax = CANVAS_WIDTH / 2 - 55;
      for (let left = WOODS[mapType] ?? 0, i = 0; left > 0 && i < 900; i++) {
        const spot = wood(120 + rnd() * (xMax - 120), HORIZON_Y + 30 + rnd() * (CANVAS_HEIGHT - HORIZON_Y - 60), rnd).filter(p => both(p, 0));
        // What the ground left of it still has to hang together
        const whole = spot.filter(p => spot.some(o => o !== p && Math.hypot(o.x - p.x, o.y - p.y) < 34));
        if (whole.length < (i < 500 ? 7 : 5)) continue;
        const size = 38 + rnd() * 14;
        pair(whole, (x, y, k) => ({ id: gid(), x, y, type: 'tree', size: size + (k * 7) % 12 }));
        left--;
      }
      for (let i = 0; i < 900; i++) {
        const spot = dump(120 + rnd() * (xMax - 120), HORIZON_Y + 30 + rnd() * (CANVAS_HEIGHT - HORIZON_Y - 60), rnd);
        if (!spot.every(p => both(p, i < 300 ? 6 : -6))) continue;
        pair(spot, (x, y) => ({ id: gid(), x, y, type: 'barrel', size: 8, health: 1 }));
        break;
      }
    }

    // The railway has a clear run
    for (let k = t.length - 1; k >= 0; k--) {
      const o = t[k];
      const r = o.type === 'tree' || o.type === 'bush' ? 24 : o.type === 'rock' ? o.size + 13 : o.type === 'crater' ? o.size + 9 : o.type === 'crate' || o.type === 'barrel' ? 22 : -1;
      if (r > 0 && !offRail(o.x, o.y, r)) t.splice(k, 1);
    }

    // Bridges are destructible: explosives damage them, engineers repair them
    t.forEach(o => { if (o.type === 'bridge') { o.health = BRIDGE_HP; o.state = 'normal'; } });

    // Nothing stands in the way of a banner
    for (const { home } of bannersRef.current) for (let k = t.length - 1; k >= 0; k--) {
      const o = t[k], half = o.type === 'building' ? Math.max(o.width || o.size * 2.6, o.height || o.size * 2) / 2 : 0;
      if (['tree', 'rock', 'bush', 'building', 'crate', 'barrel'].includes(o.type) && Math.hypot(o.x - home.x, o.y - home.y) < CTF.room + half) t.splice(k, 1);
    }

    terrainRef.current = t;
    cratersRef.current = t.filter(o => o.type === 'crater');
  }, [mapType, gameMode]);

  // Optimize: Local frame state to drive R3F, decoupled from App state
  const [frame, setFrame] = useState(0);
  const lastUiUpdateRef = useRef(0);

  // @lat: [[lat.md/dual-state#Dual-state pattern#The useRef/useState split]]
  const unitsRef = useRef<Unit[]>([]);
  const projectilesRef = useRef<Projectile[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const scoreRef = useRef({ [Team.WEST]: 0, [Team.EAST]: 0 });
  // Challenge handicap scales the HUMAN sides' opening funds only; a campaign
  // battle instead hands both sides explicit multipliers (strength difference)
  const moneyRef = useRef({
    [Team.WEST]: INITIAL_MONEY * (moneyMultByTeam?.[Team.WEST] ?? (cpuTeams.includes(Team.WEST) ? 1 : (startMoneyMult ?? 1))),
    [Team.EAST]: INITIAL_MONEY * (moneyMultByTeam?.[Team.EAST] ?? (cpuTeams.includes(Team.EAST) ? 1 : (startMoneyMult ?? 1))),
  });
  const spatialHash = useRef(new SpatialHash(60)); // 60px grid cell

  // Adaptive-march probe surface (drives __ewDebug.music)
  const musicDebugRef = useRef({ calls: 0, level: 0, tension: false });

  // Air Command readiness: the tick at which each team may launch its next
  // air-delivered strike (shared across all strike types)
  const airOpsRef = useRef({ [Team.WEST]: 0, [Team.EAST]: 0 });

  // Team commands: economy upgrades (permanent income levels) and the rally
  // horn (short team-wide surge on a long cooldown)
  const incomeLevelRef = useRef({ [Team.WEST]: 0, [Team.EAST]: 0 });
  // What each side has made of its kinds of unit (upgrades.ts). Replaced, never changed: the HUD gets it as it is
  const upgradesRef = useRef<Levels>({ [Team.WEST]: {}, [Team.EAST]: {} });
  // @lat: [[lat.md/units#Units#Upgrades]]
  const gainOf = (team: Team, type: UnitType) => gainAt(type, upgradesRef.current[team][type]);
  const rallyRef = useRef<Record<Team, RallyState>>({
    [Team.WEST]: { until: 0, readyAt: 0 },
    [Team.EAST]: { until: 0, readyAt: 0 },
  });

  // Match point: sim ms at which each side first reached MATCH_POINT_FRAC of
  // a win (null = not yet). Fires once per side per match.
  // Counter-offensives per side: steps used up, launches, and until which tick a
  // CPU commander keeps attacking. The multiplier is what was last announced.
  const counterRef = useRef({
    [Team.WEST]: { called: 0, launched: 0, pushUntil: 0 },
    [Team.EAST]: { called: 0, launched: 0, pushUntil: 0 },
  });
  const escalationRef = useRef(1);
  const matchPointRef = useRef<Record<Team, number | null>>({ [Team.WEST]: null, [Team.EAST]: null });
  // 0..1 progress toward winning, comparable across points and base-HP modes
  const winProgress = (team: Team) => gameModeRef.current === 'basehp'
    ? 1 - baseHPRef.current[team === Team.WEST ? Team.EAST : Team.WEST] / (team === Team.EAST ? wholeBase : BASE_HP)
    : scoreRef.current[team] / (gameModeRef.current === 'ctf' ? CTF.wins : WIN_SCORE);
  // The rule the tick ends a match by, read straight from sim state. `gameOver`
  // is React state and only catches up on the next render, which is too late for
  // a caller that runs many ticks in one go.
  const matchDecided = () => {
    if (gameOverRef.current || opRef.current?.over) return true;
    if (gameModeRef.current === 'flags') {
      const held = (t: Team) => flagGridRef.current.filter(f => f.owner === t).length;
      return tickCountRef.current >= FLAGS_TICKS && held(Team.WEST) !== held(Team.EAST);
    }
    if (gameModeRef.current === 'ctf' && tickCountRef.current >= CTF.ticks && scoreRef.current[Team.WEST] !== scoreRef.current[Team.EAST]) return true;
    return winProgress(Team.WEST) >= 1 || winProgress(Team.EAST) >= 1;
  };
  // For the HUD: the side that most recently reached match point
  const matchPointLatest = (): GameState['matchPoint'] => {
    const w = matchPointRef.current[Team.WEST], e = matchPointRef.current[Team.EAST];
    if (w == null && e == null) return undefined;
    return (e == null || (w != null && w >= e)) ? { team: Team.WEST, since: w! } : { team: Team.EAST, since: e! };
  };

  // Execute a command if affordable/off-cooldown — shared by player & CPU
  const runCommand = (team: Team, cmd: TeamCommand): boolean => {
    if (cmd === 'income') {
      const lvl = incomeLevelRef.current[team];
      const cost = INCOME_UPGRADE_BASE_COST * (lvl + 1);
      if (lvl >= INCOME_UPGRADE_MAX || moneyRef.current[team] < cost) return false;
      moneyRef.current[team] -= cost;
      incomeLevelRef.current[team] = lvl + 1;
      pushEvent('command', `${teamName(team)} economy upgraded to level ${lvl + 1} (+${Math.round(INCOME_UPGRADE_BONUS * (lvl + 1) * 100)}% income)`, team);
      soundService.playHealSound();
      return true;
    }
    const r = rallyRef.current[team];
    const now = simNow();
    if (now < r.readyAt || moneyRef.current[team] < RALLY_COST) return false;
    moneyRef.current[team] -= RALLY_COST;
    r.until = now + RALLY_DURATION_MS;
    r.readyAt = now + RALLY_COOLDOWN_MS;
    pushEvent('command', `${teamName(team)} sounds the rally horn — all units surge!`, team);
    soundService.playRallySound();
    return true;
  };

  /** The next step for a kind of unit: whoever is there gets it now, wherever he is, and whoever comes arrives with it */
  const upgrade = (team: Team, type: UnitType): boolean => {
    const level = upgradesRef.current[team][type] ?? 0, price = upgradePrice(type, level);
    if (price === null || moneyRef.current[team] < price || !factionAllowed(team, type, asymOnRef.current) || bannedRef.current?.[team]?.includes(type)) return false;
    moneyRef.current[team] -= price;
    upgradesRef.current = { ...upgradesRef.current, [team]: { ...upgradesRef.current[team], [type]: level + 1 } };
    const k = gainAt(type, level + 1).hp / gainAt(type, level).hp, outdoors = unitsRef.current.filter(u => u.team === team);
    const all = [...outdoors, ...outdoors.flatMap(u => u.passengers ?? []), ...terrainRef.current.flatMap(b => b.occupant === team ? b.garrisonUnits ?? [] : [])];
    for (const u of new Set(all)) {
      if (u.type !== type) continue;
      u.grade = level + 1;
      if (k !== 1) { u.hpMult = (u.hpMult ?? 1) * k; u.maxHealth *= k; u.health *= k; if (u.buildHp) u.buildHp *= k; }
      if (!u.boarded) particlesRef.current.push({ id: generateId(), position: { ...u.position }, velocity: { x: 0, y: 0.5 }, life: 80, color: '#fbbf24', size: 7, text: '▲'.repeat(level + 1) });
    }
    if (type === UnitType.OBSTACLE && k !== 1) for (const o of terrainRef.current) if (stands(o) && o.owner === team) { o.maxHealth = (o.maxHealth ?? OBSTACLES.health) * k; o.health = (o.health ?? OBSTACLES.health) * k; }
    const s = stepsOf(type)![level];
    pushEvent('command', `${teamName(team)} ${type.toLowerCase().replace(/_/g, ' ')}: ${s.name} (${tell(s)})`, team);
    soundService.playHealSound();
    return true;
  };
  // Whoever arrives has what his kind has been given
  const kitOut = (u: Unit) => {
    const level = upgradesRef.current[u.team][u.type];
    if (!level) return;
    u.grade = level;
    const k = gainAt(u.type, level).hp;
    if (k !== 1) { u.hpMult = (u.hpMult ?? 1) * k; u.maxHealth *= k; u.health *= k; }
  };

  const getScaleAt = (y: number) => {
    const t = (y - HORIZON_Y) / (CANVAS_HEIGHT - HORIZON_Y);
    return MIN_SCALE + t * (MAX_SCALE - MIN_SCALE);
  };

  // Elite Cadre: a fresh unit joins with its first star. A bunker is concrete.
  const commission = (u: Unit) => {
    kitOut(u);
    if (!cardModsRef.current[u.team].veterans || !(isSuppressible(u.type) || isMechanical(u.type) || (UNIT_CONFIG[u.type] as any).isFlying)) return;
    u.veterancy = 1;
    u.maxHealth = Math.floor(u.maxHealth * 1.1);
    u.health = u.maxHealth;
  };

  // The reserves go in: shells on whoever stands in our half, then a battle
  // group that arrives together, with the rally surge on top.
  // Shells on whoever of the enemy stands within `reach` of the team's own edge
  const barrage = (team: Team, reach: number): Vector2D[] => {
    const foe = team === Team.WEST ? Team.EAST : Team.WEST;
    const depth = (x: number) => team === Team.WEST ? x : CANVAS_WIDTH - x;
    const B = COUNTER_BARRAGE;
    const marks: Vector2D[] = [];
    unitsRef.current
      .filter(u => u.team === foe && u.health > 0 && !(UNIT_CONFIG[u.type] as any).isFlying && depth(u.position.x) < reach)
      .sort((a, b) => depth(a.position.x) - depth(b.position.x))
      .forEach(u => {
        if (marks.length < B.shells && marks.every(m => Math.hypot(m.x - u.position.x, m.y - u.position.y) > 30)) marks.push({ ...u.position });
      });
    marks.forEach((target, k) => {
      const from = { x: target.x - (team === Team.WEST ? 110 : -110), y: 35 };
      const flight = B.firstTick + k * B.gapTicks;
      missilesRef.current.push({
        id: simId(), team, target, current: from,
        velocity: { x: (target.x - from.x) / flight, y: (target.y - from.y) / flight },
        customDamage: B.damage, customRadius: B.radius, sparesWorks: true,
      });
    });
    if (marks.length) soundService.playRocketSound(marks[0].x);
    return marks;
  };
  const counterAttack = (team: Team, headline = true) => {
    barrage(team, COUNTER_BARRAGE.reach);
    const edge = team === Team.WEST ? 30 : CANVAS_WIDTH - 30;
    for (const type of COUNTER_FORCE) {
      if (!factionAllowed(team, type, asymOnRef.current) || bannedRef.current?.[team]?.includes(type)) continue;
      const y = HORIZON_Y + 40 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 90);
      const squadId = type === UnitType.SOLDIER ? simId() : undefined;
      for (let k = 0; k < (squadId ? 3 : 1); k++) spawnUnit(team, type, { absolutePos: { x: edge, y: y + k * 12 }, squadId });
    }
    const r = rallyRef.current[team];
    r.until = Math.max(r.until, simNow() + COUNTER_SURGE_MS);
    const state = counterRef.current[team];
    state.launched++;
    state.pushUntil = tickCountRef.current + COUNTER_PUSH_TICKS;
    if (headline) callout(3, 'Counter-offensive', `${teamName(team)} throws in its reserves`, team);
    cue('counter', team);
    pushEvent('command', `${teamName(team)} launches a counter-offensive`, team);
    soundService.playRallySound();
    particlesRef.current.push({ id: generateId(), position: { x: edge, y: (HORIZON_Y + CANVAS_HEIGHT) / 2 }, life: 24, color: team === Team.WEST ? '#60a5fa' : cbRef.current ? '#fbbf24' : '#f87171', size: 150, isShockwave: true });
  };

  const field = (groups: Parameters<typeof muster>[0]) => {
    const squads = new Map<number, string>();
    for (const a of muster(groups, srand, opRef.current?.op.crowd)) {
      if (a.squad !== null && !squads.has(a.squad)) squads.set(a.squad, simId());
      spawnUnit(a.team, a.type, { absolutePos: { x: a.x, y: a.y }, squadId: a.squad === null ? undefined : squads.get(a.squad), free: true, hp: a.hp });
      const u = unitsRef.current[unitsRef.current.length - 1];
      u.tag = a.tag;
      if (a.hold) u.orders = 'hold';
      if (u.type === UnitType.BUNKER) { u.buildUntil = undefined; u.health = u.maxHealth; } // it has been there for years
    }
  };
  // The army of the Long March walks in, with the ranks it has earned
  const arrive = (army: Veteran[]) => {
    const squads = new Map<number, string>();
    for (const a of camp(army)) {
      if (a.squad !== null && !squads.has(a.squad)) squads.set(a.squad, simId());
      spawnUnit(Team.WEST, a.type, { absolutePos: { x: a.x, y: a.y }, squadId: a.squad === null ? undefined : squads.get(a.squad), free: true });
      const u = unitsRef.current[unitsRef.current.length - 1];
      u.kills = a.kills;
      u.veterancy = Math.max(u.veterancy ?? 0, vetOf(a.kills));
      u.maxHealth = Math.floor((UNIT_CONFIG[u.type] as any).health * (u.hpMult ?? 1) * (1 + 0.1 * u.veterancy));
      u.health = u.maxHealth;
    }
  };
  const opState = (): GameState['op'] => {
    const m = opRef.current;
    if (!m) return undefined;
    const { op, standing } = m;
    return { id: op.id, name: op.name, goal: op.goal, note: standing.note, done: standing.done, line: baseHPRef.current[Team.WEST], lineMax: op.line, lineMin: op.lineMin, left: op.limit ? Math.max(0, op.limit - simNow() / 1000) : null, next: m.next, wave: op.endless ? m.run.wave : undefined };
  };
  const landmarkState = (): GameState['landmark'] => {
    const lm = landmarkRef.current;
    const guard = opRef.current?.op.guard;
    if (lm?.away) return undefined;
    if (lm) return { ...(guard ? { guard } : {}), kind: lm.kind, hp: Math.max(0, lm.hp / LANDMARK_HP), marked: { ...lm.marked }, fell: !!lm.fell,
      left: lm.kind === 'sluice' && lm.fell ? Math.max(0, Math.ceil((lm.fell + CRUST.from + CRUST.ticks - tickCountRef.current) * SIM_MS_PER_TICK / 1000)) : undefined };
    return landmarksOnRef.current && mapType === MapType.WINTER ? { kind: 'ice', hp: 1, marked: { [Team.WEST]: false, [Team.EAST]: false }, fell: false } : undefined;
  };
  const lookAtOp = () => {
    const m = opRef.current!, op = m.op, sec = simNow() / 1000;
    if (tickCountRef.current === 1) { if (op.field) field(op.field); if (op.army?.length) arrive(op.army); }
    const sight: Sight = {
      sec, flag: captureRef.current.owner, robbed: trainStatsRef.current.robbed[Team.WEST], line: baseHPRef.current[Team.WEST], gone: m.gone,
      // Whoever sits in a house is off the field's list, and still here
      men: [...unitsRef.current, ...terrainRef.current.flatMap(b => (b.garrisonUnits ?? []).map(u => ({ ...u, position: { x: b.x, y: b.y } })))]
        .filter(u => u.health > 0).map(u => ({ type: u.type, team: u.team, x: u.position.x, y: u.position.y, tag: u.tag })),
      bosses: throesRef.current.length + unitsRef.current.filter(u => u.team === Team.EAST && u.health > 0 && isBoss(u.type)).length,
      landmark: landmarkRef.current && { hp: landmarkRef.current.hp / LANDMARK_HP, fell: !!landmarkRef.current.fell, away: !!landmarkRef.current.away },
      swept: landmarkStatsRef.current.killed[Team.EAST],
    };
    const lm = landmarkRef.current;
    if (lm && op.guard && !lm.fell && !lm.away) lm.marked[Team.EAST] = true;
    if (lm && op.launchAt && sec >= op.launchAt && !lm.fell && !lm.away) {
      lm.away = tickCountRef.current;
      lm.marked = { [Team.WEST]: false, [Team.EAST]: false };
      callout(3, 'Lift-off', 'Everybody is on the way home', Team.WEST);
      pushEvent('command', 'The rocket is away', Team.WEST);
      soundService.playRumble(lm.x, 'earth', 6); soundService.playLargeExplosion(lm.x);
      shakeRef.current = Math.max(shakeRef.current, 12);
    }
    m.seen = sight.men.filter(u => u.team === Team.EAST).length;
    const d = direct(op, m.run, sight, srand);
    m.run = d.run; m.standing = d.standing; m.next = d.next;
    if (op.trains !== undefined && !trainRef.current) nextTrainRef.current = Math.min(nextTrainRef.current, tickCountRef.current + op.trains * 60 * GAME_TEMPO);
    if (d.send) {
      // Nobody waits for them at their own edge: the guns behind it see to that
      if (barrage(Team.EAST, op.shells ?? OUTPOST).length) pushEvent('command', 'Their artillery covers the next wave', Team.EAST);
      const surge = rallyRef.current[Team.EAST];
      surge.until = Math.max(surge.until, simNow() + WAVE_SURGE_MS);
      field(d.send.send);
      if (d.send.weather) { weatherRef.current = d.send.weather[0]; weatherTimerRef.current = simNow() + d.send.weather[1] * 1000; }
      if (d.send.pay) moneyRef.current[Team.WEST] += d.send.pay;
      if (d.send.mend) baseHPRef.current[Team.WEST] = Math.min(op.line, baseHPRef.current[Team.WEST] + d.send.mend);
      if (d.send.hand && cardsOnRef.current) dealHands([Team.WEST]);
      // A boss brings its own headline
      if (!d.send.send.some(g => isBoss(g.type))) { callout(3, d.send.say, d.send.sub ?? '', Team.EAST); soundService.playRallySound(); }
      pushEvent('command', d.send.sub ? `${d.send.say}. ${d.send.sub}` : d.send.say, Team.EAST);
    }
    // The last wave is in, and what is left of it sits in a house: out they come, or the battle never ends
    m.sortie = !!op.waves && m.run.wave >= op.waves && m.seen > 0 && !d.standing.over &&
      !unitsRef.current.some(u => u.team === Team.EAST && u.health > 0 && !u.boarded && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK);
    if (d.standing.over) {
      m.over = d.standing.over;
      setGameOver(m.over.won ? Team.WEST : Team.EAST);
    }
  };

  // Who may run away from the war, and how he goes: nobody's kill
  const deserters = (team: Team) => unitsRef.current.filter(u => u.team === team && u.health > 0 && !u.boarded && !u.byHand && !u.banner && isSuppressible(u.type));
  const desert = (u: Unit) => {
    u.scored = true; u.health = 0;
    for (let k = 0; k < 5; k++) particlesRef.current.push({ id: generateId(), position: { x: u.position.x + (Math.random() - 0.5) * 10, y: u.position.y + (Math.random() - 0.5) * 6 }, velocity: { x: (u.team === Team.WEST ? -1 : 1) * Math.random() * 1.2, y: 0 }, drag: 0.94, life: 30 + Math.random() * 20, color: '#d6d3d1', size: 5 + Math.random() * 4, alt: 4, altVel: 0.2 });
  };

  // An enemy mine on a side's way to the front, dry and off the railway; `at` is how far down the field, 0 to 1
  const mineRoad = (team: Team, at: number, men: boolean) => {
    const y = HORIZON_Y + 28 + at * (CANVAS_HEIGHT - HORIZON_Y - 56), s = team === Team.WEST ? 1 : -1;
    let x = CANVAS_WIDTH / 2 - s * (95 + srand() * 150);
    for (let k = 0; k < 8 && (wetAt(x, y) || inGulf(x, y) || (railRef.current && Math.abs(railX(railRef.current, y) - x) < 20)); k++) x -= s * 14;
    spawnUnit(team === Team.WEST ? Team.EAST : Team.WEST, men ? UnitType.MINE_PERSONAL : UnitType.MINE_TANK, { absolutePos: { x, y }, free: true });
  };

  // Put a card into play. Runs inside the tick only (input pipeline, the CPU's
  // pick, or a deal nobody answered), so both lockstep peers do it together.
  const playCard = (team: Team, id: CardId) => {
    const hand = cardsRef.current[team];
    hand.offer = null;
    if (hand.owned.includes(id)) return;
    hand.owned.push(id);
    cardModsRef.current[team] = cardMods(hand.owned);
    const now = tickCountRef.current;
    const edge = team === Team.WEST ? 30 : CANVAS_WIDTH - 30;
    if (id === 'chest') moneyRef.current[team] += CHEST_CASH;
    const foe = team === Team.WEST ? Team.EAST : Team.WEST;
    if (id === 'armor' || id === 'fever' || id === 'sabotage') {
      const k = id === 'armor' ? ARMOR_HP : id === 'fever' ? WOE.fever : WOE.sabotage, whom = id === 'fever' ? isSuppressible : isMechanical;
      for (const u of unitsRef.current) {
        if (u.team !== team || !whom(u.type)) continue;
        u.hpMult = (u.hpMult ?? 1) * k;
        u.maxHealth *= k; u.health *= k;
        if (id === 'sabotage') fireball(u.position.x, u.position.y, 7);
      }
    }
    if (id === 'reserve') {
      spawnUnit(team, UnitType.TANK);
      for (const lane of ['top', 'bot'] as const) {
        const squadId = simId();
        for (let i = 0; i < 3; i++) spawnUnit(team, UnitType.SOLDIER, { squadId, lane });
      }
    }
    if (id === 'levy') moneyRef.current[team] -= WOE.cash;
    if (id === 'desertion') {
      deserters(team).forEach((u, i) => { if (i % WOE.desert === 0) desert(u); });
      cardClockRef.current[team].desert = now + WOE.desertEvery;
    }
    if (id === 'grounded') airOpsRef.current[team] = Math.max(airOpsRef.current[team], now + Math.round(AIR_OPS_COOLDOWN_TICKS * cardModsRef.current[team].airRearm));
    if (id === 'roads') {
      for (let i = 0; i < WOE.mines; i++) mineRoad(team, i / (WOE.mines - 1), i % 2 > 0);
      cardClockRef.current[team].mine = now + WOE.mineEvery;
    }
    if (id === 'spotted') cardClockRef.current[team].spotted = now + 450;
    if (id === 'colossus') {
      const at = unitsRef.current.length;
      spawnUnit(team, UnitType.TANK, { absolutePos: { x: edge, y: (HORIZON_Y + CANVAS_HEIGHT) / 2 } });
      const u = unitsRef.current[at];
      if (u) {
        u.colossus = true;
        u.hpMult = (u.hpMult ?? 1) * COLOSSUS.hp;
        u.maxHealth *= COLOSSUS.hp; u.health = u.maxHealth;
        u.speedMult = (u.speedMult ?? 1) * COLOSSUS.speed;
        u.width *= COLOSSUS.scale; u.height *= COLOSSUS.scale;
      }
      shakeRef.current = Math.max(shakeRef.current, 6);
    }
    if (id === 'airship') spawnUnit(team, UnitType.ZEPPELIN, { absolutePos: { x: edge, y: (HORIZON_Y + CANVAS_HEIGHT) / 2 }, hp: CARD_ZEPPELIN_HP });
    if (id === 'mole' || id === 'walker') spawnUnit(team, id === 'mole' ? UnitType.MOLE : UnitType.WALKER, { absolutePos: { x: edge, y: (HORIZON_Y + CANVAS_HEIGHT) / 2 }, hp: CARD_BOSS_HP });
    if (id === 'stormfront' && !airless(mapType)) { weatherRef.current = 'storm'; weatherTimerRef.current = simNow() + STORM_FRONT.ms; nextWeatherRef.current = 'clear'; }
    if (id === 'quarter') depotsRef.current.forEach((d, i) => { if (stateOf(depotsRef.current, i, now) === 'open' && d.owner === team) d.stock += QUARTER_LOADS; });
    if (id === 'minefield') for (let i = 0; i < MINE_LINE; i++) {
      // Across all lanes, just on our side of the middle; back a little where there is water or the railway
      const y = HORIZON_Y + 24 + i * (CANVAS_HEIGHT - HORIZON_Y - 48) / (MINE_LINE - 1), back = team === Team.WEST ? -1 : 1;
      let x = CANVAS_WIDTH / 2 + back * (6 + (i % 3) * 16);
      for (let k = 0; k < 8 && (wetAt(x, y) || inGulf(x, y) || (railRef.current && Math.abs(railX(railRef.current, y) - x) < 20)); k++) x += back * 14;
      spawnUnit(team, i % 2 ? UnitType.MINE_PERSONAL : UnitType.MINE_TANK, { absolutePos: { x, y }, free: true });
    }
    if (id === 'fortress') cardClockRef.current[team].fortress = now + 150;
    if (id === 'steelrain') cardClockRef.current[team].rain = now + 150;
    const card = cardOf(id);
    pushEvent('command', isWoe(id) ? `${teamName(team)} puts up with ${card.name}` : `${teamName(team)} plays ${card.name}`, team);
    callout(card.suit === 'legend' ? 3 : 0, `${card.icon} ${card.name}`, `${teamName(team)}: ${card.text}`, team);
    if (isWoe(id)) soundService.playWoeSound(); else soundService.playCardSound(card.suit === 'legend');
  };

  // Where a strike does the most good: the foe's ground unit with the most
  // friends around it. Null when they have nothing on the field.
  const thickestCluster = (foe: Team): Vector2D | null => {
    const ground = unitsRef.current.filter(u => u.team === foe && u.health > 0 && !(UNIT_CONFIG[u.type] as any).isFlying &&
      u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM);
    let best: Unit | null = null, most = -1;
    for (const u of ground) {
      let n = 0;
      for (const v of ground) if (Math.abs(v.position.x - u.position.x) < 60 && Math.abs(v.position.y - u.position.y) < 60) n++;
      if (n > most) { most = n; best = u; }
    }
    return best ? { ...best.position } : null;
  };

  const dealHands = (teams: Team[]) => {
    const stage = cardStageRef.current++, now = tickCountRef.current;
    cardDealTickRef.current = now;
    for (const team of teams) {
      const hand = cardsRef.current[team];
      if (hand.offer) playCard(team, hand.offer.ids[0]); // never answered: the first one is yours
      const ids: CardId[] = dealCards(simSeedRef.current, team, stage, hand.owned.filter((id): id is WarCardId => !isWoe(id)), bannedRef.current?.[team], barredCards(mapType, depotsOnRef.current));
      if (ids.length) hand.offer = { stage, ids, at: simNow(), tick: now };
    }
    soundService.playCardSound(false);
  };
  const armyOf = (team: Team) => unitsRef.current.filter(u => u.team === team && u.health > 0).map(u => u.type);
  // @lat: [[lat.md/battle-systems#Battle systems#War Cards#Hard choices]]
  // The hard choice: three bad ones, for both sides at once
  const dealHardChoice = () => {
    const n = woeStageRef.current++, now = tickCountRef.current;
    cardDealTickRef.current = now;
    for (const team of [Team.WEST, Team.EAST]) {
      const hand = cardsRef.current[team];
      if (hand.offer) playCard(team, hand.offer.ids[0]);
      const ids = dealWoes(simSeedRef.current, team, n, hand.owned, armyOf(team), bannedRef.current?.[team]);
      if (ids.length) hand.offer = { stage: WOE_STAGE + n, ids, at: simNow(), tick: now, until: now + WOE_ANSWER };
    }
    soundService.playWoeSound();
  };
  // @lat: [[lat.md/battle-systems#Battle systems#War Cards]]
  // The War Cards part of a tick: open a deal that has come due, let computer
  // sides choose, run the legends that repeat.
  const tickCards = () => {
    const now = tickCountRef.current;
    const stage = cardStageRef.current, quiet = now - cardDealTickRef.current;
    // A bad hand is not to be sat out, neither by waiting nor by the next good one
    for (const team of [Team.WEST, Team.EAST]) {
      const offer = cardsRef.current[team].offer;
      if (offer?.until && now >= offer.until) playCard(team, offer.ids[0]);
    }
    if (cardsOnRef.current && !opRef.current && quiet > 600 && ![Team.WEST, Team.EAST].some(t => cardsRef.current[t].offer?.until)) {
      const progress = gameModeRef.current === 'flags' ? now / FLAGS_TICKS
        : Math.max(gameModeRef.current === 'ctf' ? now / CTF.ticks : 0, winProgress(Team.WEST), winProgress(Team.EAST));
      if (dealDue(stage, progress, now)) dealHands([Team.WEST, Team.EAST]);
      else if (quiet > 900 && woeDue(woeStageRef.current, progress, now)) dealHardChoice();
    }
    for (const team of cpuRef.current.teams) {
      const offer = cardsRef.current[team].offer;
      if (!offer || now - offer.tick < CPU_PICK_DELAY) continue;
      const smart = cpuRef.current.difficulty !== 'easy', army = armyOf(team);
      playCard(team, offer.ids[offer.until ? woePick(simSeedRef.current, team, offer.stage - WOE_STAGE, offer.ids.filter(isWoe), smart, army, moneyRef.current[team])
        : cpuPick(simSeedRef.current, team, offer.stage, offer.ids.filter((id): id is WarCardId => !isWoe(id)), smart, army)]);
    }
    for (const team of [Team.WEST, Team.EAST]) {
      const m = cardModsRef.current[team], clock = cardClockRef.current[team];
      const foe = team === Team.WEST ? Team.EAST : Team.WEST;
      if (m.fortress && now >= clock.fortress) {
        const at = thickestCluster(foe);
        clock.fortress = now + (at ? FORTRESS_TICKS : 120); // nobody to shoot at: look again shortly
        if (at) spawnUnit(team, UnitType.GUNSHIP, { absolutePos: at, free: true });
      }
      // Heavy shells on the crowd of whoever `by` is not
      const shells = (by: Team, at: Vector2D) => {
        for (let k = 0; k < STEEL_RAIN.shells; k++) {
          const target = { x: at.x + (srand() - 0.5) * 2 * STEEL_RAIN.spread, y: at.y + (srand() - 0.5) * 2 * STEEL_RAIN.spread };
          const from = { x: target.x - (by === Team.WEST ? 110 : -110), y: 35 };
          const flight = 40 + k * 9;
          missilesRef.current.push({
            id: simId(), team: by, target, current: from,
            velocity: { x: (target.x - from.x) / flight, y: (target.y - from.y) / flight },
            customDamage: STEEL_RAIN.damage, customRadius: STEEL_RAIN.radius,
          });
        }
        soundService.playRocketSound(at.x);
      };
      if (m.steelrain && now >= clock.rain) {
        const at = thickestCluster(foe);
        clock.rain = now + (at ? STEEL_RAIN_TICKS : 120);
        if (at) shells(team, at);
      }
      if (m.deserting && now >= clock.desert) {
        clock.desert = now + WOE.desertEvery;
        const men = deserters(team);
        if (men.length) desert(men[Math.floor(srand() * men.length)]);
      }
      if (m.mined && now >= clock.mine) {
        clock.mine = now + WOE.mineEvery;
        const lying = unitsRef.current.filter(u => u.team === foe && (u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK) && (u.position.x < CANVAS_WIDTH / 2) === (team === Team.WEST)).length;
        if (lying < WOE.minesMax) mineRoad(team, srand(), srand() < 0.5);
      }
      if (m.spotted && now >= clock.spotted) {
        const at = thickestCluster(team);
        clock.spotted = now + (at ? WOE.shells : 120);
        if (at) shells(foe, at);
      }
    }
  };

  const spawnUnit = useCallback((team: Team, type: UnitType, options?: { offset?: { x: number, y: number }, absolutePos?: { x: number, y: number }, squadId?: string, lane?: SpawnLane, free?: boolean, hp?: number }) => {
    const config = UNIT_CONFIG[type] as any;
    const cards = cardModsRef.current[team], gain = gainOf(team, type);

    // Asymmetric rosters: the other side's exclusives are vetoed outright —
    // same return-false-nothing-charged pattern as the gunboat water check.
    // (NAPALM canisters pass: the exclusive is the AIRSTRIKE that drops them.)
    // `free`: a card's own sortie, outside the roster rules and the rearm clock.
    if (!options?.free && !factionAllowed(team, type, asymOnRef.current)) return false;
    // Campaign roster locks (no airbase held → no strikes, etc.)
    if (!options?.free && bannedRef.current?.[team]?.includes(type)) return false;

    // Fog of war: ordnance called onto ground the launching team cannot see
    // scatters off the aim point — scouting before striking is the counterplay
    if (options?.absolutePos && fogOnRef.current &&
        (AIR_OPS_TYPES.has(type) || type === UnitType.SATELLITE || type === UnitType.SMOKE) &&
        !fogVisibleTo(team, options.absolutePos.x, options.absolutePos.y)) {
      options = {
        ...options,
        absolutePos: {
          x: Math.max(10, Math.min(CANVAS_WIDTH - 10, options.absolutePos.x + (srand() - 0.5) * 2 * FOW_BLIND_SCATTER)),
          y: Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, options.absolutePos.y + (srand() - 0.5) * 2 * FOW_BLIND_SCATTER)),
        },
      };
    }

    // Satellite laser: no delivery vehicle — a designator, then a beam from orbit
    if (type === UnitType.SATELLITE && options?.absolutePos) {
      lasersRef.current.push({
        id: simId(), team,
        x: options.absolutePos.x, y: options.absolutePos.y,
        life: Math.round(LASER_LIFE * gain.last), maxLife: Math.round(LASER_LIFE * gain.last),
        radius: (UNIT_CONFIG[UnitType.SATELLITE] as any).radius * gain.blast,
      });
      soundService.playZapSound(options.absolutePos.x);
      return;
    }

    // Air Command: every air-delivered strike shares one per-team readiness
    // clock — after a launch the squadron rearms before the next can go.
    // Vetoed like the gunboat's water check: return false, nothing is charged.
    if (AIR_OPS_TYPES.has(type) && options?.absolutePos && !options.free) {
      if (tickCountRef.current < airOpsRef.current[team]) {
        // Feed the rejection only to a human — the CPU checks readiness
        // before rolling, so its rare vetoes shouldn't spam the feed
        if (!cpuRef.current.teams.includes(team)) {
          const secs = Math.ceil((airOpsRef.current[team] - tickCountRef.current) / 60);
          pushEvent('command', `${teamName(team)} air command rearming — ready in ${secs}s`, team);
        }
        return false;
      }
      airOpsRef.current[team] = tickCountRef.current +
        Math.round((type === UnitType.NUKE ? AIR_OPS_NUKE_TICKS : AIR_OPS_COOLDOWN_TICKS) * cards.airRearm * gain.rearm);
    }

    // Cruise missile: launched from a ship somewhere off the bottom edge
    if (type === UnitType.CRUISE && options?.absolutePos) {
      const cfg = UNIT_CONFIG[UnitType.CRUISE] as any;
      const startX = options.absolutePos.x + (srand() - 0.5) * 220;
      const startY = CANVAS_HEIGHT + 160;
      const flightTicks = 95;
      missilesRef.current.push({
        id: simId(), team,
        target: { ...options.absolutePos },
        current: { x: startX, y: startY },
        velocity: { x: (options.absolutePos.x - startX) / flightTicks, y: (options.absolutePos.y - startY) / flightTicks },
        isCruise: true,
        customDamage: cfg.damage * gain.damage,
        customRadius: cfg.radius * gain.blast,
      });
      soundService.playRocketSound(options.absolutePos.x);
      return;
    }

    if (type === UnitType.SMOKE && options?.absolutePos) {
      const cfg = UNIT_CONFIG[UnitType.SMOKE] as any;
      smokesRef.current.push({
        id: simId(), team,
        x: options.absolutePos.x, y: options.absolutePos.y,
        life: Math.round(SMOKE_LIFE * gain.last), maxLife: Math.round(SMOKE_LIFE * gain.last), radius: cfg.radius * gain.blast,
      });
      typeStatsRef.current[team].spawned[UnitType.SMOKE] = (typeStatsRef.current[team].spawned[UnitType.SMOKE] || 0) + 1;
      // Canister pop + initial burst of grey billows
      soundService.playFlameSound(options.absolutePos.x);
      for (let k = 0; k < 16; k++) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * cfg.radius * gain.blast * 0.7;
        particlesRef.current.push({
          id: generateId(),
          position: { x: options.absolutePos.x + Math.cos(a) * d, y: options.absolutePos.y + Math.sin(a) * d },
          velocity: { x: (Math.random() - 0.5) * 0.6, y: (Math.random() - 0.5) * 0.6 },
          drag: 0.96, life: 90 + Math.random() * 60,
          color: Math.random() > 0.5 ? '#d6d3d1' : '#a8a29e',
          size: 10 + Math.random() * 12, alt: 2 + Math.random() * 8, altVel: 0.25,
        });
      }
      return;
    }

    // Gunboat must anchor on open water — reject dry-land clicks (no charge).
    // A frozen channel (Winter) is not open water: nothing sails through ice.
    if (type === UnitType.GUNBOAT && options?.absolutePos) {
      const p = options.absolutePos;
      // (and Urban's "river" is the city wall)
      const onWater = mapTypeRef.current !== MapType.URBAN && terrainRef.current.some(t => t.type === 'river' && !t.frozen && !t.thaw && !t.lava && !t.chasm &&
        Math.abs(p.x - t.x) < (t.width ?? 40) / 2 + 16 &&
        Math.abs(p.y - t.y) < (t.height ?? 22) / 2 + 16);
      if (!onWater) {
        pushEvent('command', `${teamName(team)} gunboat needs open water — deployment aborted`, team);
        return false;
      }
    }

    // Tank obstacles: a row of them, which is terrain from here on (obstacles.ts)
    if (type === UnitType.OBSTACLE && options?.absolutePos) {
      const no = (why: string) => { if (!cpuRef.current.teams.includes(team)) pushEvent('command', `${teamName(team)}: ${why}`, team); return false as const; };
      const things = terrainRef.current, row = OBSTACLES.row + gain.row;
      if (things.filter(o => stands(o) && o.owner === team).length + row > OBSTACLES.most) return no(`no more than ${OBSTACLES.most} tank obstacles at a time`);
      if (unitsRef.current.some(u => u.team !== team && u.health > 0 && !u.boarded && !(UNIT_CONFIG[u.type] as any).isFlying && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK &&
        rowAt(options!.absolutePos!, row).some(p => Math.hypot(p.x - u.position.x, p.y - u.position.y) < OBSTACLES.away))) return no('nobody lays obstacles under the enemy\'s nose');
      const spots = rowAt(options.absolutePos, row).filter(p => fits(p, things) && !inGulf(p.x, p.y) && !(railRef.current && Math.abs(railX(railRef.current, p.y) - p.x) < 28) &&
        !bannersRef.current.some(b => Math.hypot(b.home.x - p.x, b.home.y - p.y) < CTF.room));
      if (spots.length < 2) return no('no room for tank obstacles there');
      for (const p of spots) things.push({ id: simId(), x: p.x, y: p.y, type: 'obstacle', size: OBSTACLES.size, state: 'normal', health: OBSTACLES.health * gain.hp, maxHealth: OBSTACLES.health * gain.hp, owner: team, ready: tickCountRef.current + OBSTACLES.lay });
      const sp = typeStatsRef.current[team];
      sp.spawned[type] = (sp.spawned[type] || 0) + 1;
      soundService.playSpawnSound(team === Team.EAST, options.absolutePos.x);
      return;
    }

    if (type === UnitType.BUNKER && options?.absolutePos && inGulf(options.absolutePos.x, options.absolutePos.y)) {
      pushEvent('command', `${teamName(team)}: nobody pours concrete into ${gulfRef.current[0].chasm ? 'a chasm' : 'lava'}`, team);
      return false;
    }
    if (type === UnitType.BUNKER && options?.absolutePos && railRef.current &&
        Math.abs(railX(railRef.current, options.absolutePos.y) - options.absolutePos.x) < 28) {
      pushEvent('command', `${teamName(team)}: no bunkers on the railway line`, team);
      return false;
    }

    if (type === UnitType.BUNKER && options?.absolutePos && bannersRef.current.some(b => Math.hypot(b.home.x - options.absolutePos!.x, b.home.y - options.absolutePos!.y) < CTF.room)) {
      pushEvent('command', `${teamName(team)}: no bunkers on the flag's stand`, team);
      return false;
    }

    if ((type === UnitType.AIRSTRIKE || type === UnitType.AIRBORNE || type === UnitType.MISSILE_STRIKE || type === UnitType.NUKE || type === UnitType.GUNSHIP) && options?.absolutePos) {
      const isMissile = type === UnitType.MISSILE_STRIKE || type === UnitType.NUKE;
      const isGunship = type === UnitType.GUNSHIP;
      const flyover: Flyover = {
        id: simId(),
        team, type,
        targetPos: options.absolutePos,
        currentX: team === Team.WEST ? -250 : CANVAS_WIDTH + 250,
        altitudeY: isMissile ? 35 : (type === UnitType.AIRBORNE ? 45 : 55),
        speed: team === Team.WEST ? (isMissile || isGunship ? 4.5 : 6) : (isMissile || isGunship ? -4.5 : -6),
        dropped: false,
        missileCount: isMissile ? (type === UnitType.NUKE ? 1 : 3) : (isGunship ? 8 : 0),
        health: (config.health || 40) * gain.hull,
        shotTimer: 0,
      };
      flyoversRef.current.push(flyover);
      if (type === UnitType.NUKE) {
        pushEvent('strike', `☢ ${teamName(team)} nuclear strike inbound!`, team);
        callout(3, '☢ Nuclear launch', `${teamName(team)} has gone nuclear`, team);
        cue('nuke', team);
      }
      return;
    }

    let xPos = team === Team.WEST ? 30 : CANVAS_WIDTH - 30;
    // Lane-biased spawn Y: top/mid/bot thirds of the playable band, else anywhere
    const playTop = HORIZON_Y + 50;
    const playH = CANVAS_HEIGHT - HORIZON_Y - 100;
    let yPos =
      options?.lane === 'top' ? playTop + srand() * (playH / 3) :
      options?.lane === 'mid' ? playTop + playH / 3 + srand() * (playH / 3) :
      options?.lane === 'bot' ? playTop + (2 * playH) / 3 + srand() * (playH / 3) :
      playTop + srand() * playH;

    if (options?.absolutePos) { xPos = options.absolutePos.x; yPos = options.absolutePos.y; }
    else if (options?.offset) { xPos += options.offset.x; yPos += options.offset.y; }

    // A bunker is poured, not dropped: it spends BUNKER_BUILD_MS as a building
    // site — no guns, and only a fraction of its concrete — so placing one on
    // top of the enemy is a way to lose $155.
    const isBunker = type === UnitType.BUNKER;

    // Asymmetric doctrine: stamp the faction's stat deltas once, here. HP is
    // baked in; damage/reload/speed ride the unit as multipliers applied at
    // the same commit points as veterancy and the rally surge.
    const mods = asymOnRef.current ? FACTION_MODS[team][type] : undefined;
    const hpMult = (mods?.hp ?? 1) * (isMechanical(type) ? cards.machineHp : isSuppressible(type) ? cards.footHp : 1) * (options?.hp ?? 1);
    const baseHp = config.health * hpMult;

    const newUnit: Unit = {
      id: simId(), team, type,
      position: { x: xPos, y: yPos },
      state: UnitState.MOVING,
      health: isBunker ? baseHp * BUNKER_BUILD_START_HP : baseHp,
      maxHealth: baseHp,
      attackCooldown: 0, targetId: null,
      width: config.width, height: config.height,
      spawnTime: simNow(), isInCover: false,
      squadId: options?.squadId,
      ...(hpMult !== 1 ? { hpMult } : {}),
      ...(mods?.damage ? { dmgMult: mods.damage } : {}),
      ...(mods?.reload ? { reloadMult: mods.reload } : {}),
      ...(mods?.speed ? { speedMult: mods.speed } : {}),
      ...(isBunker ? { buildUntil: simNow() + BUNKER_BUILD_MS, garrison: 0 } : {}),
    };

    if (isBunker) kitOut(newUnit); else commission(newUnit);
    unitsRef.current.push(newUnit);
    if (isBoss(type)) {
      const boss = BOSSES[type];
      if (type === UnitType.MOLE) newUnit.dig = { phase: 'up', until: tickCountRef.current + 160, x: xPos, y: yPos, hp: baseHp }; // a word on the way, and down it goes
      if (type === UnitType.WALKER) newUnit.coil = { phase: 'charge', until: tickCountRef.current + WALKER.charge };
      callout(3, boss.name, boss.coming, team);
      pushEvent('boss', `${teamName(team)} sends in ${/^[AEIOU]/.test(boss.name) ? 'an' : 'a'} ${boss.name}`, team);
      cue('boss', team);
      soundService.playHorn(newUnit.position.x);
      shakeRef.current = Math.max(shakeRef.current, 5);
    }
    if (type !== UnitType.NAPALM && type !== UnitType.MINE_PERSONAL && type !== UnitType.MINE_TANK) {
      soundService.playSpawnSound(team === Team.EAST, newUnit.position.x);
      statsRef.current[team].built++;
    }
    const sp = typeStatsRef.current[team];
    sp.spawned[type] = (sp.spawned[type] || 0) + 1;
  }, []);

  // On his way to the enemy, or home with his flag: he does not stop for a house, a lift, a rock or a view
  const bound = (u: Unit) => !!u.banner || charging(u, tickCountRef.current) || (u.sent ?? 0) > tickCountRef.current;
  // Charge! Up, out of cover, a grenade in the hand (gunnery.ts)
  const sendOff = (u: Unit) => {
    u.abilityUntil = tickCountRef.current + CHARGE.ticks;
    u.abilityReadyAt = tickCountRef.current + CHARGE.every;
    u.grenadeAt = 0;
    u.isInCover = false; u.entrench = 0; u.isEntrenched = false; u.suppressedUntil = undefined;
    soundService.playWhistle(u.position.x);
    for (let k = 0; k < 3; k++) particlesRef.current.push({ id: generateId(), position: { x: u.position.x + (Math.random() - 0.5) * 10, y: u.position.y + 4 }, velocity: { x: (Math.random() - 0.5) * 0.8, y: 0.2 }, drag: 0.92, life: 20 + Math.random() * 10, color: '#a8a29e', size: 4 + Math.random() * 3, alt: 2, altVel: 0.25 });
  };

  // Per-unit order overrides and ability triggers (selection panel). Runs
  // inside the tick via the input pipeline below — never directly from React.
  const applyOrder = ({ team, ids, order, ability }: Extract<SimCommand, { kind: 'order' }>) => {
    {
      {
        const idSet = new Set(ids);
        if (ability) {
          const now = tickCountRef.current;
          const sold: Unit[] = []; // removed AFTER the loop — never splice what you iterate
          unitsRef.current.forEach(u => {
            if (u.team !== team || !idSet.has(u.id) || u.health <= 0 || u.boarded) return;
            if ((u.abilityReadyAt ?? 0) > now) return;
            if (ability === 'overdrive' && u.type === UnitType.TANK) {
              u.abilityUntil = now + OVERDRIVE_DURATION_TICKS;
              u.abilityReadyAt = now + OVERDRIVE_COOLDOWN_TICKS;
            } else if (ability === 'charge' && CHARGERS.has(u.type)) {
              sendOff(u);
            } else if (ability === 'c4' && u.type === UnitType.ENGINEER) {
              // Resolve the demolition target NOW: nearest among enemy-half
              // bridges, enemy bunkers and enemy-held strongpoints. Restricting
              // bridges to the foe's half keeps a mis-click from sending him to
              // blow your own column's crossing.
              const FOE = u.team === Team.WEST ? Team.EAST : Team.WEST;
              const foeHalf = (x: number) => u.team === Team.WEST ? x > CANVAS_WIDTH / 2 : x < CANVAS_WIDTH / 2;
              let bx: number | null = null, by = 0, best = Infinity;
              const consider = (x: number, y: number) => {
                const d = Math.hypot(x - u.position.x, y - u.position.y);
                if (d < best) { best = d; bx = x; by = y; }
              };
              for (const b of terrainRef.current) {
                if (b.type === 'bridge' && b.state !== 'broken' && !b.natural && foeHalf(b.x)) consider(b.x, b.y);
                else if (b.type === 'building' && b.occupiable && b.state !== 'burnt' && b.occupant === FOE) consider(b.x, b.y);
              }
              for (const e of unitsRef.current) {
                if (e.team === FOE && e.type === UnitType.BUNKER && e.health > 0) consider(e.position.x, e.position.y);
              }
              for (const d of depotsRef.current) if (d.owner === FOE && d.stock > 0) consider(d.gx, d.gy);
              if (bx !== null) {
                u.c4X = bx; u.c4Y = by;
                u.abilityReadyAt = now + C4_COOLDOWN_TICKS;
              } // no target on the field: the order fizzles, no cooldown burned
            } else if (ability === 'sell' && u.type === UnitType.BUNKER) {
              // Decommission: the crew walks out unharmed (unlike a destruction
              // spill), half the concrete comes back as cash, and the bunker is
              // removed cleanly — no death FX, no wreck, no 'lost' tally.
              const cfg = UNIT_CONFIG[UnitType.BUNKER] as any;
              const back = u.team === Team.WEST ? -1 : 1;
              (u.passengers || []).forEach((p, idx) => {
                p.boarded = false;
                p.state = UnitState.MOVING;
                p.position.x = Math.max(10, Math.min(CANVAS_WIDTH - 10, u.position.x + back * (16 + idx * 5)));
                p.position.y = Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, u.position.y + ((idx % 3) - 1) * 14));
                if (!unitsRef.current.includes(p)) unitsRef.current.push(p);
              });
              u.passengers = [];
              u.garrison = 0;
              const refund = Math.round(cfg.cost * BUNKER_SELL_REFUND);
              moneyRef.current[u.team] += refund;
              sold.push(u);
              pushEvent('command', `${teamName(u.team)} bunker decommissioned (+$${refund}) — the crew regroups`, u.team);
              soundService.playCrackSound(u.position.x);
              for (let k = 0; k < 10; k++) {
                particlesRef.current.push({
                  id: generateId(),
                  position: { x: u.position.x + (Math.random() - 0.5) * 24, y: u.position.y + (Math.random() - 0.5) * 18 },
                  velocity: { x: (Math.random() - 0.5) * 1.2, y: (Math.random() - 0.5) * 1.2 },
                  drag: 0.92, life: 24 + Math.random() * 18,
                  color: k % 2 === 0 ? '#a8a29e' : '#78716c',
                  size: 4 + Math.random() * 5, alt: 2 + Math.random() * 8, altVel: 0.5,
                });
              }
            }
          });
          for (const s of sold) {
            const at = unitsRef.current.indexOf(s);
            if (at >= 0) unitsRef.current.splice(at, 1);
          }
          return;
        }
        unitsRef.current.forEach(u => {
          if (u.team !== team || !idSet.has(u.id)) return;
          if (order === null) delete u.orders;
          else if (order !== undefined) u.orders = order;
        });
      }
    }
  };

  // ── Tick-stamped input pipeline ──────────────────────────────────────────
  // Every gameplay intent is scheduled for a tick and executed at the START
  // of that tick in a stable order (tick, then arrival). React effects only
  // ENQUEUE — effect timing is frame-dependent, and lockstep needs both
  // clients to execute a command on the same tick. Local play schedules for
  // the next tick (imperceptible); online play raises the delay so the same
  // command reaches the peer before its execution tick comes up.
  const pendingInputsRef = useRef<{ tick: number, seq: number, cmd: SimCommand }[]>([]);
  const inputSeqRef = useRef(0);
  const inputDelayTicksRef = useRef(0); // lockstep will raise this
  const scheduleInput = (cmd: SimCommand, atTick?: number) => {
    // Online: local intents go to the lockstep scheduler, which bundles them,
    // mirrors them to the peer and hands them back for an agreed future tick.
    // (Explicit atTick stays local — that's the harness poking the pipeline.)
    if (lockstepRef.current && atTick === undefined) { lockstepRef.current.localInput(cmd); return; }
    pendingInputsRef.current.push({
      tick: atTick ?? (tickCountRef.current + inputDelayTicksRef.current),
      seq: inputSeqRef.current++,
      cmd,
    });
  };
  const leaveWheel = (team: Team) => {
    const helm = helmRef.current[team];
    const u = unitsRef.current.find(o => o.id === helm.id);
    if (u) u.byHand = false;
    helm.id = null; helm.fire = false;
    markRef.current[team] = null;
  };
  // @lat: [[lat.md/battle-systems#Battle systems#Depots]]
  // The depot the next purchase arrives at, or null: it starts at home. unload() takes the load
  const roadTo = (team: Team, type: UnitType, lane?: SpawnLane): Depot | null => {
    if (!depotsOnRef.current || (DEPOTS_FOR && team !== DEPOTS_FOR) || !travels(type, cardModsRef.current[team].quarter)) return null;
    return depotsRef.current[frontFor(depotsRef.current, team, lane, tickCountRef.current)] ?? null;
  };
  /** Everybody on the field from place `from` on has just come up through a depot */
  const fillPouches = (from: number) => { for (let i = from; i < unitsRef.current.length; i++) unitsRef.current[i].freshUntil = simNow() + POUCHES_MS; };
  const unload = (d: Depot, team: Team) => {
    d.stock--;
    depotStatsRef.current[team].came++;
    for (let k = 0; k < 5; k++) particlesRef.current.push({ id: generateId(), position: { x: d.gx + (Math.random() - 0.5) * 26, y: d.gy + (Math.random() - 0.5) * 18 }, velocity: { x: (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 0.4 }, drag: 0.93, life: 26 + Math.random() * 16, color: '#b8a58a', size: 4 + Math.random() * 4, alt: 2, altVel: 0.3 });
  };

  // @lat: [[lat.md/game-loop#Game loop#From order to unit]]
  const execInput = (cmd: SimCommand) => {
    switch (cmd.kind) {
      case 'spawn': {
        const { team, type, lane } = cmd;
        const pos = cmd.absolutePos && {
          x: Math.max(0, Math.min(CANVAS_WIDTH, cmd.absolutePos.x)),
          y: Math.max(0, Math.min(CANVAS_HEIGHT, cmd.absolutePos.y)),
        };
        // The shop is sim state too: price, purse and placement are decided
        // here, on both peers, never taken from the message.
        const price = UNIT_CONFIG[type].cost;
        if (!canPlace(team, type, pos) || moneyRef.current[team] < price) break;
        let ok: void | false = undefined;
        const road = cmd.front && !pos ? roadTo(team, type, lane) : null, here = unitsRef.current.length;
        if (type === UnitType.SOLDIER) {
          const squadId = simId();
          const men = squadOf(cardModsRef.current[team]);
          for (let i = 0; i < men; i++) {
            const offset = { x: (i % 2 ? 8 : -8) + srand() * 4 - 2, y: Math.floor(i / 2) * 15 - 10 + srand() * 4 - 2 };
            ok = spawnUnit(team, type, { squadId, lane, offset, absolutePos: road ? { x: road.gx + offset.x, y: road.gy + offset.y } : undefined });
          }
        } else {
          ok = spawnUnit(team, type, { absolutePos: road ? { x: road.gx, y: road.gy } : pos, lane, squadId: type === UnitType.AIRBORNE ? simId() : undefined });
        }
        // A vetoed spawn (gunboat on dry land, locked air command) is free
        if (ok !== false) { moneyRef.current[team] -= price; if (road) { unload(road, team); fillPouches(here); } }
        break;
      }
      case 'command': runCommand(cmd.team, cmd.cmd); break;
      case 'upgrade': upgrade(cmd.team, cmd.type); break;
      case 'card': {
        const offer = cardsRef.current[cmd.team].offer;
        if (offer && offer.stage === cmd.stage && offer.ids[cmd.index]) playCard(cmd.team, offer.ids[cmd.index]);
        break;
      }
      case 'order': applyOrder(cmd); break;
      case 'stance':
        // The hard CPU steers its own stance — never let UI state overwrite it
        if (!cpuRef.current.teams.includes(cmd.team)) {
          stancesRef.current = { ...stancesRef.current, [cmd.team]: cmd.stance };
        }
        break;
      case 'focus':
        if (cmd.targetId === LANDMARK_ID) { // on, and with the next click off again
          const lm = landmarkRef.current;
          if (lm && !lm.fell) lm.marked[cmd.team] = !lm.marked[cmd.team];
          break;
        }
        focusRef.current[cmd.team] = { targetId: cmd.targetId, until: simNow() + 6000 };
        break;
      case 'wheel': {
        if (cpuRef.current.teams.includes(cmd.team)) break;
        leaveWheel(cmd.team);
        const u = cmd.id !== null && unitsRef.current.find(o => o.id === cmd.id && o.team === cmd.team);
        if (!u || !canDrive(u, simNow())) break;
        const aim = cmd.team === Team.WEST ? 0 : Math.PI;
        Object.assign(helmRef.current[cmd.team], { id: u.id, mx: 0, my: 0, aim: Math.round(aim * 1000), reach: 0, fire: false, hp: u.health });
        u.byHand = true; u.aim = aim; u.isInCover = false;
        break;
      }
      case 'stick': {
        const helm = helmRef.current[cmd.team];
        if (helm.id) Object.assign(helm, { mx: cmd.mx, my: cmd.my, aim: cmd.aim, reach: cmd.reach, fire: cmd.fire });
        break;
      }
    }
  };
  const drainInputs = () => {
    const q = pendingInputsRef.current;
    if (!q.length) return;
    const nowTick = tickCountRef.current;
    const due = q.filter(i => i.tick <= nowTick).sort((a, b) => a.tick - b.tick || a.seq - b.seq);
    if (!due.length) return;
    pendingInputsRef.current = q.filter(i => i.tick > nowTick);
    due.forEach(i => execInput(i.cmd));
  };

  useEffect(() => {
    if (cardQueue && cardQueue.length > 0) {
      cardQueue.forEach(c => scheduleInput({ kind: 'card', team: c.team, stage: c.stage, index: c.index }));
      clearCardQueue?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardQueue, clearCardQueue]);

  useEffect(() => {
    if (commandQueue.length > 0) {
      commandQueue.forEach(c => scheduleInput(c.cmd === 'upgrade' ? { kind: 'upgrade', team: c.team, type: c.type! } : { kind: 'command', team: c.team, cmd: c.cmd }));
      clearCommandQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commandQueue, clearCommandQueue]);

  useEffect(() => {
    if (orderQueue.length > 0) {
      orderQueue.forEach(({ team, ids, order, ability }) => {
        if (ability === 'wheel') takeWheelRef.current(team, ids); else scheduleInput({ kind: 'order', team, ids, order, ability });
      });
      clearOrderQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderQueue, clearOrderQueue]);

  useEffect(() => {
    if (spawnQueue.length > 0) {
      spawnQueue.forEach(req => scheduleInput({ kind: 'spawn', ...req }));
      clearSpawnQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spawnQueue, clearSpawnQueue]);

  // FX telemetry: particles ALIVE decays every tick, so sampling it cannot tell
  // you how big one shot was. These are monotonic counts of what was created.
  const fxStatsRef = useRef({ grenades: 0, shots: 0, fireParticles: 0, hits: 0, impactParticles: 0, breakthroughs: 0, breakthroughParticles: 0, fireballs: 0, planesDown: 0 });

  // A blast you can feel: one procedural fireball (FireFx.tsx). `r` is roughly
  // the radius of the burning ball in world units. Cosmetic, never sim state.
  const fireball = (x: number, y: number, r: number, alt = 6) => {
    fxStatsRef.current.fireballs++;
    particlesRef.current.push({ id: generateId(), position: { x, y }, life: FIREBALL_LIFE, color: '#f97316', size: r, alt, altVel: 0.35, isFireball: true });
  };

  // Shot out of the sky, or a boat going under. The unit is gone from the rules at that very
  // tick; what is left of it takes a moment longer (Downed in GameScene). For the eye only
  const bringDown = (u: Unit) => {
    const sinks = !ALTITUDE[u.type], a = sinks || u.rotation === undefined ? facingOf(u) : -u.rotation, v = Math.min(2.4, (UNIT_CONFIG[u.type] as any).speed ?? 1);
    particlesRef.current.push({
      id: generateId(), position: { ...u.position }, life: sinks ? SINK_TICKS : 600, color: '#000', size: 1, rot: a, downed: { type: u.type, team: u.team, id: u.id, grade: u.grade },
      ...(sinks ? {} : { alt: ALTITUDE[u.type], altVel: 0.12, fall: 0.014, velocity: { x: Math.cos(a) * v, y: Math.sin(a) * v }, drag: 0.994 }),
    });
  };
  // The small one jumps to the height of a belt and throws splinters round about; the big one
  // stays where it is and throws the ground up
  const mineBlast = (x: number, y: number, big: boolean, radius: number) => {
    const push = (p: Omit<Particle, 'id'>) => particlesRef.current.push({ id: generateId(), ...p });
    push({ position: { x, y }, life: 18, color: big ? '#fdba74' : '#fde8c0', size: radius * 1.8, isShockwave: true });
    fireball(x, y, big ? 25 : 12, big ? 5 : 11);
    const round = (n: number, f: (cos: number, sin: number, k: number) => void) => { for (let k = 0; k < n; k++) { const a = (k + Math.random()) / n * Math.PI * 2; f(Math.cos(a), Math.sin(a), k); } };
    if (!big) round(14, (c, s) => push({ position: { x: x + c * 4, y: y + s * 4 }, velocity: { x: c * 3.2, y: s * 3.2 }, drag: 0.97, life: 9 + Math.random() * 5, color: '#ffe2a0', size: 0.9, alt: 10, altVel: -0.35 }));
    // Clods, and the dust they leave hanging
    round(big ? 24 : 9, (c, s, k) => { const v = 0.25 + Math.random() * (big ? 1.1 : 0.8); push({ position: { x: x + c * 3, y: y + s * 3 }, velocity: { x: c * v, y: s * v }, drag: 0.985, life: 46 + Math.random() * 26, color: ['#4a3823', '#7a5f3e', '#2f2519'][k % 3], size: (big ? 1.4 : 0.9) + Math.random() * (big ? 2.6 : 1.3), alt: 2, altVel: (big ? 1.3 : 0.8) + Math.random() * (big ? 1.5 : 0.8), fall: 0.055 }); });
    round(big ? 9 : 5, (c, s) => push({ position: { x: x + c * 6, y: y + s * 6 }, velocity: { x: c * 0.7, y: s * 0.5 }, drag: 0.94, life: 48 + Math.random() * 24, color: Math.random() < 0.5 ? '#8f7d5e' : '#6f6048', size: (big ? 5 : 3) + Math.random() * 3, alt: 3, altVel: 0.12 }));
  };
  // What a drone lets go of over its target. The hit is the round's, this is what one sees of it
  const dropBomb = (u: Unit, on: Unit) => {
    const t = 14, from = ALTITUDE[u.type]! - 4;
    particlesRef.current.push({
      id: generateId(), position: { ...u.position }, velocity: { x: (on.position.x - u.position.x) / t, y: (on.position.y - u.position.y) / t }, life: 40, color: '#1f2116', size: 1.5,
      alt: from, altVel: -0.7, fall: 0.12, bursts: 6,
    });
  };
  const stepDowned = (p: Particle) => {
    const near = (n: number) => (Math.random() - 0.5) * n;
    if (p.alt === undefined) { // a boat: it burns while there is something of it left to burn, then come the bubbles
      if (p.life % 5 === 0 && p.life > SINK_TICKS * 0.35) particlesRef.current.push({ id: generateId(), position: { x: p.position.x + near(16), y: p.position.y + near(6) }, velocity: { x: 0.12, y: 0 }, life: 70, color: p.life % 2 ? '#292524' : '#44403c', size: 5 + Math.random() * 5, alt: 7, altVel: 0.55 });
      if (p.life % 3 === 0) particlesRef.current.push({ id: generateId(), position: { x: p.position.x + near(32), y: p.position.y + near(12) }, life: 24, color: '#e6f3f5', size: 1 + Math.random() * 2.2, alt: 0.6, altVel: 0.05 });
      return;
    }
    if (p.alt > 0) {
      if (p.life % 2) particlesRef.current.push({ id: generateId(), position: { x: p.position.x + near(3), y: p.position.y + near(3) }, life: 46 + Math.random() * 24, color: p.life % 4 === 1 ? '#1c1917' : '#57534e', size: 3 + Math.random() * 3.5, alt: p.alt + 1, altVel: 0.18 });
      if (p.life % 7 === 0) particlesRef.current.push({ id: generateId(), position: { x: p.position.x + near(3), y: p.position.y + near(3) }, life: 16, color: '#fb923c', size: 3 + Math.random() * 3, alt: p.alt, altVel: 0.1 });
      return;
    }
    p.life = 0; // down
    const big = p.downed!.type !== UnitType.DRONE, { x, y } = p.position;
    if (big) soundService.playLargeExplosion(x); else soundService.playExplosionSound(x);
    fireball(x, y, big ? 24 : 11);
    particlesRef.current.push({ id: generateId(), position: { x, y }, life: 500, color: '#1c1917', size: big ? 18 : 8, isGroundDecal: true });
    if (big) particlesRef.current.push({ id: generateId(), position: { x, y }, life: 14, color: '#fdba74', size: 30, isShockwave: true });
    for (let k = 0; k < (big ? 14 : 6); k++) particlesRef.current.push({
      id: generateId(), position: { x: x + near(10), y: y + near(8) }, velocity: { x: (p.velocity?.x ?? 0) * 0.5 + near(2.4), y: (p.velocity?.y ?? 0) * 0.5 + near(1.6) }, drag: 0.97,
      life: 40 + Math.random() * 30, color: ['#f97316', '#44403c', '#292524'][k % 3], size: 2.5 + Math.random() * 4, alt: 3, altVel: 0.7 + Math.random() * 0.9, fall: 0.03,
    });
  };

  // One tick of every particle's life
  const stepParticles = () => {
    // Backwards loop: splicing inside forEach skips elements and is O(n²)
    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
      const p = particlesRef.current[i];
      if (p.velocity) {
        p.position.x += p.velocity.x;
        p.position.y += p.velocity.y;
        if (p.drag) {
          p.velocity.x *= p.drag;
          p.velocity.y *= p.drag;
        }
      }
      if (p.altVel !== undefined) {
        p.alt = (p.alt ?? 0) + p.altVel;
        p.altVel = p.fall ? p.altVel - p.fall : p.altVel * 0.99;
        if (p.alt < 0) p.alt = 0;
      }
      if (p.downed) stepDowned(p);
      else if (p.bursts && (p.alt ?? 0) <= 7) { fireball(p.position.x, p.position.y, p.bursts, 7); p.life = 0; }
      if (--p.life <= 0) particlesRef.current.splice(i, 1);
    }
  };

  // ── Headquarters ──────────────────────────────────────────────────────────
  // Each side's stands behind its own edge and comes apart as the enemy's score
  // climbs (Headquarters.tsx, `hqStage`). Scenery: it follows the score, and
  // nothing in the sim reads it.
  const hqRef = useRef<Record<Team, number>>({ [Team.WEST]: 0, [Team.EAST]: 0 });
  const hqBlast = (team: Team, power: number) => {
    const x = team === Team.WEST ? -HQ_OUT : CANVAS_WIDTH + HQ_OUT, inward = team === Team.WEST ? 1 : -1;
    const near = (n: number) => (Math.random() - 0.5) * n;
    for (let k = 0; k < 1 + power; k++) fireball(x + near(40), HQ_Y + near(80), power >= 4 ? 34 + Math.random() * 26 : 17 + power * 3 + Math.random() * 8, 10 + Math.random() * 14);
    const at = { x, y: HQ_Y + near(40) };
    particlesRef.current.push({ id: generateId(), position: { ...at }, life: 24, color: '#fdba74', size: 60 + power * 30, isShockwave: true });
    for (let k = 0; k < 14 + power * 12; k++) {
      const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * (1.2 + power * 0.5);
      particlesRef.current.push({
        id: generateId(), position: { ...at }, velocity: { x: Math.cos(a) * s + inward * 0.4, y: Math.sin(a) * s }, drag: 0.97,
        life: 45 + Math.random() * 60, color: ['#44403c', '#78716c', '#f97316', '#292524'][k % 4], size: 3 + Math.random() * 5,
        alt: 12, altVel: 0.8 + Math.random() * (0.9 + power * 0.35),
      });
    }
    shakeRef.current = Math.max(shakeRef.current, 3 + power * 4);
    if (power >= 3) soundService.playLargeExplosion(x); else soundService.playExplosionSound(x);
  };

  // ── Sim checksum ─────────────────────────────────────────────────────────
  // FNV-1a over everything the simulation owns, hashing float BITS (never
  // strings or rounded values). Two lockstep clients on the same seed and
  // input schedule must produce identical hashes at identical ticks — any
  // mismatch is a desync. Arrays are iterated in index order only; Map/Set/
  // object-key order is never part of the sim and must not enter the hash.
  const checksumBufRef = useRef<{ f: Float64Array, u: Uint32Array } | null>(null);
  if (!checksumBufRef.current) {
    const f = new Float64Array(1);
    checksumBufRef.current = { f, u: new Uint32Array(f.buffer) };
  }
  // @lat: [[lat.md/online-play#Online multiplayer (lockstep netcode)#Verification]]
  const simChecksum = (): number => {
    const { f, u } = checksumBufRef.current!;
    let h = 0x811c9dc5 >>> 0;
    const mix = (n: number) => { h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0; };
    const mixF = (x: number) => { f[0] = x; mix(u[0]); mix(u[1]); };
    const mixS = (s: string | null | undefined) => { if (!s) { mix(0); return; } for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i)); };
    mix(tickCountRef.current); mix(simIdRef.current); mix(simDrawsRef.current);
    mixF(moneyRef.current[Team.WEST]); mixF(moneyRef.current[Team.EAST]);
    mix(scoreRef.current[Team.WEST]); mix(scoreRef.current[Team.EAST]);
    mix(baseHPRef.current[Team.WEST]); mix(baseHPRef.current[Team.EAST]);
    mixS(weatherRef.current); mixS(nextWeatherRef.current); mixF(weatherTimerRef.current);
    mix(incomeLevelRef.current[Team.WEST]); mix(incomeLevelRef.current[Team.EAST]);
    for (const t of [Team.WEST, Team.EAST]) for (const k of upgradable) mix(upgradesRef.current[t][k] ?? 0);
    mixF(rallyRef.current[Team.WEST].until); mixF(rallyRef.current[Team.WEST].readyAt);
    mixF(rallyRef.current[Team.EAST].until); mixF(rallyRef.current[Team.EAST].readyAt);
    mix(airOpsRef.current[Team.WEST]); mix(airOpsRef.current[Team.EAST]);
    mix(cardStageRef.current); mix(woeStageRef.current);
    for (const t of [Team.WEST, Team.EAST]) { mix(counterRef.current[t].called); mix(counterRef.current[t].pushUntil); }
    for (const t of [Team.WEST, Team.EAST]) {
      const hand = cardsRef.current[t];
      mixS(hand.owned.join()); mixS(hand.offer?.ids.join());
    }
    mixS(stancesRef.current[Team.WEST]); mixS(stancesRef.current[Team.EAST]);
    const cap = (c: CapturePoint) => { mixS(c.owner ?? ''); mixF(c.progress); };
    cap(captureRef.current); flankCapsRef.current.forEach(cap); goldMinesRef.current.forEach(cap); flagGridRef.current.forEach(cap);
    for (const b of bannersRef.current) { mixF(b.x); mixF(b.y); mixS(b.carrier ?? ''); mix(b.down ?? -1); }
    for (const un of unitsRef.current) {
      mixS(un.id); mixS(un.team); mixS(un.type);
      mixF(un.position.x); mixF(un.position.y);
      mixF(un.health); mixF(un.maxHealth); mixF(un.attackCooldown);
      mix(un.kills || 0); mix(un.veterancy || 0); mix(un.podAt || 0); mix(un.podSecond ? 1 : 0); if (un.salvo) { mix(un.salvo.left); mix(un.salvo.next); mix(un.salvo.x); mix(un.salvo.y); }
      mixF(un.suppressedUntil || 0); mix(un.boarded ? 1 : 0); mix(un.isEntrenched ? 1 : 0);
      mixS(un.targetId); mixS(un.orders ?? '');
      mixF(un.freshUntil || 0);
      if (un.dig) { mixS(un.dig.phase); mix(un.dig.until); mixF(un.dig.x); mixF(un.dig.y); }
      if (un.coil) { mixS(un.coil.phase); mix(un.coil.until); }
      if (un.vel) { mixF(un.vel.x); mixF(un.vel.y); }
    }
    for (const p of projectilesRef.current) {
      mixS(p.id); mixF(p.position.x); mixF(p.position.y);
      mixF(p.velocity.x); mixF(p.velocity.y); mixF(p.damage); mixF(p.distanceTraveled);
    }
    for (const t of terrainRef.current) {
      mixS(t.id); mixF(t.x); mixF(t.y); mixS(t.type); mixF(t.health ?? -1);
      mixS(t.state ?? ''); mixS(t.occupant ?? ''); mix(t.garrisonUnits?.length ?? 0); mix(t.fuse ?? 0); mix(t.ready ?? 0); mixS(t.owner);
    }
    for (const fl of flyoversRef.current) { mixS(fl.id); mixF(fl.currentX); mixF(fl.health); mix(fl.missileCount || 0); }
    for (const m of missilesRef.current) { mixS(m.id); mixF(m.current.x); mixF(m.current.y); }
    for (const sm of smokesRef.current) { mixS(sm.id); mixF(sm.x); mixF(sm.y); mixF(sm.life); }
    for (const c of cratesRef.current) { mixS(c.id); mixF(c.x); mixF(c.y); mixF(c.alt); mixF(c.life); mixS(c.type); }
    for (const t of [Team.WEST, Team.EAST]) {
      const h = helmRef.current[t];
      mixS(h.id); mix(h.mx); mix(h.my); mix(h.aim); mix(h.reach); mix(h.fire ? 1 : 0); mixF(h.hp);
    }
    mixF(windRef.current.dir); mixF(windRef.current.force);
    for (const d of depotsRef.current) { mixS(d.owner ?? ''); mix(d.stock); mix(d.next); mixF(d.hp); mix(d.blown); mix(d.foe ? 1 : 0); mixF(d.gx); mixF(d.gy); }
    mix(nextTrainRef.current);
    mix(nextForceRef.current);
    const lm = landmarkRef.current;
    if (lm) { mixS(lm.kind); mixF(lm.x); mixF(lm.y); mixF(lm.hp); mix(lm.fell); mix(lm.marked[Team.WEST] ? 1 : 0); mix(lm.marked[Team.EAST] ? 1 : 0); }
    for (const m of meteorsRef.current) { mixF(m.x); mixF(m.y); mix(m.at); }
    for (const t of throesRef.current) { mixS(t.id); mixF(t.x); mixF(t.y); mix(t.at); }
    const fc = forceRef.current;
    if (fc) { mixS(fc.kind); mixF(fc.x); mixF(fc.y); mix(fc.end); mix(fc.done); mix(fc.spots.length); mixF(fc.hp); }
    if (trainRef.current) { mixF(trainRef.current.y); mixF(trainRef.current.hp); trainRef.current.sacks.forEach(mix); }
    for (const c4 of c4Ref.current) { mixS(c4.id); mixF(c4.x); mixF(c4.y); mix(c4.fuse); }
    for (const L of lasersRef.current) { mixS(L.id); mixF(L.x); mixF(L.y); mixF(L.life); }
    return h >>> 0;
  };
  // Checkpoint hashes recorded at fixed ticks so two clients (or two runs)
  // can be compared tick-for-tick after the fact. The info journal beside it
  // is the desync triage kit: WHICH aggregate diverged first (entity count?
  // rng draws? money?) points straight at the offending subsystem.
  const checksumLogRef = useRef<Record<number, number>>({});
  const checksumInfoRef = useRef<Record<number, string>>({});

  const update = useCallback(() => {
    // 'time' feeds steering commits and hover-bob MOVEMENT — sim state, so it
    // must come off the sim clock, not the wall.
    tickCountRef.current++;
    const time = simNow();
    // Scheduled inputs for this tick land before anything moves or shoots.
    // Online, the lockstep scheduler is the source of truth for BOTH sides'
    // commands (host's first — canonical order); local pending inputs still
    // drain for harness pokes.
    if (lockstepRef.current) {
      for (const cmd of lockstepRef.current.commandsFor(tickCountRef.current)) execInput(cmd);
    }
    drainInputs();
    // Determinism checkpoint every 150 ticks (~2s of sim time). Online, the
    // hash also goes to the peer, and any peer hash for a tick we've logged
    // must match — the first mismatch is a desync and ends the match honestly.
    if (tickCountRef.current % 150 === 0) {
      const h = simChecksum();
      checksumLogRef.current[tickCountRef.current] = h;
      checksumInfoRef.current[tickCountRef.current] =
        `u${unitsRef.current.length} p${projectilesRef.current.length} d${simDrawsRef.current} id${simIdRef.current}` +
        ` $${moneyRef.current[Team.WEST].toFixed(2)}/${moneyRef.current[Team.EAST].toFixed(2)}` +
        ` fly${flyoversRef.current.length} t${terrainRef.current.length}`;
      if (lockstepRef.current && !desyncedRef.current) {
        onNetChecksumRef.current?.(tickCountRef.current, h);
        const peer = peerChecksumsRef?.current;
        if (peer) {
          for (const key of Object.keys(peer)) {
            const t = Number(key);
            const mine = checksumLogRef.current[t];
            if (mine === undefined) continue; // peer is ahead of us — compare when we get there
            if (mine !== peer[t]) {
              desyncedRef.current = true;
              onDesyncRef.current?.(t);
            }
            delete peer[t];
          }
        }
      }
    }
    // Staggers O(terrain)/O(units) searches: each unit re-evaluates every 4th tick
    const isSearchTick = (u: Unit) =>
      ((tickCountRef.current + u.id.charCodeAt(0) + u.id.charCodeAt(u.id.length - 1)) & 3) === 0;

    // Behind a flag, on dry land, off the rails and clear of whatever stands there
    const clearBehind = (x: number, y: number, team: Team): Vector2D => {
      const back = team === Team.WEST ? -1 : 1;
      const blocks = (t: TerrainObject, px: number, py: number, tight: boolean) => {
        if (t.type === 'river' || t.type === 'bridge' || t.type === 'building') {
          const w = t.width || t.size * 2.6, h = t.height || t.size * 2;
          return Math.abs(t.x - px) < w / 2 + 18 && Math.abs(t.y - py) < h / 2 + 14;
        }
        if (t.type === 'rail' || t.type === 'hill' || t.state === 'broken') return false;
        return Math.hypot(t.x - px, t.y - py) < (t.type === 'barrel' ? FUEL.trees + 4 : tight ? t.size * 0.35 + 8 : t.type === 'tree' ? HEAT + 14 : t.size * 0.5 + 16);
      };
      // Near the flag if it can be had, between the rocks if it must, and only then further back
      for (const [from, to, tight] of [[30, 78, false], [30, 78, true], [90, 174, false]] as const) for (let d = from; d <= to; d += 12) for (const side of [0, 24, -24, 48, -48]) {
        const px = x + back * d, py = y + side;
        if (py < HORIZON_Y + 26 || py > CANVAS_HEIGHT - 26) continue;
        if (railRef.current && Math.abs(railX(railRef.current, py) - px) < 30) continue;
        if (!terrainRef.current.some(t => blocks(t, px, py, tight))) return { x: px, y: py };
      }
      return { x: x + back * 30, y };
    };

    // A tree catches fire. Whoever hid behind it had better not, and what it does
    // from then on is in the terrain pass (wildfire.ts)
    const flammable = airFor(mapType);
    // @lat: [[lat.md/battle-systems#Battle systems#Chain reactions]]
    const ignite = (t: TerrainObject) => {
      if (!flammable || (t.type !== 'tree' && t.type !== 'bush') || t.state === 'burning' || t.state === 'burnt' || t.state === 'broken') return;
      t.state = 'burning';
      t.health = 500 + fireRngRef.current!() * 500;
      for (const o of unitsRef.current) if (o.isInCover && Math.hypot(o.position.x - t.x, o.position.y - t.y) < 30) { o.isInCover = false; o.coverEnterTime = undefined; }
    };
    // Break a battlefield prop: crates splinter, barrels cook off with a small
    // neutral blast (damages both teams), light the next barrel's fuse and the
    // tree beside them.
    // A tree comes down: debris, no longer cover or a solid, swept like a broken prop.
    // `way` is where it was pushed (map radians), for the picture: Forest.tsx lets it fall there
    const fellTree = (t: TerrainObject, way?: number) => {
      t.state = 'broken';
      t.health = 720; // ~12s
      t.rot = way ?? (t.x * 7.3 + t.y * 3.1) % 6.283;
      soundService.playCrackSound(t.x);
      // Splintered wood + a flurry of leaves off the falling crown
      for (let k = 0; k < 10; k++) {
        const leafy = t.type === 'bush' || k % 2 === 0;
        particlesRef.current.push({
          id: generateId(),
          position: { x: t.x + (Math.random() - 0.5) * 16, y: t.y + (Math.random() - 0.5) * 12 },
          velocity: { x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.6 },
          drag: 0.92,
          life: 20 + Math.random() * 25,
          color: leafy ? (Math.random() < 0.5 ? '#16a34a' : '#365314') : (Math.random() < 0.5 ? '#713f12' : '#92400e'),
          size: 2.5 + Math.random() * 4,
          alt: 4 + Math.random() * 10, altVel: leafy ? 0.15 : -0.2,
        });
      }
      // Anyone sheltering behind it is suddenly in the open
      unitsRef.current.forEach(o => {
        if (o.isInCover && Math.hypot(o.position.x - t.x, o.position.y - t.y) < 30) {
          o.isInCover = false;
          o.coverEnterTime = undefined;
        }
      });
    };
    // What lies at a depot is ammunition for the most part
    const hitDepot = (d: Depot, dmg: number) => {
      const tick = tickCountRef.current;
      if (!d.owner || d.stock < 1 || tick < d.blown) return;
      d.hp -= dmg;
      if (d.hp > 0) return;
      const bang = upInSmoke(d.stock), { gx: x, gy: y, owner } = d;
      depotStatsRef.current[owner].blown++;
      d.stock = 0; d.hp = DEPOT_HP; d.blown = tick + BLOWN_TICKS;
      for (const u of unitsRef.current) {
        const far = Math.hypot(u.position.x - x, u.position.y - y);
        if (far > bang.r || u.boarded || u.leap || u.health <= 0 || (UNIT_CONFIG[u.type] as any).isFlying) continue;
        u.health -= (isSuppressible(u.type) ? bang.foot : bang.hull) * (1 - 0.5 * far / bang.r);
        u.lastHitTime = simNow();
      }
      pushEvent('strike', `${teamName(owner)}'s depot ${['up north', 'in the centre', 'down south'][depotsRef.current.indexOf(d)]} goes up`, owner);
      soundService.playLargeExplosion(x);
      shakeRef.current = Math.max(shakeRef.current, 6);
      fireball(x, y, bang.r * 0.55); fireball(x + 14, y - 8, bang.r * 0.3, 14); fireball(x - 12, y + 9, bang.r * 0.34, 9);
      for (let k = 0; k < 22; k++) particlesRef.current.push({
        id: generateId(), position: { x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 14 }, velocity: { x: (Math.random() - 0.5) * 3.4, y: (Math.random() - 0.5) * 2.6 }, drag: 0.94,
        life: 34 + Math.random() * 40, color: ['#fbbf24', '#f97316', '#57534e', '#6b4f2a'][k % 4], size: 3 + Math.random() * 5, alt: 6 + Math.random() * 10, altVel: 1 + Math.random() * 1.6,
      });
      particlesRef.current.push({ id: generateId(), position: { x, y }, life: 900, color: '#1c1917', size: 34, isGroundDecal: true });
      damageBridges(x, y, bang.r * 0.6, 60, false, true); // and whatever stands next to it
      for (const t of terrainRef.current) if (Math.hypot(t.x - x, t.y - y) < bang.r) ignite(t);
    };

    // @lat: [[lat.md/battle-systems#Battle systems#Props and wrecks]]
    const breakProp = (p: TerrainObject) => {
      if (p.state === 'broken') return;
      p.state = 'broken';
      p.health = 720; // debris lingers ~12s, then gets swept from the terrain list
      if (p.type === 'obstacle') {
        p.health = OBSTACLES.debris;
        soundService.playCrackSound(p.x); soundService.playHitSound(p.x);
        for (let k = 0; k < 9; k++) particlesRef.current.push({ id: generateId(), position: { x: p.x + (Math.random() - 0.5) * 8, y: p.y + (Math.random() - 0.5) * 6 }, velocity: { x: (Math.random() - 0.5) * 1.8, y: (Math.random() - 0.5) * 1.4 }, drag: 0.9, life: 16 + Math.random() * 14, color: k % 3 ? (p.owner === Team.EAST ? '#a8a29e' : '#fbbf24') : '#57534e', size: k % 3 ? 1.6 + Math.random() * 1.4 : 4 + Math.random() * 3, alt: 4 + Math.random() * 6, altVel: 0.5 });
        return;
      }
      if (p.type === 'barrel') {
        soundService.playMineExplosion(p.x);
        fireball(p.x, p.y, 13);
        for (const o of terrainRef.current) {
          const d = Math.hypot(o.x - p.x, o.y - p.y);
          if (o.type === 'barrel' && o.state !== 'broken' && !o.fuse && d < FUEL.reach) o.fuse = tickCountRef.current + FUEL.fuse + Math.floor(fireRngRef.current!() * FUEL.spread);
          else if (d < FUEL.trees) ignite(o);
        }
        for (const d of depotsRef.current) if (Math.hypot(d.gx - p.x, d.gy - p.y) < FUEL.trees) hitDepot(d, 80);
        spatialHash.current.queryCallback(p.x, p.y, 28, u => {
          if (Math.sqrt((u.position.x - p.x) ** 2 + (u.position.y - p.y) ** 2) < 28 && !(UNIT_CONFIG[u.type] as any).isFlying) {
            u.health -= 16;
            u.lastHitTime = simNow();
          }
        });
        for (let k = 0; k < 8; k++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: p.x + (Math.random() - 0.5) * 10, y: p.y + (Math.random() - 0.5) * 8 },
            velocity: { x: (Math.random() - 0.5) * 1.4, y: (Math.random() - 0.5) * 1.4 },
            drag: 0.9, life: 30, color: k % 2 === 0 ? '#f97316' : '#fbbf24',
            size: 5 + Math.random() * 5, alt: 3 + Math.random() * 8, altVel: 0.7,
          });
        }
        particlesRef.current.push({ id: generateId(), position: { x: p.x, y: p.y }, life: 700, color: '#1c1917', size: 14, isGroundDecal: true });
      } else {
        soundService.playCrackSound(p.x);
        for (let k = 0; k < 6; k++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: p.x + (Math.random() - 0.5) * 8, y: p.y + (Math.random() - 0.5) * 6 },
            velocity: { x: (Math.random() - 0.5) * 1.2, y: (Math.random() - 0.5) * 1.2 },
            drag: 0.9, life: 24, color: k % 2 === 0 ? '#8a6a3b' : '#5c4326',
            size: 2.5 + Math.random() * 2.5, alt: 3 + Math.random() * 6, altVel: 0.6,
          });
        }
      }
    };

    // Everything that leaves the barrel when a unit shoots, per its FIRE_FX
    // signature (constants.ts). All of it rides the instanced particle path —
    // fast weapons fire many times a second, so nothing here may be a special
    // particle (those cost a React component and a draw call each).
    const pointGun = (unit: Unit, angle: number) => { unit.aim = angle; unit.aimAt = simNow(); };
    // What an engineer is at, and where. For the eye only, like everything here
    const atWork = (unit: Unit, task: NonNullable<Unit['task']>, at: Vector2D, bulk = 0) => { // bulk: how far its near side is from its middle
      if (unit.byHand) return;
      unit.task = task;
      unit.aimFar = Math.max(8, Math.hypot(at.x - unit.position.x, at.y - unit.position.y) - bulk);
      pointGun(unit, Math.atan2(at.y - unit.position.y, at.x - unit.position.x));
    };
    const workFx = (unit: Unit) => {
      if (unit.task === 'mine' || unit.aimAt === undefined || simNow() - unit.aimAt > 1050 || Math.random() > (unit.task === 'weld' ? 0.34 : 0.1)) return;
      const x = unit.position.x + Math.cos(unit.aim!) * unit.aimFar!, y = unit.position.y + Math.sin(unit.aim!) * unit.aimFar!, weld = unit.task === 'weld';
      particlesRef.current.push({
        id: generateId(), position: { x, y }, velocity: { x: (Math.random() - 0.5) * 0.9, y: (Math.random() - 0.5) * 0.7 }, life: weld ? 26 : 22,
        color: weld ? '#fef08a' : '#c39a62', size: weld ? 0.26 + Math.random() * 0.3 : 0.5 + Math.random() * 0.5, alt: weld ? 6 : 3, altVel: 0.35 + Math.random() * 0.6, fall: 0.055,
      });
    };
    // @lat: [[lat.md/combat#Combat#Firing signatures]]
    const fireFx = (unit: Unit, angle: number) => {
      const fx = getFireFx(unit.type);
      pointGun(unit, angle);
      fxStatsRef.current.shots++;
      fxStatsRef.current.fireParticles += fx.smoke + fx.dust + fx.brass + fx.sparks;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const tube = unit.type === UnitType.MORTAR, out = tube ? 5 : fx.out ?? 16; // a tube on its end blows its smoke straight up
      const mx = unit.position.x + cos * out;   // roughly at the muzzle
      const my = unit.position.y + sin * out;

      if (fx.shake > 0) shakeRef.current = Math.max(shakeRef.current, fx.shake);

      // Smoke: shoved out of the bore, slows fast and drifts up
      for (let i = 0; i < fx.smoke; i++) {
        const s = (0.5 + Math.random()) * (tube ? 0.3 : 1);
        particlesRef.current.push({
          id: generateId(),
          position: { x: mx + (Math.random() - 0.5) * (tube ? 2 : 6), y: my + (Math.random() - 0.5) * (tube ? 2 : 6) },
          velocity: { x: cos * s + (Math.random() - 0.5) * 0.5, y: sin * s + (Math.random() - 0.5) * 0.5 },
          drag: 0.86,
          life: 24 + Math.random() * 16,
          color: Math.random() < 0.5 ? '#9ca3af' : '#d1d5db',
          size: (3 + Math.random() * 4) * (tube ? 0.7 : 1),
          alt: tube ? 11 + i * 1.6 : fx.alt ?? 9, altVel: tube ? 0.5 : 0.22,
        });
      }
      // Dust: the blast slaps the ground and throws a low, wide sheet forward
      for (let i = 0; i < fx.dust; i++) {
        const spread = (Math.random() - 0.5) * (tube ? 6.28 : 1.1); // a ring round the plate
        const s = 0.7 + Math.random() * 1.3;
        particlesRef.current.push({
          id: generateId(),
          position: { x: mx, y: my },
          velocity: { x: Math.cos(angle + spread) * s, y: Math.sin(angle + spread) * s },
          drag: 0.88,
          life: 18 + Math.random() * 14,
          color: Math.random() < 0.5 ? '#b9a476' : '#8a7a58',
          size: 2.5 + Math.random() * 3.5,
          alt: 2, altVel: 0.06,
        });
      }
      // Brass: ejected sideways, tumbling down out of the breech
      for (let i = 0; i < fx.brass; i++) {
        const side = Math.PI / 2 + (Math.random() - 0.5) * 0.8; // out to the right, like every rifle
        const s = 0.4 + Math.random() * 0.5;
        particlesRef.current.push({
          id: generateId(),
          position: { x: unit.position.x + cos * 5, y: unit.position.y + sin * 5 },
          velocity: { x: Math.cos(angle + side) * s, y: Math.sin(angle + side) * s },
          drag: 0.93,
          life: 14 + Math.random() * 8,
          color: '#facc15',
          size: 0.35 + Math.random() * 0.35, // a case, not a tennis ball
          alt: 13, altVel: -0.6,   // falls
        });
      }
      // Sparks: burning propellant, straight out of the muzzle and gone
      for (let i = 0; i < fx.sparks; i++) {
        const spread = (Math.random() - 0.5) * 0.7;
        const s = 1.6 + Math.random() * 1.6;
        particlesRef.current.push({
          id: generateId(),
          position: { x: mx, y: my },
          velocity: { x: Math.cos(angle + spread) * s, y: Math.sin(angle + spread) * s },
          drag: 0.8,
          life: 7 + Math.random() * 5,
          color: Math.random() < 0.5 ? '#fed7aa' : '#fb923c',
          size: 1.2 + Math.random() * 1.6,
          alt: fx.alt ?? 10, altVel: 0,
        });
      }
    };

    // What a round does when it lands. Scaled by the damage ACTUALLY dealt (so a
    // shot soaked by cover lands softer) and flavored by what it hits: steel
    // throws sparks and shards, troops kick up dust. Instanced particles only.
    // The Moon (lunar.ts): no weather to slow anybody or blind him, a longer lob, and legs that clear a chasm
    const lowGravity = airless(mapType), sky = lowGravity ? 'clear' : weatherRef.current;
    const shades = forceRef.current?.kind === 'flare' ? shadesOf(terrainRef.current) : [];
    const lobReach = (t: UnitType) => lowGravity && INDIRECT.has(t) ? LOB.range : 1;
    // @lat: [[lat.md/battle-systems#Battle systems#Capture the Flag]]
    // ── Capture the Flag (ctf.ts) ────────────────────────────────────────────
    const handsFree = (u: Unit) => !u.boarded && !u.leap && u.falling === undefined && !(u.type === UnitType.AIRBORNE && simNow() - (u.spawnTime || 0) < 3000);
    const tendBanners = () => {
      const score = scoreRef.current, tick = tickCountRef.current;
      for (const deed of tend(bannersRef.current, unitsRef.current, handsFree, tick)) {
        const b = deed.banner, whose = teamName(b.team), foe = b.team === Team.WEST ? Team.EAST : Team.WEST;
        bannerStatsRef.current[deed.kind]++;
        if (deed.kind === 'taken') {
          deed.man.banner = b.team;
          deed.man.muster = deed.man.sent = undefined;
          pushEvent('capture', `${teamName(foe)} ${unitLabel(deed.man.type)} takes ${whose}'s flag`, foe);
          callout(2, 'Flag taken', `${teamName(foe)} is running with ${whose}'s flag`, foe);
          cue('banner', foe);
          soundService.playWhistle(b.x);
        } else if (deed.kind === 'dropped') {
          // Out of the water or the chasm, onto the nearer bank, where men can get at it
          const r = terrainRef.current.find(s => s.type === 'river' && Math.abs(s.y - b.y) <= 11 && Math.abs(s.x - b.x) < s.width! / 2 + 12);
          if (r) b.x = r.x + (b.x < r.x ? -1 : 1) * (r.width! / 2 + 22);
          b.x = Math.max(14, Math.min(CANVAS_WIDTH - 14, b.x)); b.y = Math.max(HORIZON_Y + 14, Math.min(CANVAS_HEIGHT - 14, b.y));
          pushEvent('capture', `${whose}'s flag lies on the field`, b.team);
        } else if (deed.kind === 'returned' || deed.kind === 'lapsed') {
          pushEvent('capture', deed.kind === 'returned' ? `${whose} ${unitLabel(deed.man.type)} brings the flag back` : `${whose}'s flag is back on its stand`, b.team);
          if (deed.kind === 'returned') { callout(1, 'Flag recovered', `${whose} has its own flag back`, b.team); soundService.playSpawnSound(b.team === Team.EAST, b.x); }
        } else {
          const at = deed.man.position, color = foe === Team.WEST ? '#60a5fa' : cbRef.current ? '#fbbf24' : '#f87171';
          deed.man.banner = undefined;
          score[foe]++;
          pushEvent('capture', `${teamName(foe)} brings home ${whose}'s flag (${score[Team.WEST]}:${score[Team.EAST]})`, foe);
          callout(3, 'Flag captured', `${score[Team.WEST]} : ${score[Team.EAST]}${score[foe] === CTF.wins - 1 ? `, one more and ${teamName(foe)} wins` : ''}`, foe);
          particlesRef.current.push({ id: generateId(), position: { ...at }, life: 24, color, size: 90, isShockwave: true });
          for (let k = 0; k < 7; k++) particlesRef.current.push({ id: generateId(), position: { x: at.x + (Math.random() - 0.5) * 40, y: at.y + (Math.random() - 0.5) * 40 }, velocity: { x: 0, y: 0 }, life: 60 + Math.random() * 30, color: k % 3 ? color : '#fef3c7', size: 5 + Math.random() * 3, alt: 6, altVel: 1.1 + Math.random() * 0.9 });
          shakeRef.current = Math.max(shakeRef.current, 2);
          soundService.playBreakthroughSound(true, at.x);
          // Whoever lost it strikes back, or the winners would stay at the stand and pick up the other two
          if (score[foe] >= CTF.wins) setGameOver(foe);
          else counterAttack(b.team, false);
        }
      }
      if (tick < CTF.ticks || score[Team.WEST] >= CTF.wins || score[Team.EAST] >= CTF.wins) return;
      if (score[Team.WEST] !== score[Team.EAST]) setGameOver(score[Team.WEST] > score[Team.EAST] ? Team.WEST : Team.EAST);
      else if (!flagsOvertimeRef.current) {
        flagsOvertimeRef.current = true;
        pushEvent('command', `OVERTIME at ${score[Team.WEST]}:${score[Team.EAST]}: the next flag home wins`);
        callout(3, 'Overtime', 'the next flag home wins');
        soundService.playRallySound();
      }
    };

    const leaps = (u: Unit) => getMoveClass(u.type) === 'foot' && !isMechanical(u.type) && (UNIT_CONFIG[u.type] as any).speed > 0;
    const gapAt = (y: number) => gulfRef.current[Math.round((y + 400) / 20)];
    const dust = (x: number, y: number, n: number) => {
      for (let k = 0; k < n; k++) particlesRef.current.push({
        id: generateId(), position: { x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 6 }, velocity: { x: (Math.random() - 0.5) * 0.9, y: (Math.random() - 0.5) * 0.6 }, drag: 0.97,
        life: 34 + Math.random() * 26, color: k % 2 ? '#b4b5ba' : '#8b8c91', size: 2 + Math.random() * 3, alt: 1.5, altVel: 0.25 + Math.random() * 0.3,
      });
    };
    const jump = (u: Unit, dir: 1 | -1) => {
      u.leap = leapFrom(u.position.x, u.position.y, dir, gapAt(u.position.y), tickCountRef.current);
      u.vel = { x: dir * 0.6, y: 0 };
      u.isInCover = false; u.entrench = 0; u.isEntrenched = false;
      dust(u.position.x, u.position.y, 3);
    };

    const impactFx = (x: number, y: number, damage: number, dir: number, onMetal: boolean, up = 0) => {
      const w = Math.max(0, Math.min(1, damage / 70));   // 0 = rifle round, 1 = shell
      fxStatsRef.current.hits++;
      fxStatsRef.current.impactParticles += (3 + Math.round(w * 11)) + Math.round(w * 5);
      if (damage >= IMPACT_SHAKE_MIN_DAMAGE) {
        shakeRef.current = Math.max(shakeRef.current, 0.5 + w * 2.2);
      }
      // Sparks / dust cone, thrown back along the round's flight
      const back = dir + Math.PI;
      const n = 3 + Math.round(w * 11);
      for (let i = 0; i < n; i++) {
        const a = back + (Math.random() - 0.5) * 1.9;
        const s = (0.8 + Math.random() * 2.2) * (0.6 + w);
        particlesRef.current.push({
          id: generateId(),
          position: { x, y },
          velocity: { x: Math.cos(a) * s, y: Math.sin(a) * s },
          drag: 0.85,
          life: 8 + Math.random() * 10,
          color: onMetal
            ? (Math.random() < 0.6 ? '#fde68a' : '#fb923c')   // hot sparks off armor
            : (Math.random() < 0.6 ? '#a8a29e' : '#78716c'),  // dirt and grit
          size: (1 + Math.random() * 1.8) * (0.7 + w),
          alt: 8 + up, altVel: 0.1,
        });
      }
      // Heavy rounds also tear debris out of what they hit
      const shards = Math.round(w * 5);
      for (let i = 0; i < shards; i++) {
        const a = back + (Math.random() - 0.5) * 2.6;
        const s = 1 + Math.random() * 2;
        particlesRef.current.push({
          id: generateId(),
          position: { x, y },
          velocity: { x: Math.cos(a) * s, y: Math.sin(a) * s },
          drag: 0.9,
          life: 16 + Math.random() * 12,
          color: onMetal ? '#57534e' : '#6b7280',
          size: 1.6 + Math.random() * 2,
          alt: 12 + up, altVel: -0.4,   // arcs down
        });
      }
    };

    // @lat: [[lat.md/map-system#Map system#Occupiable buildings]]
    // Chip HP off a manned building and kick dust/debris off the wall. Collapse
    // itself is resolved in the building pass once health reaches 0.
    const damageBuilding = (b: TerrainObject, dmg: number, hx: number, hy: number) => {
      if (b.state === 'burnt') return;
      b.health = (b.health ?? 0) - dmg;
      b.hit = { x: hx, y: hy };
      const n = 2 + Math.round(Math.min(dmg, 60) / 20);
      for (let k = 0; k < n; k++) {
        particlesRef.current.push({
          id: generateId(),
          position: { x: hx + (Math.random() - 0.5) * 12, y: hy + (Math.random() - 0.5) * 10 },
          velocity: { x: (Math.random() - 0.5) * 1.6, y: -Math.random() * 1.3 },
          drag: 0.9, life: 20 + Math.random() * 8,
          color: k % 2 === 0 ? '#a8a29e' : '#78716c', size: 2.5 + Math.random() * 2.8,
          alt: 3 + Math.random() * 8, altVel: 0.5,
        });
      }
    };

    // The gold train comes off the rails: what is left of the gold lies there
    const derail = (by?: Team) => {
      const tr = trainRef.current;
      if (!tr) return;
      trainRef.current = null;
      trainStatsRef.current.derailed++;
      nextTrainRef.current = tickCountRef.current + TRAIN_GAP_TICKS + Math.floor(srand() * TRAIN_GAP_SPREAD);
      const inField = (y: number) => Math.max(HORIZON_Y + 18, Math.min(CANVAS_HEIGHT - 18, y));
      const left = goldLeft(tr), heaps = Math.min(5, Math.ceil(left / 60));
      for (let k = 0; k < heaps; k++) {
        const car = tr.cars[GOLD_CARS[k % GOLD_CARS.length]];
        cratesRef.current.push({
          id: simId(), type: 'gold', alt: 0, life: 1500,
          value: Math.floor(left / heaps / 5) * 5,
          x: car.x + (srand() - 0.5) * 70, y: inField(car.y + (srand() - 0.5) * 30),
        });
      }
      ([['locomotive', 0, 17], ['wagon', CARS.length - 1, 13]] as const).forEach(([of, i, size]) => {
        const car = tr.cars[i];
        if (car.y < HORIZON_Y || car.y > CANVAS_HEIGHT) return;
        const wrecks = terrainRef.current.filter(o => o.type === 'wreck');
        if (wrecks.length >= WRECK_MAX) {
          const oldest = wrecks.reduce((a, b) => (a.health ?? 0) < (b.health ?? 0) ? a : b);
          terrainRef.current.splice(terrainRef.current.indexOf(oldest), 1);
        }
        terrainRef.current.push({
          id: simId(), type: 'wreck', wreckOf: of, size, state: 'burning', health: WRECK_LIFE_TICKS * 0.6,
          x: car.x + (srand() < 0.5 ? -1 : 1) * 17, y: car.y,
        });
      });
      tr.cars.forEach((car, i) => {
        if (car.y < HORIZON_Y - 40 || car.y > CANVAS_HEIGHT + 60) return;
        fireball(car.x, car.y, i === 0 ? 34 : 16 + Math.random() * 8);
        for (let k = 0; k < 7; k++) {
          particlesRef.current.push({
            id: generateId(), position: { x: car.x, y: car.y },
            velocity: { x: (Math.random() - 0.5) * 3.4, y: (Math.random() - 0.5) * 3.4 }, drag: 0.94,
            life: 40 + Math.random() * 40, color: k % 3 === 0 ? '#fbbf24' : k % 3 === 1 ? '#78350f' : '#292524',
            size: 3 + Math.random() * 5, alt: 8 + Math.random() * 8, altVel: 0.8 + Math.random() * 0.8,
          });
        }
      });
      particlesRef.current.push({ id: generateId(), position: { ...tr.cars[0] }, life: 16, color: '#fdba74', size: 60, isShockwave: true });
      shakeRef.current = Math.max(shakeRef.current, 9);
      shockCam(tr.cars[0].x, 0.4);
      soundService.playLargeExplosion(tr.cars[0].x);
      callout(2, 'Train derailed', left > 0 ? `$${heaps * Math.floor(left / heaps / 5) * 5} in gold lies on the ground` : 'the wagons were empty', by);
      pushEvent('train', by ? `${teamName(by)} blows the gold train off the rails` : 'The gold train is off the rails', by);
      if (by) cue('derail', by);
    };
    const hitTrain = (dmg: number, by?: Team) => {
      const tr = trainRef.current;
      if (!tr || dmg < TRAIN_MIN_HIT) return;
      tr.hp -= dmg;
      if (tr.hp <= 0) derail(by);
    };

    // Explosive damage to bridges; collapse blocks crossings until repaired.
    // `levelsBuildings` (air-delivered ordnance — airstrikes, missile strikes,
    // nukes, cruise) flattens ANY house in the blast, empty or manned; ground
    // splash only chews a house that's actually garrisoned.
    // Somebody's blow lands on the landmark. The last one brings it down.
    const hitLandmark = (dmg: number, by?: Team) => {
      const lm = landmarkRef.current;
      if (!lm || lm.fell || lm.away || dmg <= 0 || (by === Team.WEST && opRef.current?.op.guard)) return;
      lm.hp -= dmg;
      if (by) lm.hurt[by] += dmg;
      if (lm.hp > 0) return;
      fell(lm, tickCountRef.current);
      const text = landmarkText(lm.kind, mapType);
      callout(3, text.fell, text.then);
      pushEvent('bridge', `${by ? teamName(by) + ': ' : ''}${text.fell}. ${text.then}`, by);
      cue('nature');
      soundService.playLargeExplosion(lm.x); soundService.playRumble(lm.x, 'earth', 3);
      shakeRef.current = Math.max(shakeRef.current, 10); shockCam(lm.x, 0.4);
      if (lm.kind === 'dam' || lm.kind === 'sluice' || lm.kind === 'tower') for (let k = 0; k < 3; k++) fireball(lm.x + (k - 1) * 16, lm.y, 20, 8 + k * 7);
    };
    // Ice under a shell. It takes a missile, or a battery that keeps at it, and it freezes over again.
    const breakIce = (x: number, y: number, radius: number, dmg: number) => {
      if (dmg < ICE.blow) return;
      const open = terrainRef.current.filter(s => s.type === 'river' && s.frozen && Math.abs(s.x - x) < s.width! / 2 + radius * 0.4 && Math.abs(s.y - y) < radius * 0.45 + 10);
      for (const s of open) {
        s.health = (s.health ?? 100) - dmg;
        if (s.health > 0) continue;
        s.frozen = false; s.thaw = tickCountRef.current + ICE.ticks;
        terrainRef.current = terrainRef.current.slice(); // or the memoized river never hears of it
        landmarkStatsRef.current.holes++;
        soundService.playCrackSound(s.x);
        for (const u of unitsRef.current) {
          if (u.health <= 0 || u.boarded || getMoveClass(u.type) !== 'foot' || (UNIT_CONFIG[u.type] as any).isFlying || Math.abs(u.position.y - s.y) > 11 || Math.abs(u.position.x - s.x) > s.width! / 2) continue;
          if (terrainRef.current.some(b => b.type === 'bridge' && b.state !== 'broken' && Math.abs(u.position.y - b.y) < b.height! / 2 && Math.abs(u.position.x - b.x) < b.width! / 2)) continue;
          u.health -= u.maxHealth * ICE.foot; u.lastHitTime = simNow(); u.downUntil = simNow() + ICE.stuck;
        }
        for (let k = 0; k < 7; k++) particlesRef.current.push({ id: generateId(), position: { x: s.x + (Math.random() - 0.5) * s.width!, y: s.y + (Math.random() - 0.5) * 18 }, velocity: { x: (Math.random() - 0.5) * 1.8, y: (Math.random() - 0.5) * 1.4 }, drag: 0.93, life: 34 + Math.random() * 24, color: k % 2 ? '#e0f2fe' : '#7dbbd8', size: 4 + Math.random() * 6, alt: 3, altVel: 1.1 + Math.random() });
      }
    };
    const damageBridges = (x: number, y: number, radius: number, dmg: number, levelsBuildings = false, natural = false, by?: Team) => {
      const lm = landmarkRef.current;
      // A stray shell counts for little, or no landmark would live to see its use
      if (!natural && lm && !lm.fell && Math.hypot(lm.x - x, lm.y - y) < radius * 0.7 + lm.r) hitLandmark(dmg * (levelsBuildings ? 2 : by && lm.marked[by] ? 1 : 0.25), by);
      if (landmarksOnRef.current && mapType === MapType.WINTER) breakIce(x, y, radius, dmg);
      for (const d of depotsRef.current) if (d.owner && d.owner !== by && Math.hypot(d.gx - x, d.gy - y) < radius * 0.8 + 10) hitDepot(d, dmg);
      const kr = forceRef.current;
      if (!natural && kr?.kind === 'kraken' && tickCountRef.current >= kr.live && Math.hypot(kr.x - x, kr.y - y) < radius + 14) kr.hp -= dmg;
      if (trainRef.current?.cars.some(c => Math.hypot(c.x - x, c.y - y) < radius + 14)) hitTrain(dmg);
      // Props caught in any blast break too
      terrainRef.current.forEach(p => {
        if ((p.type !== 'crate' && p.type !== 'barrel') || p.state === 'broken') return;
        if (Math.abs(p.x - x) < radius + p.size && Math.abs(p.y - y) < radius + p.size) breakProp(p);
      });
      // Tank obstacles: the nearer the worse, and no matter whose shell it was
      for (const o of terrainRef.current) if (stands(o)) {
        const d = Math.hypot(o.x - x, o.y - y), out = radius + o.size;
        if (d < out) wearDown(o, dmg * (1 - d / out));
      }
      // Buildings caught in a blast take structural damage
      terrainRef.current.forEach(b => {
        if (b.type !== 'building' || !b.occupiable || b.state === 'burnt') return;
        if (b.occupant == null && !levelsBuildings) return; // empty house shrugs off ground splash
        const bw = (b.width || b.size * 2.6) / 2, bh = (b.height || b.size * 2.0) / 2;
        if (Math.abs(b.x - x) < radius + bw && Math.abs(b.y - y) < radius + bh) damageBuilding(b, dmg, b.x, b.y);
      });
      terrainRef.current.forEach(b => {
        if (b.type !== 'bridge' || b.state === 'broken' || b.natural) return;
        if (Math.abs(b.x - x) < radius + (b.width || 60) / 2 && Math.abs(b.y - y) < radius + (b.height || 40) / 2) {
          b.health = (b.health ?? BRIDGE_HP) - dmg;
          if (b.health <= 0) {
            const aboard = gulfRef.current.length ? unitsRef.current.filter(u => !u.boarded && !(UNIT_CONFIG[u.type] as any).isFlying && !(gulfRef.current[0].chasm && leaps(u)) &&
              Math.abs(u.position.x - b.x) < (b.width || 60) / 2 && Math.abs(u.position.y - b.y) < (b.height || 40) / 2).length : 0;
            b.state = 'broken';
            b.health = 0;
            const lava = !!gulfRef.current[0]?.lava;
            pushEvent('bridge', aboard ? `Bridge destroyed, and ${aboard} went ${lava ? 'into the lava' : 'down'} with it` : lava ? 'Bridge destroyed — nobody crosses there!' : 'Bridge destroyed — vehicles blocked!');
            soundService.playLargeExplosion(b.x);
            shakeRef.current = Math.max(shakeRef.current, 7);
            for (let k = 0; k < 14; k++) {
              particlesRef.current.push({
                id: generateId(),
                position: { x: b.x + (Math.random() - 0.5) * (b.width || 60), y: b.y + (Math.random() - 0.5) * (b.height || 40) },
                velocity: { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 },
                drag: 0.9,
                life: 40 + Math.random() * 30,
                color: k % 2 === 0 ? '#78350f' : '#57534e',
                size: 5 + Math.random() * 7,
                alt: 4 + Math.random() * 10,
                altVel: 0.8 + Math.random() * 0.8
              });
            }
          }
        }
      });
    };
    // @lat: [[lat.md/units#Units#Tank obstacles]]
    const wearDown = (o: TerrainObject, by: number) => { o.health = (o.health ?? OBSTACLES.health) - by; if (o.health <= 0) breakProp(o); };
    // ── Obstacle avoidance ────────────────────────────────────────────────
    // The old behaviour pushed a unit radially away from whatever it touched,
    // which for a tank driving straight into a wall meant pushing backwards —
    // it stalled nose-first and never went around. Instead each unit scans a
    // short corridor along its heading, picks the *side* with more clearance,
    // and commits to that side for a beat: forward motion is kept, a lateral
    // slide is added, so the unit drives around the obstacle instead of into it.
    const obstacleRadius = (o: TerrainObject) =>
      o.type === 'building' ? Math.max(o.width || o.size * 2.6, o.height || o.size * 2.0) / 2
        : o.type === 'tree' ? 15
        : o.type === 'rock' ? 13
        : o.type === 'wreck' || o.type === 'obstacle' ? o.size
        : o.size * 0.8;

    // The field has an edge on a unit's own side too (only the far one is a goal).
    // Without this, fallen-back units ended up hundreds of units off the map:
    // out of reach, out of the fight, and still counted as an army.
    const keepOnField = (unit: Unit) => {
      unit.position.y = Math.max(HORIZON_Y + 10, Math.min(CANVAS_HEIGHT - 10, unit.position.y));
      if (unit.team === Team.WEST) unit.position.x = Math.max(OWN_EDGE_MARGIN, unit.position.x);
      else unit.position.x = Math.min(CANVAS_WIDTH - OWN_EDGE_MARGIN, unit.position.x);
    };

    // @lat: [[lat.md/movement#Movement model#Obstacle avoidance]]
    const steerAroundObstacles = (
      unit: Unit, mx: number, my: number, speed: number, body: number, solidProps: boolean, goal = Infinity
    ): Vector2D => {
      const mag = Math.hypot(mx, my);
      if (mag < 0.02) return { x: mx, y: my };
      const dirX = mx / mag, dirY = my / mag;
      const look = Math.min(goal, AVOID_LOOKAHEAD * (speed > 0 ? Math.min(1.4, 0.6 + speed) : 1)); // what lies beyond his goal is not in his way

      // Tracked hulls don't steer around vegetation — they drive through it
      // and the knockdown pass flattens it under them. Rocks/wrecks stay solid.
      const plowsVegetation = getMoveClass(unit.type) === 'tracked';

      // Nearest thing sitting in the corridor ahead
      let block: TerrainObject | null = null;
      let blockT = Infinity, blockLat = 0, blockClear = 0;
      for (const o of terrainRef.current) {
        const isSolid = o.type === 'building' ||
          (o.state === 'burning' && o.type === 'tree' && !plowsVegetation) || // nobody walks into a fire either
          (solidProps && ((o.type === 'tree' && !plowsVegetation && o.state !== 'broken') ||
            o.type === 'rock' || o.type === 'wreck' || bars(o, unit.team, tickCountRef.current) ||
            ((o.type === 'crate' || o.type === 'barrel') && o.state !== 'broken')));
        if (!isSolid) continue;
        const dx = o.x - unit.position.x, dy = o.y - unit.position.y;
        const along = dx * dirX + dy * dirY;          // distance ahead
        if (along <= 0 || along > (o.type === 'obstacle' ? Math.min(look, OBSTACLES.seen) : look)) continue;
        const lat = dx * -dirY + dy * dirX;           // signed offset from the path
        const clear = !solidProps && o.type === 'building' ? breadth(o, dirX, dirY) + 7 : obstacleRadius(o) + body;
        if (Math.abs(lat) > clear) continue;          // we already miss it
        if (along < blockT) { block = o; blockT = along; blockLat = lat; blockClear = clear; }
      }
      if (!block) {
        if (unit.avoidUntil && time > unit.avoidUntil) { unit.avoidDir = undefined; unit.avoidId = undefined; }
        return { x: mx, y: my };
      }

      // Somebody laid a row of them here: round the end of it, or straight on and push
      if (block.type === 'obstacle') {
        const y = wayRound(unit.position, block, terrainRef.current, unit.team, tickCountRef.current, blockClear);
        if (y === null) return { x: mx, y: my };
        const dx = block.x - dirX * blockClear - unit.position.x, dy = y - unit.position.y, ahead = dx * dirX > 0 ? dx : 0, d = Math.hypot(ahead, dy);
        return d > 2 ? { x: ahead / d * mag, y: dy / d * mag } : { x: mx, y: my };
      }

      // Which way round? An active commitment wins — re-deciding every tick is
      // exactly how a tank ends up sawing back and forth against a wall. Fresh
      // decisions slide toward the edge we're already nearer.
      // A man at a house keeps to his side until he is round it.
      const committed = !!unit.avoidDir && !!unit.avoidUntil && (time < unit.avoidUntil! || (!solidProps && block.type === 'building' && unit.avoidId === block.id));
      let side = committed
        ? unit.avoidDir!
        : (blockLat !== 0 ? -Math.sign(blockLat) : (unit.position.y > CANVAS_HEIGHT / 2 ? -1 : 1));

      // Reject a side that would run us off the field
      const exitY = unit.position.y + (dirX * side) * (blockClear + 10);
      if (exitY < HORIZON_Y + 24 || exitY > CANVAS_HEIGHT - 24) side = -side;

      if (!committed || unit.avoidId !== block.id) {
        unit.avoidDir = side;
        unit.avoidId = block.id;
        unit.avoidUntil = time + AVOID_COMMIT_MS;
      }

      // On foot he cuts the corner: straight for it, and close round the wall
      if (!solidProps && block.type === 'building') {
        const c = cornerOf(block, unit.position, side), dx = c.x - unit.position.x, dy = c.y - unit.position.y, d = Math.hypot(dx, dy);
        return d > 2 ? { x: dx / d * mag, y: dy / d * mag } : { x: mx, y: my };
      }

      // Urgency: full sidestep when the obstacle is right there, a gentle
      // course correction when it's still at the edge of the scan.
      const urgency = Math.max(0, Math.min(1, 1 - blockT / look));
      const perpX = -dirY * side, perpY = dirX * side;
      const fwd = 1 - 0.5 * urgency;                  // never negative: no reversing into a stall
      const lateral = (0.85 + 0.55 * urgency) * urgency + 0.25;
      return {
        x: (dirX * fwd + perpX * lateral) * mag,
        y: (dirY * fwd + perpY * lateral) * mag,
      };
    };

    // What rank, cards and size make of a unit's damage, and of the time it takes to reload
    const punchOf = (u: Unit) => (1 + 0.1 * (u.veterancy || 0)) * (isMechanical(u.type) ? cardModsRef.current[u.team].machineDamage : 1) * (u.colossus ? COLOSSUS.damage : 1) * gainOf(u.team, u.type).damage;
    const paceOf = (u: Unit) => (1 - 0.06 * (u.veterancy || 0)) * (isSuppressible(u.type) ? cardModsRef.current[u.team].footReload : isMechanical(u.type) ? cardModsRef.current[u.team].machineReload : 1) * gainOf(u.team, u.type).reload;

    // How long until the next one, after every shot, hit or miss. A man with rounds cracking past him is slower to work his weapon
    const reload = (unit: Unit, vetReload: number) => {
      const pinned = !unit.byHand && (unit.suppressedUntil && simNow() < unit.suppressedUntil) ? SUPPRESSION_RELOAD_MULT : 1;
      unit.attackCooldown = Math.floor((UNIT_CONFIG[unit.type] as any).attackSpeed * (unit.isOnHill ? HILL_RELOAD_BONUS : 1.0) * vetReload * pinned * (unit.reloadMult ?? 1));
    };

    // One round leaves the barrel, whoever aimed it: the unit's own eyes or the
    // player at the wheel.
    const discharge = (unit: Unit, angle: number, dist: number, atAir: boolean, range: number, vetMult: number, vetReload: number) => {
      const config = UNIT_CONFIG[unit.type] as any;
      const lobbed = INDIRECT.has(unit.type);
      // Reach shows up in the shot: flat and fast for a long-barrelled
      // direct-fire gun, a slow climbing lob for indirect fire.
      const speed = roundSpeed(unit.type);
      // A rocket launcher only makes up its mind here. They go one by one, in sendRocket
      const salvo = unit.type === UnitType.ROCKET_LAUNCHER;
      if (salvo) {
        const far = Math.max(ROCKETS.near, dist);
        unit.salvo = { left: ROCKETS.salvo, next: tickCountRef.current + ROCKETS.windup, x: unit.position.x + Math.cos(angle) * far, y: unit.position.y + Math.sin(angle) * far, punch: vetMult * (unit.dmgMult ?? 1) };
      } else projectilesRef.current.push({
        id: simId(),
        team: unit.team,
        position: { ...unit.position },
        velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
        damage: config.damage * vetMult * (unit.dmgMult ?? 1),
        // A shell lobbed by hand comes down where it was aimed, not on the first head on the way
        maxRange: unit.byHand && lobbed ? dist : range * (unit.type === UnitType.ARTILLERY ? 1.5 : 1.0),
        distanceTraveled: 0,
        targetType: atAir ? 'air' : 'ground',
        explosionRadius: config.explosionRadius,
        sourceType: unit.type,
        sourceUnitId: unit.id,
        isMissile: unit.type === UnitType.HELICOPTER || (unit.type === UnitType.FIGHTER && atAir), // a jet has its cannon for the ground
        ...(lobbed ? { flightDist: dist, arcH: arcHeight(dist) * (airless(mapType) ? LOB.height : 1), overhead: unit.byHand || undefined } : {}),
      });
      reload(unit, vetReload);
      if (salvo) { pointGun(unit, angle); return; }
      fireFx(unit, angle);
      if (unit.type === UnitType.TANK || unit.type === UnitType.MAMMOTH || unit.type === UnitType.APC || unit.type === UnitType.BUNKER || unit.type === UnitType.GUNBOAT) soundService.playHeavyShot(unit.position.x);
      else if (unit.type === UnitType.ARTILLERY) soundService.playArtilleryFire(unit.position.x);
      else if (unit.type === UnitType.MORTAR) soundService.playMortarThunk(unit.position.x);
      else if (unit.type === UnitType.SNIPER) soundService.playSniperShot(unit.position.x);
      else if (unit.type === UnitType.HELICOPTER || unit.type === UnitType.FIGHTER) soundService.playRocketSound(unit.position.x);
      else if (unit.type === UnitType.DRONE) soundService.playDroneZip(unit.position.x);
      else soundService.playRifleShot(unit.position.x);
    };
    // @lat: [[lat.md/units#Units#The rocket launcher]]
    // The next one out of the rack: over everybody's head, down somewhere round the aim
    const sendRocket = (unit: Unit) => {
      const s = unit.salvo!, far = Math.hypot(s.x - unit.position.x, s.y - unit.position.y), off = (ROCKETS.wild + far * ROCKETS.stray) * Math.sqrt(srand()), turn = srand() * Math.PI * 2;
      const dx = s.x + Math.cos(turn) * off - unit.position.x, dy = s.y + Math.sin(turn) * off - unit.position.y, dist = Math.hypot(dx, dy), a = Math.atan2(dy, dx), v = roundSpeed(unit.type);
      projectilesRef.current.push({
        id: simId(), team: unit.team, position: { ...unit.position }, velocity: { x: Math.cos(a) * v, y: Math.sin(a) * v },
        damage: (UNIT_CONFIG[unit.type] as any).damage * s.punch, maxRange: dist, distanceTraveled: 0, targetType: 'ground', explosionRadius: ROCKETS.blast,
        sourceType: unit.type, sourceUnitId: unit.id, isMissile: true, overhead: true, flightDist: dist, arcH: rocketArc(dist) * (airless(mapType) ? LOB.height : 1), altFrom: 24, altTo: 10,
      });
      if (--s.left > 0) s.next = tickCountRef.current + ROCKETS.every; else unit.salvo = undefined;
      pointGun(unit, Math.atan2(s.y - unit.position.y, s.x - unit.position.x));
      unit.aimFar = far; unit.aimUp = undefined;
      shakeRef.current = Math.max(shakeRef.current, 0.8);
      soundService.playRocketSound(unit.position.x);
      // What comes out of the back of the tube: fire, then smoke that rolls over the ground
      for (let i = 0; i < 9; i++) {
        const fire = i < 3, w = (Math.random() - 0.5) * 0.7, out = 1.2 + Math.random() * 1.6;
        particlesRef.current.push({
          id: generateId(), position: { x: unit.position.x - Math.cos(a + w) * 16, y: unit.position.y - Math.sin(a + w) * 16 }, velocity: { x: -Math.cos(a + w) * out, y: -Math.sin(a + w) * out }, drag: 0.88,
          life: fire ? 7 + Math.random() * 5 : 34 + Math.random() * 30, color: fire ? '#ffb257' : Math.random() < 0.5 ? '#d6d3d1' : '#a8a29e', size: fire ? 3.2 : 3 + Math.random() * 3.4, alt: 9 - i * 0.6, altVel: fire ? 0 : 0.14,
        });
      }
    };
    // @lat: [[lat.md/combat#Combat#Grenades and thrown tracks]]
    // One grenade: over everybody's head, down where the man stood when it was thrown
    const throwGrenade = (man: Unit, x: number, y: number) => {
      const dist = Math.hypot(x - man.position.x, y - man.position.y), a = Math.atan2(y - man.position.y, x - man.position.x) + (srand() - 0.5) * 0.24;
      projectilesRef.current.push({
        id: simId(), team: man.team, position: { ...man.position }, velocity: { x: Math.cos(a) * GRENADE.speed, y: Math.sin(a) * GRENADE.speed },
        damage: GRENADE.damage * (man.dmgMult ?? 1) * gainOf(man.team, man.type).damage * (cardModsRef.current[man.team].grenadiers ? GRENADIERS.damage : 1), maxRange: dist, distanceTraveled: 0, targetType: 'ground', explosionRadius: GRENADE.blast,
        sourceType: man.type, sourceUnitId: man.id, grenade: true, overhead: true, flightDist: dist, arcH: GRENADE.arc * (airless(mapType) ? LOB.height : 1),
      });
      man.grenadeAt = tickCountRef.current + GRENADE.every * (cardModsRef.current[man.team].grenadiers ? GRENADIERS.every : 1);
      man.attackCooldown = GRENADE.windup;
      man.threwAt = simNow();
      pointGun(man, a);
      fxStatsRef.current.grenades++;
      soundService.playMortarThunk(man.position.x);
    };
    // The round just fired is drawn going from one height to another over its flight
    const climb = (dist: number, from: number, to: number) => {
      const p = projectilesRef.current[projectilesRef.current.length - 1];
      p.flightDist = dist; p.altFrom = from; p.altTo = to;
    };
    const heightOf = (u: Unit) => u.type === UnitType.ZEPPELIN ? ZEPPELIN_ALT : u.type === UnitType.AIRBORNE ? dropAltitude(simNow() - (u.spawnTime || 0), 0.5) : ALTITUDE[u.type] ?? 0;
    // @lat: [[lat.md/combat#Combat#Air Command and anti-air]]
    // What there is to shoot at in the sky within `range`: aircraft, men under their
    // canopies, and the planes that bring strikes. LEAD those: a plane crosses at fly.speed
    // px/tick and rounds are stepped twice per tick, so aiming at where it IS guarantees a
    // miss at any real distance. Solving for where the two meet is what makes an AA screen
    // an answer to strike spam rather than decorative tracer fire.
    const skyMark = (unit: Unit, range: number): { x: number; y: number; up: number; plane: boolean } | null => {
      const target = choose(unitsRef.current, u => {
        if (u.team === unit.team) return null;
        const isAirTarget = u.type === UnitType.HELICOPTER || u.type === UnitType.DRONE || u.type === UnitType.FIGHTER || u.type === UnitType.ZEPPELIN || (u.type === UnitType.AIRBORNE && (simNow() - (u.spawnTime || 0) < 3000));
        const d = gap(unit, u);
        return isAirTarget && d < range ? d : null;
      });
      if (target) return { x: target.position.x, y: target.position.y, up: heightOf(target), plane: false };
      const fly = flyoversRef.current.find(f => f.team !== unit.team && Math.sqrt((f.currentX - unit.position.x) ** 2 + (f.altitudeY - unit.position.y) ** 2) < range);
      if (!fly) return null;
      const rs = roundSpeed(UnitType.ANTI_AIR) * 2; // effective px/tick (double-step)
      let aimX = fly.currentX;
      for (let it = 0; it < 3; it++) aimX = fly.currentX + fly.speed * Math.hypot(aimX - unit.position.x, fly.altitudeY - unit.position.y) / rs;
      return { x: aimX, y: fly.altitudeY, up: flyAltitude(fly.type), plane: true };
    };
    // An anti-air missile is on its way: the launcher looks after it, and its smoke stays behind
    const launch = (unit: Unit, { x, y, up, plane }: { x: number; y: number; up: number; plane: boolean }, damage: number, range: number) => {
      const angle = Math.atan2(y - unit.position.y, x - unit.position.x), dist = Math.hypot(x - unit.position.x, y - unit.position.y), v = roundSpeed(UnitType.ANTI_AIR), roof = unit.type === UnitType.MAMMOTH;
      // Where it meets a plane can lie a little beyond the range: let it live long enough to get there
      projectilesRef.current.push({ id: simId(), team: unit.team, position: { ...unit.position }, velocity: { x: Math.cos(angle) * v, y: Math.sin(angle) * v }, damage, maxRange: range * (plane ? 1.2 : 1), distanceTraveled: 0, targetType: 'air', sourceType: unit.type, sourceUnitId: unit.id, isMissile: true });
      soundService.playRocketSound(unit.position.x);
      climb(dist, roof ? 30 : 22, up);
      if (roof) unit.pod = { aim: angle, at: simNow(), far: dist, up }; // its guns go on with whatever they were at
      else { pointGun(unit, angle); unit.aimFar = dist; unit.aimUp = up; }
      for (let i = 0; i < 6; i++) particlesRef.current.push({
        id: generateId(), position: { x: unit.position.x - Math.cos(angle) * (8 + i), y: unit.position.y - Math.sin(angle) * (8 + i) }, velocity: { x: -Math.cos(angle) * (0.4 + Math.random()), y: -Math.sin(angle) * (0.4 + Math.random()) },
        drag: 0.9, life: 22 + Math.random() * 16, color: Math.random() < 0.5 ? '#e7e5e4' : '#a8a29e', size: 1.1 + Math.random() * 1.3, alt: roof ? 27 : 19, altVel: 0.12,
      });
    };
    // Any shot breaks a sniper's camouflage and locks it out briefly
    const showYourself = (unit: Unit) => {
      if (unit.type !== UnitType.SNIPER) return;
      unit.camoTicks = 0;
      unit.camouflaged = false;
      unit.camoRevealAt = tickCountRef.current + CAMO_REVEAL_TICKS;
    };

    // Smoke concealment: targeting into/out of a cloud is blocked beyond
    // point-blank range. Air units fly above the smoke and are unaffected.
    const inSmoke = (x: number, y: number) =>
      smokesRef.current.some(s => (x - s.x) ** 2 + (y - s.y) ** 2 < s.radius * s.radius);
    // @lat: [[lat.md/combat#Combat#Smoke screens]]
    const smokeBlocked = (shooter: Unit, o: Unit) => {
      const d2 = (o.position.x - shooter.position.x) ** 2 + (o.position.y - shooter.position.y) ** 2;
      // Ghillie rule rides the smoke rule: a camouflaged sniper is invisible to
      // every targeting pass beyond the same point-blank range that sees
      // through smoke. Stray rounds and splash still hit him — he's hidden,
      // not armored.
      if (o.camouflaged && d2 >= 55 * 55) return true;
      if (buried(o)) return true; // the Mole, down where nothing reaches it
      // Fog of war rides the same choke point, symmetric for both sides: a
      // target standing in ground the shooter's team can't see isn't a target.
      // Point-blank contacts still resolve — walking into someone reveals you.
      if (d2 >= 55 * 55 && !fogVisibleTo(shooter.team, o.position.x, o.position.y)) return true;
      if (smokesRef.current.length === 0) return false;
      if ((UNIT_CONFIG[o.type] as any).isFlying || (UNIT_CONFIG[shooter.type] as any).isFlying) return false;
      if (d2 < 55 * 55) return false; // close enough to see through the haze
      return inSmoke(o.position.x, o.position.y) || inSmoke(shooter.position.x, shooter.position.y);
    };

    // Shell shock: heavy ordnance landing inside the camera's view punches the
    // viewer — post-processing weight for GameScene plus the deafened-ears ring.
    // Strength falls off with how far from the camera focus the blast landed;
    // off-screen blasts don't concuss anyone.
    const shockCam = (x: number, strength: number) => {
      const cam = camApiRef.current?.state();
      if (!cam) return;
      const span = Math.min(CANVAS_WIDTH, cam.dist * 1.09) / 2 + 60;
      const d = Math.abs(x - cam.tx);
      if (d > span) return;
      const s = strength * (1 - (d / span) * 0.6);
      if (s > shockRef.current) shockRef.current = Math.min(1, s);
      soundService.shellShock(s);
    };

    // Heavy ordnance gouges a crater: real terrain that slows wheels/tracks
    // and shelters infantry. Never on water or a bridge deck (a hole there
    // would fight the crossing logic — the wreck lesson), capped at CRATER_MAX
    // with the oldest filled in first.
    const gougeCrater = (x: number, y: number, size: number) => {
      const nearWater = terrainRef.current.some(t =>
        (t.type === 'river' && Math.abs(t.x - x) < (t.width ?? 40) / 2 + 14 && Math.abs(t.y - y) < (t.height ?? 22) / 2 + 14) ||
        (t.type === 'bridge' && Math.abs(t.x - x) < (t.width ?? 85) / 2 + 14 && Math.abs(t.y - y) < (t.height ?? 40) / 2 + 14));
      if (nearWater) return;
      const dug = cratersRef.current.filter(c => !c.natural);
      if (dug.length >= CRATER_MAX) {
        const oldest = dug[0];
        cratersRef.current.splice(cratersRef.current.indexOf(oldest), 1);
        const ti = terrainRef.current.indexOf(oldest);
        if (ti >= 0) terrainRef.current.splice(ti, 1);
      }
      const crater: TerrainObject = { id: simId(), x, y, type: 'crater', size };
      cratersRef.current.push(crater);
      terrainRef.current.push(crater);
    };

    // Fog restamp every 6 ticks: decay visible→explored, then stamp vision
    // discs for every living unit (hill lookouts see ~30% further) and each
    // garrisoned strongpoint. The team's spawn strip never goes dark. O(units ×
    // disc cells) on an 80×45 grid — trivial next to the unit loop.
    if (fogOnRef.current && tickCountRef.current % 6 === 0) {
      for (const team of [Team.WEST, Team.EAST]) {
        const g = fogRef.current[team];
        for (let i = 0; i < g.length; i++) if (g[i] === 2) g[i] = 1;
        const stamp = (x: number, y: number, r: number) => {
          const cr = r / FOW_CELL;
          const cx = x / FOW_CELL, cy = y / FOW_CELL;
          const x0 = Math.max(0, (cx - cr) | 0), x1 = Math.min(FOW_W - 1, Math.ceil(cx + cr));
          const y0 = Math.max(0, (cy - cr) | 0), y1 = Math.min(FOW_H - 1, Math.ceil(cy + cr));
          const r2 = cr * cr;
          for (let iy = y0; iy <= y1; iy++)
            for (let ix = x0; ix <= x1; ix++)
              if ((ix - cx) * (ix - cx) + (iy - cy) * (iy - cy) <= r2) g[iy * FOW_W + ix] = 2;
        };
        for (const u of unitsRef.current) {
          if (u.team !== team || u.health <= 0 || u.boarded) continue;
          stamp(u.position.x, u.position.y, getVision(u.type) * (u.isOnHill ? 1.3 : 1));
        }
        for (const b of terrainRef.current) {
          if (b.type === 'building' && b.occupiable && b.occupant === team && (b.garrisonUnits?.length || 0) > 0) {
            stamp(b.x, b.y, 150);
          }
        }
        const xs = team === Team.WEST ? 0 : FOW_W - 6;
        for (let iy = 0; iy < FOW_H; iy++)
          for (let ix = xs; ix < xs + 6; ix++) g[iy * FOW_W + ix] = 2;
      }
    }

    if (flashOpacity.current > 0) flashOpacity.current -= 0.02; // Flash decay
    // Spawn queue processed in useEffect now to avoid frame-loop race conditions

    if (tickCountRef.current === 1) {
      if (operation?.gear) upgradesRef.current = { ...upgradesRef.current, [Team.WEST]: { ...operation.gear } };
      if (cardsOnRef.current) for (const id of startCards ?? []) { playCard(Team.WEST, id); if (!operation) playCard(Team.EAST, id); }
      if (briefing) callout(3, briefing.title, briefing.sub);
      cue('open');
    }
    if (!gameOverRef.current) tickCards(); // deals only if War Cards are on, but whoever holds one (the harness hands them out) gets what it does

    for (const t of [Team.WEST, Team.EAST]) {
      moneyRef.current[t] += MONEY_PER_TICK * (opRef.current?.op.income ?? 1) * (1 + INCOME_UPGRADE_BONUS * incomeLevelRef.current[t] + cardModsRef.current[t].income + (cardModsRef.current[t === Team.WEST ? Team.EAST : Team.WEST].leak ? WOE.leak : 0));
    }

    // Rally status computed once per tick, read in the unit loop
    const rallyOn: Record<Team, boolean> = {
      [Team.WEST]: simNow() < rallyRef.current[Team.WEST].until,
      [Team.EAST]: simNow() < rallyRef.current[Team.EAST].until,
    };

    // Underdog rubber-band, two signals:
    // 1. Score/base deficit (+1% income per point behind, cap +40%)
    // 2. Standing-army value deficit (up to +60%) — reacts to a wiped army long
    //    before the score reflects it, which is where snowballs actually start.
    if (!opRef.current) {
      const lead = gameModeRef.current === 'basehp'
        ? baseHPRef.current[Team.WEST] - baseHPRef.current[Team.EAST]
        : scoreRef.current[Team.WEST] - scoreRef.current[Team.EAST];
      let armyValue = { [Team.WEST]: 0, [Team.EAST]: 0 };
      for (const u of unitsRef.current) {
        if (u.type === UnitType.NAPALM || u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK) continue;
        armyValue[u.team] += (UNIT_CONFIG[u.type] as any).cost || 0;
      }
      const armyDeficit = armyValue[Team.WEST] - armyValue[Team.EAST];
      const scoreBonus = Math.min(0.4, Math.abs(lead) * 0.01);
      const armyBonus = Math.min(0.6, Math.max(0, Math.abs(armyDeficit) - 200) / 2000 * 0.6);
      const scoreTrailing = lead > 0 ? Team.EAST : lead < 0 ? Team.WEST : null;
      const armyTrailing = armyDeficit > 0 ? Team.EAST : armyDeficit < 0 ? Team.WEST : null;
      if (scoreTrailing === armyTrailing && scoreTrailing) {
        moneyRef.current[scoreTrailing] += MONEY_PER_TICK * Math.max(scoreBonus, armyBonus);
      } else {
        if (scoreTrailing) moneyRef.current[scoreTrailing] += MONEY_PER_TICK * scoreBonus;
        if (armyTrailing) moneyRef.current[armyTrailing] += MONEY_PER_TICK * armyBonus;
      }
      // 3. Economy-gap counterweight: income upgrades are a rich-get-richer
      //    amplifier, so the side that is behind on upgrade levels gets part
      //    of the difference back (keeps upgrades worthwhile but not a snowball)
      const lvlGap = incomeLevelRef.current[Team.WEST] - incomeLevelRef.current[Team.EAST];
      if (lvlGap !== 0) {
        const behind = lvlGap > 0 ? Team.EAST : Team.WEST;
        moneyRef.current[behind] += MONEY_PER_TICK * INCOME_UPGRADE_BONUS * 0.5 * Math.abs(lvlGap);
      }
    }

    // Capture points: uncontested ground presence flips them; holders earn
    // bonus income (center +50%, flank posts +12% each)
    // Flags swaps the whole income-point board for its grid, and captures
    // there are INSTANT: proximity is control. An uncontested unit standing on a
    // neutral or enemy flag flips it to its colour this very tick.
    // Capture the Flag has only the goldmines: there the flags are the two banners.
    const isFlags = gameModeRef.current === 'flags';
    for (const cap of (isFlags ? flagGridRef.current : gameModeRef.current === 'ctf' ? goldMinesRef.current : [captureRef.current, ...flankCapsRef.current, ...goldMinesRef.current])) {
      let westIn = false, eastIn = false;
      for (const u of unitsRef.current) {
        if (u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK || u.type === UnitType.NAPALM) continue;
        if ((UNIT_CONFIG[u.type] as any).isFlying) continue;
        if (Math.sqrt((u.position.x - cap.x) ** 2 + (u.position.y - cap.y) ** 2) < cap.radius) {
          if (u.team === Team.WEST) westIn = true; else eastIn = true;
          if (westIn && eastIn) break;
        }
      }
      // Flags: slam progress to the cap so the flag turns over immediately; income
      // points still ramp. Contested (both present) or empty flags hold as-is —
      // a captured flag stays yours until an enemy walks onto it alone.
      if (westIn && !eastIn) cap.progress = isFlags ? CAPTURE_TICKS : Math.min(CAPTURE_TICKS, cap.progress + 1);
      else if (eastIn && !westIn) cap.progress = isFlags ? -CAPTURE_TICKS : Math.max(-CAPTURE_TICKS, cap.progress - 1);
      const bonus = cap.bonus ?? 0.5;
      const isCenter = cap === captureRef.current;
      const label = isFlags ? 'a flag' : isCenter ? 'the capture point' : goldMinesRef.current.includes(cap) ? 'a goldmine' : 'a flank post';
      const gain = isFlags
        ? () => ` (⚑ ${flagGridRef.current.filter(f => f.owner === Team.WEST).length}–${flagGridRef.current.filter(f => f.owner === Team.EAST).length})`
        : () => ` (+${Math.round(bonus * 100)}% income)`;
      if (cap.progress >= CAPTURE_TICKS && cap.owner !== Team.WEST) { cap.owner = Team.WEST; pushEvent('capture', `West ${isFlags ? 'takes' : 'holds'} ${label}${gain()}`, Team.WEST); soundService.playSpawnSound(false, cap.x); if (isCenter) cue('flag', Team.WEST); }
      else if (cap.progress <= -CAPTURE_TICKS && cap.owner !== Team.EAST) { cap.owner = Team.EAST; pushEvent('capture', `East ${isFlags ? 'takes' : 'holds'} ${label}${gain()}`, Team.EAST); soundService.playSpawnSound(true, cap.x); if (isCenter) cue('flag', Team.EAST); }
      if (cap.owner) moneyRef.current[cap.owner] += MONEY_PER_TICK * bonus;
    }
    // Its clock: most flags when time is up wins; a tie goes to overtime and
    // the first flag LEAD ends it (checked every tick past the horn, so the
    // moment the board tips, it's over)
    if (isFlags && !gameOverRef.current && tickCountRef.current >= FLAGS_TICKS) {
      const w = flagGridRef.current.filter(f => f.owner === Team.WEST).length;
      const e = flagGridRef.current.filter(f => f.owner === Team.EAST).length;
      if (w !== e) {
        setGameOver(w > e ? Team.WEST : Team.EAST);
      } else if (!flagsOvertimeRef.current) {
        flagsOvertimeRef.current = true;
        pushEvent('command', `⚑ OVERTIME — ${w}–${e} at the horn: first flag lead wins!`);
      }
    }

    if (bannersRef.current.length && !gameOverRef.current) tendBanners();

    // Capture-income counterweight: like the upgrade rubber-band, the side
    // holding fewer points recovers 40% of the bonus gap — captures stay
    // worth fighting for without letting a triple-hold snowball the game
    {
      const capBonus = (t: Team) => [captureRef.current, ...flankCapsRef.current, ...goldMinesRef.current].reduce((s, c) => s + (c.owner === t ? (c.bonus ?? 0.5) : 0), 0);
      const capGap = capBonus(Team.WEST) - capBonus(Team.EAST);
      if (capGap !== 0) moneyRef.current[capGap > 0 ? Team.EAST : Team.WEST] += MONEY_PER_TICK * Math.abs(capGap) * 0.4;
    }

    // Depots (depots.ts): supplies come up to the flags, unless the enemy is in the way
    if (depotsOnRef.current) {
      const flags = [flankCapsRef.current[0], captureRef.current, flankCapsRef.current[1]];
      if (!depotsRef.current.length) depotsRef.current = flags.map(c => newDepot(c.x));
      const foe = flags.map(() => false);
      for (const u of unitsRef.current) {
        if (u.health <= 0 || u.boarded || (UNIT_CONFIG[u.type] as any).isFlying || u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK || u.type === UnitType.NAPALM) continue;
        flags.forEach((c, i) => { if (c.owner && c.owner !== u.team && Math.hypot(u.position.x - c.x, u.position.y - c.y) < NEAR) foe[i] = true; });
      }
      flags.forEach((c, i) => {
        const d = depotsRef.current[i], had = d.owner;
        supply(depotsRef.current, i, c.owner, foe[i], tickCountRef.current, c.owner && cardModsRef.current[c.owner].quarter ? QUARTER_LOADS : 0);
        if (d.owner && d.owner !== had) { const at = clearBehind(c.x, c.y, d.owner); d.gx = at.x; d.gy = at.y; }
      });
    }

    // Optimization: Build Spatial Grid
    spatialHash.current.clear();
    unitsRef.current.forEach(u => spatialHash.current.add(u));

    const squadData: Record<string, { sumX: number, sumY: number, count: number }> = {};
    unitsRef.current.forEach(u => {
      if (u.squadId) {
        if (!squadData[u.squadId]) squadData[u.squadId] = { sumX: 0, sumY: 0, count: 0 };
        squadData[u.squadId].sumX += u.position.x;
        squadData[u.squadId].sumY += u.position.y;
        squadData[u.squadId].count++;
      }
    });

    // NOTE: projectiles used to be stepped and resolved by TWO loops in this same
    // tick — this one and "Projectiles Logic" further down. They disagreed: this
    // one knew about cover and flyovers, that one about the anti-air multipliers,
    // blast falloff and craters. Whichever caught a round first decided which
    // rules it played by, and since this loop ran first it won most collisions —
    // so AA quietly lost its bonus vs drones, small arms hit aircraft at full
    // damage, and shells that struck a unit dealt full damage to the whole blast
    // with no falloff and no crater. Rounds also moved twice per tick. There is
    // now exactly ONE resolver (see "Projectiles Logic"); do not add a second.

    // Missile Update
    for (let i = missilesRef.current.length - 1; i >= 0; i--) {
      const m = missilesRef.current[i];
      m.current.x += m.velocity.x; m.current.y += m.velocity.y;

      // Cruise missiles fly low and leave a heavy exhaust trail
      if (m.isCruise && tickCountRef.current % 2 === 0) {
        particlesRef.current.push({
          id: generateId(),
          position: { x: m.current.x - m.velocity.x * 4, y: m.current.y - m.velocity.y * 4 },
          velocity: { x: (Math.random() - 0.5) * 0.4, y: (Math.random() - 0.5) * 0.4 },
          drag: 0.97,
          life: 40 + Math.random() * 30,
          color: Math.random() > 0.5 ? '#d6d3d1' : '#a8a29e',
          size: 5 + Math.random() * 5,
          alt: 22 + Math.random() * 5,
          altVel: 0.2
        });
      }

      const arrived = m.isCruise ? m.current.y <= m.target.y : m.current.y >= m.target.y;
      if (arrived) {
        const isNuke = !!(m as any).isNuke;
        if (isNuke) soundService.playNukeSound(); else soundService.playExplosionSound(m.current.x);
        shakeRef.current = Math.max(shakeRef.current, isNuke ? 30 : m.isCruise ? 14 : m.bomb ? 2.5 : 8);
        shockCam(m.current.x, isNuke ? 1 : m.isCruise ? 0.8 : m.bomb ? 0.2 : 0.6);
        if (!m.bomb || srand() < 0.25) gougeCrater(m.current.x, m.current.y, isNuke ? 52 : m.isCruise ? 30 : m.bomb ? 17 : 24);
        const config = UNIT_CONFIG[UnitType.MISSILE_STRIKE] as any; // Default
        const damage = m.customDamage ?? (isNuke ? UNIT_CONFIG[UnitType.NUKE].damage : config.damage);
        const radius = m.customRadius ?? (isNuke ? UNIT_CONFIG[UnitType.NUKE].radius : config.radius);

        if (isNuke) {
          flashOpacity.current = 1.0;
          // Cinematic punch-in: swing the camera to ground zero for a beat,
          // then return to exactly where the player left it (distance restored
          // from a snapshot — zoom is clamped, so a reciprocal would drift).
          const cam = (window as any).__ewCam;
          if (cam?.state && cam.panTo && cam.zoom) {
            const prev = cam.state();
            cam.panTo(m.target.x);
            cam.zoom(0.8);
            setTimeout(() => {
              const now = cam.state();
              if (prev && now?.dist) cam.zoom(prev.dist / now.dist);
              if (prev) cam.panTo(prev.tx);
            }, 2600);
          }
          // Expanding ground shockwave
          particlesRef.current.push({ id: generateId(), position: { ...m.target }, life: 18, color: '#fef9c3', size: 320, isShockwave: true });
          // The core, then a crown of secondary fireballs rolling outward
          fireball(m.target.x, m.target.y, 95, 20);
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2;
            fireball(m.target.x + Math.cos(a) * 85, m.target.y + Math.sin(a) * 60, 42 + Math.random() * 18, 8);
          }
          // Initial white-hot flash ring
          for (let p = 0; p < 80; p++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 40 + 20;
            particlesRef.current.push({
              id: generateId(),
              position: { x: m.target.x, y: m.target.y },
              velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
              drag: 0.88,
              life: 30 + Math.random() * 20,
              color: p % 2 === 0 ? '#ffffff' : '#fffde7',
              size: 20 + Math.random() * 30,
              alt: 8 + Math.random() * 20,
              altVel: 0.5
            });
          }
          // Mushroom cloud: hot rising column + spreading dark cap
          for (let p = 0; p < 900; p++) {
            const angle = Math.random() * Math.PI * 2;
            const isColumn = p % 3 === 0;
            const speed = isColumn ? Math.random() * 4 + 1 : Math.random() * 22 + 8;
            const startDist = isColumn ? Math.random() * 45 : Math.random() * 200;
            particlesRef.current.push({
              id: generateId(),
              position: { x: m.target.x + Math.cos(angle) * startDist, y: m.target.y + Math.sin(angle) * startDist },
              velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
              drag: 0.95 + Math.random() * 0.03,
              life: 300 + Math.random() * 200,
              color: p % 6 === 0 ? '#ffffff' :
                (p % 5 === 0 ? '#fef08a' :
                  (p % 4 === 0 ? '#292524' :
                    (p % 3 === 0 ? '#57534e' :
                      (p % 2 === 0 ? '#78716c' : '#713f12')))),
              size: 40 + Math.random() * 80,
              alt: 2 + Math.random() * 10,
              altVel: isColumn ? 1.2 + Math.random() * 1.6 : 0.35 + Math.random() * 0.8
            });
          }
          // Burn all trees and bushes caught in the blast
          terrainRef.current.forEach(t => {
            if (Math.sqrt((t.x - m.target.x) ** 2 + (t.y - m.target.y) ** 2) < (radius || 800)) ignite(t);
          });
        }

        unitsRef.current.forEach(u => {
          if (u.type !== UnitType.NAPALM) {
            // Friendly Fire for Nukes
            if (isNuke || u.team !== m.team) {
              if (Math.sqrt((u.position.x - m.target.x) ** 2 + (u.position.y - m.target.y) ** 2) < (radius || 60)) {
                const spared = isNuke && u.team === m.team ? gainOf(m.team, UnitType.NUKE).mercy : 0; // a shelter to run to
                u.health = spared ? Math.min(u.health, u.maxHealth * spared) : u.health - (damage || 200);
                u.blown = { ...m.target, at: simNow() };
              }
            }
          }
        });
        // Impact crater decal
        particlesRef.current.push({
          id: generateId(),
          position: { x: m.target.x, y: m.target.y },
          life: isNuke ? 3600 : 900,
          color: '#1c1917',
          size: isNuke ? 170 : m.isCruise ? 72 : 42,
          isGroundDecal: true
        });
        // Bridges in the blast take structural damage (nuke capped to its
        // epicenter); a missile/nuke/cruise strike also levels any house it hits.
        // A counter-offensive needs the bridges it is about to cross.
        if (!m.sparesWorks) damageBridges(m.target.x, m.target.y, Math.min(radius || 60, 300), damage || 200, true, false, m.team);
        // Explosion particles ( Standard )
        if (!isNuke) {
          particlesRef.current.push({ id: generateId(), position: { ...m.target }, life: 18, color: '#fde68a', size: (radius || 60) * 1.4, isShockwave: true });
          fireball(m.target.x, m.target.y, Math.min(46, (radius || 60) * 0.5));
          for (let p = 0; p < 20; p++) {
            particlesRef.current.push({
              id: generateId(),
              position: { x: m.target.x + (Math.random() - 0.5) * 40, y: m.target.y + (Math.random() - 0.5) * 40 },
              life: 40, color: '#f97316', size: 6 + Math.random() * 8,
              alt: 4 + Math.random() * 14, altVel: 0.7 + Math.random() * 0.7
            });
          }
          // Lingering smoke column
          for (let p = 0; p < 8; p++) {
            particlesRef.current.push({
              id: generateId(),
              position: { x: m.target.x + (Math.random() - 0.5) * 24, y: m.target.y + (Math.random() - 0.5) * 24 },
              velocity: { x: (Math.random() - 0.5) * 0.4, y: (Math.random() - 0.5) * 0.4 },
              drag: 0.98,
              life: 70 + Math.random() * 60, color: p % 2 === 0 ? '#57534e' : '#44403c', size: 8 + Math.random() * 10,
              alt: 6 + Math.random() * 10, altVel: 0.5 + Math.random() * 0.6
            });
          }
        }
        missilesRef.current.splice(i, 1);
      }
    }

    // Supply drops: a crate parachutes onto the midfield every 15-30s;
    // the first team to get a ground unit next to it claims the reward.
    // The cadence and the cash bias are deliberately hot — fighting over the
    // midfield economy MID-battle is a fight worth having, not a footnote.
    if (tickCountRef.current >= nextCrateTickRef.current) {
      nextCrateTickRef.current = tickCountRef.current + 900 + Math.floor(srand() * 900);
      const types: SupplyCrate['type'][] = ['cash', 'cash', 'cash', 'squad', 'medkit']; // cash-heavy
      const cx = 300 + srand() * 200, cy = HORIZON_Y + 60 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 120);
      const onTrack = railRef.current && Math.abs(railX(railRef.current, cy) - cx) < 22;
      cratesRef.current.push({
        id: simId(),
        x: onTrack ? cx + 36 : cx, // never on the railway
        y: cy,
        alt: 230,
        type: types[Math.floor(srand() * types.length)],
        life: 1300, // ~22s on the ground before it despawns
      });
    }
    for (let i = cratesRef.current.length - 1; i >= 0; i--) {
      const c = cratesRef.current[i];
      if (c.alt > 0) {
        c.alt = Math.max(0, c.alt - 0.85);
        continue;
      }
      c.life--;
      if (c.life <= 0) { cratesRef.current.splice(i, 1); continue; }

      // Claim check
      const claimer = spatialHash.current.query(c.x, c.y, 34).find(u =>
        u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM &&
        !(UNIT_CONFIG[u.type] as any).isFlying &&
        Math.sqrt((u.position.x - c.x) ** 2 + (u.position.y - c.y) ** 2) < 34
      );
      if (!claimer) continue;

      const team = claimer.team;
      soundService.playSpawnSound(team === Team.EAST, c.x);
      if (c.type !== 'gold') pushEvent('crate', `${teamName(team)} claims the supply drop (${c.type === 'cash' ? '+$150' : c.type === 'squad' ? 'veteran squad' : 'field medkit'})`, team);
      if (c.type === 'gold') {
        moneyRef.current[team] += c.value ?? 0;
        trainStatsRef.current.robbed[team] += c.value ?? 0;
        soundService.playCoinSound(c.x);
        particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y }, velocity: { x: 0, y: 0.5 }, life: 90, color: '#fbbf24', size: 8, text: `+$${c.value}` });
      } else if (c.type === 'cash') {
        moneyRef.current[team] += 150;
        particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y }, velocity: { x: 0, y: 0.5 }, life: 90, color: '#22c55e', size: 8, text: '+$150' });
      } else if (c.type === 'squad') {
        const cfg = UNIT_CONFIG[UnitType.SOLDIER];
        const sqId = simId();
        for (let s = 0; s < 3; s++) {
          unitsRef.current.push({
            id: simId(), team, type: UnitType.SOLDIER,
            position: { x: c.x + (s - 1) * 14, y: Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, c.y + (s % 2) * 18 - 9)) },
            state: UnitState.MOVING, health: cfg.health, maxHealth: cfg.health,
            attackCooldown: 0, targetId: null, width: cfg.width, height: cfg.height,
            spawnTime: simNow(), isInCover: false, squadId: sqId,
            kills: 3, veterancy: 1, // drop-in veterans
          });
          kitOut(unitsRef.current[unitsRef.current.length - 1]);
          statsRef.current[team].built++;
          typeStatsRef.current[team].spawned[UnitType.SOLDIER] = (typeStatsRef.current[team].spawned[UnitType.SOLDIER] || 0) + 1;
        }
        particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y }, velocity: { x: 0, y: 0.5 }, life: 90, color: '#fbbf24', size: 8, text: '★ SQUAD' });
      } else {
        // Medkit: patch up every unit on the claiming team
        unitsRef.current.forEach(u => {
          if (u.team === team && u.health > 0 && u.health < u.maxHealth) {
            u.health = Math.min(u.maxHealth, u.health + 30);
          }
        });
        particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y }, velocity: { x: 0, y: 0.5 }, life: 90, color: '#4ade80', size: 8, text: '+MEDKIT' });
      }
      // Claim burst
      for (let k = 0; k < 10; k++) {
        particlesRef.current.push({
          id: generateId(),
          position: { x: c.x + (Math.random() - 0.5) * 16, y: c.y + (Math.random() - 0.5) * 12 },
          velocity: { x: (Math.random() - 0.5) * 1.5, y: (Math.random() - 0.5) * 1.5 },
          drag: 0.92, life: 25, color: '#fbbf24', size: 3 + Math.random() * 3,
          alt: 3, altVel: 0.8
        });
      }
      cratesRef.current.splice(i, 1);
    }

    // @lat: [[lat.md/battle-systems#Battle systems#The gold train]]
    // ── The gold train (goldTrain.ts) ───────────────────────────────────────
    if (trainOnRef.current && railRef.current) {
      const rail = railRef.current;
      const tr = trainRef.current;
      if (!tr) {
        if (tickCountRef.current >= nextTrainRef.current) {
          const dir = srand() < 0.5 ? 1 : -1;
          trainRef.current = newTrain(simId(), rail, dir);
          trainStatsRef.current.runs++;
          soundService.playTrainWhistle();
          cue('train');
          callout(2, 'Gold train', `from the ${dir === 1 ? 'north' : 'south'}. Get men to the track!`);
          pushEvent('train', `Gold train from the ${dir === 1 ? 'north' : 'south'}: riflemen rob it, mines derail it`);
        }
      } else if (tr.hp <= 0) {
        derail();
      } else if (!rollTrain(tr, rail)) {
        trainRef.current = null;
        nextTrainRef.current = tickCountRef.current + TRAIN_GAP_TICKS + Math.floor(srand() * TRAIN_GAP_SPREAD);
        const w = tr.taken[Team.WEST], e = tr.taken[Team.EAST];
        pushEvent('train', w || e ? `The gold train got through. Robbed: West $${w}, East $${e}` : 'The gold train got through untouched', w === e ? undefined : w > e ? Team.WEST : Team.EAST);
      } else {
        // Hulks on the line are shoved aside by the cowcatcher
        if (tickCountRef.current % 8 === 0) {
          for (let i = terrainRef.current.length - 1; i >= 0; i--) {
            const o = terrainRef.current[i];
            if (o.type === 'wreck' && Math.hypot(o.x - tr.cars[0].x, o.y - tr.cars[0].y) < 26 + o.size) {
              o.x += (Math.sign(o.x - railX(rail, o.y)) || 1) * (CRUSH_HALF + o.size + 6 - Math.min(CRUSH_HALF + o.size + 6, Math.abs(o.x - railX(rail, o.y))));
            }
          }
        }
        for (const u of unitsRef.current) {
          if (u.health <= 0 || u.boarded || (UNIT_CONFIG[u.type] as any).isFlying || u.type === UnitType.NAPALM || u.type === UnitType.GUNBOAT) continue;
          const off = Math.abs(railX(rail, u.position.y) - u.position.x);
          if (off > ROB_REACH + 10) continue;
          if (u.type === UnitType.AIRBORNE && simNow() - (u.spawnTime || 0) < 3000) continue; // still under canopy
          const passing = ticksUntil(tr, u.position.y) === 0;
          if (u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK) {
            if (passing && off < CRUSH_HALF + 8) {
              u.health = 0;
              soundService.playMineExplosion(u.position.x);
              derail(u.team);
              break;
            }
            continue;
          }
          if (buried(u) || u.type === UnitType.WALKER) continue; // under it, or over it
          if (passing && (u.type === UnitType.LEVIATHAN || u.type === UnitType.MOLE) && off < CRUSH_HALF + 20) { derail(u.team); break; }
          if (passing && off < CRUSH_HALF + 3) {
            u.health = 0;
            u.lastHitTime = simNow();
            if (!trainStatsRef.current.crushed++) pushEvent('train', 'The gold train stops for nobody', u.team);
            continue;
          }
          // Men on foot help themselves from the nearest wagon with gold in it
          if (getMoveClass(u.type) !== 'foot' || !(UNIT_CONFIG[u.type] as any).speed) continue;
          if ((tickCountRef.current + u.id.charCodeAt(u.id.length - 1) * 7) % ROB_TICKS !== 0) continue;
          const w = GOLD_CARS.findIndex((c, k) => tr.sacks[k] > 0 && Math.hypot(tr.cars[c].x - u.position.x, tr.cars[c].y - u.position.y) < ROB_REACH);
          if (w < 0) continue;
          tr.sacks[w]--;
          tr.taken[u.team] += SACK_VALUE;
          trainStatsRef.current.robbed[u.team] += SACK_VALUE;
          moneyRef.current[u.team] += SACK_VALUE;
          soundService.playCoinSound(u.position.x);
          particlesRef.current.push({ id: generateId(), position: { ...u.position }, velocity: { x: 0, y: 0.5 }, life: 60, color: '#fbbf24', size: 6, text: `+$${SACK_VALUE}` });
          for (let k = 0; k < 4; k++) {
            particlesRef.current.push({
              id: generateId(), position: { x: tr.cars[GOLD_CARS[w]].x, y: tr.cars[GOLD_CARS[w]].y },
              velocity: { x: (u.position.x - tr.cars[GOLD_CARS[w]].x) * 0.05 + (Math.random() - 0.5) * 0.6, y: (Math.random() - 0.5) * 0.8 }, drag: 0.96,
              life: 26 + Math.random() * 12, color: '#fcd34d', size: 1.6 + Math.random() * 1.4, alt: 14, altVel: 0.5,
            });
          }
        }
        // Smoke and noise
        const live = trainRef.current;
        if (live && live.y > -560 && live.y < 940) {
          const stack = { x: live.cars[0].x, y: live.cars[0].y + live.dir * 16 };
          if (tickCountRef.current % 4 === 0) {
            const dark = Math.random() < 0.4;
            particlesRef.current.push({
              id: generateId(), position: { x: stack.x + (Math.random() - 0.5) * 3, y: stack.y },
              velocity: { x: 0.12 + (Math.random() - 0.5) * 0.25, y: -live.dir * 0.1 }, drag: 0.99,
              life: 80 + Math.random() * 50, color: dark ? '#57534e' : '#d6d3d1', size: 6 + Math.random() * 6, alt: 30, altVel: 0.42 + Math.random() * 0.2,
            });
          }
          if (tickCountRef.current % 24 === 0) {
            soundService.playChuffSound(live.cars[0].x);
            // Steam from the cylinders, low and to both sides
            for (const side of [-1, 1]) particlesRef.current.push({
              id: generateId(), position: { x: stack.x + side * 7, y: stack.y },
              velocity: { x: side * 0.9, y: 0 }, drag: 0.92, life: 26, color: '#f5f5f4', size: 4 + Math.random() * 3, alt: 4, altVel: 0.12,
            });
          }
        }
      }
    }

    // @lat: [[lat.md/battle-systems#Battle systems#The forces of nature]]
    // ── The forces of nature (forces.ts) ────────────────────────────────────
    // What they and the landmark do to people
    const outdoors = (u: Unit) => u.health > 0 && !u.boarded && u.type !== UnitType.NAPALM && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK &&
      !(u.type === UnitType.AIRBORNE && simNow() - (u.spawnTime || 0) < 3000);
    const isFoot = (u: Unit) => getMoveClass(u.type) === 'foot' && !isMechanical(u.type);
    const flies = (u: Unit) => !!(UNIT_CONFIG[u.type] as any).isFlying;
    const hurt = (u: Unit, share: number, from: { x: number; y: number }, blast = true, stats: { hit: number; killed: Record<Team, number> } = forceStatsRef.current) => {
      if (share <= 0) return;
      const was = u.health;
      u.health -= u.maxHealth * share * (isBoss(u.type) ? 0.2 : 1);
      u.lastHitTime = simNow();
      if (blast) { u.blown = { x: from.x, y: from.y, at: simNow() }; stats.hit++; }
      if (was > 0 && u.health <= 0) stats.killed[u.team]++;
    };
    const puff = (x: number, y: number, n: number, colors: string[], spread: number, up: number, size = 5) => {
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, v = Math.random() * spread;
        particlesRef.current.push({
          id: generateId(), position: { x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 5 }, velocity: { x: Math.cos(a) * v, y: Math.sin(a) * v * 0.7 }, drag: 0.93,
          life: 28 + Math.random() * 34, color: colors[k % colors.length], size: size * (0.6 + Math.random() * 0.9), alt: 3 + Math.random() * 8, altVel: up * (0.4 + Math.random()),
        });
      }
    };
    if (forcesOnRef.current) {
      const tick = tickCountRef.current, rnd = forceRngRef.current!;
      const field = (kind: Force['kind']): Field => {
        // Firm ground under your feet is what the worm cannot come through
        const firm = kind === 'worm' ? terrainRef.current.filter(t => t.type === 'hill' || t.type === 'rock') : [];
        return {
          marks: unitsRef.current.filter(u => outdoors(u) && !flies(u) && u.position.x > 45 && u.position.x < CANVAS_WIDTH - 45).map(u => ({
            x: u.position.x, y: u.position.y, vx: u.vel?.x ?? 0, vy: u.vel?.y ?? 0, foot: isFoot(u),
            moving: !!u.vel && (Math.abs(u.vel.x) > 0.12 || Math.abs(u.vel.y) > 0.3), // more than swaying on the spot
            safe: firm.some(t => Math.hypot(t.x - u.position.x, t.y - u.position.y) < (t.type === 'hill' ? t.size : 26)),
          })),
          bridges: terrainRef.current.filter(b => b.type === 'bridge' && !b.natural).map(b => ({ x: b.x, y: b.y, broken: b.state === 'broken' })),
          dry: (x, y) => !terrainRef.current.some(t => t.type === 'river' && Math.abs(t.y - y) <= 11 && Math.abs(t.x - x) < (t.width ?? 40) / 2 + 4),
        };
      };
      if (!forceRef.current && tick >= nextForceRef.current) {
        const kind = FORCE_OF[mapType];
        forceRef.current = raise(kind, tick, rnd, field(kind));
        if (forceRef.current) {
          const text = FORCE_TEXT[kind];
          forceStatsRef.current.came++;
          soundService.playRumble(forceRef.current.x, kind === 'twister' ? 'wind' : 'earth', 3.2);
          cue('nature');
          callout(2, text.name, text.advice);
          pushEvent('force', `${text.name}! ${text.advice}`);
        } else nextForceRef.current = tick + FORCE_GAP;
      }
      const f = forceRef.current;
      if (f) {
        for (const a of step(f, tick, rnd, field(f.kind))) {
          if (a.act === 'strike') {
            forceStatsRef.current.blows++;
            for (const u of unitsRef.current) {
              const d = Math.hypot(u.position.x - a.x, u.position.y - a.y);
              if (d < a.r + u.width * 0.3 && outdoors(u) && !flies(u)) hurt(u, (isFoot(u) ? a.foot : a.hull) * (1 - 0.45 * Math.min(1, d / a.r)), a);
            }
            for (const t of terrainRef.current) {
              if ((t.type === 'tree' || t.type === 'bush') && t.state !== 'broken' && t.state !== 'burnt' && Math.hypot(t.x - a.x, t.y - a.y) < a.r) { if (a.look === 'bomb') ignite(t); else fellTree(t, Math.atan2(t.y - a.y, t.x - a.x)); } // a lava bomb lights them
            }
            damageBridges(a.x, a.y, a.r * 0.8, a.look === 'slam' ? a.bridge : 45, false, true);
            shakeRef.current = Math.max(shakeRef.current, a.look === 'bomb' ? 6 : 9);
            particlesRef.current.push({ id: generateId(), position: { x: a.x, y: a.y }, life: 18, color: a.look === 'slam' ? '#bae6fd' : a.look === 'worm' ? '#fcd9a0' : '#fdba74', size: a.r * 2, isShockwave: true });
            if (a.look === 'gas' || a.look === 'bomb') {
              fireball(a.x, a.y, a.look === 'gas' ? 26 : 19, a.look === 'gas' ? 10 : 2);
              soundService.playLargeExplosion(a.x);
              shockCam(a.x, 0.35);
              if (a.look === 'gas') gougeCrater(a.x, a.y, 17);
              puff(a.x, a.y, 14, ['#57534e', '#f97316', '#292524'], 2.4, 1.1);
            } else if (a.look === 'worm') {
              soundService.playRoar(a.x, 0.7);
              puff(a.x, a.y, 34, ['#e0b070', '#c8955a', '#f0cf98'], 3.4, 1.7, 8);
            } else {
              soundService.playRoar(a.x, 1.15);
              puff(a.x, a.y, 26, ['#e0f2fe', '#bae6fd', '#7dd3fc'], 3, 1.5, 6);
            }
          } else if (a.act === 'twist') {
            for (const u of unitsRef.current) {
              const dx = u.position.x - a.x, dy = u.position.y - a.y, d = Math.hypot(dx, dy) || 1;
              if (d > a.r + 14 || !outdoors(u)) continue;
              const foot = isFoot(u);
              hurt(u, flies(u) ? 0.012 : foot ? 0.0052 : 0.0018, a, false);
              // Round and round, and out in the end
              const v = (flies(u) ? 1.5 : foot ? 1.7 : (UNIT_CONFIG[u.type] as any).speed ? 0.45 : 0) * (1 - 0.5 * d / (a.r + 14));
              const nx = u.position.x + (-dy / d * v) + dx / d * v * 0.12, ny = u.position.y + (dx / d * v) + dy / d * v * 0.12;
              if (!inGulf(nx, ny)) { u.position.x = nx; u.position.y = ny; if (!flies(u)) keepOnField(u); }
              u.isInCover = false;
            }
            for (const fly of flyoversRef.current) if (Math.abs(fly.currentX - a.x) < a.r) fly.health -= 6;
            if (tick % 5 === 0) for (const t of terrainRef.current) {
              const d = Math.hypot(t.x - a.x, t.y - a.y);
              if (d > a.r + t.size * 0.5) continue;
              if ((t.type === 'tree' || t.type === 'bush') && t.state !== 'broken' && t.state !== 'burnt') fellTree(t, Math.atan2(t.x - a.x, a.y - t.y)); // round with the wind
              else if ((t.type === 'crate' || t.type === 'barrel') && t.state !== 'broken') breakProp(t);
              else if (t.type === 'building' && t.occupiable && t.state !== 'burnt') t.health = (t.health ?? 0) - 9;
            }
            for (let i = smokesRef.current.length - 1; i >= 0; i--) if (Math.hypot(smokesRef.current[i].x - a.x, smokesRef.current[i].y - a.y) < 90) smokesRef.current.splice(i, 1);
            if (tick % 90 === 0) { soundService.playRumble(a.x, 'wind', 2.2); shakeRef.current = Math.max(shakeRef.current, 2); }
          } else if (a.act === 'bury') {
            for (const u of unitsRef.current) {
              if (u.position.x < a.x0 || u.position.x > a.x1 || u.position.y < a.y0 || u.position.y >= a.y1 || !outdoors(u) || flies(u) || (u.downUntil ?? 0) > simNow()) continue;
              const foot = isFoot(u);
              hurt(u, foot ? 0.5 : 0.2, { x: u.position.x, y: u.position.y - 12 });
              u.downUntil = simNow() + (foot ? 7000 : 4500);
              u.position.y += 10; keepOnField(u);
            }
            for (const t of terrainRef.current) {
              if (t.x < a.x0 || t.x > a.x1 || t.y < a.y0 || t.y >= a.y1) continue;
              if ((t.type === 'tree' || t.type === 'bush') && t.state !== 'broken' && t.state !== 'burnt') fellTree(t, Math.PI / 2); // downhill
              else if ((t.type === 'crate' || t.type === 'barrel') && t.state !== 'broken') breakProp(t);
              else if (t.type === 'building' && t.occupiable && t.state !== 'burnt') damageBuilding(t, 180, t.x, t.y);
            }
            shakeRef.current = Math.max(shakeRef.current, 5);
            if (tick % 3 === 0) puff(a.x0 + Math.random() * (a.x1 - a.x0), a.y1, 5, ['#ffffff', '#e2e8f0', '#f1f5f9'], 1.6, 1, 13);
            if (tick === f.live) { soundService.playRumble(f.a, 'earth', 4); shockCam(f.a, 0.3); }
          } else if (a.act === 'jam') {
            // Every engine the sun can see goes dead, and stays so while it burns
            for (const u of unitsRef.current) {
              if (u.position.y > a.to || !outdoors(u) || flies(u) || !isMechanical(u.type) || u.type === UnitType.BUNKER) continue;
              if (u.type === UnitType.TESLA) { u.attackCooldown = Math.max(0, u.attackCooldown - 1); continue; } // a coil drinks it in
              if (inShade(shades, u.position.x, u.position.y)) continue;
              if ((u.downUntil ?? 0) <= simNow()) { forceStatsRef.current.hit++; soundService.playZapSound(u.position.x); }
              u.downUntil = simNow() + 250;
              if ((tick + u.id.charCodeAt(u.id.length - 1) * 5) % 14 === 0) puff(u.position.x, u.position.y, 2, ['#e0f2fe', '#7dd3fc', '#fef08a'], 1.6, 0.9, 2.2);
            }
            if (tick === f.live) { // and the radio with them
              for (const t of [Team.WEST, Team.EAST]) airOpsRef.current[t] = Math.max(airOpsRef.current[t], f.end);
              soundService.playRumble(CANVAS_WIDTH / 2, 'wind', 3);
            }
          } else if (a.act === 'scorch') {
            for (const u of unitsRef.current) if (Math.hypot(u.position.x - a.x, u.position.y - a.y) < a.r && outdoors(u) && !flies(u)) hurt(u, isFoot(u) ? 0.007 : 0.0028, a, false);
          } else {
            if (a.team) {
              moneyRef.current[a.team] += KRAKEN_BOUNTY;
              callout(2, 'Kraken driven off', `${teamName(a.team)} collects $${KRAKEN_BOUNTY}`, a.team);
              pushEvent('force', `${teamName(a.team)} drives off the kraken: $${KRAKEN_BOUNTY}`, a.team);
            } else pushEvent('force', 'The kraken has had enough');
            soundService.playRoar(f.x, 0.85);
            puff(f.x, f.y, 30, ['#e0f2fe', '#7dd3fc', '#1e3a5f'], 3, 1.4, 7);
          }
        }
        if (f.kind === 'worm' && tick > f.born + 150 && tick % 4 === 0) puff(f.x, f.y, 2, ['#e0b070', '#c8955a'], 0.9, 0.6, 6);
        if (f.kind === 'twister' && tick > f.live - 60 && tick % 2 === 0) puff(f.x, f.y, 2, ['#8a7a63', '#a89a84', '#6b5d49'], 3.4, 0.9, 9);
        if (f.kind === 'kraken' && tick > f.live - 90 && tick % 5 === 0) puff(f.x + (Math.random() - 0.5) * 34, f.y + (Math.random() - 0.5) * 22, 2, ['#e0f2fe', '#bae6fd'], 0.8, 0.5, 5);
        if (tick >= f.end) {
          if (!(f.kind === 'kraken' && f.hp <= 0)) pushEvent('force', FORCE_TEXT[f.kind].gone);
          forceRef.current = null;
          nextForceRef.current = tick + FORCE_GAP + Math.floor(rnd() * FORCE_GAP_SPREAD);
        }
      }
    }

    // @lat: [[lat.md/battle-systems#Battle systems#The landmarks]]
    // ── The landmark (landmarks.ts): what its fall does, tick by tick ───────
    const lm = landmarkRef.current;
    if (lm?.away && tickCountRef.current - lm.away < 260 && tickCountRef.current % 3 === 0) puff(lm.x, lm.y, 7, ['#e7e5e4', '#a8a29e', '#fdba74', '#78716c'], 4.6, 0.7, 13);
    if (lm?.fell) {
      const tick = tickCountRef.current, stats = landmarkStatsRef.current;
      if (tick === lm.fell + 1) terrainRef.current = terrainRef.current.filter(t => !t.landmark);
      const water = terrainRef.current.filter(t => t.type === 'river' || t.type === 'bed');
      const streamAt = (y: number) => water.reduce((a, b) => Math.abs(a.y - y) < Math.abs(b.y - y) ? a : b, water[0]);
      for (const a of crumble(lm, tick, landmarkRngRef.current!)) {
        if (a.act === 'blast') {
          for (const u of unitsRef.current) {
            const d = Math.hypot(u.position.x - a.x, u.position.y - a.y);
            if (d < a.r + u.width * 0.3 && outdoors(u) && !flies(u)) hurt(u, (isFoot(u) ? a.foot : a.hull) * (1 - 0.5 * Math.min(1, d / a.r)), a, true, stats);
          }
          for (const t of terrainRef.current) if ((t.type === 'tree' || t.type === 'bush') && t.state !== 'broken' && t.state !== 'burnt' && Math.hypot(t.x - a.x, t.y - a.y) < a.r) fellTree(t, Math.atan2(t.y - a.y, t.x - a.x));
          damageBridges(a.x, a.y, a.r * 0.75, a.look === 'dust' ? 420 : 260, true, true);
          shakeRef.current = Math.max(shakeRef.current, a.r > 60 ? 14 : 7);
          if (a.look === 'dust') {
            puff(a.x, a.y, 16, ['#b9b2a8', '#8f8a83', '#d0cac0'], 3.2, 1.3, 11);
            soundService.playLargeExplosion(a.x);
          } else {
            particlesRef.current.push({ id: generateId(), position: { x: a.x, y: a.y }, life: 22, color: '#fdba74', size: a.r * 2.2, isShockwave: true });
            fireball(a.x, a.y, a.r * 0.75, a.r * 0.2);
            if (a.r > 60) { fireball(a.x - 20, a.y + 8, a.r * 0.45, 30); fireball(a.x + 24, a.y - 6, a.r * 0.4, 44); gougeCrater(a.x, a.y, 34); shockCam(a.x, 0.75); }
            soundService.playLargeExplosion(a.x);
            puff(a.x, a.y, a.r > 60 ? 40 : 14, ['#292524', '#f97316', '#57534e', '#fbbf24'], a.r > 60 ? 5 : 2.6, 1.6, 7);
          }
        } else if (a.act === 'flood') {
          for (const u of unitsRef.current) {
            if (u.position.y < a.y0 || u.position.y >= a.y1 || !outdoors(u) || flies(u)) continue;
            const s = streamAt(u.position.y);
            if (Math.abs(u.position.x - s.x) > s.width! / 2 + FLOOD.half) continue;
            const foot = isFoot(u);
            hurt(u, u.type === UnitType.GUNBOAT ? 2 : foot ? 0.9 : 0.55, { x: u.position.x, y: u.position.y - 14 }, true, stats);
            u.downUntil = simNow() + (foot ? 2200 : 1200);
            u.position.y += foot ? 30 : 12; keepOnField(u); // the front is past him by then
            u.isInCover = false;
          }
          const swept = terrainRef.current.filter(t => t.y >= a.y0 && t.y < a.y1 && t.type !== 'river' && t.type !== 'rail' && t.type !== 'hill' && Math.abs(t.x - streamAt(t.y).x) < streamAt(t.y).width! / 2 + FLOOD.half);
          for (const t of swept) {
            if ((t.type === 'tree' || t.type === 'bush') && t.state !== 'broken' && t.state !== 'burnt') fellTree(t, Math.PI / 2); // downstream
            else if ((t.type === 'crate' || t.type === 'barrel') && t.state !== 'broken') breakProp(t);
            else if (t.type === 'building' && t.occupiable && t.state !== 'burnt') damageBuilding(t, 260, t.x, t.y);
          }
          const decks = swept.filter(t => t.type === 'bridge');
          if (decks.length) {
            terrainRef.current = terrainRef.current.filter(t => !decks.includes(t));
            for (const b of decks) { puff(b.x, b.y, 22, ['#b48a5c', '#7a5a3a', '#e7e5e4'], 3.4, 1.4, 8); soundService.playLargeExplosion(b.x); }
          }
          const y = Math.min(CANVAS_HEIGHT, a.y1), s = streamAt(y);
          if (tick % 2 === 0 && y > HORIZON_Y) puff(s.x + (Math.random() - 0.5) * (s.width! + 40), y, 4, ['#e7e5e4', '#cfc8b8', '#8f7f60'], 2.2, 1.5, 8);
          if ((tick - lm.fell) % 40 === 5) { soundService.playRumble(s.x, 'earth', 1.6); shakeRef.current = Math.max(shakeRef.current, 6); }
        } else if (a.act === 'torrent') {
          for (const u of unitsRef.current) {
            if (u.position.y >= a.y1 || !outdoors(u) || flies(u) || Math.abs(u.position.x - streamAt(u.position.y).x) > streamAt(u.position.y).width! / 2 + FLOOD.half) continue;
            hurt(u, isFoot(u) ? FLOOD.foot : FLOOD.hull, { x: u.position.x, y: u.position.y - 14 }, true, stats);
            u.position.y += isFoot(u) ? 5 : 2; keepOnField(u);
          }
        } else if (a.act === 'drain' || a.act === 'crust') {
          // Dry land from here on: whoever asks about rivers finds none
          for (const t of water) t.type = 'bed';
          gulfRef.current = [];
          terrainRef.current = terrainRef.current.slice();
          if (a.act === 'drain') { callout(2, 'The river is gone', 'Everybody crosses anywhere'); pushEvent('bridge', 'The river bed is dry: everybody crosses anywhere'); }
          else { callout(2, LANDMARK_TEXT.sluice.fell, LANDMARK_TEXT.sluice.then); soundService.playCrackSound(lm.x); }
        } else if (a.act === 'crack') {
          callout(3, 'The crust is cracking', 'Off the river! 8 seconds');
          pushEvent('force', 'The lava is coming back. Off the river!');
          soundService.playRumble(CANVAS_WIDTH / 2, 'earth', 3.5);
        } else if (a.act === 'melt') {
          for (const t of water) t.type = 'river';
          gulfRef.current = water.filter(t => t.lava);
          terrainRef.current = terrainRef.current.slice();
          soundService.playRumble(CANVAS_WIDTH / 2, 'earth', 3); shakeRef.current = Math.max(shakeRef.current, 9);
          for (const t of water) if (t.y > HORIZON_Y && t.y < CANVAS_HEIGHT && Math.round(t.y / 20) % 2) fireball(t.x, t.y, 13, 3);
        } else if (a.act === 'wave') {
          for (const u of unitsRef.current) {
            const dx = u.position.x - lm.x, dy = u.position.y - lm.y, d = Math.hypot(dx, dy) || 1;
            if (d < a.r0 || d >= a.r1 || !outdoors(u) || flies(u)) continue;
            const foot = isFoot(u), far = foot ? 24 : u.type === UnitType.GUNBOAT ? 0 : 8;
            hurt(u, u.type === UnitType.GUNBOAT ? 0.7 : foot ? 0.2 : 0.06, lm, foot, stats);
            u.position.x += dx / d * far; u.position.y += dy / d * far; keepOnField(u);
          }
          for (const b of terrainRef.current) {
            const d = Math.hypot(b.x - lm.x, b.y - lm.y);
            if (b.type === 'bridge' && b.state !== 'broken' && d >= a.r0 && d < a.r1) damageBridges(b.x, b.y, 6, 9999, false, true);
          }
          if (tick % 3 === 0) { const w = Math.random() * 6.283, x = lm.x + Math.cos(w) * a.r1, y = lm.y + Math.sin(w) * a.r1; if (y > HORIZON_Y && y < CANVAS_HEIGHT) puff(x, y, 4, ['#e0f2fe', '#bae6fd'], 1.4, 1.2, 6); }
        } else if (a.act === 'throw') {
          for (const u of unitsRef.current) {
            const d = Math.hypot(u.position.x - lm.x, u.position.y - lm.y);
            if (d >= a.r || !isFoot(u) || !outdoors(u) || flies(u) || u.leap || u.byHand) continue;
            u.isInCover = false;
            // As far as the ground allows: nobody is thrown off the field or into the abyss
            for (const k of [1, 0.7, 0.4]) {
              const l = hurled(u.position.x, u.position.y, lm.x, lm.y, (12 + (a.r - d) * (airless(mapType) ? 0.95 : 0.45)) * k, tick);
              if (l.y1 < HORIZON_Y + 10 || l.y1 > CANVAS_HEIGHT - 10 || l.x1 < 30 || l.x1 > CANVAS_WIDTH - 30 || inGulf(l.x1, l.y1)) continue;
              u.leap = l; u.downUntil = simNow() + l.ticks * SIM_MS_PER_TICK + 700;
              break;
            }
          }
        } else if (a.act === 'scorch') {
          for (const u of unitsRef.current) if (Math.hypot(u.position.x - a.x, u.position.y - a.y) < a.r && outdoors(u) && !flies(u)) hurt(u, isFoot(u) ? 0.007 : 0.0028, a, false, stats);
        } else if (a.act === 'pall') {
          smokesRef.current.push({ id: simId(), team: Team.WEST, x: a.x, y: a.y, life: a.ticks, maxLife: a.ticks, radius: a.r, dark: true });
        } else if (a.act === 'rubble') {
          if (a.y > HORIZON_Y + 8 && a.y < CANVAS_HEIGHT - 8 && (!railRef.current || Math.abs(railX(railRef.current, a.y) - a.x) > a.size + 14)) terrainRef.current.push({ id: simId(), x: a.x, y: a.y, type: 'rock', size: a.size });
        } else {
          terrainRef.current = [...terrainRef.current, { id: simId(), x: lm.x, y: lm.y, type: 'bridge', size: 0, width: 86, height: 46, natural: true, breach: true, state: 'normal', health: BRIDGE_HP }];
        }
      }
    }
    // Ice that was broken closes again
    if (landmarksOnRef.current && mapType === MapType.WINTER && tickCountRef.current % 30 === 0) for (const t of terrainRef.current) {
      if (t.type !== 'river') continue;
      if (t.thaw && tickCountRef.current >= t.thaw) { t.thaw = undefined; t.frozen = true; t.health = 100; terrainRef.current = terrainRef.current.slice(); }
      else if (t.frozen && t.health !== undefined && t.health < 100) t.health++;
    }

    // Smoke screens: tick down and keep the cloud churning with fresh wisps
    for (let i = smokesRef.current.length - 1; i >= 0; i--) {
      const s = smokesRef.current[i];
      s.life--;
      if (s.life <= 0) { smokesRef.current.splice(i, 1); continue; }
      if (tickCountRef.current % 6 === 0) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * s.radius * 0.8;
        particlesRef.current.push({
          id: generateId(),
          position: { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d },
          velocity: { x: (Math.random() - 0.5) * 0.4, y: (Math.random() - 0.5) * 0.4 },
          drag: 0.97, life: 70 + Math.random() * 50,
          color: s.dark ? (Math.random() > 0.5 ? '#1c1917' : '#3b3430') : Math.random() > 0.5 ? '#d6d3d1' : '#a8a29e',
          size: (8 + Math.random() * 10) * (s.dark ? 1.5 : 1), alt: 2 + Math.random() * 10, altVel: s.dark ? 0.75 : 0.2,
        });
      }
    }

    // Satellite laser strikes: designator phase, then a sustained burn
    for (let i = lasersRef.current.length - 1; i >= 0; i--) {
      const L = lasersRef.current[i];
      L.life--;
      const active = L.maxLife - L.life > LASER_DESIGNATE;
      if (active) {
        const dmg = (UNIT_CONFIG[UnitType.SATELLITE] as any).damage * gainOf(L.team, UnitType.SATELLITE).damage;
        shakeRef.current = Math.max(shakeRef.current, 1.2);
        spatialHash.current.queryCallback(L.x, L.y, L.radius, u => {
          if (u.team === L.team) return;
          if (Math.sqrt((u.position.x - L.x) ** 2 + (u.position.y - L.y) ** 2) < L.radius) {
            u.health -= dmg;
            u.lastHitTime = simNow();
          }
        });
        // Embers boiling off the impact zone
        if (tickCountRef.current % 4 === 0) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.random() * L.radius * 0.8;
          particlesRef.current.push({
            id: generateId(),
            position: { x: L.x + Math.cos(a) * d, y: L.y + Math.sin(a) * d },
            velocity: { x: (Math.random() - 0.5) * 0.8, y: (Math.random() - 0.5) * 0.8 },
            drag: 0.94,
            life: 24 + Math.random() * 16,
            color: Math.random() > 0.4 ? '#e0f2fe' : '#7dd3fc',
            size: 3 + Math.random() * 4,
            alt: 2, altVel: 0.9 + Math.random() * 0.8
          });
        }
        // Ignite vegetation under the beam
        if (tickCountRef.current % 20 === 0) {
          terrainRef.current.forEach(t => {
            if (Math.sqrt((t.x - L.x) ** 2 + (t.y - L.y) ** 2) < L.radius) ignite(t);
          });
          soundService.playZapSound(L.x);
        }
      }
      if (L.life <= 0) {
        // Glassed scorch ring left behind
        particlesRef.current.push({
          id: generateId(),
          position: { x: L.x, y: L.y },
          life: 1200,
          color: '#0c0a09',
          size: L.radius * 1.15,
          isGroundDecal: true
        });
        lasersRef.current.splice(i, 1);
      }
    }

    // Flyover Update (Planes)
    // A strike whose bombs have been upgraded says so on every one of them
    const heavier = (fly: Flyover) => { const k = gainOf(fly.team, fly.type).damage; return k === 1 ? {} : { customDamage: (UNIT_CONFIG[UnitType.MISSILE_STRIKE] as any).damage * k }; };
    for (let i = flyoversRef.current.length - 1; i >= 0; i--) {
      // ... (Rest of flyover update check if needed, but we are inside update loop)
      const fly = flyoversRef.current[i];
      if (fly.health <= 0) {
        // Shot down. If the payload was still aboard, the strike dies with the
        // plane — that unfired ordnance is the whole reason AA screens matter.
        const payloadLost = !fly.dropped || (fly.missileCount || 0) > 0;
        if (fly.type === UnitType.NUKE && payloadLost) {
          fxStatsRef.current.planesDown++;
          pushEvent('kill', `☢ ${teamName(fly.team)} nuclear strike INTERCEPTED!`, fly.team);
        } else {
          fxStatsRef.current.planesDown++;
          pushEvent('kill', `${teamName(fly.team)} strike aircraft shot down${payloadLost ? ' — payload lost' : ''}`, fly.team);
        }
        soundService.playLargeExplosion(fly.currentX);
        const up = flyAltitude(fly.type); // where it is drawn: the blast used to go off half way down to the grass
        fireball(fly.currentX, fly.altitudeY, 26, up);
        // Fireball + burning debris raining from the flight line
        for (let p = 0; p < 10; p++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: fly.currentX + (Math.random() - 0.5) * 24, y: fly.altitudeY + (Math.random() - 0.5) * 10 },
            life: 22 + Math.random() * 14,
            color: p % 2 === 0 ? '#f97316' : '#fbbf24', size: 6 + Math.random() * 8,
            alt: up + Math.random() * 20, altVel: -(0.4 + Math.random() * 0.5),
          });
        }
        for (let p = 0; p < 12; p++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: fly.currentX + (Math.random() - 0.5) * 30, y: fly.altitudeY + (Math.random() - 0.5) * 12 },
            velocity: { x: (Math.random() - 0.5) * 1.4, y: (Math.random() - 0.5) * 0.6 },
            drag: 0.98, life: 50 + Math.random() * 50,
            color: p % 3 === 0 ? '#292524' : '#57534e', size: 4 + Math.random() * 5,
            alt: up - 5 + Math.random() * 20, altVel: -(1.4 + Math.random() * 1.1),
          });
        }
        flyoversRef.current.splice(i, 1); continue;
      }
      fly.currentX += fly.speed;

      // Gunship: hover over target and fire 8 shells before leaving
      if (fly.type === UnitType.GUNSHIP) {
        if (!fly.dropped && Math.abs(fly.currentX - fly.targetPos.x) < 80) {
          fly.dropped = true;
          fly.speed = 0;
          fly.shotTimer = 0;
        }
        if (fly.dropped && (fly.missileCount || 0) > 0) {
          fly.shotTimer = (fly.shotTimer || 0) + 1;
          if (fly.shotTimer >= 45) {
            fly.shotTimer = 0;
            const spreadX = (srand() - 0.5) * 160;
            const spreadY = (srand() - 0.5) * 110;
            const tgt = { x: fly.targetPos.x + spreadX, y: fly.targetPos.y + spreadY };
            missilesRef.current.push({
              id: simId(), team: fly.team,
              target: tgt, current: { x: fly.currentX, y: fly.altitudeY },
              velocity: { x: (tgt.x - fly.currentX) / 40, y: (tgt.y - fly.altitudeY) / 40 }, ...heavier(fly)
            } as any);
            fly.missileCount = (fly.missileCount || 0) - 1;
          }
        }
        if (fly.dropped && (fly.missileCount || 0) <= 0) {
          fly.speed = fly.team === Team.WEST ? 4.5 : -4.5;
        }
      } else if (!fly.dropped && Math.abs(fly.currentX - fly.targetPos.x) < 30) {
        if ((fly.type === UnitType.MISSILE_STRIKE || fly.type === UnitType.NUKE) && fly.missileCount && fly.missileCount > 0) {
          missilesRef.current.push({
            id: simId(), team: fly.team, target: { x: fly.targetPos.x + (fly.type === UnitType.NUKE ? 0 : (2 - fly.missileCount) * 30), y: fly.targetPos.y },
            current: { x: fly.currentX, y: fly.altitudeY },
            velocity: { x: (fly.targetPos.x - fly.currentX) / 40, y: (fly.targetPos.y - fly.altitudeY) / 40 },
            isNuke: fly.type === UnitType.NUKE, ...heavier(fly)
          } as any);
          fly.missileCount--; if (fly.missileCount === 0) fly.dropped = true;
        } else {
          fly.dropped = true;
          if (fly.type === UnitType.AIRSTRIKE) { fly.canisterY = fly.altitudeY; fly.canisterVelocityY = 2; }
          else if (fly.type === UnitType.AIRBORNE) {
            const config = UNIT_CONFIG[UnitType.AIRBORNE];
            // A stick of FOUR, landing as one squad. At three, each trooper cost
            // $23 against a rifleman's $8.30 for only 28 HP — the worst value in
            // the game (0.48 kill-value/$ where a rifleman does 1.46). They also
            // landed as loose individuals; a squadId means they select, and fight,
            // as the unit they are supposed to be.
            const stick = simId();
            for (let j = 0; j < AIRBORNE_STICK; j++) {
              unitsRef.current.push({
                id: simId(), team: fly.team, type: UnitType.AIRBORNE,
                position: { x: fly.targetPos.x + (j - (AIRBORNE_STICK - 1) / 2) * 25, y: fly.targetPos.y },
                state: UnitState.MOVING, health: config.health, maxHealth: config.health,
                attackCooldown: 0, targetId: null, width: config.width, height: config.height,
                spawnTime: simNow(), planeAltitudeAtDrop: fly.altitudeY, squadId: stick,
              });
              kitOut(unitsRef.current[unitsRef.current.length - 1]);
            }
            // Dropped troops bypass spawnUnit — keep built/spawned telemetry honest
            statsRef.current[fly.team].built += AIRBORNE_STICK;
            const ats = typeStatsRef.current[fly.team];
            ats.spawned[UnitType.AIRBORNE] = (ats.spawned[UnitType.AIRBORNE] || 0) + AIRBORNE_STICK;
          }
        }
      }
      if (fly.dropped && fly.canisterY !== undefined) {
        fly.canisterY += fly.canisterVelocityY!; fly.canisterVelocityY! += 0.2;
        if (fly.canisterY >= fly.targetPos.y) { spawnUnit(fly.team, UnitType.NAPALM, { absolutePos: fly.targetPos }); soundService.playHitSound(fly.targetPos.x); fly.canisterY = undefined; }
      }
      if (Math.abs(fly.currentX) > CANVAS_WIDTH + 300) flyoversRef.current.splice(i, 1);
    }

    // Weather Logic — the NEXT weather is pre-rolled so the HUD can forecast it
    if (simNow() > weatherTimerRef.current) {
      const incoming = nextWeatherRef.current;
      const wasClear = weatherRef.current === 'clear';
      weatherRef.current = incoming;
      windRef.current = rollWind(fireRngRef.current!); // it turns with the weather
      const holdMs =
        incoming === 'rain'  ? 15000 + srand() * 15000 :
        incoming === 'snow'  ? 18000 + srand() * 18000 :
        incoming === 'fog'   ? 12000 + srand() * 12000 :
        incoming === 'storm' ? 10000 + srand() * 10000 :
        wasClear ? 22000 + srand() * 20000 : 28000 + srand() * 28000;
      weatherTimerRef.current = simNow() + holdMs;
      if (incoming !== 'clear') nextWeatherRef.current = 'clear';
      else nextWeatherRef.current = rollNextWeather(mapType, srand());
    }

    // Snow particle generation (drifts down to ground level)
    if (weatherRef.current === 'snow' && Math.random() < 0.35) {
      particlesRef.current.push({
        id: generateId(),
        position: { x: Math.random() * CANVAS_WIDTH, y: HORIZON_Y },
        velocity: { x: (Math.random() - 0.5) * 0.4, y: 0.45 + Math.random() * 0.55 },
        drag: 0.995,
        life: 200 + Math.random() * 120,
        color: '#e2e8f0',
        size: 2 + Math.random() * 2,
        alt: 60 + Math.random() * 80,
        altVel: -(0.35 + Math.random() * 0.3),
      });
    }

    const stormers = [Team.WEST, Team.EAST].filter(t => cardModsRef.current[t].stormfront);
    // Where there is no air a storm is a shower of meteors. They are seen coming
    if (airless(mapType)) {
      const tick = tickCountRef.current;
      if (weatherRef.current === 'storm' && srand() < METEOR.chance) {
        const m = { x: 50 + srand() * (CANVAS_WIDTH - 100), y: HORIZON_Y + 20 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 40), at: tick + METEOR.flight };
        meteorsRef.current.push(m);
        particlesRef.current.push({ id: generateId(), position: { x: m.x, y: m.y }, life: METEOR.flight, color: '#ffd9a0', size: METEOR.r, isMeteor: true });
      }
      while (meteorsRef.current.length && meteorsRef.current[0].at <= tick) {
        const m = meteorsRef.current.shift()!;
        for (const u of unitsRef.current) {
          const d = Math.hypot(u.position.x - m.x, u.position.y - m.y);
          if (d > METEOR.r || u.boarded || (UNIT_CONFIG[u.type] as any).isFlying) continue;
          u.health -= u.maxHealth * (isBoss(u.type) ? 0.02 : getMoveClass(u.type) === 'foot' && !isMechanical(u.type) ? METEOR.foot : METEOR.hull) * (1 - 0.5 * d / METEOR.r);
          u.lastHitTime = simNow();
          u.blown = { x: m.x, y: m.y, at: simNow() };
        }
        damageBridges(m.x, m.y, METEOR.r * 0.6, 40, false, true);
        gougeCrater(m.x, m.y, METEOR.crater + srand() * 6);
        fireball(m.x, m.y, 9);
        soundService.playMineExplosion(m.x);
        shakeRef.current = Math.max(shakeRef.current, 2.5);
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * Math.PI * 2, v = 0.4 + Math.random() * 1.5;
          particlesRef.current.push({
            id: generateId(), position: { x: m.x, y: m.y }, velocity: { x: Math.cos(a) * v, y: Math.sin(a) * v * 0.7 }, drag: 0.985,
            life: 50 + Math.random() * 40, color: k % 2 ? '#a7a8ad' : '#77787d', size: 2.5 + Math.random() * 4, alt: 3, altVel: 0.5 + Math.random() * 0.7,
          });
        }
      }
    } else if (weatherRef.current === 'storm' && srand() < 0.0012 * (stormers.length ? STORM_FRONT.often : 1)) { // Lightning: random area damage + flash
      let lx = 80 + srand() * (CANVAS_WIDTH - 160);
      let ly = HORIZON_Y + 60 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 120);
      // A Storm Front's finds somebody, and does nothing to the side that called it
      const caller = stormers.length ? stormers[Math.floor(srand() * stormers.length)] : null;
      if (caller) {
        const foes = unitsRef.current.filter(u => u.team !== caller && u.health > 0 && !u.boarded && !buried(u) && u.type !== UnitType.NAPALM && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK);
        if (foes.length) { const at = foes[Math.floor(srand() * foes.length)].position; lx = at.x; ly = at.y; }
      }
      flashOpacity.current = Math.max(flashOpacity.current, 0.35);
      shakeRef.current = Math.max(shakeRef.current, 3);
      // In a river it runs through the water, and finds everybody who stands in it
      const inWater = !!wetAt(lx, ly);
      unitsRef.current.forEach(u => {
        if (u.team === caller) return;
        const d = Math.sqrt((u.position.x - lx) ** 2 + (u.position.y - ly) ** 2);
        if (d < LIGHTNING.dry || (inWater && d < LIGHTNING.river && isSuppressible(u.type) && wetAt(u.position.x, u.position.y))) {
          u.health -= 25;
          u.lastHitTime = simNow();
        }
      });
      for (const t of terrainRef.current) if (Math.hypot(t.x - lx, t.y - ly) < LIGHTNING.sparks) { if (t.type === 'barrel') breakProp(t); else ignite(t); }
      for (let k = 0; k < 10; k++) {
        particlesRef.current.push({ id: generateId(), position: { x: lx + (Math.random() - 0.5) * 30, y: ly + (Math.random() - 0.5) * 20 }, life: 10, color: '#fde68a', size: 5 + Math.random() * 4 });
      }
      soundService.playThunder(lx);
      // Visible sky-to-ground bolt
      particlesRef.current.push({ id: generateId(), position: { x: lx, y: ly }, life: 12, color: '#e0f2fe', size: 3, isBolt: true });
    }

    // Bridges self-repair very slowly (~1 min to reopen) so a bridge-less
    // stalemate can never lock the game; engineers do the same job in seconds.
    if (tickCountRef.current % 10 === 0) {
      for (const team of [Team.WEST, Team.EAST]) {
        const stage = hqRef.current[team];
        if (!stage || Math.random() > 0.3 + stage * 0.2) continue;
        particlesRef.current.push({
          id: generateId(), position: { x: (team === Team.WEST ? -HQ_OUT : CANVAS_WIDTH + HQ_OUT) + (Math.random() - 0.5) * 30, y: HQ_Y - (team === Team.WEST ? 36 : -36) + (Math.random() - 0.5) * 20 * stage },
          velocity: { x: 0.1 + Math.random() * 0.2, y: (Math.random() - 0.5) * 0.15 }, drag: 0.995,
          life: 130 + Math.random() * 110, color: Math.random() < 0.6 ? '#292524' : '#57534e', size: 8 + Math.random() * 6 + stage * 2,
          alt: 16, altVel: 0.45 + Math.random() * 0.3,
        });
      }
      terrainRef.current.forEach(b => {
        if (b.type !== 'bridge' || (b.health ?? BRIDGE_HP) >= BRIDGE_HP) return;
        b.health = Math.min(BRIDGE_HP, (b.health ?? 0) + 0.5);
        if (b.state === 'broken' && b.health >= BRIDGE_HP * 0.5) {
          b.state = 'normal';
          pushEvent('bridge', 'Bridge reopened');
        }
      });
      // Broken prop debris fades from the field after ~12s (health is the timer);
      // flattened vegetation is swept the same way — cover loss is permanent
      for (let i = terrainRef.current.length - 1; i >= 0; i--) {
        const p = terrainRef.current[i];
        if ((p.type === 'crate' || p.type === 'barrel' || p.type === 'tree' || p.type === 'bush' || p.type === 'obstacle') && p.state === 'broken') {
          p.health = (p.health ?? 0) - 10;
          if (p.health <= 0) terrainRef.current.splice(i, 1);
        }
        // Wrecks burn hard, die down to a smolder, then sink off the field
        // (health doubles as the timer, like prop debris)
        if (p.type === 'wreck') {
          p.health = (p.health ?? 0) - 10;
          if (p.health <= 0) { terrainRef.current.splice(i, 1); continue; }
          const burning = p.health > WRECK_SMOLDER_TICKS;
          p.state = burning ? 'burning' : 'burnt';
          if (burning && Math.random() < 0.8) {
            // Flame lick + oily smoke off the burning hulk
            particlesRef.current.push({
              id: generateId(),
              position: { x: p.x + (Math.random() - 0.5) * 14, y: p.y + (Math.random() - 0.5) * 10 },
              velocity: { x: (Math.random() - 0.5) * 0.2, y: (Math.random() - 0.5) * 0.2 },
              life: 18 + Math.random() * 16,
              color: Math.random() < 0.5 ? '#f97316' : '#fbbf24',
              size: 6 + Math.random() * 8,
              alt: 8 + Math.random() * 10, altVel: 0.35 + Math.random() * 0.35,
            });
            particlesRef.current.push({
              id: generateId(),
              position: { x: p.x + (Math.random() - 0.5) * 12, y: p.y + (Math.random() - 0.5) * 10 },
              velocity: { x: (Math.random() - 0.5) * 0.25, y: (Math.random() - 0.5) * 0.25 },
              drag: 0.99,
              life: 80 + Math.random() * 90,
              color: Math.random() < 0.5 ? '#292524' : '#44403c',
              size: 6 + Math.random() * 8,
              alt: 12 + Math.random() * 10, altVel: 0.4 + Math.random() * 0.4,
            });
          } else if (!burning && Math.random() < 0.22) {
            // The occasional thin wisp off a cold hulk
            particlesRef.current.push({
              id: generateId(),
              position: { x: p.x + (Math.random() - 0.5) * 10, y: p.y },
              velocity: { x: (Math.random() - 0.5) * 0.15, y: 0 },
              drag: 0.995,
              life: 70 + Math.random() * 60,
              color: '#57534e',
              size: 4 + Math.random() * 5,
              alt: 10 + Math.random() * 8, altVel: 0.3 + Math.random() * 0.25,
            });
          }
        }
      }
    }

    // Chain reactions (wildfire.ts): what burns lights its neighbours, downwind first
    firesRef.current = flammable ? terrainRef.current.filter(t => t.state === 'burning' && (t.type === 'tree' || t.type === 'bush')) : [];
    const frand = fireRngRef.current!;
    if (tickCountRef.current % FIRE_EVERY === 0) {
      const wind = windRef.current, damp = dampness(weatherRef.current, mapType), fires = firesRef.current;
      for (const f of fires) {
        if (damp >= 1 && frand() < DOUSE) { f.state = 'normal'; f.health = undefined; continue; } // the rain got there first
        for (const d of depotsRef.current) if (Math.hypot(d.gx - f.x, d.gy - f.y) < HEAT + 12) hitDepot(d, 12);
        for (const o of terrainRef.current) {
          const dx = o.x - f.x, dy = o.y - f.y;
          if (o === f || Math.abs(dx) > LEAP || Math.abs(dy) > LEAP) continue;
          if (o.type === 'tree' || o.type === 'bush') { if (o.state !== 'burning' && o.state !== 'burnt' && o.state !== 'broken' && frand() < catches(dx, dy, wind, damp)) ignite(o); }
          else if (o.type === 'barrel' && o.state !== 'broken' && !o.fuse && Math.hypot(dx, dy) < FUEL.trees && frand() < 0.2) o.fuse = tickCountRef.current + FUEL.fuse;
        }
        if (fires.length < 24) for (let k = 0; k < 2; k++) { // smoke and sparks, which show where the wind goes
          const v = 0.35 + wind.force * 1.1, spark = k === 1;
          particlesRef.current.push({
            id: generateId(), position: { x: f.x + (Math.random() - 0.5) * 12, y: f.y + (Math.random() - 0.5) * 8 },
            velocity: { x: Math.cos(wind.dir) * v * (spark ? 1.5 : 1) + (Math.random() - 0.5) * 0.2, y: Math.sin(wind.dir) * v * (spark ? 1.5 : 1) + (Math.random() - 0.5) * 0.2 }, drag: 0.995,
            life: spark ? 26 + Math.random() * 24 : 70 + Math.random() * 50, color: spark ? '#fdba74' : Math.random() < 0.5 ? '#292524' : '#57534e',
            size: spark ? 1.8 : 7 + Math.random() * 7, alt: spark ? 26 : 34, altVel: spark ? 0.1 : 0.4 + Math.random() * 0.3,
          });
        }
      }
      // A hulk that still burns, against a tree
      if (flammable && damp < 1) for (const w of terrainRef.current) if (w.type === 'wreck' && w.state === 'burning') {
        for (const o of terrainRef.current) if ((o.type === 'tree' || o.type === 'bush') && Math.abs(o.x - w.x) < 28 && Math.abs(o.y - w.y) < 28 && frand() < 0.03) ignite(o);
      }
      if (fires.length >= 5 && tickCountRef.current - fireSaidRef.current > 3000) {
        fireSaidRef.current = tickCountRef.current;
        pushEvent('force', `The woods are on fire, and the wind blows ${windTo(wind)}`);
      }
    }
    if (firesRef.current.length) for (const u of unitsRef.current) {
      if (u.boarded || u.leap || u.health <= 0 || (UNIT_CONFIG[u.type] as any).isFlying || (u.type === UnitType.AIRBORNE && simNow() - (u.spawnTime ?? 0) < 3000)) continue;
      const share = isSuppressible(u.type) ? 1 : getMoveClass(u.type) === 'wheeled' ? 0.33 : 0;
      if (share && firesRef.current.some(f => Math.hypot(f.x - u.position.x, f.y - u.position.y) < HEAT)) {
        u.health -= SCORCH * share * (cardModsRef.current[u.team].incendiary ? INCENDIARY.own : 1);
      }
    }

    // Terrain Logic (Burning & Destruction)
    terrainRef.current.forEach(t => {
      if (t.fuse && t.state !== 'broken' && tickCountRef.current >= t.fuse) { breakProp(t); return; }
      if (t.type === 'tree' || t.type === 'bush') {
        // Burning Logic (strikes set bushes burning too — they burn down the same)
        if (t.state === 'burning') {
          t.health = (t.health || 0) * 0.99 - 0.1; // Burn down
          if ((t.health || 0) <= 0) {
            t.state = 'burnt';
          }
        }

        // Knockdown: any tracked hull flattens vegetation it drives through.
        // The fallen trunk is debris, not terrain — it stops being cover and
        // a steering solid immediately, and the sweep below despawns it.
        if (t.state !== 'broken' && t.state !== 'burnt') {
          const crusher = unitsRef.current.find(u =>
            getMoveClass(u.type) === 'tracked' && u.health > 0 && !u.boarded &&
            Math.abs(u.position.x - t.x) < 20 && Math.abs(u.position.y - t.y) < 20
          );
          if (crusher) {
            fellTree(t, facingOf(crusher));
          }
        }
      }
    });

    // Over the far edge: points, half its price back, and off the field
    const breakThrough = (unit: Unit) => {
      if ((unit.team === Team.WEST && unit.position.x > CANVAS_WIDTH) || (unit.team === Team.EAST && unit.position.x < 0)) {
        // Men still riding along were paid for: each scores his own point
        const breakthroughValue = ((isBoss(unit.type) ? BOSSES[unit.type].points : unit.colossus ? COLOSSUS.points : POINTS[unit.type] ?? 1) + (unit.passengers?.length ?? 0)) *
          (counterRulesRef.current ? escalationAt(simNow()) : 1);
        const big = unit.colossus || isBoss(unit.type) || !!POINTS[unit.type];
        // 50% of cost comes back; full refunds let the winning side snowball. A squad and
        // a stick are one purchase, so each man brings back his share of it and no more
        const share = unit.type === UnitType.SOLDIER ? 3 : unit.type === UnitType.AIRBORNE ? AIRBORNE_STICK : 1;
        // On the march he has gone ahead: there again in the next battle, so not paid for
        const ahead = !!opRef.current?.op.march && unit.team === Team.WEST;
        if (ahead) aheadRef.current.push(...[unit, ...(unit.passengers ?? [])].map(u => ({ type: u.type, kills: u.kills ?? 0 })));
        const refund = ahead ? 0 : Math.floor(UNIT_CONFIG[unit.type].cost / share * 0.5 * cardModsRef.current[unit.team].refund);
        const spared = !!opRef.current && unit.team === Team.WEST; // nothing over there to damage
        if (gameModeRef.current === 'basehp') {
          const defender = unit.team === Team.WEST ? Team.EAST : Team.WEST;
          // On the march a column falls back before its headquarters is gone (`lost` in operations.ts)
          const least = defender === Team.WEST ? opRef.current?.op.lineMin ?? 0 : 0;
          if (!spared) baseHPRef.current[defender] = Math.max(least, baseHPRef.current[defender] - breakthroughValue);
          if (baseHPRef.current[defender] <= 0 && !gameOverRef.current) setGameOver(unit.team);
        } else if (gameModeRef.current !== 'ctf') { // there only a flag counts
          scoreRef.current[unit.team] += breakthroughValue;
        }

        // Militia: the side that let it through calls out a squad of its own
        const home = unit.team === Team.WEST ? Team.EAST : Team.WEST, bell = cardClockRef.current[home];
        if (cardModsRef.current[home].militia && tickCountRef.current >= bell.militia) {
          bell.militia = tickCountRef.current + MILITIA_TICKS;
          const squadId = simId();
          for (let i = 0; i < 3; i++) spawnUnit(home, UnitType.SOLDIER, { squadId, free: true, absolutePos: { x: home === Team.WEST ? 30 : CANVAS_WIDTH - 30, y: Math.max(HORIZON_Y + 20, Math.min(CANVAS_HEIGHT - 20, unit.position.y + (i - 1) * 16)) } });
          soundService.playRallySound();
        }

        // Breakthrough burst: a team-colored ring on the line, sparks sprayed
        // on through it and signal flares climbing off it, so a score lands
        // as an event instead of a unit quietly vanishing off the edge. A
        // tank's 3-point run gets the bigger version. Cosmetic only, hence
        // Math.random like the rest of the FX (particles are not sim state).
        if (gameModeRef.current !== 'ctf') {
          const teamHex = unit.team === Team.WEST ? '#60a5fa' : cbRef.current ? '#fbbf24' : '#f87171';
          const lineX = unit.team === Team.WEST ? CANVAS_WIDTH - 2 : 2;
          const dir = unit.team === Team.WEST ? 1 : -1;
          const at = { x: lineX, y: unit.position.y };
          const fxBefore = particlesRef.current.length;
          particlesRef.current.push({ id: generateId(), position: { ...at }, life: 18, color: teamHex, size: big ? 70 : 42, isShockwave: true });
          for (let k = 0; k < (big ? 18 : 10); k++) {
            const a = (Math.random() - 0.5) * 1.6;
            const s = 1.2 + Math.random() * 1.8;
            particlesRef.current.push({
              id: generateId(), position: { ...at },
              velocity: { x: Math.cos(a) * s * dir, y: Math.sin(a) * s },
              drag: 0.9, life: 22 + Math.random() * 18,
              color: k % 3 === 0 ? '#fef3c7' : teamHex, size: 3 + Math.random() * 3,
            });
          }
          for (let k = 0; k < (big ? 5 : 3); k++) {
            particlesRef.current.push({
              id: generateId(), position: { x: at.x - dir * Math.random() * 10, y: at.y + (Math.random() - 0.5) * 24 },
              velocity: { x: 0, y: 0 }, life: 50 + Math.random() * 30,
              color: k === 0 ? '#fef3c7' : teamHex, size: 5 + Math.random() * 3,
              alt: 6, altVel: 1.1 + Math.random() * 0.9,
            });
          }
          fxStatsRef.current.breakthroughs++;
          fxStatsRef.current.breakthroughParticles += particlesRef.current.length - fxBefore;
          if (big) shakeRef.current = Math.max(shakeRef.current, 1.5);
          soundService.playBreakthroughSound(big, at.x);
        }

        // Breakthrough feedback: the points it scored + the 50% refund
        if (!spared && gameModeRef.current !== 'ctf') particlesRef.current.push({
          id: generateId(),
          position: { x: unit.position.x, y: unit.position.y },
          velocity: { x: 0, y: 0.55 },
          life: 100,
          color: '#fbbf24',
          size: 9,
          text: gameModeRef.current === 'basehp' ? `-${breakthroughValue} HP` : `+${breakthroughValue}${breakthroughValue > 1 ? ' ★' : ''}`,
        });
        particlesRef.current.push({
          id: generateId(),
          position: { x: unit.position.x, y: unit.position.y + 14 },
          velocity: { x: 0, y: 0.45 },
          life: 80,
          color: '#22c55e',
          size: 6,
          text: ahead ? 'ahead' : `+$${refund}`,
        });

        // Win Condition Check (points mode)
        if (gameModeRef.current === 'points' && scoreRef.current[unit.team] >= WIN_SCORE) {
          setGameOver(unit.team);
        }

        moneyRef.current[unit.team] += refund;
        if (unit.byHand) callout(2, 'Driven home', `${teamName(unit.team)}: ${unit.type.replace(/_/g, ' ').toLowerCase()} through by hand`, unit.team);
        // Off the field, but not dead: the death pass must not bury it
        if (unit.tag) opRef.current?.gone.push({ tag: unit.tag, type: unit.type, through: true, x: unit.position.x, sec: simNow() / 1000 });
        unit.scored = true;
        unit.health = 0;
      }
    };

    // @lat: [[lat.md/battle-systems#Battle systems#The bosses]]
    // ── The bosses (bosses.ts) ──────────────────────────────────────────────
    const isMark = (u: Unit) => u.health > 0 && !u.boarded && !buried(u) && u.type !== UnitType.NAPALM && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK;
    // The small guns look for work of their own
    const smallGuns = (unit: Unit, foes: Unit[], stage: 0 | 1 | 2, might: number, seen: number) => {
      const tick = tickCountRef.current;
      gunsOf(unit.type as BossType, stage).forEach((gun: Gun, k) => {
        if ((tick + k * 5) % gun.every) return;
        let mark: Unit | null = null, best = gun.range * seen;
        for (const u of foes) {
          const up = flies(u);
          if (gun.at === 'air' ? !up : gun.at === 'ground' ? up : false) continue;
          const d = Math.hypot(u.position.x - unit.position.x, u.position.y - unit.position.y);
          // Two machine guns, one to a side
          if (d < best && !smokeBlocked(unit, u) && (k > 1 || !foes[1] || (u.position.y > unit.position.y) === (k === 1) || d < 70)) { best = d; mark = u; }
        }
        if (!mark) return;
        const a = Math.atan2(mark.position.y - unit.position.y, mark.position.x - unit.position.x) + (srand() - 0.5) * 2 * gun.spread;
        const speed = roundSpeed(gun.as), up = flies(mark);
        projectilesRef.current.push({
          id: simId(), team: unit.team, position: { ...unit.position }, velocity: { x: Math.cos(a) * speed, y: Math.sin(a) * speed },
          damage: gun.damage * might, maxRange: gun.range * 1.1, distanceTraveled: 0, targetType: up ? 'air' : 'ground', sourceType: gun.as, sourceUnitId: unit.id,
          flightDist: best, altFrom: gun.from, altTo: mark.type === UnitType.ZEPPELIN ? ZEPPELIN_ALT : up ? 40 : 10,
        });
        if (gun.at === 'air') soundService.playHeavyShot(unit.position.x); else soundService.playRifleShot(unit.position.x);
      });
    };
    // What a heavy one meets, it drives over. `half`: how far that reaches from its middle
    // What a house stirs up when it comes down
    const rubbleDust = (b: TerrainObject, n: number) => {
      for (let k = 0; k < n; k++) particlesRef.current.push({
        id: generateId(), position: { x: b.x + (Math.random() - 0.5) * (b.width || 40), y: b.y + (Math.random() - 0.5) * (b.height || 30) },
        velocity: { x: (Math.random() - 0.5) * 2.2, y: (Math.random() - 0.5) * 2.2 }, drag: 0.9, life: 40 + Math.random() * 50,
        color: ['#a8a29a', '#8b857c', '#6f6a63', '#57534e'][k % 4], size: 7 + Math.random() * 11, alt: 2 + Math.random() * 18, altVel: 0.4 + Math.random() * 0.8,
      });
    };
    const rollOver = (unit: Unit, foes: Unit[], half: number) => {
      const { x, y } = unit.position, tick = tickCountRef.current;
      for (const u of foes) {
        if (flies(u) || Math.abs(u.position.x - x) > half + 8 || Math.abs(u.position.y - y) > half - 6) continue;
        u.health -= getMoveClass(u.type) === 'foot' && !isMechanical(u.type) ? CRUSH_FOOT : CRUSH_MACHINE;
        u.lastHitTime = simNow(); u.lastAttackerId = unit.id;
        u.blown = { x, y, at: simNow() };
      }
      if (tick % 5 === 0) for (let i = terrainRef.current.length - 1; i >= 0; i--) {
        const o = terrainRef.current[i];
        const hw = o.type === 'building' ? (o.width ?? o.size * 2.6) / 2 : 6, hh = o.type === 'building' ? (o.height ?? o.size * 2) / 2 : 6;
        if (Math.abs(o.x - x) > half + 10 + hw || Math.abs(o.y - y) > half - 8 + hh) continue;
        if ((o.type === 'tree' || o.type === 'bush') && o.state !== 'broken' && o.state !== 'burnt') fellTree(o, Math.atan2(o.y - y, o.x - x));
        else if (o.type === 'crate' || o.type === 'barrel' || o.type === 'obstacle') breakProp(o);
        else if (o.type === 'rock' || o.type === 'wreck') {
          terrainRef.current.splice(i, 1);
          soundService.playHitSound(o.x);
          for (let k = 0; k < 8; k++) particlesRef.current.push({
            id: generateId(), position: { x: o.x, y: o.y }, velocity: { x: (Math.random() - 0.5) * 2.4, y: (Math.random() - 0.5) * 2 }, drag: 0.92,
            life: 26 + Math.random() * 20, color: k % 2 ? '#78716c' : '#57534e', size: 3 + Math.random() * 4, alt: 5, altVel: 0.8 + Math.random() * 0.6,
          });
        } else if (o.type === 'building' && o.state !== 'burnt') {
          if (o.occupiable) damageBuilding(o, 45, o.x, o.y);
          else { o.state = 'burnt'; fireball(o.x, o.y, 24); rubbleDust(o, 40); soundService.playLargeExplosion(o.x); }
        }
      }
    };
    const earth = (x: number, y: number, n: number, up: number, wide = 20) => {
      for (let k = 0; k < n; k++) particlesRef.current.push({
        id: generateId(), position: { x: x + (Math.random() - 0.5) * wide, y: y + (Math.random() - 0.5) * wide * 0.7 }, velocity: { x: (Math.random() - 0.5) * up, y: (Math.random() - 0.5) * up * 0.7 }, drag: 0.95,
        life: 26 + Math.random() * 30, color: ['#6b5138', '#8a6c4a', '#4a3826'][k % 3], size: 3 + Math.random() * 5, alt: 2, altVel: up * (0.4 + Math.random() * 0.7),
      });
    };

    // The Iron Mole: up for a while, down where nothing reaches it, a ring, and up again
    const driveMole = (unit: Unit, stage: 0 | 1 | 2, foes: Unit[], stance: Stance, stuck: boolean) => {
      const dig = unit.dig!, tick = tickCountRef.current, dir = unit.team === Team.WEST ? 1 : -1, speed = (UNIT_CONFIG[UnitType.MOLE] as any).speed * (unit.speedMult ?? 1);
      const { x, y } = unit.position, vel = unit.vel ?? (unit.vel = { x: 0, y: 0 });
      const shore = (dir > 0 ? CANVAS_WIDTH - x : x) < MOLE.shore, water = terrainRef.current.some(t => t.type === 'river' && Math.abs(t.y - y) < 14 && Math.abs(t.x - x) < t.width! / 2 + 16);
      if (buried(unit)) unit.health = dig.hp;
      if (dig.phase === 'up') {
        const way = stuck || stance === 'hold' ? 0 : stance === 'retreat' ? -dir : dir;
        vel.x += (way * speed - vel.x) * 0.05; vel.y += -vel.y * 0.05;
        rollOver(unit, foes, MOLE.half);
        if (way && tick % 4 === 0) earth(x - dir * 24, y, 1, 0.6);
        if (tick >= dig.until && stage < 2 && !shore && !water && !stuck && stance === 'advance') { dig.phase = 'dive'; dig.until = tick + MOLE.dive; soundService.playHeavyShot(x); }
      } else if (dig.phase === 'dive') {
        vel.x += (dir * speed * 0.5 - vel.x) * 0.1; vel.y += -vel.y * 0.1;
        if (tick % 2 === 0) earth(x + dir * 16, y, 2, 1.3, 26);
        if (tick >= dig.until) {
          const at = moleMark(x, y, dir, foes.filter(u => !flies(u)).map(u => u.position));
          Object.assign(dig, { phase: 'under', until: tick + MOLE.most, x: at.x, y: Math.max(HORIZON_Y + 24, Math.min(CANVAS_HEIGHT - 24, at.y)), hp: unit.health });
        }
      } else if (dig.phase === 'under') {
        const dx = dig.x - x, dy = dig.y - y, d = Math.hypot(dx, dy), step = speed * MOLE.dash;
        vel.x = d > step ? dx / d * step : 0; vel.y = d > step ? dy / d * step : 0;
        if (tick % 5 === 0) earth(x, y, 2, 0.7, 14);
        if (d <= step || tick >= dig.until || shore) {
          if (water && !shore) { dig.x = x + dir * 40; dig.y = y; vel.x = dir * step; } // not into the river: on, to the other bank
          else { Object.assign(dig, { phase: 'warn', until: tick + MOLE.warn, x, y }); vel.x = vel.y = 0; soundService.playHeavyShot(x); }
        }
      } else {
        vel.x = vel.y = 0;
        if (tick % 3 === 0) earth(x, y, 2, 1, MOLE.ring);
        shakeRef.current = Math.max(shakeRef.current, 1.5);
        if (tick >= dig.until) {
          dig.phase = 'up'; dig.until = tick + MOLE.up;
          for (const u of foes) {
            const d = Math.hypot(u.position.x - x, u.position.y - y);
            if (flies(u) || d > MOLE.ring) continue;
            u.health -= (getMoveClass(u.type) === 'foot' && !isMechanical(u.type) ? MOLE.foot : MOLE.hull) * (1 - 0.4 * d / MOLE.ring);
            u.lastHitTime = simNow(); u.lastAttackerId = unit.id; u.blown = { x, y, at: simNow() };
          }
          damageBridges(x, y, MOLE.ring, MOLE.house, true, false, unit.team);
          gougeCrater(x, y, 26);
          earth(x, y, 30, 3.4, 40);
          particlesRef.current.push({ id: generateId(), position: { x, y }, life: 16, color: '#d6b98c', size: MOLE.ring * 1.6, isShockwave: true });
          soundService.playLargeExplosion(x); shakeRef.current = Math.max(shakeRef.current, 9); shockCam(x, 0.5);
          if (stage === 0) {
            const squadId = simId();
            for (let i = 0; i < MOLE.crew; i++) spawnUnit(unit.team, UnitType.SOLDIER, { squadId, free: true, absolutePos: { x: x - dir * 30, y: y + (i - 1) * 16 } });
          }
        }
      }
      unit.position.x += vel.x; unit.position.y += vel.y;
      keepOnField(unit);
    };

    // The Storm Walker: charge, hold, strike, and stand there with a dark coil
    const driveWalker = (unit: Unit, stage: 0 | 1 | 2, foes: Unit[], stance: Stance, stuck: boolean) => {
      const coil = unit.coil!, tick = tickCountRef.current, dir = unit.team === Team.WEST ? 1 : -1, cards = cardModsRef.current[unit.team];
      const vel = unit.vel ?? (unit.vel = { x: 0, y: 0 }), pace = (UNIT_CONFIG[UnitType.WALKER] as any).speed * BOSSES[UnitType.WALKER].pace[stage] * (unit.speedMult ?? 1);
      const way = stuck || coil.phase === 'dark' || stance === 'hold' ? 0 : stance === 'retreat' ? -dir : dir;
      vel.x += (way * pace - vel.x) * 0.05; vel.y = 0;
      unit.position.x += vel.x;
      keepOnField(unit);
      const { x, y } = unit.position, might = cards.machineDamage;
      const strike = (u: Unit, damage: number) => { u.health -= damage * (isMechanical(u.type) ? WALKER.hull : 1); u.lastHitTime = simNow(); };
      // Three feet at a time
      if (way && tick % WALKER.step === 0) {
        const side = (tick / WALKER.step) % 2 ? 1 : -1;
        for (let k = -1; k <= 1; k++) {
          const fx = x + k * 26, fy = y + side * (k ? -24 : 24);
          for (const u of foes) if (!flies(u) && Math.hypot(u.position.x - fx, u.position.y - fy) < WALKER.stamp) { strike(u, WALKER.weight); u.lastAttackerId = unit.id; }
          earth(fx, fy, 2, 0.7, 8);
        }
        soundService.playHitSound(x);
      }
      if (stage === 2 && tick % WALKER.leak.every === 0) {
        for (const u of unitsRef.current) {
          if (u === unit || !isMark(u) || flies(u) || Math.hypot(u.position.x - x, u.position.y - y) > WALKER.leak.r) continue;
          strike(u, WALKER.leak.damage);
          particlesRef.current.push({ id: generateId(), position: { x, y: y - 12 }, velocity: { x: 0, y: 0 }, life: 5, color: '#a5f3fc', size: 1.6, targetPos: { ...u.position } });
        }
        particlesRef.current.push({ id: generateId(), position: { x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 40 }, life: 10, color: '#a5f3fc', size: 8 });
      }
      if (coil.phase !== 'full' && tick >= coil.until) {
        if (coil.phase === 'dark') Object.assign(coil, { phase: 'charge', until: tick + WALKER.charge * (stage ? WALKER.tired : 1) });
        else { coil.phase = 'full'; soundService.playZapSound(x); }
      }
      if (coil.phase !== 'full' || stuck) return;
      const reach = WALKER.reach * (sky === 'fog' ? 0.55 : sky === 'storm' ? 0.75 : 1), rain = weatherRef.current === 'rain' || (weatherRef.current === 'storm' && flammable);
      let link: Unit | null = null, near = reach;
      for (const u of foes) { const d = Math.hypot(u.position.x - x, u.position.y - y); if (d < near && !smokeBlocked(unit, u)) { near = d; link = u; } }
      const house = link ? undefined : terrainRef.current.find(b => b.type === 'building' && b.occupiable && b.state !== 'burnt' && b.occupant && b.occupant !== unit.team && Math.hypot(b.x - x, b.y - y) < reach);
      if (!link && !house) return;
      const bolt = (from: Vector2D, to: Vector2D, first: boolean) => {
        particlesRef.current.push({ id: generateId(), position: { ...from }, velocity: { x: 0, y: 0 }, life: 9, color: '#a5f3fc', size: first ? 4 : 2.6, targetPos: { ...to } });
        particlesRef.current.push({ id: generateId(), position: { ...to }, life: 12, color: '#e0f7ff', size: 11 });
      };
      let from: Vector2D = { x, y: y - 14 }, damage = WALKER.damage * might;
      if (house) { bolt(from, house, true); damageBuilding(house, WALKER.house, house.x, house.y); }
      const hit = new Set<string>();
      for (let hop = 0; link && hop < WALKER.hops; hop++) {
        const at: Vector2D = { ...link.position }, wet = !flies(link) && !!wetAt(at.x, at.y);
        strike(link, damage * (wet ? WET_BOLT.harder : 1)); link.lastAttackerId = unit.id; hit.add(link.id);
        bolt(from, at, hop === 0);
        for (const t of terrainRef.current) if ((t.type === 'tree' || t.type === 'bush') && Math.hypot(t.x - at.x, t.y - at.y) < 26 && fireRngRef.current!() < WALKER.kindle) ignite(t);
        from = at; link = null; damage *= WALKER.fade;
        let best = WALKER.jump * (wet ? WET_BOLT.wading : rain ? WET_BOLT.rain : 1);
        for (const u of foes) { const d = Math.hypot(u.position.x - at.x, u.position.y - at.y); if (d < best && u.health > 0 && !hit.has(u.id)) { best = d; link = u; } }
      }
      Object.assign(coil, { phase: 'dark', until: tick + WALKER.dark });
      soundService.playZapSound(x); soundService.playLargeExplosion(x);
      shakeRef.current = Math.max(shakeRef.current, 5); shockCam(x, 0.3);
    };

    const driveBoss = (unit: Unit) => {
      if (!isBoss(unit.type)) return;
      const type = unit.type, boss = BOSSES[type], config = UNIT_CONFIG[type] as any, tick = tickCountRef.current;
      const dir = unit.team === Team.WEST ? 1 : -1, FOE = unit.team === Team.WEST ? Team.EAST : Team.WEST;
      const air = type === UnitType.ZEPPELIN, { x, y } = unit.position;
      const stage = bossStage(unit.health, unit.maxHealth);
      if (stage > (unit.bossStage ?? 0)) {
        unit.bossStage = stage;
        callout(2, `${boss.name} ${stage === 1 ? 'hit hard' : 'burning'}`, boss.stages[stage - 1], FOE);
        pushEvent('boss', `${teamName(unit.team)} ${boss.name}: ${boss.stages[stage - 1]}`, FOE);
        for (let k = 0; k < 3; k++) fireball(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 24, 20 + Math.random() * 12, air ? ZEPPELIN_ALT : 20);
        soundService.playLargeExplosion(x);
        shakeRef.current = Math.max(shakeRef.current, 7);
      }
      if (air && stage === 2) unit.health -= ZEPPELIN_BURN;

      // Under way. The computer's never stops; a player's obeys
      const stance = cpuRef.current.teams.includes(unit.team) ? 'advance' : unit.orders ?? stancesRef.current[unit.team];
      const foes = unitsRef.current.filter(u => u.team === FOE && isMark(u));
      const stuck = !!unit.downUntil && simNow() < unit.downUntil;
      unit.isInCover = false; unit.isOnHill = false;
      if (type === UnitType.WALKER) { driveWalker(unit, stage, foes, stance, stuck); return; }
      if (type === UnitType.MOLE) {
        driveMole(unit, stage, foes, stance, stuck);
        if (!stuck && unit.dig!.phase === 'up') smallGuns(unit, foes, stage, 1 * cardModsRef.current[unit.team].machineDamage, sky === 'fog' ? 0.55 : sky === 'storm' ? 0.75 : 1);
        return;
      }
      const way = stuck || stance === 'hold' ? 0 : stance === 'retreat' ? -dir : dir;
      const over = air && foes.some(u => !flies(u) && Math.hypot(u.position.x - x, u.position.y - y) < BOMB.reach + 12);
      const pace = config.speed * boss.pace[stage] * (unit.speedMult ?? 1) * (over ? ZEPPELIN_LINGER : 1);
      const vel = unit.vel ?? (unit.vel = { x: 0, y: 0 });
      vel.x += (way * pace - vel.x) * 0.03;
      vel.y += ((air && way ? zeppelinDrift(x, y, dir, foes.filter(u => !flies(u)).map(u => u.position), config.speed * 0.8) : 0) - vel.y) * 0.03;
      unit.position.x += vel.x; unit.position.y += vel.y;
      keepOnField(unit);

      // What the battleship meets, it drives over
      if (!air) {
        rollOver(unit, foes, LEVIATHAN_CRUSH);
        // Black smoke out of the funnels, dust off the tracks
        if (tick % 5 === 0) particlesRef.current.push({
          id: generateId(), position: { x: x - dir * (20 + Math.random() * 6), y: y - 6 + Math.random() * 4 }, velocity: { x: -dir * 0.25, y: 0.05 }, drag: 0.99,
          life: 60 + Math.random() * 40, color: stage ? '#1c1917' : '#44403c', size: 7 + Math.random() * 6 + stage * 3, alt: 52, altVel: 0.55 + Math.random() * 0.3,
        });
        if (way && tick % 4 === 0) particlesRef.current.push({
          id: generateId(), position: { x: x - dir * (44 + Math.random() * 10), y: y + (Math.random() < 0.5 ? -18 : 18) }, velocity: { x: -dir * 0.3, y: (Math.random() - 0.5) * 0.4 }, drag: 0.95,
          life: 34 + Math.random() * 24, color: '#a8a29e', size: 5 + Math.random() * 6, alt: 3, altVel: 0.3,
        });
      } else if (stage && tick % (stage === 2 ? 2 : 6) === 0) particlesRef.current.push({
        id: generateId(), position: { x: x + (Math.random() - 0.5) * 80, y: y + (Math.random() - 0.5) * 16 }, velocity: { x: -dir * 0.3, y: 0 }, drag: 0.99,
        life: 60 + Math.random() * 40, color: stage === 2 && Math.random() < 0.4 ? '#f97316' : '#292524', size: 8 + Math.random() * 8, alt: ZEPPELIN_ALT + 8, altVel: 0.5,
      });

      if (stuck) return;
      const cards = cardModsRef.current[unit.team];
      const might = (1 + 0.1 * (unit.veterancy || 0)) * (air ? 1 : cards.machineDamage);
      const seen = sky === 'fog' ? 0.55 : sky === 'storm' ? 0.75 : 1;
      const gap = (u: Unit) => Math.hypot(u.position.x - unit.position.x, u.position.y - unit.position.y);
      unit.attackCooldown = Math.max(0, unit.attackCooldown - (simNow() < rallyRef.current[unit.team].until ? RALLY_RELOAD_MULT : 1));
      if (unit.attackCooldown <= 0) {
        if (air) {
          // Whoever is under it, or about to be
          const under = foes.filter(u => !flies(u)).find(u => Math.abs(u.position.x - unit.position.x - dir * 8) < BOMB.reach && Math.abs(u.position.y - unit.position.y) < BOMB.reach);
          const house = under ? null : terrainRef.current.find(b => b.type === 'building' && b.occupiable && b.state !== 'burnt' && b.occupant === FOE && Math.hypot(b.x - unit.position.x, b.y - unit.position.y) < BOMB.reach + 14);
          if (under || house) {
            const at = under ? { x: under.position.x + (under.vel?.x ?? 0) * BOMB.fall * 0.6 + (srand() - 0.5) * 22, y: under.position.y + (srand() - 0.5) * 22 } : { x: house!.x, y: house!.y };
            missilesRef.current.push({
              id: simId(), team: unit.team, target: at, current: { x: at.x - vel.x * BOMB.fall, y: at.y - 10 }, velocity: { x: vel.x, y: 10 / BOMB.fall },
              customDamage: BOMB.damage * might, customRadius: BOMB.radius, bomb: ZEPPELIN_ALT - 10,
            });
            unit.attackCooldown = BOMB.every;
          }
        } else {
          // The big guns go for the thickest of them, or for the house they hold
          const range = config.range * seen, near = foes.filter(u => !flies(u) && gap(u) < range && !smokeBlocked(unit, u));
          let best: Vector2D | null = null, most = 0;
          for (const u of near) {
            const n = near.reduce((s, o) => s + (Math.hypot(o.position.x - u.position.x, o.position.y - u.position.y) < config.explosionRadius ? 1 : 0), 0) + (isMechanical(u.type) ? 0.5 : 0);
            if (n > most) { most = n; best = u.position; }
          }
          best ??= terrainRef.current.find(b => b.type === 'building' && b.occupiable && b.state !== 'burnt' && b.occupant === FOE && Math.hypot(b.x - unit.position.x, b.y - unit.position.y) < range) ?? null;
          if (best) {
            const d = Math.hypot(best.x - unit.position.x, best.y - unit.position.y);
            discharge(unit, Math.atan2(best.y - unit.position.y, best.x - unit.position.x) + spreadAtRange(type, d, range, srand()), d, false, range, might, stage === 2 ? MAIN_GUN_TIRED : 1);
            climb(d, 27, 12);
          }
        }
      }
      smallGuns(unit, foes, stage, might, seen);
    };

    // Done for, but not done: the battleship goes up piece by piece, the airship
    // comes down. Whoever is near at the end of it, friend or foe, goes with it.
    for (let i = throesRef.current.length - 1; i >= 0; i--) {
      const t = throesRef.current[i], age = tickCountRef.current - t.at, up = t.type === UnitType.ZEPPELIN;
      t.x = Math.max(20, Math.min(CANVAS_WIDTH - 20, t.x + t.vx)); t.y += t.vy; t.vx *= 0.995;
      const alt = up ? ZEPPELIN_ALT * (1 - (age / THROES_TICKS) ** 2) : 10;
      if (age % THROES_POP === 0 && age < THROES_TICKS) {
        fireball(t.x + (Math.random() - 0.5) * 76, t.y + (Math.random() - 0.5) * 26, 16 + Math.random() * 16, alt + 8);
        soundService.playExplosionSound(t.x);
        shakeRef.current = Math.max(shakeRef.current, 3);
      }
      if (age < THROES_TICKS) continue;
      const { damage, radius } = BOSSES[t.type].blast;
      for (const u of unitsRef.current) {
        const d = Math.hypot(u.position.x - t.x, u.position.y - t.y);
        if (!isMark(u) || flies(u) || d > radius) continue;
        u.health -= damage * (1 - 0.6 * d / radius);
        u.lastHitTime = simNow(); u.lastAttackerId = undefined;
        u.blown = { x: t.x, y: t.y, at: simNow() };
      }
      damageBridges(t.x, t.y, radius, damage, true);
      gougeCrater(t.x, t.y, 34);
      fireball(t.x, t.y, 74, 12);
      for (let k = 0; k < 5; k++) fireball(t.x + Math.cos(k * 1.26) * 44, t.y + Math.sin(k * 1.26) * 26, 26 + Math.random() * 14, 8);
      particlesRef.current.push({ id: generateId(), position: { x: t.x, y: t.y }, life: 18, color: '#fde68a', size: radius * 1.7, isShockwave: true });
      particlesRef.current.push({ id: generateId(), position: { x: t.x, y: t.y }, life: 1500, color: '#1c1917', size: 84, isGroundDecal: true });
      soundService.playLargeExplosion(t.x);
      shakeRef.current = Math.max(shakeRef.current, 18);
      shockCam(t.x, 0.9);
      // The hulk is cover, but nobody parks one on a bridge or in a river
      if (!terrainRef.current.some(b => (b.type === 'bridge' || b.type === 'river') && Math.abs(t.x - b.x) < (b.width || 40) / 2 + 26 && Math.abs(t.y - b.y) < (b.type === 'bridge' ? (b.height || 40) / 2 : 12) + 14)) {
        const wrecks = terrainRef.current.filter(o => o.type === 'wreck');
        if (wrecks.length >= WRECK_MAX) terrainRef.current.splice(terrainRef.current.indexOf(wrecks.reduce((a, b) => (a.health ?? 0) < (b.health ?? 0) ? a : b)), 1);
        terrainRef.current.push({ id: simId(), x: t.x, y: t.y, type: 'wreck', size: up ? 24 : 30, wreckOf: t.type, state: 'burning', health: WRECK_LIFE_TICKS, rot: t.rot });
      }
      throesRef.current.splice(i, 1);
    }

    // Who is nearest, for a man's cover and for the shadow of a hull (fieldcraft.ts).
    // A hull's own enemy is smoothed, or the men behind it would run about each
    // time another one came a step closer.
    const lookout = (unit: Unit) => {
      let near: Vector2D | null = null, low: number = CRAFT.alert;
      spatialHash.current.queryCallback(unit.position.x, unit.position.y, CRAFT.alert, o => {
        if (o.team === unit.team || !isMark(o)) return;
        const d = gap(unit, o);
        if (d < low) { low = d; near = o.position; }
      });
      near ??= terrainRef.current.find(b => b.type === 'building' && b.occupiable && b.occupant != null && b.occupant !== unit.team && Math.hypot(b.x - unit.position.x, b.y - unit.position.y) < CRAFT.alert) ?? null;
      const k = unit.foe && !isSuppressible(unit.type) ? 0.15 : 1;
      unit.foe = near ? { x: k * (near as Vector2D).x + (1 - k) * (unit.foe?.x ?? 0), y: k * (near as Vector2D).y + (1 - k) * (unit.foe?.y ?? 0) } : undefined;
    };
    const breakCover = (unit: Unit) => {
      if (unit.isInCover) { unit.isInCover = false; unit.coverEnterTime = undefined; unit.lastCoverId = unit.coverId; }
      unit.coverId = unit.post = unit.escort = undefined;
    };
    // Can he stand there? Not in water or on the far side of it, not beside a fire, not on somebody's feet
    const roomAt = (unit: Unit) => (at: Vector2D): boolean => {
      const { x, y } = unit.position;
      if (at.y < HORIZON_Y + 14 || at.y > CANVAS_HEIGHT - 14 || at.x < 16 || at.x > CANVAS_WIDTH - 16 || inGulf(at.x, at.y)) return false;
      if (firesRef.current.some(f => Math.hypot(f.x - at.x, f.y - at.y) < HEAT + 8)) return false;
      if (terrainRef.current.some(r => r.type === 'river' && !r.frozen && !!r.width && Math.abs(r.y - at.y) <= 11 && Math.min(x, at.x) < r.x + r.width / 2 + 4 && Math.max(x, at.x) > r.x - r.width / 2 - 4)) return false;
      return !unitsRef.current.some(o => o.team === unit.team && o.id !== unit.id && !o.boarded && o.health > 0 && (Math.hypot((o.post ?? o.position).x - at.x, (o.post ?? o.position).y - at.y) < CRAFT.room));
    };
    // @lat: [[lat.md/movement#Movement model#Fieldcraft]]
    // What a man on foot does about an enemy near him (fieldcraft.ts): the step he
    // takes this tick, or null when he goes on as ordered. He chooses on search
    // ticks and walks on every one of them; steering only when he chose left three
    // steps in four going the other way. `stay`: he was told to.
    const shelter = (unit: Unit, stay: boolean, pace: number, range: number, underFire: boolean): Vector2D | null => {
      const { x, y } = unit.position, dir = unit.team === Team.WEST ? 1 : -1, now = simNow(), tick = tickCountRef.current, search = isSearchTick(unit);
      const foe = unit.foe ?? (underFire ? { x: x + dir * CRAFT.alert, y } : null);
      const toward = (at: Vector2D, speed: number): Vector2D => { const d = Math.hypot(at.x - x, at.y - y) || 1, v = Math.min(d, speed); return { x: (at.x - x) / d * v, y: (at.y - y) / d * v }; };
      const thing = (id: string) => { const o = terrainRef.current.find(t => t.id === id); return o && shelters(o, unit) ? o : null; };

      if (unit.isInCover) {
        const o = search && unit.coverId ? thing(unit.coverId) : null, at = o && foe ? lee(o, foe, unit.position) : null;
        const off = at ? Math.hypot(at.x - x, at.y - y) : 0;
        if (stay) unit.coverEnterTime = now;
        else if (!foe) unit.coverDuration = Math.min(unit.coverDuration ?? 0, now - (unit.coverEnterTime ?? 0) + CRAFT.look[0]); // nobody left: up and on
        let up = now - (unit.coverEnterTime ?? 0) > (unit.coverDuration ?? 8000);
        // One runs while the others shoot
        if (up && foe && unitsRef.current.filter(m => m.team === unit.team && m.post && !m.isInCover && gap(m, unit) < CRAFT.near).length >= CRAFT.runners) { unit.coverDuration = (unit.coverDuration ?? 0) + CRAFT.turn; up = false; }
        if (up || off > CRAFT.lost || (search && unit.coverId && !o)) breakCover(unit);
        else {
          if (at && off > CRAFT.step) unit.post = { id: unit.coverId!, x: at.x, y: at.y, at: tick };
          if (unit.post && Math.hypot(unit.post.x - x, unit.post.y - y) < 1.5) unit.post = undefined;
          return unit.post ? toward(unit.post, pace * 0.6) : { x: 0, y: 0 }; // round the trunk with him
        }
      }
      // The last stretch he runs
      if (!stay && (dir > 0 ? x > CANVAS_WIDTH - 85 : x < 85)) { unit.post = unit.escort = undefined; return null; }

      if (unit.escort) {
        const e = unit.escort, hull = unitsRef.current.find(o => o.id === e.id && o.health > 0 && !o.scored);
        if (hull?.vel && Math.hypot(hull.vel.x, hull.vel.y) > 0.1) e.until = tick + CRAFT.stood;
        const at = hull && placeBehind(hull, hull.foe ?? foe ?? { x: hull.position.x + dir * CRAFT.alert, y: hull.position.y }, e.n);
        const theirs = hull && (hull.orders ?? stancesRef.current[hull.team]);
        if (!at || (!foe && !hull!.foe) || tick > e.until || theirs === 'retreat' || Math.hypot(at.x - x, at.y - y) > CRAFT.leave) { unit.lastCoverId = e.id; unit.escort = undefined; }
        else {
          // The man in front of him is gone: he closes up
          if (search && e.n > 1 && !unitsRef.current.some(o => o.escort?.id === e.id && o.escort.n === e.n - 2 && o.health > 0)) e.n -= 2;
          return toward(at, pace * CRAFT.keepUp);
        }
      }

      if (unit.post) {
        const p = unit.post, o = search ? thing(p.id) : null;
        if (o && foe) { const at = lee(o, foe, unit.position); p.x = at.x; p.y = at.y; }
        const d = Math.hypot(p.x - x, p.y - y);
        if ((search && !o) || !foe || tick - p.at > CRAFT.late || d > CRAFT.dash * 2) unit.post = undefined;
        else if (d < 3) {
          const [least, more] = underFire ? CRAFT.pinned : Math.hypot(foe.x - x, foe.y - y) < range ? CRAFT.fight : CRAFT.look;
          unit.isInCover = true;
          unit.coverId = p.id;
          unit.coverType = terrainRef.current.find(t => t.id === p.id)?.type === 'tree' ? 'tree' : 'rock'; // the sniper's ghillie only takes in foliage
          unit.coverEnterTime = now;
          unit.coverDuration = least + srand() * more;
          unit.post = undefined;
          return { x: 0, y: 0 };
        } else return toward(p, pace * CRAFT.pace);
      }

      if (!search || !foe || unit.isEntrenched) return null;
      const got = pickCover(unit, terrainRef.current, { foe, dir, hold: stay, pinned: underFire, range, free: roomAt(unit) });
      // A hull that goes his way beats a rock, unless the rock is right there
      if (FOLLOWS.has(unit.type)) {
        let best: Unit | null = null, place = 0, low = got ? Math.hypot(got.at.x - x, got.at.y - y) + 25 : Infinity;
        for (const hull of unitsRef.current) {
          if (hull.team !== unit.team || !SHIELDS.has(hull.type) || hull.health <= 0 || hull.id === unit.lastCoverId || gap(hull, unit) > CRAFT.join + 60 || (hull.orders ?? stancesRef.current[hull.team]) === 'retreat') continue;
          const taken = unitsRef.current.filter(o => o.escort?.id === hull.id && o.health > 0).map(o => o.escort!.n);
          let n = 0; while (taken.includes(n)) n++;
          if (n >= seats(hull)) continue;
          const at = placeBehind(hull, hull.foe ?? foe, n), d = Math.hypot(at.x - x, at.y - y);
          if (d < (stay ? CRAFT.holdDash : CRAFT.join) && d < low && (at.x - x) * dir > -CRAFT.backPinned) { low = d; best = hull; place = n; }
        }
        if (best) { unit.escort = { id: best.id, n: place, until: tick + CRAFT.stood }; return null; }
      }
      if (!got) return null;
      unit.post = { id: got.o.id, x: got.at.x, y: got.at.y, at: tick };
      return toward(got.at, pace * CRAFT.pace);
    };

    // Who goes for a flag this tick, and who takes one home (ctf.ts)
    if (bannersRef.current.length) questsRef.current = errands(bannersRef.current, unitsRef.current, u => handsFree(u) && !u.byHand && !u.muster && (u.orders ?? stancesRef.current[u.team]) === 'advance');

    // Units Logic
    unitsRef.current.forEach(unit => {
      if (isBoss(unit.type)) { driveBoss(unit); breakThrough(unit); return; }
      const lifeTime = simNow() - (unit.spawnTime || 0);
      const isDescent = unit.type === UnitType.AIRBORNE && lifeTime < 3000;
      // Lava burns whoever is in it: the column on a blown bridge, the stick that
      // was dropped over the river. Nobody walks in (see where the move is committed).
      if (unit.falling !== undefined) { // over the edge, and nothing to be done
        if (++unit.falling >= FALL_TICKS) unit.health = 0;
        return;
      }
      if (unit.leap) {
        const at = leapAt(unit.leap, tickCountRef.current);
        unit.position.x = at.x; unit.position.y = at.y;
        if (at.t < 1) return;
        unit.leap = undefined;
        dust(unit.position.x, unit.position.y, 4);
      }
      const adrift = gulfRef.current.length > 0 && !isDescent && unit.type !== UnitType.NAPALM && !(UNIT_CONFIG[unit.type] as any).isFlying && inGulf(unit.position.x, unit.position.y);
      if (adrift && gulfRef.current[0].chasm) {
        // The bridge went from under it. A man jumps for the nearer edge
        if (leaps(unit)) jump(unit, unit.position.x < gapAt(unit.position.y).x ? -1 : 1);
        else { unit.falling = 0; unit.vel = { x: 0, y: 0 }; soundService.playCrackSound(unit.position.x); }
        return;
      }
      if (adrift) {
        unit.health -= unit.maxHealth * LAVA_BURN;
        if ((tickCountRef.current + unit.id.charCodeAt(0)) % 9 === 0) fireball(unit.position.x, unit.position.y, 6 + unit.width * 0.25);
      }
      if (unit.type === UnitType.NAPALM) {
        unit.health--;
        // Napalm Damage Logic
        const burnRadius = 60;
        const burnDamage = gainOf(unit.team, UnitType.AIRSTRIKE).damage; // Per tick
        spatialHash.current.queryCallback(unit.position.x, unit.position.y, burnRadius, other => {
          if (other.team !== unit.team && other.type !== UnitType.AIRBORNE && other.type !== UnitType.NAPALM) {
            const dist = Math.sqrt((other.position.x - unit.position.x) ** 2 + (other.position.y - unit.position.y) ** 2);
            if (dist < burnRadius) {
              other.health -= burnDamage;
            }
          }
        });
        // The fire also eats any house it's burning on — an airstrike (from
        // either side) can level a strongpoint, garrisoned or empty. Raw HP over
        // the ~5s burn; the napalm's own flames and the building's burning state
        // carry the visuals (no per-tick dust — it would swamp the particle budget).
        if (unit.health % 20 === 0) for (const o of terrainRef.current) if (Math.hypot(o.x - unit.position.x, o.y - unit.position.y) < burnRadius) {
          if (o.type === 'barrel') breakProp(o); else ignite(o);
        }
        if (unit.health % 20 === 0) for (const d of depotsRef.current) if (d.owner && d.owner !== unit.team && Math.hypot(d.gx - unit.position.x, d.gy - unit.position.y) < burnRadius) hitDepot(d, 30);
        terrainRef.current.forEach(b => {
          if (b.type !== 'building' || !b.occupiable || b.state === 'burnt') return;
          const bw = (b.width || b.size * 2.6) / 2, bh = (b.height || b.size * 2.0) / 2;
          if (Math.abs(b.x - unit.position.x) < burnRadius + bw && Math.abs(b.y - unit.position.y) < burnRadius + bh) {
            b.health = (b.health ?? 0) - BUILDING_NAPALM_BURN;
          }
        });
        return;
      }

      // Mine Logic
      if (unit.type === UnitType.MINE_PERSONAL || unit.type === UnitType.MINE_TANK) {
        const radius = unit.type === UnitType.MINE_PERSONAL ? 25 : 40;
        const gain = gainOf(unit.team, unit.type), damage = (unit.type === UnitType.MINE_PERSONAL ? 50 : 120) * gain.damage, reach = radius * 2 * gain.blast;
        const nearbyEnemy = spatialHash.current.query(unit.position.x, unit.position.y, radius)
          .find(e => e.team !== unit.team && e.type !== UnitType.AIRBORNE && e.type !== UnitType.ENGINEER && Math.sqrt((e.position.x - unit.position.x) ** 2 + (e.position.y - unit.position.y) ** 2) < radius);

        if (nearbyEnemy) {
          unit.health = 0; // Explode
          soundService.playMineExplosion(unit.position.x);
          shakeRef.current = Math.max(shakeRef.current, unit.type === UnitType.MINE_TANK ? 6 : 4);
          // Explosion Effect
          mineBlast(unit.position.x, unit.position.y, unit.type === UnitType.MINE_TANK, radius * gain.blast);
          // Deal Damage
          unitsRef.current.forEach(v => {
            const d = Math.sqrt((v.position.x - unit.position.x) ** 2 + (v.position.y - unit.position.y) ** 2);
            if (d < reach) {
              v.health -= damage * (1 - d / reach); // Falloff
              v.blown = { ...unit.position, at: simNow() };
              v.lastHitTime = simNow();
              if (v.team !== unit.team) v.lastAttackerId = unit.id;
            }
          });
          // Mine crater decal
          particlesRef.current.push({
            id: generateId(),
            position: { ...unit.position },
            life: 600,
            color: '#292524',
            size: radius * 1.2,
            isGroundDecal: true
          });
          damageBridges(unit.position.x, unit.position.y, reach * 0.75, damage, false, false, unit.team);
          return;
        }
      }

      // TRANSPORT / JEEP: board nearby foot soldiers in your own half, unload at
      // the front. The jeep is the same taxi with a single seat — it is the
      // quickest way to get an engineer (speed 0.5) up to the armor that needs him.
      if (unit.type === UnitType.TRANSPORT || unit.type === UnitType.JEEP) {
        unit.passengers = unit.passengers || [];
        const cap = (UNIT_CONFIG[unit.type] as any).capacity || 6;
        const inOwnHalf = unit.team === Team.WEST ? unit.position.x < CANVAS_WIDTH * 0.5 : unit.position.x > CANVAS_WIDTH * 0.5;

        if (unit.passengers.length < cap && inOwnHalf) {
          spatialHash.current.queryCallback(unit.position.x, unit.position.y, 44, o => {
            if (unit.passengers!.length >= cap) return;
            if (o.team !== unit.team || o.boarded || o.byHand || bound(o) || o.health <= 0 || !TRANSPORTABLE.has(o.type)) return;
            if (o.type === UnitType.AIRBORNE && simNow() - (o.spawnTime || 0) < 3000) return; // still descending
            // An engineer already working a job stays on it — a jeep driving past
            // must not abduct the mechanic mid-weld.
            if (o.type === UnitType.ENGINEER && o.jobX !== undefined) return;
            o.boarded = true;
            o.isInCover = false;
            unit.passengers!.push(o);
          });
        }

        if (unit.passengers.length > 0) {
          const enemyNear = spatialHash.current.query(unit.position.x, unit.position.y, 230)
            .some(o => o.team !== unit.team && o.type !== UnitType.NAPALM && o.type !== UnitType.MINE_PERSONAL && o.type !== UnitType.MINE_TANK);
          const deepEnough = unit.team === Team.WEST ? unit.position.x > CANVAS_WIDTH * 0.62 : unit.position.x < CANVAS_WIDTH * 0.38;
          const badlyHurt = unit.health < unit.maxHealth * 0.4;
          if (enemyNear || deepEnough || badlyHurt) {
            const { supplies } = gainOf(unit.team, unit.type);
            unit.passengers.forEach((p, idx) => {
              p.boarded = false;
              if (supplies) p.freshUntil = simNow() + supplies; // with full pouches
              p.state = UnitState.MOVING;
              p.position.x = unit.position.x - (unit.team === Team.WEST ? 1 : -1) * 14 + ((idx % 3) - 1) * 16;
              p.position.y = Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, unit.position.y + (Math.floor(idx / 3) - 0.5) * 26));
              // Same-tick board+unload: the original entry is still in the array
              // (boarded entries are only filtered at end of tick) — pushing
              // unconditionally used to duplicate the unit forever.
              if (!unitsRef.current.includes(p)) unitsRef.current.push(p);
            });
            unit.passengers = [];
            soundService.playSpawnSound(unit.team === Team.EAST, unit.position.x);
          }
        }
      }

      // BUNKER: cures for a few seconds (no guns, HP still rising), then takes
      // a garrison. Every foot soldier standing at the door under 'hold' orders
      // climbs in and mans a firing slit — more guns, but only up to the number
      // of slits (BUNKER_GARRISON_MAX). Holding is the switch: troops told to
      // advance walk past, so a bunker never swallows an attack.
      if (unit.type === UnitType.BUNKER) {
        if (unit.buildUntil) {
          const cfg = UNIT_CONFIG[UnitType.BUNKER];
          const left = unit.buildUntil - simNow();
          if (left <= 0) {
            unit.buildUntil = undefined;
            pushEvent('command', `${teamName(unit.team)} bunker is manned and ready`, unit.team);
            soundService.playSpawnSound(unit.team === Team.EAST, unit.position.x);
          } else {
            // Concrete sets: HP climbs from BUNKER_BUILD_START_HP to full over the
            // build. Apply the *delta* of the cure each tick rather than nudging
            // toward a target — at a low frame rate a per-tick nudge never catches
            // up, and the bunker finishes half-built. Damage taken meanwhile stays
            // taken; curing adds integrity, it doesn't repair shell holes.
            const done = 1 - left / BUNKER_BUILD_MS;
            const cured = (1 - BUNKER_BUILD_START_HP) * cfg.health * (unit.hpMult ?? 1) * done;
            const applied = unit.buildHp ?? 0;
            if (cured > applied) {
              unit.health = Math.min(unit.maxHealth, unit.health + (cured - applied));
              unit.buildHp = cured;
            }
            if (tickCountRef.current % 12 === 0) {
              particlesRef.current.push({
                id: generateId(),
                position: { x: unit.position.x + (Math.random() - 0.5) * 26, y: unit.position.y + (Math.random() - 0.5) * 18 },
                velocity: { x: 0, y: -0.4 }, drag: 0.94, life: 24, color: '#a8a29e', size: 3 + Math.random() * 3,
                alt: 4 + Math.random() * 6, altVel: 0.4,
              });
            }
          }
        }

        unit.garrison = unit.garrison || 0;
        if (!unit.buildUntil && unit.garrison < BUNKER_GARRISON_MAX) {
          unit.passengers = unit.passengers || [];
          spatialHash.current.queryCallback(unit.position.x, unit.position.y, BUNKER_GARRISON_RANGE, o => {
            if ((unit.garrison || 0) >= BUNKER_GARRISON_MAX) return;
            if (o.team !== unit.team || o.boarded || o.byHand || bound(o) || o.health <= 0 || !GARRISONS(o.type)) return;
            if ((o.orders ?? stancesRef.current[o.team]) !== 'hold') return; // only troops told to dig in man it
            o.boarded = true;
            o.isInCover = false;
            o.isEntrenched = false;
            unit.passengers!.push(o);
            unit.garrison = (unit.garrison || 0) + 1;
            soundService.playSpawnSound(unit.team === Team.EAST, unit.position.x);
          });
        }
      }

      // APC: it rides in with a squad and drops the ramp on contact. Waiting
      // for the wreck to spill them meant the squad usually died in the box.
      if (unit.type === UnitType.APC && !unit.deployed) {
        const contact = spatialHash.current.query(unit.position.x, unit.position.y, APC_DEPLOY_RANGE)
          .some(o => o.team !== unit.team && o.type !== UnitType.NAPALM &&
            o.type !== UnitType.MINE_PERSONAL && o.type !== UnitType.MINE_TANK);
        const atTheFront = unit.team === Team.WEST
          ? unit.position.x > CANVAS_WIDTH * 0.55
          : unit.position.x < CANVAS_WIDTH * 0.45;
        const hurt = unit.health < unit.maxHealth * APC_DEPLOY_HP;
        if (contact || atTheFront || hurt) {
          unit.deployed = true;
          const back = unit.team === Team.WEST ? -1 : 1; // troops file out of the rear ramp
          const soldierCfg = UNIT_CONFIG[UnitType.SOLDIER];
          for (let si = 0; si < APC_SQUAD; si++) {
            unitsRef.current.push({
              id: simId(), team: unit.team, type: UnitType.SOLDIER,
              position: {
                x: unit.position.x + back * (16 + si * 4),
                y: Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, unit.position.y + (si - 1) * 16)),
              },
              state: UnitState.MOVING, health: soldierCfg.health, maxHealth: soldierCfg.health,
              attackCooldown: 0, targetId: null, width: soldierCfg.width, height: soldierCfg.height,
              spawnTime: simNow(), isInCover: false, squadId: unit.id,
            });
            kitOut(unitsRef.current[unitsRef.current.length - 1]);
            statsRef.current[unit.team].built++;
          }
          soundService.playSpawnSound(unit.team === Team.EAST, unit.position.x);
        }
      }

      const config = UNIT_CONFIG[unit.type] as any;
      const currentScale = getScaleAt(unit.position.y);
      if (unit.isOnHill === undefined || isSearchTick(unit)) {
        unit.isOnHill = terrainRef.current.some(t => t.type === 'hill' && Math.sqrt((t.x - unit.position.x) ** 2 + (t.y - unit.position.y) ** 2) < t.size * 0.7);
      }
      const moveClass = getMoveClass(unit.type), isVehicle = moveClass !== 'foot'; // the bosses never get here
      const profile = CLASS_PROFILE[moveClass];

      // Field repairs: wounded units patch up slowly near their own edge when
      // they haven't been shot at recently — makes Fall Back worth ordering.
      if (!isDescent && unit.health > 0 && unit.health < unit.maxHealth &&
          (!unit.lastHitTime || simNow() - unit.lastHitTime > REPAIR_COMBAT_LOCKOUT_MS)) {
        const nearOwnEdge = unit.team === Team.WEST ? unit.position.x < REPAIR_ZONE : unit.position.x > CANVAS_WIDTH - REPAIR_ZONE;
        // Field Hospitals: foot troops patch up wherever they are, at half pace
        const atDepot = !nearOwnEdge && depotsOnRef.current && depotsRef.current.some((d, i) => d.owner === unit.team && Math.hypot(d.gx - unit.position.x, d.gy - unit.position.y) < CARE && stateOf(depotsRef.current, i, tickCountRef.current) === 'open');
        const fieldCare = !nearOwnEdge && !atDepot && cardModsRef.current[unit.team].hospital && isSuppressible(unit.type);
        if (nearOwnEdge || atDepot || fieldCare) {
          unit.health = Math.min(unit.maxHealth, unit.health + REPAIR_PER_TICK * (fieldCare ? 0.5 : 1));
          if ((tickCountRef.current + unit.id.charCodeAt(0)) % 90 === 0) {
            particlesRef.current.push({
              id: generateId(),
              position: { x: unit.position.x + (Math.random() - 0.5) * 8, y: unit.position.y - 4 },
              velocity: { x: 0, y: -0.5 }, drag: 0.95, life: 26, color: '#4ade80', size: 3,
            });
          }
        }
      }

      // Entrenchment: foot units that sit still under 'hold' orders dig in
      // after a few seconds (reduced direct fire until they move again).
      const byHand = !!unit.byHand, helm = helmRef.current[unit.team];
      if (ENTRENCHABLE.has(unit.type) && !byHand && !unit.boarded && !isDescent && (unit.orders ?? stancesRef.current[unit.team]) === 'hold') {
        unit.entrench = (unit.entrench || 0) + 1;
        if (!unit.isEntrenched && unit.entrench >= ENTRENCH_TICKS * (cardModsRef.current[unit.team].trench ? TRENCH.dig : 1)) {
          unit.isEntrenched = true;
          // Dirt kicked up as the foxhole is finished
          for (let k = 0; k < 6; k++) {
            particlesRef.current.push({
              id: generateId(),
              position: { x: unit.position.x + (Math.random() - 0.5) * 14, y: unit.position.y + (Math.random() - 0.5) * 10 },
              velocity: { x: (Math.random() - 0.5) * 1.0, y: (Math.random() - 0.5) * 1.0 },
              drag: 0.9, life: 22, color: '#78716c', size: 3 + Math.random() * 3,
              alt: 2, altVel: 0.5,
            });
          }
        }
      } else if (unit.entrench || unit.isEntrenched) {
        unit.entrench = 0;
        unit.isEntrenched = false; // orders changed — foxhole abandoned
      }

      // Pinned by incoming fire: he crawls until he gets a moment's peace
      const onCharge = charging(unit, tickCountRef.current);
      const suppressed = !byHand && !onCharge && !!unit.suppressedUntil && simNow() < unit.suppressedUntil;
      // Rounds hitting the dirt around him: without a cue nobody would know why he crawls
      if (suppressed && Math.random() < 0.13) {
        const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 7;
        particlesRef.current.push({
          id: generateId(), position: { x: unit.position.x + Math.cos(a) * d, y: unit.position.y + Math.sin(a) * d * 0.8 }, velocity: { x: Math.cos(a) * 0.2, y: Math.sin(a) * 0.2 },
          drag: 0.95, life: 12 + Math.random() * 8, color: Math.random() < 0.5 ? '#7a6642' : '#a08a5c', size: 0.8 + Math.random() * 1.1, alt: 1, altVel: 0.45 + Math.random() * 0.35,
        });
      }

      if (unit.type !== UnitType.BUNKER && (unit.state === UnitState.MOVING || (unit.type === UnitType.ARTILLERY && !unit.isInCover)) && !isDescent) {
        const weatherMovePenalty = config.isFlying
          ? (sky === 'storm' ? 0.22 : 1.0)
          : (sky === 'rain' ? 0.60 : sky === 'snow' ? 0.65 : 1.0);
        let moveX = (unit.team === Team.WEST ? 1 : -1) * config.speed * weatherMovePenalty;

        // Stance orders: per-unit overrides beat the team-wide setting. Hold
        // stops the advance, retreat pulls back toward your own edge (units
        // still fight, seek cover and keep separation).
        const stance = onCharge ? 'advance' : unit.orders ?? stancesRef.current[unit.team];
        let toldToStand = stance === 'hold';
        if (stance === 'hold') {
          moveX = 0;
        } else if (stance === 'retreat') {
          const nearOwnEdge = unit.team === Team.WEST ? unit.position.x < 60 : unit.position.x > CANVAS_WIDTH - 60;
          toldToStand = nearOwnEdge;
          moveX = nearOwnEdge ? 0 : -(unit.team === Team.WEST ? 1 : -1) * config.speed * 0.8 * weatherMovePenalty;
        }

        // Organic lateral drift: two-frequency noise avoids synchronized waves. It is the
        // sway of a march (or of something in the air); whoever was told to stand stands
        const _uid = (unit.id.charCodeAt(0) * 7 + unit.id.charCodeAt(unit.id.length - 1) * 31) % 1000;
        const _phase = (_uid / 1000) * Math.PI * 2;
        let moveY = toldToStand && !config.isFlying ? 0 : (Math.sin(time * 0.0018 + _phase) * 0.6 + Math.sin(time * 0.0007 + _phase * 1.9) * 0.35) * 0.18;

        // Infantry told to hold near one of your bunkers walks over and mans it.
        // Holding freezes a unit where it stands, so without this they could
        // never actually reach the door — which is what garrisoning has to mean.
        if (stance === 'hold' && GARRISONS(unit.type) && !unit.boarded) {
          const home = unitsRef.current.find(o =>
            o.type === UnitType.BUNKER && o.team === unit.team && o.health > 0 && !o.buildUntil &&
            (o.garrison || 0) < BUNKER_GARRISON_MAX &&
            Math.hypot(o.position.x - unit.position.x, o.position.y - unit.position.y) < BUNKER_CALL_RANGE);
          if (home) {
            const a = Math.atan2(home.position.y - unit.position.y, home.position.x - unit.position.x);
            moveX = Math.cos(a) * config.speed;
            moveY = Math.sin(a) * config.speed;
            toldToStand = false;
          }
        }

        // A sniper told to hold slips into nearby forest the same way — the
        // hold freeze means he could otherwise never reach the treeline, and
        // camouflage that can't be reached isn't a mechanic (playtest: the
        // camo counter never fired once across whole matches without this).
        if (stance === 'hold' && unit.type === UnitType.SNIPER && !unit.boarded && !unit.isInCover) {
          const tree = terrainRef.current.find(t =>
            t.type === 'tree' && t.state !== 'broken' && t.state !== 'burnt' && t.state !== 'burning' &&
            Math.hypot(t.x - unit.position.x, t.y - unit.position.y) < 175 &&
            !unitsRef.current.some(o => o.team === unit.team && o.id !== unit.id &&
              Math.hypot(o.position.x - t.x, o.position.y - t.y) < 28));
          if (tree) {
            const d = Math.hypot(tree.x - unit.position.x, tree.y - unit.position.y);
            if (d > 20) {
              const a = Math.atan2(tree.y - unit.position.y, tree.x - unit.position.x);
              moveX = Math.cos(a) * config.speed;
              moveY = Math.sin(a) * config.speed;
              toldToStand = false;
            } else {
              unit.isInCover = true;
              unit.coverType = 'tree';
              unit.coverEnterTime = simNow();
              unit.coverDuration = 4500 + srand() * 9000;
            }
          }
        }

        // Medics work from the rear, not the firing line. They used to advance
        // shoulder-to-shoulder with the assault and die at the front (~96% losses)
        // having healed no one — and "chase the nearest wounded" only made it
        // worse, because the wounded ARE at the front. A medic now trails the
        // push at a walk and only side-steps to a casualty that's level with it
        // or fallen back (never forward into the fight), so it survives to keep
        // the reserve patched up.
        if (unit.type === UnitType.MEDIC && stance === 'advance' && !unit.boarded) {
          const fwd = unit.team === Team.WEST ? 1 : -1;
          moveX *= 0.3; // trail — never lead the charge
          let patient: Unit | null = null, pd = 200;
          spatialHash.current.queryCallback(unit.position.x, unit.position.y, 200, o => {
            if (o.team !== unit.team || o.id === unit.id || o.boarded || o.health <= 0 || o.health >= o.maxHealth) return;
            if ((UNIT_CONFIG[o.type] as any).isFlying) return;
            // don't chase a casualty deeper toward the enemy than we already are
            if (fwd > 0 ? o.position.x > unit.position.x + 25 : o.position.x < unit.position.x - 25) return;
            const d = Math.hypot(o.position.x - unit.position.x, o.position.y - unit.position.y);
            if (d < pd) { pd = d; patient = o; }
          });
          if (patient) {
            const p = patient as Unit;
            const a = Math.atan2(p.position.y - unit.position.y, p.position.x - unit.position.x);
            moveX = Math.cos(a) * config.speed;   // toward a safe (rearward/level) casualty
            moveY = Math.sin(a) * config.speed;
          }
        }

        // Suppression: units recently hit slow to a crawl (infantry only)
        const isUnderFire = !config.isFlying && !!unit.lastHitTime && (simNow() - unit.lastHitTime) < 650;
        const quest = byHand ? undefined : questsRef.current.get(unit.id); // to a flag, or home with one (ctf.ts)

        if (byHand) {
          // The driver decides: no stance, no cover-seeking, no steering aids
          const back = Math.cos(helm.aim / 1000) * helm.mx + Math.sin(helm.aim / 1000) * helm.my < -10;
          const pace = config.speed * weatherMovePenalty * HAND_SPEED * (back ? HAND_REVERSE : 1) / 100;
          moveX = helm.mx * pace; moveY = helm.my * pace;
          toldToStand = true; // the stuck watchdog keeps its hands off
          const still = !helm.mx && !helm.my;
          const shelter = still && isSuppressible(unit.type) && terrainRef.current.find(t => (t.type === 'rock' || t.type === 'wreck' || stands(t) || (t.type === 'tree' && t.state !== 'broken' && t.state !== 'burnt' && t.state !== 'burning')) && Math.hypot(t.x - unit.position.x, t.y - unit.position.y) < 24);
          unit.isInCover = !!shelter; // stop behind something and it covers you
          if (shelter) { unit.coverType = shelter.type === 'tree' ? 'tree' : 'rock'; unit.coverEnterTime = simNow(); unit.coverDuration = 1000; }
          if (config.isFlying) unit.rotation = -helm.aim / 1000;
        } else if (config.isFlying) {
          unit.isInCover = false; // Force out of cover (Flyers never take cover)
          let target: Unit | null = null;

          // Helicopter Priority: Seek Tesla
          if (unit.type === UnitType.HELICOPTER) {
            target = unitsRef.current.find(o => o.team !== unit.team && o.type === UnitType.TESLA) || null;
          }

          // Fighter: hunt enemy aircraft across the whole map before anything else
          if (unit.type === UnitType.FIGHTER && !target) {
            let minAirDist = 900;
            unitsRef.current.forEach(o => {
              if (o.team === unit.team || !(UNIT_CONFIG[o.type] as any).isFlying) return;
              const d = Math.sqrt((unit.position.x - o.position.x) ** 2 + (unit.position.y - o.position.y) ** 2);
              if (d < minAirDist) { minAirDist = d; target = o; }
            });
          }

          if (!target) {
            let minDist = 600;
            unitsRef.current.forEach(o => { if (o.team !== unit.team && o.type !== UnitType.NAPALM) { const d = Math.sqrt((unit.position.x - o.position.x) ** 2 + (o.position.y - unit.position.y) ** 2); if (d < minDist) { minDist = d; target = o; } } });
          }

          if (target) {
            const a = Math.atan2(target.position.y - unit.position.y, target.position.x - unit.position.x);

            // Set Rotation for Helicopters
            if (unit.type === UnitType.HELICOPTER || unit.type === UnitType.FIGHTER) {
              unit.rotation = -a; // Invert for 3D logic usually (or check visuals)
            }

            if (unit.type === UnitType.HELICOPTER) {
              // Helicopter Behaviour: maintain range
              const dist = Math.sqrt((target.position.x - unit.position.x) ** 2 + (target.position.y - unit.position.y) ** 2);
              if (dist > config.range * 0.8) {
                moveX = Math.cos(a) * config.speed;
                moveY = Math.sin(a) * config.speed;
              } else {
                // Dynamic Strafing (Orbit/Side-slip)
                // Move perpendicular to target (a + PI/2)
                const strafeAngle = a + Math.PI / 2;
                // Oscillate direction over time (swing back and forth)
                const strafeFactor = Math.sin(time * 0.001 + (parseInt(unit.id, 36) % 100)) * 0.8;

                moveX = Math.cos(strafeAngle) * config.speed * strafeFactor;
                moveY = Math.sin(strafeAngle) * config.speed * strafeFactor;
              }
            } else {
              // Fighter and drone: straight at it, and then over it
              moveX = Math.cos(a) * config.speed;
              moveY = Math.sin(a) * config.speed;
            }
          } else {
            // No target: fly per stance (advance forward, hold hover, retreat back)
            const fwd = (unit.team === Team.WEST ? 1 : -1);
            moveX = stance === 'hold' ? 0 : stance === 'retreat' ? -fwd * config.speed * 0.8 : fwd * config.speed;
            if (unit.type === UnitType.HELICOPTER || unit.type === UnitType.FIGHTER) unit.rotation = unit.team === Team.WEST ? 0 : Math.PI;
          }
          // What its rotor blows down raises the dust under it
          if (unit.type === UnitType.HELICOPTER && tickCountRef.current % 7 === 0) {
            const a = Math.random() * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
            particlesRef.current.push({ id: generateId(), position: { x: unit.position.x + x * 9, y: unit.position.y + y * 7 }, velocity: { x: x * 0.9, y: y * 0.7 }, drag: 0.95, life: 30, color: mapType === MapType.WINTER ? '#e8eef2' : Math.random() < 0.5 ? '#b9a476' : '#a39a80', size: 1.6 + Math.random() * 1.8, alt: 1.2, altVel: 0.05 });
          }
        } else {
          // ── Ground Unit Movement ──────────────────────────────────────────
          let movingToHill = false;
          const hasEnemies = spatialHash.current.query(unit.position.x, unit.position.y, 600).some(u => u.team !== unit.team);
          if (isSearchTick(unit) && (isSuppressible(unit.type) || SHIELDS.has(unit.type))) lookout(unit);

          let goal = Infinity; // how far he means to go

          if (quest) {
            const dx = quest.x - unit.position.x, dy = quest.y - unit.position.y, pace = config.speed * weatherMovePenalty;
            goal = Math.hypot(dx, dy);
            moveX = goal > 1 ? dx / goal * pace : 0; moveY = goal > 1 ? dy / goal * pace : 0;
            movingToHill = true;
          }

          // MEDIC: seek most-injured ally rather than advancing
          if (unit.type === UnitType.MEDIC && !quest && isSearchTick(unit)) {
            const injured = unitsRef.current.filter(a =>
              a.team === unit.team && a.id !== unit.id &&
              a.health < a.maxHealth * 0.85 && !(UNIT_CONFIG[a.type] as any).isFlying
            );
            if (injured.length > 0) {
              const mostHurt = injured.reduce((a, b) => (a.health / a.maxHealth) < (b.health / b.maxHealth) ? a : b);
              const dx = mostHurt.position.x - unit.position.x;
              const dy = mostHurt.position.y - unit.position.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist > 35) { moveX = (dx / dist) * config.speed; moveY = (dy / dist) * config.speed; }
              else { moveX = 0; moveY = 0; }
              movingToHill = true; // skip cover logic
            }
          }

          // Called to an assault: to his place in the crowd, and wait for the whistle
          if (unit.muster && !movingToHill) {
            const dx = unit.muster.x - unit.position.x, dy = unit.muster.y - unit.position.y, dist = Math.hypot(dx, dy);
            const pace = dist > 8 ? config.speed * weatherMovePenalty * 1.2 : 0;
            moveX = dist ? dx / dist * pace : 0; moveY = dist ? dy / dist * pace : 0;
            movingToHill = true;
          }

          // ENGINEER: walk to the nearest job — mines within 260px, broken
          // bridges from anywhere on the map, and hurt friendly machines within
          // 260px. Jobs compete on `score` (lower wins); `jobDist` stays a real
          // distance because it also decides whether he still has to walk.
          if (!movingToHill && unit.type === UnitType.ENGINEER) {
            // Re-pick the job only on search ticks (the scans are O(units+terrain))...
            if (isSearchTick(unit)) {
              let jobX: number | null = null, jobY = 0, best = Infinity;
              const consider = (x: number, y: number, score: number) => {
                if (score >= best) return;
                best = score; jobX = x; jobY = y;
              };
              for (const m of unitsRef.current) {
                if (m.team === unit.team || (m.type !== UnitType.MINE_PERSONAL && m.type !== UnitType.MINE_TANK)) continue;
                const d = Math.sqrt((m.position.x - unit.position.x) ** 2 + (m.position.y - unit.position.y) ** 2);
                if (d < 260) consider(m.position.x, m.position.y, d);
              }
              for (const o of terrainRef.current) {
                if (!bars(o, unit.team, tickCountRef.current)) continue;
                const d = Math.hypot(o.x - unit.position.x, o.y - unit.position.y);
                if (d < 260) consider(o.x, o.y, d);
              }
              for (const b of terrainRef.current) {
                if (b.type !== 'bridge' || (b.health ?? BRIDGE_HP) >= BRIDGE_HP) continue;
                // Fully broken bridges attract engineers map-wide; partial damage only nearby
                const cap = b.state === 'broken' ? 4000 : 300;
                const d = Math.sqrt((b.x - unit.position.x) ** 2 + (b.y - unit.position.y) ** 2);
                if (d < cap) consider(b.x, b.y, d);
              }
              // Hurt friendly machines: scored by distance weighted by how healthy
              // they still are, so a nearly-dead tank outranks a lightly scratched
              // jeep standing closer.
              for (const m of unitsRef.current) {
                if (m.team !== unit.team || m.id === unit.id || !isMechanical(m.type)) continue;
                if (m.health <= 0 || m.health >= m.maxHealth) continue;
                if (m.buildUntil && simNow() < m.buildUntil) continue;
                const d = Math.sqrt((m.position.x - unit.position.x) ** 2 + (m.position.y - unit.position.y) ** 2);
                if (d < 260) consider(m.position.x, m.position.y, d * (m.health / m.maxHealth));
              }
              if (jobX !== null) { unit.jobX = jobX; unit.jobY = jobY; }
              else { delete unit.jobX; delete unit.jobY; }
            }
            // A C4 order trumps the routine job list — demolition is why he
            // was sent (re-asserted every tick so the search-tick scan above
            // can't reassign him mid-mission)
            if (unit.c4X !== undefined && unit.c4Y !== undefined) {
              unit.jobX = unit.c4X; unit.jobY = unit.c4Y;
            }
            // ...but steer to the job EVERY tick. Steering only on the search tick
            // let the advance stance push him back toward the enemy in between,
            // so he never closed on a job that lay behind him.
            if (unit.jobX !== undefined && unit.jobY !== undefined) {
              const jd = Math.sqrt((unit.jobX - unit.position.x) ** 2 + (unit.jobY - unit.position.y) ** 2);
              if (jd > 45) {
                const a = Math.atan2(unit.jobY - unit.position.y, unit.jobX - unit.position.x);
                moveX = Math.cos(a) * config.speed;
                moveY = Math.sin(a) * config.speed;
              } else {
                moveX = 0; moveY = 0;   // on station: work
                if (unit.c4X !== undefined && unit.c4Y !== undefined) {
                  // On the objective: set the satchel and clear out
                  c4Ref.current.push({ id: simId(), team: unit.team, x: unit.c4X, y: unit.c4Y, fuse: C4_FUSE_TICKS, ownerId: unit.id });
                  pointGun(unit, Math.atan2(unit.c4Y - unit.position.y, unit.c4X - unit.position.x));
                  unit.threwAt = simNow();
                  particlesRef.current.push({ id: generateId(), position: { x: unit.c4X, y: unit.c4Y }, from: { ...unit.position }, life: C4_FUSE_TICKS, color: '#ef4444', size: 1, isSatchel: true });
                  pushEvent('strike', `${teamName(unit.team)} engineer sets a C4 charge!`, unit.team);
                  soundService.playHitSound(unit.c4X);
                  delete unit.c4X; delete unit.c4Y;
                  delete unit.jobX; delete unit.jobY;
                }
              }
              movingToHill = true; // skip cover logic while on the job
            }
          }

          // FLAMETHROWER: charge aggressively at the nearest enemy, no cover
          // and so does everybody on a charge, as long as it is not back the way he came
          if (!movingToHill && (unit.type === UnitType.FLAMETHROWER || onCharge)) {
            const nearby = spatialHash.current.query(unit.position.x, unit.position.y, 220);
            const nearEnemy = choose(nearby, o =>
              o.team !== unit.team && o.type !== UnitType.NAPALM &&
              !(onCharge && ((UNIT_CONFIG[o.type] as any).isFlying || (o.position.x - unit.position.x) * (unit.team === Team.WEST ? 1 : -1) < -20)) &&
              o.type !== UnitType.MINE_PERSONAL && o.type !== UnitType.MINE_TANK ? gap(unit, o) : null);
            if (nearEnemy) {
              const dx = nearEnemy.position.x - unit.position.x;
              const dy = nearEnemy.position.y - unit.position.y;
              const dist = Math.sqrt(dx * dx + dy * dy) || 1;
              const pace = unit.type === UnitType.FLAMETHROWER ? 1.15 : dist > 20 ? 1 : 0; // right in front of him is close enough
              moveX = (dx / dist) * config.speed * pace;
              moveY = (dy / dist) * config.speed * pace;
              movingToHill = true; // skip cover
            }
          }

          // A rocket launcher stands while it fires and while there is somebody to fire at.
          // Whoever has come too close for that it drives away from
          if (unit.type === UnitType.ROCKET_LAUNCHER) {
            const reach = config.range * currentScale, foes = spatialHash.current.query(unit.position.x, unit.position.y, reach).filter(o => o.team !== unit.team && !(UNIT_CONFIG[o.type] as any).isFlying && o.type !== UnitType.NAPALM && o.type !== UnitType.MINE_TANK && o.type !== UnitType.MINE_PERSONAL);
            if (unit.salvo || foes.some(o => gap(unit, o) >= ROCKETS.near)) { moveX = 0; moveY = 0; movingToHill = true; }
            else if (foes.length) { moveX = unit.team === Team.WEST ? -config.speed : config.speed; moveY = 0; movingToHill = true; }
          }
          // ARTILLERY / MORTAR: stop completely when targets are in range
          if (unit.type === UnitType.ARTILLERY || unit.type === UnitType.MORTAR) {
            const artRange = config.range * currentScale;
            const hasArtTarget = spatialHash.current.query(unit.position.x, unit.position.y, artRange)
              .some(o => o.team !== unit.team && o.type !== UnitType.NAPALM);
            if (hasArtTarget) { moveX = 0; moveY = 0; movingToHill = true; }
            else { moveX *= 0.3; } // Slow crawl when no targets yet
          }

          // Hill seeking — forward-biased (don't retreat to hills behind you)
          if (!movingToHill && !bound(unit) && !unit.isOnHill && !unit.isInCover && !unit.post && !unit.escort && hasEnemies && isSearchTick(unit)) {
            const fwdBias = unit.team === Team.WEST ? unit.position.x - 20 : unit.position.x + 20;
            const hill = terrainRef.current.find(t => {
              if (t.type !== 'hill') return false;
              if (Math.sqrt((t.x - unit.position.x) ** 2 + (t.y - unit.position.y) ** 2) > 220) return false;
              // Must be forward or lateral — no retreating for hills
              if (unit.team === Team.WEST ? t.x < fwdBias : t.x > fwdBias) return false;
              return !unitsRef.current.some(o =>
                o.team === unit.team && o.id !== unit.id &&
                Math.sqrt((o.position.x - t.x) ** 2 + (o.position.y - t.y) ** 2) < t.size * 0.6
              );
            });
            if (hill) {
              const a = Math.atan2(hill.y - unit.position.y, hill.x - unit.position.x);
              moveX = Math.cos(a) * config.speed;
              moveY = Math.sin(a) * config.speed;
              movingToHill = true;
            }
          }

          // On-hill behaviour
          if (unit.isOnHill && hasEnemies && !movingToHill) {
            // Sniper digs in on hill if enemies are in range
            if (unit.type === UnitType.SNIPER) {
              const inRange = spatialHash.current.query(unit.position.x, unit.position.y, config.range * currentScale)
                .some(o => o.team !== unit.team);
              if (inRange) { moveX = 0; moveY = 0; movingToHill = true; }
            } else {
              // Slopes cost each class differently — wheels bog down, tracks
              // climb. West doctrine (asymmetric): superior drivetrains shrug
              // off part of the wheeled climb penalty.
              let hillMult = profile.hill;
              if (asymOnRef.current && unit.team === Team.WEST && getMoveClass(unit.type) === 'wheeled') {
                hillMult = 1 - (1 - hillMult) * (1 - WEST_WHEELED_HILL_RELIEF);
              }
              moveX *= hillMult * 0.7; moveY *= hillMult * 0.7;
            }
          } else if (unit.isOnHill) {
            let hillMult = profile.hill;
            if (asymOnRef.current && unit.team === Team.WEST && getMoveClass(unit.type) === 'wheeled') {
              hillMult = 1 - (1 - hillMult) * (1 - WEST_WHEELED_HILL_RELIEF);
            }
            moveX *= hillMult; moveY *= hillMult;
          }

          // Suppression: infantry slows to a near-stop when recently hit
          if (isUnderFire && !isVehicle && !movingToHill && !onCharge) {
            moveX *= 0.22;
            moveY *= 0.22;
          }

          // Cover, and the place behind a tank (fieldcraft.ts). Somebody with an errand,
          // on a hill or on a charge has no time for either; a mortar that has a
          // target sets up behind something near.
          if (isSuppressible(unit.type)) {
            const setUp = unit.type === UnitType.MORTAR && movingToHill && !moveX;
            const called = stance === 'hold' && !toldToStand, fleeing = stance === 'retreat' && !toldToStand;
            if (((movingToHill || unit.isOnHill) && !setUp) || bound(unit) || unit.muster || called || fleeing) {
              if (!(unit.type === UnitType.SNIPER && toldToStand)) breakCover(unit);
            } else {
              const step = shelter(unit, toldToStand || setUp, config.speed * weatherMovePenalty, config.range * currentScale, isUnderFire);
              if (step) {
                moveX = step.x; moveY = step.y;
                const at = unit.post;
                if (at && !unit.isInCover) goal = Math.hypot(at.x - unit.position.x, at.y - unit.position.y);
                if (moveX || moveY) movingToHill = true;
              }
            }
          }

          // Round obstacles rather than grinding into them. Vehicles treat
          // trees, rocks and crates as solid; infantry only has to clear
          // buildings (the rest is cover it wants to reach).
          const steered = steerAroundObstacles(
            unit, moveX, moveY, config.speed, profile.radius, isVehicle, goal
          );
          moveX = steered.x; moveY = steered.y;
          if (movingToHill) toldToStand = false; // he has an errand after all
        }

        // Elbow room. Men open out, wider with an enemy near (fieldcraft.ts); for a
        // vehicle they step aside, never the other way round: three of them used to
        // shove a jeep at eight times its speed and hold it at the edge.
        if (!unit.isInCover && !byHand) {
          const onFoot = isSuppressible(unit.type), mates: Vector2D[] = [];
          const how = toldToStand ? 'stand' : unit.foe && !unit.muster && !quest ? 'fight' : 'march', { sepRadius, sepStr } = profile;
          spatialHash.current.queryCallback(unit.position.x, unit.position.y, onFoot ? ELBOW.fight.r : sepRadius, (other) => {
            if (other.id === unit.id || other.team !== unit.team || (UNIT_CONFIG[other.type] as any).isFlying || (isVehicle && getMoveClass(other.type) === 'foot')) return;
            if (onFoot && isSuppressible(other.type)) { mates.push(other.position); return; }
            if (other.id === unit.escort?.id) return;
            const dx = unit.position.x - other.position.x;
            const dy = unit.position.y - other.position.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < sepRadius && dist > 0.1) {
              const push = (sepRadius - dist) * sepStr;
              moveX += (dx / dist) * push;
              moveY += (dy / dist) * push;
            }
          });
          // On his way to a place of his own he does not dodge the others
          if (mates.length && !unit.post && !unit.escort) { const push = elbow(unit.position, mates, how, config.speed); moveX += push.x; moveY += push.y; }
        }

        // River / Bridge Interactions — supports multiple channels (archipelago)
        if (!unit.isInCover && !config.isFlying && !byHand) {
          // Find the next uncrossed channel: for West, smallest-x channel ahead; for East, largest-x behind
          const channelSegsAtY = terrainRef.current.filter(t =>
            t.type === 'river' && t.width && Math.abs(t.y - unit.position.y) < 18
          );
          // Deduplicate into distinct channels (segments within 100px X are same channel)
          const channels: TerrainObject[] = [];
          for (const seg of channelSegsAtY) {
            if (!channels.some(c => Math.abs(c.x - seg.x) < 100)) channels.push(seg);
          }
          // Pick the relevant channel (first uncrossed in direction of travel)
          // (nobody wades through lava or a chasm, so there the way back needs a bridge as well)
          const gulf = !!channels[0] && (!!channels[0].lava || !!channels[0].chasm);
          // and so does whoever was ordered back, or is on his way with a flag
          const dir = quest ? (quest.x < unit.position.x ? -1 : 1) : gulf ? (moveX < -0.02 ? -1 : 1) : (unit.team === Team.WEST) === (stance !== 'retreat') ? 1 : -1;
          const river = gulf ? channels[0] : dir > 0
            ? channels.filter(c => c.x > unit.position.x - c.width! / 2).sort((a, b) => a.x - b.x)[0] ?? null
            : channels.filter(c => c.x < unit.position.x + c.width! / 2).sort((a, b) => b.x - a.x)[0] ?? null;

          if (river && river.width) {
            const riverLeft = river.x - river.width / 2;
            const riverRight = river.x + river.width / 2;
            // Whoever needs the bridge walks along the bank to it, a little off the
            // water. Taking over only at the water's edge made them tread on the
            // spot: pushed off the bank, out of reach of this rule, back into it.
            const near = (d: number) => unit.position.x + d > riverLeft && unit.position.x - d < riverRight;
            if (near(16)) {
              const onBridge = terrainRef.current.find(b =>
                b.type === 'bridge' && b.state !== 'broken' &&
                Math.abs(unit.position.y - b.y) < (b.height || 30) / 2 &&
                Math.abs(unit.position.x - b.x) < (b.width || 60) / 2 + 10
              );
              if (onBridge) {
                // His flag is seldom straight ahead: over first, along the middle, or he
                // drifts across the edge, is pushed back off the water and starts again
                if (quest && (quest.x - river.x) * dir > 0) {
                  moveX = dir * config.speed * weatherMovePenalty;
                  moveY = Math.max(-1, Math.min(1, (onBridge.y - unit.position.y) * 0.1)) * config.speed * 0.5;
                }
              } else {
                const crossNeeded = (dir > 0 ? unit.position.x < river.x : unit.position.x > river.x) && (!quest || (dir > 0 ? quest.x > river.x : quest.x < river.x));
                if (river.chasm && leaps(unit)) {
                  // Straight on: he jumps where the move is committed
                } else if (crossNeeded && river.frozen && profile.wade > 0) {
                  // Frozen over (Winter): foot units walk straight across the
                  // ice — no bridge detour, but slowed and caught in the open
                  if (near(5)) moveX = dir * config.speed * ICE_CROSS_MULT;
                } else if (crossNeeded) {
                  let nearestBridge: TerrainObject | null = null;
                  let minBridgeDist = 10000;
                  terrainRef.current.forEach(b => {
                    if (b.type === 'bridge' && b.state !== 'broken' && Math.abs(b.x - river.x) < river.width! / 2 + 30) {
                      const d = Math.abs(unit.position.y - b.y);
                      if (d < minBridgeDist) { minBridgeDist = d; nearestBridge = b; }
                    }
                  });
                  if (nearestBridge) {
                    const bridge = nearestBridge as TerrainObject;
                    const dy = bridge.y - unit.position.y;
                    moveY += (dy / Math.abs(dy || 1)) * config.speed * 1.0;
                    if (Math.abs(dy) > 10) {
                      moveX = 0;
                      if (Math.abs(unit.position.x - river.x) < river.width! / 2 + 10)
                        moveX = -dir * 1.5;
                    } else {
                      moveX = dir * config.speed;
                    }
                  } else if (!near(5)) {
                    // Not at the water yet, and no bridge to go to
                  } else if (profile.wade > 0 && !river.lava) {
                    // Foot units ford the channel — slow, exposed, but they get across
                    moveX = dir * config.speed * profile.wade;
                  } else {
                    // No crossing for wheels or tracks: pull back onto the bank
                    // and stage on the nearest downed bridge, so the column
                    // waits in a queue an engineer can reach instead of piling
                    // nose-first into the water.
                    let staging: TerrainObject | null = null;
                    let stagingDist = 10000;
                    terrainRef.current.forEach(b => {
                      if (b.type !== 'bridge' || Math.abs(b.x - river.x) > river.width! / 2 + 30) return;
                      const d = Math.abs(unit.position.y - b.y);
                      if (d < stagingDist) { stagingDist = d; staging = b; }
                    });
                    moveX = -dir * config.speed * 0.5; // reverse out of the ford
                    if (staging) {
                      const dy = (staging as TerrainObject).y - unit.position.y;
                      moveY += Math.sign(dy) * Math.min(config.speed, Math.abs(dy) * 0.08);
                    }
                  }
                }
              }
            }
          }
        }

        if (rallyOn[unit.team] || (unit.freshUntil ?? 0) > simNow()) { moveX *= RALLY_SPEED_MULT; moveY *= RALLY_SPEED_MULT; } // rally surge
        // Overdrive sprint rides the same commit point as the rally surge —
        // the branches above recompute speed and would walk out from under it
        if (unit.type === UnitType.TANK && (unit.abilityUntil ?? 0) > tickCountRef.current) {
          moveX *= OVERDRIVE_SPEED_MULT; moveY *= OVERDRIVE_SPEED_MULT;
        }
        if (onCharge) { moveX *= CHARGE.speed; moveY *= CHARGE.speed; }
        if (unit.banner) { moveX *= CTF.pace; moveY *= CTF.pace; }
        // Doctrine speed delta (asymmetric mode) — same commit point as rally
        if (unit.speedMult) { moveX *= unit.speedMult; moveY *= unit.speedMult; }
        const { speed: quicker } = gainOf(unit.team, unit.type);
        if (quicker !== 1) { moveX *= quicker; moveY *= quicker; }
        if (!config.isFlying) { // Blitz Orders, Supply Shortage, Worn Boots
          const k = cardModsRef.current[unit.team].groundSpeed * (isVehicle ? cardModsRef.current[unit.team].machineSpeed : cardModsRef.current[unit.team].footSpeed);
          if (k !== 1) { moveX *= k; moveY *= k; }
        }
        if (lowGravity && !config.isFlying) { const k = STRIDE[moveClass]; moveX *= k; moveY *= k; }
        // Cratered ground: wheels and tracks wallow crossing a shell hole
        if (getMoveClass(unit.type) !== 'foot' && cratersRef.current.length > 0) {
          for (const cr of cratersRef.current) {
            if (Math.abs(cr.x - unit.position.x) < cr.size && Math.abs(cr.y - unit.position.y) < cr.size) {
              moveX *= CRATER_SLOW; moveY *= CRATER_SLOW;
              break;
            }
          }
        }

        // Level crossing: wait for the train to pass, and get off the rails if
        // it is about to run you over
        if (trainRef.current && railRef.current && !config.isFlying && !byHand && config.speed > 0) {
          const dx = railX(railRef.current, unit.position.y) - unit.position.x, off = Math.abs(dx);
          const clear = CRUSH_HALF + 5 + (profile.radius ?? 6);
          if (off < clear + 16 && ticksUntil(trainRef.current, unit.position.y) < TRAIN_WARN_TICKS) {
            if (off < clear) {
              let side = -(Math.sign(dx) || 1);
              // A wall on the side he is on (a ship, a house): over the rails, then
              const { x, y } = unit.position, body = profile.radius * 0.7;
              if (terrainRef.current.some(o => o.type === 'building' && o.state !== 'burnt' && Math.abs(o.y - y) < halfD(o) + body && (o.x - x) * side > 0 && Math.abs(o.x - x - dx) < halfW(o) + clear + body)) side = -side;
              moveX = side * Math.max(0.7, config.speed) * 1.3; moveY *= 0.3;
            } else if (moveX * dx > 0) {
              moveX = 0; moveY = 0; toldToStand = true;
            }
          }
        }

        // The computer's units heed a warning, as many of them as its difficulty
        // has wits. A player's do what they are told.
        if (forceRef.current && !config.isFlying && !byHand && config.speed > 0 && cpuRef.current.teams.includes(unit.team) && _uid / 1000 < CPU_DIFFICULTY[cpuRef.current.difficulty].counterSmart) {
          const dir = unit.team === Team.WEST ? 1 : -1, way = heed(forceRef.current, tickCountRef.current, unit.position.x, unit.position.y, dir, isMechanical(unit.type) && inShade(shades, unit.position.x, unit.position.y));
          if (way === 'stand') { moveX = 0; moveY = 0; toldToStand = true; }
          else if (way === 'back') moveX = -dir * config.speed * weatherMovePenalty;
        }
        // Nobody stays in a fire, whatever his orders: he steps out of the heat
        if (firesRef.current.length && !byHand && isSuppressible(unit.type)) {
          for (const f of firesRef.current) {
            const dx = unit.position.x - f.x, dy = unit.position.y - f.y, d = Math.hypot(dx, dy) || 1;
            if (d < HEAT + 5) { moveX += (dx / d) * config.speed * 1.1; moveY += (dy / d) * config.speed * 1.1; unit.isInCover = false; }
          }
        }
        // Up to the neck in snow, or the engine dead in a solar flare
        // or a track shot off: that one still shoots
        const buried = (!!unit.downUntil && simNow() < unit.downUntil) || (!!unit.lamedUntil && simNow() < unit.lamedUntil);
        if (buried) { moveX = 0; moveY = 0; toldToStand = true; if (unit.vel) { unit.vel.x = 0; unit.vel.y = 0; } }

        // Inertia: a tank leans into a turn, a soldier just turns. Smoothing the
        // heading also kills the tick-to-tick jitter that let a vehicle vibrate
        // in place against an obstacle instead of driving clear of it.
        const intentX = moveX, intentY = moveY;
        const intentMag = Math.hypot(intentX, intentY);
        if (!config.isFlying || byHand) {
          const vel = unit.vel || (unit.vel = { x: 0, y: 0 });
          const steer = config.isFlying ? 0.08 : profile.steer; // an aircraft drifts
          vel.x += (moveX - vel.x) * steer;
          vel.y += (moveY - vel.y) * steer;
          if (Math.abs(vel.x) < 0.005) vel.x = 0;
          if (Math.abs(vel.y) < 0.005) vel.y = 0;
          moveX = vel.x; moveY = vel.y;
        }

        // Suppression bites at the point movement is COMMITTED: the branches above
        // (job-seeking, hill-climbing, fleeing) each recompute moveX/moveY from
        // config.speed and would otherwise walk straight out from under it.
        if (suppressed) { moveX *= SUPPRESSION_SPEED_MULT; moveY *= SUPPRESSION_SPEED_MULT; }

        // By hand there is no steering round things, so the ground itself says no
        if (byHand && !config.isFlying) {
          const { x, y } = unit.position;
          const water = (px: number, py: number) => {
            const r = terrainRef.current.find(t => t.type === 'river' && !!t.width && Math.abs(t.y - py) <= 11 && Math.abs(t.x - px) < t.width / 2);
            return r && !terrainRef.current.some(b => b.type === 'bridge' && b.state !== 'broken' && Math.abs(py - b.y) < (b.height || 30) / 2 && Math.abs(px - b.x) < (b.width || 60) / 2 + 10) ? r : null;
          };
          const wet = water(x, y);
          if (profile.wade > 0) {
            if (wet) { const drag = wet.frozen ? ICE_CROSS_MULT : profile.wade; moveX *= drag; moveY *= drag; }
          } else if (!wet) { // wheels and tracks stop at the bank, and slide along it
            if (water(x + moveX, y)) { moveX = 0; unit.vel!.x = 0; }
            if (water(x + moveX, y + moveY)) { moveY = 0; unit.vel!.y = 0; }
          }
          if (isVehicle) {
            for (const o of terrainRef.current) {
              if (o.type !== 'rock' && o.type !== 'wreck' && !(o.type === 'tree' && moveClass === 'wheeled' && o.state !== 'broken')) continue;
              const dx = x + moveX - o.x, dy = y + moveY - o.y, d = Math.hypot(dx, dy) || 1, clear = obstacleRadius(o) * 0.7 + profile.radius * 0.5;
              if (d < clear) { moveX += (dx / d) * (clear - d); moveY += (dy / d) * (clear - d); }
            }
          }
        }

        // Nobody walks into lava or off an edge, whoever pushes them and whoever is at
        // the wheel. A man with somewhere to go takes a chasm in one leap.
        if (gulfRef.current.length && !config.isFlying) {
          const way = moveX > 0 ? 1 : -1, onward = quest ? Math.sign(quest.x - unit.position.x) : (unit.team === Team.WEST ? 1 : -1) * ((unit.orders ?? stancesRef.current[unit.team]) === 'retreat' ? -1 : 1);
          if (gulfRef.current[0].chasm && leaps(unit) && Math.abs(moveX) > 0.1 && !toldToStand && (byHand || way === onward) && inGulf(unit.position.x + moveX, unit.position.y + moveY)) {
            jump(unit, way);
            return;
          }
          if (inGulf(unit.position.x, unit.position.y)) { moveX *= LAVA_DRAG; moveY *= LAVA_DRAG; }
          else if (inGulf(unit.position.x + moveX, unit.position.y)) { moveX = 0; if (unit.vel) unit.vel.x = 0; }
          if (!inGulf(unit.position.x, unit.position.y) && inGulf(unit.position.x + moveX, unit.position.y + moveY)) { moveY = 0; if (unit.vel) unit.vel.y = 0; }
        }
        // Tank obstacles hold the enemy's hulls: what is left of the move is along them,
        // and whatever he puts into them wears them down
        let pushing = false;
        if (isVehicle && (moveX || moveY)) {
          const s = shoulder(unit.position, { x: moveX, y: moveY }, profile.radius * 0.6, terrainRef.current, unit.team, tickCountRef.current);
          if (s.against.length) {
            pushing = true; moveX = s.move.x; moveY = s.move.y;
            const o = s.against[0], n = pushOf(unit.type, moveClass, unit.colossus);
            wearDown(o, n);
            if (Math.random() < 0.3) particlesRef.current.push({ id: generateId(), position: { x: o.x + (Math.random() - 0.5) * 6, y: o.y + (Math.random() - 0.5) * 6 }, velocity: { x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.2 }, drag: 0.9, life: 12, color: o.owner === Team.EAST ? '#d6d3d1' : '#fbbf24', size: 1.5 + Math.random() * 1.5, alt: 4 + Math.random() * 5, altVel: 0.5 });
            if (tickCountRef.current % 30 === 0) soundService.playHitSound(o.x);
          }
        }
        unit.position.x += moveX; unit.position.y += moveY;
        keepOnField(unit);

        // Sniper camouflage builds while he is motionless under 'hold' in
        // forest cover, and cannot rebuild inside the reveal window after a
        // shot. Read where movement is COMMITTED — same lesson as suppression.
        if (unit.type === UnitType.SNIPER) {
          const still = Math.abs(moveX) + Math.abs(moveY) < 0.01;
          const holding = (unit.orders ?? stancesRef.current[unit.team]) === 'hold';
          if (still && holding && unit.isInCover && unit.coverType === 'tree' &&
              tickCountRef.current >= (unit.camoRevealAt ?? 0)) {
            unit.camoTicks = (unit.camoTicks ?? 0) + 1;
            // Ordered to stay: the cover dwell timer doesn't run out from under
            // the ghillie while he holds (it resumes when the order changes)
            unit.coverEnterTime = simNow();
          } else {
            unit.camoTicks = 0;
          }
          unit.camouflaged = (unit.camoTicks ?? 0) >= CAMO_DELAY_TICKS;
        }

        // Stuck watchdog: a unit that wants to move but has gained no ground for
        // a second is wedged — a building corner, a scrum of friendlies, a prop.
        // Flip the side it's committed to and shoulder it sideways until it's
        // free; vehicles simply crush whatever debris is pinning them.
        if (!config.isFlying) {
          // Sideways drift and elbow room are not travel: a tank ordered to
          // stand used to count as wedged and got shouldered off its post.
          const wantsToMove = intentMag > 0.08 && !toldToStand && !pushing; // against an obstacle he is at work, not stuck
          if ((tickCountRef.current + unit.id.charCodeAt(0)) % STUCK_SAMPLE_TICKS === 0) {
            const prev = unit.lastProgressPos;
            if (!wantsToMove) {
              unit.stuckSamples = 0;
            } else if (prev) {
              const gained = Math.hypot(unit.position.x - prev.x, unit.position.y - prev.y);
              if (gained < STUCK_MIN_PROGRESS) {
                unit.stuckSamples = (unit.stuckSamples || 0) + 1;
                if (unit.stuckSamples >= STUCK_ESCALATE) {
                  // Whichever way we were going round isn't working — take the
                  // other side, and hold it long enough to actually get there.
                  unit.avoidDir = -(unit.avoidDir ?? 1);
                  unit.avoidId = undefined;
                  unit.avoidUntil = time + AVOID_COMMIT_MS * 2;
                }
              } else {
                unit.stuckSamples = 0;
              }
            }
            unit.lastProgressPos = { x: unit.position.x, y: unit.position.y };
          }

          if (wantsToMove && (unit.stuckSamples || 0) >= STUCK_ESCALATE) {
            const side = unit.avoidDir ?? 1; // stable for the whole sample window
            const iX = intentX / intentMag, iY = intentY / intentMag;
            const shove = Math.min(1.2, 0.45 + 0.2 * ((unit.stuckSamples || 0) - STUCK_ESCALATE));
            const sx = unit.position.x - iY * side * shove, sy = unit.position.y + iX * side * shove;
            if (!inGulf(sx, sy)) { unit.position.x = sx; unit.position.y = sy; }
            keepOnField(unit);
            if (isVehicle) {
              terrainRef.current.forEach(p => {
                if ((p.type !== 'crate' && p.type !== 'barrel') || p.state === 'broken') return;
                if (Math.hypot(p.x - unit.position.x, p.y - unit.position.y) < profile.radius + p.size + 6) breakProp(p);
              });
            }
          }
        }

        // Dust trail behind moving vehicles
        if (isVehicle && (Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05) && Math.random() < 0.18) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: unit.position.x - Math.sign(moveX || 1) * 20, y: unit.position.y + (Math.random() - 0.5) * 12 },
            velocity: { x: -moveX * 0.4, y: -moveY * 0.4 },
            drag: 0.9,
            life: 20 + Math.random() * 10,
            color: '#a8a29e',
            size: 3 + Math.random() * 3,
            alt: 2 + Math.random() * 4,
            altVel: 0.25
          });
        }

        if (isVehicle && (Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05)) {
          // Heavy wheels crush crates and set off barrels
          if (isSearchTick(unit)) {
            terrainRef.current.forEach(p => {
              if ((p.type !== 'crate' && p.type !== 'barrel') || p.state === 'broken') return;
              if (Math.abs(p.x - unit.position.x) < unit.width * 0.6 + p.size &&
                  Math.abs(p.y - unit.position.y) < unit.height * 0.6 + p.size) breakProp(p);
            });
          }
        }

        // Hard building collision — push unit out of any building it overlaps
        if (!config.isFlying) {
          terrainRef.current.forEach(bld => {
            if (bld.type !== 'building') return;
            const hw = ((bld.width || bld.size * 2.6) / 2) + 6;
            const hd = ((bld.height || bld.size * 2.0) / 2) + 6;
            const dx = unit.position.x - bld.x;
            const dy = unit.position.y - bld.y;
            if (Math.abs(dx) < hw && Math.abs(dy) < hd) {
              const overlapX = hw - Math.abs(dx);
              const overlapY = hd - Math.abs(dy);
              if (overlapX < overlapY) {
                unit.position.x += Math.sign(dx || 1) * overlapX;
              } else {
                unit.position.y += Math.sign(dy || 1) * overlapY;
              }
            }
          });
        }
      }

      // The driver's sights: who is in them, whether or not the gun is loaded
      let sights: { range: number; mark: Unit | null } | null = null;
      if (byHand) {
        unit.aim = helm.aim / 1000;
        if (HAND_AIMED.has(unit.type)) {
          const seen = sky === 'fog' ? 0.45 : sky === 'storm' ? 0.70 : 1.0;
          const reach = config.range * lobReach(unit.type) * (unit.isOnHill ? HILL_RANGE_BONUS : 1) * currentScale * seen * HAND_RANGE;
          const lobbed = INDIRECT.has(unit.type);
          const highShot = !lobbed && (isSuppressible(unit.type) || config.isFlying);
          sights = { range: reach, mark: markOf(unit, helm, reach, lobbed, unitsRef.current, o => (highShot || !(UNIT_CONFIG[o.type] as any).isFlying) && !smokeBlocked(unit, o)) };
        }
        markRef.current[unit.team] = sights?.mark?.id ?? null;
      }

      // The launcher on a Mammoth's roof has a clock and eyes of its own
      if (unit.type === UnitType.MAMMOTH && tickCountRef.current >= (unit.podAt ?? 0) && !(unit.downUntil && simNow() < unit.downUntil)) {
        const reach = MAMMOTH_POD.range * (unit.isOnHill ? HILL_RANGE_BONUS : 1) * currentScale * (sky === 'fog' ? 0.45 : sky === 'storm' ? 0.70 : 1.0), mark = skyMark(unit, reach);
        if (mark) {
          launch(unit, mark, MAMMOTH_POD.damage * punchOf(unit), reach);
          unit.podAt = tickCountRef.current + (unit.podSecond ? Math.round(MAMMOTH_POD.every * paceOf(unit)) : MAMMOTH_POD.pair);
          unit.podSecond = !unit.podSecond;
        }
      }

      if (unit.salvo && tickCountRef.current >= unit.salvo.next && !(unit.downUntil && simNow() < unit.downUntil)) sendRocket(unit);

      // A bunker under construction is a building site, not a gun position
      if (!isDescent && unit.attackCooldown <= 0 && !unit.buildUntil && !(unit.downUntil && simNow() < unit.downUntil)) {
        // Water Penalty Check
        // Re-find river (efficient enough as terrain array is small).
        // A frozen channel (Winter) is walked, not waded — no range penalty;
        // the ice's cost is being caught in the open with no cover.
        const inWater = !config.isFlying && terrainRef.current.some(r => {
          if (r.type !== 'river' || !r.width || r.frozen || r.chasm || Math.abs(r.y - unit.position.y) > 18) return false;
          if (unit.position.x < r.x - r.width / 2 || unit.position.x > r.x + r.width / 2) return false;
          return !terrainRef.current.some(b =>
            b.type === 'bridge' && b.state !== 'broken' &&
            Math.abs(unit.position.y - b.y) < (b.height || 30) / 2 &&
            Math.abs(unit.position.x - b.x) < (b.width || 60) / 2 + 10
          );
        });

        const fogPenalty = sky === 'fog' ? 0.45 : sky === 'storm' ? 0.70 : 1.0;
        const range = (unit.isOnHill ? config.range * HILL_RANGE_BONUS : (inWater ? config.range * 0.4 : config.range)) * currentScale * fogPenalty * lobReach(unit.type);
        // Each soldier manning the bunker adds a gun in a slit — capped, so
        // stuffing the whole army in there buys nothing past the fourth man.
        const manned = Math.min(unit.garrison || 0, BUNKER_GARRISON_MAX);
        const vetMult = punchOf(unit) * (1 + BUNKER_GARRISON_DAMAGE * manned);
        const vetReload = paceOf(unit) * (1 - BUNKER_GARRISON_RELOAD * manned);

        if (sights) {
          const { mark, range: reach } = sights;
          const sprinting = unit.type === UnitType.TANK && (unit.abilityUntil ?? 0) > tickCountRef.current;
          if (helm.fire && !sprinting) {
            showYourself(unit);
            const dist = mark ? Math.hypot(mark.position.x - unit.position.x, mark.position.y - unit.position.y) : INDIRECT.has(unit.type) ? Math.max(30, Math.min(helm.reach, reach)) : reach;
            const a = mark ? Math.atan2(mark.position.y - unit.position.y, mark.position.x - unit.position.x) : helm.aim / 1000;
            discharge(unit, a + spreadAtRange(unit.type, dist, reach, srand()) * 0.35, dist, !!mark && !!(UNIT_CONFIG[mark.type] as any).isFlying, reach, vetMult, vetReload * HAND_RELOAD);
          }
        } else if (unit.type === UnitType.ANTI_AIR) {
          const mark = skyMark(unit, range);
          if (mark) {
            launch(unit, mark, config.damage * vetMult, range);
            unit.attackCooldown = Math.round(config.attackSpeed * vetReload);
          } else {
              // Sky's clear — depress the guns and rake enemy infantry. Flak
              // shreds soft targets but can't punch armour, and on the ground it
              // reaches far less than into the air, so it's a useful second job
              // (never a wasted buy against a foe with no aircraft), not a
              // super-soldier that outclasses dedicated ground units.
              const groundRange = Math.min(range, 190 * currentScale * fogPenalty);
              let gt: Unit | null = null, gd = groundRange;
              spatialHash.current.queryCallback(unit.position.x, unit.position.y, groundRange, o => {
                if (o.team === unit.team || o.health <= 0) return;
                if ((UNIT_CONFIG[o.type] as any).isFlying || isMechanical(o.type)) return; // infantry only
                if (o.type === UnitType.NAPALM || o.type === UnitType.MINE_PERSONAL || o.type === UnitType.MINE_TANK) return;
                if (smokeBlocked(unit, o)) return;
                const d = Math.hypot(o.position.x - unit.position.x, o.position.y - unit.position.y);
                if (d < gd) { gd = d; gt = o; }
              });
              if (gt) {
                const t = gt as Unit;
                const a = Math.atan2(t.position.y - unit.position.y, t.position.x - unit.position.x) + spreadAtRange(unit.type, gd, groundRange, srand());
                projectilesRef.current.push({ id: simId(), team: unit.team, position: { ...unit.position }, velocity: { x: Math.cos(a) * roundSpeed(unit.type), y: Math.sin(a) * roundSpeed(unit.type) }, damage: config.damage * vetMult * 0.5, maxRange: groundRange, distanceTraveled: 0, targetType: 'ground', sourceType: unit.type, sourceUnitId: unit.id });
                unit.attackCooldown = Math.round(config.attackSpeed * vetReload);
                unit.aimFar = gd; unit.aimUp = undefined;
                fireFx(unit, a); soundService.playRifleShot(unit.position.x);
              }
          }
        } else {
          // Standard Targeting (Ground)
          // Optimized Targeting
          const inReach = spatialHash.current.query(unit.position.x, unit.position.y, range);
          const potentialTargets = unit.type === UnitType.ROCKET_LAUNCHER ? inReach.filter(o => gap(unit, o) >= ROCKETS.near) : inReach;

          let target = null;

          if (unit.type === UnitType.TRANSPORT) {
            // Unarmed — just drives
          } else if (unit.type === UnitType.FLAMETHROWER) {
            // AoE instant fire — damages all enemies in short range, ignores cover
            const victims = spatialHash.current.query(unit.position.x, unit.position.y, range);
            let fired = false;
            let nearest = Infinity;
            const jet = { x: 0, y: 0 }; // whom it is drawn at: the nearest thing it reaches
            victims.forEach(v => {
              if (v.team !== unit.team && v.type !== UnitType.NAPALM && v.type !== UnitType.MINE_PERSONAL && v.type !== UnitType.MINE_TANK) {
                const dist = Math.sqrt((v.position.x - unit.position.x) ** 2 + (v.position.y - unit.position.y) ** 2);
                if (dist < range && !(UNIT_CONFIG[v.type] as any).isFlying) { // it does not reach the sky
                  v.health -= config.damage * vetMult;
                  v.lastHitTime = simNow();
                  v.lastAttackerId = unit.id;
                  fired = true;
                  if (dist < nearest) { nearest = dist; jet.x = v.position.x; jet.y = v.position.y; }
                  for (let fp = 0; fp < 3; fp++) {
                    particlesRef.current.push({
                      id: generateId(),
                      position: { x: v.position.x + (Math.random() - 0.5) * 12, y: v.position.y + (Math.random() - 0.5) * 8 },
                      velocity: { x: (Math.random() - 0.5) * 2, y: -Math.random() * 1.8 },
                      drag: 0.88,
                      life: 16 + Math.random() * 10,
                      color: Math.random() > 0.4 ? '#f97316' : '#fbbf24',
                      size: 3 + Math.random() * 5
                    });
                  }
                }
              }
            });
            // The jet sets the wood alight that they stand in, and the fuel
            if (fired) for (const o of terrainRef.current) {
              if ((o.type !== 'tree' && o.type !== 'bush' && o.type !== 'barrel') || Math.hypot(o.x - jet.x, o.y - jet.y) > 26 || fireRngRef.current!() > 0.12) continue;
              if (o.type === 'barrel') breakProp(o); else ignite(o);
            }
            // The same cover-ignoring flame licks any manned enemy house it's up
            // against — the cheap, close-up way to burn a garrison out (the
            // airstrike is the standoff version). A strongpoint is no shelter from
            // fire pouring through the windows.
            terrainRef.current.forEach(b => {
              if (b.type !== 'building' || !b.occupiable || b.state === 'burnt') return;
              if (b.occupant == null || b.occupant === unit.team) return;
              const bw = (b.width || b.size * 2.6) / 2, bh = (b.height || b.size * 2.0) / 2;
              const dx = Math.max(Math.abs(unit.position.x - b.x) - bw, 0);
              const dy = Math.max(Math.abs(unit.position.y - b.y) - bh, 0);
              if (Math.hypot(dx, dy) < range) {
                b.health = (b.health ?? 0) - config.damage * vetMult * 1.5; // fire eats structure fast
                fired = true;
                if (nearest === Infinity) { jet.x = b.x; jet.y = b.y; }
                for (let fp = 0; fp < 2; fp++) particlesRef.current.push({
                  id: generateId(),
                  position: { x: b.x + (Math.random() - 0.5) * bw, y: b.y + (Math.random() - 0.5) * bh },
                  velocity: { x: (Math.random() - 0.5) * 1.2, y: -Math.random() * 1.4 },
                  drag: 0.9, life: 18 + Math.random() * 10,
                  color: Math.random() > 0.4 ? '#f97316' : '#fbbf24', size: 4 + Math.random() * 4,
                  alt: 4 + Math.random() * 8, altVel: 0.5,
                });
              }
            });
            if (fired) { pointGun(unit, Math.atan2(jet.y - unit.position.y, jet.x - unit.position.x)); unit.aimFar = Math.hypot(jet.x - unit.position.x, jet.y - unit.position.y); soundService.playFlameSound(unit.position.x); unit.attackCooldown = Math.round(config.attackSpeed * vetReload); }
          } else if (unit.type === UnitType.ENGINEER) {
            // Defuse the nearest enemy mine in detection range (mines don't trigger on engineers)
            const mine = unitsRef.current.find(m =>
              m.team !== unit.team &&
              (m.type === UnitType.MINE_PERSONAL || m.type === UnitType.MINE_TANK) &&
              Math.sqrt((m.position.x - unit.position.x) ** 2 + (m.position.y - unit.position.y) ** 2) < range
            );
            const steel = mine ? undefined : terrainRef.current.find(o => bars(o, unit.team, tickCountRef.current) && Math.hypot(o.x - unit.position.x, o.y - unit.position.y) < OBSTACLES.torch);
            if (mine) {
              mine.health = 0; // removed without detonating
              atWork(unit, 'mine', mine.position);
              // Out of the ground it comes
              particlesRef.current.push({ id: generateId(), position: { ...mine.position }, velocity: { x: 0.3, y: 0.1 }, life: 40, color: '#23251f', size: 2.3, alt: 1.5, altVel: 1.15, fall: 0.06 });
              soundService.playHitSound(mine.position.x);
              for (let dp = 0; dp < 6; dp++) {
                particlesRef.current.push({
                  id: generateId(),
                  position: { x: mine.position.x + (Math.random() - 0.5) * 10, y: mine.position.y + (Math.random() - 0.5) * 10 },
                  velocity: { x: (Math.random() - 0.5) * 1.2, y: -Math.random() * 1.2 },
                  drag: 0.9,
                  life: 22,
                  color: '#4ade80',
                  size: 3 + Math.random() * 2
                });
              }
              unit.attackCooldown = config.attackSpeed;
            } else if (steel) {
              // A tank obstacle of theirs: he cuts it up, which takes him a few goes
              atWork(unit, 'weld', steel, 7);
              wearDown(steel, OBSTACLES.cut * gainOf(unit.team, unit.type).work);
              for (let s = 0; s < 5; s++) particlesRef.current.push({ id: generateId(), position: { x: steel.x + (Math.random() - 0.5) * 6, y: steel.y + (Math.random() - 0.5) * 5 }, velocity: { x: (Math.random() - 0.5) * 1.5, y: -Math.random() * 1.1 }, drag: 0.9, life: 20, color: '#fbbf24', size: 1.8 + Math.random() * 1.6, alt: 5, altVel: 0.35 });
              soundService.playHealSound(unit.position.x);
              unit.attackCooldown = config.attackSpeed;
            } else {
              // No mine in range: repair a damaged/broken bridge instead
              const bridge = terrainRef.current.find(b =>
                b.type === 'bridge' && (b.health ?? BRIDGE_HP) < BRIDGE_HP &&
                Math.sqrt((b.x - unit.position.x) ** 2 + (b.y - unit.position.y) ** 2) < range
              );
              if (bridge) {
                bridge.health = Math.min(BRIDGE_HP, (bridge.health ?? 0) + 55 * gainOf(unit.team, unit.type).work);
                atWork(unit, 'mend', bridge, 22);
                if (bridge.health >= BRIDGE_HP * 0.5 && bridge.state === 'broken') {
                  bridge.state = 'normal'; // usable again at half integrity
                  pushEvent('bridge', `${teamName(unit.team)} engineer repaired the bridge`, unit.team);
                  soundService.playSpawnSound(unit.team === Team.EAST, bridge.x);
                }
                particlesRef.current.push({
                  id: generateId(),
                  position: { x: bridge.x + (Math.random() - 0.5) * 20, y: bridge.y + (Math.random() - 0.5) * 14 },
                  velocity: { x: 0, y: 0 },
                  life: 18,
                  color: '#fbbf24',
                  size: 4,
                  alt: 4, altVel: 0.4
                });
                unit.attackCooldown = Math.round(config.attackSpeed * 0.5);
              } else {
                // No mine, no broken bridge: patch up the most badly damaged
                // machine alongside him. A bunker still curing its build HP is
                // not "damaged" — leave that to the build cure.
                const wrecks = spatialHash.current.query(unit.position.x, unit.position.y, ENGINEER_REPAIR_RANGE)
                  .filter(m => m.team === unit.team && m.id !== unit.id && isMechanical(m.type) &&
                    m.health > 0 && m.health < m.maxHealth &&
                    !(m.buildUntil && simNow() < m.buildUntil) &&
                    Math.sqrt((m.position.x - unit.position.x) ** 2 + (m.position.y - unit.position.y) ** 2) < ENGINEER_REPAIR_RANGE);
                if (wrecks.length > 0) {
                  const patient = wrecks.find(m => (m.lamedUntil ?? 0) > simNow()) ?? wrecks.reduce((a, b) => (a.health / a.maxHealth) < (b.health / b.maxHealth) ? a : b);
                  if ((patient.lamedUntil ?? 0) > simNow()) patient.lamedUntil = simNow(); // track back on
                  patient.health = Math.min(patient.maxHealth, patient.health + ENGINEER_REPAIR * gainOf(unit.team, unit.type).work);
                  atWork(unit, 'weld', patient.position, (UNIT_CONFIG[patient.type] as any).width * 0.55);
                  // Welding sparks, so a repair reads at a glance
                  for (let s = 0; s < 3; s++) {
                    particlesRef.current.push({
                      id: generateId(),
                      position: { x: patient.position.x + (Math.random() - 0.5) * 14, y: patient.position.y + (Math.random() - 0.5) * 10 },
                      velocity: { x: (Math.random() - 0.5) * 1.4, y: -Math.random() * 1.1 },
                      drag: 0.9,
                      life: 20,
                      color: '#fbbf24',
                      size: 2 + Math.random() * 2,
                      alt: 5, altVel: 0.35,
                    });
                  }
                  soundService.playHealSound(unit.position.x);
                  unit.attackCooldown = config.attackSpeed;
                }
              }
            }
          } else if (unit.type === UnitType.MEDIC) {
            // Heal nearest low-HP friendly instead of attacking
            const friends = spatialHash.current.query(unit.position.x, unit.position.y, range)
              .filter(f => f.team === unit.team && f.id !== unit.id && f.health < f.maxHealth);
            if (friends.length > 0) {
              const healTarget = friends.reduce((a, b) => (a.health / a.maxHealth) < (b.health / b.maxHealth) ? a : b);
              const healAmount = ((config as any).healAmount || 8) * gainOf(unit.team, unit.type).work;
              healTarget.health = Math.min(healTarget.maxHealth, healTarget.health + healAmount);
              // The dressing flies over to him, and there it does him good
              const { x: hx, y: hy } = healTarget.position, dx = hx - unit.position.x, dy = hy - unit.position.y, far = Math.hypot(dx, dy), n = Math.max(9, Math.round(far / 2.6));
              if (!unit.byHand) pointGun(unit, Math.atan2(dy, dx));
              particlesRef.current.push({ id: generateId(), position: { ...unit.position }, velocity: { x: dx / n, y: dy / n }, life: n, color: '#f4f6f0', size: 0.95, alt: 12, altVel: 0.035 * n, fall: 0.07 });
              for (let k = 0; k < 2; k++) particlesRef.current.push({
                id: generateId(), position: { x: hx + (Math.random() - 0.5) * 11, y: hy + (Math.random() - 0.5) * 5 },
                velocity: { x: (Math.random() - 0.5) * 0.12, y: 0 }, life: 34 + Math.random() * 14, color: '#4ade80', size: 1.6 + Math.random() * 1.1, alt: 13 + k * 4, altVel: 0.24, isCross: true,
              });
              soundService.playHealSound(unit.position.x);
              unit.attackCooldown = config.attackSpeed;
            }
          } else if (unit.type === UnitType.TESLA) {
            // Tesla coil — infantry only, and its bolt FORKS. One shot arcs from
            // the nearest man through a knot of his neighbours, each jump weaker
            // than the last (TESLA_CHAIN_FALLOFF), so a single coil clears a
            // squad instead of dumping its whole charge into one 20-HP rifleman
            // (the old 5-round burst overkilled him five times and never touched
            // the mob beside him). No fallback — it ignores vehicles entirely.
            // Everybody on foot, that is: the flamethrower at the coil's feet and the
            // mortar behind the hill used to be left alone, because they were
            // not on a list of four.
            const isZappable = (o: Unit) => TRANSPORTABLE.has(o.type);
            const primary = choose(potentialTargets, o => {
              const d = gap(unit, o);
              return o.team !== unit.team && isZappable(o) && d < range && !smokeBlocked(unit, o) ? d : null;
            });

            if (primary) {
              soundService.playZapSound(unit.position.x);
              const zapped = new Set<string>([primary.id]);
              let from = { ...unit.position }, high = 30; // from the crown of the coil, then from man to man
              pointGun(unit, Math.atan2(primary.position.y - unit.position.y, primary.position.x - unit.position.x));
              let link: Unit | undefined = primary;
              let dmg = config.damage * vetMult;   // primary bolt; each jump falls off
              const rain = weatherRef.current === 'rain' || (weatherRef.current === 'storm' && flammable);

              for (let hop = 0, most = TESLA_CHAIN_MAX; hop < most && link; hop++) {
                const wading = !!wetAt(link.position.x, link.position.y); // water carries it
                if (wading) most = WET_BOLT.hops;
                link.health -= dmg * (wading ? WET_BOLT.harder : 1);
                link.lastHitTime = simNow();
                link.lastAttackerId = unit.id;

                // Arc segment from the previous node to this man (a beam particle
                // per link renders the whole zig-zag chain).
                particlesRef.current.push({
                  id: generateId(),
                  position: { ...from },
                  velocity: { x: 0, y: 0 },
                  life: 12,
                  color: '#7dd3fc',
                  size: hop ? 1 : 1.7,
                  targetPos: { x: link.position.x, y: link.position.y },
                  alt: high, altTo: 8,
                });
                high = 8;
                // Sparks where it strikes
                for (let k = 0; k < 6; k++) particlesRef.current.push({
                  id: generateId(), position: { ...link.position }, velocity: { x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.2 }, life: 12 + Math.random() * 12,
                  color: k % 2 ? '#e0f2fe' : '#7dd3fc', size: 0.4 + Math.random() * 0.5, alt: 5 + Math.random() * 7, altVel: 0.4 + Math.random() * 0.5, fall: 0.05,
                });

                // Fork to the nearest un-zapped man within arc reach — the chain
                // can walk clear of the coil's own range as it hops the crowd.
                from = { x: link.position.x, y: link.position.y };
                const here = link;
                let next: Unit | undefined;
                let best = TESLA_CHAIN_RADIUS * (wading ? WET_BOLT.wading : rain ? WET_BOLT.rain : 1);
                for (const o of spatialHash.current.query(here.position.x, here.position.y, best)) {
                  if (o.team === unit.team || o.health <= 0 || o.boarded || zapped.has(o.id) || !isZappable(o)) continue;
                  const d = Math.hypot(o.position.x - here.position.x, o.position.y - here.position.y);
                  if (d < best) { best = d; next = o; }
                }
                if (next) zapped.add(next.id);
                link = next;
                dmg *= TESLA_CHAIN_FALLOFF;
              }
              unit.attackCooldown = Math.round(config.attackSpeed * vetReload);
            }
          } else {
            // Standard Unit Targeting

            // Player focus-fire target takes priority when in range and engageable
            const focus = focusRef.current[unit.team];
            if (focus.targetId && simNow() < focus.until) {
              const ft = unitsRef.current.find(o => o.id === focus.targetId && o.team !== unit.team && o.health > 0);
              if (ft) {
                const ftIsAir = !!(UNIT_CONFIG[ft.type] as any).isFlying;
                const canEngageAirFocus = unit.type === UnitType.SOLDIER || unit.type === UnitType.SPECIAL_FORCES ||
                  unit.type === UnitType.SNIPER || unit.type === UnitType.HELICOPTER || unit.type === UnitType.FIGHTER;
                const fd = Math.sqrt((ft.position.x - unit.position.x) ** 2 + (ft.position.y - unit.position.y) ** 2);
                if ((!ftIsAir || canEngageAirFocus) && fd < range && !smokeBlocked(unit, ft)) target = ft;
              } else {
                focus.targetId = null;
              }
            }

            // The landmark, if this side wants it down: guns see to it before anything else
            const lm = landmarkRef.current;
            const siege = !!lm && !lm.fell && lm.marked[unit.team] && !config.isFlying && Math.hypot(lm.x - unit.position.x, lm.y - unit.position.y) - lm.r * 0.7 < range;
            if (!target && siege && SIEGE_GUNS.has(unit.type)) target = { position: { x: lm.x, y: lm.y }, type: UnitType.SOLDIER } as unknown as Unit;

            // Helicopter Priority Target: Tesla
            if (!target && unit.type === UnitType.HELICOPTER) {
              target = choose(potentialTargets, o => o.team !== unit.team && o.type === UnitType.TESLA && gap(unit, o) < range ? gap(unit, o) : null);
            }

            // Fighter Priority Target: enemy aircraft
            if (!target && unit.type === UnitType.FIGHTER) {
              target = choose(potentialTargets, o =>
                o.team !== unit.team && (UNIT_CONFIG[o.type] as any).isFlying && gap(unit, o) < range ? appeal(unit, o, gap(unit, o), range) : null);
            }

            // Indirect fire (artillery, mortar) walks its shell onto the DENSEST
            // cluster in range rather than the nearest man — the whole point of an
            // area weapon is to catch several at once. Only overrides the general
            // pass when it actually spots a knot of two or more.
            if (!target && INDIRECT.has(unit.type)) {
              const blast = config.explosionRadius || 50;
              const inRange = potentialTargets.filter(o => o.team !== unit.team && o.health > 0 &&
                !(UNIT_CONFIG[o.type] as any).isFlying &&
                o.type !== UnitType.NAPALM && o.type !== UnitType.MINE_PERSONAL && o.type !== UnitType.MINE_TANK &&
                !smokeBlocked(unit, o) &&
                Math.hypot(o.position.x - unit.position.x, o.position.y - unit.position.y) < range);
              // Of two knots alike, the nearer one
              target = choose(inRange, c => {
                let count = 0;
                for (const o of inRange) if (gap(c, o) < blast) count++;
                return count > 1 ? gap(unit, c) / range - count : null;
              });
            }

            // Sniper's eye: a marksman spends his slow, powerful shot on the most
            // valuable soft target in view — an enemy sniper, special-forces
            // trooper, medic, engineer or mortar crew — not the nearest rifleman.
            // He ignores armour (the round pings off) and only falls through to
            // the general pass if there's no worthwhile mark. This is what makes a
            // sniper feel like a sniper instead of an expensive, slow rifle.
            if (!target && unit.type === UnitType.SNIPER) {
              target = choose(potentialTargets, o => {
                if (o.team === unit.team || o.health <= 0) return null;
                if ((UNIT_CONFIG[o.type] as any).isFlying || isMechanical(o.type)) return null;
                if (o.type === UnitType.NAPALM || o.type === UnitType.MINE_PERSONAL || o.type === UnitType.MINE_TANK) return null;
                if (gap(unit, o) > range || smokeBlocked(unit, o)) return null;
                // Worth = unit cost, with a bump for the high-value support/elite
                // roles a marksman most wants gone (killing the medic hurts more
                // than its price tag). Wounded marks are finished off first.
                const prime = (o.type === UnitType.SNIPER || o.type === UnitType.SPECIAL_FORCES ||
                  o.type === UnitType.MEDIC || o.type === UnitType.ENGINEER || o.type === UnitType.MORTAR) ? 60 : 0;
                const woundBonus = o.health < o.maxHealth ? 25 : 0;
                return gap(unit, o) / range - ((UNIT_CONFIG[o.type] as any).cost || 0) - prime - woundBonus; // of equals, the nearest
              });
            }

            // Primary pass: ground targets (all unit types). Whom of them is a
            // question for gunnery.ts, not for the order of the list
            if (!target) {
              target = choose(potentialTargets, o => {
                if (o.team === unit.team || o.health <= 0 || o.type === UnitType.NAPALM || o.type === UnitType.MINE_PERSONAL || o.type === UnitType.MINE_TANK) return null;
                if ((UNIT_CONFIG[o.type] as any).isFlying) return null; // ground pass only
                const oLife = simNow() - (o.spawnTime || 0);
                if (o.type === UnitType.AIRBORNE && oLife < 3000 && unit.type !== UnitType.HELICOPTER) return null;
                const d = Math.sqrt((o.position.x - unit.position.x) ** 2 + ((o.position.y - unit.position.y) * 2) ** 2);
                return d < range && !smokeBlocked(unit, o) ? appeal(unit, o, d, range) : null;
              });
            }

            // Secondary pass: air targets — only infantry, snipers, and helicopters can engage air
            // Tanks and Artillery are strictly ground-only weapons
            if (!target) {
              const canEngageAir = unit.type === UnitType.SOLDIER || unit.type === UnitType.SPECIAL_FORCES ||
                unit.type === UnitType.SNIPER || unit.type === UnitType.HELICOPTER || unit.type === UnitType.FIGHTER;
              if (canEngageAir) {
                target = choose(potentialTargets, o =>
                  o.team !== unit.team && (UNIT_CONFIG[o.type] as any).isFlying && gap(unit, o) < range ? appeal(unit, o, gap(unit, o), range) : null);
              }
            }

            // Last resort: a manned enemy strongpoint with its defenders tucked
            // inside and nothing else showing. Shoot the house to burn them out.
            // Direct-fire ground weapons only — aircraft have better uses.
            if (!target && unit.type !== UnitType.HELICOPTER && unit.type !== UnitType.FIGHTER && unit.type !== UnitType.DRONE) {
              let bBest = range, bx = 0, by = 0, found = false;
              for (const b of terrainRef.current) {
                if (b.type !== 'building' || !b.occupiable || b.state === 'burnt' || b.occupant == null || b.occupant === unit.team) continue;
                if (!fogVisibleTo(unit.team, b.x, b.y)) continue; // can't storm what you can't see
                const dx = Math.max(Math.abs(unit.position.x - b.x) - (b.width || b.size * 2.6) / 2, 0);
                const dy = Math.max(Math.abs(unit.position.y - b.y) - (b.height || b.size * 2.0) / 2, 0);
                const d = Math.hypot(dx, dy);
                if (d < bBest) { bBest = d; bx = b.x; by = b.y; found = true; }
              }
              // Nothing of the enemy's in reach, but there is a kraken
              const kr = forceRef.current;
              if (!found && kr?.kind === 'kraken' && tickCountRef.current >= kr.live && Math.hypot(kr.x - unit.position.x, kr.y - unit.position.y) < range) { bx = kr.x; by = kr.y; found = true; }
              if (!found && siege) { bx = lm.x; by = lm.y; found = true; }
              if (found) target = { position: { x: bx, y: by }, type: UnitType.SOLDIER } as unknown as Unit;
            }

            // Close enough to throw: men who hide or stand together get a grenade,
            // and so does a house they hold
            if (target && THROWERS.has(unit.type) && tickCountRef.current >= (unit.grenadeAt ?? 0)) {
              const reach = GRENADE.reach * currentScale * (lowGravity ? LOB.range : 1);
              const at = grenadeFor(unit, potentialTargets.filter(o => o.team !== unit.team && o.health > 0 && gap(unit, o) < reach + GRENADE.blast &&
                (o.type === UnitType.BUNKER || isSuppressible(o.type)) && !smokeBlocked(unit, o)), reach);
              const house = at ? undefined : terrainRef.current.find(b => b.type === 'building' && b.occupiable && b.state !== 'burnt' && b.occupant != null && b.occupant !== unit.team && Math.hypot(b.x - unit.position.x, b.y - unit.position.y) < reach);
              if (at || house) {
                throwGrenade(unit, at ? at.position.x : house!.x, at ? at.position.y : house!.y);
                target = null;
              }
            }

            // Overdrive trade-off: the sprint locks the main gun
            if (unit.type === UnitType.TANK && (unit.abilityUntil ?? 0) > tickCountRef.current) target = null;

            if (target) {
              const targetIsAir = !!(UNIT_CONFIG[target.type] as any).isFlying;

              showYourself(unit);

              // Sniper Accuracy Check
              if (unit.type === UnitType.SNIPER) {
                if (srand() > 0.7) { // 30% Miss Chance
                  const a = Math.atan2(target.position.y - unit.position.y, target.position.x - unit.position.x) + (srand() - 0.5) * 0.5;
                  projectilesRef.current.push({ id: simId(), team: unit.team, position: { ...unit.position }, velocity: { x: Math.cos(a) * roundSpeed(unit.type), y: Math.sin(a) * roundSpeed(unit.type) }, damage: 0, maxRange: range, distanceTraveled: 0, targetType: targetIsAir ? 'air' : 'ground', sourceType: unit.type, sourceUnitId: unit.id });
                  reload(unit, vetReload); soundService.playSniperShot(unit.position.x);
                  fireFx(unit, a);   // a miss still throws dust and gives his hide away
                  return;
                }
              }

              // Rockets take their time: they go to where he will be if he walks on as he does
              const lead = unit.type === UnitType.ROCKET_LAUNCHER && target.vel ? ROCKETS.windup + gap(unit, target) / ROCKETS.speed : 0;
              const tx = target.position.x + (target.vel?.x ?? 0) * lead, ty = target.position.y + (target.vel?.y ?? 0) * lead;
              const a = Math.atan2(ty - unit.position.y, tx - unit.position.x);
              let spread = 0;
              if (unit.type === UnitType.ARTILLERY) {
                spread = (srand() - 0.5) * 0.55;
              } else if (unit.type === UnitType.MORTAR) {
                spread = (srand() - 0.5) * 0.4;
              }
              const shotDist = Math.sqrt((tx - unit.position.x) ** 2 + (ty - unit.position.y) ** 2);
              // Rounds wander the further out you shoot, so parking at max range
              // is no longer free — closing the distance buys accuracy.
              spread += spreadAtRange(unit.type, shotDist, range, srand());
              discharge(unit, a + spread, shotDist, targetIsAir, range, vetMult, vetReload);
              unit.aimFar = shotDist; // whoever looks at his target looks there
              const up = heightOf(target), from = heightOf(unit);
              if (unit.type === UnitType.FIGHTER) unit.aimUp = up || undefined; // from under the wing, or from the nose
              if ((up || from) && !unit.salvo) climb(shotDist, from || 15, up || 10); // a launcher has not sent anything off yet
              if (unit.type === UnitType.DRONE && !up) dropBomb(unit, target);
            }
          }
        }
      }

      // Rallied units reload faster (cooldown ticks down 45% quicker)
      if (unit.task && unit.attackCooldown > 0) workFx(unit);
      unit.attackCooldown = Math.max(0, unit.attackCooldown - (rallyOn[unit.team] || (unit.freshUntil ?? 0) > simNow() ? RALLY_RELOAD_MULT : 1));

      breakThrough(unit);
    });

    // @lat: [[lat.md/modes#Modes#Special operations]]
    // ── Special operations (operations.ts) ──────────────────────────────────
    // The director looks a few times a second; what it answers is put on the field.
    if (opRef.current && !opRef.current.over && !gameOverRef.current && tickCountRef.current % LOOK_TICKS === 1) lookAtOp();

    // @lat: [[lat.md/game-loop#Game loop#Match point]]
    // ── Match point / last stand ─────────────────────────────────────────────
    // Runs right after the only place score and base HP move. Sim state only
    // (refs + simNow), so both lockstep peers fire it on the same tick.
    if (!flagBattle(gameModeRef.current) && !gameOverRef.current) {
      for (const team of [Team.WEST, Team.EAST]) {
        if (matchPointRef.current[team] != null || winProgress(team) < MATCH_POINT_FRAC) continue;
        const now = simNow();
        matchPointRef.current[team] = now;
        const defender = team === Team.WEST ? Team.EAST : Team.WEST;
        const r = rallyRef.current[defender];
        r.until = Math.max(r.until, now + LAST_STAND_MS);
        pushEvent('matchpoint', `MATCH POINT: ${teamName(team)} is one push from victory. ${teamName(defender)} makes a last stand!`, team);
        cue('match', team);
        soundService.playRallySound();
        shakeRef.current = Math.max(shakeRef.current, 3);
      }
    }

    // @lat: [[lat.md/game-loop#Game loop#Counter-offensives]]
    // ── Counter-offensive (counterOffensive.ts) ──────────────────────────────
    // Same place and same terms as match point: sim state only.
    if (gameModeRef.current !== 'flags') {
      for (const team of [Team.WEST, Team.EAST]) {
        const stage = hqStage(winProgress(team === Team.WEST ? Team.EAST : Team.WEST));
        if (stage <= hqRef.current[team]) continue;
        hqRef.current[team] = stage;
        hqBlast(team, stage);
        pushEvent('matchpoint', `${teamName(team)} headquarters ${['', 'is hit', 'is burning', 'is in ruins'][stage]}`, team);
      }
    }
    if (counterRulesRef.current && !gameOverRef.current) {
      for (const team of [Team.WEST, Team.EAST]) {
        const foe = team === Team.WEST ? Team.EAST : Team.WEST;
        const state = counterRef.current[team];
        const next = counterDue(state.called, winProgress(foe) * 100, winProgress(team) * 100);
        state.called = next.called;
        if (next.launch) counterAttack(team);
      }
      const mult = escalationAt(simNow());
      if (mult !== escalationRef.current) {
        escalationRef.current = mult;
        callout(3, mult === 2 ? 'Double points' : 'Triple points', 'for every breakthrough from here on');
        cue('double');
        pushEvent('matchpoint', `The battle escalates: every breakthrough now counts ${mult === 2 ? 'double' : 'triple'}`);
        soundService.playRallySound();
      }
    }

    // ── Occupiable buildings ─────────────────────────────────────────────────
    // Houses infantry can fortify. The first riflemen to reach a free house
    // capture it (a flag goes up); friendly riflemen reinforce up to capacity;
    // the men shelter inside (removed from the field) while the structure soaks
    // fire on their behalf; the garrison shoots back out of the windows. Each
    // time a shell knocks the house down a damage stage the shaken garrison is
    // driven out into the open and the position is up for grabs again — so a
    // strongpoint changes hands as it's chewed down. When it finally collapses
    // most of whoever's inside dies in the rubble. Empty houses are
    // indestructible cover — only a manned one is a target.
    //
    // Put the garrison back on the field. `survive` (0..1) is the per-man
    // chance of making it out (undefined = all live); `pushClear` shoves them
    // out the back beyond the entry radius so they don't just walk straight
    // back in before the other side gets its chance. Returns the number lost.
    const spillGarrison = (bld: TerrainObject, opts: { survive?: number, healthMult: number, pushClear?: boolean }): number => {
      const g = bld.garrisonUnits || [];
      const hw = (bld.width || bld.size * 2.6) / 2;
      let lost = 0;
      g.forEach((p, idx) => {
        if (opts.survive != null && srand() >= opts.survive) { lost++; return; }
        p.boarded = false;
        p.health = Math.max(1, Math.floor(p.maxHealth * opts.healthMult));
        p.lastHitTime = simNow();
        p.state = UnitState.MOVING;
        p.suppressedUntil = 0;
        const back = p.team === Team.WEST ? -1 : 1;
        const outX = opts.pushClear ? (hw + BUILDING_ENTRY_RANGE + 18 + idx * 3) : (hw + 10 + idx * 4);
        p.position.x = Math.max(10, Math.min(CANVAS_WIDTH - 10, bld.x + back * outX));
        p.position.y = Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, bld.y + ((idx % 5) - 2) * 12));
        if (!unitsRef.current.includes(p)) unitsRef.current.push(p);
      });
      bld.garrisonUnits = [];
      return lost;
    };

    terrainRef.current.forEach(bld => {
      if (bld.type !== 'building' || !bld.occupiable || bld.state === 'burnt') return;
      bld.garrisonUnits = bld.garrisonUnits || [];
      const hw = (bld.width || bld.size * 2.6) / 2;
      const hd = (bld.height || bld.size * 2.0) / 2;

      if (opRef.current?.sortie && bld.occupant === Team.EAST) {
        for (const g of bld.garrisonUnits) g.sortie = true;
        spillGarrison(bld, { healthMult: 1 });
        pushEvent('command', 'The last of them come out of the house', Team.EAST);
      }

      // Entry / capture: riflemen at the wall file inside. A free house is taken
      // by whoever gets there first; a held house admits only its own team.
      const cap = bld.capacity || 0;
      if (bld.garrisonUnits.length < cap) {
        spatialHash.current.queryCallback(bld.x, bld.y, Math.max(hw, hd) + BUILDING_ENTRY_RANGE, o => {
          if (bld.garrisonUnits!.length >= cap) return;
          if (o.boarded || o.byHand || bound(o) || o.sortie || o.health <= 0 || !OCCUPIES_BUILDING(o.type)) return;
          // A paratrooper still under canopy can't duck into a doorway
          if (o.type === UnitType.AIRBORNE && simNow() - (o.spawnTime || 0) < 3000) return;
          if (Math.abs(o.position.x - bld.x) > hw + BUILDING_ENTRY_RANGE ||
              Math.abs(o.position.y - bld.y) > hd + BUILDING_ENTRY_RANGE) return;
          if (bld.occupant == null) {
            bld.occupant = o.team;
            pushEvent('capture', `${teamName(o.team)} infantry occupy a strongpoint`, o.team);
            soundService.playSpawnSound(o.team === Team.EAST, bld.x);
            // Flag-raise flourish: a puff of team-coloured motes rises off the roof
            const flag = o.team === Team.WEST ? '#3b82f6' : '#ef4444';
            for (let k = 0; k < 10; k++) {
              particlesRef.current.push({
                id: generateId(),
                position: { x: bld.x + (Math.random() - 0.5) * hw, y: bld.y - hd * 0.5 },
                velocity: { x: (Math.random() - 0.5) * 0.5, y: -0.3 }, drag: 0.95,
                life: 26 + Math.random() * 14, color: k % 3 === 0 ? '#ffffff' : flag,
                size: 3 + Math.random() * 3, alt: hd + Math.random() * 12, altVel: 0.9,
              });
            }
          } else if (bld.occupant !== o.team) {
            return; // enemy house — they have to burn it down, not walk in
          }
          o.boarded = true;
          o.isInCover = false;
          o.isEntrenched = false;
          o.suppressedUntil = 0;
          bld.garrisonUnits!.push(o);
        });
      }

      // Emptied out (collapse spill / wipe) → reverts to neutral so the other
      // side can take it.
      if (bld.occupant && bld.garrisonUnits.length === 0) bld.occupant = null;

      // Defensive fire: the garrison shoots the nearest enemy through the windows.
      // Rubble has no gun slits — troops in the mound are cover-holders, not a turret.
      if (bld.occupant && bld.garrisonUnits.length > 0 && !bld.isRubble) {
        bld.fireCooldown = (bld.fireCooldown || 0) - 1;
        if (bld.fireCooldown <= 0) {
          let target: Unit | null = null;
          let best = BUILDING_FIRE_RANGE;
          spatialHash.current.queryCallback(bld.x, bld.y, BUILDING_FIRE_RANGE, o => {
            if (o.team === bld.occupant || o.health <= 0) return;
            if ((UNIT_CONFIG[o.type] as any).isFlying) return;
            if (o.type === UnitType.NAPALM || o.type === UnitType.MINE_PERSONAL || o.type === UnitType.MINE_TANK) return;
            const d = Math.hypot(o.position.x - bld.x, o.position.y - bld.y);
            if (d < best) { best = d; target = o; }
          });
          if (target) {
            const tgt = target as Unit;
            const guns = Math.min(bld.garrisonUnits.length, BUILDING_MAX_GUNS);
            const baseA = Math.atan2(tgt.position.y - bld.y, tgt.position.x - bld.x);
            const sp = roundSpeed(UnitType.SOLDIER);
            const ex = bld.x + Math.cos(baseA) * (hw + 4);
            const ey = bld.y + Math.sin(baseA) * (hd + 4);
            for (let g = 0; g < guns; g++) {
              const spread = (srand() - 0.5) * 0.16;
              projectilesRef.current.push({
                id: simId(), team: bld.occupant!,
                position: { x: ex + (srand() - 0.5) * hw * 0.5, y: ey },
                velocity: { x: Math.cos(baseA + spread) * sp, y: Math.sin(baseA + spread) * sp },
                damage: BUILDING_GARRISON_DAMAGE * gainOf(bld.occupant!, UnitType.SOLDIER).damage, maxRange: BUILDING_FIRE_RANGE, distanceTraveled: 0,
                targetType: 'ground', sourceType: UnitType.SOLDIER,
              });
              climb(Math.max(40, best), 17, 11); // out of the window
            }
            soundService.playRifleShot(ex);
            bld.fireCooldown = BUILDING_FIRE_COOLDOWN;
          }
        }
      }

      // Damage states track structural integrity; 0 HP collapses the house.
      // A strongpoint dies in two steps: the first collapse leaves an
      // occupiable rubble mound (half capacity, no gun slits, RUBBLE_HP), the
      // second pounds it to dust for good — so key ground stays contested
      // after it's leveled, but not forever.
      if ((bld.health ?? 0) <= 0) {
        const held = bld.occupant;
        const buried = spillGarrison(bld, { survive: BUILDING_COLLAPSE_SURVIVE, healthMult: 0.35 });
        if (held) {
          statsRef.current[held].lost += buried;
          pushEvent('capture', `${teamName(held)} strongpoint ${bld.isRubble ? 'rubble pounded to dust' : 'collapses'}`, held);
        }
        if (!bld.isRubble) {
          bld.isRubble = true;
          bld.occupant = null;
          bld.fireCooldown = 0;
          bld.capacity = Math.max(1, Math.ceil((bld.capacity || 0) / 2));
          bld.maxHealth = RUBBLE_HP;
          bld.health = RUBBLE_HP;
          bld.state = 'broken';
        } else {
          bld.state = 'burnt';
          bld.occupant = null;
          bld.health = 0;
        }
        soundService.playLargeExplosion(bld.x);
        shakeRef.current = Math.max(shakeRef.current, 6);
        rubbleDust(bld, 26);
        particlesRef.current.push({ id: generateId(), position: { x: bld.x, y: bld.y }, life: 600, color: '#292524', size: (bld.width || 40) * 0.7, isGroundDecal: true });
      } else {
        const frac = (bld.health ?? 0) / (bld.maxHealth || 1);
        // Rubble never reads 'normal' — it's a mound, and it only worsens
        const newState = bld.isRubble
          ? (frac > 0.3 ? 'broken' : 'burning')
          : (frac > 0.6 ? 'normal' : frac > 0.3 ? 'broken' : 'burning');
        // Crossing into a worse stage (normal→broken, broken→burning) blows the
        // garrison out into the open, shaken but alive, and hands the position
        // back to whoever reaches it next — the enemy assaulting it, or the
        // defenders scrambling back in. (Collapse, above, is the lethal stage.)
        if (newState !== bld.state && (newState === 'broken' || newState === 'burning') && bld.garrisonUnits.length > 0) {
          const held = bld.occupant;
          spillGarrison(bld, { healthMult: 0.6, pushClear: true });
          bld.occupant = null;
          bld.fireCooldown = 0;
          if (held) pushEvent('capture', `${teamName(held)} driven out of a crumbling strongpoint`, held);
          soundService.playCrackSound(bld.x);
          shakeRef.current = Math.max(shakeRef.current, 3);
          for (let k = 0; k < 12; k++) {
            particlesRef.current.push({
              id: generateId(),
              position: { x: bld.x + (Math.random() - 0.5) * (bld.width || 40), y: bld.y + (Math.random() - 0.5) * (bld.height || 30) },
              velocity: { x: (Math.random() - 0.5) * 1.8, y: (Math.random() - 0.5) * 1.8 },
              drag: 0.9, life: 30 + Math.random() * 20,
              color: k % 2 === 0 ? '#a8a29e' : '#78716c',
              size: 4 + Math.random() * 6, alt: 3 + Math.random() * 12, altVel: 0.7,
            });
          }
        }
        bld.state = newState;
        // A house on fire coughs smoke so its state reads at a glance
        if (bld.state === 'burning' && tickCountRef.current % 8 === 0) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: bld.x + (Math.random() - 0.5) * (bld.width || 40) * 0.7, y: bld.y - hd * 0.4 },
            velocity: { x: (Math.random() - 0.5) * 0.4, y: -0.3 }, drag: 0.96,
            life: 40 + Math.random() * 20, color: Math.random() > 0.5 ? '#44403c' : '#78716c',
            size: 6 + Math.random() * 6, alt: hd + Math.random() * 10, altVel: 0.6,
          });
        }
      }
    });

    // ── C4 charges: armed satchels on a short fuse ──────────────────────────
    for (let i = c4Ref.current.length - 1; i >= 0; i--) {
      const c = c4Ref.current[i];
      c.fuse -= 1;
      // Arming blink so both sides can see the plant (the defender's window)
      if (c.fuse % 24 === 0) {
        particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y - 2 }, life: 10, color: '#ef4444', size: 3 });
      }
      if (c.fuse > 0) continue;
      c4Ref.current.splice(i, 1);
      // Structures take the brunt — a demolition charge levels occupied houses
      // the way air ordnance does
      damageBridges(c.x, c.y, C4_RADIUS, C4_DAMAGE, true, false, c.team);
      // Units nearby (both sides — a satchel doesn't check IDs); air is immune.
      // The bunker eats full demolition damage: it's the target this tool is for.
      spatialHash.current.queryCallback(c.x, c.y, C4_RADIUS, u => {
        if ((UNIT_CONFIG[u.type] as any).isFlying || u.health <= 0) return;
        const d = Math.hypot(u.position.x - c.x, u.position.y - c.y);
        if (d > C4_RADIUS) return;
        const mult = u.type === UnitType.BUNKER || u.type === UnitType.GUNBOAT ? 1 : 0.5;
        u.health -= C4_DAMAGE * mult * (1 - (d / C4_RADIUS) * 0.6);
        u.blown = { x: c.x, y: c.y, at: simNow() };
        u.lastHitTime = simNow();
        u.lastAttackerId = c.ownerId; // kill credit, or the engineer earns nothing
      });
      soundService.playMineExplosion(c.x);
      shakeRef.current = Math.max(shakeRef.current, 6);
      gougeCrater(c.x, c.y, 18);
      particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y }, life: 18, color: '#f97316', size: C4_RADIUS, isShockwave: true });
      fireball(c.x, c.y, C4_RADIUS * 0.5);
      for (let k = 0; k < 14; k++) {
        particlesRef.current.push({
          id: generateId(), position: { x: c.x + (Math.random() - 0.5) * 20, y: c.y + (Math.random() - 0.5) * 20 },
          velocity: { x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3 }, drag: 0.9,
          life: 25 + Math.random() * 20, color: k % 3 === 0 ? '#fbbf24' : k % 3 === 1 ? '#f97316' : '#57534e',
          size: 5 + Math.random() * 8, alt: 3 + Math.random() * 6, altVel: 0.6,
        });
      }
      particlesRef.current.push({ id: generateId(), position: { x: c.x, y: c.y }, life: 900, color: '#1c1917', size: 16, isGroundDecal: true });
    }

    // @lat: [[lat.md/combat#Combat#The single projectile resolver]]
    // Projectiles Logic — the ONE place a round moves and resolves (backwards:
    // loop splices). Everything a shot obeys lives here: cover and foxholes, the
    // anti-air multipliers, blast falloff, craters, bridges.
    for (let i = projectilesRef.current.length - 1; i >= 0; i--) {
      const p = projectilesRef.current[i];
      p.position.x += p.velocity.x;
      p.position.y += p.velocity.y;
      // Rounds no longer share one speed, so range must be counted from the round's
      // OWN velocity — a constant here would let a fast round out-fly its range.
      p.distanceTraveled += Math.sqrt(p.velocity.x ** 2 + p.velocity.y ** 2);
      if (p.isMissile && p.distanceTraveled > 18) { // what it leaves behind it in the air
        const big = p.overhead ? 2 : 1; // a launcher's rocket: half as many, twice as thick, and they hang longer
        for (let k = 0; k < 4 / big; k++) {
          const back = (k + Math.random()) / 4 * big;
          particlesRef.current.push({ id: generateId(), position: { x: p.position.x - p.velocity.x * back, y: p.position.y - p.velocity.y * back }, velocity: { x: 0, y: 0 }, life: (22 + Math.random() * 12) * (big > 1 ? 1.7 : 1), color: Math.random() < 0.5 ? '#e7e5e4' : '#bfbcb8', size: (0.6 + Math.random() * 0.5) * (big > 1 ? 1.7 : 1), alt: 15 + climbOf(p) + lobOf(p), altVel: 0.05 });
        }
      }

      // Suppression: a round that passes CLOSE to a foot soldier pins him, whether
      // or not it connects — a near miss is what suppressing fire is made of. Done
      // on the round's flight rather than at its impact point, because a shot that
      // whistles past and lands 200px behind him should still put his head down.
      spatialHash.current.queryCallback(p.position.x, p.position.y, SUPPRESSION_RADIUS, u => {
        if (u.team === p.team || u.health <= 0 || !isSuppressible(u.type)) return;
        if (Math.sqrt((u.position.x - p.position.x) ** 2 + (u.position.y - p.position.y) ** 2) > SUPPRESSION_RADIUS) return;
        u.suppressedUntil = simNow() + SUPPRESSION_MS;
      });

      let hit = false;
      let explode = false;

      // Off the map: gone, no bang
      if (p.position.x < 0 || p.position.x > CANVAS_WIDTH ||
        p.position.y < (p.targetType === 'air' ? -50 : HORIZON_Y) || p.position.y > CANVAS_HEIGHT + 50) {
        projectilesRef.current.splice(i, 1);
        continue;
      }

      // Check Max Range
      if (p.distanceTraveled >= p.maxRange) {
        explode = true;
      }

      // Anti-air rounds can also swat a flyover (the strike aircraft themselves)
      if (!explode && p.targetType === 'air') {
        for (const fly of flyoversRef.current) {
          if (fly.team !== p.team &&
            Math.sqrt((fly.currentX - p.position.x) ** 2 + (fly.altitudeY - p.position.y) ** 2) < 35) {
            fly.health -= p.damage;
            hit = true; explode = true;
            break;
          }
        }
      }

      // A manned enemy house soaks any round that reaches its walls — the men
      // sheltering inside are off the field, so this is where their fire lands.
      // (Empty/neutral houses aren't tracked as targets; rounds pass them by.)
      if (!explode && p.targetType !== 'air') {
        const bld = terrainRef.current.find(b =>
          b.type === 'building' && b.occupiable && b.state !== 'burnt' &&
          b.occupant != null && b.occupant !== p.team &&
          Math.abs(p.position.x - b.x) <= (b.width || b.size * 2.6) / 2 &&
          Math.abs(p.position.y - b.y) <= (b.height || b.size * 2.0) / 2);
        if (bld) {
          hit = true;
          explode = true;
          // Direct rounds do their damage here; explosive rounds fall through to
          // the blast path below (damageBridges hits the building through splash).
          if (!p.explosionRadius) damageBuilding(bld, p.damage, p.position.x, p.position.y);
        }
      }

      // The train is a wall on wheels: flat fire stops at its side
      if (!explode && p.targetType !== 'air' && !p.arcH && trainRef.current && railRef.current && ticksUntil(trainRef.current, p.position.y) === 0) {
        const rx = railX(railRef.current, p.position.y);
        if (Math.abs(p.position.x - rx) < CRUSH_HALF || (p.position.x - rx) * (p.position.x - p.velocity.x - rx) < 0) {
          hit = true; explode = true;
          if (!p.explosionRadius) hitTrain(p.damage, p.team);
        }
      }

      // The kraken's hide stops a round, and it counts who sent it
      const kr = forceRef.current;
      if (!explode && p.targetType !== 'air' && kr?.kind === 'kraken' && tickCountRef.current >= kr.live && kr.hp > 0 && Math.hypot(kr.x - p.position.x, kr.y - p.position.y) < 20) {
        hit = true; explode = true;
        kr.hp -= p.damage; kr.hurt[p.team] += p.damage;
        impactFx(p.position.x, p.position.y, p.damage, Math.atan2(p.velocity.y, p.velocity.x), false);
      }

      // A round for the landmark stops at its wall; one that was meant for somebody else flies on.
      // A shell has to be on its way down there. What it does is up to the blast
      const lm = landmarkRef.current;
      if (!explode && !p.overhead && p.targetType !== 'air' && lm && !lm.fell && !lm.away && lm.marked[p.team] && Math.hypot(lm.x - p.position.x, lm.y - p.position.y) < lm.r * 0.7 &&
          (!p.arcH || p.distanceTraveled > (p.flightDist ?? 0) - lm.r)) {
        hit = true; explode = true;
        if (!p.explosionRadius) hitLandmark(p.damage, p.team);
        impactFx(p.position.x, p.position.y, p.damage, Math.atan2(p.velocity.y, p.velocity.x), true);
      }

      // Check Collision (Simple Circle)
      if (!explode && !p.overhead) {
        const target = unitsRef.current.find(u => {
          if (u.team === p.team || u.health <= 0 || buried(u)) return false;
          // Mines and burning napalm are terrain, not something you can shoot
          if (u.type === UnitType.NAPALM || u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK) return false;
          // Air vs Ground check
          if (p.targetType === 'air' && !(UNIT_CONFIG[u.type] as any).isFlying && u.type !== UnitType.AIRBORNE) return false;
          if (p.targetType === 'ground' && (UNIT_CONFIG[u.type] as any).isFlying) return false; // Ground missiles don't hit planes randomly usually

          // Perspective-scaled body radius (the old dual-loop code disagreed on
          // this too; this is the more generous of the two, which is what
          // actually governed hit rates in practice).
          const hitDist = u.type === UnitType.DRONE ? 18 : (u.width * getScaleAt(u.position.y)) / 1.2;
          return Math.sqrt((u.position.x - p.position.x) ** 2 + (u.position.y - p.position.y) ** 2) < hitDist;
        });

        if (target) {
          hit = true;
          explode = true;

          // An explosive round does its damage as a blast (with falloff, below) —
          // applying a direct hit as well would double-dip the primary target.
          if (!p.explosionRadius) {
            let damage = p.damage;
            // Cover and foxholes soak a direct hit; heavy/explosive weapons dig you out
            const ignoresCover = p.sourceType === UnitType.TANK || p.sourceType === UnitType.MAMMOTH || p.sourceType === UnitType.ARTILLERY ||
              p.sourceType === UnitType.DRONE || p.sourceType === UnitType.AIRSTRIKE ||
              p.sourceType === UnitType.MISSILE_STRIKE || p.sourceType === UnitType.NUKE;
            if (!ignoresCover && target.isInCover) damage *= 0.4;
            else if (target.isEntrenched && (!ignoresCover || cardModsRef.current[target.team].trench)) damage *= ignoresCover ? TRENCH.blast : cardModsRef.current[target.team].trench ? TRENCH.direct : 0.55;

            // AA is the hard counter to air — 3× vs helicopter, 2× vs drone
            if (p.sourceType === UnitType.ANTI_AIR || (p.sourceType === UnitType.MAMMOTH && p.isMissile)) {
              if (target.type === UnitType.HELICOPTER) damage *= 3;
              else if (target.type === UnitType.DRONE || target.type === UnitType.FIGHTER) damage *= 2;
            }
            // Air-to-air is what a fighter is bought for
            if (p.sourceType === UnitType.FIGHTER && (UNIT_CONFIG[target.type] as any).isFlying) damage *= FIGHTER_VS_AIR;
            if (p.sourceType === UnitType.HELICOPTER && target.type === UnitType.FIGHTER) damage *= HELI_VS_FIGHTER;
            // Small arms (soldiers, special forces) are 30% effective against aircraft
            if ((UNIT_CONFIG[target.type] as any).isFlying &&
              (p.sourceType === UnitType.SOLDIER || p.sourceType === UnitType.SPECIAL_FORCES)) {
              damage *= 0.3;
            }

            // Armor is thick where it faces the enemy. A hit up the back of a tank
            // bites; one on the glacis does not. Ground vehicles and emplacements
            // only — a rifleman has no armor to angle. Stationary machines are
            // taken to face the way their team advances.
            const roundDir = Math.atan2(p.velocity.y, p.velocity.x);
            if (isMechanical(target.type) && !(UNIT_CONFIG[target.type] as any).isFlying) {
              const facing = armorFacingMult(roundDir, facingOf(target));
              damage *= plateMult(target.type, facing, target.coil?.phase === 'dark');
              if (canLame(target, damage, facing, simNow()) && target.health > damage && srand() < LAME.chance) {
                target.lamedUntil = simNow() + LAME.ms;
                soundService.playMineExplosion(target.position.x);
                particlesRef.current.push({ id: generateId(), position: { ...target.position }, velocity: { x: 0, y: 0.5 }, life: 90, color: '#f59e0b', size: 8, text: 'TRACK OFF' });
                for (let k = 0; k < 10; k++) particlesRef.current.push({ id: generateId(), position: { ...target.position }, velocity: { x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 2 }, drag: 0.9, life: 22 + Math.random() * 14, color: k % 2 ? '#fbbf24' : '#57534e', size: 3 + Math.random() * 3, alt: 4, altVel: 0.7 });
              }
            }

            target.health -= damage;
            target.lastHitTime = simNow();
            if (p.sourceUnitId) target.lastAttackerId = p.sourceUnitId;
            if (p.sourceUnitId === helmRef.current[p.team].id) hitsRef.current++;
            // Blood or Sparks
            if (target.type === UnitType.SOLDIER || target.type === UnitType.SPECIAL_FORCES) {
              particlesRef.current.push({ id: generateId(), position: { x: p.position.x, y: p.position.y }, life: 20, color: '#7f1d1d', size: 1.8, alt: 12, altVel: -0.35 });
            }
            // Scaled by the damage that ACTUALLY landed — after cover and after the
            // AA multipliers — so a soaked round visibly lands softer than a clean one.
            // What the cover soaks one can see it soak: chips off the rock, sparks off the wreck
            const shield = !ignoresCover && target.isInCover && Math.random() < 0.6 ? terrainRef.current.find(o => (o.type === 'rock' || o.type === 'wreck' || stands(o)) && Math.hypot(o.x - target.position.x, o.y - target.position.y) < 24) : undefined;
            if (shield) {
              const at = { x: shield.x - Math.cos(roundDir) * 11, y: shield.y - Math.sin(roundDir) * 11 };
              shield.hit = at; impactFx(at.x, at.y, p.damage, roundDir, shield.type === 'wreck' || shield.type === 'obstacle');
            } else impactFx(p.position.x, p.position.y, damage, roundDir, isMechanical(target.type), climbOf(p));
          }
        }
      }

      if (explode) {
        projectilesRef.current.splice(i, 1);
        // A rifle round is not an explosion — the old dual-loop code played the
        // hit sound from one loop and the blast from the other.
        if (p.explosionRadius) soundService.playExplosionSound(p.position.x);
        else if (hit) soundService.playHitSound(p.position.x);
        // A heavy shell bursting in view rattles the viewer too (mildly)
        if (p.explosionRadius && p.damage >= 80) shockCam(p.position.x, 0.35);
        // ...and sometimes gouges a shell hole (throttled — the cap would churn)
        if (p.explosionRadius && p.explosionRadius >= 45 && p.damage >= 80 && srand() < 0.3) {
          gougeCrater(p.position.x, p.position.y, 14 + p.explosionRadius * 0.18);
        }

        // Explosion Effect
        for (let k = 0; k < 5; k++) {
          particlesRef.current.push({ id: generateId(), position: { x: p.position.x, y: p.position.y }, life: 15, color: '#fbbf24', size: 4, alt: 8 + climbOf(p) + Math.random() * 8, altVel: 0.4 });
        }
        if (hit && p.isMissile) fireball(p.position.x, p.position.y, 7, 15 + climbOf(p));
        if (hit && p.damage > 30) {
          particlesRef.current.push({ id: generateId(), position: { x: p.position.x, y: p.position.y }, life: 40, color: '#57534e', size: 6, alt: 10, altVel: 0.6 });
        }

        // A grenade is a small bang: no camera shake and no ring, dozens go off in a
        // close fight. Bridges and landmarks shrug it off, a held house does not.
        if (p.grenade) {
          fireball(p.position.x, p.position.y, GRENADE.blast * 0.4);
          for (let k = 0; k < 7; k++) {
            const a = Math.random() * Math.PI * 2, s = 0.5 + Math.random() * 1.3;
            particlesRef.current.push({ id: generateId(), position: { ...p.position }, velocity: { x: Math.cos(a) * s, y: Math.sin(a) * s }, drag: 0.9, life: 18 + Math.random() * 14, color: k % 3 ? '#78716c' : '#44403c', size: 3 + Math.random() * 4, alt: 3, altVel: 0.5 + Math.random() * 0.5 });
          }
          for (const b of terrainRef.current) {
            if (b.type === 'building' && b.occupiable && b.state !== 'burnt' && b.occupant != null && b.occupant !== p.team &&
                Math.abs(b.x - p.position.x) < (b.width || b.size * 2.6) / 2 + 6 && Math.abs(b.y - p.position.y) < (b.height || b.size * 2.0) / 2 + 6) damageBuilding(b, GRENADE.house, p.position.x, p.position.y);
            else if (b.type === 'barrel' && b.state !== 'broken' && Math.hypot(b.x - p.position.x, b.y - p.position.y) < GRENADE.blast) breakProp(b);
          }
        }

        // Area Damage (Explosion Radius)
        if (p.explosionRadius) {
          if (!p.grenade) {
            shakeRef.current = Math.max(shakeRef.current, Math.min(5, p.explosionRadius * 0.06));
            particlesRef.current.push({ id: generateId(), position: { x: p.position.x, y: p.position.y }, life: 14, color: '#fdba74', size: p.explosionRadius * 1.2, isShockwave: true });
            fireball(p.position.x, p.position.y, p.explosionRadius * 0.42);
            damageBridges(p.position.x, p.position.y, p.explosionRadius, p.damage, false, false, p.team);
          }
          // Artillery / Heavy Weapon Scorch Mark
          if (p.sourceType === UnitType.ARTILLERY || p.sourceType === UnitType.MISSILE_STRIKE) {
            particlesRef.current.push({
              id: generateId(),
              position: { x: p.position.x, y: p.position.y },
              life: 600, // 10 seconds
              color: '#292524', // Stone 800 - dark scorch
              size: p.explosionRadius * 1.5,
              isGroundDecal: true
            });
          }

          unitsRef.current.forEach(u => {
            if (u.team !== p.team && u.health > 0) {
              const d = Math.sqrt((u.position.x - p.position.x) ** 2 + (u.position.y - p.position.y) ** 2);
              if (d < p.explosionRadius!) {
                u.health -= p.damage * (1 - d / p.explosionRadius!) * (p.grenade && u.type === UnitType.BUNKER ? GRENADE.bunker : 1) * (u.isEntrenched && cardModsRef.current[u.team].trench ? TRENCH.blast : 1);
                u.blown = { ...p.position, at: simNow() };
                // Attribution matters: without it the blast kills nobody as far as
                // the game is concerned — no veterancy for the gunner, and the
                // stats credit the kill to no one (artillery and mortar showed 0
                // kills in the harness the moment their damage moved to this path).
                u.lastHitTime = simNow();
                if (p.sourceUnitId) u.lastAttackerId = p.sourceUnitId;
                if (p.sourceUnitId === helmRef.current[p.team].id) hitsRef.current++;
              }
            }
          });
        }

        // Small scorch from heavy direct-fire shells (tank etc.)
        if (!p.explosionRadius && p.damage > 30 && p.targetType !== 'air') {
          particlesRef.current.push({
            id: generateId(),
            position: { x: p.position.x, y: p.position.y },
            life: 300,
            color: '#292524',
            size: 9,
            isGroundDecal: true
          });
        }

        // Tree Ignition Logic
        const hot = cardModsRef.current[p.team].incendiary, near = hot ? INCENDIARY.reach : 30;
        if (p.grenade ? hot : (p.explosionRadius || p.isHeavy || p.damage > 30)) {
          terrainRef.current.forEach(t => {
            if (t.type === 'tree' && t.state !== 'burnt' && t.state !== 'broken') {
              if (Math.abs(t.x - p.position.x) < near && Math.abs(t.y - p.position.y) < near) {
                if (srand() < 0.6 || hot) ignite(t);
              }
            }
          });
        }
      }
    }


    stepParticles();

    // A driven unit shrugs off part of every wound, whatever dealt it; and a seat
    // whose unit is gone (dead, home, aboard something) is empty.
    for (const t of [Team.WEST, Team.EAST]) {
      const helm = helmRef.current[t];
      if (!helm.id) continue;
      const u = unitsRef.current.find(o => o.id === helm.id);
      if (u && u.health > 0 && helm.hp > u.health) u.health += (helm.hp - u.health) * HAND_GRIT;
      if (!u || u.health <= 0 || u.scored || u.boarded) leaveWheel(t); else helm.hp = u.health;
    }

    // Check for vehicle deaths for explosions
    // A unit that broke through also leaves with health 0. It used to come through
    // here too: it blew up on the line, counted as lost, left a wreck, and paid
    // the defender a bounty for letting it past.
    for (const u of unitsRef.current) if (u.dig && buried(u)) u.health = u.dig.hp; // whatever went off above it
    const deadUnits = unitsRef.current.filter(u => u.health <= 0 && !u.scored);
    deadUnits.forEach(u => {
      // A bunker that falls buries part of its garrison; the rest scramble out
      // of the rubble, hurt.
      if (u.type === UnitType.BUNKER && u.passengers?.length) {
        const survivors = u.passengers.filter(() => srand() < 0.6);
        survivors.forEach((p, idx) => {
          p.boarded = false;
          p.health = Math.max(1, Math.floor(p.health * 0.45));
          p.lastHitTime = simNow();
          p.state = UnitState.MOVING;
          p.position.x = u.position.x + ((idx % 2) === 0 ? -1 : 1) * (14 + idx * 4);
          p.position.y = Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, u.position.y + (idx - 1) * 12));
          if (!unitsRef.current.includes(p)) unitsRef.current.push(p);
        });
        // Anyone who didn't make it out counts as a loss
        statsRef.current[u.team].lost += u.passengers.length - survivors.length;
        u.passengers = [];
        u.garrison = 0;
      }

      // Destroyed transports spill their passengers, shaken but alive
      if (u.type === UnitType.TRANSPORT && u.passengers?.length) {
        u.passengers.forEach((p, idx) => {
          p.boarded = false;
          p.health = Math.max(1, Math.floor(p.health * 0.5));
          p.lastHitTime = simNow();
          p.state = UnitState.MOVING;
          p.position.x = u.position.x + ((idx % 3) - 1) * 18;
          p.position.y = Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, u.position.y + (Math.floor(idx / 3) - 0.5) * 26));
          if (!unitsRef.current.includes(p)) unitsRef.current.push(p); // guard against same-tick board duplication
        });
        u.passengers = [];
      }
      if (u.type !== UnitType.NAPALM && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK) {
        // Feed only reports high-value losses so cheap squads don't flood it
        if (((UNIT_CONFIG[u.type] as any).cost || 0) >= 100) {
          pushEvent('kill', `${teamName(u.team)} ${isBoss(u.type) ? BOSSES[u.type].name : unitLabel(u.type)} destroyed`, u.team);
        }
        statsRef.current[u.team].lost++;
        const ts = typeStatsRef.current[u.team];
        ts.lost[u.type] = (ts.lost[u.type] || 0) + 1;
        // A drone dies by doing its job; that is not the foe's kill.
        if (u.type !== UnitType.DRONE) {
          creditStreak(u.team === Team.WEST ? Team.EAST : Team.WEST, u.type);
        }
        // Credit the killer's unit type (attacker may itself have died this tick — units not filtered yet)
        if (u.lastAttackerId) {
          const attacker = unitsRef.current.find(k => k.id === u.lastAttackerId);
          if (attacker && attacker.team !== u.team) {
            const ks = typeStatsRef.current[attacker.team];
            ks.kills[attacker.type] = (ks.kills[attacker.type] || 0) + 1;
            ks.killValue[attacker.type] = (ks.killValue[attacker.type] || 0) + ((UNIT_CONFIG[u.type] as any).cost || 0);
          }
        }
      }
      // Kill Reward: Award 25% of unit cost to enemy (40% snowballed too hard)
      const reward = isBoss(u.type) ? BOSSES[u.type].bounty : u.colossus ? COLOSSUS_BOUNTY : Math.floor(((UNIT_CONFIG[u.type] as any).cost || 0) * 0.25 * cardModsRef.current[u.team === Team.WEST ? Team.EAST : Team.WEST].bounty);
      if (u.colossus) {
        callout(2, 'Colossus down', `${teamName(u.team === Team.WEST ? Team.EAST : Team.WEST)} collects $${COLOSSUS_BOUNTY}`, u.team === Team.WEST ? Team.EAST : Team.WEST);
        fireball(u.position.x, u.position.y, 58);
        shakeRef.current = Math.max(shakeRef.current, 12);
      }
      if (reward > 0) {
        const killerTeam = u.team === Team.WEST ? Team.EAST : Team.WEST;
        moneyRef.current[killerTeam] += reward;
        // Bounty popup at the kill site — only for meaningful rewards so
        // massed squad deaths don't wallpaper the field with text
        if (reward >= 15) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: u.position.x, y: u.position.y },
            velocity: { x: 0, y: 0.5 },
            life: 60,
            color: '#4ade80',
            size: 5,
            text: `+$${reward}`,
          });
        }
      }

      if (u.tag) opRef.current?.gone.push({ tag: u.tag, type: u.type, through: false, x: u.position.x, sec: simNow() / 1000 });
      if (isBoss(u.type)) {
        const by = u.team === Team.WEST ? Team.EAST : Team.WEST;
        throesRef.current.push({ id: u.id, type: u.type, team: u.team, x: u.position.x, y: u.position.y, vx: u.vel?.x ?? 0, vy: u.vel?.y ?? 0, rot: facingOf(u), at: tickCountRef.current });
        callout(3, `${BOSSES[u.type].name} destroyed`, `${teamName(by)} collects $${reward}. Clear the wreck: it is about to blow`, by);
        cue('bossdown', by);
        soundService.playRoar(u.position.x, 0.6);
        shockCam(u.position.x, 0.5);
        shakeRef.current = Math.max(shakeRef.current, 10);
      } else if (u.type === UnitType.APC) {
        // Survivors bail out of the wreck — but only if the squad was still
        // aboard; a deployed APC has already put them on the ground.
        soundService.playLargeExplosion(u.position.x);
        fireball(u.position.x, u.position.y, 24);
        const soldierCfg = UNIT_CONFIG[UnitType.SOLDIER];
        for (let si = 0; si < (u.deployed ? 0 : APC_SQUAD); si++) {
          unitsRef.current.push({
            id: simId(), team: u.team, type: UnitType.SOLDIER,
            position: { x: u.position.x + (si - 1) * 16, y: u.position.y + (srand() - 0.5) * 20 },
            state: UnitState.MOVING, health: soldierCfg.health, maxHealth: soldierCfg.health,
            attackCooldown: 0, targetId: null, width: soldierCfg.width, height: soldierCfg.height,
            spawnTime: simNow(), isInCover: false
          });
          kitOut(unitsRef.current[unitsRef.current.length - 1]);
        }
        for (let k = 0; k < 15; k++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: u.position.x + (Math.random() - 0.5) * 40, y: u.position.y + (Math.random() - 0.5) * 30 },
            life: 45, color: k % 2 === 0 ? '#ef4444' : '#f97316', size: 8 + Math.random() * 10
          });
        }
      } else if ((UNIT_CONFIG[u.type] as any).isFlying) {
        // Aircraft used to blink out of the sky without a sound. Pieces fly, and what is
        // left of it comes down on its own account and blows up where it lands (bringDown).
        soundService.playExplosionSound(u.position.x);
        bringDown(u);
        fireball(u.position.x, u.position.y, u.type === UnitType.DRONE ? 6 : 13, ALTITUDE[u.type]);
        for (let k = 0; k < (u.type === UnitType.DRONE ? 4 : 10); k++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: u.position.x + (Math.random() - 0.5) * 18, y: u.position.y + (Math.random() - 0.5) * 12 },
            velocity: { x: (Math.random() - 0.5) * 1.8, y: (Math.random() - 0.5) * 1.2 },
            drag: 0.98, life: 34 + Math.random() * 26, color: k % 2 === 0 ? '#f97316' : '#44403c',
            size: 1.2 + Math.random() * 2, alt: ALTITUDE[u.type]! + Math.random() * 10, altVel: 0.2 + Math.random() * 0.5, fall: 0.025,
          });
        }
      } else if (isMechanical(u.type)) {
        soundService.playLargeExplosion(u.position.x);
        if (u.type === UnitType.GUNBOAT) bringDown(u);
        fireball(u.position.x, u.position.y, u.type === UnitType.JEEP ? 18 : u.type === UnitType.MAMMOTH ? 42 : 27);
        particlesRef.current.push({ id: generateId(), position: { ...u.position }, life: 14, color: '#fdba74', size: 34, isShockwave: true });
        shakeRef.current = Math.max(shakeRef.current, u.type === UnitType.JEEP ? 1.2 : u.type === UnitType.MAMMOTH ? 5 : 2.4);
        for (let k = 0; k < 15; k++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: u.position.x + (Math.random() - 0.5) * 30, y: u.position.y + (Math.random() - 0.5) * 30 },
            life: 45, color: k % 2 === 0 ? '#ef4444' : '#f97316', size: 8 + Math.random() * 10,
            alt: 4 + Math.random() * 16, altVel: 0.5 + Math.random() * 0.7
          });
        }
      } else if (u.type === UnitType.SOLDIER || u.type === UnitType.SPECIAL_FORCES || u.type === UnitType.AIRBORNE ||
                 u.type === UnitType.SNIPER || u.type === UnitType.FLAMETHROWER || u.type === UnitType.MEDIC || u.type === UnitType.ENGINEER ||
                 u.type === UnitType.MORTAR) {
        // He screams, and the dust flies where he goes down. (The pool of blood meant
        // to lie here was a puff like all the others, and stood over him as a red dome.)
        soundService.playScreamSound(u.position.x);
        for (let k = 0; k < 4; k++) particlesRef.current.push({
          id: generateId(), position: { x: u.position.x + (Math.random() - 0.5) * 12, y: u.position.y + (Math.random() - 0.5) * 9 },
          velocity: { x: (Math.random() - 0.5) * 0.8, y: (Math.random() - 0.5) * 0.6 }, drag: 0.92,
          life: 30 + Math.random() * 16, color: k % 2 ? '#8a7a58' : '#b9a476', size: 2 + Math.random() * 2, alt: 1.5, altVel: 0.1,
        });
        // What was left in the tanks on his back. For the eye: it burns nobody
        if (u.type === UnitType.FLAMETHROWER) { fireball(u.position.x, u.position.y, 9, 9); soundService.playFlameSound(u.position.x); }
      }

      // Corpse / wreck left on the battlefield
      const cfg = UNIT_CONFIG[u.type] as any;
      const isInfantryDeath = u.type === UnitType.SOLDIER || u.type === UnitType.SPECIAL_FORCES || u.type === UnitType.AIRBORNE ||
        u.type === UnitType.SNIPER || u.type === UnitType.FLAMETHROWER || u.type === UnitType.MEDIC || u.type === UnitType.ENGINEER ||
        u.type === UnitType.MORTAR;
      const isVehicleDeath = getMoveClass(u.type) !== 'foot' && !isBoss(u.type) && u.type !== UnitType.TESLA;
      if (isInfantryDeath) {
        // Every fallen man is an animated model, so a massacre must not pile them up
        const fallen = particlesRef.current.filter(p => p.isCorpse);
        if (fallen.length >= FALLEN_MAX) particlesRef.current.splice(particlesRef.current.indexOf(fallen[0]), 1);
        const blown = u.blown && simNow() - u.blown.at < 200 ? u.blown : undefined;
        const throwX = blown ? u.position.x - blown.x : 0, throwY = blown ? u.position.y - blown.y : 0;
        const throwD = Math.hypot(throwX, throwY) || 1;
        particlesRef.current.push({
          id: generateId(),
          position: { ...u.position },
          life: FALLEN_LIFE,
          color: u.team === Team.WEST ? cfg.colorWest : cfg.colorEast,
          size: 14,
          isCorpse: true,
          fallen: { type: u.type, team: u.team, id: u.id, grade: u.grade },
          rot: facingOf(u) + (Math.random() - 0.5) * 1.5, // nobody falls like the man beside him
          ...(blown ? { toss: 10 + Math.random() * 16, velocity: { x: throwX / throwD * 1.3, y: throwY / throwD * 1.3 }, drag: 0.95 } : {}),
        });
      }
      // A kill on a bridge deck or in the water leaves no hulk (it goes over
      // the side) — a wreck there would steer the column off the crossing.
      const onCrossing = terrainRef.current.some(b =>
        (b.type === 'bridge' && Math.abs(u.position.x - b.x) < (b.width || 85) / 2 + 14 && Math.abs(u.position.y - b.y) < (b.height || 40) / 2 + 14) ||
        (b.type === 'river' && !!b.width && Math.abs(u.position.y - b.y) < 12 && Math.abs(u.position.x - b.x) < b.width / 2 + 6));
      // Bail Out: the crew of a knocked-out vehicle fights on, on foot
      if (isVehicleDeath && cardModsRef.current[u.team].bailout) {
        for (let k = 0; k < BAILOUT_CREW; k++) {
          spawnUnit(u.team, UnitType.SOLDIER, {
            absolutePos: { x: u.position.x + (k * 2 - 1) * 14, y: Math.max(HORIZON_Y + 12, Math.min(CANVAS_HEIGHT - 12, u.position.y + 10)) },
          });
        }
      }
      if (isVehicleDeath && !onCrossing) {
        // The vehicle stays on the field as a burning hulk: real terrain —
        // infantry cover behind it, vehicles steer around it, and it burns
        // down to a smoldering shell before sinking away (upkeep pass above).
        const wrecks = terrainRef.current.filter(t => t.type === 'wreck');
        if (wrecks.length >= WRECK_MAX) {
          const oldest = wrecks.reduce((a, b) => (a.health ?? 0) < (b.health ?? 0) ? a : b);
          terrainRef.current.splice(terrainRef.current.indexOf(oldest), 1);
        }
        terrainRef.current.push({
          id: simId(), x: u.position.x, y: u.position.y, type: 'wreck',
          size: u.type === UnitType.MAMMOTH ? 22 : getMoveClass(u.type) === 'tracked' ? 16 : 11,
          wreckOf: u.type, wreckTeam: u.team, state: 'burning', health: WRECK_LIFE_TICKS, rot: facingOf(u),
        });
        // Initial smoke column off the fresh kill
        for (let k = 0; k < 10; k++) {
          particlesRef.current.push({
            id: generateId(),
            position: { x: u.position.x + (Math.random() - 0.5) * 16, y: u.position.y + (Math.random() - 0.5) * 12 },
            velocity: { x: (Math.random() - 0.5) * 0.3, y: (Math.random() - 0.5) * 0.3 },
            drag: 0.99,
            life: 90 + Math.random() * 160,
            color: k % 3 === 0 ? '#292524' : k % 2 === 0 ? '#44403c' : '#57534e',
            size: 6 + Math.random() * 9,
            alt: 8 + Math.random() * 8,
            altVel: 0.35 + Math.random() * 0.45
          });
        }
      }
    });

    // Veterancy: credit kills and promote survivors
    deadUnits.forEach(u => {
      if (heroRef.current[u.team]?.id === u.id) heroRef.current[u.team]!.alive = false;
      if (!u.lastAttackerId) return;
      const killer = unitsRef.current.find(k => k.id === u.lastAttackerId && k.health > 0);
      if (!killer) return;
      killer.kills = (killer.kills || 0) + 1;
      if (killer.byHand) { helmRef.current[killer.team].kills++; wheelKillsRef.current[killer.team]++; }
      const hero = heroRef.current[killer.team];
      if (!hero || killer.kills > hero.kills) {
        heroRef.current[killer.team] = { id: killer.id, type: killer.type, kills: killer.kills, veterancy: killer.veterancy || 0, alive: true };
      }
      const newVet = vetOf(killer.kills);
      if (newVet > (killer.veterancy || 0) && !isBoss(killer.type)) { // a rank also mends its man: a boss would never go down
        killer.veterancy = newVet;
        if (heroRef.current[killer.team]?.id === killer.id) heroRef.current[killer.team]!.veterancy = newVet;
        if (newVet === 3) {
          pushEvent('kill', `${teamName(killer.team)} ${unitLabel(killer.type)} made ACE: ${killer.kills} kills`, killer.team);
          callout(1, 'Ace', `${teamName(killer.team)} ${unitLabel(killer.type)}: ${killer.kills} kills`, killer.team);
          cue('ace', killer.team);
        }
        const bonus = 1 + 0.1 * newVet;
        killer.maxHealth = Math.floor((UNIT_CONFIG[killer.type] as any).health * (killer.hpMult ?? 1) * bonus);
        killer.health = Math.min(killer.health + 18, killer.maxHealth);
        particlesRef.current.push({
          id: generateId(),
          position: { x: killer.position.x, y: killer.position.y - 16 },
          velocity: { x: 0, y: -0.45 },
          drag: 0.97,
          life: 100,
          color: '#fbbf24',
          size: 9,
          text: '★'.repeat(newVet),
        });
      }
    });

    unitsRef.current = unitsRef.current.filter(u => u.health > 0 && !u.boarded);

    // @lat: [[lat.md/cpu-ai#CPU opponent#What it buys]]
    // CPU AI — strategic commander for either side (or both, in spectator mode)
    for (const ME of cpuRef.current.teams) {
      const FOE = ME === Team.EAST ? Team.WEST : Team.EAST;
      const DIFF = CPU_DIFFICULTY[levelBySide?.[ME] ?? cpuRef.current.difficulty];
      const PERS = CPU_PERSONALITY[cpuRef.current.persona];

      cpuTimerRef.current[ME] += 1;
      moneyRef.current[ME] += DIFF.incomeBonus; // difficulty economy edge

      // Battlefield snapshot (computed every frame for adaptive timing)
      const myActive = unitsRef.current.filter(u => u.team === ME && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM);
      const foeActive = unitsRef.current.filter(u => u.team === FOE && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM);
      const scoreDiff = gameModeRef.current === 'basehp'
        ? baseHPRef.current[ME] - baseHPRef.current[FOE]  // + = CPU winning
        : (scoreRef.current[ME] - scoreRef.current[FOE]) * (gameModeRef.current === 'ctf' ? 100 / CTF.wins : 1);   // + = CPU winning

      // Assaults: announced, gathered, sent in together (assault.ts)
      const attack = assaultRef.current[ME], nowTick = tickCountRef.current;
      if (DIFF.assault && gameModeRef.current !== 'flags' && (assaultByRef.current?.includes(ME) ?? true)) {
        const rest = () => { attack.men.forEach(u => { u.muster = u.sent = undefined; }); assaultRef.current[ME] = idle(nowTick + DIFF.assault); };
        if (attack.phase === 'wait') {
          if (!attack.until) attack.until = DIFF.assault; // the first one needs an army
          if (nowTick >= attack.until) {
            const next = stancesRef.current[ME] === 'retreat' || nowTick < counterRef.current[ME].pushUntil ? null : plan(ME, myActive, foeActive);
            if (!next) attack.until = nowTick + ASSAULT.retry;
            else {
              assaultRef.current[ME] = { ...next, phase: 'gather', until: nowTick + ASSAULT.gather };
              next.men.forEach((u, i) => { u.muster = placeOf(next, ME, i, u); u.sent = nowTick + ASSAULT.gather + ASSAULT.push; u.isInCover = false; });
              callout(2, 'Assault', `${teamName(ME)} gathers its men ${LANES[next.lane]}`, ME);
              pushEvent('command', `${teamName(ME)} masses for an assault ${LANES[next.lane]}`, ME);
              cue('assault', ME);
            }
          }
        } else if (beaten(attack)) {
          callout(2, 'Assault beaten off', `${stillUp(attack)} of ${attack.men.length} ${teamName(ME)} units left`, FOE);
          pushEvent('command', `${teamName(FOE)} beats off the assault`, FOE);
          cue('repelled', ME);
          rest();
        } else if (attack.phase === 'gather') {
          // Rings where they stand, unless there is a fog to hide them
          if (nowTick % 60 === 0 && !fogOnRef.current) particlesRef.current.push({ id: generateId(), position: { x: attack.x, y: attack.y }, life: 30, color: ME === Team.WEST ? '#60a5fa' : cbRef.current ? '#fbbf24' : '#f87171', size: 70, isShockwave: true });
          if (nowTick >= attack.until) {
            attack.phase = 'push';
            attack.until = nowTick + ASSAULT.push;
            attack.men.forEach(u => { u.muster = undefined; });
            stancesRef.current[ME] = 'advance';
            rallyRef.current[ME].until = Math.max(rallyRef.current[ME].until, simNow() + ASSAULT.surge);
            soundService.playWhistle(attack.x);
          }
        } else if (nowTick >= attack.until) rest();
        else if (nowTick % 15 === 0) {
          for (const u of attack.men) {
            if (u.health > 0 && !u.boarded && !u.scored && CHARGERS.has(u.type) && nowTick >= (u.abilityReadyAt ?? 0) &&
                foeActive.some(f => !(UNIT_CONFIG[f.type] as any).isFlying && gap(u, f) < ASSAULT.charge)) sendOff(u);
          }
        }
      }
      const attacking = assaultRef.current[ME].phase;

      // Adaptive spawn rate: faster when losing or outnumbered
      const isUnderPressure = myActive.length < foeActive.length - 2 || scoreDiff < -12;
      const spawnInterval = Math.round((isUnderPressure ? 88 : 145) * DIFF.interval);

      const goal = savingRef.current[ME];
      const alarm = foeActive.some(u => !(UNIT_CONFIG[u.type] as any).isFlying && (ME === Team.WEST ? u.position.x : CANVAS_WIDTH - u.position.x) < CPU_ALARM);
      if (goal && (alarm || tickCountRef.current >= goal.until)) savingRef.current[ME] = null; // needs must
      const short = !!savingRef.current[ME] && moneyRef.current[ME] < (UNIT_CONFIG[savingRef.current[ME]!.type] as any).cost;
      if (cpuTimerRef.current[ME] >= spawnInterval && !short) {
        cpuTimerRef.current[ME] = 0;

        // CPU generalship: read the balance of forces and set the army stance —
        // fall back to regroup (and heal) when outmatched, dig in when slightly
        // weaker, push when stronger. This is the main brake on blowouts: a
        // losing CPU that keeps marching everything forward just feeds the
        // meatgrinder and gets pinned at its own spawn. Hard reads the balance
        // early and reacts decisively; normal only pulls back once it's clearly
        // losing (preserving the difficulty gap); easy never regroups.
        if (DIFF.stanceIQ || DIFF.commands > 0) {
          const val = (us: Unit[]) => us.reduce((s, u) => s + ((UNIT_CONFIG[u.type] as any).cost || 0), 0);
          const myVal = val(myActive), foeVal = val(foeActive);
          const retreatAt = DIFF.stanceIQ ? 0.5 : 0.4;
          const holdAt = DIFF.stanceIQ ? 0.75 : 0.6;
          let desired: Stance = foeVal > 200 && myVal < foeVal * retreatAt ? 'retreat'
            : foeVal > 200 && myVal < foeVal * holdAt ? 'hold'
            : 'advance';
          // Doctrine tie-break only: a holder digs in unless clearly stronger,
          // a thruster keeps pushing where the book says dig in. A retreat read
          // is never overridden — doctrine doesn't get the army encircled.
          if (PERS.stanceBias === 'hold' && desired === 'advance' && foeVal > 200 && myVal < foeVal * 1.05) desired = 'hold';
          else if (PERS.stanceBias === 'advance' && desired === 'hold') desired = 'advance';
          // Reserves that wait for better odds are just more targets
          if (attacking === 'push' || tickCountRef.current < counterRef.current[ME].pushUntil) desired = 'advance';
          if (stancesRef.current[ME] !== desired) {
            stancesRef.current[ME] = desired;
            pushEvent('command', `${teamName(ME)} army ${desired === 'retreat' ? 'falls back to regroup' : desired === 'hold' ? 'digs in' : 'advances'}!`, ME);
          }
        }

        // Team commands come out of the wallet BEFORE unit shopping so the
        // affordability snapshot below stays accurate. `commands` scales how
        // eagerly this difficulty invests (easy never does).
        if (DIFF.commands > 0) {
          const lvl = incomeLevelRef.current[ME];
          if (lvl < INCOME_UPGRADE_MAX &&
              moneyRef.current[ME] > INCOME_UPGRADE_BASE_COST * (lvl + 1) + 350 &&
              srand() < 0.3 * DIFF.commands * PERS.commandBias) {
            runCommand(ME, 'income');
          }
          // And one step for whatever it has bought most of
          if ((!UPGRADES_FOR || ME === UPGRADES_FOR) && stancesRef.current[ME] !== 'retreat' && srand() < 0.3 * DIFF.commands * PERS.commandBias) {
            const spent: Partial<Record<UnitType, number>> = {};
            for (const [t, n] of Object.entries(typeStatsRef.current[ME].spawned) as [UnitType, number][]) spent[t] = n * (UNIT_CONFIG[t] as any).cost / (t === UnitType.SOLDIER ? 3 : t === UnitType.AIRBORNE ? AIRBORNE_STICK : 1);
            const next = wish(spent, upgradesRef.current[ME], moneyRef.current[ME], t => factionAllowed(ME, t, asymOnRef.current) && !bannedRef.current?.[ME]?.includes(t));
            if (next) upgrade(ME, next);
          }
          const myGroundCount = myActive.filter(u => !(UNIT_CONFIG[u.type] as any).isFlying).length;
          if (myGroundCount >= 8 && moneyRef.current[ME] > RALLY_COST + 250 && srand() < 0.12 * DIFF.special * DIFF.commands * PERS.commandBias) {
            runCommand(ME, 'rally'); // validates its own cooldown
          }
        }

        const money = moneyRef.current[ME];

        // --- Threat analysis ---
        const foeUnits = unitsRef.current.filter(u => u.team === FOE);
        const airThreats    = foeUnits.filter(u => u.type === UnitType.HELICOPTER || u.type === UnitType.DRONE || u.type === UnitType.FIGHTER).length + (foeUnits.some(u => u.type === UnitType.ZEPPELIN) ? 3 : 0);
        const armorThreats  = foeUnits.filter(u => u.type === UnitType.TANK || u.type === UnitType.APC).length + 2 * foeUnits.filter(u => u.type === UnitType.MAMMOTH).length + (foeUnits.some(u => isBoss(u.type) && u.type !== UnitType.ZEPPELIN) ? 3 : 0);
        const infThreats    = foeUnits.filter(u => u.type === UnitType.SOLDIER || u.type === UnitType.SPECIAL_FORCES || u.type === UnitType.AIRBORNE || u.type === UnitType.FLAMETHROWER).length;
        // Foe front line: their furthest advance toward the CPU's edge
        const foeFrontX     = foeUnits.length > 0
          ? (FOE === Team.WEST ? Math.max(...foeUnits.map(u => u.position.x)) : Math.min(...foeUnits.map(u => u.position.x)))
          : (FOE === Team.WEST ? 0 : CANVAS_WIDTH);

        const myHasAA     = myActive.some(u => u.type === UnitType.ANTI_AIR);
        const myHasMedic  = myActive.some(u => u.type === UnitType.MEDIC);
        const myHasTesla  = myActive.some(u => u.type === UnitType.TESLA);
        const myInfCount  = myActive.filter(u => u.type === UnitType.SOLDIER || u.type === UnitType.SPECIAL_FORCES).length;

        // Helper: add weight only if affordable
        // Affordable AND on this side's roster — every counter-pick, tactic
        // roll and fallback goes through here, so the CPU never wastes a cycle
        // wanting the other doctrine's exclusives
        const can = (t: UnitType) => money >= (UNIT_CONFIG[t] as any).cost && factionAllowed(ME, t, asymOnRef.current) &&
          !bannedRef.current?.[ME]?.includes(t);
        const prio: Partial<Record<UnitType, number>> = {};
        // A battery, not an army. Guns outrange everything and stay out of
        // reach, so they pile up: matches ended with 16 of them glaring across
        // a river and nobody left to cross it.
        const gunsFull = (t: UnitType) => (t === UnitType.ARTILLERY || t === UnitType.ROCKET_LAUNCHER || t === UnitType.MORTAR) &&
          myActive.filter(u => u.type === t).length >= CPU_BATTERY_MAX * (PERS.unitBias[t] && PERS.unitBias[t]! > 1 ? 1.5 : 1);
        // Persona doctrine multiplies every weight — counter-picks included, so
        // a specialist under-invests in answers it dislikes but never skips them
        // (table biases are clamped to ≥0.3 by convention).
        // Not in an operation, where only the harness has a commander (?op=…&auto=hard):
        // against waves, on little money, saving took 4 of 12 marches instead of 9
        const saves = DIFF.saves && !alarm && !opRef.current;
        const wants = (t: UnitType) => can(t) || (saves && (UNIT_CONFIG[t] as any).cost <= CPU_SAVE_MAX && factionAllowed(ME, t, asymOnRef.current) && !bannedRef.current?.[ME]?.includes(t));
        const add = (t: UnitType, w: number) => { if (wants(t) && !gunsFull(t)) prio[t] = (prio[t] || 0) + w * (PERS.unitBias[t] ?? 1); };

        // --- Counter-picks (emergency priority) ---
        // Lower difficulties often fail to read the foe's composition and
        // just build from the general pool below.
        if (srand() < DIFF.counterSmart) {
          if (foeUnits.some(u => u.type === UnitType.ZEPPELIN) && myActive.filter(u => u.type === UnitType.ANTI_AIR).length < 3) add(UnitType.ANTI_AIR, 14);
          if (foeUnits.some(u => u.type === UnitType.WALKER || u.type === UnitType.MOLE)) add(UnitType.TANK, 8);
          if (airThreats >= 2 && !myHasAA)  add(UnitType.ANTI_AIR, 10);
          else if (airThreats >= 1 && !myHasAA) add(UnitType.ANTI_AIR, 5);
          if (airThreats >= 2) add(UnitType.FIGHTER, 4);
          if (infThreats >= 4) add(UnitType.MORTAR, 3);
          if (infThreats >= 7) add(UnitType.ROCKET_LAUNCHER, 2);
          if (armorThreats >= 3)               { add(UnitType.ARTILLERY, 6); add(UnitType.HELICOPTER, 4); add(UnitType.MAMMOTH, 2); }
          else if (armorThreats >= 1)          add(UnitType.ARTILLERY, 3);
          if (infThreats >= 6 && !myHasTesla) add(UnitType.TESLA, 7);
          else if (infThreats >= 4)            { add(UnitType.FLAMETHROWER, 4); add(UnitType.TESLA, 3); }
          else if (infThreats >= 2)            add(UnitType.FLAMETHROWER, 2);
        }

        // --- Support ---
        if (!myHasMedic && myInfCount >= 3) add(UnitType.MEDIC, 5);
        const foeMines = foeUnits.filter(u => u.type === UnitType.MINE_PERSONAL || u.type === UnitType.MINE_TANK).length;
        if (foeMines >= 2) add(UnitType.ENGINEER, 5);
        else if (foeMines >= 1) add(UnitType.ENGINEER, 2);
        // Broken bridges on my half of the map need an engineer
        const myHasEngineer = myActive.some(u => u.type === UnitType.ENGINEER);
        const brokenBridgesMySide = terrainRef.current.filter(b =>
          b.type === 'bridge' && b.state === 'broken' &&
          (ME === Team.WEST ? b.x < CANVAS_WIDTH / 2 + 60 : b.x > CANVAS_WIDTH / 2 - 60)
        ).length;
        if (brokenBridgesMySide > 0 && !myHasEngineer) add(UnitType.ENGINEER, 6);
        // A banged-up armored column is worth a mechanic: he is the only way to
        // put HP back into a tank without walking it home.
        const myHurtArmor = myActive.filter(u => isMechanical(u.type) && u.health < u.maxHealth * 0.7).length;
        if (myHurtArmor >= 2 && !myHasEngineer) add(UnitType.ENGINEER, 5);
        else if (myHurtArmor >= 1 && !myHasEngineer) add(UnitType.ENGINEER, 2);

        // --- General composition ---
        add(UnitType.TANK, 3);
        add(UnitType.MAMMOTH, 1);
        add(UnitType.ROCKET_LAUNCHER, 1);
        add(UnitType.SOLDIER, 3);
        add(UnitType.SNIPER, 2);
        add(UnitType.HELICOPTER, 2);
        add(UnitType.APC, 2);
        add(UnitType.ARTILLERY, 1);
        add(UnitType.ANTI_AIR, 1);
        add(UnitType.DRONE, 1);
        add(UnitType.SPECIAL_FORCES, 1);
        add(UnitType.FLAMETHROWER, 1);
        add(UnitType.JEEP, 2);
        add(UnitType.MORTAR, 1);
        add(UnitType.FIGHTER, 1);
        if (myInfCount >= 4) add(UnitType.TRANSPORT, 2);
        // Riflemen rob trains: have some at the track when it comes
        if (trainOnRef.current && (trainRef.current || nextTrainRef.current - tickCountRef.current < 900)) add(UnitType.SOLDIER, 3);

        // --- Special tactics (override normal spawn with a chance) ---
        let specialSpawned = false;

        // Burn the foe out of a strongpoint. A garrisoned house shelters its
        // troops from rifle fire, but an airstrike levels the whole structure —
        // so when the enemy is dug into a building, call one in on the fullest
        // one. (This is the CPU's only use of the airstrike, and the answer to
        // the occupiable-buildings the human can turtle in.)
        const foeForts = terrainRef.current.filter(b =>
          b.type === 'building' && b.occupiable && b.state !== 'burnt' &&
          b.occupant === FOE && (b.garrisonUnits?.length || 0) >= 3);
        // Air Command gate: don't roll (or burn the one special slot per cycle)
        // on ordnance the squadron can't launch yet. spawnUnit would veto it
        // anyway — this keeps the CPU's tactics reads honest.
        const airReady = tickCountRef.current >= airOpsRef.current[ME];
        if (!specialSpawned && airReady && can(UnitType.AIRSTRIKE) && foeForts.length > 0 && srand() < 0.3 * DIFF.special * PERS.tactic.airstrike) {
          const fort = foeForts.reduce((a, b) => ((b.garrisonUnits?.length || 0) > (a.garrisonUnits?.length || 0) ? b : a));
          if (spawnUnit(ME, UnitType.AIRSTRIKE, { absolutePos: { x: fort.x, y: fort.y } }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.AIRSTRIKE] as any).cost;
            specialSpawned = true;
          }
        }

        // Smoke blinds the foe's long-range battery: dropped ON their
        // artillery/snipers/mortars, the cloud stops them firing out while my
        // units close the distance. (Never on my own troops — smoke blocks
        // targeting both ways, so that would blind my own push.) Used to fire
        // on a 0.2 reflex up to two clouds at once — the single biggest line in
        // the CPU's budget ($4.7k/session, more than it spent on tanks) and a
        // permanent grey haze over the field. Now one cloud at a time, and only
        // when the foe fields a real battery (≥3), so it's a considered play.
        const foeLongRange = foeUnits.filter(u => u.type === UnitType.ARTILLERY || u.type === UnitType.ROCKET_LAUNCHER || u.type === UnitType.SNIPER || u.type === UnitType.MORTAR);
        if (!specialSpawned && can(UnitType.SMOKE) && foeLongRange.length >= 3 && smokesRef.current.length < 1 && srand() < 0.14 * DIFF.special * PERS.tactic.smoke) {
          const cx = foeLongRange.reduce((s, u) => s + u.position.x, 0) / foeLongRange.length;
          const cy = foeLongRange.reduce((s, u) => s + u.position.y, 0) / foeLongRange.length;
          spawnUnit(ME, UnitType.SMOKE, { absolutePos: { x: cx, y: cy } });
          moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.SMOKE] as any).cost;
          specialSpawned = true;
        }

        // The foe is robbing the train and I am not: put it off the rails
        const gold = trainRef.current;
        if (!specialSpawned && gold && airReady && can(UnitType.MISSILE_STRIKE) && gold.taken[FOE] > gold.taken[ME] && goldLeft(gold) >= 160 && srand() < 0.35 * DIFF.special * PERS.tactic.missile) {
          const car = gold.cars[2];
          if (car.y > HORIZON_Y && car.y < CANVAS_HEIGHT && spawnUnit(ME, UnitType.MISSILE_STRIKE, { absolutePos: { x: car.x, y: Math.max(HORIZON_Y, Math.min(CANVAS_HEIGHT, car.y + gold.dir * 60)) } }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.MISSILE_STRIKE] as any).cost;
            specialSpawned = true;
          }
        }

        // The landmark: worth it when it catches more of theirs than of mine, or
        // when the change is good for whoever is as strong as I am right now
        const lm = landmarkRef.current;
        if (lm && !lm.fell && !opRef.current?.op.guard && DIFF.commands > 0 && tickCountRef.current > 2600) {
          const river = terrainRef.current.filter(t => t.type === 'river');
          const gain = appetite(lm, ME, unitsRef.current.filter(u => u.health > 0 && !(UNIT_CONFIG[u.type] as any).isFlying && u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM)
            .map(u => ({ x: u.position.x, y: u.position.y, team: u.team, worth: getMoveClass(u.type) === 'foot' ? 1 : 2.5 })),
            y => river.length ? river.reduce((a, b) => Math.abs(a.y - y) < Math.abs(b.y - y) ? a : b).x : lm.x, (river[0]?.width ?? 0) / 2);
          lm.marked[ME] = gain >= 3 || (lm.marked[ME] && gain >= 0);
          if (!specialSpawned && airReady && gain >= 4 && lm.hp < LANDMARK_HP * 0.75 && can(UnitType.MISSILE_STRIKE) && srand() < 0.3 * DIFF.special * PERS.tactic.missile &&
              spawnUnit(ME, UnitType.MISSILE_STRIKE, { absolutePos: { x: lm.x, y: Math.max(HORIZON_Y + 1, lm.y) } }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.MISSILE_STRIKE] as any).cost;
            specialSpawned = true;
          }
        }

        // A full depot of theirs: nothing on the field goes up as well for the money
        if (!specialSpawned && airReady && DIFF.commands > 0 && depotsRef.current.length && can(UnitType.MISSILE_STRIKE)) {
          const full = depotsRef.current.find((d, i) => d.owner === FOE && d.stock >= 3 && stateOf(depotsRef.current, i, tickCountRef.current) !== 'blown');
          if (full && srand() < 0.3 * DIFF.special * PERS.tactic.missile && spawnUnit(ME, UnitType.MISSILE_STRIKE, { absolutePos: { x: full.gx, y: full.gy } }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.MISSILE_STRIKE] as any).cost;
            specialSpawned = true;
          }
        }

        // Missile strike at enemy cluster
        if (!specialSpawned && airReady && can(UnitType.MISSILE_STRIKE) && foeUnits.length >= 6 && srand() < 0.25 * DIFF.special * PERS.tactic.missile) {
          const cx = foeUnits.reduce((s, u) => s + u.position.x, 0) / foeUnits.length;
          const cy = foeUnits.reduce((s, u) => s + u.position.y, 0) / foeUnits.length;
          if (spawnUnit(ME, UnitType.MISSILE_STRIKE, { absolutePos: { x: cx, y: cy } }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.MISSILE_STRIKE] as any).cost;
            specialSpawned = true;
          }
        }

        // Cruise missile at a big enemy cluster
        if (!specialSpawned && airReady && can(UnitType.CRUISE) && foeUnits.length >= 8 && srand() < 0.15 * DIFF.special * PERS.tactic.cruise) {
          const cx = foeUnits.reduce((s, u) => s + u.position.x, 0) / foeUnits.length;
          const cy = foeUnits.reduce((s, u) => s + u.position.y, 0) / foeUnits.length;
          if (spawnUnit(ME, UnitType.CRUISE, { absolutePos: { x: cx, y: cy } }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.CRUISE] as any).cost;
            specialSpawned = true;
          }
        }

        // Satellite laser on the foe's densest forward position when flush with cash
        if (!specialSpawned && can(UnitType.SATELLITE) && money > 600 && foeUnits.length >= 10 && srand() < 0.08 * DIFF.special * PERS.tactic.satellite) {
          const fwd = foeUnits.reduce((a, b) => (ME === Team.EAST ? a.position.x > b.position.x : a.position.x < b.position.x) ? a : b);
          spawnUnit(ME, UnitType.SATELLITE, { absolutePos: { x: fwd.position.x, y: fwd.position.y } });
          moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.SATELLITE] as any).cost;
          specialSpawned = true;
        }

        // Airborne drop behind foe lines when they push deep
        const foePushedDeep = FOE === Team.WEST ? foeFrontX > 450 : foeFrontX < 350;
        // A paradrop is a raid, not a staple. The CPU used to roll for one every
        // cycle (0.2) and sank $6-7k a session into sticks that died to a man —
        // the single biggest hole in its economy. It now raids rarely, and only
        // when the sampling below actually finds a hole to land in.
        if (!specialSpawned && airReady && can(UnitType.AIRBORNE) && foePushedDeep && srand() < 0.07 * DIFF.special * PERS.tactic.airborne) {
          // Drop into a GAP. This used to pick a blind random spot 80-200px from
          // the foe's edge — i.e. right on top of their spawn, the one place their
          // entire reinforcement stream walks through. The stick landed in the
          // middle of the enemy's production line and died to a man (100% losses).
          // Sample a few candidates behind their front and take the one furthest
          // from their nearest unit.
          const foeAlive = unitsRef.current.filter(u => u.team === FOE && u.health > 0 &&
            u.type !== UnitType.MINE_PERSONAL && u.type !== UnitType.MINE_TANK && u.type !== UnitType.NAPALM);
          let drop = { x: 0, y: 0 }, bestClear = -1;
          for (let s = 0; s < 8; s++) {
            const x = FOE === Team.WEST ? 70 + srand() * 210 : CANVAS_WIDTH - 280 + srand() * 210;
            const y = HORIZON_Y + 60 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 120);
            let nearest = Infinity;
            for (const u of foeAlive) {
              const d = Math.sqrt((u.position.x - x) ** 2 + (u.position.y - y) ** 2);
              if (d < nearest) nearest = d;
            }
            const clear = Math.min(nearest, 260);   // beyond ~260 it is all equally empty
            if (clear > bestClear) { bestClear = clear; drop = { x, y }; }
          }
          // No hole worth landing in — keep the money. Dropping anyway is how the
          // stick used to end up on top of the enemy's spawn.
          if (bestClear > 130 && spawnUnit(ME, UnitType.AIRBORNE, { absolutePos: drop }) !== false) {
            moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.AIRBORNE] as any).cost;
            specialSpawned = true;
          }
        }

        // Fortification doctrine (persona-gated — the balanced commander never
        // pours concrete): a bunker in the mid-band of my own half, anchoring
        // the ground my infantry falls back through. Capped so a turtle
        // doesn't spend the whole match walling itself in.
        if (!specialSpawned && PERS.bunker > 0 && can(UnitType.BUNKER) &&
            srand() < 0.12 * DIFF.special * PERS.bunker) {
          const myBunkers = myActive.filter(u => u.type === UnitType.BUNKER).length;
          if (myBunkers < 3) {
            const bx = ME === Team.WEST ? 150 + srand() * 180 : CANVAS_WIDTH - 330 + srand() * 180;
            const by = HORIZON_Y + 70 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 140);
            if (spawnUnit(ME, UnitType.BUNKER, { absolutePos: { x: bx, y: by } }) !== false) {
              moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.BUNKER] as any).cost;
              specialSpawned = true;
            }
          }
        }

        // Naval picket: anchor a gunboat on a river segment to guard crossings
        // (spawnUnit vetoes dry positions, so a failed roll costs nothing)
        if (!specialSpawned && can(UnitType.GUNBOAT) && money > 300 && srand() < 0.08 * DIFF.special * PERS.tactic.gunboat) {
          const rivers = mapType === MapType.URBAN ? [] : terrainRef.current.filter(t => t.type === 'river' && !t.frozen && !t.thaw && !t.lava);
          const myBoats = unitsRef.current.filter(u => u.team === ME && u.type === UnitType.GUNBOAT).length;
          if (rivers.length > 0 && myBoats < 2) {
            const seg = rivers[Math.floor(srand() * rivers.length)];
            const ok = spawnUnit(ME, UnitType.GUNBOAT, { absolutePos: { x: seg.x, y: seg.y } });
            if (ok !== false) {
              moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.GUNBOAT] as any).cost;
              specialSpawned = true;
            }
          }
        }

        // Tank mines when armor is a threat — laid just ahead of the foe's front line
        if (!specialSpawned && can(UnitType.MINE_TANK) && armorThreats >= 2 && srand() < 0.3 * DIFF.special * PERS.tactic.mines) {
          const mineX = ME === Team.EAST
            ? Math.min(Math.max(foeFrontX + 50, 530), 720)
            : Math.max(Math.min(foeFrontX - 50, 270), 80);
          const mineY = HORIZON_Y + 60 + srand() * (CANVAS_HEIGHT - HORIZON_Y - 120);
          spawnUnit(ME, UnitType.MINE_TANK, { absolutePos: { x: mineX, y: mineY } });
          moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.MINE_TANK] as any).cost;
          specialSpawned = true;
        }

        // And obstacles in the way of whichever of their hulls has come furthest, with room
        // enough for the guns to use the time
        if (!specialSpawned && can(UnitType.OBSTACLE) && (!OBSTACLES_FOR || ME === OBSTACLES_FOR) && armorThreats >= 2 && srand() < 0.28 * DIFF.special * PERS.tactic.mines) {
          const dir = ME === Team.WEST ? 1 : -1;
          let lead: Unit | null = null;
          for (const u of foeUnits) if (getMoveClass(u.type) !== 'foot' && !(UNIT_CONFIG[u.type] as any).isFlying && !u.boarded && (!lead || (lead.position.x - u.position.x) * dir > 0)) lead = u;
          if (lead) {
            const near = lead.position.x - dir * 95, x = ME === Team.WEST ? Math.max(130, Math.min(370, near)) : Math.min(CANVAS_WIDTH - 130, Math.max(CANVAS_WIDTH - 370, near)), y = lead.position.y + srand() * 24 - 12;
            if ((lead.position.x - x) * dir > 50 && !terrainRef.current.some(o => stands(o) && o.owner === ME && Math.abs(o.x - x) < 60 && Math.abs(o.y - y) < 30) &&
                spawnUnit(ME, UnitType.OBSTACLE, { absolutePos: { x, y } }) !== false) {
              moneyRef.current[ME] -= (UNIT_CONFIG[UnitType.OBSTACLE] as any).cost;
              specialSpawned = true;
            }
          }
        }

        if (!specialSpawned) {
          // Build weighted pool
          const pool: UnitType[] = [];
          for (const [type, weight] of Object.entries(prio) as [UnitType, number][]) {
            for (let w = 0; w < weight; w++) pool.push(type as UnitType);
          }

          // Saving strategy: if pool is all cheap filler and a valuable unit is 40% away, skip
          const bigTargets: UnitType[] = [UnitType.TANK, UnitType.TESLA, UnitType.HELICOPTER, UnitType.ANTI_AIR, UnitType.ARTILLERY];
          const savingFor = bigTargets.find(t => !can(t) && (UNIT_CONFIG[t] as any).cost <= money * 1.5);
          if (savingFor && pool.every(t => (UNIT_CONFIG[t] as any).cost < 70)) {
            // Skip this tick to save up
          } else {
            // Fallback if nothing prioritised: pick random affordable non-special
            if (pool.length === 0) {
              const noAiTypes = new Set([UnitType.AIRSTRIKE, UnitType.NUKE, UnitType.GUNSHIP, UnitType.NAPALM,
                                         UnitType.MISSILE_STRIKE, UnitType.AIRBORNE, UnitType.MINE_PERSONAL, UnitType.MINE_TANK, UnitType.OBSTACLE,
                                         UnitType.SATELLITE, UnitType.CRUISE, UnitType.BUNKER, UnitType.SMOKE, UnitType.GUNBOAT, UnitType.LEVIATHAN, UnitType.ZEPPELIN, UnitType.MOLE, UnitType.WALKER]);
              const affordable = (Object.keys(UNIT_CONFIG) as UnitType[]).filter(t => {
                const cost = (UNIT_CONFIG[t] as any).cost;
                return cost > 0 && cost <= money && !noAiTypes.has(t) && factionAllowed(ME, t, asymOnRef.current) &&
                  !bannedRef.current?.[ME]?.includes(t);
              });
              if (affordable.length > 0) pool.push(...affordable);
            }

            if (pool.length > 0) {
              const chosen = savingRef.current[ME]?.type ?? pool[Math.floor(srand() * pool.length)];
              const cost = (UNIT_CONFIG[chosen] as any).cost;
              savingRef.current[ME] = null;
              if (cost > money) { savingRef.current[ME] = { type: chosen, until: tickCountRef.current + CPU_SAVE_TICKS }; continue; }
              // Flank pressure (normal/hard): lean spawns toward flank posts
              // the CPU doesn't hold — easy keeps building blind
              let lane: SpawnLane | undefined;
              if (attacking !== 'wait') lane = (['top', 'mid', 'bot'] as const)[assaultRef.current[ME].lane]; // the next ones follow
              else if (DIFF.commands > 0 && srand() < 0.45) {
                // Lean toward any capture objective the CPU doesn't hold —
                // flank posts AND goldmines (they pay income, so contest them
                // like a post; and goldmines now sit at seeded spots, not always
                // on a flank). Classify each unheld objective by its field row
                // and let the existing top/mid/bot lanes carry the push.
                const midY = (HORIZON_Y + CANVAS_HEIGHT) / 2;
                const laneOf = (y: number): SpawnLane => y < midY - 45 ? 'top' : y > midY + 45 ? 'bot' : 'mid';
                const wanted = [...(gameModeRef.current === 'ctf' ? [] : flankCapsRef.current), ...goldMinesRef.current]
                  .filter(c => c.owner !== ME)
                  .map(c => laneOf(c.y));
                for (const b of bannersRef.current) if (!b.carrier) wanted.push(laneOf(b.y)); // where a flag is to be had
                if (wanted.length) lane = wanted[Math.floor(srand() * wanted.length)];
              }
              // Up the road to a depot of its own, unless the enemy is at the gates or it falls back
              const road = DIFF.commands > 0 && attacking !== 'gather' && !alarm && stancesRef.current[ME] !== 'retreat' ? roadTo(ME, chosen, lane) : null, here = unitsRef.current.length;
              if (road) unload(road, ME);
              if (chosen === UnitType.SOLDIER) {
                const soldierCfg = UNIT_CONFIG[UnitType.SOLDIER];
                const sqId = simId();
                const playTop = HORIZON_Y + 50, playH = CANVAS_HEIGHT - HORIZON_Y - 100;
                const laneY =
                  lane === 'top' ? playTop + srand() * (playH / 3) :
                  lane === 'bot' ? playTop + (2 * playH) / 3 + srand() * (playH / 3) :
                  playTop + srand() * playH;
                const men = squadOf(cardModsRef.current[ME]), hp = cardModsRef.current[ME].footHp;
                for (let si = 0; si < men; si++) {
                  unitsRef.current.push({
                    id: simId(), team: ME, type: UnitType.SOLDIER,
                    position: road ? { x: road.gx + (si % 2 ? 8 : -8), y: road.gy + Math.floor(si / 2) * 14 - 8 } : { x: ME === Team.WEST ? 30 : CANVAS_WIDTH - 30, y: Math.min(CANVAS_HEIGHT - 20, laneY + si * 12) },
                    state: UnitState.MOVING, health: soldierCfg.health * hp, maxHealth: soldierCfg.health * hp,
                    attackCooldown: 0, targetId: null, width: soldierCfg.width, height: soldierCfg.height,
                    spawnTime: simNow(), isInCover: false, squadId: sqId, ...(hp !== 1 ? { hpMult: hp } : {})
                  });
                  commission(unitsRef.current[unitsRef.current.length - 1]);
                  statsRef.current[ME].built++;
                  typeStatsRef.current[ME].spawned[UnitType.SOLDIER] = (typeStatsRef.current[ME].spawned[UnitType.SOLDIER] || 0) + 1;
                }
              } else {
                spawnUnit(ME, chosen, road ? { absolutePos: { x: road.gx, y: road.gy } } : lane ? { lane } : undefined);
              }
              if (road) fillPouches(here);
              moneyRef.current[ME] = Math.max(0, moneyRef.current[ME] - cost);
            }
          }
        }
      }
    }

    // UI Update Strategy:
    // 1. Force R3F re-render locally 60fps (for smooth movement)
    setFrame(f => f + 1);

    // Timeline sample for the victory-screen graph (a battle for the flags charts its tallies)
    // On the sim clock: a pause must not stretch the graph, nor 2x thin it out
    if (tickCountRef.current % 300 === 0) {
      const hp = gameModeRef.current === 'basehp';
      const stand = (t: Team) => gameModeRef.current === 'flags'
        ? flagGridRef.current.filter(f => f.owner === t).length
        : hp ? baseHPRef.current[t] : scoreRef.current[t];
      scoreHistoryRef.current.push({
        t: simNow(),
        w: stand(Team.WEST),
        e: stand(Team.EAST),
      });
      if (scoreHistoryRef.current.length > 400) scoreHistoryRef.current.shift();
    }

    // 2. Throttle App/UI updates to 10fps (for score/money/performance)
    if (Date.now() - lastUiUpdateRef.current > 100) {
      onGameStateChange({ units: fogFilterUnits(), projectiles: projectilesRef.current, particles: particlesRef.current, score: scoreRef.current, money: moneyRef.current, weather: weatherRef.current, weatherNext: { type: nextWeatherRef.current, at: weatherTimerRef.current }, wind: flammable ? windRef.current : undefined, depots: depotsRef.current.length ? depotsRef.current.map(d => ({ ...d })) : undefined, events: eventsRef.current, captureOwner: captureRef.current.owner, flankOwners: flankCapsRef.current.map(f => f.owner), mineOwners: goldMinesRef.current.map(m => m.owner), flagClock: gameModeRef.current === 'flags' ? { west: flagGridRef.current.filter(f => f.owner === Team.WEST).length, east: flagGridRef.current.filter(f => f.owner === Team.EAST).length, timeLeftSec: Math.max(0, Math.ceil((FLAGS_TICKS - tickCountRef.current) / 60)), overtime: flagsOvertimeRef.current } : undefined,
        banners: bannersRef.current.length ? { timeLeftSec: Math.max(0, Math.ceil((CTF.ticks - tickCountRef.current) / 60)), overtime: flagsOvertimeRef.current, wins: CTF.wins,
          of: Object.fromEntries(bannersRef.current.map(b => [b.team, { state: stateOfBanner(b), back: b.down === undefined ? undefined : Math.ceil((CTF.back - tickCountRef.current + b.down) / 60) }])) as NonNullable<GameState['banners']>['of'] } : undefined, incomeLevel: { ...incomeLevelRef.current }, upgrades: upgradesRef.current, rally: { [Team.WEST]: { ...rallyRef.current[Team.WEST] }, [Team.EAST]: { ...rallyRef.current[Team.EAST] } }, airOpsReadyIn: { [Team.WEST]: Math.max(0, Math.ceil((airOpsRef.current[Team.WEST] - tickCountRef.current) / 60)), [Team.EAST]: Math.max(0, Math.ceil((airOpsRef.current[Team.EAST] - tickCountRef.current) / 60)) }, baseHP: baseHPRef.current, matchPoint: matchPointLatest(), pointsMult: counterRulesRef.current ? escalationRef.current : undefined, force: forceRef.current ? { kind: forceRef.current.kind, inSec: Math.max(0, Math.ceil((forceRef.current.live - tickCountRef.current) / (60 * GAME_TEMPO))), hp: forceRef.current.kind === 'kraken' ? Math.max(0, forceRef.current.hp / KRAKEN_HP) : undefined } : undefined, landmark: landmarkState(), train: trainRef.current ? { gold: goldLeft(trainRef.current), west: trainRef.current.taken[Team.WEST], east: trainRef.current.taken[Team.EAST] } : undefined, bosses: unitsRef.current.filter(u => isBoss(u.type) && u.health > 0).map(u => ({ id: u.id, type: u.type as BossType, team: u.team, hp: u.health / u.maxHealth, stage: u.bossStage ?? 0, doing: u.dig ? { up: 'on the surface', dive: 'digging in', under: 'underground', warn: 'coming up' }[u.dig.phase] : u.coil ? { charge: 'charging', full: 'coil lit', dark: 'coil dark' }[u.coil.phase] : undefined })), op: opState(), callout: calloutRef.current, wheelKills: { ...wheelKillsRef.current }, foe: foe(), cues: cuesRef.current, cards: cardsOnRef.current ? { [Team.WEST]: { ...cardsRef.current[Team.WEST] }, [Team.EAST]: { ...cardsRef.current[Team.EAST] } } : undefined, tick: tickCountRef.current, simNowMs: simNow() });
      lastUiUpdateRef.current = Date.now();

      // Spatial listener: where the camera looks and how close it is. tx is
      // already in sim coordinates; dist ≈ 735 at whole-field framing.
      {
        const cam = camApiRef.current?.state();
        if (cam) soundService.setListener(cam.tx, Math.max(0, Math.min(1, (cam.dist - 200) / 535)));
      }

      // Adaptive march: intensity from the battle's actual temperature, tension from
      // the scoreboard. Computed here (10fps) — never on the sim tick. The sound
      // service owns the de-escalation hysteresis, so this can report raw levels.
      // "Firing" = inside the reload cycle: attackCooldown only rises when a shot
      // actually happens and drains to 0 on idle units. (UnitState.ATTACKING is
      // never assigned by the engine — counting it read a permanent zero, so the
      // march only ever escalated on a rally horn.)
      {
        const firing = unitsRef.current.reduce((n, u) => n + (u.attackCooldown > 0 && !u.boarded ? 1 : 0), 0);
        const rallyOn = simNow() < rallyRef.current[Team.WEST].until || simNow() < rallyRef.current[Team.EAST].until;
        const level = (firing > 15 || rallyOn) ? 2 : firing > 4 ? 1 : 0;
        // Tension = either side at match point. Points mode used to test
        // min(score) >= 90, i.e. BOTH sides at 90+, so a one-sided finish (the
        // usual kind) never got the tension layer.
        const tension = matchPointRef.current[Team.WEST] != null || matchPointRef.current[Team.EAST] != null;
        soundService.setMusicIntensity(level, tension);
        musicDebugRef.current = { calls: musicDebugRef.current.calls + 1, level: soundService.getMusicIntensity(), tension };
      }

      // Balance-telemetry hook for headless harnesses
      (window as any).__ewDebug = {
        elapsedMs: Date.now() - matchStartRef.current,
        tickCount: tickCountRef.current, // with elapsedMs: measured sim rate (GAME_TEMPO probe)
        simNowMs: simNow(), // sim clock — unit time-stamps compare against THIS, not Date.now()
        score: { ...scoreRef.current },
        baseHP: { ...baseHPRef.current },
        money: { WEST: Math.floor(moneyRef.current[Team.WEST]), EAST: Math.floor(moneyRef.current[Team.EAST]) },
        stats: statsRef.current,
        typeStats: typeStatsRef.current,
        unitCount: {
          WEST: unitsRef.current.filter(u => u.team === Team.WEST).length,
          EAST: unitsRef.current.filter(u => u.team === Team.EAST).length,
        },
        weather: weatherRef.current,
        weatherNext: nextWeatherRef.current,
        stances: { WEST: stancesRef.current[Team.WEST], EAST: stancesRef.current[Team.EAST] },
        cpuPersona: cpuRef.current.persona,
        smokes: smokesRef.current.length,
        particles: particlesRef.current.length,   // firing FX ride this array — watch it under sustained fire
        projectiles: projectilesRef.current.length,
        fxStats: { ...fxStatsRef.current },       // monotonic: particles CREATED by fire/impact, per shot and hit
        entrenched: unitsRef.current.filter(u => u.isEntrenched).length,
        grenades: () => fxStatsRef.current.grenades, // thrown so far, read now
        suppressed: unitsRef.current.filter(u => u.suppressedUntil && simNow() < u.suppressedUntil).length,
        music: { ...musicDebugRef.current }, // adaptive-march probe: calls is monotonic, level post-hysteresis
        // Ability probes
        camouflaged: unitsRef.current.filter(u => u.camouflaged).length,
        overdrive: unitsRef.current.filter(u => (u.abilityUntil ?? 0) > tickCountRef.current).length,
        c4: c4Ref.current.map(c => ({ x: Math.round(c.x), y: Math.round(c.y), fuse: c.fuse })),
        craters: () => cratersRef.current.map(cr => ({ x: Math.round(cr.x), y: Math.round(cr.y), size: Math.round(cr.size), natural: !!cr.natural })),
        captureOwner: captureRef.current.owner, // the centre flag
        goldmines: goldMinesRef.current.map(m => ({ x: m.x, y: m.y, owner: m.owner })),
        flagClock: gameModeRef.current === 'flags' ? {
          west: flagGridRef.current.filter(f => f.owner === Team.WEST).length,
          east: flagGridRef.current.filter(f => f.owner === Team.EAST).length,
          ticksLeft: Math.max(0, FLAGS_TICKS - tickCountRef.current),
          overtime: flagsOvertimeRef.current,
          flags: flagGridRef.current.map(f => ({ x: f.x, y: f.y, owner: f.owner })),
        } : undefined,
        // Capture the Flag, read now. giveBanner: the enemy's flag into the hands of the nearest man
        banners: () => ({ flags: bannersRef.current.map(b => ({ team: b.team, x: b.x, y: b.y, state: stateOfBanner(b), carrier: b.carrier })), score: { ...scoreRef.current }, errands: questsRef.current.size, stats: { ...bannerStatsRef.current }, overtime: flagsOvertimeRef.current, decided: matchDecided(), tick: tickCountRef.current }),
        setBanners: () => { bannersRef.current = setOut(); unitsRef.current.forEach(u => { u.banner = undefined; }); },
        giveBanner: (t: 'WEST' | 'EAST') => {
          const b = bannersRef.current.find(f => f.team !== t)!, man = unitsRef.current.filter(u => u.team === t).sort((p, q) => Math.hypot(p.position.x - b.x, p.position.y - b.y) - Math.hypot(q.position.x - b.x, q.position.y - b.y))[0];
          if (man) { b.carrier = man.id; b.down = undefined; man.banner = b.team; }
        },
        solids: () => terrainRef.current.filter(o => ['tree', 'rock', 'bush', 'building', 'crate', 'barrel', 'bunker'].includes(o.type)).map(o => ({ type: o.type, x: o.x, y: o.y })),
        shove: (id: string, x: number, y: number) => { const u = unitsRef.current.find(o => o.id === id); if (u) { u.position.x = x; u.position.y = y; } },
        setClock: (tick: number) => { tickCountRef.current = tick; },
        // Chain reactions: what can burn or go off, read now; light the nearest one; and
        // the wind, which a test may turn
        trees: () => terrainRef.current.filter(t => t.type === 'tree' || t.type === 'bush' || t.type === 'barrel').map(t => ({ type: t.type, x: t.x, y: t.y, state: t.state ?? 'normal' })),
        plant: (type: 'tree' | 'barrel' | 'crate' | 'rock' | 'building', x: number, y: number) => { terrainRef.current.push({ id: simId(), x, y, type, size: { tree: 40, barrel: 8, crate: 8, rock: 14, building: 24 }[type], health: type === 'barrel' || type === 'crate' ? 1 : undefined }); return terrainRef.current.at(-1)!.id; },
        ignite: (x: number, y: number) => {
          const o = terrainRef.current.filter(t => t.type === 'tree' || t.type === 'barrel').sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
          if (o?.type === 'barrel') breakProp(o); else if (o) ignite(o);
        },
        wind: (dir?: number, force = 1) => { if (dir !== undefined && !lockstep) windRef.current = { dir, force }; return { ...windRef.current, to: windTo(windRef.current) }; },
        vegDown: terrainRef.current.filter(t => (t.type === 'tree' || t.type === 'bush') && t.state === 'broken').length, // knockdown probe
        // Fog-of-war probes: cell state (0 hidden / 1 explored / 2 visible)
        fogOn: fogOnRef.current,
        asymOn: asymOnRef.current,
        fog: (team: 'WEST' | 'EAST', x: number, y: number) => fogCellState(team === 'WEST' ? Team.WEST : Team.EAST, x, y),
        incomeLevel: { ...incomeLevelRef.current },
        // Test hook: as on the first day: nothing upgraded, and Air Command ready. `only` the latter
        stock: (only = false) => { if (lockstep) return; if (!only) upgradesRef.current = { [Team.WEST]: {}, [Team.EAST]: {} }; airOpsRef.current = { [Team.WEST]: 0, [Team.EAST]: 0 }; },
        // Test hook: what is in the air, read now
        rounds: () => [...projectilesRef.current.map(p => ({ team: p.team, type: p.sourceType, damage: p.damage })), ...missilesRef.current.map(m => ({ team: m.team, type: 'bomb', damage: m.customDamage ?? UNIT_CONFIG[UnitType.MISSILE_STRIKE].damage }))],
        // Test hook: smoke and beams, read now
        clouds: () => [...smokesRef.current, ...lasersRef.current].map(s => ({ team: s.team, x: s.x, y: s.y, life: s.life, radius: s.radius })),
        // Test hooks: the levels, and the next step for a kind, at its price
        upgrades: () => ({ WEST: { ...upgradesRef.current[Team.WEST] }, EAST: { ...upgradesRef.current[Team.EAST] } }),
        upgrade: (t: 'WEST' | 'EAST', type: string) => { if (!lockstep) scheduleInput({ kind: 'upgrade', team: t === 'WEST' ? Team.WEST : Team.EAST, type: UnitType[type as keyof typeof UnitType] }); },
        rallyReadyAt: { WEST: rallyRef.current[Team.WEST].readyAt, EAST: rallyRef.current[Team.EAST].readyAt },
        rallyUntil: { WEST: rallyRef.current[Team.WEST].until, EAST: rallyRef.current[Team.EAST].until },
        unitOrders: unitsRef.current.filter(u => u.orders).length,
        airOps: {
          WEST: Math.max(0, airOpsRef.current[Team.WEST] - tickCountRef.current),
          EAST: Math.max(0, airOpsRef.current[Team.EAST] - tickCountRef.current),
        },
        flyovers: flyoversRef.current.length,
        hero: { WEST: heroRef.current[Team.WEST] && { ...heroRef.current[Team.WEST] }, EAST: heroRef.current[Team.EAST] && { ...heroRef.current[Team.EAST] } },
        callout: calloutRef.current,
        cards: { WEST: { ...cardsRef.current[Team.WEST] }, EAST: { ...cardsRef.current[Team.EAST] }, on: cardsOnRef.current },
        // Test hook: put a card straight into play, skipping the deal
        giveCard: (t: 'WEST' | 'EAST', id: string) => { playCard(t === 'WEST' ? Team.WEST : Team.EAST, id as CardId); },
        hardChoice: () => { dealHardChoice(); },
        bestStreak: { WEST: streakRef.current[Team.WEST].best, EAST: streakRef.current[Team.EAST].best },
        counter: { WEST: { ...counterRef.current[Team.WEST] }, EAST: { ...counterRef.current[Team.EAST] }, mult: escalationRef.current },
        matchPoint: { ...matchPointRef.current }, // sim ms each side reached match point (null = not yet)
        lastEvents: eventsRef.current.map(e => e.text), // feed is capped at 8, newest last
        wrecks: terrainRef.current.filter(t => t.type === 'wreck').map(w => ({
          x: Math.round(w.x), y: Math.round(w.y), of: w.wreckOf, health: w.health ?? 0,
        })),
        // River geometry for movement probes (ice crossings, bridge funnels)
        riverSegs: terrainRef.current.filter(t => t.type === 'river').map(s => ({
          x: Math.round(s.x), y: Math.round(s.y), w: s.width ?? 40, frozen: !!s.frozen, lava: !!s.lava, chasm: !!s.chasm,
        })),
        bridges: terrainRef.current.filter(t => t.type === 'bridge').map(b => ({
          x: Math.round(b.x), y: Math.round(b.y), w: b.width ?? 85, h: b.height ?? 40, state: b.state, natural: !!b.natural,
        })),
        obstacles: () => terrainRef.current.filter(t => t.type === 'obstacle').map(o => ({ id: o.id, x: o.x, y: o.y, owner: o.owner, health: o.health ?? 0, max: o.maxHealth ?? 0, state: o.state, in: (o.ready ?? 0) - tickCountRef.current })), // read now
        buildings: terrainRef.current.filter(t => t.type === 'building' && t.occupiable).map(b => ({
          x: Math.round(b.x), y: Math.round(b.y), occupant: b.occupant ?? null,
          garrison: b.garrisonUnits?.length ?? 0, capacity: b.capacity ?? 0,
          health: Math.round(b.health ?? 0), maxHealth: b.maxHealth ?? 0, state: b.state,
          rubble: !!b.isRubble,
        })),
        hills: terrainRef.current.filter(t => t.type === 'hill').map(h => ({ x: h.x, y: h.y, size: h.size })),
        selectedCount: (selectedIds ?? []).length,
        // Test hook: select the first n units of the first human team
        selectOwn: (n: number) => {
          const human = [Team.WEST, Team.EAST].find(t => !cpuRef.current.teams.includes(t));
          if (!human) return [];
          const ids = unitsRef.current.filter(u => u.team === human && u.health > 0 && !u.boarded).slice(0, n).map(u => u.id);
          onSelectUnitsRef.current?.(human, ids);
          return ids;
        },
        // Test hook: place a unit directly (skips the click-to-place ray, which is
        // fiddly to drive headlessly). Goes through the real spawn path.
        spawn: (team: 'WEST' | 'EAST', type: string, x?: number, y?: number) => {
          const t = team === 'WEST' ? Team.WEST : Team.EAST;
          const ut = UnitType[type as keyof typeof UnitType];
          if (!ut) return false;
          return spawnUnit(t, ut, x !== undefined && y !== undefined ? { absolutePos: { x, y } } : undefined) !== false;
        },
        // Test hook: a bare plain (the line stays, or the next train has no way
        // to come). What a duel between two units decides on real ground is mostly
        // who had the hill.
        // Test hook: the bridge nearest to y is about to go
        weakenBridge: (y: number) => { const b = terrainRef.current.filter(t => t.type === 'bridge').sort((p, q) => Math.abs(p.y - y) - Math.abs(q.y - y))[0]; if (b) b.health = 1; },
        inGulf,
        // Where a solar flare does not reach
        shade: () => shadesOf(terrainRef.current),
        // Test hooks: what has just gone up, read now, and a driver's hands on the stick
        blasts: () => particlesRef.current.filter(p => p.isFireball).map(p => ({ id: p.id, x: p.position.x, y: p.position.y, r: p.size })),
        steer: (t: 'WEST' | 'EAST', stick: Partial<Stick>) => { if (!lockstep) Object.assign(helmRef.current[t === 'WEST' ? Team.WEST : Team.EAST], stick); },
        planes: () => flyoversRef.current.map(f => ({ x: f.currentX, y: f.altitudeY, type: f.type, team: f.team, health: f.health })), // read now
        unitConfig: (type: string) => ({ ...(UNIT_CONFIG as any)[type] }),
        flatten: () => { landmarkRef.current = null; gulfRef.current = []; terrainRef.current = terrainRef.current.filter(t => t.type === 'rail'); cratersRef.current = []; goldMinesRef.current = []; },
        // Test hook: end the match immediately (drives the real gameOver path)
        winTeam: (t: 'WEST' | 'EAST') => setGameOver(t === 'WEST' ? Team.WEST : Team.EAST),
        // Test hook: set a side's score (points mode) so the match-point
        // threshold can be crossed without staging 85 breakthroughs.
        setScore: (t: 'WEST' | 'EAST', n: number) => { scoreRef.current[t === 'WEST' ? Team.WEST : Team.EAST] = n; },
        // Test hook: this weather, for so many seconds. Weather is sim state, so not online.
        // Test hooks: a purchase as the panel makes it, price and all, and what is in the purse now
        buy: (t: 'WEST' | 'EAST', type: string, x?: number, y?: number) => { if (!lockstep) scheduleInput({ kind: 'spawn', team: t === 'WEST' ? Team.WEST : Team.EAST, type: UnitType[type as keyof typeof UnitType], absolutePos: x !== undefined && y !== undefined ? { x, y } : undefined }); },
        purse: () => ({ WEST: moneyRef.current[Team.WEST], EAST: moneyRef.current[Team.EAST] }),
        setMoney: (t: 'WEST' | 'EAST', n: number) => { if (!lockstep) moneyRef.current[t === 'WEST' ? Team.WEST : Team.EAST] = n; },
        dugIn: (t: 'WEST' | 'EAST') => unitsRef.current.filter(u => u.team === (t === 'WEST' ? Team.WEST : Team.EAST) && u.isEntrenched).length, // read now
        setWeather: (w: typeof weatherRef.current, sec = 30) => { if (lockstep) return; weatherRef.current = w; weatherTimerRef.current = simNow() + sec * 1000; },
        // Test hook: set a team's army stance. Balance probes need a target that
        // holds still — a strike aimed at a walking formation measures the lead,
        // not the ordnance.
        stance: (t: 'WEST' | 'EAST', order: 'advance' | 'hold' | 'retreat') => {
          stancesRef.current[t === 'WEST' ? Team.WEST : Team.EAST] = order;
        },
        // Test hook: wound a team's units to a fraction of max HP, so repair and
        // healing behavior can be probed without staging a firefight to cause it.
        // Outright kill, for tests about what a death looks like (`hurt` stops at 1 HP)
        kill: (t: 'WEST' | 'EAST', type?: string) => {
          const team = t === 'WEST' ? Team.WEST : Team.EAST;
          let n = 0;
          unitsRef.current.forEach(u => {
            if (u.team !== team || (type && u.type !== type)) return;
            u.health = 0; n++;
            if (u.dig) u.dig.hp = 0; // underground as well
          });
          return n;
        },
        hurt: (t: 'WEST' | 'EAST', frac: number) => {
          const team = t === 'WEST' ? Team.WEST : Team.EAST;
          let n = 0;
          unitsRef.current.forEach(u => {
            if (u.team !== team || u.health <= 0) return;
            u.health = Math.max(1, Math.round(u.maxHealth * frac));
            n++;
          });
          return n;
        },
        // Test hook: a track off every vehicle of a side, without a shell in its flank
        lame: (t: 'WEST' | 'EAST', ms = LAME.ms) => unitsRef.current.forEach(u => { if (u.team === (t === 'WEST' ? Team.WEST : Team.EAST) && getMoveClass(u.type) !== 'foot') u.lamedUntil = simNow() + ms; }),
        // Test hook: simulate clicking a unit (goes through real selection logic)
        clickUnit: (id: string) => {
          const u = unitsRef.current.find(x => x.id === id);
          if (u) handleUnitClickRef.current(u);
          return !!u;
        },
        // Read now, not at the last UI tick: for probes that fast-forward
        assault: () => Object.fromEntries([Team.WEST, Team.EAST].map(t => { const a = assaultRef.current[t]; return [t, { phase: a.phase, until: a.until, lane: a.lane, x: a.x, y: a.y, men: a.men.length, left: stillUp(a), ids: a.men.map(u => u.id) }]; })),
        callAssault: (t: 'WEST' | 'EAST') => { const a = assaultRef.current[t === 'WEST' ? Team.WEST : Team.EAST]; if (a.phase === 'wait') a.until = 1; },
        order: (t: 'WEST' | 'EAST', ids: string[], order: Stance | null) => scheduleInput({ kind: 'order', team: t === 'WEST' ? Team.WEST : Team.EAST, ids, order }),
        ability: (t: 'WEST' | 'EAST', ids: string[], ability: 'overdrive' | 'c4' | 'charge') => scheduleInput({ kind: 'order', team: t === 'WEST' ? Team.WEST : Team.EAST, ids, ability }),
        roster: () => unitsRef.current.map(u => ({ id: u.id, type: u.type, podIn: (u.podAt ?? 0) - tickCountRef.current, team: u.team, x: u.position.x, y: u.position.y, health: u.health, max: u.maxHealth, grade: u.grade ?? 0, fresh: (u.freshUntil ?? 0) > simNow(), cooldown: u.attackCooldown, deployed: !!u.deployed, cover: !!u.isInCover, coverId: u.coverId ?? null, post: u.post ? { ...u.post } : null, behind: u.escort?.id ?? null, down: (u.downUntil ?? 0) > simNow(), lamed: (u.lamedUntil ?? 0) > simNow(), charging: charging(u, tickCountRef.current), pinned: (u.suppressedUntil ?? 0) > simNow(), leaping: !!u.leap, falling: u.falling !== undefined })),
        peerMayIssue,
        // Depots, read now: the state, whose flag it is, how often men came that way, and any order as the panel gives it
        depots: () => depotsRef.current.map((d, i) => ({ ...d, y: [flankCapsRef.current[0], captureRef.current, flankCapsRef.current[1]][i].y, state: stateOf(depotsRef.current, i, tickCountRef.current), lane: DEPOT_LANES[i] })),
        depotStats: () => ({ WEST: { ...depotStatsRef.current[Team.WEST] }, EAST: { ...depotStatsRef.current[Team.EAST] } }),
        // Whose it is; with `share` how far that side has got, whoever holds it. 3 and 4 are the goldmines
        setFlag: (i: number, t: 'WEST' | 'EAST' | null, share?: number) => {
          const c = [flankCapsRef.current[0], captureRef.current, flankCapsRef.current[1], ...goldMinesRef.current][i];
          if (share === undefined) c.owner = t && (t === 'WEST' ? Team.WEST : Team.EAST);
          c.progress = (t === 'WEST' ? CAPTURE_TICKS : t === 'EAST' ? -CAPTURE_TICKS : 0) * (share ?? 1);
        },
        issue: (cmd: SimCommand) => scheduleInput(cmd),
        unitList: unitsRef.current.map(u => ({
          id: u.id, type: u.type, team: u.team, squadId: u.squadId,
          position: { ...u.position }, health: u.health, maxHealth: u.maxHealth, isInCover: !!u.isInCover,
          stuckSamples: u.stuckSamples || 0, deployed: !!u.deployed,
          buildUntil: u.buildUntil, garrison: u.garrison || 0,
          suppressedUntil: u.suppressedUntil, kills: u.kills || 0,
          veterancy: u.veterancy || 0, colossus: !!u.colossus, orders: u.orders ?? null,
          vel: u.vel ? { ...u.vel } : null, aim: u.aim,
        })),
        // ── Determinism probes ──────────────────────────────────────────────
        simSeed: simSeedRef.current,
        simDraws: simDrawsRef.current,
        checksum: () => simChecksum(),
        // The wheel: per side the unit being driven and where its crosshair lies
        helm: { WEST: { ...helmRef.current[Team.WEST], mark: markRef.current[Team.WEST] }, EAST: { ...helmRef.current[Team.EAST], mark: markRef.current[Team.EAST] } },
        chase: chaseRef.current,
        // Gold train: where it is, what it carried off; callTrain starts one now
        train: () => ({
          ...trainStatsRef.current, robbed: { ...trainStatsRef.current.robbed }, next: nextTrainRef.current,
          now: trainRef.current && { y: trainRef.current.y, dir: trainRef.current.dir, hp: trainRef.current.hp, gold: goldLeft(trainRef.current), cars: trainRef.current.cars.map(c => ({ ...c })) },
        }),
        // What stands on the line: the terrain effect must keep it clear
        onTrack: () => terrainRef.current.filter(o => {
          if (!railRef.current || o.type === 'rail' || o.type === 'river' || o.type === 'hill' || o.type === 'crater') return false;
          const box = o.type === 'building' || o.type === 'bridge';
          const hw = box ? (o.width ?? o.size * 2.6) / 2 : o.type === 'rock' ? o.size : 4, hh = box ? (o.height ?? o.size * 2) / 2 : 0;
          return [o.y - hh, o.y, o.y + hh].some(y => Math.abs(railX(railRef.current!, y) - o.x) < hw + CRUSH_HALF);
        }).map(o => `${o.type}@${Math.round(o.x)},${Math.round(o.y)}`),
        railX: (y: number) => railRef.current ? railX(railRef.current, y) : null,
        crateList: () => cratesRef.current.map(c => ({ ...c })),
        callCrate: (x: number, y: number, type: SupplyCrate['type'] = 'cash', alt = 230) => { const c = { id: simId(), x, y, alt, type, life: 1300 }; cratesRef.current.push(c); return c.id; },
        endCrate: (id: string) => { const c = cratesRef.current.find(c => c.id === id); if (c) { c.alt = 0; c.life = 1; } },
        derail: () => { if (trainRef.current) trainRef.current.hp = -1; },
        callTrain: () => { nextTrainRef.current = tickCountRef.current; },
        // The special operation: what the script has done, and how the order stands
        op: () => opRef.current && { id: opRef.current.op.id, run: { ...opRef.current.run }, standing: { ...opRef.current.standing }, next: opRef.current.next, seen: opRef.current.seen, over: opRef.current.over, gone: [...opRef.current.gone], line: baseHPRef.current[Team.WEST], cash: moneyRef.current[Team.WEST], column: opRef.current.op.march ? column() : [] },
        // The bosses: what is on the field, and what is on its way down
        bosses: () => ({ up: unitsRef.current.filter(u => isBoss(u.type)).map(u => ({ id: u.id, type: u.type, team: u.team, x: u.position.x, y: u.position.y, hp: u.health, max: u.maxHealth, stage: u.bossStage ?? 0, vx: u.vel?.x ?? 0, phase: u.dig?.phase ?? u.coil?.phase, ring: u.dig && { x: u.dig.x, y: u.dig.y } })), throes: throesRef.current.map(t => ({ ...t })) }),
        // The landmark: all of it, whom its fall caught, and how often the ice broke
        landmark: () => ({ ...landmarkStatsRef.current, now: landmarkRef.current && JSON.parse(JSON.stringify(landmarkRef.current)) }),
        markLandmark: (t: 'WEST' | 'EAST') => scheduleInput({ kind: 'focus', team: t === 'WEST' ? Team.WEST : Team.EAST, targetId: LANDMARK_ID }),
        launchRocket: () => { const l = landmarkRef.current; if (l && !l.fell) l.away = tickCountRef.current; }, // as the mission does when its time is up
        razeLandmark: (by: 'WEST' | 'EAST' = 'WEST', left = 0) => { const l = landmarkRef.current; if (l && !l.fell) { const hp = Math.max(1, LANDMARK_HP * left); l.hurt[by === 'WEST' ? Team.WEST : Team.EAST] += Math.max(0, l.hp - hp); l.hp = Math.min(l.hp, hp); } }, // down to `left` of it, and the next hit does the rest
        // Forces of nature: the one at work, and callForce sends the next one now
        force: () => ({ ...forceStatsRef.current, killed: { ...forceStatsRef.current.killed }, next: nextForceRef.current, now: forceRef.current && JSON.parse(JSON.stringify(forceRef.current)) }),
        callForce: () => { nextForceRef.current = tickCountRef.current; },
        checksums: { ...checksumLogRef.current }, // tick -> hash checkpoints
        checksumInfo: { ...checksumInfoRef.current }, // tick -> compact state journal (desync triage)
        // Schedule a spawn for an exact future tick through the real input
        // pipeline — the determinism harness needs identical inputs to land on
        // identical ticks in two independent browser instances.
        queueSpawn: (atTick: number, team: 'WEST' | 'EAST', type: string, x?: number, y?: number) => {
          const ut = UnitType[type as keyof typeof UnitType];
          if (!ut) return false;
          scheduleInput({
            kind: 'spawn', team: team === 'WEST' ? Team.WEST : Team.EAST, type: ut,
            ...(x !== undefined && y !== undefined ? { absolutePos: { x, y } } : {}),
          }, atTick);
          return true;
        },
        // Spawn for the LOCAL side through the normal input route — online this
        // rides the lockstep scheduler to the peer, which is exactly what the
        // loopback e2e needs to prove commands cross the wire. Coordinates
        // make it a targeted placement (strikes, mines, gunboats).
        spawnNet: (type: string, x?: number, y?: number) => {
          const ut = UnitType[type as keyof typeof UnitType];
          if (!ut || !humanTeam) return false;
          scheduleInput({
            kind: 'spawn', team: humanTeam, type: ut,
            ...(x !== undefined && y !== undefined ? { absolutePos: { x, y } } : {}),
          });
          return true;
        },
        gameOver: gameOverRef.current,
        hq: { WEST: hqRef.current[Team.WEST], EAST: hqRef.current[Team.EAST] },
        // Run the sim flat out, without waiting for frames: a whole match takes
        // seconds, which is what lets match-harness.cjs play dozens of them.
        // Returns fresh values (the fields above are only snapshots). Stops when
        // a side has won; never online, where the peer paces the ticks.
        fastForward: (ticks: number) => {
          if (!lockstepRef.current) {
            for (let i = 0; i < ticks && !matchDecided(); i++) updateRef.current();
          }
          return {
            tick: tickCountRef.current, simSec: tickCountRef.current / (60 * GAME_TEMPO),
            score: { ...scoreRef.current }, baseHP: { ...baseHPRef.current },
            money: { ...moneyRef.current }, income: { ...incomeLevelRef.current },
            matchPoint: { ...matchPointRef.current }, decided: matchDecided(),
          };
        },
      };
    }
  }, [spawnQueue, clearSpawnQueue, onGameStateChange, spawnUnit, selectedIds]);

  // Stable Loop references
  const updateRef = useRef(update);
  updateRef.current = update;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;

  // Game Loop - Stable Identity
  const lastFrameTimeRef = useRef(0);
  const lastRafRef = useRef(0);
  const lastPictureRef = useRef(0); // when the browser last asked for a picture, by the same clock as the timer below
  const tempoCarryRef = useRef(0); // fractional ticks carried between frames
  // One frame of simulation — shared by the rAF loop and the hidden-tab
  // driver below, so backgrounding can't fork the pacing logic in two.
  const runFrame = useCallback((frameAt: number, screen = true) => {
    try {
      if (heldRef.current) {
        // Terrain and units reach the scene through React renders, which the
        // tick drives. Nudge one now and then so the field is built and its
        // shaders are compiled before the player deploys onto it.
        if (heldFramesRef.current++ % 30 === 0) setFrame(f => f + 1);
      } else if (!speedRef.current.paused) {
        // A battle counts frames (speed × GAME_TEMPO ticks per rAF), so a slow
        // machine gets a slow battle and not a jerky one. Frames of a 60 Hz
        // screen, that is: a faster one gets the same battle in more, smaller
        // steps. It used to get a tick and a quarter per frame all the same,
        // which on 144 Hz made a war at 2.4 times the pace and the cost.
        // Online counts frames as well: the lockstep gate below makes the
        // faster machine wait for the slower one, which so sets the pace for
        // both, down to ONLINE_MIN_PACE. (Until January 2027 online went by the
        // clock, and a machine that drew 30 pictures a second played it nearly
        // twice as fast as the same battle at home.)
        // By the clock go the spectator/balance mode, and online a tab in the
        // background, which gets no frames.
        // GAME_TEMPO is fractional, so leftover fractions accumulate across
        // frames — at 1.25 that's five ticks every four frames, not a lost
        // quarter-tick.
        let ticksF = speedRef.current.speed * GAME_TEMPO;
        const since = frameAt - lastRafRef.current; // from the browser's frame times, which jitter less than now()
        lastRafRef.current = frameAt;
        if (since > 0 && since < FAST_FRAME_MS) ticksF *= since / (1000 / 60);
        if (cpuRef.current.teams.length === 2 || lockstepRef.current) {
          const now = performance.now();
          const elapsed = lastFrameTimeRef.current ? now - lastFrameTimeRef.current : 16.7;
          lastFrameTimeRef.current = now;
          // No floor of one tick a frame: a 144 Hz screen would run ahead of the clock
          const byClock = Math.min(240, (elapsed / 16.7) * speedRef.current.speed * GAME_TEMPO);
          ticksF = lockstepRef.current && screen ? Math.max(ticksF, byClock * ONLINE_MIN_PACE) : byClock;
        }
        tempoCarryRef.current += ticksF;
        let ticks = Math.floor(tempoCarryRef.current);
        tempoCarryRef.current -= ticks;
        if (lockstepRef.current) {
          // Lockstep gate: only run ticks both sides have inputs for. The
          // carry is clamped so a long hold can't bank into a teleport-burst
          // on resume (~1s of catch-up max feels like catch-up, not a cut).
          tempoCarryRef.current = Math.min(tempoCarryRef.current, 90);
          const allowed = lockstepRef.current.ticksAllowed(tickCountRef.current + 1);
          if (ticks > allowed) ticks = allowed;
        }
        for (let s = 0; s < ticks; s++) {
          updateRef.current();
          if (gameOverRef.current) break;
        }
        lockstepRef.current?.gc(tickCountRef.current);
      }
    } catch (e) {
      console.error("Game Loop Error:", e);
    }
  }, []);
  // @lat: [[lat.md/game-loop#Game loop#The tick loop]]
  const tick = useCallback((frameAt: number) => {
    if (!gameOverRef.current) {
      lastPictureRef.current = performance.now();
      runFrame(frameAt);
      requestRef.current = requestAnimationFrame(tick);
    }
  }, [runFrame]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(requestRef.current!);
  }, [tick]);

  // Timer backstop, ONLINE ONLY: rAF stops in a backgrounded tab, which
  // would freeze this sim and stall the peer at the confirmation frontier.
  // It goes by the frames that did not come and not by document.hidden, which
  // is unreliable in headless and during occlusion, and keeps out of the way
  // while they do come: on top of them it would speed the battle up.
  // Local play deliberately keeps the old behavior — pausing when you
  // alt-tab is a feature when no one else is waiting on your sim.
  useEffect(() => {
    if (!lockstep) return;
    // 100ms: lockstep can only advance one confirmation window per frame
    // exchange, so the backstop's rate directly floors the background-tab sim
    // rate. (A real browser clamps background timers to ~1Hz — the match then
    // runs slow-motion rather than freezing, and the peer sees the wait UI.)
    const iv = setInterval(() => {
      const now = performance.now();
      if (!gameOverRef.current && now - lastPictureRef.current > 250) runFrame(now, false);
    }, 100);
    return () => clearInterval(iv);
  }, [lockstep, runFrame]);

  return (
    <div onPointerDownCapture={e => { pressRef.current = { x: e.clientX, y: e.clientY, slack: e.pointerType === 'mouse' ? 16 : 28 }; }} style={{ width: viewSize.w, height: viewSize.h }} className="rounded-lg shadow-2xl border-4 border-stone-800 bg-stone-900 overflow-hidden relative">
      <GameScene
        units={fogFilterUnits()}
        projectiles={projectilesRef.current}
        particles={particlesRef.current}
        terrain={terrainRef.current}
        flyovers={flyoversRef.current}
        missiles={missilesRef.current}
        lasers={lasersRef.current}
        crates={cratesRef.current}
        trainRef={trainRef}
        windRef={windRef}
        forceRef={forceRef}
        lmRef={landmarkRef}
        onLandmark={handleLandmark}
        throes={throesRef.current}
        tickRef={tickCountRef}
        hq={{ west: hqRef.current[Team.WEST], east: hqRef.current[Team.EAST], share: gameMode === 'flags' ? [0, 0] : [winProgress(Team.EAST), winProgress(Team.WEST)] }}
        finale={gameOver && !stillStands ? (gameOver === Team.WEST ? Team.EAST : Team.WEST) : null}
        smokes={smokesRef.current}
        selectedIds={selectedIds}
        fx={fx}
        // Colorblind assist reaches the 3D scene through this prop. Without it
        // GameScene defaulted to cb=false, so CB_MODE stayed off and the whole
        // battlefield — unit tints, team rings, flags, capture markers — kept
        // rendering East in red no matter what the toggle said. Only the
        // minimap ever honoured it.
        cb={cb}
        simNow={simNow()}
        onCameraApi={handleCameraApi}
        chase={chaseRef}
        onCanvasClick={handleCanvasClickGuarded}
        targetingInfo={targetingInfo}
        weather={weatherRef.current}
        mapType={mapType}
        shake={shakeRef}
        shock={shockRef}
        fogGrid={fogOfWar && humanTeam ? fogRef.current[humanTeam] : undefined}
        capture={flagBattle(gameMode) ? undefined : captureRef.current}
        flanks={flagBattle(gameMode) ? undefined : flankCapsRef.current}
        mines={gameMode === 'flags' ? undefined : goldMinesRef.current}
        flagGrid={gameMode === 'flags' ? flagGridRef.current : undefined}
        depots={depotsRef.current}
        banners={seenBanners()}
        onUnitClick={handleUnitClick}
        selectTeam={humanTeam}
        onBoxSelect={handleBoxSelect}
        onDragStart={handleDragStart}
        onMarquee={setMarquee}
        focusIds={[focusRef.current[Team.WEST], focusRef.current[Team.EAST]]
          .filter(f => f.targetId && simNow() < f.until)
          .map(f => f.targetId as string)}
      />

      {/* Selection marquee. Client coords, so it is positioned fixed. */}
      {marquee && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(marquee.x1, marquee.x2),
            top: Math.min(marquee.y1, marquee.y2),
            width: Math.abs(marquee.x2 - marquee.x1),
            height: Math.abs(marquee.y2 - marquee.y1),
            border: '1px solid #fbbf24',
            background: 'rgba(251, 191, 36, 0.12)',
            pointerEvents: 'none',
            zIndex: 60,
          }}
        />
      )}

      {flashOpacity.current > 0 && (
        <div style={{
          position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
          backgroundColor: 'white', opacity: Math.min(1, flashOpacity.current),
          pointerEvents: 'none', zIndex: 100
        }} />
      )}

      {seat && !gameOver && (
        <DriverSeat
          team={seat} chase={chaseRef} look={seatView} paused={paused} compact={compact} touch={TOUCH}
          send={s => scheduleInput({ kind: 'stick', team: seat, ...s })}
          strike={targetingInfo && targetingInfo.team === seat ? onCanvasClick : null}
          onAbility={(id, type) => scheduleInput({ kind: 'order', team: seat, ids: [id], ability: abilityOf(type) ?? undefined })}
          onNext={nextWheel} onLeave={getOut}
        />
      )}

      {/* Camera controls: tap or hold to scroll and zoom, ⌂ resets the view */}
      {!seat && <div className="absolute bottom-2 right-2 z-40 flex gap-1 select-none">
        {humanTeam && !held && (
          <button data-testid="take-wheel" title="Take the wheel: drive your best unit at the front, or the one you selected (F)"
            onClick={() => { const own = selectedIds?.length ? unitsRef.current.find(u => selectedIds.includes(u.id)) : undefined; takeWheel(own?.team ?? humanTeam, own ? selectedIds : undefined); }}
            className="h-7 px-2 rounded border border-amber-500/80 bg-stone-900/85 text-amber-200 text-[11px] font-display font-bold uppercase tracking-wide leading-none hover:bg-amber-900/60 active:scale-95 transition-colors">
            Drive{!TOUCH && <kbd className="ml-1.5 font-mono text-[10px] text-amber-400/90">F</kbd>}
          </button>
        )}
        {([
          { icon: '◀', title: 'Scroll left (hold)', act: () => camApiRef.current?.pan(-14), repeat: true },
          { icon: '▶', title: 'Scroll right (hold)', act: () => camApiRef.current?.pan(14), repeat: true },
          { icon: '+', title: 'Zoom in (hold)', act: () => camApiRef.current?.zoom(0.96), repeat: true },
          { icon: '−', title: 'Zoom out (hold)', act: () => camApiRef.current?.zoom(1.045), repeat: true },
          { icon: '⌂', title: 'Reset view', act: () => camApiRef.current?.reset(), repeat: false },
        ] as const).map(b => (
          <button
            key={b.icon}
            title={b.title}
            onPointerDown={(e) => { e.stopPropagation(); camHoldStart(b.act, b.repeat); }}
            onPointerUp={camHoldStop}
            onPointerLeave={camHoldStop}
            onPointerCancel={camHoldStop}
            onContextMenu={(e) => e.preventDefault()}
            className="w-7 h-7 rounded border border-stone-600 bg-stone-900/80 text-stone-300 text-sm leading-none hover:text-white hover:border-stone-400 active:bg-stone-700 transition-colors touch-none"
          >
            {b.icon}
          </button>
        ))}
      </div>}

      {!seat && !gameOver && !held && <LandmarkChip map={mapType} state={landmarkState()} teams={localTeam ? [localTeam] : ([Team.WEST, Team.EAST] as Team[]).filter(t => !cpuTeams.includes(t))} onMark={markLandmark} compact={!!compact} cb={!!cb} />}
      <MiniMap unitsRef={unitsRef} terrainRef={terrainRef} smokesRef={smokesRef} trainRef={trainRef} forceRef={forceRef} landmarkRef={landmarkRef} depotsRef={depotsRef} captureRef={captureRef} flankCapsRef={flankCapsRef} goldMinesRef={goldMinesRef} flagGridRef={flagGridRef} banners={seenBanners} mode={gameMode} camApiRef={camApiRef} compact={compact} cb={cb} fogGridRef={fogRef} fogViewer={humanTeam} fogOnRef={fogOnRef} mapType={mapType} />

      {paused && !gameOver && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-[2px] pointer-events-none">
          <div className="text-4xl font-display font-bold uppercase tracking-[0.3em] text-stone-200 drop-shadow-lg">⏸ Paused</div>
        </div>
      )}

      {/* The veil covers the whole window and scrolls: boxed to the canvas, the
          heading and both buttons fell outside it on phones. */}
      {gameOver && !ended && !stillStands && (
        <div data-testid="finale" className="absolute inset-0 z-[55] pointer-events-none flex flex-col justify-between">
          <div className="finale-bar h-[11%] bg-black" />
          <div className="finale-bar h-[17%] bg-black flex items-center justify-center font-display font-bold uppercase tracking-[0.25em] text-stone-100 text-center" style={{ fontSize: compact ? 14 : 26 }}>
            {(() => {
              const lost = gameOver === Team.WEST ? Team.EAST : Team.WEST, you = localTeam ?? humanTeam;
              return cpuTeams.length < 2 && you && (localTeam || cpuTeams.length === 1) ? (lost === you ? 'Our headquarters has fallen' : 'The enemy headquarters has fallen') : `The ${teamName(lost)} headquarters has fallen`;
            })()}
          </div>
        </div>
      )}
      {gameOver && ended && (
        <div className="debrief-veil fixed inset-0 z-[60] flex bg-black/80 backdrop-blur-sm overflow-y-auto">
          {!iLost &&
            <Fireworks colors={gameOver === Team.WEST ? ['#60a5fa', '#93c5fd', '#fbbf24'] : [cb ? '#fbbf24' : '#f87171', '#fca5a5', '#fbbf24']} />}
          <div data-testid="end-screen" className={`relative m-auto flex flex-col items-center hud-panel border-2 border-amber-500/50 rounded-xl ${compact ? 'gap-2 p-3' : 'gap-4 p-6'}`}>
            <div className={`flex items-baseline justify-center ${compact ? 'gap-4' : 'flex-col items-center gap-2'}`}>
              <h2 className={`${compact ? 'text-2xl' : 'text-6xl'} font-display font-bold uppercase tracking-[0.25em] hud-title leading-none`}>
                {/* Online and vs-CPU both have a defined "you" — speak to them.
                    Hotseat/spectate keep the neutral banner. */}
                {operation?.endless ? `Wave ${opRef.current!.run.wave}`
                  : localTeam ? (gameOver === localTeam ? 'VICTORY' : 'DEFEAT')
                  : cpuTeams.length === 1 ? (gameOver !== cpuTeams[0] ? 'VICTORY' : 'DEFEAT')
                  : (gameOver === Team.WEST ? 'WEST WINS' : 'EAST WINS')}
              </h2>
              <div className={`${compact ? 'text-sm' : 'text-xl'} font-display font-bold uppercase tracking-[0.15em] ${gameOver === Team.WEST ? 'text-blue-300' : 'text-red-300'}`}>
                {operation ? operation.endless ? 'The headquarters has fallen' : operation.name : `${gameOver === Team.WEST ? 'West Team' : 'East Team'} Wins!`}
              </div>
            </div>

            {foe() && <Verdict who={foe()!.persona} theyWon={gameOver === foe()!.team} start={foe()!.start} compact={!!compact} />}

            <div className={`flex items-center justify-center ${compact ? 'gap-3' : 'gap-5'}`}>
                {/* Post-game stats */}
                <div className={`grid grid-cols-[auto_1fr_1fr] gap-x-6 gap-y-1 text-stone-300 border border-stone-700 rounded-lg bg-stone-950/60 ${compact ? 'text-xs p-2' : 'text-sm p-4'}`}>
                  <div></div>
                  <div className="font-bold text-blue-400 text-center uppercase">West</div>
                  <div className="font-bold text-red-400 text-center uppercase">East</div>
                  <div className="text-stone-500 uppercase text-xs pt-0.5">{gameMode === 'basehp' ? 'Base HP' : 'Score'}</div>
                  <div className="text-center font-mono">{gameMode === 'basehp' ? baseHPRef.current[Team.WEST] : scoreRef.current[Team.WEST]}</div>
                  <div className="text-center font-mono">{operation ? '—' : gameMode === 'basehp' ? baseHPRef.current[Team.EAST] : scoreRef.current[Team.EAST]}</div>
                  <div className="text-stone-500 uppercase text-xs pt-0.5">Units Built</div>
                  <div className="text-center font-mono">{statsRef.current[Team.WEST].built}</div>
                  <div className="text-center font-mono">{statsRef.current[Team.EAST].built}</div>
                  <div className="text-stone-500 uppercase text-xs pt-0.5">Units Lost</div>
                  <div className="text-center font-mono">{statsRef.current[Team.WEST].lost}</div>
                  <div className="text-center font-mono">{statsRef.current[Team.EAST].lost}</div>
                  <div className="text-stone-500 uppercase text-xs pt-0.5">Economy Lvl</div>
                  <div className="text-center font-mono">{incomeLevelRef.current[Team.WEST]}</div>
                  <div className="text-center font-mono">{incomeLevelRef.current[Team.EAST]}</div>
                  <div className="text-stone-500 uppercase text-xs pt-0.5" title="Unit type with the most kills">MVP Unit</div>
                  {[Team.WEST, Team.EAST].map(t => {
                    const kills = typeStatsRef.current[t].kills;
                    const mvp = Object.entries(kills).sort((a, b) => b[1] - a[1])[0];
                    return (
                      <div key={t} className="text-center font-mono text-xs pt-0.5">
                        {mvp ? `${mvp[0].replace('_', ' ')} · ${mvp[1]}` : '—'}
                      </div>
                    );
                  })}
                  <div className="text-stone-500 uppercase text-xs pt-0.5" title="The single unit with the most kills">Hero</div>
                  {[Team.WEST, Team.EAST].map(t => {
                    const h = heroRef.current[t];
                    return (
                      <div key={t} data-testid={`hero-${t}`} className="text-center font-mono text-xs pt-0.5">
                        {h ? <>
                          {h.veterancy > 0 && <span className="text-amber-400">{'★'.repeat(h.veterancy)} </span>}
                          {unitLabel(h.type)} · {h.kills} kills
                          <span className={h.alive ? 'text-emerald-400' : 'text-stone-500'}>{h.alive ? ' · survived' : ' · fell'}</span>
                        </> : '—'}
                      </div>
                    );
                  })}
                  <div className="text-stone-500 uppercase text-xs pt-0.5">Duration</div>
                  <div className="text-center font-mono col-span-2">{Math.floor(playedSec() / 60)}m {playedSec() % 60}s</div>
                </div>

              <div className={`flex flex-col items-center ${compact ? 'gap-2 w-64' : 'gap-3 w-80'}`}>
                {debrief}
                {/* How the battle unfolded */}
                {scoreHistoryRef.current.length >= 2 && !operation && !(compact && debrief) && (
                  <div className="flex flex-col items-center gap-1">
                    <TimelineGraph history={scoreHistoryRef.current} />
                    <div className="text-[9px] uppercase tracking-wider text-stone-500">{gameMode === 'basehp' ? 'Base HP' : 'Score'} over time</div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-3">
              {/* Online, an instant local rematch would reload out of the peer
                  session mid-handshake — back to the menu is the honest exit */}
              {!lockstep && <button
                onClick={() => { try { localStorage.setItem('ewv-rematch', rematchAs ?? '1'); } catch { /* ignore */ } window.location.reload(); }}
                className="px-8 py-3 bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-stone-950 font-display font-bold text-lg uppercase tracking-[0.2em] rounded border border-amber-300/70 shadow-lg transition-transform active:scale-95"
              >
                {operation?.march ? gameOver === Team.WEST ? '🥾 March on' : '🥾 The road back' : '⚔ Rematch'}
              </button>}
              <button
                onClick={() => window.location.reload()}
                className="hud-chip px-8 py-3 bg-stone-700 hover:bg-stone-600 text-stone-200 font-display font-bold text-lg uppercase tracking-[0.2em] rounded border border-stone-500 shadow-lg transition-transform active:scale-95"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
