// Único arquivo que toca objetos do jogo. Converte a cena em snapshots simples.
import { SIMULATED_DAMAGE_IS_SAFE, PHASE, natureBit } from "./constants";
import type { EggInfo, EvoInfo, BattleSnap, BiomeInfo, BiomeTable, DexEntry, MonSnap, MoveSnap, PartyMon, RewardContext, RewardOption, SpeciesDetail } from "./types";

class AdapterError extends Error {}

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function safe<T>(fn: () => T, fallback: T): T {
  try {
    const v = fn();
    return v === undefined || v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

function toBig(v: unknown): bigint {
  try { return BigInt(v as bigint | number | string); } catch { return 0n; }
}

function moveSnap(m: Any, owner?: Any): MoveSnap {
  const mv = safe(() => m.getMove(), {} as Any);
  const power = safe(() => mv.power, 0);
  const category = safe(() => mv.category, 2) as 0 | 1 | 2;
  return {
    id: safe(() => m.moveId, 0),
    name: safe(() => m.getName(), "?"),
    // getMoveType com simulated (padrão) só calcula, não dispara efeitos.
    type: owner ? safe(() => owner.getMoveType(mv) as number, safe(() => mv.type, 0)) : safe(() => mv.type, 0),
    power,
    accuracy: safe(() => mv.accuracy, -1),
    category,
    priority: safe(() => mv.priority, 0),
    variable: category !== 2 && !(power > 0),
    ppLeft: safe(() => Number(m.getMovePp()) - Number(m.ppUsed), undefined),
    ...moveTraits(mv, owner),
  };
}

const attrs = (mv: Any, name: string): Any[] => safe(() => mv.getAttrs(name) as Any[], []);

/** Efeitos que mudam o valor real do golpe. Só lê atributos; calculateExpectedHitCount é conta pura. */
function moveTraits(mv: Any, owner?: Any): Partial<MoveSnap> {
  const t: Partial<MoveSnap> = {};
  const multi = attrs(mv, "MultiHitAttr")[0];
  if (multi) {
    const max = owner ? safe(() => !!owner.hasAbilityWithAttr("MaxMultiHitAbAttr"), false) : false;
    t.hits = safe(() => Number(multi.calculateExpectedHitCount(mv, { ignoreAcc: true, maxMultiHit: max })), 0) || undefined;
  }
  const has = (n: string) => attrs(mv, n).length > 0;
  const selfDrop = attrs(mv, "StatStageChangeAttr").some((a: Any) => a.selfTarget && Number(a.stages) < 0);
  if (has("SacrificialAttr") || has("SacrificialAttrOnHit")) t.drawback = "selfKo";
  else if (has("RechargeAttr")) t.drawback = "recharge";
  else if (safe(() => !!mv.isChargingMove(), false)) t.drawback = "charge";
  else if (selfDrop) t.drawback = "selfDrop";
  else if (has("RecoilAttr") || has("HalfSacrificialAttr")) t.drawback = "recoil";
  const target = safe(() => Number(mv.moveTarget), -1);
  if (target === 4) t.spread = "all";
  else if (target === 6 || target === 8) t.spread = "both";
  if (safe(() => mv.category, 0) === 2) {
    const boost = attrs(mv, "StatStageChangeAttr").find((a: Any) => a.selfTarget && Number(a.stages) > 0);
    if (boost) t.boost = { stats: safe(() => [...boost.stats].map(Number), []), stages: Number(boost.stages) };
    const st = attrs(mv, "StatusEffectAttr").find((a: Any) => !a.selfTarget);
    if (st) t.inflict = Number(st.effect);
    const heal = attrs(mv, "HealAttr")[0];
    if (heal && heal.selfTarget) t.heal = safe(() => Number(heal.healRatio), 0.5);
  }
  return t;
}

function monSnap(p: Any): MonSnap {
  const hp = safe(() => p.hp, 0);
  const maxHp = safe(() => p.getMaxHp(), 1);
  return {
    uid: safe(() => p.id, 0),
    name: safe(() => p.name, "?"),
    speciesId: safe(() => p.species.speciesId, 0),
    rootSpeciesId: safe(() => p.species.getRootSpeciesId(true), safe(() => p.species.speciesId, 0)),
    level: safe(() => p.level, 1),
    hp, maxHp,
    hpFraction: maxHp > 0 ? hp / maxHp : 0,
    types: safe(() => [...p.getTypes()], []),
    teraType: safe(() => p.teraType, null),
    terastallized: safe(() => !!p.isTerastallized, false),
    abilityName: safe(() => p.getAbility().name, "?"),
    abilityIndex: safe(() => p.abilityIndex, 0),
    shiny: safe(() => !!p.isShiny(), false),
    nature: safe(() => p.getNature(), safe(() => p.nature, null)),
    ivs: safe(() => [...p.ivs], null),
    stats: safe(() => [...p.stats], null),
    baseStats: safe(() => [...p.species.baseStats], []),
    statStages: safe(() => [...p.summonData.statStages], []),
    moves: safe(() => p.moveset.filter(Boolean).map((m: Any) => moveSnap(m, p)), []),
    revealedMoveIds: safe(() => [...new Set<number>(p.getLastXMoves(0).map((t: Any) => t.move))], []),
    catchRate: safe(() => Number(p.species.catchRate) || 0, 0),
    boss: safe(() => (p.isBoss() ? { segments: Number(p.bossSegments) || 1, index: Number(p.bossSegmentIndex) || 0 } : null), null),
    statusEffect: safe(() => Number(p.status?.effect) || 0, 0),
    iconKey: safe(() => p.getIconAtlasKey(), ""),
    iconFrame: safe(() => String(p.getIconId()), ""),
    illusion: safe(() => {
      const il = p.summonData.illusion;
      if (!il) return null;
      return { name: String(il.name), speciesId: Number(il.species), shiny: !!il.shiny, types: [...p.getTypes({ useIllusion: true })] };
    }, null),
  };
}

const alive = (p: Any) => !!p && safe(() => p.hp, 0) > 0;
const onField = (p: Any) => safe(() => p.isOnField(), true);
// Mesmas regras do CommandPhase do jogo: sem bola contra treinador, evento que proíbe, ou no bioma final (id 50).
const BIOME_END = 50;
const BATTLE_TRAINER = 1;
const BATTLE_MYSTERY = 3;
const rarityFields = (r: { tier: number; pct: number } | null) => ({ rarity: r ? r.tier : null, rarityPct: r ? r.pct : null });
const shielded = (p: Any) => safe(() => !!p.isBoss() && p.bossSegmentIndex >= 1, false);

export function createAdapter(scene: unknown) {
  const S = scene as Any;
  if (!S || typeof S.getEnemyField !== "function" || typeof S.getPlayerParty !== "function") {
    throw new AdapterError("cena sem getEnemyField/getPlayerParty");
  }

  const fieldMons = (): Any[] => [
    ...safe(() => S.getPlayerField(true), [] as Any[]),
    ...safe(() => S.getEnemyField(true), [] as Any[]),
  ].filter(Boolean);

  const ballCounts = (): number[] => {
    const counts = safe(() => S.pokeballCounts as Record<number, number>, {} as Record<number, number>);
    return [0, 1, 2, 3, 4].map((i) => Number(counts?.[i]) || 0);
  };

  const currentPhase = () => safe(() => S.phaseManager.getCurrentPhase(), null as Any);

  return {
    readBattle(): BattleSnap | null {
      const wild = safe(() => S.currentBattle.battleType !== BATTLE_TRAINER && !S.currentBattle.trainer, false);
      // Mesma tabela que o jogo sorteia (arena.pokemonPool, só a hora do dia atual). Guarda a espécie base; a evoluída vem depois.
      // Chances das faixas em arena.ts (rolagem 0-511 comum, 0-63 chefe), sem contar a sorte.
      const TIER_ODDS = [356 / 512, 124 / 512, 26 / 512, 5 / 512, 1 / 512, 44 / 64, 14 / 64, 5 / 64, 1 / 64];
      const rarityOf = (p: Any): { tier: number; pct: number } | null => safe(() => {
        const pool = S.arena.pokemonPool as Record<string, unknown[]>;
        const ids = [safe(() => p.species.speciesId, -1), safe(() => p.species.getRootSpeciesId(true), -1)];
        const tiers = Object.keys(pool).map(Number).sort((a, b) => a - b);
        // Onda comum só sorteia das faixas 0-4 e onda de chefe das 5-8; a espécie evoluída aparece pela base (raiz).
        const order = safe(() => !!p.isBoss(), false) ? tiers.filter((t) => t >= 5) : tiers.filter((t) => t < 5);
        const idOf = (e: unknown) => (typeof e === "number" ? e : Number(Object.keys(e as object)[0]));
        for (const id of ids) for (const t of order) {
          const list = pool[t] ?? [];
          const hits = list.filter((e) => idOf(e) === id).length;
          if (hits) return { tier: t, pct: (TIER_ODDS[t] ?? 0) * (hits / list.length) * 100 };
        }
        return null;
      }, null);
      const battleAllowsCatch = () => safe(() => {
        const b = S.currentBattle;
        if (b.battleType === BATTLE_TRAINER || b.trainer) return false;
        if (b.battleType === BATTLE_MYSTERY && !b.mysteryEncounter?.catchAllowed) return false;
        return S.arena.biomeId !== BIOME_END && S.arena.biomeType !== BIOME_END;
      }, true);
      const enemyRaw = safe(() => S.getEnemyField(true), [] as Any[]).filter((p: Any) => alive(p) && onField(p));
      if (!enemyRaw.length) return null;
      const playerRaw = safe(() => S.getPlayerField(true), [] as Any[]).filter((p: Any) => alive(p) && onField(p));
      const benchRaw = safe(() => S.getPlayerParty(), [] as Any[]).filter((p: Any) => alive(p) && !playerRaw.includes(p));
      return {
        wave: safe(() => S.currentBattle.waveIndex, 0),
        modeId: safe(() => S.gameMode.modeId, null),
        weather: safe(() => S.arena.weather.weatherType, null),
        terrain: safe(() => S.arena.terrain?.terrainType ?? 0, null),
        player: playerRaw.map(monSnap),
        enemy: enemyRaw.map((p: Any) => {
          const ok = battleAllowsCatch() && !shielded(p);
          return { ...monSnap(p), catchable: ok && enemyRaw.length === 1, catchLater: ok && enemyRaw.length > 1, ...rarityFields(wild ? rarityOf(p) : null),
            dexAttr: safe(() => String(p.getDexAttr()), undefined as string | undefined),
            formName: safe(() => String(p.species.forms[p.formIndex].formName || ""), "") || undefined };
        }),
        bench: benchRaw.map(monSnap),
        trainerLeft: wild ? null : safe(() => {
          const party = S.getEnemyParty() as Any[];
          return { alive: party.filter(alive).length, total: party.length };
        }, null),
      };
    },

    readParty(): MonSnap[] {
      return safe(() => S.getPlayerParty() as Any[], [] as Any[]).filter(alive).map(monSnap);
    },

    /** Efetividade pela função do jogo (considera habilidades e Tera). 1 se não achar os Pokémon. */
    effectiveness(defUid: number, type: number, atkUid: number, useIllusion = false): number {
      const all = [...fieldMons(), ...safe(() => S.getPlayerParty() as Any[], [] as Any[])];
      const def = all.find((p) => safe(() => p.id, -1) === defUid);
      const atk = all.find((p) => safe(() => p.id, -1) === atkUid);
      if (!def) return 1;
      return safe(() => def.getAttackTypeEffectiveness(type, { source: atk, useIllusion }) as number, 1);
    },

    readDex(speciesId: number, rootSpeciesId: number): DexEntry | null {
      const d = safe(() => S.gameData.dexData[speciesId], null as Any);
      if (!d) return null;
      const st = safe(() => S.gameData.starterData[rootSpeciesId], {} as Any);
      return {
        ivs: safe(() => [...d.ivs], [0, 0, 0, 0, 0, 0]),
        natureAttr: toBig(safe(() => d.natureAttr, 0)),
        caughtAttr: toBig(safe(() => d.caughtAttr, 0)),
        caughtCount: safe(() => d.caughtCount, 0),
        abilityAttr: safe(() => st.abilityAttr, 0),
        passiveAttr: safe(() => st.passiveAttr, 0),
        candyCount: safe(() => st.candyCount, 0),
      };
    },

    listDex(): Array<{ speciesId: number; name: string; cost: number | null; iconKey: string; iconFrame: string } & DexEntry> {
      // Lista por starter: só a lista allSpecies da tela de seleção tem nomes (572 de 1084 no dexData).
      const starters = safe(() => S.ui.handlers.find((h: Any) => h && Array.isArray(h.allSpecies)).allSpecies as Any[], [] as Any[]);
      const out: Array<{ speciesId: number; name: string; cost: number | null; iconKey: string; iconFrame: string } & DexEntry> = [];
      for (const sp of starters) {
        const id = safe(() => sp.speciesId, 0);
        const entry = this.readDex(id, id);
        if (entry) out.push({
          speciesId: id,
          name: safe(() => sp.name, `#${id}`),
          cost: safe(() => S.gameData.getSpeciesStarterValue(id) as number, null),
          iconKey: safe(() => String(sp.getIconAtlasKey(0, false, 0)), ""),
          iconFrame: safe(() => String(sp.getIconId(false, 0, false, 0)), ""),
          ...entry,
        });
      }
      return out;
    },

    /** Dados de um starter para a ficha. A linha evolutiva vem de getEvolutionLevels, que busca cada evolução no registro do jogo. */
    readSpeciesDetail(rootId: number): SpeciesDetail | null {
      const starters = safe(() => S.ui.handlers.find((h: Any) => h && Array.isArray(h.allSpecies)).allSpecies as Any[], [] as Any[]);
      const sp = starters.find((x: Any) => safe(() => x.speciesId, -1) === rootId);
      const dex = this.readDex(rootId, rootId);
      if (!sp || !dex) return null;
      // Patch temporário só para anotar as espécies visitadas; o original volta no finally.
      const seen: Any[] = [];
      let owner: Any = Object.getPrototypeOf(sp);
      while (owner && !Object.prototype.hasOwnProperty.call(owner, "getEvolutionLevels")) owner = Object.getPrototypeOf(owner);
      if (owner) {
        const orig = owner.getEvolutionLevels;
        try {
          owner.getEvolutionLevels = function (this: Any, ...args: unknown[]) { seen.push(this); return orig.apply(this, args); };
          safe(() => sp.getEvolutionLevels(), []);
        } finally {
          owner.getEvolutionLevels = orig;
        }
      }
      const line = [sp, ...seen.filter((x) => x !== sp)]
        .map((x: Any) => ({ id: safe(() => Number(x.speciesId), -1), name: safe(() => String(x.name), "?") }))
        .filter((x, i, a) => x.id >= 0 && a.findIndex((y) => y.id === x.id) === i);
      const st = safe(() => S.gameData.starterData[rootId], {} as Any);
      const hasVariant = (v: number) => safe(() => String(sp.getIconAtlasKey(0, true, v)).endsWith("v"), false);
      return {
        rootId,
        name: safe(() => String(sp.name), `#${rootId}`),
        iconKey: safe(() => String(sp.getIconAtlasKey(0, false, 0)), ""),
        iconFrame: safe(() => String(sp.getIconId(false, 0, false, 0)), ""),
        line,
        forms: safe(() => (sp.forms as Any[]).map((f: Any, i: number) => String(f.formName || f.formKey || `Forma ${i + 1}`)), []),
        malePercent: safe(() => (sp.malePercent === null ? null : Number(sp.malePercent)), null),
        hasAbility2: safe(() => sp.ability2 !== sp.ability1, true),
        hasHidden: safe(() => !!sp.abilityHidden, true),
        variants: [true, hasVariant(1), hasVariant(2)],
        caughtAttr: dex.caughtAttr, natureAttr: dex.natureAttr, ivs: dex.ivs,
        abilityAttr: dex.abilityAttr, passiveAttr: dex.passiveAttr,
        eggMoves: safe(() => Number(st.eggMoves) || 0, 0),
        valueReduction: safe(() => Number(st.valueReduction) || 0, 0),
        candyCount: dex.candyCount,
        cost: safe(() => S.gameData.getSpeciesStarterValue(rootId) as number, null),
      };
    },

    simulateDamage(attackerUid: number, targetUid: number, moveId: number): number | null {
      if (!SIMULATED_DAMAGE_IS_SAFE) return null;
      const mons = fieldMons();
      const source = mons.find((p) => safe(() => p.id, -1) === attackerUid);
      const target = mons.find((p) => safe(() => p.id, -1) === targetUid);
      if (!source || !target) return null;
      const pm = safe(() => source.moveset.find((m: Any) => m && m.moveId === moveId), null as Any);
      if (!pm) return null;
      return safe(() => target.getAttackDamage({ source, move: pm.getMove(), simulated: true }).damage, null);
    },

    readPhase(): string | null {
      const ph = currentPhase();
      return ph ? safe(() => ph.phaseName, safe(() => ph.constructor.name, null)) : null;
    },

    /** Opções da recompensa e da loja. Só lê: selectFilter e a criação do PokemonMove do TM não mexem no jogo. */
    readRewardOptions(): RewardOption[] | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== PHASE.rewards) return null;
      const opts = safe(() => ph.typeOptions as Any[], null);
      if (!opts) return null;
      const party = safe(() => S.getPlayerParty() as Any[], [] as Any[]);
      const handler = safe(() => (S.ui.handlers as Any[]).find((h: Any) => Array.isArray(h?.shopOptionsRows)), null as Any);
      const shop = safe(() => (handler.shopOptionsRows as Any[][]).flat().map((o: Any) => o.modifierTypeOption).filter(Boolean), [] as Any[]);
      const read = (o: Any, source: RewardOption["source"]): RewardOption => {
        const t = safe(() => o.type, {} as Any);
        const filter = safe(() => (typeof t.selectFilter === "function" ? t.selectFilter : null), null as Any);
        const r: RewardOption = {
          // Itens da loja chegam sem id; o nome em inglês vira o id (Full Heal → FULL_HEAL).
          id: String(safe(() => t.id, "")) || String(safe(() => t.name, "")).toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, ""),
          name: safe(() => t.name, "?"),
          description: safe(() => t.getDescription(), ""),
          icon: safe(() => String(t.iconImage), ""),
          source,
          cost: safe(() => Number(o.cost) || 0, 0),
          usableBy: filter ? party.filter((p: Any) => safe(() => filter(p) == null, false)).map((p: Any) => safe(() => p.id, -1)) : null,
        };
        const num = (v: unknown) => (typeof v === "number" ? v : undefined);
        r.nature = num(safe(() => t.nature, undefined));
        r.berry = num(safe(() => t.berryType, undefined));
        r.ballType = num(safe(() => t.pokeballType, undefined));
        r.count = num(safe(() => t.count, undefined));
        r.boostType = num(safe(() => t.moveType, undefined));
        r.stat = num(safe(() => t.stat, undefined));
        r.tier = num(safe(() => t.tier, undefined));
        const pts = num(safe(() => t.restorePoints, undefined)), pct = num(safe(() => t.restorePercent, undefined));
        if (pts !== undefined || pct !== undefined) r.heal = { points: pts ?? 0, percent: pct ?? 0 };
        const moveId = num(safe(() => t.moveId, undefined));
        if (moveId !== undefined) {
          const Ctor = safe(() => party.find((p: Any) => p.moveset?.[0])?.moveset[0].constructor, null as Any);
          if (Ctor) r.move = safe(() => moveSnap(new Ctor(moveId)), undefined);
        }
        if (r.nature !== undefined) {
          r.unlocksFor = party.filter((p: Any) => safe(() => {
            const root = S.gameData.dexData[p.species.getRootSpeciesId(true)];
            return !!root.caughtAttr && (toBig(root.natureAttr) & natureBit(r.nature!)) === 0n;
          }, false)).map((p: Any) => safe(() => p.id, -1));
        }
        return r;
      };
      return [...opts.map((o: Any) => read(o, "reward")), ...shop.map((o: Any) => read(o, "shop"))];
    },

    readRewardContext(): RewardContext {
      const party = safe(() => S.getPlayerParty() as Any[], [] as Any[]).map((p: Any): PartyMon => ({
        ...monSnap(p),
        fainted: safe(() => p.hp, 0) <= 0,
        status: safe(() => !!p.status && p.status.effect > 0, false),
      }));
      return { money: safe(() => S.money, 0), balls: ballCounts(), party };
    },

    /** Itens segurados pelo time: "Nome ×N (Pokémon)". */
    readHeldItems(): string[] {
      const party = safe(() => S.getPlayerParty() as Any[], [] as Any[]);
      const byId = new Map(party.map((p: Any) => [safe(() => p.id, -1), safe(() => p.name, "?")]));
      return safe(() => (S.modifiers as Any[]), [] as Any[])
        .filter((m: Any) => m && byId.has(m.pokemonId))
        .map((m: Any) => {
          const n = safe(() => m.stackCount, 1);
          return `${safe(() => m.type.name, "?")}${n > 1 ? ` ×${n}` : ""} (${byId.get(m.pokemonId)})`;
        });
    },

    /**
     * Tabela de biomas: o getter arena.trainerChance chama allBiomes.get. Durante essa leitura, Map.prototype.get
     * guarda o Map cujos valores têm pokemonPool e biomeLinks; o original volta no finally. Copia só números.
     */
    captureBiomes(): BiomeTable | null {
      let found: Map<number, Any> | null = null;
      const orig = Map.prototype.get;
      try {
        Map.prototype.get = function (this: Map<unknown, unknown>, k: unknown) {
          const v = orig.call(this, k) as Any;
          if (!found && v && typeof v === "object" && "pokemonPool" in v && "biomeLinks" in v) found = this as Map<number, Any>;
          return v;
        };
        void safe(() => S.arena.trainerChance, 0);
      } finally {
        Map.prototype.get = orig;
      }
      if (!found) return null;
      const out: BiomeTable = new Map();
      for (const [id, b] of (found as Map<number, Any>).entries()) {
        const info = safe((): BiomeInfo => ({
          links: [...b.biomeLinks].map((l: Any) => (Array.isArray(l) ? [Number(l[0]), Number(l[1])] as [number, number] : Number(l))),
          pool: Object.fromEntries(Object.entries(b.pokemonPool as Record<string, Record<string, unknown[]>>).map(([tier, byTod]) => [
            Number(tier),
            Object.fromEntries(Object.entries(byTod).map(([tod, list]) => [Number(tod), list.map((e) => (typeof e === "number" ? e : Number(Object.keys(e as object)[0])))])),
          ])),
          trainerChance: Number(b.trainerChance) || 0,
        }), null as BiomeInfo | null);
        if (info) out.set(Number(id), info);
      }
      return out.size ? out : null;
    },

    readCatchContext(): { balls: number[]; dexCount: number } {
      const dex = safe(() => Object.values(S.gameData.dexData as Record<string, Any>), [] as Any[]);
      return {
        balls: ballCounts(),
        dexCount: dex.filter((d: Any) => safe(() => toBig(d.caughtAttr) !== 0n, false)).length,
      };
    },

    readBiomeId(): number | null { return safe(() => Number(S.arena.biomeId), null); },

    /** Custo do reroll pela própria função do jogo (só calcula), ou null fora da tela de recompensa. */
    readRerollCost(): number | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== PHASE.rewards) return null;
      return safe(() => Number(ph.getRerollCost(!!S.lockModifierTiers)), null);
    },

    /**
     * Evoluções por nível: getEvolutionLevels percorre Object.keys(pokemonEvolutions). Durante essa chamada,
     * Object.keys guarda o objeto cujos valores são listas com speciesId e level; o original volta no finally. Copia só números.
     */
    readEvolutions(): Map<number, EvoInfo[]> | null {
      const sp = safe(() => (S.getPlayerParty() as Any[])[0]?.species, null as Any);
      if (!sp) return null;
      let table: Record<string, Any[]> | null = null;
      const origKeys = Object.keys;
      try {
        Object.keys = function (o: object) {
          if (!table && o && typeof o === "object") {
            const v = Object.values(o)[0] as Any;
            if (Array.isArray(v) && v[0] && "speciesId" in v[0] && "level" in v[0]) table = o as Record<string, Any[]>;
          }
          return origKeys(o);
        } as typeof Object.keys;
        safe(() => sp.getEvolutionLevels(), []);
      } finally {
        Object.keys = origKeys;
      }
      if (!table) return null;
      const out = new Map<number, EvoInfo[]>();
      for (const [from, list] of Object.entries(table as Record<string, Any[]>)) {
        const evos = safe(() => list.filter((e: Any) => !e.item && Number(e.level) > 1)
          .map((e: Any) => ({ to: Number(e.speciesId), level: Number(e.level), conditional: !!e.condition })), [] as EvoInfo[]);
        if (evos.length) out.set(Number(from), evos);
      }
      return out.size ? out : null;
    },

    readEggs(): EggInfo[] {
      return safe(() => (S.gameData.eggs as Any[]).map((e: Any) => ({
        hatchWaves: Number(e.hatchWaves) || 0,
        speciesId: Number(e.species) || null,
        tier: Number(e.tier) || 0,
      })), [] as EggInfo[]);
    },

    /** Tela de aprender golpe: quem aprende e o golpe novo, criado pelo construtor do PokemonMove (não entra no moveset). */
    readLearnMove(): { uid: number; move: MoveSnap } | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== "LearnMovePhase") return null;
      const party = safe(() => S.getPlayerParty() as Any[], [] as Any[]);
      const p = safe(() => party[ph.partyMemberIndex], null as Any);
      const moveId = safe(() => Number(ph.moveId), NaN);
      if (!p || !Number.isFinite(moveId)) return null;
      const Ctor = safe(() => p.moveset.find(Boolean).constructor, null as Any);
      const move = Ctor ? safe(() => moveSnap(new Ctor(moveId), p), null as MoveSnap | null) : null;
      return move ? { uid: safe(() => p.id, -1), move } : null;
    },

    windowType(): number { return safe(() => S.windowType, 0); },
    textures(): unknown { return safe(() => S.textures, null); },
    game(): unknown { return safe(() => S.game, null); },
  };
}
