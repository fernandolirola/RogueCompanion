import { lazy, tx } from "../i18n";
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

export function esc(s: unknown): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

export const TYPE_LABELS = lazy([
  "Normal", "Lutador", "Voador", "Venenoso", "Terrestre", "Pedra", "Inseto", "Fantasma", "Aço",
  "Fogo", "Água", "Planta", "Elétrico", "Psíquico", "Gelo", "Dragão", "Sombrio", "Fada",
]);
/** Variáveis CSS do fundo da arte oficial: as cores dos tipos da espécie (o segundo repete o primeiro se for tipo único). */
export const artVars = (types: number[] | undefined): string => {
  const a = TYPE_COLORS[types?.[0] ?? -1] ?? "#6b6478", b = TYPE_COLORS[types?.[1] ?? -1] ?? a;
  return `--t1:${a};--t2:${b}`;
};

export const typeNames = (types: number[]): string => types.map((t) => TYPE_LABELS[t] ?? "?").join(", ");

export const turnsText = (t: number): string => { const n = Math.max(1, Math.round(t)); return `${n} ${plural(n, tx("turno"), tx("turnos"))}`; };

/** Tipo pela imagem do jogo, ou por etiqueta colorida se ela não carregou. */
export function typeTag(assets: { typeBadge(t: number): string }, t: number, cls = "tbadge sm"): string {
  const u = assets.typeBadge(t), label = TYPE_LABELS[t] ?? "?";
  return u ? `<img class="${cls}" src="${u}" alt="${label}">` : `<span class="type" style="background:${TYPE_COLORS[t] ?? "#888"}">${label}</span>`;
}

/** Pontos acesos até lit. */
export const pips = (lit: number, total = 5): string => Array.from({ length: total }, (_, i) => `<i${i < lit ? ' class="on"' : ""}></i>`).join("");

export function download(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const TYPE_COLORS = [
  "#A8A878", "#C03028", "#A890F0", "#A040A0", "#E0C068", "#B8A038", "#A8B820", "#705898", "#B8B8D0",
  "#F08030", "#6890F0", "#78C850", "#F8D030", "#F85888", "#98D8D8", "#7038F8", "#705848", "#EE99AC",
];
export const STAT_LABELS = ["HP", "Atk", "Def", "SpA", "SpD", "Spe"];
export const MODE_NAMES = lazy(["Clássico", "Infinito", "Infinito com fusões", "Daily Run", "Desafio"]);

export const HIDDEN_STATE_TEXT = lazy({
  on: "Info escondida ligada",
  off: "Info escondida desligada",
  daily: "Bloqueada no Daily Run",
} as const);

export function emptyState(assets: { item(name: string): string } | undefined, itemName: string, text: string): string {
  const u = assets?.item(itemName) ?? "";
  return `<div class="empty">${u ? `<img class="empty-ic" src="${u}" alt="">` : ""}<p>${esc(text)}</p></div>`;
}

export const READ_ERROR = "Não consegui ler o jogo. Pode ter saído uma atualização do PokeRogue.";

export function multLabel(x: number): { cls: string; text: string } {
  if (x === 0) return { cls: "x0", text: "×0" };
  if (x >= 4) return { cls: "x2", text: "×4" };
  if (x >= 2) return { cls: "x2", text: "×2" };
  if (x === 1) return { cls: "x1", text: "×1" };
  if (x >= 0.5) return { cls: "xq", text: "×½" };
  return { cls: "xq", text: "×¼" };
}

/** Raridade do item na recompensa (ModifierTier) e a bola que o jogo mostra embaixo dele. */
export const TIER_LABELS = lazy(["Comum", "Ótimo", "Ultra", "Rogue", "Master", "Luxo"]);
export const TIER_BALLS = ["pb", "gb", "ub", "rb", "mb", "pb"];

/** Faixas de raridade do bioma (BiomePoolTier), na mesma ordem do jogo. */
export const RARITY_LABELS = lazy(["Comum", "Incomum", "Raro", "Super raro", "Ultra raro", "Chefe", "Chefe raro", "Chefe super raro", "Chefe ultra raro"]);

/** Clima do jogo (WeatherType): ícone e nome. 0 = nenhum. */
export const WEATHER = lazy([null, ["☀️", "Sol"], ["🌧️", "Chuva"], ["🌪️", "Tempestade de areia"], ["🧊", "Granizo"], ["❄️", "Neve"], ["🌫️", "Névoa"], ["🌧️", "Chuva forte"], ["☀️", "Sol intenso"], ["💨", "Ventos fortes"]] as const);
/** Campo do jogo (TerrainType): ícone e nome. 0 = nenhum. */
export const TERRAIN = lazy([null, ["🌸", "Campo nebuloso"], ["⚡", "Campo elétrico"], ["🌿", "Campo de grama"], ["🔮", "Campo psíquico"]] as const);
/** Ordem de summonData.statStages: Atk, Def, SpA, SpD, Spe, precisão, evasão. */
export const STAGE_LABELS = lazy(["Atk", "Def", "SpA", "SpD", "Spe", "Prec", "Esq"]);

/** Chance em %, sem arredondar para 100% o que ainda pode falhar. */
export const chanceText = (p: number): string => `${p >= 1 ? 100 : Math.min(99, Math.round(p * 100))}%`;
