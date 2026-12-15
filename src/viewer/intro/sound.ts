/** A soft synthesized chime (no audio files). Only ever started from a click. */
let ctx: AudioContext | null = null;

export function chime(kind: 'bloom' | 'arrive' = 'bloom') {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const notes = kind === 'bloom' ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [783.99, 659.25, 523.25];
    const t0 = ctx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const osc = ctx!.createOscillator();
      const osc2 = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.value = f;
      osc2.frequency.value = f * 2.001;
      const start = t0 + i * 0.13;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.8);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx!.destination);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + 1.9);
      osc2.stop(start + 1.9);
    });
  } catch {
    /* audio refused (sandboxed frame or no device): stay silent */
  }
}
