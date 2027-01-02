// @lat: [[lat.md/interface#Interface#Commanders on the radio]]
import React, { useEffect, useRef, useState } from 'react';
import { Team, type GameState } from '../types';
import { COMMANDERS, LINE_MS, listen, newRadio, verdict, type CommanderId, type Mood } from '../commanders';
import { soundService } from '../services/audio';
import { speechMs } from '../services/voice';
import { teamText } from './BattleHud';

// The computer's commanders, painted: head and shoulders in a 100x100 box.
// Everyone shares the skull, the eyes and three moods; hats, hair and
// collars make the person.

type Face = CommanderId | 'sergeant'; // the drill sergeant (BootCamp.tsx) is painted like the rest, but commands nobody
const LOOK: Record<Face, { sky: [string, string]; skin: string; shade: string; hair: string; coat: string; dark: string; eye: string }> = {
  balanced:  { sky: ['#8a7a55', '#3a3325'], skin: '#e3b48f', shade: '#c08d68', hair: '#d6d3cc', coat: '#5b6340', dark: '#3d442a', eye: '#3f5a4a' },
  ivan:      { sky: ['#c2683a', '#3b1a12'], skin: '#dda283', shade: '#b87557', hair: '#8f3f1d', coat: '#3c4148', dark: '#24282d', eye: '#3a2a1c' },
  anna:      { sky: ['#8fd0f0', '#2b6ea3'], skin: '#efc3a0', shade: '#cf9674', hair: '#5a2a1c', coat: '#7a4a28', dark: '#4e2d17', eye: '#2f6b52' },
  kenji:     { sky: ['#31416b', '#0c1122'], skin: '#dcae85', shade: '#b18058', hair: '#16161d', coat: '#262b38', dark: '#151823', eye: '#20202a' },
  sergeant:  { sky: ['#b9c98f', '#4d6136'], skin: '#a8714c', shade: '#80512f', hair: '#2a1d14', coat: '#8b8358', dark: '#5f5a3a', eye: '#2b1c10' },
  frederick: { sky: ['#9aa3a8', '#454c51'], skin: '#e6bda0', shade: '#c39073', hair: '#a9a49a', coat: '#6c7276', dark: '#43484c', eye: '#4a6c8c' },
};

const MOUTH: Record<Mood, string> = { calm: 'M43 70 Q50 71.5 57 70', glad: 'M41 67.5 Q50 77 59 67.5 Q50 70.5 41 67.5Z', angry: 'M43 72.5 Q50 67 57 72.5' };
const BROW: Record<Mood, number> = { calm: 0, glad: -5, angry: 15 };

/** What sits behind the head */
const Back: React.FC<{ who: Face }> = ({ who }) => {
  const c = LOOK[who];
  switch (who) {
    case 'anna': return <>
      <g fill="#fff" opacity="0.75"><ellipse cx="16" cy="26" rx="15" ry="5" /><ellipse cx="24" cy="21" rx="9" ry="5" /><ellipse cx="88" cy="40" rx="14" ry="4.5" /></g>
      <path d="M29 44 Q22 66 30 82 L40 80 L38 46Z M71 44 Q78 66 70 82 L60 80 L62 46Z" fill={c.hair} />
    </>;
    case 'kenji': return <>
      <circle cx="80" cy="20" r="11" fill="#e8e3c8" /><circle cx="75.5" cy="17" r="10" fill="#26345a" />
      <g fill="#e8e3c8"><circle cx="14" cy="16" r="0.9" /><circle cx="27" cy="8" r="0.7" /><circle cx="10" cy="40" r="0.8" /><circle cx="92" cy="48" r="0.8" /></g>
    </>;
    case 'ivan': return <g fill="#2a120c" opacity="0.7"><path d="M0 62 H18 V54 H34 V50 H46 V54 H60 V62 H100 V100 H0Z" /><path d="M44 51 H4 V48.5 H44Z" /></g>;
    case 'frederick': return <g stroke="#2f3437" strokeWidth="1" opacity="0.55" fill="#5d6569">
      {[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3, 4].map(k => <rect key={`${r}${k}`} x={k * 25 - (r % 2) * 12} y={r * 14 + 14} width="25" height="14" />))}
    </g>;
    case 'sergeant': return <><path d="M0 70 V58 Q22 48 44 56 T100 52 V70Z" fill="#3d5230" /><g stroke="#6b4a2a" strokeWidth="3.4"><path d="M10 74 V34 M30 74 V34 M8 40 H32 M8 52 H32" /></g><path d="M84 72 V24" stroke="#d8d8d0" strokeWidth="1.6" /><path d="M84 25 Q91 22 98 26 V38 Q91 34 84 37Z" fill="#d9a63a" /></>;
    default: return <g opacity="0.45"><path d="M0 22 H100 M0 48 H100 M22 0 V70 M74 0 V70" stroke="#2c2617" strokeWidth="1" fill="none" /><path d="M6 40 Q20 24 38 34 T70 20 T100 30" stroke="#b03a2e" strokeWidth="2" fill="none" strokeDasharray="4 2.5" /></g>;
  }
};

