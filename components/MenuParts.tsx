// @lat: [[lat.md/interface#Interface#App and the HUD]]
import React from 'react';

// The menu's building blocks: one kind of panel, one kind of choice, one kind of
// switch, so that everything on it lines up and looks like it belongs together.

export const MenuPanel: React.FC<{ title?: string; compact: boolean; testId?: string; tone?: string; className?: string; children: React.ReactNode }> = ({ title, compact, testId, tone = 'border-stone-600', className = '', children }) => (
  <section data-testid={testId} className={`w-full rounded-lg border bg-stone-950/80 backdrop-blur-sm ${tone} ${compact ? 'p-1.5' : 'p-3'} ${className}`}>
    {title && <MenuLabel compact={compact} className={compact ? 'mb-1' : 'mb-2'}>{title}</MenuLabel>}
    {children}
  </section>
);

export const MenuLabel: React.FC<{ compact: boolean; className?: string; children: React.ReactNode }> = ({ compact, className = '', children }) => (
  <h2 className={`font-display font-bold uppercase text-stone-300 whitespace-nowrap ${compact ? 'text-[9px] tracking-[0.15em]' : 'text-[11px] tracking-[0.22em]'} ${className}`}>{children}</h2>
);

const cell = (compact: boolean) => `font-display font-bold uppercase tracking-wide whitespace-nowrap transition-colors flex-1 ${compact ? 'px-1.5 py-1 text-[9px]' : 'px-2 py-1.5 text-xs max-[1100px]:px-1 max-[1100px]:text-[10px] max-[1100px]:tracking-normal'}`;
const ON = 'bg-amber-500 text-stone-950', OFF = 'text-stone-300 hover:bg-white/10 hover:text-white';

/** One of several: a label and a bar with exactly one part lit */
export function Choice<T extends string>({ label, value, options, onPick, compact, testId }: {
  label: string; value: T; compact: boolean; testId?: string; onPick: (v: T) => void;
  options: { value: T; label: string; title?: string; on?: string }[];
}) {
  return (
    <div data-testid={testId} className={`flex items-center min-w-0 ${compact ? 'gap-1.5' : 'gap-2'}`}>
      <MenuLabel compact={compact} className={compact ? '' : 'w-[76px] shrink-0'}>{label}</MenuLabel>
      <div className="flex flex-1 rounded-md border border-stone-600 bg-black/40 overflow-hidden divide-x divide-stone-600">
        {options.map(o => (
          <button key={o.value} title={o.title} aria-pressed={value === o.value} onClick={() => onPick(o.value)} className={`${options.length > 3 && !compact ? cell(compact).replace('px-2', 'px-1') : cell(compact)} ${value === o.value ? o.on ?? ON : OFF}`}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

/** On or off, by itself */
export const Switch: React.FC<{ label: string; on: boolean; title: string; compact: boolean; testId: string; icon: React.ReactNode; onFlip: () => void }> = ({ label, on, title, compact, testId, icon, onFlip }) => (
  <button data-testid={testId} aria-pressed={on} title={title} onClick={onFlip} className={`${cell(compact)} flex items-center justify-center gap-1 rounded-md border ${on ? 'border-amber-500/80 text-amber-300 bg-amber-950/60 hover:bg-amber-900/60' : 'border-stone-600 text-stone-400 bg-black/40 hover:text-white'}`}>
    {icon}{label} {on ? 'ON' : 'OFF'}
  </button>
);
