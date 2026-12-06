// Compara um inimigo com a sua Dex (design, "Comparação com a Dex").
import { abilityBit, natureBit, DEX_SHINY_BIT, NATURE_NAMES, PASSIVE_UNLOCKED_BIT } from "./constants";

const STAT_SHORT = ["HP", "Atk", "Def", "SpA", "SpD", "Spe"];
import type { DexEntry, MonSnap } from "./types";

export type NatureRank = { value: number; rank: number; verdict: "boa" | "neutra" | "ruim" };

export type DexCompare = {
  worth: boolean;
  /** Motivos curtos para mostrar no card quando vale capturar. */
  reasons: string[];
  perfectIvs: number[];
  newSpecies: boolean;
  newShiny: boolean;
  betterIvs: Array<{ stat: number; theirs: number; yours: number }> | null;
  nature: { id: number; isNew: boolean; rank: NatureRank } | null;
  ability: { name: string; isNew: boolean };
  passive: { unlocked: boolean; candies: number };
};

// Natureza n sobe NAT_ORDER[n/5] e baixa NAT_ORDER[n%5] (índices HP, Atk, Def, SpA, SpD, Spe).
const NAT_ORDER = [1, 2, 5, 3, 4];

/** Peso de cada atributo para a espécie: ataque principal pelos atributos base, depois velocidade e defesas. */
function speciesWeights(base: number[]): number[] {
  const atk = base[1] ?? 0, spa = base[3] ?? 0;
  const p = atk >= spa * 1.15 ? 1 : spa >= atk * 1.15 ? 0 : 0.5;
  return [0, p, 0.35, 1 - p, 0.35, 0.7];
}

function natureValue(n: number, w: number[]): number {
  const up = NAT_ORDER[Math.floor(n / 5)], down = NAT_ORDER[n % 5];
  return up === down ? 0 : 0.1 * (w[up] - w[down]);
}

/** Posição da natureza entre as 25 para essa espécie (1 = melhor) e um veredito simples. */
export function rankNature(n: number, baseStats: number[]): NatureRank {
  const w = speciesWeights(baseStats);
  const value = natureValue(n, w);
  const rank = 1 + Array.from({ length: 25 }, (_, i) => natureValue(i, w)).filter((v) => v > value + 1e-9).length;
  return { value, rank, verdict: value >= 0.05 ? "boa" : value > -0.02 ? "neutra" : "ruim" };
}

export function compareWithDex(enemy: MonSnap, dex: DexEntry | null): DexCompare {
  const newSpecies = !dex || dex.caughtAttr === 0n;
  const newShiny = enemy.shiny && (!dex || (dex.caughtAttr & DEX_SHINY_BIT) === 0n);

  const betterIvs = enemy.ivs
    ? enemy.ivs.flatMap((theirs, stat) => {
        const yours = dex?.ivs[stat] ?? 0;
        return theirs > yours ? [{ stat, theirs, yours }] : [];
      })
    : null;

  const nature = enemy.nature === null ? null : {
    id: enemy.nature,
    isNew: !dex || (dex.natureAttr & natureBit(enemy.nature)) === 0n,
    rank: rankNature(enemy.nature, enemy.baseStats),
  };
  // IV só conta quando é 31 e o seu ainda não é.
  const perfectIvs = enemy.ivs ? enemy.ivs.flatMap((v, stat) => (v === 31 && (dex?.ivs[stat] ?? 0) < 31 ? [stat] : [])) : [];

  const ability = { name: enemy.abilityName, isNew: !dex || (dex.abilityAttr & abilityBit(enemy.abilityIndex)) === 0 };

  const passive = dex
    ? { unlocked: (dex.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0, candies: dex.candyCount }
    : { unlocked: false, candies: 0 };

  const goodNewNature = !!nature && nature.isNew && nature.rank.verdict === "boa";
  const reasons = [
    newSpecies ? "Espécie nova" : "",
    newShiny ? "Shiny novo" : "",
    !newSpecies && ability.isNew ? `Habilidade nova: ${ability.name}` : "",
    perfectIvs.length ? `IV 31 em ${perfectIvs.map((s) => STAT_SHORT[s]).join(", ")}` : "",
    goodNewNature ? `Natureza nova e boa: ${NATURE_NAMES[nature!.id]} (posição ${nature!.rank.rank} de 25)` : "",
  ].filter(Boolean);
  const worth = reasons.length > 0;

  return { worth, reasons, perfectIvs, newSpecies, newShiny, betterIvs, nature, ability, passive };
}
