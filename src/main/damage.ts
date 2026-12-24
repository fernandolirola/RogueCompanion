// Fórmulas de src/field/pokemon.ts: calculateStats (linha 1579) e getBaseDamage (linha 3600).
import { natureEffect } from "./constants";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

const AVG_IV = 15.5;
/** Poder usado na estimativa para golpes sem poder fixo: a fórmula real depende de valores escondidos (velocidade, peso). */
const VARIABLE_POWER_GUESS = 60;

export function averagedStats(baseStats: number[], level: number, iv = AVG_IV): number[] {
  return baseStats.map((b, i) => {
    const v = Math.floor((2 * b + iv) * level * 0.01);
    return i === 0 ? v + level + 10 : v + 5;
  });
}

/** Atributos reais ou, escondidos, a média do que dá para saber. */
export const statsOf = (m: MonSnap): number[] => m.stats ?? averagedStats(m.seenBase ?? m.baseStats, m.level, m.avgIv);

function stageMultiplier(stage: number): number {
  return stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage);
}

/** stat: índice do enum Stat (1 ATK, 2 DEF, 3 SPATK, 4 SPDEF, 5 SPD). statStages começa em ATK. */
export function effectiveStat(m: MonSnap, stat: number): number {
  let base = statsOf(m)[stat] ?? 1;
  // Sem stats reais, a natureza visível ainda vale ±10%.
  const nat = !m.stats && m.nature !== null ? natureEffect(m.nature) : null;
  if (nat) base = Math.floor(base * (nat.up === stat ? 1.1 : nat.down === stat ? 0.9 : 1));
  return Math.max(1, Math.floor(base * Math.min(4, stageMultiplier(m.statStages[stat - 1] ?? 0) + (m.teamBoosts?.[stat] ?? 0))));
}

// WeatherType do jogo: 1 sol, 2 chuva, 3 areia, 4 granizo, 5 neve, 7 chuva forte, 8 sol forte.
const SUN = [1, 8], RAIN = [2, 7];
const FIRE = 9, WATER = 10, ROCK = 5, ICE = 14, BURN = 6;

/** O que está em campo e muda o dano: clima, telas do lado do alvo e se é batalha dupla. */
export type DamageEnv = { weather: number | null; targetTags?: string[]; doubles?: boolean; terrain?: number | null;
  /** Habilidades do parceiro de quem ataca e do parceiro do alvo, em duplas. */
  allies?: string[]; mates?: string[] };

/** Multiplicador dos itens visíveis do atacante: booster do tipo do golpe (Charcoal, Mystic Water...). */
export function itemMult(attacker: MonSnap, move: MoveSnap): number {
  let m = 1;
  for (const it of attacker.items ?? []) {
    if (it.id === "ATTACK_TYPE_BOOSTER" && it.moveType === move.type) m *= 1 + 0.2 * Math.min(it.count, 5);
  }
  return m;
}

const IMMUNE: Record<string, number> = {
  "Earth Eater": 4, "Flash Fire": FIRE, "Well-Baked Body": FIRE, "Well Baked Body": FIRE, "Water Absorb": WATER, "Storm Drain": WATER, "Dry Skin": WATER,
  "Sap Sipper": 11, "Volt Absorb": 12, "Lightning Rod": 12, "Motor Drive": 12,
};
const UNBREAKABLE = ["Shadow Shield", "Prism Armor"];
const IGNORES_ABILITY = ["Mold Breaker", "Teravolt", "Turboblaze"];

/** Habilidades do alvo que cortam dano e que o jogo mostra. */
function defenderMult(target: MonSnap, move: MoveSnap, eff: number): number {
  const phys = move.category === 0;
  let m = 1;
  for (const ab of abilitiesOf(target)) m *= oneDefender(ab, phys, target, move, eff);
  return m;
}

