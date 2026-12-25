/** type: tipo que o jogo usa de fato (Tera Blast, Weather Ball, Hidden Power, habilidades "-ate"). variable: golpe de dano sem poder fixo (Electro Ball, Low Kick...). */
export type MoveSnap = {
  id: number; name: string; type: number; power: number; accuracy: number; category: 0 | 1 | 2; priority: number; variable?: boolean; ppLeft?: number;
  /** Golpes médios por uso (multi-hit). */
  hits?: number;
  drawback?: "selfKo" | "recharge" | "charge" | "delay" | "selfDrop" | "recoil";
  /** both: acerta os dois inimigos; all: acerta também o aliado. */
  spread?: "both" | "all";
  boost?: { stats: number[]; stages: number };
  inflict?: number;
  heal?: number;
  /** Estágio de crítico do golpe (HighCritAttr 1; CritOnlyAttr 3 = sempre crítico). */
  critStage?: number;
  /** Efeito extra de golpe de dano: status ou recuo, com chance em %. */
  effect?: { status?: number; flinch?: boolean; chance: number };
  /** O tipo mudou por habilidade ou efeito (Pixilate, Tera Blast...). */
  converted?: boolean;
  /** PP máximo. */
  pp?: number;
  /** Flags do jogo que habilidades usam: contact, punch, slice, bite, pulse, sound, reckless. */
  flags?: string[];
  /** Parte do dano causado que volta como HP (Drain Punch 0,5). sap: cura pelo Ataque do alvo (Strength Sap). */
  drain?: number; sap?: boolean;
  /** Mudanças nos próprios atributos ao usar, com a chance em %. Vale para golpe de dano e de status. */
  selfStages?: { stats: number[]; stages: number; chance: number }[];
  /** Mudanças nos atributos do alvo, com a chance em %. */
  foeStages?: { stats: number[]; stages: number; chance: number }[];
  /** Dano por turno que o golpe deixa no alvo. */
  dot?: "salt" | "seed" | "trap" | "curse";
  /** Recuo: parte do dano causado (of dealt) ou do HP máximo (of max). */
  recoil?: { ratio: number; of: "dealt" | "max" };
  /** Condição para funcionar: primeiro turno, alvo dormindo, você dormindo, não apanhar antes, alvo atacando, ou quase nunca. */
  cond?: "first" | "foeAsleep" | "selfAsleep" | "focus" | "foeAttacks" | "rare" | "once" | "ownType" | "alternate" | "stock";
  /** Já falharia agora: usado uma vez só, tipo perdido, repetido ou sem carga guardada. */
  spent?: boolean;
  /** Quem erra se machuca (High Jump Kick). */
  crash?: boolean;
  /** Atributo de ataque diferente: a própria Defesa (Body Press) ou o Ataque do alvo (Foul Play). hitsDef: especial que bate na Defesa. */
  atkFrom?: "def" | "foe"; hitsDef?: boolean;
  /** Poder ou dano que depende da luta: HP do usuário, boosts, metade do HP do alvo, nível, nocaute direto, igualar o HP. */
  scale?: "userHp" | "boosts" | "halfHp" | "level" | "ohko" | "matchHp";
  /** Outros efeitos de golpe de status que a simulação conta: telas e cura por turno. */
  guard?: "phys" | "spec" | "both"; regen?: number;
  /** Troca você ou o alvo ao acertar. */
  pivot?: boolean;
  /** De onde vem um golpe que dá para reaprender. */
  source?: "level" | "egg" | "tm";
  /** Poder agora contra cada adversário em campo (uid), lido do jogo, para golpes de poder variável. */
  live?: Record<number, number>;
  /** Golpe do inimigo: nota da IA do jogo contra cada um dos seus ativos (uid), já com efetividade e STAB. */
  ai?: Record<number, number>;
  /** Peso de cada ativo na escolha do alvo, e os tipos dele quando a nota foi lida (a Tera muda a conta). */
  aim?: Record<number, number>; aiTypes?: Record<number, string>;
  /** Falharia agora contra estes ativos (uid), ou nem dá para escolher (Encore, Taunt, carga). */
  fails?: number[]; blocked?: boolean;
};

