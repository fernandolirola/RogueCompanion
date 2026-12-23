// Confere as próprias previsões: guarda o que foi previsto antes de cada turno e compara com o que o jogo registrou.
import { averagedStats } from "./damage";
import { foeOptions, type MovePick } from "./recommend";
import type { Accuracy, BattleSnap, MonSnap, MoveSnap, TurnLog } from "./types";

/** Muda quando a conta de dano muda, para erros já corrigidos não se misturarem aos novos. */
export const ENGINE = 3;
const LOW = 0.85, MID = 0.925;
/** Folga: com a conta do jogo só o arredondamento; na estimativa, IVs, natureza e treino que não aparecem. */
const SLACK = { game: 0.04, guess: 0.15 };
const MAX_OFF = 40, MAX_KEYS = 200;

export const emptyAccuracy = (): Accuracy => ({ v: ENGINE, mine: [0, 0, 0], theirs: [0, 0, 0], ko: [0, 0, 0], win: [0, 0, 0], foe: [0, 0, 0], by: {}, off: [] });

export type RecorderDeps = {
  /** Dano mostrado no painel (a conta do jogo quando a informação escondida está ligada). */
  shown: (a: MonSnap, t: MonSnap, m: MoveSnap, b: BattleSnap) => number;
  /** Estimativa do plugin, sem consultar o jogo. */
  guess: (a: MonSnap, t: MonSnap, m: MoveSnap, b: BattleSnap) => number;
};

type Turn = {
  key: string; battle: BattleSnap; exact: boolean; pre: Map<string, number>; foe: Map<number, { move: number; p: number }>;
  picks: MovePick[]; used: Map<number, number>; chosen: Map<number, number>; kills: Set<string>;
};
type Duel = { wave: number; me: number; foe: number; win: number };

const all = (b: BattleSnap) => [...b.player, ...b.enemy, ...b.bench];
const maxHp = (m: MonSnap) => (Number.isFinite(m.maxHp) && m.maxHp > 0 ? m.maxHp : averagedStats(m.baseStats, m.level)[0] ?? 1);
/** Tudo que muda o dano no meio do turno: boosts, status, Tera, itens. */
const shape = (m: MonSnap) => JSON.stringify([m.statStages, m.statusEffect, m.types, m.terastallized, m.abilityName, m.items, m.hpFraction, m.level, m.stats, m.powerBoost]);
const field = (b: BattleSnap) => JSON.stringify([b.weather, b.terrain, b.sideTags, b.player.length, b.enemy.length]);
/** Crítico ignora queda no ataque de quem bate, aumento na defesa do alvo e as telas. */
const critView = (m: MonSnap, attacks: boolean): MonSnap => ({ ...m, statStages: m.statStages.map((s, i) => (i > 3 ? s : attacks === (i % 2 === 0) ? (attacks ? Math.max(0, s) : Math.min(0, s)) : s)) });
const brief = (m: MonSnap) => `${m.level} ${Math.round(m.hpFraction * 100)}% [${m.statStages.join()}] st${m.statusEffect ?? 0}${m.terastallized ? " tera" : ""}`;

function bump(t: [number, number, number], a: number, b: number): void { t[0]++; t[1] += a; t[2] += b; }