function oneDefender(ab: string, phys: boolean, target: MonSnap, move: MoveSnap, eff: number): number {
  if (IMMUNE[ab] === move.type || (ab === "Soundproof" && move.flags?.includes("sound"))) return 0;
  if (ab === "Fluffy" && move.flags?.includes("contact") && move.type !== FIRE) return 0.5;
  if ((ab === "Multiscale" || ab === "Shadow Shield") && target.hpFraction >= 0.999) return 0.5;
  if (ab === "Thick Fat" && (move.type === FIRE || move.type === ICE)) return 0.5;
  if (ab === "Heatproof" && move.type === FIRE) return 0.5;
  if (ab === "Fur Coat" && phys) return 0.5;
  if (ab === "Ice Scales" && !phys) return 0.5;
  if ((ab === "Filter" || ab === "Solid Rock" || ab === "Prism Armor") && eff >= 2) return 0.75;
  if (ab === "Fluffy" && move.type === FIRE) return move.flags?.includes("contact") ? 1 : 2;
  if (ab === "Punk Rock" && move.flags?.includes("sound")) return 0.5;
  if (ab === "Water Bubble" && move.type === FIRE) return 0.5;
  if (ab === "Purifying Salt" && move.type === 7) return 0.5;
  if (ab === "Dry Skin" && move.type === FIRE) return 1.25;
  return 1;
}

const ATE = ["Pixilate", "Aerilate", "Refrigerate", "Galvanize", "Normalize"];
const PINCH: Record<string, number> = { Overgrow: 11, Blaze: FIRE, Torrent: WATER, Swarm: 6 };
const TYPE_ABILITY: Record<string, [number, number]> = {
  "Water Bubble": [WATER, 2], Steelworker: [8, 1.5], "Steely Spirit": [8, 1.5], Transistor: [12, 1.3], "Dragon's Maw": [15, 1.5], "Dragons Maw": [15, 1.5],
  "Rocky Payload": [ROCK, 1.5], "Fire Mane": [FIRE, 1.5], "Dark Aura": [16, 4 / 3], "Fairy Aura": [17, 4 / 3],
};
const FLAG_ABILITY: Record<string, [string, number]> = {
  "Iron Fist": ["punch", 1.2], Sharpness: ["slice", 1.5], "Strong Jaw": ["bite", 1.5], "Mega Launcher": ["pulse", 1.5],
  "Tough Claws": ["contact", 1.3], "Punk Rock": ["sound", 1.3], Reckless: ["reckless", 1.2],
};

export const abilitiesOf = (m: Pick<MonSnap, "abilityName" | "abilities">): string[] => m.abilities?.length ? m.abilities : [m.abilityName];

/** Efeito extra que a Sheer Force troca por dano: no jogo, qualquer golpe com chance de efeito. */
const hasSideEffect = (mv: MoveSnap) => !!mv.effect || !!mv.foeStages?.length || !!mv.selfStages?.some((s) => s.stages > 0);

/** Multiplicador de poder da habilidade e da passiva de quem ataca (valores de init-abilities.ts). */
export function abilityPower(attacker: MonSnap, move: MoveSnap, eff = 1): number {
  const boost = attacker.powerBoost;
  let m = (boost?.all ?? 1) * (boost?.type === move.type ? boost.mult ?? 1 : 1);
  for (const ab of abilitiesOf(attacker)) {
    const t = TYPE_ABILITY[ab], f = FLAG_ABILITY[ab];
    if (t && t[0] === move.type) m *= t[1];
    if (f && move.flags?.includes(f[0])) m *= f[1];
    if (PINCH[ab] === move.type && attacker.hpFraction <= 1 / 3) m *= 1.5;
    if (ab === "Technician" && move.power > 0 && move.power <= 60) m *= 1.5;
    if (ab === "Sheer Force" && hasSideEffect(move)) m *= 1.3;
    if (ab === "Tinted Lens" && eff > 0 && eff < 1) m *= 2;
    if (ab === "Neuroforce" && eff >= 2) m *= 1.25;
    if (move.converted && ATE.includes(ab)) m *= 1.2;
  }
  return m;
}

/** Chip Away, Sacred Sword e Darkest Lariat ignoram os boosts de defesa do alvo. */
const IGNORES_STAGES = [498, 533, 663];
const TERRAIN_BOOST: Record<number, number> = { 2: 12, 3: 11, 4: 13 };
const grounded = (m: MonSnap) => !m.types.includes(2) && !abilitiesOf(m).includes("Levitate");

