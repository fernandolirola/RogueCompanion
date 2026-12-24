// Preparo para as lutas fixas do Clássico: quem pode vir, o que ameaça o time, que tipo de golpe falta e quem segura a luta.
// As espécies vêm das listas públicas do jogo. O sorteio da run não é lido: só o que já apareceu em batalha estreita a lista.
import { tx } from "./i18n";
import fightsJson from "./data/fights.json";
import { abilitiesOf, averagedStats, estimateDamage, statsOf } from "./damage";
import { ABSORB } from "./moveset";
import { typeEff } from "./type-chart";
import { TIER_ODDS } from "./biomes";
import type { MonSnap, MoveSnap, SeenFoes, StarterInfo } from "./types";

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
export type Foe = { name: string; types: number[]; stats: number[]; shields: number; p: number; moves: MoveSnap[] };
/** Luta decisiva do fim com inimigos já conhecidos: o Campeão da região vista na Elite Four ou o último rival. */
export type LateRival = { foes: Foe[]; wave: number; at: number };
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
  /** Campeão e último rival: quem deve levar os itens do time e o que passar para ele. */
  prep?: { uid: number; name: string; give: { name: string; count: number; from: string }[] };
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
  return { ...m, level, stats: statsOf(m).map((x) => Math.round(x * k)), statStages: [], statusEffect: 0 };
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
  const myStats = statsOf(me);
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

/** Um contra um em conta rápida, de 0 a 2: até 1 é a parte do inimigo que cai; acima disso, o HP que sobra de quem vence. */
export function matchup(me: MonSnap, f: Foe, level: number): number {
  const full = dealt(me, f, level, 1);
  return full < 1 ? full : 2 - 1 / full;
}

/** Perigo de um bioma para o time de hoje: parte dos selvagens e chefes das próximas 10 ondas que ninguém vence gastando até metade do HP. */
export function biomeDanger(party: MonSnap[], lines: StarterInfo[], pool: Record<number, Record<number, number[]>> | undefined, wave: number): { danger: number; threats: string[] } {
  const none = { danger: 0, threats: [] }, team = party.filter((m) => m.hpFraction > 0); if (!pool || !team.length) return none;
  const kin = new Map<number, { name: string; types: number[]; stats: number[]; next: number }>();
  for (const l of lines) { const all = [{ id: l.id, name: l.name, types: l.types, bst: l.bst, stats: l.stats }, ...l.evos].sort((a, b) => a.bst - b.bst); all.forEach((e, i) => { if (e.stats?.length === 6) kin.set(e.id, { name: e.name, types: e.types, stats: e.stats, next: all[i + 1]?.id ?? 0 }); }); }
  const at = wave + 5, me = team.map((m) => grown(m, Math.max(1, wave), at)), bad = new Map<string, number>(); let sum = 0, lost = 0;
  for (const [t, byTime] of Object.entries(pool)) {
    const boss = Number(t) >= 5, ids = Object.values(byTime).flat().map(Number).filter((id) => kin.has(id)); if (!ids.length) continue;
    // 9 ondas comuns e 1 de chefe, que pesa mais porque tem escudo e não dá para evitar.
    const each = ((TIER_ODDS[Number(t)] ?? 0) * (boss ? 3 : 9)) / ids.length, level = Math.ceil(baseLevel(boss ? wave + 10 : at) * (boss ? 1.2 : 1));
    for (const id of ids) {
      // Mais adiante o jogo manda a forma evoluída.
      let k = kin.get(id)!; for (let n = 0; n < 2 && level >= 20 + 16 * n && kin.has(k.next); n++) k = kin.get(k.next)!;
      const foe: Foe = { name: k.name, types: k.types, stats: k.stats, shields: boss ? 1 : 0, p: 1, moves: stabs(k.types, k.stats) }, v = Math.min(1, Math.max(...me.map((m) => dealt(m, foe, level, 0.5))));
      sum += each; lost += each * (1 - v); if (v < 0.8) bad.set(k.name, (bad.get(k.name) ?? 0) + each * (1 - v));
    }
  }
  return sum ? { danger: lost / sum, threats: [...bad].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n) } : none;
}

/** Itens que não ajudam quem luta: orbes que machucam, amizade, dinheiro e os que só servem a uma espécie ou ao clima. */
const IDLE_ITEM = /ORB$|SOOTHE_BELL|EXP|GOLDEN_PUNCH|MYSTICAL_ROCK|EVIOLITE|SPECIES_STAT|LEEK|BATON|MINI_BLACK_HOLE/;

