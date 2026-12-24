// Confere as próprias previsões: guarda o que foi previsto antes de cada turno e compara com o que o jogo registrou.
import { statsOf } from "./damage";
import { foeOptions, type MovePick } from "./recommend";
import { addBand, ballStats, bandNames, checkOdds, type Check, type Throw } from "./check";
import type { Accuracy, BattleSnap, MonSnap, MoveSnap, TurnLog } from "./types";

/** Muda quando a conta de dano muda, para erros já corrigidos não se misturarem aos novos. */
export const ENGINE = 5;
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
  dealt: Map<string, number>; picks: MovePick[]; used: Map<number, number>; chosen: Map<number, number>; kills: Set<string>;
};
type Duel = { wave: number; me: number; foe: number; win: number; at: Miss };
type Miss = NonNullable<Accuracy["miss"]>[number];
/** A partir daqui o painel praticamente prometeu. */
const SURE = 0.8;
function noteMiss(acc: Accuracy, m: Miss): void { if (m.p < SURE) return; const list = (acc.miss ??= []); list.push({ ...m, p: Math.round(m.p * 100) / 100 }); if (list.length > MAX_OFF) list.shift(); }

const all = (b: BattleSnap) => [...b.player, ...b.enemy, ...b.bench];
const maxHp = (m: MonSnap) => (Number.isFinite(m.maxHp) && m.maxHp > 0 ? m.maxHp : statsOf(m)[0] ?? 1);
/** Tudo que muda o dano no meio do turno: boosts, status, Tera, itens. */
const shape = (m: MonSnap) => JSON.stringify([m.statStages, m.statusEffect, m.types, m.terastallized, m.abilityName, m.items, m.hpFraction, m.level, m.stats, m.powerBoost]);
const field = (b: BattleSnap) => JSON.stringify([b.weather, b.terrain, b.sideTags, b.player.length, b.enemy.length]);
/** Crítico ignora queda no ataque de quem bate, aumento na defesa do alvo e as telas. */
const critView = (m: MonSnap, attacks: boolean): MonSnap => ({ ...m, statStages: m.statStages.map((s, i) => (i > 3 ? s : attacks === (i % 2 === 0) ? (attacks ? Math.max(0, s) : Math.min(0, s)) : s)) });
const brief = (m: MonSnap) => `${m.level} ${Math.round(m.hpFraction * 100)}% [${m.statStages.join()}] st${m.statusEffect ?? 0}${m.terastallized ? " tera" : ""}`;

