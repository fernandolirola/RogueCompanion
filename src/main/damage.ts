// Dano real (função do jogo, via adaptador) e estimado (fórmula do jogo com valores médios).
// Fórmulas de src/field/pokemon.ts: calculateStats (linha 1579) e getBaseDamage (linha 3600).
import { SIMULATED_ROLL } from "./constants";
import type { MonSnap, MoveSnap } from "./types";

const AVG_IV = 15;
const ROLL = SIMULATED_ROLL === "max" ? 1 : 0.85;
/** Poder usado na estimativa para golpes sem poder fixo: a fórmula real depende de valores escondidos (velocidade, peso). */
export const VARIABLE_POWER_GUESS = 60;

export function averagedStats(baseStats: number[], level: number): number[] {
  return baseStats.map((b, i) => {
    const v = Math.floor((2 * b + AVG_IV) * level * 0.01);
    return i === 0 ? v + level + 10 : v + 5;
  });
}

function stageMultiplier(stage: number): number {
  return stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage);
}

/** stat: índice do enum Stat (1 ATK, 2 DEF, 3 SPATK, 4 SPDEF, 5 SPD). statStages começa em ATK. */
export function effectiveStat(m: MonSnap, stat: number): number {
  const stats = m.stats ?? averagedStats(m.baseStats, m.level);
  const base = stats[stat] ?? 1;
  return Math.max(1, Math.floor(base * stageMultiplier(m.statStages[stat - 1] ?? 0)));
}

export function estimateDamage(attacker: MonSnap, target: MonSnap, move: MoveSnap, typeEffectiveness: number): number {
  if (move.category === 2 || typeEffectiveness <= 0) return 0;
  const power = move.power > 0 ? move.power : VARIABLE_POWER_GUESS;
  const physical = move.category === 0;
  const atk = effectiveStat(attacker, physical ? 1 : 3);
  const def = effectiveStat(target, physical ? 2 : 4);
  const base = ((2 * attacker.level) / 5 + 2) * power * atk / def / 50 + 2;
  const stabTypes = attacker.terastallized && attacker.teraType !== null ? [...attacker.types, attacker.teraType] : attacker.types;
  const stab = stabTypes.includes(move.type) ? 1.5 : 1;
  return Math.max(1, Math.floor(base * ROLL * stab * typeEffectiveness));
}

export type DamageCtx = {
  adapter: { simulateDamage(attackerUid: number, targetUid: number, moveId: number): number | null };
  allowHidden: boolean;
  effectiveness: (def: MonSnap, type: number, atk: MonSnap) => number;
};

export function damageFor(ctx: DamageCtx, attacker: MonSnap, target: MonSnap, move: MoveSnap): number {
  if (ctx.allowHidden) {
    const real = ctx.adapter.simulateDamage(attacker.uid, target.uid, move.id);
    if (real !== null) return real;
  }
  return estimateDamage(attacker, target, move, ctx.effectiveness(target, move.type, attacker));
}
