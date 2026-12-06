// Compara um inimigo com a sua Dex (design, "Comparação com a Dex").
import { abilityBit, natureBit, DEX_SHINY_BIT, PASSIVE_UNLOCKED_BIT } from "./constants";
import type { DexEntry, MonSnap } from "./types";

export type DexCompare = {
  worth: boolean;
  newSpecies: boolean;
  newShiny: boolean;
  betterIvs: Array<{ stat: number; theirs: number; yours: number }> | null;
  nature: { id: number; isNew: boolean } | null;
  ability: { name: string; isNew: boolean };
  passive: { unlocked: boolean; candies: number };
};

export function compareWithDex(enemy: MonSnap, dex: DexEntry | null): DexCompare {
  const newSpecies = !dex || dex.caughtAttr === 0n;
  const newShiny = enemy.shiny && (!dex || (dex.caughtAttr & DEX_SHINY_BIT) === 0n);

  const betterIvs = enemy.ivs
    ? enemy.ivs.flatMap((theirs, stat) => {
        const yours = dex?.ivs[stat] ?? 0;
        return theirs > yours ? [{ stat, theirs, yours }] : [];
      })
    : null;

  const nature = enemy.nature === null ? null : { id: enemy.nature, isNew: !dex || (dex.natureAttr & natureBit(enemy.nature)) === 0n };

  const ability = { name: enemy.abilityName, isNew: !dex || (dex.abilityAttr & abilityBit(enemy.abilityIndex)) === 0 };

  const passive = dex
    ? { unlocked: (dex.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0, candies: dex.candyCount }
    : { unlocked: false, candies: 0 };

  const worth = newSpecies || newShiny || ability.isNew || (betterIvs?.length ?? 0) > 0 || !!nature?.isNew;

  return { worth, newSpecies, newShiny, betterIvs, nature, ability, passive };
}
