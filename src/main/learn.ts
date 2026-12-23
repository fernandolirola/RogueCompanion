import { tx } from "./i18n";
import { moveTier, tierTip, type MoveTier } from "./movesets";
import { DELAYED } from "./move-facts";
import { EVO_GAIN, canEvolveWith, evoOf, evoWhen } from "./evo-moves";
import { MIN_GAIN, prepare, setScore, whyDrop, whyMove, type RunCtx, type SetSim } from "./moveset";
import type { MonSnap, MoveSnap } from "./types";

export type LearnAdvice = {
  mon: string;
  rows: { name: string; value: number; isNew: boolean; evo?: boolean; tier: MoveTier["tier"]; tierTip: string }[];
  replace: string | null;
  reason: string;
  /** Golpe que a evolução exige: o que entra ou o que não pode sair. */
  evo?: string;
};

export type Swap = { drop: MoveSnap | null; gain: number; why: string; whyOut: string };

/** Melhor troca para aprender o golpe: qual sai e quantos pontos (0 a 100) o conjunto ganha; gain 0 se não vale. */
export function bestSwap(mon: MonSnap, move: MoveSnap, others: MonSnap[], ctx: RunCtx = {}, sim: SetSim = prepare(mon, others, ctx)): Swap {
  const none: Swap = { drop: null, gain: 0, why: "", whyOut: "" };
  if (mon.moves.some((m) => m.id === move.id)) return none;
  const now = setScore(sim, mon.moves);
  const can = canEvolveWith(mon, mon.moves), unlocks = !can && !!evoOf(mon, move);
  const forEvo = tx`precisa dele para virar ${evoWhen(mon, move)}`;
  if (mon.moves.length < 4) {
    const set = [...mon.moves, move];
    const gain = Math.max(0, setScore(sim, set) - now);
    return { drop: null, gain: gain + (unlocks ? EVO_GAIN : 0), why: unlocks ? forEvo : whyMove(sim, move, set), whyOut: "" };
  }
  let out = none, top = unlocks ? -Infinity : 0;
  for (const d of mon.moves) {
    const set = mon.moves.map((m) => (m === d ? move : m));
    if (can && !canEvolveWith(mon, set)) continue;
    const gain = setScore(sim, set) - now;
    if (gain <= top + 1e-9) continue;
    top = gain;
    // O golpe da evolução entra mesmo perdendo força: sai o que faz menos falta.
    out = { drop: d, gain: unlocks ? Math.max(0, gain) + EVO_GAIN : gain, why: unlocks ? forEvo : whyMove(sim, move, set), whyOut: whyDrop(sim, d, set) };
  }
  return out;
}

/** Quanto a simulação pode discordar de um golpe claramente mais forte (o recuo de Bite, por exemplo). */
const SLACK = 0.3;

/** Mesmo golpe, mais forte: tipo, categoria e atributo iguais, 10% a mais de poder com a precisão, sem custo nem condição nova. */
function outclasses(a: MoveSnap, b: MoveSnap): boolean {
  const val = (m: MoveSnap) => m.power * (m.hits ?? 1) * (m.accuracy < 0 ? 1 : m.accuracy / 100);
  const plain = (m: MoveSnap) => m.category !== 2 && m.power > 0 && !m.scale && !m.cond && !m.variable && !DELAYED.includes(m.id);
  return plain(a) && plain(b) && a.type === b.type && a.category === b.category && a.atkFrom === b.atkFrom && val(a) >= 1.1 * val(b)
    && (!a.drawback || a.drawback === b.drawback) && a.priority >= b.priority && (a.spread !== "all" || b.spread === "all");
}

/** O golpe do conjunto que o novo supera direto, quando trocar não custa nada na simulação. */
function directSwap(sim: SetSim, mon: MonSnap, move: MoveSnap): Swap | null {
  const now = setScore(sim, mon.moves);
  let out: Swap | null = null;
  for (const d of mon.moves.filter((m) => outclasses(move, m))) {
    const set = mon.moves.map((m) => (m === d ? move : m));
    if (canEvolveWith(mon, mon.moves) ? !canEvolveWith(mon, set) : evoOf(mon, move)) continue;
    const gain = setScore(sim, set) - now;
    if (gain >= -SLACK && (!out || gain > out.gain)) out = { drop: d, gain, why: whyMove(sim, move, set), whyOut: tx("mesmo tipo, com menos poder") };
  }
  return out;
}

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
    return { name: mv.name, value: Math.max(0, Math.round((all - setScore(sim, set.filter((o) => o !== mv))) * 10)), isNew: mv === move, ...(evoOf(mon, mv) ? { evo: true } : {}), tier: t.tier, tierTip: tierTip(t, mon.name) };
  });
  const keep = mon.moves.find((m) => evoOf(mon, m)), key = keep ?? (evoOf(mon, move) ? move : undefined);
  const evo = key && { evo: tx`${keep ? tx("Fique com") : tx("Aprenda")} ${key.name}: precisa dele para virar ${evoWhen(mon, key)}` };
  const best = bestSwap(mon, move, others, ctx, sim), direct = directSwap(sim, mon, move);
  // Com ganhos parecidos sai a versão mais fraca do mesmo golpe, e os outros tipos ficam.
  const swap = direct && (best.gain < MIN_GAIN || direct.gain >= best.gain - SLACK) ? direct : best;
  // Fora isso, ganho menor que MIN_GAIN é ruído da simulação.
  if (!swap.drop || (swap !== direct && swap.gain < MIN_GAIN)) {
    return { mon: mon.name, rows, replace: null, reason: tx`${move.name} não melhora os golpes de ${mon.name}.`, ...evo };
  }
  return { mon: mon.name, rows, replace: swap.drop.name, reason: `${move.name}: ${swap.why}. ${swap.drop.name}: ${swap.whyOut}.`, ...evo };
}
