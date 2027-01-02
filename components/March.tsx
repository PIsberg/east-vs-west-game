// @lat: [[lat.md/modes#Modes#The Long March]]
import React, { useState } from 'react';
import { Footprints } from 'lucide-react';
import { MapType, Team } from '../types';
import { vetOf } from '../constants';
import { airless } from '../lunar';
import { WAR_CARDS, type WarCardId } from '../warCards';
import { KINDS } from '../endless';
import { clock } from '../dailyOp';
import { benched, bossNames, COMPANIES, EVENTS, OATHS, STAGES, WOUND, TWISTS, cardText, choices, isBattle, lineOf, openRoads, roomOf, route, spoils, stopName, stopOf, type March, type MarchLog, type OathId, type Spoil, type Stop, type StopKind, type Veteran } from '../march';
import { stepsOf, tell } from '../upgrades';
import { MapThumb } from './MapThumb';
import { UnitPicture } from './UnitPicture';
import { UnitType } from '../types';

// The Long March (march.ts) between two battles: the road map, the column, and
// whatever has to be decided before it moves on.

const FIELD: Record<MapType, string> = { COUNTRYSIDE: 'Countryside', URBAN: 'Urban', DESERT: 'Desert', ARCHIPELAGO: 'Islands', WINTER: 'Winter', VOLCANO: 'Volcano', MOON: 'The Moon' };
const ICON: Record<StopKind, string> = { battle: '⚔️', elite: '💀', event: '❓', depot: '🛠️', boss: '👑', capital: '🏰' };
const EDGE: Record<StopKind, string> = { battle: 'border-stone-400', elite: 'border-red-500', event: 'border-sky-400', depot: 'border-emerald-400', boss: 'border-fuchsia-400', capital: 'border-amber-300' };
const word = (t: UnitType) => t.replace(/_/g, ' ').toLowerCase();

