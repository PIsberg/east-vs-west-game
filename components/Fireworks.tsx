// @lat: [[lat.md/interface#Interface#App and the HUD]]
import React, { useEffect, useRef } from 'react';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; shell: boolean }

/** Rockets over the end screen for a few seconds, on one 2D canvas of its own:
 *  the 3D scene has stopped ticking by then. */
export const Fireworks: React.FC<{ colors: string[]; seconds?: number }> = ({ colors, seconds = 9 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, g = cv?.getContext('2d');
    if (!cv || !g || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let sparks: Spark[] = [], raf = 0, last = performance.now(), nextShell = last;
    const t0 = last;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (cv.width !== cv.clientWidth || cv.height !== cv.clientHeight) { cv.width = cv.clientWidth; cv.height = cv.clientHeight; }
      const w = cv.width, h = cv.height;
      if (now >= nextShell && now - t0 < seconds * 1000) {
        nextShell = now + 160 + Math.random() * 320;
        const climb = 0.8 + Math.random() * 0.4;
        sparks.push({ x: w * (0.08 + Math.random() * 0.84), y: h, vx: (Math.random() - 0.5) * w * 0.08, vy: -h * climb, life: climb * 0.95, max: climb, color: '#fff3c4', shell: true });
      }
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      const born: Spark[] = [];
      sparks = sparks.filter(s => {
        s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
        s.vy += h * (s.shell ? 0.75 : 0.35) * dt;
        if (!s.shell) { s.vx *= 1 - 1.6 * dt; s.vy *= 1 - 1.6 * dt; }
        if (s.life <= 0) {
          if (s.shell) {
            const color = colors[Math.floor(Math.random() * colors.length)], n = 80 + Math.floor(Math.random() * 40), reach = h * (0.22 + Math.random() * 0.16);
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2, v = reach * (0.35 + Math.random() * 0.8), max = 0.9 + Math.random() * 0.8;
              born.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, color: Math.random() < 0.25 ? '#fff3c4' : color, shell: false });
            }
          }
          return false;
        }
        const fade = Math.max(0, s.life / s.max);
        g.globalAlpha = s.shell ? 0.9 : fade;
        g.strokeStyle = s.color;
        g.lineWidth = s.shell ? 2.5 : 1.2 + 2.2 * fade;
        g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.08, s.y - s.vy * 0.08); g.stroke();
        return true;
      }).concat(born);
      if (sparks.length || now - t0 < seconds * 1000) raf = requestAnimationFrame(frame); else g.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={ref} data-testid="fireworks" className="absolute inset-0 w-full h-full pointer-events-none" />;
};
