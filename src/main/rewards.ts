import { NATURE_NAMES, TYPE_NAMES, natureEffect } from "./constants";
import { TYPE_CHART, uncoveredTypes } from "./type-chart";
import type { MonSnap, PartyMon, RewardContext, RewardOption } from "./types";
import { STAT_LABELS, TYPE_LABELS } from "./ui/text";

export type ScoredReward = { name: string; score: number; reason: string; icon?: string; source: RewardOption["source"]; cost: number; tier?: number };

/** Bônus por raridade do item, só para itens que servem ao time (nota base 20 ou mais). */
const TIER_BONUS = [0, 4, 8, 12, 16, 8];

const BERRY_NAMES = ["Sitrus", "Lum", "Enigma", "Liechi", "Ganlon", "Petaya", "Apicot", "Salac", "Lansat", "Starf", "Leppa"];
const MASTER_BALL = 4;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Quanto o Pokémon usa cada atributo: ataque principal pelo dano dos golpes, depois velocidade e defesas. */
export function statWeights(m: MonSnap): number[] {
  let phys = 0, spec = 0;
  for (const mv of m.moves) {
    if (mv.power <= 0 || mv.category === 2) continue;
    const v = mv.power * (m.types.includes(mv.type) ? 1.5 : 1);
    if (mv.category === 0) phys += v; else spec += v;
  }
  if (phys + spec === 0) { phys = m.baseStats[1] ?? 1; spec = m.baseStats[3] ?? 1; }
  const p = phys / (phys + spec);
  return [0.3, p, 0.3, 1 - p, 0.3, 0.6];
}

const natureValue = (n: number, w: number[]) => {
  const e = natureEffect(n);
  return e ? 0.1 * w[e.up] - 0.1 * w[e.down] : 0;
};

const role = (m: MonSnap) => {
  const w = statWeights(m);
  return w[1] >= 0.65 ? "atacante físico" : w[3] >= 0.65 ? "atacante especial" : "atacante misto";
};

function bestOf<T>(items: T[], value: (t: T) => number): { item: T; value: number } | null {
  let best: { item: T; value: number } | null = null;
  for (const it of items) { const v = value(it); if (!best || v > best.value) best = { item: it, value: v }; }
  return best;
}

function scoreMint(o: RewardOption, mons: PartyMon[]): [number, string] {
  const mint = o.nature!;
  const e = natureEffect(mint);
  const effect = e ? `+${STAT_LABELS[e.up]}, -${STAT_LABELS[e.down]}` : "neutra";
  const best = bestOf(mons.filter((m) => m.nature !== null), (m) => natureValue(mint, statWeights(m)) - natureValue(m.nature!, statWeights(m)));
  const unlock = mons.find((m) => o.unlocksFor?.includes(m.uid));
  const bonus = unlock ? 20 : 0;
  const tail = unlock ? ` Libera ${NATURE_NAMES[mint]} no starter de ${unlock.name}.` : "";
  if (!best) return [10 + bonus, `Ninguém do time pode usar.${tail}`];
  const d = best.value;
  const from = NATURE_NAMES[best.item.nature!], to = NATURE_NAMES[mint];
  if (d <= 0.005) return [clamp(15 + bonus), `Nenhum Pokémon do time ganha com ${to} (${effect}).${tail}`];
  return [clamp(25 + d * 325 + bonus), `Melhor em ${best.item.name}, ${role(best.item)}: ${from} vira ${to} (${effect}).${tail}`];
}

function scoreBerry(o: RewardOption, mons: PartyMon[]): [number, string] {
  const b = o.berry!;
  const name = BERRY_NAMES[b] ?? "Berry";
  const statBerry: Record<number, number> = { 3: 1, 4: 2, 5: 3, 6: 4, 7: 5 };
  if (b in statBerry) {
    const s = statBerry[b];
    const best = bestOf(mons, (m) => statWeights(m)[s]);
    if (!best) return [20, `${name}: ninguém para segurar.`];
    const base = s === 2 || s === 4 ? 25 : 20;
    return [clamp(base + best.value * 40), `${name} (+${STAT_LABELS[s]} com HP baixo) rende mais em ${best.item.name}, ${role(best.item)}.`];
  }
  const flat: Record<number, [number, string]> = {
    0: [55, "cura 25% do HP quando fica abaixo da metade"],
    1: [50, "cura qualquer status uma vez"],
    2: [45, "cura HP ao levar golpe super efetivo"],
    8: [45, "aumenta a chance de crítico com HP baixo"],
    9: [45, "sobe muito um atributo aleatório com HP baixo"],
    10: [30, "recupera PP de um golpe"],
  };
  const [score, what] = flat[b] ?? [40, "efeito descrito no jogo"];
  return [score, `${name}: ${what}.`];
}

