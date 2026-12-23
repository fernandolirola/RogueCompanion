// Nota de um conjunto de 4 golpes: lutas simuladas contra um inimigo de cada tipo, com valores esperados em vez de sorteio.
import { lazy, tx } from "./i18n";
import { abilitiesOf, averagedStats, CRIT, critChance, estimateDamage } from "./damage";
import { EVO_GAIN, EVO_NEAR, canEvolveWith, evoOf, evoWhen } from "./evo-moves";
import { DELAYED, FACADE, HEX_LIKE, NEVER_KO, REST, SELF_FAINT } from "./move-facts";
import { moveTier } from "./movesets";
import { TYPE_COUNT, typeEff, uncoveredTypes } from "./type-chart";
import type { MonSnap, MoveSnap } from "./types";
import { STAT_LABELS, TYPE_LABELS } from "./ui/text";

export type RunCtx = { wave?: number; modeId?: number | null };

const GRASS = 11, FIRE = 9, ELECTRIC = 12, POISON = 3, STEEL = 8, WATER = 10, GHOST = 7, GROUND = 4, DRAGON = 15;
const SPLASH = 150;
const PSN = 1, TOX = 2, PAR = 3, SLP = 4, FRZ = 5, BRN = 6;
const ENDLESS_MODES = [1, 2];
const MAX_TURNS = 12;
/** Turnos de ataque entre uma cura completa e a próxima (10 ondas): um golpe com menos PP que isso acaba no meio. */
const PP_NEED = 12;
/** Escudos de um chefe comum: cada golpe quase sempre para no próximo escudo. */
const BOSS_SEGMENTS = 3;
export const ABSORB: Record<string, number> = {
  Levitate: GROUND, "Earth Eater": GROUND, "Flash Fire": FIRE, "Well-Baked Body": FIRE, "Water Absorb": WATER, "Dry Skin": WATER, "Storm Drain": WATER,
  "Volt Absorb": ELECTRIC, "Lightning Rod": ELECTRIC, "Motor Drive": ELECTRIC, "Sap Sipper": GRASS,
};

type Foe = {
  types: number[]; boss: boolean; hp: number; spe: number; atk: number;
  /** Dano físico e especial por turno em você, em parte do seu HP. */
  phys: number; spec: number; weight: number;
};
type Prep = {
  mv: MoveSnap; attack: boolean; acc: number; avail: number;
  /** Dano por uso em parte do HP de cada inimigo, sem boosts. */
  dmg: number[];
  atkStat: number; turns: number; skip: number; good: boolean; opener: boolean;
};
type Traits = { magicGuard: boolean; rockHead: boolean; sheer: boolean; stage: number };
export type SetSim = { mon: MonSnap; ab: Traits; foes: Foe[]; myHp: number; mySpe: number; leftovers: number; shell: number; prep: Map<number, Prep>; ctx: RunCtx };

const itemCount = (m: MonSnap, id: string) => m.items?.find((i) => i.id === id)?.count ?? 0;
const stageMult = (s: number) => (s >= 0 ? (2 + Math.min(6, s)) / 2 : 2 / (2 + Math.min(6, -s)));

/** Inimigo médio daquele tipo no nível do seu Pokémon: evoluído depois do nível 30, chefe mais forte. */
function foeMon(types: number[], level: number, boss: boolean): MonSnap {
  const b = (level < 20 ? 55 : level < 35 ? 68 : level < 60 ? 80 : 88) + (boss ? 10 : 0);
  return { uid: -1, name: "", speciesId: 0, rootSpeciesId: 0, level, hp: 1, maxHp: 1, hpFraction: 1, types, teraType: null, terastallized: false, abilityName: "",
    abilityIndex: 0, shiny: false, nature: null, ivs: null, stats: averagedStats([b, b, b, b, b, b], level), baseStats: [b, b, b, b, b, b], statStages: [], moves: [], revealedMoveIds: [], iconKey: "", iconFrame: "" };
}

