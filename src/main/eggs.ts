// Ovos: garantias, chances e lendário do dia, com as contas de src/data/egg.ts do PokeRogue (conferidas no jogo).
import tiers from "./data/egg-tiers.json";

/** Contadores que o jogo guarda no save. pity e fresh por nível: comum, raro, épico, lendário. */
export type EggState = { pity: number[]; fresh: number[]; vouchers: number[]; held: number };
/** No enésimo ovo sem o nível, o próximo ovo que sair comum vira daquele nível. */
export const PITY = [0, 9, 59, 412] as const;
const FRESH = 9, MAX_EGGS = 99, DAY = 864e5, PHIONE = 489, MANAPHY = 490, ETERNATUS = 890;
export { MAX_EGGS };
const byId = new Map((tiers as number[][]).flatMap((l, i) => l.map((id) => [id, i + 1] as const)));
export const eggTier = (rootId: number): number => byId.get(rootId) ?? 0;

/** Ovos até a garantia do nível, contando o próximo. A máquina de lendários soma 2 por ovo na conta do lendário. */
export const pityLeft = (tier: number, count: number, legendMachine = false): number => Math.max(1, Math.ceil((PITY[tier] - count) / (tier === 3 && legendMachine ? 2 : 1)));
/** Ovos daquele nível até um de espécie nova garantida, contando o próximo. */
export const freshLeft = (count: number): number => Math.max(1, FRESH - count + 1);
/** Espécies de cada nível que ainda faltam e saem nas máquinas. Manaphy, Phione e Eternatus ficam fora do sorteio. */
export function missingByTier(rows: { speciesId: number; caughtAttr: bigint }[]): number[] {
  const n = [0, 0, 0, 0];
  for (const r of rows) if (r.caughtAttr === 0n && ![PHIONE, MANAPHY, ETERNATUS].includes(r.speciesId)) n[eggTier(r.speciesId)]++;
  return n;
}

/** Ovo comprado com doce: chance de shiny do próximo. O contador do jogo sobe antes de rolar. */
export const candyShiny = (count: number): number => { const n = count + 1; return n <= 15 ? 1 / 12 : n >= 21 ? 1 : 1 / 12 + ((n - 15) / 6) * (11 / 12); };
export const candyShinyLeft = (count: number): number => Math.max(1, 21 - count);
/** Shinies de doce até uma variante que falta ser garantida, contando o próximo. */
export const candyVariantLeft = (count: number): number => Math.max(1, 11 - count);
/** Um em quantos ovos traz o golpe de ovo raro: máquina de golpes e ovo de doce, e as outras máquinas. */
export const RARE_MOVE = { boosted: [12, 8, 6, 4], normal: [36, 24, 12, 6] } as const;

/** Gerador do Phaser (RandomDataGenerator), só o que o sorteio do dia usa. */
function phaser(seed: string): () => number {
  let n = 0xefc8249d;
  const hash = (d: string) => { for (let i = 0; i < d.length; i++) { n += d.charCodeAt(i); let h = 0.02519603282416938 * n; n = h >>> 0; h -= n; h *= n; n = h >>> 0; h -= n; n += h * 0x100000000; } return (n >>> 0) * 2.3283064365386963e-10; };
  let c = 1, s0 = hash(" "), s1 = hash(" "), s2 = hash(" ");
  s0 -= hash(seed); s0 += Number(s0 < 0); s1 -= hash(seed); s1 += Number(s1 < 0); s2 -= hash(seed); s2 += Number(s2 < 0);
  const rnd = () => { const t = 2091639 * s0 + c * 2.3283064365386963e-10; c = t | 0; s0 = s1; s1 = s2; s2 = t - c; return s2; };
  return () => rnd() + ((rnd() * 0x200000) | 0) * 1.1102230246251565e-16;
}
const LEGENDS = (tiers as number[][])[2].filter((id) => id !== ETERNATUS), SEED = String(0x40000000);
/** Lendário em destaque no dia (getLegendaryGachaSpeciesForTimestamp). Troca à meia-noite UTC e cada um sai uma vez a cada 25 dias. */
export function dayLegend(time: number): number {
  const day = Math.floor(time / DAY), list = [...LEGENDS], cycle = Math.floor(day / list.length);
  const frac = phaser([...SEED].map((x) => String.fromCharCode(x.charCodeAt(0) + cycle)).join(""));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(frac() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list[day % list.length];
}
/** Próximo dia em que um lendário que falta fica em destaque (0 é hoje). */
export function nextMissing(time: number, missing: (id: number) => boolean): { id: number; days: number } | null {
  for (let d = 0; d < 2 * LEGENDS.length; d++) { const id = dayLegend(time + d * DAY); if (missing(id)) return { id, days: d }; }
  return null;
}
