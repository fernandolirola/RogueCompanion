import { lazy, num, tx } from "./i18n";
import { blocksFirstKo } from "./ability-warn";
import { BALL_MULTIPLIERS, catchChance } from "./catch";
import { GUARDS, L, LAYERS, ROARS, TRAPS, entries, lookahead, type Action } from "./lookahead";
import { T } from "./tuning";
import { CHAINED, chainGrowth, abilitiesOf, statsOf, CRIT, critChance, effectiveStat } from "./damage";
import { SELF_FAINT } from "./move-facts";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";
import { typeEff } from "./type-chart";
import { chanceText } from "./ui/text";

export type DmgFn = (attacker: MonSnap, target: MonSnap, move: MoveSnap) => number;
export type EffFn = (def: MonSnap, type: number, atk: MonSnap) => number;
/** value: quanto vale capturar cada inimigo (uid), em "Poké Balls"; decide se vale gastar bola rara. */
export type CatchCtx = { balls: number[]; dexCount: number; charm?: number; daily?: boolean; fresh?: boolean; value?: Record<number, number>;
  /** Bolas que já erraram neste inimigo nesta onda: o plano de 4 bolas conta para baixo a partir da primeira. */
  thrown?: Record<number, number> };

export type Plan = { moveName: string; kind: "boost" | "status" | "heal"; text: string; tip: string;
  /** Rende tanto mais que atacar que vira a jogada do turno. */
  main?: boolean;
  /** O que o golpe faz, o ataque que vem depois e a chance de vencer com e sem ele. */
  effect?: string; next?: string; win?: number; nowWin?: number };

/** Golpe em área que também acerta o parceiro: chance de derrubá-lo agora, parte do HP atual que ele perde em média e o máximo em % do HP total. */
export type AllyHit = { uid: number; name: string; pct: number; ko: number; frac: number };

/**
 * Troca sugerida, de um motor só.
 * race: o ativo perde a corrida de nocaute e este vence, mesmo levando o golpe de entrada.
 * tank: o ativo cai neste turno e ninguém vence; este aguenta bem mais.
 * sim: a simulação à frente termina melhor com ele em campo.
 * faster: o ativo vence, mas este termina a luta pelo menos 1 turno antes (só opção, não a jogada).
 */
export type SwitchPlay = {
  kind: "race" | "tank" | "faster" | "sim"; uid: number; name: string; moveName: string | null; targetName: string;
  turns: number; now: number; win: number; nowWin: number; takes: number; mineTakes: number; survives: number | null;
  /** HP que a luta custa até o nocaute (% do máximo): quem entra, contra ficar. */
  lost: number; nowLost: number;
};

export type Verdict = {
  range: [number, number];
  /** always: nocauteia em qualquer rolagem; maybe: depende da rolagem. Sem acerto contado. null num chefe com escudo. */
  koNow: "always" | "maybe" | null;
  hit: number;
  koRoll: number;
  mine: [number, number] | null;
  /** Golpes que os inimigos precisam para derrubar você (melhor rolagem deles). */
  theirs: number | null;
  theirsEstimated: boolean;
  /** Chance de derrubar antes de cair, com erros, rolagens e ordem de turno. */
  win: number;
  race: "win" | "lose" | "close" | null;
  /** Chefe com escudo: % do próximo escudo e usos até o nocaute passando por todos. */
  shieldAt: number | null;
  allHits: number | null;
  /** Turnos que você perde antes de agir (sono, congelamento). */
  lost: number;
  para: boolean;
};

/** Terastalizar agora: tipo, golpe e alvo com Tera, e a chance de vencer com e sem. */
export type TeraPlay = { type: number; moveName: string; targetName: string; win: number; nowWin: number };

/** O parceiro age antes e já derruba o alvo: o golpe sobra. into: poupado para captura que pode levar o golpe no lugar. */
export type Spent = { by: string; into?: string };

/** A jogada veio da simulação à frente: partidas jogadas, jogada que ela substituiu, e chance de derrubar o inimigo e HP do time no fim com cada uma. */
export type LookNote = { games: number; instead: string; /** Mesmo golpe, outro alvo: quem ele mirava antes. */ aim?: string; ko: number; nowKo: number; team: number; nowTeam: number };

/** Dupla: o parceiro age antes no mesmo alvo. Se ele cair, o jogo passa este golpe para o outro inimigo (redirectMoves). */
export type Cover = { by: string; into: string; pct: number };

/** Vai cair antes de atacar e mesmo assim nenhuma troca termina melhor: quem mandar depois. */
export type Stay = { games: number; send: string };

export type MovePick =
  | { attackerUid: number; moveName: string; targetUid: number; targetName: string; effectiveness: number; damagePct: number; kos: boolean; actsFirst: boolean; variable: boolean;
      koChance: number; turns: number; hits?: number; drawback?: MoveSnap["drawback"]; verdict: Verdict;
      ppLeft?: number; alt?: { moveName: string; targetName: string; damagePct: number }; plan?: Plan; switch?: SwitchPlay; tera?: TeraPlay; ally?: AllyHit; spent?: Spent; look?: LookNote; cover?: Cover; stay?: Stay }
  | { attackerUid: number; none: true; plan?: Plan; switch?: SwitchPlay; look?: LookNote }
  | { attackerUid: number; catchStep: CatchStep };

/**
 * Modo captura (inimigo que vale capturar, sozinho e sem escudo): enfraquecer sem nocautear, depois status, depois bola.
 * leave: faixa de HP% que sobra no alvo; koChance: risco de nocautear sem querer; ballPct: chance da melhor bola agora; danger: quem captura pode cair neste turno.
 */
export type CatchStep = {
  step: "weaken" | "status" | "ball" | "hold" | "switch"; moveName: string | null; targetUid: number; targetName: string;
  leave: [number, number] | null; koChance: number; tip: string; ballPct?: number | null; danger?: boolean;
  /** Bola sugerida (índice de BALL_NAMES) e a sequência do plano escolhido, curta (ex.: "↓ → ●"). */
  ball?: number | null; seq?: string;
  planPct?: number;
  /** Bolas que cabem no plano (turnos que sobram ou bolas que você tem): o planPct é jogando todas. */
  throws?: number;
  /** step "switch": quem entra para capturar. */
  switchTo?: { uid: number; name: string } | null;
  /** Chance de quem captura cair antes de pegar. */
  risk?: number;
  ally?: AllyHit;
};

/** estimated: o golpe que deu o pior caso é um palpite (inimigo ainda sem os 4 golpes vistos). total: soma dos inimigos na dupla. */
export type Risk = { uid: number; byType: { type: number; mult: number } | null; byMove: { name: string; mult: number; pct: number; type: number; estimated?: boolean } | null; total: number | null };

/** Golpe mais perigoso de cada inimigo e quem do banco aguenta melhor esse golpe. */
export type Threat = { foeUid: number; moveName: string; type: number; estimated: boolean; targetUid: number; pct: number; chance?: number; tank: { uid: number; name: string; pct: number } | null };

const MIN_ROLL = 0.85;
const MID_ROLL = 0.925;
const ROLLS = Array.from({ length: 16 }, (_, i) => (85 + i) / 100);
/** Usos simulados exatamente; acima disso a média basta. */
const MAX_USES = 6;
const HORIZON = 6;

const damaging = (m: MoveSnap) => m.category !== 2;
const GUESS_POWER = 80;

/** O golpe pode funcionar agora? Fake Out só no primeiro turno em campo, Dream Eater só com o alvo dormindo, Snore só dormindo. */
export function works(m: MoveSnap, user: MonSnap, targets: MonSnap[]): boolean {
  const asleep = (x: MonSnap) => x.statusEffect === 4 || has(x, "Comatose");
  if (m.spent) return false;
  if (m.cond === "first") return user.firstTurn !== false;
  if (m.cond === "foeAsleep") return targets.some(asleep);
  return m.cond !== "selfAsleep" || asleep(user);
}

/** Golpes de dano que dá para usar neste alvo agora. */
const attacksOn = (me: MonSnap, target: MonSnap) => me.moves.filter((m) => damaging(m) && m.ppLeft !== 0 && works(m, me, [target]));

/**
 * Golpes do inimigo para a conta de risco. Com o conjunto completo, só os golpes dele.
 * Sem os 4 vistos, os vistos mais um STAB de 80 de poder por tipo, porque o golpe mais forte pode ainda não ter aparecido.
 */
export function foeMoves(foe: MonSnap): MoveSnap[] {
  const seen = foe.moves.filter((m) => damaging(m) && (m.cond !== "first" || foe.firstTurn !== false));
  if (foe.movesComplete !== false && seen.length) return seen;
  const phys = (foe.baseStats[1] ?? 0) >= (foe.baseStats[3] ?? 0);
  const guesses = foe.types.map((t): MoveSnap => ({ id: -1, name: "", type: t, power: GUESS_POWER, accuracy: 100, category: phys ? 0 : 1, priority: 0 }));
  return [...seen, ...guesses];
}

export function maxHpOf(m: MonSnap): number {
  return Number.isFinite(m.maxHp) && m.maxHp > 0 ? m.maxHp : statsOf(m)[0] ?? 1;
}

export function currentHpOf(m: MonSnap): number {
  return Number.isFinite(m.hp) ? m.hp : maxHpOf(m) * m.hpFraction;
}

/** HP até o próximo marco: o nocaute ou, num chefe com escudo, o próximo escudo (o dano para nele). */
function hpGoal(m: MonSnap): number {
  const cur = currentHpOf(m);
  if (!shielded(m)) return cur;
  return Math.max(1, cur - maxHpOf(m) * (m.boss!.index / m.boss!.segments));
}

const shielded = (m: MonSnap) => !!m.boss && m.boss.index > 0;

const pct = (dmg: number, target: MonSnap) => Math.min(100, Math.round((dmg / maxHpOf(target)) * 100));

const stageMult = (s: number) => (s >= 0 ? (3 + Math.min(s, 6)) / 3 : 3 / (3 + Math.min(-s, 6)));

/** Precisão real: golpe, habilidade do atacante, estágio de precisão contra evasão do alvo (statStages 5 e 6). */
export function hitChance(me: MonSnap, target: MonSnap, m: MoveSnap): number {
  if (m.accuracy < 0) return 1;
  if (me.abilityName === "No Guard" || target.abilityName === "No Guard") return 1;
  const st = (me.statStages[5] ?? 0) - (target.statStages[6] ?? 0);
  const ab = me.abilityName === "Compound Eyes" ? 1.3 : me.abilityName === "Hustle" && m.category === 0 ? 0.8 : 1;
  return Math.min(1, (m.accuracy / 100) * stageMult(st) * ab);
}

type KoOpts = { sturdy?: boolean; crit?: boolean | number; focus?: number };

const koMemo = new Map<string, number[]>();

/** Danos possíveis de um acerto (rolagem 85-100% e crítico), com os iguais somados. */
function rollsOf(d: number, cp: number): [number, number][] {
  const m = new Map<number, number>();
  const add = (v: number, w: number) => m.set(v, (m.get(v) ?? 0) + w);
  for (const r of ROLLS) {
    add(Math.floor(d * r), (1 - cp) / ROLLS.length);
    if (cp > 0) add(Math.floor(d * r * 1.5), cp / ROLLS.length);
  }
  return [...m];
}

/**
 * Chance de ter derrubado hp depois de k usos, cada um com dano máximo d e rolagem 85-100%.
 * crit: chance de ×1,5 por uso. sturdy: o primeiro uso nunca derruba (Sturdy, disfarce). focus: chance de Focus Band segurar com 1 HP.
 */
function koByUses(d: number, hp: number, opts: KoOpts = {}): number[] {
  const cp = opts.crit === true ? CRIT : typeof opts.crit === "number" ? opts.crit : 0;
  d = Math.round(d);
  const key = `${d}|${hp}|${opts.sturdy ? 1 : 0}|${cp}|${opts.focus ?? 0}`;
  const hit = koMemo.get(key);
  if (hit) return hit;
  const outs = rollsOf(d, cp);
  let out: number[] = [];
  let dist = new Float64Array(hp + 1);
  dist[0] = 1;
  for (let k = 1; k <= MAX_USES; k++) {
    const next = new Float64Array(hp + 1);
    next[hp] = dist[hp];
    for (let sum = 0; sum < hp; sum++) {
      const p = dist[sum];
      if (p > 0) for (const [v, w] of outs) next[Math.min(hp, sum + v)] += p * w;
    }
    dist = next;
    out.push(dist[hp]);
  }
  if (opts.sturdy) out = [0, ...out.slice(1)];
  const f = opts.focus ?? 0;
  if (f > 0) out = out.map((p, i) => (1 - f) * p + f * (i > 0 ? out[i - 1] : 0));
  if (koMemo.size > 4000) koMemo.clear();
  koMemo.set(key, out);
  return out;
}

const itemCount = (m: MonSnap, id: string) => (m.items ?? []).filter((it) => it.id === id).reduce((a, it) => a + it.count, 0);
/** Itens visíveis que seguram o alvo: Leftovers (1/16 por pilha por turno), Sitrus (+25% uma vez), Focus Band (10% por pilha). */
function bulk(m: MonSnap, d: number, goal: number): { d: number; goal: number; focus: number } {
  const max = maxHpOf(m);
  const left = itemCount(m, "LEFTOVERS");
  const sitrus = (m.items ?? []).some((it) => it.id === "BERRY" && it.berry === 0);
  const focus = Math.min(0.5, 0.1 * itemCount(m, "FOCUS_BAND"));
  if (d >= goal) return { d, goal, focus };
  return { d: Math.max(1, d - (left * max) / 16), goal: goal + (sitrus && goal > max * 0.5 ? max * 0.25 : 0), focus };
}
const quickClaw = (m: MonSnap) => Math.min(0.5, 0.1 * itemCount(m, "QUICK_CLAW"));

const koAt = (ko: number[], k: number, d: number, hp: number) =>
  k <= 0 ? 0 : k <= ko.length ? ko[k - 1] : d * MID_ROLL * k >= hp ? 1 : 0;

const binom = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

/** P(derrubado até o turno t), com erros e com os turnos perdidos por carga, recarga ou autonocaute. */
function downByTurn(ko: number[], d: number, hp: number, acc: number, drawback?: MoveSnap["drawback"], skip = 0): number[] {
  const out: number[] = [];
  for (let t = 1; t <= HORIZON; t++) {
    const tt = Math.max(0, t - skip);
    const uses = drawback === "charge" || drawback === "delay" ? Math.floor(tt / 2) : drawback === "recharge" ? Math.ceil(tt / 2) : drawback === "selfKo" ? Math.min(1, tt) : tt;
    let p = 0;
    for (let j = 1; j <= uses; j++) p += binom(uses, j) * acc ** j * (1 - acc) ** (uses - j) * koAt(ko, j, d, hp);
    out.push(Math.min(1, p));
  }
  return out;
}

function usesRange(ko: number[], d: number, hp: number): [number, number] | null {
  if (d <= 0) return null;
  const first = ko.findIndex((p) => p > 0), sure = ko.findIndex((p) => p >= 0.999);
  return [first >= 0 ? first + 1 : Math.ceil(hp / d), sure >= 0 ? sure + 1 : Math.ceil(hp / (d * MIN_ROLL))];
}

function expectedUses(ko: number[], d: number, hp: number): number {
  if (d <= 0) return Infinity;
  if (hp / (d * MIN_ROLL) > MAX_USES) return hp / (d * MID_ROLL) + 0.5;
  let uses = 1;
  for (const p of ko) uses += 1 - p;
  return uses;
}