/** Fórmula do jogo com valores médios do inimigo: clima, queimadura, telas, golpe em área, itens visíveis e as habilidades mais comuns. */
export function estimateDamage(attacker: MonSnap, target: MonSnap, move: MoveSnap, typeEffectiveness: number, env: DamageEnv | null = null): number {
  const e: DamageEnv = env ?? { weather: null };
  const weather = e.weather;
  if (move.category === 2 || typeEffectiveness <= 0) return 0;
  const abs = abilitiesOf(attacker), has = (n: string) => abs.includes(n);
  const power = (move.power > 0 ? move.power : VARIABLE_POWER_GUESS) * abilityPower(attacker, move, typeEffectiveness);
  const physical = move.category === 0;
  const theirs = abilitiesOf(target), foeHas = (n: string) => theirs.includes(n);
  const breaks = abs.some((x) => IGNORES_ABILITY.includes(x));
  // Unaware ignora os boosts do outro lado.
  const flat = (m: MonSnap) => (m.statStages.some(Boolean) ? { ...m, statStages: [] } : m);
  const hitter = foeHas("Unaware") && !breaks ? flat(attacker) : attacker, wall = has("Unaware") || IGNORES_STAGES.includes(move.id) ? flat(target) : target;
  const allies = e.allies ?? [], mates = e.mates ?? [];
  let atk = move.atkFrom === "foe" ? effectiveStat(target, 1) : effectiveStat(hitter, move.atkFrom === "def" ? 2 : physical ? 1 : 3);
  const usesAtk = physical && !move.atkFrom;
  if (usesAtk && (has("Huge Power") || has("Pure Power"))) atk *= 2;
  if (usesAtk && has("Guts") && attacker.statusEffect) atk *= 1.5;
  if (!move.atkFrom && has("Defeatist") && attacker.hpFraction <= 0.5) atk *= 0.5;
  if (usesAtk && has("Hustle")) atk *= 1.5;
  if (usesAtk && has("Gorilla Tactics")) atk *= 1.5;
  if (attacker.statBoost && attacker.statBoost.stat === (move.atkFrom === "def" ? 2 : physical ? 1 : 3)) atk *= attacker.statBoost.mult;
  const onDef = physical || !!move.hitsDef;
  let def = effectiveStat(wall, onDef ? 2 : 4);
  // As quatro "of Ruin" cortam 25% de um atributo de quem não tem a mesma habilidade.
  const atkRuin = physical ? "Tablets Of Ruin" : "Vessel Of Ruin", defRuin = onDef ? "Sword Of Ruin" : "Beads Of Ruin";
  if ([...theirs, ...allies, ...mates].includes(atkRuin) && !has(atkRuin) && !breaks) atk *= 0.75;
  if ([...abs, ...allies, ...mates].includes(defRuin) && !foeHas(defRuin)) def *= 0.75;
  if (weather === 3 && !physical && target.types.includes(ROCK)) def *= 1.5;
  if (weather === 5 && physical && target.types.includes(ICE)) def *= 1.5;
  if (target.statBoost?.stat === (onDef ? 2 : 4)) def *= target.statBoost.mult;
  const base = ((2 * attacker.level) / 5 + 2) * power * atk / def / 50 + 2;
  // Tera soma 0,5 ao STAB do tipo de origem, até 2,25. Struggle não tem tipo.
  const own = (attacker.ownTypes ?? attacker.types).includes(move.type) ? 0.5 : 0;
  const tera = attacker.terastallized && attacker.teraType === move.type ? 0.5 : 0;
  const stab = move.id === 165 ? 1 : Math.min(2.25, 1 + own + tera + (own + tera > 0 && has("Adaptability") ? 0.5 : 0));
  const wx = weather === null ? 1
    : move.id === 876 && SUN.includes(weather) ? 1.5
    : move.type === FIRE ? (SUN.includes(weather) ? 1.5 : weather === 7 ? 0 : RAIN.includes(weather) ? 0.5 : 1)
    : move.type === WATER ? (RAIN.includes(weather) ? 1.5 : weather === 8 ? 0 : SUN.includes(weather) ? 0.5 : 1) : 1;
  const burn = physical && attacker.statusEffect === BURN && !has("Guts") ? 0.5 : 1;
  const tags = e.targetTags ?? [];
  const screen = has("Infiltrator") ? 1 : tags.includes("AURORA_VEIL") || tags.includes(physical ? "REFLECT" : "LIGHT_SCREEN") ? (e.doubles ? 2732 / 4096 : 0.5) : 1;
  const spread = e.doubles && move.spread ? 0.75 : 1;
  // Terreno: 1 enevoado, 2 elétrico, 3 gramado, 4 psíquico. Só vale para quem está no chão.
  const land = grounded(attacker) && TERRAIN_BOOST[e.terrain ?? 0] === move.type ? 1.3 : e.terrain === 1 && move.type === 15 && grounded(target) ? 0.5 : 1;
  const rival = has("Rivalry") && (attacker.gender ?? -1) >= 0 && (target.gender ?? -1) >= 0 ? (attacker.gender === target.gender ? 1.25 : 0.75) : 1;
  const aura = move.type === 16 ? "Dark Aura" : move.type === 17 ? "Fairy Aura" : "";
  const help = (allies.includes("Power Spot") ? 1.3 : 1) * (!physical && allies.includes("Battery") ? 1.3 : 1) * (move.type === 8 && allies.includes("Steely Spirit") ? 1.5 : 1)
    * (aura && !has(aura) && [...theirs, ...allies, ...mates].includes(aura) ? 4 / 3 : 1);
  const mult = land * rival * help * (mates.includes("Friend Guard") && !breaks ? 0.75 : 1) * stab * typeEffectiveness * wx * burn * screen * spread * itemMult(attacker, move) * defenderMult(breaks ? { ...target, abilities: theirs.filter((x) => UNBREAKABLE.includes(x)), abilityName: "" } : target, move, typeEffectiveness);
  return mult ? Math.max(1, Math.floor(base * mult)) : 0;
}

