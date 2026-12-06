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

/** Natureza n sobe NAT_ORDER[n/5] e baixa NAT_ORDER[n%5] (índices HP, Atk, Def, SpA, SpD, Spe); as cinco da diagonal são neutras. */
const NAT_ORDER = [1, 2, 5, 3, 4];

export function natureEffect(n: number): { up: number; down: number } | null {
  const up = NAT_ORDER[Math.floor(n / 5)], down = NAT_ORDER[n % 5];
  return up === down ? null : { up, down };
}

/** DexAttr (src/enums/dex-attr.ts): SHINY = 2n em caughtAttr. */
export const DEX_SHINY_BIT = 2n;
/** Outros bits de DexAttr: gênero (MALE 4, FEMALE 8), variantes 2 e 3 (32, 64) e formas (128 << índice). */
export const DEX_GENDER_BITS = 4n | 8n;
export const DEX_VARIANT_BITS = 32n | 64n;
export const DEX_FORM_FIRST_BIT = 128n;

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