/** Prepara o Pokémon para comparar vários conjuntos: as contas de dano por golpe ficam guardadas. */
export function prepare(mon: MonSnap, others: MonSnap[], ctx: RunCtx = {}): SetSim {
  const base: MonSnap = { ...mon, statStages: [], statusEffect: 0, hpFraction: 1 };
  const stats = base.stats ?? averagedStats(base.baseStats, base.level);
  const holes = new Set(others.length ? uncoveredTypes(others) : []);
  const immune = abilitiesOf(base).map((a) => ABSORB[a]).filter((t) => t !== undefined);
  const foes: Foe[] = [];
  const add = (types: number[], boss: boolean, weight: number) => {
    const f = foeMon(types, base.level, boss);
    const hit = (category: 0 | 1) => {
      // O inimigo também tem golpes de outros tipos: a melhor resistência só corta até a metade.
      const best = Math.max(0.5, ...types.map((t) => (immune.includes(t) ? 0 : typeEff(t, base.types))));
      const stab = { id: 0, name: "", type: types[0], power: 75, accuracy: -1, category, priority: 0 } as MoveSnap;
      return estimateDamage(f, base, stab, best) / Math.max(1, stats[0]);
    };
    foes.push({ types, boss, hp: f.stats![0], spe: f.stats![5], atk: f.stats![1], phys: hit(0), spec: hit(1), weight });
  };
  const endless = ctx.modeId != null && ENDLESS_MODES.includes(ctx.modeId);
  for (let t = 0; t < TYPE_COUNT; t++) {
    const w = holes.has(t) ? 1.5 : 1;
    add([t], false, w);
    add([t], true, w * (endless ? 0.9 : 0.65));
  }
  // Eternatus fecha o Clássico; perto do fim ele pesa como vários tipos.
  if (ctx.modeId === 0 && (ctx.wave ?? 0) >= 100) add([POISON, DRAGON], true, (ctx.wave ?? 0) >= 170 ? 6 : 3);
  const abs = abilitiesOf(base), magicGuard = abs.includes("Magic Guard");
  const ab: Traits = { magicGuard, rockHead: magicGuard || abs.includes("Rock Head"), sheer: abs.includes("Sheer Force"), stage: abs.includes("Contrary") ? -1 : abs.includes("Simple") ? 2 : 1 };
  return { mon: base, ab, foes, myHp: stats[0], mySpe: stats[5], leftovers: itemCount(mon, "LEFTOVERS") / 16, shell: itemCount(mon, "SHELL_BELL") / 8, prep: new Map(), ctx };
}

function prepMove(s: SetSim, mv: MoveSnap): Prep {
  const hit = s.prep.get(mv.id);
  if (hit && hit.mv === mv) return hit;
  const attack = mv.category !== 2;
  const wide = 0.05 * itemCount(s.mon, "WIDE_LENS");
  const noGuard = abilitiesOf(s.mon).includes("No Guard");
  const hustle = mv.category === 0 && abilitiesOf(s.mon).includes("Hustle") ? 0.8 : 1;
  const acc = mv.accuracy < 0 || noGuard ? 1 : Math.min(1, (mv.accuracy / 100) * hustle + wide);
  const crit = attack ? (1 + critChance(s.mon, mv) / 2) / (1 + CRIT / 2) : 1;
  const dmg = s.foes.map((f) => {
    if (!attack) return 0;
    const e = typeEff(mv.type, f.types);
    if (e <= 0) return 0;
    if (mv.scale === "level") return s.mon.level / f.hp;
    if (mv.scale === "ohko") return f.boss ? 0 : 1;
    if (mv.scale === "halfHp" || mv.scale === "matchHp") return 0;
    const own = foeStub(f, s.mon.level);
    const facade = mv.id === FACADE && ["TOXIC_ORB", "FLAME_ORB"].some((o) => itemCount(s.mon, o)) ? 2 : 1;
    return (estimateDamage(s.mon, own, mv, e) * (mv.hits ?? 1) * facade * crit) / f.hp;
  });
  const benefit = !!mv.drain || !!mv.dot || !!mv.effect || !!mv.selfStages?.some((x) => x.stages > 0) || !!mv.foeStages?.length;
  const p: Prep = {
    mv, attack, acc, dmg, avail: Math.min(1, (mv.pp ?? 15) / PP_NEED),
    atkStat: mv.atkFrom === "def" ? 2 : mv.atkFrom === "foe" ? -1 : mv.category === 0 ? 1 : 3,
    turns: mv.drawback === "charge" ? 2 : 1, skip: mv.drawback === "recharge" ? 1 : 0,
    good: attack && benefit,
    opener: !attack ? !!(mv.inflict || mv.boost || mv.selfStages?.some((x) => x.stages > 0) || mv.foeStages?.some((x) => x.stages < 0) || (mv.dot && (mv.dot !== "curse" || s.mon.types.includes(GHOST))) || mv.guard || mv.regen)
      : mv.dot === "salt" || mv.dot === "seed" || mv.cond === "first",
  };
  s.prep.set(mv.id, p);
  return p;
}

const stubs = new Map<string, MonSnap>();
function foeStub(f: Foe, level: number): MonSnap {
  const k = `${f.types.join()}:${f.boss}:${level}`;
  let m = stubs.get(k);
  if (!m) { if (stubs.size > 400) stubs.clear(); m = foeMon(f.types, level, f.boss); stubs.set(k, m); }
  return m;
}

