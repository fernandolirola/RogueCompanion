// Encontro GTS: nota de cada oferta pelo que entra no time menos o que sai.
import { tx } from "./i18n";
import { linePower, teamFit } from "./catch-suggest";
import { teamPower } from "./moveset";
import type { DexCompare } from "./dex-compare";
import { analyzeTeam } from "./type-chart";
import type { GtsGroup, MonSnap, StarterInfo } from "./types";

export type GtsOffer = {
  mon: MonSnap; score: number; best: boolean;
  finalName: string; finalBst: number; ivSum: number | null;
  fit: string | null; strongFit: boolean; reasons: string[]; natureVerdict: string | null;
};
export type GtsRow = { mine: MonSnap; mineBst: number; offers: GtsOffer[]; keep: boolean; carry: boolean };

function finalOf(id: number, lines: StarterInfo[] | null, fallback: MonSnap): { name: string; bst: number } {
  const l = lines?.find((x) => x.id === id || x.evos.some((e) => e.id === id));
  const own = fallback.baseStats.reduce((a, x) => a + x, 0);
  if (!l) return { name: fallback.name, bst: own };
  const all = [{ name: l.name, bst: l.bst }, ...l.evos].filter((x) => x.bst >= own);
  return all.reduce((a, b) => (b.bst > a.bst ? b : a), { name: fallback.name, bst: own });
}

export function rankGts(groups: GtsGroup[], party: MonSnap[], lines: StarterInfo[] | null, dex: (m: MonSnap) => DexCompare | null,
  eff: (def: MonSnap, type: number) => number, labels: (t: number[]) => string): GtsRow[] {
  const power = teamPower(party);
  const rows = groups.map((g): GtsRow => {
    // Quem carrega o time só sai por uma troca muito melhor.
    const carry = party.length > 1 && power.get(g.mine.uid) === 1;
    const rest = party.filter((p) => p.uid !== g.mine.uid);
    const team = rest.length ? analyzeTeam(rest, eff) : null;
    const mineFinal = finalOf(g.mine.speciesId, lines, g.mine);
    const offers = g.offers.map((o): GtsOffer => {
      const fin = finalOf(o.speciesId, lines, o);
      const ivSum = o.ivs ? o.ivs.reduce((a, v) => a + v, 0) : null;
      const cmp = dex(o);
      const f = team && lines ? teamFit(o.speciesId, rest, team, lines) : null;
      const fit = f ? [f.covers.length ? tx`cobre ${labels(f.covers)}` : "", f.resists.length ? tx`resiste a ${labels(f.resists)}` : ""].filter(Boolean).join(", ") : null;
      const verdict = cmp?.nature?.rank.verdict ?? null;
      const score = (linePower(o, lines) - linePower(g.mine, lines)) * 1.5 - (carry ? 2 : 0)
        + (f ? Math.min(2.5, f.fit * 0.25) : 0)
        + (ivSum !== null ? (ivSum / 186 - 0.5) * 2 : 0)
        + (verdict === "boa" ? 0.5 : verdict === "ruim" ? -0.5 : 0)
        + (cmp?.newSpecies ? 1.5 : 0) + (o.shiny ? 2 : 0) + Math.min(2, (cmp?.reasons.length ?? 0) * 0.4);
      return { mon: o, score, best: false, finalName: fin.name, finalBst: fin.bst, ivSum, fit, strongFit: !!f && f.fit >= 4, reasons: cmp?.reasons ?? [], natureVerdict: verdict };
    }).sort((a, b) => b.score - a.score);
    return { mine: g.mine, mineBst: mineFinal.bst, offers, carry, keep: !offers.some((o) => o.score > 0) };
  });
  const top = rows.flatMap((r) => r.offers).reduce<GtsOffer | null>((a, b) => (!a || b.score > a.score ? b : a), null);
  if (top && top.score > 0) top.best = true;
  return rows;
}