const Coat: React.FC<{ who: Face }> = ({ who }) => {
  const c = LOOK[who];
  return <>
    <path d="M4 102 Q6 83 32 79 L50 88 L68 79 Q94 83 96 102Z" fill={c.coat} />
    <path d="M4 102 Q6 83 32 79 L36 81 Q16 87 15 102Z" fill="#fff" opacity="0.08" />
    {who === 'balanced' && <>
      <path d="M36 79 L50 100 L64 79 L58 76 L50 86 L42 76Z" fill="#ece6d4" /><path d="M48 87 H52 L54 102 H46Z" fill="#2f3520" />
      <path d="M34 78 L49 102 H38 L26 82Z M66 78 L51 102 H62 L74 82Z" fill={c.dark} />
      <path d="M8 88 L25 82 L27 86 L9 93Z M92 88 L75 82 L73 86 L91 93Z" fill="#d9a63a" />
      <g><rect x="67" y="92" width="6" height="3.4" fill="#b03a2e" /><rect x="73" y="92" width="6" height="3.4" fill="#3b6fb0" /><rect x="79" y="92" width="6" height="3.4" fill="#e0c04a" /></g>
    </>}
    {who === 'ivan' && <>
      <path d="M30 80 Q50 94 70 80 L74 88 Q50 104 26 88Z" fill={c.dark} />
      <path d="M50 92 V102" stroke="#c9a24a" strokeWidth="1.6" strokeDasharray="1.6 1" />
      <path d="M12 96 L22 86 M88 96 L78 86" stroke={c.dark} strokeWidth="4" />
    </>}
    {who === 'anna' && <>
      <path d="M24 84 Q34 74 42 80 L50 102 H30Z M76 84 Q66 74 58 80 L50 102 H70Z" fill="#e8d9b8" />
      <path d="M34 77 Q50 90 66 77 L68 85 Q50 97 32 85Z" fill="#f7f5ee" /><path d="M56 86 L72 90 L80 102 H66Z" fill="#f7f5ee" /><path d="M58 88 L70 96" stroke="#cfc9b8" strokeWidth="1" />
    </>}
    {who === 'sergeant' && <>
      <path d="M36 79 L50 92 L64 79 L58 76 L50 85 L42 76Z" fill={c.dark} /><path d="M50 90 V102" stroke={c.dark} strokeWidth="1.6" />
      <g stroke="#e8c65a" strokeWidth="2" fill="none"><path d="M8 95 L16 89 L24 95 M8 99.5 L16 93.5 L24 99.5 M76 95 L84 89 L92 95 M76 99.5 L84 93.5 L92 99.5" /></g>
      <path d="M38 80 Q42 96 49 97" stroke="#1d1d1d" strokeWidth="1.2" fill="none" /><rect x="46" y="94" width="9" height="5" rx="2.4" fill="#d5d8da" /><circle cx="48.6" cy="96.5" r="1.1" fill="#4b4f52" />
    </>}
    {who === 'kenji' && <path d="M10 102 Q18 84 32 79 L38 102Z M90 102 Q82 84 68 79 L62 102Z" fill={c.dark} />}
    {who === 'frederick' && <>
      <path d="M31 74 H69 L72 86 Q50 96 28 86Z" fill={c.dark} /><path d="M50 84 V102" stroke={c.dark} strokeWidth="2" />
      <g fill="#c9ccd0"><circle cx="44" cy="96" r="1.8" /><circle cx="56" cy="96" r="1.8" /></g>
      <path d="M36 78 l5 0 l-1 5 l-4 -1Z M64 78 l-5 0 l1 5 l4 -1Z" fill="#b9a05a" />
    </>}
  </>;
};

