// @lat: [[lat.md/dual-state#Dual-state pattern]]
import type { BossType, Coil, Dig } from './bosses';
import type { ForceKind } from './forces';
import type { Wind } from './wildfire';
import type { Depot } from './depots';
import type { LandmarkKind } from './landmarks';
import type { Rail } from './goldTrain';
import type { Leap } from './lunar';
import type { CommanderId, Cue } from './commanders';

export enum Team {
  WEST = 'WEST',
  EAST = 'EAST',
}

export enum UnitType {
  TANK = 'TANK',
  MAMMOTH = 'MAMMOTH',
  ROCKET_LAUNCHER = 'ROCKET_LAUNCHER',
  SOLDIER = 'SOLDIER',
  ARTILLERY = 'ARTILLERY',
  SPECIAL_FORCES = 'SPECIAL_FORCES',
  AIRBORNE = 'AIRBORNE',
  AIRSTRIKE = 'AIRSTRIKE',
  MISSILE_STRIKE = 'MISSILE_STRIKE',
  NAPALM = 'NAPALM',
  MINE_PERSONAL = 'MINE_PERSONAL',
  MINE_TANK = 'MINE_TANK',
  OBSTACLE = 'OBSTACLE', // a row of them: terrain once it is laid (obstacles.ts)
  DRONE = 'DRONE',
  ANTI_AIR = 'ANTI_AIR',
  NUKE = 'NUKE',
  HELICOPTER = 'HELICOPTER',
  SNIPER = 'SNIPER',
  TESLA = 'TESLA',
  FLAMETHROWER = 'FLAMETHROWER',
  MEDIC = 'MEDIC',
  ENGINEER = 'ENGINEER',
  APC = 'APC',
  BUNKER = 'BUNKER',
  GUNSHIP = 'GUNSHIP',
  MORTAR = 'MORTAR',
  JEEP = 'JEEP',
  FIGHTER = 'FIGHTER',
  SATELLITE = 'SATELLITE',
  CRUISE = 'CRUISE',
  TRANSPORT = 'TRANSPORT',
  GUNBOAT = 'GUNBOAT',
  SMOKE = 'SMOKE',
  LEVIATHAN = 'LEVIATHAN', // the bosses (bosses.ts): not for sale
  ZEPPELIN = 'ZEPPELIN',
  MOLE = 'MOLE',
  WALKER = 'WALKER',
}

export enum MapType {
  COUNTRYSIDE = 'COUNTRYSIDE',
  URBAN = 'URBAN',
  DESERT = 'DESERT',
  ARCHIPELAGO = 'ARCHIPELAGO',
  WINTER = 'WINTER',
  VOLCANO = 'VOLCANO',
  MOON = 'MOON',
}

export enum UnitState {
  IDLE = 'IDLE',
  MOVING = 'MOVING',
  ATTACKING = 'ATTACKING',
  DYING = 'DYING',
}

export interface Vector2D {
  x: number;
  y: number;
}

