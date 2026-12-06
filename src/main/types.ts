// Snapshots simples do estado do jogo. Só o adaptador conhece os objetos do jogo.

export type MoveSnap = { id: number; name: string; type: number; power: number; accuracy: number; category: 0 | 1 | 2; priority: number };

export type MonSnap = {
  uid: number; name: string; speciesId: number; rootSpeciesId: number; level: number;
  hp: number; maxHp: number; hpFraction: number; types: number[]; teraType: number | null; terastallized: boolean;
  abilityName: string; abilityIndex: number; shiny: boolean;
  nature: number | null; ivs: number[] | null; stats: number[] | null; baseStats: number[]; statStages: number[];
  moves: MoveSnap[]; revealedMoveIds: number[]; iconKey: string; iconFrame: string;
  /** Disfarce da habilidade Ilusão (o que o jogo mostra), ou null. */
  illusion?: { name: string; speciesId: number; shiny: boolean; types: number[] } | null;
};

export type BattleSnap = { wave: number; modeId: number | null; weather: number | null; player: MonSnap[]; enemy: MonSnap[]; bench: MonSnap[] };

export type DexEntry = { ivs: number[]; natureAttr: bigint; caughtAttr: bigint; caughtCount: number; abilityAttr: number; passiveAttr: number; candyCount: number };

export type RewardOption = { name: string; description: string; kind: "heal" | "held" | "ball" | "other"; healAmount?: number };

export type WaveRecord = { wave: number; enemies: string[]; captured: string[]; reward: string | null; teamHpPct: number[] };

export type RunRecord = {
  id: string; startedAt: string; modeId: number | null; waves: WaveRecord[]; endedAt: string | null;
  reachedWave: number; defeat: { enemy: string; move: string | null } | null;
};
