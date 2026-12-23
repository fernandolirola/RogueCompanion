// Preparo para as lutas fixas do Clássico: quem pode vir, o que ameaça o time, que tipo de golpe falta e quem segura a luta.
// As espécies vêm das listas públicas do jogo. O sorteio da run não é lido: só o que já apareceu em batalha estreita a lista.
import { tx } from "./i18n";
import fightsJson from "./data/fights.json";
import { abilitiesOf, averagedStats, estimateDamage } from "./damage";
import { ABSORB } from "./moveset";
import { typeEff } from "./type-chart";
import type { MonSnap, MoveSnap, SeenFoes } from "./types";

type Slot = [number[], number] | null;
const DATA = fightsJson as unknown as {
  species: Record<string, [string, number[], number[]]>; trainers: Record<string, [string, Slot[]]>; spec: Record<string, number>;
  waves: Record<string, ["evil" | "e4", number[][]]>; rival: Record<string, number[][][]>;
};

const ELITE = [182, 184, 186, 188], CHAMPION = 190, LAST_RIVAL = 195, FINAL = 200;
const EVIL_BOSSES = [115, 165], RIVALS = [25, 55, 95, 145, LAST_RIVAL];
const POISON = 3, FIRE = 9, DRAGON = 15;
/** Com quantas ondas de antecedência cada luta aparece: as do fim pedem mais tempo para ajustar o time. */
const AHEAD = { rival: 15, evil: 15, e4: 30, champion: 30, final: 40 } as const;
const RIVAL_SHIELDS: Record<number, number[]> = { 145: [2, 0, 0, 0, 0, 3], 195: [3, 2, 0, 0, 0, 4] };
/** Zoroark entra disfarçado: nunca entra na lista do que já foi visto. */
const DISGUISED = new Set([571, 6571]);

export type FightKind = keyof typeof AHEAD;
type Foe = { name: string; types: number[]; stats: number[]; shields: number; p: number; moves: MoveSnap[] };
export type FightPlan = {
  kind: FightKind; wave: number; until: number; title: string; left: number;
  /** Treinadores possíveis e se a lista já é certa. */
  who: string[]; known: boolean;
  /** Tipos de golpe do inimigo que batem forte em metade do time ou mais. */
  danger: { type: number; weak: string[] }[];
  /** Tipos de golpe que resolveriam inimigos que ninguém do time vence. */
  need: { type: number; hits: string[] }[];
  /** Quem vence mais inimigos no um contra um; no Eternatus, quem tira mais HP antes de cair. */
  lead: { uid: number; name: string; share: number }[];
  /** Parte dos inimigos que pelo menos um do time vence; no Eternatus, quanto o time somado tira do HP. */
  covered: number; trouble: string[];
  /** Dos difíceis, os que vêm com certeza (ou quase). */
  sure: string[];
  tera: boolean;
};

const guess = (type: number, power: number, category: 0 | 1): MoveSnap => ({ id: -1, name: "", type, power, accuracy: 100, category, priority: 0 });

/** Golpes prováveis: um do tipo de cada um, no ataque em que a espécie é melhor. */
const stabs = (types: number[], stats: number[]) => types.map((t) => guess(t, 85, stats[1] >= stats[3] ? 0 : 1));

function species(id: number, p: number, shields: number): Foe {
  const [name, types, stats] = DATA.species[id];
  return { name, types, stats, shields, p, moves: stabs(types, stats) };
}

/** Entradas ainda possíveis: a run usa a mesma equipe vilã, e a mesma região na Elite Four e no Campeão. */
function regions(group: "evil" | "e4", seen: SeenFoes): number[] {
  let left = Array.from({ length: 10 }, (_, i) => i);
  for (const [wave, type] of Object.entries(seen.trainers)) {
    const w = DATA.waves[wave];
    if (w?.[0] !== group) continue;
    const hit = left.filter((i) => w[1][i].includes(type));
    if (hit.length) left = hit;
  }
  return left;
}

