import type { MonSnap } from "./types";

// Linhas: tipo do golpe; colunas: tipo do alvo. 2 = super efetivo, h = metade, 0 = imune.
// Ordem: normal fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark fairy
const CHART_TEXT = [
  "1 1 1 1 1 h 1 0 h 1 1 1 1 1 1 1 1 1",
  "2 1 h h 1 2 h 0 2 1 1 1 1 h 2 1 2 h",
  "1 2 1 1 1 h 2 1 h 1 1 2 h 1 1 1 1 1",
  "1 1 1 h h h 1 h 0 1 1 2 1 1 1 1 1 2",
  "1 1 0 2 1 2 h 1 2 2 1 h 2 1 1 1 1 1",
  "1 h 2 1 h 1 2 1 h 2 1 1 1 1 2 1 1 1",
  "1 h h h 1 1 1 h h h 1 2 1 2 1 1 2 h",
  "0 1 1 1 1 1 1 2 1 1 1 1 1 2 1 1 h 1",
  "1 1 1 1 1 2 1 1 h h h 1 h 1 2 1 1 2",
  "1 1 1 1 1 h 2 1 2 h h 2 1 1 2 h 1 1",
  "1 1 1 1 2 2 1 1 1 2 h h 1 1 1 h 1 1",
  "1 1 h h 2 2 h 1 h h 2 h 1 1 1 h 1 1",
  "1 1 2 1 0 1 1 1 1 1 2 h h 1 1 h 1 1",
  "1 2 1 2 1 1 1 1 h 1 1 1 1 h 1 1 0 1",
  "1 1 2 1 2 1 1 1 h h h 2 1 1 h 2 1 1",
  "1 1 1 1 1 1 1 1 h 1 1 1 1 1 1 2 1 0",
  "1 h 1 1 1 1 1 2 1 1 1 1 1 2 1 1 h h",
  "1 2 1 h 1 1 1 1 h h 1 1 1 1 1 2 2 1",
];

export const TYPE_CHART: number[][] = CHART_TEXT.map((r) => r.split(" ").map((c) => (c === "h" ? 0.5 : Number(c))));
export const TYPE_COUNT = 18;

/** Multiplicador da tabela para um golpe do tipo atk; tipo desconhecido conta como neutro. */
export const typeEff = (atk: number, def: number[]): number => def.reduce((m, d) => m * (TYPE_CHART[atk]?.[d] ?? 1), 1);

/** Tipos de alvo que nenhum destes tipos de ataque acerta super efetivo. */
export function uncoveredBy(atk: Iterable<number>): number[] {
  const types = [...new Set(atk)];
  return Array.from({ length: TYPE_COUNT }, (_, d) => d).filter((d) => !types.some((a) => (TYPE_CHART[a]?.[d] ?? 1) >= 2));
}

export type TeamAnalysis = {
  shared: { type: number; weak: string[]; resist: number }[];
  uncovered: number[];
  suggest: { type: number; covers: number[] }[];
};

const damaging = (m: MonSnap) => m.moves.filter((mv) => mv.category !== 2);

/** Tipos (de alvo com um tipo só) que nenhum golpe de dano do time acerta super efetivo. */
export function uncoveredTypes(party: MonSnap[]): number[] {
  return uncoveredBy(party.flatMap((m) => damaging(m).map((mv) => mv.type)));
}

/** eff: efetividade pela função do jogo (considera habilidades); cai na tabela se ela falhar. */
export function analyzeTeam(party: MonSnap[], eff: (def: MonSnap, type: number) => number): TeamAnalysis {
  const shared: TeamAnalysis["shared"] = [];
  for (let t = 0; t < TYPE_COUNT; t++) {
    const mults = party.map((m) => eff(m, t));
    const weak = party.filter((_, i) => mults[i] > 1).map((m) => m.name);
    const resist = mults.filter((x) => x < 1).length;
    if (party.length >= 2 && weak.length >= Math.max(2, Math.ceil(party.length / 2)) && resist === 0) shared.push({ type: t, weak, resist });
  }
  shared.sort((a, b) => b.weak.length - a.weak.length);
  const uncovered = uncoveredTypes(party);
  const suggest = Array.from({ length: TYPE_COUNT }, (_, a) => ({ type: a, covers: uncovered.filter((d) => TYPE_CHART[a][d] >= 2) }))
    .filter((s) => s.covers.length > 0)
    .sort((x, y) => y.covers.length - x.covers.length)
    .slice(0, 2);
  return { shared, uncovered, suggest };
}
