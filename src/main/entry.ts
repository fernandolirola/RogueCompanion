import { captureScene, isBattleScene } from "./capture";
import { createAdapter } from "./adapter";
import { PHASE } from "./constants";
import { damageFor } from "./damage";
import { compareWithDex, type DexCompare } from "./dex-compare";
import { canUseHidden, hiddenState, redact, type Settings, type Tab } from "./redact";
import { recommend, risks, suggestSwitch } from "./recommend";
import { scoreRewards } from "./rewards";
import { createTracker } from "./run-tracker";
import type { BattleSnap, BiomeTable, DexEntry, EggInfo, EvoInfo, MonSnap, MoveSnap, RewardContext, RewardOption, RunRecord, SpeciesDetail } from "./types";
import { adviseLearn } from "./learn";
import { encounterChances, reachChanceWithoutMap, routeWithMap, routeWithoutMap, transitionsWithoutMap, type BiomeChance } from "./biomes";
import { analyzeTeam } from "./type-chart";
import { checklist } from "./completion";
import { renderSheet, type SheetRoutes } from "./ui/tab-dex-sheet";
import { loadRuns, loadSettings, saveRun, saveSettings } from "./bridge-client";
import { createAssets, type Assets } from "./ui/assets";
import { mountPanel } from "./ui/panel";
import { learnSection, renderBattle, emptyMemory, nextBiomeSection, teamSection, type NextBiome, type RenderMemory, type UpcomingEvo } from "./ui/tab-battle";
import { renderDex, type DexFilter, type DexRow, type DexSort } from "./ui/tab-dex";
import { renderRewards } from "./ui/tab-rewards";
import { bindRunActions, renderRun } from "./ui/tab-run";
import { READ_ERROR, emptyState } from "./ui/text";

type LoopAdapter = {
  readPhase(): string | null;
  readBattle(): BattleSnap | null;
  readParty(): MonSnap[];
  readDex(speciesId: number, rootSpeciesId: number): DexEntry | null;
  listDex(): DexRow[];
  simulateDamage(a: number, t: number, m: number): number | null;
  effectiveness(defUid: number, type: number, atkUid: number, useIllusion?: boolean): number;
  readRewardOptions(): RewardOption[] | null;
  readRewardContext(): RewardContext;
  readHeldItems(): string[];
  captureBiomes?(): BiomeTable | null;
  readSpeciesDetail?(rootId: number): SpeciesDetail | null;
  readCatchContext?(): { balls: number[]; dexCount: number };
  readBiomeId?(): number | null;
  readRerollCost?(): number | null;
  readLearnMove?(): { uid: number; move: MoveSnap } | null;
  readEvolutions?(): Map<number, EvoInfo[]> | null;
  readEggs?(): EggInfo[];
};

type LoopPanel = {
  setTab(tab: Tab): void;
  setBody(tab: Tab, html: string): void;
  setHiddenState(s: "on" | "off" | "daily"): void;
  showMessage(text: string): void;
  currentTab(): Tab;
  body(tab: Tab): HTMLElement;
  setBadge?(tab: Tab, text: string | null): void;
  updateSettings?(p: Partial<Settings>): void;
};

export type LoopDeps = {
  adapter: LoopAdapter;
  panel: LoopPanel;
  assets: Assets;
  getSettings: () => Settings;
  saveRun: (r: RunRecord) => void;
  pastRuns: RunRecord[];
};

const DEX_REFRESH_MS = 10_000;
const BIOME_RETRY_MS = 5_000;

