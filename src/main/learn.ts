import { moveTier, tierTip, type MoveTier } from "./movesets";
import { MIN_GAIN, prepare, setScore, whyDrop, whyMove, type RunCtx, type SetSim } from "./moveset";
import type { MonSnap, MoveSnap } from "./types";

export type LearnAdvice = {
  mon: string;
  rows: { name: string; value: number; isNew: boolean; tier: MoveTier["tier"]; tierTip: string }[];
  replace: string | null;
  reason: string;
};

export type Swap = { drop: MoveSnap | null; gain: number; why: string; whyOut: string };

/** Melhor troca para aprender o golpe: qual sai e quantos pontos (0 a 100) o conjunto ganha; gain 0 se não vale. */
export function bestSwap(mon: MonSnap, move: MoveSnap, others: MonSnap[], ctx: RunCtx = {}, sim: SetSim = prepare(mon, others, ctx)): Swap {
  const none: Swap = { drop: null, gain: 0, why: "", whyOut: "" };
  if (mon.moves.some((m) => m.id === move.id)) return none;
  const now = setScore(sim, mon.moves);
  if (mon.moves.length < 4) {
    const set = [...mon.moves, move];
    return { drop: null, gain: Math.max(0, setScore(sim, set) - now), why: whyMove(sim, move, set), whyOut: "" };
  }
  let out = none;
  for (const d of mon.moves) {
    const set = mon.moves.map((m) => (m === d ? move : m));
    const gain = setScore(sim, set) - now;
    if (gain > out.gain + 1e-9) out = { drop: d, gain, why: whyMove(sim, move, set), whyOut: whyDrop(sim, d, set) };
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function adviseLearn(mon: MonSnap, move: MoveSnap, party: MonSnap[], ctx: RunCtx = {}): LearnAdvice | null {
  // Com vaga livre o jogo aprende direto, sem perguntar.
  if (mon.moves.length < 4) return null;
  const others = party.filter((p) => p.uid !== mon.uid);
  const sim = prepare(mon, others, ctx);
  const set = [...mon.moves, move];
  // Barra: quanto o conjunto perde sem o golpe. Dois golpes iguais no mesmo papel ficam ambos baixos.
  const all = setScore(sim, set);
  const rows = set.map((mv) => {
    const t = moveTier(mon.speciesId, mv.id);
    return { name: mv.name, value: Math.max(0, Math.round((all - setScore(sim, set.filter((o) => o !== mv))) * 10)), isNew: mv === move, tier: t.tier, tierTip: tierTip(t, mon.name) };
  });
  const swap = bestSwap(mon, move, others, ctx, sim);
  // Ganho menor que isso é ruído da simulação.
  if (!swap.drop || swap.gain < MIN_GAIN) {
    return { mon: mon.name, rows, replace: null, reason: `${move.name} não melhora os golpes de ${mon.name}.` };
  }
  return { mon: mon.name, rows, replace: swap.drop.name, reason: `${move.name}: ${swap.why}. ${swap.drop.name}: ${swap.whyOut}.` };
}