/** Chance de um paralisado perder o turno (checkPara). */
export const PARA_LOST = 1 / 8;
const paraMult = (m: MonSnap) => (m.statusEffect === 3 ? 1 - PARA_LOST : 1);

const SLEEP_LOST = 5 / 3;
const FREEZE_LOST = 0.75 + 0.75 * 0.75;

export function turnsLost(m: MonSnap): number {
  if (m.statusEffect === 4) {
    if (m.abilityName === "Comatose") return 0;
    // doSetStatus sorteia 2 (1/3) ou 3 (2/3) e o Pokémon acorda quando chega a 0: perde 1 ou 2 turnos.
    const n = m.sleepTurns !== undefined ? Math.max(0, m.sleepTurns - 1) : SLEEP_LOST;
    // Early Bird acorda na metade do tempo.
    return m.abilityName === "Early Bird" ? n / 2 : n;
  }
  // Congelado: 25% de descongelar a cada turno e no máximo 2 turnos presos (checkFreeze).
  return m.statusEffect === 5 ? FREEZE_LOST : 0;
}

/** Um jeito do turno do inimigo acontecer, com sua chance: dano em você, ordem e status que te faz perder turnos. */
type Scen = { p: number; d: number; down: number[]; acc: number; prio: number; estimated: boolean; sleep: number; cp: number };

/**
 * Ataque que chega em você, como mistura dos golpes que a IA do jogo pode escolher (foeOptions).
 * d, down, prio e theirs resumem a mistura; scen guarda cada caso para a corrida.
 */
type Incoming = { d: number; hp: number; acc: number; lost: number; sturdy: boolean; focus: number; down: number[]; theirs: number | null; estimated: boolean; foeFirst: boolean; prio: number; quick: number; scen: Scen[] };

export type FoeOption = { move: MoveSnap; targetUid: number | null; p: number };


/**
 * Escolha do inimigo como o jogo faz (EnemyPokemon.getNextMove):
 * golpe que nocauteia alguém com um acerto só vence sempre; senão a nota vem do jogo (ai) ou da mesma fórmula:
 * ((efetividade - 1)² × ±2 × peso do atributo + poder/5) × efetividade × STAB. Cada golpe escolhe o alvo antes de ganhar nota.
 * Selvagem comum pega o melhor em 5/8 e desce um a cada 3/8; chefe e treinador descem só quando a nota seguinte é parecida.
 * Alvo: proporcional à nota de cada alvo, cortando quem tem menos da metade do melhor.
 */
export function foeOptions(foe: MonSnap, b: BattleSnap, dmg: DmgFn): FoeOption[] {
  const players = b.player;
  if (!players.length) return [];
  const guesses = foe.movesComplete === false || !foe.moves.some(damaging) ? foeMoves(foe).filter((m) => m.id === -1) : [];
  let pool = [...foe.moves.filter((m) => m.ppLeft !== 0 && !m.blocked && works(m, foe, players)), ...guesses];
  if (!pool.length) return [];
  const ko = pool.filter((m) => m.category !== 2 && players.some((p) => !m.fails?.includes(p.uid) && dmg(foe, p, m) * (m.critStage === 3 ? 1.5 : 1) >= currentHpOf(p)));
  if (ko.length) pool = ko;
  const atk = effectiveStat(foe, 1), spa = effectiveStat(foe, 3);
  const attackScore = (m: MoveSnap, p: MonSnap) => {
    const e = dmg(foe, p, m) > 0 ? typeEff(m.type, p.types) : 0;
    const ratio = m.category === 0 ? spa / atk : atk / spa;
    const statMult = ratio <= 0.75 ? 2 : ratio <= 0.875 ? 1.5 : 1;
    const power = (m.power > 0 ? m.power : 60) * (m.hits ?? 1) * (m.accuracy > 0 ? Math.min(100, m.accuracy) / 100 : 1) / (m.drawback === "recharge" || m.drawback === "charge" || m.drawback === "delay" ? 2 : 1);
    return { base: (e - 1) ** 2 * (e < 1 ? -2 : 2) * statMult + Math.floor(power / 5), e };
  };
  const read = (m: MoveSnap, p: MonSnap) => m.ai?.[p.uid] !== undefined && (m.category === 2 || m.aiTypes?.[p.uid] === p.types.join());
  const ts = (m: MoveSnap, p: MonSnap) => {
    if (read(m, p)) return m.ai![p.uid];
    if (m.category === 2 || m.fails?.includes(p.uid)) return -20;
    const { base, e } = attackScore(m, p);
    const v = base * e * (foe.types.includes(m.type) ? 1.5 : 1);
    return v === 0 ? -20 : v;
  };
  type Aim = { uid: number | null; p: number; s: number };
  const aims = pool.map((m): Aim[] => {
    const best = Math.max(...players.map((p) => ts(m, p)));
    if (m.spread || players.length === 1 || (m.category === 2 && m.ai === undefined)) return [{ uid: m.spread || m.category === 2 ? null : players[0].uid, p: 1, s: best }];
    let w = players.map((p) => ({ uid: p.uid, w: (read(m, p) ? m.aim?.[p.uid] : undefined) ?? (m.category === 2 ? (m.ai?.[p.uid] ?? 0) : attackScore(m, p).base), s: ts(m, p) }));
    const low = Math.min(...w.map((x) => x.w));
    if (low < 1) w = w.map((x) => ({ ...x, w: x.w + Math.abs(low - 1) }));
    const top = Math.max(...w.map((x) => x.w));
    w = w.filter((x) => x.w >= top / 2);
    const sum = w.reduce((a, x) => a + x.w, 0);
    return w.map((x) => ({ uid: x.uid, p: x.w / sum, s: x.s }));
  });
  const smart = !!foe.boss || !!b.trainerLeft;
  const total = pool.map((_, i) => aims[i].map(() => 0));
  // Em dupla são no máximo 2 alvos por golpe: dá para somar todas as combinações.
  const walk = (i: number, pick: number[], p: number): void => {
    if (i < pool.length) { aims[i].forEach((a, k) => walk(i + 1, [...pick, k], p * a.p)); return; }
    const order = pool.map((_, x) => x).sort((x, y) => aims[y][pick[y]].s - aims[x][pick[x]].s);
    let left = p;
    order.forEach((x, at) => {
      const next = order[at + 1];
      const r = next === undefined ? 0 : aims[next][pick[next]].s / aims[x][pick[x]].s;
      const adv = next === undefined ? 0 : smart ? (r >= 0 ? Math.min(1, Math.round(r * 50) / 100) : 0) : 3 / 8;
      total[x][pick[x]] += left * (1 - adv);
      left *= adv;
    });
  };
  walk(0, [], 1);
  return pool.flatMap((m, i) => aims[i].map((a, k) => ({ move: m, targetUid: a.uid, p: total[i][k] }))).filter((o) => o.p >= 0.01).sort((x, y) => y.p - x.p);
}


/** Golpe e alvo mais prováveis de um inimigo, com o dano no alvo (em % do HP) e a chance dessa escolha. */
export function predictFoe(foe: MonSnap, b: BattleSnap, dmg: DmgFn): { move: MoveSnap; targetUid: number; pct: number; p: number } | null {
  const opts = foeOptions(foe, b, dmg).filter((o) => o.move.category !== 2);
  if (!opts.length) return null;
  const best = opts.reduce((a, o) => (o.p > a.p ? o : a));
  const t = b.player.find((p) => p.uid === best.targetUid) ?? b.player.reduce((a, p) => (dmg(foe, p, best.move) / maxHpOf(p) > dmg(foe, a, best.move) / maxHpOf(a) ? p : a));
  return { move: best.move, targetUid: t.uid, pct: Math.min(100, Math.round((dmg(foe, t, best.move) * (best.move.hits ?? 1)) / maxHpOf(t) * 100)), p: best.p };
}

function downFor(me: MonSnap, d: number, hp: number, acc: number, lost: number, sturdy: boolean, cp = CRIT): { down: number[]; range: [number, number] | null; focus: number } {
  if (d <= 0) return { down: Array(HORIZON).fill(0), range: null, focus: 0 };
  const bk = bulk(me, d, hp);
  const ko = koByUses(bk.d, Math.round(bk.goal), { sturdy, crit: cp, focus: bk.focus });
  return { down: downByTurn(ko, bk.d, bk.goal, acc, undefined, lost), range: usesRange(ko, bk.d, bk.goal), focus: bk.focus };
}

function incoming(me: MonSnap, b: BattleSnap, dmg: DmgFn, hpOverride?: number, slot?: MonSnap): Incoming {
  const hp = Math.max(1, Math.round(hpOverride ?? currentHpOf(me)));
  const onField = b.player.some((p) => p.uid === me.uid);
  const at = Math.max(0, slot ? b.player.findIndex((p) => p.uid === slot.uid) : 0);
  const view: BattleSnap = onField ? b : { ...b, player: b.player.map((p, i) => (i === at ? me : p)) };
  const chip = residualFraction(me, b) * maxHpOf(me);
  const sturdy = hpOverride === undefined && blocksFirstKo(me);
  let lost = Infinity, foeFirst = false, quick = 0;
  type Case = Omit<Scen, "down">;
  let combos: Case[] = [{ p: 1, d: 0, acc: 1, prio: -9, estimated: false, sleep: 0, cp: 0 }];
  for (const foe of b.enemy) {
    const opts = foeOptions(foe, view, dmg);
    if (!opts.length) continue;
    lost = Math.min(lost, turnsLost(foe));
    quick = Math.max(quick, quickClaw(foe));
    if (faster(foe, me, b)) foeFirst = true;
    const cases = new Map<string, Case>();
    for (const o of opts) {
      const mine = o.targetUid === me.uid || (o.targetUid === null && !!o.move.spread) || (o.targetUid === null && view.player.length === 1);
      const d = mine && o.move.category !== 2 ? dmg(foe, me, o.move) * (o.move.hits ?? 1) : 0;
      const acc = hitChance(foe, me, o.move) * paraMult(foe);
      const sleep = mine && o.move.category === 2 && !me.statusEffect && (o.move.inflict === 4 || o.move.inflict === 5) && statusLands(me, o.move, b) ? acc : 0;
      const cp = d > 0 ? critChance(foe, o.move) : 0;
      const key = `${Math.round(d)}|${o.move.priority}|${sleep > 0}|${cp}`;
      const c = cases.get(key);
      if (c) c.p += o.p;
      else cases.set(key, { p: o.p, d, acc: d > 0 ? acc : 1, prio: d > 0 ? o.move.priority : -9, estimated: o.move.id === -1 && d > 0, sleep, cp });
    }
    const next: typeof combos = [];
    for (const a of combos) for (const c of cases.values()) {
      next.push({ p: a.p * c.p, d: a.d + c.d, acc: Math.min(a.acc, c.acc), prio: Math.max(a.prio, c.prio), estimated: a.estimated || c.estimated, sleep: Math.max(a.sleep, c.sleep), cp: Math.max(a.cp, c.cp) });
    }
    combos = next.filter((x) => x.p >= 0.02);
    const tot = combos.reduce((a, x) => a + x.p, 0);
    combos = combos.map((x) => ({ ...x, p: x.p / tot }));
  }
  const L = Number.isFinite(lost) ? lost : 0;
  const scen: Scen[] = combos.map((c) => {
    const d = c.d > 0 ? c.d + chip : 0;
    return { ...c, d, prio: c.prio === -9 ? 0 : c.prio, down: downFor(me, d, hp, c.acc, L, sturdy, c.cp || CRIT).down };
  });
  const d = scen.reduce((a, x) => a + x.p * x.d, 0);
  const down = Array.from({ length: HORIZON }, (_, i) => scen.reduce((a, x) => a + x.p * x.down[i], 0));
  const main = scen.filter((x) => x.d > 0).sort((x, y) => y.p - x.p)[0];
  const r = main ? downFor(me, main.d, hp, main.acc, L, sturdy, main.cp || CRIT) : null;
  return {
    d, hp, acc: main?.acc ?? 1, lost: L, sturdy, focus: r?.focus ?? 0, down, theirs: r?.range ? r.range[0] : null,
    estimated: scen.some((x) => x.estimated && x.p >= 0.2), foeFirst, prio: main?.prio ?? 0, quick, scen,
  };
}

function incomingWith(inc: Incoming, me: MonSnap, extra: number, s: Scen): number[] {
  if (extra === 0 || s.d <= 0) return s.down;
  const down = downFor(me, Math.max(1, s.d + extra), inc.hp, s.acc, inc.lost, inc.sturdy, s.cp || CRIT).down;
  // Curar por turno não salva de um golpe que derruba de uma vez.
  return extra < 0 ? down.map((p) => Math.max(p, s.down[0])) : down;
}

/** Chance de você derrubar antes de cair: soma, por turno, de terminar agora vezes ele ainda não ter terminado. */
function raceWin(mine: number[], theirs: number[], meFirst: boolean, pace = 0.5): number {
  let p = 0, prev = 0;
  for (let t = 0; t < HORIZON; t++) {
    const now = mine[t] - prev;
    prev = mine[t];
    const theyDone = meFirst ? (t > 0 ? theirs[t - 1] : 0) : theirs[t];
    p += now * (1 - theyDone);
  }
  // Luta que não termina no horizonte (chefe com escudo): vale o ritmo de cada lado.
  p += (1 - mine[HORIZON - 1]) * (1 - theirs[HORIZON - 1]) * pace;
  return Math.max(0, Math.min(1, p));
}

type Opt = {
  me: MonSnap; move: MoveSnap; target: MonSnap; d: number; ko1: number; ko1raw: number; turns: number; expected: number;
  win: number; first: boolean; range: [number, number] | null; acc: number;
  /** HP que o golpe devolve a você por turno, em média. */
  heal: number;
  ally: AllyHit | null;
};

const has = (m: MonSnap, ab: string) => abilitiesOf(m).includes(ab);
/** Parte do HP máximo que cada efeito tira por turno (battler-tags.ts). */
function dotFraction(dot: string | undefined, target: MonSnap): number {
  if (!dot || has(target, "Magic Guard") || target.dots?.includes(dot)) return 0;
  if (dot === "salt") return target.types.some((t) => t === 10 || t === 8) ? 1 / 8 : 1 / 16;
  if (dot === "seed") return target.types.includes(11) || has(target, "Sap Sipper") ? 0 : 1 / 8;
  return dot === "trap" ? (target.types.includes(7) ? 0 : 1 / 8) : dot === "curse" ? 1 / 4 : 0;
}

/**
 * Dano por uso que cresce na luta: golpe que sobe o próprio ataque ou baixa a defesa do alvo, e golpe que deixa o alvo perdendo HP.
 * Devolve o dano médio por uso até derrubar goal; follow = dano do melhor golpe para usar depois que o efeito já pegou.
 */
function rampDamage(me: MonSnap, target: MonSnap, m: MoveSnap, d: number, goal: number, chip: number, follow: number): number {
  if (d >= goal) return d;
  const once = m.cond === "first";
  const mine = m.atkFrom === "def" ? 2 : m.category === 0 ? 1 : 3, theirs = m.category === 0 || m.hitsDef ? 2 : 4;
  const turn = has(me, "Contrary") ? -1 : has(me, "Simple") ? 2 : 1;
  const per = (xs: MoveSnap["selfStages"], stat: number, sign: number) => (xs ?? []).filter((x) => x.stages * sign > 0 && x.stats.includes(stat)).reduce((a, x) => a + (x.stages * x.chance) / 100, 0);
  const sheer = has(me, "Sheer Force");
  const up = has(target, "Unaware") || sheer || m.atkFrom === "foe" ? 0 : per(m.selfStages, mine, 1) * turn, down = sheer ? 0 : per(m.foeStages, theirs, -1);
  const grows = CHAINED.has(m.id);
  if (!up && !down && !chip && !once && !grows) return d;
  const mult = (x: number) => { const v = Math.max(-6, Math.min(6, x)); return v >= 0 ? (2 + v) / 2 : 2 / (2 - v); };
  const a0 = me.statStages[mine - 1] ?? 0, d0 = target.statStages[theirs - 1] ?? 0;
  let sum = 0, n = 0;
  while (n < MAX_USES && sum < goal) {
    const own = d * (mult(a0 + up * n) / mult(a0)) * (mult(d0) / mult(d0 + down * n)) * (grows ? chainGrowth(me, target, m, n) : 1);
    sum += (n > 0 ? Math.max(once ? 0 : own, follow) + chip : own);
    n++;
  }
  return sum / n;
}

