// Seções da aba Batalha fora da luta: time, starters, builds, golpe novo, encontro, GTS e próximo bioma.
import { BIOME_NAMES, NATURE_NAMES, natureEffect } from "../constants";
import type { IdealSet } from "../moveset";
import type { TeamAnalysis } from "../type-chart";
import type { CatchPick, Upgrade } from "../catch-suggest";
import type { TeraPick } from "../tera";
import type { GtsRow } from "../gts";
import type { EncounterAdvice } from "../encounter";
import { abilityName, type BuildAdvice } from "../build-advice";
import type { LearnAdvice } from "../learn";
import { ROLE_TIPS, type StarterPick, type TeamSuggestion, type TierRow } from "../starters";
import type { MonSnap } from "../types";
import type { Assets } from "./assets";
import { RARITY_LABELS, STAT_LABELS, TYPE_COLORS, TYPE_LABELS, esc } from "./text";

export type UpcomingEvo = { name: string; into: string | null; level: number; left: number; conditional: boolean };

export type NextBiome = { biome: number; chanceNoMap: number; huntNames: string[]; uncaught: number; catches: string[]; catchScore: number; trainer: number; best?: boolean };

export function teamSection(t: TeamAnalysis | null | undefined, assets: { typeBadge(t: number): string; icon(key: string, frame: string): string }, wrap = true, evos: UpcomingEvo[] = [], catches: CatchPick[] = [], teras: TeraPick[] = []): string {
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
  const names = (xs: number[]) => xs.map((x) => TYPE_LABELS[x] ?? "?").join(", ");
  const catchRow = catches.length ? `<div class="tm-row cov tm-catch">Capturar:${catches.map((c) => {
    const tip = [c.stage !== c.name ? `Evolui para ${c.stage}` : "", ...(c.swap ? swapLines(c.swap) : [c.role ? `O time precisa: ${c.role}` : "", c.covers.length ? `Cobre ${names(c.covers)}` : "", c.resists.length ? `Resiste a ${names(c.resists)}` : ""]),
      `${RARITY_LABELS[c.tier] ?? ""}${c.biome == null ? ", aparece aqui" : `, aparece em ${BIOME_NAMES[c.biome] ?? `Bioma ${c.biome}`}`}`].filter(Boolean).join("\n");
    const icon = assets.icon(c.iconKey, c.iconFrame);
    return `<span class="ct r${c.tier}${c.biome == null ? " here" : ""}" title="${esc(`${c.name}\n${tip}`)}">${icon ? `<img src="${icon}" alt="">` : `<b>${esc(c.name)}</b>`}${c.biome == null ? "" : "<i>→</i>"}</span>`;
  }).join("")}</div>` : "";
  const teraRow = teras.length ? `<div class="tm-row cov tera">Tera:${teras.map((p) => {
    const ok = p.current === p.type;
    const tip = [`${p.name}: Tera ${TYPE_LABELS[p.type] ?? "?"}`, ok ? "já é o atual" : p.current != null ? `atual ${TYPE_LABELS[p.current] ?? "?"}` : "",
      p.offense ? `+${p.offense}% de dano nos golpes` : "", p.defense.length ? `resiste a ${p.defense.map((x) => TYPE_LABELS[x] ?? "?").join(", ")}` : ""].filter(Boolean).join(". ");
    const icon = assets.icon(p.iconKey, p.iconFrame);
    return `<span class="tp${ok ? " ok" : ""}" title="${esc(tip)}">${icon ? `<img src="${icon}" alt="">` : ""}${chip(p.type)}</span>`;
  }).join("")}</div>` : "";
  const card = `<div class="card">${evoRows}<h3 class="tm-h">Fraquezas em comum</h3>${shared}<h3 class="tm-h">Tipos sem golpe super efetivo</h3>${cover}${catchRow}${teraRow}</div>`;
  return wrap ? `<details class="sec" data-fold="team" open><summary><h2>Seu time</h2></summary>${card}</details>` : card;
}

