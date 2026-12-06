import { statWeights } from "./rewards";
import { TYPE_CHART, uncoveredTypes } from "./type-chart";
import type { MonSnap, MoveSnap } from "./types";
import { TYPE_LABELS } from "./ui/text";

export type LearnAdvice = {
  mon: string;
  rows: { name: string; value: number; isNew: boolean }[];
  replace: string | null;
  reason: string;
};

/** Golpe novo vale a troca quando rende pelo menos 15% a mais que o pior golpe atual. */
const MARGIN = 1.15;
const STATUS_VALUE = 30;

export function adviseLearn(mon: MonSnap, move: MoveSnap, party: MonSnap[]): LearnAdvice {
  const w = statWeights(mon);
  const others = party.filter((p) => p.uid !== mon.uid);
  const value = (mv: MoveSnap, set: MoveSnap[]): number => {
    if (mv.category === 2) return STATUS_VALUE;
    const power = mv.power > 0 ? mv.power : 60;
    const acc = mv.accuracy < 0 ? 1 : mv.accuracy / 100;
    let v = power * (mon.types.includes(mv.type) ? 1.5 : 1) * (w[mv.category === 0 ? 1 : 3] + 0.25) * acc;
    // Tipo repetido rende menos; cobrir um tipo que o time não acerta super efetivo rende mais.
    if (set.some((o) => o !== mv && o.category !== 2 && o.type === mv.type && o.power >= mv.power)) v *= 0.6;
    const uncovered = uncoveredTypes([...others, { ...mon, moves: set.filter((o) => o !== mv) }]);
    if (uncovered.some((d) => TYPE_CHART[mv.type]?.[d] >= 2)) v *= 1.2;
    return Math.round(v);
  };
  const set = [...mon.moves, move];
  const rows = set.map((mv) => ({ name: mv.name, value: value(mv, set), isNew: mv === move }));
  const current = rows.filter((r) => !r.isNew);
  const worst = current.reduce((a, r) => (r.value < a.value ? r : a), current[0]);
  const fresh = rows.find((r) => r.isNew)!;
  if (!worst || fresh.value < worst.value * MARGIN) {
    return { mon: mon.name, rows, replace: null, reason: `${move.name} não supera os golpes atuais de ${mon.name}.` };
  }
  const type = move.category === 2 ? "" : ` de ${TYPE_LABELS[move.type] ?? "?"}`;
  return { mon: mon.name, rows, replace: worst.name, reason: `Troque ${worst.name} por ${move.name}${type}.` };
}
