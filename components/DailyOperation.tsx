// @lat: [[lat.md/modes#Modes#The Daily Operation]]
import React, { useState } from 'react';
import { MapThumb } from './MapThumb';
import { CPU_PERSONALITY } from './GameCanvas';
import { clock, currentRun, shareText, starRow, type DailyLog, type DailyOp } from '../dailyOp';

const MAP_NAME: Record<string, string> = { COUNTRYSIDE: 'Countryside', URBAN: 'Urban', DESERT: 'Desert', ARCHIPELAGO: 'Islands', WINTER: 'Winter', VOLCANO: 'Volcano', MOON: 'The Moon' };

/** The menu's card for today's battle. The whole card starts it. */
export const DailyCard: React.FC<{ op: DailyOp; log: DailyLog; compact: boolean; onStart: () => void }> = ({ op, log, compact, onStart }) => {
  const done = log.no === op.no && log.stars > 0;
  const run = currentRun(log, op.no);
  const stars = <span data-testid="daily-best" className={`tracking-widest ${done ? 'text-amber-300' : 'text-stone-500'}`}>{starRow(done ? log.stars : 0)}{done && <span className="ml-1.5 font-mono text-[10px]">{clock(log.durSec)}</span>}</span>;
  return (
    <button data-testid="daily-card" data-no={op.no} onClick={onStart}
      title="One battle a day, the same for everyone. A star for winning, one for doing it inside eight minutes, one for keeping the enemy under half of the way."
      className={`group flex items-stretch overflow-hidden rounded-lg border-2 border-amber-500/70 hover:border-amber-300 bg-stone-950/80 backdrop-blur-sm text-left transition-all w-full ${compact ? '' : 'min-h-[84px]'}`}>
      <MapThumb map={op.map} className={`shrink-0 transition-transform group-hover:scale-105 ${compact ? 'w-14' : 'w-28'}`} />
      <span className={`flex flex-col justify-center min-w-0 flex-1 ${compact ? 'px-2 py-1' : 'px-3 py-2 gap-0.5'}`}>
        <span className="flex items-baseline justify-between gap-3 whitespace-nowrap">
          <span className="font-display text-[10px] uppercase tracking-[0.2em] text-amber-400">Daily Operation #{op.no}</span>
          {stars}
        </span>
        {!compact && <span className="font-display font-bold uppercase tracking-wider text-stone-100">{op.name}</span>}
        <span className="font-sans text-[11px] leading-tight text-stone-200">{compact ? `${op.name}: ` : ''}{op.twists.map(t => t.text).join(' · ')}</span>
        {!compact && <span className="font-sans text-[11px] text-stone-400">
          {MAP_NAME[op.map]}, {op.mode === 'points' ? 'first to 100' : 'raze the base'}, against {CPU_PERSONALITY[op.persona].name}{run > 1 ? ` · ${run} days running` : ''}
        </span>}
      </span>
    </button>
  );
};

/** The end screen's line for it: stars for this try, today's best, copy to share */
export const DailyResult: React.FC<{ op: DailyOp; stars: number; log: DailyLog; compact: boolean }> = ({ op, stars, log, compact }) => {
  const [copied, setCopied] = useState(false);
  const copy = () => { navigator.clipboard?.writeText(shareText(op, log)).then(() => setCopied(true), () => { /* blocked: nothing to say */ }); };
  return (
    <div data-testid="daily-result" data-stars={stars} className={`w-full rounded-lg border border-amber-500/60 bg-amber-950/30 flex items-center justify-between gap-3 ${compact ? 'px-2 py-1' : 'px-4 py-2'}`}>
      <span className="min-w-0">
        <span className="block font-display text-[10px] uppercase tracking-[0.15em] text-amber-400 whitespace-nowrap">Daily #{op.no} · {op.name}</span>
        <span className={`medal-in inline-block text-amber-300 tracking-widest ${compact ? 'text-base' : 'text-2xl leading-tight'}`} style={{ animationDelay: '1.3s' }}>{starRow(stars)}</span>
        {log.stars > 0 && <span className="block text-[10px] text-stone-400 whitespace-nowrap">best today {starRow(log.stars)} {clock(log.durSec)}</span>}
      </span>
      <button data-testid="daily-share" onClick={copy} className="hud-chip shrink-0 rounded border border-stone-500 bg-stone-700 hover:bg-stone-600 px-3 py-1.5 text-[10px] font-display font-bold uppercase tracking-wide text-stone-100">{copied ? 'Copied' : 'Copy result'}</button>
    </div>
  );
};