function scoreTm(o: RewardOption, mons: PartyMon[]): [number, string] {
  const mv = o.move;
  const users = mons.filter((m) => o.usableBy?.includes(m.uid));
  if (!users.length) return [5, "Ninguém do time aprende."];
  if (!mv || mv.power <= 0 || mv.category === 2) return [30, `Golpe de status. Aprendem: ${users.map((m) => m.name).join(", ")}.`];
  const value = (m: MonSnap, p: number, type: number, cat: number) => p * (m.types.includes(type) ? 1.5 : 1) * statWeights(m)[cat === 0 ? 1 : 3];
  const best = bestOf(users, (m) => {
    const dmg = m.moves.filter((x) => x.power > 0 && x.category !== 2);
    const weakest = m.moves.length < 4 ? 0 : Math.min(...(dmg.length ? dmg.map((x) => value(m, x.power, x.type, x.category)) : [0]));
    return value(m, mv.power, mv.type, mv.category) - weakest;
  })!;
  // Cobertura: tipos que hoje nenhum golpe do time acerta super efetivo e este acertaria.
  const covers = uncoveredTypes(mons).filter((d) => TYPE_CHART[mv.type]?.[d] >= 2);
  const coverText = covers.length ? ` Passa a acertar super efetivo: ${covers.map((d) => TYPE_LABELS[d] ?? "?").join(", ")}.` : "";
  const bonus = covers.length ? 10 : 0;
  if (best.value <= 0) return [15 + bonus, `Não supera os golpes atuais de quem aprende (${users.map((m) => m.name).join(", ")}).${coverText}`];
  return [Math.min(90, clamp(20 + best.value / 2) + bonus), `${best.item.name} ganharia um golpe de ${TYPE_LABELS[mv.type] ?? "?"} com ${mv.power} de poder, melhor que o mais fraco dele.${coverText}`];
}

function scoreHeal(o: RewardOption, ctx: RewardContext, mons: PartyMon[]): [number, string] {
  const id = o.id;
  const users = o.usableBy ? mons.filter((m) => o.usableBy!.includes(m.uid)) : mons;
  const fainted = ctx.party.filter((m) => m.fainted);
  // Em outros idiomas o id pode faltar: um item que só desmaiados podem usar é um Revive.
  const reviveLike = !!o.usableBy?.length && users.every((m) => m.fainted);
  if (/REVIVE/.test(id) || (reviveLike && id !== "SACRED_ASH")) return fainted.length ? [85, `Revive ${fainted[0].name}.`] : [5, "Ninguém desmaiado."];
  if (id === "SACRED_ASH") return fainted.length ? [clamp(60 + 10 * fainted.length), `Revive ${fainted.map((m) => m.name).join(", ")}.`] : [5, "Ninguém desmaiado."];
  if (/ETHER|ELIXIR/.test(id)) return users.length ? [30, `Recupera PP de ${users[0].name}.`] : [5, "Nenhum golpe sem PP."];
  if (id === "FULL_HEAL") return users.length ? [65, `Cura o status de ${users[0].name}.`] : [5, "Ninguém com status."];
  if (!users.length) return [5, "Ninguém precisa de cura."];
  const h = o.heal ?? { points: 0, percent: 100 };
  // Vale pelo quanto cura e pela urgência: curar quem está com 73% rende pouco, quem está com 15% rende muito.
  const healed = (m: PartyMon) => Math.min(Math.max(h.points, (h.percent / 100) * m.maxHp), m.maxHp - m.hp) / m.maxHp;
  const best = bestOf(users.filter((m) => !m.fainted && healed(m) > 0), (m) => healed(m) * 60 + (1 - m.hpFraction) * 40);
  if (!best) return [5, "Ninguém precisa de cura."];
  const pct = Math.round(best.item.hpFraction * 100);
  return [clamp(best.value), `Cura ${best.item.name}, que está com ${pct}% de HP.`];
}

function scoreBall(o: RewardOption, ctx: RewardContext): [number, string] {
  if (o.ballType === MASTER_BALL) return [80, "Garante uma captura."];
  const total = ctx.balls.slice(0, 4).reduce((a, b) => a + b, 0);
  const s = total < 5 ? 70 : total < 15 ? 50 : 30;
  return [s, `Você tem ${total} ${total === 1 ? "bola" : "bolas"}.`];
}

