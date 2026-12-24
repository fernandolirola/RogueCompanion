import { tx } from "./i18n";
import { natureEffect, sum } from "./constants";
import { TYPE_CHART, TYPE_COUNT, typeEff, uncoveredBy, type TeamAnalysis } from "./type-chart";
import { guideFor, strengthOf, unlocksOf } from "./guide";
import { statWeights } from "./roles";
import { rivalRow, rivalScore, rookie, type LateRival } from "./fights";
import type { BiomeTable, MonSnap, StarterInfo } from "./types";

export type CatchPick = {
  rootId: number; name: string; iconKey: string; iconFrame: string;
  /** Estágio que deu a nota (a forma final que vale treinar). */
  stage: string; types: number[];
  /** Bioma onde aparece; null = bioma atual. */
  biome: number | null; tier: number;
  covers: number[]; resists: number[];
  /** Papel que falta no time e este cumpre. */
  role?: string;
  score: number;
  /** Time cheio: quem sai e por quê. */
  swap?: Upgrade;
};

const TIER_W = [1, 0.85, 0.7, 0.5, 0.35, 0.6, 0.5, 0.4, 0.3];

type Stage = { id: number; name: string; types: number[]; bst: number; stats?: number[] };
type Line = { root: StarterInfo; stages: Stage[] };

/** Índice espécie -> linha evolutiva (só estágios a partir dela, que é o que dá para ter depois de capturar). */
function indexLines(lines: StarterInfo[]): Map<number, Line> {
  const out = new Map<number, Line>();
  for (const st of lines) {
    const all: Stage[] = [{ id: st.id, name: st.name, types: st.types, bst: st.bst, stats: st.stats }, ...st.evos];
    for (const s of all) if (!out.has(s.id)) out.set(s.id, { root: st, stages: all.filter((x) => x.bst >= s.bst) });
  }
  return out;
}

let cache: { src: StarterInfo[]; idx: Map<number, Line> } | null = null;
const linesIndex = (lines: StarterInfo[]) => {
  if (!cache || cache.src !== lines) cache = { src: lines, idx: indexLines(lines) };
  return cache.idx;
};

/** Força do estágio na escala do total de atributos / 100, com a nota do PokeRogue pelo que está liberado e o guia. */
function stagePower(line: Line | undefined, s: Stage): number {
  if (!line) return s.bst / 100;
  const u = unlocksOf(line.root), grade = strengthOf(line.root.id, s.id, u), guide = guideFor(line.root.id, u);
  const bonus = guide?.ready ? { SSS: 0.8, SS: 0.6, S: 0.4, A: 0.2, B: 0 }[guide.tier] : 0;
  return s.bst / 100 + (grade === undefined ? 0 : (grade - 60) / 50) + bonus;
}

/** Papel que falta: dois atacantes, um de cada lado (físico e especial), e alguém que aguente. */
function missingRole(party: MonSnap[], root: StarterInfo, s: Stage): { role: string; value: number } | null {
  const guide = guideFor(root.id, unlocksOf(root));
  if (!s.stats || s.stats.length < 6) return null;
  const [hp, atk, def, spa, spd] = s.stats;
  const side = (m: MonSnap) => { const w = statWeights(m), b = m.baseStats; return Math.max(b[1] ?? 0, b[3] ?? 0) < 85 ? "" : w[1] > w[3] ? "p" : "s"; };
  const sides = party.map(side);
  const phys = sides.filter((x) => x === "p").length, spec = sides.filter((x) => x === "s").length;
  if (Math.max(atk, spa) >= 95) {
    if (phys + spec < 2) return { role: phys + spec ? tx("segundo atacante") : tx("atacante principal"), value: 2.5 };
    if (!phys && atk > spa) return { role: tx("atacante físico"), value: 1.5 };
    if (!spec && spa > atk) return { role: tx("atacante especial"), value: 1.5 };
  }
  if (guide?.ready && guide.role === "sup") return { role: tx("suporte contra chefes"), value: 1.2 };
  if (guide?.ready && guide.role === "eco") return { role: tx("itens ou dinheiro de graça"), value: 1.2 };
  const tanky = (b: number[]) => (b[0] ?? 0) + (b[2] ?? 0) + (b[4] ?? 0) >= 270;
  if (hp + def + spd >= 270 && !party.some((m) => tanky(m.baseStats))) return { role: tx("tanque"), value: 1.2 };
  return null;
}

