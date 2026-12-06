import { DAILY_MODE_ID } from "./constants";
import type { BattleSnap, MonSnap } from "./types";

export type Tab = "battle" | "run" | "dex" | "rewards";

export type Settings = {
  showHidden: boolean;
  cheatWarningAccepted: boolean;
  mode: "side" | "float";
  floatRect: { x: number; y: number; w: number; h: number } | null;
  sideWidth: number | null;
  tab: Tab;
  shinySound: boolean;
  hunt: number[];
};

export const DEFAULT_SETTINGS: Settings = {
  showHidden: false,
  cheatWarningAccepted: false,
  mode: "side",
  floatRect: null,
  sideWidth: null,
  tab: "battle",
  shinySound: true,
  hunt: [],
};

export function canUseHidden(s: Settings, modeId: number | null): boolean {
  return s.showHidden && modeId !== null && modeId !== DAILY_MODE_ID;
}

export function hiddenState(s: Settings, modeId: number | null): "on" | "off" | "daily" {
  if (modeId === DAILY_MODE_ID) return "daily";
  return canUseHidden(s, modeId) ? "on" : "off";
}

function redactMon(m: MonSnap): MonSnap {
  const revealed = new Set(m.revealedMoveIds);
  const il = m.illusion;
  const disguise = il
    ? { name: il.name, speciesId: il.speciesId, rootSpeciesId: il.speciesId, shiny: il.shiny, types: il.types, abilityName: "?", iconKey: "", iconFrame: "", illusion: null, rarity: null, rarityPct: null, dexAttr: undefined, formName: undefined }
    : {};
  return {
    ...m,
    ...disguise,
    ivs: null,
    nature: null,
    stats: null,
    hp: NaN,
    maxHp: NaN,
    moves: m.moves.filter((mv) => revealed.has(mv.id)),
    teraType: m.terastallized ? m.teraType : null,
  };
}

export function redact(b: BattleSnap, allowHidden: boolean): BattleSnap {
  if (allowHidden) return b;
  return { ...b, enemy: b.enemy.map(redactMon) };
}
