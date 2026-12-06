/** type: tipo que o jogo usa de fato (Tera Blast, Weather Ball, Hidden Power, habilidades "-ate"). variable: golpe de dano sem poder fixo (Electro Ball, Low Kick...). */
export type MoveSnap = {
  id: number; name: string; type: number; power: number; accuracy: number; category: 0 | 1 | 2; priority: number; variable?: boolean; ppLeft?: number;
  /** Golpes médios por uso (multi-hit). */
  hits?: number;
  drawback?: "selfKo" | "recharge" | "charge" | "selfDrop" | "recoil";
  /** both: acerta os dois inimigos; all: acerta também o aliado. */
  spread?: "both" | "all";
  boost?: { stats: number[]; stages: number };
  inflict?: number;
  heal?: number;
};

export type MonSnap = {
  uid: number; name: string; speciesId: number; rootSpeciesId: number; level: number;
  hp: number; maxHp: number; hpFraction: number; types: number[]; teraType: number | null; terastallized: boolean;
  abilityName: string; abilityIndex: number; shiny: boolean;
  nature: number | null; ivs: number[] | null; stats: number[] | null; baseStats: number[]; statStages: number[];
  moves: MoveSnap[]; revealedMoveIds: number[]; iconKey: string; iconFrame: string;
  /** Disfarce da habilidade Ilusão (o que o jogo mostra), ou null. */
  illusion?: { name: string; speciesId: number; shiny: boolean; types: number[] } | null;
  /** Só inimigos: dá para jogar Poké Ball comum agora (não é treinador, chefe com escudo, nem luta proibida). */
  catchable?: boolean;
  /** Batalha dupla: dá para capturar só quando sobrar um inimigo (o jogo recusa a bola com dois em campo). */
  catchLater?: boolean;
  /** getDexAttr() em decimal (bigint não passa por JSON): gênero, shiny, variante e forma. */
  dexAttr?: string;
  formName?: string;
  /** Taxa de captura da espécie (species.catchRate) e status atual (StatusEffect: 0 nenhum, 1 Poison, 2 Toxic, 3 Paralysis, 4 Sleep, 5 Freeze, 6 Burn). */
  catchRate?: number;
  statusEffect?: number;
  /** Chefe: total de segmentos de HP e índice atual (quantos escudos ainda restam). */
  boss?: { segments: number; index: number } | null;
  /** Só inimigos selvagens: faixa de raridade no bioma atual (BiomePoolTier: 0 comum .. 4 ultra raro, 5..8 chefe), ou null. */
  rarity?: number | null;
  /** Chance (%) de essa espécie aparecer num encontro deste bioma agora: chance da faixa / espécies da faixa. */
  rarityPct?: number | null;
};

export type BattleSnap = { wave: number; modeId: number | null; weather: number | null; terrain?: number | null; trainerLeft?: { alive: number; total: number } | null; player: MonSnap[]; enemy: MonSnap[]; bench: MonSnap[] };

export type DexEntry = { ivs: number[]; natureAttr: bigint; caughtAttr: bigint; caughtCount: number; abilityAttr: number; passiveAttr: number; candyCount: number };

/** Opção da tela de recompensa ou da loja, lida do ModifierType do jogo (campo id, ex.: "MINT", "BERRY", "TM_GREAT"). */
export type RewardOption = {
  id: string; name: string; description: string; icon?: string;
  source: "reward" | "shop"; cost: number;
  /** Uids do time que o item aceita (selectFilter do jogo); null quando o item não escolhe Pokémon. */
  usableBy: number[] | null;
  nature?: number; berry?: number; ballType?: number; count?: number;
  move?: MoveSnap; heal?: { points: number; percent: number };
  boostType?: number; stat?: number;
  /** ModifierTier: 0 comum, 1 ótimo, 2 ultra, 3 rogue, 4 master, 5 luxo. */
  tier?: number;
  /** Mentas: uids cujo starter ganharia essa natureza na Dex. */
  unlocksFor?: number[];
};

export type PartyMon = MonSnap & { fainted: boolean; status: boolean };

export type RewardContext = { money: number; balls: number[]; party: PartyMon[] };

export type WaveRecord = { wave: number; enemies: string[]; captured: string[]; reward: string | null; teamHpPct: number[] };

export type RunRecord = {
  id: string; startedAt: string; modeId: number | null; waves: WaveRecord[]; endedAt: string | null;
  reachedWave: number; defeat: { enemy: string; move: string | null } | null;
};

/** Cópia simples da tabela de biomas do jogo (allBiomes). pool[tier][hora]: hora -1 = qualquer, 0..3 = Dawn, Day, Dusk, Night. */
export type BiomeInfo = { links: (number | [number, number])[]; pool: Record<number, Record<number, number[]>>; trainerChance: number };
export type BiomeTable = Map<number, BiomeInfo>;

/** Dados de uma espécie (starter) para a ficha da Dex. */
export type SpeciesDetail = {
  rootId: number; name: string; iconKey: string; iconFrame: string;
  line: { id: number; name: string }[];
  forms: string[]; malePercent: number | null; hasAbility2: boolean; hasHidden: boolean;
  variants: [boolean, boolean, boolean];
  caughtAttr: bigint; natureAttr: bigint; ivs: number[];
  abilityAttr: number; passiveAttr: number; eggMoves: number; valueReduction: number; candyCount: number; cost: number | null;
};

/** Evolução por nível lida da tabela do jogo: espécie alvo, nível e se tem condição extra (amizade, hora, item segurado...). */
export type EvoInfo = { to: number; level: number; conditional: boolean };

export type EggInfo = { hatchWaves: number; speciesId: number | null; tier: number };
