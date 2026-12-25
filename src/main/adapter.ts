import { weighPool, type PoolMove } from "./move-pool";
import type { Stock } from "./earned";
import { tx } from "./i18n";
import { TIER_ODDS } from "./biomes";
import type { EggState } from "./eggs";
import { forecastKey, startForecast, type Forecast } from "./forecast";
import { PHASE, natureBit, PASSIVE_UNLOCKED_BIT } from "./constants";
import { BALL_MULTIPLIERS, catchChance, catchMath, catchRateOf, setShinyCatch, type CaptureLog } from "./catch";
import { DELAYED, MOVE_COND, REGEN, SCREENS } from "./move-facts";
import { abilityName, startMoveName } from "./build-advice";
import { eggIds } from "./guide";
import { CHAINED } from "./damage";
import type { TurnLog, HeldItem, FaintEvent, EggInfo, EvoInfo, BattleSnap, StarterInfo, StarterScreen, BiomeInfo, BiomeTable, DexEntry, MonSnap, MoveSnap, PartyMon, RewardContext, RewardOption, SpeciesDetail, StarterBuild, GtsGroup, EncounterSnap } from "./types";

class AdapterError extends Error {}

type Any = any;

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

/** Entrada de pool do jogo: o id direto ou um objeto { id: evoluções }. */
const speciesIdOf = (e: unknown): number => (typeof e === "number" ? e : Number(Object.keys(e as object)[0]));

const typesOf = (sp: Any): number[] => safe(() => [sp.type1, sp.type2].filter((t: unknown) => typeof t === "number" && t >= 0) as number[], []);

const iconOf = (sp: Any) => ({ iconKey: safe(() => String(sp.getIconAtlasKey(0, false, 0)), ""), iconFrame: safe(() => String(sp.getIconId(false, 0, false, 0)), "") });

/**
 * Espécies que getEvolutionLevels visita a partir de sp, inclusive ela. O método é trocado só durante a chamada, para anotar;
 * o original volta no finally. null se o jogo não tem mais o método.
 */
function evolutionLine(sp: Any, tree?: Map<number, { from: number; level: number | null }>): Any[] | null {
  let owner: Any = Object.getPrototypeOf(sp);
  while (owner && !Object.prototype.hasOwnProperty.call(owner, "getEvolutionLevels")) owner = Object.getPrototypeOf(owner);
  if (!owner) return null;
  const orig = owner.getEvolutionLevels;
  const seen: Any[] = [], path: Any[] = [];
  try {
    owner.getEvolutionLevels = function (this: Any, ...args: unknown[]) {
      const from = path[path.length - 1], id = Number(this.speciesId);
      seen.push(this);
      if (tree && from && !tree.has(id)) tree.set(id, { from: Number(from.speciesId), level: null });
      path.push(this);
      try {
        const list = orig.apply(this, args);
        // A lista traz [espécie, nível] dos descendentes; só os filhos diretos são deste estágio.
        if (tree) for (const [to, lv] of list as [number, number][]) { const e = tree.get(Number(to)); if (e && e.from === id && e.level === null) e.level = Number(lv) || null; }
        return list;
      } finally { path.pop(); }
    };
    safe(() => sp.getEvolutionLevels(), []);
  } finally {
    owner.getEvolutionLevels = orig;
  }
  return seen;
}

/**
 * Tabela de evoluções do jogo, por espécie. O registro de espécies não é exposto, mas getPrevolutionLevels percorre
 * Object.values dele: durante essa chamada, Object.values guarda o objeto; o original volta no finally.
 */
function evolutionTable(sp: Any): Record<string, Any[]> | null {
  let data: Record<string, Any> | null = null;
  const orig = Object.values;
  try {
    Object.values = function (o: object) {
      const list = orig(o);
      const v = list[0] as Any;
      if (!data && v && typeof v === "object" && v.species && Array.isArray(v.evolutions)) data = o as Record<string, Any>;
      return list;
    } as typeof Object.values;
    safe(() => sp.getPrevolutionLevels(), []);
  } finally {
    Object.values = orig;
  }
  return data && Object.fromEntries(Object.entries(data as Record<string, Any>).filter(([, v]) => v?.evolutions?.length).map(([id, v]) => [id, v.evolutions as Any[]]));
}

