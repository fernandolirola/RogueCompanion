import { TYPE_CHART, type TeamAnalysis } from "./type-chart";
import type { BiomeTable, MonSnap, StarterInfo } from "./types";

export type CatchPick = {
  rootId: number; name: string; iconKey: string; iconFrame: string;
  /** Estágio que deu a nota (a forma final que vale treinar). */
  stage: string; types: number[];
  /** Bioma onde aparece; null = bioma atual. */
  biome: number | null; tier: number;
  covers: number[]; resists: number[];
  score: number;
};

const TIER_W = [1, 0.85, 0.7, 0.5, 0.35, 0.6, 0.5, 0.4, 0.3];
const defMult = (types: number[], atk: number) => types.reduce((m, t) => m * (TYPE_CHART[atk]?.[t] ?? 1), 1);

type Stage = { id: number; name: string; types: number[]; bst: number };
type Line = { root: StarterInfo; stages: Stage[] };

/** Índice espécie -> linha evolutiva (só estágios a partir dela, que é o que dá para ter depois de capturar). */
function indexLines(lines: StarterInfo[]): Map<number, Line> {
  const out = new Map<number, Line>();
  for (const st of lines) {
    const all: Stage[] = [{ id: st.id, name: st.name, types: st.types, bst: st.bst }, ...st.evos];
    for (const s of all) if (!out.has(s.id)) out.set(s.id, { root: st, stages: all.filter((x) => x.bst >= s.bst) });
  }
  return out;
}

let cache: { src: StarterInfo[]; idx: Map<number, Line> } | null = null;
const linesIndex = (lines: StarterInfo[]) => {
  if (!cache || cache.src !== lines) cache = { src: lines, idx: indexLines(lines) };
  return cache.idx;
};

export type Fit = { rootId: number; stage: string; types: number[]; bst: number; covers: number[]; resists: number[]; fit: number };

/** Melhor estágio da linha da espécie para o time: STAB nos tipos descobertos e resistência às fraquezas em comum. */
function lineFit(line: Line, team: TeamAnalysis): Fit | null {
  const weak = team.shared.map((w) => w.type);
  let best: Fit | null = null;
  for (const s of line.stages) {
    const covers = team.uncovered.filter((d) => s.types.some((a) => (TYPE_CHART[a]?.[d] ?? 1) >= 2));
    const resists = weak.filter((w) => defMult(s.types, w) < 1);
    const worse = weak.filter((w) => defMult(s.types, w) > 1).length;
    const fit = covers.length * 3 + resists.length * 2 - worse;
    if (fit <= 0) continue;
    if (!best || fit + s.bst / 120 > best.fit + best.bst / 120) best = { rootId: line.root.id, stage: s.name, types: s.types, bst: s.bst, covers, resists, fit };
  }
  return best;
}

/** Encaixe no time de uma espécie vista em batalha; null se a linha já está no time ou não ajuda. */
export function teamFit(speciesId: number, party: MonSnap[], team: TeamAnalysis, lines: StarterInfo[]): Fit | null {
  const idx = linesIndex(lines);
  const line = idx.get(speciesId);
  if (!line || party.some((m) => (idx.get(m.speciesId)?.root.id ?? m.rootSpeciesId) === line.root.id)) return null;
  return lineFit(line, team);
}

/**
 * Espécies dos pools (bioma atual e próximos) que melhor tapam os buracos do time:
 * STAB que acerta super efetivo os tipos descobertos, resistência às fraquezas em comum e total de atributos.
 */
export function suggestCatches(
  party: MonSnap[], team: TeamAnalysis, lines: StarterInfo[],
  current: Record<number, number[]> | null, next: { biome: number; chance: number }[], table: BiomeTable | null,
): CatchPick[] {
  const idx = linesIndex(lines);
  const owned = new Set(party.map((m) => idx.get(m.speciesId)?.root.id ?? m.rootSpeciesId));

  const seen = new Map<number, CatchPick>();
  const consider = (id: number, tier: number, biome: number | null, avail: number) => {
    const line = idx.get(id);
    if (!line || owned.has(line.root.id)) return;
    const f = lineFit(line, team);
    if (!f) return;
    const best: CatchPick = {
      rootId: line.root.id, name: line.root.name, iconKey: line.root.iconKey, iconFrame: line.root.iconFrame,
      stage: f.stage, types: f.types, biome, tier, covers: f.covers, resists: f.resists,
      score: (f.fit + f.bst / 120) * (TIER_W[tier] ?? 0.3) * avail,
    };
    if (best && best.score > (seen.get(best.rootId)?.score ?? 0)) seen.set(best.rootId, best);
  };

  if (current) for (const [t, ids] of Object.entries(current)) for (const id of ids) consider(id, Number(t), null, 1);
  for (const n of next) {
    const pool = table?.get(n.biome)?.pool;
    if (pool) for (const [t, byTod] of Object.entries(pool)) for (const ids of Object.values(byTod)) for (const id of ids) consider(id, Number(t), n.biome, 0.4 + 0.4 * n.chance);
  }
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, 3);
}

/** Capturas boas para o time num bioma: soma das notas das linhas que encaixam (comuns e raras, sem chefes) e os melhores nomes. */
export function biomeCatches(party: MonSnap[], team: TeamAnalysis, lines: StarterInfo[], pool: Record<number, Record<number, number[]>> | undefined): { score: number; names: string[] } {
  if (!pool) return { score: 0, names: [] };
  const idx = linesIndex(lines);
  const owned = new Set(party.map((m) => idx.get(m.speciesId)?.root.id ?? m.rootSpeciesId));
  const best = new Map<number, { name: string; score: number }>();
  for (const [t, byTod] of Object.entries(pool)) {
    if (Number(t) >= 5) continue;
    for (const ids of Object.values(byTod)) for (const id of ids) {
      const line = idx.get(Number(id));
      if (!line || owned.has(line.root.id)) continue;
      const f = lineFit(line, team);
      if (!f) continue;
      const sc = (f.fit + f.bst / 120) * (TIER_W[Number(t)] ?? 0.3);
      if (sc > (best.get(line.root.id)?.score ?? 0)) best.set(line.root.id, { name: f.stage, score: sc });
    }
  }
  const list = [...best.values()].sort((a, b) => b.score - a.score);
  return { score: list.slice(0, 3).reduce((a, x) => a + x.score, 0), names: list.slice(0, 3).map((x) => x.name) };
}
