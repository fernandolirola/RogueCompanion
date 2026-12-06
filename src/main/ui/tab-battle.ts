import { BIOME_NAMES, NATURE_NAMES, natureEffect } from "../constants";
import { BALL_FRAMES, BALL_MULTIPLIERS, BALL_NAMES, catchChance } from "../catch";
import type { TeamAnalysis } from "../type-chart";
import type { LearnAdvice } from "../learn";
import type { DexCompare } from "../dex-compare";
import type { MovePick, Plan, Risk } from "../recommend";
import type { BattleSnap, MonSnap } from "../types";
import type { Assets } from "./assets";
import { RARITY_LABELS, STAGE_LABELS, STAT_LABELS, TERRAIN, TYPE_COLORS, TYPE_LABELS, WEATHER, esc, multLabel, plural } from "./text";

export type RenderMemory = { picks: Record<number, string>; seen: number[]; hp: Record<number, number>; open: number[] };
export const emptyMemory = (): RenderMemory => ({ picks: {}, seen: [], hp: {}, open: [] });

export type BattleInput = {
  battle: BattleSnap;
  picks: MovePick[];
  risks: Risk[];
  swap: { uid: number; name: string; worstPct: number } | null;
  dex: Map<number, DexCompare>;
  dexIvs: Map<number, number[]>;
  hidden: "on" | "off" | "daily";
  assets: Assets;
  effectiveness: (def: MonSnap, type: number, atk: MonSnap) => number;
  prev: RenderMemory;
  catchCtx?: { balls: number[]; dexCount: number };
  hunt?: number[];
  nextBiome?: NextBiome[] | null;
};

export type UpcomingEvo = { name: string; into: string | null; level: number; left: number; conditional: boolean };

export type NextBiome = { biome: number; chanceNoMap: number; huntNames: string[]; uncaught: number };

export function teamSection(t: TeamAnalysis | null | undefined, assets: { typeBadge(t: number): string }, wrap = true, evos: UpcomingEvo[] = []): string {
  if (!t) return "";
  const evoRows = evos.length
    ? `<h3 class="tm-h">Evoluções chegando</h3>${evos.map((e) => `<div class="tm-row evo"><b>${esc(e.name)}</b><span>${e.into ? `vira ${esc(e.into)} ` : ""}no Nv${e.level}</span>`
      + `<span class="left">${e.left === 1 ? "falta 1 nível" : `faltam ${e.left} níveis`}${e.conditional ? ", com condição" : ""}</span></div>`).join("")}` : "";
  const chip = (x: number) => {
    const u = assets.typeBadge(x);
    return u ? `<img class="tbadge" src="${u}" alt="${TYPE_LABELS[x] ?? "?"}">` : `<span class="type" style="background:${TYPE_COLORS[x] ?? "#888"}">${TYPE_LABELS[x] ?? "?"}</span>`;
  };
  const shared = t.shared.length
    ? t.shared.map((w) => `<div class="tm-row" title="${w.weak.length} fracos e ninguém resiste">${chip(w.type)}<span>${w.weak.map(esc).join(", ")}</span></div>`).join("")
    : `<div class="meta">Nenhuma.</div>`;
  const cover = t.uncovered.length
    ? `<div class="tm-types">${t.uncovered.map(chip).join("")}</div>`
      + (t.suggest.length ? `<div class="tm-row cov">Cobrir com:${t.suggest.slice(0, 3).map((x) => `<span class="cv" title="Golpes de ${TYPE_LABELS[x.type] ?? "?"} acertam super efetivo ${x.covers.length} desses tipos">${chip(x.type)}<b>${x.covers.length}</b></span>`).join("")}</div>` : "")
    : `<div class="meta">Nenhum.</div>`;
  const card = `<div class="card">${evoRows}<h3 class="tm-h">Fraquezas em comum</h3>${shared}<h3 class="tm-h">Tipos sem golpe super efetivo</h3>${cover}</div>`;
  return wrap ? `<section><h2>Seu time</h2>${card}</section>` : card;
}