export type Fit = { rootId: number; stage: string; types: number[]; bst: number; covers: number[]; resists: number[]; fit: number; power: number };

/** Melhor estágio da linha da espécie para o time: STAB nos tipos descobertos e resistência às fraquezas em comum. */
function lineFit(line: Line, team: TeamAnalysis): Fit | null {
  const weak = team.shared.map((w) => w.type);
  let best: Fit | null = null;
  for (const s of line.stages) {
    const covers = team.uncovered.filter((d) => s.types.some((a) => (TYPE_CHART[a]?.[d] ?? 1) >= 2));
    const resists = weak.filter((w) => typeEff(w, s.types) < 1);
    const worse = weak.filter((w) => typeEff(w, s.types) > 1).length;
    const fit = covers.length * 3 + resists.length * 2 - worse;
    if (fit <= 0) continue;
    if (!best || fit + stagePower(line, s) > best.fit + best.power) best = { rootId: line.root.id, stage: s.name, types: s.types, bst: s.bst, covers, resists, fit, power: stagePower(line, s) };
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
  current: Record<number, number[]> | null, next: { biome: number; chance: number }[], table: BiomeTable | null, late: LateRival | null = null,
): CatchPick[] {
  const idx = linesIndex(lines);
  const owned = new Set(party.map((m) => idx.get(m.speciesId)?.root.id ?? m.rootSpeciesId));

  // Time cheio: os membros não mudam entre candidatos, e a troca só depende da linha.
  const full = party.length >= 6 ? fullTeam(party, idx, late) : null;
  const swaps = new Map<number, Upgrade | null>();
  const seen = new Map<number, CatchPick>();
  const consider = (id: number, tier: number, biome: number | null, avail: number) => {
    const line = idx.get(id);
    if (!line || owned.has(line.root.id)) return;
    const w = (TIER_W[tier] ?? 0.3) * avail;
    let best: CatchPick;
    if (full) {
      // Time cheio: só entra quem melhora o time no lugar de alguém.
      const fin = finalStage(line)!;
      if (fin.bst < 420) return;
      if (!swaps.has(line.root.id)) swaps.set(line.root.id, bestSwap({ name: fin.name, power: stagePower(line, fin), atk: fin.types, def: fin.types, bst: fin.bst, ivSum: null, nature: 0, noStab: false, fewMoves: false, base: fin.stats }, full));
      const swap = swaps.get(line.root.id);
      if (!swap) return;
      best = { rootId: line.root.id, name: line.root.name, iconKey: line.root.iconKey, iconFrame: line.root.iconFrame,
        stage: fin.name, types: fin.types, biome, tier, covers: swap.why.covers, resists: swap.why.fixes, score: swap.gain * w, swap };
    } else {
      const fin = finalStage(line)!;
      const need = missingRole(party, line.root, fin);
      const f = lineFit(line, team) ?? (need && fin.bst >= 450 ? { rootId: line.root.id, stage: fin.name, types: fin.types, bst: fin.bst, covers: [], resists: [], fit: 0, power: stagePower(line, fin) } : null);
      if (!f) return;
      best = { rootId: line.root.id, name: line.root.name, iconKey: line.root.iconKey, iconFrame: line.root.iconFrame,
        stage: f.stage, types: f.types, biome, tier, covers: f.covers, resists: f.resists, score: (f.fit + f.power + (need?.value ?? 0)) * w, ...(need ? { role: need.role } : {}) };
    }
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
      const sc = (f.fit + f.power) * (TIER_W[Number(t)] ?? 0.3);
      if (sc > (best.get(line.root.id)?.score ?? 0)) best.set(line.root.id, { name: f.stage, score: sc });
    }
  }
  const list = [...best.values()].sort((a, b) => b.score - a.score);
  return { score: list.slice(0, 3).reduce((a, x) => a + x.score, 0), names: list.slice(0, 3).map((x) => x.name) };
}

// Time cheio: um candidato só entra no lugar de alguém. Nota do time = força de cada membro + encaixe (cobertura e fraquezas em comum).
const POWER_MIN_GAIN = 0.8;

