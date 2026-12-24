// Estados de batalha falsos para capturar o painel fora do jogo (Playwright).
import { TYPE_LABELS } from "../../src/main/ui/text";
import { ME, adviseEncounter } from "../../src/main/encounter";
import { tx } from "../../src/main/i18n";
import type { BattleSnap, MonSnap, MoveSnap } from "../../src/main/types";
import type { MovePick, Risk, Threat, Verdict } from "../../src/main/recommend";
import { emptyMemory, renderBattle, type BattleInput } from "../../src/main/ui/tab-battle";
import type { Assets } from "../../src/main/ui/assets";
import type { DexCompare } from "../../src/main/dex-compare";
import type { CatchPick } from "../../src/main/catch-suggest";
import { upcomingFights } from "../../src/main/fights";
export { CSS } from "../../src/main/ui/styles";
import { renderRewards } from "../../src/main/ui/tab-rewards";
import { renderRun } from "../../src/main/ui/tab-run";
import type { RunRecord, SpeciesDetail } from "../../src/main/types";
import { renderDex, type DexRow } from "../../src/main/ui/tab-dex";
import { renderSheet } from "../../src/main/ui/tab-dex-sheet";
import { recommend } from "../../src/main/recommend";
import { adviseLearn } from "../../src/main/learn";
import { earnedSection, goalsSection, type GoalRow } from "../../src/main/ui/goals";
import { accuracySection, fightsSection, encounterSection, gtsSection, learnSection, runTodos, setsSection, swapLines, teamSection, terasSection, todoSection } from "../../src/main/ui/sections";
import type { GtsOffer, GtsRow } from "../../src/main/gts";

const mv = (id: number, name: string, type: number, power = 80, category: 0 | 1 | 2 = 0): MoveSnap => ({ id, name, type, power, accuracy: 100, category, priority: 0 });
let uid = 1;
const mon = (o: Partial<MonSnap>): MonSnap => ({
  uid: uid++, name: "?", speciesId: 1, rootSpeciesId: 1, level: 50, hp: 100, maxHp: 100, hpFraction: 1, types: [0], teraType: null, terastallized: false,
  abilityName: "?", abilityIndex: 0, shiny: false, nature: null, ivs: null, stats: null, baseStats: [80, 80, 80, 80, 80, 80], statStages: [0, 0, 0, 0, 0, 0, 0],
  moves: [], revealedMoveIds: [], iconKey: o.name ?? "", iconFrame: "", catchable: true, catchRate: 45, ...o,
});
const verdict = (o: Partial<Verdict>): Verdict => ({ range: [40, 48], koNow: null, hit: 1, koRoll: 0, mine: [3, 3], theirs: 3, theirsEstimated: false, win: 0.8, race: "win", shieldAt: null, allHits: null, lost: 0, para: false, ...o });

const IDS: Record<string, number> = { Charizard: 6, Blastoise: 9, Copperajah: 879, Dialga: 483, Excadrill: 530, Pikachu: 25, Garchomp: 445, Venusaur: 3, Skeledirge: 911, Gyarados: 130, Raticate: 20, Dratini: 147, Larvitar: 246,
  Zeraora: 807, Ivysaur: 2, Hariyama: 297, Fletchinder: 662, Espeon: 196, Charcadet: 935, Eternatus: 890, Duraludon: 884, Skarmory: 227, Meowth: 52, Lillipup: 506, Blipbug: 824, Charmander: 4, Dragonair: 148, Dragonite: 149,
  Bulbasaur: 1, Squirtle: 7, Abra: 63, Machop: 66, Geodude: 74, Gastly: 92, Poliwag: 60, Poliwhirl: 61, Poliwrath: 62, Politoed: 186 };
