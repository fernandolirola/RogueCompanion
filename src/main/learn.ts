import { moveTier, tierTip, type MoveTier } from "./movesets";
import { statWeights } from "./rewards";
import { TYPE_CHART, uncoveredTypes } from "./type-chart";
import type { MonSnap, MoveSnap } from "./types";
import { TYPE_LABELS } from "./ui/text";

export type LearnAdvice = {
  mon: string;
  rows: { name: string; value: number; isNew: boolean; tier: MoveTier["tier"]; tierTip: string }[];
  replace: string | null;
  reason: string;
};

/** Golpe novo vale a troca quando o conjunto de 4 rende pelo menos 10% a mais. */
const MARGIN = 1.1;
const STATUS_VALUE = 30;
/** Golpe reserva contra o mesmo alvo quase não soma (imunidade, habilidade que absorve, PP). */
const DUP = 0.1;
/** Escala do ataque para ficar na mesma ordem de um golpe de status (o ataque é uma média por tipo de alvo). */
const OFF_K = 2;
const TYPES = 18;

/** Custo de cada efeito colateral no valor do golpe. */
const DRAWBACK_MULT: Record<NonNullable<MoveSnap["drawback"]>, number> = { selfKo: 0.4, recharge: 0.6, charge: 0.55, selfDrop: 0.85, recoil: 0.9 };
/** Bônus por efeito extra, por ponto de chance: sono e paralisia valem mais que queimadura; recuo só quando age primeiro. */
const EFFECT_VALUE: Record<number, number> = { 1: 0.15, 2: 0.25, 3: 0.4, 4: 0.6, 5: 0.5, 6: 0.35 };

function moveValue(mon: MonSnap, mv: MoveSnap): number {
  const comp = moveTier(mon.speciesId, mv.id).value;
  // Golpe de status vale a nota do PokeRogue para a espécie; os de dano ganham até 40%.
  if (mv.category === 2) return STATUS_VALUE + 90 * comp;
  const w = statWeights(mon);
  const power = mv.power > 0 ? mv.power : 60;
  const acc = mv.accuracy < 0 ? 1 : mv.accuracy / 100;
  const fx = mv.effect ? (mv.effect.chance / 100) * ((mv.effect.status ? EFFECT_VALUE[mv.effect.status] ?? 0.2 : 0) + (mv.effect.flinch ? 0.25 : 0)) : 0;
  const draw = mv.drawback ? DRAWBACK_MULT[mv.drawback] : 1;
  return power * (mon.types.includes(mv.type) ? 1.5 : 1) * (w[mv.category === 0 ? 1 : 3] + 0.25) * acc * (1 + 0.4 * comp) * draw * (1 + fx);
}

/**
 * Valor do conjunto de golpes. Ataque: para cada tipo de alvo conta o golpe que mais machuca ele (com a tabela de tipos),
 * e um reserva de outro tipo quase nada. Assim um segundo golpe do mesmo tipo só soma se for mais forte,
 * e um golpe de outro tipo soma pelos alvos em que ele passa a ser o melhor. Tipos que o resto do time não cobre pesam o dobro.
 * Prioridade e área somam à parte, porque servem mesmo quando outro golpe bate mais forte.
 */
export function setValue(mon: MonSnap, moves: MoveSnap[], others: MonSnap[]): number {
  const dmg = moves.filter((mv) => mv.category !== 2).map((mv) => ({ mv, v: moveValue(mon, mv) }));
  const holes = new Set(uncoveredTypes(others));
  let off = 0, wsum = 0;
  for (let d = 0; d < TYPES; d++) {
    const hits = dmg.map((x) => ({ t: x.mv.type, v: x.v * Math.min(2, TYPE_CHART[x.mv.type]?.[d] ?? 1) })).sort((a, b) => b.v - a.v);
    // Reserva só conta se for de outro tipo: um segundo golpe do mesmo tipo esbarra na mesma resistência.
    const backup = hits.find((h) => h.t !== hits[0]?.t)?.v ?? 0;
    const w = holes.has(d) && others.length ? 2 : 1;
    off += w * ((hits[0]?.v ?? 0) + DUP * backup);
    wsum += w;
  }
  let total = OFF_K * off / wsum;
  const extra = (f: (mv: MoveSnap) => boolean, k: number) => total += k * Math.max(0, ...dmg.filter((x) => f(x.mv)).map((x) => x.v));
  extra((mv) => mv.priority > 0, 0.35);
  extra((mv) => !!mv.spread, 0.15);
  const status = moves.filter((mv) => mv.category === 2).map((mv) => moveValue(mon, mv)).sort((a, b) => b - a);
  return total + status.reduce((a, v, i) => a + v * (i < 2 ? 1 : 0.5), 0);
}

/** Melhor troca para aprender o golpe: qual sai e quanto o conjunto ganha (0 se não vale). */
export function bestSwap(mon: MonSnap, move: MoveSnap, others: MonSnap[]): { drop: MoveSnap | null; gain: number; ratio: number } {
  const now = setValue(mon, mon.moves, others);
  if (mon.moves.some((m) => m.id === move.id)) return { drop: null, gain: 0, ratio: 1 };
  if (mon.moves.length < 4) {
    const v = setValue(mon, [...mon.moves, move], others);
    return { drop: null, gain: v - now, ratio: now > 0 ? v / now : 2 };
  }
  let out: { drop: MoveSnap | null; gain: number; ratio: number } = { drop: null, gain: 0, ratio: 1 };
  for (const d of mon.moves) {
    const v = setValue(mon, [...mon.moves.filter((m) => m !== d), move], others);
    if (v - now > out.gain) out = { drop: d, gain: v - now, ratio: now > 0 ? v / now : 2 };
  }
  return out;
}

export function adviseLearn(mon: MonSnap, move: MoveSnap, party: MonSnap[]): LearnAdvice | null {
  // Com vaga livre o jogo aprende direto, sem perguntar.
  if (mon.moves.length < 4) return null;
  const w = statWeights(mon);
  const others = party.filter((p) => p.uid !== mon.uid);
  const set = [...mon.moves, move];
  // Barra: quanto o conjunto perde sem o golpe. Dois golpes iguais no mesmo papel ficam ambos baixos.
  const all = setValue(mon, set, others);
  const value = (mv: MoveSnap) => Math.max(0, Math.round(all - setValue(mon, set.filter((o) => o !== mv), others)));
  // O tier vem da nota do PokeRogue; a barra usa os atributos deste Pokémon, então avisa quando os dois discordam.
  const special = w[3] > w[1] * 1.3, physical = w[1] > w[3] * 1.3;
  const tierOf = (mv: MoveSnap) => {
    const t = moveTier(mon.speciesId, mv.id);
    const off = (mv.category === 0 && special) || (mv.category === 1 && physical);
    return { tier: t.tier, tierTip: tierTip(t, mon.name) + (off ? `. Seu ${mon.name} bate mais forte com golpes ${special ? "especiais" : "físicos"}, por isso a barra é menor` : "") };
  };
  const rows = set.map((mv) => ({ name: mv.name, value: value(mv), isNew: mv === move, ...tierOf(mv) }));
  const swap = bestSwap(mon, move, others);
  if (!swap.drop || swap.ratio < MARGIN) {
    return { mon: mon.name, rows, replace: null, reason: `${move.name} não melhora os golpes de ${mon.name}.` };
  }
  const type = move.category === 2 ? "" : ` de ${TYPE_LABELS[move.type] ?? "?"}`;
  return { mon: mon.name, rows, replace: swap.drop.name, reason: `Troque ${swap.drop.name} por ${move.name}${type}.` };
}
