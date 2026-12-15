/**
 * The configurable intro: a welcome card for the featured person, a bloom of
 * gold leaf and petals, a camera descent through the eras to the deepest root,
 * then a glowing line back up to the featured person. Skippable at any point;
 * reduced motion gets a simple crossfade.
 */
import { useEffect, useRef, useState } from 'react';
import type { Bundle } from '../../schema/bundle';
import type { Layout } from '../layout/layout';
import { pathToRoot } from '../layout/layout';
import { safeStorage } from '../lib/safeStorage';
import type { SceneHandle } from '../scene/Scene';
import { eraYears } from '../scene/Scene';
import { bloom } from './Bloom';
import { chime } from './sound';

interface Props {
  bundle: Bundle;
  layout: Layout;
  sceneRef: React.RefObject<SceneHandle | null>;
  reducedMotion: boolean;
  showAlternates: boolean;
  onPins: (ids: string[]) => void;
  onPath: (ids: string[]) => void;
  onDone: (featured?: string) => void;
}

const sleep = (ms: number, token: { cancelled: boolean }) =>
  new Promise<void>((res) => {
    const t = setTimeout(res, ms);
    const check = setInterval(() => {
      if (token.cancelled) {
        clearTimeout(t);
        clearInterval(check);
        res();
      }
    }, 50);
    setTimeout(() => clearInterval(check), ms + 60);
  });

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function deepestAncestor(b: Bundle, includeAlternates: boolean): string | undefined {
  const pool = b.people.filter((p) => (p.reach === 'tree' || (includeAlternates && p.reach === 'alternate')) && p.layoutYear !== undefined);
  pool.sort((x, y) => (x.layoutYear! - y.layoutYear!) || (y.generation ?? 0) - (x.generation ?? 0));
  return pool[0]?.id;
}

