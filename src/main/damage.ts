// Fórmulas de src/field/pokemon.ts: calculateStats (linha 1579) e getBaseDamage (linha 3600).
import { SIMULATED_ROLL, natureEffect } from "./constants";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

const AVG_IV = 15;
const ROLL = SIMULATED_ROLL === "max" ? 1 : 0.85;
/** Poder usado na estimativa para golpes sem poder fixo: a fórmula real depende de valores escondidos (velocidade, peso). */
const VARIABLE_POWER_GUESS = 60;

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
  let base = (m.stats ?? averagedStats(m.baseStats, m.level))[stat] ?? 1;
  // Sem stats reais, a natureza visível ainda vale ±10%.
  const nat = !m.stats && m.nature !== null ? natureEffect(m.nature) : null;
  if (nat) base = Math.floor(base * (nat.up === stat ? 1.1 : nat.down === stat ? 0.9 : 1));
  return Math.max(1, Math.floor(base * stageMultiplier(m.statStages[stat - 1] ?? 0)));
}

// WeatherType do jogo: 1 sol, 2 chuva, 3 areia, 4 granizo, 5 neve, 7 chuva forte, 8 sol forte.
const SUN = [1, 8], RAIN = [2, 7];
const FIRE = 9, WATER = 10, ROCK = 5, ICE = 14, BURN = 6;

/** O que está em campo e muda o dano: clima, telas do lado do alvo e se é batalha dupla. */
export type DamageEnv = { weather: number | null; targetTags?: string[]; doubles?: boolean };

/** Multiplicador dos itens visíveis do atacante: booster do tipo do golpe (Charcoal, Mystic Water...). */
export function itemMult(attacker: MonSnap, move: MoveSnap): number {
  let m = 1;
  for (const it of attacker.items ?? []) {
    if (it.id === "ATTACK_TYPE_BOOSTER" && it.moveType === move.type) m *= 1 + 0.2 * Math.min(it.count, 5);
  }
  return m;
}

/** Habilidades do alvo que cortam dano e que o jogo mostra. */
function defenderMult(target: MonSnap, move: MoveSnap, eff: number): number {
  const ab = target.abilityName, phys = move.category === 0;
  if ((ab === "Multiscale" || ab === "Shadow Shield") && target.hpFraction >= 0.999) return 0.5;
  if (ab === "Thick Fat" && (move.type === FIRE || move.type === ICE)) return 0.5;
  if (ab === "Heatproof" && move.type === FIRE) return 0.5;
  if (ab === "Fur Coat" && phys) return 0.5;
  if (ab === "Ice Scales" && !phys) return 0.5;
  if ((ab === "Filter" || ab === "Solid Rock" || ab === "Prism Armor") && eff >= 2) return 0.75;
  if (ab === "Fluffy" && move.type === FIRE) return 2;
  return 1;
}

/** Fórmula do jogo com valores médios do inimigo: clima, queimadura, telas, golpe em área, itens visíveis e as habilidades mais comuns. */
export function estimateDamage(attacker: MonSnap, target: MonSnap, move: MoveSnap, typeEffectiveness: number, env: DamageEnv | number | null = null): number {
  const e: DamageEnv = typeof env === "object" && env !== null ? env : { weather: env };
  const weather = e.weather;
  if (move.category === 2 || typeEffectiveness <= 0) return 0;
  const ab = attacker.abilityName;
  let power = move.power > 0 ? move.power : VARIABLE_POWER_GUESS;
  if (ab === "Technician" && power <= 60) power *= 1.5;
  const physical = move.category === 0;
  let atk = effectiveStat(attacker, physical ? 1 : 3);
  if (physical && (ab === "Huge Power" || ab === "Pure Power")) atk *= 2;
  if (physical && ab === "Guts" && attacker.statusEffect) atk *= 1.5;
  if (physical && ab === "Hustle") atk *= 1.5;
  let def = effectiveStat(target, physical ? 2 : 4);
  if (weather === 3 && !physical && target.types.includes(ROCK)) def *= 1.5;
  if (weather === 5 && physical && target.types.includes(ICE)) def *= 1.5;
  const base = ((2 * attacker.level) / 5 + 2) * power * atk / def / 50 + 2;
  const stabTypes = attacker.terastallized && attacker.teraType !== null ? [...attacker.types, attacker.teraType] : attacker.types;
  const stab = stabTypes.includes(move.type) ? (ab === "Adaptability" ? 2 : 1.5) : 1;
  const wx = weather === null ? 1
    : move.type === FIRE ? (SUN.includes(weather) ? 1.5 : weather === 7 ? 0 : RAIN.includes(weather) ? 0.5 : 1)
    : move.type === WATER ? (RAIN.includes(weather) ? 1.5 : weather === 8 ? 0 : SUN.includes(weather) ? 0.5 : 1) : 1;
  const burn = physical && attacker.statusEffect === BURN && ab !== "Guts" ? 0.5 : 1;
  const tags = e.targetTags ?? [];
  const screen = tags.includes("AURORA_VEIL") || tags.includes(physical ? "REFLECT" : "LIGHT_SCREEN") ? (e.doubles ? 2732 / 4096 : 0.5) : 1;
  const spread = e.doubles && move.spread ? 0.75 : 1;
  const mult = ROLL * stab * typeEffectiveness * wx * burn * screen * spread * itemMult(attacker, move) * defenderMult(target, move, typeEffectiveness);
  return wx ? Math.max(1, Math.floor(base * mult)) : 0;
}

export type DamageCtx = {
  adapter: { simulateDamage(attackerUid: number, targetUid: number, moveId: number): number | null };
  allowHidden: boolean;
  effectiveness: (def: MonSnap, type: number, atk: MonSnap) => number;
  weather?: number | null;
  battle?: BattleSnap;
};

export function damageFor(ctx: DamageCtx, attacker: MonSnap, target: MonSnap, move: MoveSnap): number {
  if (ctx.allowHidden) {
    const real = ctx.adapter.simulateDamage(attacker.uid, target.uid, move.id);
    if (real !== null) return real;
  }
  const b = ctx.battle;
  const targetIsFoe = !!b?.enemy.some((f) => f.uid === target.uid);
  const env: DamageEnv = {
    weather: ctx.weather ?? b?.weather ?? null,
    targetTags: b ? (targetIsFoe ? b.sideTags?.enemy : b.sideTags?.player) : undefined,
    doubles: !!b && (targetIsFoe ? b.enemy.length : b.player.length) > 1,
  };
  return estimateDamage(attacker, target, move, ctx.effectiveness(target, move.type, attacker), env);
}