/** Chance de nocautear o parceiro a partir da qual o golpe só entra se não houver outro. */
const ALLY_KO = 0.05;

function allyHit(me: MonSnap, move: MoveSnap, b: BattleSnap, dmg: DmgFn): AllyHit | null {
  if (move.spread !== "all" || move.category === 2) return null;
  const ally = b.player.find((p) => p.uid !== me.uid);
  if (!ally || has(ally, "Telepathy")) return null;
  const d = dmg(me, ally, move) * (move.hits ?? 1);
  if (d <= 0) return null;
  const hp = Math.max(1, Math.round(currentHpOf(ally))), acc = hitChance(me, ally, move);
  const ko = koByUses(d, hp, { sturdy: blocksFirstKo(ally), crit: critChance(me, move) })[0] * acc;
  return { uid: ally.uid, name: ally.name, pct: pct(d, ally), ko, frac: Math.min(1, (d * MID_ROLL * acc) / hp) };
}
/** O que machucar o parceiro desconta, na escala da chance de vencer. */
const allyCost = (a: AllyHit | null) => (a ? 0.5 * a.frac + 2 * a.ko : 0);

/** Um acerto num chefe com escudo (calculateBossSegmentDamage): para no escudo; a sobra atravessa mais escudos só se passar de 1, 2, 4... segmentos. */
export function shieldHit(dmg: number, hp: number, seg: number, idx: number, min = 0): [number, number] {
  if (idx <= 0) return [Math.max(0, hp - dmg), 0];
  const left = dmg - (hp - Math.round(seg * idx));
  if (left < 0) return [hp - dmg, idx];
  if (left === 0) return [hp - dmg, idx - 1];
  const by = Math.min(Math.max(Math.floor(Math.log2(left / seg)), 0), Math.max(0, idx - min));
  const hit = Math.max(1, Math.floor(hp - seg * idx + seg * by));
  return [Math.max(0, hp - hit), idx - 1 - by];
}

/** Chance de derrubar um chefe com escudo até cada uso, passando pelos escudos acerto a acerto (rolagem 85-100% e crítico). */
function koShield(t: MonSnap, perHit: number, hits: number, cp = CRIT): number[] {
  const seg = maxHpOf(t) / t.boss!.segments;
  const n = Math.max(1, Math.round(hits));
  // A primeira forma do Eternatus nunca perde o último escudo por sobra de dano.
  const min = t.speciesId === 890 && t.boss!.segments < 5 ? 1 : 0;
  perHit = Math.round(perHit);
  const start = Math.round(currentHpOf(t)) * 16 + t.boss!.index;
  const memo = `s${perHit}|${n}|${cp}|${start}|${seg}|${min}`;
  const known = koMemo.get(memo);
  if (known) return known;
  const outs = rollsOf(perHit, cp);
  // Estado: HP × 16 + escudo.
  let dist = new Map<number, number>([[start, 1]]);
  const out: number[] = [];
  let dead = 0;
  for (let k = 0; k < MAX_USES; k++) {
    const next = new Map<number, number>();
    for (const [key, p] of dist) for (const [v, w] of outs) {
      let hp = key >> 4, idx = key & 15;
      for (let h = 0; h < n && hp > 0; h++) [hp, idx] = shieldHit(v, hp, seg, idx, min);
      if (hp <= 0) dead += p * w;
      else next.set(hp * 16 + idx, (next.get(hp * 16 + idx) ?? 0) + p * w);
    }
    dist = next;
    out.push(dead);
  }
  if (koMemo.size > 4000) koMemo.clear();
  koMemo.set(memo, out);
  return out;
}

/**
 * Quanto o dano do chefe sobe, em média na luta, pelos escudos quebrados (handleBossSegmentCleared):
 * +1 num atributo sorteado pelo peso do valor, +2 no último escudo com 3+ segmentos e no penúltimo com 5+. Chefe de treinador não ganha.
 */
function shieldBoost(t: MonSnap, b: BattleSnap): number {
  if (!shielded(t) || b.trainerLeft) return 0;
  const st = [1, 2, 3, 4, 5].map((i) => effectiveStat(t, i));
  const pAtk = Math.max(st[0], st[2]) / st.reduce((a, x) => a + x, 0);
  let stages = 0;
  for (let k = t.boss!.index - 1; k >= 0; k--) stages += k === 0 && t.boss!.segments >= 3 ? 2 : k === 1 && t.boss!.segments >= 5 ? 2 : 1;
  return ((2 + Math.min(6, stages * pAtk)) / 2 - 1) / 2;
}

/**
 * Turnos esperados para derrubar, já com erros e com o custo de cada efeito colateral, e a chance de vencer a corrida.
 * Chefe com escudo: a conta segue acerto a acerto (koShield).
 */
function evaluate(me: MonSnap, target: MonSnap, move: MoveSnap, b: BattleSnap, dmg: DmgFn, inc: Incoming, scale = 1, extraDot?: string): Opt | null {
  const perHit = dmg(me, target, move) * scale;
  if (perHit <= 0) return null;
  const hits = move.hits ?? 1;
  const d = perHit * hits;
  // O que já tira HP do alvo todo turno, mais o que este golpe (ou o de status usado antes) coloca.
  const dot = extraDot ?? move.dot;
  const newDot = dotFraction(dot, target);
  const chip = (residualFraction(target, b) + newDot) * maxHpOf(target);
  const acc = hitChance(me, target, move) * paraMult(me);
  const lost = turnsLost(me);
  const goal = Math.max(1, Math.round(hpGoal(target)));
  const sturdy = !shielded(target) && blocksFirstKo(target);
  const cp = critChance(me, move);
  const ko = koByUses(d, goal, { sturdy, crit: cp });
  // Só sai uma vez (Fake Out): do segundo turno em diante conta o melhor dos outros golpes.
  const once = move.cond === "first";
  const follow = once || (!extraDot && newDot > 0 && b.enemy.length === 1)
    ? Math.max(0, ...attacksOn(me, target).filter((x) => x !== move && x.cond !== "first" && !x.drawback).map((x) => dmg(me, target, x) * (x.hits ?? 1) * hitChance(me, target, x) * scale)) : 0;
  const ramp = rampDamage(me, target, move, d, currentHpOf(target), chip, follow);
  const bk = shielded(target) ? { d: ramp, goal: currentHpOf(target), focus: 0 } : bulk(target, ramp, Math.max(1, Math.round(currentHpOf(target))));
  let koFull = shielded(target) ? koShield(target, ramp / hits, hits, cp)
    : bk.d !== d || bk.goal !== currentHpOf(target) || bk.focus ? koByUses(bk.d, Math.round(bk.goal), { sturdy, crit: cp, focus: bk.focus }) : ko;
  // O primeiro uso ainda sai com o dano de agora.
  if (ramp > d || once) koFull = [once ? ko[0] : Math.min(koFull[0], shielded(target) ? 0 : ko[0]), ...koFull.slice(1)];
  const fullGoal = shielded(target) ? Math.round(bk.goal) : goal;
  const uses = expectedUses(koFull, bk.d, fullGoal);
  let turns = uses / acc + lost;
  let ko1 = lost > 0 ? 0 : koFull[0] * acc;
  switch (move.drawback) {
    case "delay":
    case "charge": turns *= 2; ko1 = 0; break;
    case "recharge": turns += uses - 1 + 0.5; break;
    case "selfKo": turns += 5; break;
    case "selfDrop": turns += 0.3 * (uses - 1) + 0.2; break;
    case "recoil": turns += 0.15; break;
  }
  if (move.spread && b.enemy.length > 1) {
    const other = b.enemy.find((f) => f.uid !== target.uid);
    if (other) turns -= 0.35 * Math.min(1, (dmg(me, other, move) * scale * hits * MID_ROLL) / Math.max(1, hpGoal(other)));
  }
  // Ordem: prioridade decide; com a mesma, a velocidade. Quick Claw de um lado vira a ordem às vezes.
  const speedFirst = faster(me, target, b);
  const order = (prio: number, d: number) => (move.priority !== prio && d > 0 ? move.priority > prio : move.priority !== 0 ? move.priority > 0 : speedFirst);
  const first = order(inc.prio, inc.d);
  const mine = downByTurn(koFull, bk.d, fullGoal, acc, move.drawback, lost);
  // Recuo, mais o atributo que o chefe selvagem ganha a cada escudo quebrado.
  const recoil = (move.drawback === "recoil" ? Math.min(d, currentHpOf(target)) / 3 : 0) + (inc.d > 0 ? inc.d * shieldBoost(target, b) : 0);
  const dealt = Math.min(d, currentHpOf(target)) * acc;
  const seeded = dot === "seed" && newDot > 0 || !!target.dots?.includes("seed");
  const heal = dealt * ((move.drain ?? 0) + itemCount(me, "SHELL_BELL") / 8) + (seeded ? maxHpOf(target) / 8 : 0);
  // Fake Out faz o alvo recuar: o inimigo perde o primeiro turno.
  const stun = once && b.enemy.length === 1 && !!move.effect?.flinch && !has(target, "Inner Focus") && !has(target, "Shield Dust") ? acc * move.effect.chance / 100 : 0;
  const raceIn = (s: Scen) => {
    const f = order(s.prio, s.d);
    // Golpe de sono ou congelamento do inimigo: você perde os próximos turnos.
    const my = s.sleep > 0 ? downByTurn(koFull, bk.d, fullGoal, acc, move.drawback, lost + SLEEP_LOST * s.sleep) : mine;
    const now = incomingWith(inc, me, recoil - heal, s);
    const their = stun && f ? now.map((p, i) => stun * (i ? now[i - 1] : 0) + (1 - stun) * p) : now;
    const taken = (s.d + recoil - heal) * MID_ROLL * s.acc;
    const stand = taken > 0 ? (inc.hp / taken + inc.lost) ** T.pace : Infinity, need = (turns + SLEEP_LOST * s.sleep) ** T.pace;
    const pace = !Number.isFinite(need) ? 0 : Number.isFinite(stand) ? stand / (stand + need) : 0.95;
    const race = (x: boolean) => (s.d > 0 ? raceWin(my, their, x, pace) : my[HORIZON - 1] > 0 ? 1 : 0.5);
    const flip = f ? inc.quick : quickClaw(me);
    return (1 - flip) * race(f) + flip * race(!f);
  };
  const win = inc.scen.length ? inc.scen.reduce((a, s) => a + s.p * raceIn(s), 0) : (mine[HORIZON - 1] > 0 ? 1 : 0.5);
  return { me, move, target, d, ko1, ko1raw: ko[0], turns, expected: (d * acc) / maxHpOf(target), win, first, range: once && !shielded(target) ? usesRange(koFull, bk.d, fullGoal) : usesRange(ko, d, goal), acc, heal, ally: allyHit(me, move, b, dmg) };
}

const WEATHER_SPEED: Record<string, number[]> = { "Swift Swim": [2, 7], Chlorophyll: [1, 8], "Sand Rush": [3], "Slush Rush": [4, 5] };

/** Velocidade em campo: estágios, paralisia, Tailwind e habilidades de clima. Sem itens (Choice Scarf, Quick Claw). */
export function speedOf(m: MonSnap, b?: BattleSnap): number {
  let s = effectiveStat(m, 5) * (m.statusEffect === 3 ? 0.5 : 1);
  if (b?.tailwind && (b.enemy.some((f) => f.uid === m.uid) ? b.tailwind.enemy : b.tailwind.player)) s *= 2;
  if (b?.weather != null && WEATHER_SPEED[m.abilityName]?.includes(b.weather)) s *= 2;
  return Math.floor(s);
}

export const faster = (a: MonSnap, c: MonSnap, b: BattleSnap) => (b.trickRoom ? speedOf(a, b) < speedOf(c, b) : speedOf(a, b) > speedOf(c, b));

/** Vence a corrida primeiro; com chances parecidas, menos turnos, depois nocaute no primeiro uso e prioridade. */
const better = (x: Opt, y: Opt) => {
  const v = (o: Opt) => Math.round((o.win - allyCost(o.ally)) * 20);
  const dw = v(y) - v(x);
  const dt = Math.round(x.turns * 20) - Math.round(y.turns * 20);
  return dw || dt || y.ko1 - x.ko1 || y.move.priority - x.move.priority || y.d - x.d;
};

/** Golpe que pode derrubar um inimigo a capturar (no alvo ou de espalhamento), contando crítico. */
function killsSpare(o: Opt, b: BattleSnap, dmg: DmgFn, spare: Set<number>): boolean {
  if (spare.has(o.target.uid) && o.ko1raw > 0) return true;
  if (!o.move.spread) return false;
  return b.enemy.some((f) => f.uid !== o.target.uid && spare.has(f.uid) && dmg(o.me, f, o.move) * (o.move.hits ?? 1) * 1.5 >= currentHpOf(f));
}

function bestFor(me: MonSnap, b: BattleSnap, dmg: DmgFn, inc: Incoming, skip: Set<number> = new Set(), spare: Set<number> = new Set()): { opts: Opt[]; best: Opt | null } {
  let opts: Opt[] = [];
  for (const target of b.enemy) {
    for (const move of attacksOn(me, target)) {
      const o = evaluate(me, target, move, b, dmg, inc);
      if (o && !killsSpare(o, b, dmg, spare)) opts.push(o);
    }
  }
  const kind = opts.filter((o) => (o.ally?.ko ?? 0) < ALLY_KO);
  if (kind.length) opts = kind;
  const pool = opts.filter((o) => !skip.has(o.target.uid));
  const best = [...(pool.length ? pool : opts)].sort(better)[0] ?? null;
  return { opts, best };
}

const STATUS_PT = lazy(["", "envenenado", "envenenado gravemente", "paralisado", "dormindo", "congelado", "queimado"]);
const BOOST_PT = lazy(["HP", "Atk", "Def", "SpA", "SpD", "Spe", "Prec", "Esq"]);
const STATUS_SHORT = lazy(["", "envenena", "envenena", "paralisa", "faz dormir", "congela", "queima"]);

/** Golpes de pó (Spore, Sleep Powder, Stun Spore, Poison Powder): Grama e Overcoat são imunes. */
const POWDER = new Set([147, 79, 78, 77]);
const STATUS_IMMUNE_AB: Record<number, string[]> = {
  1: ["Immunity", "Pastel Veil"], 2: ["Immunity", "Pastel Veil"], 3: ["Limber"], 4: ["Insomnia", "Vital Spirit", "Sweet Veil"], 6: ["Water Veil", "Water Bubble", "Thermal Exchange"],
};
// TerrainType: 1 Misty, 2 Electric.
const MISTY = 1, ELECTRIC_T = 2;

