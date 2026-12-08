let audio: AudioContext | null = null;

/** Bipe curto de dois tons (shiny, inimigo bom para capturar). */
export function beep(hi = 880, lo = 1320): void {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(hi, audio.currentTime); o.frequency.setValueAtTime(lo, audio.currentTime + 0.12);
    g.gain.setValueAtTime(0.08, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.35);
  } catch { /* sem áudio */ }
}
