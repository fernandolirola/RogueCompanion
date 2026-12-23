import { tx } from "./i18n";
import { abilityBit, natureBit, DEX_FORM_FIRST_BIT, DEX_GENDER_BITS, DEX_SHINY_BIT, DEX_VARIANT_BITS, NATURE_NAMES, PASSIVE_UNLOCKED_BIT } from "./constants";
import { natureValue, statWeights } from "./roles";
import type { DexEntry, MonSnap } from "./types";
import { STAT_LABELS } from "./ui/text";

export type NatureRank = { value: number; rank: number; verdict: "boa" | "neutra" | "ruim" };

export type DexCompare = {
  reasons: string[];
  perfectIvs: number[];
  newSpecies: boolean;
  /** A linha já é sua, mas este estágio não tem registro na Dex: nome do starter que você tem. */
  missingStage?: string;
  newShiny: boolean;
  nature: { id: number; isNew: boolean; rank: NatureRank } | null;
  ability: { name: string; isNew: boolean };
  passive: { unlocked: boolean; candies: number };
};

/** Posição da natureza entre as 25 para essa espécie (1 = melhor) e um veredito simples. */
function rankNature(n: number, mon: MonSnap): NatureRank {
  // Papel pelos atributos da espécie: os golpes de um selvagem dizem pouco sobre o que ele vai usar.
  const w = statWeights({ ...mon, stats: null, moves: [] });
  const value = natureValue(n, w);
  const rank = 1 + Array.from({ length: 25 }, (_, i) => natureValue(i, w)).filter((v) => v > value + 1e-9).length;
  return { value, rank, verdict: value >= 0.05 ? "boa" : value > -0.02 ? "neutra" : "ruim" };
}

/** O que você já tem da linha: o registro do estágio somado ao do starter, que é o que vale na hora de escolher o time. */
export function ownedLine(dex: DexEntry): DexEntry {
  const r = dex.root;
  if (!r) return dex;
  return { ...dex, ivs: dex.ivs.map((v, i) => Math.max(v, r.ivs[i] ?? 0)), natureAttr: dex.natureAttr | r.natureAttr, caughtAttr: dex.caughtAttr | r.caughtAttr };
}

/** wild: inimigo em campo, onde um shiny que você já tem ainda é captura (doces extras, sorte no time). */
export function compareWithDex(enemy: MonSnap, stage: DexEntry | null, wild = false): DexCompare {
  const dex = stage && ownedLine(stage);
  const newSpecies = !dex || dex.caughtAttr === 0n;
  const missingStage = !newSpecies && stage!.caughtAttr === 0n ? stage!.root?.name : undefined;
  const newShiny = enemy.shiny && (!dex || (dex.caughtAttr & DEX_SHINY_BIT) === 0n);

  const nature = enemy.nature === null ? null : {
    id: enemy.nature,
    isNew: !dex || (dex.natureAttr & natureBit(enemy.nature)) === 0n,
    rank: rankNature(enemy.nature, enemy),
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
  // Forma é de cada espécie: os bits do starter não dizem nada sobre as formas da evolução.
  let ownForms = 0n;
  try { ownForms = stage && enemy.dexAttr ? BigInt(enemy.dexAttr) & ~stage.caughtAttr : 0n; } catch { /* sem dado */ }
  const newForm = !newSpecies && missingStage === undefined && ownForms >= DEX_FORM_FIRST_BIT;
  const newVariant = !newSpecies && !newShiny && enemy.shiny && (missing & DEX_VARIANT_BITS) !== 0n;
  const goodNewNature = !!nature && nature.isNew && nature.rank.verdict === "boa";
  const reasons = [
    newSpecies ? tx("Espécie nova") : "",
    missingStage !== undefined ? tx`Falta na Dex: você tem ${missingStage}, mas ${enemy.name} ainda não foi registrado` : "",
    newShiny ? tx("Shiny novo") : "",
    newForm ? (enemy.formName ? tx`Forma nova: ${enemy.formName}` : tx("Forma nova")) : "",
    newGender ? ((missing & 8n) ? tx("Fêmea nova") : tx("Macho novo")) : "",
    newVariant ? tx("Variante shiny nova") : "",
    wild && enemy.shiny && !newShiny && !newVariant ? "Shiny" : "",
    !newSpecies && ability.isNew ? tx`Habilidade ${ability.name}` : "",
    perfectIvs.length ? tx`IV 31 em ${perfectIvs.map((s) => STAT_LABELS[s]).join(", ")}` : "",
    goodNewNature ? tx`Natureza ${NATURE_NAMES[nature!.id]}` : "",
  ].filter(Boolean);

  return { reasons, perfectIvs, newSpecies, ...(missingStage !== undefined ? { missingStage } : {}), newShiny, nature, ability, passive };
}
