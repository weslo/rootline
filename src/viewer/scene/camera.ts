import { interpolateZoom } from 'd3-interpolate';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';

export interface Camera {
  behavior: ZoomBehavior<SVGSVGElement, unknown>;
  svg: SVGSVGElement;
  current: () => ZoomTransform;
  /** fly so world point (x, y) sits at viewport fraction (fx, fy) at scale k */
  flyTo: (x: number, y: number, k: number, opts?: { duration?: number; fx?: number; fy?: number; ease?: (t: number) => number }) => Promise<void>;
  jumpTo: (x: number, y: number, k: number, fx?: number, fy?: number) => void;
  cancel: () => void;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createCamera(svg: SVGSVGElement, onTransform: (t: ZoomTransform) => void, reducedMotion: () => boolean): Camera {
  let current = zoomIdentity;
  let raf = 0;
  const behavior = d3zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.05, 3.2])
    .filter((ev: Event) => {
      // allow wheel + touch + primary drags; ignore double-click zoom
      const e = ev as MouseEvent;
      return (!e.ctrlKey || ev.type === 'wheel') && !e.button && ev.type !== 'dblclick';
    })
    .on('zoom', (ev: { transform: ZoomTransform; sourceEvent?: Event }) => {
      current = ev.transform;
      if (ev.sourceEvent) cancelAnimationFrame(raf);
      onTransform(current);
    });
  const sel = select(svg);
  sel.call(behavior).on('dblclick.zoom', null);

  const size = () => ({ w: svg.clientWidth || window.innerWidth, h: svg.clientHeight || window.innerHeight });
  const transformFor = (x: number, y: number, k: number, fx: number, fy: number) => {
    const { w, h } = size();
    return zoomIdentity.translate(w * fx - x * k, h * fy - y * k).scale(k);
  };

  const camera: Camera = {
    behavior,
    svg,
    current: () => current,
    jumpTo(x, y, k, fx = 0.5, fy = 0.5) {
      cancelAnimationFrame(raf);
      behavior.transform(sel, transformFor(x, y, k, fx, fy));
    },
    flyTo(x, y, k, opts = {}) {
      const fx = opts.fx ?? 0.5;
      const fy = opts.fy ?? 0.5;
      cancelAnimationFrame(raf);
      if (reducedMotion()) {
        camera.jumpTo(x, y, k, fx, fy);
        return Promise.resolve();
      }
      const { w, h } = size();
      const t0 = current;
      // view = [cx, cy, width] in world units
      const from: [number, number, number] = [(w * fx - t0.x) / t0.k, (h * fy - t0.y) / t0.k, w / t0.k];
      const to: [number, number, number] = [x, y, w / k];
      const interp = interpolateZoom(from, to);
      const duration = opts.duration ?? Math.min(2400, Math.max(500, interp.duration * 0.9));
      const ease = opts.ease ?? easeInOut;
      const start = performance.now();
      return new Promise((resolve) => {
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const [cx, cy, vw] = interp(ease(t));
          const kk = w / vw;
          behavior.transform(sel, zoomIdentity.translate(w * fx - cx * kk, h * fy - cy * kk).scale(kk));
          if (t < 1) raf = requestAnimationFrame(tick);
          else resolve();
        };
        raf = requestAnimationFrame(tick);
      });
    },
    cancel() {
      cancelAnimationFrame(raf);
    },
  };
  return camera;
}