export function Intro({ bundle, layout, sceneRef, reducedMotion, showAlternates, onPins, onPath, onDone }: Props) {
  const intro = bundle.meta.intro!;
  const featured = bundle.people.find((p) => p.id === intro.featured);
  const [phase, setPhase] = useState<'card' | 'playing' | 'ending'>('card');
  const [banner, setBanner] = useState<'big' | 'small' | 'none'>('none');
  const [caption, setCaption] = useState<{ title: string; sub: string } | null>(null);
  const [sound, setSound] = useState(() => safeStorage.get('sound') === 'on');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const token = useRef({ cancelled: false });
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const deep = intro.descendTo ?? deepestAncestor(bundle, showAlternates);
  const glowFrom = intro.returnAlong?.[0];

  useEffect(() => {
    // the descent and the glowing return line must be laid out, even if collapsed
    onPins([deep, glowFrom, intro.featured].filter(Boolean) as string[]);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && finish();
    window.addEventListener('keydown', onKey);
    return () => {
      token.current.cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    token.current.cancelled = true;
    sceneRef.current?.camera()?.cancel();
    onPins([]);
    onDone(intro.featured);
  };

  const begin = async () => {
    const tk = token.current;
    if (sound) chime('bloom');
    setPhase('playing');
    const scene = sceneRef.current!;
    const cam = scene.camera()!;
    const f = scene.worldPos(intro.featured);
    if (!f) return finish();
    cam.jumpTo(f.x, f.y, 1.15, 0.5, 0.58);
    setBanner('big');

    if (reducedMotion) {
      if (glowFrom) onPath(pathToRoot(bundle, glowFrom));
      await sleep(3500, tk);
      setBanner('small');
      await sleep(1200, tk);
      if (!tk.cancelled) finish();
      return;
    }

    await sleep(350, tk);
    const sp = scene.screenPos(intro.featured);
    if (canvasRef.current && sp) void bloom(canvasRef.current, sp.x, sp.y);
    await sleep(3000, tk);
    if (tk.cancelled) return;
    setBanner('small');

    // ---- descent along the line from the featured person to the deepest root
    if (deep) {
      const full = pathToRoot(bundle, deep); // deep … root
      const fi = full.indexOf(intro.featured);
      const line = (fi >= 0 ? full.slice(0, fi + 1) : full).reverse(); // featured … deep
      const pts = line.map((id) => scene.worldPos(id)).filter(Boolean) as Array<{ x: number; y: number }>;
      pts.sort((a, b) => a.y - b.y);
      if (pts.length > 1) {
        const y0 = pts[0].y;
        const y1 = pts[pts.length - 1].y;
        const xAt = (y: number) => {
          let i = 0;
          while (i < pts.length - 2 && pts[i + 1].y < y) i++;
          const a = pts[i];
          const b = pts[i + 1];
          const t = b.y === a.y ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
          return a.x + (b.x - a.x) * t;
        };
        const duration = Math.min(17000, Math.max(7000, (y1 - y0) * 1.4));
        const start = performance.now();
        let lastBand = -1;
        await new Promise<void>((resolve) => {
          const tick = (now: number) => {
            if (tk.cancelled) return resolve();
            const t = Math.min(1, (now - start) / duration);
            const e = ease(t);
            const y = y0 + (y1 - y0) * e;
            // zoom out quickly, cruise, settle in at the bottom
            const k = t < 0.12 ? 1.15 - (1.15 - 0.5) * (t / 0.12) : t > 0.9 ? 0.5 + 0.3 * ((t - 0.9) / 0.1) : 0.5;
            cam.jumpTo(xAt(y), y, k, 0.5, 0.5);
            const bands = layoutRef.current.bands;
            const bi = bands.findIndex((b) => y >= b.y0 && y < b.y1);
            if (bi >= 0 && bi !== lastBand) {
              lastBand = bi;
              const era = bands[bi].era;
              setCaption({ title: era.label, sub: eraYears(era.from, era.to) });
            }
            if (t < 1) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        if (tk.cancelled) return;
        const deepP = bundle.people.find((p) => p.id === deep);
        setCaption({ title: deepP?.name ?? '', sub: deepP?.reach === 'alternate' ? 'the deepest root, on an alternate line' : 'the deepest root' });
        await sleep(2200, tk);
      }
    }
    if (tk.cancelled) return;

    // ---- the glowing line back up
    setCaption(null);
    if (glowFrom) {
      const up = pathToRoot(bundle, glowFrom);
      onPath(up);
      const who = bundle.people.find((p) => p.id === glowFrom);
      await scene.fit(up, { duration: 2600, maxK: 0.5, pad: 60 });
      if (who) setCaption({ title: `Back up the line from ${who.name}`, sub: `${up.length - 1} generations` });
      await sleep(2800, tk);
      setCaption(null);
    }
    if (tk.cancelled) return;
    if (sound) chime('arrive');
    const f2 = scene.worldPos(intro.featured);
    if (f2) await cam.flyTo(f2.x, f2.y, 1.0, { duration: 2400, fx: 0.5, fy: 0.55 });
    setBanner('big');
    setPhase('ending');
    await sleep(2600, tk);
    if (!tk.cancelled) finish();
  };

  return (
    <div className={`intro phase-${phase}`}>
      <canvas ref={canvasRef} className="intro-bloom" aria-hidden="true" />
      {phase === 'card' && (
        <div className="intro-card" role="dialog" aria-label="Welcome">
          {featured && <div className="intro-for">For {featured.name}</div>}
          <h1>{intro.message}</h1>
          {intro.submessage && <p>{intro.submessage}</p>}
          <div className="intro-actions">
            <button className="primary" onClick={begin} autoFocus>
              Begin
            </button>
            <button onClick={finish}>Skip to the tree</button>
          </div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSound(e.target.checked);
                safeStorage.set('sound', e.target.checked ? 'on' : 'off');
              }}
            />
            Sound
          </label>
        </div>
      )}
      {banner !== 'none' && phase !== 'card' && (
        <div className={`intro-banner ${banner}`}>
          <span>{intro.message}</span>
        </div>
      )}
      {caption && (
        <div className="intro-caption" key={caption.title}>
          <strong>{caption.title}</strong>
          <span>{caption.sub}</span>
        </div>
      )}
      {phase !== 'card' && (
        <button className="intro-skip" onClick={finish}>
          Skip
        </button>
      )}
    </div>
  );
}
