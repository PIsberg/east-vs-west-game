// @lat: [[lat.md/interface#Interface#App and the HUD]]
import React from 'react';
import { Team, GameState, GameMode, MapType } from '../types';
import { BASE_HP, WIN_SCORE, MATCH_POINT_FRAC } from '../constants';
import { COUNTER_STEP } from '../counterOffensive';
import { FORCE_TEXT } from '../forces';
import { BOSSES } from '../bosses';
import { landmarkText } from '../landmarks';
import { CardsInPlay } from './WarCards';

// Heads-up display drawn over the battlefield: the scoreboard and the
// callouts. Pure presentation, fed by the 10fps React snapshot.

const TEAM_BAR = {
  [Team.WEST]: 'linear-gradient(180deg, #93c5fd 0%, #3b82f6 45%, #1d4ed8 100%)',
  [Team.EAST]: 'linear-gradient(180deg, #fca5a5 0%, #ef4444 45%, #b91c1c 100%)',
};
const EAST_BAR_CB = 'linear-gradient(180deg, #fde68a 0%, #f59e0b 45%, #b45309 100%)';

export const teamText = (team: Team, cb?: boolean) =>
  team === Team.WEST ? 'text-blue-300' : cb ? 'text-amber-300' : 'text-red-300';

/**
 * Both sides' standing. Each bar grows from its own edge toward the middle:
 * in points mode a full bar is a win, in base-HP mode it is the health your
 * base has left, and in Capture the Flag a third of it is one flag brought home.
 * The gold notch marks match point; the faint ones are where the
 * side falling behind gets a counter-offensive (gs.pointsMult is set only when
 * those rules are on).
 */