export interface TerrainObject {
  id: string;
  x: number;
  y: number;
  type: 'tree' | 'hill' | 'bush' | 'rock' | 'river' | 'bridge' | 'building' | 'crate' | 'barrel' | 'wreck' | 'crater' | 'obstacle' | 'rail' | 'bed'; // 'bed': a river gone dry (landmarks.ts), which is land to everybody
  size: number;
  width?: number;
  height?: number;
  state?: 'normal' | 'burning' | 'burnt' | 'broken';
  health?: number; // Burn time or durability
  frozen?: boolean; // river segment iced over (Winter): infantry cross anywhere, boats can't anchor
  lava?: boolean;   // river of lava (Volcano): nobody fords it, whoever ends up in it burns, boats can't anchor
  chasm?: boolean;  // a gap in the ground (Moon): men leap it, machines need a bridge, whoever is over it without one falls
  natural?: boolean; // bridge that grew there: an arch of rock, which nothing breaks. Or a crater older than the war
  breach?: boolean;  // 'bridge' only: the rubble of the wall tower, a way through the wall (landmarks.ts)
  owner?: Team;      // 'obstacle' only: whoever laid it, whose own vehicles it lets through,
  ready?: number;    // and the tick from which it stands (obstacles.ts)
  fuse?: number;     // 'barrel' only: the next in the row went off, and this one does at that tick (wildfire.ts)
  thaw?: number;     // 'river' only: ice that a shell broke, and the tick it has frozen over again (landmarks.ts)
  landmark?: boolean; // 'building' only: the ground the landmark stands on. Drawn by components/Landmarks.tsx
  wreckOf?: UnitType | 'locomotive' | 'wagon'; // 'wreck' only: which vehicle died here — picks the hulk silhouette
  wreckTeam?: Team;       // and whose it was: the two sides drive different ones
  rot?: number; // map radians: the heading a 'wreck' died on, the way a felled 'tree' was pushed. Drawn, never read by the sim
  rail?: Rail; // 'rail' only: the gold train's line (goldTrain.ts), one per map
  // Occupiable buildings — infantry strongpoints. A house with `occupiable` set
  // can be garrisoned: the first team whose riflemen reach it captures it (a flag
  // goes up), soldiers shelter inside (removed from the field), the structure
  // soaks fire on their behalf until its `health` runs out, and when it collapses
  // most of the garrison dies. `capacity` scales with the footprint.
  occupiable?: boolean;
  isRubble?: boolean;        // collapsed once: still occupiable low-profile cover — half capacity, no gun slits, fragile
  capacity?: number;         // max troops it can hold (by size)
  occupant?: Team | null;    // holding team, null = empty/neutral
  garrisonUnits?: Unit[];    // off-field soldiers sheltering inside
  hit?: { x: number, y: number }; // where it was hit last, for the eye only (Houses.tsx, Rocks.tsx)
  maxHealth?: number;        // structural HP at full integrity (health = current)
  fireCooldown?: number;     // ticks until the garrison's next defensive volley
}