const suppressed = (b?: BattleSnap) => !!b && [...b.player, ...b.enemy].some((m) => abilitiesOf(m).some((a) => a === "Cloud Nine" || a === "Air Lock"));

const partners = (b: BattleSnap | undefined, m: MonSnap): string[] => {
  const side = [b?.player, b?.enemy].find((s) => s?.some((x) => x.uid === m.uid)) ?? [];
  return side.filter((x) => x.uid !== m.uid && x.hpFraction > 0).flatMap(abilitiesOf);
};

const hpOf = (m: MonSnap) => (Number.isFinite(m.hp) ? m.hp : (statsOf(m)[0] ?? 1) * m.hpFraction);
/** Pilhas de itens que podem ser passados: só essas contam para Acrobatics e Knock Off. */
const held = (m: MonSnap) => (m.items ?? []).reduce((a, i) => a + (i.stuck ? 0 : i.count), 0);
/**
 * Golpes que dobram conforme a ordem do turno, que o jogo ainda não sabe na hora da escolha.
 * Payback: o alvo já agiu. Avalanche e Revenge: o alvo já bateu; contra você vale o pior caso.
 */
function turnPower(a: MonSnap, t: MonSnap, id: number, mineHit: boolean): number {
  if (id === 371) return effectiveStat(a, 5) < effectiveStat(t, 5) ? 2 : 1;
  if (id !== 419 && id !== 279) return 1;
  return t.moves.length && (mineHit ? t.moves.some((x) => x.category !== 2) : t.moves.every((x) => x.category !== 2)) ? 2 : 1;
}

