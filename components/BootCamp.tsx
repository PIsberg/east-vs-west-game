// @lat: [[lat.md/modes#Modes#Boot Camp]]
import React, { useEffect, useRef, useState } from 'react';
import { LESSONS, newDrill, passed, skip, step, type Sight, type Spot } from '../bootCamp';
import { Team, type GameState, type Stance, type UnitType } from '../types';
import { soundService } from '../services/audio';
import { speechMs, type Voice } from '../services/voice';
import { Portrait } from './Commander';

// The drill sergeant over the battlefield, and the light on whatever comes next.
// The lessons themselves are data in bootCamp.ts.

const VOICE: Voice = { pitch: 124, pace: 1.18, sway: 0.16, rough: 0.7, breath: 0, tract: 0.95 }; // on the radio

/** A pulsing ring round a HUD element or a spot on the field; follows it as it moves */
const Spotlight: React.FC<{ spot: Spot }> = ({ spot }) => {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number; round: boolean } | null>(null);
  const now = useRef(spot);
  now.current = spot;
  const css = spot && 'css' in spot ? spot.css : null;
  // The buy panel scrolls: bring the card into view, once
  useEffect(() => { if (css) document.querySelector(css)?.scrollIntoView({ block: 'nearest' }); }, [css]);
  useEffect(() => {
    let raf = 0;
    const follow = () => {
      raf = requestAnimationFrame(follow);
      const s = now.current;
      let next: typeof box = null;
      if (s && 'css' in s) {
        const r = document.querySelector(s.css)?.getBoundingClientRect();
        if (r && r.width) next = { x: r.left - 4, y: r.top - 4, w: r.width + 8, h: r.height + 8, round: false };
      } else if (s) {
        const p = (window as any).__ewCam?.onScreen?.(s.x, s.y) as { x: number; y: number } | null | undefined;
        if (p) next = { x: p.x - 26, y: p.y - 26, w: 52, h: 52, round: true };
      }
      setBox(b => b === next || (b && next && Math.abs(b.x - next.x) < 0.5 && Math.abs(b.y - next.y) < 0.5 && b.w === next.w && b.h === next.h) ? b : next);
    };
    raf = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(raf);
  }, []);
  if (!box) return null;
  return <div data-testid="spotlight" className={`spotlight fixed z-[70] pointer-events-none border-[3px] border-amber-300 ${box.round ? 'rounded-full' : 'rounded-lg'}`} style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />;
};

