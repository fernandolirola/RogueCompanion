// Golpe a golpe por regras: uma nota por jogada, a luta feita no papel e a troca só quando o turno dela se paga.
// A unidade é o HP: o dano esperado, com bônus para nocaute e para o efeito que rende mais que atacar agora.
import { PINCH, abilitiesOf, critChance } from "./damage";
import { faster, foeMoves, hitChance, residualFraction, statusLands, turnsLost, works, type DmgFn, type EffFn } from "./recommend";
import type { Action } from "./lookahead";
import { typeEff } from "./type-chart";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

/** reserve: Pokémon do treinador que ainda vão entrar e que dá para conhecer. carry: a linha principal do time, para os rivais. */
export type Env = { b: BattleSnap; dmg: DmgFn; eff: EffFn; reserve?: MonSnap[]; carry?: number | null; /** Vezes que o treinador já recolheu alguém inteiro. */ withdrawals?: number };
export type Why = "ko" | "attack" | "last" | "heal" | "boost" | "drain" | "status" | "lower" | "screen" | "hazard" | "reset" | "guard" | "endure" | "healblock";
export type Play = { move: MoveSnap; target: number; score: number; why: Why; /** Dano esperado em cada inimigo. */ hits?: Map<number, number> };
export type Race = { loss: number; hit: number; turns: number; attacks: boolean };
export type Turn = { promised?: Map<number, number>; done?: Set<string>; goal?: number | null; spare?: Set<number>; /** Proteção usada no turno passado. */ guarded?: boolean };

const MID = 0.925, LOW = 0.85, SAFE = 1.2, WIDE = 0.75, NEVER = -1e4;
const GUARDS = [182, 197], ENDURE = 203, HAZARD: Record<number, string> = { 446: "STEALTH_ROCK", 191: "SPIKES" };
const HAZE = 114, CLEAR_SMOG = 499, HEAL_BLOCK = 377, OCTOLOCK = 753, HEALS = [105, 303, 355, 208, 135, 659, 235, 236, 234];
/** Rapid Spin, Defog, Mortal Spin, Court Change e Tidy Up limpam o campo; Brick Break, Psychic Fangs e Raging Bull quebram telas. */
const CLEANERS = [229, 432, 866, 756, 882], BREAKERS = [280, 706, 873];
/** Desfazem ou punem uma preparação: Haze, Clear Smog, Freezy Frost, Roar, Whirlwind, Dragon Tail, Circle Throw, Topsy-Turvy, Psych Up, Spectral Thief, Encore, Taunt, Yawn, Perish Song, Disable, Torment, Strength Sap, Charm, Feather Dance, Scary Face, Gastro Acid, Transform. */
const UNDO = [HAZE, CLEAR_SMOG, 739, 46, 18, 525, 509, 576, 244, 712, 227, 269, 281, 195, 50, 259, 668, 204, 297, 184, 380, 144];
/** Quem entra depois com uma destas estraga ou copia os aumentos. */
const SPOIL_IN = ["Intimidate", "Imposter", "Neutralizing Gas", "Opportunist"];
/** Golpes que atravessam Protect: Feint, Hyperspace Hole e Fury, Phantom Force, Shadow Force, Mighty Cleave. */
const PIERCE = [364, 593, 621, 566, 467, 910];
const NO_DROP = ["Clear Body", "White Smoke", "Mirror Armor", "Defiant", "Competitive"], BREAKS = ["Mold Breaker", "Teravolt", "Turboblaze"];

const has = (m: MonSnap, ...a: string[]) => abilitiesOf(m).some((x) => a.includes(x));
const usable = (m: MoveSnap) => m.ppLeft !== 0 && !m.blocked && !m.spent;
const item = (m: MonSnap, id: string) => (m.items ?? []).reduce((a, i) => a + (i.id === id ? i.count : 0), 0);
const stage = (m: MonSnap, i: number) => m.statStages[i] ?? 0;
const mult = (s: number) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const clamp = (s: number) => Math.max(-6, Math.min(6, s));
const alive = (l: MonSnap[]) => l.filter((m) => m.hp > 0);
const top = (l: number[]) => Math.max(0, ...l);
const sum = (l: number[]) => l.reduce((a, x) => a + x, 0);
/** Chance de conseguir agir neste turno. */
const acts = (m: MonSnap) => { const n = turnsLost(m); return n >= 1 ? 0 : (1 - n) * (m.statusEffect === 3 ? 7 / 8 : 1); };
const grounded = (m: MonSnap) => !m.types.includes(2) && !has(m, "Levitate");
const at = (m: MonSnap, hp: number): MonSnap => ({ ...m, hp: Math.max(1, hp), hpFraction: Math.max(1, hp) / m.maxHp });
const bounces = (me: MonSnap, foe: MonSnap) => (!has(me, ...BREAKS) && has(foe, "Magic Bounce", "Good as Gold")) || (has(me, "Prankster") && foe.types.includes(16));
/** Eternamax: a barra é longa o bastante para o dano por turno render mais que contra outro chefe. */
const giant = (m: MonSnap) => m.speciesId === 890 && (m.baseStats[0] ?? 0) >= 255;
/** Quem cairia antes de agir ainda vale um pouco: o golpe dele pode errar ou bater menos. */
const maybe = (v: number) => (50 * v) / (50 + v);

/** O dano do jogo é lido pelo uid, com o estado de agora. Estágios e HP imaginados entram como multiplicador. */
export function imagine(e: Env): Env {
  const real = new Map([...e.b.player, ...e.b.enemy, ...e.b.bench, ...(e.reserve ?? [])].map((m) => [m.uid, m]));
  const dmg: DmgFn = (a, t, m) => {
    const a0 = real.get(a.uid) ?? a, t0 = real.get(t.uid) ?? t, d = e.dmg(a0, t0, m);
    if (d <= 0 || ["level", "ohko", "matchHp"].includes(m.scale ?? "")) return d;
    if (m.scale === "halfHp") return (d * t.hp) / Math.max(1, t0.hp);
    const moved = (now: MonSnap, was: MonSnap, i: number) => mult(stage(now, i)) / mult(stage(was, i));
    let r = m.scale === "userHp" ? a.hp / Math.max(1, a0.hp) : 1;
    if (!has(t, "Unaware")) r *= m.atkFrom === "foe" ? moved(t, t0, 0) : moved(a, a0, m.atkFrom === "def" ? 1 : m.category === 0 ? 0 : 2);
    if (!has(a, "Unaware")) r /= moved(t, t0, m.category === 0 || m.hitsDef ? 1 : 3);
    return d * r;
  };
  return { ...e, dmg };
}

const staged = (m: MonSnap, l: { stats: number[]; stages: number }[]): MonSnap => {
  const s = Array.from({ length: 7 }, (_, i) => stage(m, i)), k = has(m, "Contrary") ? -1 : has(m, "Simple") ? 2 : 1;
  for (const c of l) for (const x of c.stats) if (x >= 1 && x <= 7) s[x - 1] = clamp(s[x - 1] + c.stages * k);
  return { ...m, statStages: s };
};
const plain = (m: MonSnap): MonSnap => ({ ...m, statStages: [0, 0, 0, 0, 0, 0, 0] });

/** Pele Áspera e Farpas de Ferro cobram 1/8 do HP por acerto de contato. */
const thorns = (me: MonSnap, foe: MonSnap) => (has(me, "Magic Guard", "Long Reach") || item(me, "PROTECTIVE_PADS") ? 0 : abilitiesOf(foe).filter((x) => x === "Rough Skin" || x === "Iron Barbs").length / 8);
/** Acertos que saem antes de o contato derrubar quem bate. */
function hitsOf(me: MonSnap, foe: MonSnap, m: MoveSnap): number {
  const n = m.hits ?? 1, t = m.flags?.includes("contact") ? thorns(me, foe) * me.maxHp : 0;
  return t > 0 ? Math.min(n, Math.ceil(me.hp / t)) : n;
}