/** Hat, hair and whatever covers the face, over the features */
const Front: React.FC<{ who: Face }> = ({ who }) => {
  const c = LOOK[who];
  switch (who) {
    case 'balanced': return <>
      <path d="M31 45 Q29 56 32 60 L35 47Z M69 45 Q71 56 68 60 L65 47Z" fill={c.hair} />
      <path d="M38 65.5 Q44 60.5 50 64 Q56 60.5 62 65.5 Q56 68 50 66.5 Q44 68 38 65.5Z" fill={c.hair} />
      <path d="M22 27 Q24 12 50 11 Q76 12 78 27 Q70 34 69 38 H31 Q30 34 22 27Z" fill={c.coat} />
      <path d="M22 27 Q24 12 50 11 Q40 18 38 33 L31 38 Q30 34 22 27Z" fill="#fff" opacity="0.08" />
      <rect x="30.5" y="34" width="39" height="7" fill="#7b2d26" /><path d="M30.5 41 H69.5" stroke="#d9a63a" strokeWidth="1.6" />
      <path d="M29 41 Q50 37 71 41 Q66 50 50 48 Q34 50 29 41Z" fill="#17150f" /><path d="M35 43.5 Q50 40.5 65 43.5" stroke="#fff" strokeWidth="1" opacity="0.3" fill="none" />
      <path d="M50 16 l2.4 5 5.4 0.6 -4 3.8 1.1 5.4 -4.9 -2.7 -4.9 2.7 1.1 -5.4 -4 -3.8 5.4 -0.6Z" fill="#f0c24e" />
    </>;
    case 'ivan': return <>
      <path d="M31 55 Q29 80 50 90 Q71 80 69 55 Q66 62 59 63 Q50 58 41 63 Q34 62 31 55Z M42 69.5 Q50 80 58 69.5 Q50 66 42 69.5Z" fillRule="evenodd" fill={c.hair} />
      <path d="M36 72 Q38 82 46 87 M64 72 Q62 82 54 87 M50 80 V88" stroke="#6d2c12" strokeWidth="1.2" fill="none" />
      <path d="M27 46 Q24 15 50 13 Q76 15 73 46 L69 43 Q50 36 31 43Z" fill="#33302c" />
      <path d="M34 17 Q50 9 66 17 L64 24 Q50 17 36 24Z M29 27 Q50 15 71 27 L71 33 Q50 22 29 33Z" fill="#4b463f" />
      <path d="M27 44 Q23 60 30 68 L36 62 L33 43Z M73 44 Q77 60 70 68 L64 62 L67 43Z" fill="#33302c" />
      <circle cx="28.5" cy="53" r="6" fill="#1b1a18" /><circle cx="28.5" cy="53" r="3" fill="#57524a" /><circle cx="71.5" cy="53" r="6" fill="#1b1a18" /><circle cx="71.5" cy="53" r="3" fill="#57524a" />
      <path d="M31 38 Q50 30 69 38" stroke="#15130f" strokeWidth="3" fill="none" />
    </>;
    case 'anna': return <>
      <path d="M30 40 Q36 48 46 42 Q58 46 70 40 L68 34 H32Z" fill={c.hair} />
      <path d="M28 46 Q25 16 50 14 Q75 16 72 46 Q66 36 50 37 Q34 36 28 46Z" fill="#6b3f20" />
      <path d="M50 14 V36" stroke="#4e2d17" strokeWidth="1.4" /><path d="M28 44 Q25 58 31 67 L35 62 L33 42Z M72 44 Q75 58 69 67 L65 62 L67 42Z" fill="#6b3f20" />
      <path d="M27 27 Q50 20 73 27 L73 33 Q50 27 27 33Z" fill="#26180d" />
      <g stroke="#d9c69a" strokeWidth="2"><ellipse cx="40" cy="28" rx="9" ry="7" fill="#a9dcf2" /><ellipse cx="60" cy="28" rx="9" ry="7" fill="#a9dcf2" /></g>
      <path d="M35 30 L41 23 M55 30 L61 23" stroke="#fff" strokeWidth="2" opacity="0.8" strokeLinecap="round" />
      <path d="M43.5 68.5 Q50 66.5 56.5 68.5" stroke="#b4453f" strokeWidth="1" fill="none" opacity="0.7" />
    </>;
    case 'kenji': return <>
      <path d="M34 57 L46 60 M35 61.5 L45 63.5 M66 57 L55 60" stroke="#3c4a37" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
      <path d="M30 44 Q36 34 45 42 L50 36 L56 42 Q64 34 70 44 L70 30 H30Z" fill={c.hair} />
      <path d="M22 62 Q18 14 50 11 Q82 14 78 62 Q80 76 72 84 Q74 54 69 40 Q50 27 31 40 Q26 54 28 84 Q20 76 22 62Z" fill="#39415a" />
      <path d="M22 62 Q18 14 50 11 Q32 20 28 50 Q26 66 28 84 Q20 76 22 62Z" fill="#fff" opacity="0.07" />
      <path d="M31 40 Q50 27 69 40" stroke="#1c2131" strokeWidth="2.4" fill="none" />
      <path d="M29 76 Q50 86 71 76 L74 92 Q50 102 26 92Z" fill="#7d2b33" /><path d="M31 81 Q50 90 69 81 M30 86 Q50 95 70 86" stroke="#5a1c23" strokeWidth="1.3" fill="none" />
    </>;
    case 'sergeant': return <>
      <path d="M31 44 Q30 52 32 57 L35 46Z M69 44 Q70 52 68 57 L65 46Z" fill={c.hair} />
      <path d="M33 33 Q32 13 43 12 Q47 17 50 13 Q53 17 57 12 Q68 13 67 33Z" fill="#6e6440" /><path d="M43 12 Q47 17 50 13 Q53 17 57 12 Q54 24 50 28 Q46 24 43 12Z" fill="#544c30" />
      <path d="M32.6 28 H67.4 V34 H32.6Z" fill="#2c2718" /><circle cx="50" cy="31" r="2.6" fill="#e8c65a" />
      <ellipse cx="50" cy="37" rx="38" ry="6.4" fill="#7d7249" /><path d="M12 37 Q50 47 88 37 Q84 44.5 50 44.5 Q16 44.5 12 37Z" fill="#4b442b" />
    </>;
    case 'frederick': return <>
      <path d="M31 46 Q27 66 36 74 L41 66 Q35 62 35 47Z M69 46 Q73 66 64 74 L59 66 Q65 62 65 47Z" fill={c.hair} />
      <path d="M37 66 Q43 61.5 50 64.5 Q57 61.5 63 66 Q66 63 67 60 Q67 69 58 68.5 Q53 68.5 50 66.5 Q47 68.5 42 68.5 Q33 69 33 60 Q34 63 37 66Z" fill={c.hair} />
      <path d="M20 43 Q22 12 50 11 Q78 12 80 43 Q66 37 50 37 Q34 37 20 43Z" fill="#566057" />
      <path d="M20 43 Q22 12 50 11 Q34 18 32 38Z" fill="#fff" opacity="0.1" />
      <path d="M27 24 L73 32 M34 15 L76 25 M73 22 L25 34 M66 14 L24 27 M50 11 V37" stroke="#39413a" strokeWidth="0.9" opacity="0.7" />
      <path d="M20 43 Q50 33 80 43" stroke="#39413a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <g fill="none" stroke="#d8c27a" strokeWidth="1.5"><circle cx="41.5" cy="52" r="6.4" /><circle cx="58.5" cy="52" r="6.4" /><path d="M47.9 51.5 Q50 50 52.1 51.5 M35 51 L31 49 M65 51 L69 49" /></g>
      <path d="M38 54 L43 48 M55 54 L60 48" stroke="#fff" strokeWidth="1.4" opacity="0.5" strokeLinecap="round" />
    </>;
  }
};

