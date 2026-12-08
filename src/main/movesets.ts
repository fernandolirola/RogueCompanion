// Tiers de golpes da Smogon, gerados por tools/make_movesets.py: uso real (smogon.com/stats) mais os sets de exemplo.
import data from "./data/movesets.json";

const table = data as unknown as { s: Record<string, [number, number][]>; g: Record<string, number> };

export type MoveTier = { tier: "S" | "A" | "B" | "C" | "D"; value: number; source: "species" | "global" | "unused" };

const LETTERS = ["S", "A", "B", "C", "D"] as const;
/** Valor 0..1 de cada tier geral, usado quando a espécie não tem dados próprios. */
const GLOBAL_VALUE = [0.6, 0.42, 0.25, 0.12];

const speciesLetter = (pct: number): MoveTier["tier"] => (pct >= 60 ? "S" : pct >= 35 ? "A" : pct >= 15 ? "B" : "C");

/**
 * Tier do golpe para a espécie: pelo uso competitivo dela (nota = % dos times que levam o golpe) ou,
 * sem dados da espécie, pelo tier geral do golpe. Golpe fora dos sets da espécie (no PokeRogue muitas vezes ela nem
 * aprende esse golpe nos jogos principais) usa o tier geral um degrau abaixo, em vez de D direto.
 */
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
  ? `Tier ${t.tier} para ${mon}: em ${Math.round(t.value * 100)}% dos times no competitivo (Smogon)`
  : t.source === "unused"
    ? `Tier ${t.tier}: ${mon} não usa no competitivo, nota pelo uso geral um degrau abaixo (Smogon)`
    : `Tier ${t.tier} no geral: ${t.tier === "D" ? "quase ninguém usa" : "uso entre todos os Pokémon"} no competitivo (Smogon); sem dados de ${mon}`;