/** Dano máximo de um uso que acerta, com todos os acertos. 0 para o que não funciona agora. */
export function dealt(e: Env, me: MonSnap, foe: MonSnap, m: MoveSnap): number {
  if (m.category === 2 || !usable(m) || !works(m, me, [foe]) || m.fails?.includes(foe.uid) || m.drawback === "delay" || (foe.boss && m.scale === "ohko")) return 0;
  return e.dmg(me, foe, m) * hitsOf(me, foe, m) * (critChance(me, m) >= 1 && !has(foe, "Battle Armor", "Shell Armor") ? 1.5 : 1);
}
/** Focus Punch quase sempre falha; Sucker Punch depende de ele atacar. */
const odds = (foe: MonSnap, m: MoveSnap) => (m.cond === "focus" ? (foe.moves.length && foe.moves.every((x) => x.category === 2) ? 1 : 0.08) : m.cond === "foeAttacks" ? (foe.moves.length && foe.moves.every((x) => x.category === 2) ? 0 : 0.65) : m.drawback === "charge" ? 0.5 : 1);
/** Dano médio com que dá para contar por turno. */
const mean = (e: Env, me: MonSnap, foe: MonSnap, m: MoveSnap) => dealt(e, me, foe, m) * MID * odds(foe, m);
const best = (e: Env, me: MonSnap, foe: MonSnap) => top(me.moves.map((m) => mean(e, me, foe, m)));

const threats = (foe: MonSnap, me: MonSnap) => foeMoves(foe).filter((m) => usable(m) && works(m, foe, [me]));
/** Pior resposta dele: dano médio, já contando crítico quando o golpe costuma dar. */
const reply = (e: Env, foe: MonSnap, me: MonSnap, m: MoveSnap) => { const c = critChance(foe, m); return dealt(e, foe, me, m) * MID * (c >= 0.5 && c < 1 && !has(me, "Battle Armor", "Shell Armor") ? 1.5 : 1); };
export const worstHit = (e: Env, foe: MonSnap, me: MonSnap): number => (acts(foe) <= 0 ? 0 : top(threats(foe, me).map((m) => reply(e, foe, me, m))));
const incoming = (e: Env, me: MonSnap, foes: MonSnap[]) => sum(foes.map((f) => worstHit(e, f, me))) * SAFE;

const prio = (m: MonSnap, v: MoveSnap) => v.priority + (v.category === 2 && has(m, "Prankster") ? 1 : 0);
/** Age antes de todo golpe dele que machuca. Empate de velocidade conta como agir depois. */
function first(e: Env, me: MonSnap, foe: MonSnap, m: MoveSnap): boolean {
  if (acts(foe) <= 0) return true;
  const p = Math.max(-9, ...threats(foe, me).filter((x) => e.dmg(foe, me, x) > 0).map((x) => prio(foe, x)));
  return prio(me, m) > p || (prio(me, m) === p && faster(me, foe, e.b) && !item(foe, "QUICK_CLAW") && !has(foe, "Quick Draw"));
}
/** HP que sobra na hora em que o golpe sai: apanha antes quem é mais lento ou precisa carregar. */
const hpWhenActing = (e: Env, me: MonSnap, foes: MonSnap[], m: MoveSnap) => me.hp - sum(foes.map((f) => worstHit(e, f, me) * SAFE * ((m.drawback === "charge" ? 2 : 1) - (first(e, me, f, m) ? 1 : 0))));

/** Fica com 1 de HP no primeiro golpe. Golpe de vários acertos passa por isso. */
function holds(me: MonSnap, f: MonSnap, m: MoveSnap): boolean {
  if (m.id === 206 || m.id === 610 || item(f, "FOCUS_BAND")) return true;
  return f.hp === f.maxHp && !(m.hits && m.hits > 1) && ((has(f, "Sturdy") && !has(me, ...BREAKS)) || item(f, "FOCUS_SASH") > 0);
}
/** Nocaute garantido na pior rolagem. */
export const finishes = (e: Env, me: MonSnap, f: MonSnap, m: MoveSnap, k = 1): boolean =>
  !f.boss && acts(me) >= 1 && odds(f, m) >= 1 && hitChance(me, f, m) >= 0.999 && !holds(me, f, m) && dealt(e, me, f, m) * k * LOW >= f.hp;

const recoilOf = (m: MoveSnap, d: number, me: MonSnap) => (!m.recoil || has(me, "Magic Guard") || (m.recoil.of === "dealt" && has(me, "Rock Head")) ? 0 : m.recoil.ratio * (m.recoil.of === "max" ? me.maxHp : d));

/** A luta no papel: HP perdido e turnos até limpar o campo com o golpe confiável mais forte. */
export function race(e: Env, me: MonSnap, foes: MonSnap[]): Race {
  let loss = 0, hit = 0, turns = 0, attacks = true;
  for (const f of foes) {
    const a = me.moves.filter((m) => hitChance(me, f, m) >= 0.9).map((m) => ({ m, d: mean(e, me, f, m) * LOW })).filter((x) => x.d > 0).sort((x, y) => y.d - x.d)[0];
    const n = a ? Math.ceil(f.hp / a.d) : 8, h = worstHit(e, f, me) * SAFE;
    loss += h * Math.max(0, n - (a && first(e, me, f, a.m) ? 1 : 0)); hit += h; turns += n; attacks &&= !!a;
  }
  if (foes.length > 1) loss += hit;
  return { loss, hit, turns, attacks };
}

// ---- golpes -------------------------------------------------------------------------------
type Seen = { foes: MonSnap[]; inc: number; direct: number; done: Set<string> };

/** Todas as jogadas de golpe, da melhor para a pior. */
export function rankMoves(e0: Env, me: MonSnap, o: Turn = {}): Play[] {
  const e = imagine(e0), foes = alive(e.b.enemy), promised = o.promised ?? new Map<number, number>(), spare = o.spare ?? new Set<number>(), done = o.done ?? new Set<string>();
  const allies = alive(e.b.player).filter((p) => p.uid !== me.uid), pair = foes.length === 2, trainer = !!e.b.trainerLeft, legal = me.moves.filter((m) => usable(m) && works(m, me, foes));
  const out: Play[] = [], pressure = new Map<Play, number>(), inc = incoming(e, me, foes);
  for (const m of legal) {
    const wide = !!m.spread && m.category !== 2 && foes.length > 1, k = wide ? WIDE : 1, left = hpWhenActing(e, me, foes, m), doomed = left <= 0;
    // Golpe que depende do HP sai com o HP que sobrar.
    const mine = m.scale === "userHp" && !doomed ? at(me, left) : me;
    const clears = foes.every((f) => !done.has(`reset:${f.uid}`) && !doomed && finishes(e, mine, f, m, k)) && (foes.length === 1 || wide);
    const worth = (f: MonSnap) => {
      const d = doomed ? 0 : mean(e, mine, f, m) * k, ko = !doomed && !done.has(`reset:${f.uid}`) && finishes(e, mine, f, m, k);
      // Em duplas, derrubar antes que ele aja poupa o HP que ele tiraria do campo.
      const saved = ko && pair && first(e, me, f, m) ? Math.min(140, sum(alive(e.b.player).map((p) => Math.min(1.5, worstHit(e, f, p) / p.hp) * (p.rootSpeciesId === (o.goal ?? e.carry) ? 65 : 45)))) : 0;
      const v = (f.boss ? d : Math.min(d, m.id === 206 || m.id === 610 ? f.hp - 1 : f.hp)) * hitChance(me, f, m) + (ko ? 100 + 15 * prio(me, m) + saved : 0);
      return spare.has(f.uid) ? -d - (d >= f.hp ? 500 : 0) : (promised.get(f.uid) ?? 0) >= f.hp ? v * 0.1 : v;
    };
    for (const foe of foes) {
      const d = doomed ? 0 : mean(e, mine, foe, m), acc = hitChance(me, foe, m), ko = !doomed && finishes(e, mine, foe, m, k);
      let s = wide ? sum(foes.map(worth)) : worth(foe), why: Why = clears || (ko && !wide) ? "ko" : "attack";
      // Derruba quem ia derrubar este.
      if (clears && first(e, me, foe, m) && worstHit(e, foe, me) >= me.hp) s += 150;
      if (m.spread === "all") for (const a of allies) s -= mean(e, me, a, m) * WIDE * 1.5;
      if (!spare.has(foe.uid)) {
        s += followUp(e, me, foe, foes, m, d, left);
        const x = lasting(e, me, foe, foes, m, { inc, left, d, acc, out: legal, trainer, done });
        if (x && x.score > s) { s = x.score; why = x.why; }
      }
      s -= dropCost(e, me, foes, m, d, clears, trainer) + provoked(e, me, foe, m, d);
      const own = recoilOf(m, Math.min(d, foe.hp), me);
      if (own > 0) { s -= own * 0.8; if (own >= (m.recoil!.of === "max" ? Math.max(0, left) : me.hp)) s *= 0.2; }
      // Mesmo resultado com golpe mais barato: guarda o PP do forte.
      if (((ko && foes.length === 1) || (foe.boss && d > 0)) && m.pp) { const c = Math.min(8, 50 / m.pp + 4 * (1 - Math.min(1, (m.ppLeft ?? m.pp) / m.pp))); s -= Math.min(c, (Math.max(0, s) * c) / (1 + c)); }
      const p: Play = { move: m, target: foe.uid, score: s, why, hits: new Map((wide ? foes : [foe]).map((f) => [f.uid, doomed || m.drawback === "charge" ? 0 : Math.min(f.hp, mean(e, mine, f, m) * k * hitChance(me, f, m) * acts(me))])) };
      if (doomed && m.category !== 2) {
        const late = m.scale === "userHp" ? at(me, 1) : me, hit = (f: MonSnap) => Math.min(f.hp, mean(e, late, f, m) * k) * hitChance(me, f, m) * (spare.has(f.uid) ? -1 : (promised.get(f.uid) ?? 0) >= f.hp ? 0.1 : 1);
        pressure.set(p, sum((wide ? foes : [foe]).map(hit)) - (m.spread === "all" ? sum(allies.map((a) => mean(e, late, a, m) * WIDE * 1.5)) : 0) - recoilOf(m, Math.min(foe.hp, mean(e, late, foe, m) * k), me) * 0.8);
      }
      out.push(p);
    }
  }
  // Nada sai antes do golpe que derruba: vale o que mais machucaria se este sobreviver.
  if (out.every((p) => p.score <= 0)) for (const [p, v] of pressure) if (v > 0) { p.score = maybe(v); p.why = "last"; }
  const seen: Seen = { foes, inc, direct: top(out.map((p) => p.score)), done };
  for (const m of legal) for (const p of tactics(e, me, m, seen, o)) if (!spare.has(p.target) || p.why === "heal") out.push(p);
  // Golpe que derruba o parceiro só quando não sobra outro.
  const harm = (p: Play) => (p.move.spread === "all" ? sum(allies.map((a) => { const x = mean(e, me, a, p.move) * WIDE * SAFE; return x / a.hp + (x >= a.hp ? 3 : 0); })) : 0), kind = out.filter((p) => harm(p) < 3), good = out.filter((p) => p.score > 0);
  const order = (a: Play, c: Play) => c.score - a.score || me.moves.indexOf(a.move) - me.moves.indexOf(c.move);
  return good.length && !good.some((p) => harm(p) < 3) ? good.sort((a, c) => harm(a) - harm(c) || order(a, c)) : (kind.length ? kind : out).sort(order);
}

