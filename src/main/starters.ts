import { lazy, tx } from "./i18n";
import { passiveCandyCost, sum, PASSIVE_UNLOCKED_BIT } from "./constants";
import { baseCost } from "./candy";
import { guideFor, strengthOf, type GuideRole } from "./guide";
import { TYPE_CHART, typeEff } from "./type-chart";
import type { DexEntry, StarterInfo, StarterScreen } from "./types";
import { TYPE_LABELS } from "./ui/text";

const GUIDE_BONUS = { SSS: 16, SS: 12, S: 8, A: 4, B: 0 };
/** Suporte e economia valem pelo papel, não pela força: nota mínima quando o que precisam está liberado. */
const GUIDE_FLOOR = { SSS: 82, SS: 74, S: 66, A: 56, B: 40 };
const GUIDE_ROLE: Record<GuideRole, string | null> = { carry: null, sup: "Suporte", eco: "Economia" };

/** Chefe final do Clássico: Eternatus, Dragão/Veneno. */
const ETERNATUS = [15, 3];
const MAX_PARTY = 6;
/** Peso de cada membro na soma do time, do melhor para o pior: o núcleo pesa mais que o sexto. */
const SLOT_WEIGHT = [1, 1, 0.9, 0.7, 0.5, 0.4];
/** Estrela: um forte carrega, o resto completa. */
const STAR_WEIGHT = [1.8, 0.9, 0.7, 0.5, 0.4, 0.3];
export type TeamStyle = "offense" | "bulk" | "star";

export type StarterPick = {
  id: number; name: string; iconKey: string; iconFrame: string; cost: number; score: number;
  /** Estágio final usado na conta (o melhor da linha) e os tipos dele. */
  final: string; types: number[]; reasons: { tag: string; tip: string }[]; pokerus: boolean;
  /** Papéis do estágio final pelos atributos base: Físico, Especial, Rápido, Tanque. Suporte e Economia vêm do guia. */
  roles: string[];
};
export type TeamSuggestion = {
  budget: number; spent: number; max: number; picks: (StarterPick & { alt: StarterPick | null; alts: { p: StarterPick; delta: number }[]; locked: boolean; pinned: boolean })[];
  covers: number[]; shared: { type: number; count: number }[]; filter: string | null;
  /** Qual dos melhores times está sendo mostrado (0 = o melhor) e quantos diferentes existem. */
  variant: number; variants: number;
  banned: { id: number; name: string }[];
  /** Papéis que nenhum membro cobre, e os baratos fortes (1 a 2 pontos) fora do time. */
  missing: string[]; cheap: StarterPick[];
};

export type TeamOpts = { max?: number; lockedIds?: number[]; pins?: number[]; bans?: number[]; variant?: number; hunt?: number[]; eternatus?: boolean; style?: TeamStyle | null;
  /** Garante um starter com Pokérus no time (o de nota mais alta que cabe), se nenhum já estiver. */
  pkrs?: boolean };
const ROLE_TIPS: Record<string, string> = lazy({ Físico: "Ataque alto", Especial: "Ataque especial alto", Rápido: "Velocidade 100 ou mais", Tanque: "HP e defesas altos",
  Suporte: "Enfraquece chefes com Leech Seed, Salt Cure ou status", Economia: "Traz itens ou dinheiro só por estar no time" });

function rolesOf(st: number[] | undefined): string[] {
  if (!st || st.length < 6) return [];
  const [hp, atk, def, spa, spd, spe] = st;
  const out: string[] = [];
  if (atk >= 90 && atk >= spa - 10) out.push("Físico");
  if (spa >= 90 && spa >= atk - 10) out.push("Especial");
  if (spe >= 100) out.push("Rápido");
  if (hp + def + spd >= 270) out.push("Tanque");
  return out;
}
const VARIANTS = 5;


