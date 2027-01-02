// @lat: [[lat.md/battle-systems#Battle systems#War Cards]]
import React from 'react';
import { Team, GameState } from '../types';
import { cardOf, WOE_ANSWER, type CardSuit } from '../warCards';

// The deal on the table, drawn over the battlefield while the war goes on.

const SUIT: Record<CardSuit, { edge: string; glow: string; label: string }> = {
  infantry: { edge: '#4ade80', glow: 'rgba(74,222,128,0.35)', label: 'Infantry' },
  armor:    { edge: '#fb923c', glow: 'rgba(251,146,60,0.35)', label: 'Armor' },
  economy:  { edge: '#facc15', glow: 'rgba(250,204,21,0.35)', label: 'Economy' },
  air:      { edge: '#38bdf8', glow: 'rgba(56,189,248,0.35)', label: 'Air' },
  legend:   { edge: '#e879f9', glow: 'rgba(232,121,249,0.55)', label: 'Legend' },
  woe:      { edge: '#ef4444', glow: 'rgba(239,68,68,0.45)', label: 'Hard choice' },
};

// Physical key positions, so they sit in a row on every layout. P is pause and
// R a debug key; both stay clear of these.
export const CARD_KEYS: Record<Team, [string, string][]> = {
  [Team.WEST]: [['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E']],
  [Team.EAST]: [['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O']],
};
// W steers while you drive a unit yourself, so the hand moves a row down
const DRIVING_KEYS: [string, string][] = [['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C']];
/** The keys a side drafts with: a lone player always gets Q W E. */
export const cardKeysFor = (team: Team, humans: Team[], driving?: Team | null) => driving === team ? DRIVING_KEYS : CARD_KEYS[humans.length > 1 ? team : Team.WEST];

export const CardDraft: React.FC<{
  gs: GameState;
  humans: Team[];
  compact: boolean;
  driving?: Team | null; // that side's player sits in a unit: smaller cards, other keys
  onPick: (team: Team, stage: number, index: number) => void;
}> = ({ gs, humans, compact, driving, onPick }) => {
  const open = humans.filter(t => gs.cards?.[t].offer);
  if (!open.length) return null;
  const hotseat = humans.length > 1;
  return (
    <>
      {open.map(team => {
        const offer = gs.cards![team].offer!;
        const keys = cardKeysFor(team, humans, driving);
        const small = compact || hotseat || driving === team;
        // A hard choice: all three are bad, and the first one counts when the bar runs out
        const hard = offer.until !== undefined, left = hard ? Math.max(0, Math.min(1, (offer.until! - (gs.tick ?? 0)) / WOE_ANSWER)) : 1;
        // Two players: each side's hand stacks against its own edge. One
        // player: a proper hand of cards, bottom center.
        const place = hotseat
          ? `flex-col top-[24%] ${team === Team.WEST ? 'left-2' : 'right-2'}`
          : driving ? 'left-2 top-16 flex-col' : `left-1/2 -translate-x-1/2 ${compact ? 'bottom-1' : 'bottom-3'}`;
        return (
          <div key={`${team}-${offer.stage}`} data-testid={`draft-${team}`} data-hard={hard ? '1' : undefined} className={`absolute z-[45] flex ${small ? 'gap-1' : 'gap-3'} ${place}`}>
            {hard && (
              <div className={`absolute inset-x-0 text-center font-display font-bold uppercase text-red-300 pointer-events-none ${small ? '-top-7 text-[9px] tracking-[0.12em] whitespace-nowrap' : '-top-9 text-[14px] tracking-[0.24em]'}`} style={{ textShadow: '0 1px 6px rgba(0,0,0,1), 0 0 14px rgba(0,0,0,0.9)' }}>
                {small ? 'Pick the least bad' : 'Hard choice: pick the least bad'}
                <div className={`mx-auto mt-1 h-1 rounded bg-black/70 overflow-hidden ${small ? 'w-full' : 'w-64'}`}>
                  <div data-testid={`hard-clock-${team}`} className="h-full bg-red-500" style={{ width: `${left * 100}%`, transition: 'width 120ms linear' }} />
                </div>
              </div>
            )}
            {!hard && !hotseat && !compact && !driving && (
              <div className="absolute -top-6 inset-x-0 text-center font-display font-bold uppercase tracking-[0.3em] text-[13px] text-amber-200 pointer-events-none" style={{ textShadow: '0 1px 6px rgba(0,0,0,1)' }}>
                Play a card
              </div>
            )}
            {offer.ids.map((id, i) => {
              const c = cardOf(id);
              const s = SUIT[c.suit];
              return (
                <button
                  key={id}
                  data-testid={`card-${team}-${i}`}
                  data-card={id}
                  onClick={() => onPick(team, offer.stage, i)}
                  className={`war-card ${hard ? 'war-card-bad' : ''} pointer-events-auto relative text-left rounded-lg border-2 ${hotseat ? 'w-[190px] px-2 py-1.5' : compact ? 'w-[136px] px-1.5 py-1' : 'w-[186px] px-3 pt-2 pb-2.5'}`}
                  style={{ borderColor: s.edge, ['--glow' as string]: s.glow, animationDelay: `${i * 90}ms` }}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={small ? 'text-base leading-none' : 'text-2xl leading-none'}>{c.icon}</span>
                    <span className={`font-display font-bold uppercase tracking-wide text-white leading-tight ${small ? 'text-[11px]' : 'text-[15px]'}`}>{c.name}</span>
                  </div>
                  {!small && <div className="h-px my-1.5" style={{ background: `linear-gradient(90deg, ${s.edge}, transparent)` }} />}
                  <div className={`font-sans text-stone-200 leading-snug ${small ? 'text-[9px] mt-0.5' : 'text-[12px]'}`}>{c.text}</div>
                  {hard && i === 0 && <div className={`font-sans italic text-red-300 leading-tight ${small ? 'text-[8px]' : 'text-[11px] mt-1'}`}>Yours if you wait</div>}
                  <kbd className={`absolute -top-2 -right-2 rounded border bg-stone-950 font-mono font-bold text-amber-300 border-amber-400/80 ${small ? 'text-[9px] px-1' : 'text-xs px-1.5 py-0.5'} ${compact ? 'hidden' : ''}`}>{keys[i][1]}</kbd>
                </button>
              );
            })}
          </div>
        );
      })}
    </>
  );
};

/** Cards in play, as small chips under that side's score. Hover names them. */
export const CardsInPlay: React.FC<{ gs: GameState; team: Team; compact: boolean }> = ({ gs, team, compact }) => {
  const owned = gs.cards?.[team].owned ?? [];
  if (!owned.length) return null;
  return (
    <div data-testid={`cards-${team}`} className={`flex flex-wrap content-start gap-1 max-w-[30%] ${team === Team.WEST ? '' : 'flex-row-reverse'}`}>
      {owned.map(id => {
        const c = cardOf(id);
        return (
          <span
            key={id}
            title={`${c.name}: ${c.text}`}
            className={`pointer-events-auto cursor-help rounded border ${c.suit === 'woe' ? 'bg-red-950/80' : 'bg-stone-950/80'} leading-none ${compact ? 'text-[9px] p-0.5' : 'text-[13px] px-1 py-0.5'}`}
            style={{ borderColor: SUIT[c.suit].edge }}
          >{c.icon}</span>
        );
      })}
    </div>
  );
};