/** O status pega neste alvo? Tipos, habilidades, terreno, Safeguard e golpes de pó. */
export function statusLands(target: MonSnap, m: MoveSnap, b: BattleSnap): boolean {
  const e = m.inflict ?? 0;
  if (!e || target.statusEffect) return false;
  if (["Magic Bounce", "Good as Gold", "Comatose", "Purifying Salt", "Shields Down"].includes(target.abilityName)) return false;
  if (STATUS_IMMUNE_AB[e]?.includes(target.abilityName)) return false;
  if (POWDER.has(m.id) && (target.types.includes(11) || target.abilityName === "Overcoat")) return false;
  if ((e === 1 || e === 2) && target.types.some((t) => t === 3 || t === 8)) return false;
  if (e === 6 && target.types.includes(9)) return false;
  if (e === 3 && target.types.includes(12)) return false;
  const grounded = !target.types.includes(2) && target.abilityName !== "Levitate";
  if (grounded && b.terrain === MISTY) return false;
  if (grounded && e === 4 && b.terrain === ELECTRIC_T) return false;
  if (b.sideTags?.enemy.includes("SAFEGUARD")) return false;
  return true;
}

/** Habilidades que barram queda de atributo vinda do inimigo, ou que a transformam em vantagem. */
const DROP_IMMUNE = ["Clear Body", "White Smoke", "Full Metal Body", "Mirror Armor", "Magic Bounce", "Good as Gold", "Contrary", "Defiant", "Competitive"];
const TAILWIND = 366, TRICK_ROOM = 433;
const FIXED_DAMAGE = ["halfHp", "level", "ohko", "matchHp"];
const boostMult = (x: number) => (x >= 0 ? (2 + x) / 2 : 2 / (2 - x));
const clampStage = (x: number) => Math.max(-6, Math.min(6, x));
type Stages = { stats: number[]; stages: number }[];

function withStages(m: MonSnap, changes: Stages): MonSnap {
  const st = Array.from({ length: 7 }, (_, i) => m.statStages[i] ?? 0);
  for (const c of changes) for (const x of c.stats) if (x >= 1 && x <= 7) st[x - 1] = clampStage(st[x - 1] + c.stages);
  return { ...m, statStages: st };
}

/** "+2 Atk", "+1 Atk/Spe": atributos com a mesma mudança ficam juntos. */
const stagesText = (cs: Stages) => cs.map((c) => `${c.stages > 0 ? "+" : "−"}${Math.min(6, Math.abs(c.stages))} ${c.stats.map((x) => BOOST_PT[x] ?? "?").join("/")}`).join(", ");

/** O campo depois que o golpe de status pega. dmg já conta atributos, queimadura e telas novas. */
type After = { me: MonSnap; b: BattleSnap; dmg: DmgFn; cost: number; sleep: boolean; kind: "boost" | "status"; text: string; tip: string };

function afterStatus(me: MonSnap, foe: MonSnap, m: MoveSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn): After | null {
  if (m.drawback === "selfKo" || m.pivot || SELF_FAINT.includes(m.id)) return null;
  const sign = has(me, "Contrary") ? -1 : has(me, "Simple") ? 2 : 1;
  const ghost = me.types.includes(7);
  const self: Stages = (m.dot === "curse" && !ghost ? [{ stats: [1, 2], stages: 1 }, { stats: [5], stages: -1 }] : m.selfStages ?? (m.boost ? [m.boost] : []))
    .map((x) => ({ stats: x.stats, stages: x.stages * sign }));
  const drops: Stages = (m.foeStages ?? []).filter((x) => x.stages < 0);
  const dropsLand = (f: MonSnap) => !DROP_IMMUNE.some((a) => has(f, a)) && !b.sideTags?.enemy.includes("MIST");
  let me2 = me, foes = b.enemy, b2 = b, cost = 0, sleep = false, kind: After["kind"] = "status", text = "", tip = "";
  let guard: MoveSnap["guard"];
  if (self.some((x) => x.stages > 0)) {
    me2 = withStages(me, self);
    if (me2.statStages.every((v, i) => v <= (me.statStages[i] ?? 0))) return null;
    if (m.recoil?.of === "max") cost = m.recoil.ratio;
    kind = "boost"; text = stagesText(self); tip = text;
  } else if (m.inflict) {
    if (!statusLands(foe, m, b) || eff(foe, m.type, me) <= 0) return null;
    sleep = m.inflict === 4 || m.inflict === 5;
    foes = foes.map((f) => (f.uid === foe.uid ? { ...f, statusEffect: m.inflict!, sleepTurns: undefined } : f));
    text = STATUS_SHORT[m.inflict] ?? "";
    const why = sleep ? tx("perde turnos") : m.inflict === 3 ? tx("fica mais lento e às vezes perde o turno") : m.inflict === 6 ? tx("perde HP todo turno e bate mais fraco no físico") : tx("perde HP todo turno");
    tip = tx`${foe.name} fica ${STATUS_PT[m.inflict]} e ${why}`;
  } else if (m.dot) {
    if (dotFraction(m.dot, foe) <= 0 || eff(foe, m.type, me) <= 0) return null;
    if (m.dot === "curse") cost = 0.5;
    foes = foes.map((f) => (f.uid === foe.uid ? { ...f, dots: [...(f.dots ?? []), m.dot!] } : f));
    text = tx("tira HP"); tip = tx`${foe.name} perde ${m.dot === "curse" ? "25%" : "12%"} do HP por turno${m.dot === "seed" ? ` ${tx("e você recupera")}` : ""}`;
  } else if (drops.length) {
    foes = foes.map((f) => ((m.spread || f.uid === foe.uid) && dropsLand(f) ? withStages(f, drops) : f));
    if (foes.every((f, i) => f.statStages.every((v, k) => v >= (b.enemy[i].statStages[k] ?? 0)))) return null;
    text = tx`${stagesText(drops)} nele`; tip = tx`${m.spread && b.enemy.length > 1 ? tx("Os inimigos ficam") : tx`${foe.name} fica`} com ${stagesText(drops)}`;
  } else if (m.guard) {
    const tags = b.sideTags?.player ?? [];
    if (tags.includes("AURORA_VEIL") || (m.guard === "phys" && tags.includes("REFLECT")) || (m.guard === "spec" && tags.includes("LIGHT_SCREEN"))) return null;
    if (m.guard === "both" && b.weather !== 4 && b.weather !== 5) return null;
    guard = m.guard;
    text = tx("corta o dano"); tip = tx`Seu lado leva menos dano ${m.guard === "both" ? "" : m.guard === "phys" ? `${tx("físico")} ` : `${tx("especial")} `}por 5 turnos`;
  } else if (m.id === TAILWIND && !b.tailwind?.player) {
    b2 = { ...b, tailwind: { player: true, enemy: !!b.tailwind?.enemy } };
    text = tx("dobra a velocidade"); tip = tx("Seu lado fica com o dobro da velocidade");
  } else if (m.id === TRICK_ROOM) {
    b2 = { ...b, trickRoom: !b.trickRoom };
    text = tx("inverte a ordem"); tip = b.trickRoom ? tx("Quem é mais rápido volta a agir primeiro") : tx("Quem é mais lento age primeiro");
  } else return null;

  b2 = { ...b2, enemy: foes, player: b2.player.map((p) => (p.uid === me.uid ? me2 : p)) };
  const orig = new Map([...b.enemy, me].map((x) => [x.uid, x]));
  const now = new Map([...foes, me2].map((x) => [x.uid, x]));
  // A conta de dano do jogo lê o estado atual pelo uid, então as mudanças entram como multiplicador sobre o Pokémon de agora.
  const ratio = (x: MonSnap, stat: number) => {
    const a = orig.get(x.uid), n = now.get(x.uid);
    return a && n ? boostMult(n.statStages[stat - 1] ?? 0) / boostMult(a.statStages[stat - 1] ?? 0) : 1;
  };
  const dmg2: DmgFn = (a, t, x) => {
    const d = dmg(orig.get(a.uid) ?? a, orig.get(t.uid) ?? t, x);
    if (d <= 0) return d;
    let r = 1;
    if (!FIXED_DAMAGE.includes(x.scale ?? "")) {
      if (!has(t, "Unaware")) r *= x.atkFrom === "foe" ? ratio(t, 1) : ratio(a, x.atkFrom === "def" ? 2 : x.category === 0 ? 1 : 3);
      if (!has(a, "Unaware")) r /= ratio(t, x.category === 0 || x.hitsDef ? 2 : 4);
    }
    if (a.uid === foe.uid) {
      if (m.inflict === 6 && x.category === 0 && !has(a, "Guts")) r *= 0.5;
      // Na dupla o parceiro dele continua acordado, e a conta de turnos perdidos só vale quando ninguém age.
      if (sleep && b.enemy.length > 1) r *= 0.5;
    }
    if (guard && !b.enemy.some((f) => f.uid === t.uid) && (guard === "both" || (guard === "phys") === (x.category === 0))) r *= b.player.length > 1 ? 2 / 3 : 0.5;
    return d * r;
  };
  return { me: me2, b: b2, dmg: dmg2, cost, sleep, kind, text, tip };
}

/**
 * Golpe de status que rende mais que atacar agora. Cada um é jogado de verdade: um turno gasto levando o golpe do inimigo,
 * e depois a luta com o campo mudado, na mesma nota usada para trocar (vencer, HP perdido, risco de cair, turnos).
 */
function planFor(me: MonSnap, best: Opt | null, b: BattleSnap, dmg: DmgFn, eff: EffFn, inc: Incoming, skip: Set<number>, spare: Set<number>, only?: number): Plan | undefined {
  // Pokémon do treinador que ainda vão entrar: atributo que sobe agora continua valendo contra eles.
  const left = b.trainerLeft ? Math.max(0, b.trainerLeft.alive - b.enemy.length) : 0;
  if (only === undefined && ((!inc.d && !left) || turnsLost(me) > 0)) return undefined;
  if (only === undefined && best && best.ko1 >= 0.9 && left < 2) return undefined;
  const status = me.moves.filter((m) => m.category === 2 && m.ppLeft !== 0 && works(m, me, b.enemy) && (only === undefined || m.id === only));
  if (!status.length) return undefined;
  const cur = currentHpOf(me), max = maxHpOf(me);
  const worst = pct(inc.d, me), hpPct = me.hpFraction * 100;
  const heal = best && best.ko1 >= 0.9 && only === undefined ? undefined : status.find((m) => m.heal);
  if (heal && (only !== undefined || hpPct <= 100 * T.healAt && worst < heal.heal! * 100)) {
    return { moveName: heal.name, kind: "heal", text: `+${Math.round(heal.heal! * 100)}% HP`, tip: tx`Cura ${Math.round(heal.heal! * 100)}% e ele tira até ${worst}%`, main: only !== undefined || !best || best.win < T.healMain };
  }
  const foe = best?.target ?? b.enemy.find((f) => !skip.has(f.uid)) ?? b.enemy[0];
  if (!foe) return undefined;
  const stay = fightScore(me, best, inc, 0, 0);
  const expected = (i: Incoming) => i.scen.reduce((a, s) => a + s.p * s.d * s.acc, 0);
  const nowHit = expected(inc), nowTop = entryHit(me, me, b, dmg);
  let pick: { gain: number; plan: Plan } | undefined;
  for (const m of status) {
    const af = afterStatus(me, foe, m, b, dmg, eff);
    if (!af) continue;
    const spend = m.drawback === "charge" || m.drawback === "delay" ? 2 : 1;
    const first = m.priority > 0 || (m.priority === 0 && (has(me, "Prankster") || faster(me, foe, b)));
    // Agindo antes, o golpe deste turno já vem com o efeito em campo.
    const skipHit = af.sleep && first && b.enemy.length === 1;
    const view = skipHit ? { ...af.b, enemy: af.b.enemy.map((f) => ({ ...f, sleepTurns: SLEEP_LOST })) } : af.b;
    const hit = skipHit ? 0 : first ? expected(incoming(af.me, af.b, af.dmg)) : nowHit;
    const top = skipHit ? 0 : first ? entryHit(af.me, af.me, af.b, af.dmg) : nowTop;
    if (only === undefined && cur - af.cost * max - top * spend <= 0) continue;
    const luta = (mon: MonSnap, bs: BattleSnap, d: DmgFn, lost: number) => {
      const hp = Math.max(1, cur - lost);
      const mon2 = { ...mon, hp, hpFraction: hp / max };
      const bs2 = { ...bs, player: bs.player.map((p) => (p.uid === me.uid ? mon2 : p)) };
      const i2 = incoming(mon2, bs2, d, hp);
      const r = bestFor(mon2, bs2, d, i2, skip, spare).best;
      return { r, s: fightScore(me, r, i2, lost, spend) };
    };
    const ok = luta(af.me, view, af.dmg, hit * spend + af.cost * max);
    const acc = (af.kind === "boost" || af.b.enemy === b.enemy ? 1 : hitChance(me, foe, m)) * paraMult(me);
    const miss = acc >= 0.995 ? ok : luta(me, b, dmg, nowHit * spend);
    const win = acc * ok.s.win + (1 - acc) * miss.s.win;
    // Luta perdida de qualquer jeito: preparar não muda nada.
    if (only === undefined && win < T.hopeless) continue;
    let gain = acc * ok.s.score + (1 - acc) * miss.s.score - stay.score;
    if (af.kind === "boost" && left > 0) {
      const mine = ok.r?.move.category === 0 ? 1 : 3;
      const up = [mine, 5].reduce((a, x) => a + Math.max(0, (af.me.statStages[x - 1] ?? 0) - (me.statStages[x - 1] ?? 0)), 0);
      gain += T.boostLeft * Math.min(3, left) * Math.min(2, up) * ok.s.win * Math.max(0, 1 - ok.s.lost);
    }
    // Tela e Tailwind também servem ao parceiro.
    if (b.player.length > 1 && (m.guard || m.id === TAILWIND)) gain += 0.15;
    if (only === undefined && gain < T.planMargin || (pick && gain <= pick.gain)) continue;
    const next = ok.r?.move.name;
    const p100 = (x: number) => `${Math.round(x * 100)}%`;
    pick = { gain, plan: {
      moveName: m.name, kind: af.kind, text: `${af.text}${next ? ` → ${next}` : ""}`, main: only !== undefined || gain >= T.planMain, effect: af.text, next, win, nowWin: stay.win,
      tip: `${af.tip}${acc < 0.995 ? ` ${tx`(acerta ${p100(acc)})`}` : ""}\n${tx`${next ? `${tx`Depois ${next}:`} ` : ""}${p100(win)} de vencer, contra ${p100(stay.win)} atacando já`}\n${tx`A luta custa ${p100(ok.s.lost)} do HP, contra ${p100(stay.lost)}${left > 0 && af.kind === "boost" ? `
${tx("O aumento continua contra os próximos do treinador")}` : ""}`}`,
    } };
  }
  return pick?.plan;
}

/** O inimigo escolhe o golpe contra quem está em campo e quem entra leva esse golpe: dano provável (casos com 15%+) na entrada. */
function entryHit(bm: MonSnap, me: MonSnap, b: BattleSnap, dmg: DmgFn): number {
  let w = 0;
  for (const foe of b.enemy) {
    let top = 0;
    for (const o of foeOptions(foe, b, dmg)) {
      const aimed = o.targetUid === me.uid || !!o.move.spread || (o.targetUid === null && b.player.length === 1);
      if (aimed && o.p >= T.entryMin && o.move.category !== 2) top = Math.max(top, dmg(foe, bm, o.move) * (o.move.hits ?? 1));
    }
    w += top;
  }
  return w;
}

/**
 * Custo de uma luta até o nocaute, para quem fica no lugar: HP perdido (fração do máximo, com o golpe de entrada),
 * chance de cair antes de terminar e turnos gastos. Nota = vitória − custo; a troca já soma o turno dela.
 */