function createLoop(deps: LoopDeps) {
  const { adapter, panel, assets } = deps;
  const tracker = createTracker();
  const past = deps.pastRuns;
  tracker.resumeFrom(past);
  const openRun = past.length && past[past.length - 1].endedAt === null ? past.pop()! : null;
  let savedWaves = openRun ? openRun.waves.length : 0;
  let dexDataSig = "";
  const lastSig: Partial<Record<Tab, string>> = {};
  let memory: RenderMemory = emptyMemory();
  let prevPhase: string | null = null;
  let hadBattle = false;
  let pickedDuringRewards = false;
  let lastModeId: number | null = null;
  let rewardOptions: RewardOption[] | null = null;
  let heldBeforeRewards: string[] = [];
  let dexRows: DexRow[] = [];
  let dexAt = 0;
  const dexState: { filter: DexFilter; query: string; page: number; sort: DexSort; open: number | null } = { filter: "all", query: "", page: 0, sort: "dex", open: null };
  let biomeTable: BiomeTable | null = null;
  let biomeTriedAt = 0;
  let listScroll = 0;
  let detailCache: { id: number; sig: string; detail: SpeciesDetail | null } | null = null;
  const sheetCache = new Map<number, { chances: BiomeChance[] | null; routes: SheetRoutes[] }>();
  const tryBiomes = () => {
    if (biomeTable || Date.now() - biomeTriedAt < BIOME_RETRY_MS) return;
    biomeTriedAt = Date.now();
    biomeTable = adapter.captureBiomes?.() ?? null;
    if (biomeTable) sheetCache.clear();
  };

  // Linha evolutiva de cada starter caçado, para achar a espécie nos pools dos biomas.
  const lineCache = new Map<number, number[]>();
  const huntLine = (root: number): number[] => {
    if (!lineCache.has(root)) lineCache.set(root, adapter.readSpeciesDetail?.(root)?.line.map((l) => l.id) ?? [root]);
    return lineCache.get(root)!;
  };
  const nextBiomes = (hunt: number[]): NextBiome[] | null => {
    const cur = adapter.readBiomeId?.();
    const info = biomeTable && cur != null ? biomeTable.get(cur) : undefined;
    if (!biomeTable || !info) return null;
    if (!dexRows.length) dexRows = adapter.listDex();
    const caught = new Map(dexRows.map((r) => [r.speciesId, r.caughtAttr]));
    const names = new Map(dexRows.map((r) => [r.speciesId, r.name]));
    return [...transitionsWithoutMap(info)].map(([biome, chanceNoMap]) => {
      const ids = new Set<number>();
      for (const tier of Object.values(biomeTable!.get(biome)?.pool ?? {})) for (const list of Object.values(tier)) for (const id of list) ids.add(Number(id));
      const huntNames = hunt.filter((root) => huntLine(root).some((id) => ids.has(id))).map((root) => names.get(root) ?? `#${root}`);
      const uncaught = [...ids].filter((id) => caught.has(id) && !caught.get(id)).length;
      return { biome, chanceNoMap, huntNames, uncaught };
    }).sort((a, b) => b.huntNames.length - a.huntNames.length || b.chanceNoMap - a.chanceNoMap);
  };
  let evoTable: Map<number, EvoInfo[]> | null = null;
  let evoTriedAt = 0;
  const EVO_WINDOW = 10;
  const evosNow = (party: MonSnap[]): UpcomingEvo[] => {
    if (!evoTable && Date.now() - evoTriedAt > BIOME_RETRY_MS) { evoTriedAt = Date.now(); evoTable = adapter.readEvolutions?.() ?? null; }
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
  const learnNow = () => {
    const l = adapter.readLearnMove?.();
    if (!l) return null;
    const party = adapter.readParty();
    const mon = party.find((p) => p.uid === l.uid);
    return mon ? adviseLearn(mon, l.move, party) : null;
  };
  let eggs: EggInfo[] = [];
  let eggsOpen = false;
  const teamNow = () => {
    const party = adapter.readParty();
    return party.length ? analyzeTeam(party, (def, t) => adapter.effectiveness(def.uid, t, -1)) : null;
  };
  const beeped = new Set<number>();
  let audio: AudioContext | null = null;
  const beep = () => {
    try {
      audio ??= new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(880, audio.currentTime); o.frequency.setValueAtTime(1320, audio.currentTime + 0.12);
      g.gain.setValueAtTime(0.08, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.35);
    } catch { /* sem áudio */ }
  };

  const draw = (tab: Tab, sig: string, html: () => string) => {
    if (lastSig[tab] === sig) return;
    lastSig[tab] = sig;
    panel.setBody(tab, html());
  };

  const renderDexNow = (force = false) => {
    const now = Date.now();
    if (force || now - dexAt > DEX_REFRESH_MS) {
      dexRows = adapter.listDex();
      dexAt = now;
      eggs = adapter.readEggs?.() ?? [];
      dexDataSig = dexRows.map((r) => `${r.speciesId}:${r.caughtAttr}:${r.natureAttr}:${r.abilityAttr}:${r.passiveAttr}:${r.candyCount}:${r.ivs.join(".")}`).join("|");
    }
    const hunt = deps.getSettings().hunt ?? [];
    for (const r of dexRows) r.hunted = hunt.includes(r.speciesId);
    if (dexState.open !== null) {
      const id = dexState.open;
      if (!detailCache || detailCache.id !== id || detailCache.sig !== dexDataSig) {
        detailCache = { id, sig: dexDataSig, detail: adapter.readSpeciesDetail?.(id) ?? null };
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
        const sig = JSON.stringify(["sheet", id, dexDataSig, !!biomeTable, hunting]);
        draw("dex", sig, () => renderSheet(detail, items, cached!.chances, cached!.routes, assets, hunting));
        return;
      }
      dexState.open = null;
    }
    const sig = JSON.stringify([dexState, dexDataSig, hunt, eggs, eggsOpen]);
    draw("dex", sig, () => renderDex(dexRows, dexState.filter, dexState.query, dexState.page, dexState.sort, assets, eggs, eggsOpen));
  };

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
    if (t.closest("[data-act='hunt-toggle']") && dexState.open !== null) {
      const id = dexState.open;
      const hunt = deps.getSettings().hunt ?? [];
      panel.updateSettings?.({ hunt: hunt.includes(id) ? hunt.filter((x) => x !== id) : [...hunt, id] });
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
    const el = t.closest<HTMLElement>("[data-page],[data-sort]");
    if (!el) return;
    if (el.dataset.page) dexState.page = Number(el.dataset.page);
    if (el.dataset.sort) { dexState.sort = el.dataset.sort as DexSort; dexState.page = 0; }
    renderDexNow();
  });
  dexBody.addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    if (d.matches?.("details[data-eggs]")) eggsOpen = d.open;
  }, true);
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
  let runsOpen = false;
  panel.body("run").addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    if (d.matches?.("details[data-runs]")) runsOpen = d.open;
  }, true);
  dexBody.addEventListener("change", (e) => {
    const sel = e.target as HTMLSelectElement;
    if (!sel.classList?.contains("dex-filter")) return;
    dexState.filter = sel.value as DexFilter;
    dexState.page = 0;
    renderDexNow();
  });
  // Lembra quais detalhes de inimigo o usuário abriu, para o redesenho não fechar.
  panel.body("battle").addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    const uid = Number(d.dataset?.uid);
    if (!d.matches?.("details.more") || !Number.isFinite(uid)) return;
    memory.open = d.open ? [...new Set([...memory.open, uid])] : memory.open.filter((x) => x !== uid);
  }, true);

  /** Recompensa escolhida: nome de opção que passou a aparecer nos itens do time. */
  const chosenReward = (): string | null => {
    if (!rewardOptions) return null;
    const before = new Set(heldBeforeRewards);
    const added = adapter.readHeldItems().filter((h) => !before.has(h));
    const hit = rewardOptions.find((o) => added.some((a) => a.startsWith(o.name)));
    return hit?.name ?? null;
  };

  function tick(): void {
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

      const inRewards = phase === PHASE.rewards;
      let reward: string | null = null;
      if (inRewards && prevPhase !== PHASE.rewards) {
        heldBeforeRewards = adapter.readHeldItems();
        if (!pickedDuringRewards) panel.setTab("rewards");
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

      const ended = tracker.observe(phase, battle, reward);
      if (ended) { past.push(ended); deps.saveRun(ended); savedWaves = 0; }
      const cur = tracker.current();
      if (cur && cur.waves.length !== savedWaves) { savedWaves = cur.waves.length; deps.saveRun(cur); }

      const runNow = tracker.current();
      panel.setBadge?.("run", runNow ? String(runNow.reachedWave) : null);
      panel.setBadge?.("rewards", inRewards ? "●" : null);
      panel.setBadge?.("battle", battle?.enemy.some((f) => f.shiny) ? "✦" : null);

      const shinyUids = battle ? battle.enemy.filter((f) => f.shiny).map((f) => f.uid) : [];
      for (const uid of shinyUids) if (!beeped.has(uid)) { beeped.add(uid); if (s.shinySound) beep(); }
      const hunt = s.hunt ?? [];
      const biomeTime = phase === "SelectBiomePhase" || (!!battle && battle.wave % 10 === 0);
      const next = biomeTime ? nextBiomes(hunt) : null;

      const tab = panel.currentTab();
      if (tab === "battle") {
        if (!battle) {
          draw("battle", JSON.stringify(["none", next, learn]), () => learnSection(learn) + nextBiomeSection(next)
            + (learn ? "" : emptyState(assets, "pb", "Nenhuma batalha agora. O painel atualiza sozinho quando um inimigo aparecer.")));
        } else {
          const eff = (def: MonSnap, type: number, atk: MonSnap) => adapter.effectiveness(def.uid, type, atk.uid, !allow);
          const dmg = (a: MonSnap, t: MonSnap, m: MonSnap["moves"][number]) => damageFor({ adapter, allowHidden: allow, effectiveness: eff }, a, t, m);
          const catchCtx = adapter.readCatchContext?.();
          const sig = JSON.stringify([battle, state, catchCtx, hunt, next, learn]);
          if (lastSig.battle !== sig) {
            const dex = new Map<number, DexCompare>();
            const dexIvs = new Map<number, number[]>();
            for (const f of battle.enemy) {
              const entry = adapter.readDex(f.speciesId, f.rootSpeciesId);
              dex.set(f.uid, compareWithDex(f, entry));
              if (entry) dexIvs.set(f.uid, entry.ivs);
            }
            const out = renderBattle({
              battle, picks: recommend(battle, dmg, eff), risks: risks(battle, dmg, eff), swap: suggestSwitch(battle, dmg, eff),
              dex, dexIvs, hidden: state, assets, effectiveness: eff, prev: memory,
              catchCtx, hunt, nextBiome: next,
            });
            memory = out.memory;
            draw("battle", sig, () => learnSection(learn) + out.html);
            // A barra nasce no HP anterior e desliza até o atual no próximo quadro.
            const body = panel.body("battle");
            requestAnimationFrame(() => requestAnimationFrame(() => {
              body.querySelectorAll<HTMLElement>(".hp i[data-to]").forEach((i) => { i.style.width = `${i.dataset.to}%`; });
            }));
          }
        }
      } else if (tab === "run") {
        const cur = tracker.current();
        const party = adapter.readParty();
        const team = teamNow();
        const evos = evosNow(party);
        draw("run", JSON.stringify([cur, past.length, team, evos, runsOpen]), () => renderRun(cur, past, assets, teamSection(team, assets, true, evos), runsOpen));
      } else if (tab === "dex") {
        renderDexNow();
      } else if (tab === "rewards") {
        const ctx = adapter.readRewardContext();
        const scored = rewardOptions ? scoreRewards(rewardOptions, ctx) : null;
        const held = scored ? [] : adapter.readHeldItems();
        const cost = scored ? adapter.readRerollCost?.() ?? null : null;
        const reroll = cost != null ? { cost, money: ctx.money } : null;
        draw("rewards", JSON.stringify([scored, held, reroll]), () => renderRewards(scored, held, assets, reroll));
      }
    } catch (e) {
      for (const k of Object.keys(lastSig)) delete lastSig[k as Tab];
      panel.showMessage(READ_ERROR);
      console.warn("[RogueCompanion]", e);
    }
  }

  return {
    tick,
    userPickedTab(tab: Tab) {
      if (prevPhase === PHASE.rewards && tab !== "rewards") pickedDuringRewards = true;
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
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  maxAttempts = CAPTURE_MAX_ATTEMPTS,
): Promise<unknown | null> {
  for (let i = 0; i < maxAttempts; i++) {
    const scene = await capture();
    if (scene) return scene;
    if (i + 1 === Math.min(CAPTURE_WARN_AFTER, maxAttempts)) onFail();
    if (i + 1 < maxAttempts) await sleep(Math.min(60_000, CAPTURE_RETRY_MS * 2 ** i));
  }
  return null;
}
const TICK_MS = 500;

export async function start(): Promise<void> {
  if (document.readyState !== "complete") await new Promise((r) => addEventListener("load", r, { once: true }));
  const settings = await loadSettings();
  let current: Settings = settings;
  let loop: ReturnType<typeof createLoop> | null = null;
  const panel = mountPanel({
    settings,
    save: saveSettings,
    onSettings: (s) => { current = s; },
    onTab: (tab) => loop?.userPickedTab(tab),
    app: document.getElementById("app"),
  });
  panel.setBody(panel.currentTab(), LOADING_HTML);

  const scene = await captureWithRetry(() => captureScene(isBattleScene), () => panel.showMessage(READ_ERROR));
  let adapter: ReturnType<typeof createAdapter> | null = null;
  try { if (scene) adapter = createAdapter(scene); } catch { /* mostra a mensagem abaixo */ }
  if (!adapter) { panel.showMessage(READ_ERROR); return; }

  const assets = createAssets(adapter.textures(), adapter.windowType());
  panel.setContext({ game: adapter.game(), theme: { windowImage: assets.windowImage(), colors: assets.windowColors() } });
  const pastRuns = await loadRuns();
  loop = createLoop({ adapter, panel, assets, getSettings: () => current, saveRun, pastRuns });
  loop.tick();
  setInterval(() => loop!.tick(), TICK_MS);
}

const LOADING_HTML = `<div class="skel" role="status" aria-label="Procurando o jogo"><i></i><i></i><i class="short"></i><i></i><i class="short"></i></div>`;

if (location.hostname === "pokerogue.net") {
  void start();
}
