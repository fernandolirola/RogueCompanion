import { blocksFirstKo } from "./ability-warn";
import { BALL_MULTIPLIERS, catchChance } from "./catch";
import { averagedStats, effectiveStat } from "./damage";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

export type DmgFn = (attacker: MonSnap, target: MonSnap, move: MoveSnap) => number;
export type EffFn = (def: MonSnap, type: number, atk: MonSnap) => number;
export type CatchCtx = { balls: number[]; dexCount: number; charm?: number; daily?: boolean; fresh?: boolean };

/** text: rótulo curto no cartão; tip: explicação completa na dica. */
export type Plan = { moveName: string; kind: "boost" | "status" | "heal"; text: string; tip: string };

/**
 * Troca sugerida, de um motor só.
 * race: o ativo perde a corrida de nocaute e este vence, mesmo levando o golpe de entrada.
 * tank: o ativo cai neste turno e ninguém vence; este aguenta bem mais.
 * faster: o ativo vence, mas este termina a luta pelo menos 1 turno antes (só opção, não a jogada).
 */
export type SwitchPlay = {
  kind: "race" | "tank" | "faster"; uid: number; name: string; moveName: string | null; targetName: string;
  turns: number; now: number; win: number; nowWin: number; takes: number; mineTakes: number; survives: number | null;
};

/** Resultado da corrida de nocaute para a jogada sugerida; a interface só desenha isto. */
export type Verdict = {
  /** Faixa de HP% que o golpe tira (rolagem 85-100%). */
  range: [number, number];
  /** always: nocauteia em qualquer rolagem; maybe: depende da rolagem. Sem acerto contado. null num chefe com escudo. */
  koNow: "always" | "maybe" | null;
  /** Chance de acertar (precisão, estágios e habilidades). */
  hit: number;
  /** Chance de nocautear no primeiro uso pela rolagem, sem contar erro. */
  koRoll: number;
  /** Usos até o marco (nocaute ou próximo escudo): melhor e pior rolagem. */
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
  /** Seu Pokémon está paralisado: perde 1 turno em 4. */
  para: boolean;
};

export type MovePick =
  | { attackerUid: number; moveName: string; targetUid: number; targetName: string; effectiveness: number; damagePct: number; kos: boolean; actsFirst: boolean; variable: boolean;
      koChance: number; turns: number; hits?: number; drawback?: MoveSnap["drawback"]; verdict: Verdict;
      ppLeft?: number; alt?: { moveName: string; targetName: string; damagePct: number }; plan?: Plan; switch?: SwitchPlay }
  | { attackerUid: number; none: true; plan?: Plan; switch?: SwitchPlay }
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
  /** Chance de capturar dentro do horizonte do plano. */
  planPct?: number;
  /** step "switch": quem entra para capturar. */
  switchTo?: { uid: number; name: string } | null;
};

/** estimated: o golpe que deu o pior caso é um palpite (inimigo ainda sem os 4 golpes vistos). total: soma dos inimigos na dupla. */
export type Risk = { uid: number; byType: { type: number; mult: number } | null; byMove: { name: string; mult: number; pct: number; type: number; estimated?: boolean } | null; total: number | null };

/** Golpe mais perigoso de cada inimigo e quem do banco aguenta melhor esse golpe. */
export type Threat = { foeUid: number; moveName: string; type: number; estimated: boolean; targetUid: number; pct: number; tank: { uid: number; name: string; pct: number } | null };

const MIN_ROLL = 0.85;
const CRIT = 1 / 24;
const ROLLS = Array.from({ length: 16 }, (_, i) => (85 + i) / 100);
/** Usos simulados exatamente; acima disso a média basta. */
const MAX_USES = 6;
const HORIZON = 6;

const damaging = (m: MoveSnap) => m.category !== 2;
const GUESS_POWER = 80;

/**
 * Golpes do inimigo para a conta de risco. Com o conjunto completo, só os golpes dele.
 * Sem os 4 vistos, os vistos mais um STAB de 80 de poder por tipo, porque o golpe mais forte pode ainda não ter aparecido.
 */
function foeMoves(foe: MonSnap): MoveSnap[] {
  const seen = foe.moves.filter(damaging);
  if (foe.movesComplete !== false && seen.length) return seen;
  const phys = (foe.baseStats[1] ?? 0) >= (foe.baseStats[3] ?? 0);
  const guesses = foe.types.map((t): MoveSnap => ({ id: -1, name: "", type: t, power: GUESS_POWER, accuracy: 100, category: phys ? 0 : 1, priority: 0 }));
  return [...seen, ...guesses];
}

function maxHpOf(m: MonSnap): number {
  return Number.isFinite(m.maxHp) && m.maxHp > 0 ? m.maxHp : averagedStats(m.baseStats, m.level)[0] ?? 1;
}

