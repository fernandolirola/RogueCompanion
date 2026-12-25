// Simulação à frente: joga a luta várias vezes a partir de agora com cada ação possível e aponta a que termina melhor.
// Usa só o que o painel já sabe: o banco do inimigo não entra na conta.
import { CHAINED, abilitiesOf, chainAfter, critChance, damageFor, effectiveStat } from "./damage";
import { drawMoves } from "./move-pool";
import { PARA_LOST, currentHpOf, foeMoves, foeOptions, maxHpOf, shieldHit, speedOf, statusLands, works, type DmgFn, type EffFn } from "./recommend";
import { typeEff } from "./type-chart";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

/**
 * Pesos da simulação à frente. lookMargin e lookSwitch: ganho mínimo para trocar a jogada e para trocar de Pokémon; lookTeam: HP do time no fim;
 * alive: quanto vale estar de pé, sem contar o HP; boost: atributo que continua contra os próximos do treinador; smart: o resto da partida usa prioridade e cura.
 */
export const L = { lookGames: 48, lookTurns: 16, lookMargin: 0, lookTeam: 2.5, lookSwitch: 0.1, lookSure: 2, foeLeft: 0.5, alive: 0.4, boost: 0.08, ail: 0, smart: 1, entry: 1, guess: 88, cover: 0.6, known: 1, field: 1, bail: 1, pool: 1, tm: 0.3 };
/** Armadilhas de entrada: golpe que põe cada uma e o máximo de camadas. */
export const TRAPS: Record<number, string> = { 446: "STEALTH_ROCK", 191: "SPIKES", 390: "TOXIC_SPIKES", 564: "STICKY_WEB", 830: "STEALTH_ROCK", 845: "SPIKES" };
export const LAYERS: Record<string, number> = { STEALTH_ROCK: 1, SPIKES: 3, TOXIC_SPIKES: 2, STICKY_WEB: 1 };
/** Protect e Detect; Roar e Whirlwind; Dragon Tail e Circle Throw; Rapid Spin e Mortal Spin; o que atravessa Protect. */
export const GUARDS = [182, 197], ROARS = [46, 18];
const TAILS = [525, 509], SPINS = [229, 866], DEFOG = 432, HAZE = 114, CLEAR_SMOG = 499, TIDY = 882, PIERCE = [364, 593, 621, 566, 467, 910, 887, 248, 353, 174];
/** Quanto cada tipo aparece como cobertura nos times inimigos do jogo. */
const COVER = [199, 103, 22, 33, 61, 49, 39, 19, 56, 54, 45, 32, 56, 32, 48, 21, 72, 58];

