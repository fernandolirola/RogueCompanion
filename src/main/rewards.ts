import { bossInBlock, bossOrder } from "./fights";
import { tx } from "./i18n";
import { abilitiesOf } from "./damage";
import { bulk, natureValue, offense, role, statWeights } from "./roles";
import { NATURE_NAMES, TYPE_NAMES, natureEffect } from "./constants";
import { MIN_GAIN, itemGain, teamPower } from "./moveset";
import { bestSwap } from "./learn";
import { TYPE_CHART, uncoveredTypes } from "./type-chart";
import type { HeldItem, MonSnap, PartyMon, RewardContext, RewardOption, StarterInfo } from "./types";
import { STAT_LABELS, TYPE_LABELS } from "./ui/text";

export type ScoredReward = { name: string; score: number; reason: string; icon?: string; source: RewardOption["source"]; cost: number; tier?: number };

/**
 * Nota base de cada item pelo uso, na ordem do ranking dos guias da DexBattler (atualizados em dezembro de 2026).
 * A raridade só diz a chance de aparecer, então não entra na nota. A nota final muda com quem segura, a onda e o modo.
 */
const BASE: Record<string, number> = {
  MEMORY_MUSHROOM: 90, REVIVER_SEED: 90,
  AMULET_COIN: 78, VOUCHER_PREMIUM: 78, LEFTOVERS: 78, MAP: 78, MASTER_BALL: 78, RARE_CANDY: 74, RARER_CANDY: 80, SHELL_BELL: 78, SOUL_DEW: 78,
  VOUCHER_PLUS: 66, EXP_SHARE: 66, EXP_CHARM: 64, SUPER_EXP_CHARM: 68, GOLDEN_EXP_CHARM: 72, GOLDEN_PUNCH: 66, MEGA_BRACELET: 66, WIDE_LENS: 66,
  BERRY_POUCH: 54, NUGGET: 50, BIG_NUGGET: 56, RELIC_GOLD: 60, VOUCHER: 54, FOCUS_BAND: 54, HEALING_CHARM: 54, LOCK_CAPSULE: 54, SCOPE_LENS: 54, SHINY_CHARM: 54, PP_UP: 50, PP_MAX: 54,
  ABILITY_CHARM: 42, DNA_SPLICERS: 42, DYNAMAX_BAND: 42, EVIOLITE: 42, GRIP_CLAW: 42, KINGS_ROCK: 42, LEEK: 42, MINI_BLACK_HOLE: 48, MULTI_LENS: 46, QUICK_CLAW: 42, SOOTHE_BELL: 38, LUCKY_EGG: 44, GOLDEN_EGG: 50,
  TERA_ORB: 42, SPECIES_STAT_BOOSTER: 60, RARE_SPECIES_STAT_BOOSTER: 60, LURE: 34, SUPER_LURE: 36, MAX_LURE: 38, EXP_BALANCE: 40, COIN_CASE: 50, CATCHING_CHARM: 36, OVAL_CHARM: 30,
  BATON: 30, CANDY_JAR: 32, DIRE_HIT: 28, IV_SCANNER: 28, MYSTICAL_ROCK: 26, WHITE_HERB: 36, TEMP_STAT_STAGE_BOOSTER: 28, SUPER_REPEL: 15, MAX_REPEL: 15,
};
/** Só rendem ao longo da run: dinheiro, experiência e chances de achar coisas. */
const LONG_TERM = new Set(["AMULET_COIN", "GOLDEN_PUNCH", "COIN_CASE", "EXP_SHARE", "EXP_BALANCE", "EXP_CHARM", "SUPER_EXP_CHARM", "GOLDEN_EXP_CHARM", "LUCKY_EGG", "GOLDEN_EGG",
  "SHINY_CHARM", "ABILITY_CHARM", "CATCHING_CHARM", "IV_SCANNER", "OVAL_CHARM", "HEALING_CHARM", "BERRY_POUCH", "CANDY_JAR", "LOCK_CAPSULE", "SOOTHE_BELL", "MAP", "NUGGET", "BIG_NUGGET", "RELIC_GOLD"]);