export const Portrait: React.FC<{ who: Face; mood?: Mood; talking?: boolean; size?: number | string; className?: string }> = ({ who, mood = 'calm', talking, size, className }) => {
  const c = LOOK[who], uid = React.useId();
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} role="img" aria-label={who === 'sergeant' ? 'The drill sergeant' : COMMANDERS[who].name}>
      <defs>
        <linearGradient id={`${uid}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.sky[0]} /><stop offset="1" stopColor={c.sky[1]} /></linearGradient>
        <linearGradient id={`${uid}f`} x1="0" y1="0" x2="1" y2="0"><stop offset="0.35" stopColor={c.skin} /><stop offset="1" stopColor={c.shade} /></linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${uid}s)`} />
      <Back who={who} />
      <path d="M41 66 H59 V82 Q50 90 41 82Z" fill={c.shade} />
      <Coat who={who} />
      <g className={talking ? 'cmd-talk' : undefined}>
        <ellipse cx="31" cy="54" rx="3.6" ry="6" fill={c.shade} /><ellipse cx="69" cy="54" rx="3.6" ry="6" fill={c.shade} />
        <path d="M31 40 Q31 25 50 25 Q69 25 69 40 V56 Q68 70 58 78 Q50 83 42 78 Q32 70 31 56Z" fill={`url(#${uid}f)`} />
        <g className="cmd-blink">
          <ellipse cx="41.5" cy="52" rx="4.3" ry={mood === 'glad' ? 2.2 : 2.9} fill="#fbf7ef" /><ellipse cx="58.5" cy="52" rx="4.3" ry={mood === 'glad' ? 2.2 : 2.9} fill="#fbf7ef" />
          <circle cx="42" cy="52" r="2.1" fill={c.eye} /><circle cx="58" cy="52" r="2.1" fill={c.eye} /><circle cx="42.7" cy="51.2" r="0.7" fill="#fff" /><circle cx="58.7" cy="51.2" r="0.7" fill="#fff" />
        </g>
        <g stroke={c.hair} strokeWidth="2.6" strokeLinecap="round" transform={mood === 'glad' ? 'translate(0 -1.5)' : undefined}>
          <path d="M36.5 46.5 H46" transform={`rotate(${BROW[mood]} 41 46.5)`} /><path d="M54 46.5 H63.5" transform={`rotate(${-BROW[mood]} 59 46.5)`} />
        </g>
        <path d="M50 52 Q47 59 47.5 61 Q50 63 53 61" fill="none" stroke={c.shade} strokeWidth="1.8" strokeLinecap="round" />
        {who === 'ivan' && <Front who={who} />}
        <path d={MOUTH[mood]} fill={mood === 'glad' ? '#fff4e6' : 'none'} stroke="#5b2a1e" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={talking ? 'cmd-lips' : undefined} />
        {talking && <ellipse cx="50" cy="70.5" rx="4.6" ry="3.4" fill="#4a1d16" className="cmd-mouth" />}
        {who !== 'ivan' && <Front who={who} />}
      </g>
    </svg>
  );
};