export const ScoreBoard: React.FC<{ gs: GameState; mode: GameMode; compact: boolean; cb: boolean }> = ({ gs, mode, compact, cb }) => {
  if (mode === 'flags') return null; // the flag clock is that mode's scoreboard
  const hp = mode === 'basehp';
  const race = gs.banners; // Capture the Flag: the bar is in as many parts as it takes flags to win
  const value = (t: Team) => hp ? (gs.baseHP?.[t] ?? BASE_HP) : gs.score[t];
  const full = hp ? BASE_HP : race?.wins ?? WIN_SCORE;
  // Points fill toward the goal; hit points drain, so their danger line is the
  // other end of the bar.
  const notch = (hp ? 1 - MATCH_POINT_FRAC : MATCH_POINT_FRAC) * 100;
  const secs = race ? race.timeLeftSec : Math.floor((gs.simNowMs ?? 0) / 1000); // theirs runs down
  const lead = value(Team.WEST) - value(Team.EAST);
  const force = gs.force && FORCE_TEXT[gs.force.kind];

  const side = (t: Team) => {
    const west = t === Team.WEST;
    const v = value(t);
    const frac = Math.max(0, Math.min(1, v / full));
    const critical = race ? v === race.wins - 1 : hp ? frac <= 1 - MATCH_POINT_FRAC : frac >= MATCH_POINT_FRAC;
    return (
      <div className={`flex items-center flex-1 min-w-0 ${compact ? 'gap-1.5' : 'gap-2.5'} ${west ? '' : 'flex-row-reverse'}`}>
        <span
          key={v}
          data-testid={`score-${t}`}
          className={`score-pop score-num font-display font-bold leading-none text-center ${compact ? 'text-lg min-w-[1.6em]' : 'text-[34px] min-w-[1.7em]'} ${teamText(t, cb)}`}
          style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
        >{v}</span>
        <div className={`relative flex-1 rounded-sm overflow-hidden bg-black/60 border border-white/15 ${compact ? 'h-2' : 'h-3.5'} ${critical ? 'bar-critical' : ''}`}>
          <div
            data-testid={`bar-${t}`}
            className="absolute inset-y-0"
            style={{ [west ? 'left' : 'right']: 0, width: `${frac * 100}%`, background: !west && cb ? EAST_BAR_CB : TEAM_BAR[t], transition: 'width 450ms cubic-bezier(.2,.9,.3,1)' }}
          />
          {race && Array.from({ length: race.wins - 1 }, (_, i) => <div key={i} className="absolute inset-y-0 w-0.5 bg-black/70" style={{ left: `${(i + 1) * 100 / race.wins}%` }} />)}
          {gs.pointsMult && Array.from({ length: Math.ceil(100 / COUNTER_STEP) - 1 }, (_, i) => (
            <div key={i} data-testid="counter-notch" className="absolute inset-y-0 w-px bg-white/35" style={{ left: `${(i + 1) * COUNTER_STEP}%` }} />
          ))}
          {!compact && <span className="absolute inset-y-0 px-1.5 flex items-center font-mono score-num text-[9px] font-bold text-white/90" style={{ [west ? 'right' : 'left']: 0, textShadow: '0 1px 2px #000' }}>${Math.floor(gs.money[t])}</span>}
          {!race && <div className="absolute inset-y-0 w-px bg-amber-300/80" style={{ [west ? 'left' : 'right']: `${notch}%` }} />}
        </div>
      </div>
    );
  };

  return (
    <>
    <div className={`absolute left-1/2 -translate-x-1/2 z-40 pointer-events-none flex justify-between ${compact ? 'top-8 w-[52%] px-2' : 'top-[56px] w-[56%] max-w-[660px] px-3'}`}>
      <CardsInPlay gs={gs} team={Team.WEST} compact={compact} />
      <div className={`flex flex-col items-center self-start mx-auto ${compact ? 'gap-0.5' : 'gap-1'}`}>
      {gs.op && <div data-testid="op-note" title={gs.op.wave === undefined ? gs.op.goal : 'What the next wave brings'} className={`font-display font-bold uppercase tracking-[0.12em] whitespace-nowrap rounded bg-black/70 text-amber-200 ${compact ? 'text-[8px] px-1.5' : 'text-[11px] px-2.5 py-0.5'}`}>{gs.op.note}</div>}
      {race && <div className={`flex ${compact ? 'gap-1' : 'gap-2'}`}>{[Team.WEST, Team.EAST].map(t => {
        const { state, back } = race.of[t], foe = t === Team.WEST ? 'East' : 'West';
        return (
          <div key={t} data-testid={`banner-chip-${t}`} title={`${t === Team.WEST ? 'West' : 'East'}'s own flag`} className={`font-display font-bold uppercase tracking-[0.12em] whitespace-nowrap rounded border bg-black/70 ${teamText(t, cb)} ${state === 'home' ? 'border-white/20' : state === 'taken' ? 'border-red-500 bar-critical' : 'border-amber-400'} ${compact ? 'text-[8px] px-1.5' : 'text-[11px] px-2.5 py-0.5'}`}>
            ⚑ {t === Team.WEST ? 'West' : 'East'}: <span className={state === 'home' ? 'text-stone-300' : 'text-amber-300'}>{state === 'home' ? 'at home' : state === 'taken' ? `${foe} has it` : `lies there, ${back}s`}</span>
          </div>
        );
      })}</div>}
      {gs.bosses?.slice(0, 2).map(b => (
        <div key={b.id} data-testid="boss-bar" data-team={b.team} title={BOSSES[b.type].coming} className={`flex flex-col items-center rounded border border-white/20 bg-black/70 ${compact ? 'px-1.5 pb-0.5 w-32' : 'px-2.5 py-1 w-64'}`}>
          <div className={`flex w-full justify-between font-display font-bold uppercase tracking-[0.16em] whitespace-nowrap ${teamText(b.team, cb)} ${compact ? 'text-[8px]' : 'text-[11px]'}`}>
            <span>{BOSSES[b.type].name}</span>{b.doing && <span data-testid="boss-doing" className={`normal-case tracking-normal ${b.doing === 'coil dark' || b.doing === 'on the surface' ? 'text-amber-300' : 'text-stone-300'}`}>{b.doing}</span>}<span className="score-num">{Math.ceil(b.hp * 100)}%</span>
          </div>
          <div className={`relative w-full rounded-sm overflow-hidden bg-white/15 ${compact ? 'h-1' : 'h-2'} ${b.stage === 2 ? 'bar-critical' : ''}`}>
            <div data-testid="boss-hp" className="absolute inset-y-0 left-0" style={{ width: `${b.hp * 100}%`, background: b.team === Team.EAST && cb ? EAST_BAR_CB : TEAM_BAR[b.team], transition: 'width 200ms linear' }} />
            {[1, 2].map(i => <div key={i} className="absolute inset-y-0 w-px bg-black/70" style={{ left: `${i * 33.33}%` }} />)}
          </div>
        </div>
      ))}
      {force && gs.force && (
        <div data-testid="force-chip" title={force.advice} className={`font-display font-bold uppercase tracking-[0.14em] whitespace-nowrap rounded border border-orange-500/70 bg-black/70 text-orange-300 ${gs.force.inSec > 0 ? 'bar-critical' : ''} ${compact ? 'text-[8px] px-1.5' : 'text-[10px] px-2.5 py-0.5'}`}>
          {force.icon} {force.name}{gs.force.inSec > 0 ? ` in ${gs.force.inSec}s` : ''}
          {gs.force.inSec === 0 && gs.force.hp !== undefined && (
            <span className="inline-block align-middle ml-1.5 w-16 h-1.5 rounded-sm bg-white/20 overflow-hidden"><span data-testid="force-hp" className="block h-full bg-orange-400" style={{ width: `${gs.force.hp * 100}%` }} /></span>
          )}
        </div>
      )}
      {gs.train && (
        <div data-testid="train-chip" className={`font-display font-bold uppercase tracking-[0.14em] whitespace-nowrap self-start rounded border border-amber-400/50 bg-black/60 text-amber-300 ${compact ? 'text-[8px] px-1.5' : 'text-[10px] px-2.5 py-0.5'}`}>
          <span className={gs.train.west ? teamText(Team.WEST, cb) : 'hidden'}>${gs.train.west} ◂ </span>
          Gold train ${gs.train.gold}
          <span className={gs.train.east ? teamText(Team.EAST, cb) : 'hidden'}> ▸ ${gs.train.east}</span>
        </div>
      )}
      </div>
      <CardsInPlay gs={gs} team={Team.EAST} compact={compact} />
    </div>
    {gs.op ? <OrderPanel gs={gs} op={gs.op} compact={compact} /> : <div
      data-testid="scoreboard"
      className={`absolute top-2 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-center rounded-lg ${compact ? 'gap-1.5 px-2 py-0.5 w-[52%]' : 'gap-3 px-3 py-1 w-[56%] max-w-[660px]'}`}
      style={{ background: 'linear-gradient(180deg, rgba(12,10,9,0.78), rgba(12,10,9,0.5))', boxShadow: '0 6px 20px rgba(0,0,0,0.35)' }}
    >
      {side(Team.WEST)}
      <div className="flex flex-col items-center leading-none">
        <span className={`font-mono score-num font-bold ${race?.overtime ? 'text-red-400 animate-pulse' : race && secs <= 30 ? 'text-amber-300' : 'text-stone-200'} ${compact ? 'text-[10px]' : 'text-sm'}`}>
          {race?.overtime ? 'NEXT WINS' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}
          {(gs.pointsMult ?? 1) > 1 && <span data-testid="points-mult" className="ml-1 text-amber-300">×{gs.pointsMult}</span>}
        </span>
        {!compact && (
          <span className={`font-display uppercase tracking-[0.18em] text-[9px] mt-0.5 whitespace-nowrap ${lead === 0 ? 'text-stone-400' : teamText(lead > 0 ? Team.WEST : Team.EAST, cb)}`}>
            {lead === 0 ? 'Even' : `${lead > 0 ? 'West' : 'East'} +${Math.abs(lead)}`}
          </span>
        )}
      </div>
      {side(Team.EAST)}
    </div>}
    </>
  );
};

