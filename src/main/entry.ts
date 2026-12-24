import { addEarned, goalKinds, goalState, reconcile, type Stock } from "./earned";
import { earnedSection, goalPicker, goalsHint, goalsSection, type Face, type GoalRow } from "./ui/goals";
import { getLang, setLang, tx } from "./i18n";
import { captureScene, isBattleScene } from "./capture";
import { createAdapter, type Adapter } from "./adapter";
import { DAILY_MODE_ID, PHASE, sum } from "./constants";
import { damageFor } from "./damage";
import { compareWithDex, ownedLine, type DexCompare } from "./dex-compare";
import { canUseHidden, hiddenState, redact, redactMon, type Settings, type Tab } from "./redact";
import { entries, fleeLook, openingSwap } from "./lookahead";
import type { EggState } from "./eggs";
import type { Forecast } from "./forecast";
import { fromHere, planDaily, type DailyPlan } from "./daily";
import { dailySection } from "./ui/tab-daily";
import { actionOf, canBeCaught, catchKeep, dropCostlyCatch, openingCatch, recommend, refine, risks, threats, withCover } from "./recommend";
import { guessUsedReward, heldWarning, scoreRewards, transfers } from "./rewards";
import { OUTSIDE_RUN, createTracker } from "./run-tracker";
import type { RunRecord, Goal, BattleSnap, BiomeInfo, BiomeTable, DexEntry, EggInfo, EvoInfo, MonSnap, RewardContext, RewardOption, SpeciesDetail, StarterInfo } from "./types";
import { adviseLearn, type LearnAdvice } from "./learn";
import { ENGINE, createRecorder, emptyAccuracy, sumAccuracy } from "./accuracy";
import { turn } from "./tactics";
import { withFoeTera } from "./foe-tera";
import { biomeDanger, lateRival, upcomingFights, type FightPlan, type LateRival } from "./fights";
import { createIdealSets } from "./ideal-sets";
import { encounterChances, reachChanceWithoutMap, routeWithMap, routeWithoutMap, transitionsWithoutMap, type BiomeChance } from "./biomes";
import { analyzeTeam } from "./type-chart";
import { biomeCatches, dailyBody, suggestCatches, teamFit, upgradeFor, type CatchPick } from "./catch-suggest";
import { adviseBuilds, type BuildAdvice, starterChoice } from "./build-advice";
import { brokenText, createSelfCheck } from "./self-check";
import { teraPicks } from "./tera";
import { candyPlan, catchCandy, starterPower, type CandyPick } from "./candy";
import { rankGts } from "./gts";
import { checklist } from "./completion";
import { shinyHit } from "./shiny-hunt";
import { renderSheet, type SheetRoutes } from "./ui/tab-dex-sheet";
import { loadCardArt, loadRuns, loadSettings, saveRun, saveSettings, type CardArt } from "./bridge-client";
import { createAssets, type Assets } from "./ui/assets";
import { mountPanel } from "./ui/panel";
import { suggestTeam, typeTierList, type TeamStyle, type TeamSuggestion, type TierRow } from "./starters";
import { adviseEncounter } from "./encounter";
import { renderBattle, emptyMemory, type RenderMemory } from "./ui/tab-battle";
import { accuracySection, buildSection, encounterSection, fightsSection, gtsSection, learnSection, setsSection, starterSection, nextBiomeSection, runTodos, swapLines, membersSection, teamSection, movesFix, terasSection, todoSection, type NextBiome, type UpcomingEvo } from "./ui/sections";
import { renderDex, type DexFilter, type DexRow, type DexSort, type DexView } from "./ui/tab-dex";
import { RECOMMEND_SCORE, renderRewards } from "./ui/tab-rewards";
import { bindRunActions, heldSection, renderRun } from "./ui/tab-run";
import { READ_ERROR, emptyState, typeNames } from "./ui/text";
import { beep } from "./ui/sound";
import { miniMessage, miniNote } from "./ui/mini";

const DEX_REFRESH_MS = 10_000;
const BIOME_RETRY_MS = 5_000;

type LoopDeps = {
  adapter: Adapter;
  panel: ReturnType<typeof mountPanel>;
  assets: Assets;
  getSettings: () => Settings;
  saveRun: (r: RunRecord) => void;
  pastRuns: RunRecord[];
};

/** Guarda só o último resultado; refaz quando alguma dependência muda. */
function memoLast<T>(): (deps: unknown[], make: () => T) => T {
  let last: { deps: unknown[]; value: T; lang: string } | null = null;
  return (deps, make) => {
    if (!last || last.lang !== getLang() || last.deps.length !== deps.length || last.deps.some((d, i) => d !== deps[i])) last = { deps, value: make(), lang: getLang() };
    return last.value;
  };
}

/** O jogo não muda durante um tick: a mesma pergunta de dano, efetividade ou time só vai a ele uma vez. */
function withTickCache(base: Adapter): { adapter: Adapter; newTick: () => void } {
  const seen = new Map<string, unknown>();
  const once = <T>(key: string, read: () => T): T => {
    if (!seen.has(key)) seen.set(key, read());
    return seen.get(key) as T;
  };
  const adapter: Adapter = {
    ...base,
    readParty: (withFainted) => once(`party:${!!withFainted}`, () => base.readParty(withFainted)),
    simulateDamage: (a, t, m) => once(`dmg:${a}:${t}:${m}`, () => base.simulateDamage(a, t, m)),
    effectiveness: (def, type, atk, useIllusion) => once(`eff:${def}:${type}:${atk}:${!!useIllusion}`, () => base.effectiveness(def, type, atk, useIllusion)),
  };
  return { adapter, newTick: () => seen.clear() };
}

