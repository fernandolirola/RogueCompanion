import { PASSIVE_CANDY_COST, PASSIVE_UNLOCKED_BIT } from "./constants";
import data from "./data/grades.json";
import { TYPE_CHART } from "./type-chart";
import type { DexEntry, StarterInfo, StarterScreen } from "./types";
import { TYPE_LABELS } from "./ui/text";

const strengthTable = (data as unknown as { t: Record<string, number> }).t;

/**
 * Lista da comunidade do PokeRogue (pokerogue-wiki.com, tier list e melhores starters, maio de 2025), por starter raiz.
 * Opinião de um autor; vale só como ajuste pequeno.
 */
const COMMUNITY: Record<number, { tier: "S" | "A" | "B" | "C" | "D" | "F"; why: string }> = {
  7: { tier: "S", why: "passiva Sturdy, Shore Up" },
  290: { tier: "S", why: "Shedinja com Wonder Guard" },
  4: { tier: "S", why: "passiva Drought" },
  1: { tier: "A", why: "passiva Triage, Strength Sap" },
  885: { tier: "A", why: "Dragon Darts, passiva Infiltrator" },
  798: { tier: "A", why: "passiva Beast Boost" },
  909: { tier: "A", why: "Torch Song, passiva Punk Rock" },
  258: { tier: "A", why: "passiva Drizzle" },
  906: { tier: "A", why: "Flower Trick, passiva Magician" },
  246: { tier: "B", why: "forte no Clássico" },
  133: { tier: "B", why: "Umbreon com Magic Bounce" },
  597: { tier: "B", why: "Iron Barbs, Stealth Rock" },
  747: { tier: "B", why: "passiva Regenerator" },
  52: { tier: "B", why: "barato, Pay Day e Fake Out" },
  263: { tier: "B", why: "barato, Pickup" },
  129: { tier: "C", why: "Gyarados, melhor no Clássico" },
  859: { tier: "C", why: "passiva Prankster" },
  443: { tier: "D", why: "sem cura, fraqueza dupla a Gelo" },
  63: { tier: "D", why: "muito frágil" },
  201: { tier: "F", why: "um golpe só" },
  370: { tier: "F", why: "atributos fracos" },
};
const COMMUNITY_BONUS = { S: 12, A: 8, B: 4, C: 0, D: -4, F: -10 };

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
  /** Papéis do estágio final pelos atributos base: Físico, Especial, Rápido, Tanque. */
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
const ROLE_TIPS: Record<string, string> = { Físico: "Ataque alto", Especial: "Ataque especial alto", Rápido: "Velocidade 100 ou mais", Tanque: "HP e defesas altos" };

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

const mult = (atk: number, def: number[]) => def.reduce((m, d) => m * (TYPE_CHART[atk]?.[d] ?? 1), 1);
const ivSum = (ivs: number[]) => ivs.reduce((a, b) => a + b, 0);