export type MonSnap = {
  uid: number; name: string; speciesId: number; rootSpeciesId: number; level: number;
  hp: number; maxHp: number; hpFraction: number; types: number[]; teraType: number | null; terastallized: boolean;
  abilityName: string; abilityIndex: number; shiny: boolean;
  /** Habilidade e, se estiver ativa, a passiva, em inglês. */
  abilities?: string[];
  /** Efeitos que tiram HP dele por turno agora: seed, salt, trap, curse. */
  dots?: string[];
  nature: number | null; ivs: number[] | null; stats: number[] | null; baseStats: number[]; statStages: number[];
  /** Para estimar atributos escondidos, só com o que o jogo mostra: base com forma, fusão e vitaminas, e IV médio (sobe com a onda nos treinadores). */
  seenBase?: number[]; avgIv?: number;
  /** Bônus de poder ativo: Supreme Overlord (todos os golpes) e Flash Fire ou Charge (só o tipo). */
  /** Tipos sem a Tera: o STAB deles continua valendo. */
  ownTypes?: number[]; gender?: number;
  /** Inimigo de treinador que vai terastalizar neste turno (só com informação escondida liberada). */
  teraNext?: boolean;
  /** Protosynthesis ou Quark Drive ativos: atributo (enum Stat) e multiplicador. */
  statBoost?: { stat: number; mult: number };
  powerBoost?: { all: number; type?: number; mult?: number };
  /** Itens X ativos no time (X Attack...): quanto cada atributo (enum Stat) soma ao multiplicador do estágio. */
  teamBoosts?: Record<number, number>;
  /** Dire Hit ativo: um estágio de crítico a mais. */
  teamCrit?: number;
  moves: MoveSnap[]; revealedMoveIds: number[];
  /** Evoluções que exigem um golpe (move) ou um golpe de um tipo (type). Basta cumprir uma; vazio quando dá para evoluir sem isso. */
  evoNeeds?: { move?: number; type?: number; into: string; level: number }[];
  /** false: moves tem só os golpes vistos e ainda podem faltar golpes (informação escondida desligada). */
  movesComplete?: boolean;
  /** Só inimigos: golpes que a espécie pode ter neste nível, com o peso do jogo. Função para não entrar nas chaves de cache. */
  pool?: () => import("./move-pool").PoolMove[];
  /** Itens segurados visíveis (id do modificador e pilhas), lidos do jogo. */
  items?: { id: string; count: number; stuck?: boolean; moveType?: number; berry?: number; name?: string; max?: number }[]; iconKey: string; iconFrame: string;
  /** Disfarce da habilidade Ilusão (o que o jogo mostra), ou null. */
  illusion?: { name: string; speciesId: number; shiny: boolean; types: number[] } | null;
  /** Só inimigos: dá para jogar Poké Ball comum agora (não é treinador, chefe com escudo, nem luta proibida). */
  catchable?: boolean;
  /** Só inimigos: chefe que dá para capturar depois de quebrar todos os escudos. */
  shieldUp?: boolean;
  /** Batalha dupla: dá para capturar só quando sobrar um inimigo (o jogo recusa a bola com dois em campo). */
  catchLater?: boolean;
  /** getDexAttr() em decimal (bigint não passa por JSON): gênero, shiny, variante e forma. */
  dexAttr?: string;
  formName?: string;
  /** Taxa de captura da espécie (species.catchRate) e status atual (StatusEffect: 0 nenhum, 1 Poison, 2 Toxic, 3 Paralysis, 4 Sleep, 5 Freeze, 6 Burn). */
  catchRate?: number;
  statusEffect?: number;
  /** Primeiro turno em campo nesta batalha: Fake Out e First Impression só funcionam nele. Sem valor quando o jogo não informa. */
  /** Preso em campo: o jogo não deixa trocar (Shadow Tag, Magnet Pull, Mean Look, Fairy Lock...). */ trapped?: boolean; firstTurn?: boolean;
  /** Tem Pokérus. */
  pokerus?: boolean;
  /** Só na simulação: golpes que estão em sequência e quantos usos já contam. Sem valor vale o poder lido do jogo. */
  chain?: { ids: number[]; n: number };
  /** Turnos de sono que faltam (contador do jogo, informação escondida). */
  sleepTurns?: number;
  /** Chefe: total de segmentos de HP e índice atual (quantos escudos ainda restam). */
  boss?: { segments: number; index: number } | null;
  /** Só inimigos selvagens: faixa de raridade no bioma atual (BiomePoolTier: 0 comum .. 4 ultra raro, 5..8 chefe), ou null. */
  rarity?: number | null;
  /** Chance (%) de essa espécie aparecer num encontro deste bioma agora: chance da faixa / espécies da faixa. */
  rarityPct?: number | null;
};