/** Golpe que sobe os próprios atributos: o que ele rende no turno seguinte. */
function followUp(e: Env, me: MonSnap, foe: MonSnap, foes: MonSnap[], m: MoveSnap, d: number, left: number): number {
  const up = m.category === 2 ? [] : (m.selfStages ?? []).filter((x) => x.stages > 0 && x.chance >= 100);
  if (!up.length || foes.length !== 1 || m.spread || (!e.b.trainerLeft && !foe.boss) || has(me, "Sheer Force", "Contrary") || d <= 0 || d >= foe.hp || left <= 0 || hitChance(me, foe, m) < 0.8 || me.moves.some((x) => finishes(e, me, foe, x))) return 0;
  const next = staged(me, up); if (next.statStages.every((n, i) => n <= stage(me, i))) return 0;
  const hp = left < me.hp ? left : me.hp - incoming(e, next, foes); if (hp <= 0) return 0;
  const rest = foe.hp - d, then = (p: MonSnap) => top(me.moves.filter((x) => hpWhenActing(e, at(p, hp), foes, x) > 0).map((x) => Math.min(rest, mean(e, at(p, hp), foe, x)) * hitChance(p, foe, x)));
  const gain = Math.min(foe.hp * 0.5, Math.max(0, then(next) - then(me)) + Math.max(0, incoming(e, me, foes) - incoming(e, next, foes))) * hitChance(me, foe, m);
  return gain < Math.max(5, d * 0.05) ? 0 : gain;
}

/** Close Combat, Overheat e afins: o que as quedas custam em defesa e no próximo golpe. */
function dropCost(e: Env, me: MonSnap, foes: MonSnap[], m: MoveSnap, d: number, clears: boolean, trainer: boolean): number {
  const down = m.category === 2 ? [] : (m.selfStages ?? []).filter((x) => x.stages < 0 && x.chance >= 100);
  if (!down.length || has(me, "Contrary") || (clears && !trainer)) return 0;
  const after = staged(me, down), more = sum(foes.map((f) => worstHit(e, f, after) - worstHit(e, f, me)));
  return Math.max(0, more) + (trainer || foes.some((f) => f.boss) ? Math.max(0, d - mean(e, after, foes[0], m)) * 0.5 : 0);
}

/** O que o golpe acorda no alvo que fica de pé: Blaze e afins abaixo de 1/3 do HP, e Anger Point com um crítico certo. */
function provoked(e: Env, me: MonSnap, foe: MonSnap, m: MoveSnap, d: number): number {
  if (d <= 0 || d >= foe.hp || m.category === 2) return 0;
  const type = foe.hp > foe.maxHp / 3 && foe.hp - d <= foe.maxHp / 3 ? abilitiesOf(foe).map((a) => PINCH[a]).find((x) => x !== undefined) : undefined, angry = has(foe, "Anger Point") && critChance(me, m) >= 1 && stage(foe, 0) < 6;
  if (type === undefined && !angry) return 0;
  const then = angry ? staged(foe, [{ stats: [1], stages: 12 }]) : foe, more = top(threats(foe, me).map((v) => reply(e, then, me, v) * (v.type === type ? 1.5 : 1))) - worstHit(e, foe, me);
  return Math.max(0, angry ? more : Math.min(more, d * 0.3));
}

