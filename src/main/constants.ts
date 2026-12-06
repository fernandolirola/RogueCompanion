// Valores verificados no código do PokeRogue. Ver docs/findings.md.

export const DAILY_MODE_ID = 3;

export function natureBit(nature: number): bigint {
  return 1n << BigInt(nature + 1);
}

/** Bit de habilidade em starterData.abilityAttr. Sem ability2, o índice 1 conta como oculta (4). */
export function abilityBit(abilityIndex: number, hasAbility2 = true): number {
  return abilityIndex !== 1 || hasAbility2 ? 1 << abilityIndex : 4;
}

export const PASSIVE_UNLOCKED_BIT = 1;
export const PASSIVE_ENABLED_BIT = 2;

/** Doces para liberar a passiva, por custo de starter (1..10). */
export const PASSIVE_CANDY_COST: readonly number[] = [40, 40, 35, 30, 25, 20, 15, 10, 10, 10];

export const TYPE_NAMES: readonly string[] = [
  "normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel",
  "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy",
];

export const NATURE_NAMES: readonly string[] = [
  "Hardy", "Lonely", "Brave", "Adamant", "Naughty", "Bold", "Docile", "Relaxed", "Impish",
  "Lax", "Timid", "Hasty", "Serious", "Jolly", "Naive", "Modest", "Mild", "Quiet",
  "Bashful", "Rash", "Calm", "Gentle", "Sassy", "Careful", "Quirky",
];

export const NEUTRAL_NATURE = 0;
export const STAT_LABELS_SHORT = "HP/Atk/Def/SpA/SpD/Spe";

/** DexAttr (src/enums/dex-attr.ts): SHINY = 2n em caughtAttr. */
export const DEX_SHINY_BIT = 2n;

export const SIMULATED_DAMAGE_IS_SAFE = true;
export const SIMULATED_ROLL: "min" | "max" | "fixed-other" = "max";

export const PHASE = {
  waveStart: "NewBattlePhase",
  waveEnd: "VictoryPhase",
  capture: "AttemptCapturePhase",
  gameOver: "GameOverPhase",
  rewards: "SelectModifierPhase",
} as const;

/** Nomes dos biomas por BiomeId (src/enums/biome-id.ts). */
export const BIOME_NAMES: Record<number, string> = {
  0: "Town", 1: "Plains", 2: "Grass", 3: "Tall Grass", 4: "Metropolis", 5: "Forest", 6: "Sea", 7: "Swamp", 8: "Beach",
  9: "Lake", 10: "Seabed", 11: "Mountain", 12: "Badlands", 13: "Cave", 14: "Desert", 15: "Ice Cave", 16: "Meadow",
  17: "Power Plant", 18: "Volcano", 19: "Graveyard", 20: "Dojo", 21: "Factory", 22: "Ruins", 23: "Wasteland", 24: "Abyss",
  25: "Space", 26: "Construction Site", 27: "Jungle", 28: "Fairy Cave", 29: "Temple", 30: "Slum", 31: "Snowy Forest",
  40: "Island", 41: "Laboratory", 50: "End",
};
export const BIOME_TOWN = 0;
export const BIOME_END = 50;
