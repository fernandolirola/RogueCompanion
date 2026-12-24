// O que a run rendeu na conta: compara o registro dos starters a cada leitura e soma só o que subiu durante a run.
import { DEX_SHINY_BIT, PASSIVE_UNLOCKED_BIT, passiveCandyCost } from "./constants";
import { EGG, REDUCTION, baseCost } from "./candy";
import { popcount } from "./completion";
import { tierDone } from "./shiny-hunt";
import type { Earned, EarnedMon, Goal, RunRecord } from "./types";

/** Registro de um starter: doces, golpes de ovo, habilidades, capturas, vitórias no Clássico, passiva e reduções. */
export type StockRow = { candy: number; eggs: number; abilities: number; caught: bigint; wins: number; passive: number; red: number };
export type Stock = Map<number, StockRow>;

const HIDDEN = 4;
const tiers = (c: bigint) => (c & DEX_SHINY_BIT ? [1, 2, 3].reduce((a, t) => a | (tierDone(c, t) ? 1 << t : 0), 0) : 0);

/** Soma em `run.earned` o que mudou entre duas leituras. Devolve true se algo subiu. */
export function addEarned(run: RunRecord, was: Stock, now: Stock): boolean {
  let any = false;
  for (const [id, n] of now) {
    const w = was.get(id);
    if (!w || (n.candy === w.candy && n.eggs === w.eggs && n.abilities === w.abilities && n.caught === w.caught && n.wins === w.wins)) continue;
    const candy = Math.max(0, n.candy - w.candy), shiny = tiers(n.caught) & ~tiers(w.caught), eggs = n.eggs & ~w.eggs & 15;
    const fresh = w.caught === 0n && n.caught !== 0n, hidden = !!(n.abilities & HIDDEN & ~w.abilities), win = w.wins === 0 && n.wins > 0;
    if (!candy && !shiny && !eggs && !fresh && !hidden && !win) continue;
    const e: EarnedMon = { ...(run.earned?.[id] ?? {}) };
    if (candy) e.candy = (e.candy ?? 0) + candy;
    if (shiny) e.shiny = (e.shiny ?? 0) | shiny;
    if (eggs) e.eggs = (e.eggs ?? 0) | eggs;
    if (fresh) e.fresh = true;
    if (hidden) e.hidden = true;
    if (win) e.win = true;
    e.at = n.candy;
    run.earned = { ...run.earned, [id]: e };
    any = true;
  }
  return any;
}

/** Ao retomar a run: recarregar a página desfaz o que o jogo não salvou, então tira da conta o que sumiu do registro. */
export function reconcile(run: RunRecord, now: Stock): void {
  if (!run.earned) return;
  const out: Earned = {};
  for (const [id, e] of Object.entries(run.earned)) {
    const n = now.get(Number(id));
    if (!n) { out[Number(id)] = e; continue; }
    const k: EarnedMon = { at: n.candy };
    const candy = (e.candy ?? 0) - Math.max(0, (e.at ?? 0) - n.candy);
    if (candy > 0) k.candy = candy;
    const shiny = (e.shiny ?? 0) & tiers(n.caught), eggs = (e.eggs ?? 0) & n.eggs;
    if (shiny) k.shiny = shiny;
    if (eggs) k.eggs = eggs;
    if (e.fresh && n.caught !== 0n) k.fresh = true;
    if (e.hidden && n.abilities & HIDDEN) k.hidden = true;
    if (e.win && n.wins > 0) k.win = true;
    if (Object.keys(k).length > 1) out[Number(id)] = k;
  }
  run.earned = out;
}

export type EarnedTotal = { candy: number; fresh: number; shiny: number; eggs: number; hidden: number; wins: number };
export function earnedTotal(e: Earned | undefined): EarnedTotal {
  const t: EarnedTotal = { candy: 0, fresh: 0, shiny: 0, eggs: 0, hidden: 0, wins: 0 };
  for (const m of Object.values(e ?? {})) {
    t.candy += m.candy ?? 0; t.shiny += popcount(m.shiny ?? 0); t.eggs += popcount(m.eggs ?? 0);
    t.fresh += Number(!!m.fresh); t.hidden += Number(!!m.hidden); t.wins += Number(!!m.win);
  }
  return t;
}

/** Quanto falta para a meta. cost é o custo atual, já com as reduções; done: já foi comprada. */
export function goalState(g: Goal, s: StockRow, cost: number | null): { have: number; need: number; done: boolean } {
  const base = baseCost(cost, s.red);
  const need = g.kind === "passive" ? passiveCandyCost(base) : g.kind === "cost" ? REDUCTION[base - 1][Math.min(1, s.red)] : EGG[base - 1];
  return { have: s.candy, need, done: g.kind === "passive" ? !!(s.passive & PASSIVE_UNLOCKED_BIT) : g.kind === "cost" && s.red > (g.red ?? 0) };
}
/** Metas que ainda dá para escolher. */
export const goalKinds = (passive: number, red: number): Goal["kind"][] => [...(passive & PASSIVE_UNLOCKED_BIT ? [] : ["passive" as const]), ...(red < 2 ? ["cost" as const] : []), "egg"];

export function parseGoals(v: unknown): Goal[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<number>(), out: Goal[] = [];
  for (const g of v as Partial<Goal>[]) {
    if (!g || !Number.isInteger(g.id) || g.id! <= 0 || seen.has(g.id!) || !["passive", "cost", "egg"].includes(g.kind as string)) continue;
    seen.add(g.id!);
    out.push({ id: g.id!, kind: g.kind!, ...(g.red === 1 ? { red: 1 } : {}) });
  }
  return out;
}