const lowers = (e: Env, me: MonSnap, foe: MonSnap) => !e.b.sideTags?.enemy.includes("MIST") && !has(foe, "Contrary", "Full Metal Body") && (has(me, ...BREAKS) || !has(foe, ...NO_DROP));
type Now = { inc: number; left: number; d: number; acc: number; out: MoveSnap[]; trainer: boolean; done: Set<string> };
/** Leech Seed, Salt Cure, sono, paralisia e quedas de atributo: valem a luta longa contra chefe ou muralha. */
function lasting(e: Env, me: MonSnap, foe: MonSnap, foes: MonSnap[], m: MoveSnap, x: Now): { score: number; why: Why } | null {
  const { inc, left, d, acc, trainer } = x, boss = !!foe.boss, survives = inc < me.hp * 0.65, holdsOn = survives || left > me.maxHp * 0.15, bench = alive(e.b.bench).length > 0;
  if (x.done.has(`${m.id}:${foe.uid}`)) return null;
  const nets: { score: number; why: Why }[] = [], add = (score: number, why: Why) => nets.push({ score, why });
  if (boss && me.hpFraction > 0.5 && m.category === 2 && (m.inflict === 3 || m.inflict === 4) && !bounces(me, foe) && statusLands(foe, m, e.b) && e.eff(foe, m.type, me) > 0 && !m.fails?.includes(foe.uid)) add(70 * acc, "status");
  const quick = me.moves.some((v) => finishes(e, me, foe, v)) || (foes.length === 1 && !foe.boss?.index && me.moves.some((v) => usable(v) && v.drawback !== "charge" && hitChance(me, foe, v) >= 0.9 && !holds(me, foe, v) && dealt(e, me, foe, v) * odds(foe, v) * LOW >= foe.hp && hpWhenActing(e, me, foes, v) >= left));
  if (quick) return nets.sort((a, c) => c.score - a.score)[0] ?? null;
  if (m.dot === "seed" || m.dot === "salt") {
    const wall = trainer && foe.hp > best(e, me, foe) * 2, lands = !has(foe, "Magic Guard") && !foe.dots?.includes(m.dot) && (m.dot === "salt" ? mean(e, me, foe, m) > 0 : !foe.types.includes(11) && !has(foe, "Liquid Ooze") && !(m.category === 2 ? bounces(me, foe) : mean(e, me, foe, m) <= 0));
    if ((boss || wall) && lands) {
      const chip = foe.maxHp * (m.dot === "seed" || foe.types.includes(10) || foe.types.includes(8) ? 1 / 8 : 1 / 16), heals = (has(foe, "Poison Heal") && (foe.statusEffect === 1 || foe.statusEffect === 2)) || item(foe, "LEFTOVERS") > 0 || foe.moves.some((v) => usable(v) && v.category === 2 && !!v.heal);
      const fed = m.dot === "seed" ? Math.min(chip * 2, me.maxHp - me.hp + inc) * 0.5 : 0, turns = heals ? 4 : wall ? 3 : 2.5;
      if (holdsOn) add((d + chip * turns + fed + 45) * acc, "drain");
      else if (bench) add(left > 0 ? (d + chip * 2.5 + fed) * acc : maybe(chip * 2.5 * acc), "drain");
    }
  }
  const down = (m.foeStages ?? []).filter((c) => c.stages < 0 && c.chance >= 100);
  if (boss && down.length && lowers(e, me, foe) && !(m.category === 2 && bounces(me, foe)) && !(m.category !== 2 && (has(me, "Sheer Force") || mean(e, me, foe, m) <= 0 || (has(foe, "Shield Dust") && !has(me, ...BREAKS))))) {
    const hurts = (i: number) => down.some((c) => c.stats.includes(i)) && stage(foe, i - 1) > -4, soft = staged(foe, down); let gain = 0;
    if ((hurts(3) && foe.moves.some((v) => v.category === 1 && v.power >= 60)) || (hurts(1) && foe.moves.some((v) => v.category === 0 && v.power >= 60))) {
      const relief = (p: MonSnap) => Math.max(0, worstHit(e, foe, p) - worstHit(e, soft, p)), all = relief(me) * 1.5 + top(alive(e.b.bench).map(relief)) * 0.25;
      if (all > 0) gain = d + all;
    }
    if (m.category !== 2 && hurts(4) && down.some((c) => c.stages <= -2)) {
      const open = sum([me, ...alive(e.b.bench)].map((p) => top(p.moves.filter((v) => v.category === 1).map((v) => mean(e, p, soft, v) - mean(e, p, foe, v)))).sort((a, c) => c - a).slice(0, 2));
      if (open > 0) gain = d * acc + Math.min(foe.hp * 0.5, open * 2) + 30;
    }
    if (gain > 0) { if (holdsOn) add(gain * acc, "lower"); else if (bench) add(maybe(gain * acc), "lower"); }
  }
  const pick = nets.sort((a, c) => c.score - a.score)[0];
  return pick ? (pick.why === "drain" && giant(foe) ? { ...pick, score: pick.score * (m.dot === "seed" ? 1.25 : 1.15) } : pick) : null;
}