function fightScore(mon: MonSnap, r: Opt | null, inc: Incoming, entry: number, extraTurns: number): { score: number; lost: number; turns: number; win: number } {
  const turns = Math.min(HORIZON + 2, r ? r.turns : HORIZON + 2) + extraTurns;
  // Quem age primeiro nocauteia no último turno antes de apanhar.
  const hits = Math.max(0, (r ? r.turns : HORIZON) - (r?.first ? 1 : 0));
  const lost = Math.min(currentHpOf(mon), entry + Math.max(0, inc.d - (r?.heal ?? 0)) * hits) / Math.max(1, maxHpOf(mon));
  const faint = inc.down[Math.min(HORIZON, Math.max(1, Math.ceil(r ? r.turns : HORIZON))) - 1] ?? 0;
  const win = r?.win ?? 0;
  return { score: T.win * (win - allyCost(r?.ally ?? null)) - T.lost * lost - T.faint * faint - T.turn * turns, lost, turns, win };
}

/** Troca: compara ficar com cada Pokémon do banco pela mesma conta (vencer, apanhar menos, terminar antes). */
function switchFor(me: MonSnap, best: Opt | null, inc: Incoming, b: BattleSnap, dmg: DmgFn, used: Set<number>, spare: Set<number> = new Set(), only?: number): SwitchPlay | undefined {
  if (me.trapped) return undefined;
  // Nocaute garantido agora: não há o que ganhar trocando.
  if (only === undefined && best && best.ko1 >= 0.9 && best.win >= 0.9) return undefined;
  const stay = fightScore(me, best, inc, 0, 0);
  const fallsNow = inc.down[0] >= 0.5;
  // Mesma medida dos dois lados: o golpe que o inimigo escolheu para este lugar.
  const mineTakes = pct(entryHit(me, me, b, dmg), me);
  let pick: (SwitchPlay & { score: number }) | undefined;
  for (const bm of b.bench) {
    if (used.has(bm.uid) || bm.hpFraction <= 0 || (only !== undefined && bm.uid !== only)) continue;
    const entry = entryHit(bm, me, b, dmg);
    const after = currentHpOf(bm) - entry;
    if (after <= 0) continue;
    const view = { ...b, player: b.player.map((p) => (p.uid === me.uid ? bm : p)) };
    const bInc = incoming(bm, b, dmg, after, me);
    const r = bestFor(bm, view, dmg, bInc, undefined, spare).best;
    const sw = fightScore(bm, r, bInc, entry, 1);
    const gain = sw.score - stay.score;
    if (only === undefined && gain < T.switchMargin || (pick && gain <= pick.score)) continue;
    const takes = pct(entry, bm);
    const survives = entry > 0 ? Math.max(0, Math.floor((after - 1) / entry)) : null;
    // O que mais pesou define como a troca aparece: virar a corrida, segurar o golpe, ou terminar antes apanhando menos.
    const kind: SwitchPlay["kind"] = only !== undefined ? "sim" : sw.win - stay.win >= 0.25 ? "race" : fallsNow && takes <= mineTakes - 15 ? "tank" : "faster";
    pick = { kind, uid: bm.uid, name: bm.name, moveName: r?.move.name ?? null, targetName: r?.target.name ?? b.enemy[0]?.name ?? "?",
      turns: r ? r.turns + 1 : Infinity, now: best?.turns ?? Infinity, win: sw.win, nowWin: stay.win, takes, mineTakes, survives,
      lost: Math.round(sw.lost * 100), nowLost: Math.round(stay.lost * 100), score: gain };
  }
  if (!pick) return undefined;
  used.add(pick.uid);
  const { score: _score, ...out } = pick;
  return out;
}

const FALSE_SWIPE = new Set([206]);
const LOW_HP = 0.25;
/** Bola agora quando a melhor bola que você tem já chega a isto. */
const BALL_GOOD = 0.6;

export function residualFraction(m: MonSnap, b: BattleSnap): number {
  if (m.abilityName === "Magic Guard") return 0;
  let r = 0;
  if (m.statusEffect === 1 || m.statusEffect === 2) r += m.abilityName === "Poison Heal" ? 0 : 1 / 8;
  if (m.statusEffect === 6) r += 1 / 16;
  for (const d of m.dots ?? []) r += dotFraction(d, { ...m, dots: [] });
  const immuneWx = m.abilityName === "Overcoat";
  if (b.weather === 3 && !immuneWx && !m.types.some((t) => t === 4 || t === 5 || t === 8) && !["Sand Veil", "Sand Rush", "Sand Force"].includes(m.abilityName)) r += 1 / 16;
  if (b.weather === 4 && !immuneWx && !m.types.includes(14) && !["Ice Body", "Snow Cloak"].includes(m.abilityName)) r += 1 / 16;
  return r;
}

/** Quão difícil é ganhar cada bola: peso inverso da faixa de recompensa (Poké comum ... Master na faixa mais rara). */
const BALL_RARITY = [1, 2, 5, 15, 60];
const BALL_VALUE_DEFAULT = 10;

const ballCost = (i: number, c: CatchCtx) => BALL_RARITY[i] * (c.balls[i] <= 2 ? 1.5 : c.balls[i] >= 10 ? 0.6 : 1);
const ballValue = (foe: MonSnap, c: CatchCtx) => c.value?.[foe.uid] ?? BALL_VALUE_DEFAULT;

export function pickBall(foe: MonSnap, c: CatchCtx | undefined): { i: number; p: number } | null {
  if (!c) return null;
  const v = ballValue(foe, c);
  const owned = [...BALL_MULTIPLIERS, 0].map((mult, i) => ({ i, p: i === 4 ? 1 : catchChance(foe, mult, c.dexCount, c.charm, c.daily, c.fresh) })).filter((x) => c.balls[x.i] > 0);
  const score = (x: { i: number; p: number }) => x.p * v - ballCost(x.i, c) - (1 - x.p) * v * 0.15;
  return owned.reduce<{ i: number; p: number } | null>((a, x) => (!a || score(x) > score(a) ? x : a), null);
}


/** Próximo passo de um Pokémon para capturar: golpe que mais tira sem chance de nocaute (contando o dano de fim de turno), status que ajuda a bola, ou a bola. */
function catchPlan(me: MonSnap, foe: MonSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn, ctx: CatchCtx | undefined): CatchStep {
  const cur = currentHpOf(foe), max = maxHpOf(foe);
  const chip = residualFraction(foe, b) * max;
  const leaveOf = (d: number): [number, number] => [Math.max(0, Math.round(((cur - d) / max) * 100)), Math.max(0, Math.round(((cur - d * MIN_ROLL) / max) * 100))];
  const base = { targetUid: foe.uid, targetName: foe.name };
  const inc = incoming(me, b, dmg);
  const danger = inc.down[0] >= 0.5;
  const ballPct = pickBall(foe, ctx)?.p ?? null;
  const status = me.moves.filter((m) => m.category === 2 && m.ppLeft !== 0 && (m.inflict === 4 || m.inflict === 3) && statusLands(foe, m, b) && eff(foe, m.type, me) > 0 && hitChance(me, foe, m) >= 0.75)
    .sort((x, y) => (y.inflict === 4 ? 1 : 0) - (x.inflict === 4 ? 1 : 0));
  const ball = (tip: string): CatchStep => ({ ...base, step: "ball", moveName: null, leave: null, koChance: 0, tip, ballPct, danger });
  if (ballPct !== null && ballPct >= BALL_GOOD) return ball(tx`A melhor bola já tem ${chanceText(ballPct)}`);
  // Quem captura cai neste turno: melhor arriscar a bola do que perder o Pokémon enfraquecendo.
  if (danger && ballPct !== null && ballPct >= 0.3) return ball(tx`Você pode cair neste turno; a bola tem ${chanceText(ballPct)}`);
  if (foe.hpFraction <= LOW_HP) {
    const st = !foe.statusEffect ? status[0] : undefined;
    if (st) return { ...base, step: "status", moveName: st.name, leave: null, koChance: 0, tip: tx`${st.inflict === 4 ? tx("Sono") : tx("Paralisia")} aumenta a chance da bola`, ballPct, danger };
    return ball(tx("HP baixo: hora da bola"));
  }
  let safe: { m: MoveSnap; d: number; v: number } | null = null, risky: { m: MoveSnap; d: number; ko: number } | null = null;
  // O alvo precisa sobrar com mais que o dano de fim de turno, senão o veneno ou a areia derrubam.
  const room = cur - chip;
  for (const m of attacksOn(me, foe)) {
    const d = dmg(me, foe, m) * (m.hits ?? 1);
    if (d <= 0) continue;
    const ally = allyHit(me, m, b, dmg);
    if (ally && ally.ko > 0) continue;
    // Entre dois golpes seguros, o que poupa o parceiro.
    const keep = 1 - (ally?.frac ?? 0);
    if (FALSE_SWIPE.has(m.id)) {
      if (chip >= 1) continue;
      const d1 = Math.min(d, cur - 1); if (!safe || d1 > safe.v) safe = { m, d: d1, v: d1 }; continue;
    }
    const hp = Math.max(1, Math.round(room));
    // Só é seguro o golpe que nem crítico derruba.
    const cp = critChance(me, m);
    const ko = room <= 1 ? 1 : (1 - cp) * (d < room - 1 ? 0 : koByUses(d, hp)[0]) + cp * koByUses(d * 1.5, hp)[0];
    if (ko === 0) { if (!safe || d * keep > safe.v) safe = { m, d, v: d * keep }; continue; }
    if (!risky || ko < risky.ko) risky = { m, d, ko };
  }
  const chipTip = chip >= 1 ? ` ${tx("(já conta o dano de fim de turno)")}` : "";
  if (safe) return { ...base, step: "weaken", moveName: safe.m.name, leave: leaveOf(safe.d), koChance: 0, tip: tx`${safe.m.name} não nocauteia${FALSE_SWIPE.has(safe.m.id) ? ` ${tx("(sempre deixa 1 HP)")}` : ""}${chipTip}`, ballPct, danger };
  if (risky && risky.ko <= 0.05) return { ...base, step: "weaken", moveName: risky.m.name, leave: leaveOf(risky.d), koChance: risky.ko, tip: tx`${risky.m.name} só nocauteia com crítico (${Math.round(risky.ko * 100)}%)${chipTip}`, ballPct, danger };
  const st = !foe.statusEffect ? status[0] : undefined;
  if (st) return { ...base, step: "status", moveName: st.name, leave: null, koChance: 0, tip: tx("Todo golpe de dano pode nocautear; use status e jogue a bola"), ballPct, danger };
  if (risky && risky.ko < 0.5 && !(ballPct !== null && ballPct >= 0.3)) return { ...base, step: "weaken", moveName: risky.m.name, leave: leaveOf(risky.d), koChance: risky.ko, tip: tx`Golpe mais fraco, ${Math.round(risky.ko * 100)}% de chance de nocautear${chipTip}`, ballPct, danger };
  return ball(tx("Qualquer golpe pode nocautear: jogue a bola já"));
}

const CATCH_RANK = (s: CatchStep) => (s.step === "ball" ? 4 : s.step === "weaken" && s.koChance === 0 ? 3 : s.step === "status" ? 2 : s.step === "weaken" ? 1 : 0);

export const CATCH_TURNS = 4;
/** Preparos por plano. Os dois primeiros são livres; depois só repetir o golpe que enfraquece ou aplicar o status. */
const CATCH_PREP = 7;
type CState = { hp: number; status: number };
type CAction = { kind: "weaken" | "status"; move: MoveSnap; label: string; ko: number; hit: number; next: CState; leave: [number, number] | null; ally?: AllyHit | null };

/**
 * Ações que preparam a bola a partir de um estado do alvo: golpe que não nocauteia (contando crítico e dano de fim de turno)
 * ou status que aumenta a chance (sono ×2,5, paralisia ×1,5).
 */
function catchActions(me: MonSnap, foe: MonSnap, st: CState, b: BattleSnap, dmg: DmgFn, eff: EffFn): CAction[] {
  const max = maxHpOf(foe);
  const chip = residualFraction({ ...foe, statusEffect: st.status }, b) * max;
  const room = st.hp - chip;
  const out: CAction[] = [];
  for (const m of attacksOn(me, foe)) {
    const d = dmg(me, foe, m) * (m.hits ?? 1);
    if (d <= 0) continue;
    const ally = allyHit(me, m, b, dmg);
    if (ally && ally.ko > 0) continue;
    let ko: number;
    let lo: number;
    if (FALSE_SWIPE.has(m.id) && chip < 1) { ko = 0; lo = Math.min(d * MIN_ROLL, st.hp - 1); }
    else {
      const hp = Math.max(1, Math.round(room));
      const cp = critChance(me, m);
      ko = room <= 1 ? 1 : (1 - cp) * (d < room - 1 ? 0 : koByUses(d, hp)[0]) + cp * koByUses(d * 1.5, hp)[0];
      lo = d * MIN_ROLL;
    }
    if (ko > 0.05) continue;
    const acc = hitChance(me, foe, m);
    // Para a chance da bola conta a rolagem mais baixa (sobra mais HP), o lado pessimista.
    const left = Math.max(1, st.hp - lo * acc - chip);
    out.push({ kind: "weaken", move: m, label: m.name, ko, hit: acc, ally, next: { hp: left, status: st.status }, leave: [Math.max(0, Math.round(((st.hp - d) / max) * 100)), Math.max(0, Math.round(((st.hp - lo) / max) * 100))] });
  }
  if (!st.status) {
    for (const m of me.moves.filter((x) => x.category === 2 && x.ppLeft !== 0 && (x.inflict === 4 || x.inflict === 3 || x.inflict === 1 || x.inflict === 2 || x.inflict === 6))) {
      if (!statusLands({ ...foe, statusEffect: 0 }, m, b) || eff(foe, m.type, me) <= 0) continue;
      const hit = hitChance(me, foe, m);
      if (hit < 0.5) continue;
      const nextHp = Math.max(1, st.hp - residualFraction({ ...foe, statusEffect: m.inflict! }, b) * max);
      // Veneno e queimadura só valem 1,5× e tiram HP sozinhos; podem derrubar um alvo já baixo.
      const chipKo = nextHp <= 1 && m.inflict !== 3 && m.inflict !== 4 ? 1 : 0;
      if (chipKo) continue;
      out.push({ kind: "status", move: m, label: m.name, ko: 0, hit, next: { hp: nextHp, status: m.inflict! }, leave: null });
    }
  }
  return out;
}

/**
 * Por quantas bolas o sono ou o gelo ainda dura, com a chance de cada caso (doSetStatus, checkSleep, checkFreeze).
 * Vale até acordar: depois disso a bola perde o ×2,5. usedFirst: quem aplica o status age antes do alvo, que já gasta um turno nele.
 */
function statusBalls(status: number, turnsLeft: number | undefined, fresh: boolean, usedFirst: boolean, spent: number, foe?: MonSnap): [number, number][] {
  // Lum Berry cura no fim do turno em que o status entra.
  if (fresh && status && foe?.items?.some((i) => i.id === "BERRY" && i.berry === 1)) return [[0, 1]];
  if (status !== 4 && status !== 5) return [[Infinity, 1]];
  // Early Bird gasta dois turnos de sono por vez.
  if (status === 4 && foe && abilitiesOf(foe).includes("Early Bird")) {
    const half: [number, number][] = !fresh ? (turnsLeft !== undefined ? [[turnsLeft, 1]] : [[1, 0.5], [2, 0.5]]) : [[2, 1 / 3], [3, 2 / 3]];
    return half.map(([n, p]) => [Math.max(0, Math.ceil(n / 2) - (fresh && usedFirst ? 1 : 0) - spent), p]);
  }
  const lens: [number, number][] = status === 4
    ? (!fresh ? (turnsLeft !== undefined ? [[turnsLeft, 1]] : [[1, 0.5], [2, 0.5]]) : usedFirst ? [[1, 1 / 3], [2, 2 / 3]] : [[2, 1 / 3], [3, 2 / 3]])
    : usedFirst || !fresh ? [[1, 0.25], [2, 0.75]] : [[1, 0.25], [2, 0.19], [3, 0.56]];
  return lens.map(([n, p]) => [Math.max(0, n - spent), p]);
}

