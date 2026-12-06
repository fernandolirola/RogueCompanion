// Ponto de entrada do mundo MAIN: captura a cena, monta o painel e roda o loop de 500 ms.
import { captureScene, isBattleScene } from "./capture";
import { createAdapter } from "./adapter";
import { PHASE } from "./constants";
import { damageFor } from "./damage";
import { compareWithDex, type DexCompare } from "./dex-compare";
import { canUseHidden, hiddenState, redact, type Settings, type Tab } from "./redact";
import { recommend, risks, suggestSwitch } from "./recommend";
import { scoreRewards } from "./rewards";
import { createTracker } from "./run-tracker";
import type { BattleSnap, BiomeTable, DexEntry, MonSnap, RewardContext, RewardOption, RunRecord, SpeciesDetail } from "./types";
import { encounterChances, reachChanceWithoutMap, routeWithMap, routeWithoutMap, type BiomeChance } from "./biomes";
import { checklist } from "./completion";
import { renderSheet, type SheetRoutes } from "./ui/tab-dex-sheet";
import { loadRuns, loadSettings, saveRun, saveSettings } from "./bridge-client";
import { createAssets, type Assets } from "./ui/assets";
import { mountPanel } from "./ui/panel";
import { renderBattle, emptyMemory, type RenderMemory } from "./ui/tab-battle";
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
};

type LoopPanel = {
  setTab(tab: Tab): void;
  setBody(tab: Tab, html: string): void;
  setHiddenState(s: "on" | "off" | "daily"): void;
  showMessage(text: string): void;
  currentTab(): Tab;
  body(tab: Tab): HTMLElement;
  setBadge?(tab: Tab, text: string | null): void;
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
/** Intervalo entre tentativas de ler a tabela de biomas até conseguir. */
const BIOME_RETRY_MS = 5_000;

export function createLoop(deps: LoopDeps) {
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
      dexDataSig = dexRows.map((r) => `${r.speciesId}:${r.caughtAttr}:${r.natureAttr}:${r.abilityAttr}:${r.passiveAttr}:${r.candyCount}:${r.ivs.join(".")}`).join("|");
    }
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
        const sig = JSON.stringify(["sheet", id, dexDataSig, !!biomeTable]);
        draw("dex", sig, () => renderSheet(detail, items, cached!.chances, cached!.routes, assets));
        return;
      }
      dexState.open = null;
    }
    const sig = JSON.stringify([dexState, dexDataSig]);
    draw("dex", sig, () => renderDex(dexRows, dexState.filter, dexState.query, dexState.page, dexState.sort, assets));
  };

  // Eventos da aba Dex e da aba Run (delegação no corpo de cada aba)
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
    const card = t.closest<HTMLElement>("[data-root]");
    if (card) {
      listScroll = scroller().scrollTop;
      dexState.open = Number(card.dataset.root);
      tryBiomes();
      renderDexNow();
      scroller().scrollTop = 0;
      return;
    }
    const el = t.closest<HTMLElement>("[data-filter],[data-page],[data-sort]");
    if (!el) return;
    if (el.dataset.filter) { dexState.filter = el.dataset.filter as DexFilter; dexState.page = 0; }
    if (el.dataset.page) dexState.page = Number(el.dataset.page);
    if (el.dataset.sort) { dexState.sort = el.dataset.sort as DexSort; dexState.page = 0; }
    renderDexNow();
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

      // Recompensas: entrada e saída da tela de itens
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

      if (battle && !hadBattle) panel.setTab("battle");
      hadBattle = !!battle;
      prevPhase = phase;

      const ended = tracker.observe(phase, battle, reward);
      if (ended) { past.push(ended); deps.saveRun(ended); savedWaves = 0; }
      const cur = tracker.current();
      if (cur && cur.waves.length !== savedWaves) { savedWaves = cur.waves.length; deps.saveRun(cur); }

      const runNow = tracker.current();
      panel.setBadge?.("run", runNow ? String(runNow.reachedWave) : null);
      panel.setBadge?.("rewards", inRewards ? "●" : null);

      const tab = panel.currentTab();
      if (tab === "battle") {
        if (!battle) {
          draw("battle", "none", () => emptyState(assets, "pb", "Nenhuma batalha agora. O painel atualiza sozinho quando um inimigo aparecer."));
        } else {
          const eff = (def: MonSnap, type: number, atk: MonSnap) => adapter.effectiveness(def.uid, type, atk.uid, !allow);
          const dmg = (a: MonSnap, t: MonSnap, m: MonSnap["moves"][number]) => damageFor({ adapter, allowHidden: allow, effectiveness: eff }, a, t, m);
          const sig = JSON.stringify([battle, state]);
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
            });
            memory = out.memory;
            draw("battle", sig, () => out.html);
            // A barra nasce no HP anterior e desliza até o atual no próximo quadro.
            const body = panel.body("battle");
            requestAnimationFrame(() => requestAnimationFrame(() => {
              body.querySelectorAll<HTMLElement>(".hp i[data-to]").forEach((i) => { i.style.width = `${i.dataset.to}%`; });
            }));
          }
        }
      } else if (tab === "run") {
        const cur = tracker.current();
        draw("run", JSON.stringify([cur, past.length]), () => renderRun(cur, past, assets));
      } else if (tab === "dex") {
        renderDexNow();
      } else if (tab === "rewards") {
        const scored = rewardOptions ? scoreRewards(rewardOptions, adapter.readRewardContext()) : null;
        const held = scored ? [] : adapter.readHeldItems();
        draw("rewards", JSON.stringify([scored, held]), () => renderRewards(scored, held, assets));
      }
    } catch (e) {
      for (const k of Object.keys(lastSig)) delete lastSig[k as Tab];
      panel.showMessage(READ_ERROR);
      console.warn("[RogueCompanion]", e);
    }
  }

  return {
    tick,
    /** Chamado quando o usuário clica numa aba. */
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

/** Tenta capturar a cena com espera crescente (5 s, 10 s, 20 s... até 60 s) e desiste depois de maxAttempts. */
export async function captureWithRetry(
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

declare const __RC_TEST__: boolean | undefined;
if (typeof __RC_TEST__ === "undefined" && typeof window !== "undefined" && location.hostname === "pokerogue.net") {
  void start();
}