function scoreStarter(st: StarterInfo, dex: DexEntry, pokerus: boolean, hunted = false): StarterPick {
  const eggBits = st.eggBits ?? (1 << Math.min(4, st.eggMoves)) - 1;
  const unlocks = { passive: (dex.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0, abilityAttr: dex.abilityAttr, eggBits };
  // Sem nota do PokeRogue, vale o maior total de atributos.
  const stages = [{ id: st.id, name: st.name, types: st.types, bst: st.bst, stats: st.stats }, ...st.evos];
  const finals = stages.filter((s) => s.bst >= Math.max(...stages.map((x) => x.bst)) - 60);
  const rate = (s: typeof stages[number]) => {
    const grade = strengthOf(st.id, s.id, unlocks);
    const bstScore = Math.max(0, Math.min(100, (s.bst - 300) / 3.2));
    return grade !== undefined ? { v: 0.5 * grade + 0.5 * bstScore, grade } : { v: 0.9 * bstScore, grade: undefined };
  };
  const final = finals.reduce((a, b) => (rate(b).v > rate(a).v ? b : a), finals[0]);
  const r = rate(final);
  const reasons: { tag: string; tip: string }[] = [];
  let score = r.v;
  if (r.grade !== undefined && r.grade >= 85) reasons.push({ tag: tx("Muito forte"), tip: tx`${final.name} entre os mais fortes do PokeRogue com o que você já liberou` });
  const guide = guideFor(st.id, unlocks);
  const roles = rolesOf(final.stats);
  if (guide) {
    score += GUIDE_BONUS[guide.tier] * (guide.ready ? 1 : 0.35);
    const role = GUIDE_ROLE[guide.role];
    if (role && guide.ready) { score = Math.max(score, GUIDE_FLOOR[guide.tier]); roles.push(role); }
    const what = guide.why ? `: ${guide.why}` : "";
    if (guide.ready) reasons.push({ tag: tx`Tier ${guide.tier} no guia`, tip: `DexBattler ${guide.tier}${what}` });
    else reasons.push({ tag: tx`Tier ${guide.tier} no guia quando liberar mais`, tip: tx`DexBattler ${guide.tier}${what}. Falta liberar parte disso` });
  }
  const ivs = sum(dex.ivs);
  score += (ivs / 186) * 8;
  if (ivs >= 150) reasons.push({ tag: tx("IVs altos"), tip: `IVs ${ivs}/186` });
  if (unlocks.passive) { score += 3; reasons.push({ tag: tx("Passiva liberada"), tip: tx("Passiva liberada") }); }
  if (dex.abilityAttr & 4) score += 3;
  score += Math.min(4, st.eggMoves) * 0.75;
  if (st.eggMoves >= 2) reasons.push({ tag: tx`${st.eggMoves} golpes de ovo`, tip: tx`${st.eggMoves} golpes de ovo liberados` });
  if (pokerus) score += 3;
  // Perto da passiva: usar na run rende os doces que faltam.
  const pCost = passiveCandyCost(baseCost(st.cost, dex.valueReduction ?? 0));
  if (!(dex.passiveAttr & PASSIVE_UNLOCKED_BIT) && dex.candyCount >= pCost * 0.7) {
    score += 2;
    reasons.push({ tag: dex.candyCount >= pCost ? tx("Passiva pronta") : tx("Passiva quase pronta"), tip: tx`${dex.candyCount}/${pCost} doces para a passiva` });
  }
  if (hunted) { score += 10; reasons.unshift({ tag: tx("Na lista de caça"), tip: tx("Na sua lista de caça: a run rende doces dele") }); }
  return { id: st.id, name: st.name, iconKey: st.iconKey, iconFrame: st.iconFrame, cost: st.cost, score: Math.round(score),
    final: final.name, types: final.types, reasons, pokerus, roles };
}

/** Tipos que o STAB do time acerta super efetivo. */
function coveredBy(team: StarterPick[]): Set<number> {
  const out = new Set<number>();
  for (const p of team) for (const t of p.types) for (let d = 0; d < 18; d++) if ((TYPE_CHART[t]?.[d] ?? 1) >= 2) out.add(d);
  return out;
}

/** eternatus: com o foco nele, o bônus do chefe final pesa bem mais. */
type Goal = { classic: boolean; eternatus: boolean; style: TeamStyle | null };

function teamValue(team: StarterPick[], { classic, eternatus, style }: Goal): number {
  const w = style === "star" ? STAR_WEIGHT : SLOT_WEIGHT;
  const base = [...team].sort((a, b) => b.score - a.score).reduce((s, p, i) => s + p.score * w[i], 0);
  const covered = coveredBy(team);
  let v = base + covered.size * 1.5;
  for (let atk = 0; atk < 18; atk++) {
    const weak = team.filter((p) => typeEff(atk, p.types) >= 2).length;
    const resist = team.filter((p) => typeEff(atk, p.types) < 1).length;
    if (weak >= 2 && weak > resist) v -= (style === "bulk" ? 8 : 4) * (weak - Math.max(1, resist));
  }
  if (eternatus) {
    v += 6 * team.filter((p) => p.types.some((t) => typeEff(t, ETERNATUS) >= 2)).length;
    v += 5 * team.filter((p) => typeEff(15, p.types) < 1 && typeEff(3, p.types) < 1).length;
  } else if (classic) {
    if (team.some((p) => p.types.some((t) => typeEff(t, ETERNATUS) >= 2))) v += 4;
    if (team.some((p) => typeEff(15, p.types) < 1 && typeEff(3, p.types) < 1)) v += 3;
  }
  // Papéis cobertos: alguém que bata forte, alguém rápido, alguém que aguente.
  const roles = new Set(team.flatMap((p) => p.roles));
  if (roles.has("Físico") || roles.has("Especial")) v += 3;
  if (roles.has("Rápido")) v += 3;
  if (roles.has("Tanque")) v += 2;
  // Um que bate forte carrega e um segundo cobre as lutas ruins dele; quem enfraquece chefe e quem traz item valem uma vez só.
  const hitters = team.filter((p) => p.roles.includes("Físico") || p.roles.includes("Especial"));
  if (hitters.length >= 2) v += 4;
  if (hitters.some((p) => p.roles.includes("Físico")) && hitters.some((p) => p.roles.includes("Especial"))) v += 2;
  const sup = team.filter((p) => p.roles.includes("Suporte")).length, eco = team.filter((p) => p.roles.includes("Economia")).length;
  if (sup) v += 6 - 12 * (sup - 1);
  if (eco) v += 6 - 30 * (eco - 1);
  const count = (r: string) => team.filter((p) => p.roles.includes(r)).length;
  if (style === "offense") v += 5 * (count("Físico") + count("Especial")) + 4 * count("Rápido");
  if (style === "bulk") v += 7 * count("Tanque");
  return v;
}

/** Os melhores times distintos, do melhor para o pior. Cada um troca ao menos dois membros livres dos anteriores. */
function bestTeams(cands: StarterPick[], locked: StarterPick[], budget: number, max: number, goal: Goal, n: number): StarterPick[][] {
  type Node = { team: StarterPick[]; cost: number; last: number };
  const lockedCost = locked.reduce((s, p) => s + p.cost, 0);
  let beam: Node[] = [{ team: locked, cost: lockedCost, last: -1 }];
  const seen: { team: StarterPick[]; v: number }[] = locked.length ? [{ team: locked, v: teamValue(locked, goal) }] : [];
  for (let size = locked.length; size < max; size++) {
    const next: (Node & { v: number })[] = [];
    for (const n of beam) {
      for (let i = n.last + 1; i < cands.length; i++) {
        const c = cands[i];
        if (n.cost + c.cost > budget || n.team.includes(c)) continue;
        const team = [...n.team, c];
        next.push({ team, cost: n.cost + c.cost, last: i, v: teamValue(team, goal) });
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.v - a.v);
    beam = next.slice(0, 150);
    seen.push(...next.slice(0, 40));
  }
  seen.sort((a, b) => b.v - a.v);
  const free = Math.max(0, max - locked.length);
  const need = Math.min(free >= 4 ? 3 : 2, free);
  const out: StarterPick[][] = [];
  for (const s of seen) {
    if (out.length >= n) break;
    if (out.every((o) => s.team.filter((p) => !o.includes(p)).length >= need && (need > 0 || !out.length))) out.push(s.team);
  }
  return out.length ? out : [locked];
}

type PoolOpts = { pokerus: number[]; type?: number | null; hunt?: number[] };

/** Starters seus que valem para esta run (pontos e desafios). Com type, o estágio final é o que tem esse tipo. */
function buildPool(screen: StarterScreen, dex: Map<number, DexEntry>, o: PoolOpts): { pool: StarterPick[]; filter: string | null } {
  const gen = screen.challenges.find((c) => c.id === 0)?.value;
  const mono = screen.challenges.find((c) => c.id === 1)?.value;
  const maxCost = screen.challenges.find((c) => c.id === 2)?.value;
  const monoType = mono !== undefined ? mono - 1 : null;
  const want = o.type ?? monoType;
  const pool: StarterPick[] = [];
  for (const st of screen.starters) {
    const d = dex.get(st.id);
    if (!d || d.caughtAttr === 0n || st.cost <= 0 || st.cost > screen.budget) continue;
    if (maxCost !== undefined && st.cost > 10 - maxCost) continue;
    if (monoType !== null && ![st.types, ...st.evos.map((e) => e.types)].some((t) => t.includes(monoType))) continue;
    if (gen !== undefined && generationOf(st.id) !== gen) continue;
    const p = scoreStarter(st, d, o.pokerus.includes(st.id), !!o.hunt?.includes(st.id));
    if (want !== null && want !== undefined && !p.types.includes(want)) {
      const e = [...st.evos].reverse().find((x) => x.types.includes(want));
      if (e) { p.types = e.types; p.final = e.name; }
      else if (!st.types.includes(want)) { if (o.type !== undefined && o.type !== null) continue; }
    }
    pool.push(p);
  }
  const filter = monoType !== null ? tx`Só ${TYPE_LABELS[monoType] ?? "?"}` : gen !== undefined ? tx`Só geração ${gen}` : null;
  return { pool, filter };
}

/**
 * Melhor time dentro dos pontos com até max membros. locked: os que o jogador já pôs no time,
 * que ficam e o resto completa.
 */
export function suggestTeam(screen: StarterScreen, dex: Map<number, DexEntry>, pokerus: number[], classic: boolean, o: TeamOpts = {}): TeamSuggestion | null {
  const max = o.max ?? MAX_PARTY, lockedIds = o.lockedIds ?? [], bans = o.bans ?? [];
  const goal: Goal = { classic, eternatus: !!o.eternatus, style: o.style ?? null };
  const built = buildPool(screen, dex, { pokerus, hunt: o.hunt });
  const filter = built.filter;
  const pool = built.pool.filter((p) => !bans.includes(p.id) || lockedIds.includes(p.id));
  const party = lockedIds.map((id) => pool.find((p) => p.id === id)
    ?? (() => { const st = screen.starters.find((x) => x.id === id); const d = dex.get(id); return st && d ? scoreStarter(st, d, pokerus.includes(id)) : null; })())
    .filter((p): p is StarterPick => !!p);
  // Fixados pelo usuário entram como se já estivessem no time, se o desafio permitir e couberem.
  const pinned: StarterPick[] = [];
  let left = screen.budget - party.reduce((s, p) => s + p.cost, 0);
  for (const id of o.pins ?? []) {
    const p = pool.find((x) => x.id === id);
    if (!p || party.includes(p) || p.cost > left || party.length + pinned.length >= Math.max(max, party.length)) continue;
    pinned.push(p); left -= p.cost;
  }
  let pkPick: StarterPick | null = null;
  if (o.pkrs && ![...party, ...pinned].some((p) => p.pokerus) && party.length + pinned.length < Math.max(max, party.length)) {
    const p = pool.filter((x) => x.pokerus && !party.includes(x) && !pinned.includes(x) && x.cost <= left).sort((a, b) => b.score - a.score)[0];
    if (p) { pinned.push(p); left -= p.cost; pkPick = p; }
  }
  const locked = [...party, ...pinned];
  if (!pool.length && !locked.length) return null;
  // Candidatos: os melhores no geral e os melhores por ponto gasto, para a busca não ignorar os baratos.
  const free = pool.filter((p) => !locked.includes(p));
  const byScore = [...free].sort((a, b) => b.score - a.score).slice(0, 30);
  const byValue = [...free].sort((a, b) => b.score / b.cost - a.score / a.cost).slice(0, 15);
  const cands = [...new Map([...byScore, ...byValue].map((p) => [p.id, p])).values()].sort((a, b) => b.score - a.score);
  const teams = bestTeams(cands, locked, screen.budget, Math.max(max, locked.length), goal, VARIANTS);
  const variant = (o.variant ?? 0) % teams.length;
  const team = teams[variant];
  const spent = team.reduce((s, p) => s + p.cost, 0);
  const base = teamValue(team, goal);
  // Alternativas de cada vaga: troca que cabe nos pontos, com papel ou tipo parecido à frente, sem repetir a mesma em várias vagas.
  const shown = new Set<number>();
  const picks = team.map((p) => {
    const rest = team.filter((x) => x !== p);
    const alts = locked.includes(p) ? [] : free.filter((c) => !team.includes(c) && spent - p.cost + c.cost <= screen.budget)
      .map((c) => {
        const like = (c.roles.some((r) => p.roles.includes(r)) ? 4 : 0) + (c.types.some((t) => p.types.includes(t)) ? 2 : 0);
        return { p: c, delta: Math.round(teamValue([...rest, c], goal) - base), rank: teamValue([...rest, c], goal) + like };
      })
      .filter((x) => x.delta > -25).sort((x, y) => y.rank - x.rank).slice(0, 8);
    const order = [...alts.filter((x) => !shown.has(x.p.id)), ...alts.filter((x) => shown.has(x.p.id))].slice(0, 3);
    if (order[0]) shown.add(order[0].p.id);
    return { ...p, locked: party.includes(p), pinned: pinned.includes(p) && p !== pkPick, alt: order[0]?.p ?? null, alts: order.map(({ p: c, delta }) => ({ p: c, delta })) };
  });
  const covered = coveredBy(team);
  const shared: { type: number; count: number }[] = [];
  for (let atk = 0; atk < 18; atk++) {
    const count = team.filter((p) => typeEff(atk, p.types) >= 2).length;
    if (count >= 2) shared.push({ type: atk, count });
  }
  const banned = bans.map((id) => ({ id, name: screen.starters.find((x) => x.id === id)?.name ?? `#${id}` }));
  const have = new Set(team.flatMap((p) => p.roles));
  const anyRoles = pool.some((p) => p.roles.length);
  const missing = !anyRoles ? [] : [!have.has("Físico") && !have.has("Especial") ? "Atacante" : "", !have.has("Rápido") ? "Rápido" : "", !have.has("Tanque") ? "Tanque" : "",
    !have.has("Suporte") && pool.some((p) => p.roles.includes("Suporte")) ? "Suporte" : ""].filter(Boolean);
  const cheap = pool.filter((p) => p.cost <= 2 && !team.includes(p)).sort((a, b) => b.score - a.score).slice(0, 5);
  return { budget: screen.budget, spent, max, picks, covers: [...covered], shared: shared.sort((a, b) => b.count - a.count), filter,
    variant, variants: teams.length, banned, missing, cheap };
}

export type TierRow = StarterPick & { tier: "S" | "A" | "B" | "C" | "D"; fits: boolean };

/** Tier list dos seus starters que chegam ao tipo escolhido. fits: cabe nos pontos que sobram. */
export function typeTierList(screen: StarterScreen, dex: Map<number, DexEntry>, pokerus: number[], type: number, spent: number, bans: number[] = [], hunt: number[] = []): TierRow[] {
  const pool = buildPool(screen, dex, { pokerus, type, hunt }).pool.filter((p) => !bans.includes(p.id));
  const letter = (s: number): TierRow["tier"] => (s >= 85 ? "S" : s >= 70 ? "A" : s >= 55 ? "B" : s >= 40 ? "C" : "D");
  return pool.sort((a, b) => b.score - a.score).slice(0, 8).map((p) => ({ ...p, tier: letter(p.score), fits: p.cost <= screen.budget - spent }));
}

/** Geração pelo número da Dex nacional (formas regionais usam id + 2000, 4000...). */
function generationOf(id: number): number {
  const n = id % 2000;
  const starts = [1, 152, 252, 387, 494, 650, 722, 810, 906];
  let g = 1;
  for (let i = 0; i < starts.length; i++) if (n >= starts[i]) g = i + 1;
  return id >= 2000 ? (id < 4000 ? 7 : id < 8000 ? 8 : 9) : g;
}

export { ROLE_TIPS };