type State = { hp: number; stages: number[]; skip: number };
type Plan = { open: Prep | null; times: number; main: Prep | null };

const statusTakes = (st: number, types: number[], mv: MoveSnap) =>
  st === BRN ? !types.includes(FIRE)
    : st === PAR ? !types.includes(ELECTRIC) && !(mv.type === ELECTRIC && types.includes(GROUND))
      : st === PSN || st === TOX ? !types.includes(POISON) && !types.includes(STEEL)
        : st === FRZ ? !types.includes(14) : true;

/** Uma luta com um plano fixo. Devolve a nota (0 a 1) e deixa HP e boosts em st para a próxima. */
function duel(s: SetSim, set: Prep[], fi: number, st: State, plan: Plan): number {
  const f = s.foes[fi];
  let foe = 1, turn = 0, t = 0, opened = 0, skip = st.skip, healed = 0, sacrificed = false;
  st.skip = 0;
  let salt = 0, seed = 0, trap = 0, curse = 0, burn = 0, par = 0, pois = 0, tox = 0, toxN = 0, sleep = 0, sleepT = 0, regen = 0, physCut = 1, specCut = 1, screenT = 0;
  const fs = [0, 0, 0, 0, 0, 0, 0];
  const heal = set.find((p) => !p.attack && (p.mv.heal || p.mv.sap || p.mv.id === REST));
  const { magicGuard, rockHead, sheer, stage: contrary } = s.ab;

  const power = (p: Prep): number => {
    const mv = p.mv;
    if (!p.attack) return 0;
    let d = mv.scale === "halfHp" ? foe / 2 : mv.scale === "matchHp" ? (f.boss ? 0 : Math.max(0, foe - (st.hp * s.myHp) / f.hp)) : p.dmg[fi];
    if (d <= 0) return 0;
    const fixed = mv.scale === "halfHp" || mv.scale === "matchHp" || mv.scale === "level" || mv.scale === "ohko";
    if (!fixed) {
      d *= (p.atkStat > 0 ? stageMult(st.stages[p.atkStat]) : stageMult(fs[1])) / stageMult(fs[mv.category === 0 || mv.hitsDef ? 2 : 4]);
      if (mv.scale === "userHp") d *= Math.max(0.05, st.hp);
      if (mv.scale === "boosts") d *= 1 + st.stages.reduce((a, x) => a + Math.max(0, x), 0);
      if (HEX_LIKE.includes(mv.id)) d *= 1 + Math.min(1, burn + par + pois + tox + sleep);
    }
    switch (mv.cond) {
      case "first": if (turn > 0) return 0; break;
      case "foeAsleep": d *= sleep; break;
      case "selfAsleep": return 0;
      case "focus": d *= Math.max(0.05, sleep); break;
      case "foeAttacks": d *= 0.75 * (1 - sleep); break;
      case "rare": d *= 0.1; break;
    }
    if (DELAYED.includes(mv.id)) d *= 0.75;
    if (f.boss && (mv.hits ?? 1) < 2) { const seg = 1 / BOSS_SEGMENTS; if (d > seg) d = seg + (d - seg) * 0.25; }
    if (NEVER_KO.includes(mv.id)) d = Math.min(d, Math.max(0, foe - 0.02));
    return d * p.acc;
  };
  /** Golpe que mais tira por turno, contando recarga e carga. */
  const best = (not?: Prep): Prep | null => {
    let b: Prep | null = null, bv = 0;
    for (const p of set) {
      if (p === not) continue;
      if (!p.attack) continue;
      const pw = power(p);
      let v = Math.min(pw, foe * 1.05) / (p.turns + p.skip * (pw >= foe ? 0.5 : 1));
      if (p.mv.drawback === "selfKo") v *= 0.35;
      if (v > bv) { b = p; bv = v; }
    }
    return b;
  };
  const speedy = () => s.mySpe * stageMult(st.stages[5]) > f.spe * stageMult(fs[5]) * (par > 0.5 ? 0.5 : 1);
  const hitMe = () => {
    const ph = (f.phys * stageMult(fs[1]) * (1 - 0.5 * burn) * physCut) / stageMult(st.stages[2]);
    const sp = (f.spec * stageMult(fs[3]) * specCut) / stageMult(st.stages[4]);
    // Média de 3/4 dos turnos atacando: o resto são golpes de status e erros.
    return 0.75 * 0.5 * (ph + sp) * (1 - sleep) * (1 - par / 8);
  };
  const bump = (arr: number[], stats: number[], n: number) => { for (const x of stats) if (x >= 1 && x <= 5) arr[x] = Math.max(-6, Math.min(6, arr[x] + n)); };
  const inflict = (st2: number, p: number, mv: MoveSnap) => {
    if (!statusTakes(st2, f.types, mv)) return;
    const free = 1 - Math.min(1, burn + par + pois + tox + sleep);
    const q = p * free;
    if (st2 === BRN) burn += q; else if (st2 === PAR) par += q; else if (st2 === PSN) pois += q;
    else if (st2 === TOX) tox += q; else if (st2 === SLP || st2 === FRZ) { sleep += q; sleepT = 2; }
  };

  while (turn < MAX_TURNS && st.hp > 0 && foe > 0) {
    let used: Prep | null = null;
    if (skip > 0) skip--;
    else {
      const incoming = hitMe();
      if (plan.open && opened < plan.times && !(plan.open.mv.cond === "first" && turn > 0)) { used = plan.open; opened++; }
      else if (heal && healed < 5 && st.hp < 0.55 && (heal.mv.heal ?? 0.5) > incoming * 1.1 && foe > power(best() ?? heal)) { used = heal; healed++; }
      else {
        const b = best();
        // O golpe com efeito é usado enquanto nada derruba agora.
        const m = plan.main ? power(plan.main) : 0;
        used = plan.main && b && m > 0 && (m >= foe || power(b) < foe) ? plan.main : b;
      }
    }
    const first = used ? used.mv.priority > 0 || (used.mv.priority === 0 && speedy()) : speedy();
    let dealt = 0, gain = 0, frac = 1;
    if (used) {
      const mv = used.mv, rel = used.acc * used.avail;
      if (used.attack) {
        const next = used.avail < 1 ? best(used) : null, alt = next?.mv.drawback === "selfKo" ? null : next;
        const d = used.avail * power(used) + (1 - used.avail) * (alt ? power(alt) : 0.03);
        dealt = Math.min(foe, d);
        if (d > foe && d > 0) frac = foe / d;
        if (mv.drain) gain += (dealt * f.hp / s.myHp) * mv.drain * used.avail;
        if (mv.recoil && !magicGuard && !(rockHead && mv.recoil.of === "dealt")) gain -= mv.recoil.of === "max" ? mv.recoil.ratio * rel : (dealt * f.hp / s.myHp) * mv.recoil.ratio * used.avail;
        if (mv.drawback === "selfKo") sacrificed = true;
        gain += (dealt * f.hp / s.myHp) * s.shell;
        if (mv.effect && !sheer) {
          if (mv.effect.status) inflict(mv.effect.status, (rel * mv.effect.chance) / 100, mv);
          // O recuo só poupa dano se o alvo ainda está de pé para atacar.
          if (mv.effect.flinch && first && foe - dealt > 1e-6) gain += hitMe() * (rel * mv.effect.chance) / 100;
        }
      } else if (used === heal) {
        gain += (mv.sap ? Math.min(1, (f.atk * stageMult(fs[1])) / s.myHp) : mv.id === REST ? 1 : mv.heal ?? 0.5) * used.avail;
        if (mv.id === REST) skip = 2;
      } else if (mv.recoil?.of === "max") gain -= mv.recoil.ratio;
      if (mv.inflict) inflict(mv.inflict, rel, mv);
      if (mv.dot === "salt") salt = Math.max(salt, rel);
      if (mv.dot === "seed" && !f.types.includes(GRASS)) seed = Math.max(seed, rel);
      if (mv.dot === "trap") trap = Math.max(trap, rel);
      if (mv.dot === "curse" && s.mon.types.includes(GHOST)) { curse = 1; gain -= 0.5; }
      if (mv.regen) regen = mv.regen;
      if (mv.guard) { screenT = 5; if (mv.guard !== "spec") physCut = 0.5; if (mv.guard !== "phys") specCut = 0.5; }
      for (const x of mv.selfStages ?? (mv.boost ? [{ ...mv.boost, chance: 100 }] : [])) if (!(sheer && used.attack && x.stages > 0)) bump(st.stages, x.stats, (x.stages * contrary * x.chance * rel) / 100);
      for (const x of mv.foeStages ?? []) if (!(sheer && used.attack)) bump(fs, x.stats, (x.stages * x.chance * rel) / 100);
      if (foe - dealt > 0) skip += used.turns - 1 + used.skip;
      else st.skip = used.skip;
    }
    foe -= dealt;
    const over = foe <= 1e-6;
    st.hp -= hitMe() * (over ? (first ? 0.4 * frac : frac) : 1);
    if (sacrificed) { st.hp = 0; break; }
    if (st.hp <= 0) break;
    st.hp = Math.min(1, st.hp + gain + s.leftovers + regen);
    t += over ? frac : 1;
    if (!over) {
      toxN++;
      const wet = f.types.includes(WATER) || f.types.includes(STEEL);
      const dots = salt * (wet ? 1 / 8 : 1 / 16) + seed / 8 + trap / 8 + curse / 4 + burn / 16 + pois / 8 + tox * Math.min(toxN, 6) / 16;
      const last = foe;
      foe -= dots;
      st.hp = Math.min(1, st.hp + (Math.min(last, seed / 8) * f.hp) / s.myHp);
      if (sleepT > 0 && --sleepT === 0) sleep = 0;
      if (screenT > 0 && --screenT === 0) { physCut = 1; specCut = 1; }
    }
    turn++;
  }
  if (sacrificed) return 0.25 * (1 - Math.max(0, foe));
  // Com cura sobrando, dá para se curar antes de fechar a luta.
  if (foe <= 1e-6 && st.hp > 0 && heal && healed < 5 && st.hp < 0.85) {
    const rest = heal.mv.id === REST;
    // Rest custa mais dois turnos dormindo.
    const net = (rest ? 1 : heal.mv.heal ?? 0.5) - hitMe() * (rest ? 3 : 1);
    if (net > 0.1) { st.hp = Math.min(1, st.hp + net * heal.avail); t += rest ? 3 : 1; }
  }
  if (foe <= 1e-6 && st.hp > 0) return 0.5 + 0.38 * st.hp + 0.12 / Math.sqrt(Math.max(0.5, t) * 2);
  const dealtAll = 1 - Math.max(0, foe);
  st.hp = Math.max(0, st.hp);
  return 0.45 * dealtAll + 0.1 * st.hp;
}

