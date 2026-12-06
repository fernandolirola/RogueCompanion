// Único arquivo que toca objetos do jogo. Converte a cena em snapshots simples.
import { SIMULATED_DAMAGE_IS_SAFE, PHASE } from "./constants";
import type { BattleSnap, DexEntry, MonSnap, MoveSnap, RewardOption } from "./types";

export class AdapterError extends Error {}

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

function moveSnap(m: Any): MoveSnap {
  const mv = safe(() => m.getMove(), {} as Any);
  return {
    id: safe(() => m.moveId, 0),
    name: safe(() => m.getName(), "?"),
    type: safe(() => mv.type, 0),
    power: safe(() => mv.power, 0),
    accuracy: safe(() => mv.accuracy, -1),
    category: safe(() => mv.category, 2) as 0 | 1 | 2,
    priority: safe(() => mv.priority, 0),
  };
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
    nature: safe(() => p.nature, null),
    ivs: safe(() => [...p.ivs], null),
    stats: safe(() => [...p.stats], null),
    baseStats: safe(() => [...p.species.baseStats], []),
    statStages: safe(() => [...p.summonData.statStages], []),
    moves: safe(() => p.moveset.filter(Boolean).map(moveSnap), []),
    revealedMoveIds: safe(() => [...new Set<number>(p.getLastXMoves(0).map((t: Any) => t.move))], []),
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

function classify(t: Any): RewardOption["kind"] {
  const id = String(safe(() => t.id, ""));
  if (/POTION|RESTORE|REVIVE|ELIXIR|ETHER|BERRY_JUICE|SACRED_ASH/.test(id)) return "heal";
  if (/_BALL$|^POKEBALL$/.test(id)) return "ball";
  if (safe(() => t.constructor.name, "").includes("HeldItem") || safe(() => !!t.isHeldItem, false)) return "held";
  return "other";
}

export type Adapter = ReturnType<typeof createAdapter>;

export function createAdapter(scene: unknown) {
  const S = scene as Any;
  if (!S || typeof S.getEnemyField !== "function" || typeof S.getPlayerParty !== "function") {
    throw new AdapterError("cena sem getEnemyField/getPlayerParty");
  }

  const fieldMons = (): Any[] => [
    ...safe(() => S.getPlayerField(true), [] as Any[]),
    ...safe(() => S.getEnemyField(true), [] as Any[]),
  ].filter(Boolean);

  const currentPhase = () => safe(() => S.phaseManager.getCurrentPhase(), null as Any);

  return {
    readBattle(): BattleSnap | null {
      const enemyRaw = safe(() => S.getEnemyField(true), [] as Any[]).filter((p: Any) => alive(p) && onField(p));
      if (!enemyRaw.length) return null;
      const playerRaw = safe(() => S.getPlayerField(true), [] as Any[]).filter((p: Any) => alive(p) && onField(p));
      const benchRaw = safe(() => S.getPlayerParty(), [] as Any[]).filter((p: Any) => alive(p) && !playerRaw.includes(p));
      return {
        wave: safe(() => S.currentBattle.waveIndex, 0),
        modeId: safe(() => S.gameMode.modeId, null),
        weather: safe(() => S.arena.weather.weatherType, null),
        player: playerRaw.map(monSnap),
        enemy: enemyRaw.map(monSnap),
        bench: benchRaw.map(monSnap),
      };
    },

    /** Time inteiro (vivos), mesmo fora de batalha. */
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

    listDex(): Array<{ speciesId: number; name: string; cost: number | null } & DexEntry> {
      // Lista por starter: só a lista allSpecies da tela de seleção tem nomes (572 de 1084 no dexData).
      const starters = safe(() => S.ui.handlers.find((h: Any) => h && Array.isArray(h.allSpecies)).allSpecies as Any[], [] as Any[]);
      const out: Array<{ speciesId: number; name: string; cost: number | null } & DexEntry> = [];
      for (const sp of starters) {
        const id = safe(() => sp.speciesId, 0);
        const entry = this.readDex(id, id);
        if (entry) out.push({ speciesId: id, name: safe(() => sp.name, `#${id}`), cost: safe(() => S.gameData.getSpeciesStarterValue(id) as number, null), ...entry });
      }
      return out;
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

    readRewardOptions(): RewardOption[] | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== PHASE.rewards) return null;
      const opts = safe(() => ph.typeOptions as Any[], null);
      if (!opts) return null;
      return opts.map((o: Any) => {
        const t = safe(() => o.type, {} as Any);
        const r: RewardOption = {
          name: safe(() => t.name, "?"),
          description: safe(() => t.getDescription(), ""),
          kind: classify(t),
        };
        const heal = safe(() => t.restorePoints, null as number | null);
        if (heal !== null) r.healAmount = heal;
        return r;
      });
    },

    /** Itens segurados pelo time: "Nome ×N (Pokémon)". Não verificado ao vivo. */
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

    windowType(): number { return safe(() => S.windowType, 0); },
    textures(): unknown { return safe(() => S.textures, null); },
    game(): unknown { return safe(() => S.game, null); },
  };
}