/** Natureza, habilidade e passiva para cada starter escolhido. Detalhes nos tooltips. */
export function buildSection(list: BuildAdvice[], assets: Assets): string {
  if (!list.length) return "";
  const SLOT = { 1: "1", 2: "2", 4: "H" } as Record<number, string>;
  const rows = list.map((b) => {
    const icon = assets.icon(b.iconKey, b.iconFrame);
    let nat = "";
    if (b.nature) {
      const e = natureEffect(b.nature.id);
      const tip = [e ? `+${STAT_LABELS[e.up]} −${STAT_LABELS[e.down]}` : "Neutra", b.nature.pct != null ? `${b.nature.pct}% na Smogon` : "Pelos atributos",
        b.nature.best ? `Melhor: ${b.nature.best} (bloqueada)` : ""].filter(Boolean).join(". ");
      nat = `<span class="bd-nat${b.nature.best ? " alt" : ""}" title="${esc(tip)}">${esc(NATURE_NAMES[b.nature.id] ?? "?")}${e ? `<i>+${STAT_LABELS[e.up]}</i>` : ""}</span>`;
    }
    const ab = b.ability ? `<span class="bd-ab${b.ability.best ? " alt" : ""}" title="${esc([`Habilidade ${SLOT[b.ability.slot] ?? "?"}`, b.ability.pct != null ? `${b.ability.pct}% na Smogon` : "", b.ability.best ? `Melhor: ${b.ability.best} (bloqueada)` : ""].filter(Boolean).join(". "))}">`
      + `${esc(abilityName(b.ability.id))}<i>${SLOT[b.ability.slot] ?? ""}</i></span>` : "";
    const p = b.passive;
    const ps = p.state === "on" ? ["on", "P ✓", `Passiva ${p.name} ligada`]
      : p.state === "enable" ? ["go", "Ligar P", `Ligue a passiva ${p.name}`]
      : p.state === "bad" ? ["bad", "P ✕", `Deixe a passiva ${p.name} desligada: atrapalha`]
      : ["lock", `P ${Math.min(p.candy, p.need)}/${p.need}`, `Passiva ${p.name} bloqueada: ${p.candy} de ${p.need} doces`];
    return `<div class="bd-row" title="${esc(b.finalName && b.finalName !== b.name ? `Para ${b.finalName}` : b.name)}">${icon ? `<img class="bd-ic" src="${icon}" alt="">` : `<b>${esc(b.name)}</b>`}`
      + `${nat}${ab}<span class="bd-p ${ps[0]}" title="${esc(ps[2])}">${ps[1]}</span></div>`;
  }).join("");
  return `<details class="sec" data-fold="builds" open><summary><h2>Ajustes do time</h2></summary><div class="card bd">${rows}</div></details>`;
}

const PIN = "📌";