const LAST_WAVE: Record<number, number> = { 0: 200, 3: 50, 4: 200 };
/** Ondas que faltam até o fim do modo; null quando não tem fim ou não se sabe. */
const wavesLeft = (ctx: RewardContext) => {
  const end = ctx.modeId != null ? LAST_WAVE[ctx.modeId] : undefined;
  return end && ctx.wave ? Math.max(0, end - ctx.wave) : null;
};
type Ctx = RewardContext & { power: Map<number, number> };
const powerOf = (ctx: Ctx, m: MonSnap) => ctx.power.get(m.uid) ?? 0;
/** Quem carrega o time, entre os que podem usar o item. */
const carryOf = (mons: PartyMon[], ctx: Ctx) => bestOf(mons, (m) => powerOf(ctx, m))?.item ?? null;
/** Melhorar quem luta pouco rende menos do que melhorar quem carrega. */
const share = (ctx: Ctx, m: MonSnap) => Math.pow(powerOf(ctx, m), 2);
/** Vale sortear de novo? Na Daily o dinheiro não serve para mais nada: a exigência sobe com quantos sorteios ainda cabem por recompensa. */
export function worthReroll(best: number, cost: number, money: number, daily: { wave: number } | null): boolean {
  if (!(cost > 0) || cost > money) return false;
  if (!daily) return best < 45 && cost <= money * 0.3;
  const left = Math.max(1, Math.min(8, 49 - daily.wave));
  return best < 40 + 35 * Math.min(1, money / cost / left);
}
const isDaily = (ctx: RewardContext) => ctx.modeId === 3;
/** Itens que só dão dinheiro: a Daily não tem loja para gastar. */
const MONEY = /^(AMULET_COIN|GOLDEN_PUNCH|COIN_CASE|NUGGET|BIG_NUGGET|RELIC_GOLD)$/;
const isEndless = (ctx: RewardContext) => ctx.modeId === 1 || ctx.modeId === 2;

const BERRY_NAMES = ["Sitrus", "Lum", "Enigma", "Liechi", "Ganlon", "Petaya", "Apicot", "Salac", "Lansat", "Starf", "Leppa"];
const MASTER_BALL = 4;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

function bestOf<T>(items: T[], value: (t: T) => number): { item: T; value: number } | null {
  let best: { item: T; value: number } | null = null;
  for (const it of items) { const v = value(it); if (!best || v > best.value) best = { item: it, value: v }; }
  return best;
}

function scoreMint(o: RewardOption, mons: PartyMon[]): [number, string] {
  const mint = o.nature!;
  const e = natureEffect(mint);
  const effect = e ? `+${STAT_LABELS[e.up]}, -${STAT_LABELS[e.down]}` : tx("neutra");
  const best = bestOf(mons.filter((m) => m.nature !== null), (m) => natureValue(mint, statWeights(m)) - natureValue(m.nature!, statWeights(m)));
  const unlock = mons.find((m) => o.unlocksFor?.includes(m.uid));
  const bonus = unlock ? 20 : 0;
  const tail = unlock ? ` ${tx`Libera ${NATURE_NAMES[mint]} no starter de ${unlock.name}.`}` : "";
  if (!best) return [10 + bonus, tx`Ninguém do time pode usar.${tail}`];
  const d = best.value;
  const from = NATURE_NAMES[best.item.nature!], to = NATURE_NAMES[mint];
  if (d <= 0.005) return [clamp(15 + bonus), tx`Nenhum Pokémon do time ganha com ${to} (${effect}).${tail}`];
  return [clamp(30 + d * 330 + bonus), tx`Melhor em ${best.item.name}, ${role(best.item)}: ${from} vira ${to} (${effect}).${tail}`];
}

function scoreBerry(o: RewardOption, mons: PartyMon[]): [number, string] {
  const b = o.berry!;
  const name = BERRY_NAMES[b] ?? "Berry";
  const statBerry: Record<number, number> = { 3: 1, 4: 2, 5: 3, 6: 4, 7: 5 };
  if (b in statBerry) {
    const s = statBerry[b];
    const best = bestOf(mons, (m) => statWeights(m)[s]);
    if (!best) return [20, tx`${name}: ninguém para segurar.`];
    const base = s === 2 || s === 4 ? 25 : 20;
    return [clamp(base + best.value * 40), tx`${name} (+${STAT_LABELS[s]} com HP baixo) rende mais em ${best.item.name}, ${role(best.item)}.`];
  }
  const flat: Record<number, [number, string]> = {
    0: [55, tx("cura 25% do HP quando fica abaixo da metade")],
    1: [50, tx("cura qualquer status uma vez")],
    2: [45, tx("cura HP ao levar golpe super efetivo")],
    8: [45, tx("aumenta a chance de crítico com HP baixo")],
    9: [45, tx("sobe muito um atributo aleatório com HP baixo")],
    10: [30, tx("recupera PP de um golpe")],
  };
  const [score, what] = flat[b] ?? [40, tx("efeito descrito no jogo")];
  return [score, `${name}: ${what}.`];
}