function trainerFoes(type: number, p: number): Foe[] {
  return DATA.trainers[type][1].flatMap((slot) => {
    if (slot) return slot[0].map((id) => species(id, p / slot[0].length, slot[1]));
    const t = DATA.spec[type];
    const stats = [85, 90, 85, 90, 85, 80];
    return t === undefined ? [] : [{ name: "", types: [t], stats, shields: 0, p, moves: [guess(t, 85, 0)] }];
  });
}

function rivalFoes(wave: number, seen: SeenFoes): { foes: Foe[]; known: number } {
  let known = 0;
  const foes = DATA.rival[wave].flatMap((slot, s) => {
    const shields = RIVAL_SHIELDS[wave]?.[s] ?? 0;
    for (const id of seen.rival) for (const w of Object.values(DATA.rival)) {
      const i = w[s]?.findIndex((line) => line.includes(id)) ?? -1;
      if (i < 0) continue;
      known++;
      // Armarouge ou Ceruledge: a mesma escolha volta nas lutas seguintes.
      const j = w[s][i].indexOf(id), opts = slot[i];
      const ids = opts.length === w[s][i].length && new Set(w[s][i]).size === opts.length ? [opts[j]] : opts;
      return ids.map((x) => species(x, 1 / ids.length, shields));
    }
    return slot.flatMap((line) => line.map((x) => species(x, 1 / slot.length / line.length, shields)));
  });
  return { foes, known };
}

/** Eternatus da segunda fase, com os golpes fixos dele. */
const eternatus = (): Foe => ({ name: "Eternatus", types: [POISON, DRAGON], stats: [255, 115, 250, 125, 250, 130], shields: 4, p: 1,
  moves: [guess(DRAGON, 100, 1), guess(POISON, 70, 0), guess(FIRE, 90, 1)] });

/** Nível base da onda e nível dos treinadores fortes e chefes (getPartyLevels e getLevelForWave do jogo). */
const baseLevel = (w: number) => 1 + w / 2 + (w / 25) ** 2;
const foeLevel = (w: number) => (w === FINAL ? 200 : Math.ceil(baseLevel(w) * 1.22));

/** O membro como deve estar na onda da luta: mantém a vantagem ou o atraso de hoje, até o limite de nível. */
function grown(m: MonSnap, now: number, at: number): MonSnap {
  const cap = Math.ceil(baseLevel(Math.ceil(at / 10) * 10) * 1.2);
  const level = Math.max(m.level, Math.min(cap, Math.round((m.level * baseLevel(at)) / baseLevel(now))));
  const k = level / m.level;
  return { ...m, level, stats: (m.stats ?? averagedStats(m.baseStats, m.level)).map((x) => Math.round(x * k)), statStages: [], statusEffect: 0 };
}

/** Parte do HP que dá para gastar em cada inimigo: são 6 por luta, e na Elite Four cinco lutas sem cura entre elas. */
const BUDGET: Record<FightKind, number> = { rival: 0.7, evil: 0.7, e4: 0.5, champion: 0.5, final: 1 };

const snaps = new Map<string, MonSnap>();
function asMon(f: Foe, level: number): MonSnap {
  const key = `${f.types}|${f.stats}|${level}`;
  let m = snaps.get(key);
  if (!m) {
    if (snaps.size > 1500) snaps.clear();
    m = { uid: -1, name: f.name, speciesId: 0, rootSpeciesId: 0, level, hp: 1, maxHp: 1, hpFraction: 1, types: f.types, teraType: null, terastallized: false, abilityName: "", abilityIndex: 0,
      shiny: false, nature: null, ivs: null, stats: averagedStats(f.stats, level), baseStats: f.stats, statStages: [], moves: [], revealedMoveIds: [], iconKey: "", iconFrame: "" };
    snaps.set(key, m);
  }
  return m;
}

/** Golpe que conta como resposta: dano de verdade, sem depender de condição rara nem derrubar quem usa. */
const usable = (m: MoveSnap) => m.category !== 2 && !m.cond && m.drawback !== "selfKo";
const immune = (m: MonSnap, type: number) => abilitiesOf(m).some((a) => ABSORB[a] === type);