/** Chance de pegar em até n bolas iguais, uma por turno, com o status acabando e o alvo se curando com Leftovers. expected: bolas gastas em média; at: chance de pegar exatamente em cada bola. */
export function throwSeries(n: number, chance: (ball: number, statusOn: boolean) => number, lens: [number, number][]): { p: number; expected: number; at: number[] } {
  let p = 0, expected = 0;
  const at = Array.from({ length: n }, () => 0);
  for (const [len, w] of lens) {
    let miss = 1;
    for (let i = 0; i < n; i++) { const c = chance(i, i < len); expected += w * miss; at[i] += w * miss * c; miss *= 1 - c; }
    p += w * (1 - miss);
  }
  return { p, expected, at };
}

type CPlan = { score: number; p: number; first: CAction | null; seq: string; ball: { i: number; p: number } | null; turns: number; balls: number; throws: number; risk: number };

/**
 * Melhor sequência para um Pokémon que fica em campo: até CATCH_PREP preparos e depois as bolas.
 * Nota = chance de capturar − custo das bolas − dano levado por turno − risco de cair.
 */
function planCatchFor(me: MonSnap, foe: MonSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn, ctx: CatchCtx, inc: Incoming, startTurns = 0, entryKo = 0): CPlan | null {
  const max = maxHpOf(foe);
  const chanceAt = (st: CState) => pickBall({ ...foe, hpFraction: st.hp / max, statusEffect: st.status }, ctx);
  const totalBalls = ctx.balls.reduce((a, x) => a + x, 0);
  if (!totalBalls) return null;
  const incPct = inc.d > 0 ? Math.min(100, (inc.d / Math.max(1, currentHpOf(me))) * 100) : 0;
  const s0: CState = { hp: currentHpOf(foe), status: foe.statusEffect ?? 0 };
  let best: CPlan | null = null;
  const leftovers = itemCount(foe, "LEFTOVERS") / 16;
  // Recover e parecidos, pela chance de ele usar um golpe assim no turno.
  const heals = (foe.statusEffect === 4 || foe.statusEffect === 5) || !foe.moves.some((m) => m.heal && m.category === 2) ? 0 : foeOptions(foe, b, dmg).reduce((a, o) => a + (o.move.category === 2 ? o.p * (o.move.heal ?? 0) : 0), 0);
  const sitrus = (foe.items ?? []).some((it) => it.id === "BERRY" && it.berry === 0);
  // Quem cai é trocado por outro, que continua jogando bolas; sem mais ninguém, a captura acaba ali.
  const backup = b.bench.some((m) => m.hpFraction > 0) || b.player.some((m) => m.uid !== me.uid && m.hpFraction > 0);
  const fell = (turns: number) => (turns <= 0 ? 0 : inc.down[Math.min(HORIZON, Math.ceil(turns)) - 1] ?? 0);
  const consider = (pre: CAction[], end0: CState) => {
    // Sitrus Berry: passar da metade do HP faz o alvo recuperar 25%.
    const end = sitrus && pre.length && end0.hp < max / 2 && currentHpOf(foe) >= max / 2 ? { ...end0, hp: end0.hp + max / 4 } : end0;
    const ball = chanceAt(end);
    if (!ball) return;
    // Bola sai mesmo dormindo; golpes de preparo esperam o Pokémon acordar.
    const k = startTurns + pre.length + (pre.length ? turnsLost(me) : 0);
    // Preparo não gasta bola: o custo dele é o turno, o dano levado e o risco de cair.
    const n = Math.min(Math.max(1, CATCH_TURNS - (ctx.thrown?.[foe.uid] ?? 0)), ctx.balls[ball.i]);
    if (n <= 0) return;
    let ok = 1 - entryKo;
    for (const a of pre) ok *= (1 - a.ko);
    const at = pre.findIndex((x) => x.kind === "status");
    const one = (i: number, status: number) => (ball.i === 4 ? 1
      : catchChance({ ...foe, hpFraction: Math.min(1, end.hp / max + (leftovers + (status === 4 || status === 5 ? 0 : heals)) * i), statusEffect: status }, BALL_MULTIPLIERS[ball.i], ctx.dexCount, ctx.charm, ctx.daily, ctx.fresh));
    const lens = statusBalls(end.status, foe.sleepTurns, at >= 0, faster(me, foe, b) || (at >= 0 && pre[at].move.priority > 0), at >= 0 ? pre.length - 1 - at : startTurns + pre.length, foe);
    const good = throwSeries(n, (i, on) => one(i, on ? end.status : 0), lens);
    // Status que erra deixa o alvo como estava em todas as bolas, então é um caso à parte e não uma média por bola.
    const lands = at >= 0 ? pre[at].hit * paraMult(me) : 1;
    const bad = lands < 1 ? throwSeries(n, (i) => one(i, 0), [[0, 1]]) : good;
    const pEff = lands * ball.p + (1 - lands) * (lands < 1 ? one(0, 0) : ball.p);
    // Risco de cair antes de pegar: a bola sai antes do golpe dele, e um alvo que dorme ou congela não bate enquanto isso.
    const waited = k - startTurns;
    const sleeps = at >= 0 && (end.status === 4 || end.status === 5);
    const acts = (i: number) => waited - pre.length + i + (faster(me, foe, b) || pre[i].move.priority > 0 ? 0 : 1);
    const fellBy = (i: number, on: boolean) => (on && sleeps ? lens.reduce((a, [len, w]) => a + w * fell(acts(at) + Math.max(0, i - len)), 0) : fell(waited + i));
    const series = (s: typeof good, on: boolean) => {
      const risk = s.at.reduce((a, c, i) => a + c * fellBy(i, on), 0) + (1 - s.p) * fellBy(n, on);
      return { risk, p: backup ? s.p : s.at.reduce((a, c, i) => a + c * (1 - fellBy(i, on)), 0) };
    };
    const g = series(good, true), w = series(bad, false);
    const risk = Math.max(entryKo, lands * g.risk + (1 - lands) * w.risk);
    // Cair antes do preparo: quem entra joga as bolas no alvo como ele está agora.
    const ready = pre.length ? 1 - (sleeps && at < pre.length - 1 ? fell(acts(at)) : fell(acts(pre.length - 1))) : 1;
    const raw = ready < 1 && backup ? throwSeries(n, () => (ball.i === 4 ? 1 : catchChance({ ...foe, hpFraction: s0.hp / max, statusEffect: s0.status }, BALL_MULTIPLIERS[ball.i], ctx.dexCount, ctx.charm, ctx.daily, ctx.fresh)), [[0, 1]]).p : 0;
    const planned = lands * g.p + (1 - lands) * w.p;
    const p = ok * (backup ? ready * planned + (1 - ready) * Math.min(planned, raw) : planned);
    const balls = lands * good.expected + (1 - lands) * bad.expected;
    const turns = k + balls;
    // Cada turno custa um pouco mesmo sem dano (o alvo pode subir atributo, curar ou fugir).
    // Bola rara custa mais em relação ao valor do alvo.
    // A chance de cada bola também conta, não só a do plano inteiro: com 4 bolas quase tudo passa de 95%,
    // e sem esse termo o planejador nunca enfraquece. Bola gasta pesa mais por isso.
    // Alvo difícil passa das 4 bolas do plano: a nota conta as que você tem, senão preparar nunca compensa.
    const long = 1 - (1 - Math.min(1, p)) ** (Math.max(n, Math.min(12, totalBalls)) / n);
    const score = p + 0.7 * long + 0.5 * pEff - balls * ballCost(ball.i, ctx) / ballValue(foe, ctx) * 0.6 - turns * (0.02 + 0.3 * incPct / 100) - (backup ? 0.5 : 1.2) * risk - pre.reduce((a, x) => a + 0.4 * (x.ally?.frac ?? 0), 0);
    if (!best || score > best.score) {
      const seq = [...pre.map((a) => (a.kind === "weaken" ? "↓" : "Zz")), "●"].join(" → ");
      best = { score, p, first: pre[0] ?? null, seq, ball: chanceAt(end), turns, balls, throws: n, risk };
    }
  };
  const hits = new Map<number, number>();
  const cached: DmgFn = (x, t, m) => { if (x.uid !== me.uid || t.uid !== foe.uid) return dmg(x, t, m); let d = hits.get(m.id); if (d === undefined) hits.set(m.id, d = dmg(x, t, m)); return d; };
  const grow = (pre: CAction[], st: CState) => {
    consider(pre, st);
    if (pre.length >= CATCH_PREP) return;
    for (const a of catchActions(me, foe, st, b, cached, eff)) {
      if (pre.length && (a.move.cond === "first" || (a.kind === "status" && pre.some((x) => x.kind === "status")))) continue;
      if (pre.length > 1 && a.kind === "weaken" && a.move.id !== pre[pre.length - 1].move.id) continue;
      if (a.kind === "weaken" && st.hp - a.next.hp < max * 0.02) continue;
      grow([...pre, a], a.next);
    }
  };
  grow([], s0);
  return best;
}

/** Planejador de captura: compara ficar com cada ativo ou trocar para alguém do banco que prepara melhor ou apanha menos. */
function catchPlanner(b: BattleSnap, foe: MonSnap, dmg: DmgFn, eff: EffFn, ctx: CatchCtx): { actor: MonSnap; step: CatchStep } | null {
  const base = { targetUid: foe.uid, targetName: foe.name };
  let pick: { actor: MonSnap; plan: CPlan; switchTo: MonSnap | null } | null = null;
  for (const me of b.player) {
    const plan = planCatchFor(me, foe, b, dmg, eff, ctx, incoming(me, b, dmg));
    if (plan && (!pick || plan.score > pick.plan.score)) pick = { actor: me, plan, switchTo: null };
  }
  if (!pick) return null;
  // Troca: o turno da troca conta, e quem entra leva o golpe de entrada.
  for (const bm of pick.actor.trapped ? [] : b.bench) {
    const entry = entryHit(bm, pick.actor, b, dmg);
    const after = currentHpOf(bm) - entry;
    if (after <= 0) continue;
    const plan = planCatchFor(bm, foe, { ...b, player: b.player.map((p) => (p.uid === pick!.actor.uid ? bm : p)) }, dmg, eff, ctx, incoming(bm, b, dmg, after, pick.actor), 1);
    if (plan && plan.first && plan.score > pick.plan.score + 0.05) pick = { actor: pick.actor, plan, switchTo: bm };
  }
  const { plan, switchTo, actor } = pick;
  const ballName = plan.ball ? ["Poké", "Great", "Ultra", "Rogue", "Master"][plan.ball.i] : "";
  const common = { ...base, ballPct: plan.ball?.p ?? null, ball: plan.ball?.i ?? null, seq: plan.seq, planPct: plan.p, throws: plan.throws, danger: false, risk: plan.risk };
  const tipEnd = `${plan.seq.replace(/●/, `${ballName} Ball`)}\n${tx`${chanceText(plan.p)} jogando até ${plan.throws} ${plan.throws === 1 ? tx("bola") : tx("bolas")}, ~${num(Math.max(1, Math.round(plan.balls * 10) / 10))} em média`}`;
  if (switchTo) {
    return { actor, step: { ...common, step: "switch", moveName: plan.first?.label ?? null, leave: null, koChance: 0, switchTo: { uid: switchTo.uid, name: switchTo.name }, tip: `${tx`Troque para ${switchTo.name}, que prepara melhor`}\n${tx`Depois ${tipEnd}`}` } };
  }
  const f = plan.first;
  if (!f) return { actor, step: { ...common, step: "ball", moveName: null, leave: null, koChance: 0, tip: `${tx("Bola já")}\n${tipEnd}` } };
  return { actor, step: { ...common, step: f.kind, moveName: f.label, leave: f.leave, koChance: f.ko, tip: `${tx`${f.label} primeiro`}\n${tipEnd}` } };
}

/** Troca de graça antes da luta com alguém para capturar: quem captura melhor começando em campo. null: ninguém melhor que o atual, ou não há captura. */
export function openingCatch(b: BattleSnap, uid: number, uids: Set<number>, ctx: CatchCtx | undefined, dmg: DmgFn, eff: EffFn): number | null {
  const foe = b.enemy.length === 1 ? b.enemy[0] : undefined, me = b.player.find((m) => m.uid === uid);
  if (!foe || !me || me.trapped || !ctx || b.player.length !== 1 || !uids.has(foe.uid) || foe.catchable === false || shielded(foe)) return null;
  const at = (m: MonSnap) => { const v = { ...b, player: [m], bench: [me, ...b.bench].filter((x) => x !== m) }; return planCatchFor(m, foe, v, dmg, eff, ctx, incoming(m, v, dmg))?.score ?? -Infinity; };
  const now = at(me), best = b.bench.filter((m) => m.hpFraction > 0).map((m) => ({ uid: m.uid, v: at(m) })).sort((x, y) => y.v - x.v)[0];
  return best && best.v > now + 0.05 ? best.uid : null;
}

/** O que um Pokémon a menos pesa contra a captura: quase nada com o time cheio, a run inteira quando é o último. */
const FALL_COST = [0, 4, 1.6, 1.15, 1, 0.9, 0.85];
export type CatchOff = { name: string; p: number; risk: number };
/** Tira da lista a captura que custa mais do que rende: chance de pegar vezes o valor do alvo contra a chance de perder quem captura. Shiny fica sempre. */
export function dropCostlyCatch(b: BattleSnap, uids: Set<number>, ctx: CatchCtx | undefined, dmg: DmgFn, eff: EffFn): { uids: Set<number>; off: CatchOff | null } {
  const foe = b.enemy.length === 1 ? b.enemy[0] : undefined;
  if (!foe || !ctx || !uids.has(foe.uid) || foe.shiny || foe.catchable === false || shielded(foe)) return { uids, off: null };
  const s = catchPlanner(b, foe, dmg, eff, ctx)?.step;
  if (!s) return { uids, off: null };
  const alive = [...b.player, ...b.bench].filter((m) => m.hpFraction > 0).length, p = s.planPct ?? 0, risk = s.risk ?? 0;
  if (p * Math.min(3, ballValue(foe, ctx) / 16) >= risk * (FALL_COST[Math.min(6, alive)] ?? 1)) return { uids, off: null };
  return { uids: new Set([...uids].filter((u) => u !== foe.uid)), off: { name: foe.name, p, risk } };
}

function verdictOf(o: Opt, inc: Incoming): Verdict {
  const t = o.target;
  const cur = Math.round(t.hpFraction * 100);
  const hi = pct(o.d, t), lo = pct(o.d * MIN_ROLL, t);
  const sh = shielded(t) ? Math.round((t.boss!.index / t.boss!.segments) * 100) : null;
  const koNow = sh !== null ? null : o.ko1raw >= 0.999 ? "always" : o.ko1raw > 0 ? "maybe" : null;
  const seg = t.boss && t.boss.segments > 0 ? 100 / t.boss.segments : 0;
  const allHits = sh !== null && o.range && hi > 0 ? o.range[0] + t.boss!.index * Math.ceil(seg / hi) : null;
  const race = sh !== null || inc.d <= 0 ? null : o.win >= 0.8 ? "win" : o.win <= 0.2 ? "lose" : "close";
  return { range: [Math.min(cur, lo), Math.min(cur, hi)], koNow, hit: o.acc / paraMult(o.me), koRoll: o.ko1raw, mine: o.range, theirs: inc.theirs, theirsEstimated: inc.estimated, win: o.win, race, shieldAt: sh, allHits, lost: turnsLost(o.me), para: o.me.statusEffect === 3 };
}