/** Ganho do conjunto de golpes em nota: o mesmo ganho vale o mesmo por TM, cogumelo ou outro caminho. */
const gainScore = (g: number) => 42 + Math.min(50, 8 * g);

function scoreTm(o: RewardOption, mons: PartyMon[], ctx: Ctx): [number, string] {
  const mv = o.move;
  const users = mons.filter((m) => o.usableBy?.includes(m.uid));
  if (!users.length) return [5, tx("Ninguém do time aprende.")];
  const names = users.map((m) => m.name).join(", ");
  if (!mv) return [30, tx`Aprendem: ${names}.`];
  // Compara o conjunto de 4 golpes de quem aprende com e sem o golpe: Fire Blast em quem já tem Flamethrower quase não soma.
  const swaps = users.map((m) => ({ m, s: bestSwap(m, mv, mons.filter((x) => x.uid !== m.uid), { wave: ctx.wave, modeId: ctx.modeId }) }));
  const best = bestOf(swaps, (x) => x.s.gain * share(ctx, x.m))!;
  const { m, s } = best.item;
  // Cobertura: tipos que hoje nenhum golpe do time acerta super efetivo e este acertaria.
  const covers = mv.category !== 2 && mv.power > 0 ? uncoveredTypes(mons).filter((d) => TYPE_CHART[mv.type]?.[d] >= 2) : [];
  const coverText = covers.length ? ` ${tx`Passa a acertar super efetivo: ${covers.map((d) => TYPE_LABELS[d] ?? "?").join(", ")}.`}` : "";
  if (s.gain < MIN_GAIN) return [15, tx`Não melhora os golpes de quem aprende (${names}).`];
  return [clamp(gainScore(best.value) + (covers.length ? 5 : 0)), `${m.name}: ${s.why}${s.drop ? tx`, no lugar de ${s.drop.name}` : ""}.${coverText}`];
}

/** Memory Mushroom: a melhor troca do set ideal de alguém do time. */
function scoreMushroom(o: RewardOption, mons: PartyMon[], ctx: Ctx): [number, string] {
  const users = mons.filter((m) => !o.usableBy || o.usableBy.includes(m.uid));
  if (!users.length) return [5, tx("Ninguém tem golpe para lembrar.")];
  const sets = (ctx.sets ?? []).filter((x) => users.some((m) => m.uid === x.uid) && x.swaps.length);
  const best = bestOf(sets, (x) => x.swaps[0].gain * share(ctx, users.find((m) => m.uid === x.uid)!));
  if (!best) return ctx.setsPending || !ctx.sets ? [60, tx("Calculando os golpes do time.")] : [12, tx("O time já tem os melhores golpes que pode reaprender.")];
  const w = best.item.swaps[0];
  return [clamp(gainScore(best.value) + 3), tx`${best.item.name}: ${w.in.name} no lugar de ${w.out.name} (${w.why}).`];
}