function createLoop(deps: LoopDeps) {
  const { panel, assets } = deps;
  const { adapter, newTick } = withTickCache(deps.adapter);
  const tracker = createTracker();
  const past = deps.pastRuns;
  // Última leitura do registro e a run que recebe a diferença. A vitória credita medalhas depois do fim, então a run encerrada continua até a tela de título.
  let stock: Stock | null = null, stockRun = "", closing: RunRecord | null = null;
  tracker.resumeFrom(past);
  let savedWaves = "";
  // Assinatura da Dex: o texto é grande, então as outras chaves usam só o número da versão (0 = ainda não lida).
  let dexDataSig = "", dexVer = 0;
  const lastSig: Partial<Record<Tab, string>> = {};
  let battleMini = "";
  /** Tempo máximo da simulação à frente por turno. */
  const LOOK_MS = 120;
  /** Pokémon do treinador que já apareceram nesta onda, como estavam na última vez. */
  let seenFoes: { wave: number; mons: Map<number, MonSnap> } = { wave: -1, mons: new Map() };
  let lastField: { wave: number; uids: number[] } | null = null;
  let memory: RenderMemory = emptyMemory();
  let prevPhase: string | null = null;
  let hadBattle = false;
  let pickedDuringRewards = false;
  let lastModeId: number | null = null;
  let lastWave = 0;
  let rewardOptions: RewardOption[] | null = null;
  let heldBeforeRewards: string[] = [];
  let ctxBeforeRewards: RewardContext | null = null;
  let dexRows: DexRow[] = [];
  let dexAt = 0;
  const dexState: { filter: DexFilter; query: string; page: number; sort: DexSort; view: DexView; open: number | null } = { filter: "all", query: "", page: 0, sort: "dex", view: "mons", open: null };
  let biomeTable: BiomeTable | null = null;
  let biomeTriedAt = 0;
  let listScroll = 0;
  let detailCache: { id: number; ver: number; detail: SpeciesDetail | null } | null = null;
  const sheetCache = new Map<number, { chances: BiomeChance[] | null; routes: SheetRoutes[] }>();
  const tryBiomes = () => {
    if (biomeTable || Date.now() - biomeTriedAt < BIOME_RETRY_MS) return;
    biomeTriedAt = Date.now();
    biomeTable = adapter.captureBiomes();
    if (biomeTable) sheetCache.clear();
  };

  // Linha evolutiva de cada starter caçado, para achar a espécie nos pools dos biomas.
  const lineCache = new Map<number, number[]>();
  const huntLine = (root: number): number[] => {
    if (!lineCache.has(root)) lineCache.set(root, adapter.readSpeciesDetail(root)?.line.map((l) => l.id) ?? [root]);
    return lineCache.get(root)!;
  };
  const biomeHere = () => { const cur = adapter.readBiomeId(); return cur != null ? biomeTable?.get(cur) : undefined; };
  const nextMemo = memoLast<NextBiome[]>();
  const nextBiomes = (hunt: number[]): NextBiome[] | null => {
    const info = biomeHere();
    if (!biomeTable || !info) return null;
    return nextMemo([info, hunt.join(), adapter.readParty(true).map((p) => p.speciesId).join(), Math.floor(Date.now() / 5000)], () => rankNextBiomes(info, hunt));
  };
  const rankNextBiomes = (info: BiomeInfo, hunt: number[]): NextBiome[] => {
    const caught = (id: number) => adapter.readDex(id, id)?.caughtAttr;
    const names = new Map(dexRows.map((r) => [r.speciesId, r.name]));
    const party = adapter.readParty(true);
    const team = teamOf(party);
    const lines = linesNow();
    const list = [...transitionsWithoutMap(info)].map(([biome, chanceNoMap]) => {
      const ids = new Set<number>();
      for (const tier of Object.values(biomeTable!.get(biome)?.pool ?? {})) for (const list of Object.values(tier)) for (const id of list) ids.add(Number(id));
      const huntNames = hunt.filter((root) => huntLine(root).some((id) => ids.has(id))).map((root) => names.get(root) ?? `#${root}`);
      const uncaught = [...ids].filter((id) => caught(id) === 0n).length;
      const bc = team && lines ? biomeCatches(party, team, lines, biomeTable!.get(biome)?.pool) : { score: 0, names: [] };
      const tc = biomeTable!.get(biome)?.trainerChance ?? 0;
      return { biome, chanceNoMap, huntNames, uncaught, catches: bc.names, catchScore: bc.score, trainer: tc > 0 ? 1 / tc : 0, ...(lines ? biomeDanger(party, lines, biomeTable!.get(biome)?.pool, lastWave) : { danger: 0, threats: [] }) } as NextBiome;
    }).sort((a, b) => b.huntNames.length - a.huntNames.length || b.catchScore * (1 - b.danger) - a.catchScore * (1 - a.danger) || a.danger - b.danger || b.chanceNoMap - a.chanceNoMap);
    if (list[0] && (list[0].huntNames.length || list[0].catchScore > 0) && list.length > 1) list[0].best = true;
    return list;
  };
  let evoTable: Map<number, EvoInfo[]> | null = null;
  let evoTriedAt = 0;
  const EVO_WINDOW = 10;
  const evosNow = (party: MonSnap[]): UpcomingEvo[] => {
    if (!evoTable && Date.now() - evoTriedAt > BIOME_RETRY_MS) { evoTriedAt = Date.now(); evoTable = adapter.readEvolutions(); }
    if (!evoTable) return [];
    const names = new Map(dexRows.map((r) => [r.speciesId, r.name]));
    const out: UpcomingEvo[] = [];
    for (const m of party) {
      const next = (evoTable.get(m.speciesId) ?? []).filter((e) => e.level > m.level && e.level - m.level <= EVO_WINDOW).sort((a, b) => a.level - b.level)[0];
      if (next) out.push({ name: m.name, into: names.get(next.to) ?? null, level: next.level, left: next.level - m.level, conditional: next.conditional });
    }
    return out.sort((a, b) => a.left - b.left);
  };
  let hadLearn = false;
  let learnCache: { key: string; advice: LearnAdvice | null } | null = null;
  const runCtx = () => ({ wave: lastWave || undefined, modeId: lastModeId });
  const ideal = createIdealSets();
  const damageWith = (allowHidden: boolean) => (a: MonSnap, t: MonSnap, m: MonSnap["moves"][number], b: BattleSnap) =>
    damageFor({ adapter, allowHidden, effectiveness: (def, type, atk) => adapter.effectiveness(def.uid, type, atk.uid, !allowHidden), weather: b.weather, battle: b }, a, t, m);
  const recorder = createRecorder({ shown: damageWith(true), guess: damageWith(false) });
  /** O que falta fazer na Equipe: golpes a reaprender, itens sem uso e captura do bioma. */
  function todosNow(run: RunRecord | null, party: MonSnap[], team: ReturnType<typeof teamNow>) {
    const catches = run ? catchesNow(team) : [], held = adapter.readHeldBy(), lines = linesNow();
    const sets = ideal.request(party, (uid) => adapter.readRelearn(uid), runCtx());
    const items = party.map((m) => ({ mon: m, items: (held[m.uid] ?? []).map((it) => ({ ...it, warn: movesFix(sets.list, m.uid, it.moveType) ? null : heldWarning(it, m, lines) })) }));
    const warned = items.flatMap((r) => r.items.filter((it) => it.warn).map((it) => ({ mon: r.mon, item: it.name, warn: it.warn!, moveType: it.moveType })));
    return { catches, sets, items, todos: runTodos(assets, sets.list, warned, catches) };
  }
  let todoCount = 0, todoAt = 0;
  /** Enquanto os golpes são calculados, o número só sobe: não pisca a cada mudança do time. */
  const countTodos = (t: ReturnType<typeof todosNow>) => { todoCount = t.sets.pending ? Math.max(todoCount, t.todos.length) : t.todos.length; };
  const fightMemo = memoLast<FightPlan[]>();
  function fightsNow(run: RunRecord, party: MonSnap[]): FightPlan[] {
    const orb = !!adapter.readRewardContext().bag?.TERA_ORB;
    const key = JSON.stringify([run.reachedWave, run.modeId, run.seen, orb, party.map((m) => [m.uid, m.speciesId, m.level, m.stats, m.types, m.abilityName, m.moves.map((x) => x.id), m.items?.map((i) => [i.id, i.name, i.count])])]);
    return fightMemo([key], () => upcomingFights(party, run.reachedWave, run.modeId, run.seen, orb));
  }
  // Linhas com o que o save já liberou (ovo, passiva, habilidade). Uma leitura por onda basta: a lista tem de ser a mesma entre os ticks.
  const linesMemo = memoLast<StarterInfo[]>();
  function linesNow(): StarterInfo[] | null {
    const src = adapter.readSpeciesLines();
    return src && linesMemo([src, lastWave], () => src.map((l) => ({ ...l, ...adapter.readUnlocks(l.id) })));
  }
  const rewardMemo = memoLast<ReturnType<typeof scoreRewards>>();
  const transferMemo = memoLast<ReturnType<typeof transfers>>();
  const learnNow = () => {
    const l = adapter.readLearnMove();
    if (!l) { learnCache = null; return null; }
    const party = adapter.readParty();
    const mon = party.find((p) => p.uid === l.uid);
    if (!mon) return null;
    const key = JSON.stringify([l.uid, l.move.id, mon.moves.map((m) => m.id), mon.level]);
    if (learnCache?.key !== key) learnCache = { key, advice: adviseLearn(mon, l.move, party, runCtx()) };
    return learnCache.advice;
  };
  let eggs: EggInfo[] = [];
  let eggState: EggState | null = null;
  let pokerus: number[] = [];
  const teamOf = (party: MonSnap[]) => (party.length ? analyzeTeam(party, (def, t) => adapter.effectiveness(def.uid, t, -1)) : null);
  const teamNow = () => teamOf(adapter.readParty(true));
  const lateMemo = memoLast<LateRival | null>();
  const lateNow = () => { const run = tracker.current(); return run ? lateMemo([run.reachedWave, run.modeId, JSON.stringify(run.seen)], () => lateRival(run.reachedWave, run.modeId, run.seen)) : null; };
  const catchMemo = memoLast<CatchPick[]>();
  const catchesNow = (team: ReturnType<typeof teamNow>) => {
    const party = adapter.readParty(true);
    // Com vaga no time, ainda pode faltar um papel mesmo sem buraco de tipos.
    const late = lateNow();
    if (!team || (party.length >= 6 && !late && !team.uncovered.length && !team.shared.length)) return [];
    const lines = linesNow();
    if (!lines) return [];
    const info = biomeHere();
    const next = info ? [...transitionsWithoutMap(info)].map(([biome, chance]) => ({ biome, chance })) : [];
    const pool = adapter.readCurrentPool();
    return catchMemo([JSON.stringify([party, team, pool, next]), lines, biomeTable, late], () => suggestCatches(party, team, lines, pool, next, biomeTable, late));
  };
  const beeped = new Set<number>();
  // Bolas que erraram, por onda e inimigo.
  const missSeen = new WeakSet<object>();
  const misses = new Map<string, number>();

  const draw = (tab: Tab, sig: string, html: () => string) => {
    if (lastSig[tab] === sig) return;
    lastSig[tab] = sig;
    panel.setBody(tab, html());
  };

  // Artes de cartas (opcional): pede as que estão na tela, 3 de cada vez, e redesenha quando chegam.
  // Chave negativa = versão grande, para o banner da ficha.
  const arts = new Map<number, CardArt | null>();
  const artQueue: number[] = [];
  let artBusy = 0, artVer = 0, artTimer = 0;
  const pumpArts = () => {
    while (artBusy < 3 && artQueue.length) {
      const id = artQueue.shift()!;
      artBusy++;
      void loadCardArt(Math.abs(id), id < 0).then((v) => {
        artBusy--;
        arts.set(id, v);
        artVer++;
        if (!artTimer) artTimer = window.setTimeout(() => { artTimer = 0; renderDexNow(); }, 400);
        pumpArts();
      });
    }
  };
  const wantArts = () => {
    if (!deps.getSettings().cardArt) return;
    const ids = [...panel.body("dex").querySelectorAll<HTMLElement>(".dx[data-root], [data-art]")].map((e) => Number(e.dataset.art ?? e.dataset.root));
    for (const id of ids) if (id && !arts.has(id) && !artQueue.includes(id)) artQueue.push(id);
    pumpArts();
  };

  const candyMemo = memoLast<CandyPick[]>();
  const renderDexNow = (force = false) => {
    const artOn = !!deps.getSettings().cardArt;
    const artMap = artOn ? arts : null;
    const now = Date.now();
    if (force || now - dexAt > DEX_REFRESH_MS) {
      dexRows = adapter.listDex();
      const evos = new Map((adapter.readSpeciesLines() ?? []).map((l) => [l.id, l.evos.map((e) => e.name)]));
      for (const r of dexRows) r.evos = evos.get(r.speciesId);
      dexAt = now;
      eggs = adapter.readEggs();
      eggState = adapter.readEggState();
      pokerus = adapter.readPokerus();
      const dataSig = dexRows.map((r) => `${r.speciesId}:${r.caughtAttr}:${r.natureAttr}:${r.abilityAttr}:${r.passiveAttr}:${r.candyCount}:${r.valueReduction ?? 0}:${r.eggMoves ?? 0}:${r.ivs.join(".")}`).join("|");
      if (dataSig !== dexDataSig) { dexDataSig = dataSig; dexVer++; }
    }
    const hunt = deps.getSettings().hunt ?? [];
    const huntShiny = deps.getSettings().huntShiny ?? {};
    for (const r of dexRows) { r.hunted = hunt.includes(r.speciesId); r.huntShiny = r.hunted && huntShiny[r.speciesId] !== undefined; r.pokerus = pokerus.includes(r.speciesId); }
    if (dexState.open !== null) {
      const id = dexState.open;
      if (!detailCache || detailCache.id !== id || detailCache.ver !== dexVer) {
        detailCache = { id, ver: dexVer, detail: adapter.readSpeciesDetail(id) };
      }
      const detail = detailCache.detail;
      if (detail) {
        let cached = sheetCache.get(id);
        if (!cached) {
          const chances = biomeTable ? encounterChances(biomeTable, detail.line) : null;
          const routes: SheetRoutes[] = (chances ?? []).slice(0, 3).map((c) => ({
            biome: c.biome,
            withMap: routeWithMap(biomeTable!, c.biome),
            withoutMap: routeWithoutMap(biomeTable!, c.biome),
            reachWithoutMap: reachChanceWithoutMap(biomeTable!, c.biome),
          }));
          cached = { chances, routes };
          if (biomeTable) sheetCache.set(id, cached);
        }
        const items = checklist(detail);
        const hunting = hunt.includes(id);
        const target = hunting ? huntShiny[id] ?? null : null, rate = target !== null ? adapter.readShinyRate() : null;
        const goal = (deps.getSettings().goals ?? []).find((g) => g.id === id) ?? null, row = adapter.readStock()?.get(id) ?? null;
        const picker = row && detail.caughtAttr !== 0n ? goalPicker(goal, goalKinds(row.passive, row.red), goal ? goalState(goal, row, detail.cost) : null) : "";
        const sig = JSON.stringify(["sheet", id, dexVer, !!biomeTable, hunting, target, rate, artOn && artVer, picker]);
        draw("dex", sig, () => renderSheet(detail, items, cached!.chances, cached!.routes, assets, hunting, artMap, target, rate, picker));
        wantArts();
        return;
      }
      dexState.open = null;
    }
    const candy = candyMemo([dexVer], () => candyPlan(dexRows, adapter.readSpeciesLines()));
    const sig = JSON.stringify([dexState, dexVer, hunt, huntShiny, eggs, eggState, Math.floor(now / 864e5), pokerus, artOn && artVer]);
    draw("dex", sig, () => renderDex(dexRows, dexState.filter, dexState.query, dexState.page, dexState.sort, assets, eggs, dexState.view, artMap, candy, eggState));
    wantArts();
  };

  const setGoal = (id: number, g: Goal | null) => panel.updateSettings({ goals: [...(deps.getSettings().goals ?? []).filter((x) => x.id !== id), ...(g ? [g] : [])] });
  const face = (id: number): Face => { const r = dexRows.find((x) => x.speciesId === id); return { name: r?.name ?? `#${id}`, icon: r?.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "" }; };
  const goalRows = (run: RunRecord | null, party: MonSnap[]): GoalRow[] => {
    const goals = deps.getSettings().goals ?? [], reg = goals.length ? adapter.readStock() : null;
    if (!reg) return [];
    tryBiomes();
    const here = new Set(Object.values(biomeHere()?.pool ?? {}).flatMap((t) => Object.values(t).flat()).map(Number));
    return goals.flatMap((goal) => {
      const s = reg.get(goal.id), r = dexRows.find((x) => x.speciesId === goal.id);
      if (!s || !r) return [];
      const best = biomeTable ? encounterChances(biomeTable, [{ id: goal.id, name: r.name }]).find((c) => c.pWild > 0)?.biome ?? null : null;
      return [{ goal, ...face(goal.id), ...goalState(goal, s, r.cost), run: run?.earned?.[goal.id]?.candy ?? 0, inTeam: party.some((m) => m.rootSpeciesId === goal.id), classic: !run || run.modeId === 0, cost: r.cost, red: s.red, here: !!run && here.has(goal.id), best }];
    });
  };
  const runBody = panel.body("run");
  runBody.addEventListener("click", (e) => {
    const t = e.target as HTMLElement, open = t.closest<HTMLElement>("[data-goal-open]"), drop = t.closest<HTMLElement>("[data-goal-drop]");
    if (drop) { setGoal(Number(drop.dataset.goalDrop), null); return; }
    if (!open) return;
    dexState.view = "mons"; dexState.open = Number(open.dataset.goalOpen);
    tryBiomes();
    panel.setTab("dex");
    renderDexNow();
    scroller().scrollTop = 0;
  });

  const dexBody = panel.body("dex");
  const scroller = (): HTMLElement => dexBody.closest<HTMLElement>(".rc") ?? dexBody;
  dexBody.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-act='dex-back']")) {
      dexState.open = null;
      renderDexNow();
      scroller().scrollTop = listScroll;
      return;
    }
    const goal = t.closest<HTMLElement>("[data-hunt-goal]");
    if (goal && dexState.open !== null) {
      const id = dexState.open, { [id]: _, ...rest } = deps.getSettings().huntShiny ?? {}, g = goal.dataset.huntGoal!;
      panel.updateSettings({ huntShiny: g === "any" ? rest : { ...rest, [id]: Number(g) as 0 | 1 | 2 | 3 } });
      renderDexNow();
      dexBody.querySelector<HTMLElement>(`[data-hunt-goal="${g}"]`)?.focus();
      return;
    }
    const pickGoal = t.closest<HTMLElement>("[data-goal]");
    if (pickGoal && dexState.open !== null) {
      const id = dexState.open, k = pickGoal.dataset.goal!, red = adapter.readStock()?.get(id)?.red ?? 0;
      setGoal(id, k === "none" ? null : { id, kind: k as Goal["kind"], ...(red ? { red } : {}) });
      renderDexNow();
      dexBody.querySelector<HTMLElement>(`[data-goal="${k}"]`)?.focus();
      return;
    }
    if (t.closest("[data-act='hunt-toggle']") && dexState.open !== null) {
      const id = dexState.open;
      const hunt = deps.getSettings().hunt ?? [];
      const { [id]: _, ...rest } = deps.getSettings().huntShiny ?? {};
      panel.updateSettings({ hunt: hunt.includes(id) ? hunt.filter((x) => x !== id) : [...hunt, id], huntShiny: rest });
      // A configuração chega pelo onSettings no mesmo tick; redesenha já.
      renderDexNow();
      return;
    }
    const card = t.closest<HTMLElement>("[data-root]");
    if (card) {
      listScroll = scroller().scrollTop;
      dexState.open = Number(card.dataset.root);
      tryBiomes();
      renderDexNow();
      scroller().scrollTop = 0;
      return;
    }
    const el = t.closest<HTMLElement>("[data-page],[data-view]");
    if (!el) return;
    if (el.dataset.view) { dexState.view = el.dataset.view as DexView; scroller().scrollTop = 0; }
    if (el.dataset.page) dexState.page = Number(el.dataset.page);
    renderDexNow();
  });
  dexBody.addEventListener("change", (e) => {
    const s = e.target as HTMLSelectElement, kind = s.dataset.dex;
    if (!kind) return;
    if (kind === "filter") dexState.filter = s.value as DexFilter; else dexState.sort = s.value as DexSort;
    dexState.page = 0;
    renderDexNow();
    dexBody.querySelector<HTMLElement>(`[data-dex="${kind}"]`)?.focus();
  });
  dexBody.addEventListener("keydown", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>("[data-root]");
    if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); card.click(); }
  });
  dexBody.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    if (!input.classList.contains("dex-search")) return;
    dexState.query = input.value;
    dexState.page = 0;
    renderDexNow();
    const next = dexBody.querySelector<HTMLInputElement>(".dex-search");
    if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
  });
  bindRunActions(panel.body("run"), () => tracker.current(), () => past);
  panel.body("daily").addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-daily]");
    if (!b) return;
    panel.updateSettings({ dailyReveal: b.dataset.daily === "1" });
    tick();
  });

  // Previsão da Daily: uma onda por vez, só nas telas paradas, para não travar o jogo.
  const FORECAST_GAP_MS = 40;
  let forecast: { key: string; run: Forecast | null } | null = null, forecastTimer = false;
  const dailyMemo = memoLast<DailyPlan | null>();
  const calm = () => { const p = adapter.readPhase(); return p === "CommandPhase" || p === PHASE.rewards; };
  const pumpForecast = () => {
    forecastTimer = false;
    const f = forecast?.run;
    if (!f || f.ready || !deps.getSettings().dailyReveal) return;
    if (calm()) f.step();
    if (!f.ready) { forecastTimer = true; setTimeout(pumpForecast, calm() ? FORECAST_GAP_MS : 500); } else tick();
  };
  const dailyNow = (party: MonSnap[], team: ReturnType<typeof teamNow>): { ready: boolean; plan: DailyPlan | null } => {
    const here = adapter.readBiomeId(), key = adapter.forecastKey();
    const lost = () => !!forecast?.run?.ready && here != null && forecast.run.paths.length > 0 && !fromHere(forecast.run.paths, lastWave, here);
    if (calm() && lastWave < 50 && (!forecast || forecast.key !== key || lost())) forecast = { key, run: adapter.startForecast() };
    const f = forecast?.run;
    if (f && !f.ready && !forecastTimer) { forecastTimer = true; setTimeout(pumpForecast, FORECAST_GAP_MS); }
    if (!f?.ready) return { ready: lastWave >= 50, plan: null };
    const plan = dailyMemo([f, lastWave, here, party.map((m) => [m.uid, m.speciesId, m.moves.map((x) => x.id).join()].join(":")).join("|")], () => {
      const paths = here == null ? null : fromHere(f.paths, lastWave, here);
      return paths ? planDaily(paths, party, team, linesNow(), lastWave) : null;
    });
    return { ready: true, plan };
  };
  /** Função para o texto seguir o idioma atual. */
  const addFail = () => ({
    full: tx("o time já tem 6"), points: tx("faltam pontos"), refused: tx("o jogo recusou (desafio ou Pokémon não capturado)"), busy: tx("feche o menu aberto no jogo e tente de novo"),
  });
  let movesVer = 0;
  /** Põe os sugeridos no time do jogo, um por vez: cada um espera o jogo carregar o anterior. */
  const addStarters = async (list: { id: number; name: string }[]) => {
    if (addUi.adding) return;
    addUi.adding = true;
    addUi.addMsg = "";
    tick();
    const failed: string[] = [];
    try {
      for (const p of list) {
        const r = await adapter.addStarter(p.id, starterChoice(adviseBuilds(adapter.readBuilds([p.id]))[0]));
        if (r !== "ok") failed.push(`${p.name}: ${addFail()[r]}`);
        if (r === "busy" || r === "full") break;
      }
    } catch (e) {
      console.warn("[RogueCompanion] adicionar ao time", e);
      failed.push(tx("Não consegui adicionar. O jogo pode ter sido atualizado"));
    }
    addUi.adding = false;
    addUi.addMsg = failed.length ? `${failed.join(". ")}.` : "";
    tick();
  };
  // Controles da sugestão de time: tamanho máximo, outra sugestão, fixar e excluir.
  panel.body("battle").addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const add = t.closest<HTMLElement>("[data-st-add], [data-st-add-all]");
    if (add) {
      const from = add.dataset.stAdd ? [add] : [...panel.body("battle").querySelectorAll<HTMLElement>("[data-st-add]")];
      void addStarters(from.map((x) => ({ id: Number(x.dataset.stAdd), name: x.dataset.name ?? "" })));
      return;
    }
    const use = t.closest<HTMLElement>("[data-st-moves]");
    if (use) {
      const id = Number(use.dataset.stMoves), ids = adviseBuilds(adapter.readBuilds([id]))[0]?.moves?.ids;
      if (ids) adapter.setStarterMoves(id, ids);
      movesVer++;
      tick();
      return;
    }
    const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    const b = t.closest<HTMLElement>("[data-st-max], [data-st-next], [data-st-pin], [data-st-ban], [data-st-unban], [data-st-tog], [data-st-style]");
    if (!b) return;
    const s = deps.getSettings();
    const pins = s.starterPins ?? [], bans = s.starterBans ?? [];
    if (b.dataset.stMax) { starterUi.max = Number(b.dataset.stMax) || 6; starterUi.variant = 0; }
    else if (b.dataset.stNext !== undefined) starterUi.variant++;
    else if (b.dataset.stStyle) {
      const k = b.dataset.stStyle as TeamStyle;
      starterUi.style = starterUi.style === k ? null : k;
      starterUi.variant = 0;
    }
    else if (b.dataset.stTog) {
      const k = b.dataset.stTog as "eternatus" | "hunt" | "cheap" | "pkrs";
      starterUi[k] = !starterUi[k];
      if (k !== "cheap") starterUi.variant = 0;
    }
    else if (b.dataset.stPin) {
      const id = Number(b.dataset.stPin);
      panel.updateSettings({ starterPins: toggle(pins, id), starterBans: bans.filter((x) => x !== id) });
      starterUi.variant = 0;
    } else if (b.dataset.stBan) {
      const id = Number(b.dataset.stBan);
      panel.updateSettings({ starterBans: toggle(bans, id), starterPins: pins.filter((x) => x !== id) });
      starterUi.variant = 0;
    } else panel.updateSettings({ starterBans: [] });
    tick();
  });
  panel.body("battle").addEventListener("change", (e) => {
    const sel = e.target as HTMLSelectElement;
    if (!sel.classList?.contains("st-type")) return;
    starterUi.type = sel.value === "" ? null : Number(sel.value);
    tick();
  });
  // Lembra quais detalhes de inimigo o usuário abriu, para o redesenho não fechar.
  panel.body("battle").addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    const uid = Number(d.dataset?.uid);
    if (!d.matches?.("details.more") || !Number.isFinite(uid)) return;
    memory.open = d.open ? [...new Set([...memory.open, uid])] : memory.open.filter((x) => x !== uid);
  }, true);

  /** Recompensa escolhida: item novo segurado ou, para itens de uso, o que mudou no time (bolas, golpes, natureza, nível, HP). */
  const chosenReward = (): string | null => {
    if (!rewardOptions) return null;
    const before = new Set(heldBeforeRewards);
    const added = adapter.readHeldItems().filter((h) => !before.has(h));
    const held = rewardOptions.find((o) => added.some((a) => a.startsWith(o.name)));
    if (held || !ctxBeforeRewards) return held?.name ?? null;
    return guessUsedReward(rewardOptions.filter((o) => o.source === "reward"), ctxBeforeRewards, adapter.readRewardContext())?.name ?? null;
  };

  let wasOnStarters = false;
  const buildMemo = memoLast<BuildAdvice[]>();
  const teamMemo = memoLast<{ team: TeamSuggestion | null; tiers: TierRow[] | null }>();
  const starterUi = { max: 6, type: null as number | null, variant: 0, eternatus: false, hunt: false, cheap: false, pkrs: false, style: null as TeamStyle | null };
  const addUi = { adding: false, addMsg: "" };
  const gtsMemo = memoLast<ReturnType<typeof rankGts>>();
  let clearedWave = 0, clearedBiome: number | null = null;
  // Leituras que deviam funcionar e falharam várias vezes seguidas: o jogo pode ter mudado por dentro.
  let badReads = 0;
  const selfCheck = createSelfCheck();
  let checkedAt = 0;
  let broken: string[] = [];
  function checkHealth(phase: string | null, raw: BattleSnap | null): void {
    let problem: string | null = null;
    if (phase === null) problem = tx("Não consigo ler a fase do jogo.");
    else if (phase === "CommandPhase" && !raw) problem = tx("Em batalha, mas não consigo ler a batalha.");
    else if (raw && [...raw.player, ...raw.enemy].some((m) => m.baseStats.length !== 6 || !m.types.length)) problem = tx("Dados de Pokémon incompletos.");
    else if (raw && raw.player.some((m) => !m.moves.length)) problem = tx("Não consigo ler os golpes do seu time.");
    badReads = problem ? badReads + 1 : 0;
    panel.setHealth(badReads >= 6 ? tx`${problem} O jogo pode ter sido atualizado; as sugestões podem estar erradas.` : brokenText(broken));
  }
  /** Partes que somem caladas quando o jogo muda por dentro: uma conferência por segundo, até cada uma funcionar. */
  function checkParts(phase: string | null, raw: BattleSnap | null): void {
    if (Date.now() - checkedAt < 1000) return;
    checkedAt = Date.now();
    const starters = phase === "SelectStarterPhase", playing = !!raw;
    broken = selfCheck([
      { label: tx("lista da Dex"), ok: () => (starters || playing ? adapter.listDex().length > 0 : null) },
      { label: tx("linhas evolutivas"), ok: () => (starters || playing ? !!adapter.readSpeciesLines()?.some((l) => l.evos.length) : null) },
      { label: tx("níveis de evolução"), ok: () => (playing ? !!(evoTable ??= adapter.readEvolutions()) : null) },
      { label: tx("biomas"), ok: () => (playing ? !!biomeTable : null) },
      { label: tx("sugestão de time"), ok: () => (starters ? !!adapter.readStarterScreen() && adapter.readStarters().some((x) => x.cost > 0) : null) },
      { label: tx("adicionar ao time"), ok: () => (starters ? adapter.canAddStarter() : null) },
      { label: tx("recompensas"), ok: () => (phase === PHASE.rewards ? !!adapter.readRewardOptions()?.length : null) },
      { label: tx("cálculo de dano do jogo"), ok: () => {
        const me = raw?.player[0], foe = raw?.enemy[0], m = me?.moves.find((x) => x.category !== 2);
        return phase === "CommandPhase" && me && foe && m ? adapter.simulateDamage(me.uid, foe.uid, m.id) !== null : null;
      } },
    ]);
  }

  let drawnLang = getLang();
  function tick(): void {
    newTick();
    if (drawnLang !== getLang()) {
      // Textos guardados no outro idioma: refaz tudo que aparece na tela.
      drawnLang = getLang();
      for (const k of Object.keys(lastSig)) delete lastSig[k as Tab];
      learnCache = null;
      detailCache = null;
      sheetCache.clear();
      checkedAt = 0;
    }
    tryBiomes();
    try {
      const s = deps.getSettings();
      const phase = adapter.readPhase();
      const raw = adapter.readBattle();
      if (raw) lastModeId = raw.modeId;
      const modeId = raw ? raw.modeId : lastModeId;
      const state = hiddenState(s, modeId);
      const allow = canUseHidden(s, modeId);
      panel.setHiddenState(state);
      const battle = raw ? redact(raw, allow) : null;
      checkParts(phase, raw);
      checkHealth(phase, raw);

      const inRewards = phase === PHASE.rewards;
      let reward: string | null = null;
      if (inRewards && prevPhase !== PHASE.rewards) {
        heldBeforeRewards = adapter.readHeldItems();
        ctxBeforeRewards = adapter.readRewardContext();
        if (!pickedDuringRewards) panel.setTab("battle");
      }
      if (inRewards) rewardOptions = adapter.readRewardOptions() ?? rewardOptions;
      if (!inRewards && prevPhase === PHASE.rewards) {
        reward = chosenReward();
        rewardOptions = null;
        pickedDuringRewards = false;
      }

      const learn = learnNow();
      if ((battle && !hadBattle) || (learn && !hadLearn)) panel.setTab("battle");
      hadLearn = !!learn;
      hadBattle = !!battle;
      prevPhase = phase;

      const ended = tracker.observe(phase, battle, reward, adapter.readFaint());
      if (ended) { past.push(ended); deps.saveRun(ended); savedWaves = ""; closing = ended; }
      for (const r of tracker.takeParked()) { past.push(r); deps.saveRun(r); }
      const lastThrow = adapter.watchCapture();
      if (lastThrow && lastThrow.result === "failed" && !missSeen.has(lastThrow)) {
        missSeen.add(lastThrow);
        const k = `${lastThrow.wave}:${lastThrow.uid}`;
        misses.set(k, (misses.get(k) ?? 0) + 1);
      }
      const threw = tracker.noteCapture(lastThrow);
      const cur = tracker.current();
      const again = cur ? past.findIndex((r) => r.id === cur.id) : -1;
      if (again >= 0) past.splice(again, 1);
      if (cur) {
        // Conferir previsões nunca pode derrubar o painel.
        try {
          const acc = cur.acc?.v === ENGINE ? cur.acc : emptyAccuracy();
          if (recorder.observe(phase, battle, adapter.readTurnLog(), allow, acc)) cur.acc = acc;
        } catch (e) { console.warn("[RogueCompanion] conferência", e); }
      }
      let gained = false;
      const outside = phase !== null && OUTSIDE_RUN.has(phase), owner = outside ? null : cur ?? closing;
      if (outside) closing = null;
      const read = owner ? adapter.readStock() : null;
      if (owner && read) {
        if (stock && stockRun === owner.id) gained = addEarned(owner, stock, read);
        else reconcile(owner, read);
        stockRun = owner.id;
        if (gained && !cur) deps.saveRun(owner);
      }
      if (read || outside) stock = read;
      const waveKey = cur ? `${cur.id}:${cur.waves.length}` : "";
      if (cur && (threw || gained || waveKey !== savedWaves)) { savedWaves = waveKey; deps.saveRun(cur); }

      // O número da aba é o de tarefas. Nas recompensas fica o último: aquela tela pede os golpes ideais só de quem está de pé.
      if (!cur) { todoCount = 0; todoAt = 0; }
      else if (panel.currentTab() !== "run" && !inRewards && Date.now() - todoAt > 2000) { todoAt = Date.now(); countTodos(todosNow(cur, adapter.readParty(), teamNow())); }
      panel.setBadge("run", todoCount ? String(todoCount) : null, todoCount ? tx`${todoCount} para fazer` : "");
      panel.setBadge("battle", inRewards && panel.currentTab() !== "battle" ? "●" : battle?.enemy.some((f) => f.shiny) ? "✦" : null);
      panel.setDaily(!!cur && lastModeId === DAILY_MODE_ID && lastWave > 0);

      const shinyUids = battle ? battle.enemy.filter((f) => f.shiny).map((f) => f.uid) : [];
      for (const uid of shinyUids) if (!beeped.has(uid)) { beeped.add(uid); if (s.shinySound) beep(); }
      const hunt = s.hunt ?? [];
      // Próximo bioma só depois de vencer a última onda do bioma; some quando a onda seguinte começa.
      // Uma run nova passa pela mesma onda, e o jogo troca o bioma antes de a onda seguinte carregar.
      if (battle) { lastWave = battle.wave; clearedWave = 0; }
      const won = phase === PHASE.waveEnd || inRewards || (!battle && !!cur && phase !== PHASE.gameOver && adapter.waveCleared(lastWave));
      if (won && lastWave > 0 && lastWave % 10 === 0 && clearedWave !== lastWave) { clearedWave = lastWave; clearedBiome = adapter.readBiomeId(); }
      const biomeTime = phase === "SelectBiomePhase" || (clearedWave > 0 && clearedWave === lastWave && clearedBiome === adapter.readBiomeId());
      const onStarters = phase === "SelectStarterPhase";
      if (onStarters && !wasOnStarters) panel.setTab("battle");
      wasOnStarters = onStarters;
      if (!onStarters) addUi.addMsg = "";
      if ((biomeTime || onStarters) && !dexRows.length) dexRows = adapter.listDex();

      // No modo compacto só a jogada (ou a recompensa) importa, seja qual for a aba guardada.
      const tab = s.compact ? "battle" : panel.currentTab();
      const next = biomeTime && tab === "battle" ? nextBiomes(hunt) : null;
      let team: TeamSuggestion | null | undefined;
      let tiers: TierRow[] | null = null;
      let builds: BuildAdvice[] = [];
      if (onStarters && tab === "battle") {
        const screen = adapter.readStarterScreen();
        if (screen) {
          const pins = s.starterPins ?? [], bans = s.starterBans ?? [];
          const huntIds = starterUi.hunt ? hunt : [];
          const key = JSON.stringify([screen.budget, screen.challenges, screen.modeId, screen.party, dexVer || dexRows.length, pokerus, starterUi, pins, bans, huntIds]);
          ({ team, tiers } = teamMemo([key], () => {
            if (!pokerus.length) pokerus = adapter.readPokerus();
            const full = { ...screen, starters: adapter.readStarters() };
            const dex = new Map(dexRows.map((r) => [r.speciesId, r as DexEntry]));
            const partyCost = full.starters.filter((x) => screen.party.includes(x.id)).reduce((a, x) => a + x.cost, 0);
            return {
              team: suggestTeam(full, dex, pokerus, screen.modeId === 0, { max: starterUi.max, lockedIds: screen.party, pins, bans, variant: starterUi.variant, hunt: huntIds, eternatus: starterUi.eternatus, style: starterUi.style, pkrs: starterUi.pkrs }),
              tiers: starterUi.type !== null ? typeTierList(full, dex, pokerus, starterUi.type, partyCost, bans, huntIds) : null,
            };
          }));
          // Passiva e habilidade mudam na própria tela de seleção: relê a cada 2 s.
          builds = buildMemo([screen.party.join(), movesVer, Math.floor(Date.now() / 2000)], () => (screen.party.length ? adviseBuilds(adapter.readBuilds(screen.party)) : []));
        }
      }

      const mini = (html: string) => { if (s.compact) panel.setMini(html); };
      const learnMini = learn && miniNote(learn.replace ?? tx("Não vale aprender"), learn.replace ? tx("Golpe novo no lugar de") : tx("Golpe novo"));
      if (tab === "battle" && inRewards) {
        const base = adapter.readRewardContext();
        const tm = teamOf(base.party);
        const seen = tracker.current()?.seen;
        const ctx = { ...base, seen, lines: linesNow(), teras: new Map(teraPicks(base.party, tm, lastModeId === 0 && lastWave >= 100).map((p) => [p.uid, p.type])) };
        let scored: ReturnType<typeof scoreRewards> | null = null;
        if (rewardOptions) {
          const sets = ideal.request(base.party.filter((m) => !m.fainted), (uid) => adapter.readRelearn(uid), runCtx());
          const key = JSON.stringify([rewardOptions, base, seen, [...ctx.teras], sets]);
          const options = rewardOptions;
          scored = rewardMemo([key], () => scoreRewards(options, { ...ctx, sets: sets.list, setsPending: sets.pending }));
        }
        const moves = scored ? transferMemo([JSON.stringify([base.party, base.wave])], () => transfers(ctx)) : [];
        const cost = scored ? adapter.readRerollCost() : null;
        const locked = cost != null && ctx.bag?.LOCK_CAPSULE && rewardOptions?.some((o) => o.source === "reward" && (o.tier ?? 0) >= 2) ? adapter.readLockedRerollCost() : null;
        const reroll = cost != null ? { cost, money: ctx.money, ...(locked ? { locked } : {}), ...(ctx.modeId === 3 ? { daily: ctx.wave ?? 1 } : {}) } : null;
        const top = scored?.filter((x) => x.source === "reward").sort((a, b) => b.score - a.score)[0];
        mini(top ? miniNote(top.name, tx("Recompensa"), top.score >= RECOMMEND_SCORE ? "" : "dimmed") : miniMessage(tx("Lendo as recompensas…")));
        draw("battle", JSON.stringify(["rewards", scored, reroll, learn, next, moves]), () => learnSection(learn) + renderRewards(scored, assets, reroll, moves) + nextBiomeSection(next));
      } else if (tab === "battle") {
        if (!battle) {
          const pins = s.starterPins ?? [];
          // GTS: o jogo mostra natureza e habilidade das ofertas; IVs só com informação escondida liberada.
          const groups = adapter.readGts();
          const gts = groups && gtsMemo([JSON.stringify([allow, groups.map((g) => [g.mine.uid, g.mine.level, g.offers.map((o) => o.uid)])])], () => {
            const shown = groups.map((g) => ({ ...g, offers: g.offers.map((o) => (allow ? o : { ...redactMon(o), nature: o.nature, abilityName: o.abilityName, abilityIndex: o.abilityIndex })) }));
            return rankGts(shown, adapter.readParty(), linesNow(), (o) => compareWithDex(o, adapter.readDex(o.speciesId, o.rootSpeciesId)),
              (def, t) => adapter.effectiveness(def.uid, t, -1), typeNames);
          });
          const enc = phase === "MysteryEncounterPhase" ? adapter.readEncounter() : null;
          const me = enc ? adviseEncounter(enc, adapter.readParty(), adapter.readRewardContext().money, (adapter.readCatchContext().balls ?? []).reduce((x, y) => x + y, 0)) : null;
          const trade = gts?.flatMap((r) => r.offers.filter((o) => o.best).map((o) => `${r.mine.name} → ${o.mon.name}`))[0];
          mini(learnMini ?? (gts ? miniNote(trade ?? tx("Não troque ninguém"), "GTS") : me ? miniNote(me.label, me.name) : miniMessage(tx("Nenhuma batalha agora"))));
          draw("battle", JSON.stringify(["none", next, learn, team, tiers, starterUi, addUi, pins, builds, gts, me]), () => encounterSection(me) + gtsSection(gts, assets) + buildSection(builds, assets) + starterSection(team, assets, { ...starterUi, pins, canHunt: hunt.length > 0, canPkrs: pokerus.length > 0, canAdd: team !== undefined && adapter.canAddStarter(), ...addUi }, tiers) + learnSection(learn) + nextBiomeSection(next)
            + (learn || team !== undefined || gts || me ? "" : emptyState(assets, "pb", tx("Nenhuma batalha agora. O painel atualiza sozinho quando um inimigo aparecer."))));
        } else {
          const eff = (def: MonSnap, type: number, atk: MonSnap) => adapter.effectiveness(def.uid, type, atk.uid, !allow);
          const damage = damageWith(allow);
          const dmg = (a: MonSnap, t: MonSnap, m: MonSnap["moves"][number]) => damage(a, t, m, battle);
          const catchCtx = adapter.readCatchContext();
          const capture = lastThrow && lastThrow.wave === battle.wave ? lastThrow : null;
          const choosing = phase === "SwitchPhase" && battle.bench.length > 0;
          const offer = adapter.readSwitchOffer();
          const sig = JSON.stringify([battle, state, catchCtx, hunt, s.huntShiny, next, learn, capture, choosing, offer]);
          if (lastSig.battle !== sig) {
            const dex = new Map<number, DexCompare>();
            const dexIvs = new Map<number, number[]>();
            for (const f of battle.enemy) {
              const entry = adapter.readDex(f.speciesId, f.rootSpeciesId);
              dex.set(f.uid, compareWithDex(f, entry, true));
              if (entry) dexIvs.set(f.uid, ownedLine(entry).ivs);
            }
            const fits = new Map<number, string>();
            const canCatch = battle.enemy.some((f) => f.catchable !== false || f.catchLater || f.shieldUp);
            const tm = canCatch ? teamNow() : null;
            const lines = canCatch ? linesNow() : null;
            // Starter forte na forma base: capturar rende doces para passiva, custo ou ovos.
            const candy = new Map<number, { text: string; tip: string }>();
            for (const f of battle.enemy) {
              const c = canCatch ? catchCandy(f, adapter.readDex(f.speciesId, f.rootSpeciesId), lines) : null;
              if (c) { candy.set(f.uid, c); dex.get(f.uid)?.reasons.push(`${c.text} | ${c.tip}`); }
            }
            if (tm && lines) {
              const party = adapter.readParty(true);
              for (const f of battle.enemy) {
                if (f.ivs && sum(f.ivs) < 90) continue;
                if (dex.get(f.uid)?.nature?.rank.verdict === "ruim") continue;
                // Time cheio: só vale se entra no lugar de alguém e o time fica melhor (atributos, IVs, cobertura, fraquezas).
                if (party.length >= 6) {
                  const up = upgradeFor(f, party, lines, lateNow());
                  if (up) fits.set(f.uid, tx`No lugar de ${up.out.name} | ${swapLines(up).slice(1).join("\n")}`);
                  continue;
                }
                const fit = teamFit(f.speciesId, party, tm, lines);
                // Só sugere quem fica forte: forma final com total alto.
                if (!fit || fit.bst < 420) continue;
                const what = [fit.stage !== f.name ? tx`Evolui para ${fit.stage}` : "", fit.covers.length ? tx`Cobre ${typeNames(fit.covers)}` : "", fit.resists.length ? tx`Resiste a ${typeNames(fit.resists)}` : ""].filter(Boolean).join("\n");
                fits.set(f.uid, tx`Bom pro time | ${what}`);
              }
            }
            if (canCatch && lastModeId === 3) {
              const party = adapter.readParty(true);
              for (const f of battle.enemy) {
                if (fits.has(f.uid)) continue;
                const body = dailyBody(f, party, lines, battle.wave);
                if (body) fits.set(f.uid, body.out ? tx`No lugar de ${body.out.name} | ${tx`${body.out.name} está com ${Math.round(body.out.hpFraction * 100)}% de HP, e na Daily quase não há cura`}` : tx`Mais um no time | ${tx("Na Daily quase não há cura: cada Pokémon a mais aguenta mais lutas")}`);
              }
            }
            // Caça só a shiny: o inimigo comum da espécie não conta.
            const hunted = new Set(battle.enemy.filter((f) => {
              if (!hunt.includes(f.rootSpeciesId)) return false;
              const target = s.huntShiny?.[f.rootSpeciesId];
              if (target === undefined) return true;
              const d = f.shiny ? adapter.readDex(f.rootSpeciesId, f.rootSpeciesId) : null;
              return f.shiny && (!d || !f.dexAttr || shinyHit(target, d.caughtAttr, BigInt(f.dexAttr)));
            }).map((f) => f.uid));
            // Bipe mais grave, uma vez por inimigo, para captura boa pro time ou da lista de caça.
            for (const f of battle.enemy) {
              const good = fits.has(f.uid) || (hunted.has(f.uid) && (f.catchable !== false || !!f.catchLater || !!f.shieldUp));
              if (good && !beeped.has(-f.uid)) { beeped.add(-f.uid); if (s.catchSound !== false && !shinyUids.includes(f.uid)) beep(660, 990); }
            }
            // Valor em "Poké Balls": shiny, caça e starter forte justificam bola rara.
            const value: Record<number, number> = {};
            for (const f of battle.enemy) {
              const d = dex.get(f.uid);
              const pw = starterPower(f.rootSpeciesId, lines);
              value[f.uid] = 6 + (d?.newSpecies ? 6 : 0) + (d?.newShiny ? 45 : f.shiny ? 10 : 0) + (hunted.has(f.uid) ? 25 : 0)
                + (fits.has(f.uid) ? 8 : 0) + (candy.has(f.uid) ? 4 : 0) + Math.max(0, (pw - 60) / 2) + (f.boss ? 6 : 0) + 2 * (d?.reasons.length ?? 0);
            }
            const thrown: Record<number, number> = {};
            for (const f of battle.enemy) thrown[f.uid] = misses.get(`${battle.wave}:${f.uid}`) ?? 0;
            const ballCtx = catchCtx ? { ...catchCtx, value, thrown } : undefined;
            const wanted = new Set(battle.enemy.filter((f) => canBeCaught(f) && (fits.has(f.uid) || hunted.has(f.uid) || (dex.get(f.uid)?.reasons.length ?? 0) > 0)).map((f) => f.uid));
            // Quem acabou de entrar por troca não sai de novo no turno seguinte.
            const uids = battle.player.map((m) => m.uid), old = lastField?.wave === battle.wave ? lastField.uids : uids;
            const swapped = battle.player.some((m) => m.firstTurn && !old.includes(m.uid)) && old.some((u) => battle.bench.some((m) => m.uid === u && m.hpFraction > 0));
            if (!swapped) lastField = { wave: battle.wave, uids };
            if (seenFoes.wave !== battle.wave) seenFoes = { wave: battle.wave, mons: new Map() };
            for (const f of battle.enemy) seenFoes.mons.set(f.uid, { ...f, statStages: [0, 0, 0, 0, 0, 0, 0], dots: [], firstTurn: true });
            const bench = battle.trainerLeft ? adapter.aliveFoes([...seenFoes.mons.keys()]).filter((u) => !battle.enemy.some((f) => f.uid === u)).map((u) => seenFoes.mons.get(u)!) : [];
            const { uids: catchUids, off: catchOff } = dropCostlyCatch(battle, wanted, ballCtx, dmg, eff);
            // Quem ainda escolhe a jogada enfrenta o inimigo já terastalizado.
            const ft = offer == null && !choosing ? withFoeTera(battle, dmg, eff) : { b: battle, dmg, eff };
            const first = recommend(ft.b, ft.dmg, ft.eff, catchUids, ballCtx);
            const swapOnly = battle.enemy.some((f) => catchUids.has(f.uid));
            const propose = turn({ ...ft, reserve: bench }, { canSwitch: !swapped });
            const refined = refine(ft.b, first, ft.dmg, ft.eff, { canSwitch: !swapped, ms: LOOK_MS, bench, swapOnly, propose });
            const picks = swapOnly ? refined : withCover(ft.b, refined, ft.dmg);
            const opening = offer != null ? openingSwap(battle, offer, dmg, eff, undefined, 2 * LOOK_MS) : null;
            const catcher = offer != null ? openingCatch(battle, offer, wanted, ballCtx, dmg, eff) : null;
            if (opening && catcher != null) { opening.swap = true; opening.list.sort((x, y) => Number(y.uid === catcher) - Number(x.uid === catcher)); }
            const send = opening ? opening.list : choosing ? entries(battle, dmg, eff, undefined, bench, 2 * LOOK_MS) : [];
            const plan = new Map(picks.flatMap((p) => { const a = actionOf(p, battle.player.find((m) => m.uid === p.attackerUid)!); return a ? [[p.attackerUid, a] as const] : []; }));
            const flee = !choosing && offer == null && !swapOnly && plan.size === battle.player.length ? fleeLook(battle, plan, dmg, eff, undefined, LOOK_MS) : null;
            recorder.picks(picks, battle);
            const out = renderBattle({
              battle, picks, send, opening: opening ? opening.swap : undefined, flee, risks: risks(ft.b, ft.dmg, ft.eff), threats: threats(ft.b, ft.dmg),
              dex, dexIvs, hidden: state, assets, effectiveness: eff, prev: memory,
              catchCtx: ballCtx, hunted, nextBiome: next, teamFit: fits, capture,
              keep: catchKeep(battle, catchUids, ballCtx), catchOff,
            });
            memory = out.memory;
            battleMini = out.mini;
            draw("battle", sig, () => learnSection(learn) + out.html);
            // A barra nasce no HP anterior e desliza até o atual no próximo quadro.
            const body = panel.body("battle");
            requestAnimationFrame(() => requestAnimationFrame(() => {
              body.querySelectorAll<HTMLElement>(".hp i[data-to]").forEach((i) => { i.style.width = `${i.dataset.to}%`; });
            }));
          }
          mini(learnMini ?? (battleMini || miniMessage(tx("Sem jogada sugerida"))));
        }
      } else if (tab === "run") {
        const party = adapter.readParty();
        const team = teamNow();
        const evos = evosNow(party);
        const now = todosNow(cur, party, team), { catches, sets, items, todos } = now;
        if (cur) countTodos(now);
        const teras = party.length ? teraPicks(party, team, lastModeId === 0 && lastWave >= 100) : [];
        const fights = cur ? fightsNow(cur, party) : [];
        const warns = new Map(items.map((r) => [r.mon.uid, r.items.filter((it) => it.warn).map((it) => `${it.name}: ${it.warn}`)]));
        if (!dexRows.length) dexRows = adapter.listDex();
        const goals = goalRows(cur, party), last = cur ?? past[past.length - 1];
        draw("run", JSON.stringify([cur, past.length, team, evos, catches, teras, items, sets, fights, goals, last?.earned]), () => renderRun(cur, past, assets, {
          now: todoSection(todos, sets.pending > 0) + fightsSection(fights, assets)
            + teamSection(team, assets, { party, evos, catches }) + goalsSection(goals),
          earned: earnedSection(last?.earned, cur ? tx("O que esta run rendeu") : tx("O que a run rendeu"), face),
          more: (goals.length ? "" : goalsHint()) + membersSection(assets, { party, kos: cur?.kos, faints: cur?.faints, warns }) + setsSection(sets, assets) + terasSection(teras, assets) + heldSection(items, assets) + accuracySection(sumAccuracy([...past.map((r) => r.acc), cur?.acc]), [...past, ...(cur ? [cur] : [])].flatMap((r) => r.throws ?? [])),
        }));
      } else if (tab === "daily") {
        const party = adapter.readParty(), reveal = s.dailyReveal;
        const daily = { wave: lastWave, reveal, ...(reveal ? dailyNow(party, teamNow()) : { ready: true, plan: null }) };
        draw("daily", JSON.stringify(daily), () => dailySection(daily, assets));
      } else if (tab === "dex") {
        renderDexNow();
      }
    } catch (e) {
      for (const k of Object.keys(lastSig)) delete lastSig[k as Tab];
      panel.showMessage(tx(READ_ERROR));
      console.warn("[RogueCompanion]", e);
    }
  }

  return {
    tick,
    userPickedTab(tab: Tab) {
      if (prevPhase === PHASE.rewards && tab !== "battle") pickedDuringRewards = true;
      delete lastSig[tab];
      tick();
    },
  };
}

