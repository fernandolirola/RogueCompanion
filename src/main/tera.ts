import { TYPE_CHART, type TeamAnalysis } from "./type-chart";
import { statWeights } from "./roles";
import type { MonSnap } from "./types";

export type TeraPick = { uid: number; name: string; iconKey: string; iconFrame: string; type: number; current: number | null; offense: number; defense: number[] };

const mult = (types: number[], atk: number) => types.reduce((m, t) => m * (TYPE_CHART[atk]?.[t] ?? 1), 1);
const lg = (x: number) => Math.log2(Math.max(0.25, x));

/**
 * Tera que mais rende para cada membro: ganho de dano (STAB novo +50%, STAB dobrado +33%) pela parte dos golpes
 * daquele tipo, contando o ataque que cada golpe usa, mais a mudança defensiva de virar só esse tipo, com peso extra nas fraquezas em comum do time.
 */
export function bestTera(m: MonSnap, team: TeamAnalysis | null, boss = false): Omit<TeraPick, "uid" | "name" | "iconKey" | "iconFrame" | "current"> {
  const dmg = m.moves.filter((x) => x.category !== 2 && x.power > 0);
  const st = m.stats ?? m.baseStats;
  const use = (x: MonSnap["moves"][number]) => x.cond || x.drawback === "selfKo" ? 0
    : x.power * (x.hits ?? 1) * (x.accuracy > 0 ? x.accuracy / 100 : 1) * (st[x.atkFrom === "def" ? 2 : x.category === 0 ? 1 : 3] ?? 1) * (x.drain || x.dot || x.selfStages?.some((s) => s.stages > 0) ? 1.25 : 1);
  const total = dmg.reduce((a, x) => a + use(x), 0) || 1;
  const w = statWeights(m);
  // Tanque ganha mais com a defesa do que com o dano.
  const tank = Math.max(w[2], w[4]) >= Math.max(w[1], w[3]);
  const shared = team?.shared.map((w) => w.type) ?? [];
  let best = { type: m.types[0] ?? 0, score: -Infinity, offense: 0, defense: [] as number[] };
  // Só tipos que ele já usa (próprios ou de golpes): Tera sem golpe do tipo perde o dano extra.
  const cands = [...new Set([...m.types, ...dmg.map((x) => x.type)])].filter((t) => t >= 0 && t < 18);
  for (const t of cands.length ? cands : [0]) {
    const share = dmg.filter((x) => x.type === t).reduce((a, x) => a + use(x), 0) / total;
    const offense = share * (m.types.includes(t) ? 0.33 : 0.5);
    let def = 0;
    for (let a = 0; a < 18; a++) def += lg(mult(m.types, a)) - lg(TYPE_CHART[a]?.[t] ?? 1);
    const fixes = shared.filter((w) => (TYPE_CHART[w]?.[t] ?? 1) < 1);
    // Eternatus ataca com Dragão, Veneno e Fogo.
    const last = boss ? [15, 3, 9].reduce((a, x) => a - lg(TYPE_CHART[x]?.[t] ?? 1), 0) * 0.12 : 0;
    const score = offense * (tank ? 1.8 : 3) + (def / 18) * (tank ? 1.5 : 0.5) + fixes.length * 0.15 + last;
    if (score > best.score) best = { type: t, score, offense, defense: fixes };
  }
  return { type: best.type, offense: Math.round(best.offense * 100), defense: best.defense };
}

export function teraPicks(party: MonSnap[], team: TeamAnalysis | null, boss = false): TeraPick[] {
  return party.map((m) => ({ uid: m.uid, name: m.name, iconKey: m.iconKey, iconFrame: m.iconFrame, current: m.teraType, ...bestTera(m, team, boss) }));
}