function scoreHeal(o: RewardOption, ctx: Ctx, mons: PartyMon[]): [number, string] {
  const id = o.id;
  const users = o.usableBy ? mons.filter((m) => o.usableBy!.includes(m.uid)) : mons;
  const fainted = ctx.party.filter((m) => m.fainted);
  // Em outros idiomas o id pode faltar: um item que só desmaiados podem usar é um Revive.
  const reviveLike = !!o.usableBy?.length && users.every((m) => m.fainted);
  if (/REVIVE/.test(id) || (reviveLike && id !== "SACRED_ASH")) return fainted.length ? [isDaily(ctx) && /MAX/.test(id) ? 92 : 85, tx`Revive ${fainted[0].name}.`] : [5, tx("Ninguém desmaiado.")];
  if (id === "SACRED_ASH") return fainted.length ? [clamp(60 + 10 * fainted.length), tx`Revive ${fainted.map((m) => m.name).join(", ")}.`] : [5, tx("Ninguém desmaiado.")];
  if (/ETHER|ELIXIR/.test(id)) return users.length ? [30, tx`Recupera PP de ${users[0].name}.`] : [5, tx("Nenhum golpe sem PP.")];
  if (id === "FULL_HEAL") return users.length ? [65, tx`Cura o status de ${users[0].name}.`] : [5, tx("Ninguém com status.")];
  if (!users.length) return [5, tx("Ninguém precisa de cura.")];
  const h = o.heal ?? { points: 0, percent: 100 };
  // Vale pelo quanto cura e pela urgência: curar quem está com 73% rende pouco, quem está com 15% rende muito.
  const healed = (m: PartyMon) => Math.min(Math.max(h.points, (h.percent / 100) * m.maxHp), m.maxHp - m.hp) / m.maxHp;
  const best = bestOf(users.filter((m) => !m.fainted && healed(m) > 0), (m) => healed(m) * 60 + (1 - m.hpFraction) * 40);
  if (!best) return [5, tx("Ninguém precisa de cura.")];
  const pct = Math.round(best.item.hpFraction * 100);
  // Na Daily a recompensa é a única cura entre as ondas de bioma novo: conta quanto HP volta. Uma Potion de 20 HP rende pouco depois do nível 25.
  return [clamp(isDaily(ctx) ? 25 + 60 * healed(best.item) + 15 * (1 - best.item.hpFraction) : best.value), tx`Cura ${best.item.name}, que está com ${pct}% de HP.`];
}

function scoreBall(o: RewardOption, ctx: Ctx): [number, string] {
  if (o.ballType === MASTER_BALL) return [BASE.MASTER_BALL, tx("Garante uma captura.")];
  const left = wavesLeft(ctx);
  if (left !== null && left < 5) return [8, tx("A run está acabando: capturar rende pouco.")];
  const total = ctx.balls.slice(0, 4).reduce((a, b) => a + b, 0);
  const s = total < 5 ? 65 : total < 15 ? 42 : 24;
  return [s, tx`Você tem ${total} ${total === 1 ? tx("bola") : tx("bolas")}.`];
}

/** Item de evolução: quem ganha mais atributos ao subir para o próximo estágio da linha. */
function scoreEvo(o: RewardOption, users: PartyMon[], ctx: Ctx): [number, string] {
  const bst = (m: PartyMon) => m.baseStats.reduce((a, x) => a + x, 0);
  let best: { m: PartyMon; into: string; gain: number } | null = null;
  for (const m of users) {
    const line = ctx.lines?.find((l) => l.id === m.speciesId || l.evos.some((e) => e.id === m.speciesId));
    const stages = line ? [{ id: line.id, name: line.name, bst: line.bst }, ...line.evos] : [];
    const next = stages.filter((x) => x.bst > bst(m)).sort((a, b) => a.bst - b.bst);
    const to = o.evolves?.[m.uid], gain = to ? to.bst - bst(m) : next.length ? next[0].bst - bst(m) : 0;
    // Sem a regra do jogo, só diz o destino quando a linha não se divide (Eevee tem oito).
    const same = next.filter((x) => x.bst === next[0].bst), into = to?.name ?? (same.length === 1 ? same[0].name : "");
    if (!best || gain > best.gain) best = { m, into, gain };
  }
  if (!best || !best.gain) return [75, tx`Evolui ${users[0].name}.`];
  return [clamp(60 + best.gain / 5), tx`Evolui ${best.m.name}${best.into ? ` ${tx`para ${best.into}`}` : ""} (+${best.gain} atributos).`];
}

/** Tera Shard: vale muito para quem tem esse tipo como Tera ideal e ainda não tem. */
function scoreTera(o: RewardOption, ctx: Ctx, alive: PartyMon[]): [number, string] {
  const t = o.teraType;
  const label = t !== undefined ? TYPE_LABELS[t] ?? "?" : "?";
  const fit = alive.find((m) => t !== undefined && ctx.teras?.get(m.uid) === t && m.teraType !== t);
  if (fit && ctx.bag && !ctx.bag.TERA_ORB) return [34, tx`Tera ${label} é o ideal para ${fit.name}, mas falta o Tera Orb para usar.`];
  if (fit) return [fit.uid === carryOf(alive, ctx)?.uid ? 68 : 52, tx`Tera ${label} é o ideal para ${fit.name}.`];
  return [15, tx`Ninguém do time ganha muito com Tera ${label}.`];
}

