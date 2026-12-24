// Guia da Daily: calendário fixo da run, rota de biomas, capturas e plano para o chefe final.
import { teamFit, linePower, type Fit } from "./catch-suggest";
import { sum } from "./constants";
import { typeEff, type TeamAnalysis } from "./type-chart";
import type { DailyPath, DailyWave, MonSnap, StarterInfo } from "./types";

export const DAILY_WAVES = 50, BOSS_LEVEL = 75, BOSS_BARS = 5;

/** Nível máximo do time na onda (getMaxExpLevel com as ondas somadas da Daily). */
export function dailyCap(wave: number): number {
  const m = Math.ceil(wave / 10) * 10, v = m + 30 + Math.floor(m / 5);
  return Math.ceil(((1 + v / 2 + (v / 25) ** 2) * 1.2) / 2) * 2 + 2;
}
/** O que a onda é na Daily: treinador a cada 10 a partir da 5, chefe selvagem na 10, líderes na 20, 30 e 40. */
export type DailyKind = "wild" | "trainer" | "boss" | "leader" | "final";
export const dailyKind = (w: number): DailyKind => (w === DAILY_WAVES ? "final" : w % 10 === 5 ? "trainer" : w % 10 ? "wild" : w === 10 ? "boss" : "leader");

export type DailyCatch = { wave: number; biome: number; mon: MonSnap; variant: number; caught: boolean; score: number; fit: Fit | null; hitsBoss: boolean; resistsBoss: boolean };
export type DailyDanger = { wave: number; types: number[]; hurt: string[] };
export type DailyLeg = { path: DailyPath; catches: DailyCatch[]; dangers: DailyDanger[]; score: number; total: number; options: { biome: number; total: number; best: boolean }[] };
export type BossPlan = { wave: DailyWave; weak: number[]; ready: string[]; exposed: string[]; attacks: number[] };
export type DailyPlan = { legs: DailyLeg[]; boss: BossPlan | null };

const hitTypes = (m: MonSnap): number[] => [...new Set(m.moves.filter((x) => x.category !== 2 && (x.power > 0 || x.variable)).map((x) => x.type))];

/** Chefe final contra o time: o que o acerta forte, quem já tem isso e quem apanha dele. */
export function bossPlan(w: DailyWave | undefined, party: MonSnap[]): BossPlan | null {
  const b = w?.mons[0]?.mon;
  if (!w || !b) return null;
  const weak = Array.from({ length: 18 }, (_, t) => t).filter((t) => typeEff(t, b.types) > 1).sort((x, y) => typeEff(y, b.types) - typeEff(x, b.types));
  const attacks = hitTypes(b);
  return { wave: w, weak, attacks, ready: party.filter((m) => hitTypes(m).some((t) => weak.includes(t))).map((m) => m.name), exposed: party.filter((m) => attacks.some((t) => typeEff(t, m.types) > 1)).map((m) => m.name) };
}

/** Melhor rota: soma o que dá para capturar de útil e desconta as lutas em que o time apanha. A troca de bioma escolhe o maior total daqui até o fim. */
export function planDaily(paths: DailyPath[], party: MonSnap[], team: TeamAnalysis | null, lines: StarterInfo[] | null, wave: number): DailyPlan {
  const last = paths.find((p) => p.to === DAILY_WAVES)?.waves.find((w) => w.wave === DAILY_WAVES), boss = bossPlan(last, party);
  const base = party.length ? Math.min(...party.map((m) => linePower(m, lines))) : 4;
  const key = (from: number, biome: number) => `${from}:${biome}`, at = new Map(paths.map((p) => [key(p.from, p.biome), p])), done = new Map<string, DailyLeg>();
  const legOf = (p: DailyPath): DailyLeg => {
    const k = key(p.from, p.biome), had = done.get(k);
    if (had) return had;
    const seen = new Map<number, DailyCatch>(), dangers: DailyDanger[] = [];
    for (const w of p.waves) {
      if (w.wave <= wave || w.wave === DAILY_WAVES) continue;
      if (w.trainer !== null) {
        const types = [...new Set(w.mons.flatMap((x) => hitTypes(x.mon)))].filter((t) => party.filter((m) => typeEff(t, m.types) > 1).length * 2 >= Math.max(2, party.length));
        if (types.length) dangers.push({ wave: w.wave, types, hurt: party.filter((m) => types.some((t) => typeEff(t, m.types) > 1)).map((m) => m.name) });
        continue;
      }
      for (const x of w.mons) {
        const m = x.mon;
        if (party.some((q) => q.rootSpeciesId === m.rootSpeciesId)) continue;
        const fit = team && lines ? teamFit(m.speciesId, party, team, lines) : null, hitsBoss = !!boss && m.types.some((t) => boss.weak.includes(t));
        const resistsBoss = !!boss && boss.attacks.length > 0 && boss.attacks.every((t) => typeEff(t, m.types) <= 1) && boss.attacks.some((t) => typeEff(t, m.types) < 1);
        const gain = linePower(m, lines) - (party.length < 6 ? Math.min(base, 4.2) : base) + (fit ? fit.fit * 0.25 : 0) + (hitsBoss ? 0.8 : 0) + (resistsBoss ? 0.6 : 0) + (m.ivs ? (sum(m.ivs) / 186 - 0.5) * 0.6 : 0);
        // Quem entra cedo ajuda por mais tempo; espécie difícil de capturar vale um pouco menos.
        const score = gain * (1 - w.wave / 80) * (0.6 + 0.4 * Math.min(1, (m.catchRate ?? 45) / 120));
        if (score > 0.3 && score > (seen.get(m.rootSpeciesId)?.score ?? 0)) seen.set(m.rootSpeciesId, { wave: w.wave, biome: p.biome, mon: m, variant: x.variant, caught: x.caught, score, fit, hitsBoss, resistsBoss });
      }
    }
    const catches = [...seen.values()].sort((a, b) => b.score - a.score).slice(0, 3);
    const score = catches.slice(0, 2).reduce((a, c) => a + c.score, 0) - dangers.length * 0.4;
    const next = p.next.map((biome) => at.get(key(p.to + 1, biome))).filter((x): x is DailyPath => !!x).map((x) => ({ biome: x.biome, total: legOf(x).total }));
    const top = Math.max(-Infinity, ...next.map((n) => n.total));
    const leg: DailyLeg = { path: p, catches, dangers, score, total: score + (next.length ? top : 0), options: next.sort((a, b) => b.total - a.total).map((n, i) => ({ ...n, best: i === 0 })) };
    done.set(k, leg);
    return leg;
  };
  const legs: DailyLeg[] = [];
  // Trechos que já ficaram para trás saem da rota: começa no que contém a próxima onda.
  let p: DailyPath | undefined = paths[0];
  while (p) { const leg = legOf(p); legs.push(leg); p = leg.options.length ? at.get(key(p.to + 1, leg.options[0].biome)) : undefined; }
  return { legs, boss };
}

/** Depois que a run anda, a mesma previsão vale: corta o que passou e parte do bioma onde você está. Nulo se este ponto não foi previsto. */
export function fromHere(paths: DailyPath[], wave: number, biome: number): DailyPath[] | null {
  const next = wave + 1, here = paths.find((p) => p.biome === biome && (wave === p.to || (next >= p.from && next <= p.to) || (wave >= p.from && wave <= p.to)));
  if (!here) return null;
  return [{ ...here, waves: here.waves.filter((w) => w.wave > wave) }, ...paths.filter((p) => p !== here && p.from > here.to)];
}
