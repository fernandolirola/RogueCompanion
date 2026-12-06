import { averagedStats, effectiveStat } from "./damage";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

export type DmgFn = (attacker: MonSnap, target: MonSnap, move: MoveSnap) => number;
export type EffFn = (def: MonSnap, type: number, atk: MonSnap) => number;

/** text: rótulo curto no cartão; tip: explicação completa na dica. */
export type Plan = { moveName: string; kind: "boost" | "status" | "heal"; text: string; tip: string };
export type PowerSwitch = { uid: number; name: string; moveName: string; targetName: string; turns: number; now: number };

export type MovePick =
  | { attackerUid: number; moveName: string; targetUid: number; targetName: string; effectiveness: number; damagePct: number; kos: boolean; actsFirst: boolean; variable: boolean;
      koChance: number; turns: number; hits?: number; drawback?: MoveSnap["drawback"];
      ppLeft?: number; alt?: { moveName: string; targetName: string; damagePct: number }; plan?: Plan; power?: PowerSwitch }
  | { attackerUid: number; none: true; plan?: Plan };

export type Risk = { uid: number; byType: { type: number; mult: number } | null; byMove: { name: string; mult: number; pct: number } | null };

/** Troca sugerida quando o melhor do banco leva pelo menos isso a menos, em pontos percentuais. */
const SWITCH_MARGIN_PCT = 25;

const MIN_ROLL = 0.85;
const ROLLS = Array.from({ length: 16 }, (_, i) => (85 + i) / 100);
/** Usos simulados exatamente; acima disso a média basta. */
const MAX_USES = 6;

const damaging = (m: MoveSnap) => m.category !== 2;

function maxHpOf(m: MonSnap): number {
  return Number.isFinite(m.maxHp) && m.maxHp > 0 ? m.maxHp : averagedStats(m.baseStats, m.level)[0] ?? 1;
}

function currentHpOf(m: MonSnap): number {
  return Number.isFinite(m.hp) ? m.hp : maxHpOf(m) * m.hpFraction;
}

/** HP até o próximo marco: o nocaute ou, num chefe com escudo, o próximo escudo (o dano para nele). */
function hpGoal(m: MonSnap): number {
  const cur = currentHpOf(m);
  if (!m.boss || m.boss.index <= 0) return cur;
  return Math.max(1, cur - maxHpOf(m) * (m.boss.index / m.boss.segments));
}

const pct = (dmg: number, target: MonSnap) => Math.min(100, Math.round((dmg / maxHpOf(target)) * 100));

const stageMult = (s: number) => (s >= 0 ? (3 + Math.min(s, 6)) / 3 : 3 / (3 + Math.min(-s, 6)));

/** Precisão real: golpe, estágio de precisão do atacante contra evasão do alvo (statStages 5 e 6). */
function hitChance(me: MonSnap, target: MonSnap, m: MoveSnap): number {
  if (m.accuracy < 0) return 1;
  const st = (me.statStages[5] ?? 0) - (target.statStages[6] ?? 0);
  return Math.min(1, (m.accuracy / 100) * stageMult(st));
}

/** Chance de ter derrubado hp depois de k usos, cada um com dano máximo d e rolagem 85-100%. */
function koByUses(d: number, hp: number): number[] {
  const out: number[] = [];
  let dist = new Map<number, number>([[0, 1]]);
  for (let k = 1; k <= MAX_USES; k++) {
    const next = new Map<number, number>();
    for (const [sum, p] of dist) for (const r of ROLLS) {
      const v = Math.min(hp, sum + Math.floor(d * r));
      next.set(v, (next.get(v) ?? 0) + p / ROLLS.length);
    }
    dist = next;
    out.push(dist.get(hp) ?? 0);
  }
  return out;
}

/** Usos esperados até o marco, sem contar erros. */
function expectedUses(d: number, hp: number): { uses: number; ko1: number } {
  if (d <= 0) return { uses: Infinity, ko1: 0 };
  if (hp / (d * MIN_ROLL) > MAX_USES) return { uses: hp / (d * 0.925) + 0.5, ko1: 0 };
  const ko = koByUses(d, hp);
  let uses = 1;
  for (const p of ko) uses += 1 - p;
  return { uses, ko1: ko[0] };
}

type Opt = { move: MoveSnap; target: MonSnap; d: number; ko1: number; turns: number; expected: number };