/** Dano que não passa pela fórmula: nível, metade do HP, nocaute direto, valor fixo e contra-ataques (sem golpe recebido, 1). */
function fixedDamage(a: MonSnap, t: MonSnap, m: MoveSnap): number | null {
  if (m.scale === "level" || m.id === 149) return a.level;
  if (m.scale === "halfHp") return Math.max(1, Math.floor(hpOf(t) / 2));
  if (m.scale === "matchHp") return Math.max(0, Math.floor(hpOf(t) - hpOf(a)));
  if (m.scale === "ohko") return a.level < t.level ? 0 : Math.ceil(hpOf(t));
  if (m.id === 49) return 20;
  if (m.id === 82) return 40;
  if (m.id === 515) return Math.floor(hpOf(a));
  return [68, 243, 368, 894].includes(m.id) ? 1 : null;
}

/** Golpes que crescem a cada uso seguido: grupo, soma por uso (0 dobra), teto de poder e se volta ao começo depois do teto. */
const CHAINS: Record<number, { add: number; max: number; loop?: boolean }> = { 205: { add: 0, max: 480, loop: true }, 301: { add: 0, max: 480, loop: true }, 210: { add: 0, max: 160 }, 497: { add: 40, max: 200 } };
export const CHAINED = new Set(Object.keys(CHAINS).map(Number));
/** Sequência depois de usar um golpe na simulação. Defense Curl vale como um uso de Rollout e Ice Ball. */
export function chainAfter(a: MonSnap, t: MonSnap, m: MoveSnap, landed: boolean): MonSnap["chain"] {
  const c = CHAINS[m.id];
  if (m.id === 111 && landed) return { ids: [205, 301], n: 1 };
  // Echoed Voice não perde a sequência quando erra.
  if (!c || (!landed && m.id !== 497)) return { ids: [], n: 0 };
  const now = livePower(a, t, m);
  if (c.loop && now >= c.max) return { ids: [], n: 0 };
  return { ids: [m.id], n: Math.round(c.add ? (now - m.power) / c.add : Math.log2(now / m.power)) + 1 };
}

/** Quanto o golpe em sequência cresce depois de mais n usos, já contando que errar volta ao começo. 1 para os outros golpes. */
export function chainGrowth(a: MonSnap, t: MonSnap, m: MoveSnap, n: number): number {
  if (!CHAINS[m.id] || n < 1) return 1;
  let me = a;
  for (let i = 0; i < n; i++) me = { ...me, chain: chainAfter(me, t, m, true) };
  const kept = m.accuracy > 0 && m.id !== 497 ? Math.min(1, m.accuracy / 100) ** n : 1, now = livePower(a, t, m);
  return (kept * livePower(me, t, m) + (1 - kept) * m.power) / now;
}