export type BattleSnap = { wave: number; modeId: number | null; weather: number | null; trickRoom?: boolean; tailwind?: { player: boolean; enemy: boolean }; terrain?: number | null;
  /** Batalha em dupla (mesmo com alguém caído). */
  double?: boolean;
  /** Future Sight e Doom Desire a caminho: quem usou, o lugar que vai acertar e em quantos turnos. */
  late?: { from: number; move: number; slot: number; t: number }[];
  /** ArenaTag ativos em cada lado (REFLECT, LIGHT_SCREEN, AURORA_VEIL, SAFEGUARD...). */
  sideTags?: { player: string[]; enemy: string[] };
  trainerLeft?: { alive: number; total: number } | null;
  /** Fugas já tentadas nesta luta. Sem valor quando o jogo não deixa fugir (treinador, luta final, encontros). */
  fleeTries?: number;
  /** Treinador à vista na batalha (TrainerType do jogo). */
  trainerType?: number | null;
  /** Turnos restantes de clima, terreno e efeitos de campo (o painel de arena do jogo mostra). side: 0 os dois, 1 você, 2 inimigo. */
  fieldTurns?: { weather: number; terrain: number; tags: { tag: string; side: number; turns: number; /** Camadas de Spikes e Toxic Spikes. */ layers?: number }[] };
  /** Tera Orb no time e a Tera deste bioma ainda não usada. */
  teraReady?: boolean; player: MonSnap[]; enemy: MonSnap[]; bench: MonSnap[] };

export type DexEntry = { ivs: number[]; natureAttr: bigint; caughtAttr: bigint; caughtCount: number; abilityAttr: number; passiveAttr: number; candyCount: number; valueReduction?: number;
  /** Evolução: registro do starter da linha. O jogo soma nele tudo o que é capturado em qualquer estágio. */
  root?: { name: string; ivs: number[]; natureAttr: bigint; caughtAttr: bigint } };

/** Opção da tela de recompensa ou da loja, lida do ModifierType do jogo (campo id, ex.: "MINT", "BERRY", "TM_GREAT"). */
export type RewardOption = {
  id: string; name: string; description: string; icon?: string;
  source: "reward" | "shop"; cost: number;
  /** Uids do time que o item aceita (selectFilter do jogo); null quando o item não escolhe Pokémon. */
  usableBy: number[] | null;
  nature?: number; berry?: number; ballType?: number; count?: number;
  move?: MoveSnap; heal?: { points: number; percent: number };
  boostType?: number; stat?: number; teraType?: number;
  /** ModifierTier: 0 comum, 1 ótimo, 2 ultra, 3 rogue, 4 master, 5 luxo. */
  tier?: number;
  /** Item de evolução: no que cada membro (uid) vira com este item, pela regra do jogo. */
  evolves?: Record<number, { name: string; bst: number }>;
  /** Mentas: uids cujo starter ganharia essa natureza na Dex. */
  unlocksFor?: number[];
};

export type PartyMon = MonSnap & { fainted: boolean; status: boolean };

export type RewardContext = { money: number; balls: number[]; party: PartyMon[]; lines?: StarterInfo[] | null; teras?: Map<number, number>;
  wave?: number; modeId?: number | null;
  /** Set ideal de cada um que já foi calculado, para o Memory Mushroom, e quantos faltam. */
  sets?: import("./moveset").IdealSet[]; setsPending?: number;
  /** Itens do jogador que não ficam com um Pokémon (Exp. Charm, Amulet Coin...): id e pilhas. */
  bag?: Record<string, number>;
  /** X itens e Dire Hit ativos: quantas batalhas ainda duram. */
  temps?: { id: string; stat?: number; left: number }[];
  /** Limite de nível por experiência neste bloco de 10 ondas, e o que as lutas fixas já mostraram. */
  maxLevel?: number; seen?: SeenFoes;
  /** O jogo cura o time todo de graça depois de cada 10ª onda; alguns desafios desligam. */
  freeHeal?: boolean };