const CAPTURE_RETRY_MS = 5000;
const CAPTURE_MAX_ATTEMPTS = 8;
const CAPTURE_WARN_AFTER = 3;

async function captureWithRetry(
  capture: () => Promise<unknown | null>,
  onFail: () => void,
): Promise<unknown | null> {
  for (let i = 0; i < CAPTURE_MAX_ATTEMPTS; i++) {
    const scene = await capture();
    if (scene) return scene;
    if (i + 1 === CAPTURE_WARN_AFTER) onFail();
    if (i + 1 < CAPTURE_MAX_ATTEMPTS) await new Promise((r) => setTimeout(r, Math.min(60_000, CAPTURE_RETRY_MS * 2 ** i)));
  }
  return null;
}
const TICK_MS = 500;

export async function start(): Promise<void> {
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }));
  const settings = await loadSettings();
  let current: Settings = settings;
  setLang(settings.lang === "pt" ? "pt" : "en");
  let loop: ReturnType<typeof createLoop> | null = null;
  const panel = mountPanel({
    settings,
    save: saveSettings,
    onSettings: (s) => { const other = s.lang !== current.lang; current = s; if (other) loop?.tick(); },
    onTab: (tab) => loop?.userPickedTab(tab),
    app: document.getElementById("app"),
  });
  panel.setBody(panel.currentTab(), loadingHtml());

  const scene = await captureWithRetry(() => captureScene(isBattleScene), () => panel.showMessage(tx(READ_ERROR)));
  let adapter: ReturnType<typeof createAdapter> | null = null;
  try { if (scene) adapter = createAdapter(scene); } catch { /* mostra a mensagem abaixo */ }
  if (!adapter) { panel.showMessage(tx(READ_ERROR)); return; }

  const assets = createAssets(adapter.textures(), adapter.windowType());
  panel.setContext({ game: adapter.game(), theme: { windowImage: assets.windowImage(), colors: assets.windowColors() } });
  const pastRuns = await loadRuns();
  loop = createLoop({ adapter, panel, assets, getSettings: () => current, saveRun, pastRuns });
  loop.tick();
  setInterval(() => loop!.tick(), TICK_MS);
}

const loadingHtml = () => `<div class="skel" role="status" aria-label="${tx("Procurando o jogo")}"><i></i><i></i><i class="short"></i><i></i><i class="short"></i></div>`;

if (location.hostname === "pokerogue.net") {
  void start();
}