/** Nota de item que rende aos poucos: cai conforme a run chega ao fim. No Endless vale um pouco mais. */
function longTerm(id: string, ctx: Ctx): number {
  const base = BASE[id] ?? 40, left = wavesLeft(ctx);
  if (left === null) return clamp(base + (isEndless(ctx) ? 5 : 0));
  const end = LAST_WAVE[ctx.modeId!];
  // Até um terço da run no total não perde nada.
  return clamp(8 + (base - 8) * Math.min(1, (left / end) * 1.5));
}
const tail = (ctx: Ctx) => { const l = wavesLeft(ctx); return l !== null && l < 60 ? tx`, mas só faltam ${l} ondas` : ""; };

function scoreOne(o: RewardOption, ctx: Ctx): [number, string] {
  const mons = ctx.party;
  const alive = mons.filter((m) => !m.fainted);
  const id = o.id;
  const users = o.usableBy ? mons.filter((m) => o.usableBy!.includes(m.uid)) : [];
  if (isDaily(ctx) && MONEY.test(id)) return [10, tx("A Daily não tem loja: dinheiro só serve para sortear as recompensas de novo.")];
  if (isDaily(ctx) && /^VOUCHER/.test(id)) return [clamp((BASE[id] ?? 54) * 0.55), tx("Rende ovos para a conta, mas não ajuda nesta run.")];
  if (id === "MINT" || o.nature !== undefined) return scoreMint(o, alive);
  if (id === "BERRY" || o.berry !== undefined) return scoreBerry(o, alive);
  if (/^TM_/.test(id) || o.move) return scoreTm(o, alive, ctx);
  if (o.ballType !== undefined || /_BALL$|^POKEBALL$/.test(id)) return scoreBall(o, ctx);
  const held = scoreHeld(id, o.usableBy ? users.filter((m) => !m.fainted) : alive, ctx);
  if (held) return held;
  if (o.heal || /POTION|RESTORE|REVIVE|ELIXIR|ETHER|FULL_HEAL|SACRED_ASH/.test(id)) return scoreHeal(o, ctx, mons);
  if (/EVOLUTION_ITEM/.test(id)) return users.length ? scoreEvo(o, users, ctx) : [5, tx("Ninguém do time evolui com ele.")];
  if (o.teraType !== undefined || /TERA_SHARD/.test(id)) return scoreTera(o, ctx, alive);
  if (/FORM_CHANGE_ITEM/.test(id)) return users.length ? [id.startsWith("RARE") ? 74 : 66, tx`Muda a forma de ${users[0].name}.`] : [5, tx("Ninguém do time usa.")];
  if (id === "RARE_CANDY") {
    const top = carryOf(alive, ctx), cap = ctx.maxLevel, wave = ctx.wave ?? 0;
    if (!top) return [BASE.RARE_CANDY, tx("Sobe 1 nível.")];
    // Itens e níveis num Pokémon só vencem muito mais o Campeão e o último rival do que espalhados.
    const order = bossOrder(alive, ctx.wave, ctx.modeId, ctx.seen).map((u) => alive.find((m) => m.uid === u)!), star = order[0] ?? top;
    if (ctx.modeId !== 0 || !cap) return [BASE.RARE_CANDY, tx`Sobe 1 nível. Rende mais em ${top.name}, quem mais bate no time.`];
    // Doce passa do limite e o nível não se perde quando ele sobe (medido no jogo). Acima do 200 cada nível dá 10% de poder ao Dynamax Cannon, até dobrar.
    if (star.level >= 200) {
      const next = (order.length ? order : [...alive].sort((a, b) => powerOf(ctx, b) - powerOf(ctx, a))).find((m) => m.level < 200);
      return next ? [BASE.RARE_CANDY, tx`Dê para ${next.name}. ${star.name} já está no nível ${star.level}, e acima do 200 o Dynamax Cannon do Eternatus fica mais forte.`]
        : [34, tx("Todos já estão no nível 200 ou mais. Acima disso, o Dynamax Cannon do Eternatus fica mais forte.")];
    }
    const boss = bossInBlock(wave), score = boss === 190 ? 90 : boss === 195 ? 84 : BASE.RARE_CANDY;
    return star.level < cap ? [score, tx`Dê para ${star.name}, nível ${star.level}. Um só com nível alto vence mais que o time todo um pouco acima.`]
      : [score, tx`Dê para ${star.name}, nível ${star.level}. Está no limite de experiência (${cap}), e o doce passa dele.`];
  }
  if (id === "RARER_CANDY") return [ctx.modeId === 0 && bossInBlock(ctx.wave ?? 0) === 190 ? 92 : clamp(BASE.RARER_CANDY - 4 * Math.max(0, 4 - alive.length)), tx("Sobe 1 nível do time todo.")];
  if (id === "ATTACK_TYPE_BOOSTER" && o.boostType !== undefined) {
    const t = o.boostType;
    const best = bestOf(alive, (m) => {
      const dmg = m.moves.filter((x) => x.power > 0 && x.category !== 2);
      const all = dmg.reduce((a, x) => a + x.power, 0);
      return all ? dmg.filter((x) => x.type === t).reduce((a, x) => a + x.power, 0) / all * (0.5 + 0.5 * share(ctx, m)) : 0;
    });
    const label = TYPE_LABELS[t] ?? TYPE_NAMES[t] ?? "?", top = carryOf(alive, ctx);
    if (!best || best.value === 0) return [15, tx`Ninguém do time tem golpes de ${label}.`];
    return [clamp(30 + best.value * 40 + (best.item === top ? 8 : 0)), tx`Fortalece os golpes de ${label} de ${best.item.name}.`];
  }
  if (id === "BASE_STAT_BOOSTER" && o.stat !== undefined) {
    const s = o.stat;
    const best = bestOf(alive, (m) => statWeights(m)[s] * (0.5 + 0.5 * share(ctx, m)));
    return best ? [clamp(38 + best.value * 38), tx`+${STAT_LABELS[s]} rende mais em ${best.item.name}.`] : [25, tx`Aumenta ${STAT_LABELS[s]}.`];
  }
  if (id === "MEMORY_MUSHROOM") return scoreMushroom(o, alive, ctx);
  if (id === "TERA_ORB") return [BASE.TERA_ORB, tx("Libera a Terastalização.")];
  if (id === "MAP") return [longTerm(id, ctx), tx("Deixa escolher o próximo bioma.")];
  if (/^VOUCHER/.test(id)) return [BASE[id] ?? 54, tx("Vale ovos. Não ajuda nesta run.")];
  if (/EXP|LUCKY_EGG|GOLDEN_EGG/.test(id)) return [longTerm(id, ctx), tx`Mais experiência${tail(ctx)}.`];
  if (/NUGGET|RELIC_GOLD|AMULET_COIN|COIN_CASE/.test(id)) return [longTerm(id, ctx), tx`Dinheiro para a loja${tail(ctx)}.`];
  if (LONG_TERM.has(id)) return [longTerm(id, ctx), tx`Efeito passivo para o resto da run${tail(ctx)}.`];
  if (/TEMP_STAT|DIRE_HIT/.test(id)) return [BASE.DIRE_HIT, tx("Dura só algumas batalhas.")];
  if (/LURE|REPEL/.test(id)) return [BASE[id] ?? 20, tx("Muda as chances de batalha dupla.")];
  if (o.usableBy && !users.length) return [5, tx("Ninguém do time pode usar.")];
  return [BASE[id] ?? 40, o.description || tx("Efeito descrito no jogo.")];
}