/** The menu's way in */
export const MarchCard: React.FC<{ march: March | null; log: MarchLog; compact: boolean; onOpen: () => void }> = ({ march, log, compact, onOpen }) => {
  const on = march && march.phase !== 'over';
  return (
    <button data-testid="march-btn" onClick={onOpen} title="Eight stages to their capital by a road you choose. Whoever survives a battle marches into the next"
      className={`flex-1 min-w-0 flex items-center rounded-lg border-2 border-amber-500/70 hover:border-amber-300 bg-stone-950/80 backdrop-blur-sm text-left transition-all ${compact ? 'gap-1.5 px-2 py-1' : 'gap-2 px-2.5 py-2'}`}>
      <Footprints size={compact ? 16 : 24} className="shrink-0 text-amber-400" />
      <span className="min-w-0">
        <span className={`block font-display font-bold uppercase tracking-wider text-stone-100 ${compact ? 'text-[10px]' : 'text-sm leading-tight mb-0.5'}`}>{on ? `${compact ? 'March' : 'Continue march'}, stage ${Math.max(1, march.stage + 1)}` : 'The Long March'}</span>
        <span className={`block font-sans leading-snug text-stone-300 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>
          {compact ? (log.wins ? `🏰 ${log.wins}` : `${log.best}/${STAGES}`) : log.wins ? `Their capital taken ${log.wins === 1 ? 'once' : `${log.wins} times`}${log.oaths ? `, under ${log.oaths} oath${log.oaths > 1 ? 's' : ''}` : ''}.` : log.tries ? `One army, eight stages. Best: ${log.best} behind you.` : 'One army, one headquarters, eight stages.'}
        </span>
      </span>
    </button>
  );
};

/** The army, one tile per kind and rank */
const Column: React.FC<{ army: Veteran[]; compact: boolean; className?: string }> = ({ army, compact, className }) => {
  const tiles = new Map<string, { type: UnitType; rank: number; n: number }>();
  for (const v of army) {
    const rank = vetOf(v.kills), key = `${v.type}${rank}`, was = tiles.get(key);
    if (was) was.n++; else tiles.set(key, { type: v.type, rank, n: 1 });
  }
  return (
    <div data-testid="march-army" data-n={army.length} className={`flex flex-wrap ${compact ? 'gap-1' : 'gap-1.5'} ${className ?? ''}`}>
      {[...tiles.values()].map(t => (
        <span key={t.type + t.rank} data-unit-type={t.type} data-rank={t.rank} title={`${t.n} ${word(t.type)}${t.rank ? `, ${t.rank} star${t.rank > 1 ? 's' : ''}: +${t.rank * 10}% damage and health` : ''}`}
          className={`relative rounded border bg-stone-800 overflow-hidden ${t.rank ? 'border-amber-400/70' : 'border-stone-600'} ${compact ? 'w-10' : 'w-16'}`}>
          <UnitPicture type={t.type} team={Team.WEST} className="w-full" />
          {t.rank > 0 && <span className="absolute left-0.5 top-0 text-[9px] leading-tight text-amber-300">{'★'.repeat(t.rank)}</span>}
          <span className={`absolute right-0.5 bottom-0 font-display font-bold text-white ${compact ? 'text-[9px]' : 'text-xs'}`} style={{ textShadow: '0 1px 3px #000' }}>{t.n}</span>
        </span>
      ))}
      {!army.length && <span className="font-sans text-xs text-stone-400">Nobody but the staff</span>}
    </div>
  );
};

const at = (s: Stop, alone: boolean) => ({ x: 5 + s.stage * (90 / (STAGES - 1)), y: alone ? 50 : 18 + s.row * 32 });

const RoadMap: React.FC<{ march: March; pick: number | null; compact: boolean; onPick: (row: number) => void }> = ({ march, pick, compact, onPick }) => {
  const roads = route(march.seed), open = new Set(openRoads(march).map(s => `${s.stage}/${s.row}`)), size = compact ? 34 : 58;
  const place = (s: Stop) => at(s, roads[s.stage].length === 1);
  return (
    <div data-testid="march-map" className={`relative rounded-lg border border-stone-700 campaign-board shrink-0 ${compact ? 'h-36' : 'h-72'}`}>
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {roads.flatMap(list => list.flatMap(s => s.to.map(row => {
          const a = place(s), b = place(roads[s.stage + 1][row]);
          const walked = march.been[s.stage] === s.row && march.been[s.stage + 1] === row, next = march.stage === s.stage && march.been[s.stage] === s.row && march.phase === 'road';
          return <line key={`${s.stage}-${s.row}-${row}`} x1={`${a.x}%`} y1={`${a.y}%`} x2={`${b.x}%`} y2={`${b.y}%`} stroke={walked ? '#60a5fa' : next ? '#fbbf24' : '#6b6a58'} strokeWidth={walked || next ? 3 : 1.5} strokeDasharray={walked ? undefined : '5 4'} strokeOpacity={walked || next ? 0.95 : 0.6} />;
        })))}
      </svg>
      {roads.flat().map(s => {
        const p = place(s), can = open.has(`${s.stage}/${s.row}`), been = march.been[s.stage] === s.row, here = been && march.stage === s.stage, missed = !been && s.stage <= march.stage;
        return (
          <button key={`${s.stage}/${s.row}`} data-testid="march-stop" data-stage={s.stage} data-row={s.row} data-kind={s.kind} data-open={can} disabled={!can} onClick={() => onPick(s.row)}
            title={s.map ? `${stopName(s)}: ${FIELD[s.map]}, ${s.kind === 'capital' ? 'everything they have left' : KINDS[s.foe!].say.toLowerCase()}${s.twist ? `. ${TWISTS[s.twist].text}` : ''}` : s.kind === 'depot' ? 'Depot: repair, drill or recruit' : 'Something on the road'}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] overflow-hidden transition-all ${EDGE[s.kind]} ${can ? `cursor-pointer hover:scale-110 ${pick === s.row ? 'scale-110 ring-4 ring-amber-300' : 'cta-pulse'}` : 'cursor-default'} ${here ? 'ring-4 ring-blue-400' : ''} ${missed ? 'opacity-30 grayscale' : been && !here ? 'opacity-80' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: size, height: size }}>
            {s.map ? <MapThumb map={s.map} className="absolute inset-0 w-full h-full" /> : <span className="absolute inset-0 bg-stone-800" />}
            <span className={`absolute inset-0 flex items-center justify-center bg-black/25 ${compact ? 'text-sm' : 'text-2xl'}`} style={{ textShadow: '0 1px 4px #000' }}>{been && !here ? '✓' : s.kind === 'event' && here ? EVENTS[s.event!].icon : ICON[s.kind]}</span>
          </button>
        );
      })}
    </div>
  );
};

const Card: React.FC<{ id: WarCardId; compact: boolean }> = ({ id, compact }) => (
  <span data-testid="march-card" data-card={id} title={`${WAR_CARDS[id].name}: ${cardText(id)}`} className={`rounded border bg-stone-800 ${WAR_CARDS[id].suit === 'legend' ? 'border-fuchsia-400' : 'border-stone-500'} ${compact ? 'text-xs px-1' : 'text-lg px-1.5'}`}>{WAR_CARDS[id].icon}</span>
);
const Pick: React.FC<{ icon: string; name: string; text: string; testId: string; compact: boolean; off?: boolean; tone?: string; onClick: () => void; children?: React.ReactNode; data?: Record<string, string> }> = ({ icon, name, text, testId, compact, off, tone, onClick, children, data }) => (
  <button data-testid={testId} {...data} disabled={off} onClick={onClick}
    className={`flex-1 min-w-0 flex flex-col gap-1 text-left rounded-lg border-2 bg-stone-900 transition-all ${off ? 'border-stone-700 opacity-45 cursor-not-allowed' : `${tone ?? 'border-amber-500/70'} hover:border-amber-200 hover:-translate-y-0.5`} ${compact ? 'p-1.5' : 'p-3'}`}>
    <span className={`font-display font-bold uppercase tracking-wide text-stone-100 ${compact ? 'text-[11px]' : 'text-base'}`}>{icon} {name}</span>
    <span className={`font-sans leading-snug text-stone-300 ${compact ? 'text-[10px]' : 'text-[13px]'}`}>{text}</span>
    {children}
  </button>
);
const spoilOf = (s: Spoil) => s.kind === 'card' ? { icon: WAR_CARDS[s.id].icon, name: WAR_CARDS[s.id].name, text: cardText(s.id) }
  : s.kind === 'cash' ? { icon: '💰', name: `$${s.n}`, text: 'For the next battle' }
  : s.kind === 'mend' ? { icon: '🛠️', name: `Headquarters +${s.n}`, text: 'A few days of peace and a lot of planks' }
  : { icon: '🪖', name: 'Reinforcements', text: `${s.text}, for as long as they live` };

/** What waits at a stop you could go to */
const Ahead: React.FC<{ s: Stop; bosses: string; army: Veteran[]; compact: boolean; onGo: () => void }> = ({ s, bosses, army, compact, onGo }) => (
  <div data-testid="march-ahead" className={`flex items-center rounded-lg border-2 ${EDGE[s.kind]} bg-stone-900 ${compact ? 'gap-2 p-1.5' : 'gap-4 p-3'}`}>
    {s.map && <MapThumb map={s.map} className={`rounded ${compact ? 'w-20 h-10' : 'w-40 h-20'}`} />}
    <div className="flex-1 min-w-0">
      <div className={`font-display font-bold uppercase tracking-wider text-stone-100 ${compact ? 'text-xs' : 'text-lg'}`}>{ICON[s.kind]} {s.kind === 'event' ? 'On the road' : stopName(s)}{s.map ? `, ${FIELD[s.map]}` : ''}</div>
      <div className={`font-sans text-stone-300 ${compact ? 'text-[10px]' : 'text-[13px]'}`}>
        {s.kind === 'depot' ? 'No battle. Repair the headquarters, drill the army or recruit.' : s.kind === 'event' ? 'No battle, as far as anybody knows.'
          : s.kind === 'capital' ? `Five waves, among them ${bosses}. Nothing comes after it.`
          : <>{s.kind === 'boss' ? `Four waves, and ${bosses} among them. If it gets through, the battle is lost. ` : ''}<strong className="text-stone-100">{KINDS[s.foe!].say}.</strong> {airless(s.map!) ? KINDS[s.foe!].moon ?? KINDS[s.foe!].sub : KINDS[s.foe!].sub}.</>}
        {s.twist && <span className="block text-red-300"><strong>{TWISTS[s.twist].name}:</strong> {(airless(s.map!) && TWISTS[s.twist].moon) || TWISTS[s.twist].text}. Worth a legend, if there is one left.</span>}
        {s.map && benched(army, s.map).length > 0 && <span className="block text-amber-200">{benched(army, s.map).length} of yours cannot fight without air. They wait behind and are back afterwards.</span>}
      </div>
    </div>
    <button data-testid="march-go" onClick={onGo} className={`shrink-0 font-display font-bold uppercase tracking-wider rounded border-2 border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-stone-950 ${compact ? 'px-3 py-1 text-xs' : 'px-6 py-3 text-lg'}`}>{isBattle(s.kind) ? 'To battle' : 'Go there'}</button>
  </div>
);

export interface MarchDoes { onEnlist: (id: string, oaths: OathId[]) => void; onGo: (row: number) => void; onFight: () => void; onDecide: (i: number) => void; onTake: (i: number) => void; onNew: () => void; onClose: () => void }
export const MarchBoard: React.FC<{ march: March; log: MarchLog; compact: boolean } & MarchDoes> = ({ march: m, log, compact, onEnlist, onGo, onFight, onDecide, onTake, onNew, onClose }) => {
  const [pick, setPick] = useState<number | null>(null), [sure, setSure] = useState(false), [oaths, setOaths] = useState<OathId[]>([]), line = lineOf(m);
  const roads = openRoads(m), chosen = roads.find(s => s.row === pick) ?? (roads.length === 1 ? roads[0] : null), here = stopOf(m), what = choices(m);
  const title = `font-display font-bold uppercase tracking-[0.15em] text-amber-200 ${compact ? 'text-xs' : 'text-base'}`, text = `font-sans text-stone-300 leading-snug ${compact ? 'text-[11px]' : 'text-sm'}`;
  return (
    <div data-testid="march-board" data-phase={m.phase} data-stage={m.stage} className={`fixed inset-0 z-[10000] bg-stone-950/[.97] overflow-auto ${compact ? 'p-2' : 'p-5'}`}>
      <div className={`max-w-6xl mx-auto flex flex-col ${compact ? 'gap-1.5' : 'gap-3'}`}>
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <h2 className={`font-display hud-title font-bold uppercase tracking-[0.2em] leading-none ${compact ? 'text-sm' : 'text-2xl'}`}>The Long March</h2>
            {!compact && <p className="font-sans text-sm text-stone-300 mt-1">One headquarters, one deck and one army, all the way to their capital. Whoever survives marches on. A lost battle costs the headquarters {WOUND} points.</p>}
          </div>
          {m.phase !== 'company' && <>
            <span data-testid="march-line" data-line={m.line} title="What is left of your headquarters. It is only repaired where you are told so, and a lost battle costs 12 points" className="flex items-center gap-2 whitespace-nowrap font-display font-bold text-blue-300">
              <span className={compact ? 'text-xs' : 'text-lg'}>🏠 {m.line}/{line}</span>
              <span className={`block h-2.5 rounded-sm bg-black border border-white/20 overflow-hidden ${compact ? 'w-14' : 'w-28'}`}><span className={`block h-full ${m.line <= line / 3 ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${m.line / line * 100}%` }} /></span>
            </span>
            <span data-testid="march-cash" title="On top of what every battle starts with" className={`font-display font-bold text-amber-300 ${compact ? 'text-xs' : 'text-lg'}`}>${m.cash}</span>
          </>}
          {m.phase !== 'company' && m.phase !== 'over' && <button data-testid="march-abandon" onClick={() => sure ? onNew() : setSure(true)} onBlur={() => setSure(false)} className="px-3 py-1 rounded border border-red-800 text-red-400 text-xs font-display font-bold uppercase hover:bg-red-950 whitespace-nowrap">{sure ? 'Sure?' : 'Give up'}</button>}
          <button data-testid="march-close" onClick={onClose} className="px-3 py-1 rounded border border-stone-500 text-stone-200 text-xs font-display font-bold uppercase hover:border-stone-300">Menu</button>
        </div>

        <RoadMap march={m} pick={chosen?.row ?? null} compact={compact} onPick={setPick} />

        {m.phase === 'company' && <>
          <div className={title}>Who marches?</div>
          <div className={`flex ${compact ? 'gap-1.5' : 'gap-3'}`}>
            {COMPANIES.map(c => (
              <Pick key={c.id} testId="march-company" data={{ 'data-company': c.id }} icon={c.icon} name={c.name} text={c.text} compact={compact} onClick={() => onEnlist(c.id, oaths)}>
                <Column army={c.army} compact={compact} />
                <span className={`mt-auto font-sans text-amber-200 ${compact ? 'text-[10px]' : 'text-xs'}`}>{WAR_CARDS[c.card].icon} {WAR_CARDS[c.card].name}: {cardText(c.card)}</span>
              </Pick>
            ))}
          </div>
          <div className={title}>Swear an oath first, or several{oaths.length > 0 && <span className="text-orange-300 normal-case tracking-normal">: {oaths.length} sworn, three earn a medal</span>}</div>
          <div className={`grid grid-cols-4 lg:grid-cols-7 ${compact ? 'gap-1' : 'gap-2'}`}>
            {(Object.keys(OATHS) as OathId[]).map(o => {
              const on = oaths.includes(o);
              return (
                <button key={o} data-testid="march-oath" data-oath={o} aria-pressed={on} onClick={() => setOaths(on ? oaths.filter(x => x !== o) : [...oaths, o])}
                  className={`text-left rounded-lg border-2 transition-all ${on ? 'border-orange-400 bg-orange-950/70' : 'border-stone-700 bg-stone-900 hover:border-stone-400'} ${compact ? 'p-1' : 'p-2'}`}>
                  <span className={`block font-display font-bold uppercase tracking-wide ${on ? 'text-orange-200' : 'text-stone-200'} ${compact ? 'text-[10px]' : 'text-xs'}`}>{OATHS[o].icon} {OATHS[o].name}</span>
                  <span className={`block font-sans leading-snug text-stone-300 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{OATHS[o].text}</span>
                </button>
              );
            })}
          </div>
        </>}

        {m.said && m.phase !== 'over' && <p data-testid="march-said" className={`${text} italic border-l-4 border-amber-500 pl-3`}>{m.said}</p>}

        {m.phase === 'spoils' && <>
          <div className={title}>The field is yours. Take one thing along</div>
          <div className={`flex ${compact ? 'gap-1.5' : 'gap-3'}`}>
            {spoils(m).map((s, i) => <Pick key={i} testId="march-spoil" data={{ 'data-spoil': s.kind === 'card' ? s.id : s.kind }} compact={compact} {...spoilOf(s)} tone={s.kind === 'card' && WAR_CARDS[s.id].suit === 'legend' ? 'border-fuchsia-400' : undefined} onClick={() => onTake(i)}>{s.kind === 'men' && <Column army={s.army} compact={compact} />}</Pick>)}
          </div>
        </>}

        {m.phase === 'road' && (chosen ? <Ahead s={chosen} bosses={bossNames(m, chosen)} army={m.army} compact={compact} onGo={() => { setPick(null); onGo(chosen.row); }} /> : <div className={title}>Choose the road: stage {m.stage + 2} of {STAGES}</div>)}

        {m.phase === 'stop' && here && (what.length ? <>
          <div className={title}>{here.kind === 'event' ? `${EVENTS[here.event!].icon} ${EVENTS[here.event!].name}` : '🛠️ Depot'}</div>
          <p className={text}>{here.kind === 'event' ? EVENTS[here.event!].text : 'Quiet, for once. There is time for one thing.'}</p>
          <div className={`flex ${compact ? 'gap-1.5' : 'gap-3'}`}>
            {what.map((c, i) => <Pick key={i} testId="march-choice" icon="" name={c.say} text={c.gives} compact={compact} off={!!c.can && !c.can(m)} onClick={() => onDecide(i)} />)}
          </div>
        </> : <Ahead s={here} bosses={bossNames(m, here)} army={m.army} compact={compact} onGo={onFight} />)}

        {m.phase === 'over' && (
          <div data-testid="march-over" data-won={!!m.won} className={`flex items-center rounded-lg border-2 ${m.won ? 'border-amber-300 bg-amber-950/40' : 'border-red-700 bg-red-950/30'} ${compact ? 'gap-2 p-2' : 'gap-4 p-4'}`}>
            <div className="flex-1">
              <div className={`font-display font-bold uppercase tracking-[0.15em] ${m.won ? 'text-amber-300' : 'text-red-300'} ${compact ? 'text-sm' : 'text-2xl'}`}>{m.won ? 'Their capital is yours' : `The march ended at stage ${m.stage + 1} of ${STAGES}`}</div>
              <div className={text}>{m.kills} enemies destroyed in {clock(m.sec)} of fighting. {m.won ? `${m.army.length} came all the way.` : 'The headquarters fell.'} Marches: {log.tries}, won: {log.wins}{log.wins ? '' : `, best: ${log.best} of ${STAGES} stages`}.{m.oaths?.length ? ` Sworn: ${m.oaths.map(o => OATHS[o].name.toLowerCase()).join(', ')}.` : ''}</div>
            </div>
            <button data-testid="march-new" onClick={onNew} className={`font-display font-bold uppercase tracking-wider rounded border-2 border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 text-stone-950 ${compact ? 'px-3 py-1 text-xs' : 'px-6 py-3 text-lg'}`}>A new march</button>
          </div>
        )}

        {m.phase !== 'company' && (
          <div className={`flex ${compact ? 'gap-2' : 'gap-4'} rounded-lg border border-stone-700 bg-stone-900/70 ${compact ? 'p-1.5' : 'p-3'}`}>
            <div className="flex-1 min-w-0">
              <div className={`font-display uppercase tracking-wider text-stone-400 mb-1 ${compact ? 'text-[9px]' : 'text-xs'}`} title="A machine takes three places, a man one. When there are too many, the best march on">The army, {roomOf(m.army)} of {m.places} places</div>
              <Column army={m.army} compact={compact} />
            </div>
            <div className={compact ? 'w-36' : 'w-72'}>
              <div className={`font-display uppercase tracking-wider text-stone-400 mb-1 ${compact ? 'text-[9px]' : 'text-xs'}`}>War Cards, in every battle</div>
              <div className="flex flex-wrap gap-1">{m.cards.map(id => <Card key={id} id={id} compact={compact} />)}</div>
            </div>
          </div>
        )}
        {!!m.oaths?.length && m.phase !== 'over' && <p data-testid="march-oaths" className={`${text} text-orange-200`}>{m.oaths.map(o => <span key={o} title={OATHS[o].text} className="mr-3 whitespace-nowrap">{OATHS[o].icon} {OATHS[o].name}</span>)}</p>}
        {m.gear && m.phase !== 'over' && Object.values(m.gear).some(n => n) && <p data-testid="march-gear" className={`${text} text-amber-200`}>Upgraded: {(Object.entries(m.gear) as [UnitType, number][]).filter(([, n]) => n).map(([t, n]) => <span key={t} data-unit={t} title={stepsOf(t)?.slice(0, n).map(s => `${s.name}: ${tell(s)}`).join('\n')} className="mr-3 whitespace-nowrap">{word(t)} {'▲'.repeat(n)}</span>)}</p>}
        {m.alarm < 0.99 && m.phase !== 'over' && <p data-testid="march-alarm" className={`${text} text-emerald-300`}>They have bled as well: the next enemy is {Math.round((1 - m.alarm) * 100)}% weaker.</p>}
        {m.alarm > 1.01 && m.phase !== 'over' && <p data-testid="march-alarm" className={`${text} text-red-300`}>They know you are coming: the next enemy is {Math.round((m.alarm - 1) * 100)}% stronger.</p>}
      </div>
    </div>
  );
};

/** The end screen's half of a battle on the way */
export const MarchResult: React.FC<{ march: March; compact: boolean }> = ({ march: m, compact }) => (
  <div data-testid="march-result" data-phase={m.phase} className={`w-full rounded-lg border border-amber-500/60 bg-amber-950/30 ${compact ? 'px-2 py-1' : 'px-4 py-3'}`}>
    <span className="block font-display text-[10px] uppercase tracking-[0.15em] text-amber-400">The Long March, stage {m.phase === 'road' ? m.stage + 2 : m.stage + 1} of {STAGES}</span>
    {m.phase === 'over' && !m.won ? <span className="block font-sans text-sm text-stone-100">The march ends here.</span> : <>
      <span className="block font-sans text-sm text-stone-100">{m.won ? 'Their capital is yours.' : m.said}</span>
      <Column army={m.army} compact className="mt-1.5" />
      <span className="block mt-1.5 font-sans text-xs text-stone-300">Headquarters {m.line}/{lineOf(m)}</span>
    </>}
  </div>
);