function scoreStarter(st: StarterInfo, dex: DexEntry, pokerus: boolean, hunted = false): StarterPick {
  // Sem nota do PokeRogue, vale o maior total de atributos.
  const stages = [{ id: st.id, name: st.name, types: st.types, bst: st.bst, stats: st.stats }, ...st.evos];
  const finals = stages.filter((s) => s.bst >= Math.max(...stages.map((x) => x.bst)) - 60);
  const rate = (s: typeof stages[number]) => {
    const grade = strengthTable[String(s.id)];
    const bstScore = Math.max(0, Math.min(100, (s.bst - 300) / 3.2));
    return grade !== undefined ? { v: 0.8 * grade + 0.2 * bstScore, grade } : { v: 0.9 * bstScore, grade: undefined };
  };
  const final = finals.reduce((a, b) => (rate(b).v > rate(a).v ? b : a), finals[0]);
  const r = rate(final);
  const reasons: { tag: string; tip: string }[] = [];
  let score = r.v;
  if (r.grade !== undefined && r.grade >= 85) reasons.push({ tag: "Forte", tip: `${final.name} entre os 15% mais fortes do PokeRogue (atributos, golpes com os de ovo, habilidade e passiva)` });
  const com = COMMUNITY[st.id];
  if (com) {
    score += COMMUNITY_BONUS[com.tier];
    if (com.tier === "S" || com.tier === "A" || com.tier === "B") reasons.push({ tag: `Com. ${com.tier}`, tip: `Comunidade ${com.tier}: ${com.why}` });
  }
  const ivs = ivSum(dex.ivs);
  score += (ivs / 186) * 8;
  if (ivs >= 150) reasons.push({ tag: `IV ${ivs}`, tip: `IVs ${ivs}/186` });
  if (dex.passiveAttr & PASSIVE_UNLOCKED_BIT) { score += 6; reasons.push({ tag: "Passiva", tip: "Passiva liberada" }); }
  if (dex.abilityAttr & 4) score += 3;
  score += Math.min(4, st.eggMoves) * 1.5;
  if (st.eggMoves >= 2) reasons.push({ tag: `Ovo ${st.eggMoves}`, tip: `${st.eggMoves} golpes de ovo liberados` });
  if (pokerus) score += 3;
  // Perto da passiva: usar na run rende os doces que faltam.
  const pCost = PASSIVE_CANDY_COST[Math.min(10, Math.max(1, Math.ceil(st.cost))) - 1];
  if (!(dex.passiveAttr & PASSIVE_UNLOCKED_BIT) && dex.candyCount >= pCost * 0.7) {
    score += 2;
    reasons.push({ tag: dex.candyCount >= pCost ? "Liberar P" : "Quase P", tip: `${dex.candyCount}/${pCost} doces para a passiva` });
  }
  if (hunted) { score += 10; reasons.push({ tag: "Caça", tip: "Na sua lista de caça: a run rende doces dele" }); }
  return { id: st.id, name: st.name, iconKey: st.iconKey, iconFrame: st.iconFrame, cost: st.cost, score: Math.round(score),
    final: final.name, types: final.types, reasons, pokerus, roles: rolesOf(final.stats) };
}

/** 0 = normal; com o foco em Eternatus o bônus do chefe final pesa bem mais. */
let eternatusFocus = false;
let style: TeamStyle | null = null;

function teamValue(team: StarterPick[], classic: boolean): number {
  const w = style === "star" ? STAR_WEIGHT : SLOT_WEIGHT;
  const base = [...team].sort((a, b) => b.score - a.score).reduce((s, p, i) => s + p.score * w[i], 0);
  const covered = new Set<number>();
  for (const p of team) for (const t of p.types) for (let d = 0; d < 18; d++) if ((TYPE_CHART[t]?.[d] ?? 1) >= 2) covered.add(d);
  let v = base + covered.size * 1.5;
  for (let atk = 0; atk < 18; atk++) {
    const weak = team.filter((p) => mult(atk, p.types) >= 2).length;
    const resist = team.filter((p) => mult(atk, p.types) < 1).length;
    if (weak >= 2 && weak > resist) v -= (style === "bulk" ? 8 : 4) * (weak - Math.max(1, resist));
  }
  if (eternatusFocus) {
    v += 6 * team.filter((p) => p.types.some((t) => mult(t, ETERNATUS) >= 2)).length;
    v += 5 * team.filter((p) => mult(15, p.types) < 1 && mult(3, p.types) < 1).length;
  } else if (classic) {
    if (team.some((p) => p.types.some((t) => mult(t, ETERNATUS) >= 2))) v += 4;
    if (team.some((p) => mult(15, p.types) < 1 && mult(3, p.types) < 1)) v += 3;
  }
  // Papéis cobertos: alguém que bata forte, alguém rápido, alguém que aguente.
  const roles = new Set(team.flatMap((p) => p.roles));
  if (roles.has("Físico") || roles.has("Especial")) v += 3;
  if (roles.has("Rápido")) v += 3;
  if (roles.has("Tanque")) v += 2;
  const count = (r: string) => team.filter((p) => p.roles.includes(r)).length;
  if (style === "offense") v += 5 * (count("Físico") + count("Especial")) + 4 * count("Rápido");
  if (style === "bulk") v += 7 * count("Tanque");
  return v;
}

