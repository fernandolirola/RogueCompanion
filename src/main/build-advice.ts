// Natureza, habilidade, passiva e golpes iniciais para cada starter escolhido. Uso da Smogon (tools/make_movesets.py) com o que está liberado.
import data from "./data/movesets.json";
import startData from "./data/startsets.json";
import { NATURE_NAMES, passiveCandyCost, natureBit } from "./constants";
import { natureValue, statWeights } from "./roles";
import type { StarterBuild } from "./types";

const table = data as unknown as { n: Record<string, [number, number][]>; a: Record<string, [number, number][]>; an: string[] };

/** n: nome do golpe. s: por starter, golpes possíveis (os 4 de ovo por último) e o melhor conjunto para cada combinação de ovos liberados, em índices. */
const starts = startData as unknown as { n: Record<string, string>; s: Record<string, [number[], string]> };

export const startMoveName = (id: number): string => starts.n[id] ?? "";
export const abilityName = (id: number | null) => (id == null ? "?" : table.an[id] || `#${id}`);

/** Passivas que atrapalham: Truant, Slow Start, Defeatist, Klutz, Stall. */
const BAD_PASSIVE = new Set([54, 112, 129, 103, 100]);

export type BuildAdvice = {
  rootId: number; name: string; finalName: string; iconKey: string; iconFrame: string;
  nature: { id: number; pct: number | null; best: string | null } | null;
  ability: { id: number; slot: number; pct: number | null; best: string | null } | null;
  /** Conjunto inicial sugerido; set: já é o que está escolhido no jogo. */
  moves: { ids: number[]; names: string[]; set: boolean } | null;
  passive: { name: string; state: "on" | "enable" | "locked" | "bad"; candy: number; need: number };
};

/**
 * Natureza pelo papel na run: o ataque que ele usa e a velocidade, ou as defesas num tanque.
 * O uso da Smogon é de lutas 6 contra 6 e só desempata.
 */
function rankNatures(b: StarterBuild): { ranked: number[]; value: (n: number) => number; usage: Map<number, number> } {
  const usage = new Map(table.n[String(b.finalId)] ?? table.n[String(b.rootId)] ?? []);
  const w = statWeights({ stats: null, baseStats: b.stats, moves: [], types: [], abilityName: "" });
  const value = (n: number) => natureValue(n, w) + 0.0002 * (usage.get(n) ?? 0);
  const ranked = NATURE_NAMES.map((_, n) => n).sort((x, y) => value(y) - value(x));
  return { ranked, value, usage };
}
/** As n melhores naturezas dele, tendo ou não. */
export const bestNatures = (b: StarterBuild, n: number): number[] => rankNatures(b).ranked.slice(0, n);
function pickNature(b: StarterBuild): BuildAdvice["nature"] {
  const { ranked, value, usage } = rankNatures(b);
  const pick = ranked.find((n) => (b.natureAttr & natureBit(n)) !== 0n);
  if (pick === undefined) return null;
  return { id: pick, pct: usage.get(pick) ?? null, best: value(ranked[0]) - value(pick) > 0.02 ? NATURE_NAMES[ranked[0]] : null };
}

function pickAbility(b: StarterBuild): BuildAdvice["ability"] {
  const usage = new Map(table.a[String(b.finalId)] ?? []);
  if (!usage.size) return null;
  const score = (id: number) => usage.get(id) ?? 0;
  const open = b.slots.filter((s) => s.unlocked).sort((x, y) => score(y.id) - score(x.id));
  const all = [...b.slots].sort((x, y) => score(y.id) - score(x.id));
  const pick = open[0];
  if (!pick) return null;
  const top = all[0];
  return {
    id: pick.id, slot: pick.bit, pct: usage.get(pick.id) ?? null,
    best: top && top.id !== pick.id && score(top.id) > score(pick.id) ? abilityName(top.id) : null,
  };
}

/** Melhor conjunto inicial com o que está liberado. */
function pickMoves(b: StarterBuild): BuildAdvice["moves"] {
  const known = starts.s[String(b.rootId)];
  if (!known || !b.startMoves?.length) return null;
  const [pool, sets] = known, bits = b.eggBits ?? 0, egg = pool.length - 4;
  const ids = [...sets.split(" ")[bits & 15] ?? ""].map((c) => pool[parseInt(c, 36)]);
  // O jogo mudou os golpes deste starter depois da medição: melhor não sugerir.
  if (!ids.length || ids.some((id) => { const i = pool.lastIndexOf(id); return !b.startMoves!.includes(id) && !(i >= egg && bits & (1 << (i - egg))); })) return null;
  return { ids, names: ids.map((id) => starts.n[id] ?? `#${id}`), set: b.moveset?.length === ids.length && ids.every((id) => b.moveset!.includes(id)) };
}

/** Natureza, habilidade e golpes sugeridos no formato da tela de starters: índice 0, 1 ou 2 (oculta). */
export function starterChoice(b: BuildAdvice | undefined): { nature?: number; abilityIndex?: number; moves?: number[] } {
  return {
    ...(b?.nature ? { nature: b.nature.id } : {}),
    ...(b?.ability ? { abilityIndex: b.ability.slot === 4 ? 2 : b.ability.slot - 1 } : {}),
    ...(b?.moves ? { moves: b.moves.ids } : {}),
  };
}

export function adviseBuilds(builds: StarterBuild[]): BuildAdvice[] {
  return builds.map((b) => {
    const need = passiveCandyCost(b.cost);
    const bad = b.passive.id != null && BAD_PASSIVE.has(b.passive.id);
    const state = bad ? "bad" : !b.passive.unlocked ? "locked" : b.passive.enabled ? "on" : "enable";
    return {
      rootId: b.rootId, name: b.name, finalName: b.finalName, iconKey: b.iconKey, iconFrame: b.iconFrame,
      nature: pickNature(b), ability: pickAbility(b), moves: pickMoves(b),
      passive: { name: abilityName(b.passive.id), state, candy: b.candy, need },
    };
  });
}
