// @lat: [[lat.md/units#Units#Driving a unit by hand]]
import React, { useEffect, useRef, useState } from 'react';
import { Team, UnitType, type Unit } from '../types';
import { UNIT_CONFIG, INDIRECT } from '../constants';
import { soundService } from '../services/audio';
import { sameStick, type Chase, type Stick } from '../wheel';

// The driver's seat (wheel.ts): what you see and touch while you drive one of
// your own units. It reads the engine every frame and sends it a Stick; the
// chase camera (GameScene) follows the same `chase` ref.

export interface SeatView {
  unit: Unit | null;  // null: not aboard yet, or no longer
  kills: number;      // from the seat, this battle
  hits: number;       // rounds that found somebody, counted up
  marked: boolean;    // an enemy is in the sights
  aimed: boolean;     // its gun fires where you look (false: it works by itself)
  tick: number;
}

const LOOK = 0.0024, TOUCH_LOOK = 0.007;
const PITCH: [number, number] = [0.02, 0.95];
const NAME: Partial<Record<UnitType, string>> = {
  [UnitType.SOLDIER]: 'Rifleman', [UnitType.AIRBORNE]: 'Paratrooper', [UnitType.SPECIAL_FORCES]: 'Special Forces', [UnitType.TRANSPORT]: 'Truck',
  [UnitType.ANTI_AIR]: 'Anti-Air', [UnitType.APC]: 'APC', [UnitType.FLAMETHROWER]: 'Flamer',
};
const nameOf = (t: UnitType) => NAME[t] ?? t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' ');
const ABILITY: Partial<Record<UnitType, string>> = { [UnitType.TANK]: 'Overdrive', [UnitType.ENGINEER]: 'C4', [UnitType.SOLDIER]: 'Charge', [UnitType.SPECIAL_FORCES]: 'Charge', [UnitType.AIRBORNE]: 'Charge', [UnitType.FLAMETHROWER]: 'Charge' };
const DRIVE: Record<string, [number, number]> = {
  KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyD: [0, 1], ArrowRight: [0, 1], KeyA: [0, -1], ArrowLeft: [0, -1],
};