export interface Unit {
  id: string;
  team: Team;
  type: UnitType;
  position: Vector2D;
  state: UnitState;
  health: number;
  maxHealth: number;
  attackCooldown: number;
  targetId: string | null;
  width: number;
  height: number;
  spawnTime?: number;
  rotation?: number; // Visual rotation (radians)
  aim?: number;      // where its gun last fired (map radians), and when (sim ms). Drawn; the sim reads it only while byHand
  aimAt?: number;
  task?: 'weld' | 'mend' | 'mine'; // what an engineer is at, where `aim` and `aimFar` point. Looks only
  aimFar?: number;   // and how far away that was: the length of a flamethrower's stream. Looks only
  aimUp?: number;    // and how high above the ground, when it flies. Looks only
  /** A rocket launcher's salvo: how many are left, the tick the next one goes, where to, and how hard they hit */
  salvo?: { left: number; next: number; x: number; y: number; punch: number };
  podAt?: number;    // a Mammoth's launcher: the tick it can fire again,
  podSecond?: boolean; // and whether that is the second missile of a pair
  pod?: { aim: number; at: number; far: number; up: number }; // and what it fired at last: map radians, sim ms, how far, how high. Looks only
  sortie?: boolean;  // the last of a wave (operations.ts): he has left his house and goes into no other
  byHand?: boolean;  // a player is at the wheel (wheel.ts): `aim` follows the crosshair
  // Cover Logic
  coverId?: string | null; // ID of tree/rock
  coverType?: 'tree' | 'rock';
  isInCover?: boolean;
  coverEnterTime?: number;
  coverDuration?: number; // How long to stay
  lastCoverId?: string | null; // Don't reuse same cover immediately
  foe?: Vector2D;       // where the enemy nearest to him was a moment ago (fieldcraft.ts); for a hull, smoothed
  post?: { id: string; x: number; y: number; at: number }; // the cover he is running to, or shifting round, and since which tick
  escort?: { id: string; n: number; until: number };       // the hull he walks behind, his place there, and the tick he goes on without it
  banner?: Team;        // whose flag he is carrying (ctf.ts)
  isOnHill?: boolean;
  downUntil?: number; // under an avalanche, or its engine killed by a solar flare: neither moves nor shoots until then (sim ms)
  leap?: Leap;          // in the air over a chasm (lunar.ts)
  falling?: number;     // ticks since it went into one
  suppressedUntil?: number; // under fire: keeps its head down (slower, shoots worse)
  squadId?: string;
  planeAltitudeAtDrop?: number;
  lastHitTime?: number; // For hit flash visual
  blown?: { x: number; y: number; at: number }; // the last blast to catch it. Only the drawing of its death reads this
  kills?: number;
  veterancy?: number; // 0=none 1=★ 2=★★ 3=★★★
  lastAttackerId?: string;
  passengers?: Unit[]; // Transport cargo (units removed from the field while riding)
  boarded?: boolean;   // True while riding in a transport
  entrench?: number;      // ticks spent stationary under 'hold' orders
  isEntrenched?: boolean; // dug in: reduced incoming direct fire until the unit moves
  orders?: Stance;        // per-unit order override; undefined = follow the team stance
  // Movement / obstacle avoidance
  vel?: Vector2D;         // smoothed velocity — heavy units turn, they don't snap
  avoidDir?: number;      // +1/-1: the side it committed to rounding an obstacle on
  avoidUntil?: number;    // timestamp the commitment expires
  avoidId?: string;       // the obstacle the commitment is about
  lastProgressPos?: Vector2D; // sampled periodically for stuck detection
  stuckSamples?: number;  // consecutive samples with no meaningful progress
  deployed?: boolean;     // APC has already put its squad on the ground
  hpMult?: number;        // max-HP factor stamped at spawn (faction, War Cards); promotions keep it
  scored?: boolean;       // broke through: leaves the field this tick without dying
  lamedUntil?: number;    // sim ms until which it stands with a track off (gunnery.ts)
  muster?: { x: number; y: number }; // where an assault gathers him (assault.ts)
  sent?: number;          // tick until which he belongs to that assault: no cover, no house, no lift
  grenadeAt?: number;     // tick from which he can throw the next grenade (gunnery.ts)
  threwAt?: number;       // sim ms of his last throw. Looks only
  colossus?: boolean;     // the War Cards super-heavy: a tank, only much more so
  tag?: string;           // what a script calls this one (operations.ts)
  bossStage?: number;     // the damage stage a boss has announced (bosses.ts)
  grade?: number;         // how many upgrades his kind had when it was last changed: for the eye (upgrades.ts)
  freshUntil?: number;    // sim ms: came up through a depot, with full pouches (depots.ts)
  dig?: Dig;              // the Iron Mole: up, down, or about to come up, and where
  coil?: Coil;            // the Storm Walker: charging, lit or dark
  // Engineer: the job he is currently walking to (mine, bridge or hurt machine).
  // Held between search ticks — recomputing it only every Nth tick but steering
  // only on those ticks let him drift back toward the enemy in between, so he
  // never actually reached a job that was behind him.
  jobX?: number;
  jobY?: number;
  // Bunkers
  buildUntil?: number;    // under construction until this timestamp: can't fire, HP still rising
  garrison?: number;      // infantry manning it — more guns in the slits, capped
  buildHp?: number;       // integrity gained from curing so far (kept separate from battle damage)
  // Active abilities (tick-based like the Air Command clock, so pause/2× behave)
  abilityUntil?: number;  // tick the active effect ends (tank overdrive, a charge)
  abilityReadyAt?: number;// tick the ability may fire again
  // Sniper camouflage: builds while motionless under 'hold' in forest cover,
  // broken (and locked out) by firing
  camoTicks?: number;
  camouflaged?: boolean;
  camoRevealAt?: number;  // tick before which camo cannot rebuild (just fired)
  // Engineer C4: the demolition point he was ordered to (trumps the job list)
  c4X?: number;
  c4Y?: number;
  // Faction asymmetry: doctrine stat multipliers stamped at spawn (undefined = 1).
  // Damage/reload/speed are read from UNIT_CONFIG at use time, so the deltas
  // ride the unit and apply at the same commit points as veterancy/rally.
  dmgMult?: number;
  reloadMult?: number;
  speedMult?: number;
}

