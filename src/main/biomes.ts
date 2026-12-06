// Onde uma espécie aparece, com que chance, e como chegar lá a partir de Town (Clássico).
// Regras de src/field/arena.ts (sorteio de faixa) e src/phases/select-biome-phase.ts (troca de bioma).
import { BIOME_TOWN } from "./constants";
import type { BiomeInfo, BiomeTable } from "./types";

/** Chance de cada faixa: 0..4 batalha comum (de 512), 5..8 onda de chefe (de 64). Sem contar a sorte. */
export const TIER_ODDS = [356 / 512, 124 / 512, 26 / 512, 5 / 512, 1 / 512, 44 / 64, 14 / 64, 5 / 64, 1 / 64];
/** Peso de cada hora do dia nas ondas: Dawn, Day, Dusk, Night ((onda + deslocamento) % 40). */
export const TOD_WEIGHTS = [5 / 40, 15 / 40, 5 / 40, 15 / 40];
export const TOD_NAMES = ["Amanhecer", "Dia", "Entardecer", "Noite"];
/** Trocas livres de bioma no Clássico: depois das ondas 10..180; a da 190 vai direto para End. */
export const CLASSIC_FREE_SWITCHES = 18;

export type FormSighting = { speciesId: number; name: string; tier: number; tods: number[] };
export type BiomeChance = { biome: number; forms: FormSighting[]; pWild: number; pBoss: number; pPass: number };

function tierPools(b: BiomeInfo, tod: number): number[][] {
  return Array.from({ length: 9 }, (_, t) => [...(b.pool[t]?.[-1] ?? []), ...(b.pool[t]?.[tod] ?? [])]);
}

const WILD_ODDS = TIER_ODDS.map((o, t) => (t < 5 ? o : 0));
const BOSS_ODDS = TIER_ODDS.map((o, t) => (t >= 5 ? o : 0));

/** Chance de sair alguma espécie de `ids` numa batalha. Faixa vazia cai para a de baixo, uma por vez, como no jogo. */
function chanceIn(pools: number[][], ids: Set<number>, odds: number[]): number {
  let p = 0, carry = 0;
  for (let t = odds.length - 1; t >= 0; t--) {
    const here = odds[t] + carry;
    if (!here) continue;
    const pool = pools[t];
    if (!pool.length) { carry = here; continue; }
    carry = 0;
    p += here * (pool.filter((s) => ids.has(s)).length / pool.length);
  }
  return p;
}

export function encounterChances(table: BiomeTable, line: { id: number; name: string }[]): BiomeChance[] {
  const ids = new Set(line.map((l) => l.id));
  const nameOf = new Map(line.map((l) => [l.id, l.name]));
  const out: BiomeChance[] = [];
  for (const [biome, b] of table) {
    const forms = new Map<number, FormSighting>();
    for (let t = 0; t < 9; t++) {
      for (const [todKey, list] of Object.entries(b.pool[t] ?? {})) {
        const tod = Number(todKey);
        for (const s of list) {
          if (!ids.has(s)) continue;
          const f = forms.get(s) ?? { speciesId: s, name: nameOf.get(s) ?? `#${s}`, tier: t, tods: [] };
          f.tier = Math.min(f.tier, t);
          const add = tod === -1 ? [0, 1, 2, 3] : [tod];
          for (const x of add) if (!f.tods.includes(x)) f.tods.push(x);
          forms.set(s, f);
        }
      }
    }
    if (!forms.size) continue;
    let pWild = 0, pBoss = 0;
    for (let tod = 0; tod < 4; tod++) {
      const pools = tierPools(b, tod);
      pWild += TOD_WEIGHTS[tod] * chanceIn(pools, ids, WILD_ODDS);
      pBoss += TOD_WEIGHTS[tod] * chanceIn(pools, ids, BOSS_ODDS);
    }
    // 10 ondas por bioma: 1 de chefe e 9 comuns, das quais 1/trainerChance são treinadores.
    const wild = 9 * (b.trainerChance > 0 ? 1 - 1 / b.trainerChance : 1);
    const pPass = 1 - Math.pow(1 - pWild, wild) * (1 - pBoss);
    out.push({ biome, forms: [...forms.values()].sort((a, c) => a.tier - c.tier), pWild, pBoss, pPass });
  }
  return out.sort((a, c) => c.pPass - a.pPass);
}

