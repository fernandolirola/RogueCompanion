import { TYPE_CHART, type TeamAnalysis } from "./type-chart";
import type { MonSnap } from "./types";

export type TeraPick = { uid: number; name: string; iconKey: string; iconFrame: string; type: number; current: number | null; offense: number; defense: number[] };

const mult = (types: number[], atk: number) => types.reduce((m, t) => m * (TYPE_CHART[atk]?.[t] ?? 1), 1);
const lg = (x: number) => Math.log2(Math.max(0.25, x));

/**
 * Tera que mais rende para cada membro: ganho de dano (STAB novo +50%, STAB dobrado +33%) pela parte dos golpes
 * daquele tipo, mais a mudança defensiva de virar só esse tipo, com peso extra nas fraquezas em comum do time.
 */
export function bestTera(m: MonSnap, team: TeamAnalysis | null): Omit<TeraPick, "uid" | "name" | "iconKey" | "iconFrame" | "current"> {
  const dmg = m.moves.filter((x) => x.category !== 2 && x.power > 0);
  const total = dmg.reduce((a, x) => a + x.power, 0) || 1;
  const shared = team?.shared.map((w) => w.type) ?? [];
  let best = { type: m.types[0] ?? 0, score: -Infinity, offense: 0, defense: [] as number[] };
  // Só tipos que ele já usa (próprios ou de golpes): Tera sem golpe do tipo perde o dano extra.
  const cands = [...new Set([...m.types, ...dmg.map((x) => x.type)])].filter((t) => t >= 0 && t < 18);
  for (const t of cands.length ? cands : [0]) {
    const share = dmg.filter((x) => x.type === t).reduce((a, x) => a + x.power, 0) / total;
    const offense = share * (m.types.includes(t) ? 0.33 : 0.5);
    let def = 0;
    for (let a = 0; a < 18; a++) def += lg(mult(m.types, a)) - lg(TYPE_CHART[a]?.[t] ?? 1);
    const fixes = shared.filter((w) => (TYPE_CHART[w]?.[t] ?? 1) < 1);
    const score = offense * 3 + (def / 18) * 0.5 + fixes.length * 0.15;
    if (score > best.score) best = { type: t, score, offense, defense: fixes };
  }
  return { type: best.type, offense: Math.round(best.offense * 100), defense: best.defense };
}

export function teraPicks(party: MonSnap[], team: TeamAnalysis | null): TeraPick[] {
  return party.map((m) => ({ uid: m.uid, name: m.name, iconKey: m.iconKey, iconFrame: m.iconFrame, current: m.teraType, ...bestTera(m, team) }));
}
