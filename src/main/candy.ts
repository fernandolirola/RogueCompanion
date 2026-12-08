// Onde gastar doces: passiva e redução de custo, com as contas de src/data/balance/starters.ts do PokeRogue.
import data from "./data/movesets.json";
import { PASSIVE_UNLOCKED_BIT } from "./constants";
import type { StarterInfo } from "./types";

const strength = (data as unknown as { t: Record<string, number> }).t;
const REDUCTION: readonly (readonly [number, number])[] = [[25, 60], [25, 60], [20, 50], [15, 40], [12, 35], [10, 30], [8, 20], [5, 15], [5, 15], [5, 15]];
const PASSIVE: readonly number[] = [40, 40, 35, 30, 25, 20, 15, 10, 10, 10];

export type CandyRow = { speciesId: number; name: string; iconKey?: string; iconFrame?: string; candyCount: number; passiveAttr: number; valueReduction?: number; cost: number | null };
export type CandyPick = { id: number; name: string; iconKey: string; iconFrame: string; kind: "passive" | "cost"; have: number; need: number; power: number };

/** Ações de doce prontas ou perto (80%+), dos starters mais fortes primeiro (força Smogon da forma final, senão total de atributos). */
export function candyPlan(rows: CandyRow[], lines: StarterInfo[] | null): CandyPick[] {
  const byId = new Map((lines ?? []).map((l) => [l.id, l]));
  const power = (id: number) => {
    const l = byId.get(id);
    const ids = l ? [l.id, ...l.evos.map((e) => e.id)] : [id];
    const t = Math.max(0, ...ids.map((x) => strength[String(x)] ?? 0));
    const bst = l ? Math.max(l.bst, ...l.evos.map((e) => e.bst)) : 0;
    return t || bst / 8;
  };
  const out: CandyPick[] = [];
  for (const r of rows) {
    const red = r.valueReduction ?? 0;
    // O custo da lista já desconta as reduções; o custo base (que decide os preços) é o de antes.
    const base = Math.min(10, Math.max(1, (r.cost ?? 1) + red));
    const p = power(r.speciesId);
    const add = (kind: CandyPick["kind"], need: number) => {
      if (r.candyCount >= need * 0.8) out.push({ id: r.speciesId, name: r.name, iconKey: r.iconKey ?? "", iconFrame: r.iconFrame ?? "", kind, have: r.candyCount, need, power: p });
    };
    if (!(r.passiveAttr & PASSIVE_UNLOCKED_BIT)) add("passive", PASSIVE[base - 1]);
    else if (red < 2) add("cost", REDUCTION[base - 1][red]);
  }
  return out.sort((a, b) => Number(b.have >= b.need) - Number(a.have >= a.need) || b.power - a.power).slice(0, 8);
}