function moveSnap(m: Any, owner?: Any): MoveSnap {
  const mv = safe(() => m.getMove(), {} as Any);
  const power = safe(() => mv.power, 0);
  const category = safe(() => mv.category, 2) as 0 | 1 | 2;
  const baseType = safe(() => mv.type as number, 0);
  // getMoveType com simulated (padrão) só calcula, não dispara efeitos.
  const type = owner ? safe(() => owner.getMoveType(mv) as number, baseType) : baseType;
  return {
    id: safe(() => m.moveId, 0),
    name: safe(() => m.getName(), "?"),
    type,
    ...(type !== baseType ? { converted: true } : {}),
    power,
    accuracy: safe(() => mv.accuracy, -1),
    category,
    priority: safe(() => mv.priority, 0),
    variable: category !== 2 && !(power > 0),
    ppLeft: safe(() => Number(m.getMovePp()) - Number(m.ppUsed), undefined),
    pp: safe(() => Number(m.getMovePp()) || undefined, undefined),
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
  if (has("HighCritAttr")) t.critStage = 1;
  if (has("CritOnlyAttr")) t.critStage = 3;
  const selfDrop = attrs(mv, "StatStageChangeAttr").some((a: Any) => a.selfTarget && Number(a.stages) < 0);
  if (has("SacrificialAttr") || has("SacrificialAttrOnHit")) t.drawback = "selfKo";
  else if (has("RechargeAttr")) t.drawback = "recharge";
  else if (safe(() => !!mv.isChargingMove(), false)) t.drawback = "charge";
  else if (DELAYED.includes(safe(() => Number(mv.id), 0))) t.drawback = "delay";
  else if (selfDrop) t.drawback = "selfDrop";
  else if (has("RecoilAttr") || has("HalfSacrificialAttr")) t.drawback = "recoil";
  extraTraits(t, mv, has);
  if (has("MissEffectAttr")) t.crash = true;
  if (owner && t.cond && spentNow(t.cond, mv, owner)) t.spent = true;
  const target = safe(() => Number(mv.moveTarget), -1);
  if (target === 4 || target === 2) t.spread = "all";
  else if (target === 6 || target === 8) t.spread = "both";
  if (safe(() => mv.category, 2) !== 2) {
    // Efeito extra do golpe de dano (Scald queima, Iron Head faz recuar): chance em %.
    const chance = safe(() => Number(mv.chance), -1);
    const st = attrs(mv, "StatusEffectAttr").find((a: Any) => !a.selfTarget);
    const flinch = has("FlinchAttr");
    if ((st || flinch) && chance > 0) t.effect = { ...(st ? { status: Number(st.effect) } : {}), ...(flinch ? { flinch: true } : {}), chance };
  }
  if (safe(() => mv.category, 0) === 2) {
    const boost = attrs(mv, "StatStageChangeAttr").find((a: Any) => a.selfTarget && Number(a.stages) > 0);
    if (boost) t.boost = { stats: safe(() => [...boost.stats].map(Number), []), stages: Number(boost.stages) };
    const st = attrs(mv, "StatusEffectAttr").find((a: Any) => !a.selfTarget);
    if (st) t.inflict = Number(st.effect);
    const heal = attrs(mv, "HealAttr")[0];
    // Synthesis, Shore Up e parecidos mudam com o clima: sem clima curam metade.
    if (heal && heal.selfTarget) t.heal = has("VariableHealAttr") ? 0.5 : safe(() => Number(heal.healRatio), 0.5);
    t.guard = SCREENS[safe(() => Number(mv.id), 0)];
    if (REGEN.includes(safe(() => Number(mv.id), 0))) t.regen = 1 / 16;
  }
  return t;
}

/** O golpe já falharia agora pelo que quem usa fez antes. */
function spentNow(cond: NonNullable<MoveSnap["cond"]>, mv: Any, owner: Any): boolean {
  const tag = (n: string) => safe(() => owner.getTag(n), null as Any);
  if (cond === "once") return !!tag("NO_RETREAT");
  if (cond === "ownType") return !safe(() => owner.isOfType(Number(mv.type)), true);
  if (cond === "alternate") return safe(() => Number(owner.getLastXMoves(1)[0]?.move) === Number(mv.id), false);
  return cond === "stock" && !safe(() => Number(tag("STOCKPILING")?.stockpiledCount) > 0, false);
}

/** Gyro Ball e Electro Ball: o poder entregaria a velocidade escondida do inimigo. */
const SPEED_POWER = [360, 486];

/** Golpes que a IA do jogo pontua mesmo quando a condição falha (Sucker Punch, Upper Hand, Thunderclap). */
const AI_ALWAYS = [389, 918, 909];

/** MoveFlags do jogo (src/enums/move-flags.ts). */
const FLAGS: [string, number][] = [["contact", 1], ["sound", 1 << 2], ["bite", 1 << 5], ["pulse", 1 << 6], ["punch", 1 << 7], ["slice", 1 << 8], ["reckless", 1 << 9]];

/** O que o simulador de conjuntos usa: dreno, boosts, dano por turno, recuo, condições e atributos trocados. */
function extraTraits(t: Partial<MoveSnap>, mv: Any, has: (n: string) => boolean): void {
  const flags = FLAGS.filter(([, bit]) => safe(() => !!mv.hasFlag(bit), false)).map(([n]) => n);
  if (flags.length) t.flags = flags;
  const drain = attrs(mv, "HitHealAttr")[0];
  if (drain) { if (safe(() => drain.healStat, null) != null) t.sap = true; else t.drain = safe(() => Number(drain.healRatio) || 0.5, 0.5); }
  const chance = safe(() => Number(mv.chance), -1);
  const pct = chance > 0 ? Math.min(100, chance) : 100;
  // Boost na carga (Meteor Beam) fica em chargeAttrs, fora de getAttrs.
  const charge = safe(() => (mv.chargeAttrs as Any[]).filter((a: Any) => Array.isArray(a.stats) && typeof a.stages === "number"), [] as Any[]);
  const stages = [...attrs(mv, "StatStageChangeAttr"), ...charge].map((a: Any) => ({ self: !!a.selfTarget, v: { stats: safe(() => [...a.stats].map(Number), [] as number[]), stages: Number(a.stages) || 0, chance: pct } }))
    .filter((x) => x.v.stages !== 0);
  const own = stages.filter((x) => x.self).map((x) => x.v), foe = stages.filter((x) => !x.self).map((x) => x.v);
  if (own.length) t.selfStages = own;
  if (foe.length) t.foeStages = foe;
  if (has("LeechSeedAttr")) t.dot = "seed";
  else if (has("CurseAttr")) t.dot = "curse";
  else if (has("TrapAttr")) t.dot = "trap";
  else if (attrs(mv, "AddBattlerTagAttr").some((a: Any) => a.tagType === "SALT_CURED")) t.dot = "salt";
  const recoil = attrs(mv, "RecoilAttr")[0];
  const cut = attrs(mv, "CutHpStatStageBoostAttr")[0];
  if (cut) t.recoil = { ratio: 1 / safe(() => Number(cut.cutRatio) || 2, 2), of: "max" };
  else if (has("HalfSacrificialAttr")) t.recoil = { ratio: 0.5, of: "max" };
  else if (recoil) t.recoil = { ratio: safe(() => Number(recoil.damageRatio) || 0.25, 0.25), of: safe(() => !!recoil.useHp, false) ? "max" : "dealt" };
  const cond = has("PreUseInterruptAttr") ? "focus" : MOVE_COND[safe(() => Number(mv.id), 0)];
  if (cond) t.cond = cond;
  if (has("DefAtkAttr")) t.atkFrom = "def";
  else if (has("TargetAtkUserAtkAttr")) t.atkFrom = "foe";
  if (has("DefDefAttr")) t.hitsDef = true;
  if (has("HpPowerAttr")) t.scale = "userHp";
  else if (has("PositiveStatStagePowerAttr")) t.scale = "boosts";
  else if (has("TargetHalfHpDamageAttr")) t.scale = "halfHp";
  else if (has("LevelDamageAttr")) t.scale = "level";
  else if (has("OneHitKOAttr")) t.scale = "ohko";
  else if (has("MatchHpAttr")) t.scale = "matchHp";
  if (has("ForceSwitchOutAttr")) t.pivot = true;
}

/** Habilidade e passiva ativa pelo id, em inglês, para as contas não dependerem do idioma do jogo. */
const abilitiesOf = (p: Any): string[] => {
  const name = (a: Any) => { const id = safe(() => Number(a.id), NaN); return Number.isFinite(id) ? abilityName(id) : ""; };
  return [name(safe(() => p.getAbility(), null as Any)), safe(() => (p.hasPassive() ? name(p.getPassiveAbility()) : ""), "")].filter(Boolean);
};

/**
 * Treinadores com useSameSeedForAllMembers (criadores, por exemplo) dão o mesmo id a todo o time.
 * Quem repete ganha um uid próprio, fixo enquanto o objeto existir; ids do jogo ficam abaixo de 2^32.
 */
const uids = new WeakMap<object, { raw: number; uid: number }>();
let allMons: () => Any[] = () => [];
function uidOf(p: Any): number {
  const raw = safe(() => Number(p.id), NaN);
  if (!Number.isFinite(raw)) return -1;
  const known = (x: Any) => { const k = uids.get(x); return k && k.raw === safe(() => Number(x.id), NaN) ? k.uid : undefined; };
  const hit = known(p);
  if (hit !== undefined) return hit;
  const mons = allMons().filter((x) => x && typeof x === "object");
  const taken = new Set(mons.map(known));
  // Pela ordem do time, com o jogador primeiro: o uid dele continua igual ao id, que os itens usam.
  for (const m of mons.includes(p) ? mons : [p]) {
    if (known(m) !== undefined) continue;
    const id = safe(() => Number(m.id), NaN);
    if (!Number.isFinite(id)) continue;
    let uid = id;
    while (taken.has(uid)) uid += 2 ** 32;
    taken.add(uid);
    uids.set(m, { raw: id, uid });
  }
  return known(p) ?? raw;
}

function boostTags(p: Any): Pick<MonSnap, "powerBoost" | "statBoost"> {
  const all = safe(() => Number(p.getTag("SUPREME_OVERLORD").getBoost()) || 1, 1);
  const t = safe(() => (p.summonData.tags as Any[]).find((x) => typeof x.boostedType === "number" && Number(x.boostValue) > 0), null as Any);
  const s = safe(() => (p.summonData.tags as Any[]).find((x) => /PROTOSYNTHESIS|QUARK_DRIVE/.test(String(x.tagType)) && Number(x.multiplier) > 0), null as Any);
  return {
    ...(all !== 1 || t ? { powerBoost: { all, ...(t ? { type: t.boostedType, mult: Number(t.boostValue) } : {}) } } : {}),
    ...(s ? { statBoost: { stat: Number(s.stat), mult: Number(s.multiplier) } } : {}),
  };
}

function monSnap(p: Any): MonSnap {
  const hp = safe(() => p.hp, 0);
  const maxHp = safe(() => p.getMaxHp(), 1);
  return {
    uid: uidOf(p),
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
    abilities: abilitiesOf(p),
    shiny: safe(() => !!p.isShiny(), false),
    nature: safe(() => p.getNature(), safe(() => p.nature, null)),
    ivs: safe(() => [...p.ivs], null),
    stats: safe(() => [...p.stats], null),
    baseStats: safe(() => [...p.species.baseStats], []),
    seenBase: safe(() => { const b = (p.calculateBaseStats() as number[]).map(Number); return b.length === 6 && b.every((x) => x > 0) ? b : undefined; }, undefined as number[] | undefined),
    statStages: safe(() => [...p.summonData.statStages], []),
    ...boostTags(p),
    ownTypes: safe(() => { const t = p.getTypes({ includeTeraType: false }); return Array.isArray(t) && t.length ? [...t] : undefined; }, undefined),
    gender: safe(() => Number(p.gender), undefined),
    moves: safe(() => p.moveset.filter(Boolean).map((m: Any) => moveSnap(m, p)), []),
    revealedMoveIds: safe(() => [...new Set<number>(p.getLastXMoves(0).map((t: Any) => t.move))], []),
    ...(safe(() => !!p.pokerus, false) ? { pokerus: true } : {}),
    catchRate: safe(() => Number(p.species.catchRate) || 0, 0),
    boss: safe(() => (p.isBoss() ? { segments: Number(p.bossSegments) || 1, index: Number(p.bossSegmentIndex) || 0 } : null), null),
    statusEffect: safe(() => Number(p.status?.effect) || 0, 0),
    ...(safe(() => p.isPlayer() && p.isOnField() && !p.isFainted() && p.canSwitch() === false, false) ? { trapped: true } : {}),
    firstTurn: safe(() => { const n = Number(p.summonData.waveTurnCount); return Number.isFinite(n) ? n <= 1 : undefined; }, undefined as boolean | undefined),
    dots: safe(() => [...new Set((p.summonData.tags as Any[]).map((t: Any) => DOT_TAGS[String(t.tagType)]).filter(Boolean))], [] as string[]),
    sleepTurns: safe(() => (Number(p.status?.effect) === 4 ? Number(p.status.sleepTurnsRemaining) : undefined), undefined as number | undefined),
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
/** Button.ACTION do jogo (src/enums/buttons.ts). */
const BUTTON_ACTION = 5;
/** EvoCondKey do jogo: MOVE e TYROGUE pedem um golpe; MOVE_TYPE, um golpe do tipo. */
const EVO_MOVE = [3, 8], EVO_MOVE_TYPE = 4;
const BATTLE_MYSTERY = 3;
const rarityFields = (r: { tier: number; pct: number } | null) => ({ rarity: r ? r.tier : null, rarityPct: r ? r.pct : null });
const shielded = (p: Any) => safe(() => !!p.isBoss() && p.bossSegmentIndex >= 1, false);

/** Efeitos em campo que tiram HP por turno, já anunciados na tela pelo jogo. */
const DOT_TAGS: Record<string, string> = {
  SEEDED: "seed", SALT_CURED: "salt", CURSED: "curse", BIND: "trap", WRAP: "trap", FIRE_SPIN: "trap", WHIRLPOOL: "trap", CLAMP: "trap",
  SAND_TOMB: "trap", MAGMA_STORM: "trap", SNAP_TRAP: "trap", THUNDER_CAGE: "trap", INFESTATION: "trap",
};

const pools = new Map<string, PoolMove[]>();
/** Golpes por nível da espécie que está em campo: a lista é pública (tela de infos do jogo) e o conjunto sorteado não é lido. */
export function poolOf(p: Any): PoolMove[] {
  const trainer = safe(() => !!p.hasTrainer(), false), boss = safe(() => !!p.isBoss(), false), level = Number(p.level) || 1;
  const key = [safe(() => p.species.speciesId, 0), safe(() => p.formIndex, 0), safe(() => p.fusionSpecies?.speciesId ?? 0, 0), level, trainer, boss].join();
  let r = pools.get(key);
  if (!r) {
    const Ctor = safe(() => p.moveset.find(Boolean).constructor, null as Any), list: [number, MoveSnap][] = [];
    if (!Ctor) return [];
    for (const [lv, id] of safe(() => p.getLevelMoves({ startingLevel: 1, includeEvolutionMoves: true, includePrevolutionMoves: true, includeRelearnerMoves: trainer }) as [number, number][], [])) {
      const m = lv > level ? null : safe(() => { const x = new Ctor(id); return x.getMove().isUnimplemented ? null : moveSnap(x, p); }, null as MoveSnap | null);
      if (m) list.push([Number(lv), m]);
    }
    if (pools.size > 200) pools.clear();
    pools.set(key, r = weighPool(list, safe(() => [...p.species.baseStats] as number[], []), level, trainer, boss));
  }
  return r;
}

/** Nome com a região ("Ponyta de Galar"): sem ela, o regional aparece igual ao comum. */
const fullName = (sp: Any): string => String(safe(() => sp.getExpandedSpeciesName(), null) || sp.name);

export function createAdapter(scene: unknown) {
  const S = scene as Any;
  allMons = () => [...safe(() => S.getPlayerParty() as Any[], [] as Any[]), ...safe(() => S.getEnemyParty() as Any[], [] as Any[])];
  let starterCache: StarterInfo[] | null = null;
  let dexCount = 0, dexCountAt = 0;
  if (!S || typeof S.getEnemyField !== "function" || typeof S.getPlayerParty !== "function") {
    throw new AdapterError("cena sem getEnemyField/getPlayerParty");
  }

  /** Starters da tela de seleção: a única lista do jogo com nomes. */
  const allSpecies = (): Any[] => safe(() => S.ui.handlers.find((h: Any) => h && Array.isArray(h.allSpecies)).allSpecies as Any[], [] as Any[]);

  // Golpe exigido por cada evolução. A tabela e os nomes não mudam durante o jogo.
  let evoList: Record<string, Any[]> | null = null;
  const needCache = new Map<string, MonSnap["evoNeeds"]>();
  const evoNeeds = (p: Any): MonSnap["evoNeeds"] => {
    const sp = p.species, id = Number(sp?.speciesId);
    if (!id || p.pauseEvolutions) return undefined;
    const form = safe(() => String(sp.forms[p.formIndex].formKey), ""), key = `${id}:${form}`;
    if (needCache.has(key)) return needCache.get(key);
    evoList ??= evolutionTable(sp);
    if (!evoList) return undefined;
    const evos = (evoList[id] ?? []).filter((e: Any) => e.preFormKey == null || e.preFormKey === form);
    const needs = evos.map((e: Any) => safe(() => (e.condition?.data as Any[] | undefined)?.find((c: Any) => EVO_MOVE.includes(c.key) || c.key === EVO_MOVE_TYPE), undefined));
    let out: MonSnap["evoNeeds"];
    // Se outra evolução não pede golpe (Eevee), nenhum golpe é obrigatório.
    if (needs.length && needs.every(Boolean)) {
      const names = new Map((evolutionLine(sp) ?? []).map((x: Any) => [Number(x.speciesId), safe(() => String(x.name), "")]));
      out = needs.map((c: Any, i: number) => ({ ...(c.key === EVO_MOVE_TYPE ? { type: Number(c.pkmnType) } : { move: Number(c.move) }),
        into: names.get(Number(evos[i].speciesId)) || tx("a próxima forma"), level: Number(evos[i].level) || 1 }));
    }
    needCache.set(key, out);
    return out;
  };
  const withNeeds = (p: Any): Pick<MonSnap, "evoNeeds"> => { const n = safe(() => evoNeeds(p), undefined); return n ? { evoNeeds: n } : {}; };

  /** Mesma busca do EvolutionItemModifier do jogo: a primeira evolução com este item cuja condição vale. */
  const itemEvolution = (p: Any, item: number): { name: string; bst: number } | null => {
    for (const [sp, fusion] of [[p.species, false], [p.fusionSpecies, true]] as [Any, boolean][]) {
      if (!sp) continue;
      evoList ??= evolutionTable(sp);
      const evo = (evoList?.[Number(sp.speciesId)] ?? []).find((e: Any) => Number(e.item) === item && safe(() => !!e.validate(p, fusion, e.item), false));
      const to = evo && (evolutionLine(sp) ?? []).find((x: Any) => Number(x.speciesId) === Number(evo.speciesId));
      if (to) return { name: String(to.name), bst: (to.baseStats as number[]).reduce((a, x) => a + x, 0) };
    }
    return null;
  };

  const starterHandler = (): Any | null => {
    const h = safe(() => S.ui.handlers.find((x: Any) => Array.isArray(x?.partyStarterIds)), null as Any);
    return h && Array.isArray(h.filteredStarterIds) && typeof h.processRandomCursorInput === "function" ? h : null;
  };

  /** Golpes de poder sorteado (Magnitude) gastam o sorteio da batalha até na simulação: devolve como estava. */
  const keepSeed = <T>(fn: () => T): T => {
    const b = safe(() => S.currentBattle, null as Any), seed = safe(() => b.battleSeedState, undefined);
    try { return fn(); } finally { safe(() => { if (b && "battleSeedState" in b) b.battleSeedState = seed; }, undefined); }
  };

  /**
   * Rollout, Ice Ball, Fury Cutter e Echoed Voice contam os usos anteriores pulando o mais novo, que o jogo já anotou como o uso atual.
   * Antes de agir falta essa anotação: sem ela a conta fica um uso atrás. Só vale durante a leitura.
   */
  const asUsed = <T>(p: Any, mv: Any, fn: () => T): T => {
    if (!p || !CHAINED.has(safe(() => Number(mv.id), 0)) || typeof p.getLastXMoves !== "function" || Object.prototype.hasOwnProperty.call(p, "getLastXMoves")) return fn();
    const now = { move: Number(mv.id), targets: [], result: 1 };
    try {
      Object.defineProperty(p, "getLastXMoves", { configurable: true, value: (n = 1) => { const all = [now, ...(p.getMoveHistory() as Any[]).slice().reverse()]; return n <= 0 ? all : all.slice(0, n); } });
      return fn();
    } finally { safe(() => delete p.getLastXMoves, false); }
  };

  /** Com Multi Lens o jogo devolve só um dos acertos fora do turno: pede o primeiro (1 - 0,25 por lente) e devolve o golpe inteiro. */
  const wholeHit = (p: Any, t: Any, mv: Any, fn: () => number | null): number | null => {
    const n = safe(() => (S.modifiers as Any[]).concat(S.enemyModifiers ?? []).filter((m: Any) => m?.type?.id === "MULTI_LENS" && m.pokemonId === p.id).reduce((a: number, m: Any) => a + (Number(m.stackCount) || 1), 0), 0), td = safe(() => p.turnData, null as Any);
    if (!n || !td || !safe(() => !!mv.canBeMultiStrikeEnhanced(p), false)) return fn();
    const { hitCount, hitsLeft } = td;
    try { td.hitCount = td.hitsLeft = n + 1; const d = fn(), hp = Number(t.hp);
      // Nocaute direto devolve o HP do alvo sem o fator da lente; False Swipe e Hold Back param em 1 de HP.
      if (d === null || d === hp) return d;
      const all = Math.round(d / (1 - 0.25 * n)); return [206, 610].includes(Number(mv.id)) ? Math.min(all, hp - 1) : all;
    } finally { td.hitCount = hitCount; td.hitsLeft = hitsLeft; }
  };

  /** Poder dos golpes variáveis pela função do jogo. Poder sorteado (Magnitude) fica de fora: mudaria a cada leitura. */
  const livePower = (p: Any, mv: Any, foes: Any[], before = true): Record<number, number> | null => {
    const list = mv ? attrs(mv, "VariablePowerAttr") : [];
    if (!list.length) return null;
    const seed = () => safe(() => String(S.currentBattle.battleSeedState), "");
    return keepSeed(() => {
      const at = seed(), out: Record<number, number> = {};
      for (const t of foes) {
        const power = { value: Number(mv.power) };
        const run = () => safe(() => { for (const a of list) a.apply(p, t, mv, [power]); return true; }, false);
        if (!(before ? asUsed(p, mv, run) : run())) return null;
        if (power.value > 0) out[uidOf(t)] = power.value;
      }
      return at === seed() && Object.keys(out).length ? out : null;
    });
  };

  const fieldMons = (): Any[] => [
    ...safe(() => S.getPlayerField(true), [] as Any[]),
    ...safe(() => S.getEnemyField(true), [] as Any[]),
  ].filter(Boolean);

  const ballCounts = (): number[] => {
    const counts = safe(() => S.pokeballCounts as Record<number, number>, {} as Record<number, number>);
    return [0, 1, 2, 3, 4].map((i) => Number(counts?.[i]) || 0);
  };

  const partyItems = (p: Any) => {
    const id = safe(() => p.id, -1);
    return safe(() => S.modifiers as Any[], [] as Any[]).filter((m: Any) => m && m.pokemonId === id).map((m: Any) => {
      const mt = safe(() => m.type.moveType, undefined as number | undefined);
      return { id: safe(() => String(m.type.id), ""), count: safe(() => Number(m.stackCount) || 1, 1), ...(typeof mt === "number" ? { moveType: mt } : {}),
        ...(m.isTransferable ? { name: safe(() => String(m.type.name), ""), max: safe(() => Number(m.getMaxHeldItemCount(p)) || 0, 0) } : {}) };
    });
  };

  const currentPhase = () => safe(() => S.phaseManager.getCurrentPhase(), null as Any);

  // Registro de captura: envolve randBattleSeedInt de cada inimigo só para ver o número sorteado.
  // O valor passa adiante sem mudança e nenhuma rolagem extra é feita, então o resultado da bola é o mesmo.
  const loggedEvents = new WeakSet<object>();
  const wrapped = new WeakSet<object>();
  let capture: CaptureLog | null = null;
  const captureCtx = () => {
    // A tela de título guarda o evento ativo; a tabela de eventos não é alcançável daqui.
    setShinyCatch(safe(() => { const e = (S.ui.handlers as Any[]).find((h) => h?.eventDisplay)?.eventDisplay.event, now = Date.now(); return e && now > +e.startDate && now < +e.endDate ? Number(e.shinyCatchMultiplier) : undefined; }, undefined));
    const charm = safe(() => Number((S.modifiers as Any[]).find((m: Any) => m?.type?.id === "CATCHING_CHARM")?.stackCount) || 0, 0);
    return { charm, daily: safe(() => !!S.gameMode.isDaily, false), fresh: safe(() => !!S.gameMode.isFreshStartChallenge(), false) };
  };
  const onRoll = (p: Any, range: number, value: number) => {
    const ph = currentPhase();
    if (safe(() => ph.phaseName, "") !== "AttemptCapturePhase") return;
    if (safe(() => ph.getPokemon() !== p, false)) return;
    if (range === 256) {
      const ballType = safe(() => Number(ph.pokeballType), 0);
      const mult = ballType === 4 ? -1 : BALL_MULTIPLIERS[ballType] ?? 1;
      const c = captureCtx();
      const shiny = safe(() => !!p.isShiny(), false);
      const rate = safe(() => Number(p.species.catchRate) || 0, 0);
      const eased = catchRateOf(rate, shiny);
      const hpf = safe(() => p.hp / p.getMaxHp(), 1);
      const status = safe(() => Number(p.status?.effect) || 0, 0);
      const math = catchMath(eased, hpf, status, mult, dexCount, c.charm, c.daily, c.fresh);
      const chance = mult < 0 ? 1 : catchChance({ catchRate: eased, hpFraction: hpf, statusEffect: status } as MonSnap, mult, dexCount, c.charm, c.daily, c.fresh);
      capture = { wave: safe(() => S.currentBattle.waveIndex, 0), uid: uidOf(p), name: safe(() => p.name, "?"), ball: ballType, shiny, math, chance, critRoll: value, shakes: [], result: null };
    } else if (range === 65536 && capture && capture.uid === uidOf(p) && capture.result === null) {
      capture.shakes.push(value);
    }
  };
  const wrapEnemies = () => {
    for (const p of safe(() => S.getEnemyField(true) as Any[], [] as Any[])) {
      if (!p || wrapped.has(p) || typeof p.randBattleSeedInt !== "function") continue;
      const orig = p.randBattleSeedInt;
      const fn = function (this: Any, ...args: Any[]) {
        const v = orig.apply(this, args);
        try { onRoll(p, Number(args[0]), Number(v)); } catch { /* só observa */ }
        return v;
      };
      try { Object.defineProperty(p, "randBattleSeedInt", { value: fn, configurable: true, writable: true, enumerable: false }); wrapped.add(p); } catch { /* sem registro */ }
    }
  };

  /** Nome do golpe no idioma do jogo; sem nenhum Pokémon carregado, o nome em inglês da tabela. */
  const moveName = (id: number): string => safe(() => { const C = (S.getPlayerParty() as Any[])[0].moveset.find(Boolean).constructor; return String(new C(id).getName()); }, "") || startMoveName(id);

  return {
    /** A onda acabou: ainda é a batalha dela e nenhum inimigo ficou de pé. */
    waveCleared(wave: number): boolean {
      return safe(() => S.currentBattle.waveIndex === wave && !(S.getEnemyParty() as Any[]).some((p) => !p.isFainted()), false);
    },

    readBattle(): BattleSnap | null {
      const wild = safe(() => S.currentBattle.battleType !== BATTLE_TRAINER && !S.currentBattle.trainer, false);
      // Mesma tabela que o jogo sorteia (arena.pokemonPool, só a hora do dia atual). Guarda a espécie base; a evoluída vem depois.
      // Chances das faixas em arena.ts (rolagem 0-511 comum, 0-63 chefe), sem contar a sorte.
      const rarityOf = (p: Any): { tier: number; pct: number } | null => safe(() => {
        const pool = S.arena.pokemonPool as Record<string, unknown[]>;
        const ids = [safe(() => p.species.speciesId, -1), safe(() => p.species.getRootSpeciesId(true), -1)];
        const tiers = Object.keys(pool).map(Number).sort((a, b) => a - b);
        // Onda comum só sorteia das faixas 0-4 e onda de chefe das 5-8; a espécie evoluída aparece pela base (raiz).
        const order = safe(() => !!p.isBoss(), false) ? tiers.filter((t) => t >= 5) : tiers.filter((t) => t < 5);
        for (const id of ids) for (const t of order) {
          const list = pool[t] ?? [];
          const hits = list.filter((e) => speciesIdOf(e) === id).length;
          if (hits) return { tier: t, pct: (TIER_ODDS[t] ?? 0) * (hits / list.length) * 100 };
        }
        return null;
      }, null);
      const battleAllowsCatch = () => safe(() => {
        const b = S.currentBattle;
        if (b.battleType === BATTLE_TRAINER || b.trainer) return false;
        if (b.battleType === BATTLE_MYSTERY && !b.mysteryEncounter?.catchAllowed) return false;
        if (S.arena.biomeId !== BIOME_END && S.arena.biomeType !== BIOME_END) return true;
        // Eternatus da onda 200: só no Clássico comum e com todos os outros starters já capturados (no máximo um faltando).
        const dex = S.gameData.dexData, missing = Object.keys(S.gameData.starterData).filter((id) => !dex[id]?.caughtAttr).length;
        return S.gameMode.modeId === 0 && b.waveIndex === 200 && missing <= 1;
      }, true);
      const enemyRaw = safe(() => S.getEnemyField(true), [] as Any[]).filter((p: Any) => alive(p) && onField(p));
      if (!enemyRaw.length) return null;
      const playerRaw = safe(() => S.getPlayerField(true), [] as Any[]).filter((p: Any) => alive(p) && onField(p));
      const benchRaw = safe(() => S.getPlayerParty(), [] as Any[]).filter((p: Any) => alive(p) && !playerRaw.includes(p));
      // Itens segurados aparecem na tela (barra de itens do jogador e do inimigo), então valem sem informação escondida.
      const mods = [...safe(() => S.modifiers as Any[], [] as Any[]), ...safe(() => S.enemyModifiers as Any[], [] as Any[])];
      const itemsOf = (p: Any) => {
        const id = safe(() => p.id, -1);
        return mods.filter((m: Any) => m && m.pokemonId === id).map((m: Any) => {
          const mt = safe(() => m.type.moveType, undefined as number | undefined);
          const berry = safe(() => m.berryType, undefined as number | undefined);
          return { id: safe(() => String(m.type.id), ""), count: safe(() => Number(m.stackCount) || 1, 1), ...(typeof mt === "number" ? { moveType: mt } : {}), ...(typeof berry === "number" ? { berry } : {}), ...(safe(() => m.isTransferable === false, false) ? { stuck: true } : {}) };
        });
      };
      // Itens X e Dire Hit valem para o time inteiro por algumas batalhas.
      const teamBoosts: Record<number, number> = {}; let teamCrit = 0;
      for (const m of safe(() => S.modifiers as Any[], [] as Any[])) {
        const id = safe(() => String(m.type.id), ""), stat = safe(() => Number(m.stat), NaN);
        if (id === "TEMP_STAT_STAGE_BOOSTER" && Number.isFinite(stat)) teamBoosts[stat] = (teamBoosts[stat] ?? 0) + safe(() => Number(m.boost) || 0, 0);
        else if (id === "DIRE_HIT") teamCrit = 1;
      }
      // O jogo sorteia o IV do Pokémon de treinador entre onda / 10 e 31.
      const wv = safe(() => Number(S.currentBattle.waveIndex) || 0, 0), rival = safe(() => !!S.currentBattle.trainer, false) ? { avgIv: (Math.min(31, Math.floor(wv / 10)) + 31) / 2 } : {};
      const team = { ...(Object.keys(teamBoosts).length ? { teamBoosts } : {}), ...(teamCrit ? { teamCrit } : {}) };
      const snap = (p: Any): MonSnap => {
        const s = monSnap(p), raw = safe(() => (p.moveset as Any[]).filter(Boolean), [] as Any[]);
        const foes = enemyRaw.includes(p) ? playerRaw : enemyRaw;
        return { ...s, ...(enemyRaw.includes(p) ? { ...rival, pool: () => poolOf(p) } : team), items: itemsOf(p), moves: s.moves.map((mv, i) => {
          const live = mv.category === 2 || SPEED_POWER.includes(mv.id) ? null : livePower(p, safe(() => raw[i].getMove(), null as Any), foes);
          return live ? { ...mv, live } : mv;
        }) };
      };
      const tags = safe(() => S.arena.tags as Any[], [] as Any[]);
      const sideTags = (side: 1 | 2) => tags.filter((t: Any) => Number(t.side) === 0 || Number(t.side) === side).map((t: Any) => String(t.tagType));
      return {
        wave: safe(() => S.currentBattle.waveIndex, 0),
        modeId: safe(() => S.gameMode.modeId, null),
        double: safe(() => !!S.currentBattle.double, false),
        ...(wild && safe(() => Number(S.arena.biomeId) !== BIOME_END && (S.currentBattle.mysteryEncounter?.fleeAllowed ?? true) && S.currentBattle.mysteryEncounter?.encounterMode !== 1, false)
          ? { fleeTries: safe(() => Number(S.currentBattle.escapeAttempts) || 0, 0) } : {}),
        late: safe(() => (S.arena.positionalTagManager.tags as Any[]).filter((x) => x.tagType === "DELAYED_ATTACK").map((x) => ({ from: Number(x.sourceId), move: Number(x.sourceMove), slot: Number(x.targetIndex) % 2, t: Number(x.turnCount) })), []),
        weather: safe(() => S.arena.weather.weatherType, null),
        // ArenaTagSide: 0 os dois lados, 1 jogador, 2 inimigo.
        trickRoom: safe(() => (S.arena.tags as Any[]).some((t: Any) => t.tagType === "TRICK_ROOM"), false),
        tailwind: safe(() => {
          const sides = (S.arena.tags as Any[]).filter((t: Any) => t.tagType === "TAILWIND").map((t: Any) => Number(t.side));
          return { player: sides.some((s) => s !== 2), enemy: sides.some((s) => s !== 1) };
        }, { player: false, enemy: false }),
        terrain: safe(() => S.arena.terrain?.terrainType ?? 0, null),
        sideTags: { player: sideTags(1), enemy: sideTags(2) },
        fieldTurns: {
          weather: safe(() => Number(S.arena.weather?.turnsLeft) || 0, 0),
          terrain: safe(() => Number(S.arena.terrain?.turnsLeft) || 0, 0),
          tags: tags.map((t: Any) => ({ tag: String(t.tagType), side: Number(t.side) || 0, turns: Number(t.turnCount) || 0, ...(Number(t.layers) > 1 ? { layers: Number(t.layers) } : {}) })),
        },
        // Uma Tera por bioma (MAX_TERAS_PER_ARENA) e só com a Tera Orb.
        teraReady: safe(() => (S.modifiers as Any[]).some((m: Any) => m?.type?.id === "TERA_ORB") && Number(S.arena.playerTerasUsed ?? 0) < 1, false),
        player: playerRaw.map(snap),
        enemy: enemyRaw.map((p: Any) => {
          const allowed = battleAllowsCatch(), shield = shielded(p);
          const ok = allowed && !shield;
          const base = snap(p);
          // Nota da IA do jogo para golpes de status (as mesmas funções que EnemyPokemon.getNextMove usa; só calculam).
          const raw = safe(() => (p.moveset as Any[]).filter(Boolean), [] as Any[]);
          const queued = safe(() => Number(p.getMoveQueue()[0]?.move) || 0, 0) || safe(() => Number(p.getTag("ENCORE")?.moveId) || 0, 0);
          const forced = queued > 0 && base.moves.some((x) => x.id === queued);
          const moves = keepSeed(() => base.moves.map((mv, i) => {
            const m = safe(() => raw[i].getMove(), null as Any);
            if (!m) return mv;
            const ai: Record<number, number> = {}, aim: Record<number, number> = {}, aiTypes: Record<number, string> = {}, fails: number[] = [];
            for (const t of playerRaw) {
              const uid = uidOf(t);
              const ok = (AI_ALWAYS.includes(mv.id) || safe(() => !!m.applyConditions(p, t, -1, true), true))
                && !safe(() => !!S.arena.isMoveWeatherCancelled(p, m) || !!S.arena.isMoveTerrainCancelled(p, [t.getBattlerIndex()], m), false);
              const theirs = safe(() => -Number(m.getTargetBenefitScore(p, t, m)), NaN);
              let v = safe(() => Number(m.getUserBenefitScore(p, t, m)), NaN) + theirs;
              if (!ok) fails.push(uid);
              if (mv.category !== 2) {
                // Sem nota legível, a conta fica com a fórmula de foeOptions.
                if (!Number.isFinite(v)) continue;
                v *= safe(() => Number(t.getMoveEffectiveness(p, m, !t.waveData.abilityRevealed, undefined, undefined, true)), NaN) * (safe(() => !!p.isOfType(m.type), false) ? 1.5 : 1);
                if (Number.isNaN(v)) continue;
              }
              ai[uid] = !ok ? -20 : Number.isFinite(v) && v !== 0 ? v : -20;
              if (Number.isFinite(theirs)) aim[uid] = theirs;
              aiTypes[uid] = safe(() => (t.getTypes(true) as number[]).join(), "");
            }
            const blocked = forced ? mv.id !== queued : !safe(() => { const u = raw[i].isUsable(p, false, true); return !!(Array.isArray(u) ? u[0] : u); }, true);
            return { ...mv, ai, aim, aiTypes, ...(fails.length ? { fails } : {}), ...(blocked ? { blocked } : {}) };
          }));
          return { ...base, moves, ...(!wild && !base.terastallized && safe(() => !!S.currentBattle.trainer.shouldTera(p), false) ? { teraNext: true } : {}), catchable: ok && enemyRaw.length === 1, catchLater: ok && enemyRaw.length > 1, shieldUp: allowed && shield, ...rarityFields(wild ? rarityOf(p) : null),
            dexAttr: safe(() => String(p.getDexAttr()), undefined as string | undefined),
            formName: safe(() => String(p.species.forms[p.formIndex].formName || ""), "") || undefined };
        }),
        bench: benchRaw.map(snap),
        trainerType: wild ? null : safe(() => Number(S.currentBattle.trainer.config.trainerType), null),
        trainerLeft: wild ? null : safe(() => {
          const party = S.getEnemyParty() as Any[];
          return { alive: party.filter(alive).length, total: party.length };
        }, null),
      };
    },

    /** Pokémon do treinador que ainda não estão em campo. */
    readReserve(): MonSnap[] {
      const out = new Set(fieldMons().map(uidOf));
      return safe(() => S.getEnemyParty() as Any[], [] as Any[]).filter((p: Any) => alive(p) && !out.has(uidOf(p))).map((p: Any) => monSnap(p));
    },

    /** withFainted: desmaiados ainda são do time (dá para reviver); a análise de time conta com eles. */
    readParty(withFainted = false): MonSnap[] {
      return safe(() => S.getPlayerParty() as Any[], [] as Any[]).filter((p: Any) => !!p && (withFainted || alive(p))).map((p: Any) => ({ ...monSnap(p), ...withNeeds(p), items: partyItems(p) }));
    },

    /**
     * Golpes que o Memory Mushroom oferece: nível, evolução, ovo liberado e TMs já usadas.
     * getLearnableLevelMoves só monta a lista; os PokemonMove criados aqui não entram no moveset.
     */
    readRelearn(uid: number): MoveSnap[] {
      const p = safe(() => S.getPlayerParty() as Any[], [] as Any[]).find((x: Any) => uidOf(x) === uid);
      const Ctor = safe(() => p.moveset.find(Boolean).constructor, null as Any);
      if (!p || !Ctor) return [];
      const out = new Map<number, MoveSnap>();
      for (const e of safe(() => p.getLearnableLevelMoves() as Any[], [] as Any[])) {
        const id = Number(Array.isArray(e) ? e[1] : e), src = Array.isArray(e) ? Number(e[2]) : 0;
        if (!Number.isFinite(id) || out.has(id)) continue;
        const mv = safe(() => moveSnap(new Ctor(id), p), null as MoveSnap | null);
        // LearnableMoveSource: 8 e 9 TM, 10 e 11 ovo.
        if (mv) out.set(id, { ...mv, source: src === 8 || src === 9 ? "tm" : src === 10 || src === 11 ? "egg" : "level" });
      }
      return [...out.values()];
    },

    /** Efetividade pela função do jogo (considera habilidades e Tera). 1 se não achar os Pokémon. */
    effectiveness(defUid: number, type: number, atkUid: number, useIllusion = false): number {
      // Time inimigo também: a simulação pergunta por reservas do treinador que já apareceram.
      const all = [...fieldMons(), ...safe(() => S.getPlayerParty() as Any[], [] as Any[]), ...safe(() => S.getEnemyParty() as Any[], [] as Any[])];
      const def = all.find((p) => uidOf(p) === defUid);
      const atk = all.find((p) => uidOf(p) === atkUid);
      if (!def) return 1;
      return safe(() => def.getAttackTypeEffectiveness(type, { source: atk, useIllusion }) as number, 1);
    },

    readDex(speciesId: number, rootSpeciesId: number): DexEntry | null {
      const d = safe(() => S.gameData.dexData[speciesId], null as Any);
      if (!d) return null;
      const st = safe(() => S.gameData.starterData[rootSpeciesId], {} as Any);
      const r = rootSpeciesId !== speciesId ? safe(() => S.gameData.dexData[rootSpeciesId], null as Any) : null;
      return {
        ...(r ? { root: {
          name: safe(() => fullName(allSpecies().find((x: Any) => Number(x.speciesId) === rootSpeciesId)), `#${rootSpeciesId}`),
          ivs: safe(() => [...r.ivs], [0, 0, 0, 0, 0, 0]), natureAttr: toBig(safe(() => r.natureAttr, 0)), caughtAttr: toBig(safe(() => r.caughtAttr, 0)),
        } } : {}),
        ivs: safe(() => [...d.ivs], [0, 0, 0, 0, 0, 0]),
        natureAttr: toBig(safe(() => d.natureAttr, 0)),
        caughtAttr: toBig(safe(() => d.caughtAttr, 0)),
        caughtCount: safe(() => d.caughtCount, 0),
        abilityAttr: safe(() => st.abilityAttr, 0),
        passiveAttr: safe(() => st.passiveAttr, 0),
        candyCount: safe(() => st.candyCount, 0),
        valueReduction: safe(() => Number(st.valueReduction) || 0, 0),
      };
    },

    listDex(): Array<{ speciesId: number; name: string; cost: number | null; iconKey: string; iconFrame: string; types: number[]; hasHidden?: boolean; eggMoves?: number } & DexEntry> {
      // Lista por starter: só a lista allSpecies da tela de seleção tem nomes (572 de 1084 no dexData).
      const starters = allSpecies();
      const out: Array<{ speciesId: number; name: string; cost: number | null; iconKey: string; iconFrame: string; types: number[]; hasHidden?: boolean; eggMoves?: number } & DexEntry> = [];
      for (const sp of starters) {
        const id = safe(() => sp.speciesId, 0);
        const entry = this.readDex(id, id);
        if (entry) out.push({
          speciesId: id,
          name: safe(() => fullName(sp), `#${id}`),
          cost: safe(() => S.gameData.getSpeciesStarterValue(id) as number, null),
          ...iconOf(sp),
          types: typesOf(sp),
          hasHidden: safe(() => !!sp.abilityHidden, true),
          eggMoves: safe(() => Number(S.gameData.starterData[id].eggMoves) || 0, 0),
          ...entry,
        });
      }
      return out;
    },

    /** Registro dos starters, só os números: é lido a cada volta para saber o que a run rendeu. */
    readStock(): Stock | null {
      return safe(() => {
        const out: Stock = new Map(), sd = S.gameData.starterData, dd = S.gameData.dexData;
        for (const id of Object.keys(sd)) {
          const s = sd[id], d = dd[id];
          if (d) out.set(Number(id), { candy: Number(s.candyCount) || 0, eggs: Number(s.eggMoves) || 0, abilities: Number(s.abilityAttr) || 0, caught: BigInt(d.caughtAttr ?? 0), wins: Number(s.classicWinCount) || 0, passive: Number(s.passiveAttr) || 0, red: Number(s.valueReduction) || 0 });
        }
        return out.size ? out : null;
      }, null as Stock | null);
    },

    /**
     * Starters com Pokérus hoje. Mesma conta de getPokerusStarters (src/utils/pokemon-utils.ts): semente = meia-noite UTC,
     * sorteio em getAllStarters (ordem crescente de id). executeWithSeedOffset restaura o RNG do jogo depois.
     */
    readPokerus(): number[] {
      const R = safe(() => (window as Any).Phaser.Math.RND, null as Any);
      const ids = allSpecies().map((sp: Any) => Number(sp.speciesId))
        .sort((a, b) => a - b);
      if (R && ids.length > 5 && typeof S.executeWithSeedOffset === "function") {
        const out: number[] = [];
        const day = new Date();
        day.setUTCHours(0, 0, 0, 0);
        const ok = safe(() => { S.executeWithSeedOffset(() => { while (out.length < 5) { const id = R.pick(ids); if (!out.includes(id)) out.push(id); } }, 0, day.getTime().toString()); return true; }, false);
        if (ok && out.length === 5) return out;
      }
      // Sem Phaser global: a tela de seleção guarda a lista da última vez que abriu.
      return safe(() => [...(S.ui.handlers.find((h: Any) => Array.isArray(h?.pokerusSpeciesIds)).pokerusSpeciesIds as number[])], [] as number[]);
    },

    /** Starters e linhas evolutivas, lidos uma vez (o mesmo truque de readSpeciesDetail, para todas as espécies). */
    readSpeciesLines(): StarterInfo[] | null {
      const all = allSpecies();
      if (!all.length) return null;
      if (!starterCache) {
        const list: StarterInfo[] = [];
        for (const sp of all) {
          const seen = evolutionLine(sp);
          if (!seen) return null;
          const id = Number(sp.speciesId);
          const evos = seen.filter((x) => x !== sp && Number(x.speciesId) !== id)
            .filter((x, i, a) => a.findIndex((y) => y.speciesId === x.speciesId) === i)
            .map((x: Any) => ({ id: Number(x.speciesId), name: fullName(x), types: typesOf(x), bst: Number(x.baseTotal) || 0, stats: Array.isArray(x.baseStats) ? x.baseStats.map(Number) : undefined }));
          list.push({ id, name: fullName(sp), cost: 0, types: typesOf(sp), bst: Number(sp.baseTotal) || 0, stats: Array.isArray(sp.baseStats) ? sp.baseStats.map(Number) : undefined, eggMoves: 0, evos, ...iconOf(sp) });
        }
        starterCache = list;
      }
      return starterCache;
    },

    /** O que está liberado no save para a linha: golpes de ovo, passiva e habilidades. Vale também para quem é capturado na run. */
    readUnlocks(rootId: number): { eggBits: number; passive: boolean; abilityAttr: number } {
      const st = safe(() => S.gameData.starterData[rootId] as Any, null);
      return { eggBits: safe(() => Number(st.eggMoves) || 0, 0), passive: safe(() => (Number(st.passiveAttr) & PASSIVE_UNLOCKED_BIT) !== 0, false), abilityAttr: safe(() => Number(st.abilityAttr) || 0, 0) };
    },

    /** Starters com o custo e o que está liberado agora; percorre a lista toda, então só quando a sugestão muda. */
    readStarters(): StarterInfo[] {
      const lines = this.readSpeciesLines() ?? [];
      const bits = (n: number) => { let c = 0; for (let v = n; v; v >>= 1) c += v & 1; return c; };
      return lines.map((st) => ({
        ...st, ...this.readUnlocks(st.id),
        cost: safe(() => Number(S.gameData.getSpeciesStarterValue(st.id)), 0),
        eggMoves: bits(safe(() => Number(S.gameData.starterData[st.id].eggMoves), 0)),
      }));
    },

    readStarterScreen(): Omit<StarterScreen, "starters"> | null {
      if (!this.readSpeciesLines()) return null;
      // O limite vem da etiqueta "x/10" da tela, que já aplica os desafios de pontos.
      const label = safe(() => String(S.ui.handlers.find((h: Any) => h?.valueLimitLabel).valueLimitLabel.text), "");
      const budget = Number(/\/(\d+)/.exec(label)?.[1]) || 10;
      const challenges = safe(() => (S.gameMode.challenges as Any[]).filter((c: Any) => Number(c.value) > 0).map((c: Any) => ({ id: Number(c.id), value: Number(c.value) })), []);
      const party = safe(() => [...(S.ui.handlers.find((h: Any) => Array.isArray(h?.partyStarterIds)).partyStarterIds as number[])].map(Number), [] as number[]);
      return { modeId: safe(() => Number(S.gameMode.modeId), null), budget, party, challenges };
    },

    /** A tela de seleção tem as funções que o addStarter usa? */
    canAddStarter(): boolean { return !!starterHandler(); },

    /**
     * Põe um starter no time pelo mesmo código do botão "aleatório" do jogo, com a lista reduzida a ele:
     * o próprio jogo confere captura, pontos, desafio, repetido e limite de 6. É a única ação do painel que mexe no jogo.
     */
    async addStarter(id: number, { moves, ...build }: { nature?: number; abilityIndex?: number; moves?: number[] } = {}): Promise<"ok" | "full" | "points" | "refused" | "busy"> {
      const h = starterHandler();
      if (!h || h.blockInput || safe(() => S.ui.getHandler(), null) !== h) return "busy";
      const has = () => (h.partyStarterIds as number[]).includes(id);
      if (has()) return "ok";
      if (h.partyStarterIds.length >= 6) return "full";
      const cost = (x: number) => Number(S.gameData.getSpeciesStarterValue(x));
      const limit = Number(/\/(\d+)/.exec(String(h.valueLimitLabel?.text))?.[1]) || 10;
      if ((h.partyStarterIds as number[]).reduce((a, x) => a + cost(x), cost(id)) > limit) return "points";
      const list = h.filteredStarterIds;
      let error = true;
      // Só a escolha desta tela: a cópia que o jogo salva (originalStarterPreferences) fica como está.
      const prefs = h.starterPreferences, before = prefs?.[id];
      if (prefs) prefs[id] = { ...before, ...build };
      try {
        h.filteredStarterIds = [id];
        error = h.processRandomCursorInput(BUTTON_ACTION)[1];
      } finally {
        h.filteredStarterIds = list;
        if (error && prefs) prefs[id] = before;
      }
      if (error) return "refused";
      // O jogo só põe no time depois de carregar as imagens.
      for (let i = 0; i < 80 && (!has() || h.blockInput); i++) await new Promise((ok) => setTimeout(ok, 100));
      if (moves && has()) this.setStarterMoves(id, moves);
      // Volta a seleção para o Pokémon sob o cursor; senão o menu do jogo abriria o que acabou de entrar.
      if (h.cursorObj?.visible && !h.filterMode) safe(() => h.setCursor(h.cursor), false);
      return has() ? "ok" : "refused";
    },

    /** Golpes iniciais de um starter que já está no time. Vale só para esta run: a preferência salva no jogo fica como está. */
    setStarterMoves(id: number, moves: number[]): boolean {
      const h = starterHandler(), i = h ? (h.partyStarterIds as number[]).indexOf(id) : -1;
      if (i < 0 || !moves.length || !Array.isArray(safe(() => h.partyStarters[i].moveset, null))) return false;
      h.partyStarters[i].moveset = [...moves];
      return true;
    },

    /** Habilidades (da forma final, que herda o índice), passiva e naturezas liberadas de cada starter escolhido. */
    readBuilds(rootIds: number[]): StarterBuild[] {
      const starters = allSpecies();
      const out: StarterBuild[] = [], h = starterHandler();
      for (const rootId of rootIds) {
        const sp = starters.find((x: Any) => safe(() => x.speciesId, -1) === rootId);
        const dex = this.readDex(rootId, rootId);
        if (!sp || !dex) continue;
        const seen = evolutionLine(sp) ?? [];
        const fin = [sp, ...seen].reduce((a: Any, b: Any) => (safe(() => Number(b.baseTotal), 0) > safe(() => Number(a.baseTotal), 0) ? b : a), sp);
        const has2 = safe(() => sp.ability2 !== sp.ability1, true);
        const ab = (x: Any, k: string) => safe(() => Number(x[k]) || 0, 0);
        const slots: { bit: number; id: number }[] = [{ bit: 1, id: ab(fin, "ability1") }];
        if (has2) slots.push({ bit: 2, id: ab(fin, "ability2") });
        if (safe(() => !!sp.abilityHidden, false)) slots.push({ bit: 4, id: ab(fin, "abilityHidden") });
        out.push({
          rootId, finalId: safe(() => Number(fin.speciesId), rootId),
          name: safe(() => fullName(sp), `#${rootId}`), finalName: safe(() => fullName(fin), ""),
          ...iconOf(sp),
          stats: safe(() => (fin.baseStats as number[]).map(Number), [] as number[]),
          slots: slots.map((x) => ({ ...x, unlocked: (dex.abilityAttr & x.bit) !== 0 })),
          passive: { id: safe(() => Number(sp.getPassiveAbility()) || null, null), unlocked: (dex.passiveAttr & 1) !== 0, enabled: (dex.passiveAttr & 2) !== 0 },
          natureAttr: dex.natureAttr, candy: dex.candyCount,
          cost: safe(() => Number(S.gameData.getSpeciesStarterValue(rootId)) || 1, 1),
          startMoves: safe(() => (sp.getLevelMoves() as [number, number][]).filter(([l]) => l > 0 && l <= 5).map(([, m]) => Number(m)), [] as number[]),
          eggBits: this.readUnlocks(rootId).eggBits,
          moveset: safe(() => [...h.partyStarters[h.partyStarterIds.indexOf(rootId)].moveset].map(Number), undefined),
        });
      }
      return out;
    },

    /** Dados de um starter para a ficha. A linha evolutiva vem de getEvolutionLevels, que busca cada evolução no registro do jogo. */
    readSpeciesDetail(rootId: number): SpeciesDetail | null {
      const starters = allSpecies();
      const sp = starters.find((x: Any) => safe(() => x.speciesId, -1) === rootId);
      const dex = this.readDex(rootId, rootId);
      if (!sp || !dex) return null;
      const tree = new Map<number, { from: number; level: number | null }>();
      const seen = evolutionLine(sp, tree) ?? [];
      const table = evolutionTable(sp);
      const line = [sp, ...seen.filter((x) => x !== sp)]
        .map((x: Any) => {
          const id = safe(() => Number(x.speciesId), -1), t = tree.get(id);
          // description é o texto do próprio jogo ("Nível 16", "Usando Pedra do Fogo"), já no idioma dele.
          const how = t && table ? safe(() => String((table[t.from] as Any[]).find((e) => Number(e.speciesId) === id).description || ""), "") : "";
          return { id, name: safe(() => fullName(x), "?"), from: t?.from ?? null, level: t?.level ?? null, ...(how ? { how } : {}),
            caught: safe(() => toBig(S.gameData.dexData[id].caughtAttr) !== 0n, false), ...iconOf(x) };
        })
        .filter((x, i, a) => x.id >= 0 && a.findIndex((y) => y.id === x.id) === i);
      const st = safe(() => S.gameData.starterData[rootId], {} as Any);
      const hasVariant = (v: number) => safe(() => String(sp.getIconAtlasKey(0, true, v)).endsWith("v"), false);
      return {
        rootId,
        name: safe(() => fullName(sp), `#${rootId}`),
        types: typesOf(sp),
        ...iconOf(sp),
        line,
        forms: safe(() => (sp.forms as Any[]).map((f: Any, i: number) => String(f.formName || f.formKey || tx`Forma ${i + 1}`)), []),
        malePercent: safe(() => (sp.malePercent === null ? null : Number(sp.malePercent)), null),
        hasAbility2: safe(() => sp.ability2 !== sp.ability1, true),
        hasHidden: safe(() => !!sp.abilityHidden, true),
        variants: [true, hasVariant(1), hasVariant(2)],
        seenCount: line.reduce((a, x) => a + safe(() => Number(S.gameData.dexData[x.id].seenCount) || 0, 0), 0),
        caughtAttr: dex.caughtAttr, natureAttr: dex.natureAttr, ivs: dex.ivs,
        abilityAttr: dex.abilityAttr, passiveAttr: dex.passiveAttr,
        eggMoves: safe(() => Number(st.eggMoves) || 0, 0),
        valueReduction: safe(() => Number(st.valueReduction) || 0, 0),
        candyCount: dex.candyCount,
        cost: safe(() => S.gameData.getSpeciesStarterValue(rootId) as number, null),
        eggNames: eggIds(rootId).map(moveName),
        abilityNames: ["ability1", "ability2", "abilityHidden"].map((k) => { const id = safe(() => Number(sp[k]) || 0, 0); return id ? abilityName(id) : ""; }),
        candyEggs: safe(() => {
          const pity = st.pity as number[], held = (S.gameData.eggs as Any[]).filter((e) => e.species === rootId).map((e) => Number(e.variantTier));
          if (!Array.isArray(pity)) return undefined;
          return { shiny: Number(pity[0]) || 0, variant: Number(pity[1]) || 0, missing: [1, 2].some((v) => hasVariant(v) && !(dex.caughtAttr & (16n << BigInt(v))) && !held.includes(v)) };
        }, undefined),
      };
    },

    simulateDamage(attackerUid: number, targetUid: number, moveId: number): number | null {
      // Banco também: o jogo calcula o dano de quem está fora de campo do mesmo jeito.
      const mons = [...fieldMons(), ...safe(() => S.getPlayerParty() as Any[], [] as Any[])];
      const source = mons.find((p) => uidOf(p) === attackerUid);
      const target = mons.find((p) => uidOf(p) === targetUid);
      if (!source || !target) return null;
      const pm = safe(() => source.moveset.find((m: Any) => m && m.moveId === moveId), null as Any);
      if (!pm) return null;
      return keepSeed(() => asUsed(source, safe(() => pm.getMove(), null as Any), () => wholeHit(source, target, safe(() => pm.getMove(), null as Any), () => safe(() => target.getAttackDamage({ source, move: pm.getMove(), simulated: true }).damage, null))));
    },

    /** Liga o registro nos inimigos em campo e devolve a última bola jogada, com o resultado quando a fase de captura termina. */
    watchCapture(): CaptureLog | null {
      wrapEnemies();
      if (capture && capture.result === null && safe(() => currentPhase().phaseName, "") !== "AttemptCapturePhase") {
        const uid = capture.uid;
        const inParty = safe(() => (S.getPlayerParty() as Any[]).some((m: Any) => uidOf(m) === uid), false);
        const onField = safe(() => (S.getEnemyField(true) as Any[]).some((m: Any) => uidOf(m) === uid && m.hp > 0 && m.isOnField()), false);
        // Fora do campo e não está no time: foi capturado e mandado para o PC, ou o time estava cheio e ele foi solto.
        capture.result = inParty || !onField ? "caught" : "failed";
      }
      return capture;
    },

    /** Dos inimigos que já apareceram, os que ainda não caíram. */
    aliveFoes(uids: number[]): number[] {
      const down = new Set(safe(() => S.getEnemyParty() as Any[], [] as Any[]).filter((p: Any) => !alive(p)).map(uidOf));
      return uids.filter((u) => !down.has(u));
    },

    readPhase(): string | null {
      const ph = currentPhase();
      return ph ? safe(() => ph.phaseName, safe(() => ph.constructor.name, null)) : null;
    },

    /** Chance de um selvagem ser shiny agora, medida na conta do próprio jogo. null sem time carregado. */
    readShinyRate(): number | null {
      return safe(() => {
        const mons = [...(S.getPlayerParty() as Any[]), ...(S.getEnemyParty?.() ?? [])], gd = S.gameData;
        let proto = mons[0];
        while (proto && !Object.hasOwn(proto, "trySetShiny")) proto = Object.getPrototypeOf(proto);
        const base = Number(gd.trainerId) ^ Number(gd.secretId);
        if (!proto || !Number.isInteger(base)) return null;
        // A função do jogo só responde sim ou não: com ids escolhidos, a busca acha o limite, já com amuletos e eventos.
        const under = (x: number) => !!proto.trySetShiny.call({ id: (((x ^ base) & 0xffff) << 16) >>> 0, isPlayer: () => false, isEnemy: () => true, hasTrainer: () => false, initShinySparkle() {} });
        let lo = 0, hi = 65536;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (mid < 65536 && under(mid)) lo = mid + 1; else hi = mid; }
        return lo / 65536;
      }, null as number | null);
    },
    /** Pergunta "quer trocar?" antes da luta: uid de quem está em campo, ou null fora dela. */
    readSwitchOffer(): number | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== "CheckSwitchPhase") return null;
      const p = safe(() => S.getPlayerField()[ph.fieldIndex], null as Any);
      return p ? uidOf(p) : null;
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
          // Itens da loja chegam sem id: ele sai da chave de tradução (ModifierType.FULL_HEAL), igual em qualquer idioma.
          id: String(safe(() => t.id, "") || safe(() => /ModifierType\.([A-Z_]+)$/.exec(String(t.localeKey))?.[1] ?? "", "")) || String(safe(() => t.name, "")).toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, ""),
          name: safe(() => t.name, "?"),
          description: safe(() => t.getDescription(), ""),
          icon: safe(() => String(t.iconImage), ""),
          source,
          cost: safe(() => Number(o.cost) || 0, 0),
          usableBy: filter ? party.filter((p: Any) => safe(() => filter(p) == null, false)).map((p: Any) => uidOf(p)) : null,
        };
        const num = (v: unknown) => (typeof v === "number" ? v : undefined);
        r.nature = num(safe(() => t.nature, undefined));
        r.berry = num(safe(() => t.berryType, undefined));
        r.ballType = num(safe(() => t.pokeballType, undefined));
        r.count = num(safe(() => t.count, undefined));
        r.boostType = num(safe(() => t.moveType, undefined));
        r.stat = num(safe(() => t.stat, undefined));
        r.teraType = num(safe(() => t.teraType, undefined));
        r.tier = num(safe(() => t.tier, undefined));
        const pts = num(safe(() => t.restorePoints, undefined)), pct = num(safe(() => t.restorePercent, undefined));
        if (pts !== undefined || pct !== undefined) r.heal = { points: pts ?? 0, percent: pct ?? 0 };
        const evoItem = num(safe(() => t.evolutionItem, undefined));
        if (evoItem !== undefined) r.evolves = Object.fromEntries(party.filter((p: Any) => r.usableBy?.includes(uidOf(p)))
          .map((p: Any) => [uidOf(p), safe(() => itemEvolution(p, evoItem), null)]).filter(([, e]) => e));
        const moveId = num(safe(() => t.moveId, undefined));
        if (moveId !== undefined) {
          const Ctor = safe(() => party.find((p: Any) => p.moveset?.[0])?.moveset[0].constructor, null as Any);
          if (Ctor) r.move = safe(() => moveSnap(new Ctor(moveId)), undefined);
        }
        if (r.nature !== undefined) {
          r.unlocksFor = party.filter((p: Any) => safe(() => {
            const root = S.gameData.dexData[p.species.getRootSpeciesId(true)];
            return !!root.caughtAttr && (toBig(root.natureAttr) & natureBit(r.nature!)) === 0n;
          }, false)).map((p: Any) => uidOf(p));
        }
        return r;
      };
      return [...opts.map((o: Any) => read(o, "reward")), ...shop.map((o: Any) => read(o, "shop"))];
    },

    readRewardContext(): RewardContext {
      const party = safe(() => S.getPlayerParty() as Any[], [] as Any[]).map((p: Any): PartyMon => ({
        ...monSnap(p),
        ...withNeeds(p),
        items: partyItems(p),
        fainted: safe(() => p.hp, 0) <= 0,
        status: safe(() => !!p.status && p.status.effect > 0, false),
      }));
      const bag: Record<string, number> = {}, temps: NonNullable<RewardContext["temps"]> = [];
      for (const m of safe(() => S.modifiers as Any[], [] as Any[])) {
        const id = safe(() => String(m.type.id), "");
        if (id && safe(() => m.pokemonId === undefined, true)) bag[id] = (bag[id] ?? 0) + safe(() => Number(m.stackCount) || 1, 1);
        if (id === "TEMP_STAT_STAGE_BOOSTER" || id === "DIRE_HIT") { const left = safe(() => Number(m.getBattleCount()), NaN), stat = safe(() => Number(m.stat), NaN); if (left > 0) temps.push({ id, left, ...(Number.isFinite(stat) ? { stat } : {}) }); }
      }
      return { money: safe(() => S.money, 0), balls: ballCounts(), party, bag, temps, wave: safe(() => Number(S.currentBattle.waveIndex) || undefined, undefined), modeId: safe(() => Number(S.gameMode.modeId), null),
        maxLevel: safe(() => Number(S.getMaxExpLevel()) || undefined, undefined),
        // 8 e 9: Limited Support e Hardcore.
        freeHeal: safe(() => !(S.gameMode.challenges as Any[]).some((c: Any) => Number(c.id) >= 8 && Number(c.value) > 0), false) };
    },

    readHeldBy(): Record<number, HeldItem[]> {
      const uids = new Set(safe(() => (S.getPlayerParty() as Any[]).map((p: Any) => p.id), [] as number[]));
      const out: Record<number, HeldItem[]> = {};
      for (const m of safe(() => S.modifiers as Any[], [] as Any[])) {
        if (!m || !uids.has(m.pokemonId)) continue;
        const mt = safe(() => m.type.moveType, undefined as number | undefined);
        (out[m.pokemonId] ??= []).push({
          id: safe(() => String(m.type.id), ""), name: safe(() => String(m.type.name), "?"), count: safe(() => Number(m.stackCount) || 1, 1),
          icon: safe(() => String(m.type.iconImage), ""), ...(typeof mt === "number" ? { moveType: mt } : {}),
        });
      }
      return out;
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
            Object.fromEntries(Object.entries(byTod).map(([tod, list]) => [Number(tod), list.map(speciesIdOf)])),
          ])),
          trainerChance: Number(b.trainerChance) || 0,
        }), null as BiomeInfo | null);
        if (info) out.set(Number(id), info);
      }
      return out.size ? out : null;
    },

    /** Encontro misterioso aberto (fora de batalha): tipo, opções liberadas e o que o jogo guardou em misc. */
    readEncounter(): EncounterSnap | null {
      const me = safe(() => S.currentBattle.mysteryEncounter, null as Any);
      if (!me || safe(() => S.currentBattle.enemyParty.length, 0) > 0) return null;
      const type = safe(() => Number(me.encounterType), -1);
      if (type < 0) return null;
      const misc = safe(() => me.misc ?? {}, {} as Any);
      const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : undefined);
      return {
        type,
        options: safe(() => (me.options as Any[]).map((o: Any) => ({
          ok: safe(() => (typeof o.meetsRequirements === "function" ? !!o.meetsRequirements() : true), true),
          cost: safe(() => num((o.requirements as Any[]).find((r: Any) => "requiredMoney" in r)?.requiredMoney) ?? null, null),
        })), []),
        itemName: safe(() => (misc?.type?.name ? String(misc.type.name) : undefined), undefined),
        enemySpeed: safe(() => num(misc.enemySpeed), undefined),
        numBerries: safe(() => num(misc.numBerries), undefined),
      };
    },

    /** Encontro GTS: ofertas por membro do time (encounter.misc.tradeOptionsMap, chave = id do Pokémon do time). */
    readGts(): GtsGroup[] | null {
      const map = safe(() => S.currentBattle.mysteryEncounter.misc.tradeOptionsMap, null as Any);
      if (!(map instanceof Map) || !map.size) return null;
      const party = safe(() => S.getPlayerParty() as Any[], [] as Any[]);
      const out: GtsGroup[] = [];
      for (const [id, offers] of map as Map<number, Any[]>) {
        const mine = party.find((p: Any) => safe(() => p.id, -1) === id);
        if (!mine || !Array.isArray(offers)) continue;
        out.push({
          mine: monSnap(mine),
          offers: offers.map((o: Any) => ({ ...monSnap(o), dexAttr: safe(() => String(o.getDexAttr()), undefined as string | undefined),
            formName: safe(() => String(o.species.forms[o.formIndex].formName || ""), "") || undefined })),
        });
      }
      return out.length ? out : null;
    },

    readCatchContext(): { balls: number[]; dexCount: number; charm: number; daily: boolean; fresh: boolean } {
      // A contagem percorre a Dex inteira (1000+ entradas); a cada 5 s basta.
      if (Date.now() - dexCountAt > 5000) {
        const dex = safe(() => Object.values(S.gameData.dexData as Record<string, Any>), [] as Any[]);
        dexCount = dex.filter((d: Any) => safe(() => toBig(d.caughtAttr) !== 0n, false)).length;
        dexCountAt = Date.now();
      }
      return { balls: ballCounts(), dexCount, ...captureCtx() };
    },

    /** Pool do bioma atual na hora do dia atual (arena.pokemonPool): faixa -> espécies. */
    readCurrentPool(): Record<number, number[]> | null {
      return safe(() => Object.fromEntries(Object.entries(S.arena.pokemonPool as Record<string, unknown[]>).map(([t, list]) => [
        Number(t), list.map(speciesIdOf),
      ])), null);
    },

    readBiomeId(): number | null { return safe(() => Number(S.arena.biomeId), null); },

    /** Custo do reroll pela própria função do jogo (só calcula), ou null fora da tela de recompensa. */
    readRerollCost(): number | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== PHASE.rewards) return null;
      return safe(() => Number(ph.getRerollCost(!!S.lockModifierTiers)), null);
    },
    /** Preço de sortear de novo mantendo as raridades; null se já está travado ou não dá. */
    readLockedRerollCost(): number | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== PHASE.rewards || safe(() => !!S.lockModifierTiers, true)) return null;
      const n = safe(() => Number(ph.getRerollCost(true)), NaN); return n > 0 ? n : null;
    },

    /** Evoluções por nível, da tabela do jogo. Copia só números. */
    readEvolutions(): Map<number, EvoInfo[]> | null {
      const sp = safe(() => (S.getPlayerParty() as Any[])[0]?.species, null as Any);
      if (!sp) return null;
      const table = evolutionTable(sp);
      if (!table) return null;
      const out = new Map<number, EvoInfo[]>();
      for (const [from, list] of Object.entries(table)) {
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

    /** Previsão das ondas da Daily, uma onda por passo. Nulo fora da Daily ou na última onda. */
    startForecast(): Forecast | null { return safe(() => startForecast(S, monSnap), null); },
    forecastKey(): string { return safe(() => forecastKey(S), ""); },

    /** Garantias e vales de ovos do save, ou null se o jogo não informa. */
    readEggState(): EggState | null {
      return safe(() => {
        const g = S.gameData, nums = (x: Any) => [0, 1, 2, 3].map((i) => Number(x[i]) || 0);
        return Array.isArray(g.eggPity) && Array.isArray(g.unlockPity) ? { pity: nums(g.eggPity), fresh: nums(g.unlockPity), vouchers: nums(g.voucherCounts ?? {}), held: g.eggs.length } : null;
      }, null);
    },

    /** Golpes novos desde a última leitura, do registro que o jogo guarda em cada Pokémon. Só lê. */
    readTurnLog(): TurnLog | null {
      const wave = safe(() => Number(S.currentBattle.waveIndex), NaN), turn = safe(() => Number(S.currentBattle.turn), NaN);
      if (!Number.isFinite(wave) || !Number.isFinite(turn)) return null;
      const mons = [...safe(() => S.getPlayerParty() as Any[], [] as Any[]), ...safe(() => S.getEnemyParty() as Any[], [] as Any[])].filter(Boolean);
      const fresh = (o: Any) => { if (!o || loggedEvents.has(o)) return false; loggedEvents.add(o); return true; };
      const out: TurnLog = { wave, turn, down: [], hits: [], used: [], chosen: [] };
      for (const [i, p] of safe(() => S.getPlayerField() as Any[], [] as Any[]).entries()) {
        const move = safe(() => Number(S.currentBattle.turnCommands[i].move.move), 0);
        if (p && move > 0) out.chosen.push({ uid: uidOf(p), move });
      }
      for (const p of mons) {
        const uid = uidOf(p), hp = safe(() => Number(p.hp), 1), max = safe(() => Number(p.getMaxHp()), 0);
        if (hp <= 0) out.down.push(uid);
        for (const m of safe(() => p.summonData.moveHistory as Any[], [] as Any[])) if (fresh(m) && Number(m.move) > 0) out.used.push({ uid, move: Number(m.move) });
        // O registro vem do mais novo para o mais antigo.
        const list = safe(() => p.turnData.attacksReceived as Any[], [] as Any[]);
        const seg = safe(() => (Number(p.bossSegments) > 1 ? max / Number(p.bossSegments) : 0), 0);
        const news = list.map((h: Any, i: number) => ({ h, i })).filter(({ h }) => fresh(h)).reverse();
        for (const { h, i } of news) {
          if (!(max > 0) || !(Number(h.damage) > 0)) continue;
          const last = i === 0, killed = last && hp <= 0;
          const atShield = seg > 0 && (!last || Math.abs(hp / seg - Math.round(hp / seg)) * seg <= 1.5);
          const from = mons.filter((x) => safe(() => Number(x.id), -2) === Number(h.sourceId));
          const src = from.find((x) => safe(() => (x.moveset as Any[]).some((k) => k && Number(k.moveId) === Number(h.move)), false)) ?? from[0];
          const snap = src ? safe(() => { const pm = (src.moveset as Any[]).find((x) => x && Number(x.moveId) === Number(h.move)); if (!pm) return undefined;
            // Depois do golpe o uso atual já está anotado: aqui a conta do jogo dá o poder que ele teve.
            const live = CHAINED.has(Number(h.move)) ? livePower(src, pm.getMove(), [p], false) : null;
            return { ...moveSnap(pm, src), ...(live ? { live } : {}) }; }, undefined as MoveSnap | undefined) : undefined;
          out.hits.push({ source: src ? uidOf(src) : Number(h.sourceId), target: uid, move: Number(h.move), frac: Number(h.damage) / max, crit: !!h.critical, capped: killed || atShield, killed, ...(snap ? { snap } : {}) });
        }
      }
      return out;
    },

    /** FaintPhase atual: quem desmaiou e a fonte do golpe (campo source do jogo). */
    readFaint(): FaintEvent | null {
      const ph = currentPhase();
      if (!ph || safe(() => ph.phaseName, "") !== "FaintPhase") return null;
      const p = safe(() => ph.getPokemon(), null as Any);
      if (!p) return null;
      const src = safe(() => ph.source, null as Any);
      return {
        key: `${safe(() => S.currentBattle.waveIndex, 0)}:${uidOf(p)}`,
        name: safe(() => String(p.name), "?"),
        enemy: safe(() => !p.isPlayer(), false),
        by: src && safe(() => !!src.isPlayer(), false) ? safe(() => String(src.name), null) : null,
      };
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
      return move ? { uid: uidOf(p), move } : null;
    },

    windowType(): number { return safe(() => S.windowType, 0); },
    textures(): unknown { return safe(() => S.textures, null); },
    game(): unknown { return safe(() => S.game, null); },
  };
}

export type Adapter = ReturnType<typeof createAdapter>;