const st = (m: MonSnap) => m.stats ?? m.baseStats;
export const ORB_ABILITIES: Record<string, string[]> = {
  TOXIC_ORB: ["Guts", "Poison Heal", "Toxic Boost", "Quick Feet", "Marvel Scale", "Magic Guard"],
  FLAME_ORB: ["Guts", "Flare Boost", "Quick Feet", "Marvel Scale", "Magic Guard"],
};
const SELF_DROP = /^(Close Combat|Overheat|Draco Meteor|Leaf Storm|Superpower|Psycho Boost|Fleur Cannon|Make It Rain|Hammer Arm|Ice Hammer|Armor Cannon|Headlong Rush|V-create|Dragon Ascent|Spin Out|Clanging Scales)$/;

/** Item segurado: nome de quem deve segurar e nota pelo quanto essa pessoa aproveita. */
function scoreHeld(id: string, users: PartyMon[], ctx: Ctx): [number, string] | null {
  const pick = (v: (m: PartyMon) => number) => bestOf(users, v)?.item ?? null;
  const say = (m: PartyMon | null, score: number, why: string): [number, string] => (m ? [score, tx`Dê a ${m.name}: ${why}.`] : [5, tx("Ninguém do time pode segurar.")]);
  const attackers = (m: PartyMon) => offense(m) * share(ctx, m);
  const base = BASE[id] ?? 42;
  const rc = { wave: ctx.wave, modeId: ctx.modeId };
  /** Item que a simulação de lutas conhece: quem mais ganha com ele, com vantagem para quem carrega o time. */
  const simulated = (why: (m: PartyMon) => string): [number, string] => {
    const b = bestOf(users, (m) => itemGain(m, id, rc) * share(ctx, m));
    return b ? say(b.item, clamp(base - 14 + Math.min(24, 5 * b.value)), why(b.item)) : say(null, 0, "");
  };
  switch (id) {
    case "LEFTOVERS": return simulated(() => tx("recupera HP todo turno, é quem mais aproveita"));
    case "SHELL_BELL": return simulated(() => tx("cura com o dano que causa, é quem mais aproveita"));
    case "WIDE_LENS": {
      const b = bestOf(users, (m) => itemGain(m, id, rc) * share(ctx, m));
      if (!b || b.value < 0.15) return [18, tx("Os golpes do time já acertam quase sempre.")];
      const miss = b.item.moves.filter((x) => x.accuracy > 0 && x.accuracy < 100).sort((x, y) => x.accuracy - y.accuracy)[0];
      return say(b.item, clamp(base - 18 + Math.min(28, 14 * b.value)), miss ? tx`${miss.name} acerta ${miss.accuracy}%` : tx("acerta mais"));
    }
    case "FOCUS_BAND": return say(pick((x) => attackers(x) / Math.sqrt(bulk(x))), base, tx("atacante forte e frágil"));
    case "REVIVER_SEED": {
      const m = carryOf(users, ctx);
      return say(m, base, tx("é quem mais bate no time, e volta com metade do HP se cair"));
    }
    case "QUICK_CLAW": {
      const m = pick((x) => attackers(x) / Math.max(20, st(x)[5] ?? 50));
      return say(m, base, tx("atacante lento, passa a agir antes às vezes"));
    }
    case "GOLDEN_PUNCH": {
      const m = pick(attackers);
      return m ? [longTerm(id, ctx), tx`Dê a ${m.name}: vira dinheiro o dano que causa${tail(ctx)}.`] : say(null, 0, "");
    }
    case "KINGS_ROCK": case "KING_S_ROCK": {
      const m = pick((x) => (st(x)[5] ?? 1) * Math.max(1, ...x.moves.filter((v) => v.category !== 2).map((v) => v.hits ?? 1)));
      return say(m, base, tx("é rápido e pode fazer o alvo perder o turno"));
    }
    case "MULTI_LENS": {
      const m = pick((x) => attackers(x) * (x.moves.some((v) => (v.hits ?? 1) > 1) ? 0.6 : 1));
      return say(m, base, tx("acerta um golpe extra, melhor em golpe de um acerto só"));
    }
    case "SCOPE_LENS": case "LEEK": { const m = pick(attackers); return say(m, base, tx`é quem mais causa dano${m ? `, ${role(m)}` : ""}`); }
    case "GRIP_CLAW": return say(pick(attackers), base, tx("rouba itens ao bater com contato"));
    case "SOUL_DEW": {
      const b = bestOf(users, (x) => (x.nature !== null ? natureValue(x.nature, statWeights(x)) * share(ctx, x) : -1));
      if (!b || b.value <= 0.01) return [30, tx("Aumenta o efeito da natureza, e ninguém do time tem uma que ajude.")];
      return say(b.item, clamp(base - 18 + b.value * 300), tx`aumenta o efeito da natureza ${NATURE_NAMES[b.item.nature!]}, que já ajuda`);
    }
    case "TOXIC_ORB": case "FLAME_ORB": {
      const fit = users.find((m) => abilitiesOf(m).some((a) => ORB_ABILITIES[id].includes(a)));
      return fit ? [65, tx`Dê a ${fit.name}: ${abilitiesOf(fit).find((a) => ORB_ABILITIES[id].includes(a))} aproveita o status.`] : [5, tx("Evite: só machuca quem segura (ninguém tem Guts, Poison Heal ou parecida).")];
    }
    case "BATON": {
      const m = users.find((x) => x.moves.some((mv) => mv.category === 2 && (mv.boost?.stages ?? 0) > 0));
      return m ? [BASE.BATON + 8, tx`Dê a ${m.name}: passa os boosts ao trocar.`] : [15, tx("Ninguém do time usa golpes que sobem atributos.")];
    }
    case "EVIOLITE": {
      const m = users.find((x) => canEvolve(x, ctx.lines));
      return m ? [BASE.EVIOLITE, tx`Dê a ${m.name}: ainda evolui, ganha defesas.`] : [5, tx("Ninguém do time ainda evolui.")];
    }
    case "WHITE_HERB": {
      const m = users.find((x) => x.moves.some((mv) => SELF_DROP.test(mv.name) || mv.drawback === "selfDrop"));
      return m ? [BASE.WHITE_HERB, tx`Dê a ${m.name}: desfaz a queda de atributos dos golpes dele.`] : [10, tx("Ninguém do time usa golpes que baixam os próprios atributos.")];
    }
    case "MINI_BLACK_HOLE": return say(pick(attackers), base, tx("rouba itens do inimigo a cada turno"));
    case "LUCKY_EGG": case "GOLDEN_EGG": case "SOOTHE_BELL": { const m = pick((x) => -x.level); return say(m, longTerm(id, ctx), tx`o de menor nível (Nv${m?.level ?? "?"})`); }
    default: return null;
  }
}