export const DriverSeat: React.FC<{
  team: Team;
  chase: React.MutableRefObject<Chase | null>;
  look: () => SeatView;
  send: (s: Stick) => void;
  strike?: ((x: number, y: number) => void) | null; // armed air strike: the trigger calls it down on the crosshair
  onAbility: (id: string, type: UnitType) => void;
  onNext: () => void;
  onLeave: () => void;
  paused: boolean;
  compact?: boolean;
  touch: boolean;
}> = ({ team, chase, look, send, strike, onAbility, onNext, onLeave, paused, compact, touch }) => {
  const root = useRef<HTMLDivElement>(null);
  const sight = useRef<SVGSVGElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const cross = useRef<SVGGElement>(null);
  const hurt = useRef<HTMLDivElement>(null);
  const keys = useRef(new Set<string>());
  const trigger = useRef(false);
  const firing = useRef<number | null>(null); // the finger on the red button
  const thumb = useRef<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);
  const eye = useRef<{ id: number; x: number; y: number } | null>(null);
  const [hud, setHud] = useState<{ type: UnitType; hp: number; max: number; kills: number; wait: number; aimed: boolean; lost: boolean } | null>(null);
  const [stickAt, setStickAt] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const on = useRef({ look, send, strike, onAbility, onNext, onLeave, paused });
  on.current = { look, send, strike, onAbility, onNext, onLeave, paused };

  const turn = (dx: number, dy: number, k: number) => {
    const c = chase.current;
    if (!c || on.current.paused) return;
    c.yaw += dx * k;
    c.pitch = Math.max(PITCH[0], Math.min(PITCH[1], c.pitch + dy * k * 0.7));
  };
  const ability = () => { const u = on.current.look().unit; if (u && ABILITY[u.type]) on.current.onAbility(u.id, u.type); };
  // The trigger first asks whether a strike is armed: then it falls where you look
  const pull = () => {
    const at = chase.current?.hit;
    if (on.current.strike && at) on.current.strike(at.x, at.y); else trigger.current = true;
  };

  // Keys. Capture phase: W is also a War Card and the arrows scroll the page.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const mine = e.code in DRIVE || ['Space', 'Tab', 'KeyF', 'Escape'].includes(e.code);
      if (!mine) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code in DRIVE) keys.current.add(e.code);
      else if (e.code === 'Space') ability();
      else if (e.code === 'Tab') on.current.onNext();
      else on.current.onLeave();
    };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.code); };
    const idle = () => { keys.current.clear(); trigger.current = false; };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', idle);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', idle); };
  }, []);

  // Mouse. Pointer lock where the browser grants it, bare movement where not.
  useEffect(() => {
    const el = root.current!;
    let held = false;
    const grab = () => { try { (el.requestPointerLock?.() as any)?.catch?.(() => {}); } catch { /* not granted: plain movement does */ } };
    const locked = () => {
      if (document.pointerLockElement === el) held = true;
      else if (held) { held = false; on.current.onLeave(); } // Esc
    };
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') turn(e.movementX, e.movementY, LOOK); };
    const press = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (!held && el.contains(e.target as Node)) grab();
      if (e.button === 0 && (held || el.contains(e.target as Node))) pull();
      else if (e.button === 2) ability();
    };
    const release = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button === 0) trigger.current = false; };
    if (!touch) grab();
    document.addEventListener('pointerlockchange', locked);
    window.addEventListener('pointermove', move); window.addEventListener('pointerdown', press); window.addEventListener('pointerup', release);
    return () => {
      held = false;
      document.removeEventListener('pointerlockchange', locked);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', press); window.removeEventListener('pointerup', release);
      if (document.pointerLockElement === el) document.exitPointerLock();
    };
  }, [touch]);

  // Every frame: steer, aim, and move the sights
  useEffect(() => {
    let raf = 0, sentAt = 0, hudAt = 0, last: Stick | null = null, full = 1, cool = 0, hits = -1, kills = 0, hp = 0, flash = 0, pain = 0, aboard = '';
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const v = on.current.look(), u = v.unit, c = chase.current;
      if (u && c) {
        if (aboard !== u.id) { aboard = u.id; full = 1; cool = u.attackCooldown; hp = u.health; hits = v.hits; kills = v.kills; }
        let ahead = 0, side = 0;
        for (const k of keys.current) { ahead += DRIVE[k][0]; side += DRIVE[k][1]; }
        if (thumb.current) { ahead = -thumb.current.dy; side = thumb.current.dx; }
        const n = Math.max(1, Math.hypot(ahead, side)), cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
        const dx = c.hit ? c.hit.x - u.position.x : cos * 400, dy = c.hit ? c.hit.y - u.position.y : sin * 400, reach = Math.hypot(dx, dy);
        const aim = reach > 14 ? Math.atan2(dy, dx) : Math.atan2(sin, cos);
        const s: Stick = {
          mx: Math.round(99 * (cos * ahead - sin * side) / n) | 0, my: Math.round(99 * (sin * ahead + cos * side) / n) | 0,
          aim: Math.round(aim * 1000) | 0, reach: Math.min(1000, Math.round(reach)), fire: trigger.current,
        };
        const urgent = !last || s.fire !== last.fire || s.mx !== last.mx || s.my !== last.my;
        if (!last || (!sameStick(s, last) && (urgent || now - sentAt > 45))) { on.current.send(s); last = s; sentAt = now; }

        if (u.attackCooldown > cool + 1) { full = u.attackCooldown; c.kick = Math.min(1, (UNIT_CONFIG[u.type].damage || 0) / 90); }
        cool = u.attackCooldown;
        if (v.hits > hits || v.kills > kills) { flash = v.kills > kills ? 1.6 : 1; soundService.playHitSound(); }
        hits = v.hits; kills = v.kills;
        if (u.health < hp - 0.01) pain = Math.min(1, pain + 0.25 + (hp - u.health) / u.maxHealth * 2);
        hp = u.health;
        c.red = v.marked;
        c.blast = INDIRECT.has(u.type) ? (UNIT_CONFIG[u.type] as any).explosionRadius || 40 : 0;
      }
      flash = Math.max(0, flash - 0.07); pain = Math.max(0, pain - 0.03);
      if (sight.current) { sight.current.style.color = v.marked ? '#f87171' : '#fef3c7'; sight.current.style.opacity = u && v.aimed ? '1' : '0.35'; }
      arc.current?.setAttribute('stroke-dashoffset', String(100 * (u ? Math.min(1, u.attackCooldown / full) : 0)));
      if (cross.current) { cross.current.style.opacity = String(Math.min(1, flash)); cross.current.style.transform = `scale(${1 + flash * 0.35})`; }
      if (hurt.current) hurt.current.style.opacity = String(pain);
      if (now - hudAt > 90) {
        hudAt = now;
        setHud(h => u
          ? { type: u.type, hp: Math.ceil(u.health), max: u.maxHealth, kills: v.kills, wait: Math.max(0, Math.ceil(((u.abilityReadyAt ?? 0) - v.tick) / 60)), aimed: v.aimed, lost: false }
          : h && { ...h, hp: 0, kills: v.kills, lost: true });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Nobody left to drive: a moment to see what happened, then back to the map
  const lost = !!hud?.lost;
  useEffect(() => {
    if (!lost) return;
    const t = setTimeout(() => on.current.onLeave(), 2600);
    return () => clearTimeout(t);
  }, [lost]);

  const touchDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    const r = root.current!.getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.42 && !thumb.current) {
      thumb.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      setStickAt({ x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 });
    } else if (!eye.current) eye.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    root.current!.setPointerCapture?.(e.pointerId);
  };
  const touchMove = (e: React.PointerEvent) => {
    if (thumb.current?.id === e.pointerId) {
      const t = thumb.current, dx = (e.clientX - t.x) / 46, dy = (e.clientY - t.y) / 46, n = Math.max(1, Math.hypot(dx, dy));
      t.dx = dx / n; t.dy = dy / n;
      setStickAt(s => s && { ...s, dx: t.dx, dy: t.dy });
    } else if (eye.current?.id === e.pointerId) {
      turn(e.clientX - eye.current.x, e.clientY - eye.current.y, TOUCH_LOOK);
      eye.current.x = e.clientX; eye.current.y = e.clientY;
    }
  };
  const touchUp = (e: React.PointerEvent) => {
    if (thumb.current?.id === e.pointerId) { thumb.current = null; setStickAt(null); }
    if (eye.current?.id === e.pointerId) eye.current = null;
    if (firing.current === e.pointerId) { firing.current = null; trigger.current = false; }
  };

  const tone = team === Team.WEST ? '#60a5fa' : '#f87171';
  const frac = hud ? Math.max(0, hud.hp / hud.max) : 1;
  const skill = hud && ABILITY[hud.type];
  const Key = ({ k, children }: { k: string; children: React.ReactNode }) => <span className="whitespace-nowrap"><kbd className="px-1 mr-1 rounded border border-stone-500 bg-stone-950/80 font-mono text-[10px] text-amber-200">{k}</kbd>{children}</span>;
  const round = 'pointer-events-auto rounded-full border-2 font-display font-bold uppercase select-none touch-none active:scale-95 bg-stone-950/60';
  return (
    <div
      ref={root} data-testid="driver-seat"
      className="absolute inset-0 z-[44] select-none touch-none" style={{ cursor: 'none' }}
      onPointerDown={touchDown} onPointerMove={touchMove} onPointerUp={touchUp} onPointerCancel={touchUp}
      onContextMenu={e => e.preventDefault()}
    >
      <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 140px 30px rgba(0,0,0,0.55)' }} />
      <div ref={hurt} className="absolute inset-0 pointer-events-none" style={{ opacity: 0, boxShadow: 'inset 0 0 120px 40px rgba(220,38,38,0.75)' }} />

      {!lost && (
        <svg ref={sight} data-testid="sights" viewBox="-50 -50 100 100" className="absolute left-1/2 top-1/2 pointer-events-none" style={{ width: 84, height: 84, margin: '-42px 0 0 -42px', filter: 'drop-shadow(0 0 2px rgba(0,0,0,0.9))' }}>
          <circle r="1.6" fill="currentColor" />
          {[0, 90, 180, 270].map(a => <line key={a} x1="8" x2="17" stroke="currentColor" strokeWidth="2" transform={`rotate(${a})`} />)}
          <circle r="25" fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="4" />
          <circle ref={arc} r="25" fill="none" stroke="currentColor" strokeWidth="2.6" pathLength={100} strokeDasharray="100" transform="rotate(-90)" />
          <g ref={cross} style={{ opacity: 0 }}>
            {[45, 135, 225, 315].map(a => <line key={a} x1="11" x2="21" stroke="#fff" strokeWidth="3.2" transform={`rotate(${a})`} />)}
          </g>
        </svg>
      )}
      {strike && !lost && <div className="absolute left-1/2 top-[60%] -translate-x-1/2 pointer-events-none font-display font-bold uppercase tracking-wide text-[13px] text-amber-300" style={{ textShadow: '0 1px 4px #000' }}>Fire calls the strike down here</div>}

      {lost && (
        <div data-testid="seat-lost" className="absolute inset-x-0 top-[38%] text-center pointer-events-none" style={{ textShadow: '0 2px 10px #000' }}>
          <div className="font-display font-bold uppercase tracking-[0.2em] text-3xl text-red-300">{hud && nameOf(hud.type)} gone</div>
          <button onClick={onNext} className="pointer-events-auto mt-2 px-4 py-1.5 rounded border border-amber-500 bg-stone-950/80 font-display font-bold uppercase text-sm text-amber-200" style={{ cursor: 'pointer' }}>{touch ? 'Take the next one' : 'Tab: take the next one'}</button>
        </div>
      )}

      {hud && !lost && (
        <div data-testid="seat-panel" data-unit={hud.type} className={`absolute left-1/2 -translate-x-1/2 ${compact ? 'bottom-1' : 'bottom-3'} pointer-events-none flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-950/70 border border-stone-700`} style={{ minWidth: compact ? 170 : 240 }}>
          <div className="w-full flex items-baseline justify-between gap-3 font-display font-bold uppercase tracking-wide">
            <span className={compact ? 'text-sm' : 'text-lg'} style={{ color: tone }}>{nameOf(hud.type)}</span>
            <span data-testid="seat-kills" className="text-[13px] text-amber-200">{hud.kills} {hud.kills === 1 ? 'kill' : 'kills'}</span>
          </div>
          <div className="w-full h-2.5 rounded-sm bg-black/80 overflow-hidden border border-stone-600"><div className="h-full" style={{ width: `${frac * 100}%`, background: frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#fbbf24' : '#ef4444' }} /></div>
          {!hud.aimed && <span className="text-[11px] text-stone-300">{hud.type === UnitType.MEDIC ? 'Heals whoever is near' : hud.type === UnitType.ENGINEER ? 'Repairs and defuses whatever is near' : 'Fires by itself at what is in reach'}</span>}
          {!touch && !compact && (
            <div className="flex gap-3 text-[11px] text-stone-300">
              <Key k="WASD">drive</Key>{hud.aimed && <Key k="Click">fire</Key>}
              {skill && <span className={hud.wait ? 'opacity-50' : ''}><Key k="Space">{skill}{hud.wait ? ` ${hud.wait}s` : ''}</Key></span>}
              <Key k="Tab">next unit</Key><Key k="F">get out</Key>
            </div>
          )}
        </div>
      )}

      {touch && !lost && (
        <>
          {stickAt && (
            <div className="absolute w-24 h-24 -ml-12 -mt-12 rounded-full border-2 border-white/40 bg-black/25 pointer-events-none" style={{ left: stickAt.x, top: stickAt.y }}>
              <div className="absolute w-10 h-10 rounded-full bg-white/60" style={{ left: 26 + stickAt.dx * 30, top: 26 + stickAt.dy * 30 }} />
            </div>
          )}
          {/* Not stopped here: the overlay takes the finger over, so it can aim while it fires */}
          <button data-testid="seat-fire" onPointerDown={e => { if (e.pointerType !== 'mouse') { firing.current = e.pointerId; pull(); } }}
            className={`${round} absolute right-5 bottom-14 w-20 h-20 border-red-400 text-red-200 text-sm`}>Fire</button>
          <div className="absolute right-[108px] bottom-16 flex gap-2">
            <button onPointerDown={e => { e.stopPropagation(); onLeave(); }} className={`${round} w-12 h-12 border-stone-400 text-stone-200 text-[10px]`}>Out</button>
            <button onPointerDown={e => { e.stopPropagation(); onNext(); }} className={`${round} w-12 h-12 border-stone-400 text-stone-200 text-[10px]`}>Next</button>
            {skill && <button onPointerDown={e => { e.stopPropagation(); ability(); }} className={`${round} w-12 h-12 border-cyan-400 text-cyan-200 text-[10px]`}>{hud!.wait || '⚡'}</button>}
          </div>
        </>
      )}
    </div>
  );
};
