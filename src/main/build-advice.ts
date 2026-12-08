// Natureza, habilidade e passiva para cada starter escolhido. Uso da Smogon (tools/make_movesets.py) com o que está liberado.
import data from "./data/movesets.json";
import { NATURE_NAMES, PASSIVE_CANDY_COST, natureBit, natureEffect } from "./constants";
import type { StarterBuild } from "./types";

const table = data as unknown as { n: Record<string, [number, number][]>; a: Record<string, [number, number][]>; an: string[] };

export const abilityName = (id: number | null) => (id == null ? "?" : table.an[id] || `#${id}`);

/** Passivas que atrapalham: Truant, Slow Start, Defeatist, Klutz, Stall. */
const BAD_PASSIVE = new Set([54, 112, 129, 103, 100]);

export type BuildAdvice = {
  rootId: number; name: string; finalName: string; iconKey: string; iconFrame: string;
  nature: { id: number; pct: number | null; best: string | null } | null;
  ability: { id: number; slot: number; pct: number | null; best: string | null } | null;
  passive: { name: string; state: "on" | "enable" | "locked" | "bad"; candy: number; need: number };
};

/** Peso de cada atributo (Atk, Def, SpA, SpD, Spe) para a natureza quando a Smogon não ajuda. */
function statWeights(st: number[]): number[] {
  const [, atk = 0, def = 0, spa = 0, spd = 0, spe = 0] = st;
  const phys = atk >= spa;
  const w = [0, phys ? 3 : -1, def >= 90 ? 1.2 : 0.8, phys ? -1 : 3, spd >= 90 ? 1.2 : 0.8, spe >= 80 ? 2.5 : spe >= 60 ? 1 : 0.2];
  if (Math.abs(atk - spa) < 15) { w[1] = 2; w[3] = 2; }
  return w;
}

function pickNature(b: StarterBuild): BuildAdvice["nature"] {
  const has = (n: number) => (b.natureAttr & natureBit(n)) !== 0n;
  const usage = table.n[String(b.finalId)] ?? table.n[String(b.rootId)] ?? [];
  const top = usage[0];
  const hit = usage.find(([n]) => has(n) && natureEffect(n));
  if (hit) return { id: hit[0], pct: hit[1], best: top && top[0] !== hit[0] ? NATURE_NAMES[top[0]] : null };
  const w = statWeights(b.stats);
  let best = -1, bestV = -Infinity;
  for (let n = 0; n < NATURE_NAMES.length; n++) {
    if (!has(n)) continue;
    const e = natureEffect(n);
    const v = e ? w[e.up] - w[e.down] : 0;
    if (v > bestV) { bestV = v; best = n; }
  }
  return best < 0 ? null : { id: best, pct: null, best: top ? NATURE_NAMES[top[0]] : null };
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

export function adviseBuilds(builds: StarterBuild[]): BuildAdvice[] {
  return builds.map((b) => {
    const need = PASSIVE_CANDY_COST[Math.min(9, Math.max(0, b.cost - 1))] ?? 40;
    const bad = b.passive.id != null && BAD_PASSIVE.has(b.passive.id);
    const state = bad ? "bad" : !b.passive.unlocked ? "locked" : b.passive.enabled ? "on" : "enable";
    return {
      rootId: b.rootId, name: b.name, finalName: b.finalName, iconKey: b.iconKey, iconFrame: b.iconFrame,
      nature: pickNature(b), ability: pickAbility(b),
      passive: { name: abilityName(b.passive.id), state, candy: b.candy, need },
    };
  });
}