/** Turnos esperados para o marco, já com erros e com o custo de cada efeito colateral. */
function evaluate(me: MonSnap, target: MonSnap, move: MoveSnap, b: BattleSnap, dmg: DmgFn, scale = 1): Opt | null {
  const perHit = dmg(me, target, move) * scale;
  if (perHit <= 0) return null;
  const d = perHit * (move.hits ?? 1);
  const acc = hitChance(me, target, move);
  const { uses, ko1 } = expectedUses(d, hpGoal(target));
  let turns = uses / acc;
  let ko = ko1 * acc;
  switch (move.drawback) {
    case "charge": turns *= 2; ko = 0; break;
    case "recharge": turns += uses - 1 + 0.5; break;
    case "selfKo": turns += 5; break;
    case "selfDrop": turns += 0.3 * (uses - 1) + 0.2; break;
    case "recoil": turns += 0.15; break;
  }
  if (move.spread && b.enemy.length > 1) {
    const other = b.enemy.find((f) => f.uid !== target.uid);
    if (other) turns -= 0.35 * Math.min(1, (dmg(me, other, move) * scale * (move.hits ?? 1) * 0.925) / Math.max(1, hpGoal(other)));
  }
  if (move.spread === "all") {
    const ally = b.player.find((p) => p.uid !== me.uid);
    if (ally) turns += 0.6 * Math.min(1, (dmg(me, ally, move) * (move.hits ?? 1) * 0.925) / Math.max(1, currentHpOf(ally)));
  }
  return { move, target, d, ko1: ko, turns, expected: (d * acc) / maxHpOf(target) };
}

function speedOf(m: MonSnap): number {
  return effectiveStat(m, 5) * (m.statusEffect === 3 ? 0.5 : 1);
}

const better = (x: Opt, y: Opt) => {
  const dt = Math.round(x.turns * 20) - Math.round(y.turns * 20);
  return dt || y.ko1 - x.ko1 || y.move.priority - x.move.priority || y.d - x.d;
};

function bestFor(me: MonSnap, b: BattleSnap, dmg: DmgFn, skip: Set<number> = new Set(), scale = 1): { opts: Opt[]; best: Opt | null } {
  const opts: Opt[] = [];
  for (const move of me.moves.filter((m) => damaging(m) && m.ppLeft !== 0)) {
    for (const target of b.enemy) {
      const o = evaluate(me, target, move, b, dmg, scale);
      if (o) opts.push(o);
    }
  }
  const pool = opts.filter((o) => !skip.has(o.target.uid));
  const best = [...(pool.length ? pool : opts)].sort(better)[0] ?? null;
  return { opts, best };
}

const STATUS_PT = ["", "envenenado", "envenenado gravemente", "paralisado", "dormindo", "congelado", "queimado"];
const BOOST_PT = ["HP", "Atk", "Def", "SpA", "SpD", "Spe", "Prec", "Esq"];

/** Golpe de status que rende mais que atacar agora: cura, melhora de atributo ou status no alvo. */
function planFor(me: MonSnap, best: Opt | null, b: BattleSnap, dmg: DmgFn, eff: EffFn): Plan | undefined {
  const worst = riskFor(me, b, dmg, eff).byMove?.pct ?? null;
  if (worst === null) return undefined;
  const hpPct = me.hpFraction * 100;
  if (best && best.ko1 >= 0.9) return undefined;
  const status = me.moves.filter((m) => m.category === 2 && m.ppLeft !== 0);
  const heal = status.find((m) => m.heal);
  if (heal && hpPct <= 50 && worst < heal.heal! * 100) {
    return { moveName: heal.name, kind: "heal", text: `+${Math.round(heal.heal! * 100)}% HP`, tip: `Cura ${Math.round(heal.heal! * 100)}% e ele tira até ${worst}%` };
  }
  const hitsTaken = Math.floor((hpPct - 1) / Math.max(1, worst));
  if (best && hitsTaken >= 2) {
    const stat = best.move.category === 0 ? 1 : 3;
    for (const m of status.filter((x) => x.boost?.stats.includes(stat))) {
      const cur = me.statStages[stat - 1] ?? 0;
      const up = Math.min(6, cur + m.boost!.stages);
      if (up === cur) continue;
      const atkMult = (x: number) => (x >= 0 ? (2 + x) / 2 : 2 / (2 - x));
      const ratio = atkMult(up) / atkMult(cur);
      const after = evaluate(me, best.target, best.move, b, dmg, ratio);
      if (after && after.turns + 1 < best.turns - 0.2 && hitsTaken >= Math.ceil(after.turns) + 1) {
        return { moveName: m.name, kind: "boost", text: `+${m.boost!.stages} ${BOOST_PT[stat]}, ${shortTurns(after.turns + 1)} vs ${shortTurns(best.turns)}`,
          tip: `+${m.boost!.stages} ${BOOST_PT[stat]}, depois ${best.move.name} em ${fmtTurns(after.turns)}. Contando este turno: ${fmtTurns(after.turns + 1)}, contra ${fmtTurns(best.turns)} atacando já` };
      }
    }
  }
  const target = best?.target ?? b.enemy[0];
  if (target && !target.statusEffect && (!best || best.turns >= 2.5) && hitsTaken >= 2) {
    const immune = (e: number) => (e === 1 || e === 2 ? target.types.some((t) => t === 3 || t === 8) : e === 6 ? target.types.includes(9) : e === 3 ? target.types.includes(12) : false);
    const m = status.find((x) => x.inflict && !immune(x.inflict) && eff(target, x.type, me) > 0 && hitChance(me, target, x) >= 0.75);
    if (m) {
      const why = m.inflict === 4 ? "perde turnos" : m.inflict === 3 ? "anda mais devagar e às vezes perde o turno" : m.inflict === 6 ? "perde HP todo turno e bate mais fraco" : "perde HP todo turno numa luta longa";
      const catchable = target.catchable !== false && (m.inflict === 4 || m.inflict === 3 || m.inflict === 5);
      return { moveName: m.name, kind: "status", text: STATUS_SHORT[m.inflict!] ?? "", tip: `${target.name} fica ${STATUS_PT[m.inflict!]} e ${why}${catchable ? "; também ajuda a capturar" : ""}` };
    }
  }
  return undefined;
}