/** Golpes que não miram dano. A nota soma ao melhor ataque só quando o turno se paga. */
function tactics(e: Env, me: MonSnap, m: MoveSnap, x: Seen, o: Turn): Play[] {
  const { foes, inc, direct, done } = x, foe = foes[0], one = foes.length === 1, trainer = !!e.b.trainerLeft, reserve = alive(e.reserve ?? []), left = me.hp - inc, bench = alive(e.b.bench).length > 0;
  const play = (score: number, why: Why, t: MonSnap = foe): Play[] => [{ move: m, target: t.uid, score, why }];
  const fastClear = one && me.moves.some((v) => finishes(e, me, foe, v) && first(e, me, foe, v)), kills = one && me.moves.some((v) => finishes(e, me, foe, v)), quick = foes.every((f) => first(e, me, f, m));
  if (m.id === HAZE || m.id === CLEAR_SMOG) {
    const all = m.id === HAZE, t = foes.find((f) => !done.has(`reset:${f.uid}`) && f.statStages.some((n) => n > 0) && (all || mean(e, me, f, m) > 0));
    if (!t || kills) return [];
    const then = foes.map((f) => (all || f === t ? plain(f) : f)), team = alive(e.b.player), team2 = all ? team.map(plain) : team;
    const hurt = (us: MonSnap[], them: MonSnap[]) => sum(them.map((f) => top(threats(f, us[0]).map((v) => { const l = us.map((p) => dealt(e, f, p, v) * MID); return v.spread ? sum(l) * (us.length > 1 ? WIDE : 1) : top(l); })))), push = (us: MonSnap[], them: MonSnap[]) => sum(us.map((p) => top(them.flatMap((f) => p.moves.map((v) => Math.min(f.hp, mean(e, p, f, v)))))));
    const gain = (hurt(team, foes) - hurt(team2, then)) * 2 + push(team2, then) - push(team, foes), v = gain * (all ? 1 : hitChance(me, t, m)), late = hpWhenActing(e, me, foes, m) <= 0;
    if (gain < Math.max(20, me.maxHp * 0.08, direct * 1.25) || (late && !bench)) return [];
    return play(late ? maybe(v) : direct + Math.min(100, 20 + (v / me.maxHp) * 30), "reset", t);
  }
  if (m.category !== 2) return [];
  if (HEALS.includes(m.id) && m.heal) {
    const before = me.hp - (quick ? 0 : inc);
    if (fastClear || before <= 0 || (kills && left > 0)) return [];
    const back = Math.min(m.heal * me.maxHp, me.maxHp - before), drain = residualFraction(me, e.b) * me.maxHp, waitHp = left - drain, canWait = waitHp > 0 && (quick || waitHp > inc), urgent = !canWait;
    const end = before + back - (quick ? inc : 0) - drain, net = end - me.hp;
    // Os golpes dele estão no fim do PP: curar até acabarem vence a luta que o ataque não vence.
    if (one && quick && foe.movesComplete !== false && me.hpFraction < 0.95) {
      const pool = threats(foe, me).filter((v) => reply(e, foe, me, v) > 0), pp = sum(pool.map((v) => v.ppLeft ?? 99));
      if (pp > 0 && pp <= 3 && end > 0 && me.hp + Math.min(0, net) * pp > 0 && best(e, me, foe) * pp < foe.hp) return play(direct + 40, "heal");
    }
    if (me.hpFraction >= 0.6 && canWait) return [];
    if (net < Math.max(5, me.maxHp * 0.08) || end <= 0) return [];
    if (!quick && me.moves.some((v) => mean(e, me, foe, v) > 0) && !(end >= me.maxHp && (has(me, "Sturdy") || item(me, "FOCUS_SASH"))) && inc / SAFE >= end) return [];
    if (!urgent && !foes.some((f) => f.boss) && best(e, me, foe) >= foe.hp * 0.5 && !trainer && inc < me.hp * 0.8) return [];
    return play(direct + (urgent ? 80 + Math.min(20, (net / me.maxHp) * 100) : Math.min(80, 25 + (net / me.maxHp) * 100)), "heal");
  }
  if (m.id === HEAL_BLOCK) {
    if (!one || (!foe.boss && !trainer) || bounces(me, foe) || has(foe, "Aroma Veil") || done.has(`${m.id}:${foe.uid}`)) return [];
    const heal = Math.floor(foe.maxHp / 16) * Math.min(4, item(foe, "LEFTOVERS")) + (foe.moves.some((v) => v.category === 2 && v.heal) ? foe.maxHp / 8 : 0), b = best(e, me, foe), net = b - heal, gain = heal * Math.min(5, net > 0 ? Math.ceil(foe.hp / net) : 5);
    if (heal < foe.maxHp * 0.02 || gain <= b * 1.25 || (inc >= me.hp && !(has(me, "Sturdy") && me.hp === me.maxHp && !has(foe, ...BREAKS)))) return [];
    return play(direct + Math.min(80, 20 + (gain / foe.maxHp) * 200), "healblock");
  }
  if (m.guard === "phys" || m.guard === "spec") {
    const tag = m.guard === "phys" ? "REFLECT" : "LIGHT_SCREEN", side = e.b.sideTags?.player ?? [];
    if (side.includes(tag) || side.includes("AURORA_VEIL") || done.has(tag) || fastClear || inc >= me.hp * 0.6 || foes.some((f) => threats(f, me).some((v) => BREAKERS.includes(v.id)))) return [];
    const team = alive(e.b.player), cut = 1 - (e.b.double ? 1 / 3 : 1 / 2), hit = (f: MonSnap, up: boolean) => top(threats(f, me).map((v) => { const l = team.map((p) => dealt(e, f, p, v) * MID * (up && !has(f, "Infiltrator") && (v.category === 0) === (m.guard === "phys") ? cut : 1)); return v.spread ? sum(l) : top(l); }));
    const saved = sum(foes.map((f) => Math.max(0, hit(f, false) - hit(f, true)))) * SAFE * ((trainer && e.b.trainerLeft!.alive > foes.length) || foes.some((f) => f.boss) ? 3 : 2);
    return saved <= inc + Math.max(10, me.maxHp * 0.08) ? [] : play(direct + Math.min(70, 20 + (saved / me.maxHp) * 100), "screen");
  }
  if (HAZARD[m.id]) {
    const cycling = (e.withdrawals ?? 0) >= 2 && alive([...e.b.player, ...e.b.bench]).length >= 3, clean = (f: MonSnap) => has(f, "Magic Bounce") || f.moves.some((v) => CLEANERS.includes(v.id)), limit = me.hp * (cycling ? 0.8 : 0.5);
    if (!trainer || fastClear || e.b.sideTags?.enemy.includes(HAZARD[m.id]) || done.has(HAZARD[m.id]) || inc >= limit || [...foes, ...reserve].some(clean)) return [];
    const hurt = reserve.filter((f) => !has(f, "Magic Guard") && !item(f, "HEAVY_DUTY_BOOTS") && (m.id === 446 || grounded(f))), gain = (cycling ? 1.5 : 1) * sum(hurt.map((f) => (f.maxHp / 8) * (m.id === 446 ? typeEff(5, f.types) : 1)));
    return hurt.length < 2 || gain < Math.max(30, best(e, me, foe) * 1.25, inc * 1.5) ? [] : play(direct + Math.min(60, 20 + (gain / foe.maxHp) * 50), "hazard");
  }
  if (m.id === ENDURE) {
    // Aguentar com 1 de HP só rende quando a baga que dispara muda o turno seguinte.
    if (!one || o.guarded || fastClear || left > 0 || me.hp <= 1 || residualFraction(me, e.b) > 0 || has(foe, "Unnerve", "As One")) return [];
    // Sem um golpe que mata e quase nunca erra, a baga pode nem disparar e o turno se perde.
    if (!threats(foe, me).some((v) => reply(e, foe, me, v) >= me.hp && (v.accuracy < 0 || v.accuracy >= 90))) return [];
    const rip = has(me, "Ripen") ? 2 : 1, bag = (me.items ?? []).filter((i) => i.id === "BERRY" && i.count > 0 && i.berry !== undefined).map((i) => i.berry!);
    const up = bag.filter((b) => b >= 3 && b <= 7 && stage(me, b - 3) < 6), fed = bag.includes(0) ? (me.maxHp / 4) * rip : 0; if (!up.length && !fed) return [];
    const next = staged(at(me, 1 + fed), up.map((b) => ({ stats: [b - 2], stages: rip })));
    const wins = next.moves.some((v) => finishes(e, next, foe, v) && first(e, next, foe, v)), stays = next.hp > worstHit(e, foe, next) * SAFE && best(e, next, foe) > 0;
    return wins || stays ? play(direct + (wins ? 90 : 50), "endure") : [];
  }
  if (GUARDS.includes(m.id)) {
    // Proteger só rende quando o dano por turno supera a cura dele, e nunca duas vezes seguidas.
    if (o.guarded || foes.some((f) => has(f, "Unseen Fist") || f.moves.some((v) => PIERCE.includes(v.id))) || (one && fastClear) || ((me.dots?.length || me.statusEffect) && me.hpFraction < 0.5) || inc <= 0) return [];
    const wears = (f: MonSnap) => { if (has(f, "Magic Guard")) return false; const own = f.dots ?? [], set = [...own, ...(!own.includes("seed") && (done.has(`73:${f.uid}`) || done.has(`738:${f.uid}`)) && !f.types.includes(11) ? ["seed"] : []), ...(!own.includes("salt") && done.has(`864:${f.uid}`) ? ["salt"] : [])], d = sum(set.map((t) => (t === "seed" ? (has(f, "Liquid Ooze") ? 0 : 1 / 8) : t === "salt" ? (f.types.includes(10) || f.types.includes(8) ? 1 / 8 : 1 / 16) : 0))); return d > 0 && (d * f.maxHp >= f.hp || d > item(f, "LEFTOVERS") / 16 + (has(f, "Poison Heal") && f.statusEffect ? 1 / 8 : 0) + (e.b.terrain === 3 && grounded(f) ? 1 / 16 : 0)); };
    return foes.some(wears) ? play(direct + 30, "guard") : [];
  }
  if (m.id === OCTOLOCK) {
    if (left <= me.maxHp * 0.15 || hpWhenActing(e, me, foes, m) <= 0) return [];
    return foes.flatMap((f) => {
      if (f.types.includes(7) || f.trapped || f.dots?.includes("trap") || bounces(me, f) || !lowers(e, me, f) || done.has(`${m.id}:${f.uid}`) || (!f.boss && (!trainer || f.hp <= best(e, me, f) * 2))) return [];
      const team = alive([...e.b.player, ...e.b.bench]), gain = (n: number) => { const soft = staged(f, [{ stats: [2, 4], stages: -n }]); return sum(team.map((p) => Math.min(f.hp, best(e, p, soft)) - Math.min(f.hp, best(e, p, f))).sort((a, c) => c - a).slice(0, 2)); };
      const v = (gain(1) + gain(me.hp - inc * 2 > me.maxHp * 0.15 ? 2 : 1)) * hitChance(me, f, m);
      return v < Math.max(30, direct * 1.25) ? [] : play(direct + Math.min(90, 20 + (v / me.maxHp) * 40), "lower", f);
    });
  }
  const up = (m.selfStages ?? (m.boost ? [m.boost] : [])).filter((c) => c.stages > 0);
  return up.some((c) => c.stats.some((i) => i === 1 || i === 3)) && !m.heal && !m.recoil && !m.dot ? prepare(e, me, m, x, reserve) : [];
}

/** Preparação: só com golpe barato a levar e quando a luta inteira fica mais curta. */
function prepare(e: Env, me: MonSnap, m: MoveSnap, x: Seen, reserve: MonSnap[]): Play[] {
  const { foes, direct } = x, trainer = !!e.b.trainerLeft, waiting = trainer && !reserve.some((f) => has(f, ...SPOIL_IN)) ? Math.max(0, e.b.trainerLeft!.alive - foes.length) : 0;
  if (me.hpFraction < 0.72 || me.statusEffect || me.dots?.length || acts(me) < 1 || (!waiting && !foes.some((f) => f.boss))) return [];
  const spoils = (v: MoveSnap) => usable(v) && (UNDO.includes(v.id) || (v.category === 2 && (v.inflict === 2 || v.inflict === 3 || v.inflict === 4)) || v.dot === "seed" || v.dot === "salt" || v.dot === "curse" || v.scale === "ohko");
  if ([...foes, ...reserve].some((f) => has(f, "Unaware")) || foes.some((f) => !f.moves.length || f.moves.some(spoils))) return [];
  const next = staged(me, m.selfStages ?? [m.boost!]);
  if (next.statStages.every((n, i) => n <= stage(me, i))) return [];
  const hurts = (p: MonSnap) => sum(foes.map((f) => worstHit(e, f, p))) * 1.35, now = hurts(me), later = hurts(next), hit = Math.max(now, later);
  if (hit > me.maxHp * 0.19 || me.hp - hit - later < me.maxHp * 0.55) return [];
  const ready = at(next, me.hp - hit), power = (p: MonSnap, f: MonSnap) => top(p.moves.filter((v) => v.drawback !== "charge" && hitChance(p, f, v) >= 0.85).map((v) => dealt(e, p, f, v) * odds(f, v) * LOW * (foes.length > 1 && v.spread ? WIDE : 1)));
  const uses = (p: MonSnap, l: MonSnap[]) => sum(l.map((f) => Math.ceil(f.hp / Math.max(1, power(p, f)))));
  if (foes.some((f) => power(me, f) <= 0 || power(ready, f) <= 0)) return [];
  if (waiting && reserve.length && foes.length === 1) {
    // Treinador com reservas à vista: a conta segue por todos que faltam, com o HP que sobra.
    const line = [...foes, ...reserve], a = race(e, me, line), c = race(e, ready, line), saved = a.turns - c.turns - 1, spared = a.loss - c.loss - hit;
    if (!c.attacks || c.loss > ready.hp - me.maxHp * 0.4) return [];
    return (saved >= 1 && spared >= 0) || (saved >= -1 && spared >= Math.max(20, me.maxHp * 0.15)) ? [{ move: m, target: foes[0].uid, score: direct + Math.min(75, 28 + Math.max(0, saved) * 12), why: "boost" }] : [];
  }
  const before = uses(me, foes), after = uses(ready, foes), gain = before - after, guards = later < now * 0.85 && later <= me.maxHp * 0.1, shield = foes.some((f) => f.boss && power(ready, f) > power(me, f) * 1.15) && hit <= me.maxHp * 0.08;
  if ((!waiting && before <= 1) || (gain < 1 && !guards && !shield) || (gain < 2 && hit > me.maxHp * 0.1 && !guards)) return [];
  return [{ move: m, target: foes[0].uid, score: direct + Math.min(75, 28 + gain * 12), why: "boost" }];
}