/** Junta ao passo de captura o que o golpe tira do parceiro. */
function withAlly(me: MonSnap, s: CatchStep, b: BattleSnap, dmg: DmgFn): CatchStep {
  const mv = s.step === "weaken" ? me.moves.find((m) => m.name === s.moveName) : undefined;
  const ally = mv && allyHit(me, mv, b, dmg);
  return ally ? { ...s, ally } : s;
}

type Ctx = { me: MonSnap; inc: Incoming; opts: Opt[]; best: Opt | null; plan?: Plan; sw?: SwitchPlay; spent?: Spent };
const pickOf = ({ me, opts, inc, plan, sw, spent }: Ctx, best: Opt, eff: EffFn): MovePick => {
  const alt = [...opts].sort((x, y) => y.expected - x.expected).find((o) => o.move.id !== best.move.id);
  return {
    attackerUid: me.uid, moveName: best.move.name, targetUid: best.target.uid, targetName: best.target.name,
    effectiveness: eff(best.target, best.move.type, me), damagePct: pct(best.d, best.target), kos: best.ko1 > 0 && !shielded(best.target),
    koChance: best.ko1, turns: best.turns, hits: best.move.hits, drawback: best.move.drawback, actsFirst: best.first, variable: !!best.move.variable,
    verdict: verdictOf(best, inc),
    ppLeft: best.move.ppLeft, alt: alt ? { moveName: alt.move.name, targetName: alt.target.name, damagePct: pct(alt.d, alt.target) } : undefined,
    plan, switch: sw, ...(best.ally ? { ally: best.ally } : {}), ...(spent ? { spent } : {}),
  };
};

export function recommend(b: BattleSnap, dmg: DmgFn, eff: EffFn, catchUids: Set<number> = new Set(), catchCtx?: CatchCtx): MovePick[] {
  const foe = b.enemy.length === 1 ? b.enemy[0] : undefined;
  const catching = !!foe && catchUids.has(foe.uid) && foe.catchable !== false && !shielded(foe);
  if (catching) {
    // Só um age na captura: o planejador escolhe quem e o quê; sem dados de bola, cai na regra de um passo.
    const planned = catchCtx ? catchPlanner(b, foe!, dmg, eff, catchCtx) : null;
    const steps = b.player.map((me) => ({ me, s: planned && planned.actor.uid === me.uid ? planned.step : catchPlan(me, foe!, b, dmg, eff, catchCtx) }));
    const lead = planned ? steps.find((x) => x.me.uid === planned.actor.uid)! : [...steps].sort((x, y) => CATCH_RANK(y.s) - CATCH_RANK(x.s))[0];
    return steps.map(({ me, s }): MovePick => ({
      attackerUid: me.uid,
      catchStep: me === lead.me ? withAlly(me, s, b, dmg) : { ...s, step: "hold", moveName: null, leave: null, koChance: 0, tip: tx("Na captura, só um ataca; este espera ou usa golpe sem dano") },
    }));
  }
  const spare = catchKeep(b, catchUids, catchCtx);
  const usedBench = new Set<number>();
  const out = new Map<number, MovePick>();
  // Com alguém poupado, o foco é derrubar o outro: o poupado só entra se não houver golpe no outro.
  // O poupado também pode apanhar (sem nocautear) enquanto tem mais da metade do HP: chega na bola mais fraco.
  const spared = [...spare].filter((u) => (b.enemy.find((f) => f.uid === u)?.hpFraction ?? 0) <= 0.5);
  const solo = (me: MonSnap, view = b, doomed: number[] = []): Ctx => {
    const inc = incoming(me, view, dmg);
    return { me, inc, ...bestFor(me, view, dmg, inc, new Set([...doomed, ...spared]), spare) };
  };
  const support = (c: Ctx, view = b, doomed: number[] = []) => {
    c.plan = planFor(c.me, c.best, view, dmg, eff, c.inc, new Set([...doomed, ...spared]), spare);
    c.sw = switchFor(c.me, c.best, c.inc, view, dmg, usedBench, spare);
  };
  /** Quem prepara ou troca não ataca neste turno: não derruba ninguém para o parceiro. */
  const attacks = (c: Ctx) => !!c.best && !c.plan?.main && (!c.sw || c.sw.kind === "faster");
  const all = b.player.map((me) => solo(me));
  if (all.length === 2) {
    const [a, c] = all;
    // Dupla contra dupla: escolhe os dois golpes juntos (somar dano num alvo, não gastar dois golpes no mesmo nocaute).
    const alone = [a.best, c.best];
    if (b.enemy.length === 2 && a.best && c.best) {
      const lines = foeLines(b, dmg);
      const pair = bestPair(a, c, b, dmg, spare, lines);
      const cur = pairSpares(a.best, c.best, b, dmg, spare) ? pairScore(a.best, c.best, a.opts, c.opts, b, lines) : -Infinity;
      if (pair && pair.score > cur + 0.05) { a.best = pair.a; c.best = pair.b; }
    }
    const [lead, next] = a.best && c.best ? (actsBefore(a.best, c.best, b) ? [a, c] : [c, a]) : faster(c.me, a.me, b) ? [c, a] : [a, c];
    support(lead);
    if (!attacks(lead)) {
      next.best = alone[next === a ? 0 : 1];
      support(next);
    } else {
      const hit = lead.best!;
      const sure = hit.ko1 >= SURE_KO && !shielded(hit.target);
      const doomed = sure ? [hit.target.uid] : [];
      const rest = b.enemy.filter((f) => !doomed.includes(f.uid));
      // Caiu antes de agir: não ameaça mais quem vem depois. Se agir antes de cair, o golpe dele ainda conta.
      const view = sure && hit.first && rest.length ? { ...b, enemy: rest } : b;
      const again = solo(next.me, view, doomed);
      const kept = again.opts.find((o) => o.move === next.best?.move && o.target.uid === next.best.target.uid);
      next.inc = again.inc;
      next.best = kept && !doomed.includes(kept.target.uid) ? kept : again.best ?? next.best;
      if (view === b) next.opts = again.opts;
      if (next.best && doomed.includes(next.best.target.uid)) {
        const into = next.best.move.spread ? undefined : rest.find((f) => spare.has(f.uid) && dmg(next.me, f, next.best!.move) * (next.best!.move.hits ?? 1) * 1.2 >= currentHpOf(f));
        next.spent = { by: hit.me.name, ...(into ? { into: into.name } : {}) };
        // Sem golpe que sirva: um de status no inimigo que fica rende mais que bater em quem já caiu.
        const left = rest.length ? { ...b, enemy: rest } : null;
        next.plan = left ? planFor(next.me, null, left, dmg, eff, incoming(next.me, left, dmg), new Set(), spare) : undefined;
        if (next.plan) next.plan = { ...next.plan, main: true };
      } else support(next, view, doomed);
    }
  } else for (const c of all) support(c);
  for (const c of all) out.set(c.me.uid, c.best ? pickOf(c, c.best, eff) : { attackerUid: c.me.uid, none: true, plan: c.plan, switch: c.sw });
  if (b.teraReady) {
    // Só um Pokémon terastaliza por bioma: sugere no que mais ganha.
    let best: { uid: number; tera: TeraPlay; gain: number } | null = null;
    for (const c of all) {
      const t = c.best && !c.spent ? teraFor(c.me, c.best, b, dmg, spare) : null;
      if (t && (!best || t.win - t.nowWin > best.gain)) best = { uid: c.me.uid, tera: t, gain: t.win - t.nowWin };
    }
    const pk = best && out.get(best.uid);
    if (best && pk && "verdict" in pk) out.set(best.uid, { ...pk, tera: best.tera });
  }
  return b.player.map((me) => out.get(me.uid)!);
}

/** Ações do turno que a simulação à frente pode testar para este Pokémon, além da sugerida. */
export function optionsFor(b: BattleSnap, me: MonSnap, dmg: DmgFn, eff: EffFn): Action[] {
  const out: Action[] = [];
  const { opts } = bestFor(me, b, dmg, incoming(me, b, dmg));
  for (const o of opts) if (!o.move.blocked && !(o.move.spread && out.some((a) => a.move === o.move))) out.push({ move: o.move, target: o.target.uid });
  for (const m of me.moves) {
    if (m.category !== 2 || m.ppLeft === 0 || m.blocked || !works(m, me, b.enemy)) continue;
    if (m.heal ? me.hpFraction < 0.9 : b.enemy.some((f) => afterStatus(me, f, m, b, dmg, eff))) for (const f of m.inflict || m.dot || m.foeStages ? b.enemy : b.enemy.slice(0, 1)) out.push({ move: m, target: f.uid });
  }
  if (L.field) for (const m of me.moves) if (m.category === 2 && m.ppLeft !== 0 && !m.blocked && !out.some((a) => a.move === m) && fieldUse(b, m)) out.push({ move: m, target: b.enemy[0]?.uid });
  if (turnsLost(me) <= 0 || b.bench.length) for (const x of b.bench) if (x.hpFraction > 0) out.push({ to: x.uid });
  return out;
}

/** Golpe de campo que pode mudar esta luta: armadilha com gente do treinador para entrar, Protect com dano por turno correndo, Haze e Roar contra atributo que subiu. */
function fieldUse(b: BattleSnap, m: MoveSnap): boolean {
  const left = b.trainerLeft ? b.trainerLeft.alive - b.enemy.length : 0, tag = TRAPS[m.id];
  if (tag) return left >= 1 && (b.fieldTurns?.tags.find((x) => x.tag === tag && x.side === 2)?.layers ?? Number(!!b.sideTags?.enemy.includes(tag))) < LAYERS[tag];
  if (GUARDS.includes(m.id)) return b.enemy.some((f) => f.dots?.length || f.statusEffect === 1 || f.statusEffect === 2 || f.statusEffect === 6);
  const raised = b.enemy.some((f) => f.statStages.some((x) => x > 0));
  return m.id === 114 ? raised : ROARS.includes(m.id) && left >= 1 && (raised || !!b.sideTags?.enemy.some((x) => LAYERS[x]));
}
const FIELD_TEXT: Record<string, string> = lazy({ trap: "Machuca cada Pokémon que o treinador mandar", guard: "Segura o golpe deste turno enquanto o inimigo perde HP", reset: "Tira os atributos que o inimigo subiu", shove: "Manda o inimigo de volta e perde o que ele subiu" });
const fieldPlan = (m: MoveSnap): Plan | undefined => { const k = TRAPS[m.id] ? "trap" : GUARDS.includes(m.id) ? "guard" : m.id === 114 ? "reset" : ROARS.includes(m.id) ? "shove" : null; return k ? { moveName: m.name, kind: "boost", text: FIELD_TEXT[k], effect: FIELD_TEXT[k], tip: FIELD_TEXT[k], main: true } : undefined; };

/** A ação que a sugestão manda fazer agora. */
export function actionOf(p: MovePick, me: MonSnap): Action | null {
  if ("catchStep" in p) return null;
  if (p.switch && p.switch.kind !== "faster" && !(p.plan?.main && p.switch.win <= (p.plan.win ?? 0))) return { to: p.switch.uid };
  const name = p.plan?.main || "none" in p ? p.plan?.moveName : p.moveName, move = me.moves.find((m) => m.name === name && m.ppLeft !== 0);
  return move ? { move, target: "none" in p ? undefined : p.targetUid } : null;
}

/** A sugestão refeita para outra ação, com os números dela. null se o painel não sabe explicar essa ação. */
function withAction(b: BattleSnap, p: MovePick, a: Action, dmg: DmgFn, eff: EffFn): MovePick | null {
  const me = b.player.find((m) => m.uid === p.attackerUid)!, inc = incoming(me, b, dmg), { opts, best } = bestFor(me, b, dmg, inc);
  const o = a.move && a.move.category !== 2 ? opts.find((x) => x.move.id === a.move!.id && x.target.uid === a.target) : best;
  const c: Ctx = { me, inc, opts, best: o ?? null };
  if (a.to !== undefined) { c.sw = switchFor(me, best, inc, b, dmg, new Set(), new Set(), a.to); if (!c.sw) return null; }
  else if (a.move!.category === 2) { c.plan = planFor(me, best, b, dmg, eff, inc, new Set(b.enemy.filter((f) => f.uid !== a.target).map((f) => f.uid)), new Set(), a.move!.id) ?? fieldPlan(a.move!); if (!c.plan) return null; }
  else if (!o) return null;
  return c.best ? pickOf(c, c.best, eff) : { attackerUid: me.uid, none: true, plan: c.plan, switch: c.sw };
}

/** Dá para capturar agora ou mais adiante na luta. Inimigo de treinador nunca, mesmo de espécie nova. */
export const canBeCaught = (f: MonSnap): boolean => f.catchable !== false || !!f.catchLater || !!f.shieldUp;

/** O inimigo age antes e derruba: o golpe sugerido nem sai. */
export const fallsBefore = (p: MovePick): boolean => "verdict" in p && !p.actsFirst && p.verdict.race === "lose" && p.verdict.theirs === 1;

type RefineOpts = { /** Jogadas de tactics.ts: entram na conferência mesmo quando optionsFor não as listaria. */ propose?: Map<number, Action>; canSwitch?: boolean; ms?: number; games?: number; bench?: MonSnap[]; /** Há alguém para capturar: só vale tirar de campo quem está perdendo. */ swapOnly?: boolean };
/**
 * Confere a sugestão jogando a luta à frente e troca a jogada quando outra termina claramente melhor.
 * canSwitch: false logo depois de uma troca, para não ficar trocando sem parar. Captura fica com o planejador dela.
 */