/** Para cada ligação, a chance de estar disponível na troca (ligação [id, w] aparece 1 vez em w). */
function availability(b: BiomeInfo): Map<number, number> {
  const m = new Map<number, number>();
  for (const l of b.links) {
    const [id, p] = Array.isArray(l) ? [l[0], 1 / Math.max(1, l[1])] : [l, 1];
    m.set(id, 1 - (1 - (m.get(id) ?? 0)) * (1 - p));
  }
  return m;
}

/** Sem Mapa: chance exata de cada próximo bioma, enumerando quais ligações com peso aparecem. */
export function transitionsWithoutMap(b: BiomeInfo): Map<number, number> {
  const out = new Map<number, number>();
  if (b.links.length === 1) { const l = b.links[0]; out.set(Array.isArray(l) ? l[0] : l, 1); return out; }
  const fixed = b.links.filter((l) => !Array.isArray(l)) as number[];
  const weighted = b.links.filter((l) => Array.isArray(l)) as [number, number][];
  const n = weighted.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    let p = 1;
    const avail = [...fixed];
    weighted.forEach(([id, w], i) => {
      const on = (mask >> i) & 1;
      p *= on ? 1 / w : 1 - 1 / w;
      if (on) avail.push(id);
    });
    if (!p) continue;
    const pick = avail.length ? avail : b.links.map((l) => (Array.isArray(l) ? l[0] : l));
    for (const id of pick) out.set(id, (out.get(id) ?? 0) + p / pick.length);
  }
  return out;
}

export type RouteStep = { biome: number; chance: number };
export type Route = { steps: RouteStep[]; chance: number; arriveWave: number };

/** Melhor caminho por número de trocas (camadas), limitado a `maxSteps`. Fica com o mais curto, salvo se um mais longo for 1,5× mais provável. */
function bestPath(table: BiomeTable, from: number, target: number, edge: (b: BiomeInfo) => Map<number, number>, maxSteps: number): Route | null {
  if (from === target) return { steps: [], chance: 1, arriveWave: 1 };
  // Camadas por número de trocas: guarda o melhor caminho até cada bioma com k trocas.
  let layer = new Map<number, { chance: number; steps: RouteStep[] }>([[from, { chance: 1, steps: [] }]]);
  let best: Route | null = null;
  for (let k = 1; k <= maxSteps; k++) {
    const next = new Map<number, { chance: number; steps: RouteStep[] }>();
    for (const [id, cur] of layer) {
      const b = table.get(id);
      if (!b) continue;
      for (const [to, p] of edge(b)) {
        const c = cur.chance * p;
        if (c <= 0) continue;
        const old = next.get(to);
        if (!old || c > old.chance) next.set(to, { chance: c, steps: [...cur.steps, { biome: to, chance: p }] });
      }
    }
    const hit = next.get(target);
    // Com Mapa a primeira camada que chega é a de menos trocas; continua só se a chance melhorar muito.
    if (hit && (!best || hit.chance > best.chance * 1.5)) best = { steps: hit.steps, chance: hit.chance, arriveWave: 10 * k + 1 };
    if (best && best.chance >= 0.999) break;
    layer = next;
  }
  return best;
}

export function routeWithMap(table: BiomeTable, target: number): Route | null {
  return bestPath(table, BIOME_TOWN, target, availability, CLASSIC_FREE_SWITCHES);
}

export function routeWithoutMap(table: BiomeTable, target: number): Route | null {
  return bestPath(table, BIOME_TOWN, target, transitionsWithoutMap, CLASSIC_FREE_SWITCHES);
}

/** Sem Mapa: chance de passar pelo alvo ao menos uma vez antes da troca da onda 190. */
export function reachChanceWithoutMap(table: BiomeTable, target: number): number {
  if (target === BIOME_TOWN) return 1;
  let dist = new Map<number, number>([[BIOME_TOWN, 1]]);
  let reached = 0;
  for (let k = 0; k < CLASSIC_FREE_SWITCHES; k++) {
    const next = new Map<number, number>();
    for (const [id, p] of dist) {
      const b = table.get(id);
      if (!b) continue;
      for (const [to, q] of transitionsWithoutMap(b)) {
        if (to === target) reached += p * q;
        else next.set(to, (next.get(to) ?? 0) + p * q);
      }
    }
    dist = next;
  }
  return reached;
}