export type WaveRecord = { wave: number; enemies: string[]; captured: string[]; reward: string | null; teamHpPct: number[] };

/** O que as lutas fixas já mostraram: treinador por onda e as espécies que o rival mandou. */
export type SeenFoes = { trainers: Record<number, number>; rival: number[] };

/** O que o jogo registrou desde a última leitura: golpes que acertaram, golpes usados e quem está desmaiado. */
export type TurnLog = {
  wave: number; turn: number; down: number[];
  /** frac: dano em parte do HP máximo do alvo. capped: parou no HP que restava ou num escudo. snap: o golpe, que já apareceu ao ser usado. */
  hits: { source: number; target: number; move: number; frac: number; crit: boolean; capped: boolean; killed: boolean; snap?: MoveSnap }[];
  used: { uid: number; move: number }[];
  /** Golpes que você escolheu neste turno, mesmo que o Pokémon caia antes de agir. */
  chosen: { uid: number; move: number }[];
};

/**
 * Acerto das previsões numa run. mine e theirs: [golpes, dentro da faixa, soma do erro em log].
 * ko, win e foe: [casos, soma das chances previstas, quantos aconteceram]. by: por golpe, habilidade, item e clima, [casos, soma do erro].
 */
export type Accuracy = {
  v: number; mine: [number, number, number]; theirs: [number, number, number]; ko: [number, number, number]; win: [number, number, number]; foe: [number, number, number];
  by: Record<string, [number, number]>;
  /** Nocaute, luta e golpe do inimigo por faixa de chance, para conferir a porcentagem. */
  cal?: Partial<Record<"ko" | "win" | "foe", import("./check").Band[]>>;
  /** Nocautes e lutas dados como quase certos que não aconteceram. hit: quanto o golpe tirou, em % do HP; sem valor, não acertou. */
  miss?: { k: "ko" | "win"; w: number; a: string; d: string; m: string; p: number; need: number; hit?: number; foe?: string; ctx: string }[];
  /** Últimos golpes fora da faixa: previsto (máximo) e tirado, em % do HP. */
  off: { w: number; a: string; d: string; m: string; exp: number; got: number; crit?: boolean; exact?: boolean; by: string[]; ctx?: string }[];
};

export type RunRecord = {
  id: string; startedAt: string; modeId: number | null; waves: WaveRecord[]; endedAt: string | null;
  reachedWave: number; defeat: { enemy: string; move: string | null } | null;
  /** Nocautes feitos por cada Pokémon do time e quantas vezes cada um desmaiou, pelo nome. */
  kos?: Record<string, number>; faints?: Record<string, number>;
  /** Cada bola jogada: a chance mostrada e se pegou. */
  throws?: { chance: number; caught: boolean; ball?: number }[];
  seen?: SeenFoes;
  acc?: Accuracy;
  earned?: Earned;
};

/** O que a run rendeu para um starter. shiny e eggs são bits; at: doces na última conta, para desfazer o que um recarregamento apagou. */
export type EarnedMon = { candy?: number; fresh?: boolean; shiny?: number; eggs?: number; hidden?: boolean; win?: boolean; at?: number };
export type Earned = Record<number, EarnedMon>;

/** Meta de doces de um starter. red: reduções que ele já tinha quando a meta foi escolhida. */
export type Goal = { id: number; kind: "passive" | "cost" | "egg"; red?: number };

/** Item segurado: id do tipo de modificador, pilhas, ícone e o tipo de golpe dos boosters. */
export type HeldItem = { id: string; name: string; count: number; icon: string; moveType?: number };

/** Desmaio visto no FaintPhase: quem caiu e quem deu o golpe (só quando foi golpe). */
export type FaintEvent = { key: string; name: string; enemy: boolean; by: string | null };

/** Cópia simples da tabela de biomas do jogo (allBiomes). pool[tier][hora]: hora -1 = qualquer, 0..3 = Dawn, Day, Dusk, Night. */
export type BiomeInfo = { links: (number | [number, number])[]; pool: Record<number, Record<number, number[]>>; trainerChance: number };
export type BiomeTable = Map<number, BiomeInfo>;

/** Estágio da linha evolutiva: de quem evolui, nível (1 = item ou condição) e o texto do jogo de como evoluir. */
export type EvoStage = { id: number; name: string; from?: number | null; level?: number | null; how?: string; caught?: boolean; iconKey?: string; iconFrame?: string };

