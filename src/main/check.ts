// Diz se as porcentagens mostradas batem com o que aconteceu: soma das chances contra acertos, com a margem do acaso.

/** Casos numa faixa de 10 pontos de chance: quantos, soma das chances e quantos aconteceram. */
export type Band = [n: number, expected: number, got: number];
export type Verdict = "ok" | "high" | "low" | "few";
export type Check = { n: number; expected: number; got: number; expectedPct: number; gotPct: number; /** Chance de um desvio deste tamanho ou maior só por acaso. */ luck: number; verdict: Verdict };

const MIN_CASES = 20;
/** Abaixo disto o desvio não é só acaso. */
const LUCK = 0.05;
const EXACT_MAX = 400;

export function addBand(bands: Band[], p: number, hit: boolean): void {
  const b = (bands[Math.min(9, Math.max(0, Math.floor(p * 10)))] ??= [0, 0, 0]);
  b[0]++; b[1] += p; b[2] += hit ? 1 : 0;
}

/** Chance, para os dois lados, de os acertos ficarem tão longe do esperado se as porcentagens estiverem certas. */
function luckOf(bands: Band[], got: number): number {
  // Um caso dado como certo que falha não prova sozinho que a conta está errada: nada passa de 99,5%.
  const parts = bands.map(([n, e]) => [n, Math.min(0.995, Math.max(0.005, e / n))] as const), n = parts.reduce((a, x) => a + x[0], 0);
  if (n > EXACT_MAX) {
    const mean = parts.reduce((a, [k, p]) => a + k * p, 0), sd = Math.sqrt(parts.reduce((a, [k, p]) => a + k * p * (1 - p), 0));
    const z = Math.max(0, Math.abs(got - mean) - 0.5) / sd, t = 1 / (1 + 0.2316419 * z);
    return Math.min(1, 2 * Math.exp((-z * z) / 2) * 0.3989423 * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))));
  }
  let d = [1];
  for (const [k, p] of parts) for (let i = 0; i < k; i++) {
    const next = new Array<number>(d.length + 1).fill(0);
    d.forEach((x, j) => { next[j] += x * (1 - p); next[j + 1] += x * p; });
    d = next;
  }
  const sum = (from: number, to: number) => d.slice(from, to).reduce((a, x) => a + x, 0);
  return Math.min(1, 2 * Math.min(sum(0, got + 1), sum(got, d.length)));
}

/** high: o painel promete mais do que acontece. low: promete menos. few: ainda não dá para dizer. */
export function checkOdds(all: (Band | null | undefined)[]): Check | null {
  const bands = all.filter((b): b is Band => !!b && b[0] > 0), sum = (i: 0 | 1 | 2) => bands.reduce((a, b) => a + b[i], 0);
  const n = sum(0), expected = sum(1), got = sum(2);
  if (!n) return null;
  const luck = luckOf(bands, got), pct = (x: number) => Math.round((x / n) * 1000) / 10;
  return { n, expected: Math.round(expected * 100) / 100, got, expectedPct: pct(expected), gotPct: pct(got), luck: Math.round(luck * 1000) / 1000,
    verdict: n < MIN_CASES ? "few" : luck >= LUCK ? "ok" : expected > got ? "high" : "low" };
}

export type Throw = { chance: number; caught: boolean; ball?: number };
export type BallStats = { thrown: number; caught: number; check: Check | null; byBall: Record<string, { thrown: number; caught: number; expectedPct: number; gotPct: number }>; bands: Record<string, Band> };

export const bandNames = (bands: (Band | null | undefined)[]): Record<string, Band> =>
  Object.fromEntries([...bands].flatMap((b, i) => (b ? [[`${i * 10}-${i * 10 + 10}%`, [b[0], Math.round(b[1] * 100) / 100, b[2]] as Band]] : [])));

/** Bolas jogadas. Captura garantida conta como bola jogada, mas não prova nada sobre a porcentagem. */
export function ballStats(throws: Throw[], names: string[]): BallStats {
  const bands: Band[] = [], by: BallStats["byBall"] = {}, exp: Record<string, number> = {};
  for (const t of throws) {
    if (t.chance < 1) addBand(bands, t.chance, t.caught);
    const k = t.ball === undefined ? "?" : names[t.ball] ?? "?", b = (by[k] ??= { thrown: 0, caught: 0, expectedPct: 0, gotPct: 0 });
    b.thrown++; b.caught += t.caught ? 1 : 0; exp[k] = (exp[k] ?? 0) + t.chance;
  }
  for (const [k, b] of Object.entries(by)) { b.expectedPct = Math.round((exp[k] / b.thrown) * 1000) / 10; b.gotPct = Math.round((b.caught / b.thrown) * 1000) / 10; }
  return { thrown: throws.length, caught: throws.filter((t) => t.caught).length, check: checkOdds(bands), byBall: by, bands: bandNames(bands) };
}