/** Soma uma previsão em porcentagem ao total e à faixa dela. */
function odds(acc: Accuracy, k: "ko" | "win" | "foe", p: number, hit: boolean): void { bump(acc[k], p, hit ? 1 : 0); addBand(((acc.cal ??= {})[k] ??= []), p, hit); }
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
    return { key, battle, exact, pre, foe, dealt: new Map(), picks: [], used: new Map(), chosen: new Map(), kills: new Set() };
  }

  function hit(acc: Accuracy, h: TurnLog["hits"][number], wave: number): boolean {
    const t = turn!, b = prev ?? t.battle;
    const find = (uid: number) => all(b).find((m) => m.uid === uid) ?? all(t.battle).find((m) => m.uid === uid);
    const a = find(h.source), d = find(h.target);
    // O poder de golpe em sequência só é certo no retrato tirado na hora do golpe.
    const mv = a && [...(h.snap?.live ? [h.snap] : []), ...a.moves, ...(all(t.battle).find((m) => m.uid === a.uid)?.moves ?? []), ...(h.snap ? [h.snap] : [])].find((m) => m.id === h.move);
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
    // Com pouco HP o arredondamento do jogo pesa: 4 de dano no máximo pode virar 3, e um crítico de 5,1 pode virar 6.
    const ok = (r >= LOW - slack || got * maxHp(d) >= Math.floor(max * LOW) - 0.01) && (r <= 1 + slack || (h.crit && (got * 1.5 - top * 1.5) * maxHp(d) < 1));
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

  function close(acc: Accuracy, down: Set<number>, next: BattleSnap | null): boolean {
    const t = turn;
    turn = null;
    if (!t) return false;
    let changed = false;
    for (const [uid, g] of t.foe) {
      const used = t.used.get(uid);
      if (used !== undefined) { odds(acc, "foe", g.p, used === g.move); changed = true; }
    }
    const single = t.battle.player.length === 1 && t.battle.enemy.length === 1;
    let followed = false;
    // Treinador que troca o alvo não prova nada sobre o golpe nem sobre a luta.
    const left = (uid: number) => !!next && !down.has(uid) && !next.enemy.some((f) => f.uid === uid);
    if (duel && (!t.battle.enemy.some((f) => f.uid === duel!.foe) || !t.battle.player.some((m) => m.uid === duel!.me) || left(duel.foe))) duel = null;
    for (const p of t.picks) {
      if (!("verdict" in p)) continue;
      const me = t.battle.player.find((m) => m.uid === p.attackerUid);
      const id = me?.moves.find((m) => m.name === p.moveName)?.id;
      // Só dá para cobrar a previsão da jogada que foi feita.
      if (id === undefined || t.chosen.get(p.attackerUid) !== id || !single) continue;
      followed = true;
      const foe = t.battle.enemy[0], dealt = t.dealt.get(`${p.attackerUid}:${p.targetUid}`), used = foe.moves.find((m) => m.id === t.used.get(foe.uid))?.name;
      const at: Miss = { k: "ko", w: t.battle.wave, a: me!.name, d: foe.name, m: p.moveName, p: p.koChance, need: Math.round(foe.hpFraction * 1000) / 10,
        ...(dealt !== undefined ? { hit: Math.round(dealt * 1000) / 10 } : {}), ...(used ? { foe: used } : {}), ctx: `${brief(me!)} > ${brief(foe)}` };
      const shield = (foe.boss?.index ?? 0) > 0;
      // Quem caiu antes de agir também não testou o nocaute: isso é conta da luta.
      if (!shield && t.used.get(p.attackerUid) === id && !left(p.targetUid)) { odds(acc, "ko", p.koChance, t.kills.has(`${p.attackerUid}:${p.targetUid}`)); if (!t.kills.has(`${p.attackerUid}:${p.targetUid}`)) noteMiss(acc, at); changed = true; }
      if (!duel && !left(p.targetUid)) duel = { wave: t.battle.wave, me: p.attackerUid, foe: p.targetUid, win: p.verdict.win, at: { ...at, k: "win", p: p.verdict.win } };
    }
    if (duel) {
      const foeDown = down.has(duel.foe), meDown = down.has(duel.me);
      if (foeDown !== meDown && followed) { odds(acc, "win", duel.win, foeDown); if (!foeDown) noteMiss(acc, duel.at); changed = true; duel = null; }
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
          turn.dealt.set(`${h.source}:${h.target}`, (turn.dealt.get(`${h.source}:${h.target}`) ?? 0) + h.frac);
          if (hit(acc, h, log.wave)) changed = true;
        }
      }
      if (command && battle) {
        const key = `${log.wave}:${log.turn}`;
        if (turn && turn.key !== key) changed = close(acc, down, battle) || changed;
        if (duel && duel.wave !== log.wave) duel = null;
        if (!turn || JSON.stringify(turn.battle) !== JSON.stringify(battle)) turn = open(key, battle, exact);
      } else if (turn && (log.wave !== turn.battle.wave || (turn.battle.enemy.every((f) => down.has(f.uid)) && turn.used.size > 0))) {
        changed = close(acc, down, null) || changed;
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
    for (const k of ["ko", "win", "foe"] as const) {
      // Runs gravadas antes das faixas entram numa só, pela média.
      const from = x.cal?.[k] ?? [], rest = [0, 1, 2].map((i) => x[k][i] - from.reduce((a, b) => a + (b?.[i] ?? 0), 0)), to = ((out.cal ??= {})[k] ??= []);
      from.forEach((b, i) => { if (b) add((to[i] ??= [0, 0, 0]), b); });
      if (rest[0] > 0) add((to[Math.min(9, Math.max(0, Math.floor((rest[1] / rest[0]) * 10)))] ??= [0, 0, 0]), rest as [number, number, number]);
    }
    for (const [k, [n, s]] of Object.entries(x.by)) { const e = (out.by[k] ??= [0, 0]); e[0] += n; e[1] += s; }
    out.off.push(...x.off);
    if (x.miss) (out.miss ??= []).push(...x.miss);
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

/** Dano: quase todo golpe tem de cair na faixa prevista. */
const DAMAGE_OK = 0.95;
export type DamageCheck = { n: number; inRange: number; pct: number; verdict: "ok" | "off" | "few" };
const damageCheck = ([n, hit]: [number, number, number]): DamageCheck | null => (n ? { n, inRange: hit, pct: Math.round((hit / n) * 1000) / 10, verdict: n < 20 ? "few" : hit / n >= DAMAGE_OK ? "ok" : "off" } : null);

export type Report = { mine: DamageCheck | null; theirs: DamageCheck | null; ko: Check | null; win: Check | null; foe: Check | null; ball: Check | null };
/** Confere cada número: vale o que mostramos? */
export function checkAll(a: Accuracy, throws: Throw[], balls: string[]): Report {
  return { mine: damageCheck(a.mine), theirs: damageCheck(a.theirs), ko: checkOdds(a.cal?.ko ?? []), win: checkOdds(a.cal?.win ?? []), foe: checkOdds(a.cal?.foe ?? []), ball: ballStats(throws, balls).check };
}

/** O arquivo exportado: a conferência primeiro, depois as bolas e os dados crus. */
export function exportAccuracy(a: Accuracy, throws: Throw[], balls: string[]): object {
  const { cal, ...raw } = a, { check: _, ...ball } = ballStats(throws, balls);
  return { check: checkAll(a, throws, balls), balls: ball, bands: Object.fromEntries(Object.entries(cal ?? {}).map(([k, b]) => [k, bandNames(b)])), ...raw };
}