export const radioIsOn = () => { try { return localStorage.getItem('ewv-radio') !== '0'; } catch { return true; } };

/** The enemy commander on the radio, over the battlefield. Click to hush. */
export const CommanderRadio: React.FC<{ gs: GameState; on: boolean; compact: boolean; cb: boolean; onHush: () => void }> = ({ gs, on, compact, cb, onHush }) => {
  const radio = useRef(newRadio()), clock = useRef(0);
  const now = gs.simNowMs ?? 0, foe = gs.foe;
  if (now < clock.current) radio.current = newRadio(); // the clock went back: a new battle on the same screen
  clock.current = now;
  if (foe && gs.cues) radio.current = listen(radio.current, gs.cues, now, foe.persona, foe.team, foe.start);
  const line = radio.current.line;
  const up = !!(on && foe && line && now - line.at < LINE_MS);
  useEffect(() => {
    if (!up || !foe) return;
    soundService.playRadio(COMMANDERS[foe.persona].voice, line!.text, line!.mood);
    return () => soundService.hushRadio();
  }, [up, line?.id]);
  if (!up || !foe || !line) return null;
  const who = COMMANDERS[foe.persona];
  return (
    <button
      key={line.id} data-testid="commander-radio" data-who={foe.persona} data-moment={line.moment} onClick={onHush} title="Click to hush the enemy commander"
      className={`radio-in absolute right-2 z-40 flex items-stretch overflow-hidden rounded-lg border text-left bg-stone-950/85 ${foe.team === Team.WEST ? 'border-blue-400/60' : cb ? 'border-amber-400/60' : 'border-red-400/60'} ${compact ? 'top-[74px] w-[190px]' : 'top-[92px] w-[290px]'}`}
    >
      <Portrait who={foe.persona} mood={line.mood} talking={now - line.at < speechMs(line.text, who.voice, line.mood)} className={`shrink-0 ${compact ? 'w-11 h-11' : 'w-[76px] h-[76px]'}`} />
      <span className={`flex flex-col justify-center min-w-0 ${compact ? 'px-1.5' : 'px-2.5'}`}>
        <span className={`font-display font-bold uppercase tracking-[0.14em] leading-none ${compact ? 'text-[8px]' : 'text-[10px]'} ${teamText(foe.team, cb)}`}>{who.name}</span>
        <span data-testid="radio-line" className={`font-sans text-stone-100 leading-snug mt-1 ${compact ? 'text-[9px]' : 'text-[13px]'}`}>{line.text}</span>
      </span>
    </button>
  );
};

