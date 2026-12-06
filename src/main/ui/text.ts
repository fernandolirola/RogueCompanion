// Textos da interface (português do Brasil) e helpers de formatação.

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

export function esc(s: unknown): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

export const TYPE_LABELS = [
  "Normal", "Lutador", "Voador", "Venenoso", "Terrestre", "Pedra", "Inseto", "Fantasma", "Aço",
  "Fogo", "Água", "Planta", "Elétrico", "Psíquico", "Gelo", "Dragão", "Sombrio", "Fada",
];
export const TYPE_COLORS = [
  "#A8A878", "#C03028", "#A890F0", "#A040A0", "#E0C068", "#B8A038", "#A8B820", "#705898", "#B8B8D0",
  "#F08030", "#6890F0", "#78C850", "#F8D030", "#F85888", "#98D8D8", "#7038F8", "#705848", "#EE99AC",
];
export const STAT_LABELS = ["HP", "Atk", "Def", "SpA", "SpD", "Spe"];
export const MODE_NAMES = ["Clássico", "Infinito", "Infinito com fusões", "Daily Run", "Desafio"];

export const HIDDEN_STATE_TEXT = {
  on: "Info escondida ligada",
  off: "Info escondida desligada",
  daily: "Bloqueada no Daily Run",
} as const;

export const READ_ERROR = "Não consegui ler o jogo. Pode ter saído uma atualização do PokeRogue.";

export function multLabel(x: number): { cls: string; text: string } {
  if (x === 0) return { cls: "x0", text: "×0" };
  if (x >= 4) return { cls: "x2", text: "×4" };
  if (x >= 2) return { cls: "x2", text: "×2" };
  if (x === 1) return { cls: "x1", text: "×1" };
  if (x >= 0.5) return { cls: "xq", text: "×½" };
  return { cls: "xq", text: "×¼" };
}
