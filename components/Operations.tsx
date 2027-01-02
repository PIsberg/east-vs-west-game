// @lat: [[lat.md/modes#Modes#Special operations]]
import React from 'react';
import { Medal } from 'lucide-react';
import { MapType } from '../types';
import { MapThumb } from './MapThumb';
import { OPERATIONS, isOpen, opStars, type OpLog, type Operation } from '../operations';
import type { EndlessLog } from '../endless';
import { clock, starRow } from '../dailyOp';

const FULL = OPERATIONS.length * 3;

/** The menu's way in: how many of the stars are won so far */
export const OperationsCard: React.FC<{ log: OpLog; compact: boolean; onOpen: () => void }> = ({ log, compact, onOpen }) => (
  <button data-testid="operations-btn" onClick={onOpen} title="Ten battles with an order of their own: hold a road, rob a train, bring trucks past a sandworm, stop a battleship on tracks. And one without an end"
    className={`flex-1 min-w-0 flex items-center rounded-lg border-2 border-amber-500/70 hover:border-amber-300 bg-stone-950/80 backdrop-blur-sm text-left transition-all ${compact ? 'gap-1.5 px-2 py-1' : 'gap-2 px-2.5 py-2'}`}>
    <Medal size={compact ? 16 : 24} className="shrink-0 text-amber-400" />
    <span className="min-w-0">
      <span className={`block font-display font-bold uppercase tracking-wider text-stone-100 ${compact ? 'text-[10px]' : 'text-sm leading-tight mb-0.5'}`}>{compact ? 'Operations' : 'Special Operations'}</span>
      <span className={`block font-sans leading-snug text-stone-300 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{compact ? `★ ${opStars(log)}/${FULL}` : `Ten orders and an endless one. ${opStars(log)} of ${FULL} stars.`}</span>
    </span>
  </button>
);

const Mission: React.FC<{ op: Operation; no: number; open: boolean; log: OpLog; compact: boolean; onStart: () => void }> = ({ op, no, open, log, compact, onStart }) => {
  const best = log[op.id];
  return (
    <button data-testid="operation" data-op={op.id} data-open={open} disabled={!open} onClick={onStart} title={open ? op.stars.map((s, i) => `${'★'.repeat(i + 1)} ${s}`).join('\n') : 'Win another operation first'}
      className={`group flex flex-col overflow-hidden rounded-lg border-2 text-left bg-stone-900 transition-all ${!open ? 'border-stone-700 opacity-55 cursor-not-allowed' : best?.stars ? 'border-green-500/60 hover:border-green-300' : 'border-amber-500/70 hover:border-amber-300'}`}>
      <span className={`relative block w-full overflow-hidden ${compact ? 'h-10' : 'h-24'}`}>
        <MapThumb map={op.map} className={`w-full h-full transition-transform ${open ? 'group-hover:scale-105' : 'grayscale'}`} />
        <span className="absolute inset-0 bg-gradient-to-t from-stone-900 via-stone-900/10 to-transparent" />
        <span className={`absolute left-2 bottom-1 ${compact ? 'text-base' : 'text-3xl'}`}>{open ? op.icon : '🔒'}</span>
        <span data-testid="operation-stars" className={`absolute right-2 bottom-1 tracking-widest ${best?.stars ? 'text-amber-300' : 'text-stone-400'} ${compact ? 'text-[10px]' : 'text-base'}`}>{starRow(best?.stars ?? 0)}</span>
      </span>
      <span className={`flex flex-col flex-1 ${compact ? 'px-2 pb-1' : 'px-3 pb-3 gap-1'}`}>
        <span className={`font-display font-bold uppercase tracking-wider text-stone-100 ${compact ? 'text-[10px]' : 'text-base'}`}>{no}. {op.name}</span>
        {!compact && <span className="font-sans text-[12px] leading-snug text-stone-300">{op.brief}</span>}
        <span className={`mt-auto font-sans font-bold text-amber-200 ${compact ? 'text-[9px] leading-tight' : 'text-[12px] pt-1'}`}>{op.goal}</span>
        {!compact && <span className="font-sans text-[11px] text-stone-400">{best ? `${best.tries} ${best.tries === 1 ? 'try' : 'tries'}${best.stars ? `, best ${clock(best.sec)}` : ''}` : open ? ['', 'A good first one', 'Tough', 'Very tough'][op.level] : 'Win another one to open it'}</span>}
      </span>
    </button>
  );
};

const FIELD: Record<MapType, string> = { COUNTRYSIDE: 'Countryside', URBAN: 'Urban', DESERT: 'Desert', ARCHIPELAGO: 'Islands', WINTER: 'Winter', VOLCANO: 'Volcano', MOON: 'The Moon' };
/** No last wave: pick a field, and how far you got there */
const EndlessRow: React.FC<{ log: EndlessLog; compact: boolean; onStart: (map: MapType) => void }> = ({ log, compact, onStart }) => (
  <section data-testid="endless" className={`rounded-lg border-2 border-fuchsia-500/60 bg-stone-900 flex ${compact ? 'gap-2 p-1.5' : 'gap-4 p-3'} items-center`}>
    <div className={compact ? 'w-40 shrink-0' : 'w-72 shrink-0'}>
      <h3 className={`font-display font-bold uppercase tracking-wider text-stone-100 ${compact ? 'text-[11px]' : 'text-lg'}`}>♾️ Endless</h3>
      <p className={`font-sans leading-snug text-stone-300 ${compact ? 'text-[9px]' : 'text-[12px]'}`}>{compact ? 'No last wave. A boss every fifth, a card after every third.' : 'No last wave. Each costs them more than the one before, every fifth brings a boss, and after every third you are dealt a War Card. New ground every time.'}</p>
    </div>
    <div className={`flex-1 grid grid-cols-7 ${compact ? 'gap-1' : 'gap-2'}`}>
      {Object.values(MapType).map(map => (
        <button key={map} data-testid="endless-map" data-map={map} onClick={() => onStart(map)} className="group relative overflow-hidden rounded border-2 border-stone-600 hover:border-fuchsia-300 transition-colors text-left">
          <MapThumb map={map} className={`w-full ${compact ? 'h-10' : 'h-20'} group-hover:scale-105 transition-transform`} />
          <span className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/10 to-transparent" />
          <span className={`absolute left-1.5 bottom-0.5 font-display font-bold uppercase text-stone-100 ${compact ? 'text-[8px]' : 'text-[11px] tracking-wider'}`}>{FIELD[map]}</span>
          {log[map] && <span data-testid="endless-best" title={`Best: wave ${log[map]!.wave}, ${clock(log[map]!.sec)}`} className={`absolute right-1 top-1 rounded bg-black/70 px-1 font-display font-bold text-fuchsia-300 ${compact ? 'text-[9px]' : 'text-sm'}`}>{log[map]!.wave}</span>}
        </button>
      ))}
    </div>
  </section>
);

/** The end screen's half of an endless battle */
export const EndlessResult: React.FC<{ map: MapType; wave: number; before: number; compact: boolean }> = ({ map, wave, before, compact }) => (
  <div data-testid="endless-result" data-wave={wave} data-record={wave > before} className={`w-full rounded-lg border border-fuchsia-500/60 bg-fuchsia-950/30 ${compact ? 'px-2 py-1' : 'px-4 py-3'}`}>
    <span className="block font-display text-[10px] uppercase tracking-[0.15em] text-fuchsia-300">Endless, {FIELD[map]}</span>
    <span className={`block font-display font-bold uppercase tracking-wider ${wave > before ? 'medal-in text-amber-300' : 'text-stone-100'} ${compact ? 'text-sm' : 'text-lg'}`}>{wave > before ? before ? `New record: ${before} before` : 'Your first mark here' : `Your best here is ${before}`}</span>
  </div>
);

/** The board, over the menu */
export const OperationsBoard: React.FC<{ log: OpLog; endless: EndlessLog; compact: boolean; onStart: (op: Operation) => void; onEndless: (map: MapType) => void; onClose: () => void }> = ({ log, endless, compact, onStart, onEndless, onClose }) => (
  <div data-testid="operations-board" className={`fixed inset-0 z-[10000] bg-stone-950/[.97] overflow-auto ${compact ? 'p-2' : 'p-5'}`}>
    <div className="max-w-6xl mx-auto flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <h2 className={`font-display hud-title font-bold uppercase tracking-[0.2em] leading-none ${compact ? 'text-sm' : 'text-2xl'}`}>Special Operations</h2>
          {!compact && <p className="font-sans text-sm text-stone-300 mt-1">Every one has an order of its own. The enemy comes in waves; whoever breaks through damages your headquarters.</p>}
        </div>
        <span className="font-display text-amber-300 tracking-widest whitespace-nowrap">★ {opStars(log)}/{FULL}</span>
        <button data-testid="operations-close" onClick={onClose} className="px-3 py-1 rounded border border-stone-500 text-stone-200 text-xs font-display font-bold uppercase hover:border-stone-300">Menu</button>
      </div>
      <div className={`grid ${compact ? 'grid-cols-5 gap-1.5' : 'grid-cols-2 lg:grid-cols-5 gap-3'}`}>
        {OPERATIONS.map((op, i) => <Mission key={op.id} op={op} no={i + 1} open={isOpen(log, i)} log={log} compact={compact} onStart={() => onStart(op)} />)}
      </div>
      <EndlessRow log={endless} compact={compact} onStart={onEndless} />
    </div>
  </div>
);

/** The end screen's half: what the stars were for, and the next one */
export const OperationResult: React.FC<{ op: Operation; stars: number; why: string; log: OpLog; compact: boolean; onNext: (op: Operation) => void }> = ({ op, stars, why, log, compact, onNext }) => {
  const i = OPERATIONS.indexOf(op), next = OPERATIONS[i + 1];
  return (
    <div data-testid="operation-result" data-stars={stars} className={`w-full rounded-lg border border-amber-500/60 bg-amber-950/30 ${compact ? 'px-2 py-1' : 'px-4 py-3'}`}>
      <span className="block font-display text-[10px] uppercase tracking-[0.15em] text-amber-400 whitespace-nowrap">{op.name}</span>
      <span className="block font-sans text-sm text-stone-100">{why}</span>
      {op.stars.map((s, k) => (
        <span key={k} className={`${k < stars ? 'medal-in text-amber-300' : 'text-stone-500'} block font-sans ${compact ? 'text-[10px]' : 'text-xs'}`} style={{ animationDelay: `${1.1 + k * 0.35}s` }}>
          <span className={compact ? '' : 'text-base'}>{k < stars ? '★' : '☆'}</span> {s}
        </span>
      ))}
      {!stars && !compact && <span className="block mt-1 font-sans text-[11px] leading-snug text-stone-300">{op.tip}</span>}
      {next && isOpen(log, i + 1) && stars > 0 && (
        <button data-testid="next-operation" onClick={() => onNext(next)} className="hud-chip mt-2 w-full rounded border border-amber-400/70 bg-stone-800 hover:bg-stone-700 px-3 py-1.5 text-[11px] font-display font-bold uppercase tracking-wide text-amber-200">Next: {next.name} ›</button>
      )}
    </div>
  );
};