function scoreOne(o: RewardOption, ctx: RewardContext): [number, string] {
  const mons = ctx.party;
  const alive = mons.filter((m) => !m.fainted);
  const id = o.id;
  const users = o.usableBy ? mons.filter((m) => o.usableBy!.includes(m.uid)) : [];
  if (id === "MINT" || o.nature !== undefined) return scoreMint(o, alive);
  if (id === "BERRY" || o.berry !== undefined) return scoreBerry(o, alive);
  if (/^TM_/.test(id) || o.move) return scoreTm(o, alive);
  if (o.ballType !== undefined || /_BALL$|^POKEBALL$/.test(id)) return scoreBall(o, ctx);
  if (o.heal || /POTION|RESTORE|REVIVE|ELIXIR|ETHER|FULL_HEAL|SACRED_ASH/.test(id)) return scoreHeal(o, ctx, mons);
  if (/EVOLUTION_ITEM/.test(id)) return users.length ? [75, `Evolui ${users[0].name}.`] : [5, "Ninguém do time evolui com ele."];
  if (/FORM_CHANGE_ITEM/.test(id)) return users.length ? [50, `Muda a forma de ${users[0].name}.`] : [5, "Ninguém do time usa."];
  if (id === "RARE_CANDY") {
    const low = bestOf(alive, (m) => -m.level);
    return [45, low ? `Sobe 1 nível. O de menor nível é ${low.item.name} (Nv${low.item.level}).` : "Sobe 1 nível."];
  }
  if (id === "RARER_CANDY") return [55, "Sobe 1 nível do time todo."];
  if (id === "ATTACK_TYPE_BOOSTER" && o.boostType !== undefined) {
    const t = o.boostType;
    const best = bestOf(alive, (m) => {
      const dmg = m.moves.filter((x) => x.power > 0 && x.category !== 2);
      const all = dmg.reduce((a, x) => a + x.power, 0);
      return all ? dmg.filter((x) => x.type === t).reduce((a, x) => a + x.power, 0) / all : 0;
    });
    const label = TYPE_LABELS[t] ?? TYPE_NAMES[t] ?? "?";
    if (!best || best.value === 0) return [15, `Ninguém do time tem golpes de ${label}.`];
    return [clamp(25 + best.value * 45), `Fortalece os golpes de ${label} de ${best.item.name}.`];
  }
  if (id === "BASE_STAT_BOOSTER" && o.stat !== undefined) {
    const s = o.stat;
    const best = bestOf(alive, (m) => statWeights(m)[s]);
    return best ? [clamp(25 + best.value * 35), `+${STAT_LABELS[s]} rende mais em ${best.item.name}.`] : [25, `Aumenta ${STAT_LABELS[s]}.`];
  }
  if (/^(LEFTOVERS|SHELL_BELL)$/.test(id)) return [55, "Cura um pouco a cada turno."];
  if (/^(SHINY_CHARM|ABILITY_CHARM|CATCHING_CHARM|IV_SCANNER|OVAL_CHARM|HEALING_CHARM|BERRY_POUCH|CANDY_JAR)$/.test(id)) return [55, "Efeito passivo para o resto da run."];
  if (/EXP|LUCKY_EGG|GOLDEN_EGG/.test(id)) return [40, "Mais experiência."];
  if (/TEMP_STAT|DIRE_HIT/.test(id)) return [25, "Dura só algumas batalhas."];
  if (/LURE|REPEL/.test(id)) return [20, "Muda as chances de batalha dupla."];
  if (/NUGGET|RELIC_GOLD|AMULET_COIN/.test(id)) return [35, "Dinheiro para a loja."];
  if (id === "MEMORY_MUSHROOM") return users.length ? [30, `${users[0].name} pode reaprender um golpe.`] : [5, "Ninguém tem golpe para lembrar."];
  if (o.usableBy && !users.length) return [5, "Ninguém do time pode usar."];
  return [40, o.description || "Efeito descrito no jogo."];
}

export function scoreRewards(options: RewardOption[], ctx: RewardContext): ScoredReward[] {
  return options.map((o): ScoredReward => {
    let [score, reason] = scoreOne(o, ctx);
    if (o.tier !== undefined && score >= 20) score = clamp(score + (TIER_BONUS[o.tier] ?? 0));
    if (o.source === "shop" && o.cost > ctx.money) { score = 0; reason = `Falta dinheiro (custa ₽${o.cost}). ${reason}`; }
    const s: ScoredReward = { name: o.name, score, reason, source: o.source, cost: o.cost };
    if (o.icon) s.icon = o.icon;
    if (o.tier !== undefined) s.tier = o.tier;
    return s;
  }).sort((a, b) => b.score - a.score);
}