type Member = { name: string; power: number; atk: number[]; def: number[]; bst: number; ivSum: number | null; nature: number; noStab: boolean; fewMoves: boolean; mon?: MonSnap; base?: number[] };

export type UpgradeWhy = { bst: [number, number]; iv: [number, number] | null; covers: number[]; loses: number[]; fixes: number[]; adds: number[]; outNoStab: boolean; outFewMoves: boolean; late?: number };
export type Upgrade = { out: MonSnap; gain: number; why: UpgradeWhy };

const finalStage = (line: Line | undefined): Stage | undefined => line?.stages.reduce((a, b) => (b.bst > a.bst ? b : a));

/** Natureza no atributo de ataque principal: +0,4 se sobe, −0,4 se baixa. */
function natureBoost(nature: number | null | undefined, base: number[]): number {
  if (nature == null) return 0;
  const e = natureEffect(nature);
  if (!e) return 0;
  const main = (base[1] ?? 0) >= (base[3] ?? 0) ? 1 : 3;
  return e.up === main ? 0.4 : e.down === main ? -0.4 : 0;
}

function memberOf(m: MonSnap, idx: Map<number, Line>): Member {
  const fin = finalStage(idx.get(m.speciesId));
  const dmg = m.moves.filter((mv) => mv.category !== 2 && mv.power > 0);
  return {
    name: m.name, power: fin && fin.bst >= sum(m.baseStats) ? stagePower(idx.get(m.speciesId), fin) : sum(m.baseStats) / 100, atk: dmg.map((mv) => mv.type), def: m.types,
    bst: Math.max(fin?.bst ?? 0, sum(m.baseStats)),
    ivSum: m.ivs ? sum(m.ivs) : null, nature: natureBoost(m.nature, m.baseStats),
    noStab: !dmg.some((mv) => m.types.includes(mv.type) && mv.power >= 60), fewMoves: dmg.length < 2, mon: m,
  };
}

/** Força da forma final de um Pokémon, na escala do total de atributos / 100. */
export function linePower(m: MonSnap, lines: StarterInfo[] | null): number {
  const own = sum(m.baseStats) / 100;
  const line = lines ? linesIndex(lines).get(m.speciesId) : undefined, fin = finalStage(line);
  return fin && fin.bst / 100 >= own ? stagePower(line, fin) : own;
}

/** Força de um membro: total da forma final, IVs, natureza e golpes (sem STAB forte ou com menos de 2 golpes de dano perde). */
function power(x: Member): number {
  return x.power + (x.ivSum === null ? 0 : (x.ivSum / 186 - 0.5) * 2) + x.nature - (x.noStab ? 0.6 : 0) - (x.fewMoves ? 0.4 : 0);
}

const uncoveredOf = (ms: Member[]): number[] => uncoveredBy(ms.flatMap((x) => x.atk));

/** Tipos de ataque a que 3 ou mais são fracos e ninguém resiste. */
function sharedOf(ms: Member[]): { type: number; weak: number }[] {
  const out: { type: number; weak: number }[] = [];
  for (let t = 0; t < TYPE_COUNT; t++) {
    const m = ms.map((x) => typeEff(t, x.def));
    const weak = m.filter((v) => v > 1).length;
    if (weak >= 3 && !m.some((v) => v < 1)) out.push({ type: t, weak });
  }
  return out;
}

function teamScore(ms: Member[]): number {
  return ms.reduce((a, x) => a + power(x), 0) - 0.5 * uncoveredOf(ms).length - sharedOf(ms).reduce((a, s) => a + 0.8 * (s.weak - 2), 0);
}

/** O único com Pokérus não sai do time. Qualquer infectado passa o vírus aos vizinhos (trySpreadPokerus): com dois ou mais, todos podem sair. */
const soleCarrier = (party: MonSnap[]): number | null => { const c = party.filter((m) => m.pokerus); return c.length === 1 ? c[0].uid : null; };