export function starterSection(t: TeamSuggestion | null | undefined, assets: Assets, ui: { max: number; type: number | null; pins?: number[]; eternatus?: boolean; hunt?: boolean; cheap?: boolean; canHunt?: boolean; pkrs?: boolean; canPkrs?: boolean; style?: string | null } = { max: 6, type: null }, tiers: TierRow[] | null = null): string {
  if (t === undefined) return "";
  const chip = (x: number) => {
    const u = assets.typeBadge(x);
    return u ? `<img class="tbadge sm" src="${u}" alt="${TYPE_LABELS[x] ?? "?"}">` : `<span class="type" style="background:${TYPE_COLORS[x] ?? "#888"}">${TYPE_LABELS[x] ?? "?"}</span>`;
  };
  const ic = (k: string, f: string) => { const src = k ? assets.icon(k, f) : ""; return src ? `<img class="ic" src="${src}" alt="">` : '<span class="ic"></span>'; };
  const pins = ui.pins ?? [];
  const acts = (id: number, name: string) => `<div class="st-act"><button type="button" data-st-pin="${id}" aria-pressed="${pins.includes(id)}" title="${pins.includes(id) ? `Soltar ${esc(name)}` : `Sempre incluir ${esc(name)}`}">${PIN}</button>`
    + `<button type="button" data-st-ban="${id}" title="Nunca sugerir ${esc(name)}">✕</button></div>`;
  const next = t && t.variants > 1 ? `<button type="button" class="st-next" data-st-next title="Outra sugestão (${t.variant + 1}/${t.variants})">↻${t.variant ? `<small>${t.variant + 1}</small>` : ""}</button>` : "";
  const controls = `<div class="st-ctl"><div class="seg" role="group" aria-label="Máximo de Pokémon">${[1, 2, 3, 4, 5, 6].map((n) => `<button type="button" data-st-max="${n}" aria-pressed="${n === ui.max}" title="Até ${n} Pokémon">${n}</button>`).join("")}</div>${next}`
    + `<select class="st-type" aria-label="Tier list por tipo"><option value="">Tipo…</option>${TYPE_LABELS.slice(0, 18).map((l, i) => `<option value="${i}"${ui.type === i ? " selected" : ""}>${l}</option>`).join("")}</select></div>`;
  const tog = (k: string, on: boolean | undefined, label: string, tip: string) => `<button type="button" class="chipbtn sm" data-st-tog="${k}" aria-pressed="${!!on}" title="${tip}">${label}</button>`;
  const toggles = `<div class="st-togs">${tog("eternatus", ui.eternatus, "vs Eternatus", "Prioriza quem bate super efetivo ou resiste a Dragão e Veneno, o chefe final do Clássico")}`
    + (ui.canHunt ? tog("hunt", ui.hunt, "★ Caça", "Prioriza os Pokémon da sua lista de caça") : "")
    + (ui.canPkrs ? tog("pkrs", ui.pkrs, "PKRS", "Inclui o melhor starter com Pokérus hoje: ganha mais experiência na run") : "")
    + tog("cheap", ui.cheap, "Baratos", "Lista dos melhores de 1 a 2 pontos fora do time")
    + [["offense", "Ofensivo", "Mais atacantes e rápidos"], ["bulk", "Robusto", "Tanques e menos fraquezas em comum"], ["star", "Estrela", "Um starter forte carrega, o resto completa"]]
      .map(([k, l, tip]) => `<button type="button" class="chipbtn sm" data-st-style="${k}" aria-pressed="${ui.style === k}" title="${tip}">${l}</button>`).join("") + `</div>`;
  const head = (pts: string) => `<h2 class="h-env">Sugestão de time${pts ? `<span class="st-pts">${pts}</span>` : ""}</h2>${controls}${toggles}`;
  const roleChips = (p: StarterPick) => p.roles.map((r) => `<span class="st-role" title="${esc(ROLE_TIPS[r] ?? r)}">${esc(r.slice(0, 3))}</span>`).join("");
  const tierList = tiers && ui.type !== null
    ? `<h2 class="h-env st-th">Tier ${esc(TYPE_LABELS[ui.type] ?? "?")}${t?.banned.length ? `<span class="st-pts st-bn" title="Excluídos: ${esc(t.banned.map((b) => b.name).join(", "))}">✕ ${t.banned.length}</span>` : ""}</h2><div class="frame starters">${tiers.length ? tiers.map((r) => `<div class="st-row st-tl${r.fits ? "" : " nofit"}" title="${esc([r.final !== r.name ? `${r.name} → ${r.final}` : r.name, ...r.reasons.map((x) => x.tip), r.fits ? "" : "Não cabe nos pontos que sobram"].filter(Boolean).join(". "))}">`
      + `<small class="mtier t${r.tier}">${r.tier}</small>${ic(r.iconKey, r.iconFrame)}<div class="st-main"><div class="st-name"><b>${esc(r.name)}</b>${r.final !== r.name ? `<small>→ ${esc(r.final)}</small>` : ""}</div></div>`
      + `<div class="st-side st-inline"><span class="st-cost">${r.cost}</span><span class="st-score">${r.score}</span>${acts(r.id, r.name)}</div></div>`).join("") : `<div class="why">Nenhum seu desse tipo.</div>`}</div>` : "";
  if (!t || !t.picks.length) return `<section>${head("")}<div class="card"><div class="why">Nenhum starter cabe nos pontos${t?.filter ? ` (${esc(t.filter)})` : ""}.</div></div>${tierList}</section>`;
  const rows = t.picks.map((p) => `<div class="st-row${p.locked ? " lock" : ""}">${ic(p.iconKey, p.iconFrame)}<div class="st-main">`
    + `<div class="st-name">${p.locked ? '<span class="st-ok" title="Já no seu time">✓</span>' : p.pinned ? `<span class="st-ok" title="Fixado">${PIN}</span>` : ""}<b>${esc(p.name)}</b>${p.final !== p.name ? `<small>→ ${esc(p.final)}</small>` : ""}${p.pokerus ? '<span class="pkrs">PKRS</span>' : ""}</div>`
    + `<div class="st-types">${p.types.map(chip).join("")}</div>`
    + (p.reasons.length || p.roles.length ? `<div class="st-tags">${roleChips(p)}${p.reasons.map((r) => `<span title="${esc(r.tip)}">${esc(r.tag)}</span>`).join("")}</div>` : "")
    + (p.alt ? `<div class="st-alt" title="${esc(p.alts.map((a) => `${a.p.name}${a.p.final !== a.p.name ? ` (${a.p.final})` : ""}: ${a.p.cost} pt, nota ${a.p.score}, time ${a.delta >= 0 ? "+" : ""}${a.delta}`).join("\n"))}">ou ${esc(p.alt.name)}</div>` : "")
    + `</div><div class="st-side"><span class="st-cost" title="Custo em pontos">${p.cost}</span><span class="st-score" title="Nota do starter">${p.score}</span>${p.locked ? "" : acts(p.id, p.name)}</div></div>`).join("");
  const shared = t.shared.length
    ? `<div class="st-foot" title="Fraquezas em comum no time">⚠ ${t.shared.slice(0, 3).map((s) => `<span class="st-w">${chip(s.type)} ×${s.count}</span>`).join(" ")}</div>` : "";
  const missing = t.missing.length ? `<div class="st-foot st-miss" title="Nenhum membro cobre esse papel">Falta: ${t.missing.map(esc).join(", ")}</div>` : "";
  const cheap = ui.cheap
    ? `<h2 class="h-env st-th">Baratos</h2><div class="frame starters">${t.cheap.length ? t.cheap.map((r) => `<div class="st-row st-tl" title="${esc([r.final !== r.name ? `${r.name} → ${r.final}` : r.name, ...r.reasons.map((x) => x.tip)].join(". "))}">`
      + `${ic(r.iconKey, r.iconFrame)}<div class="st-main"><div class="st-name"><b>${esc(r.name)}</b>${r.final !== r.name ? `<small>→ ${esc(r.final)}</small>` : ""}</div></div>`
      + `<div class="st-side st-inline"><span class="st-cost">${r.cost}</span><span class="st-score">${r.score}</span>${acts(r.id, r.name)}</div></div>`).join("") : `<div class="why">Nenhum de 1 a 2 pontos.</div>`}</div>` : "";
  const banned = t.banned.length
    ? `<button type="button" class="st-foot st-unban" data-st-unban title="Excluídos: ${esc(t.banned.map((b) => b.name).join(", "))}. Clique para liberar todos">✕ ${t.banned.length}</button>` : "";
  return `<section>${head(`${t.spent}/${t.budget}${t.filter ? ` · ${esc(t.filter)}` : ""}`)}`
    + `<div class="frame starters" title="Nota: força no PokeRogue do estágio final com os golpes de ovo e a passiva que você liberou, tiers da DexBattler, IVs e Pokérus. ✓ = já no seu time; o resto completa.">${rows}`
    + `<div class="st-foot" title="Tipos que o time acerta super efetivo">Cobre ${t.covers.length}/18 tipos</div>${shared}${missing}${banned}</div>${tierList}${cheap}</section>`;
}