/** Dados de uma espécie (starter) para a ficha da Dex. */
export type SpeciesDetail = {
  rootId: number; name: string; iconKey: string; iconFrame: string; types: number[];
  line: EvoStage[];
  forms: string[]; malePercent: number | null; hasAbility2: boolean; hasHidden: boolean;
  variants: [boolean, boolean, boolean];
  caughtAttr: bigint; natureAttr: bigint; ivs: number[];
  /** Vezes que a linha já apareceu para você. */
  seenCount?: number;
  abilityAttr: number; passiveAttr: number; eggMoves: number; valueReduction: number; candyCount: number; cost: number | null;
  /** Nomes dos 4 golpes de ovo e das habilidades (1, 2 e oculta), para a ficha. */
  eggNames?: string[]; abilityNames?: string[];
  /** Ovos de doce desta espécie: contador sem shiny, contador de shinies sem variante nova, e se ainda falta variante. */
  candyEggs?: { shiny: number; variant: number; missing: boolean };
};

/** Evolução por nível lida da tabela do jogo: espécie alvo, nível e se tem condição extra (amizade, hora, item segurado...). */
export type EvoInfo = { to: number; level: number; conditional: boolean };

/** Starter da tela de seleção com a linha evolutiva (tipos e total de atributos de cada estágio). */
export type StarterInfo = {
  id: number; name: string; iconKey: string; iconFrame: string; cost: number;
  types: number[]; bst: number; eggMoves: number;
  /** Bits dos golpes de ovo liberados (1, 2, 4 e 8, o raro). */
  eggBits?: number;
  /** Passiva liberada e habilidades liberadas (1, 2 e 4, a oculta), do save. */
  passive?: boolean; abilityAttr?: number;
  /** Atributos base na ordem do jogo: HP, Atk, Def, SpA, SpD, Spe. */
  stats?: number[];
  evos: { id: number; name: string; types: number[]; bst: number; stats?: number[] }[];
};

/** Tela de seleção: pontos da run e desafios ativos (Challenges: 0 geração, 1 tipo, 2 custo máximo menor). */
export type StarterScreen = { modeId: number | null; budget: number; party: number[]; challenges: { id: number; value: number }[]; starters: StarterInfo[] };

/** Inimigo de uma onda futura da Daily. variant: 0 ou a variante shiny de 1 a 3. */
export type DailyMon = { mon: MonSnap; variant: number; bst: number; caught: boolean };
/** unsure: um item seu pode trocar o inimigo desta onda. */
export type DailyWave = { wave: number; biome: number; double: boolean; trainer: string | null; mons: DailyMon[]; unsure?: boolean };
/** Trecho da Daily num bioma: ondas de from a to e os biomas que podem vir depois. */
export type DailyPath = { from: number; to: number; biome: number; waves: DailyWave[]; next: number[] };

export type EggInfo = { hatchWaves: number; speciesId: number | null; tier: number };

/** Starter escolhido: habilidades da forma final por bit de abilityAttr (1, 2, 4 oculta), passiva e naturezas liberadas. */
export type StarterBuild = {
  rootId: number; finalId: number; name: string; finalName: string; iconKey: string; iconFrame: string;
  /** Atributos base da forma final: HP, Atk, Def, SpA, SpD, Spe. */
  stats: number[];
  slots: { bit: number; id: number; unlocked: boolean }[];
  passive: { id: number | null; unlocked: boolean; enabled: boolean };
  natureAttr: bigint; candy: number; cost: number;
  /** Golpes que ele pode ter no começo (nível 5 ou menos), golpes de ovo liberados em bits e o conjunto já escolhido, se está no time. */
  startMoves?: number[]; eggBits?: number; moveset?: number[];
};

/** Encontro GTS: um membro do seu time e as 3 ofertas por ele. */
export type GtsGroup = { mine: MonSnap; offers: MonSnap[] };

/** Encontro misterioso aberto: tipo (MysteryEncounterType), opções liberadas e dados extras que o jogo guarda em misc. */
export type EncounterSnap = {
  type: number; options: { ok: boolean; cost: number | null }[];
  itemName?: string; enemySpeed?: number; numBerries?: number;
};
