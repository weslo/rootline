/** A one-shot burst of gold leaf and petals from a screen point, on its own canvas. */
export function bloom(canvas: HTMLCanvasElement, x: number, y: number, palette = ['#c8963e', '#e8c170', '#f2c4c8', '#fbe8d8', '#d9a5b3', '#8fae6b']) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const g = canvas.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const N = 220;
  const bits = Array.from({ length: N }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const sp = 4 + Math.random() * 12;
    return {
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      w: 8 + Math.random() * 12, h: 4 + Math.random() * 6, c: palette[i % palette.length], leaf: i % 3 !== 0, life: 0,
    };
  });
  const start = performance.now();
  return new Promise<void>((resolve) => {
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      g.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += 0.16; // gravity
        b.vx *= 0.985;
        b.vy *= 0.985;
        b.x += b.vx + Math.sin(t * 3 + b.rot) * 0.6; // flutter
        b.y += b.vy;
        b.rot += b.vr;
        const alpha = Math.max(0, 1 - t / 3.2);
        g.save();
        g.globalAlpha = alpha;
        g.translate(b.x, b.y);
        g.rotate(b.rot);
        g.fillStyle = b.c;
        g.beginPath();
        if (b.leaf) g.ellipse(0, 0, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
        else {
          // petal
          g.moveTo(0, -b.w / 2);
          g.quadraticCurveTo(b.h, 0, 0, b.w / 2);
          g.quadraticCurveTo(-b.h, 0, 0, -b.w / 2);
        }
        g.fill();
        g.restore();
      }
      if (t < 3.3) requestAnimationFrame(tick);
      else {
        g.clearRect(0, 0, W, H);
        resolve();
      }
    };
    requestAnimationFrame(tick);
  });
}