function swapLine(a: LearnAdvice): string {
  const out = a.rows.find((r) => r.name === a.replace && !r.isNew), inn = a.rows.find((r) => r.isNew);
  const tag = (r?: LearnAdvice["rows"][number]) => (r ? `<small class="mtier t${r.tier}" title="${esc(r.tierTip)}">${r.tier}</small>` : "");
  return `${esc(a.replace ?? "")}${tag(out)} <span class="sw-arrow" aria-label="por">→</span> ${esc(inn?.name ?? "")}${tag(inn)}`;
}

export function learnSection(a: LearnAdvice | null | undefined): string {
  if (!a) return "";
  const max = Math.max(1, ...a.rows.map((r) => r.value));
  const rows = a.rows.map((r) => `<div class="lm${r.isNew ? " new" : ""}${r.name === a.replace ? " out" : ""}"><b>${r.isNew ? "＋ " : ""}${esc(r.name)}<small class="mtier t${r.tier}" title="${esc(r.tierTip)}">${r.tier}</small></b>`
    + `<span class="rseg" title="Valor ${r.value}">${Array.from({ length: 5 }, (_, k) => `<i${k < Math.round((r.value / max) * 5) ? ' class="on"' : ""}></i>`).join("")}</span></div>`).join("");
  return `<section><h2>Golpe novo para ${esc(a.mon)}</h2><div class="frame learn"><div class="move" style="font-size:20px">${a.replace ? swapLine(a) : "Não vale aprender"}</div>`
    + `${a.replace ? "" : `<div class="why">${esc(a.reason)}</div>`}${rows}</div></section>`;
}