export function learnSection(a: LearnAdvice | null | undefined): string {
  if (!a) return "";
  const max = Math.max(1, ...a.rows.map((r) => r.value));
  const rows = a.rows.map((r) => `<div class="lm${r.isNew ? " new" : ""}${r.name === a.replace ? " out" : ""}"><b>${r.isNew ? "＋ " : ""}${esc(r.name)}</b>`
    + `<span class="rseg" title="Valor ${r.value}">${Array.from({ length: 5 }, (_, k) => `<i${k < Math.round((r.value / max) * 5) ? ' class="on"' : ""}></i>`).join("")}</span></div>`).join("");
  return `<section><h2>Golpe novo para ${esc(a.mon)}</h2><div class="frame learn"><div class="move" style="font-size:20px">${a.replace ? `Trocar ${esc(a.replace)}` : "Não vale aprender"}</div>`
    + `<div class="why">${esc(a.reason)}</div>${rows}</div></section>`;
}

export function nextBiomeSection(list: NextBiome[] | null | undefined): string {
  if (!list || !list.length) return "";
  const pct = (p: number) => `${p >= 0.1 ? Math.round(p * 100) : (p * 100).toFixed(1).replace(".", ",")}%`;
  return `<section><h2>Próximo bioma</h2><div class="grid">${list.map((n) => `<div class="card nb${n.huntNames.length ? " hunt" : ""}"><div class="name">${esc(BIOME_NAMES[n.biome] ?? `Bioma ${n.biome}`)}<span class="lv">${pct(n.chanceNoMap)} sem Mapa</span></div>`
    + (n.huntNames.length ? `<ul class="reasons"><li>Caça: ${n.huntNames.map(esc).join(", ")}</li></ul>` : "")
    + `<div class="meta">${n.uncaught} ${n.uncaught === 1 ? "espécie que falta" : "espécies que faltam"} na sua Dex</div></div>`).join("")}</div>`
    + `<p class="meta">Com Mapa você escolhe entre os que aparecerem.</p></section>`;
}

const MIN_ROLL = 0.85;
const DRAWBACK = { charge: ["⏳", "Carrega um turno antes"], recharge: ["💤", "Precisa recarregar depois"], selfKo: ["💀", "Você desmaia ao usar"], selfDrop: ["▼", "Baixa seus atributos"], recoil: ["↩", "Você leva dano de volta"] } as const;
const turnsText = (t: number) => { const n = Math.max(1, Math.round(t)); return `${n} ${n === 1 ? "turno" : "turnos"}`; };
function planLine(p: Plan | undefined): string {
  return p ? `<div class="plan" title="${esc(p.tip)}">${p.kind === "heal" ? "✚" : p.kind === "boost" ? "▲" : "◎"} <b>${esc(p.moveName)}</b> ${esc(p.text)}</div>` : "";
}
const STATUS = ["", "Envenenado", "Tóxico", "Paralisado", "Dormindo", "Congelado", "Queimado"];

/** Raridade no bioma: pontos acesos de 1 a 5 (chefes usam a cor de alerta). */
function rarity(t: number | null | undefined, pct: number | null | undefined): string {
  if (t == null || !RARITY_LABELS[t]) return "";
  const lit = (t % 5) + 1 + (t >= 5 ? 1 : 0);
  const pips = Array.from({ length: 5 }, (_, i) => `<i${i < Math.min(5, lit) ? ' class="on"' : ""}></i>`).join("");
  const p = pct == null ? "" : pct >= 10 ? `${Math.round(pct)}%` : `${pct.toFixed(1).replace(".", ",")}%`;
  const title = p ? `Chance de aparecer num encontro deste bioma agora: ${p}, sem contar a sorte` : "Raridade no bioma atual";
  return `<span class="rar r${t}" title="${RARITY_LABELS[t]}. ${title}">${pips}<em>${RARITY_LABELS[t]}</em>${p ? `<b>${p}</b>` : ""}</span>`;
}

