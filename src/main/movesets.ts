// Tiers de golpes do PokeRogue, gerados por tools/make_grades.py a partir dos dados do jogo (golpes por nível, TM e ovo).
import { tx } from "./i18n";
import data from "./data/grades.json";

const table = data as unknown as { s: Record<string, [number, number][]>; g: Record<string, number> };

export type MoveTier = { tier: "S" | "A" | "B" | "C" | "D"; value: number; source: "species" | "global" | "unused" };

const LETTERS = ["S", "A", "B", "C", "D"] as const;
/** Valor 0..1 de cada tier geral, usado quando a espécie não tem dados próprios. */
const GLOBAL_VALUE = [0.6, 0.42, 0.25, 0.12];

const speciesLetter = (pct: number): MoveTier["tier"] => (pct >= 90 ? "S" : pct >= 70 ? "A" : pct >= 45 ? "B" : "C");

/** Tier do golpe para a espécie: nota pelo que ele rende nela (poder, STAB, atributo, custo), ou o tier geral se ela não aprende. */
export function moveTier(speciesId: number, moveId: number): MoveTier {
  const row = table.s[String(speciesId)];
  const g = table.g[String(moveId)];
  if (row) {
    const hit = row.find(([id]) => id === moveId);
    if (hit) return { tier: speciesLetter(hit[1]), value: hit[1] / 100, source: "species" };
    return g !== undefined ? { tier: LETTERS[g + 1], value: GLOBAL_VALUE[g] * 0.6, source: "unused" } : { tier: "D", value: 0, source: "unused" };
  }
  return g !== undefined ? { tier: LETTERS[g], value: GLOBAL_VALUE[g], source: "global" } : { tier: "D", value: 0, source: "global" };
}

export const tierTip = (t: MoveTier, mon: string) => t.source === "species"
  ? tx`Tier ${t.tier} para ${mon}: ${Math.round(t.value * 100)}% do melhor golpe que ele aprende no PokeRogue`
  : t.source === "unused"
    ? tx`Tier ${t.tier}: ${mon} não aprende por nível, TM ou ovo; nota geral do golpe um degrau abaixo`
    : tx`Tier ${t.tier} no geral, pelo poder e custo do golpe`;