/** Set ideal: por Pokémon, o que trocar com Memory Mushroom, na ordem do maior ganho. O motivo fica no tooltip. */
export function setsSection(sets: { list: IdealSet[]; pending: number }, assets: Assets): string {
  const rows = sets.list.filter((s) => s.swaps.length).sort((a, b) => b.swaps[0].gain - a.swaps[0].gain);
  if (!rows.length && !sets.pending) return "";
  const wait = sets.pending ? `<div class="why">Calculando golpes…</div>` : "";
  const src = { egg: "🥚", tm: "💿", level: "" } as const;
  const body = rows.map((s) => {
    const ic = assets.icon(s.iconKey, s.iconFrame);
    const all = s.moves.map((m) => `${m.isNew ? "＋ " : ""}${m.move.name}: ${m.why}`).join("\n");
    return `<div class="is-row"><span class="is-ic" title="${esc(`${s.name}\n${all}`)}">${ic ? `<img class="ic sm" src="${ic}" alt="${esc(s.name)}">` : `<b>${esc(s.name)}</b>`}</span><div class="is-sw">`
      + s.swaps.map((w) => `<div title="${esc(`${w.in.name}: ${w.why}\n${w.out.name}: ${w.whyOut}`)}"><s>${esc(w.out.name)}</s> <span class="sw-arrow" aria-label="por">→</span> <b>${esc(w.in.name)}</b>${src[w.in.source ?? "level"]}</div>`).join("")
      + `</div></div>`;
  }).join("");
  return `<details class="sec" data-fold="sets" open><summary><h2 title="Melhores 4 golpes entre os atuais e os que dá para reaprender. Cada troca custa um Memory Mushroom.">Golpes a reaprender</h2></summary><div class="card is">${body}${wait}</div></details>`;
}

/** Encontro misterioso: nome e a opção sugerida; o motivo fica no tooltip. */
export function encounterSection(a: EncounterAdvice | null): string {
  if (!a) return "";
  const n = a.pick !== null ? `<i class="me-n">${a.pick + 1}</i>` : "";
  return `<section><h2>Evento</h2><div class="card me${a.warn ? " warn" : ""}" title="${esc(a.tip)}"><span class="me-t">${esc(a.name)}</span><span class="me-p">${n}<b>${esc(a.label)}</b></span></div></section>`;
}

/** Por que trocar: uma linha por motivo, só o que muda. */
export function swapLines(u: Upgrade): string[] {
  const names = (xs: number[]) => xs.map((x) => TYPE_LABELS[x] ?? "?").join(", ");
  const w = u.why;
  return [
    `No lugar de ${u.out.name}`,
    w.bst[0] !== w.bst[1] ? `Total ${w.bst[0]} vs ${w.bst[1]}` : "",
    w.iv && Math.abs(w.iv[0] - w.iv[1]) >= 10 ? `IVs ${w.iv[0]} vs ${w.iv[1]}` : "",
    w.covers.length ? `Cobre ${names(w.covers)}` : "", w.loses.length ? `Perde cobertura de ${names(w.loses)}` : "",
    w.fixes.length ? `Tira fraqueza a ${names(w.fixes)}` : "", w.adds.length ? `Cria fraqueza a ${names(w.adds)}` : "",
    w.outNoStab ? `${u.out.name} não tem golpe STAB forte` : w.outFewMoves ? `${u.out.name} tem menos de 2 golpes de dano` : "",
  ].filter(Boolean);
}