/** In a special operation the order takes the scoreboard's place: what is left of
 *  the headquarters on one side, how far along the order is on the other. */
const OrderPanel: React.FC<{ gs: GameState; op: NonNullable<GameState['op']>; compact: boolean }> = ({ gs, op, compact }) => {
  const secs = Math.floor(op.left ?? (gs.simNowMs ?? 0) / 1000), low = op.left !== null && op.left < 30;
  const bar = (id: string, frac: number, background: string, right: boolean, alarm: boolean, text: string, mark = 0) => (
    <div className={`relative flex-1 rounded-sm overflow-hidden bg-black/60 border border-white/15 ${compact ? 'h-2' : 'h-3.5'} ${alarm ? 'bar-critical' : ''}`}>
      <div data-testid={id} className="absolute inset-y-0" style={{ [right ? 'right' : 'left']: 0, width: `${Math.max(0, Math.min(1, frac)) * 100}%`, background, transition: 'width 450ms cubic-bezier(.2,.9,.3,1)' }} />
      {mark > 0 && <div data-testid="op-falls-back" title="Down to here, and the column falls back" className="absolute inset-y-0 w-0.5 bg-red-400" style={{ left: `${mark * 100}%` }} />}
      {!compact && <span className="absolute inset-y-0 px-1.5 flex items-center font-mono score-num text-[9px] font-bold text-white/90" style={{ [right ? 'left' : 'right']: 0, textShadow: '0 1px 2px #000' }}>{text}</span>}
    </div>
  );
  const big = `score-num font-display font-bold leading-none text-center ${compact ? 'text-lg min-w-[1.6em]' : 'text-[30px] min-w-[1.7em]'}`;
  return (
    <div data-testid="op-panel" data-op={op.id} className={`absolute top-2 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-center rounded-lg ${compact ? 'gap-1.5 px-2 py-0.5 w-[52%]' : 'gap-3 px-3 py-1 w-[56%] max-w-[660px]'}`}
      style={{ background: 'linear-gradient(180deg, rgba(12,10,9,0.78), rgba(12,10,9,0.5))', boxShadow: '0 6px 20px rgba(0,0,0,0.35)' }}>
      <span key={op.line} data-testid="op-line" title="Your headquarters" className={`score-pop ${big} ${teamText(Team.WEST)}`} style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>{op.line}</span>
      {bar('op-line-bar', op.line / op.lineMax, TEAM_BAR[Team.WEST], false, op.line - (op.lineMin ?? 0) < op.lineMax * 0.3, `$${Math.floor(gs.money[Team.WEST])}`, (op.lineMin ?? 0) / op.lineMax)}
      <div className="flex flex-col items-center leading-none">
        <span data-testid="op-clock" className={`font-mono score-num font-bold ${low ? 'text-red-400' : 'text-stone-200'} ${compact ? 'text-[10px]' : 'text-sm'}`}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
        {!compact && <span className="font-display uppercase tracking-[0.18em] text-[9px] mt-0.5 whitespace-nowrap text-stone-400">{op.next !== null && op.next <= 12 ? `next in ${op.next}s` : op.left !== null ? 'left' : ' '}</span>}
      </div>
      {/* Endless: the bar fills towards the next boss */}
      {bar('op-done-bar', op.wave ? Math.max(0.04, op.done) : op.done, 'linear-gradient(180deg, #fde68a 0%, #f59e0b 45%, #b45309 100%)', true, false, '')}
      <span className={`${big} text-amber-300`} style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>{op.wave === undefined ? <>{Math.floor(op.done * 100)}<span className={compact ? 'text-[9px]' : 'text-sm'}>%</span></> : <span key={op.wave} data-testid="op-wave" title="The wave you are in" className="score-pop inline-block">{op.wave}</span>}</span>
    </div>
  );
};

