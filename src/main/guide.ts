// Tiers de starters da DexBattler (tools/make_guide.py) e a força de uma linha com o que o jogador já liberou.
import { tx } from "./i18n";
import grades from "./data/grades.json";
import data from "./data/guide.json";
import type { StarterInfo } from "./types";

const g = grades as unknown as { t: Record<string, number>; s: Record<string, [number, number][]>; egg: Record<string, number[]> };
const table = data as unknown as Record<string, [number, number, number[], number, number, string]>;

export type GuideRole = "carry" | "sup" | "eco";
const TIERS = ["SSS", "SS", "S", "A", "B"] as const;
const ROLES: GuideRole[] = ["carry", "sup", "eco"];
export type Unlocks = { passive: boolean; abilityAttr: number; eggBits: number };
export type GuideEntry = { tier: typeof TIERS[number]; role: GuideRole; why: string; ready: boolean };

/** Entrada do guia; ready = golpes de ovo, passiva e habilidade de que o tier depende já estão liberados. */
export function guideFor(rootId: number, u: Unlocks | null): GuideEntry | null {
  const e = table[String(rootId)];
  if (!e) return null;
  const eggs = g.egg[String(rootId)] ?? [];
  const ready = !u || (e[2].every((m) => (u.eggBits & (1 << eggs.indexOf(m))) !== 0) && (!e[3] || u.passive) && (!e[4] || (u.abilityAttr & e[4]) !== 0));
  return { tier: TIERS[e[0]], role: ROLES[e[1]], why: e[5] && tx(e[5]), ready };
}

/** Quanto os melhores golpes caem sem os de ovo que faltam (0 = nada, 100 = tudo). */
function eggLoss(rootId: number, finalId: number, eggBits: number): number {
  const list = g.s[String(finalId)] ?? [];
  const locked = new Set((g.egg[String(rootId)] ?? []).filter((_, i) => !(eggBits & (1 << i))));
  const top = (xs: [number, number][]) => xs.slice(0, 4).reduce((a, x) => a + x[1], 0) / 4;
  return list.length ? top(list) - top(list.filter(([m]) => !locked.has(m))) : 0;
}

/** Nota 0 a 100 da espécie no PokeRogue. A tabela supõe tudo liberado; sem a passiva e os golpes de ovo, desconta. */
export function strengthOf(rootId: number, finalId: number, u: Unlocks | null): number | undefined {
  const t = g.t[String(finalId)];
  if (t === undefined || !u) return t;
  return Math.max(0, t - (u.passive ? 0 : 6) - 0.4 * eggLoss(rootId, finalId, u.eggBits));
}

export const unlocksOf = (st: StarterInfo): Unlocks | null => st.eggBits === undefined ? null : { passive: !!st.passive, abilityAttr: st.abilityAttr ?? 7, eggBits: st.eggBits };
/** Golpes de ovo do starter, na ordem dos bits do save. */
export const eggIds = (rootId: number): number[] => g.egg[rootId] ?? [];