const fresh = (): State => ({ hp: 1, stages: [0, 0, 0, 0, 0, 0], skip: 0 });

function plansOf(set: Prep[]): Plan[] {
  const opens: { open: Prep | null; times: number }[] = [{ open: null, times: 0 }];
  for (const p of set) {
    if (!p.opener) continue;
    opens.push({ open: p, times: 1 });
    if (!p.attack && (p.mv.boost || p.mv.selfStages?.some((x) => x.stages > 0)) && !p.mv.recoil) opens.push({ open: p, times: 2 });
  }
  const mains: (Prep | null)[] = [null, ...set.filter((p) => p.good)];
  return opens.flatMap((o) => mains.map((main) => ({ ...o, main })));
}

/** Nota esperada de cada luta (0 a 1), na ordem de s.foes, com o melhor plano para cada inimigo. */
function fights(s: SetSim, set: Prep[]): number[] {
  const plans = plansOf(set);
  return s.foes.map((f, i) => {
    let best = 0, lead = 0;
    for (const plan of plans) {
      const st = fresh();
      let v = duel(s, set, i, st, plan);
      if (!f.boss) {
        // Segunda luta seguida, contra outro tipo: HP e boosts continuam, sem abrir de novo.
        lead = Math.max(lead, v);
        if (v < lead - 0.12) continue;
        const j = (i + 14) % (2 * TYPE_COUNT);
        const next = st.hp > 0 && v >= 0.5 ? duel(s, set, j, st, { open: null, times: 0, main: plan.main }) : 0;
        // Os boosts ficam enquanto ele não sai de campo, então a luta seguinte vale por várias.
        v = st.stages.some((x) => x > 0.5) && next > v ? (v + 2 * next) / 3 : 0.5 * (v + next);
      }
      if (v > best) best = v;
    }
    return best;
  });
}