export interface Projectile {
  id: string;
  team: Team;
  position: Vector2D;
  velocity: Vector2D;
  damage: number;
  isBazooka?: boolean;
  explosionRadius?: number;
  isHeavy?: boolean;
  maxRange: number;
  distanceTraveled: number;
  targetType?: 'ground' | 'air';
  sourceType?: UnitType;
  sourceUnitId?: string;
  isMissile?: boolean;
  // Lobbed (indirect) rounds: the shell climbs and falls over its flight instead
  // of flying flat. `flightDist` is how far it was aimed, so the renderer knows
  // where in the arc it currently is; `arcH` is the apex.
  flightDist?: number;
  arcH?: number;
  grenade?: boolean;  // thrown by hand (gunnery.ts)
  overhead?: boolean; // lobbed by hand: passes over everything until it comes down at maxRange
  altFrom?: number; // drawn climbing or falling from one height to another over `flightDist` (15 where unset):
  altTo?: number;   // to and from whatever flies (climbOf)
}

export interface Particle {
  id: string;
  position: Vector2D;
  life: number;
  color: string;
  size: number;
  velocity?: Vector2D; // For dynamic movement
  drag?: number;      // For friction/slowdown
  targetPos?: Vector2D; // A bolt from `position` to here, from the height `alt` to `altTo` (Arc in GameScene.tsx)
  altTo?: number;
  isGroundDecal?: boolean;
  rot?: number;     // Ground-plane orientation (radians) for directional decals
  isBolt?: boolean; // Vertical sky-to-ground lightning bolt
  isMeteor?: boolean; // on its way down to `position`; life counts METEOR.flight..0 (lunar.ts)
  downed?: { type: UnitType; team: Team; id: string; grade?: number }; // Shot out of the sky, or a boat going under: what is left of it, `rot` the way it was heading
  isCorpse?: boolean; // A fallen soldier: `fallen` is who, `rot` the way he faced, `toss` how hard a blast threw him
  fallen?: { type: UnitType; team: Team; id: string; grade?: number }; // whose body it is, and how he was last seen
  toss?: number;
  isShockwave?: boolean; // Expanding ground ring; size = max radius, life counts 18..0
  isFireball?: boolean; // Procedural blast (FireFx.tsx); size = radius, life counts FIREBALL_LIFE..0
  alt?: number;    // Explicit render altitude (world Y); overrides the legacy life-based height
  altVel?: number; // Altitude change per tick (rising smoke, falling snow)
  fall?: number;   // How much of that it loses per tick: something thrown, not something that drifts
  bursts?: number; // goes up with that radius when it is down
  isSatchel?: boolean; // an engineer's charge: flies from `from` to `position` and lies there until it goes up
  from?: Vector2D;
  isCross?: boolean; // Drawn as a cross, not as a puff
  text?: string; // For floating text (e.g. Dollar Sign)
}

export interface GameEvent {
  id: string;
  time: number; // Date.now() when emitted — the feed fades entries by age
  kind: 'kill' | 'bridge' | 'crate' | 'capture' | 'strike' | 'command' | 'matchpoint' | 'train' | 'force' | 'boss';
  team?: Team; // team the event concerns (colors the feed line); undefined = neutral
  text: string;
}

// A headline moment (first blood, a kill streak, an ace). Presentation only:
// it is derived from the sim but nothing in the sim reads it back.
export interface Callout {
  id: number;
  title: string;
  sub?: string;
  team?: Team;
  tier: 0 | 1 | 2 | 3; // size on screen, and a bigger one outranks a smaller
  at: number;          // sim ms, compare against simNowMs
}