type FullTeam = { keep: number | null; ms: Member[]; base: number; late: { r: LateRival; rows: number[][]; base: number; level: number } | null };
const fullTeam = (party: MonSnap[], idx: Map<number, Line>, r: LateRival | null): FullTeam => {
  const ms = party.map((m) => memberOf(m, idx)), rows = r ? party.map((m) => rivalRow(m, r)) : [];
  return { keep: soleCarrier(party), ms, base: teamScore(ms), late: r && { r, rows, base: rivalScore(rows), level: Math.round(sum(party.map((m) => m.level)) / party.length) } };
};
/** Peso medido em lutas simuladas das ondas 190 e 195 com um time cheio e seis candidatos. */
const LATE_WEIGHT = 2;

/** Melhor troca de um time cheio por este candidato; null se nenhuma troca ganha o bastante. */
function bestSwap(cand: Member, { keep, ms, base, late }: FullTeam): Upgrade | null {
  let best: { i: number; gain: number; late: number } | null = null;
  const row = late && cand.base?.length === 6 ? rivalRow(rookie(cand.def, cand.base, late.level, ms[0].mon!), late.r) : null;
  ms.forEach((x0, i) => {
    if (x0.mon!.uid === keep) return;
    const boss = row ? rivalScore(late!.rows.map((x, j) => (j === i ? row : x))) - late!.base : 0;
    const gain = teamScore(ms.map((x, j) => (j === i ? cand : x))) - base + LATE_WEIGHT * boss;
    if (!best || gain > best.gain) best = { i, gain, late: boss };
  });
  const b = best as { i: number; gain: number; late: number } | null;
  if (!b || b.gain < POWER_MIN_GAIN) return null;
  const out = ms[b.i];
  const after = ms.map((x, j) => (j === b.i ? cand : x));
  const u0 = new Set(uncoveredOf(ms)), u1 = new Set(uncoveredOf(after));
  const s0 = new Set(sharedOf(ms).map((s) => s.type)), s1 = new Set(sharedOf(after).map((s) => s.type));
  return {
    out: out.mon!, gain: b.gain,
    why: {
      bst: [cand.bst, out.bst], iv: cand.ivSum !== null && out.ivSum !== null ? [cand.ivSum, out.ivSum] : null,
      covers: [...u0].filter((t) => !u1.has(t)), loses: [...u1].filter((t) => !u0.has(t)),
      fixes: [...s0].filter((t) => !s1.has(t)), adds: [...s1].filter((t) => !s0.has(t)),
      outNoStab: out.noStab, outFewMoves: out.fewMoves, ...(b.late >= 0.2 ? { late: late!.r.at } : {}),
    },
  };
}

/**
 * Daily: sem loja e com cura só a cada 10 ondas, quem é capturado entra com o HP que tem e vale como vida extra.
 * Com vaga serve qualquer um; time cheio só troca quem caiu ou está quase caindo por alguém de nível e força parecidos.
 */
export function dailyBody(foe: MonSnap, party: MonSnap[], lines: StarterInfo[] | null, wave: number): { out: MonSnap | null } | null {
  if (wave % 10 === 0 || foe.level < Math.max(...party.map((m) => m.level)) - 8) return null;
  if (party.length < 6) return { out: null };
  const out = party.filter((m) => !m.pokerus && m.hpFraction < 0.25 && foe.level >= m.level - 3 && linePower(foe, lines) >= linePower(m, lines) - 0.5)
    .sort((a, b) => linePower(a, lines) - linePower(b, lines) || a.hpFraction - b.hpFraction)[0];
  return out ? { out } : null;
}

/** Inimigo visto em batalha contra um time cheio. Ataque do candidato = STAB da forma final (os golpes mudam ao evoluir). */
export function upgradeFor(foe: MonSnap, party: MonSnap[], lines: StarterInfo[], late: LateRival | null = null): Upgrade | null {
  if (party.length < 6) return null;
  const idx = linesIndex(lines);
  const line = idx.get(foe.speciesId);
  if (!line || party.some((m) => (idx.get(m.speciesId)?.root.id ?? m.rootSpeciesId) === line.root.id)) return null;
  const fin = finalStage(line)!;
  return bestSwap({ name: foe.name, power: stagePower(line, fin), atk: fin.types, def: fin.types, bst: fin.bst, ivSum: foe.ivs ? sum(foe.ivs) : null,
    nature: natureBoost(foe.nature, foe.baseStats), noStab: false, fewMoves: false, base: fin.stats }, fullTeam(party, idx, late));
}
