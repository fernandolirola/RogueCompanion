import { abilityBit, natureBit, natureEffect, DEX_FORM_FIRST_BIT, DEX_GENDER_BITS, DEX_SHINY_BIT, DEX_VARIANT_BITS, NATURE_NAMES, PASSIVE_UNLOCKED_BIT } from "./constants";
import type { DexEntry, MonSnap } from "./types";
import { STAT_LABELS } from "./ui/text";

export type NatureRank = { value: number; rank: number; verdict: "boa" | "neutra" | "ruim" };

export type DexCompare = {
  reasons: string[];
  perfectIvs: number[];
  newSpecies: boolean;
  newShiny: boolean;
  nature: { id: number; isNew: boolean; rank: NatureRank } | null;
  ability: { name: string; isNew: boolean };
  passive: { unlocked: boolean; candies: number };
};

/** Peso de cada atributo para a espécie: ataque principal pelos atributos base, depois velocidade e defesas. */
function speciesWeights(base: number[]): number[] {
  const atk = base[1] ?? 0, spa = base[3] ?? 0;
  const p = atk >= spa * 1.15 ? 1 : spa >= atk * 1.15 ? 0 : 0.5;
  return [0, p, 0.35, 1 - p, 0.35, 0.7];
}

function natureValue(n: number, w: number[]): number {
  const e = natureEffect(n);
  return e ? 0.1 * (w[e.up] - w[e.down]) : 0;
}

/** Posição da natureza entre as 25 para essa espécie (1 = melhor) e um veredito simples. */
function rankNature(n: number, baseStats: number[]): NatureRank {
  const w = speciesWeights(baseStats);
  const value = natureValue(n, w);
  const rank = 1 + Array.from({ length: 25 }, (_, i) => natureValue(i, w)).filter((v) => v > value + 1e-9).length;
  return { value, rank, verdict: value >= 0.05 ? "boa" : value > -0.02 ? "neutra" : "ruim" };
}

export function compareWithDex(enemy: MonSnap, dex: DexEntry | null): DexCompare {
  const newSpecies = !dex || dex.caughtAttr === 0n;
  const newShiny = enemy.shiny && (!dex || (dex.caughtAttr & DEX_SHINY_BIT) === 0n);

  const nature = enemy.nature === null ? null : {
    id: enemy.nature,
    isNew: !dex || (dex.natureAttr & natureBit(enemy.nature)) === 0n,
    rank: rankNature(enemy.nature, enemy.baseStats),
  };
  // IV só conta quando é 31 e o seu ainda não é.
  const perfectIvs = enemy.ivs ? enemy.ivs.flatMap((v, stat) => (v === 31 && (dex?.ivs[stat] ?? 0) < 31 ? [stat] : [])) : [];

  // "?" = habilidade escondida (Ilusão sem informação liberada): não dá para comparar.
  const ability = { name: enemy.abilityName, isNew: enemy.abilityName !== "?" && (!dex || (dex.abilityAttr & abilityBit(enemy.abilityIndex)) === 0) };

  const passive = dex
    ? { unlocked: (dex.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0, candies: dex.candyCount }
    : { unlocked: false, candies: 0 };

  // Mesma conta do jogo para escurecer a bola: bits do inimigo que faltam no caughtAttr.
  let missing = 0n;
  try { missing = dex && enemy.dexAttr ? BigInt(enemy.dexAttr) & ~dex.caughtAttr : 0n; } catch { /* sem dado */ }
  const newGender = !newSpecies && (missing & DEX_GENDER_BITS) !== 0n;
  const newForm = !newSpecies && missing >= DEX_FORM_FIRST_BIT;
  const newVariant = !newSpecies && !newShiny && enemy.shiny && (missing & DEX_VARIANT_BITS) !== 0n;
  const goodNewNature = !!nature && nature.isNew && nature.rank.verdict === "boa";
  const reasons = [
    newSpecies ? "Espécie nova" : "",
    newShiny ? "Shiny novo" : "",
    newForm ? (enemy.formName ? `Forma nova: ${enemy.formName}` : "Forma nova") : "",
    newGender ? ((missing & 8n) ? "Fêmea nova" : "Macho novo") : "",
    newVariant ? "Variante shiny nova" : "",
    !newSpecies && ability.isNew ? `Habilidade ${ability.name}` : "",
    perfectIvs.length ? `IV 31 em ${perfectIvs.map((s) => STAT_LABELS[s]).join(", ")}` : "",
    goodNewNature ? `Natureza ${NATURE_NAMES[nature!.id]}` : "",
  ].filter(Boolean);

  return { reasons, perfectIvs, newSpecies, newShiny, nature, ability, passive };
}
