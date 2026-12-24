import { tx } from "./i18n";
// Valores verificados no código do PokeRogue.

export const DAILY_MODE_ID = 3;

export function natureBit(nature: number): bigint {
  return 1n << BigInt(nature + 1);
}

/** Bit de habilidade em starterData.abilityAttr. Sem ability2, o índice 1 conta como oculta (4). */
export function abilityBit(abilityIndex: number, hasAbility2 = true): number {
  return abilityIndex !== 1 || hasAbility2 ? 1 << abilityIndex : 4;
}

export const PASSIVE_UNLOCKED_BIT = 1;

/** Doces para liberar a passiva, por custo de starter (1..10). */
const PASSIVE_CANDY_COST: readonly number[] = [40, 40, 35, 30, 25, 20, 15, 10, 10, 10];
export const passiveCandyCost = (cost: number): number => PASSIVE_CANDY_COST[Math.min(10, Math.max(1, Math.ceil(cost))) - 1];

export const sum = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);

export const TYPE_NAMES: readonly string[] = [
  "normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel",
  "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy",
];

export const NATURE_NAMES: readonly string[] = [
  "Hardy", "Lonely", "Brave", "Adamant", "Naughty", "Bold", "Docile", "Relaxed", "Impish",
  "Lax", "Timid", "Hasty", "Serious", "Jolly", "Naive", "Modest", "Mild", "Quiet",
  "Bashful", "Rash", "Calm", "Gentle", "Sassy", "Careful", "Quirky",
];

/** Natureza n sobe NAT_ORDER[n/5] e baixa NAT_ORDER[n%5] (índices HP, Atk, Def, SpA, SpD, Spe); as cinco da diagonal são neutras. */
const NAT_ORDER = [1, 2, 5, 3, 4];

export function natureEffect(n: number): { up: number; down: number } | null {
  const up = NAT_ORDER[Math.floor(n / 5)], down = NAT_ORDER[n % 5];
  return up === down ? null : { up, down };
}

/** DexAttr (src/enums/dex-attr.ts), os bits de caughtAttr. As formas são 128 << índice. */
export const DEX_SHINY_BIT = 2n, DEX_MALE_BIT = 4n, DEX_FEMALE_BIT = 8n, DEX_VARIANT1_BIT = 16n, DEX_VARIANT2_BIT = 32n, DEX_VARIANT3_BIT = 64n, DEX_FORM_FIRST_BIT = 128n;
export const DEX_GENDER_BITS = DEX_MALE_BIT | DEX_FEMALE_BIT;
/** Cada variante é marcada à parte: pegar a 3 não marca a 2 nem a 1. O bit da 1 também vem de qualquer captura comum. */
export const DEX_VARIANT_BITS = DEX_VARIANT1_BIT | DEX_VARIANT2_BIT | DEX_VARIANT3_BIT;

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
export const biomeName = (id: number): string => BIOME_NAMES[id] ?? tx`Bioma ${id}`;
export const BIOME_TOWN = 0;
export const BIOME_END = 50;