export function createRecorder(deps: RecorderDeps) {
  let turn: Turn | null = null, prev: BattleSnap | null = null, latest: { picks: MovePick[]; at: string } | null = null, duel: Duel | null = null, inCommand = false;

  function open(key: string, battle: BattleSnap, exact: boolean): Turn {
    const pre = new Map<string, number>();
    if (exact) for (const [as, ts] of [[battle.player, battle.enemy], [battle.enemy, battle.player]]) {
      for (const a of as) for (const t of ts) for (const m of a.moves) if (m.category !== 2) pre.set(`${a.uid}:${t.uid}:${m.id}`, deps.shown(a, t, m, battle));
    }
    const foe: Turn["foe"] = new Map();
    for (const f of battle.enemy) {
      // Com golpes ainda não vistos, o palpite é sobre um golpe genérico e não dá para conferir.
      if (f.movesComplete === false) continue;
      const by = new Map<number, number>();
      for (const o of foeOptions(f, battle, (a, t, m) => pre.get(`${a.uid}:${t.uid}:${m.id}`) ?? (exact ? deps.shown : deps.guess)(a, t, m, battle))) by.set(o.move.id, (by.get(o.move.id) ?? 0) + o.p);
      const top = [...by].sort((x, y) => y[1] - x[1])[0];
      if (top && top[0] > 0) foe.set(f.uid, { move: top[0], p: Math.min(1, top[1]) });
    }
    return { key, battle, exact, pre, foe, picks: [], used: new Map(), chosen: new Map(), kills: new Set() };
  }

  function hit(acc: Accuracy, h: TurnLog["hits"][number], wave: number): boolean {
    const t = turn!, b = prev ?? t.battle;
    const find = (uid: number) => all(b).find((m) => m.uid === uid) ?? all(t.battle).find((m) => m.uid === uid);
    const a = find(h.source), d = find(h.target);
    const mv = a && [...a.moves, ...(all(t.battle).find((m) => m.uid === a.uid)?.moves ?? []), ...(h.snap ? [h.snap] : [])].find((m) => m.id === h.move);
    if (!a || !d || !mv || mv.category === 2 || h.frac < 0.03) return false;
    const a0 = all(t.battle).find((m) => m.uid === a.uid), d0 = all(t.battle).find((m) => m.uid === d.uid);
    const same = !!a0 && !!d0 && shape(a) === shape(a0) && shape(d) === shape(d0) && field(b) === field(t.battle);
    const ca = h.crit ? critView(a, true) : a, cd = h.crit ? critView(d, false) : d;
    const plain = !h.crit || (ca.statStages.join() === a.statStages.join() && cd.statStages.join() === d.statStages.join() && !b.sideTags?.player.length && !b.sideTags?.enemy.length);
    const pre = same && plain ? t.pre.get(`${a.uid}:${d.uid}:${mv.id}`) : undefined;
    const max = pre ?? deps.guess(ca, cd, mv, plain ? b : { ...b, sideTags: { player: [], enemy: [] } }), top = max / maxHp(d);
    if (!(top > 0)) return false;
    const got = h.crit ? h.frac / 1.5 : h.frac;
    // O golpe que derruba ou quebra um escudo é cortado no HP que restava: só prova erro se passou do previsto.
    if (h.capped && got <= top) return false;
    const r = got / top, slack = pre !== undefined ? SLACK.game : SLACK.guess;
    // Com pouco HP o arredondamento do jogo pesa: 4 de dano no máximo pode virar 3.
    const ok = (r >= LOW - slack || got * maxHp(d) >= Math.floor(max * LOW) - 0.01) && r <= 1 + slack;
    const err = Math.max(-2, Math.min(2, Math.log(r / MID)));
    bump(t.battle.enemy.some((f) => f.uid === a.uid) || b.enemy.some((f) => f.uid === a.uid) ? acc.theirs : acc.mine, ok ? 1 : 0, err);
    const known = (x: string) => x && x !== "?";
    const keys = [`m:${mv.name}`, ...(known(a.abilityName) ? [`a:${a.abilityName}`] : []), ...(known(d.abilityName) ? [`d:${d.abilityName}`] : []),
      ...new Set((a.items ?? []).map((i) => `i:${i.id}`)), ...new Set((d.items ?? []).map((i) => `j:${i.id}`)), ...(b.weather ? [`w:${b.weather}`] : []), ...(b.terrain ? [`t:${b.terrain}`] : [])];
    for (const k of keys) {
      const e = acc.by[k] ?? (Object.keys(acc.by).length < MAX_KEYS ? (acc.by[k] = [0, 0]) : null);
      if (e) { e[0]++; e[1] += err; }
    }
    if (!ok) {
      acc.off.push({ w: wave, a: a.name, d: d.name, m: mv.name, exp: Math.round(top * 1000) / 10, got: Math.round(got * 1000) / 10, crit: h.crit || undefined, exact: pre !== undefined || undefined, by: keys.slice(1), ctx: `${brief(a)} > ${brief(d)} ${b.player.length}x${b.enemy.length}` });
      if (acc.off.length > MAX_OFF) acc.off.shift();
    }
    return true;
  }

  function close(acc: Accuracy, down: Set<number>): boolean {
    const t = turn;
    turn = null;
    if (!t) return false;
    let changed = false;
    for (const [uid, g] of t.foe) {
      const used = t.used.get(uid);
      if (used !== undefined) { bump(acc.foe, g.p, used === g.move ? 1 : 0); changed = true; }
    }
    const single = t.battle.player.length === 1 && t.battle.enemy.length === 1;
    let followed = false;
    for (const p of t.picks) {
      if (!("verdict" in p)) continue;
      const me = t.battle.player.find((m) => m.uid === p.attackerUid);
      const id = me?.moves.find((m) => m.name === p.moveName)?.id;
      // Só dá para cobrar a previsão da jogada que foi feita.
      if (id === undefined || t.chosen.get(p.attackerUid) !== id || !single) continue;
      followed = true;
      const shield = (t.battle.enemy[0].boss?.index ?? 0) > 0;
      if (!shield) { bump(acc.ko, p.koChance, t.kills.has(`${p.attackerUid}:${p.targetUid}`) ? 1 : 0); changed = true; }
      if (!duel) duel = { wave: t.battle.wave, me: p.attackerUid, foe: p.targetUid, win: p.verdict.win };
    }
    if (duel) {
      const foeDown = down.has(duel.foe), meDown = down.has(duel.me);
      if (foeDown !== meDown && followed) { bump(acc.win, duel.win, foeDown ? 1 : 0); changed = true; duel = null; }
      else if (foeDown || meDown || !followed || !single) duel = null;
    }
    return changed;
  }

  return {
    /** Sugestões mais recentes do painel. */
    picks(p: MovePick[], battle: BattleSnap): void { latest = { picks: p, at: JSON.stringify(battle) }; },
    /** Chamado a cada leitura. Devolve true se acc ganhou dados. */
    observe(phase: string | null, battle: BattleSnap | null, log: TurnLog | null, exact: boolean, acc: Accuracy): boolean {
      if (!log) return false;
      let changed = false;
      const down = new Set(log.down);
      const command = phase === "CommandPhase";
      if (inCommand && !command && turn) turn.picks = latest?.at === JSON.stringify(turn.battle) ? latest.picks : [];
      inCommand = command;
      if (turn && turn.battle.wave === log.wave) {
        if (turn.key === `${log.wave}:${log.turn}`) for (const u of log.chosen) turn.chosen.set(u.uid, u.move);
        for (const u of log.used) if (!turn.used.has(u.uid)) turn.used.set(u.uid, u.move);
        for (const h of log.hits) {
          if (h.killed) turn.kills.add(`${h.source}:${h.target}`);
          if (hit(acc, h, log.wave)) changed = true;
        }
      }
      if (command && battle) {
        const key = `${log.wave}:${log.turn}`;
        if (turn && turn.key !== key) changed = close(acc, down) || changed;
        if (duel && duel.wave !== log.wave) duel = null;
        if (!turn || JSON.stringify(turn.battle) !== JSON.stringify(battle)) turn = open(key, battle, exact);
      } else if (turn && (log.wave !== turn.battle.wave || (turn.battle.enemy.every((f) => down.has(f.uid)) && turn.used.size > 0))) {
        changed = close(acc, down) || changed;
      }
      prev = battle && battle.wave === log.wave ? battle : null;
      return changed;
    },
  };
}

