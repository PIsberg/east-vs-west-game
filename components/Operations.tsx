import React from 'react';
import { Medal } from 'lucide-react';
import { MapThumb } from './MapThumb';
import { OPERATIONS, isOpen, opStars, type OpLog, type Operation } from '../operations';
import { clock, starRow } from '../dailyOp';

const FULL = OPERATIONS.length * 3;

/** The menu's way in: how many of the stars are won so far */
export const OperationsCard: React.FC<{ log: OpLog; compact: boolean; onOpen: () => void }> = ({ log, compact, onOpen }) => (
  <button data-testid="operations-btn" onClick={onOpen} title="Eight battles with an order of their own: hold a road, rob a train, bring trucks past a sandworm, stop a battleship on tracks"
    className={`flex-1 min-w-0 flex items-center rounded-lg border-2 border-amber-500/70 hover:border-amber-300 bg-stone-950/80 backdrop-blur-sm text-left transition-all ${compact ? 'gap-1.5 px-2 py-1' : 'gap-3 px-3 py-2.5'}`}>
    <Medal size={compact ? 16 : 30} className="shrink-0 text-amber-400" />
    <span className="min-w-0">
      <span className={`block font-display font-bold uppercase tracking-wider text-stone-100 ${compact ? 'text-[10px]' : ''}`}>{compact ? 'Operations' : 'Special Operations'}</span>
      <span className={`block font-sans leading-snug text-stone-300 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{compact ? `★ ${opStars(log)}/${FULL}` : `Eight orders, three stars each. ${opStars(log)} of ${FULL} won.`}</span>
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

/** The board, over the menu */
export const OperationsBoard: React.FC<{ log: OpLog; compact: boolean; onStart: (op: Operation) => void; onClose: () => void }> = ({ log, compact, onStart, onClose }) => (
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
      <div className={`grid ${compact ? 'grid-cols-4 gap-1.5' : 'grid-cols-2 lg:grid-cols-4 gap-3'}`}>
        {OPERATIONS.map((op, i) => <Mission key={op.id} op={op} no={i + 1} open={isOpen(log, i)} log={log} compact={compact} onStart={() => onStart(op)} />)}
      </div>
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
