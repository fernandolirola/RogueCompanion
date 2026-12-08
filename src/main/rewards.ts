import { NATURE_NAMES, TYPE_NAMES, natureEffect } from "./constants";
import { moveTier } from "./movesets";
import { bestSwap } from "./learn";
import { TYPE_CHART, uncoveredTypes } from "./type-chart";
import type { HeldItem, MonSnap, PartyMon, RewardContext, RewardOption, StarterInfo } from "./types";
import { STAT_LABELS, TYPE_LABELS } from "./ui/text";

export type ScoredReward = { name: string; score: number; reason: string; icon?: string; source: RewardOption["source"]; cost: number; tier?: number };

/** Bônus por raridade do item, só para itens que servem ao time (nota base 20 ou mais). */
const TIER_BONUS = [0, 4, 8, 12, 16, 8];

const BERRY_NAMES = ["Sitrus", "Lum", "Enigma", "Liechi", "Ganlon", "Petaya", "Apicot", "Salac", "Lansat", "Starf", "Leppa"];
const MASTER_BALL = 4;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Quanto o Pokémon usa cada atributo. O lado físico/especial vem sobretudo dos atributos reais (ou base),
 * e só em parte dos golpes atuais, para um atacante especial com golpes físicos não ser empurrado para mais golpes físicos.
 */
export function statWeights(m: MonSnap): number[] {
  let phys = 0, spec = 0;
  for (const mv of m.moves) {
    if (mv.power <= 0 || mv.category === 2) continue;
    const v = mv.power * (m.types.includes(mv.type) ? 1.5 : 1);
    if (mv.category === 0) phys += v; else spec += v;
  }
  const st = m.stats ?? m.baseStats;
  const atk = st[1] ?? 1, spa = st[3] ?? 1;
  const byStats = Math.max(0, Math.min(1, 0.5 + ((atk - spa) / Math.max(1, atk + spa)) * 2.5));
  const p = phys + spec > 0 ? 0.65 * byStats + 0.35 * (phys / (phys + spec)) : byStats;
  return [0.3, p, 0.3, 1 - p, 0.3, 0.6];
}