// Só na prévia: o painel de verdade usa os ícones que o jogo já carregou.
const iconUrl = (k: string) => (IDS[k] ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${IDS[k]}.png` : "");
const assets = { icon: iconUrl, typeBadge: () => "", item: () => "", windowImage: () => "", windowColors: () => ({ edge: "#C73625", inner: "#7A3033", center: "#362D3E" }) } as unknown as Assets;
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
    { attackerUid: dialga.uid, catchStep: { step: "weaken", moveName: "Aura Sphere", targetUid: ex.uid, targetName: "Excadrill", leave: [22, 31], koChance: 0, tip: "Weakens without a knockout", ball: 2, seq: "↓ → ●", planPct: 0.54 } },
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
    { name: "Leftovers", score: 78, reason: "Give it to Charizard: recovers HP every turn, and benefits the most.", source: "reward", cost: 0, tier: 2 },
    { name: "Rare Candy", score: 52, reason: tx("Sobe 1 nível."), source: "reward", cost: 0, tier: 1 },
    { name: "Poké Ball", score: 30, reason: tx`Você tem ${10} ${tx("bolas")}.`, source: "reward", cost: 0, tier: 0 },
    { name: "Hyper Potion", score: 64, reason: tx`Cura ${"Charizard"}, que está com ${35}% de HP.`, source: "shop", cost: 1200 },
  ], assets, { cost: 500, money: 4200 });
  const wave = (n: number, hp: number, cap: string[] = []) => ({ wave: n, enemies: ["X"], captured: cap, reward: null, teamHpPct: [hp] });
  const cur: RunRecord = { id: "a", startedAt: "2026-12-08T18:00:00Z", modeId: 0, endedAt: null, reachedWave: 34, defeat: null,
    waves: Array.from({ length: 34 }, (_, i) => wave(i + 1, [90, 70, 40, 15][i % 4], i === 9 ? ["Excadrill"] : i === 21 ? ["Dialga"] : [])),
    kos: { Charizard: 21, Dialga: 9, Blastoise: 6 }, faints: { Blastoise: 1 }, throws: [{ chance: 0.5, caught: true }, { chance: 0.3, caught: false }, { chance: 0.6, caught: true }] };
  const past: RunRecord[] = [{ ...cur, id: "b", startedAt: "2026-12-06T20:00:00Z", reachedWave: 27, endedAt: "x", defeat: { enemy: "Garchomp", move: "Earthquake" }, waves: cur.waves.slice(0, 27) }];
  const row = (speciesId: number, name: string, types: number[], caught: boolean, o: Partial<DexRow> = {}): DexRow => ({ speciesId, name, types, cost: 3, iconKey: name, iconFrame: "",
    ivs: caught ? [31, 20, 25, 31, 12, 28] : [0, 0, 0, 0, 0, 0], natureAttr: 0n, caughtAttr: caught ? 129n : 0n, caughtCount: caught ? 3 : 0, abilityAttr: 1, passiveAttr: 0, candyCount: caught ? 34 : 0, ...o });
  const rows: DexRow[] = [row(1, "Bulbasaur", [11, 3], true, { pokerus: true }), row(4, "Charmander", [9], true, { ivs: [31, 31, 31, 31, 31, 31], caughtAttr: 131n, candyCount: 80 }), row(7, "Squirtle", [10], true, { hunted: true }),
    row(25, "Pikachu", [12], true, { ivs: [31, 28, 30, 31, 27, 31], passiveAttr: 1 }), row(63, "Abra", [13], false), row(66, "Machop", [1], true, { ivs: [14, 22, 9, 17, 20, 13] }), row(74, "Geodude", [5, 4], false), row(92, "Gastly", [7, 3], true, { ivs: [20, 25, 18, 22, 19, 16] }), row(147, "Dratini", [15], false, { hunted: true }), row(246, "Larvitar", [5, 4], true)];
  const sp: SpeciesDetail = { rootId: 60, name: "Poliwag", iconKey: "Poliwag", iconFrame: "", types: [10], line: [{ id: 60, name: "Poliwag", from: null, caught: true, iconKey: "Poliwag" }, { id: 61, name: "Poliwhirl", from: 60, level: 25, caught: true, iconKey: "Poliwhirl" }, { id: 62, name: "Poliwrath", from: 61, level: 1, how: "Using a Water Stone", caught: false, iconKey: "Poliwrath" }, { id: 186, name: "Politoed", from: 61, level: 1, how: "Using a Linking Cord", caught: true, iconKey: "Politoed" }],
    forms: [], malePercent: 50, hasAbility2: false, hasHidden: true, variants: [true, true, true], caughtAttr: 129n, natureAttr: 0n, ivs: [20, 31, 12, 25, 18, 31], abilityAttr: 1, passiveAttr: 0, eggMoves: 1, valueReduction: 0, candyCount: 22, cost: 4, candyEggs: { shiny: 17, variant: 4, missing: true } };
  const sheet = renderSheet(sp, [{ group: "a", label: "x", done: true }, { group: "a", label: "y", done: false }], [
    { biome: 8, forms: [], pWild: 0.034, pBoss: 0, pPass: 0.21 }, { biome: 14, forms: [], pWild: 0.012, pBoss: 0.05, pPass: 0.09 }], [], assets, true);
  const off = (name: string, delta: number, iv: number, o: Partial<GtsOffer> = {}): GtsOffer => ({ mon: mon({ name, nature: 3 }), score: delta, best: false, finalName: name, finalBst: 500 + delta, ivSum: iv, fit: null, strongFit: false, reasons: [], natureVerdict: null, ...o });
  const grow = (name: string, offers: GtsOffer[], keep = false): GtsRow => ({ mine: mon({ name }), mineBst: 500, offers, keep });
  const gts = gtsSection([
    grow("Dialga", [off("Pawniard", -195, 115), off("Bidoof", -270, 83), off("Zigzagoon", -296, 62)], true),
    grow("Duraludon", [off("Hatenna", -120, 89, { reasons: [tx("Espécie nova")], natureVerdict: "ruim" }), off("Combee", -60, 115, { strongFit: true }), off("Rufflet", -115, 110)]),
    grow("Espeon", [off("Charcadet", -45, 94, { best: true, reasons: [tx("Espécie nova")], strongFit: true }), off("Stantler", -25, 106), off("Zeraora", -50, 95, { reasons: [tx("Shiny novo")] })]),
    grow("Eternatus", [off("Zeraora", 43, 105, { strongFit: true }), off("Ivysaur", 40, 96), off("Zeraora", -35, 126, { mon: mon({ name: "Zeraora", shiny: true }) })]),
    grow("Hariyama", [off("Fletchinder", 31, 76, { reasons: [tx("Espécie nova")] }), off("Scraggy", -34, 83), off("Roserade", 9, 92, { reasons: [tx("Espécie nova")] })]),
  ], assets);
  const up = { out: mon({ name: "Raticate" }), gain: 2.1, why: { bst: [600, 413] as [number, number], iv: [140, 92] as [number, number], covers: [15], loses: [], fixes: [12], adds: [], outNoStab: true, outFewMoves: false } };
  const im = (name: string, source: "level" | "egg" | "tm" = "level") => ({ id: 0, name, type: 0, power: 80, accuracy: 100, category: 0 as const, priority: 0, source });
  const swp = (out: string, inn: string, why: string, whyOut: string, gain: number, source?: "level" | "egg" | "tm") => ({ out: im(out), in: im(inn, source), why, whyOut, gain });
  const set = (uid: number, name: string, swaps: ReturnType<typeof swp>[]) => ({ uid, name, iconKey: name, iconFrame: "", now: 60, score: 70, moves: swaps.map((x) => ({ move: x.in, isNew: true, why: x.why })), swaps });
  const setList = [
    set(1, "Venusaur", [swp("Razor Leaf", "Giga Drain", tx`cura ${50}% do dano`, tx`repete o tipo ${TYPE_LABELS[11]}`, 18), swp("Leech Seed", "Sappy Seed", tx("tira HP por turno e cura você"), tx("ajuda menos que um golpe melhor"), 4, "egg")]),
    set(2, "Skeledirge", [swp("Flamethrower", "Torch Song", "sobe SpA ao bater", "repete o tipo Fogo", 3)]),
  ];
  const sets = setsSection({ pending: 1, list: setList }, assets);
  const gyara = mon({ name: "Gyarados" });
  const crew = [zard, dialga, blast, mon({ name: "Venusaur" }), gyara, mon({ name: "Raticate" })];
  const picks: CatchPick[] = [
    { rootId: 147, name: "Dratini", iconKey: "Dratini", iconFrame: "", stage: "Dragonite", types: [15, 2], biome: null, tier: 2, covers: [15], resists: [12], score: 2, swap: up },
     { rootId: 246, name: "Larvitar", iconKey: "Larvitar", iconFrame: "", stage: "Tyranitar", types: [5, 16], biome: 8, tier: 3, covers: [7], resists: [], score: 1.4, swap: { ...up, why: { ...up.why, bst: [600, 413] as [number, number], iv: null, covers: [7], fixes: [] } } }];
  const team = teamSection({ shared: [{ type: 12, weak: ["Gyarados", "Pelipper", "Corviknight"], resist: 0 }], uncovered: [15, 7], suggest: [{ type: 16, covers: [7] }] }, assets, { party: crew, kos: cur.kos, faints: cur.faints, warns: new Map([[gyara.uid, [`Toxic Orb: ${tx("Só machuca: sem Guts ou habilidade parecida")}`]]]), catches: picks });
  const squad = [mon({ ...zard, level: 150 }), mon({ ...blast, level: 150, moves: [mv(40, "Surf", 10, 90, 1), mv(41, "Ice Beam", 14, 90, 1)] }), mon({ name: "Garchomp", level: 150, types: [15, 4], baseStats: [108, 130, 95, 80, 85, 102], moves: [mv(42, "Earthquake", 4, 100), mv(43, "Outrage", 15, 120)] })];
  const fights = fightsSection([...upcomingFights(squad, 130, 0, { trainers: {}, rival: [257, 398] }), ...upcomingFights(squad, 181, 0, { trainers: {}, rival: [257, 398, 445] }, true)], assets);
  // Começo de run: golpe de vários acertos que pode errar e nocaute certo antes do inimigo agir.
  const skar = mon({ name: "Skarmory", level: 8, types: [8, 2] }), meow = mon({ name: "Meowth", level: 8 }), char = mon({ name: "Charmander", types: [9] });
  const lil = mon({ name: "Lillipup", level: 6, hp: 23, maxHp: 23, nature: 0, abilityName: "Pickup", teraType: 0, catchable: false, catchLater: true, rarity: 0, rarityPct: 3.7, moves: [mv(50, "Tackle", 0, 40)] });
  const blip = mon({ name: "Blipbug", level: 6, types: [6], hp: 4, maxHp: 20, hpFraction: 0.2, nature: 0, abilityName: "Swarm", teraType: 6, rarity: 0, rarityPct: 3.7, moves: [mv(51, "Struggle Bug", 6, 50, 1)] });
  const early: BattleSnap = { wave: 4, modeId: 0, weather: null, player: [skar, meow], enemy: [lil, blip], bench: [char] };
  const earlyPicks: MovePick[] = [
    { attackerUid: skar.uid, moveName: "Fury Attack", targetUid: lil.uid, targetName: "Lillipup", effectiveness: 1, damagePct: 37, kos: false, actsFirst: false, variable: false, koChance: 0, turns: 3, hits: 3.1, verdict: verdict({ range: [34, 40], mine: [2, 4], theirs: 20, hit: 0.85 }) },
    { attackerUid: meow.uid, moveName: "Fake Out", targetUid: blip.uid, targetName: "Blipbug", effectiveness: 1, damagePct: 100, kos: true, actsFirst: true, variable: false, koChance: 1, turns: 1, verdict: verdict({ range: [100, 100], koNow: "always", mine: [1, 1], theirs: 5 }) },
  ];
  const earlyThreats: Threat[] = [
    { foeUid: lil.uid, moveName: "Tackle", type: 0, estimated: false, targetUid: meow.uid, pct: 23, tank: null },
    { foeUid: blip.uid, moveName: "Struggle Bug", type: 6, estimated: false, targetUid: meow.uid, pct: 19, tank: { uid: char.uid, name: "Charmander", pct: 14 } },
  ];

  const parts = { now: todoSection(runTodos(assets, setList, [{ mon: gyara, item: "Toxic Orb", warn: tx("Só machuca: sem Guts ou habilidade parecida") }], picks)) + fightsSection(upcomingFights(squad, 130, 0, { trainers: {}, rival: [257, 398] }).concat(upcomingFights(squad, 181, 0).slice(0, 1)), assets) + team, more: sets };
  const bar = (html: string, cls = "") => `<style>.rc>.top{display:none}</style><div class="MINI ${cls}">${html}</div>`;
  const duoOut = renderBattle(base(duo, duoPicks, { threats: duoThreats, catchCtx })).mini;
  const planPicks: MovePick[] = [
    { ...(duoPicks[0] as Extract<MovePick, { verdict: Verdict }>), moveName: "Earthquake", ally: { uid: dialga.uid, name: "Dialga", pct: 31, ko: 0, frac: 0.4 } },
    { ...(duoPicks[0] as Extract<MovePick, { verdict: Verdict }>), attackerUid: dialga.uid, moveName: "Dragon Claw", plan: { moveName: "Bulk Up", kind: "boost", text: "+1 Atk/Def → Dragon Claw", tip: "x", main: true, effect: "+1 Atk/Def", next: "Dragon Claw", win: 0.84, nowWin: 0.41 } },
  ];
  // Golpe novo: um caso comum e um em que a evolução exige o golpe.
  const st = (id: number, name: string, type: number) => ({ ...mv(id, name, type, -1, 2), foeStages: [{ stats: [1], stages: -1, chance: 100 }] });
  const partner = mon({ name: "Pikachu", level: 12, types: [12], baseStats: [45, 80, 50, 75, 60, 120], moves: [{ ...mv(733, "Sizzly Slide", 9, 60), effect: { chance: 100, status: 6 } }, st(45, "Growl", 0), mv(10, "Scratch", 0, 40), { ...mv(364, "Feint", 0, 30), priority: 2 }] });
  const clob = mon({ name: "Clobbopus", level: 30, types: [1], baseStats: [50, 68, 60, 50, 50, 32], evoNeeds: [{ move: 269, into: "Grapploct", level: 35 }], moves: [mv(280, "Brick Break", 1, 75), mv(127, "Waterfall", 10, 80), mv(34, "Body Slam", 0, 85), st(43, "Leer", 0)] });
  const learn = learnSection(adviseLearn(partner, { ...mv(252, "Fake Out", 0, 40), priority: 3, cond: "first", effect: { chance: 100, flinch: true } } as MoveSnap, [])) + learnSection(adviseLearn(clob, mv(269, "Taunt", 16, -1, 2), []));
  // Dupla: o parceiro derruba o alvo antes. Captura: quem joga a bola corre risco de cair.
  const spent = renderBattle(base({ ...duo, enemy: [duo.enemy[0]] }, recommend({ ...duo, enemy: [{ ...duo.enemy[0], hp: 1, hpFraction: 0.01, boss: null }] }, () => 60, () => 1))).html;
  const risky = mon({ name: "Snorlax", types: [0], catchable: true, catchRate: 25, moves: [mv(34, "Body Slam", 0, 85)] });
  const riskB = { ...duo, player: [duo.player[0]], enemy: [risky], bench: [] };
  const risk = renderBattle(base(riskB, recommend(riskB, (a) => (a.uid === risky.uid ? 70 : 30), () => 1, new Set([risky.uid]), { balls: [10, 5, 2, 0, 0], dexCount: 100, value: { [risky.uid]: 30 } }))).html;
  const session = encounterSection(adviseEncounter({ type: ME.TRAINING_SESSION, options: [0, 1, 2, 3].map(() => ({ ok: true, cost: null })) },
    [["Charizard", 3, [78, 84, 78, 109, 85, 100]], ["Garchomp", 15, [108, 130, 95, 80, 85, 102]], ["Blastoise", 0, [79, 83, 100, 85, 105, 78]]].map(([name, nature, baseStats]) => mon({ name, nature, baseStats } as Partial<MonSnap>)), 0, 9));
  const face = (name: string) => ({ name, icon: assets.icon(name, "") });
  const goal = (id: number, name: string, kind: GoalRow["goal"]["kind"], have: number, need: number, o: Partial<GoalRow> = {}): GoalRow => ({ ...face(name), goal: { id, kind }, have, need, done: false, run: 0, inTeam: false, classic: true, cost: 3, red: 0, here: false, best: null, ...o });
  const goals = goalsSection([goal(4, "Charmander", "cost", 30, 30, { run: 4 }), goal(147, "Dratini", "passive", 27, 40, { run: 6, inTeam: true, here: true }), goal(246, "Larvitar", "egg", 5, 12, { best: 8 })]);
  const species: Record<number, string> = { 4: "Charmander", 7: "Squirtle", 92: "Gastly", 147: "Dratini", 246: "Larvitar", 60: "Poliwag" };
  const earned = earnedSection({ 147: { candy: 6, eggs: 1 }, 4: { candy: 4 }, 92: { candy: 3, shiny: 1 }, 246: { candy: 2, fresh: true }, 60: { candy: 1, fresh: true }, 7: { candy: 2, hidden: true } }, tx("O que esta run rendeu"), (id) => face(species[id]));
  const teras = terasSection([{ uid: 1, name: "Venusaur", iconKey: "Venusaur", iconFrame: "", type: 11, current: 11, offense: 24, defense: [] }, { uid: 2, name: "Gyarados", iconKey: "Gyarados", iconFrame: "", type: 10, current: 2, offense: 21, defense: [12] }], assets).replace("data-shut", "open");
  return {
    goals: goals + earned, teras,
    training: session, spent, risk, learn, plan: renderBattle(base(duo, planPicks, { threats: duoThreats })).html,
    search: renderDex(rows.map((r) => (r.speciesId === 7 ? { ...r, evos: ["Wartortle", "Blastoise"] } : r)), "all", "blast", 0, "dex", assets),
    team, gts, fights, mini: bar(duoOut), minifloat: bar(duoOut, "float"),
    accuracy: accuracySection({ v: 1, mine: [64, 57, 2], theirs: [41, 27, 5], ko: [30, 21.4, 19], win: [18, 13.2, 14], foe: [35, 19.8, 22], off: [],
      cal: { ko: [[30, 21.4, 19]], win: [[18, 13.2, 14]], foe: [[35, 19.8, 22]] },
      by: { "m:Knock Off": [5, 1.6], "d:Multiscale": [4, -2.6], "j:EVIOLITE": [3, -0.6], "w:2": [6, 0.1] } },
      Array.from({ length: 26 }, (_, i) => ({ chance: 0.62, caught: i < 9, ball: i % 3 }))),
    dex: renderDex(rows, "all", "", 0, "dex", assets, [{ hatchWaves: 3, speciesId: 147, tier: 2 }], "mons", null, [], { pity: [0, 6, 41, 187], fresh: [2, 9, 4, 1], vouchers: [7, 2, 0, 1], held: 1 }),
    eggs: renderDex(rows, "all", "", 0, "dex", assets, [{ hatchWaves: 3, speciesId: 147, tier: 2 }], "eggs", null, [], { pity: [0, 6, 41, 187], fresh: [2, 9, 4, 1], vouchers: [7, 2, 0, 1], held: 1 }), sheet,
    rewards, run: renderRun(cur, past, assets, parts), sets, last: renderRun(null, past, assets),
    single: renderBattle(base(single, singlePicks, { threats, risks, dex: new Map([[cop.uid, cmp([tx("Shiny novo")])]]) })).html,
    duo: renderBattle(base(duo, duoPicks, { threats: duoThreats, catchCtx, teamFit: new Map([[ex.uid, `${tx`No lugar de ${up.out.name}`} | ${swapLines(up).slice(1).join("\n")}`]]), dex: new Map([[cop2.uid, cmp([tx("Espécie nova")])]]), keep: new Set([ex.uid]) })).html,
    early: renderBattle(base(early, earlyPicks, { threats: earlyThreats, catchCtx, hidden: "on", dex: new Map([[lil.uid, cmp(["+1 🍬 14/40"])], [blip.uid, cmp([])]]), prev: { ...emptyMemory(), open: [lil.uid] } })).html,
    // Alguém caiu: quem mandar. E a jogada trocada pela simulação à frente.
    send: renderBattle({ ...base({ ...sw, player: [], bench: [blast, zard] }, [], {}), send: [{ uid: blast.uid, v: 1, ko: 0.83, team: 0.71 }, { uid: zard.uid, v: 0.8, ko: 0.46, team: 0.62 }] }).html,
    look: renderBattle(base(single, [{ ...singlePicks[0], look: { games: 48, instead: "Roost", ko: 0.92, nowKo: 0.74, team: 0.81, nowTeam: 0.7 } } as MovePick], {})).html,
    doomed: renderBattle(base(single, [{ ...singlePicks[0], actsFirst: false, verdict: { ...(singlePicks[0] as { verdict: Verdict }).verdict, koNow: "always", race: "lose", theirs: 1, win: 0.05, shieldAt: null }, stay: { games: 48, send: "Venusaur" } } as MovePick], {})).html,
    lookswitch: renderBattle(base(sw, [{ ...swPicks[0], switch: { ...(swPicks[0] as { switch: object }).switch, kind: "sim" }, look: { games: 48, instead: "Thunderbolt", ko: 0.71, nowKo: 0.2, team: 0.66, nowTeam: 0.31 } } as MovePick], {})).html,
    switch: renderBattle(base(sw, swPicks, { threats: [{ foeUid: gar.uid, moveName: "Earthquake", type: 4, estimated: false, targetUid: pika.uid, pct: 100, tank: { uid: blast.uid, name: "Blastoise", pct: 34 } }] })).html,
  };
}