export function renderBattle(input: BattleInput): { html: string; memory: RenderMemory } {
  const { battle: b, assets, prev } = input;
  const memory: RenderMemory = { picks: {}, seen: [...prev.seen], hp: { ...prev.hp }, open: [...prev.open] };
  const showHidden = input.hidden === "on";
  const byUid = new Map([...b.player, ...b.enemy, ...b.bench].map((m) => [m.uid, m]));

  const icon = (m: MonSnap | undefined, cls = "ic") => {
    const u = m ? assets.icon(m.iconKey, m.iconFrame) : "";
    return u ? `<img class="${cls}" src="${u}" alt="">` : "";
  };
  const typeChip = (t: number) => {
    const u = assets.typeBadge(t);
    const label = TYPE_LABELS[t] ?? "?";
    return u ? `<img class="tbadge" src="${u}" alt="${label}">` : `<span class="type" style="background:${TYPE_COLORS[t] ?? "#888"}">${label}</span>`;
  };
  const hpBar = (m: MonSnap, boss?: MonSnap["boss"]) => {
    const to = Math.round(m.hpFraction * 100);
    const from = prev.hp[m.uid] ?? to;
    memory.hp[m.uid] = to;
    const color = to > 50 ? "var(--good)" : to > 20 ? "var(--meh)" : "var(--bad)";
    const ticks = boss && boss.segments > 1 ? Array.from({ length: boss.segments - 1 }, (_, k) => `<b class="tick" style="left:${Math.round(((k + 1) / boss.segments) * 100)}%"></b>`).join("") : "";
    return `<div class="hp" role="img" aria-label="${to}% de HP"><i data-to="${to}" style="width:${from}%;background:${color}"></i>${ticks}</div>`;
  };

  const shinies = b.enemy.filter((f) => f.shiny);
  const hunted = b.enemy.filter((f) => input.hunt?.includes(f.rootSpeciesId));
  let banners = shinies.length ? `<div class="alert shiny" role="alert">✦ Shiny: ${shinies.map((f) => esc(f.name)).join(", ")}</div>` : "";
  if (hunted.length) banners += `<div class="alert hunt" role="alert">Da sua lista de caça: ${hunted.map((f) => esc(f.name)).join(", ")}</div>`;
  let h = banners + nextBiomeSection(input.nextBiome);
  // Seções de consulta ficam recolhidas; o estado aberto sobrevive ao redesenho (uids negativos).
  const fold = (id: number, title: string, body: string) => body
    ? `<details class="more fold" data-uid="${id}"${prev.open.includes(id) ? " open" : ""}><summary>${title}</summary>${body}</details>` : "";

  const wx = WEATHER[b.weather ?? 0], tr = TERRAIN[b.terrain ?? 0];
  const env = [wx, tr].filter(Boolean).map((x) => `<span class="env" title="${x![1]}">${x![0]} ${x![1]}</span>`).join("");
  h += `<section><h2 class="h-env">Jogada sugerida${env ? `<span class="envs">${env}</span>` : ""}</h2><div class="grid picks${input.picks.length > 1 ? " duo" : ""}">`;
  // Troca como jogada: o ativo pode cair neste turno, o ataque não resolve antes, e alguém do banco aguenta bem mais.
  const riskPct = (uid: number) => input.risks.find((r) => r.uid === uid)?.byMove?.pct ?? null;
  const usedBench = new Set<number>();
  const switchFor = (me: MonSnap | undefined, attackWins: boolean): { to: MonSnap; pct: number; mine: number } | null => {
    if (!me || attackWins) return null;
    const mine = riskPct(me.uid);
    if (mine === null || mine < me.hpFraction * 100) return null;
    let best: { to: MonSnap; pct: number; mine: number } | null = null;
    for (const bm of b.bench) {
      const pct = riskPct(bm.uid);
      if (pct === null || usedBench.has(bm.uid) || pct >= bm.hpFraction * 100 || mine - pct < 25) continue;
      if (!best || pct < best.pct) best = { to: bm, pct, mine };
    }
    if (best) usedBench.add(best.to.uid);
    return best;
  };
  const switchCard = (me: MonSnap, sw: { to: MonSnap; pct: number; mine: number }, alt: string) =>
    `<div class="frame pick swapc"><div class="pk">${icon(sw.to, "ic bob")}<div class="who" title="${esc(me.name)} pode cair neste turno">⚠ ${esc(me.name)} em perigo</div>`
    + `<div class="move">Trocar: ${esc(sw.to.name)}</div><span class="mult swp" aria-hidden="true">⇄</span></div>`
    + `<div class="hp2" role="img" aria-label="${esc(sw.to.name)} leva até ${sw.pct}%"><i class="keep" style="width:${Math.max(0, Math.round(sw.to.hpFraction * 100) - sw.pct)}%"></i><i class="hit" style="width:${Math.min(sw.pct, Math.round(sw.to.hpFraction * 100))}%"></i></div>`
    + `<div class="why" title="${esc(sw.to.name)} leva até ${sw.pct}%; ${esc(me.name)} levaria ${sw.mine}%">−${sw.pct}% vs −${sw.mine}%</div>${alt ? `<div class="alt">${alt}</div>` : ""}</div>`;
  let switched = false;
  // Plano só onde a luta importa: chefe, treinador ou inimigo que vale capturar.
  const worthUids = new Set(b.enemy.filter((f) => input.hunt?.includes(f.rootSpeciesId) || (input.dex.get(f.uid)?.reasons.length ?? 0) > 0).map((f) => f.uid));
  const fightMatters = !!b.trainerLeft || b.enemy.some((f) => f.boss) || worthUids.size > 0;
  const planIf = (pl: Plan | undefined) => (fightMatters ? planLine(pl) : "");

  for (const p of input.picks) {
    const me = byUid.get(p.attackerUid);
    if ("none" in p) {
      const sw = switchFor(me, false);
      if (sw && me) { switched = true; h += switchCard(me, sw, ""); continue; }
      h += `<div class="card"><div class="who">${esc(me?.name ?? "?")}</div><div class="why">Sem golpe de dano disponível.</div>${planIf(p.plan)}</div>`;
      continue;
    }
    const target = byUid.get(p.targetUid);
    const key = `${p.moveName}:${p.targetUid}`;
    const changed = prev.picks[p.attackerUid] !== key;
    memory.picks[p.attackerUid] = key;
    const m = multLabel(p.effectiveness);
    const cur = Math.round((target?.hpFraction ?? 1) * 100);
    const hi = Math.round(p.damagePct);
    const lo = Math.round(p.damagePct * MIN_ROLL);
    // Chefe com escudo: o dano para no limite do segmento, então o que conta é quebrar o próximo escudo.
    const shieldAt = target?.boss && target.boss.index > 0 ? Math.round((target.boss.index / target.boss.segments) * 100) : null;
    const koAlways = shieldAt === null && lo >= cur;
    const koMaybe = shieldAt === null && !koAlways && hi >= cur;
    const left = Math.max(0, cur - hi);
    const range = Math.max(0, Math.min(cur, hi) - Math.min(cur, lo));
    const sure = Math.min(cur, lo);
    const verdict = koAlways ? `<b class="ko">nocauteia</b>` : koMaybe ? `<b class="ko maybe">pode nocautear</b>` : "";
    // Golpes para nocautear, dos dois lados (pela rolagem máxima e mínima).
    const need = shieldAt === null ? cur : Math.max(1, cur - shieldAt);
    const hitsMin = hi > 0 ? Math.ceil(need / hi) : 0, hitsMax = lo > 0 ? Math.ceil(need / lo) : 0;
    const mine = hitsMin ? (hitsMin === hitsMax ? `${hitsMin}` : `${hitsMin} a ${hitsMax}`) : "?";
    const risk = input.risks.find((r) => r.uid === p.attackerUid)?.byMove;
    const myCur = Math.round((me?.hpFraction ?? 1) * 100);
    const theirs = risk && risk.pct > 0 ? Math.ceil(myCur / risk.pct) : null;
    const duo = input.picks.length > 1;
    const hits = duo
      ? `<div class="hits">${shieldAt === null ? "Golpes: você" : "🛡 em"} <b>${mine.replace(" a ", "–")}</b>, ele <b>${theirs ?? "?"}</b></div>`
      : `<div class="hits"><span>${shieldAt === null ? "Você" : "Próximo escudo"}: <b>${mine}</b> ${hitsMax === 1 ? "golpe" : "golpes"}</span><span>Ele: <b>${theirs ?? "?"}</b> ${theirs === 1 ? "golpe" : "golpes"}${theirs === null ? " (nenhum golpe visto)" : ""}</span></div>`;
    // Se nocauteia antes de apanhar, atacar resolve; senão avalia a troca.
    const sw = switchFor(me, koAlways && p.actsFirst && b.enemy.length === 1);
    if (sw && me) {
      switched = true;
      h += switchCard(me, sw, `Ou <b>${esc(p.moveName)}</b> ${lo === hi ? `${hi}%` : `${lo}–${hi}%`}${verdict ? `, ${verdict}` : ""}`);
      continue;
    }
    h += `<div class="frame pick${changed ? " flash" : ""}"><div class="pk">${icon(me, "ic bob")}<div class="who">${esc(me?.name ?? "?")} em ${esc(p.targetName)}</div>`
      + `<div class="move">${esc(p.moveName)}${p.hits ? `<small class="mk" title="${String(Math.round(p.hits * 10) / 10).replace(".", ",")} acertos em média, já somados">×${String(Math.round(p.hits * 10) / 10).replace(".", ",")}</small>` : ""}${p.drawback ? `<small class="mk" title="${DRAWBACK[p.drawback][1]}">${DRAWBACK[p.drawback][0]}</small>` : ""}</div><span class="mult ${m.cls}">${m.text}</span></div>`
      + `<div class="dmg" role="img" aria-label="Tira de ${lo} a ${hi}% do HP; o alvo tem ${cur}%"><i class="left" style="width:${left}%"></i><i class="range" style="width:${range}%"></i><i class="sure" style="width:${sure}%"></i></div>`
      + `<div class="why">${p.actsFirst ? '<span class="spd" title="Ataca primeiro" aria-label="ataca primeiro">⚡</span>' : '<span class="spd" title="Ataca depois" aria-label="ataca depois">🐢</span>'}${lo === hi ? `${hi}%` : `${lo}–${hi}%`}${duo ? "" : " do HP"}${verdict ? `, ${verdict}` : ""}${p.variable && !showHidden ? ". Poder variável, valor estimado" : ""}</div>${hits}`
      + (p.ppLeft !== undefined && p.ppLeft <= 3
        ? `<div class="alt"><span class="pp" title="PP restantes deste golpe">⚠ PP ${p.ppLeft}</span>${p.alt ? ` Depois: <b>${esc(p.alt.moveName)}</b> ${p.alt.damagePct}%` : ""}</div>` : "")
      + planIf(p.plan)
      + (p.power ? `<div class="alt power" title="${esc(p.power.name)} usa ${esc(p.power.moveName)}: ${turnsText(p.power.turns)} contando a troca, contra ${turnsText(p.power.now)} agora">⇄ <b>${esc(p.power.name)}</b> ${Math.max(1, Math.round(p.power.turns))}t vs ${Math.max(1, Math.round(p.power.now))}t</div>` : "")
      + `</div>`;
  }
  h += `</div></section>`;

  const tl = b.trainerLeft;
  const trainerBalls = tl && tl.total > 1 ? `<span class="tballs" title="Pokémon do treinador: ${tl.alive} de ${tl.total} de pé">${Array.from({ length: tl.total }, (_, k) => `<i${k < tl.alive ? ' class="on"' : ""}></i>`).join("")}</span>` : "";
  const duoFoes = b.enemy.length > 1;
  const later = b.enemy.some((f) => f.catchLater);
  h += `<section><h2 class="h-env">Inimigos${trainerBalls}</h2>`
    + (later ? `<p class="foes-note">Bola só quando sobrar um inimigo.</p>` : "")
    + `<div class="grid foes${duoFoes ? " duo" : ""}">`;
  for (const f of b.enemy) {
    const isNew = !prev.seen.includes(f.uid);
    if (isNew) memory.seen.push(f.uid);
    const cmp = input.dex.get(f.uid);
    const yours = input.dexIvs.get(f.uid) ?? [0, 0, 0, 0, 0, 0];
    const canCatch = f.catchable !== false || !!f.catchLater;
    const reasons = cmp ? [...(input.hunt?.includes(f.rootSpeciesId) ? ["Na sua lista de caça"] : []), ...cmp.reasons] : [];
    const worth = reasons.length > 0;
    // Selo curto ao lado do nome: o motivo aparece logo abaixo, no bloco de captura.
    const verdictText = f.catchLater ? "Capturar depois" : "Vale capturar";
    const verdict = cmp && canCatch && worth
      ? (duoFoes
        ? `<span class="vstar${f.catchLater ? " later" : ""}" title="${verdictText}" aria-label="${verdictText}">★</span>`
        : `<span class="verdict yes">${verdictText}</span>`)
      : "";
    const hpText = showHidden && Number.isFinite(f.hp) ? `${f.hp}/${f.maxHp}` : `${Math.round(f.hpFraction * 100)}%`;
    const info = [
      showHidden && f.nature !== null ? `<b>${NATURE_NAMES[f.nature] ?? "?"}</b>` : "",
      f.abilityName && f.abilityName !== "?" ? esc(f.abilityName) : "",
      f.teraType !== null ? `Tera ${TYPE_LABELS[f.teraType] ?? "?"}` : "",
    ].filter(Boolean).join(", ");
    const chips = statusBadge(f) + stages(f);
    h += `<div class="card foe${isNew ? " enter" : ""}"><div class="row">${icon(f)}<div class="grow">`
      + `<div class="foe-top"><span class="nm">${esc(f.name)}</span><span class="lv">Nv${f.level}</span>${duoFoes ? "" : verdict}</div>`
      + `<div class="types">${f.types.map(typeChip).join("")}${rarity(f.rarity, f.rarityPct)}${duoFoes ? verdict : ""}</div></div></div>`
      + `<div class="hprow">${hpBar(f, f.boss)}<span class="hpn">${f.boss && f.boss.index > 0 ? `<span class="shield" title="Escudos restantes">🛡${f.boss.index}</span> ` : ""}${hpText}</span></div>`
      + (chips ? `<div class="chips">${chips}</div>` : "")
      + (info ? `<div class="foe-info">${info}</div>` : "")
      + (f.moves.length ? `<div class="mvs">${f.moves.map((mv) => moveChip(f, mv)).join("")}</div>` : "");
    if (worth && canCatch) {
      h += `<div class="catch"><ul class="reasons">${reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`
        + (input.catchCtx && (f.catchRate ?? 0) > 0 ? ballRow(f, input.catchCtx, duoFoes) : "") + `</div>`;
    }
    const ivs = showHidden && f.ivs
      ? `<div class="ivs">${f.ivs.map((v, i) => `<div class="iv"><div class="bar"><i class="${v >= 28 ? "hi" : v <= 6 ? "lo" : ""}" style="height:${Math.round((v / 31) * 100)}%"></i>`
        + `<em style="bottom:${Math.round(((yours[i] ?? 0) / 31) * 100)}%"></em></div><b class="${v === 31 && (yours[i] ?? 0) < 31 ? "perf" : v > (yours[i] ?? 0) ? "up" : ""}"${v === 31 && (yours[i] ?? 0) < 31 ? ' title="31 que você não tem"' : ""}>${v}</b><span>${STAT_LABELS[i]}</span></div>`).join("")}</div>`
      : "";
    if (ivs || cmp) {
      h += `<details class="more" data-uid="${f.uid}"${prev.open.includes(f.uid) ? " open" : ""}><summary>${showHidden ? "IVs e sua Dex" : "Sua Dex"}</summary>${ivs}${cmp ? dexBlock(cmp, showHidden) : ""}</details>`;
    }
    h += `</div>`;
  }
  h += `</div></section>`;

  const mine = b.player.filter((m) => m.moves.some((mv) => mv.category !== 2));
  let movesHtml = "";
  if (mine.length) {
    let h = `<div class="grid">`;
    for (const me of mine) {
      const notable = me.moves.filter((x) => x.category !== 2 && b.enemy.some((f) => { const e = input.effectiveness(f, x.type, me); return e >= 2 || e === 0; }));
      if (!notable.length) continue;
      h += `<div class="card"><div class="who">${esc(me.name)}</div><ul class="mvlist">`;
      for (const mv of notable) {
        h += `<li><span class="mvname">${esc(mv.name)}</span><span class="effs">${b.enemy.map((f) => {
          const e = multLabel(input.effectiveness(f, mv.type, me));
          return `<span class="eff ${e.cls}" title="${esc(f.name)}">${b.enemy.length > 1 ? icon(f, "ic xs") : ""}${e.text}</span>`;
        }).join("")}</span></li>`;
      }
      h += `</ul></div>`;
    }
    movesHtml = h.includes("mvlist") ? h + `</div>` : "";
  }

  const sorted = [...input.risks].sort((x, y) => (y.byMove?.pct ?? y.byType?.mult ?? 0) - (x.byMove?.pct ?? x.byType?.mult ?? 0));
  h += `<section><h2>Dano que seu time pode levar</h2><div class="risks">`;
  for (const r of sorted) {
    const p = byUid.get(r.uid);
    if (!p) continue;
    const pct = r.byMove?.pct ?? null;
    // Barra de HP com o pior golpe visto em vermelho no fim; o nome do golpe fica na dica.
    const hpNow = Math.round(p.hpFraction * 100);
    const hit = pct === null ? 0 : Math.min(hpNow, pct);
    const ko = pct !== null && pct >= hpNow;
    const tip = pct === null ? "Nenhum golpe dele visto ainda" : `Pior golpe visto: ${r.byMove!.name} ${multLabel(r.byMove!.mult).text}, até ${pct}% do HP`;
    const weak = r.byType && r.byType.mult >= 2 ? `<span class="weak" title="Fraco a ${TYPE_LABELS[r.byType.type] ?? "?"}">${typeChip(r.byType.type)}${multLabel(r.byType.mult).text}</span>` : "";
    h += `<div class="risk" title="${esc(tip)}"><div class="row">${icon(p, "ic sm")}<div class="grow"><div class="rname"><strong>${esc(p.name)}</strong>${statusBadge(p)}${stages(p)}${weak}<span class="dmgn${ko ? " ko" : ""}">${pct === null ? "?" : ko ? "KO" : `−${pct}%`}</span></div>`
      + `<div class="hp2" role="img" aria-label="${hpNow}% de HP, pode perder até ${pct ?? 0}%"><i class="keep" style="width:${hpNow - hit}%"></i><i class="hit" style="width:${hit}%"></i></div>`
      + `</div></div></div>`;
  }
  h += `</div><div class="swap">${switched ? "Troca sugerida na jogada acima." : input.swap
    ? `Troca possível: ${icon(byUid.get(input.swap.uid), "ic sm")}${esc(input.swap.name)} leva no máximo ${input.swap.worstPct}% do HP.`
    : "Nenhum Pokémon do banco resiste melhor. Fique com o time atual."}</div></section>`;

  h += fold(-1, "Golpes super efetivos ou sem efeito", movesHtml);
  return { html: h, memory };

  function ballRow(f: MonSnap, c: { balls: number[]; dexCount: number }, compact = false): string {
    // Só as bolas que você tem; a mais barata que chega a 70% (ou a melhor que você tem) fica marcada.
    const owned = BALL_MULTIPLIERS.map((mult, i) => ({ i, p: catchChance(f, mult, c.dexCount) })).filter((x) => c.balls[x.i] > 0);
    if (c.balls[4] > 0) owned.push({ i: 4, p: 1 });
    if (!owned.length) return `<div class="balls"><span class="meta">Sem bolas no inventário.</span></div>`;
    const best = owned.find((x) => x.p >= 0.7) ?? owned.reduce((a, x) => (x.p > a.p ? x : a));
    // Na dupla só a bola sugerida cabe; as outras ficam na dica.
    const shown = compact ? owned.filter((x) => x.i === best.i) : owned;
    const rest = compact ? owned.filter((x) => x.i !== best.i).map(({ i, p }) => `${BALL_NAMES[i]} ${p >= 0.995 ? 100 : Math.round(p * 100)}%`).join(", ") : "";
    const cells = shown.map(({ i, p }) => {
      const u = assets.item(BALL_FRAMES[i]);
      const txt = p >= 0.995 ? "100%" : `${Math.round(p * 100)}%`;
      return `<span class="ball${i === best.i ? " best" : ""}" title="${BALL_NAMES[i]} Ball: ${txt}, você tem ${c.balls[i]}${i === best.i ? ". Sugerida" : ""}${rest ? `. Outras: ${rest}` : ""}">${u ? `<img src="${u}" alt="${BALL_NAMES[i]}">` : `${BALL_NAMES[i]} `}${txt}<small>×${c.balls[i]}</small></span>`;
    }).join("");
    return `<div class="balls" aria-label="Chance de captura por bola">${cells}</div>`;
  }

  function statusBadge(m: MonSnap): string {
    const st = STATUS[m.statusEffect ?? 0];
    return st ? `<span class="st st${m.statusEffect}" title="${st}">${st}</span>` : "";
  }

  function stages(m: MonSnap): string {
    return (m.statStages ?? []).map((v, i) => v ? `<span class="stg ${v > 0 ? "sup" : "sdn"}" title="${STAGE_LABELS[i]} ${v > 0 ? "+" : ""}${v}">${v > 0 ? "+" : ""}${v} ${STAGE_LABELS[i]}</span>` : "").join("");
  }

  function moveChip(f: MonSnap, mv: MonSnap["moves"][number]): string {
    const hits = mv.category !== 2 ? b.player.filter((p) => input.effectiveness(p, mv.type, f) >= 2) : [];
    const title = [showHidden ? "" : "Golpe que ele já usou", TYPE_LABELS[mv.type] ?? "", hits.length ? `super efetivo em ${hits.map((p) => p.name).join(", ")}` : ""].filter(Boolean).join(". ");
    return `<span class="mv${hits.length ? " danger" : ""}" title="${esc(title)}" style="--tc:${TYPE_COLORS[mv.type] ?? "#888"}">${hits.length ? "⚠ " : ""}${esc(mv.name)}</span>`;
  }
}

