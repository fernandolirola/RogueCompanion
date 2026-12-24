// Onde gastar doces: passiva e redução de custo, com as contas de src/data/balance/starters.ts do PokeRogue.
import { tx } from "./i18n";
import data from "./data/grades.json";
import { PASSIVE_UNLOCKED_BIT, passiveCandyCost } from "./constants";
import type { DexEntry, MonSnap, StarterInfo } from "./types";

const strength = (data as unknown as { t: Record<string, number> }).t;
export const REDUCTION: readonly (readonly [number, number])[] = [[25, 60], [25, 60], [20, 50], [15, 40], [12, 35], [10, 30], [8, 20], [5, 15], [5, 15], [5, 15]];

export type CandyRow = { speciesId: number; name: string; iconKey?: string; iconFrame?: string; candyCount: number; passiveAttr: number; valueReduction?: number; cost: number | null };
export type CandyPick = { id: number; name: string; iconKey: string; iconFrame: string; kind: "passive" | "cost"; have: number; need: number; power: number };

/** Preço em doces de um ovo da espécie, por custo base. */
export const EGG: readonly number[] = [20, 20, 15, 12, 10, 8, 7, 6, 6, 5];
/** Amizade de doce: teto por custo (balance/starters.ts); cada batalha dá 3, ×3 no clássico. */
const FRIEND_CAP: readonly number[] = [25, 50, 75, 100, 150, 200, 300, 450, 450, 600];
export const FRIEND_PER_BATTLE = 9;
export const friendCap = (base: number): number => FRIEND_CAP[base - 1];
/** Nota PokeRogue a partir da qual o starter vale farmar (o quarto mais forte). */
const STRONG = 75;

/**
 * Custo base (1..10) a partir do custo atual e das reduções. O jogo (getSpeciesStarterValue) tira 1 por redução,
 * mas abaixo de 1 divide por 2: um starter de custo 1 reduzido vale 0,5. Desfaz na ordem inversa.
 */
export function baseCost(cost: number | null | undefined, red: number): number {
  let v = Number(cost);
  if (!Number.isFinite(v) || v <= 0) v = 1;
  for (let i = 0; i < red; i++) v = v < 1 ? v * 2 : v + 1;
  return Math.min(10, Math.max(1, Math.round(v)));
}

/** Força do starter: nota PokeRogue da melhor forma da linha, senão total de atributos / 8. */
export function starterPower(id: number, lines: StarterInfo[] | null): number {
  const l = (lines ?? []).find((x) => x.id === id);
  const ids = l ? [l.id, ...l.evos.map((e) => e.id)] : [id];
  const t = Math.max(0, ...ids.map((x) => strength[String(x)] ?? 0));
  const bst = l ? Math.max(l.bst, ...l.evos.map((e) => e.bst)) : 0;
  return t || bst / 8;
}

/**
 * Doces por capturar (game-data.ts): só a forma base (sem pré-evolução) dá doce, 1 por captura, ×2 se for chefe, ×5 se shiny.
 * Só sugere starters fortes, com passiva, redução de custo ou ovos ainda para comprar.
 */
export function catchCandy(enemy: MonSnap, dex: DexEntry | null, lines: StarterInfo[] | null): { text: string; tip: string } | null {
  if (!dex || enemy.speciesId !== enemy.rootSpeciesId) return null;
  const l = (lines ?? []).find((x) => x.id === enemy.rootSpeciesId);
  if (!l || starterPower(l.id, lines) < STRONG) return null;
  const red = dex.valueReduction ?? 0;
  const base = baseCost(l.cost, red);
  const gain = (enemy.shiny ? 5 : 1) * (enemy.boss ? 2 : 1);
  const passive = !(dex.passiveAttr & PASSIVE_UNLOCKED_BIT);
  const [what, need] = passive ? [tx("a passiva"), passiveCandyCost(base)] : red < 2 ? [tx("reduzir o custo"), REDUCTION[base - 1][red]] : [tx("um ovo"), EGG[base - 1]];
  const battles = Math.ceil(FRIEND_CAP[base - 1] / FRIEND_PER_BATTLE);
  return {
    text: tx`Mais ${gain} ${gain === 1 ? tx("doce") : tx("doces")}, ${dex.candyCount}/${need}`,
    tip: tx`${l.name} é um starter forte: capturar dá ${gain} ${gain === 1 ? tx("doce") : tx("doces")} (${dex.candyCount}/${need} para ${what}). No time, ganha 1 doce a cada ~${battles} batalhas pela amizade`,
  };
}

/** Ações de doce prontas ou perto (80%+), dos starters mais fortes primeiro (nota PokeRogue). */
export function candyPlan(rows: CandyRow[], lines: StarterInfo[] | null): CandyPick[] {
  const power = (id: number) => starterPower(id, lines);
  const out: CandyPick[] = [];
  for (const r of rows) {
    const red = r.valueReduction ?? 0;
    // O custo da lista já desconta as reduções; o custo base (que decide os preços) é o de antes.
    const base = baseCost(r.cost, red);
    const p = power(r.speciesId);
    const add = (kind: CandyPick["kind"], need: number) => {
      if (r.candyCount >= need * 0.8) out.push({ id: r.speciesId, name: r.name, iconKey: r.iconKey ?? "", iconFrame: r.iconFrame ?? "", kind, have: r.candyCount, need, power: p });
    };
    if (!(r.passiveAttr & PASSIVE_UNLOCKED_BIT)) add("passive", passiveCandyCost(base));
    else if (red < 2) add("cost", REDUCTION[base - 1][red]);
  }
  return out.sort((a, b) => Number(b.have >= b.need) - Number(a.have >= a.need) || b.power - a.power).slice(0, 8);
}