/** Os melhores times distintos, do melhor para o pior. Cada um troca ao menos dois membros livres dos anteriores. */
function bestTeams(cands: StarterPick[], locked: StarterPick[], budget: number, max: number, classic: boolean, n: number): StarterPick[][] {
  type Node = { team: StarterPick[]; cost: number; last: number };
  const lockedCost = locked.reduce((s, p) => s + p.cost, 0);
  let beam: Node[] = [{ team: locked, cost: lockedCost, last: -1 }];
  const seen: { team: StarterPick[]; v: number }[] = locked.length ? [{ team: locked, v: teamValue(locked, classic) }] : [];
  for (let size = locked.length; size < max; size++) {
    const next: (Node & { v: number })[] = [];
    for (const n of beam) {
      for (let i = n.last + 1; i < cands.length; i++) {
        const c = cands[i];
        if (n.cost + c.cost > budget || n.team.includes(c)) continue;
        const team = [...n.team, c];
        next.push({ team, cost: n.cost + c.cost, last: i, v: teamValue(team, classic) });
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
  const filter = monoType !== null ? `Só ${TYPE_LABELS[monoType] ?? "?"}` : gen !== undefined ? `Só geração ${gen}` : null;
  return { pool, filter };
}

/**
 * Melhor time dentro dos pontos com até max membros. locked: os que o jogador já pôs no time,
 * que ficam e o resto completa.
 */
export function suggestTeam(screen: StarterScreen, dex: Map<number, DexEntry>, pokerus: number[], classic: boolean, o: TeamOpts = {}): TeamSuggestion | null {
  const max = o.max ?? MAX_PARTY, lockedIds = o.lockedIds ?? [], bans = o.bans ?? [];
  eternatusFocus = !!o.eternatus;
  style = o.style ?? null;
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
  const teams = bestTeams(cands, locked, screen.budget, Math.max(max, locked.length), classic, VARIANTS);
  const variant = (o.variant ?? 0) % teams.length;
  const team = teams[variant];
  const spent = team.reduce((s, p) => s + p.cost, 0);
  const base = teamValue(team, classic);
  // Alternativas de cada vaga: troca que cabe nos pontos, com papel ou tipo parecido à frente, sem repetir a mesma em várias vagas.
  const shown = new Set<number>();
  const picks = team.map((p) => {
    const rest = team.filter((x) => x !== p);
    const alts = locked.includes(p) ? [] : free.filter((c) => !team.includes(c) && spent - p.cost + c.cost <= screen.budget)
      .map((c) => {
        const like = (c.roles.some((r) => p.roles.includes(r)) ? 4 : 0) + (c.types.some((t) => p.types.includes(t)) ? 2 : 0);
        return { p: c, delta: Math.round(teamValue([...rest, c], classic) - base), rank: teamValue([...rest, c], classic) + like };
      })
      .filter((x) => x.delta > -25).sort((x, y) => y.rank - x.rank).slice(0, 8);
    const order = [...alts.filter((x) => !shown.has(x.p.id)), ...alts.filter((x) => shown.has(x.p.id))].slice(0, 3);
    if (order[0]) shown.add(order[0].p.id);
    return { ...p, locked: party.includes(p), pinned: pinned.includes(p) && p !== pkPick, alt: order[0]?.p ?? null, alts: order.map(({ p: c, delta }) => ({ p: c, delta })) };
  });
  const covered = new Set<number>();
  for (const p of team) for (const t of p.types) for (let d = 0; d < 18; d++) if ((TYPE_CHART[t]?.[d] ?? 1) >= 2) covered.add(d);
  const shared: { type: number; count: number }[] = [];
  for (let atk = 0; atk < 18; atk++) {
    const count = team.filter((p) => mult(atk, p.types) >= 2).length;
    if (count >= 2) shared.push({ type: atk, count });
  }
  const banned = bans.map((id) => ({ id, name: screen.starters.find((x) => x.id === id)?.name ?? `#${id}` }));
  const have = new Set(team.flatMap((p) => p.roles));
  const anyRoles = pool.some((p) => p.roles.length);
  const missing = !anyRoles ? [] : [!have.has("Físico") && !have.has("Especial") ? "Atacante" : "", !have.has("Rápido") ? "Rápido" : "", !have.has("Tanque") ? "Tanque" : ""].filter(Boolean);
  const cheap = pool.filter((p) => p.cost <= 2 && !team.includes(p)).sort((a, b) => b.score - a.score).slice(0, 5);
  eternatusFocus = false;
  style = null;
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