/** Parte do inimigo que o membro, inteiro, derruba gastando até budget do HP: 1 ou mais é vitória. */
function dealt(me: MonSnap, f: Foe, level: number, budget: number): number {
  const foe = asMon(f, level);
  const myStats = me.stats ?? averagedStats(me.baseStats, me.level);
  let turns = Infinity;
  for (const m of me.moves) {
    if (!usable(m)) continue;
    const e = typeEff(m.type, f.types);
    if (e <= 0) continue;
    const acc = m.accuracy > 0 ? m.accuracy / 100 : 1;
    const d = (m.scale === "level" ? me.level : estimateDamage(me, foe, m, e) * (m.hits ?? 1)) / foe.stats![0];
    if (d <= 0) continue;
    // Cada escudo segura pelo menos um golpe.
    const uses = Math.max(Math.ceil(1 / (d * 0.95)), f.shields);
    const slow = m.drawback === "charge" ? uses * 2 : m.drawback === "recharge" ? uses * 2 - 1 : uses;
    turns = Math.min(turns, slow / acc);
  }
  if (!Number.isFinite(turns)) return 0;
  // Todo inimigo costuma ter um golpe de cobertura que acerta ao menos normal.
  let hit = estimateDamage(foe, me, guess(-1, 70, f.stats[1] >= f.stats[3] ? 0 : 1), 1) / Math.max(1, myStats[0]);
  for (const m of f.moves) if (!immune(me, m.type)) hit = Math.max(hit, estimateDamage(foe, me, m, typeEff(m.type, me.types)) / Math.max(1, myStats[0]));
  // Turnos em que ele ainda age: o golpe que o derruba pode sair antes se ele for mais rápido.
  const lasts = Math.ceil(budget / (hit * 0.93)) - (myStats[5] > foe.stats![5] ? 0 : 1);
  return lasts / turns;
}

function plan(kind: FightKind, wave: number, until: number, title: string, foes: Foe[], who: string[], known: boolean, now: number, team0: MonSnap[], tera: boolean): FightPlan {
  const level = foeLevel(until), party = team0.map((m) => grown(m, now, wave));
  const total = foes.reduce((a, f) => a + f.p, 0) || 1;
  const wins = new Map(party.map((m) => [m.uid, 0]));
  const hard: Foe[] = [];
  let team: number | null = null;
  for (const f of foes) {
    let any = false, sum = 0;
    for (const m of party) {
      const d = Math.min(1, dealt(m, f, level, BUDGET[kind]));
      sum += d;
      // Eternatus é luta do time todo: vale quanto cada um tira.
      if (kind === "final") wins.set(m.uid, d);
      else if (d >= 1) { any = true; wins.set(m.uid, wins.get(m.uid)! + f.p); }
    }
    if (kind === "final") { team = Math.min(1, sum); any = team >= 1; }
    if (!any) hard.push(f);
  }
  const hardP = hard.reduce((a, f) => a + f.p, 0);
  const half = Math.max(2, Math.ceil(party.length / 2));
  const danger: FightPlan["danger"] = [], need: (FightPlan["need"][number] & { p: number })[] = [];
  const names = (xs: Foe[]) => [...new Set([...xs].sort((a, b) => b.p - a.p).map((f) => f.name).filter(Boolean))];
  const dangerP = new Map<number, number>();
  for (let t = 0; t < 18; t++) {
    const p = foes.filter((f) => f.moves.some((m) => m.type === t)).reduce((a, f) => a + f.p, 0) / total;
    const weak = party.filter((m) => typeEff(t, m.types) >= 2 && !immune(m, t));
    if (p >= 0.12 && weak.length >= half) { danger.push({ type: t, weak: weak.map((m) => m.name) }); dangerP.set(t, p * weak.length); }
    const has = party.some((m) => m.moves.some((x) => usable(x) && x.type === t && (x.power >= 60 || x.power * (x.hits ?? 1) >= 60)));
    const hits = has ? [] : hard.filter((f) => typeEff(t, f.types) >= 2);
    const hp = hits.reduce((a, f) => a + f.p * (typeEff(t, f.types) >= 4 ? 1.5 : 1), 0);
    if (hp / total >= 0.08 && hp >= hardP * 0.2) need.push({ type: t, hits: names(hits), p: hp });
  }
  danger.sort((a, b) => dangerP.get(b.type)! - dangerP.get(a.type)!);
  need.sort((a, b) => b.p - a.p);
  // Time que já vence quase tudo não precisa de recado.
  if (hardP / total < 0.1) need.length = 0;
  const lead = party.map((m) => ({ uid: m.uid, name: m.name, share: wins.get(m.uid)! / total })).filter((x) => x.share >= (kind === "final" ? 0.05 : 0.15)).sort((a, b) => b.share - a.share).slice(0, 2);
  return { kind, wave, until, title, left: wave - now, who, known, danger: danger.slice(0, 2), need: need.slice(0, 2).map(({ type, hits }) => ({ type, hits })),
    lead, covered: team ?? 1 - hardP / total, trouble: kind === "final" ? [] : names(hard), sure: kind === "final" ? [] : names(hard.filter((f) => f.p >= 0.5)).slice(0, 2), tera };
}