export interface GameState {
  units: Unit[];
  projectiles: Projectile[];
  particles: Particle[];
  score: {
    [Team.WEST]: number;
    [Team.EAST]: number;
  };
  money: {
    [Team.WEST]: number;
    [Team.EAST]: number;
  };
  weather: 'clear' | 'rain' | 'snow' | 'fog' | 'storm';
  // Pre-rolled forecast: what rolls in next and when (SIM ms — compare against
  // simNowMs, never Date.now(); the sim clock freezes on pause, scales with speed)
  weatherNext?: { type: 'clear' | 'rain' | 'snow' | 'fog' | 'storm', at: number };
  events?: GameEvent[];
  captureOwner?: Team | null;
  flankOwners?: (Team | null)[]; // [top post, bottom post]
  mineOwners?: (Team | null)[];  // goldmine holders (extra income while held)
  incomeLevel?: { [Team.WEST]: number; [Team.EAST]: number };
  upgrades?: Record<Team, Partial<Record<UnitType, number>>>; // level per kind of unit (upgrades.ts)
  rally?: { [Team.WEST]: RallyState; [Team.EAST]: RallyState };
  // Air Command rearm time per team, in whole seconds (0 = ready to launch)
  airOpsReadyIn?: { [Team.WEST]: number; [Team.EAST]: number };
  baseHP?: {
    [Team.WEST]: number;
    [Team.EAST]: number;
  };
  // The side that most recently reached match point, and when (sim ms; compare
  // against simNowMs). Undefined until either side gets there.
  matchPoint?: { team: Team; since: number };
  callout?: Callout;
  wheelKills?: Record<Team, number>; // enemies destroyed from the driver's seat (wheel.ts)
  wind?: Wind; // where it blows to and how hard (wildfire.ts); undefined where nothing burns
  depots?: Depot[]; // the flags as supply depots, top to bottom (depots.ts); undefined where they are off
  force?: { kind: ForceKind; inSec: number; hp?: number }; // a force of nature: seconds until it is here (0 = it is), and what the kraken has left (forces.ts)
  op?: { id: string; name: string; goal: string; note: string; done: number; line: number; lineMax: number; lineMin?: number; left: number | null; next: number | null; wave?: number }; // the special operation being fought (operations.ts)
  landmark?: { guard?: { name: string; icon: string; text: string }; kind: LandmarkKind; hp: number; marked: Record<Team, boolean>; fell: boolean; left?: number }; // the one thing here worth bringing down (landmarks.ts): hp 0..1, whose guns are on it, and for the lava how many seconds the crust still carries
  bosses?: { id: string; type: BossType; team: Team; hp: number; stage: number; doing?: string }[]; // on the field now (bosses.ts); hp is 0..1, doing what the player has to watch for
  train?: { gold: number; west: number; east: number }; // the gold train while it runs: dollars aboard, and robbed by each side
  foe?: { team: Team; persona: CommanderId; start: number }; // the computer commander a lone human fights (commanders.ts)
  cues?: Cue[];        // the last few things that commander might remark on
  pointsMult?: number; // what a breakthrough counts for right now (counterOffensive.ts)
  cards?: { [Team.WEST]: CardHand; [Team.EAST]: CardHand }; // undefined = War Cards off
  tick?: number; // sim tick of this snapshot — the HUD compares ability cooldowns against it
  // Sim clock of this snapshot in ms (tick × SIM_MS_PER_TICK). Every sim-time
  // field in the state (rally, weatherNext, unit stamps) compares against THIS.
  simNowMs?: number;
  // Flags: per-team tallies and the match clock (overtime at 0 when tied)
  flagClock?: { west: number; east: number; timeLeftSec: number; overtime: boolean };
  // Capture the Flag (ctf.ts): its clock, how many win, and where each side's own flag is ('down' with the seconds until it goes home)
  banners?: { timeLeftSec: number; overtime: boolean; wins: number; of: Record<Team, { state: 'home' | 'taken' | 'down'; back?: number }> };
}

export type GameMode = 'points' | 'basehp' | 'flags' | 'ctf';

// Team command buffs (sim-clock ms timestamps — compare against GameState.simNowMs)
export interface RallyState {
  until: number;   // rally buff active while simNow < until
  readyAt: number; // next activation allowed when simNow >= readyAt
}

export type TeamCommand = 'rally' | 'income';

