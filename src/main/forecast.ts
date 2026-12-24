// Ondas futuras da Daily, geradas pelas próprias funções do jogo. Tudo roda de uma vez, sem o jogo avançar no meio, e o que muda volta ao que era.
import type { DailyMon, DailyPath, DailyWave, MonSnap } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
export const DAILY_LAST = 50;
const BUG_NET = "GOLDEN_BUG_NET";

/** Guarda o estado que a geração mexe, roda fn e devolve tudo, mesmo se der erro. O próprio jogo guarda e devolve o sorteador em executeWithSeedOffset. */
function sandbox<T>(S: Any, fn: () => T): T | null {
  const keep = ["currentBattle", "arena", "lastEnemyTrainer", "lastMysteryEncounter", "waveSeed", "movesetGenInProgress"].map((k) => [k, S[k]] as const);
  const arena = S.arena, pool = arena.pokemonPool, tod = arena.lastTimeOfDay, battle = S.currentBattle, wave = battle.waveIndex, off = S.rngOffset, over = S.rngSeedOverride;
  const lists = [S.field, S.fieldUI].map((c: Any) => [c, [...c.list]] as const);
  let out: T | null = null;
  S.executeWithSeedOffset(() => {
    try { S.rngOffset = 0; S.rngSeedOverride = ""; out = fn(); } catch { out = null; } finally {
      for (const [c, was] of lists) for (const o of [...c.list]) if (!was.includes(o)) { try { o.destroy(); } catch { c.remove(o); } }
      for (const [k, v] of keep) S[k] = v;
      arena.pokemonPool = pool; arena.lastTimeOfDay = tod; battle.waveIndex = wave;
    }
  }, 1);
  S.rngOffset = off; S.rngSeedOverride = over;
  return out;
}

function mon(S: Any, e: Any, snap: (p: Any) => MonSnap): DailyMon {
  const m = snap(e);
  return { mon: m, variant: e.shiny ? Number(e.variant) + 1 : 0, bst: Number(e.getSpeciesForm().baseTotal), caught: !!S.gameData.dexData[m.rootSpeciesId]?.caughtAttr };
}

/** A batalha atual como se fosse de outra onda, sem mexer nela. */
const at = (S: Any, w: number): Any => { const b = Object.create(S.currentBattle); b.waveIndex = w; return b; };
const inBiome = (w: number) => ((w - 1) % 10) + 1;

/** Uma onda, na ordem de newBattle e EncounterPhase.start. */
function wave(S: Any, w: number, snap: (p: Any) => MonSnap): DailyWave {
  const Battle = S.currentBattle.constructor;
  // Treinadores escolhem o tamanho do time pela onda anterior, que ainda é a atual quando o jogo cria a batalha.
  S.currentBattle = at(S, w - 1);
  S.resetSeed(w);
  const cfg: Any = { waveIndex: w, mysteryEncounterType: undefined };
  if (S.gameMode.isFixedBattle(w)) S.handleFixedBattle(cfg); else S.handleNonFixedBattle(cfg);
  cfg.double = S.checkIsDouble(cfg);
  let b: Any;
  S.executeWithSeedOffset(() => { b = new Battle(S.gameMode, cfg); }, w << 3, S.waveSeed);
  S.currentBattle = b; b.incrementTurn();
  if (w % 10 === 5) S.arena.updatePoolsForTimeOfDay();
  const levels: number[] = b.enemyLevels ?? [], t = b.trainer;
  let unsure = false;
  if (t) {
    const c = t.config, two = !!c.trainerTypeDouble && t.isDouble() && !c.doubleOnly, size = t.getPartyTemplate().size, late: number[] = [];
    if (two) levels.forEach((lv, i) => { b.enemyParty[i] = t.genPartyMember(i, lv, two, false); });
    else {
      levels.forEach((lv, i) => { const own = Object.hasOwn(c.partyMemberFuncs, i - size), at = Object.hasOwn(c.partyMemberFuncs, i); if (own || at) b.enemyParty[i] = t.genPartyMember(at ? i : i - size, lv, two, true); else late.push(i); });
      for (const i of late) b.enemyParty[i] = t.genPartyMember(i, levels[i], two, false);
    }
  } else {
    const net = !S.gameMode.isBoss(w) && w < DAILY_LAST - 1 && !!S.findModifier((m: Any) => m?.type?.id === BUG_NET);
    for (let i = 0; i < levels.length; i++) {
      const sp = S.randomSpecies(w, levels[i], true);
      // A rede troca 1 em 10 por um inseto sorteado; o sorteio seguinte gasta a mesma quantidade de números.
      if (net && b.randSeedGaussForLevel(1) < 0.1) { unsure = true; break; }
      b.enemyParty[i] = S.addEnemyPokemon(sp, levels[i], 0, !!S.getEncounterBossSegments(w, levels[i], sp), false);
    }
  }
  // Treinadores e chefes recebem os IVs depois de criados; o jogo refaz os atributos ao começar a luta.
  for (const e of b.enemyParty as Any[]) if (e) { e.calculateStats(); e.hp = e.getMaxHp(); }
  const mons = (b.enemyParty as Any[]).filter(Boolean).map((e) => mon(S, e, snap));
  const out: DailyWave = { wave: w, biome: Number(S.arena.biomeId), double: !!b.double, trainer: t ? String(t.getName(0, true)) : null, mons, ...(unsure ? { unsure } : {}) };
  for (const e of b.enemyParty as Any[]) e?.destroy();
  t?.destroy();
  return out;
}