/** Poder agora, para golpes que dependem do HP, do status ou dos itens de quem está em campo. */
export function livePower(a: MonSnap, t: MonSnap, m: MoveSnap): number {
  const hp = a.hpFraction, status = t.statusEffect ?? 0, own = a.statusEffect ?? 0;
  switch (m.id) {
    case 175: case 179: return hp < 0.0417 ? 200 : hp < 0.1042 ? 150 : hp < 0.2083 ? 100 : hp < 0.3542 ? 80 : hp < 0.6875 ? 40 : 20;
    case 378: case 462: return Math.max(1, Math.floor(120 * t.hpFraction));
    case 912: return Math.max(1, Math.floor(100 * t.hpFraction));
    case 512: return Math.floor(m.power * Math.max(1, 2 - 0.2 * held(a)));
    case 360: return Math.max(1, Math.floor(Math.min(150, (25 * effectiveStat(t, 5)) / Math.max(1, effectiveStat(a, 5)) + 1)));
    case 486: { const r = effectiveStat(t, 5) / Math.max(1, effectiveStat(a, 5)); return r <= 0.25 ? 150 : r <= 1 / 3 ? 120 : r <= 0.5 ? 80 : r <= 1 ? 60 : 40; }
    case 371: case 419: case 279: return m.power;
    case 282: return held(t) > 0 ? m.power * 1.5 : m.power;
    case 362: return t.hpFraction <= 0.5 ? m.power * 2 : m.power;
    case 506: case 844: return status ? m.power * 2 : m.power;
    case 474: return status === 1 || status === 2 ? m.power * 2 : m.power;
    case 263: return own === 1 || own === 2 || own === 3 || own === BURN ? m.power * 2 : m.power;
    case 754: case 755: return effectiveStat(a, 5) >= effectiveStat(t, 5) ? m.power * 2 : m.power;
  }
  if (m.scale === "userHp") return Math.max(1, Math.floor(m.power * hp));
  if (m.scale === "boosts") return m.power + 20 * a.statStages.reduce((x, s) => x + Math.max(0, s), 0);
  const c = CHAINS[m.id];
  if (c && a.chain) { const n = a.chain.ids.includes(m.id) ? a.chain.n : 0; return Math.min(c.max, c.add ? m.power + c.add * n : m.power * 2 ** n); }
  return m.live?.[t.uid] ?? m.power;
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
    if (real !== null) return real * turnPower(attacker, target, move.id, !ctx.battle?.enemy.some((f) => f.uid === target.uid));
  }
  const b = ctx.battle;
  const targetIsFoe = !!b?.enemy.some((f) => f.uid === target.uid);
  const env: DamageEnv = {
    weather: suppressed(b) ? null : ctx.weather ?? b?.weather ?? null,
    terrain: b?.terrain,
    allies: partners(b, attacker), mates: partners(b, target),
    targetTags: b ? (targetIsFoe ? b.sideTags?.enemy : b.sideTags?.player) : undefined,
    doubles: !!b && (targetIsFoe ? b.enemy.length : b.player.length) > 1,
  };
  let eff = ctx.effectiveness(target, move.type, attacker);
  if (move.id === 165) eff = 1;
  // Thousand Arrows acerta voadores; Flying Press soma o tipo voador.
  if (move.id === 614 && eff === 0 && !grounded(target)) eff = 1;
  if (move.id === 560) eff *= ctx.effectiveness(target, 2, attacker);
  // Photon Geyser e Tera Blast (com Tera) usam o maior dos dois ataques.
  if (move.id === 722 || (move.id === 851 && attacker.terastallized)) move = { ...move, category: effectiveStat(attacker, 1) > effectiveStat(attacker, 3) ? 0 : 1 };
  // Synchronoise só acerta quem divide um tipo com o usuário.
  if (move.id === 485 && !target.types.some((x) => attacker.types.includes(x))) return 0;
  // Shell Side Arm usa a categoria que bate mais forte, sem contar habilidades.
  if (move.id === 801) move = { ...move, category: effectiveStat(attacker, 1) / effectiveStat(target, 2) > effectiveStat(attacker, 3) / effectiveStat(target, 4) ? 0 : 1 };
  // Spit Up sem Stockpile não faz nada.
  if (move.id === 255 && !move.live) return 0;
  const fixed = move.category === 2 || eff <= 0 ? null : fixedDamage(attacker, target, move);
  if (fixed !== null) return fixed;
  // Freeze-Dry é super efetivo contra Água, que normalmente resiste a gelo.
  const real = move.id === 573 && target.types.includes(WATER) ? eff * 4 : eff;
  const hit = estimateDamage(attacker, target, { ...move, power: livePower(attacker, target, move) * turnPower(attacker, target, move.id, !targetIsFoe) }, real, env);
  // False Swipe e Hold Back sempre deixam 1 de HP.
  return move.id === 206 || move.id === 610 ? Math.min(hit, Math.max(0, Math.floor(hpOf(target)) - 1)) : hit;
}

export const CRIT = 1 / 24;
/** Chance de crítico (getCriticalHitResult): 1 em 24, 8, 2 ou sempre, pelo estágio do golpe, Scope Lens, Leek e Super Luck. */
export function critChance(m: MonSnap, mv: MoveSnap): number {
  const has = (id: string) => (m.items ?? []).some((i) => i.id === id && i.count > 0);
  const items = (has("SCOPE_LENS") ? 1 : 0) + (has("LEEK") ? 2 : 0);
  const stage = (mv.critStage ?? 0) + items + (abilitiesOf(m).includes("Super Luck") ? 1 : 0) + (m.teamCrit ?? 0);
  return 1 / [24, 8, 2, 1][Math.min(3, stage)];
}