/** Golpe de status sem efeito que a simulação conheça (Protect, Stealth Rock, golpe fora da lista): vale um pouco, pela nota da espécie. */
const unknownStatus = (p: Prep) => !p.attack && !p.opener && !p.mv.heal && !p.mv.sap && p.mv.id !== REST;
const priorOf = (s: SetSim, p: Prep) => (SELF_FAINT.includes(p.mv.id) || p.mv.id === SPLASH ? 0 : 0.004 + 0.012 * moveTier(s.mon.speciesId, p.mv.id).value);

/** PP que o golpe precisa ter: só a parte das lutas em que ele é o que mais tira HP do conjunto, com um mínimo de 4 usos. */
function withPp(s: SetSim, set: Prep[]): Prep[] {
  const rate = (p: Prep, i: number) => (p.dmg[i] * p.acc) / (p.turns + p.skip);
  return set.map((p) => {
    if (!p.attack || p.avail >= 1) return p;
    let led = 0, all = 0;
    s.foes.forEach((f, i) => { all += f.weight; if (set.every((o) => o === p || rate(o, i) < rate(p, i))) led += f.weight; });
    return { ...p, avail: Math.min(1, (p.mv.pp ?? 15) / Math.max(4, (PP_NEED * led) / all)) };
  });
}