export function scoreRewards(options: RewardOption[], base: RewardContext): ScoredReward[] {
  const ctx: Ctx = { ...base, power: teamPower(base.party.filter((m) => !m.fainted), { wave: base.wave, modeId: base.modeId }) };
  return options.map((o): ScoredReward => {
    let [score, reason] = scoreOne(o, ctx);
    if (o.source === "shop" && o.cost > ctx.money) { score = 0; reason = tx`Falta dinheiro (custa ₽${o.cost}). ${reason}`; }
    const s: ScoredReward = { name: o.name, score, reason, source: o.source, cost: o.cost };
    if (o.icon) s.icon = o.icon;
    if (o.tier !== undefined) s.tier = o.tier;
    return s;
  }).sort((a, b) => b.score - a.score);
}

/** Item de uso escolhido, pelo que mudou entre antes e depois da tela de recompensa. */
export function guessUsedReward(options: RewardOption[], before: RewardContext, after: RewardContext): RewardOption | null {
  const prev = new Map(before.party.map((m) => [m.uid, m]));
  const changed = (f: (a: PartyMon, b: PartyMon) => boolean) => after.party.some((m) => { const p = prev.get(m.uid); return !!p && f(p, m); });
  const find = (f: (o: RewardOption) => boolean) => options.find(f) ?? null;
  if (after.balls.some((n, i) => n > (before.balls[i] ?? 0))) return find((o) => o.ballType !== undefined);
  if (changed((a, b) => a.moves.map((x) => x.id).join() !== b.moves.map((x) => x.id).join())) return find((o) => !!o.move);
  if (changed((a, b) => a.nature !== b.nature)) return find((o) => o.nature !== undefined);
  if (changed((a, b) => b.level > a.level)) return find((o) => /RARE(R)?_CANDY/.test(o.id));
  if (changed((a, b) => b.hp > a.hp || (a.status && !b.status))) return find((o) => !!o.heal || /POTION|RESTORE|REVIVE|FULL_HEAL|SACRED_ASH/.test(o.id));
  return null;
}

/** Ainda tem estágio com total de atributos maior na linha. */
export function canEvolve(m: MonSnap, lines: StarterInfo[] | null | undefined): boolean {
  const l = lines?.find((y) => y.id === m.speciesId || y.evos.some((e) => e.id === m.speciesId));
  const own = m.baseStats.reduce((a, b) => a + b, 0);
  return !!l && [l.bst, ...l.evos.map((e) => e.bst)].some((b) => b > own);
}

/** Item segurado que não faz nada (ou machuca) em quem segura. */
export function heldWarning(item: HeldItem, m: MonSnap, lines: StarterInfo[] | null): string | null {
  if (ORB_ABILITIES[item.id] && !abilitiesOf(m).some((a) => ORB_ABILITIES[item.id].includes(a))) return tx("Só machuca: sem Guts ou habilidade parecida");
  if (item.moveType !== undefined && !m.moves.some((mv) => mv.category !== 2 && mv.type === item.moveType)) return tx`Sem golpe de ${TYPE_LABELS[item.moveType] ?? "?"}`;
  if (item.id === "EVIOLITE" && lines && !canEvolve(m, lines)) return tx("Já evoluiu: não faz nada");
  return null;
}