/** Próximas lutas fixas dentro da antecedência de cada uma, da mais perto para a mais longe. Só no Clássico. */
export function upcomingFights(party: MonSnap[], wave: number, modeId: number | null, seen: SeenFoes = { trainers: {}, rival: [] }, teraOrb = false): FightPlan[] {
  if (modeId !== 0 || !party.length || wave < 1) return [];
  const soon = (kind: FightKind, w: number) => w > wave && w - wave <= AHEAD[kind];
  const out: FightPlan[] = [];
  const trainerPool = (waves: number[], group: "evil" | "e4") => {
    const left = regions(group, seen);
    const foes: Foe[] = [], who: string[] = [];
    let sure = left.length === 1;
    for (const w of waves) for (const i of left) {
      const opts = DATA.waves[w][1][i];
      if (opts.length > 1) sure = false;
      for (const t of opts) { foes.push(...trainerFoes(t, 1 / left.length / opts.length)); who.push(DATA.trainers[t][0]); }
    }
    return { foes, who: [...new Set(who)], sure };
  };
  const r = RIVALS.find((w) => w > wave);
  if (r && soon("rival", r)) {
    const { foes, known } = rivalFoes(r, seen);
    out.push(plan("rival", r, r, "Rival", foes, [], known === DATA.rival[r].length, wave, party, false));
  }
  const e = EVIL_BOSSES.find((w) => w > wave);
  if (e && soon("evil", e)) {
    const x = trainerPool([e], "evil");
    out.push(plan("evil", e, e, tx("Chefe da equipe vilã"), x.foes, x.who, x.sure, wave, party, false));
  }
  const elite = ELITE.filter((w) => w > wave);
  if (elite.length && soon("e4", elite[0])) {
    const x = trainerPool(elite, "e4");
    out.push(plan("e4", elite[0], elite[elite.length - 1], "Elite Four", x.foes, x.who, x.sure, wave, party, false));
  }
  if (soon("champion", CHAMPION)) {
    const x = trainerPool([CHAMPION], "e4");
    out.push(plan("champion", CHAMPION, CHAMPION, tx("Campeão"), x.foes, x.who, x.sure, wave, party, teraOrb));
  }
  if (soon("final", FINAL)) out.push(plan("final", FINAL, FINAL, "Eternatus", [eternatus()], [], true, wave, party, teraOrb));
  return out.sort((a, b) => a.wave - b.wave).slice(0, 3);
}

/** Anota o que uma batalha fixa mostrou. Devolve true se há novidade. */
export function noteFoes(seen: SeenFoes, wave: number, trainer: number | null | undefined, speciesIds: number[]): boolean {
  let changed = false;
  if (trainer != null && DATA.waves[wave]?.[1].some((e) => e.includes(trainer)) && seen.trainers[wave] !== trainer) { seen.trainers[wave] = trainer; changed = true; }
  if (DATA.rival[wave]) {
    const pool = new Set(DATA.rival[wave].flat(2));
    for (const id of speciesIds) if (pool.has(id) && !DISGUISED.has(id) && !seen.rival.includes(id)) { seen.rival.push(id); changed = true; }
  }
  return changed;
}