// ---- trocas -------------------------------------------------------------------------------
/** HP perdido ao entrar com armadilhas do nosso lado. */
export function entryCost(e: Env, m: MonSnap): number {
  if (has(m, "Magic Guard") || item(m, "HEAVY_DUTY_BOOTS")) return 0;
  const t = e.b.sideTags?.player ?? [], spikes = t.includes("SPIKES") ? (e.b.fieldTurns?.tags.find((x) => x.tag === "SPIKES" && x.side !== 2)?.layers ?? 1) : 0;
  return (t.includes("STEALTH_ROCK") ? Math.floor((m.maxHp * typeEff(5, m.types)) / 8) : 0) + (spikes && (grounded(m) || t.includes("GRAVITY")) ? Math.floor(m.maxHp / (10 - 2 * spikes)) : 0);
}
const useless = (e: Env, m: MonSnap, foes: MonSnap[]) => foes.length > 0 && foes.every((f) => best(e, m, f) <= 0);
const clearsNow = (e: Env, m: MonSnap, foes: MonSnap[]) => m.moves.some((v) => (foes.length === 1 || v.spread) && foes.every((f) => finishes(e, m, f, v, foes.length > 1 ? WIDE : 1) && first(e, m, f, v)));

/** O turno que a troca custa se paga? */
function worthSwitch(e: Env, now: MonSnap, next: MonSnap, foes: MonSnap[]): boolean {
  if (now.hp <= 0) return true;
  if (foes.length === 1 && clearsNow(e, now, foes)) return false;
  const stay = race(e, now, foes), swap = race(e, next, foes), total = swap.loss + swap.hit;
  if (!swap.attacks || swap.hit >= next.hp) return false;
  const x = at(next, next.hp - swap.hit);
  if (!race(e, x, foes).attacks || sum(foes.map((f) => (x.moves.some((m) => mean(e, x, f, m) > 0 && first(e, x, f, m)) ? 0 : worstHit(e, f, x) * SAFE))) >= x.hp) return false;
  if (!stay.attacks) return true;
  if (stay.turns <= 2 && stay.loss < now.hp * 0.3) return false;
  if (stay.loss >= now.hp && total < next.hp) return true;
  // Quem já se preparou e aguenta fica.
  if (now.statStages.slice(0, 5).some((n) => n > 0) && stay.hit < now.hp * 0.5 && stay.loss < now.hp * 0.6) {
    const bare = race(e, { ...now, statStages: now.statStages.map((n, i) => (i < 5 && n > 0 ? 0 : n)) }, foes);
    if ((bare.turns > stay.turns || bare.loss - stay.loss > Math.max(5, now.maxHp * 0.05)) && stay.turns <= swap.turns + 2) return false;
  }
  return stay.loss - total > Math.max(10, now.maxHp * 0.15) || stay.turns > swap.turns + 2;
}

/** Quanto este Pokémon serve contra o campo agora. free: já está em campo ou entra sem apanhar. */
export function counter(e0: Env, m: MonSnap, foes: MonSnap[], free: boolean): number {
  if (m.hp <= 0) return NEVER;
  const e = imagine(e0), x = free ? m : at(m, m.hp - entryCost(e, m) - incoming(e, m, foes));
  if (!free && m.hp - entryCost(e, m) - incoming(e, m, foes) <= 0) return NEVER;
  const l = x.moves.filter((v) => !free || hpWhenActing(e, x, foes, v) > 0), push = sum(foes.map((f) => Math.min(1.5, top(l.map((v) => mean(e, x, f, v))) / Math.max(1, f.hp))));
  const hit = free && foes.length === 1 && clearsNow(e, x, foes) ? 0 : incoming(e, x, foes), bosses = foes.filter((f) => f.boss);
  const chip = bosses.some((f) => !has(f, "Magic Guard") && l.some((v) => usable(v) && ((v.dot === "salt" && !f.dots?.includes("salt") && mean(e, x, f, v) > 0) || (v.dot === "seed" && !f.dots?.includes("seed") && !f.types.includes(11) && !has(f, "Liquid Ooze") && !bounces(x, f)))));
  const control = bosses.length > 0 && l.some((v) => usable(v) && (v.guard === "spec" || bosses.some((f) => lowers(e, x, f) && (v.foeStages ?? []).some((c) => c.chance >= 100 && ((c.stats.includes(4) && c.stages <= -2 && stage(f, 3) > -4) || (c.stats.includes(3) && c.stages < 0 && stage(f, 2) > -4))))));
  if (push <= 0 && !chip && !control) return -1e3;
  return push * 180 + (chip ? 70 : 0) + (control ? 25 : 0) + (hit < Math.max(1, x.hp) ? 70 : -140) - Math.min(4, hit / Math.max(1, x.hp)) * 100 + x.hpFraction * 20;
}

type Look = { value: number; turns: number; loss: number; mateLoss: number; safe: boolean; own: boolean; productive: boolean; cost: number; mateCost: number };
/** O que a perda pesa para o resto da corrida: fração do HP, quanto falta para cair e se ele se cura sozinho. */
function wear(m: MonSnap, loss: number, next: number): number {
  const drain = (m.statusEffect === 1 || m.statusEffect === 2 || m.statusEffect === 6) && !has(m, "Magic Guard") ? m.maxHp / 8 : 0, cost = Math.max(0, loss) + drain, after = Math.max(0, m.hp - cost);
  const ease = 1 + (item(m, "LEFTOVERS") || m.items?.some((i) => i.id === "BERRY" && i.berry === 0) ? 0.2 : 0) + (m.moves.some((v) => usable(v) && HEALS.includes(v.id)) ? 0.25 : 0);
  return cost / m.maxHp / ease + cost / Math.max(1, m.hp) + Math.max(0, (next + drain - after) / m.maxHp) + Math.max(0, Math.log((m.hp + m.maxHp * 0.05) / (after + m.maxHp * 0.05))) * 0.35;
}
type Way = { hits: number[]; early: Set<number>; before: number; raw: number; chip: number; mate: number };
/** Os melhores ataques dele contra o campo, sem os que machucam demais o parceiro. */
function ways(e: Env, m: MonSnap, foes: MonSnap[], mate?: MonSnap): Way[] {
  const out: Way[] = [], act = acts(m) || 0.5;
  for (const v of m.moves.filter((x) => usable(x) && works(x, m, foes))) {
    const wide = !!v.spread && foes.length > 1, k = v.spread && foes.length + (mate && v.spread === "all" ? 1 : 0) > 1 ? WIDE : 1, left = hpWhenActing(e, m, foes, v), turns = v.drawback === "charge" ? 2 : 1, ally = mate && v.spread === "all" ? mean(e, m, mate, v) * k : 0;
    if (mate && (ally >= mate.hp * 0.45 || ally * SAFE >= mate.hp)) continue;
    const chips = (f: MonSnap) => !has(f, "Magic Guard") && !!v.dot && !f.dots?.includes(v.dot) && ((v.dot === "salt" && mean(e, m, f, v) > 0) || (v.dot === "seed" && !f.types.includes(11) && !has(f, "Liquid Ooze") && !bounces(m, f)));
    for (const [i, f] of foes.entries()) {
      if (v.category === 2 && !chips(f)) continue;
      const hit = (q: MonSnap) => (Math.min(q.hp, mean(e, m, q, v) * k) * hitChance(m, q, v) * act) / turns, early = new Set<number>();
      if (left > 0 && turns === 1) foes.forEach((q, j) => { if ((j === i || wide) && finishes(e, m, q, v, k) && first(e, m, q, v)) early.add(j); });
      out.push({ hits: foes.map((q, j) => (left > 0 && (j === i || wide) ? hit(q) : 0)), early, before: me0(m, left), raw: hit(f), chip: chips(f) && left > 0 ? Math.min(f.maxHp / 8, f.hp / 4) : 0, mate: ally });
      if (wide) break;
    }
  }
  return out.sort((a, c) => sum(c.hits) + c.chip - sum(a.hits) - a.chip || a.before - c.before).slice(0, 10);
}
const me0 = (m: MonSnap, left: number) => Math.max(0, m.hp - left);
const IDLE: Way = { hits: [], early: new Set(), before: 0, raw: 0, chip: 0, mate: 0 };