/** Um só Pokémon com os itens de todos rende mais que itens espalhados. Leva quem se sai melhor contra os inimigos possíveis. */
export function prepare(party: MonSnap[], foes: Foe[], level: number): FightPlan["prep"] {
  if (party.length < 2 || !foes.length) return undefined;
  const best = party.map((m) => ({ m, v: foes.reduce((a, f) => a + f.p * matchup(m, f, level), 0) })).sort((a, b) => b.v - a.v)[0].m;
  const room = new Map<string, number>(), key = (i: NonNullable<MonSnap["items"]>[number]) => `${i.id}|${i.moveType ?? ""}|${i.name ?? ""}`;
  for (const i of best.items ?? []) room.set(key(i), (i.max ?? 0) - i.count);
  const give: NonNullable<FightPlan["prep"]>["give"] = [];
  for (const m of party) for (const i of m === best ? [] : m.items ?? []) {
    if (!i.name || !i.max || IDLE_ITEM.test(i.id)) continue;
    if (i.id === "ATTACK_TYPE_BOOSTER" && !best.moves.some((x) => usable(x) && x.type === i.moveType)) continue;
    const n = Math.min(i.count, room.get(key(i)) ?? i.max);
    if (n <= 0) continue;
    room.set(key(i), (room.get(key(i)) ?? i.max) - n);
    give.push({ name: i.name, count: n, from: m.name });
  }
  return { uid: best.uid, name: best.name, give };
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
    lead, covered: team ?? 1 - hardP / total, trouble: kind === "final" ? [] : names(hard), sure: kind === "final" ? [] : names(hard.filter((f) => f.p >= 0.5)).slice(0, 2), tera,
    ...(until === CHAMPION || until === LAST_RIVAL ? { prep: prepare(party, foes, level) } : {}) };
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

/** Antes da onda 100 o time ainda muda muito, e sem a maioria dos seis já vista a conta não ajuda. */
export function lateRival(wave: number, modeId: number | null | undefined, seen: SeenFoes | undefined): LateRival | null {
  if (modeId !== 0 || wave < 100 || wave >= LAST_RIVAL || !seen) return null;
  const area = regions("e4", seen);
  if (wave < CHAMPION && area.length === 1) {
    const opts = DATA.waves[CHAMPION][1][area[0]];
    return { foes: opts.flatMap((t) => trainerFoes(t, 1 / opts.length)), wave, at: CHAMPION };
  }
  const { foes, known } = rivalFoes(LAST_RIVAL, seen);
  return known >= 4 ? { foes, wave, at: LAST_RIVAL } : null;
}

/** Nota do time contra os seis dessa luta: a média de todos e, em cada inimigo, a segunda melhor resposta. */
export function rivalScore(rows: number[][]): number {
  const foes = rows[0]?.length ?? 0;
  let out = 0;
  for (let f = 0; f < foes; f++) { const v = rows.map((r) => r[f]).sort((a, b) => b - a); out += v.reduce((a, x) => a + x, 0) / v.length + 0.35 * (v[1] ?? 0); }
  return out;
}
/** Uma linha por membro: como ele vai contra cada inimigo, já com o peso de quanto o inimigo é certo. */
export const rivalRow = (m: MonSnap, r: LateRival) => { const g = grown(m, r.wave, r.at), lv = foeLevel(r.at); return r.foes.map((f) => f.p * matchup(g, f, lv)); };
/** Quem ainda não está no time: atributos médios e um golpe de cada tipo da forma final. */
export const rookie = (types: number[], base: number[], level: number, like: MonSnap): MonSnap => ({ ...like, types, baseStats: base, seenBase: undefined, stats: averagedStats(base, level), level, moves: stabs(types, base), abilityName: "", abilities: undefined, nature: null, ivs: null });

/** Quem mais rende contra o Campeão ou o último rival, do melhor para o pior. Vazio antes da onda 100, quando o time ainda muda muito. */
export function bossOrder(party: MonSnap[], wave: number | undefined, modeId: number | null | undefined, seen: SeenFoes = { trainers: {}, rival: [] }): number[] {
  if (modeId !== 0 || !wave || wave < 100 || wave >= LAST_RIVAL || !party.length) return [];
  const at = wave < CHAMPION ? CHAMPION : LAST_RIVAL, left = regions("e4", seen);
  const foes = at === LAST_RIVAL ? rivalFoes(at, seen).foes
    : left.flatMap((i) => DATA.waves[at][1][i].flatMap((t, _, all) => trainerFoes(t, 1 / left.length / all.length)));
  return party.map((m) => ({ uid: m.uid, v: rivalRow(m, { foes, wave, at }).reduce((a, x) => a + x, 0) })).sort((a, b) => b.v - a.v).map((x) => x.uid);
}

/** Última luta fixa que ainda vem neste bloco de 10 ondas: até ela um nível acima do limite continua valendo. */
export const bossInBlock = (wave: number): number | null => [...RIVALS, ...EVIL_BOSSES, ...ELITE, CHAMPION].filter((w) => w > wave && Math.ceil(w / 10) === Math.ceil(wave / 10)).sort((a, b) => b - a)[0] ?? null;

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