export const rng = (seed: number) => { let x = (seed * 2654435761) >>> 0; return () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const has = (m: MonSnap, a: string) => abilitiesOf(m).includes(a);

export type Mon = MonSnap & { skip?: number; charge?: { move: MoveSnap; t: number } | null; flinch?: boolean; acted?: boolean; tox?: number; last?: number; superHit?: boolean; unseen?: number; drawn?: boolean; repeat?: number; repeatAt?: number; /** Turno do último Protect que funcionou e quantos seguidos. */ guardAt?: number; guards?: number };
export type Action = { move?: MoveSnap; target?: number; to?: number };
type Side = "me" | "foe";
const count = (m: MonSnap, id: string) => (m.items ?? []).filter((i) => i.id === id).reduce((a, i) => a + i.count, 0);
/** Gasta uma baga. */
const eat = (m: Mon, i: number) => { m.items = m.items!.map((x, k) => (k === i ? { ...x, count: x.count - 1 } : x)).filter((x) => x.count > 0); };
const bump = (m: Mon, k: number, n: number) => { m.statStages[k - 1] = Math.max(-6, Math.min(6, m.statStages[k - 1] + n * sign(m))); };
/** Atributo baixado pelo inimigo: Clear Body segura, Defiant e Competitive respondem. */
const lowered = (m: Mon) => { if (has(m, "Defiant")) bump(m, 1, 2); if (has(m, "Competitive")) bump(m, 3, 2); };
const st2x = (x: number) => (x >= 0 ? (2 + x) / 2 : 2 / (2 - x));
/** Fly, Dig, Dive, Bounce, Shadow Force e Phantom Force: fora de alcance no turno de carga. */
const HIDES = [19, 91, 291, 340, 467, 566];
/** Eruption, Water Spout, Dragon Energy, Flail, Reversal, Brine, Hard Press, Crush Grip, Wring Out, False Swipe e parecidos. */
const HPMOVES = new Set([284, 323, 748, 820, 175, 179, 362, 378, 462, 912, 206, 610, 283, 484, 535, 515]);
const SOLID = ["Clear Body", "White Smoke", "Full Metal Body"];
export type State = {
  me: Mon[]; foe: Mon[]; n: number; trainer: boolean; turn: number; base: BattleSnap; eff: EffFn;
  /** Dano do jogo dividido pelo estimado no começo, por atacante, alvo e golpe. */
  fix: Map<string, number>;
  screens: { side: "player" | "enemy"; tag: string; t: number }[]; wind: { player: number; enemy: number }; room: number;
  /** Trocas seguidas do treinador, e se ele é chefe (troca com mais facilidade). */
  /** Camadas de armadilha do lado de cada um. real: a partida de verdade do treino, sempre com as regras de campo. */
  traps?: Record<Side, Record<string, number>>; real?: boolean;
  foeSwaps?: number; boss?: boolean; memo?: Map<string, number>;
  /** Future Sight e Doom Desire a caminho. */
  late?: { side: Side; slot: number; t: number; from: Mon; mv: MoveSnap }[];
};

const copy = (m: Mon): Mon => ({ ...m, items: (m.items ?? []).map((i) => ({ ...i })), statStages: Array.from({ length: 7 }, (_, i) => m.statStages[i] ?? 0), dots: [...(m.dots ?? [])], boss: m.boss ? { ...m.boss } : null, moves: m.moves.map((v) => ({ ...v })) });
export const cloneState = (s: State): State => ({ ...s, me: s.me.map(copy), foe: s.foe.map(copy), screens: s.screens.map((x) => ({ ...x })), late: s.late?.map((x) => ({ ...x })), wind: { ...s.wind }, ...(s.traps ? { traps: { me: { ...s.traps.me }, foe: { ...s.traps.foe } } } : {}) });
/** Golpe de cobertura que o inimigo pode esconder: cada partida simulada sorteia o seu. */
export function imagine(s: State, R: () => number): State {
  if (L.pool) for (const m of s.foe) {
    const pool = m.unseen ? m.pool?.() : undefined;
    if (!pool?.some((x) => x.m.category !== 2)) continue;
    // Um conjunto sorteado por partida, no lugar dos golpes genéricos.
    const known = m.moves.filter((v) => v.id > 0);
    m.moves = [...known, ...drawMoves({ ...m, moves: known }, pool, s.trainer, R).map((v) => ({ ...v, ppLeft: v.pp ?? 10 }))]; m.drawn = true;
  }
  if (L.cover) for (const m of s.foe) if (m.unseen && (!m.drawn || s.trainer && m.level >= 25) && R() < (m.drawn ? L.tm : L.cover) * Math.min(1, m.unseen / 3) && !m.moves.some((v) => v.id > 0 && v.category !== 2 && !m.types.includes(v.type))) {
    let x = R() * COVER.reduce((a, v) => a + v, 0), t = 0; while (t < 17 && (x -= COVER[t]) > 0) t++;
    if (!m.types.includes(t)) m.moves = [...m.moves, { id: -200 - t, name: "", type: t, power: Math.round(90 * Math.min(1, 0.45 + m.level / 130)), accuracy: 100, category: (m.baseStats[1] ?? 0) >= (m.baseStats[3] ?? 0) ? 0 : 1, priority: 0 }];
  }
  return s;
}
const up = (m: Mon) => m.hp > 0;
const rules = (s: State) => s.real || L.field > 0;
const trapsOf = (s: State) => (s.traps ??= { me: {}, foe: {} });
const other = (x: Side): Side => (x === "me" ? "foe" : "me");
const grounded = (m: Mon) => !m.types.includes(2) && !has(m, "Levitate");
const active = (s: State, side: Side) => s[side].slice(0, s.n).filter(up);

export function snap(s: State): BattleSnap {
  return { ...s.base, player: active(s, "me"), enemy: active(s, "foe"), bench: s.me.slice(s.n).filter(up),
    trickRoom: s.room > 0, tailwind: { player: s.wind.player > 0, enemy: s.wind.enemy > 0 }, sideTags: { player: [...s.screens.filter((x) => x.side === "player").map((x) => x.tag), ...Object.keys(s.traps?.me ?? {})], enemy: [...s.screens.filter((x) => x.side === "enemy").map((x) => x.tag), ...Object.keys(s.traps?.foe ?? {})] },
    ...(s.traps ? { fieldTurns: { weather: 0, terrain: 0, ...s.base.fieldTurns, tags: [...(s.base.fieldTurns?.tags ?? []).filter((x) => !LAYERS[x.tag]), ...([["me", 1], ["foe", 2]] as const).flatMap(([k, side]) => Object.entries(s.traps![k]).map(([tag, layers]) => ({ tag, side, turns: 0, layers })))] } } : {}),
    trainerLeft: s.trainer ? { alive: s.foe.filter(up).length, total: s.foe.length } : null };
}

export const dmgOf = (s: State, b: BattleSnap): DmgFn => {
  // O dano só muda com HP em faixas (habilidades de aperto, Multiscale), fora os golpes que dependem do HP exato.
  const memo = (s.memo ??= new Map()), field = `|${b.weather}|${b.terrain}|${b.sideTags?.player}|${b.sideTags?.enemy}|${b.player.map((x) => x.uid)}|${b.enemy.map((x) => x.uid)}|${b.tailwind?.player}${b.tailwind?.enemy}`;
  const own = new Map<MonSnap, string>(), key = (m: MonSnap) => { let k = own.get(m); if (!k) own.set(m, k = `${m.uid},${m.hp >= m.maxHp ? 3 : m.hp * 2 > m.maxHp ? 2 : m.hp * 3 > m.maxHp ? 1 : 0},${m.statStages},${m.statusEffect},${(m.items ?? []).length},${m.types},${m.chain ? m.chain.ids + ":" + m.chain.n : ""}`); return k; };
  return (a, t, m) => {
    const k = `${m.id}|${key(a)}|${key(t)}${field}${m.scale || HPMOVES.has(m.id) ? `|${a.hp}|${t.hp}` : ""}`;
    let d = memo.get(k);
    if (d === undefined) memo.set(k, d = damageFor({ adapter: { simulateDamage: () => null }, allowHidden: false, effectiveness: s.eff, battle: b }, a, t, m) * (s.fix.get(`${a.uid}|${t.uid}|${m.id}`) ?? 1));
    return d;
  };
};

/** Nota do confronto que a IA de treinador usa para trocar e escolher quem entra (getMatchupScore): tipos dos dois lados, velocidade e HP. */
export function matchup(s: State, a: Mon, t: Mon, b: BattleSnap): number {
  let def = 1;
  for (const x of t.types.slice(0, 2)) def /= Math.max(s.eff(a, x, t), 0.25);
  const hits = a.moves.filter((m) => m.category !== 2 && m.ppLeft !== 0);
  const atk = hits.reduce((v, m) => v + s.eff(t, m.type, a) * (a.types.includes(m.type) ? 1.5 : 1), 0) / Math.max(1, hits.length);
  const quick = speedOf(a, b) >= speedOf(t, b), hp = a.hp / a.maxHp;
  let u = hp + 1 - t.hp / t.maxHp;
  if (hp <= 0.2 && s.foe.indexOf(a) < s.n) u = !quick && atk < 1.5 && def < 1.5 ? u * 0.85 : 1 - hp + (quick ? 0.2 : 0.1);
  else if (quick) u *= 1.25;
  else if (hp > 0.2 && hp <= 0.4) u *= 0.5;
  return (atk + def) * Math.min(u, 1);
}

/** Reserva do treinador com o melhor confronto contra quem está em campo. */
function bestReserve(s: State, b: BattleSnap): { i: number; v: number } {
  let i = -1, v = -Infinity;
  for (let k = s.n; k < s.foe.length; k++) {
    if (!up(s.foe[k]) || !b.player.length) continue;
    const x = b.player.reduce((a, p) => a + matchup(s, s.foe[k], p as Mon, b), 0) / b.player.length;
    if (x > v) { v = x; i = k; }
  }
  return { i, v };
}

/** Quem entra depois de um nocaute: vida, melhor golpe e golpe levado (a mesma regra para todas as políticas). */
export function sendIn(s: State, side: Side): number {
  if (side === "foe" && s.trainer && active(s, "me").length) return bestReserve(s, snap(s)).i;
  const list = s[side], b = snap(s), dmg = dmgOf(s, b), vs = side === "me" ? b.enemy : b.player; let best = -1, bv = -Infinity;
  for (let i = s.n; i < list.length; i++) {
    const m = list[i]; if (!up(m)) continue;
    let v = m.hp / m.maxHp;
    for (const f of vs) v += Math.max(0, ...m.moves.map((x) => (x.category === 2 ? 0 : Math.min(1, dmg(m, f, x) / f.hp)))) - Math.max(0, ...f.moves.map((x) => (x.category === 2 ? 0 : Math.min(1, dmg(f, m, x) / m.hp))));
    if (v > bv) { bv = v; best = i; }
  }
  return best;
}


export const strongest = (me: MonSnap, b: BattleSnap, dmg: DmgFn): Action => {
  let best: { v: number; a: Action } | null = null;
  for (const m of me.moves) if (m.category !== 2 && m.ppLeft !== 0 && works(m, me, b.enemy)) for (const f of b.enemy) { const v = Math.min(f.hp, dmg(me, f, m) * (m.hits ?? 1)) * (m.accuracy > 0 ? Math.min(1, m.accuracy / 100) : 1); if (!best || v > best.v) best = { v, a: { move: m, target: f.uid } }; }
  return best?.a ?? {};
};

/** Quem joga o resto da partida simulada: golpe de maior dano, mas prefere prioridade quando cairia antes e cura quando segura. */
export const smart = (me: MonSnap, b: BattleSnap, dmg: DmgFn): Action => {
  const hit = (m: MoveSnap) => (m.accuracy > 0 ? Math.min(1, m.accuracy / 100) : 1); let inc = 0, slow = false;
  for (const f of b.enemy) { inc += Math.max(0, ...f.moves.map((m) => (m.category === 2 || m.ppLeft === 0 ? 0 : dmg(f, me, m) * (m.hits ?? 1) * 0.92))); if (speedOf(f, b) > speedOf(me, b) !== !!b.trickRoom) slow = true; }
  const dead = inc >= me.hp; let best: { v: number; a: Action; ko: boolean } | null = null;
  for (const m of me.moves) if (m.category !== 2 && m.ppLeft !== 0 && works(m, me, b.enemy)) for (const f of b.enemy) {
    const d = dmg(me, f, m) * (m.hits ?? 1), ko = d * 0.92 >= f.hp && !f.boss?.index;
    let v = Math.min(1, d / f.hp) * hit(m); if (slow && dead && m.priority <= 0) v *= 0.3; if (m.drawback === "selfKo" || m.drawback === "recharge" && !ko || m.drawback === "charge" || m.drawback === "delay") v *= 0.6;
    if (!best || v > best.v) best = { v, a: { move: m, target: f.uid }, ko };
  }
  if (me.hp < 0.5 * me.maxHp && !best?.ko) { const h = me.moves.find((m) => m.category === 2 && m.heal && m.ppLeft !== 0); if (h && h.heal! * me.maxHp > inc * 1.15 && !(slow && dead)) return { move: h, target: me.uid }; }
  return best?.a ?? {};
};

function enter(s: State, side: Side, slot: number, i: number): void {
  const l = s[side], out = l[slot]; out.statStages = [0, 0, 0, 0, 0, 0, 0]; out.dots = []; out.skip = 0; if (chains(out)) out.chain = { ids: [], n: 0 }; out.charge = null; out.guards = 0; out.firstTurn = true; for (const x of out.moves) if (x.spent && x.cond !== "stock") x.spent = false;
  [l[slot], l[i]] = [l[i], l[slot]]; l[slot].firstTurn = true;
  if (has(out, "Regenerator") && up(out)) setHp(out, out.hp + out.maxHp / 3);
  if (has(out, "Natural Cure")) out.statusEffect = 0;
  if (s.traps && rules(s)) trip(s, side, l[slot]);
  if (up(l[slot])) arrive(s, side, l[slot]);
}
/** Quem entra pisa nas armadilhas do próprio lado. */
function trip(s: State, side: Side, m: Mon): void {
  const t = s.traps![side], safe = has(m, "Magic Guard"); m.guards = 0;
  if (t.STEALTH_ROCK && !safe) setHp(m, m.hp - Math.max(1, m.maxHp * 0.125 * typeEff(5, m.types)));
  if (!grounded(m) || !up(m)) return;
  if (t.SPIKES && !safe) setHp(m, m.hp - Math.max(1, m.maxHp / (10 - 2 * t.SPIKES)));
  if (t.TOXIC_SPIKES) { if (m.types.includes(3)) delete t.TOXIC_SPIKES; else if (!m.statusEffect && !m.types.includes(8) && !has(m, "Immunity")) m.statusEffect = t.TOXIC_SPIKES > 1 ? 2 : 1; }
  if (t.STICKY_WEB && !SOLID.some((a) => has(m, a))) { bump(m, 5, -1); lowered(m); }
}
/** Roar e parecidos: o treinador (ou você) fica com outro do banco, sorteado. */
function shove(s: State, side: Side, m: Mon, R: () => number): void {
  // O jogo recusa quando só resta um inimigo, seja quem for que use o golpe.
  if (s.foe.filter(up).length <= 1 || side === "foe" && !s.trainer || ["Suction Cups", "Guard Dog"].some((a) => has(m, a))) return;
  const slot = s[side].indexOf(m), bench = s[side].map((_, i) => i).filter((i) => i >= s.n && up(s[side][i]));
  if (slot >= 0 && slot < s.n && bench.length) enter(s, side, slot, bench[Math.floor(R() * bench.length)]);
}
const lay = (s: State, side: Side, tag: string) => { const t = trapsOf(s)[side]; t[tag] = Math.min(LAYERS[tag], (t[tag] ?? 0) + 1); };
export function arrive(s: State, side: Side, m: Mon): void {
  if (has(m, "Intimidate")) for (const f of active(s, side === "me" ? "foe" : "me")) {
    if (has(f, "Guard Dog")) bump(f, 1, 1);
    else if (![...SOLID, "Hyper Cutter", "Inner Focus", "Oblivious", "Own Tempo", "Scrappy"].some((a) => has(f, a))) { bump(f, 1, -1); lowered(f); if (has(f, "Rattled")) bump(f, 5, 1); }
  }
  if (has(m, "Intrepid Sword")) bump(m, 1, 1); if (has(m, "Dauntless Shield")) bump(m, 2, 1);
  if (has(m, "Download")) { const f = active(s, side === "me" ? "foe" : "me")[0]; if (f?.stats) bump(m, f.stats[2] < f.stats[4] ? 1 : 3, 1); }
  const W: Record<string, number> = { Drought: 1, "Orichalcum Pulse": 1, Drizzle: 2, "Sand Stream": 3, "Snow Warning": 5 }, T: Record<string, number> = { "Misty Surge": 1, "Electric Surge": 2, "Hadron Engine": 2, "Grassy Surge": 3, "Psychic Surge": 4 };
  for (const [a, w] of Object.entries(W)) if (has(m, a)) s.base = { ...s.base, weather: w };
  for (const [a, w] of Object.entries(T)) if (has(m, a)) s.base = { ...s.base, terrain: w };
}
const chains = (m: Mon) => m.moves.some((v) => CHAINED.has(v.id));
const setHp = (m: Mon, hp: number) => { m.hp = Math.max(0, Math.min(m.maxHp, Math.round(hp))); m.hpFraction = m.hp / m.maxHp; };
const stage = (m: Mon, xs: { stats: number[]; stages: number; chance?: number }[] | undefined, R: () => number, mult = 1) => {
  for (const x of xs ?? []) if ((x.chance ?? 100) >= 100 || R() * 100 < x.chance!) for (const k of x.stats) if (k >= 1 && k <= 7) m.statStages[k - 1] = Math.max(-6, Math.min(6, m.statStages[k - 1] + x.stages * mult));
};
const sign = (m: Mon) => (has(m, "Contrary") ? -1 : has(m, "Simple") ? 2 : 1);

function useMove(s: State, a: Mon, side: Side, act: Action, R: () => number): void {
  const mv = a.charge?.move ?? act.move; if (!mv) return;
  const own = a.moves.find((x) => x.id === mv.id) ?? mv, foes = active(s, side === "me" ? "foe" : "me");
  if (!foes.length) return;
  if (mv.drawback === "charge" && !a.charge) { a.charge = { move: mv, t: act.target ?? foes[0].uid }; return; }
  a.charge = null; own.ppLeft = Math.max(0, (own.ppLeft ?? 1) - 1);
  const aimed = foes.find((f) => f.uid === (act.target ?? -1)) ?? foes[0];
  if (!works(mv, a, [aimed]) || (mv.cond === "ownType" && !a.types.includes(mv.type)) || mv.cond === "rare") return;
  if (mv.cond === "once" || mv.cond === "alternate" || mv.cond === "stock") { own.spent = true; if (mv.cond === "alternate") a.repeat = mv.id; }
  if (mv.id === 254) for (const x of a.moves) if (x.cond === "stock") x.spent = false;
  if (mv.drawback === "delay") { const to = foes.indexOf(aimed); if (!s.late?.some((x) => x.side !== side && x.slot === to)) (s.late ??= []).push({ side: side === "me" ? "foe" : "me", slot: to, t: 3, from: a, mv }); return; }
  const b = snap(s), dmg = dmgOf(s, b), team = side === "me" ? "player" : "enemy";
  if (mv.category === 2 && chains(a)) a.chain = chainAfter(a, aimed, mv, true);
  const st = (x: number) => (x >= 0 ? (3 + x) / 3 : 3 / (3 - x));
  const acc = a.statStages[5] + (a.teamBoosts?.[6] ?? 0), hit = (t: Mon) => t.charge && HIDES.includes(t.charge.move.id) && !has(a, "No Guard") && !has(t, "No Guard") ? false : mv.accuracy < 0 || has(a, "No Guard") || has(t, "No Guard") || R() < (mv.accuracy / 100) * st(Math.min(6, acc)) / st(t.statStages[6]) * (has(a, "Hustle") && mv.category === 0 ? 0.8 : 1) * (has(a, "Compound Eyes") ? 1.3 : 1) + 0.05 * count(a, "WIDE_LENS");
  const field = rules(s), guarded = (t: Mon) => field && t.guardAt === s.turn && !PIERCE.includes(mv.id) && !(has(a, "Unseen Fist") && !!mv.flags?.includes("contact"));
  if (field && !GUARDS.includes(mv.id)) a.guards = 0;
  if (mv.category === 2) {
    if (field) {
      if (GUARDS.includes(mv.id)) {
        // Cada uso seguido tem um terço da chance do anterior, e não funciona para quem age por último.
        if (foes.every((f) => f.acted) || R() >= (1 / 3) ** (a.guards ?? 0)) { a.guards = 0; return; }
        a.guards = (a.guards ?? 0) + 1; a.guardAt = s.turn; return;
      }
      if (TRAPS[mv.id]) { if (!foes.some((f) => has(f, "Magic Bounce"))) lay(s, other(side), TRAPS[mv.id]); else lay(s, side, TRAPS[mv.id]); return; }
      if (mv.id === HAZE) { for (const m of [...active(s, "me"), ...active(s, "foe")]) m.statStages = m.statStages.map(() => 0); return; }
      if (mv.id === TIDY) s.traps = { me: {}, foe: {} };
      if (mv.id === DEFOG) { s.traps = { me: {}, foe: {} }; s.screens = s.screens.filter((x) => x.side === team); }
      if (ROARS.includes(mv.id)) { if (!has(aimed, "Magic Bounce") && !has(aimed, "Good as Gold") && !(mv.id === 46 && has(aimed, "Soundproof"))) shove(s, other(side), aimed as Mon, R); return; }
    }
    if (mv.id === 156) { if (a.hp >= a.maxHp || a.statusEffect === 4 || has(a, "Insomnia") || has(a, "Vital Spirit") || s.base.terrain === 1 || s.base.terrain === 2) return; setHp(a, a.maxHp); a.statusEffect = 4; a.sleepTurns = 3; return; }
    if (mv.sap) setHp(a, a.hp + (aimed.stats?.[1] ?? 0) * st2x(aimed.statStages[0]));
    if (mv.heal) setHp(a, a.hp + a.maxHp * mv.heal);
    if (mv.recoil?.of === "max") { if (a.hp <= a.maxHp * mv.recoil.ratio) return; setHp(a, a.hp - a.maxHp * mv.recoil.ratio); }
    stage(a, mv.selfStages ?? (mv.boost ? [mv.boost] : undefined), R, sign(a));
    if (mv.guard) { const tag = mv.guard === "both" ? "AURORA_VEIL" : mv.guard === "phys" ? "REFLECT" : "LIGHT_SCREEN"; if (mv.guard !== "both" && !s.screens.some((x) => x.side === team && x.tag === tag)) s.screens.push({ side: team, tag, t: 5 }); }
    if (mv.id === 366) s.wind[team] = 4;
    if (mv.id === 433) s.room = s.room ? 0 : 5;
    if ([262, 361, 461].includes(mv.id)) setHp(a, 0);
    if (!mv.inflict && !mv.dot && !mv.foeStages?.length) return;
    for (const t of mv.spread ? foes : [aimed]) {
      if (has(t, "Magic Bounce") || has(t, "Good as Gold") || !hit(t) || guarded(t as Mon)) continue;
      if (mv.inflict && s.eff(t, mv.type, a) > 0 && statusLands(t, mv, side === "me" ? b : { ...b, sideTags: { player: [], enemy: [] } })) { t.statusEffect = mv.inflict; if (mv.inflict === 4) t.sleepTurns = 1 + Math.ceil(R() * 3); }
      if (mv.dot && !t.dots!.includes(mv.dot) && !(mv.dot === "seed" && t.types.includes(11))) { if (mv.dot === "curse") { if (!a.types.includes(7)) continue; setHp(a, a.hp - a.maxHp / 2); } t.dots!.push(mv.dot); }
      if (!SOLID.some((x) => has(t, x))) { const n0 = t.statStages.reduce((x, y) => x + y, 0); stage(t, mv.foeStages, R, sign(t)); if (t.statStages.reduce((x, y) => x + y, 0) < n0) lowered(t); }
    }
    return;
  }
  let landed = false;
  for (const t0 of mv.spread ? foes : [aimed]) {
    const t = t0 as Mon; if (guarded(t)) { if (mv.crash && !has(a, "Magic Guard")) setHp(a, a.hp - a.maxHp / 2); continue; }
    const top = dmg(a, t, mv); if (!hit(t) || top <= 0) { if (mv.crash && !has(a, "Magic Guard")) setHp(a, a.hp - a.maxHp / 2); continue; }
    landed = true;
    const cp = ["Battle Armor", "Shell Armor"].some((x) => has(t, x)) ? 0 : critChance(a, mv), fixed = ["level", "halfHp", "matchHp", "ohko"].includes(mv.scale ?? ""), n = Math.max(1, Math.round((mv.hits ?? 1) - 0.5 + R()));
    const before = t.hp; let blows = 0; if (s.eff(t, mv.type, a) > 1) t.superHit = true;
    for (let h = 0; h < n && t.hp > 0; h++) {
      blows++;
      let d = Math.max(1, Math.floor(top * (fixed ? 1 : (0.85 + 0.15 * R()) * (R() < cp ? 1.5 : 1))));
      if (has(t, "Sturdy") && t.hp === t.maxHp && !t.boss) d = Math.min(d, t.hp - 1);
      if (d >= t.hp && !t.boss?.index && count(t, "FOCUS_BAND") && R() < 0.1 * count(t, "FOCUS_BAND")) d = t.hp - 1;
      if (t.boss && t.boss.index > 0) { const i0 = t.boss.index, [hp, i] = shieldHit(d, t.hp, t.maxHp / t.boss.segments, i0); setHp(t, hp); t.boss.index = i;
        if (i < i0 && !s.trainer && t.hp > 0) for (let k = i; k < i0; k++) { const x = Math.floor(R() * 5); t.statStages[x] = Math.min(6, t.statStages[x] + (k === 0 && t.boss.segments >= 3 ? 2 : 1)); }
      } else setHp(t, t.hp - d);
    }
    const dealt = before - t.hp;
    if (mv.drain) setHp(a, a.hp + (has(t, "Liquid Ooze") ? -1 : 1) * dealt * mv.drain);
    if (count(a, "SHELL_BELL")) setHp(a, a.hp + (dealt / 8) * count(a, "SHELL_BELL"));
    const touch = !!mv.flags?.includes("contact") && !has(a, "Long Reach");
    if (touch && !has(a, "Magic Guard")) { if (has(t, "Rough Skin") || has(t, "Iron Barbs")) setHp(a, a.hp - (a.maxHp / 8) * (field ? blows : 1)); if (t.hp <= 0 && has(t, "Aftermath")) setHp(a, a.hp - a.maxHp / 4); }
    if (t.hp <= 0) {
      if (has(a, "Moxie") || has(a, "Chilling Neigh")) bump(a, 1, 1); if (has(a, "Grim Neigh")) bump(a, 3, 1);
      if (has(a, "Beast Boost") && a.stats) { const x = a.stats.slice(1).reduce((b, v, i, l) => (v > l[b] ? i : b), 0); bump(a, x + 1, 1); }
    } else {
      if (has(t, "Stamina")) bump(t, 2, 1);
      if (has(t, "Weak Armor") && mv.category === 0) { bump(t, 2, -1); bump(t, 5, 2); }
      if (has(t, "Justified") && mv.type === 16) bump(t, 1, 1);
      if (has(t, "Rattled") && [6, 7, 16].includes(mv.type)) bump(t, 5, 1);
      if (has(t, "Thermal Exchange") && mv.type === 9) bump(t, 1, 1);
      if (has(t, "Water Compaction") && mv.type === 10) bump(t, 2, 2);
      if (has(t, "Berserk") && before > t.maxHp / 2 && t.hp <= t.maxHp / 2) bump(t, 3, 1);
      if (touch) {
        if (has(t, "Gooey") || has(t, "Tangling Hair")) bump(a, 5, -1);
        const st2: [string, number][] = [["Static", 3], ["Flame Body", 6], ["Poison Point", 1]];
        for (const [n2, e] of st2) if (has(t, n2) && R() < 0.3 && statusLands(a, { ...mv, inflict: e, category: 2, type: 0 }, { ...b, sideTags: { player: [], enemy: [] } })) a.statusEffect = e;
        if (has(t, "Effect Spore") && !a.types.includes(11) && !a.statusEffect) { const x = R(); if (x < 0.1) { a.statusEffect = 1; } else if (x < 0.2) a.statusEffect = 3; else if (x < 0.3) { a.statusEffect = 4; a.sleepTurns = 2; } }
        if (has(a, "Poison Touch") && R() < 0.3 && !t.statusEffect && !t.types.some((x) => x === 3 || x === 8)) t.statusEffect = 1;
      }
      if (count(a, "KINGS_ROCK") && !t.acted && !has(t, "Inner Focus") && R() < 0.1 * count(a, "KINGS_ROCK")) t.flinch = true;
    }
    if (mv.recoil && !has(a, "Magic Guard") && !(mv.recoil.of === "dealt" && has(a, "Rock Head"))) setHp(a, a.hp - (mv.recoil.of === "max" ? a.maxHp : dealt) * mv.recoil.ratio);
    if (t.hp <= 0) continue;
    if (!has(a, "Sheer Force")) {
      if (mv.effect?.status && R() * 100 < mv.effect.chance && statusLands(t, { ...mv, inflict: mv.effect.status, category: 2 }, { ...b, sideTags: { player: [], enemy: [] } })) { t.statusEffect = mv.effect.status; if (mv.effect.status === 4) t.sleepTurns = 2; }
      if (mv.effect?.flinch && !t.acted && !has(t, "Inner Focus") && R() * 100 < mv.effect.chance) t.flinch = true;
      if (!SOLID.some((x) => has(t, x))) { const n0 = t.statStages.reduce((x, y) => x + y, 0); stage(t, mv.foeStages, R, sign(t)); if (t.statStages.reduce((x, y) => x + y, 0) < n0) lowered(t); }
    }
    if (mv.dot && !t.dots!.includes(mv.dot)) t.dots!.push(mv.dot);
    if (field && mv.id === CLEAR_SMOG) t.statStages = t.statStages.map(() => 0);
    if (field && TAILS.includes(mv.id) && up(a)) shove(s, other(side), t, R);
  }
  if (field && landed && TRAPS[mv.id]) lay(s, other(side), TRAPS[mv.id]);
  if (field && landed && SPINS.includes(mv.id) && s.traps) s.traps[side] = {};
  if (mv.spread === "all") for (const p of active(s, side)) if (p !== a) { const d = dmg(a, p, mv); if (d > 0) setHp(p, p.hp - d * (0.85 + 0.15 * R())); }
  if (chains(a)) a.chain = chainAfter(a, aimed, mv, landed);
  if (landed) { stage(a, mv.selfStages?.filter((x) => !(has(a, "Sheer Force") && x.stages > 0)), R, sign(a)); if (mv.drawback === "recharge") a.skip = 1; }
  if (landed && mv.cond === "ownType") a.types = a.types.filter((x) => x !== mv.type);
  if (mv.drawback === "selfKo") setHp(a, 0);
}

export function foeActions(b: BattleSnap, dmg: DmgFn, R: () => number): Map<number, Action> {
  const out = new Map<number, Action>();
  for (const f of b.enemy) {
    const o = foeOptions(f, b, dmg); let x = R() * o.reduce((a, y) => a + y.p, 0), c = o[0];
    for (const y of o) { x -= y.p; if (x <= 0) { c = y; break; } }
    out.set(f.uid, c ? { move: f.moves.find((m) => m.id === c.move.id) ?? c.move, target: c.targetUid ?? b.player[Math.floor(R() * b.player.length)].uid } : {});
  }
  return out;
}

/** Troca do treinador (EnemyCommandPhase): quando a reserva tem confronto bem melhor. Devolve o lugar dela no time, ou -1. */
export function foeSwap(s: State, b: BattleSnap, i: number): number {
  const r = bestReserve(s, b), now = b.player.reduce((a, p) => a + matchup(s, s.foe[i], p as Mon, b), 0) / b.player.length;
  return r.i >= 0 && r.v * (1 - (s.foeSwaps ? 0.1 ** (1 / s.foeSwaps) : 0)) >= now * (s.boss ? 2 : 3) ? r.i : -1;
}

/** Joga um turno com as ações dadas. Devolve false quando a luta acabou. */
export function step(s: State, mine: Map<number, Action>, R: () => number, theirs?: Map<number, Action>, still = false, choose?: (s: State) => number): boolean {
  const b = snap(s), their = theirs ?? foeActions(b, dmgOf(s, b), R);
  for (let i = 0; i < s.n; i++) { const m = s.me[i], a = m && mine.get(m.uid); if (a?.to !== undefined && up(m)) { const j = s.me.findIndex((x) => x.uid === a.to); if (j >= s.n && up(s.me[j])) { enter(s, "me", i, j); s.me[i].last = s.turn; for (const t of their.values()) if (t.target === m.uid) t.target = s.me[i].uid; } } }
  const gone = new Set<number>();
  if (theirs) for (let i = 0; i < s.n && i < s.foe.length; i++) { const f = s.foe[i], to = theirs.get(f.uid)?.to, j = to === undefined ? -1 : s.foe.findIndex((x) => x.uid === to); if (j >= s.n) { enter(s, "foe", i, j); gone.add(to!); for (const a of mine.values()) if (a.target === f.uid) a.target = to; } }
  else if (s.trainer) for (let i = 0; i < s.n && i < s.foe.length; i++) {
    const f = s.foe[i];
    if (!up(f) || f.skip || f.charge || !b.player.length) continue;
    const to = foeSwap(s, b, i);
    if (to >= 0) {
      enter(s, "foe", i, to); s.foeSwaps = (s.foeSwaps ?? 0) + 1; gone.add(s.foe[i].uid);
      for (const a of mine.values()) if (a.target === f.uid) a.target = s.foe[i].uid;
    } else s.foeSwaps = Math.max(0, (s.foeSwaps ?? 0) - 1);
  }
  const order = [...active(s, "me").filter((m) => mine.has(m.uid) && mine.get(m.uid)!.to === undefined).map((m) => ({ m, side: "me" as const, a: mine.get(m.uid)! })), ...active(s, "foe").filter((m) => !gone.has(m.uid)).map((m) => ({ m, side: "foe" as const, a: their.get(m.uid) ?? {} }))]
    .map((x) => ({ ...x, pr: (x.m.charge?.move ?? x.a.move)?.priority ?? 0, sp: speedOf(x.m, b), q: R() < 0.1 * count(x.m, "QUICK_CLAW") ? 1 : 0, r: R() })).sort((x, y) => y.pr - x.pr || y.q - x.q || (s.room ? x.sp - y.sp : y.sp - x.sp) || x.r - y.r);
  for (const m of [...s.me, ...s.foe]) { m.flinch = false; m.acted = gone.has(m.uid); }
  const hp0 = new Map(order.map((x) => [x.m.uid, x.m.hp]));
  for (const { m, side, a } of order) {
    // Roar pode ter tirado de campo quem ainda ia agir.
    if (!up(m) || s[side].indexOf(m) >= s.n) continue;
    m.acted = true;
    if (m.skip) { m.skip--; continue; }
    if (m.statusEffect === 4) { m.sleepTurns = (m.sleepTurns ?? 1) - 1; if (m.sleepTurns > 0) continue; m.statusEffect = 0; }
    if (m.statusEffect === 5) { if (R() < 0.75) continue; m.statusEffect = 0; }
    if (m.flinch || (m.statusEffect === 3 && R() < PARA_LOST)) continue;
    if (a.move?.cond === "focus" && m.hp < hp0.get(m.uid)!) continue;
    useMove(s, m, side, a, R);
  }
  const drop = (m: Mon, f: number) => { if (!up(m) || !f) return; const hp = m.hp - (f > 0 ? Math.max(1, m.maxHp * f) : m.maxHp * f); if (f > 0 && m.boss && m.boss.index > 0) { const seg = m.maxHp / m.boss.segments; setHp(m, Math.max(1, hp)); m.boss.index = Math.min(m.boss.index, Math.max(0, Math.ceil(m.hp / seg) - 1)); } else setHp(m, hp); };
  const both = [...active(s, "me").map((m) => ["me", m] as const), ...active(s, "foe").map((m) => ["foe", m] as const)], w = both.some(([, m]) => has(m, "Air Lock") || has(m, "Cloud Nine")) ? 0 : s.base.weather;
  // Ordem do jogo: clima, bagas, status, fim do turno.
  for (const [, m] of both) if (w === 3 && !m.types.some((t) => t === 4 || t === 5 || t === 8) && !["Magic Guard", "Overcoat", "Sand Veil", "Sand Rush", "Sand Force"].some((a) => has(m, a))) drop(m, 1 / 16);
    else if (w === 4 && !m.types.includes(14) && !["Magic Guard", "Overcoat", "Ice Body", "Snow Cloak", "Slush Rush"].some((a) => has(m, a))) drop(m, 1 / 16);
    else if (w === 2 && has(m, "Rain Dish")) drop(m, -1 / 16); else if (w === 2 && has(m, "Dry Skin")) drop(m, -1 / 8); else if (w === 1 && (has(m, "Solar Power") || has(m, "Dry Skin"))) drop(m, 1 / 8); else if ((w === 4 || w === 5) && has(m, "Ice Body")) drop(m, -1 / 16);
  for (const [side, m] of both) {
    if (!up(m) || !m.items?.length || active(s, side === "me" ? "foe" : "me").some((f) => ["Unnerve", "As One"].some((a) => has(f, a)))) continue;
    const low = has(m, "Gluttony") ? 0.5 : 0.25, hp = m.hp / m.maxHp, rip = has(m, "Ripen") ? 2 : 1;
    for (let i = m.items.length - 1; i >= 0; i--) {
      const it = m.items[i]; if (it.id !== "BERRY" || it.berry === undefined) continue;
      const k = it.berry;
      if (k === 0 && hp < 0.5 || k === 2 && m.superHit) { drop(m, -0.25 * rip); eat(m, i); }
      else if (k === 1 && m.statusEffect) { m.statusEffect = 0; m.tox = 0; eat(m, i); }
      else if (k >= 3 && k <= 7 && hp <= low && m.statStages[k - 3] < 6) { bump(m, k - 2, rip); eat(m, i); }
      else if (k === 8 && hp <= low) eat(m, i);
      else if (k === 9 && hp <= low) { bump(m, 1 + Math.floor(R() * 5), 2 * rip); eat(m, i); }
      else if (k === 10) { const v = m.moves.find((x) => x.ppLeft === 0); if (v) { v.ppLeft = Math.min(v.pp ?? 10, 10); eat(m, i); } }
    }
  }
  for (const [, m] of both) {
    const e = m.statusEffect; if (!up(m) || has(m, "Magic Guard")) continue;
    if (has(m, "Poison Heal") && (e === 1 || e === 2)) { drop(m, -1 / 8); continue; }
    if (e === 1) drop(m, 1 / 8); if (e === 2) { m.tox = (m.tox ?? 0) + 1; drop(m, Math.min(15, m.tox) / 16); } if (e === 6) drop(m, has(m, "Heatproof") ? 1 / 32 : 1 / 16);
  }
  for (const [side, m] of both) {
    m.firstTurn = false; m.superHit = false; if (!up(m)) continue;
    if (!has(m, "Magic Guard")) for (const d of m.dots ?? []) { const f = d === "salt" ? (m.types.some((t) => t === 8 || t === 10) ? 1 / 8 : 1 / 16) : d === "curse" ? 1 / 4 : 1 / 8; drop(m, f); if (d === "seed") { const o = active(s, side === "me" ? "foe" : "me")[0]; if (o) setHp(o, o.hp + m.maxHp * f); } }
    if (!up(m)) continue;
    if (count(m, "LEFTOVERS")) drop(m, -count(m, "LEFTOVERS") / 16);
    if (s.base.terrain === 3 && !m.types.includes(2) && !has(m, "Levitate")) drop(m, -1 / 16);
    if (has(m, "Speed Boost") && m.acted) bump(m, 5, 1);
    if (has(m, "Moody")) { const x = 1 + Math.floor(R() * 5); bump(m, x, 2); bump(m, 1 + ((x + Math.floor(R() * 4)) % 5), -1); }
    if (has(m, "Shed Skin") && R() < 0.33) m.statusEffect = 0;
    if (!m.statusEffect) for (const [id, e] of [["FLAME_ORB", 6], ["TOXIC_ORB", 2]] as const) if (count(m, id) && !m.statusEffect && !m.types.some((t) => (e === 6 ? t === 9 : t === 3 || t === 8)) && !has(m, "Immunity") && !(e === 6 && (has(m, "Water Veil") || has(m, "Thermal Exchange")))) { m.statusEffect = e; m.tox = 0; }
  }
  for (const x of s.late ?? []) if (--x.t <= 0) { const t = s[x.side][x.slot], d = t && up(t) ? dmgOf(s, snap(s))(x.from, t, x.mv) * (0.85 + 0.15 * R()) : 0;
    if (d > 0 && t.boss && t.boss.index > 0) { const [hp, i] = shieldHit(d, t.hp, t.maxHp / t.boss.segments, t.boss.index); setHp(t, hp); t.boss.index = i; } else if (d > 0) setHp(t, t.hp - d); }
  if (s.late) s.late = s.late.filter((x) => x.t > 0);
  for (const [, m] of both) if (m.repeat !== undefined) { const id = m.repeat; if (m.repeatAt === s.turn - 1) { for (const v of m.moves) if (v.id === id) v.spent = false; m.repeat = undefined; m.repeatAt = undefined; } else m.repeatAt = s.turn; }
  s.screens = s.screens.filter((x) => --x.t > 0); if (s.room) s.room--; if (s.wind.player) s.wind.player--; if (s.wind.enemy) s.wind.enemy--;
  s.turn++;
  if (!still) for (const side of ["foe", "me"] as const) for (let i = 0; i < s.n; i++) if (s[side][i] && !up(s[side][i])) { const j = side === "me" && choose ? choose(s) : sendIn(s, side); if (j > 0) enter(s, side, i, j); }
  return s.me.some(up) && s.foe.some(up);
}


/** Quem tirar de campo na partida simulada: o ativo cairia antes de agir (ou sem nocautear) e alguém do banco aguenta a entrada e o golpe seguinte, ou entra e nocauteia antes. */
function bailTo(s: State, b: BattleSnap, me: MonSnap, dmg: DmgFn, taken: Set<number>): number | undefined {
  if (me.trapped || (me as Mon).last === s.turn - 1 || (me as Mon).skip || (me as Mon).charge) return;
  const hit = (m: MonSnap) => b.enemy.reduce((a, f) => a + Math.max(0, ...f.moves.map((v) => (v.category === 2 || v.ppLeft === 0 ? 0 : dmg(f, m, v) * (v.hits ?? 1) * 0.92))), 0) / b.player.length;
  if (hit(me) < me.hp) return;
  const kill = (m: MonSnap) => b.enemy.some((f) => !f.boss?.index && m.moves.some((v) => v.category !== 2 && v.ppLeft !== 0 && (v.accuracy <= 0 || v.accuracy >= 90) && works(v, m, b.enemy) && dmg(m, f, v) * (v.hits ?? 1) * 0.92 >= f.hp && (v.priority > 0 || speedOf(m, b) >= speedOf(f, b) !== !!b.trickRoom)));
  if (kill(me)) return;
  let best: { v: number; uid: number } | undefined;
  for (const m of b.bench) {
    if (m.hp <= 0 || taken.has(m.uid)) continue;
    const h = hit(m), left = m.hp - h; if (left <= 0 || left <= h && !kill(m)) continue;
    const v = (left - h) / m.maxHp + Math.max(0, ...b.enemy.flatMap((f) => m.moves.map((x) => (x.category === 2 ? 0 : Math.min(1, dmg(m, f, x) * (x.hits ?? 1) / f.hp)))));
    if (!best || v > best.v) best = { v, uid: m.uid };
  }
  return best?.uid;
}
/** Como o jogador segue a partida simulada depois da primeira ação. */
function follow(s: State, b: BattleSnap, dmg: DmgFn): Map<number, Action> {
  const taken = new Set<number>();
  return new Map(b.player.map((m) => { const to = L.bail ? bailTo(s, b, m, dmg, taken) : undefined; if (to !== undefined) { taken.add(to); return [m.uid, { to }]; } return [m.uid, (L.smart ? smart : strongest)(m, b, dmg)]; }));
}

/** Estado inicial a partir do que o painel leu (seen: reservas do treinador que já apareceram nesta luta), com o dano calibrado pelo do jogo. */
export function stateOf(b: BattleSnap, dmg: DmgFn, eff: EffFn, seen: MonSnap[] = []): State {
  const norm = (m: MonSnap): Mon => { const maxHp = maxHpOf(m), hp = Math.max(1, Math.round(currentHpOf(m))); return copy({ ...m, hp, maxHp, hpFraction: hp / maxHp }); };
  // Golpes ainda não vistos: um STAB de cada tipo, com ids próprios para as contas não se misturarem.
  const guess = (m: MonSnap): MonSnap => (m.movesComplete === false || !m.moves.some((v) => v.category !== 2) ? { ...m, movesComplete: true, moves: [...m.moves, ...foeMoves({ ...m, movesComplete: false }).filter((v) => v.id === -1).map((v) => ({ ...v, id: -100 - v.type, power: L.guess ? Math.round(L.guess * Math.min(1, 0.45 + m.level / 130)) : v.power })).filter((v) => !L.known || !m.moves.some((x) => x.type === v.type && x.category !== 2 && x.power >= 60))], unseen: 4 - m.moves.length } as MonSnap : m);
  const tags = (side: "player" | "enemy") => (b.sideTags?.[side] ?? []).filter((tag) => !LAYERS[tag]).map((tag) => ({ side, tag, t: Math.max(1, b.fieldTurns?.tags.find((x) => x.tag === tag && x.side !== (side === "player" ? 2 : 1))?.turns ?? 3) }));
  const s: State = { me: [...b.player, ...b.bench].map(norm), foe: [...b.enemy, ...seen].map((m) => norm(guess(m))), n: b.player.length, trainer: !!b.trainerLeft, turn: 1, base: b, eff, fix: new Map(),
    screens: [...tags("player"), ...tags("enemy")], wind: { player: b.tailwind?.player ? 3 : 0, enemy: b.tailwind?.enemy ? 3 : 0 }, room: b.trickRoom ? 3 : 0 };
  for (const [side, who, n] of [["me", "player", 1], ["foe", "enemy", 2]] as const) for (const tag of new Set(b.sideTags?.[who] ?? [])) if (LAYERS[tag]) trapsOf(s)[side][tag] = b.fieldTurns?.tags.find((x) => x.tag === tag && x.side === n)?.layers ?? 1;
  const est = dmgOf(s, snap(s));
  for (const [as, ts] of [[[...b.player, ...b.bench], b.enemy], [b.enemy, [...b.player, ...b.bench]]]) for (const a0 of as) for (const t of ts) { const a = as === b.enemy ? guess(a0) : a0; for (const m of a.moves) {
    if (m.category === 2) continue;
    const real = dmg(a, t, m), e = est(a, t, m), r = real / e;
    if (e > 0 && real >= 0 && Number.isFinite(r) && Math.abs(r - 1) > 0.02) s.fix.set(`${a.uid}|${t.uid}|${m.id}`, Math.min(4, r));
  } }
  const team = [...b.player, ...b.bench];
  s.late = (b.late ?? []).flatMap((x) => { const from = [...s.me, ...s.foe].find((m) => m.uid === x.from), mv = from?.moves.find((m) => m.id === x.move); return from && mv ? [{ side: team.some((m) => m.uid === x.from) ? "foe" as const : "me" as const, slot: x.slot, t: x.t, from, mv }] : []; });
  // As contas acima foram sem o ajuste: não podem ficar na memória da simulação.
  s.memo = new Map();
  return s;
}

/** Quem entra no lugar de quem caiu: joga a luta à frente com cada reserva. Devolve o uid, da melhor para a pior. */
export function entryOrder(s0: State, slot: number, games: number): { uid: number; v: number }[] {
  const hp0 = s0.me.reduce((a, m) => a + m.hp / m.maxHp, 0), out: { uid: number; v: number }[] = [];
  for (let i = s0.n; i < s0.me.length; i++) {
    if (!up(s0.me[i])) continue; let v = 0;
    for (let k = 0; k < games; k++) {
      const R = rng(s0.turn * 131 + k * 77 + 5), s = imagine(cloneState(s0), rng(s0.turn * 131 + k * 77 + 5 + 9001)); enter(s, "me", slot, i);
      for (let d = 0; d < L.lookTurns; d++) { const b = snap(s), dm = dmgOf(s, b); if (!step(s, follow(s, b, dm), R)) break; }
      v += finish(s, s0.me[i].uid, hp0).v / games;
    }
    out.push({ uid: s0.me[i].uid, v });
  }
  return out.sort((a, b) => b.v - a.v);
}

/** Reserva para entrar agora: chance de derrubar o inimigo e HP do time no fim. */
export type Entry = { uid: number; v: number; ko: number; team: number };
/** O mesmo a partir da leitura do painel, com o campo do jogador sem quem caiu. */
export function entries(b: BattleSnap, dmg: DmgFn, eff: EffFn, games = L.lookGames, seen: MonSnap[] = [], ms = Infinity): Entry[] {
  if (!b.enemy.length) return [];
  const from = b.bench;
  // Baton Pass e U-turn: quem sai ainda está em campo.
  if (!b.double && b.player.length) b = { ...b, bench: [...b.bench, ...b.player], player: [] };
  const list = from.filter((c) => c.hpFraction > 0).map((c) => {
    const s0 = stateOf({ ...b, player: [...b.player, c], bench: b.bench.filter((x) => x !== c) }, dmg, eff, seen);
    const me = s0.me.find((m) => m.uid === c.uid)!; me.firstTurn = true; arrive(s0, "me", me);
    return { s0, hp0: s0.me.reduce((a, m) => a + m.hp / m.maxHp, 0), r: { uid: c.uid, v: 0, ko: 0, team: 0 } };
  });
  // Uma partida de cada por vez: se o tempo acabar, todos jogaram o mesmo tanto.
  const end = performance.now() + ms; let n = 0;
  while (n < games && !(n >= 8 && performance.now() > end)) {
    for (const { s0, hp0, r } of list) {
      const R = rng(b.wave * 131 + n * 77 + 5), s = imagine(cloneState(s0), rng(b.wave * 131 + n * 77 + 5 + 9001));
      for (let d = 0; d < L.lookTurns; d++) { const v = snap(s), dm = dmgOf(s, v); if (!step(s, follow(s, v, dm), R)) break; }
      const f = finish(s, r.uid, hp0); r.v += f.v; r.ko += f.ko; r.team += f.team;
    }
    n++;
  }
  return list.map(({ r }) => ({ uid: r.uid, v: r.v / n, ko: r.ko / n, team: r.team / n })).sort((x, y) => y.v - x.v);
}

/** Ganho mínimo para trocar de graça antes da luta, na nota de finish: uns 10% do HP de um Pokémon. */
const FREE_GAIN = 0.03;
/** Antes de luta selvagem o jogo pergunta se quer trocar, sem gastar turno: joga a luta com quem está em campo e com cada reserva. swap: vale trocar. */
export function openingSwap(b: BattleSnap, uid: number, dmg: DmgFn, eff: EffFn, games = L.lookGames, ms = Infinity): { list: Entry[]; swap: boolean } {
  const me = b.player.find((m) => m.uid === uid);
  if (!me || me.trapped || !b.bench.some((m) => m.hpFraction > 0)) return { list: [], swap: false };
  const list = entries({ ...b, player: b.player.filter((m) => m !== me), bench: [me, ...b.bench] }, dmg, eff, games, [], ms), now = list.find((e) => e.uid === uid);
  const swap = !!now && list[0].v > now.v + FREE_GAIN;
  return { list: swap ? list : [...list].sort((x, y) => Number(y.uid === uid) - Number(x.uid === uid)), swap };
}

/** O que se perde ao fugir (experiência e recompensa), na nota de finish: pouco mais de meio Pokémon. */
const FLEE_COST = 0.3, FLEE_MARGIN = 0.1;
export type Flee = { chance: number; ko: number; team: number; nowTeam: number };
/** Chance de fugir em % (AttemptRunPhase.calculateEscapeChance): velocidade dos dois lados, sem estágios, e 10 pontos por tentativa. */
export function fleeChance(me: MonSnap[], foe: MonSnap[], tries: number): number {
  const spd = (m: MonSnap) => m.stats?.[5] ?? effectiveStat({ ...m, statStages: [0, 0, 0, 0, 0, 0, 0], items: [] }, 5), sum = (l: MonSnap[]) => l.reduce((a, m) => a + spd(m), 0);
  const boss = foe.some((m) => m.boss), top = boss ? 25 : 95;
  return Math.max(5, Math.min(top, Math.round(((top - 5) / (boss ? 6 : 4)) * (sum(me) / Math.max(1, sum(foe))) + 5 + (boss ? 2 : 10) * tries)));
}
/** Luta selvagem que vai mal: joga ficando e fugindo até conseguir. Devolve a fuga só quando ela salva mais do que custa. */
export function fleeLook(b: BattleSnap, own: Map<number, Action>, dmg: DmgFn, eff: EffFn, games = L.lookGames, ms = Infinity): Flee | null {
  if (b.fleeTries === undefined || b.trainerLeft || !b.player.length || !b.enemy.length || b.player.some((m) => m.trapped)) return null;
  const s0 = stateOf(b, dmg, eff), hp0 = s0.me.reduce((a, m) => a + m.hp / m.maxHp, 0), lead = b.player[0].uid, end = performance.now() + ms;
  const seed = b.enemy.reduce((a, m) => a + m.uid + Math.round(m.hpFraction * 1000), b.wave * 131), sum = { stay: 0, run: 0, ko: 0, team: 0, now: 0 };
  let n = 0;
  for (; n < games && !(n >= 8 && performance.now() > end); n++) for (const run of [false, true]) {
    const R = rng(seed + n * 77), s = imagine(cloneState(s0), rng(seed + n * 77 + 9001));
    let acts = new Map<number, Action>(run ? [] : [...own].map(([u, a]) => [u, a.move ? { ...a, move: s.me.find((m) => m.uid === u)!.moves.find((v) => v.id === a.move!.id) ?? a.move } : a])), out = false;
    for (let d = 0; d < L.lookTurns; d++) {
      if (run && R() * 100 < fleeChance(active(s, "me"), active(s, "foe"), b.fleeTries + d)) { out = true; break; }
      if (!step(s, acts, R)) break;
      if (!run) { const v = snap(s), dm = dmgOf(s, v); acts = follow(s, v, dm); }
    }
    const f = finish(s, lead, hp0);
    // Tentou até o fim e não saiu: conta como luta perdida, senão o HP do banco parece salvo.
    // Quem foge fica com o time que sobrou, como se a luta tivesse acabado, menos o que ela renderia.
    if (run) { sum.run += out ? f.v - 0.5 * f.ko - L.foeLeft * (1 - foeLeftOf(s)) + 0.5 + L.foeLeft - FLEE_COST : 0; sum.team += out ? f.team : 0; } else { sum.stay += f.v; sum.ko += f.ko; sum.now += f.team; }
  }
  return sum.run / n > sum.stay / n + FLEE_MARGIN ? { chance: fleeChance(b.player, b.enemy, b.fleeTries), ko: sum.ko / n, team: sum.team / n, nowTeam: sum.now / n } : null;
}

export type Look = { action: Action; uid: number; games: number; ko: number; nowKo: number; team: number; nowTeam: number; faint: number; nowFaint: number };
type Run = { v: number; ko: number; team: number; faint: number };

const foeLeftOf = (s: State) => s.foe.reduce((a, m) => a + m.hp / m.maxHp, 0) / s.foe.length;
function finish(s: State, uid: number, hp0: number): Run {
  const ko = s.foe.some(up) ? 0 : 1, left = s.foe.reduce((a, m) => a + m.hp / m.maxHp, 0) / s.foe.length, me = s.me.find((m) => m.uid === uid)!;
  const team = s.me.reduce((a, m) => a + (up(m) ? L.alive + (1 - L.alive) * (m.hp / m.maxHp) : 0), 0);
  let extra = 0; const more = s.base.trainerLeft && s.base.trainerLeft.alive > s.base.enemy.length;
  // Boosts valem contra os próximos do treinador; status fica no time.
  if (L.boost && more) for (const m of active(s, "me")) extra += L.boost * (m.hp / m.maxHp) * (Math.max(m.statStages[0], m.statStages[2]) + 0.7 * m.statStages[4] + 0.35 * (m.statStages[1] + m.statStages[3]));
  if (L.ail) for (const m of s.me) if (up(m) && m.statusEffect) extra -= L.ail * (m.hp / m.maxHp);
  return { v: extra + 0.5 * ko + L.foeLeft * (1 - left) + L.lookTeam * (team / 6), ko, team: s.me.reduce((a, m) => a + m.hp / m.maxHp, 0) / hp0, faint: up(me) ? 0 : 1 };
}

/**
 * Joga a luta com a ação sugerida e com cada alternativa, sempre com os mesmos sorteios, e devolve uma alternativa claramente melhor.
 * As mais fracas saem depois das primeiras partidas. Depois da primeira ação, os dois lados seguem com o golpe de maior dano e a IA do jogo.
 */
export function lookahead(b: BattleSnap, own: Map<number, Action>, options: Map<number, Action[]>, dmg: DmgFn, eff: EffFn, opts: { games?: number; ms?: number; now?: () => number; bench?: MonSnap[] } = {}): Look | null {
  if (!b.enemy.length || !b.player.length) return null;
  const s0 = stateOf(b, dmg, eff, opts.bench);
  const games = opts.games ?? L.lookGames, now = opts.now ?? (() => performance.now()), end = now() + (opts.ms ?? Infinity);
  const hp0 = s0.me.reduce((a, m) => a + m.hp / m.maxHp, 0), seed = b.enemy.reduce((a, m) => a + m.uid + Math.round(m.hpFraction * 1000), b.wave * 131);
  type Line = { uid: number; a: Action; own: boolean; r: Run; n: number };
  const zero = (): Run => ({ v: 0, ko: 0, team: 0, faint: 0 });
  const lead = b.player[0].uid;
  let live: Line[] = [{ uid: lead, a: own.get(lead) ?? {}, own: true, r: zero(), n: 0 }];
  for (const p of b.player) for (const a of options.get(p.uid) ?? []) live.push({ uid: p.uid, a, own: false, r: zero(), n: 0 });
  if (live.length < 2) return null;
  const play = (x: Line, k: number) => {
    const R = rng(seed + k * 77), s = imagine(cloneState(s0), rng(seed + k * 77 + 9001));
    let acts = new Map([...own, [x.uid, x.a]].map(([u, a]) => { const m = s.me.find((y) => y.uid === u)!, act = a as Action; return [u as number, act.move ? { ...act, move: m.moves.find((v) => v.id === act.move!.id) ?? act.move } : act]; }));
    for (let d = 0; d < L.lookTurns; d++) {
      if (!step(s, acts, R)) break;
      const v = snap(s), dm = dmgOf(s, v);
      acts = follow(s, v, dm);
    }
    const r = finish(s, x.uid, hp0);
    x.r.v += r.v; x.r.ko += r.ko; x.r.team += r.team; x.r.faint += r.faint; x.n++;
  };
  const avg = (x: Line) => x.r.v / x.n;
  for (let k = 0; k < games; k++) {
    for (const x of live) play(x, k);
    if (k === games >> 2 || k === games >> 1) {
      const keep = [...live].sort((x, y) => avg(y) - avg(x)).slice(0, Math.max(2, Math.ceil(live.length / 2)));
      live = live.filter((x) => x.own || keep.includes(x));
    }
    if (k >= 5 && now() > end) break;
  }
  // Sem jogada nenhuma (nada acerta o inimigo): qualquer opção de verdade serve.
  const idle = (x: Line) => x.own && !x.a.move && x.a.to === undefined;
  const worth = (x: Line) => (idle(x) ? -Infinity : avg(x)) - (x.a.to !== undefined && !x.own ? L.lookSwitch : 0);
  const base = live[0], best = live.reduce((x, y) => (worth(y) > worth(x) ? y : x));
  if (best === base || (!idle(base) && worth(best) < avg(base) + L.lookMargin) || base.r.ko / base.n >= L.lookSure) return null;
  // Para quem cair, compara o mesmo Pokémon nas duas contas.
  return { action: best.a, uid: best.uid, games: best.n, ko: best.r.ko / best.n, nowKo: base.r.ko / base.n, team: best.r.team / best.n, nowTeam: base.r.team / base.n, faint: best.r.faint / best.n, nowFaint: base.r.faint / base.n };
}
