// Chance de captura por bola, pela fórmula de src/phases/attempt-capture-phase.ts e src/data/pokeball.ts.
import type { MonSnap } from "./types";

/** Multiplicador de Poké, Great, Ultra e Rogue Ball. Master Ball sempre captura. */
export const BALL_MULTIPLIERS = [1, 1.5, 2, 3];
export const BALL_FRAMES = ["pb", "gb", "ub", "rb", "mb"];
export const BALL_NAMES = ["Poké", "Great", "Ultra", "Rogue", "Master"];

const statusMultiplier = (s: number) => (s === 4 || s === 5 ? 2.5 : s >= 1 && s <= 6 ? 1.5 : 1);
const dexMultiplier = (n: number) => (n > 800 ? 2.5 : n > 600 ? 2 : n > 400 ? 1.5 : n > 200 ? 1 : n > 100 ? 0.5 : 0);

/** Chance (0..1) de capturar com a bola de multiplicador `ball`. Usa a fração de HP visível na barra. Sem Catching Charm nem bônus de evento. */
export function catchChance(m: MonSnap, ball: number, dexCount: number): number {
  const rate = m.catchRate ?? 0;
  if (!rate) return 0;
  const f = Math.max(0, Math.min(1, m.hpFraction));
  const modified = Math.round(((3 - 2 * f) * rate * ball / 3) * statusMultiplier(m.statusEffect ?? 0));
  if (modified >= 255) return 1;
  if (modified <= 0) return 0;
  const shake = Math.round(65536 / Math.pow(255 / modified, 0.1875)) / 65536;
  const crit = Math.floor((dexMultiplier(dexCount) * Math.min(255, modified)) / 6) / 256;
  // Normal: três checagens de balanço. Crítica: uma só.
  return Math.min(1, crit * shake + (1 - crit) * shake ** 3);
}
