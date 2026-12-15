/**
 * Canvas layer for the deep strata: slow drifting motes (like dust in lamplight)
 * over the dark bands and the legend mist. Screen-space, cheap, paused when
 * nothing dark is on screen, when the tab is hidden, or under reduced motion.
 */
import type { ZoomTransform } from 'd3-zoom';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { LayoutBand } from '../layout/layout';

export interface AtmosphereHandle {
  setTransform: (t: ZoomTransform, bands: LayoutBand[], stratumOf: (i: number) => number) => void;
}

interface Mote { x: number; y: number; r: number; vx: number; vy: number; phase: number; hue: number }

const DARK_FROM = 5;

export const Atmosphere = forwardRef<AtmosphereHandle, { reducedMotion: boolean }>(function Atmosphere({ reducedMotion }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const regions = useRef<Array<[number, number, boolean]>>([]); // [y0, y1, mist]
  const motes = useRef<Mote[]>([]);
  const raf = useRef(0);
  const running = useRef(false);

  useImperativeHandle(ref, () => ({
    setTransform(t, bands, stratumOf) {
      const h = window.innerHeight;
      const r: Array<[number, number, boolean]> = [];
      for (const b of bands) {
        if (stratumOf(b.index) < DARK_FROM && !b.era.mist) continue;
        const y0 = Math.max(0, b.y0 * t.k + t.y);
        const y1 = Math.min(h, (b.index === bands.length - 1 ? b.y1 + 6000 : b.y1) * t.k + t.y);
        if (y1 > y0 + 4) r.push([y0, y1, !!b.era.mist]);
      }
      regions.current = r;
      if (r.length && !reducedMotion) start();
      if (!r.length) clear();
    },
  }));

  const clear = () => {
    const c = canvasRef.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };

  const start = () => {
    if (running.current) return;
    running.current = true;
    const tick = () => {
      const c = canvasRef.current;
      if (!c || !regions.current.length || document.hidden) {
        running.current = false;
        clear();
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = c.clientWidth;
      const H = c.clientHeight;
      if (c.width !== Math.round(W * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (motes.current.length === 0) {
        motes.current = Array.from({ length: 80 }, () => ({
          x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 0.12, vy: -0.05 - Math.random() * 0.15,
          phase: Math.random() * Math.PI * 2, hue: Math.random(),
        }));
      }
      const now = performance.now() / 1000;
      ctx.save();
      ctx.beginPath();
      for (const [y0, y1] of regions.current) ctx.rect(0, y0, W, y1 - y0);
      ctx.clip();
      for (const m of motes.current) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -5) m.y = H + 5;
        if (m.x < -5) m.x = W + 5;
        if (m.x > W + 5) m.x = -5;
        const a = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(now * 0.8 + m.phase));
        ctx.fillStyle = m.hue > 0.6 ? `rgba(214, 200, 240, ${a})` : `rgba(240, 214, 150, ${a})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimationFrame(raf.current);
      running.current = false;
      clear();
    } else if (regions.current.length) start();
    const vis = () => !document.hidden && regions.current.length && !reducedMotion && start();
    document.addEventListener('visibilitychange', vis);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      cancelAnimationFrame(raf.current);
      running.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="atmosphere" aria-hidden="true" />;
});