export type Stance = 'advance' | 'hold' | 'retreat';

// A serializable gameplay intent, executed at the START of a specific sim
// tick. This is the ONLY doorway from the UI into sim state: React effects
// enqueue these, the tick drains them — effect timing is frame-dependent, and
// deterministic lockstep needs both clients to run a command on the SAME
// tick. Everything here must stay plain JSON (it goes over the wire online).
export type SimCommand =
  // A purchase order, nothing more: the sim looks up the price, forms the squad
  // and checks the placement, so neither side has to trust the other's numbers.
  | { kind: 'spawn'; team: Team; type: UnitType; absolutePos?: { x: number; y: number }; lane?: 'top' | 'mid' | 'bot'; front?: boolean } // front: at a depot of ours, if there is one (depots.ts)
  | { kind: 'command'; team: Team; cmd: TeamCommand }
  | { kind: 'upgrade'; team: Team; type: UnitType } // the next step for that kind (upgrades.ts); the sim knows which, and its price
  | { kind: 'order'; team: Team; ids: string[]; order?: Stance | null; ability?: 'overdrive' | 'c4' | 'sell' | 'charge' }
  // Per-team on purpose: online, each client commands one side — a whole-record
  // stance write from the guest would stomp the host's stance and vice versa.
  | { kind: 'stance'; team: Team; stance: Stance }
  // Focus fire is sim state (targeting reads it), so the click becomes a command
  | { kind: 'focus'; team: Team; targetId: string }
  // War Cards: keep card `index` of deal `stage`. The stage makes a click that
  // lands after the next deal opened a no-op instead of a pick from it.
  | { kind: 'card'; team: Team; stage: number; index: number }
  // Taking the wheel (wheel.ts): climb into a unit or out of it (null), and where
  // the driver steers, looks and shoots
  | { kind: 'wheel'; team: Team; id: string | null }
  | { kind: 'stick'; team: Team; mx: number; my: number; aim: number; reach: number; fire: boolean };

// A deal on the table (three card ids from warCards.ts)
export interface CardOffer { stage: number; ids: string[]; at: number /* sim ms */; until?: number /* a hard choice: the tick its first card counts */ }
export interface CardHand { owned: string[]; offer: CardOffer | null }

export interface CapturePoint {
  x: number;
  y: number;
  radius: number;
  owner: Team | null;
  progress: number; // -max..+max, positive = West capturing
  bonus?: number;   // income multiplier granted to the holder (default 0.5)
}

export interface Flyover {
  id: string;
  team: Team;
  type: UnitType;
  targetPos: Vector2D;
  currentX: number;
  altitudeY: number;
  speed: number;
  dropped: boolean;
  canisterY?: number;
  canisterVelocityY?: number;
  missileCount?: number;
  health: number;
  shotTimer?: number; // For gunship burst-fire timing
}

export interface Missile {
  id: string;
  team: Team;
  target: Vector2D;
  current: Vector2D;
  velocity: Vector2D;
  isCruise?: boolean;      // sea-launched: enters from the bottom edge, flies low
  customDamage?: number;
  customRadius?: number;
  sparesWorks?: boolean; // leaves bridges and houses standing
  bomb?: number;         // dropped by the airship from this height: small, and drawn falling straight down
}

export interface SupplyCrate {
  id: string;
  x: number;
  y: number;
  alt: number; // descending under a parachute while > 0
  type: 'cash' | 'squad' | 'medkit' | 'gold';
  value?: number; // 'gold' only: spilled from the train, in dollars
  life: number; // ticks remaining once landed before it despawns
}

export interface SmokeZone {
  id: string;
  team: Team;
  x: number;
  y: number;
  life: number;    // ticks remaining
  maxLife: number;
  radius: number;  // targeting through the cloud is blocked beyond point-blank range
  dark?: boolean;  // burning oil, not a smoke shell
}

export interface LaserStrike {
  id: string;
  team: Team;
  x: number;
  y: number;
  life: number;    // ticks remaining
  maxLife: number; // designator phase = first DESIGNATE_TICKS of maxLife
  radius: number;
}