/** The end screen: the commander has the last word */
export const Verdict: React.FC<{ who: CommanderId; theyWon: boolean; start: number; compact: boolean }> = ({ who, theyWon, start, compact }) => {
  const [talking, setTalking] = useState(false);
  const v = verdict(who, theyWon, start), { voice } = COMMANDERS[who];
  useEffect(() => {
    // After the fanfare, or the dirge, has had its say
    const from = theyWon ? 3300 : 2100;
    const a = setTimeout(() => { setTalking(true); if (radioIsOn()) soundService.playRadio(voice, v.text, v.mood); }, from);
    const b = setTimeout(() => setTalking(false), from + speechMs(v.text, voice, v.mood));
    return () => { clearTimeout(a); clearTimeout(b); soundService.hushRadio(); };
  }, []);
  return (
    <div data-testid="verdict" data-who={who} className={`flex items-center gap-3 text-left rounded-lg border border-stone-700 bg-stone-950/60 overflow-hidden ${compact ? 'pr-3' : 'pr-5'}`}>
      <Portrait who={who} mood={v.mood} talking={talking} className={compact ? 'w-11 h-11' : 'w-20 h-20'} />
      <div>
        <div className={`font-display font-bold uppercase tracking-[0.16em] text-stone-400 ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{COMMANDERS[who].name}</div>
        <div className={`font-sans text-stone-100 ${compact ? 'text-xs' : 'text-base'}`}>{v.text}</div>
      </div>
    </div>
  );
};
