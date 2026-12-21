// Estados de batalha falsos para capturar o painel fora do jogo (Playwright).
import type { BattleSnap, MonSnap, MoveSnap } from "../../src/main/types";
import type { MovePick, Risk, Threat, Verdict } from "../../src/main/recommend";
import { emptyMemory, renderBattle, type BattleInput } from "../../src/main/ui/tab-battle";
import type { Assets } from "../../src/main/ui/assets";
import type { DexCompare } from "../../src/main/dex-compare";
export { CSS } from "../../src/main/ui/styles";
import { renderRewards } from "../../src/main/ui/tab-rewards";
import { renderRun } from "../../src/main/ui/tab-run";
import type { RunRecord, SpeciesDetail } from "../../src/main/types";
import { renderDex, type DexRow } from "../../src/main/ui/tab-dex";
import { renderSheet } from "../../src/main/ui/tab-dex-sheet";
import { gtsSection, setsSection, swapLines, teamSection } from "../../src/main/ui/sections";
import type { GtsOffer, GtsRow } from "../../src/main/gts";

const mv = (id: number, name: string, type: number, power = 80, category: 0 | 1 | 2 = 0): MoveSnap => ({ id, name, type, power, accuracy: 100, category, priority: 0 });
let uid = 1;
const mon = (o: Partial<MonSnap>): MonSnap => ({
  uid: uid++, name: "?", speciesId: 1, rootSpeciesId: 1, level: 50, hp: 100, maxHp: 100, hpFraction: 1, types: [0], teraType: null, terastallized: false,
  abilityName: "?", abilityIndex: 0, shiny: false, nature: null, ivs: null, stats: null, baseStats: [80, 80, 80, 80, 80, 80], statStages: [0, 0, 0, 0, 0, 0, 0],
  moves: [], revealedMoveIds: [], iconKey: "", iconFrame: "", catchable: true, catchRate: 45, ...o,
});
const verdict = (o: Partial<Verdict>): Verdict => ({ range: [40, 48], koNow: null, hit: 1, koRoll: 0, mine: [3, 3], theirs: 3, theirsEstimated: false, win: 0.8, race: "win", shieldAt: null, allHits: null, lost: 0, para: false, ...o });

const assets = { icon: () => "", typeBadge: () => "", item: () => "", windowImage: () => "", windowColors: () => ({ edge: "#C73625", inner: "#7A3033", center: "#362D3E" }) } as unknown as Assets;
const cmp = (reasons: string[]): DexCompare => ({ reasons, perfectIvs: [], newSpecies: false, newShiny: false, nature: null, ability: { name: "Sand Rush", isNew: true }, passive: { unlocked: false, candies: 12 } });

function base(b: BattleSnap, picks: MovePick[], extra: Partial<BattleInput> = {}): BattleInput {
  return { battle: b, picks, risks: [], dex: new Map(), dexIvs: new Map(), hidden: "off", assets, effectiveness: () => 1, prev: emptyMemory(), ...extra };
}

