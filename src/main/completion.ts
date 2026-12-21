import { DEX_FEMALE_BIT, DEX_FORM_FIRST_BIT, DEX_MALE_BIT, DEX_SHINY_BIT, DEX_VARIANT2_BIT, DEX_VARIANT3_BIT, NATURE_NAMES, passiveCandyCost, PASSIVE_UNLOCKED_BIT, natureBit } from "./constants";
import type { SpeciesDetail } from "./types";
import { STAT_LABELS } from "./ui/text";

export type ChecklistItem = { group: string; label: string; done: boolean; detail?: string };

export const has = (attr: bigint, bit: bigint) => (attr & bit) !== 0n;
export const popcount = (n: number) => { let c = 0; for (let v = n; v; v &= v - 1) c++; return c; };

export const missingNatures = (attr: bigint): string[] => NATURE_NAMES.filter((_, n) => !has(attr, natureBit(n)));

export function checklist(d: SpeciesDetail): ChecklistItem[] {
  const out: ChecklistItem[] = [];
  const caught = d.caughtAttr !== 0n;
  out.push({ group: "Captura", label: "Capturado", done: caught });
  out.push({ group: "Captura", label: "Shiny", done: has(d.caughtAttr, DEX_SHINY_BIT) });
  if (d.variants[1]) out.push({ group: "Captura", label: "Shiny variante 2", done: has(d.caughtAttr, DEX_VARIANT2_BIT) });
  if (d.variants[2]) out.push({ group: "Captura", label: "Shiny variante 3", done: has(d.caughtAttr, DEX_VARIANT3_BIT) });
  if (d.malePercent !== null && d.malePercent > 0) out.push({ group: "Captura", label: "Macho", done: has(d.caughtAttr, DEX_MALE_BIT) });
  if (d.malePercent !== null && d.malePercent < 100) out.push({ group: "Captura", label: "Fêmea", done: has(d.caughtAttr, DEX_FEMALE_BIT) });

  const missing = missingNatures(d.natureAttr);
  out.push({
    group: "Naturezas e habilidades", label: `Naturezas ${25 - missing.length} de 25`, done: missing.length === 0,
    detail: missing.length && missing.length < 25 ? `Faltam: ${missing.join(", ")}` : undefined,
  });
  out.push({ group: "Naturezas e habilidades", label: "Habilidade 1", done: (d.abilityAttr & 1) !== 0 });
  if (d.hasAbility2) out.push({ group: "Naturezas e habilidades", label: "Habilidade 2", done: (d.abilityAttr & 2) !== 0 });
  if (d.hasHidden) out.push({ group: "Naturezas e habilidades", label: "Habilidade oculta", done: (d.abilityAttr & 4) !== 0 });

  const passive = (d.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
  const passiveCost = d.cost ? passiveCandyCost(d.cost) : null;
  out.push({ group: "Passiva", label: "Passiva liberada", done: passive, detail: passive ? undefined : `${d.candyCount} de ${passiveCost ?? "?"} doces` });

  const lowIvs = d.ivs.map((v, i) => ({ v, i })).filter((x) => x.v < 31);
  out.push({
    group: "IVs", label: "IVs 31 em tudo", done: caught && lowIvs.length === 0,
    detail: lowIvs.length && caught ? lowIvs.map((x) => `${STAT_LABELS[x.i]} ${x.v}`).join(", ") : undefined,
  });

  const eggs = popcount(d.eggMoves & 15);
  out.push({ group: "Egg moves e custo", label: `Egg moves ${eggs} de 4`, done: eggs === 4 });
  out.push({ group: "Egg moves e custo", label: `Reduções de custo ${Math.min(2, d.valueReduction)} de 2`, done: d.valueReduction >= 2 });

  if (d.forms.length > 1) {
    d.forms.forEach((f, i) => out.push({ group: "Formas", label: f, done: has(d.caughtAttr, DEX_FORM_FIRST_BIT << BigInt(i)) }));
  }
  return out;
}

export function completionPct(items: ChecklistItem[]): number {
  return items.length ? Math.round((items.filter((i) => i.done).length / items.length) * 100) : 0;
}