const STATUS_SHORT = ["", "envenena", "envenena", "paralisa", "faz dormir", "congela", "queima"];
const shortTurns = (t: number) => `${Math.max(1, Math.round(t))}t`;
const fmtTurns = (t: number) => { const n = Math.max(1, Math.round(t)); return `${n} ${n === 1 ? "turno" : "turnos"}`; };

/** Alguém do banco nocauteia bem mais rápido, mesmo gastando o turno da troca e levando o golpe de entrada. */
function powerSwitch(me: MonSnap, best: Opt, b: BattleSnap, dmg: DmgFn, eff: EffFn, used: Set<number>): PowerSwitch | undefined {
  if (best.turns < 2.5) return undefined;
  let pick: PowerSwitch | undefined;
  for (const bm of b.bench) {
    if (used.has(bm.uid) || bm.hpFraction <= 0) continue;
    const r = bestFor(bm, { ...b, player: [bm] }, dmg).best;
    if (!r || r.target.uid !== best.target.uid) continue;
    const worst = riskFor(bm, b, dmg, eff).byMove?.pct;
    if (worst === undefined || bm.hpFraction * 100 <= worst * (Math.ceil(r.turns) + 1)) continue;
    const total = r.turns + 1;
    if (total <= best.turns - 1 && (!pick || total < pick.turns)) pick = { uid: bm.uid, name: bm.name, moveName: r.move.name, targetName: r.target.name, turns: total, now: best.turns };
  }
  if (pick) used.add(pick.uid);
  return pick;
}

export function recommend(b: BattleSnap, dmg: DmgFn, eff: EffFn): MovePick[] {
  // Na dupla, quem joga depois não mira num alvo que o parceiro quase certamente derruba.
  const doomed = new Set<number>();
  const usedBench = new Set<number>();
  return b.player.map((me): MovePick => {
    const { opts, best } = bestFor(me, b, dmg, doomed);
    const plan = planFor(me, best, b, dmg, eff);
    if (!best) return { attackerUid: me.uid, none: true, plan };
    if (best.ko1 >= 0.9 && b.enemy.length > 1) doomed.add(best.target.uid);
    const alt = [...opts].sort((x, y) => y.expected - x.expected).find((o) => o.move.id !== best.move.id);
    const actsFirst = best.move.priority !== 0 ? best.move.priority > 0 : speedOf(me) > speedOf(best.target);
    return {
      attackerUid: me.uid, moveName: best.move.name, targetUid: best.target.uid, targetName: best.target.name,
      effectiveness: eff(best.target, best.move.type, me), damagePct: pct(best.d, best.target), kos: best.ko1 > 0 && !(best.target.boss && best.target.boss.index > 0),
      koChance: best.ko1, turns: best.turns, hits: best.move.hits, drawback: best.move.drawback, actsFirst, variable: !!best.move.variable,
      ppLeft: best.move.ppLeft, alt: alt ? { moveName: alt.move.name, targetName: alt.target.name, damagePct: pct(alt.d, alt.target) } : undefined,
      plan, power: powerSwitch(me, best, b, dmg, eff, usedBench),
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