export const BootCamp: React.FC<{
  gs: GameState; stance: Stance; selected: boolean; armed: UnitType | null; driving: boolean; compact: boolean; touch: boolean;
  debrief: React.ReactNode;    // what passing paid, once it is on the record
  onSend: (types: UnitType[]) => void; onPassed: () => void; onFight: () => void; onLeave: () => void;
}> = ({ gs, stance, selected, armed, driving, compact, touch, debrief, onSend, onPassed, onFight, onLeave }) => {
  const [drill, setDrill] = useState(newDrill);
  const ref = useRef(drill);
  const put = (d: typeof drill) => { ref.current = d; setDrill(d); };
  // Units and score are the engine's own objects and change under our hands, an
  // effect runs later than the render before it, and a lesson remembers where it
  // began: so take the whole look in one moment, and copy the score.
  const look = (): Sight => ({
    tick: gs.tick ?? 0, units: gs.units, score: { ...gs.score }, flag: gs.captureOwner ?? null,
    strikeLock: gs.airOpsReadyIn?.[Team.WEST] ?? 0, stance, selected, armed, driving, wheelKills: gs.wheelKills?.[Team.WEST] ?? 0, cam: (window as any).__ewCam?.state?.() ?? null,
  });
  useEffect(() => {
    if (!gs.tick) return; // the field is not up yet
    const next = step(ref.current, look());
    if (next.drill !== ref.current) put(next.drill);
    if (next.send.length) onSend(next.send);
  }, [gs.tick]);

  const over = passed(drill);
  const lesson = over ? null : LESSONS[drill.lesson];
  const praised = drill.doneAt !== null;
  const line = !lesson ? '' : praised ? lesson.praise : drill.tries > 1 && lesson.again ? lesson.again : (touch && lesson.touch) || lesson.text;
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    if (!line) return;
    soundService.playRadio(VOICE, line);
    setTalking(true);
    const t = setTimeout(() => setTalking(false), speechMs(line, VOICE));
    return () => { clearTimeout(t); soundService.hushRadio(); };
  }, [line]);
  useEffect(() => { if (over) onPassed(); }, [over]);

  if (over) return (
    <div data-testid="bootcamp-passed" className="fixed inset-0 z-[60] flex bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className={`m-auto flex flex-col items-center hud-panel border-2 border-amber-500/50 rounded-xl ${compact ? 'gap-2 p-3 w-[360px]' : 'gap-4 p-6 w-[540px]'}`}>
        <h2 className={`font-display font-bold uppercase tracking-[0.2em] hud-title leading-none text-center whitespace-nowrap ${compact ? 'text-xl' : 'text-4xl'}`}>Boot Camp passed</h2>
        <div className="flex items-center gap-3 w-full rounded-lg border border-stone-700 bg-stone-950/60 overflow-hidden">
          <Portrait who="sergeant" mood="glad" className={`shrink-0 ${compact ? 'w-12 h-12' : 'w-24 h-24'}`} />
          <p className={`font-sans text-stone-100 pr-3 ${compact ? 'text-xs' : 'text-base'}`}>You will do. Out there somebody shoots back: start with the easy computer, and read the cards.</p>
        </div>
        {debrief}
        <div className="flex gap-3">
          <button data-testid="bootcamp-fight" onClick={onFight} className={`bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-stone-950 font-display font-bold uppercase tracking-[0.15em] rounded border border-amber-300/70 shadow-lg transition-transform active:scale-95 ${compact ? 'px-4 py-2 text-sm' : 'px-8 py-3 text-lg'}`}>First battle</button>
          <button onClick={onLeave} className={`hud-chip bg-stone-700 hover:bg-stone-600 text-stone-200 font-display font-bold uppercase tracking-[0.15em] rounded border border-stone-500 shadow-lg transition-transform active:scale-95 ${compact ? 'px-4 py-2 text-sm' : 'px-8 py-3 text-lg'}`}>Menu</button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {!praised && <Spotlight spot={lesson!.spot(look())} />}
      <div
        data-testid="bootcamp" data-lesson={lesson!.id} data-learnt={praised}
        className={`absolute right-2 z-40 flex items-stretch overflow-hidden rounded-lg border bg-stone-950/90 ${praised ? 'border-green-400/70' : 'border-amber-400/70'} ${compact ? 'top-[74px] w-[250px]' : 'top-[92px] w-[380px]'}`}
      >
        <Portrait who="sergeant" mood={praised ? 'glad' : drill.tries > 1 ? 'angry' : 'calm'} talking={talking} className={`shrink-0 self-center ${compact ? 'w-12 h-12' : 'w-[92px] h-[92px]'}`} />
        <div className={`flex flex-col min-w-0 flex-1 ${compact ? 'px-1.5 py-1' : 'px-3 py-2'}`}>
          <div className="flex items-center gap-1.5">
            <span className={`font-display font-bold uppercase tracking-[0.12em] leading-none whitespace-nowrap ${compact ? 'text-[9px]' : 'text-[13px]'} ${praised ? 'text-green-300' : 'text-amber-300'}`}>{praised ? '✓ ' : ''}{lesson!.title}</span>
            <span className="ml-auto flex gap-1" title={`Lesson ${drill.lesson + 1} of ${LESSONS.length}`}>
              {LESSONS.map((l, i) => <i key={l.id} className={`block rounded-full ${compact ? 'w-1 h-1' : 'w-1.5 h-1.5'} ${i < drill.lesson || (i === drill.lesson && praised) ? 'bg-green-400' : i === drill.lesson ? 'bg-amber-300' : 'bg-stone-600'}`} />)}
            </span>
          </div>
          <p data-testid="bootcamp-line" className={`font-sans text-stone-100 leading-snug mt-1 flex-1 ${compact ? 'text-[10px]' : 'text-[14px]'}`}>{line}</p>
          <div className={`flex justify-end gap-3 font-sans text-stone-400 ${compact ? 'text-[9px]' : 'text-[11px] mt-1'}`}>
            {!praised && <button data-testid="bootcamp-skip" onClick={() => put(skip(ref.current))} className="hover:text-white">Skip this one</button>}
            <button data-testid="bootcamp-leave" onClick={onLeave} className="hover:text-white">Leave</button>
          </div>
        </div>
      </div>
    </>
  );
};