const add = (a: [number, number, number], b: [number, number, number]) => { for (let i = 0; i < 3; i++) a[i] += b[i]; };

/** Soma as runs feitas com a conta atual. */
export function sumAccuracy(list: (Accuracy | undefined)[]): Accuracy {
  const out = emptyAccuracy();
  for (const x of list) {
    if (!x || x.v !== ENGINE) continue;
    for (const k of ["mine", "theirs", "ko", "win", "foe"] as const) add(out[k], x[k]);
    for (const [k, [n, s]] of Object.entries(x.by)) { const e = (out.by[k] ??= [0, 0]); e[0] += n; e[1] += s; }
    out.off.push(...x.off);
  }
  return out;
}

export type Bias = { key: string; n: number; pct: number };
/** Onde a conta erra sempre para o mesmo lado: pelo menos 3 golpes e 12% de desvio médio. pct positivo: tirou mais que o previsto. */
export function biases(a: Accuracy, max = 5): Bias[] {
  return Object.entries(a.by).map(([key, [n, s]]) => ({ key, n, mean: s / n }))
    .filter((x) => x.n >= 3 && Math.abs(x.mean) >= Math.log(1.12))
    .sort((x, y) => Math.abs(y.mean) * Math.sqrt(y.n) - Math.abs(x.mean) * Math.sqrt(x.n))
    .slice(0, max).map(({ key, n, mean }) => ({ key, n, pct: Math.round((Math.exp(mean) - 1) * 100) }));
}