/** GTS: uma linha por membro com 3 ofertas; o número é o total da forma final contra o seu, o resto vai no tooltip. */
export function gtsSection(rows: GtsRow[] | null, assets: Assets): string {
  if (!rows || !rows.length) return "";
  const ic = (m: MonSnap) => { const u = assets.icon(m.iconKey, m.iconFrame); return u ? `<img src="${u}" alt="">` : ""; };
  const body = rows.map((r) => `<div class="gx-row${r.keep ? " keep" : ""}"><span class="gx-me" title="${esc(`${r.mine.name} Nv${r.mine.level}${r.carry ? "\nÉ quem mais bate no time" : ""}${r.keep ? "\nNenhuma oferta compensa" : ""}`)}">${ic(r.mine)}${r.keep ? `<b>manter</b>` : ""}</span><span class="gx-arr" aria-hidden="true">→</span><div class="gx-offers">`
    + r.offers.map((o, i) => {
      const e = o.mon.nature != null ? natureEffect(o.mon.nature) : null;
      const delta = o.finalBst - r.mineBst;
      // Uma informação por linha, na ordem em que se decide: o que vira, quanto ganha, IVs e natureza, e por que vale.
      const nat = o.mon.nature != null ? `${NATURE_NAMES[o.mon.nature]}${e ? ` ▲${STAT_LABELS[e.up]} ▼${STAT_LABELS[e.down]}` : ""}${o.natureVerdict ? `, ${o.natureVerdict}` : ""}` : "";
      const tip = [
        `${o.best ? "★ " : ""}${o.mon.name} Nv${o.mon.level}${o.finalName !== o.mon.name ? ` → ${o.finalName}` : ""}`,
        `Total ${delta >= 0 ? "+" : ""}${delta}${o.ivSum !== null ? ` · IVs ${o.ivSum}` : ""}`,
        nat,
        o.reasons.length ? `🔵 ${o.reasons.map((x) => x.split(" | ")[0]).join(", ")}` : "",
        o.fit ? `🟢 ${o.fit}` : "",
      ].filter(Boolean).join("\n");
      const marks = (o.reasons.length ? `<i class="m-dex"></i>` : "") + (o.strongFit ? `<i class="m-fit"></i>` : "");
      return `<span class="gx-o${o.best ? " best" : i === 0 && o.score > 0 ? " top" : ""}" tabindex="0" title="${esc(tip)}">${ic(o.mon)}`
        + `${o.mon.shiny ? `<i class="gx-sh">✦</i>` : ""}${marks ? `<span class="gx-m">${marks}</span>` : ""}`
        + `<span class="gx-n"><b class="${delta > 0 ? "pos" : ""}">${delta > 0 ? "+" : ""}${delta}</b>${o.ivSum !== null ? `<small>${o.ivSum}</small>` : ""}</span></span>`;
    }).join("") + `</div></div>`).join("");
  return `<details class="sec" data-fold="gts" open><summary><h2>GTS</h2></summary><div class="card gts">${body}</div></details>`;
}

export function nextBiomeSection(list: NextBiome[] | null | undefined): string {
  if (!list || !list.length) return "";
  const pct = (p: number) => `${p >= 0.1 ? Math.round(p * 100) : (p * 100).toFixed(1).replace(".", ",")}%`;
  return `<details class="sec" data-fold="next" open><summary><h2>Próximo bioma</h2></summary><div class="grid">${list.map((n) => {
    const tip = [n.catches.length ? `Bons pro time: ${n.catches.join(", ")}` : "Nenhuma captura que tape buraco do time", `Treinadores em ~${Math.round(n.trainer * 100)}% das ondas comuns`].join(". ");
    return `<div class="card nb${n.huntNames.length ? " hunt" : ""}${n.best ? " best" : ""}" title="${esc(tip)}"><div class="name">${n.best ? "★ " : ""}${esc(BIOME_NAMES[n.biome] ?? `Bioma ${n.biome}`)}<span class="lv">${pct(n.chanceNoMap)} sem Mapa</span></div>`
    + (n.huntNames.length ? `<ul class="reasons"><li>Caça: ${n.huntNames.map(esc).join(", ")}</li></ul>` : "")
    + (n.catches.length ? `<div class="meta nb-c">◎ ${esc(n.catches.slice(0, 2).join(", "))}</div>` : "")
    + `<div class="meta">${n.uncaught} ${n.uncaught === 1 ? "espécie que falta" : "espécies que faltam"} na sua Dex</div></div>`;
  }).join("")}</div>`
    + `<p class="meta">Com Mapa você escolhe entre os que aparecerem.</p></details>`;
}