function currentHpOf(m: MonSnap): number {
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
function hitChance(me: MonSnap, target: MonSnap, m: MoveSnap): number {
  if (m.accuracy < 0) return 1;
  if (me.abilityName === "No Guard" || target.abilityName === "No Guard") return 1;
  const st = (me.statStages[5] ?? 0) - (target.statStages[6] ?? 0);
  const ab = me.abilityName === "Compound Eyes" ? 1.3 : me.abilityName === "Hustle" && m.category === 0 ? 0.8 : 1;
  return Math.min(1, (m.accuracy / 100) * stageMult(st) * ab);
}

type KoOpts = { sturdy?: boolean; crit?: boolean; focus?: number };
const koMemo = new Map<string, number[]>();

/**
 * Chance de ter derrubado hp depois de k usos, cada um com dano máximo d e rolagem 85-100%.
 * crit: 1 em 24 usos sai ×1,5. sturdy: o primeiro uso nunca derruba (Sturdy, disfarce). focus: chance de Focus Band segurar com 1 HP.
 */
function koByUses(d: number, hp: number, o: KoOpts | boolean = {}): number[] {
  const opts: KoOpts = typeof o === "boolean" ? { sturdy: o } : o;
  const key = `${Math.round(d)}|${hp}|${opts.sturdy ? 1 : 0}|${opts.crit ? 1 : 0}|${opts.focus ?? 0}`;
  const hit = koMemo.get(key);
  if (hit) return hit;
  const outs: [number, number][] = [];
  for (const r of ROLLS) {
    if (opts.crit) { outs.push([Math.floor(d * r), (1 - CRIT) / ROLLS.length]); outs.push([Math.floor(d * r * 1.5), CRIT / ROLLS.length]); }
    else outs.push([Math.floor(d * r), 1 / ROLLS.length]);
  }
  let out: number[] = [];
  let dist = new Map<number, number>([[0, 1]]);
  for (let k = 1; k <= MAX_USES; k++) {
    const next = new Map<number, number>();
    for (const [sum, p] of dist) for (const [v0, w] of outs) {
      const v = Math.min(hp, sum + v0);
      next.set(v, (next.get(v) ?? 0) + p * w);
    }
    dist = next;
    out.push(dist.get(hp) ?? 0);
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

/** P(derrubado até o uso k) para k além do simulado: média de rolagem. */
const koAt = (ko: number[], k: number, d: number, hp: number) =>
  k <= 0 ? 0 : k <= ko.length ? ko[k - 1] : d * 0.925 * k >= hp ? 1 : 0;

const binom = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

/** P(derrubado até o turno t), com erros e com os turnos perdidos por carga, recarga ou autonocaute. */
function downByTurn(ko: number[], d: number, hp: number, acc: number, drawback?: MoveSnap["drawback"], skip = 0): number[] {
  const out: number[] = [];
  for (let t = 1; t <= HORIZON; t++) {
    const tt = Math.max(0, t - skip);
    const uses = drawback === "charge" ? Math.floor(tt / 2) : drawback === "recharge" ? Math.ceil(tt / 2) : drawback === "selfKo" ? Math.min(1, tt) : tt;
    let p = 0;
    for (let j = 1; j <= uses; j++) p += binom(uses, j) * acc ** j * (1 - acc) ** (uses - j) * koAt(ko, j, d, hp);
    out.push(Math.min(1, p));
  }
  return out;
}

/** Usos até o marco pela melhor e pior rolagem, sem contar erros. */
function usesRange(ko: number[], d: number, hp: number): [number, number] | null {
  if (d <= 0) return null;
  const first = ko.findIndex((p) => p > 0), sure = ko.findIndex((p) => p >= 0.999);
  return [first >= 0 ? first + 1 : Math.ceil(hp / d), sure >= 0 ? sure + 1 : Math.ceil(hp / (d * MIN_ROLL))];
}

/** Usos esperados até o marco, sem contar erros. */
function expectedUses(ko: number[], d: number, hp: number): number {
  if (d <= 0) return Infinity;
  if (hp / (d * MIN_ROLL) > MAX_USES) return hp / (d * 0.925) + 0.5;
  let uses = 1;
  for (const p of ko) uses += 1 - p;
  return uses;
}

const paraMult = (m: MonSnap) => (m.statusEffect === 3 ? 0.75 : 1);

/**
 * Turnos que o Pokémon ainda perde: sono pelo contador do jogo quando liberado (senão a média, 2), congelado ~2 (degela 1 em 5 por turno, ou ao levar fogo).
 * Early Bird acorda na metade do tempo.
 */
export function turnsLost(m: MonSnap): number {
  if (m.statusEffect === 4) {
    if (m.abilityName === "Comatose") return 0;
    const n = m.sleepTurns ?? 2;
    return m.abilityName === "Early Bird" ? Math.ceil(n / 2) : n;
  }
  return m.statusEffect === 5 ? 2 : 0;
}

/** Ataque que chega em você: soma do pior golpe de cada inimigo (na dupla, os dois podem mirar em você). */
/**
 * Ataque que chega em você. Cada inimigo usa o golpe que a IA do jogo prefere (o de maior dano) no alvo onde ele rende mais;
 * na dupla, só conta quem deve mirar em você (ou golpe em área). Inclui crítico, Focus Band, Sturdy e o dano de fim de turno em você.
 */
type Incoming = { d: number; hp: number; acc: number; lost: number; sturdy: boolean; focus: number; down: number[]; theirs: number | null; estimated: boolean; foeFirst: boolean; prio: number; quick: number };

/** Golpe e alvo prováveis de um inimigo: o golpe de maior dano, no seu Pokémon em que ele tira mais % de HP. */
export function predictFoe(foe: MonSnap, b: BattleSnap, dmg: DmgFn): { move: MoveSnap; targetUid: number; pct: number } | null {
  let best: { move: MoveSnap; targetUid: number; pct: number } | null = null;
  for (const m of foeMoves(foe)) for (const p of b.player) {
    const v = (dmg(foe, p, m) * (m.hits ?? 1)) / maxHpOf(p) * 100;
    if (!best || v > best.pct) best = { move: m, targetUid: p.uid, pct: Math.min(100, Math.round(v)) };
  }
  return best;
}

function incoming(me: MonSnap, b: BattleSnap, dmg: DmgFn, hpOverride?: number): Incoming {
  const hp = Math.max(1, Math.round(hpOverride ?? currentHpOf(me)));
  const onField = b.player.some((p) => p.uid === me.uid);
  let d = 0, estimated = false, acc = 1, lost = Infinity, foeFirst = false, prio = -9, quick = 0;
  for (const foe of b.enemy) {
    // Na dupla, o inimigo que deve mirar no parceiro não conta, a não ser com golpe em área.
    const pred = onField && b.player.length > 1 ? predictFoe(foe, b, dmg) : null;
    let best: { d: number; m: MoveSnap } | null = null;
    for (const m of foeMoves(foe)) {
      if (pred && pred.targetUid !== me.uid && !m.spread) continue;
      const v = dmg(foe, me, m) * (m.hits ?? 1);
      if (!best || v > best.d) best = { d: v, m };
    }
    if (!best || best.d <= 0) continue;
    d += best.d;
    if (best.m.id === -1) estimated = true;
    acc = Math.min(acc, hitChance(foe, me, best.m) * paraMult(foe));
    lost = Math.min(lost, turnsLost(foe));
    prio = Math.max(prio, best.m.priority);
    quick = Math.max(quick, quickClaw(foe));
    if (faster(foe, me, b)) foeFirst = true;
  }
  const none = { hp, acc: 1, lost: 0, sturdy: false, focus: 0, theirs: null, estimated, foeFirst, prio: 0, quick: 0 };
  if (d <= 0) return { ...none, d: 0, down: Array(HORIZON).fill(0) };
  // Veneno, queimadura, areia e granizo também tiram de você a cada turno.
  d += residualFraction(me, b) * maxHpOf(me);
  const sturdy = hpOverride === undefined && blocksFirstKo(me);
  const bk = bulk(me, d, hp);
  const ko = koByUses(bk.d, Math.round(bk.goal), { sturdy, crit: true, focus: bk.focus });
  const range = usesRange(ko, bk.d, bk.goal);
  const L = Number.isFinite(lost) ? lost : 0;
  return { d, hp, acc, lost: L, sturdy, focus: bk.focus, down: downByTurn(ko, bk.d, bk.goal, acc, undefined, L), theirs: range ? range[0] : null, estimated, foeFirst, prio, quick };
}

/** Curva de queda sua com dano extra por turno (recuo do seu golpe). */
function incomingWith(inc: Incoming, me: MonSnap, extra: number): number[] {
  if (extra <= 0 || inc.d <= 0) return inc.down;
  const bk = bulk(me, inc.d + extra, inc.hp);
  const ko = koByUses(bk.d, Math.round(bk.goal), { sturdy: inc.sturdy, crit: true, focus: inc.focus });
  return downByTurn(ko, bk.d, bk.goal, inc.acc, undefined, inc.lost);
}

/** Chance de você derrubar antes de cair: soma, por turno, de terminar agora vezes ele ainda não ter terminado. */
function raceWin(mine: number[], theirs: number[], meFirst: boolean): number {
  let p = 0, prev = 0;
  for (let t = 0; t < HORIZON; t++) {
    const now = mine[t] - prev;
    prev = mine[t];
    const theyDone = meFirst ? (t > 0 ? theirs[t - 1] : 0) : theirs[t];
    p += now * (1 - theyDone);
  }
  // Luta que não termina no horizonte: meio a meio para quem ainda está de pé.
  p += (1 - mine[HORIZON - 1]) * (1 - theirs[HORIZON - 1]) * 0.5;
  return Math.max(0, Math.min(1, p));
}

type Opt = {
  me: MonSnap; move: MoveSnap; target: MonSnap; d: number; ko1: number; ko1raw: number; turns: number; expected: number;
  win: number; first: boolean; range: [number, number] | null; acc: number;
};

/**
 * Turnos esperados para derrubar, já com erros e com o custo de cada efeito colateral, e a chance de vencer a corrida.
 * Chefe com escudo: cada acerto quebra no máximo um escudo, então golpe de vários acertos pode quebrar mais de um por uso.
 */
function evaluate(me: MonSnap, target: MonSnap, move: MoveSnap, b: BattleSnap, dmg: DmgFn, inc: Incoming, scale = 1): Opt | null {
  const perHit = dmg(me, target, move) * scale;
  if (perHit <= 0) return null;
  const hits = move.hits ?? 1;
  const d = perHit * hits;
  // Seu status: paralisia perde 1 turno em 4; sono e congelamento perdem os próximos turnos.
  const acc = hitChance(me, target, move) * paraMult(me);
  const lost = turnsLost(me);
  const goal = Math.max(1, Math.round(hpGoal(target)));
  const sturdy = !shielded(target) && blocksFirstKo(target);
  // Marco do cartão (nocaute ou próximo escudo) e conta da luta inteira (passando por todos os escudos).
  const ko = koByUses(d, goal, { sturdy, crit: true });
  const seg = shielded(target) ? maxHpOf(target) / target.boss!.segments : Infinity;
  const fullD = shielded(target) ? hits * Math.min(perHit, seg) : d;
  const bk = bulk(target, fullD, Math.max(1, Math.round(currentHpOf(target))));
  const koFull = shielded(target) || bk.d !== fullD || bk.goal !== currentHpOf(target) || bk.focus
    ? koByUses(bk.d, Math.round(bk.goal), { sturdy, crit: true, focus: bk.focus }) : ko;
  const fullGoal = shielded(target) ? Math.round(bk.goal) : goal;
  const uses = expectedUses(koFull, bk.d, fullGoal);
  let turns = uses / acc + lost;
  let ko1 = lost > 0 ? 0 : koFull[0] * acc;
  switch (move.drawback) {
    case "charge": turns *= 2; ko1 = 0; break;
    case "recharge": turns += uses - 1 + 0.5; break;
    case "selfKo": turns += 5; break;
    case "selfDrop": turns += 0.3 * (uses - 1) + 0.2; break;
    case "recoil": turns += 0.15; break;
  }
  if (move.spread && b.enemy.length > 1) {
    const other = b.enemy.find((f) => f.uid !== target.uid);
    if (other) turns -= 0.35 * Math.min(1, (dmg(me, other, move) * scale * hits * 0.925) / Math.max(1, hpGoal(other)));
  }
  if (move.spread === "all") {
    const ally = b.player.find((p) => p.uid !== me.uid);
    if (ally) turns += 0.6 * Math.min(1, (dmg(me, ally, move) * hits * 0.925) / Math.max(1, currentHpOf(ally)));
  }
  // Ordem: prioridade decide; com a mesma, a velocidade. Quick Claw de um lado vira a ordem às vezes.
  const speedFirst = faster(me, target, b);
  const first = move.priority !== inc.prio && inc.d > 0 ? move.priority > inc.prio : move.priority !== 0 ? move.priority > 0 : speedFirst;
  const mine = downByTurn(koFull, bk.d, fullGoal, acc, move.drawback, lost);
  // Recuo: cerca de 1/3 do dano causado volta para você a cada uso.
  const theirDown = move.drawback === "recoil" ? incomingWith(inc, me, Math.min(d, currentHpOf(target)) / 3) : inc.down;
  const race = (f: boolean) => (inc.d > 0 ? raceWin(mine, theirDown, f) : mine[HORIZON - 1] > 0 ? 1 : 0.5);
  const flip = first ? inc.quick : quickClaw(me);
  const win = (1 - flip) * race(first) + flip * race(!first);
  return { me, move, target, d, ko1, ko1raw: ko[0], turns, expected: (d * acc) / maxHpOf(target), win, first, range: usesRange(ko, d, goal), acc };
}

const WEATHER_SPEED: Record<string, number[]> = { "Swift Swim": [2, 7], Chlorophyll: [1, 8], "Sand Rush": [3], "Slush Rush": [4, 5] };

/** Velocidade em campo: estágios, paralisia, Tailwind e habilidades de clima. Sem itens (Choice Scarf, Quick Claw). */
export function speedOf(m: MonSnap, b?: BattleSnap): number {
  let s = effectiveStat(m, 5) * (m.statusEffect === 3 ? 0.5 : 1);
  if (b?.tailwind && (b.enemy.some((f) => f.uid === m.uid) ? b.tailwind.enemy : b.tailwind.player)) s *= 2;
  if (b?.weather != null && WEATHER_SPEED[m.abilityName]?.includes(b.weather)) s *= 2;
  return Math.floor(s);
}

/** a age antes de b (sem prioridade); no Trick Room o mais lento vai primeiro. */
export const faster = (a: MonSnap, c: MonSnap, b: BattleSnap) => (b.trickRoom ? speedOf(a, b) < speedOf(c, b) : speedOf(a, b) > speedOf(c, b));

/** Vence a corrida primeiro; com chances parecidas, menos turnos, depois nocaute no primeiro uso e prioridade. */
const better = (x: Opt, y: Opt) => {
  const dw = Math.round(y.win * 20) - Math.round(x.win * 20);
  const dt = Math.round(x.turns * 20) - Math.round(y.turns * 20);
  return dw || dt || y.ko1 - x.ko1 || y.move.priority - x.move.priority || y.d - x.d;
};

function bestFor(me: MonSnap, b: BattleSnap, dmg: DmgFn, inc: Incoming, skip: Set<number> = new Set()): { opts: Opt[]; best: Opt | null } {
  const opts: Opt[] = [];
  for (const move of me.moves.filter((m) => damaging(m) && m.ppLeft !== 0)) {
    for (const target of b.enemy) {
      const o = evaluate(me, target, move, b, dmg, inc);
      if (o) opts.push(o);
    }
  }
  const pool = opts.filter((o) => !skip.has(o.target.uid));
  const best = [...(pool.length ? pool : opts)].sort(better)[0] ?? null;
  return { opts, best };
}

const STATUS_PT = ["", "envenenado", "envenenado gravemente", "paralisado", "dormindo", "congelado", "queimado"];
const BOOST_PT = ["HP", "Atk", "Def", "SpA", "SpD", "Spe", "Prec", "Esq"];
const STATUS_SHORT = ["", "envenena", "envenena", "paralisa", "faz dormir", "congela", "queima"];
const shortTurns = (t: number) => `${Math.max(1, Math.round(t))}t`;
const fmtTurns = (t: number) => { const n = Math.max(1, Math.round(t)); return `${n} ${n === 1 ? "turno" : "turnos"}`; };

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

/** Quanto vale o status neste alvo: sono sempre; paralisia se ele é mais rápido; queimadura se bate físico; veneno em luta longa. */
function statusValue(e: number, me: MonSnap, target: MonSnap, b: BattleSnap, best: Opt | null): number {
  const longFight = !best || best.turns >= 3;
  const physFoe = (target.baseStats[1] ?? 0) >= (target.baseStats[3] ?? 0) * 1.1;
  switch (e) {
    case 4: return 3;
    case 3: return faster(target, me, b) ? 2.5 : 1;
    case 6: return physFoe ? 2.2 : longFight ? 1 : 0.4;
    case 2: return longFight ? 2 : 0.6;
    case 1: return longFight ? 1.3 : 0.4;
    default: return 0;
  }
}

/** Golpe de status que rende mais que atacar agora: cura, melhora de atributo ou status no alvo. */
function planFor(me: MonSnap, best: Opt | null, b: BattleSnap, dmg: DmgFn, eff: EffFn, inc: Incoming): Plan | undefined {
  if (!inc.d) return undefined;
  const worst = pct(inc.d, me);
  const hpPct = me.hpFraction * 100;
  if (best && best.ko1 >= 0.9) return undefined;
  const status = me.moves.filter((m) => m.category === 2 && m.ppLeft !== 0);
  const heal = status.find((m) => m.heal);
  if (heal && hpPct <= 50 && worst < heal.heal! * 100) {
    return { moveName: heal.name, kind: "heal", text: `+${Math.round(heal.heal! * 100)}% HP`, tip: `Cura ${Math.round(heal.heal! * 100)}% e ele tira até ${worst}%` };
  }
  const hitsTaken = Math.floor((hpPct - 1) / Math.max(1, worst));
  const target0 = best?.target ?? b.enemy[0];
  if (best && hitsTaken >= 2 && target0?.abilityName !== "Unaware") {
    const stat = best.move.category === 0 ? 1 : 3;
    for (const m of status.filter((x) => x.boost?.stats.includes(stat))) {
      const cur = me.statStages[stat - 1] ?? 0;
      const up = Math.min(6, cur + m.boost!.stages);
      if (up === cur) continue;
      const atkMult = (x: number) => (x >= 0 ? (2 + x) / 2 : 2 / (2 - x));
      const after = evaluate(me, best.target, best.move, b, dmg, inc, atkMult(up) / atkMult(cur));
      if (after && after.turns + 1 < best.turns - 0.2 && hitsTaken >= Math.ceil(after.turns) + 1) {
        return { moveName: m.name, kind: "boost", text: `+${m.boost!.stages} ${BOOST_PT[stat]} → ${best.move.name} ×${Math.max(1, Math.ceil(after.turns - 0.05))}: ${shortTurns(after.turns + 1)} vs ${shortTurns(best.turns)}`,
          tip: `+${m.boost!.stages} ${BOOST_PT[stat]}, depois ${best.move.name} em ${fmtTurns(after.turns)}. Contando este turno: ${fmtTurns(after.turns + 1)}, contra ${fmtTurns(best.turns)} atacando já` };
      }
    }
  }
  const target = best?.target ?? b.enemy[0];
  if (target && (!best || best.turns >= 2.5) && hitsTaken >= 2) {
    const cands = status
      .filter((x) => x.inflict && statusLands(target, x, b) && eff(target, x.type, me) > 0 && hitChance(me, target, x) >= 0.75)
      .map((x) => ({ m: x, v: statusValue(x.inflict!, me, target, b, best) * hitChance(me, target, x) }))
      .filter((x) => x.v >= 1.2)
      .sort((x, y) => y.v - x.v);
    const m = cands[0]?.m;
    if (m) {
      const why = m.inflict === 4 ? "perde turnos" : m.inflict === 3 ? "fica mais lento que você e às vezes perde o turno" : m.inflict === 6 ? "perde HP todo turno e bate mais fraco no físico" : "perde HP todo turno numa luta longa";
      const helpsCatch = target.catchable !== false && (m.inflict === 4 || m.inflict === 3 || m.inflict === 5);
      return { moveName: m.name, kind: "status", text: `${STATUS_SHORT[m.inflict!] ?? ""}${best ? ` → ${best.move.name}` : ""}`, tip: `${target.name} fica ${STATUS_PT[m.inflict!]} e ${why}${helpsCatch ? "; também ajuda a capturar" : ""}` };
    }
  }
  return undefined;
}

/** Pior golpe de algum inimigo contra mon, em HP. */
function worstHit(mon: MonSnap, b: BattleSnap, dmg: DmgFn): number {
  let w = 0;
  for (const foe of b.enemy) for (const m of foeMoves(foe)) w = Math.max(w, dmg(foe, mon, m) * (m.hits ?? 1));
  return w;
}

/** Um motor de troca: vence a corrida, segura o golpe quando o ativo cai, ou só termina mais rápido. */
function switchFor(me: MonSnap, best: Opt | null, inc: Incoming, b: BattleSnap, dmg: DmgFn, used: Set<number>): SwitchPlay | undefined {
  const nowWin = best?.win ?? 0;
  const losing = nowWin < 0.35;
  if (!losing && (!best || best.turns < 2.5)) return undefined;
  const fallsNow = inc.down[0] >= 0.5;
  const mineTakes = pct(inc.d, me);
  let pick: (SwitchPlay & { score: number }) | undefined;
  for (const bm of b.bench) {
    if (used.has(bm.uid) || bm.hpFraction <= 0) continue;
    const entry = worstHit(bm, b, dmg);
    const after = currentHpOf(bm) - entry;
    if (after <= 0) continue;
    const solo = { ...b, player: [bm] };
    const bInc = incoming(bm, b, dmg, after);
    const r = bestFor(bm, solo, dmg, bInc).best;
    const takes = pct(entry, bm);
    const survives = entry > 0 ? Math.max(0, Math.floor((after - 1) / entry)) : null;
    if (losing && r && r.win >= 0.65 && r.win - nowWin >= 0.3) {
      const score = 10 + r.win * 5 - r.turns * 0.1;
      if (!pick || score > pick.score) pick = { kind: "race", uid: bm.uid, name: bm.name, moveName: r.move.name, targetName: r.target.name, turns: r.turns + 1, now: best?.turns ?? Infinity, win: r.win, nowWin, takes, mineTakes, survives, score };
    } else if (losing && fallsNow && takes <= mineTakes - 25 && (survives ?? 9) >= 1) {
      const score = 5 - takes / 100;
      if (!pick || score > pick.score) pick = { kind: "tank", uid: bm.uid, name: bm.name, moveName: r?.move.name ?? null, targetName: r?.target.name ?? b.enemy[0]?.name ?? "?", turns: r ? r.turns + 1 : Infinity, now: best?.turns ?? Infinity, win: r?.win ?? 0, nowWin, takes, mineTakes, survives, score };
    } else if (!losing && best && r && r.target.uid === best.target.uid && r.win >= 0.8 && r.turns + 1 <= best.turns - 1) {
      const score = 1 - (r.turns + 1) / 100;
      if (!pick || score > pick.score) pick = { kind: "faster", uid: bm.uid, name: bm.name, moveName: r.move.name, targetName: r.target.name, turns: r.turns + 1, now: best.turns, win: r.win, nowWin, takes, mineTakes, survives, score };
    }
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

/** Dano de fim de turno no alvo, em fração do HP máximo: veneno, queimadura, areia e granizo. */
export function residualFraction(m: MonSnap, b: BattleSnap): number {
  if (m.abilityName === "Magic Guard") return 0;
  let r = 0;
  if (m.statusEffect === 1 || m.statusEffect === 2) r += m.abilityName === "Poison Heal" ? 0 : 1 / 8;
  if (m.statusEffect === 6) r += 1 / 16;
  const immuneWx = m.abilityName === "Overcoat";
  if (b.weather === 3 && !immuneWx && !m.types.some((t) => t === 4 || t === 5 || t === 8) && !["Sand Veil", "Sand Rush", "Sand Force"].includes(m.abilityName)) r += 1 / 16;
  if (b.weather === 4 && !immuneWx && !m.types.includes(14) && !["Ice Body", "Snow Cloak"].includes(m.abilityName)) r += 1 / 16;
  return r;
}

/** Bola que você deve jogar: a mais barata que já chega a 70%, senão a de maior chance (a Master só quando nenhuma outra chega a 70%). */
function pickBall(foe: MonSnap, c: CatchCtx | undefined): { i: number; p: number } | null {
  if (!c) return null;
  const owned = BALL_MULTIPLIERS.map((mult, i) => ({ i, p: catchChance(foe, mult, c.dexCount, c.charm, c.daily, c.fresh) })).filter((x) => c.balls[x.i] > 0);
  const cheap = owned.find((x) => x.p >= 0.7);
  if (cheap) return cheap;
  if (c.balls[4] > 0) return { i: 4, p: 1 };
  return owned.reduce<{ i: number; p: number } | null>((a, x) => (!a || x.p > a.p ? x : a), null);
}

function bestBall(foe: MonSnap, c: CatchCtx | undefined): number | null {
  return pickBall(foe, c)?.p ?? null;
}

/** Próximo passo de um Pokémon para capturar: golpe que mais tira sem chance de nocaute (contando o dano de fim de turno), status que ajuda a bola, ou a bola. */
function catchPlan(me: MonSnap, foe: MonSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn, ctx: CatchCtx | undefined): CatchStep {
  const cur = currentHpOf(foe), max = maxHpOf(foe);
  const chip = residualFraction(foe, b) * max;
  const leaveOf = (d: number): [number, number] => [Math.max(0, Math.round(((cur - d) / max) * 100)), Math.max(0, Math.round(((cur - d * MIN_ROLL) / max) * 100))];
  const base = { targetUid: foe.uid, targetName: foe.name };
  const inc = incoming(me, b, dmg);
  const danger = inc.down[0] >= 0.5;
  const ballPct = bestBall(foe, ctx);
  const status = me.moves.filter((m) => m.category === 2 && m.ppLeft !== 0 && (m.inflict === 4 || m.inflict === 3) && statusLands(foe, m, b) && eff(foe, m.type, me) > 0 && hitChance(me, foe, m) >= 0.75)
    .sort((x, y) => (y.inflict === 4 ? 1 : 0) - (x.inflict === 4 ? 1 : 0));
  const ball = (tip: string): CatchStep => ({ ...base, step: "ball", moveName: null, leave: null, koChance: 0, tip, ballPct, danger });
  if (ballPct !== null && ballPct >= BALL_GOOD) return ball(`A melhor bola já tem ${Math.round(ballPct * 100)}%`);
  // Quem captura cai neste turno: melhor arriscar a bola do que perder o Pokémon enfraquecendo.
  if (danger && ballPct !== null && ballPct >= 0.3) return ball(`Você pode cair neste turno; a bola tem ${Math.round(ballPct * 100)}%`);
  if (foe.hpFraction <= LOW_HP) {
    const st = !foe.statusEffect ? status[0] : undefined;
    if (st) return { ...base, step: "status", moveName: st.name, leave: null, koChance: 0, tip: `${st.inflict === 4 ? "Sono" : "Paralisia"} aumenta a chance da bola`, ballPct, danger };
    return ball("HP baixo: hora da bola");
  }
  let safe: { m: MoveSnap; d: number } | null = null, risky: { m: MoveSnap; d: number; ko: number } | null = null;
  // O alvo precisa sobrar com mais que o dano de fim de turno, senão o veneno ou a areia derrubam.
  const room = cur - chip;
  for (const m of me.moves.filter((x) => damaging(x) && x.ppLeft !== 0)) {
    const d = dmg(me, foe, m) * (m.hits ?? 1);
    if (d <= 0) continue;
    if (FALSE_SWIPE.has(m.id)) {
      if (chip >= 1) continue;
      const d1 = Math.min(d, cur - 1); if (!safe || d1 > safe.d) safe = { m, d: d1 }; continue;
    }
    const hp = Math.max(1, Math.round(room));
    // Crítico (1 em 24, dano ×1,5) também nocauteia; só é seguro o golpe que nem crítico derruba.
    const ko = room <= 1 ? 1 : (1 - CRIT) * (d < room - 1 ? 0 : koByUses(d, hp)[0]) + CRIT * koByUses(d * 1.5, hp)[0];
    if (ko === 0) { if (!safe || d > safe.d) safe = { m, d }; continue; }
    if (!risky || ko < risky.ko) risky = { m, d, ko };
  }
  const chipTip = chip >= 1 ? " (já conta o dano de fim de turno)" : "";
  if (safe) return { ...base, step: "weaken", moveName: safe.m.name, leave: leaveOf(safe.d), koChance: 0, tip: `${safe.m.name} não nocauteia${FALSE_SWIPE.has(safe.m.id) ? " (sempre deixa 1 HP)" : ""}${chipTip}`, ballPct, danger };
  if (risky && risky.ko <= 0.05) return { ...base, step: "weaken", moveName: risky.m.name, leave: leaveOf(risky.d), koChance: risky.ko, tip: `${risky.m.name} só nocauteia com crítico (${Math.round(risky.ko * 100)}%)${chipTip}`, ballPct, danger };
  const st = !foe.statusEffect ? status[0] : undefined;
  if (st) return { ...base, step: "status", moveName: st.name, leave: null, koChance: 0, tip: "Todo golpe de dano pode nocautear; use status e jogue a bola", ballPct, danger };
  if (risky && risky.ko < 0.5 && !(ballPct !== null && ballPct >= 0.3)) return { ...base, step: "weaken", moveName: risky.m.name, leave: leaveOf(risky.d), koChance: risky.ko, tip: `Golpe mais fraco, ${Math.round(risky.ko * 100)}% de chance de nocautear${chipTip}`, ballPct, danger };
  return ball("Qualquer golpe pode nocautear: jogue a bola já");
}

/** Ordem de preferência dos passos de captura, para escolher quem age na dupla. */
const CATCH_RANK = (s: CatchStep) => (s.step === "ball" ? 4 : s.step === "weaken" && s.koChance === 0 ? 3 : s.step === "status" ? 2 : s.step === "weaken" ? 1 : 0);

/** Horizonte do planejador de captura, em turnos. */
export const CATCH_TURNS = 4;
const CATCH_H = CATCH_TURNS;
type CState = { hp: number; status: number };
type CAction = { kind: "weaken" | "status"; move: MoveSnap; label: string; ko: number; hit: number; next: CState; leave: [number, number] | null };

/**
 * Ações que preparam a bola a partir de um estado do alvo: golpe que não nocauteia (contando crítico e dano de fim de turno)
 * ou status que aumenta a chance (sono ×2,5, paralisia ×1,5).
 */
function catchActions(me: MonSnap, foe: MonSnap, st: CState, b: BattleSnap, dmg: DmgFn, eff: EffFn): CAction[] {
  const max = maxHpOf(foe);
  const chip = residualFraction({ ...foe, statusEffect: st.status }, b) * max;
  const room = st.hp - chip;
  const out: CAction[] = [];
  for (const m of me.moves.filter((x) => damaging(x) && x.ppLeft !== 0)) {
    const d = dmg(me, foe, m) * (m.hits ?? 1);
    if (d <= 0) continue;
    let ko: number;
    let lo: number;
    if (FALSE_SWIPE.has(m.id) && chip < 1) { ko = 0; lo = Math.min(d * MIN_ROLL, st.hp - 1); }
    else {
      const hp = Math.max(1, Math.round(room));
      ko = room <= 1 ? 1 : (1 - CRIT) * (d < room - 1 ? 0 : koByUses(d, hp)[0]) + CRIT * koByUses(d * 1.5, hp)[0];
      lo = d * MIN_ROLL;
    }
    if (ko > 0.05) continue;
    const acc = hitChance(me, foe, m);
    // Para a chance da bola conta a rolagem mais baixa (sobra mais HP), o lado pessimista.
    const left = Math.max(1, st.hp - lo * acc - chip);
    out.push({ kind: "weaken", move: m, label: m.name, ko, hit: acc, next: { hp: left, status: st.status }, leave: [Math.max(0, Math.round(((st.hp - d) / max) * 100)), Math.max(0, Math.round(((st.hp - lo) / max) * 100))] });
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

type CPlan = { score: number; p: number; first: CAction | null; seq: string; ball: { i: number; p: number } | null; turns: number; balls: number };

/**
 * Melhor sequência para um Pokémon que fica em campo: até 2 preparos e depois bolas até o horizonte.
 * Nota = chance de capturar − custo das bolas − dano levado por turno − risco de cair.
 */
function planCatchFor(me: MonSnap, foe: MonSnap, b: BattleSnap, dmg: DmgFn, eff: EffFn, ctx: CatchCtx, inc: Incoming, startTurns = 0, entryKo = 0): CPlan | null {
  const max = maxHpOf(foe);
  const chanceAt = (st: CState) => pickBall({ ...foe, hpFraction: st.hp / max, statusEffect: st.status }, ctx);
  const totalBalls = ctx.balls.reduce((a, x) => a + x, 0);
  if (!totalBalls) return null;
  const incPct = inc.d > 0 ? Math.min(100, (inc.d / Math.max(1, currentHpOf(me))) * 100) : 0;
  let best: CPlan | null = null;
  const consider = (pre: CAction[], end: CState) => {
    const ball = chanceAt(end);
    if (!ball) return;
    // Bola sai mesmo dormindo; golpes de preparo esperam o Pokémon acordar.
    const k = startTurns + pre.length + (pre.length ? turnsLost(me) : 0);
    const n = Math.min(CATCH_H - k, totalBalls);
    if (n <= 0) return;
    let ok = 1 - entryKo;
    for (const a of pre) ok *= (1 - a.ko);
    // Status que erra deixa o alvo como estava: a bola cai na chance sem ele.
    const hitAll = pre.reduce((a, x) => a * x.hit * paraMult(me), 1);
    const fallback = pre.some((x) => x.kind === "status" && x.hit < 1) ? (chanceAt({ ...end, status: 0 })?.p ?? ball.p) : ball.p;
    const pEff = hitAll * ball.p + (1 - hitAll) * fallback;
    const p = ok * (1 - (1 - pEff) ** n);
    let balls = 0;
    for (let i = 0; i < n; i++) balls += (1 - pEff) ** i;
    const turns = k + balls;
    const faint = inc.down[Math.min(HORIZON, Math.max(1, Math.ceil(turns))) - 1] ?? 0;
    // Cada turno custa um pouco mesmo sem dano (o alvo pode subir atributo, curar ou fugir).
    const score = p - 0.03 * balls - turns * (0.02 + 0.3 * incPct / 100) - 0.5 * faint;
    if (!best || score > best.score) {
      const seq = [...pre.map((a) => (a.kind === "weaken" ? "↓" : "Zz")), "●"].join(" → ");
      best = { score, p, first: pre[0] ?? null, seq, ball: chanceAt(end), turns, balls };
    }
  };
  const s0: CState = { hp: currentHpOf(foe), status: foe.statusEffect ?? 0 };
  consider([], s0);
  for (const a of catchActions(me, foe, s0, b, dmg, eff)) {
    consider([a], a.next);
    for (const a2 of catchActions(me, foe, a.next, b, dmg, eff)) {
      if (a2.kind === a.kind && a.kind === "status") continue;
      consider([a, a2], a2.next);
    }
  }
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
  for (const bm of b.bench) {
    const entry = worstHit(bm, b, dmg);
    const after = currentHpOf(bm) - entry;
    if (after <= 0) continue;
    const plan = planCatchFor(bm, foe, { ...b, player: [bm] }, dmg, eff, ctx, incoming(bm, b, dmg, after), 1);
    if (plan && plan.first && plan.score > pick.plan.score + 0.05) pick = { actor: pick.actor, plan, switchTo: bm };
  }
  const { plan, switchTo, actor } = pick;
  const pct0 = Math.round(plan.p * 100);
  const ballName = plan.ball ? ["Poké", "Great", "Ultra", "Rogue", "Master"][plan.ball.i] : "";
  const common = { ...base, ballPct: plan.ball?.p ?? null, ball: plan.ball?.i ?? null, seq: plan.seq, planPct: plan.p, danger: false };
  const tipEnd = `${plan.seq.replace(/●/, `${ballName} Ball`)}: ${pct0}% em ${CATCH_H} turnos, ~${Math.max(1, Math.round(plan.balls * 10) / 10)} bola(s)`;
  if (switchTo) {
    return { actor, step: { ...common, step: "switch", moveName: plan.first?.label ?? null, leave: null, koChance: 0, switchTo: { uid: switchTo.uid, name: switchTo.name }, tip: `Troque para ${switchTo.name}, que prepara melhor ou apanha menos. Depois ${tipEnd}` } };
  }
  const f = plan.first;
  if (!f) return { actor, step: { ...common, step: "ball", moveName: null, leave: null, koChance: 0, tip: `Bola já. ${tipEnd}` } };
  return { actor, step: { ...common, step: f.kind, moveName: f.label, leave: f.leave, koChance: f.ko, tip: `${f.label} primeiro. ${tipEnd}` } };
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
      catchStep: me === lead.me ? s : { ...s, step: "hold", moveName: null, leave: null, koChance: 0, tip: "Na captura, só um ataca; este espera ou usa golpe sem dano" },
    }));
  }
  // Na dupla, quem age depois não mira num alvo que o parceiro mais rápido quase certamente derruba.
  const order = [...b.player].sort((x, y) => (faster(x, y, b) ? -1 : faster(y, x, b) ? 1 : 0));
  const doomed = new Set<number>();
  const usedBench = new Set<number>();
  const out = new Map<number, MovePick>();
  for (const me of order) {
    const inc = incoming(me, b, dmg);
    const { opts, best } = bestFor(me, b, dmg, inc, doomed);
    const plan = planFor(me, best, b, dmg, eff, inc);
    const sw = switchFor(me, best, inc, b, dmg, usedBench);
    if (!best) { out.set(me.uid, { attackerUid: me.uid, none: true, plan, switch: sw }); continue; }
    if (best.ko1 >= 0.9 && b.enemy.length > 1) doomed.add(best.target.uid);
    const alt = [...opts].sort((x, y) => y.expected - x.expected).find((o) => o.move.id !== best.move.id);
    out.set(me.uid, {
      attackerUid: me.uid, moveName: best.move.name, targetUid: best.target.uid, targetName: best.target.name,
      effectiveness: eff(best.target, best.move.type, me), damagePct: pct(best.d, best.target), kos: best.ko1 > 0 && !shielded(best.target),
      koChance: best.ko1, turns: best.turns, hits: best.move.hits, drawback: best.move.drawback, actsFirst: best.first, variable: !!best.move.variable,
      verdict: verdictOf(best, inc),
      ppLeft: best.move.ppLeft, alt: alt ? { moveName: alt.move.name, targetName: alt.target.name, damagePct: pct(alt.d, alt.target) } : undefined,
      plan, switch: sw,
    });
  }
  return b.player.map((me) => out.get(me.uid)!);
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
    // Mesmo palpite que a corrida usa: golpe e alvo onde o inimigo tira mais % de HP.
    const pred = predictFoe(foe, b, dmg);
    if (!pred) continue;
    const top: Threat = { foeUid: foe.uid, moveName: pred.move.name, type: pred.move.type, estimated: pred.move.id === -1, targetUid: pred.targetUid, pct: pred.pct, tank: null };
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
