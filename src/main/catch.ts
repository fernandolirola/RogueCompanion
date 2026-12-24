// Chance de captura por bola, pela fórmula de src/phases/attempt-capture-phase.ts e src/data/pokeball.ts.
import type { MonSnap } from "./types";

/** Multiplicador de Poké, Great, Ultra e Rogue Ball. Master Ball sempre captura. */
export const BALL_MULTIPLIERS = [1, 1.5, 2, 3];
/** getShinyCatchMultiplier: 2 fora de evento; o evento ativo pode mudar (o de fim de ano usa 3). */
let shinyCatch = 2;
export const setShinyCatch = (n: number | undefined): void => { shinyCatch = n && n > 0 ? n : 2; };
export const catchRateOf = (rate: number, shiny: boolean): number => (shiny ? rate * shinyCatch : rate);
export const BALL_FRAMES = ["pb", "gb", "ub", "rb", "mb"];
export const BALL_NAMES = ["Poké", "Great", "Ultra", "Rogue", "Master"];

const statusMultiplier = (s: number) => (s === 4 || s === 5 ? 2.5 : s >= 1 && s <= 6 ? 1.5 : 1);
const dexMultiplier = (n: number) => (n > 800 ? 2.5 : n > 600 ? 2 : n > 400 ? 1.5 : n > 200 ? 1 : n > 100 ? 0.5 : 0);

/** Números da captura como o jogo calcula: taxa modificada, limiar de cada balanço (de 65536) e de crítica (de 256). */
export type CatchMath = { modified: number; shakeNeed: number; critNeed: number; sure: boolean };

/** charm: pilhas de Catching Charm (×1,5 + pilhas/2). fresh: desafio Fresh Start, sem crítica. */
export function catchMath(rate: number, hpFraction: number, status: number, ball: number, dexCount: number, charm = 0, daily = false, fresh = false): CatchMath {
  if (ball < 0) return { modified: 255, shakeNeed: 65536, critNeed: 0, sure: true };
  const f = Math.max(0, Math.min(1, hpFraction));
  const modified = Math.round(((3 - 2 * f) * rate * ball / 3) * statusMultiplier(status));
  const shakeNeed = modified >= 255 ? 65536 : modified <= 0 ? 0 : Math.round(65536 / Math.pow(255 / modified, 0.1875));
  const charmMult = charm > 0 ? 1.5 + charm / 2 : 1;
  const critNeed = fresh ? 0 : Math.floor((charmMult * (daily ? 2.5 : dexMultiplier(dexCount)) * Math.min(255, Math.max(0, modified))) / 6);
  return { modified, shakeNeed, critNeed, sure: modified >= 255 };
}

/** Chance (0..1) de capturar com a bola de multiplicador `ball`, pela fração de HP da barra. Shiny é mais fácil de pegar. */
export function catchChance(m: MonSnap, ball: number, dexCount: number, charm = 0, daily = false, fresh = false): number {
  const rate = catchRateOf(m.catchRate ?? 0, m.shiny);
  if (!rate) return 0;
  const c = catchMath(rate, m.hpFraction, m.statusEffect ?? 0, ball, dexCount, charm, daily, fresh);
  if (c.sure) return 1;
  if (c.shakeNeed <= 0) return 0;
  const shake = c.shakeNeed / 65536;
  const crit = Math.min(1, c.critNeed / 256);
  // Normal: três checagens de balanço. Crítica: uma só.
  return Math.min(1, crit * shake + (1 - crit) * shake ** 3);
}

/** Uma bola jogada: o que o jogo sorteou contra o que precisava. Rolagens de balanço de 0 a 65535 (passa se menor), crítica de 0 a 255. */
export type CaptureLog = {
  wave: number; uid: number; name: string; ball: number; shiny: boolean;
  math: CatchMath; chance: number;
  critRoll: number | null; shakes: number[];
  /** caught/fled/failed: o que aconteceu de fato; null enquanto a bola ainda balança. */
  result: "caught" | "failed" | null;
};

/** O que as rolagens dizem que devia acontecer; difere do resultado só se a conta do jogo mudou (bônus de evento, por exemplo). */
export function expectedResult(l: CaptureLog): "caught" | "failed" | null {
  if (l.math.sure) return "caught";
  const crit = l.critRoll !== null && l.critRoll < l.math.critNeed;
  const need = crit ? 1 : 3;
  for (let i = 0; i < l.shakes.length; i++) if (l.shakes[i] >= l.math.shakeNeed) return "failed";
  return l.shakes.length >= need ? "caught" : null;
}