/** Biomas oferecidos no fim da onda atual, pela fase de escolha do jogo. */
function options(S: Any): number[] {
  const ph = S.phaseManager.create("SelectBiomePhase"), got: number[] = [], own = Object.hasOwn(S.ui, "setMode"), was = S.ui.setMode;
  ph.setNextBiomeAndEnd = (id: number) => { got.push(Number(id)); };
  ph.end = () => {};
  S.ui.setMode = (_: number, c?: Any) => { for (const o of c?.options ?? []) o.handler(); };
  try { ph.start(); } finally { if (own) S.ui.setMode = was; else delete S.ui.setMode; }
  return [...new Set(got)];
}

type Step = { from: number; to: number; biome: number; arena: Any; next: number; done: DailyPath };
/** Previsão feita aos poucos: cada chamada de step gera uma onda (cerca de 10 ms), para o jogo não travar. */
export type Forecast = { paths: DailyPath[]; ready: boolean; step: () => void };

/** Trechos da run a partir da onda seguinte: cada bioma possível em cada dezena, com as ondas e os biomas que ele abre. Nulo fora da Daily. */
export function startForecast(S: Any, snap: (p: Any) => MonSnap): Forecast | null {
  if (!S?.gameMode?.isDaily || !S.currentBattle || S.currentBattle.waveIndex >= DAILY_LAST) return null;
  const now = Number(S.currentBattle.waveIndex), queue: Step[] = [], seen = new Set<string>();
  const add = (from: number, to: number, biome: number, arena: Any) => { const key = `${from}:${biome}`; if (seen.has(key)) return; seen.add(key); queue.push({ from, to, biome, arena, next: from, done: { from, to, biome, waves: [], next: [] } }); };
  const endOf = (from: number) => (from >= DAILY_LAST ? DAILY_LAST : Math.min(DAILY_LAST - 1, Math.ceil(from / 10) * 10));
  // Numa onda que fecha o bioma não sobra luta nele: o trecho fica vazio e só abre os próximos.
  const closing = now % 10 === 0 || now === DAILY_LAST - 1;
  add(closing ? now : now + 1, closing ? now : endOf(now + 1), Number(S.arena.biomeId), null);
  if (closing) queue[0].next = now + 1;
  const f: Forecast = { paths: [], ready: false, step() {
    const q = queue[0];
    if (!q) { f.ready = true; return; }
    const ok = sandbox(S, () => {
      const live = S.currentBattle;
      // O jogo cria o bioma ainda na onda anterior: a hora do dia dele vem dessa onda.
      if (!q.arena && q !== first) { S.currentBattle = at(S, q.from - 1); q.arena = new S.arena.constructor(q.biome); S.currentBattle = live; }
      if (q.arena) S.arena = q.arena;
      if (q.next <= q.to) {
        // O bioma de agora volta ao que era a cada passo: depois da onda 5 dele, refaz a troca de hora do dia.
        if (!q.arena && inBiome(now) < 5 && inBiome(q.next) > 5) { S.currentBattle = at(S, q.next - inBiome(q.next) + 5); S.arena.updatePoolsForTimeOfDay(); S.currentBattle = live; }
        q.done.waves.push(wave(S, q.next++, snap));
        return true;
      }
      if (q.to < DAILY_LAST) { S.currentBattle = at(S, q.to); q.done.next = options(S); for (const id of q.done.next) add(q.to + 1, endOf(q.to + 1), id, null); }
      f.paths.push(q.done); queue.shift(); f.ready = !queue.length;
      return true;
    });
    if (!ok) { queue.length = 0; f.paths = []; f.ready = true; }
  } };
  const first = queue[0];
  return f;
}

/** O que, além da semente e do bioma, muda as ondas: iscas, habilidades que atraem duplas e a rede de insetos. Se mudar, a previsão é refeita. */
export function forecastKey(S: Any): string {
  const lures = (S.modifiers as Any[]).map((m) => String(m?.type?.id ?? "")).filter((id) => /LURE$/.test(id) || id === BUG_NET).sort();
  const pull = (S.getPlayerField(true) as Any[]).filter((m) => m?.hasAbilityWithAttr("DoubleBattleChanceAbAttr")).length;
  return [S.seed, lures.join(), pull].join("|");
}
