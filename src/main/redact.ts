import { DAILY_MODE_ID } from "./constants";
import type { BattleSnap, Goal, MonSnap } from "./types";

/** battle é "Agora" (luta ou recompensa), run é "Time". */
export type Tab = "battle" | "run" | "daily" | "dex";
/** A aba Recompensas virou parte de "Agora": configurações antigas continuam valendo. */
export const tabOf = (v: unknown): Tab | null => (v === "rewards" ? "battle" : v === "battle" || v === "run" || v === "daily" || v === "dex" ? v : null);

export type Settings = {
  lang: "en" | "pt";
  showHidden: boolean;
  cheatWarningAccepted: boolean;
  mode: "side" | "float";
  floatRect: { x: number; y: number; w: number; h: number } | null;
  sideWidth: number | null;
  tab: Tab;
  shinySound: boolean;
  /** Som quando aparece inimigo bom pro time ou da lista de caça. */
  catchSound: boolean;
  hunt: number[];
  /** Espécies da caça que só interessam shiny: starter e alvo (0 qualquer nível que falta, 1 a 3 um nível). */
  huntShiny?: Record<number, 0 | 1 | 2 | 3>;
  /** Metas de doces, uma por starter. */
  goals?: Goal[];
  /** Starters que a sugestão sempre inclui / nunca sugere. */
  starterPins: number[];
  starterBans: number[];
  /** Mostrar artes de cartas do TCG na Dex (baixadas da pokemontcg.io). */
  cardArt: boolean;
  /** Seções da aba Batalha recolhidas pelo usuário (data-fold). */
  folded?: string[];
  /** Guia da Daily: revelar as ondas ou só o que dá para ver. Sem valor, o painel pergunta. */
  dailyReveal?: boolean;
  /** Modo compacto: só a jogada, numa faixa. */
  compact?: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  lang: "en",
  showHidden: false,
  cheatWarningAccepted: false,
  mode: "side",
  floatRect: null,
  sideWidth: null,
  tab: "battle",
  shinySound: true,
  catchSound: true,
  hunt: [],
  starterPins: [],
  starterBans: [],
  cardArt: false,
};

export function canUseHidden(s: Settings, modeId: number | null): boolean {
  return s.showHidden && modeId !== null && modeId !== DAILY_MODE_ID;
}

export function hiddenState(s: Settings, modeId: number | null): "on" | "off" | "daily" {
  if (modeId === DAILY_MODE_ID) return "daily";
  return canUseHidden(s, modeId) ? "on" : "off";
}

export function redactMon(m: MonSnap): MonSnap {
  const revealed = new Set(m.revealedMoveIds);
  const il = m.illusion;
  const disguise = il
    ? { name: il.name, speciesId: il.speciesId, rootSpeciesId: il.speciesId, shiny: il.shiny, types: il.types, abilityName: "?", iconKey: "", iconFrame: "", illusion: null, rarity: null, rarityPct: null, dexAttr: undefined, formName: undefined, pool: undefined }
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
    // Com 4 golpes vistos o conjunto está completo; antes disso pode haver golpe mais forte escondido.
    movesComplete: revealed.size >= 4,
    teraType: m.terastallized ? m.teraType : null,
    teraNext: undefined,
  };
}

export function redact(b: BattleSnap, allowHidden: boolean): BattleSnap {
  if (allowHidden) return b;
  // O contador de sono não aparece no jogo, nem para os seus Pokémon.
  const noSleep = (m: MonSnap): MonSnap => ({ ...m, sleepTurns: undefined });
  // Contra selvagem o jogo mostra a natureza na tela de informações.
  const wild = !b.trainerLeft;
  return { ...b, player: b.player.map(noSleep), bench: b.bench.map(noSleep), enemy: b.enemy.map((m) => noSleep({ ...redactMon(m), nature: wild ? m.nature : null })) };
}