/** Painel compacto, estilo tela de status: rótulo, valor e selo NOVO ou ✓. */
function dexBlock(c: DexCompare, showHidden: boolean): string {
  const tag = (isNew: boolean) => isNew ? `<span class="tag new">NOVO</span>` : `<span class="tag have" title="Você já tem">✓</span>`;
  const row = (label: string, value: string, end = "") => `<div class="dr"><small>${label}</small><span class="dv">${value}</span>${end}</div>`;
  const rows: string[] = [];
  if (showHidden && c.nature) {
    const n = c.nature.id, r = c.nature.rank;
    const e = natureEffect(n);
    const mods = e ? `<i class="nup">▲${STAT_LABELS[e.up]}</i><i class="ndn">▼${STAT_LABELS[e.down]}</i>` : "";
    const lit = r.rank <= 3 ? 5 : r.rank <= 8 ? 4 : r.rank <= 15 ? 3 : r.rank <= 20 ? 2 : 1;
    const pips = `<span class="grade ${r.verdict === "boa" ? "g" : r.verdict === "ruim" ? "b" : ""}" title="Posição ${r.rank} de 25 para esta espécie">${Array.from({ length: 5 }, (_, k) => `<i${k < lit ? ' class="on"' : ""}></i>`).join("")}</span>`;
    rows.push(row("Natureza", `${NATURE_NAMES[n] ?? "?"}${mods}`, pips + tag(c.nature.isNew)));
  }
  rows.push(row("Habilidade", esc(c.ability.name), tag(c.ability.isNew)));
  rows.push(row("Passiva", c.passive.unlocked ? "Liberada" : `<span title="Doces do starter">🔒 ${c.passive.candies} ${plural(c.passive.candies, "doce", "doces")}</span>`));
  const extra = [c.newSpecies ? "ESPÉCIE NOVA" : "", c.newShiny ? "SHINY NOVO" : ""].filter(Boolean).map((x) => `<span class="tag new">${x}</span>`).join("");
  return `<div class="dexcmp">${extra ? `<div class="head">${extra}</div>` : ""}${rows.join("")}</div>`;
}