export function refine(b: BattleSnap, picks: MovePick[], dmg: DmgFn, eff: EffFn, opts: RefineOpts = {}): MovePick[] {
  const out = refineOnce(b, picks, dmg, eff, opts), idle = (p: MovePick) => "none" in p && !actionOf(p, b.player.find((m) => m.uid === p.attackerUid)!);
  if (!out.some(idle)) return out;
  // Sobrou alguém sem jogada nenhuma: entra o melhor do banco que aguente a entrada.
  const used = new Set(out.flatMap((p) => { const to = actionOf(p, b.player.find((m) => m.uid === p.attackerUid)!)?.to; return to === undefined ? [] : [to]; }));
  return out.map((p) => {
    const me = b.player.find((m) => m.uid === p.attackerUid)!, bench = b.bench.filter((m) => m.hpFraction > 0 && !used.has(m.uid));
    if (!idle(p) || me.trapped || !bench.length) return p;
    for (const x of entries({ ...b, player: b.player.filter((m) => m !== me), bench }, dmg, eff, opts.games, opts.bench, opts.ms)) {
      const next = withAction(b, p, { to: x.uid }, dmg, eff);
      if (next) { used.add(x.uid); return next; }
    }
    return p;
  });
}
function refineOnce(b: BattleSnap, picks: MovePick[], dmg: DmgFn, eff: EffFn, opts: RefineOpts = {}): MovePick[] {
  // Acabou de entrar: a troca de volta também não vale como jogada sugerida.
  if (opts.canSwitch === false) picks = picks.map((p) => ("verdict" in p && p.switch && p.switch.kind !== "faster" ? { ...p, switch: undefined } : p));
  const own = new Map<number, Action>();
  // Nenhum golpe serve contra quem está em campo: ficar parado não é jogada, então a troca vale mesmo logo depois de outra.
  const stuck = new Set<number>();
  for (const p of picks) {
    const a = actionOf(p, b.player.find((m) => m.uid === p.attackerUid)!);
    if ((!a && !("none" in p)) || ("spent" in p && p.spent)) return picks;
    if (!a) stuck.add(p.attackerUid);
    own.set(p.attackerUid, a ?? {});
  }
  const sure = picks.length === 1 && "verdict" in picks[0] && picks[0].koChance >= 0.95 && picks[0].actsFirst && own.get(picks[0].attackerUid)!.move?.category !== 2;
  if (sure || picks.length !== b.player.length) return picks;
  if (opts.swapOnly && !picks.some((p) => "verdict" in p && p.verdict.race === "lose")) return picks;
  const taken = new Set([...own.values()].map((a) => a.to));
  const options = new Map(b.player.map((me) => { const now = own.get(me.uid)!; const list = optionsFor(b, me, dmg, eff), idea = opts.propose?.get(me.uid); if (idea && !list.some((a) => a.to === idea.to && a.move?.id === idea.move?.id && (a.target === idea.target || idea.move?.category === 2))) list.push(idea); return [me.uid, list.filter((a) => (a.to === undefined ? !opts.swapOnly && a.move!.id !== now.move?.id || a.target !== now.target : (opts.canSwitch !== false || stuck.has(me.uid)) && !me.trapped && !taken.has(a.to)))]; }));
  const r = lookahead(b, own, options, dmg, eff, opts);
  if (!r) {
    const p = picks[0], bench = b.bench.filter((m) => m.hpFraction > 0);
    if (picks.length !== 1 || !bench.length || !fallsBefore(p) || own.get(p.attackerUid)!.to !== undefined || opts.canSwitch === false || b.player[0].trapped) return picks;
    const top = entries({ ...b, player: [], bench }, dmg, eff, opts.games, opts.bench, opts.ms)[0], send = bench.find((m) => m.uid === top?.uid)?.name;
    return send ? [{ ...p, stay: { games: opts.games ?? L.lookGames, send } } as MovePick] : picks;
  }
  const i = picks.findIndex((p) => p.attackerUid === r.uid), old = own.get(r.uid)!;
  const next = withAction(b, picks[i], r.action, dmg, eff);
  if (!next || "catchStep" in next) return picks;
  const instead = old.move?.name ?? b.bench.find((m) => m.uid === old.to)?.name ?? tx("ficar em campo");
  const aim = r.action.move && r.action.move.id === old.move?.id ? b.enemy.find((f) => f.uid === old.target)?.name : undefined;
  return picks.map((p, k) => (k === i ? { ...next, look: { games: r.games, instead, ...(aim ? { aim } : {}), ko: r.ko, nowKo: r.nowKo, team: r.team, nowTeam: r.nowTeam } } : p));
}

/** Marca o segundo de dois golpes no mesmo alvo: ele cobre um erro do primeiro ou acerta o outro inimigo. */
export function withCover(b: BattleSnap, picks: MovePick[], dmg: DmgFn): MovePick[] {
  if (picks.length !== 2 || b.enemy.length !== 2) return picks;
  const aims = picks.map((p) => {
    const me = b.player.find((m) => m.uid === p.attackerUid), a = me && actionOf(p, me);
    return a?.move && a.move.category !== 2 && !a.move.spread && a.move.drawback !== "delay" && "verdict" in p && !p.spent && a.target === p.targetUid ? { me: me!, move: a.move, p } : null;
  });
  const [x, y] = aims;
  if (!x || !y || x.p.targetUid !== y.p.targetUid) return picks;
  const before = x.move.priority !== y.move.priority ? x.move.priority > y.move.priority : faster(x.me, y.me, b);
  const [first, second] = before ? [x, y] : [y, x], other = b.enemy.find((f) => f.uid !== x.p.targetUid)!;
  if (first.p.koChance < 0.05) return picks;
  const pct = Math.round(Math.min(1, (dmg(second.me, other, second.move) * (second.move.hits ?? 1)) / Math.max(1, currentHpOf(other))) * 100);
  return picks.map((p) => (p === second.p ? { ...second.p, cover: { by: first.me.name, into: other.name, pct } } : p));
}

const STELLAR = 19;

/**
 * Tera (calculateStabMultiplier): golpe do tipo Tera ganha +0,5 de STAB (2× se já era do tipo), e na defesa o tipo vira só o Tera.
 * Sugere quando a chance de vencer sobe 15 pontos ou mais.
 */
function teraFor(me: MonSnap, now: Opt, b: BattleSnap, dmg: DmgFn, spare: Set<number>): TeraPlay | null {
  const tt = me.teraType;
  if (tt === null || tt === undefined || tt === STELLAR || me.terastallized) return null;
  const off = (m: MoveSnap) => (m.type !== tt ? 1 : me.types.includes(tt) ? 2 / 1.5 : 1.5);
  const def = (m: MoveSnap) => { const before = typeEff(m.type, me.types); return before > 0 ? typeEff(m.type, [tt]) / before : 1; };
  const dmgT: DmgFn = (a, t, m) => dmg(a, t, m) * (a.uid === me.uid ? off(m) : t.uid === me.uid ? def(m) : 1);
  const tm = { ...me, types: [tt], terastallized: true };
  const bt = { ...b, player: b.player.map((p) => (p.uid === me.uid ? tm : p)) };
  const inc = incoming(tm, bt, dmgT);
  const { best } = bestFor(tm, bt, dmgT, inc, undefined, spare);
  if (!best || best.win < now.win + 0.15) return null;
  return { type: tt, moveName: best.move.name, targetName: best.target.name, win: best.win, nowWin: now.win };
}

/** Nocaute tido como certo ao combinar os dois golpes. */
const SURE_KO = 0.9;

/** Quem do time age antes: prioridade do golpe, depois velocidade. */
const actsBefore = (x: Opt, y: Opt, b: BattleSnap) => (x.move.priority !== y.move.priority ? x.move.priority > y.move.priority : !faster(y.me, x.me, b));

/** Chance de um alvo cair neste turno com os golpes que o miram (dano somado, rolagem e precisão). */
function turnKo(target: MonSnap, hits: { d: number; acc: number }[]): number {
  const hp = Math.max(1, Math.round(hpGoal(target))), sturdy = !shielded(target) && blocksFirstKo(target);
  let p = 0;
  const n = hits.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let pm = 1, d = 0, used = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) { pm *= hits[i].acc; d += hits[i].d; used++; } else pm *= 1 - hits[i].acc;
    }
    if (pm > 0) p += pm * koByUses(d, hp, { crit: true, sturdy: sturdy && used === 1 })[0];
  }
  return p;
}

type FoeLine = { foe: MonSnap; prio: number; ko: Map<number, number> };

/** Cada inimigo no turno: a prioridade do golpe mais provável e a chance de derrubar cada um dos seus. */
function foeLines(b: BattleSnap, dmg: DmgFn): FoeLine[] {
  return b.enemy.map((foe) => {
    const opts = turnsLost(foe) > 0 ? [] : foeOptions(foe, b, dmg);
    const ko = new Map(b.player.map((p) => {
      const hp = Math.max(1, Math.round(currentHpOf(p))), sturdy = blocksFirstKo(p);
      return [p.uid, opts.reduce((a, o) => {
        if (o.move.category === 2 || (o.targetUid !== null && o.targetUid !== p.uid)) return a;
        const d = dmg(foe, p, o.move) * (o.move.hits ?? 1);
        return d > 0 ? a + o.p * hitChance(foe, p, o.move) * paraMult(foe) * koByUses(d, hp, { crit: true, sturdy })[0] : a;
      }, 0)] as const;
    }));
    return { foe, prio: opts.length ? opts.reduce((a, o) => (o.p > a.p ? o : a)).move.priority : 0, ko };
  });
}

/**
 * Nota de um par de golpes na dupla, jogando o turno na ordem em que cada um age: quem cai antes não ataca, e o golpe
 * de alvo único em quem já caiu vai para o outro inimigo (redirectMoves do jogo). Soma nocautes, dano que sobra,
 * a corrida de cada um e desconta quem do time cai neste turno.
 */
function pairScore(x: Opt, y: Opt, xs: Opt[], ys: Opt[], b: BattleSnap, lines: FoeLine[]): number {
  const up = new Map([...b.player, ...b.enemy].map((m) => [m.uid, 1]));
  const hits = new Map(b.enemy.map((f) => [f.uid, [] as { d: number; acc: number }[]]));
  const later = new Map(b.enemy.map((f) => [f.uid, 0]));
  let score = -allyCost(x.ally) - allyCost(y.ally);
  const mine = (o: Opt, opts: Opt[]) => {
    const alive = up.get(o.me.uid)!, there = up.get(o.target.uid)!;
    const other = opts.find((q) => q.move === o.move && q.target.uid !== o.target.uid);
    const land = (q: Opt, p: number) => {
      // Dormindo ou carregando, o golpe não sai agora: conta só como dano futuro.
      if (turnsLost(o.me) > 0 || o.move.drawback === "charge" || o.move.drawback === "delay") later.set(q.target.uid, later.get(q.target.uid)! + q.d * q.acc * p);
      else hits.get(q.target.uid)!.push({ d: q.d, acc: q.acc * p });
    };
    land(o, alive);
    if (other) land(other, alive * (o.move.spread ? 1 : 1 - there));
    for (const f of b.enemy) if (!shielded(f)) up.set(f.uid, 1 - turnKo(f, hits.get(f.uid)!));
    if (o.ally) up.set(o.ally.uid, up.get(o.ally.uid)! * (1 - o.ally.ko * alive));
    // Mirar em quem já vai ter caído só serve sem outra opção.
    if (!o.move.spread && 1 - there >= SURE_KO) score -= 1;
    score += T.pairWin * (there * o.win + (1 - there) * (other?.win ?? 0));
  };
  const turn = [
    { m: x.me, prio: x.move.priority, go: () => mine(x, xs) }, { m: y.me, prio: y.move.priority, go: () => mine(y, ys) },
    ...lines.map((l) => ({ m: l.foe, prio: l.prio, go: () => { for (const p of b.player) up.set(p.uid, up.get(p.uid)! * (1 - up.get(l.foe.uid)! * (l.ko.get(p.uid) ?? 0))); } })),
  ].sort((p, q) => q.prio - p.prio || (faster(p.m, q.m, b) ? -1 : faster(q.m, p.m, b) ? 1 : 0));
  for (const t of turn) t.go();
  for (const f of b.enemy) {
    const hs = hits.get(f.uid)!, ko = turnKo(f, hs);
    const frac = Math.min(1, (hs.reduce((a, h) => a + h.d * h.acc, 0) + later.get(f.uid)!) / Math.max(1, currentHpOf(f)));
    score += ko + T.pairFrac * (1 - ko) * frac;
  }
  for (const p of b.player) score -= T.pairDown * (1 - up.get(p.uid)!);
  return score;
}

/** Os dois golpes juntos (no alvo, de espalhamento ou desviados de quem já caiu) não derrubam um poupado, contando crítico. */
function pairSpares(x: Opt, y: Opt, b: BattleSnap, dmg: DmgFn, spare: Set<number>): boolean {
  const [first, second] = actsBefore(x, y, b) ? [x, y] : [y, x];
  const strays = !second.move.spread && first.ko1 > 0.05 && !shielded(second.target)
    && (first.target.uid === second.target.uid || !!first.move.spread);
  return b.enemy.every((f) => {
    if (!spare.has(f.uid)) return true;
    const d = [x, y].reduce((a, o) => a + (o.target.uid === f.uid ? o.d : o.move.spread || (o === second && strays) ? dmg(o.me, f, o.move) * (o.move.hits ?? 1) : 0), 0);
    // Margem para crítico menor que 1,5×: enfraquecer bem vale um risco pequeno de derrubar.
    return d * 1.2 < currentHpOf(f);
  });
}

/**
 * Dupla com alguém a capturar: quem não pode cair. A bola só vale com um inimigo em campo, então,
 * se os dois valem captura, fica o shiny, depois o de mais valor; empate vai para o mais raro no bioma e depois o mais fácil de pegar.
 */
export function catchKeep(b: BattleSnap, catchUids: Set<number>, catchCtx?: CatchCtx): Set<number> {
  if (b.enemy.length < 2) return new Set();
  const wanted = b.enemy.filter((f) => catchUids.has(f.uid) && (f.catchable !== false || !!f.catchLater) && !shielded(f));
  if (wanted.length < b.enemy.length) return new Set(wanted.map((f) => f.uid));
  const v = (f: MonSnap) => catchCtx?.value?.[f.uid] ?? 0;
  const rare = (f: MonSnap) => f.rarityPct ?? 100;
  const keep = [...wanted].sort((x, y) => Number(y.shiny) - Number(x.shiny) || v(y) - v(x) || rare(x) - rare(y) || (y.catchRate ?? 0) - (x.catchRate ?? 0))[0];
  return new Set([keep.uid]);
}

function bestPair(a: { opts: Opt[] }, c: { opts: Opt[] }, b: BattleSnap, dmg: DmgFn, spare: Set<number>, lines: FoeLine[]): { a: Opt; b: Opt; score: number } | null {
  let best: { a: Opt; b: Opt; score: number } | null = null;
  for (const x of a.opts) for (const y of c.opts) {
    if (!pairSpares(x, y, b, dmg, spare)) continue;
    const score = pairScore(x, y, a.opts, c.opts, b, lines);
    if (!best || score > best.score) best = { a: x, b: y, score };
  }
  return best;
}

function riskFor(p: MonSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn): Risk {
  let byType: Risk["byType"] = null;
  let byMove: Risk["byMove"] = null;
  let total = 0;
  for (const foe of b.enemy) {
    for (const t of foe.types) {
      const mult = eff(p, t, foe);
      if (!byType || mult > byType.mult) byType = { type: t, mult };
    }
    let foeBest = 0;
    for (const m of foeMoves(foe)) {
      const p2 = pct(dmg(foe, p, m) * (m.hits ?? 1), p);
      foeBest = Math.max(foeBest, p2);
      if (!byMove || p2 > byMove.pct) byMove = { name: m.name, mult: eff(p, m.type, foe), pct: p2, type: m.type, estimated: m.id === -1 };
    }
    total += foeBest;
  }
  return { uid: p.uid, byType, byMove, total: b.enemy.length > 1 ? Math.min(100, total) : null };
}

export function threats(b: BattleSnap, dmg: DmgFn): Threat[] {
  const out: Threat[] = [];
  for (const foe of b.enemy) {
    const moves = foeMoves(foe);
    const pred = predictFoe(foe, b, dmg);
    if (!pred) continue;
    const top: Threat = { foeUid: foe.uid, moveName: pred.move.name, type: pred.move.type, estimated: pred.move.id === -1, targetUid: pred.targetUid, pct: pred.pct, chance: pred.p, tank: null };
    // Quem do banco aguenta o pior que esse inimigo tem, não só o golpe do topo.
    for (const bm of b.bench) {
      const v = Math.max(...moves.map((m) => pct(dmg(foe, bm, m) * (m.hits ?? 1), bm)));
      if (bm.hpFraction * 100 > v && v < top.pct && (!top.tank || v < top.tank.pct)) top.tank = { uid: bm.uid, name: bm.name, pct: v };
    }
    out.push(top);
  }
  return out;
}

export function risks(b: BattleSnap, dmg: DmgFn, eff: EffFn): Risk[] {
  return [...b.player, ...b.bench].map((p) => riskFor(p, b, dmg, eff));
}