/** Nota do conjunto, de 0 a 100. */
export function setScore(s: SetSim, moves: MoveSnap[]): number {
  const set = withPp(s, moves.map((m) => prepMove(s, m)));
  if (!set.length) return 0;
  const v = fights(s, set);
  let sum = 0, w = 0;
  s.foes.forEach((f, i) => { sum += v[i] * f.weight; w += f.weight; });
  let total = sum / w;
  const priors = set.filter((p) => unknownStatus(p)).map((p) => priorOf(s, p)).sort((a, b) => b - a);
  total += (priors[0] ?? 0) + 0.3 * (priors[1] ?? 0);
  // Entre dois golpes que quase não ajudam, sai o que depende de condição.
  const sleeps = set.some((p) => p.mv.inflict === SLP);
  total -= 0.01 * set.filter((p) => p.mv.cond && p.mv.cond !== "foeAttacks" && !(p.mv.cond === "foeAsleep" && sleeps)).length;
  // Batalha dupla: golpe em área acerta os dois.
  if (set.some((p) => p.attack && p.mv.spread === "both" && p.mv.power >= 70)) total += 0.004;
  // Segundo tipo de ataque: garante dano contra imunidade e habilidade que absorve.
  if (new Set(set.filter((p) => p.attack && !p.mv.cond).map((p) => p.mv.type)).size > 1) total += 0.01;
  return 100 * total;
}

/** Força de cada um do time, de 0 a 1, pela nota do conjunto contra inimigos do nível médio do time. O 1 é quem carrega o time. */
export function teamPower(party: MonSnap[], ctx: RunCtx = {}): Map<number, number> {
  const lv = party.reduce((a, m) => a + m.level, 0) / Math.max(1, party.length);
  const raw = party.map((m) => Math.max(1, setScore(prepare(m, [], ctx), m.moves) + 0.6 * (m.level - lv)));
  const top = Math.max(1, ...raw);
  return new Map(party.map((m, i) => [m.uid, raw[i] / top]));
}

/** Quanto a nota do conjunto atual sobe com mais uma pilha do item. */
export function itemGain(mon: MonSnap, id: string, ctx: RunCtx = {}): number {
  const items = mon.items ?? [], n = itemCount(mon, id);
  const more = { ...mon, items: [...items.filter((i) => i.id !== id), { id, count: n + 1 }] };
  return setScore(prepare(more, [], ctx), mon.moves) - setScore(prepare(mon, [], ctx), mon.moves);
}

