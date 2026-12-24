// Caça a shiny: o que conta como acerto e as chances reais de cada caminho.
import { DEX_SHINY_BIT, DEX_VARIANT1_BIT, DEX_VARIANT2_BIT, DEX_VARIANT3_BIT } from "./constants";
import type { BiomeChance } from "./biomes";

/** Alvo da caça: 0 é qualquer nível que falta, 1 a 3 um nível específico. */
export type ShinyTarget = 0 | 1 | 2 | 3;
const BITS = [DEX_VARIANT1_BIT, DEX_VARIANT2_BIT, DEX_VARIANT3_BIT];
/** Sorteio do nível no jogo: 6, 3 e 1 em 10. Espécie sem variantes só tem o nível 1. */
const SPLIT = [0.6, 0.3, 0.1];

export const tierDone = (attr: bigint, tier: number): boolean => (attr & DEX_SHINY_BIT) !== 0n && (attr & BITS[tier - 1]) !== 0n;
export const missingTiers = (attr: bigint, variants: boolean[]): number[] => [1, 2, 3].filter((t) => variants[t - 1] && !tierDone(attr, t));

/** Este shiny serve para a caça? Compara a Dex antes e depois da captura: um nível alto também marca o 1 de quem já foi capturado. */
export function shinyHit(target: ShinyTarget, attr: bigint, foe: bigint): boolean {
  if ((foe & DEX_SHINY_BIT) === 0n) return false;
  const gains = (t: number) => !tierDone(attr, t) && tierDone(attr | foe, t);
  return target ? gains(target) : [1, 2, 3].some(gains);
}

/** Dos shinies que aparecem, quantos servem para o alvo. */
export function hitShare(target: ShinyTarget, attr: bigint, variants: boolean[]): number {
  const many = variants[1] || variants[2];
  return SPLIT.reduce((a, p, v) => a + (shinyHit(target, attr, DEX_SHINY_BIT | BITS[many ? v : 0]) ? p : 0), 0);
}

export type WildOdds = { /** Um em quantos encontros da espécie. */ perMeet: number; biome: number | null; /** Um em quantas batalhas no melhor bioma. */ perBattle: number | null };
export function wildOdds(rate: number, share: number, chances: BiomeChance[] | null): WildOdds | null {
  const p = rate * share;
  if (!(p > 0)) return null;
  const best = [...(chances ?? [])].filter((c) => c.pWild > 0).sort((a, b) => b.pWild - a.pWild)[0];
  return { perMeet: Math.round(1 / p), biome: best?.biome ?? null, perBattle: best ? Math.round(1 / (p * best.pWild)) : null };
}