/** The landmark (landmarks.ts): what it is, what is left of it, what happens when
 *  it goes, and per human side the order to shoot at it. */
export const LandmarkChip: React.FC<{ map: MapType; state: GameState['landmark']; teams: Team[]; onMark: (team: Team) => void; compact: boolean; cb: boolean }> = ({ map, state, teams, onMark, compact, cb }) => {
  if (!state || (state.fell && !state.left)) return null;
  // One to look after has its own words, and nobody's guns to call
  const text = state.guard && !state.fell ? { ...landmarkText(state.kind, map), name: state.guard.name, icon: state.guard.icon, what: state.guard.text } : landmarkText(state.kind, map), target = !state.fell && state.kind !== 'ice';
  return (
    <div data-testid="landmark-chip" data-kind={state.kind} title={text.what}
      className={`absolute top-2 left-2 z-30 rounded border border-stone-600/80 bg-stone-950/75 text-stone-200 shadow-lg ${compact ? 'px-1.5 py-1 w-[104px]' : 'px-2 py-1.5 w-[190px]'}`}>
      <div className={`flex items-center gap-1.5 font-display font-bold uppercase tracking-wide leading-none ${compact ? 'text-[9px]' : 'text-[11px]'}`}>
        <span aria-hidden>{text.icon}</span><span className="truncate">{text.name}</span>
        {target && <span data-testid="landmark-hp" className="ml-auto font-mono score-num text-amber-300">{Math.ceil(state.hp * 100)}%</span>}
        {!!state.left && <span data-testid="landmark-left" className={`ml-auto font-mono score-num ${state.left <= 8 ? 'text-red-400' : 'text-amber-300'}`}>{state.left}s</span>}
      </div>
      {target && <div className="mt-1 h-1 rounded-sm bg-black/70 overflow-hidden"><div className="h-full bg-amber-400" style={{ width: `${state.hp * 100}%` }} /></div>}
      {!compact && <div className="mt-1 text-[10px] leading-snug text-stone-300">{state.fell ? text.then : text.what}</div>}
      {target && !state.guard && teams.length > 0 && (
        <div className="mt-1 flex gap-1">
          {teams.map(t => (
            <button key={t} data-testid="landmark-mark" data-team={t} aria-pressed={state.marked[t]} onClick={e => { e.stopPropagation(); onMark(t); }}
              title={state.marked[t] ? 'Tanks, guns, mortars and gunboats go back to shooting at the enemy' : 'Tanks, guns, mortars and gunboats within reach shoot at it first, everybody else when nothing better is about'}
              className={`flex-1 rounded border font-display font-bold uppercase tracking-wide ${compact ? 'text-[8px] py-0.5' : 'text-[10px] py-0.5'} ${state.marked[t] ? 'bg-amber-500 border-amber-300 text-stone-950' : `bg-black/50 border-stone-600 hover:border-amber-400 ${teamText(t, cb)}`}`}>
              {state.marked[t] ? 'Call off' : 'Open fire'}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/** The line that slams in when something worth cheering happens. */
export const CalloutBanner: React.FC<{ gs: GameState; compact: boolean; cb: boolean }> = ({ gs, compact, cb }) => {
  const c = gs.callout;
  if (!c) return null;
  const age = (gs.simNowMs ?? 0) - c.at;
  // Match point owns the middle of the screen while it is up
  if (age > CALLOUT_MS || (gs.matchPoint && (gs.simNowMs ?? 0) - gs.matchPoint.since < 5000)) return null;
  const size = compact ? ['text-sm', 'text-base', 'text-lg', 'text-xl'] : ['text-xl', 'text-3xl', 'text-4xl', 'text-5xl'];
  return (
    <div key={c.id} data-testid="callout" className={`absolute left-1/2 -translate-x-1/2 z-40 pointer-events-none text-center whitespace-nowrap callout-in`} style={{ top: (compact ? 36 : 74) + Math.min(2, gs.bosses?.length ?? 0) * (compact ? 18 : 40) + (gs.op ? (compact ? 10 : 14) : 0) }}>
      <div className={`font-display font-bold uppercase tracking-[0.2em] leading-none ${size[c.tier] ?? size[0]} ${c.team ? teamText(c.team, cb) : 'text-amber-300'}`} style={{ textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 0 24px currentColor' }}>
        {c.title}
      </div>
      {c.sub && <div className={`font-display uppercase tracking-[0.15em] text-stone-100 mt-1 ${compact ? 'text-[9px]' : 'text-xs'}`} style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}>{c.sub}</div>}
    </div>
  );
};
export const CALLOUT_MS = 2400; // sim time on screen; the CSS animation is wall time and shorter