/** Tipos de inimigo em que o golpe é o que mais tira HP no conjunto. */
function leads(s: SetSim, mv: MoveSnap, set: MoveSnap[]): number[] {
  const ps = set.map((m) => prepMove(s, m));
  const me = prepMove(s, mv);
  const out: number[] = [];
  s.foes.forEach((f, i) => {
    if (f.boss || f.types.length > 1) return;
    const v = (p: Prep) => p.dmg[i] * p.acc / (p.turns + p.skip);
    if (v(me) > 0 && typeEff(mv.type, f.types) >= 2 && ps.every((p) => p === me || v(p) <= v(me) * 1.001)) out.push(f.types[0]);
  });
  return out;
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : tx`${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const STATUS_WHY: Record<number, string> = lazy({ [PSN]: "envenena", [TOX]: "envenena cada vez mais", [PAR]: "paralisa", [SLP]: "faz dormir", [FRZ]: "congela", [BRN]: "queima" });

/** Por que o golpe entra no conjunto, em poucas palavras. */
export function whyMove(s: SetSim, mv: MoveSnap, set: MoveSnap[]): string {
  const up = (mv.selfStages ?? []).filter((x) => x.stages > 0);
  const upText = up.length ? tx`sobe ${list([...new Set(up.flatMap((x) => x.stats))].map((x) => STAT_LABELS[x] ?? "?"))}` : "";
  if (mv.category === 2) {
    if (mv.id === REST) return tx("cura tudo, mas dorme 2 turnos");
    if (mv.sap) return tx("cura e baixa o ataque do alvo");
    if (mv.heal) return tx`cura ${Math.round(mv.heal * 100)}% do HP`;
    if (mv.dot === "seed") return tx("tira HP por turno e cura você");
    if (mv.dot === "curse") return tx("tira 25% do HP do alvo por turno");
    if (upText || mv.boost) return upText || tx`sobe ${list((mv.boost?.stats ?? []).map((x) => STAT_LABELS[x] ?? "?"))}`;
    if (mv.inflict) return STATUS_WHY[mv.inflict] ?? tx("status no alvo");
    if (mv.guard) return tx("corta o dano que o time leva");
    return tx("efeito útil fora do dano");
  }
  const bits: string[] = [];
  if (mv.drain) bits.push(tx`cura ${Math.round(mv.drain * 100)}% do dano`);
  if (mv.dot === "salt") bits.push(tx("tira HP por turno, bom em chefe"));
  if (mv.dot === "seed") bits.push(tx("tira HP por turno e cura você"));
  if (upText) bits.push(tx`${upText} ao bater`);
  if (mv.priority > 0) bits.push(tx("age primeiro"));
  if (mv.effect?.flinch && mv.priority <= 0) bits.push(tx`${mv.effect.chance}% de fazer o alvo perder o turno`);
  if ((mv.critStage ?? 0) > 0) bits.push(tx("acerta crítico com mais frequência"));
  const best = leads(s, mv, set);
  if (best.length) bits.push(tx`o mais forte contra ${list(best.slice(0, 3).map((x) => TYPE_LABELS[x] ?? "?"))}`);
  if (!bits.length) bits.push(s.mon.types.includes(mv.type) ? tx("dano STAB constante") : tx`cobre com ${TYPE_LABELS[mv.type] ?? "?"}`);
  return bits.slice(0, 2).join(", ");
}

/** Problema do golpe que sai. */
export function whyDrop(s: SetSim, mv: MoveSnap, set: MoveSnap[]): string {
  if (mv.cond === "focus") return tx("falha se você apanhar antes");
  if (mv.cond === "foeAsleep") return tx("só funciona com o alvo dormindo");
  if (mv.cond === "selfAsleep") return tx("só funciona dormindo");
  if (mv.cond === "first") return tx("só funciona no primeiro turno");
  if (mv.cond === "rare") return tx("quase nunca funciona");
  if (mv.drawback === "selfKo") return tx("derruba você junto");
  if (mv.drawback === "recharge") return tx("perde o turno seguinte");
  if (mv.drawback === "charge") return tx("gasta um turno carregando");
  if (mv.category === 2) return tx("ajuda menos que um golpe melhor");
  const twin = set.find((o) => o.id !== mv.id && o.category !== 2 && o.type === mv.type);
  if (twin && (mv.pp ?? 15) <= 5 && (twin.pp ?? 15) >= 10) return tx`só tem ${mv.pp ?? 5} PP e acaba antes da próxima cura`;
  if (twin) return tx`repete o tipo ${TYPE_LABELS[mv.type] ?? "?"}`;
  const w = s.mon.stats ?? s.mon.baseStats;
  if (!mv.atkFrom && (mv.category === 0 ? w[1] * 1.3 < w[3] : w[3] * 1.3 < w[1])) return tx`usa ${mv.category === 0 ? STAT_LABELS[1] : STAT_LABELS[3]}, o ataque fraco dele`;
  return tx("rende pouco nas lutas");
}

export type IdealSwap = { out: MoveSnap; in: MoveSnap; why: string; whyOut: string; gain: number;
  /** O golpe que entra é o que a evolução exige: espécie e nível. */
  evo?: string };
export type IdealSet = { uid: number; name: string; iconKey: string; iconFrame: string; now: number; score: number; moves: { move: MoveSnap; isNew: boolean; why: string }[]; swaps: IdealSwap[] };

/** Menor ganho (em pontos de 0 a 100) para valer um Memory Mushroom. */
export const MIN_GAIN = 1;
const POOL_MAX = 24;

/** Tira da busca os golpes que outro do mesmo tipo e categoria supera em tudo. */
function prune(s: SetSim, pool: MoveSnap[]): MoveSnap[] {
  const plain = (m: MoveSnap) => m.category !== 2 && !prepMove(s, m).good && !m.cond && !m.priority && !m.spread;
  const val = (m: MoveSnap) => { const p = prepMove(s, m); return Math.max(...p.dmg) * p.acc / (p.turns + p.skip); };
  const kept = pool.filter((m) => {
    if (m.cond === "rare" || m.cond === "selfAsleep") return false;
    const p = prepMove(s, m);
    if (!p.attack) return !unknownStatus(p);
    if (Math.max(...p.dmg) <= 0 && !m.scale) return false;
    return !plain(m) || !pool.some((o) => o !== m && o.category !== 2 && o.type === m.type && !o.cond && !o.drawback && val(o) >= val(m) && (o.pp ?? 15) >= (m.pp ?? 15) && (val(o) > val(m) || o.id < m.id));
  });
  if (kept.length <= POOL_MAX) return kept;
  return kept.map((m) => ({ m, v: prepMove(s, m).attack ? val(m) + (prepMove(s, m).good ? 0.2 : 0) : 0.5 })).sort((a, b) => b.v - a.v).slice(0, POOL_MAX).map((x) => x.m);
}

/** Melhor conjunto de 4 entre os golpes atuais e os que dá para reaprender. */
export function idealSet(mon: MonSnap, relearn: MoveSnap[], others: MonSnap[], ctx: RunCtx = {}): IdealSet | null {
  const it = idealSetSteps(mon, relearn, others, ctx);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** A mesma busca em passos curtos (um conjunto por vez), para rodar em fatias sem travar o jogo. */
export function* idealSetSteps(mon: MonSnap, relearn: MoveSnap[], others: MonSnap[], ctx: RunCtx = {}): Generator<void, IdealSet | null> {
  if (!mon.moves.length) return null;
  const s = prepare(mon, others, ctx);
  const own = new Set(mon.moves.map((m) => m.id));
  const extra = relearn.filter((m) => !own.has(m.id)), kept = prune(s, extra);
  // Golpe da evolução: fica se já está no conjunto, e volta a ser aprendido quando a evolução está perto.
  const can = canEvolveWith(mon, mon.moves);
  const forEvo = can ? [] : extra.filter((m) => { const n = evoOf(mon, m); return !!n && n.level - mon.level <= EVO_NEAR; });
  const need = !!mon.evoNeeds?.length && (can || forEvo.length > 0);
  const pool = [...mon.moves, ...kept, ...forEvo.filter((m) => !kept.includes(m))];
  const memo = new Map<string, number>();
  const score = (ms: MoveSnap[]) => {
    const k = ms.map((m) => m.id).sort((a, b) => a - b).join();
    let v = memo.get(k);
    if (v === undefined) { v = setScore(s, ms) - (need && !canEvolveWith(mon, ms) ? 100 : 0); memo.set(k, v); }
    return v;
  };
  const climb = function* (start: MoveSnap[]): Generator<void, { set: MoveSnap[]; v: number }> {
    let set = start, v = score(set);
    for (let round = 0; round < 6; round++) {
      let next: MoveSnap[] | null = null, nv = v + 0.05;
      for (const add of pool) {
        if (set.includes(add)) continue;
        const tries = set.length < 4 ? [[...set, add]] : set.map((d) => set.map((m) => (m === d ? add : m)));
        for (const t of tries) { const x = score(t); yield; if (x > nv) { nv = x; next = t; } }
      }
      if (!next) break;
      set = next; v = nv;
    }
    return { set, v };
  };
  const now = setScore(s, mon.moves);
  const a = yield* climb(mon.moves), b = yield* climb([]);
  const target = b.v > a.v + 0.3 ? b.set : a.set;
  // Trocas na ordem do maior ganho; a que não paga um cogumelo fica de fora.
  let cur = [...mon.moves];
  const swaps: IdealSwap[] = [];
  const outs = cur.filter((m) => !target.includes(m)), ins = target.filter((m) => !cur.includes(m));
  while (ins.length) {
    let pick: { o: MoveSnap | null; i: MoveSnap; v: number } | null = null;
    for (const i of ins) for (const o of cur.length < 4 ? [null] : outs) {
      const v = score(o ? cur.map((m) => (m === o ? i : m)) : [...cur, i]);
      if (!pick || v > pick.v) pick = { o, i, v };
    }
    if (!pick) break;
    const before = score(cur);
    const next = pick.o ? cur.map((m) => (m === pick!.o ? pick!.i : m)) : [...cur, pick.i];
    // Duas trocas podem só valer juntas (Hypnosis e Dream Eater): para apenas se nem o fim compensa.
    if (pick.v - before < MIN_GAIN && score(target) - before < MIN_GAIN) break;
    if (pick.o) swaps.push({ out: pick.o, in: pick.i, why: "", whyOut: "", gain: before < 0 && pick.v >= 0 ? EVO_GAIN + Math.max(0, pick.v - now) : pick.v - before });
    cur = next;
    ins.splice(ins.indexOf(pick.i), 1);
    if (pick.o) outs.splice(outs.indexOf(pick.o), 1);
  }
  // Troca que só pegou carona no ganho das outras não vale um cogumelo: desfaz.
  for (const w of [...swaps].reverse()) {
    if (w.gain >= MIN_GAIN) continue;
    const back = cur.map((m) => (m === w.in ? w.out : m));
    if (score(cur) - score(back) < MIN_GAIN) { cur = back; swaps.splice(swaps.indexOf(w), 1); }
  }
  const why = (m: MoveSnap) => (need && evoOf(mon, m) ? tx`precisa dele para virar ${evoWhen(mon, m)}` : whyMove(s, m, cur));
  for (const w of swaps) { w.why = why(w.in); if (need && evoOf(mon, w.in)) w.evo = evoWhen(mon, w.in); w.whyOut = whyDrop(s, w.out, cur); }
  return { uid: mon.uid, name: mon.name, iconKey: mon.iconKey, iconFrame: mon.iconFrame, now, score: score(cur),
    moves: cur.map((move) => ({ move, isNew: !own.has(move.id), why: why(move) })), swaps };
}