/** A troca de golpes até limpar o campo, junto com o parceiro em duplas: quanto rende e quanto custa. */
export function forecast(e: Env, m: MonSnap, foes: MonSnap[], mate?: MonSnap, entry = 0): Look {
  const x = at(m, m.hp - entry), total = sum(foes.map((f) => f.hp)), mine = ways(e, x, foes, mate), theirs = mate ? ways(e, mate, foes, x) : [], hit = incoming(e, x, foes), mateHit = mate ? incoming(e, mate, foes) : 0;
  let pick: Look | null = null;
  for (const a of mine.length ? mine : [IDLE]) for (const c of theirs.length ? theirs : [IDLE]) {
    const early = new Set([...a.early, ...c.early]), damage = sum(foes.map((f, i) => Math.min(f.hp, (a.hits[i] ?? 0) + (c.hits[i] ?? 0)))) + a.chip + c.chip, clear = early.size === foes.length, turns = clear ? 1 : Math.max(1, Math.ceil(total / Math.max(1, damage)));
    const rest = foes.filter((_, i) => !early.has(i)), back = incoming(e, x, rest), mateBack = mate ? incoming(e, mate, rest) : 0, more = Math.max(0, Math.min(4, turns - 1) - 1);
    const loss = entry + c.mate + Math.max(clear ? 0 : Math.min(a.before, hit), back + back * more), mateLoss = mate ? a.mate + Math.max(clear ? 0 : Math.min(c.before, mateHit), mateBack + mateBack * more) : 0;
    const productive = damage > 0, own = sum(a.hits) + a.chip > 0 && loss < m.hp, safe = productive && loss < m.hp && (!mate || mateLoss < mate.hp), cost = wear(m, loss, back), mateCost = mate ? wear(mate, mateLoss, mateBack) : 0;
    const value = (safe ? 250 : 0) + Math.min(1.5, damage / Math.max(1, total)) * 100 - Math.min(8, cost) * 45 - Math.min(8, mateCost) * 35 + Math.min(1, (a.raw + c.raw) / Math.max(1, total)) * 8;
    if (!pick || value > pick.value) pick = { value, turns, loss, mateLoss, safe, own, productive, cost, mateCost };
  }
  return pick!;
}

const RIVALS = new Set([8, 25, 55, 95, 145, 195]);
type SwapOpts = { goal?: number | null; busy?: Set<number> };
/** Troca para este turno, ou null para ficar. goal é o Pokémon que está farmando: fica em campo enquanto ganha. */
export function chooseSwitch(e0: Env, me: MonSnap, { goal = null, busy = new Set() }: SwapOpts = {}): number | null {
  const e = imagine(e0), foes = alive(e.b.enemy), bench = alive(e.b.bench).filter((m) => !busy.has(m.uid)), mate = alive(e.b.player).find((p) => p.uid !== me.uid), trainer = !!e.b.trainerLeft, boss = foes.some((f) => f.boss);
  if (!foes.length || !bench.length || me.trapped) return null;
  if (goal !== null) { const f = farmed(e, me, foes, bench, goal, mate); if (f !== undefined) return f; }
  const carry = goal ?? e.carry ?? null;
  if (trainer && foes.length === 1 && !e.b.double && carry !== null && RIVALS.has(e.b.wave) && (me.rootSpeciesId === carry || bench.some((m) => m.rootSpeciesId === carry))) return rival(e, me, foes[0], bench, carry);
  // Sem golpe que sirva, ou prestes a cair numa dupla: quem apanha bem menos entra.
  const immune = useless(e, me, foes), risk = incoming(e, me, foes), chip = immune && rankMoves(e0, me).some((p) => p.score > 0 && (p.move.dot || p.move.inflict));
  if (!chip && (immune ? !(foes.length === 2 && mate && clearsNow(e, mate, foes)) : foes.length === 2 && risk >= me.hp * 0.8 && !clearsNow(e, me, foes))) {
    const l = bench.flatMap((m) => {
      const hit = incoming(e, m, foes), hp = m.hp - entryCost(e, m) - hit; if (useless(e, m, foes) || hp <= Math.max(1, m.maxHp * 0.1)) return [];
      const x = at(m, hp), push = top(x.moves.filter((v) => hpWhenActing(e, x, foes, v) > 0).map((v) => { const d = foes.map((f) => Math.min(f.hp, mean(e, x, f, v)) * hitChance(x, f, v)); return v.spread ? sum(d) * WIDE : top(d); }));
      return push <= 0 || (!immune && hit >= risk * 0.65) ? [] : [{ m, push, hit, rest: hp / m.maxHp }];
    }).sort((a, c) => (immune ? c.push - a.push || c.rest - a.rest || a.hit - c.hit : a.hit - c.hit || c.push - a.push || c.rest - a.rest))[0];
    if (l) return l.m.uid;
  }
  if (!trainer && !boss && !foes.some((f) => f.shiny)) {
    const now = forecast(e, me, foes, mate), p = now.productive ? null : rankMoves(e0, me)[0];
    if ((now.safe && now.turns === 1 && now.loss === 0 && now.mateLoss === 0) || (p && p.score > 0 && p.move.category === 2)) return null;
    const urgent = !now.productive || (!now.own && now.loss >= me.hp), better = (x: Look) => x.cost + x.mateCost < now.cost + now.mateCost && x.value > now.value + 8;
    const l = bench.flatMap((m) => { const cost = entryCost(e, m) + incoming(e, m, foes); return cost >= m.hp ? [] : [{ m, x: forecast(e, m, foes, mate, cost) }]; }).sort((a, c) => c.x.value - a.x.value);
    return l.find(({ x }) => (x.safe || (urgent && !!mate && x.own && !now.own && x.mateLoss <= now.mateLoss)) && ((urgent && x.value > now.value + 25) || (x.safe && better(x)) || (!urgent && x.value > now.value + 35 && x.turns + 1 < now.turns)))?.m.uid ?? null;
  }
  // Um efeito que vale mais que atacar segura quem sobrevive para usá-lo.
  if (acts(me) >= 1) { const p = rankMoves(e0, me)[0]; if (p && !["ko", "attack", "last", "status", "drain"].includes(p.why) && hpWhenActing(e, me, foes, p.move) > 0) return null; }
  const pick = bench.filter((m) => worthSwitch(e, me, m, foes)).map((m) => ({ m, v: counter(e, m, foes, false) + coreBonus(m, carry, e) })).sort((a, c) => c.v - a.v)[0];
  return pick && pick.v > counter(e, me, foes, true) + coreBonus(me, carry, e) ? pick.m.uid : null;
}
const coreBonus = (m: MonSnap, carry: number | null, e: Env) => (carry !== null && m.rootSpeciesId === carry && m.hpFraction >= 0.55 && !(e.b.double && e.b.player.some((p) => p.uid !== m.uid && p.rootSpeciesId === carry)) ? 65 : 0);