export function scenes(): Record<string, string> {
  // Simples: um inimigo, ataque claro.
  const zard = mon({ name: "Charizard", level: 52, types: [9, 2], hpFraction: 0.8, moves: [mv(1, "Flamethrower", 9, 90, 1), mv(2, "Air Slash", 2, 75, 1), mv(3, "Dragon Claw", 15), mv(4, "Roost", 2, 0, 2)] });
  const blast = mon({ name: "Blastoise", level: 50, types: [10] });
  const cop = mon({ name: "Copperajah", level: 58, types: [8], abilityName: "Sheer Force", moves: [mv(9, "High Horsepower", 4, 95), mv(10, "Iron Head", 8)], rarity: 2, rarityPct: 4.2 });
  const single: BattleSnap = { wave: 34, modeId: 0, weather: 2, fieldTurns: { weather: 3, terrain: 0, tags: [{ tag: "REFLECT", side: 1, turns: 3 }] }, player: [zard], enemy: [cop], bench: [blast] };
  const singlePicks: MovePick[] = [{ attackerUid: zard.uid, moveName: "Flamethrower", targetUid: cop.uid, targetName: "Copperajah", effectiveness: 2, damagePct: 52, kos: false, actsFirst: true, variable: false, koChance: 0, turns: 2, verdict: verdict({ range: [48, 56], mine: [2, 2], theirs: 3, win: 0.82 }) }];
  const threats: Threat[] = [{ foeUid: cop.uid, moveName: "High Horsepower", type: 4, estimated: false, targetUid: zard.uid, pct: 43, chance: 0.7, tank: { uid: blast.uid, name: "Blastoise", pct: 18 } }];
  const risks: Risk[] = [{ uid: zard.uid, byType: { type: 4, mult: 2 }, byMove: { name: "High Horsepower", mult: 2, pct: 43, type: 4 }, total: null }];

  // Dupla: um inimigo para capturar, outro para derrubar.
  const dialga = mon({ name: "Dialga", level: 60, types: [8, 15], hpFraction: 0.58, statusEffect: 0, moves: [mv(20, "Aura Sphere", 1), mv(21, "Earth Power", 4, 90, 1)] });
  const zard2 = mon({ ...zard, uid: uid++ });
  const ex = mon({ name: "Excadrill", level: 51, types: [4, 8], hpFraction: 0.67, abilityName: "Sand Rush", catchable: false, catchLater: true, moves: [mv(30, "Rock Slide", 5, 75)], rarity: 3, rarityPct: 1.4 });
  const cop2 = mon({ ...cop, uid: uid++ });
  const duo: BattleSnap = { wave: 41, modeId: 0, weather: 3, fieldTurns: { weather: 2, terrain: 0, tags: [{ tag: "TAILWIND", side: 1, turns: 2 }] }, player: [zard2, dialga], enemy: [ex, cop2], bench: [blast] };
  const duoPicks: MovePick[] = [
    { attackerUid: zard2.uid, moveName: "Flamethrower", targetUid: cop2.uid, targetName: "Copperajah", effectiveness: 2, damagePct: 52, kos: false, actsFirst: true, variable: false, koChance: 0, turns: 2, verdict: verdict({ range: [48, 56], mine: [2, 2], theirs: 3, win: 0.82 }) },
    { attackerUid: dialga.uid, catchStep: { step: "weaken", moveName: "Aura Sphere", targetUid: ex.uid, targetName: "Excadrill", leave: [22, 31], koChance: 0, tip: "Tira sem nocautear", ball: 2, seq: "↓ → ●", planPct: 0.54 } },
  ];
  const duoThreats: Threat[] = [
    { foeUid: ex.uid, moveName: "Rock Slide", type: 5, estimated: false, targetUid: zard2.uid, pct: 27, tank: null },
    { foeUid: cop2.uid, moveName: "High Horsepower", type: 4, estimated: false, targetUid: dialga.uid, pct: 43, tank: { uid: blast.uid, name: "Blastoise", pct: 18 } },
  ];
  const catchCtx = { balls: [10, 5, 3, 0, 0], dexCount: 400 };

  // Troca: o ativo perde a corrida.
  const pika = mon({ name: "Pikachu", level: 40, types: [12], hpFraction: 0.35, moves: [mv(40, "Thunderbolt", 12, 90, 1)] });
  const gar = mon({ name: "Garchomp", level: 55, types: [15, 4], moves: [mv(41, "Earthquake", 4, 100)] });
  const sw: BattleSnap = { wave: 50, modeId: 0, weather: null, trainerLeft: { alive: 2, total: 4 }, player: [pika], enemy: [gar], bench: [blast] };
  const swPicks: MovePick[] = [{ attackerUid: pika.uid, moveName: "Thunderbolt", targetUid: gar.uid, targetName: "Garchomp", effectiveness: 0, damagePct: 0, kos: false, actsFirst: true, variable: false, koChance: 0, turns: 99, verdict: verdict({ range: [0, 0], mine: null, theirs: 1, win: 0, race: "lose" }),
    switch: { kind: "race", uid: blast.uid, name: "Blastoise", moveName: "Ice Beam", targetName: "Garchomp", turns: 2, now: 99, win: 0.71, nowWin: 0, takes: 34, mineTakes: 100, survives: 1, lost: 34, nowLost: 100 } }];

  const rewards = renderRewards([
    { name: "Leftovers", score: 78, reason: "Cura 1/16 por turno no seu ativo. Boa para o Blastoise", source: "reward", cost: 0, tier: 2 },
    { name: "Rare Candy", score: 52, reason: "Sobe 1 nível", source: "reward", cost: 0, tier: 1 },
    { name: "Poké Ball", score: 30, reason: "Você tem 10", source: "reward", cost: 0, tier: 0 },
    { name: "Hyper Potion", score: 64, reason: "Charizard está com 35%", source: "shop", cost: 1200 },
  ], [], assets, { cost: 500, money: 4200 });
  const wave = (n: number, hp: number, cap: string[] = []) => ({ wave: n, enemies: ["X"], captured: cap, reward: null, teamHpPct: [hp] });
  const cur: RunRecord = { id: "a", startedAt: "2026-12-08T18:00:00Z", modeId: 0, endedAt: null, reachedWave: 34, defeat: null,
    waves: Array.from({ length: 34 }, (_, i) => wave(i + 1, [90, 70, 40, 15][i % 4], i === 9 ? ["Excadrill"] : i === 21 ? ["Dialga"] : [])),
    kos: { Charizard: 21, Dialga: 9, Blastoise: 6 }, faints: { Blastoise: 1 }, throws: [{ chance: 0.5, caught: true }, { chance: 0.3, caught: false }, { chance: 0.6, caught: true }] };
  const past: RunRecord[] = [{ ...cur, id: "b", startedAt: "2026-12-06T20:00:00Z", reachedWave: 27, endedAt: "x", defeat: { enemy: "Garchomp", move: "Earthquake" }, waves: cur.waves.slice(0, 27) }];
  const row = (speciesId: number, name: string, types: number[], caught: boolean, o: Partial<DexRow> = {}): DexRow => ({ speciesId, name, types, cost: 3,
    ivs: caught ? [31, 20, 25, 31, 12, 28] : [0, 0, 0, 0, 0, 0], natureAttr: 0n, caughtAttr: caught ? 129n : 0n, caughtCount: caught ? 3 : 0, abilityAttr: 1, passiveAttr: 0, candyCount: caught ? 34 : 0, ...o });
  const rows: DexRow[] = [row(1, "Bulbasaur", [11, 3], true, { pokerus: true }), row(4, "Charmander", [9], true, { caughtAttr: 131n, candyCount: 80 }), row(7, "Squirtle", [10], true, { hunted: true }),
    row(25, "Pikachu", [12], true, { passiveAttr: 1 }), row(63, "Abra", [13], false), row(66, "Machop", [1], true), row(74, "Geodude", [5, 4], false), row(92, "Gastly", [7, 3], true), row(147, "Dratini", [15], false, { hunted: true }), row(246, "Larvitar", [5, 4], true)];
  const sp: SpeciesDetail = { rootId: 147, name: "Dratini", iconKey: "", iconFrame: "", types: [15], line: [{ id: 147, name: "Dratini" }, { id: 148, name: "Dragonair" }, { id: 149, name: "Dragonite" }],
    forms: [], malePercent: 50, hasAbility2: false, hasHidden: true, variants: [true, true, true], caughtAttr: 129n, natureAttr: 0n, ivs: [20, 31, 12, 25, 18, 31], abilityAttr: 1, passiveAttr: 0, eggMoves: 1, valueReduction: 0, candyCount: 22, cost: 4 };
  const sheet = renderSheet(sp, [{ group: "a", label: "x", done: true }, { group: "a", label: "y", done: false }], [
    { biome: 8, forms: [], pWild: 0.034, pBoss: 0, pPass: 0.21 }, { biome: 14, forms: [], pWild: 0.012, pBoss: 0.05, pPass: 0.09 }], [], assets, true);
  const off = (name: string, delta: number, iv: number, o: Partial<GtsOffer> = {}): GtsOffer => ({ mon: mon({ name, nature: 3 }), score: delta, best: false, finalName: name, finalBst: 500 + delta, ivSum: iv, fit: null, strongFit: false, reasons: [], natureVerdict: null, ...o });
  const grow = (name: string, offers: GtsOffer[], keep = false): GtsRow => ({ mine: mon({ name }), mineBst: 500, offers, keep });
  const gts = gtsSection([
    grow("Dialga", [off("Pawniard", -195, 115), off("Bidoof", -270, 83), off("Zigzagoon", -296, 62)], true),
    grow("Duraludon", [off("Hatenna", -120, 89, { reasons: ["Espécie nova"], natureVerdict: "ruim" }), off("Combee", -60, 115, { strongFit: true }), off("Rufflet", -115, 110)]),
    grow("Espeon", [off("Charcadet", -45, 94, { best: true, reasons: ["Espécie nova"], strongFit: true }), off("Stantler", -25, 106), off("Zeraora", -50, 95, { reasons: ["Habilidade nova"] })]),
    grow("Eternatus", [off("Zeraora", 43, 105, { strongFit: true }), off("Ivysaur", 40, 96), off("Zeraora", -35, 126, { mon: mon({ name: "Zeraora", shiny: true }) })]),
    grow("Hariyama", [off("Fletchinder", 31, 76, { reasons: ["Espécie nova"] }), off("Scraggy", -34, 83), off("Roserade", 9, 92, { reasons: ["Espécie nova"] })]),
  ], assets);
  const up = { out: mon({ name: "Raticate" }), gain: 2.1, why: { bst: [600, 413] as [number, number], iv: [140, 92] as [number, number], covers: [15], loses: [], fixes: [12], adds: [], outNoStab: true, outFewMoves: false } };
  const im = (name: string, source: "level" | "egg" | "tm" = "level") => ({ id: 0, name, type: 0, power: 80, accuracy: 100, category: 0 as const, priority: 0, source });
  const swp = (out: string, inn: string, why: string, whyOut: string, gain: number, source?: "level" | "egg" | "tm") => ({ out: im(out), in: im(inn, source), why, whyOut, gain });
  const set = (uid: number, name: string, swaps: ReturnType<typeof swp>[]) => ({ uid, name, iconKey: "", iconFrame: "", now: 60, score: 70, moves: swaps.map((x) => ({ move: x.in, isNew: true, why: x.why })), swaps });
  const sets = setsSection({ pending: 1, list: [
    set(1, "Venusaur", [swp("Razor Leaf", "Giga Drain", "cura 50% do dano", "repete o tipo Planta", 18), swp("Leech Seed", "Sappy Seed", "tira HP por turno e cura você", "ajuda menos que um golpe melhor", 4, "egg")]),
    set(2, "Skeledirge", [swp("Flamethrower", "Torch Song", "sobe SpA ao bater", "repete o tipo Fogo", 3)]),
  ] }, assets);
  const team = teamSection({ shared: [{ type: 12, weak: ["Gyarados", "Pelipper", "Corviknight"], resist: 0 }], uncovered: [15, 7], suggest: [{ type: 16, covers: [7] }] }, assets, true, [],
    [{ rootId: 147, name: "Dratini", iconKey: "", iconFrame: "", stage: "Dragonite", types: [15, 2], biome: null, tier: 2, covers: [15], resists: [12], score: 2, swap: up },
     { rootId: 246, name: "Larvitar", iconKey: "", iconFrame: "", stage: "Tyranitar", types: [5, 16], biome: 8, tier: 3, covers: [7], resists: [], score: 1.4, swap: { ...up, why: { ...up.why, bst: [600, 413] as [number, number], iv: null, covers: [7], fixes: [] } } }]);
  return {
    team, gts,
    dex: renderDex(rows, "all", "", 0, "dex", assets, [{ hatchWaves: 3, speciesId: 147, tier: 2 }]), sheet,
    rewards, run: renderRun(cur, past, assets), sets: renderRun(cur, past, assets, sets),
    single: renderBattle(base(single, singlePicks, { threats, risks, dex: new Map([[cop.uid, cmp(["Habilidade nova"])]]) })).html,
    duo: renderBattle(base(duo, duoPicks, { threats: duoThreats, catchCtx, teamFit: new Map([[ex.uid, `No lugar de ${up.out.name} | ${swapLines(up).slice(1).join("\n")}`]]), dex: new Map([[cop2.uid, cmp(["Espécie nova"])]]), keep: new Set([ex.uid]) })).html,
    switch: renderBattle(base(sw, swPicks, { threats: [{ foeUid: gar.uid, moveName: "Earthquake", type: 4, estimated: false, targetUid: pika.uid, pct: 100, tank: { uid: blast.uid, name: "Blastoise", pct: 34 } }] })).html,
  };
}
