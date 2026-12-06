import { averagedStats, effectiveStat } from "./damage";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

export type DmgFn = (attacker: MonSnap, target: MonSnap, move: MoveSnap) => number;
export type EffFn = (def: MonSnap, type: number, atk: MonSnap) => number;

export type MovePick =
  | { attackerUid: number; moveName: string; targetUid: number; targetName: string; effectiveness: number; damagePct: number; kos: boolean; actsFirst: boolean; variable: boolean }
  | { attackerUid: number; none: true };

export type Risk = { uid: number; byType: { type: number; mult: number } | null; byMove: { name: string; mult: number; pct: number } | null };

/** Troca sugerida quando o melhor do banco leva pelo menos isso a menos, em pontos percentuais. */
const SWITCH_MARGIN_PCT = 25;

const MIN_ROLL = 0.85;

const damaging = (m: MoveSnap) => m.category !== 2;

function maxHpOf(m: MonSnap): number {
  return Number.isFinite(m.maxHp) && m.maxHp > 0 ? m.maxHp : averagedStats(m.baseStats, m.level)[0] ?? 1;
}

function currentHpOf(m: MonSnap): number {
  return Number.isFinite(m.hp) ? m.hp : maxHpOf(m) * m.hpFraction;
}

const pct = (dmg: number, target: MonSnap) => Math.min(100, Math.round((dmg / maxHpOf(target)) * 100));
const accFor = (m: MoveSnap) => (m.accuracy < 0 ? 101 : m.accuracy); // -1 = nunca erra

export function recommend(b: BattleSnap, dmg: DmgFn, eff: EffFn): MovePick[] {
  return b.player.map((me): MovePick => {
    type Opt = { move: MoveSnap; target: MonSnap; d: number; kos: boolean; expected: number };
    const opts: Opt[] = [];
    for (const move of me.moves.filter(damaging)) {
      for (const target of b.enemy) {
        const d = dmg(me, target, move);
        if (d <= 0) continue;
        opts.push({ move, target, d, kos: d >= currentHpOf(target), expected: (d * Math.min(100, accFor(move))) / 100 / maxHpOf(target) });
      }
    }
    if (!opts.length) return { attackerUid: me.uid, none: true };
    const kos = opts.filter((o) => o.kos);
    // "kos" usa a rolagem máxima: entre eles vale a chance real de nocautear (rolagem 85-100%) vezes a precisão.
    const koValue = (o: Opt) => {
      const hp = currentHpOf(o.target);
      const p = o.d * MIN_ROLL >= hp ? 1 : (o.d - hp) / (o.d * (1 - MIN_ROLL));
      return (Math.min(100, accFor(o.move)) / 100) * Math.max(0, Math.min(1, p));
    };
    const best = kos.length
      ? kos.sort((x, y) => koValue(y) - koValue(x) || y.move.priority - x.move.priority || y.d - x.d)[0]
      : opts.sort((x, y) => y.expected - x.expected)[0];
    const actsFirst = best.move.priority !== 0 ? best.move.priority > 0 : effectiveStat(me, 5) > effectiveStat(best.target, 5);
    return {
      attackerUid: me.uid, moveName: best.move.name, targetUid: best.target.uid, targetName: best.target.name,
      effectiveness: eff(best.target, best.move.type, me), damagePct: pct(best.d, best.target), kos: best.kos, actsFirst, variable: !!best.move.variable,
    };
  });
}

function riskFor(p: MonSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn): Risk {
  let byType: Risk["byType"] = null;
  let byMove: Risk["byMove"] = null;
  for (const foe of b.enemy) {
    for (const t of foe.types) {
      const mult = eff(p, t, foe);
      if (!byType || mult > byType.mult) byType = { type: t, mult };
    }
    for (const m of foe.moves.filter(damaging)) {
      const p2 = pct(dmg(foe, p, m), p);
      if (!byMove || p2 > byMove.pct) byMove = { name: m.name, mult: eff(p, m.type, foe), pct: p2 };
    }
  }
  return { uid: p.uid, byType, byMove };
}

export function risks(b: BattleSnap, dmg: DmgFn, eff: EffFn): Risk[] {
  return [...b.player, ...b.bench].map((p) => riskFor(p, b, dmg, eff));
}

export function suggestSwitch(b: BattleSnap, dmg: DmgFn, eff: EffFn): { uid: number; name: string; worstPct: number } | null {
  if (!b.bench.length || !b.player.length) return null;
  const worst = (p: MonSnap) => riskFor(p, b, dmg, eff).byMove?.pct ?? null;
  const activeWorst = Math.max(...b.player.map((p) => worst(p) ?? -Infinity));
  if (!Number.isFinite(activeWorst)) return null;
  let best: { uid: number; name: string; worstPct: number } | null = null;
  for (const p of b.bench) {
    const w = worst(p);
    if (w !== null && (!best || w < best.worstPct)) best = { uid: p.uid, name: p.name, worstPct: w };
  }
  return best && activeWorst - best.worstPct >= SWITCH_MARGIN_PCT ? best : null;
}