/** Quem está farmando entra e fica sempre que dá conta. undefined: decide como sempre. */
function farmed(e: Env, me: MonSnap, foes: MonSnap[], bench: MonSnap[], goal: number, mate?: MonSnap): number | null | undefined {
  const g = me.rootSpeciesId === goal ? me : bench.find((m) => m.rootSpeciesId === goal), ok = g && (() => { const r = race(e, g, foes); return !useless(e, g, foes) && r.attacks && r.loss + (g === me ? 0 : r.hit) < g.hp; })();
  if (ok) return g === me ? null : worthSwitch(e, me, g, foes) ? g.uid : null;
  // Este vai cair: entra quem vence mais rápido e ainda fica de pé.
  const stay = race(e, me, foes);
  if (foes.length === 1 && !foes[0].boss && stay.loss >= me.hp) {
    const l = bench.map((m) => ({ m, r: race(e, m, foes) })).filter(({ m, r }) => r.attacks && r.loss + r.hit + Math.max(5, m.maxHp * 0.1) < m.hp).sort((a, c) => a.r.turns - c.r.turns || a.r.loss + a.r.hit - c.r.loss - c.r.hit)[0];
    if (l) return l.m.uid;
  }
  if (mate?.rootSpeciesId === goal) return undefined;
  const hit = sum(foes.map((f) => worstHit(e, f, me))), ko = me.moves.some((v) => (foes.length === 1 || v.spread) && foes.every((f) => finishes(e, me, f, v, foes.length > 1 ? WIDE : 1)));
  return (ko && hit < me.hp) || clearsNow(e, me, foes) || ((stage(me, 0) > 0 || stage(me, 2) > 0) && me.hpFraction > 0.45 && hit < me.hp && !useless(e, me, foes)) ? null : undefined;
}

/** Rival: a principal só sai diante de um golpe que derruba, e só entra quem paga a entrada e responde. */
function rival(e: Env, me: MonSnap, f: MonSnap, bench: MonSnap[], carry: number): number | null {
  const main = me.rootSpeciesId === carry, stay = forecast(e, me, [f]);
  const done = me.moves.some((v) => v.drawback !== "charge" && hitChance(me, f, v) >= 0.999 && !holds(me, f, v) && !f.boss?.index && dealt(e, me, f, v) * odds(f, v) * LOW >= f.hp && hpWhenActing(e, me, [f], v) > 0);
  if (done || (main && (stay.own || incoming(e, me, [f]) < me.hp))) return null;
  return bench.filter((m) => (main || m.rootSpeciesId === carry) && acts(m) === 1).flatMap((m) => {
    const cost = entryCost(e, m) + incoming(e, m, [f]); if (cost >= m.hp) return [];
    const x = at(m, m.hp - cost), moves = x.moves.filter((v) => v.drawback !== "charge" && hpWhenActing(e, x, [f], v) > 0 && hitChance(x, f, v) >= 0.9 && dealt(e, x, f, v) * odds(f, v) * LOW >= Math.max(1, f.hp * 0.15)); if (!moves.length) return [];
    const r = forecast(e, { ...m, moves }, [f], undefined, cost);
    return !r.own || r.loss + Math.max(1, m.maxHp * 0.1) >= m.hp || (!main && stay.own && !(r.turns + 1 < stay.turns && r.loss <= stay.loss)) ? [] : [{ m, r }];
  }).sort((a, c) => a.r.turns - c.r.turns || a.r.cost - c.r.cost)[0]?.m.uid ?? null;
}

/** Quem entra depois de um nocaute, ou na troca livre antes da luta. */
export function chooseEntry(e0: Env, options: MonSnap[], goal: number | null = null): number | null {
  const e = imagine(e0), foes = alive(e.b.enemy), l = alive(options), mate = alive(e.b.player).find((p) => !options.some((m) => m.uid === p.uid)), g = l.find((m) => m.rootSpeciesId === goal);
  if (g) { const r = race(e, g, foes); if (!foes.length || (!useless(e, g, foes) && r.attacks && r.loss + entryCost(e, g) < g.hp)) return g.uid; }
  if (foes.length && !e.b.trainerLeft && !foes.some((f) => f.boss || f.shiny)) {
    const rows = l.flatMap((m) => { const c = entryCost(e, m); return c >= m.hp ? [] : [{ m, x: forecast(e, m, foes, mate, c) }]; }).sort((a, c) => c.x.value - a.x.value);
    const r = rows.find((q) => q.x.safe) ?? rows.find((q) => q.x.own) ?? rows.find((q) => q.x.productive) ?? rows[0]; if (r) return r.m.uid;
  }
  const free = l.every((m) => !entryCost(e, m)), rank = (f: boolean) => l.map((m) => ({ m, v: counter(e, f ? m : at(m, m.hp - entryCost(e, m)), foes, f) + coreBonus(m, goal ?? e.carry ?? null, e) })).sort((a, c) => c.v - a.v), a = rank(free);
  // Todos cairiam antes de agir: vale quem mais machucaria se sobreviver.
  return (free && a.every((r) => r.v <= -1e3) ? l.map((m) => ({ m, v: sum(foes.map((f) => best(e, m, f) / Math.max(1, f.hp))) - incoming(e, m, foes) / Math.max(1, m.hp) })).sort((p, c) => c.v - p.v) : a)[0]?.m.uid ?? null;
}

// ---- o turno ------------------------------------------------------------------------------
const plainHit = (p?: Play) => !!p && p.score > 0 && p.move.category !== 2 && p.move.drawback !== "charge" && (p.why === "ko" || p.why === "attack");
/** Em duplas, prefere o golpe que completa o do parceiro sem desperdiçar dano. */
function together(own: Play[], mate: Play[], foes: MonSnap[]): Play[] {
  const other = mate.filter(plainHit).slice(0, 8);
  if (foes.length !== 2 || !plainHit(own[0]) || !other.length || !plainHit(mate[0])) return own;
  return own.map((p) => {
    if (!plainHit(p) || !sum([...(p.hits?.values() ?? [])])) return p;
    const plus = top(other.map((c) => c.score * 0.2 + sum(foes.map((f) => { const x = p.hits?.get(f.uid) ?? 0, y = c.hits?.get(f.uid) ?? 0; return Math.min(f.hp, x + y) * 0.6 - Math.max(0, x + y - f.hp) * 0.35; }))));
    return { ...p, score: p.score + plus * 0.45 };
  }).sort((a, c) => c.score - a.score);
}

type TurnOpts = { canSwitch?: boolean; goal?: number | null; spare?: Set<number>; guarded?: Set<number> };
/** O turno inteiro: em duplas, o segundo sabe o que o primeiro já resolve. */
export function turn(e: Env, o: TurnOpts = {}): Map<number, Action> {
  const out = new Map<number, Action>(), promised = new Map<number, number>(), done = new Set<string>(), busy = new Set<number>(), im = imagine(e), foes = alive(e.b.enemy), team = alive(e.b.player);
  let sent: Play | undefined;
  for (const me of team) {
    const to = o.canSwitch === false && !useless(im, me, foes) ? null : chooseSwitch(e, me, { goal: o.goal, busy });
    if (to !== null) { busy.add(to); out.set(me.uid, { to }); continue; }
    const rank = (m: MonSnap) => rankMoves(e, m, { promised, done, goal: o.goal, spare: o.spare, guarded: o.guarded?.has(m.uid) }), mate = team.find((m) => m.uid !== me.uid);
    const p = (mate ? together(rank(me), sent ? [sent] : out.has(mate.uid) ? [] : rank(mate), foes) : rank(me))[0];
    if (!p) continue;
    sent = p; out.set(me.uid, { move: p.move, target: p.target }); note(im, me, p, foes, promised, done);
  }
  return out;
}
/** Guarda o que esta jogada já resolve, para o parceiro não repetir. */
export function note(e: Env, me: MonSnap, p: Play, foes: MonSnap[], promised: Map<number, number>, done: Set<string>): void {
  if (p.why === "reset") for (const f of foes) if (p.move.id === HAZE || f.uid === p.target) done.add(`reset:${f.uid}`);
  if (p.why === "screen") done.add(p.move.guard === "phys" ? "REFLECT" : "LIGHT_SCREEN");
  if (HAZARD[p.move.id]) done.add(HAZARD[p.move.id]);
  done.add(`${p.move.id}:${p.target}`);
  const wide = !!p.move.spread && foes.length > 1;
  if (p.move.category === 2 || p.move.drawback === "charge" || acts(me) < 1) return;
  for (const f of foes) if ((wide || f.uid === p.target) && hitChance(me, f, p.move) >= 0.999 && hpWhenActing(e, me, foes, p.move) > 0) { const d = dealt(e, me, f, p.move) * odds(f, p.move) * LOW * (wide ? WIDE : 1); promised.set(f.uid, (promised.get(f.uid) ?? 0) + (holds(me, f, p.move) ? Math.min(d, f.hp - 1) : d)); }
}