export const natureValue = (n: number, w: number[]) => {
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
  const comp = mv ? bestOf(users, (m) => moveTier(m.speciesId, mv.id).value) : null;
  const compTier = comp && mv ? moveTier(comp.item.speciesId, mv.id).tier : "D";
  const compText = comp && (compTier === "S" || compTier === "A") ? ` Tier ${compTier}.` : "";
  if (!mv || mv.power <= 0 || mv.category === 2) {
    return [comp && comp.value >= 0.2 ? clamp(40 + 40 * comp.value) : 30, `Golpe de status. Aprendem: ${users.map((m) => m.name).join(", ")}.${compText}`];
  }
  // Ganho do conjunto de 4 golpes de quem aprende: Fire Blast em quem já tem Flamethrower quase não soma.
  const best = bestOf(users, (m) => bestSwap(m, mv, mons.filter((x) => x.uid !== m.uid)).gain)!;
  // Cobertura: tipos que hoje nenhum golpe do time acerta super efetivo e este acertaria.
  const covers = uncoveredTypes(mons).filter((d) => TYPE_CHART[mv.type]?.[d] >= 2);
  const coverText = covers.length ? ` Passa a acertar super efetivo: ${covers.map((d) => TYPE_LABELS[d] ?? "?").join(", ")}.` : "";
  const bonus = covers.length ? 10 : 0;
  if (best.value <= 3) return [15 + bonus, `Não supera os golpes atuais de quem aprende (${users.map((m) => m.name).join(", ")}).${coverText}${compText}`];
  return [Math.min(90, clamp(20 + best.value / 2) + bonus), `${best.item.name} ganharia um golpe de ${TYPE_LABELS[mv.type] ?? "?"} com ${mv.power} de poder que soma ao que ele já tem.${coverText}${compText}`];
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

/** Item de evolução: quem ganha mais atributos ao subir para o próximo estágio da linha. */
function scoreEvo(users: PartyMon[], ctx: RewardContext): [number, string] {
  const bst = (m: PartyMon) => m.baseStats.reduce((a, x) => a + x, 0);
  let best: { m: PartyMon; into: string; gain: number } | null = null;
  for (const m of users) {
    const line = ctx.lines?.find((l) => l.id === m.speciesId || l.evos.some((e) => e.id === m.speciesId));
    const stages = line ? [{ id: line.id, name: line.name, bst: line.bst }, ...line.evos] : [];
    const next = stages.filter((x) => x.bst > bst(m)).sort((a, b) => a.bst - b.bst);
    const gain = next.length ? next[0].bst - bst(m) : 0;
    const into = next.filter((x) => x.bst === next[0]?.bst).map((x) => x.name).join(" ou ");
    if (!best || gain > best.gain) best = { m, into, gain };
  }
  if (!best || !best.gain) return [75, `Evolui ${users[0].name}.`];
  return [clamp(60 + best.gain / 5), `Evolui ${best.m.name}${best.into ? ` em ${best.into}` : ""} (+${best.gain} atributos).`];
}

/** Tera Shard: vale muito para quem tem esse tipo como Tera ideal e ainda não tem. */
function scoreTera(o: RewardOption, ctx: RewardContext, alive: PartyMon[]): [number, string] {
  const t = o.teraType;
  const label = t !== undefined ? TYPE_LABELS[t] ?? "?" : "?";
  const fit = alive.find((m) => t !== undefined && ctx.teras?.get(m.uid) === t && m.teraType !== t);
  if (fit) return [70, `Tera ${label} é o ideal para ${fit.name}.`];
  return [15, `Ninguém do time ganha muito com Tera ${label}.`];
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
  const held = scoreHeld(id, o.usableBy ? users.filter((m) => !m.fainted) : alive, ctx);
  if (held) return held;
  if (o.heal || /POTION|RESTORE|REVIVE|ELIXIR|ETHER|FULL_HEAL|SACRED_ASH/.test(id)) return scoreHeal(o, ctx, mons);
  if (/EVOLUTION_ITEM/.test(id)) return users.length ? scoreEvo(users, ctx) : [5, "Ninguém do time evolui com ele."];
  if (o.teraType !== undefined || /TERA_SHARD/.test(id)) return scoreTera(o, ctx, alive);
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
  if (/^(SHINY_CHARM|ABILITY_CHARM|CATCHING_CHARM|IV_SCANNER|OVAL_CHARM|HEALING_CHARM|BERRY_POUCH|CANDY_JAR)$/.test(id)) return [55, "Efeito passivo para o resto da run."];
  if (/EXP|LUCKY_EGG|GOLDEN_EGG/.test(id)) return [40, "Mais experiência."];
  if (/TEMP_STAT|DIRE_HIT/.test(id)) return [25, "Dura só algumas batalhas."];
  if (/LURE|REPEL/.test(id)) return [20, "Muda as chances de batalha dupla."];
  if (/NUGGET|RELIC_GOLD|AMULET_COIN/.test(id)) return [35, "Dinheiro para a loja."];
  if (id === "MEMORY_MUSHROOM") return users.length ? [30, `${users[0].name} pode reaprender um golpe.`] : [5, "Ninguém tem golpe para lembrar."];
  if (o.usableBy && !users.length) return [5, "Ninguém do time pode usar."];
  return [40, o.description || "Efeito descrito no jogo."];
}

const st = (m: MonSnap) => m.stats ?? m.baseStats;
const offense = (m: MonSnap) => Math.max(0, ...m.moves.filter((x) => x.power > 0 && x.category !== 2)
  .map((x) => x.power * (m.types.includes(x.type) ? 1.5 : 1) * (st(m)[x.category === 0 ? 1 : 3] ?? 1)));
const bulk = (m: MonSnap) => (st(m)[0] ?? 1) * ((st(m)[2] ?? 1) + (st(m)[4] ?? 1));
export const ORB_ABILITIES: Record<string, string[]> = {
  TOXIC_ORB: ["Guts", "Poison Heal", "Toxic Boost", "Quick Feet", "Marvel Scale", "Magic Guard"],
  FLAME_ORB: ["Guts", "Flare Boost", "Quick Feet", "Marvel Scale", "Magic Guard"],
};
const SELF_DROP = /^(Close Combat|Overheat|Draco Meteor|Leaf Storm|Superpower|Psycho Boost|Fleur Cannon|Make It Rain|Hammer Arm|Ice Hammer|Armor Cannon|Headlong Rush|V-create|Dragon Ascent|Spin Out|Clanging Scales)$/;

/** Item segurado: nome de quem deve segurar e nota pelo quanto essa pessoa aproveita. */
function scoreHeld(id: string, users: PartyMon[], ctx: RewardContext): [number, string] | null {
  const pick = (v: (m: PartyMon) => number) => bestOf(users, v)?.item ?? null;
  const say = (m: PartyMon | null, score: number, why: string): [number, string] => (m ? [score, `Dê a ${m.name}: ${why}.`] : [5, "Ninguém do time pode segurar."]);
  const attackers = (m: PartyMon) => offense(m);
  switch (id) {
    case "LEFTOVERS": return say(pick(bulk), 55, "o mais resistente, aguenta mais turnos");
    case "SHELL_BELL": return say(pick(attackers), 50, "o que mais causa dano");
    case "FOCUS_BAND": case "REVIVER_SEED": {
      const m = pick((x) => attackers(x) / Math.sqrt(bulk(x)));
      return say(m, id === "REVIVER_SEED" ? 60 : 45, "atacante forte e frágil");
    }
    case "QUICK_CLAW": {
      const m = pick((x) => attackers(x) / Math.max(20, st(x)[5] ?? 50));
      return say(m, 45, "atacante lento, passa a agir antes às vezes");
    }
    case "KINGS_ROCK": case "KING_S_ROCK": case "GRIP_CLAW": case "WIDE_LENS": case "MULTI_LENS": case "SCOPE_LENS": case "LEEK": case "GOLDEN_PUNCH":
    { const m = pick(attackers); return say(m, 50, `o que mais causa dano${m ? `, ${role(m)}` : ""}`); }
    case "SOUL_DEW": {
      const m = pick((x) => (x.nature !== null ? natureValue(x.nature, statWeights(x)) : -1));
      return say(m, 40, "a natureza dele é a que mais ajuda");
    }
    case "TOXIC_ORB": case "FLAME_ORB": {
      const fit = users.find((m) => ORB_ABILITIES[id].includes(m.abilityName));
      return fit ? [65, `Dê a ${fit.name}: ${fit.abilityName} aproveita o status.`] : [5, "Evite: só machuca quem segura (ninguém tem Guts, Poison Heal ou parecida)."];
    }
    case "BATON": {
      const m = users.find((x) => x.moves.some((mv) => mv.category === 2 && (mv.boost?.stages ?? 0) > 0));
      return m ? [40, `Dê a ${m.name}: passa os boosts ao trocar.`] : [15, "Ninguém do time usa golpes que sobem atributos."];
    }
    case "EVIOLITE": {
      const m = users.find((x) => canEvolve(x, ctx.lines));
      return m ? [50, `Dê a ${m.name}: ainda evolui, ganha defesas.`] : [5, "Ninguém do time ainda evolui."];
    }
    case "WHITE_HERB": {
      const m = users.find((x) => x.moves.some((mv) => SELF_DROP.test(mv.name) || mv.drawback === "selfDrop"));
      return m ? [40, `Dê a ${m.name}: desfaz a queda de atributos dos golpes dele.`] : [10, "Ninguém do time usa golpes que baixam os próprios atributos."];
    }
    case "MINI_BLACK_HOLE": return say(pick(attackers), 60, "rouba itens do inimigo a cada turno");
    case "LUCKY_EGG": case "GOLDEN_EGG": case "SOOTHE_BELL": { const m = pick((x) => -x.level); return say(m, 35, `o de menor nível (Nv${m?.level ?? "?"})`); }
    default: return null;
  }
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
  if (ORB_ABILITIES[item.id] && !ORB_ABILITIES[item.id].includes(m.abilityName)) return "Só machuca: sem Guts ou habilidade parecida";
  if (item.moveType !== undefined && !m.moves.some((mv) => mv.category !== 2 && mv.type === item.moveType)) return `Sem golpe de ${TYPE_LABELS[item.moveType] ?? "?"}`;
  if (item.id === "EVIOLITE" && lines && !canEvolve(m, lines)) return "Já evoluiu: não faz nada";
  return null;
}
