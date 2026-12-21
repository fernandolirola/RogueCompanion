// Interfaces que o laço usa: o adaptador do jogo, o painel e as dependências injetadas (os testes passam versões falsas).
import type { Settings, Tab } from "./redact";
import type { EncounterSnap, FaintEvent, HeldItem, GtsGroup, StarterBuild, StarterInfo, StarterScreen, BattleSnap, BiomeTable, DexEntry, EggInfo, EvoInfo, MonSnap, MoveSnap, RewardContext, RewardOption, RunRecord, SpeciesDetail } from "./types";
import type { CaptureLog } from "./catch";
import type { Assets } from "./ui/assets";
import type { DexRow } from "./ui/tab-dex";

export type LoopAdapter = {
  readPhase(): string | null;
  readBattle(): BattleSnap | null;
  readParty(withFainted?: boolean): MonSnap[];
  readDex(speciesId: number, rootSpeciesId: number): DexEntry | null;
  listDex(): DexRow[];
  simulateDamage(a: number, t: number, m: number): number | null;
  effectiveness(defUid: number, type: number, atkUid: number, useIllusion?: boolean): number;
  readRewardOptions(): RewardOption[] | null;
  readRewardContext(): RewardContext;
  readHeldItems(): string[];
  captureBiomes?(): BiomeTable | null;
  readSpeciesDetail?(rootId: number): SpeciesDetail | null;
  readFaint?(): FaintEvent | null;
  readHeldBy?(): Record<number, HeldItem[]>;
  readCatchContext?(): { balls: number[]; dexCount: number; charm?: number; daily?: boolean; fresh?: boolean };
  watchCapture?(): CaptureLog | null;
  readBiomeId?(): number | null;
  readRerollCost?(): number | null;
  readLearnMove?(): { uid: number; move: MoveSnap } | null;
  readRelearn?(uid: number): MoveSnap[];
  readEvolutions?(): Map<number, EvoInfo[]> | null;
  readEggs?(): EggInfo[];
  readPokerus?(): number[];
  readStarterScreen?(): StarterScreen | null;
  readSpeciesLines?(): StarterInfo[] | null;
  readUnlocks?(rootId: number): { eggBits: number; passive: boolean; abilityAttr: number };
  readCurrentPool?(): Record<number, number[]> | null;
  readBuilds?(rootIds: number[]): StarterBuild[];
  readGts?(): GtsGroup[] | null;
  readEncounter?(): EncounterSnap | null;
};

export type LoopPanel = {
  setTab(tab: Tab): void;
  setBody(tab: Tab, html: string): void;
  setHiddenState(s: "on" | "off" | "daily"): void;
  showMessage(text: string): void;
  currentTab(): Tab;
  body(tab: Tab): HTMLElement;
  setBadge?(tab: Tab, text: string | null): void;
  setHealth?(problem: string | null): void;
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
