// @lat: [[lat.md/modes#Modes#Service record and history]]
import React, { useEffect, useState } from 'react';
import { MEDALS, rankOf, type Career, type Debriefing } from '../career';

const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; return `${cx + q * Math.cos(a)},${cy + q * Math.sin(a)}`; }).join(' ');

/** Shoulder patch: chevrons for the ranks, bars for officers, stars for generals */
const Insignia: React.FC<{ index: number; size: number }> = ({ index, size }) => (
  <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" className="shrink-0">
    <path d="M4 3 H36 V26 Q36 34 20 38 Q4 34 4 26Z" fill="#35402b" stroke="#d9a63a" strokeWidth="1.6" />
    <g fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinejoin="miter">
      {index >= 1 && index <= 4 && Array.from({ length: Math.min(3, index) }, (_, i) => <path key={i} d={`M10 ${19 + i * 6} L20 ${12 + i * 6} L30 ${19 + i * 6}`} />)}
      {index === 4 && <path d="M11 8 H29" />}
      {(index === 5 || index === 6) && Array.from({ length: index - 4 }, (_, i) => <path key={i} strokeWidth="5" d={`M${20 + (i - (index - 5) / 2) * 10} 10 V29`} />)}
      {(index === 7 || index === 8) && Array.from({ length: index - 6 }, (_, i) => { const x = 20 + (i - (index - 7) / 2) * 13; return <path key={i} d={`M${x} 11 L${x + 5} 20 L${x} 29 L${x - 5} 20Z`} />; })}
    </g>
    <g fill="#fbbf24">
      {index === 9 && <polygon points={star(20, 20, 10)} />}
      {index === 10 && [11.5, 20, 28.5].map(x => <polygon key={x} points={star(x, 20, 5)} />)}
      {index === 11 && [[20, 10], [11, 16], [29, 16], [14, 26], [26, 26]].map(([x, y]) => <polygon key={`${x}${y}`} points={star(x, y, 5)} />)}
    </g>
  </svg>
);

const XpBar: React.FC<{ frac: number }> = ({ frac }) => (
  <div className="h-2 w-full rounded-full bg-black/60 border border-stone-600 overflow-hidden">
    <div className="h-full bg-gradient-to-r from-amber-600 to-amber-300" style={{ width: `${Math.round(frac * 100)}%`, transition: 'width 900ms cubic-bezier(.2,.8,.2,1)' }} />
  </div>
);

const MedalDisc: React.FC<{ icon: string; title: string; won: boolean; size: string }> = ({ icon, title, won, size }) => (
  <span title={title} className={`inline-flex items-center justify-center rounded-full border ${size} ${won ? 'border-amber-300 bg-gradient-to-b from-amber-500/70 to-amber-900/80 shadow-[0_0_10px_rgba(251,191,36,0.45)]' : 'border-stone-700 bg-black/50 grayscale opacity-35'}`}>{icon}</span>
);

/** The menu's record card. Nothing to show until the first battle is fought. */
export const ServiceCard: React.FC<{ career: Career; compact: boolean }> = ({ career, compact }) => {
  if (career.battles === 0) return null;
  const rank = rankOf(career.xp);
  return (
    <div data-testid="service-card" data-xp={career.xp} className={`w-full rounded-lg ${compact ? 'px-2 py-1 bg-stone-950/80 border border-stone-600' : 'px-3 py-2 bg-black/40 flex items-center gap-4'}`}>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <Insignia index={rank.index} size={compact ? 24 : 44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-4 whitespace-nowrap">
            <span className={`font-display font-bold uppercase tracking-wider text-amber-300 ${compact ? 'text-[10px]' : 'text-sm'}`}>{rank.name}</span>
            <span className="font-mono text-[10px] text-stone-400">{career.xp}{rank.next !== null && ` / ${rank.next}`} XP</span>
          </div>
          <div className="my-1"><XpBar frac={rank.frac} /></div>
          {!compact && <div className="font-sans text-[11px] text-stone-300 whitespace-nowrap">
            {career.battles} battles · {career.wins} won · best run {career.bestStreak} · {career.kills} kills
          </div>}
        </div>
      </div>
      {!compact && (
        <div className="flex flex-wrap justify-center gap-1.5 w-[242px] shrink-0">
          {MEDALS.map(m => <MedalDisc key={m.id} icon={m.icon} won={career.medals.includes(m.id)} title={`${m.name}: ${m.how}`} size="w-7 h-7 text-sm" />)}
        </div>
      )}
    </div>
  );
};

/** The end screen's half: what this battle paid, and the bar filling up */
export const DebriefCard: React.FC<{ debrief: Debriefing; compact: boolean }> = ({ debrief, compact }) => {
  const from = rankOf(debrief.before.xp), to = rankOf(debrief.after.xp);
  const promoted = to.index > from.index;
  // Start from the old total, then let the bar run; a promotion fills it first
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = [setTimeout(() => setStep(1), 1500), setTimeout(() => setStep(2), promoted ? 2500 : 1500)];
    return () => t.forEach(clearTimeout);
  }, [promoted]);
  const shown = step === 2 ? to : from;
  return (
    <div data-testid="debrief" className={`border border-stone-700 rounded-lg bg-stone-950/60 w-full ${compact ? 'p-2' : 'p-4'}`}>
      <div className="flex items-center gap-3">
        <Insignia index={shown.index} size={compact ? 32 : 48} />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3 whitespace-nowrap">
            <span className="font-display font-bold uppercase tracking-wider text-amber-300 text-sm">{shown.name}</span>
            <span className="font-mono text-[10px] text-stone-400">{debrief.after.xp}{to.next !== null && ` / ${to.next}`} XP</span>
          </div>
          <div className="mt-1"><XpBar frac={step === 0 ? from.frac : step === 1 && promoted ? 1 : to.frac} /></div>
        </div>
      </div>
      {promoted && step === 2 && <div data-testid="promoted" className="callout-hold mt-2 text-center font-display font-bold uppercase tracking-[0.2em] text-amber-300">Promoted to {to.name}</div>}
      <ul className={`font-sans text-stone-300 ${compact ? 'mt-1 text-[11px] leading-snug' : 'mt-2 text-xs space-y-0.5'}`}>
        {debrief.gains.map(g => (
          <li key={g.label} className="flex justify-between gap-4 whitespace-nowrap"><span className="truncate">{g.label}</span><span className="font-mono text-amber-300">+{g.xp}</span></li>
        ))}
      </ul>
      {debrief.medals.length > 0 && (
        <div className={`flex flex-wrap justify-center gap-2 ${compact ? 'mt-1' : 'mt-2'}`}>
          {debrief.medals.map((m, i) => (
            <span key={m.id} data-medal={m.id} title={m.how} className="medal-in flex items-center gap-1.5" style={{ animationDelay: `${1.6 + i * 0.25}s` }}>
              <MedalDisc icon={m.icon} won title={m.how} size="w-8 h-8 text-base" />
              {!compact && <span className="font-display text-[11px] uppercase tracking-wide text-amber-200">{m.name}</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
