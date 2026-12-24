// Seções da aba Batalha fora da luta: time, starters, builds, golpe novo, encontro, GTS e próximo bioma.
import { lazy, num, tx } from "../i18n";
import { NATURE_NAMES, biomeName, natureEffect, sum } from "../constants";
import { biases, checkAll } from "../accuracy";
import { BALL_NAMES } from "../catch";
import type { Check, Throw } from "../check";
import type { FightPlan } from "../fights";
import type { IdealSet } from "../moveset";
import type { TeamAnalysis } from "../type-chart";
import type { CatchPick, Upgrade } from "../catch-suggest";
import type { TeraPick } from "../tera";
import type { GtsRow } from "../gts";
import type { EncounterAdvice } from "../encounter";
import { abilityName, type BuildAdvice } from "../build-advice";
import type { LearnAdvice } from "../learn";
import { ROLE_TIPS, type StarterPick, type TeamSuggestion, type TierRow } from "../starters";
import type { Accuracy, MonSnap } from "../types";
import type { Assets } from "./assets";
import { RARITY_LABELS, STAT_LABELS, TYPE_LABELS, esc, typeNames, typeTag } from "./text";

export type UpcomingEvo = { name: string; into: string | null; level: number; left: number; conditional: boolean };

export type NextBiome = { biome: number; chanceNoMap: number; huntNames: string[]; uncaught: number; catches: string[]; catchScore: number; trainer: number; /** Parte dos encontros que o time não vence com folga, de 0 a 1, e os piores. */ danger: number; threats: string[]; best?: boolean };

const line = (label: string, body: string, tip = "") => `<div class="ln"${tip ? ` title="${esc(tip)}"` : ""}><i>${label}</i><div>${body}</div></div>`;

export type TeamExtras = {
  party?: MonSnap[]; kos?: Record<string, number>; faints?: Record<string, number>; warns?: Map<number, string[]>;
  evos?: UpcomingEvo[]; catches?: CatchPick[];
};

type TeamAssets = { typeBadge(t: number): string; icon(key: string, frame: string): string };

/** Quem está no time, com nocautes e alertas de item. */
export function membersSection(assets: TeamAssets, x: TeamExtras): string {
  const party = x.party ?? [], top = Math.max(0, ...party.map((m) => x.kos?.[m.name] ?? 0));
  if (!party.length) return "";
  return shutFold("members", tx("Membros e nocautes"), String(party.length), `<ul class="mb">${party.map((m) => {
    const ko = x.kos?.[m.name] ?? 0, down = x.faints?.[m.name] ?? 0, warn = x.warns?.get(m.uid) ?? [], ic = assets.icon(m.iconKey, m.iconFrame);
    return `<li>${ic ? `<img src="${ic}" alt="">` : ""}<span class="grow"><b>${esc(m.name)}</b> <small>${tx`Nv ${m.level}`}</small>${warn.map((w) => `<small class="warn">${esc(w)}</small>`).join("")}</span>`
      + `<span class="mb-n"><b${ko > 0 && ko === top ? ' class="top"' : ""}>${ko} ${ko === 1 ? tx("nocaute") : tx("nocautes")}</b>${down ? `<small>${tx`desmaiou ${down} ${down === 1 ? tx("vez") : tx("vezes")}`}</small>` : ""}</span></li>`;
  }).join("")}</ul>`);
}

/** A melhor Tera de cada um, com o ganho ao lado. */
export function terasSection(teras: TeraPick[], assets: TeamAssets): string {
  return shutFold("teras", tx("Melhor Tera de cada um"), String(teras.length), teras.length ? `<ul class="mb">${teras.map((p) => {
    const ok = p.current === p.type, icon = assets.icon(p.iconKey, p.iconFrame);
    const tip = [ok || p.current == null ? "" : tx`atual ${TYPE_LABELS[p.current] ?? "?"}`, p.defense.length ? tx`resiste a ${typeNames(p.defense)}` : ""].filter(Boolean).join(". ");
    return `<li${tip ? ` title="${esc(tip)}"` : ""}>${icon ? `<img src="${icon}" alt="">` : ""}<span class="grow"><b>${esc(p.name)}</b>${p.offense ? `<br><small>${tx`+${p.offense}% de dano nos golpes`}</small>` : ""}</span><span class="mb-n">${typeTag(assets, p.type)}${ok ? `<small>${tx("já é o atual")}</small>` : ""}</span></li>`;
  }).join("")}</ul>` : "");
}

/** Até aqui a lista de tipos cabe em duas linhas; no começo da run faltam quase todos. */
const MAX_TYPES = 6;

/** Buracos do time: fraquezas em comum, tipos sem golpe, o que capturar, Tera e evoluções. */
export function teamSection(t: TeamAnalysis | null | undefined, assets: TeamAssets, x: TeamExtras = {}): string {
  if (!t && !x.party?.length) return "";
  const chip = (n: number) => typeTag(assets, n);
  const rows: string[] = [];
  if (t) {
    for (const w of t.shared) rows.push(line(tx`${w.weak.length} fracos a`, chip(w.type), `${w.weak.join(", ")}\n${tx("Ninguém resiste")}`));
    if (t.uncovered.length) rows.push(line(tx("Ninguém acerta"), t.uncovered.slice(0, MAX_TYPES).map(chip).join("") + (t.uncovered.length > MAX_TYPES ? `<span class="dim">${tx`e mais ${t.uncovered.length - MAX_TYPES}`}</span>` : ""), `${tx("Tipos que nenhum golpe do time acerta super efetivo")}\n${typeNames(t.uncovered)}`));
    if (t.uncovered.length && t.suggest.length) rows.push(line(tx("Consiga golpes"), t.suggest.slice(0, 3).map((s) => `<span title="${tx`Golpes de ${TYPE_LABELS[s.type] ?? "?"} acertam super efetivo ${s.covers.length} desses tipos`}">${chip(s.type)}</span>`).join("")));
  }
  const todo = x.catches?.find((k) => k.biome == null), more = x.catches?.filter((k) => k !== todo) ?? [];
  if (more.length) rows.push(line(todo ? tx("Outras capturas") : tx("Boas capturas"), more.map((k) => {
    const tip = [k.stage !== k.name ? tx`Evolui para ${k.stage}` : "", ...(k.swap ? swapLines(k.swap) : [k.role ? tx`O time precisa: ${k.role}` : "", k.covers.length ? tx`Cobre ${typeNames(k.covers)}` : "", k.resists.length ? tx`Resiste a ${typeNames(k.resists)}` : ""]),
      `${RARITY_LABELS[k.tier] ?? ""}${k.biome == null ? tx(", aparece aqui") : tx`, aparece em ${biomeName(k.biome)}`}`].filter(Boolean).join("\n");
    const icon = assets.icon(k.iconKey, k.iconFrame);
    return `<span class="ct r${k.tier}${k.biome == null ? " here" : ""}" title="${esc(`${k.name}\n${tip}`)}">${icon ? `<img src="${icon}" alt="">` : ""}<b>${esc(k.name)}</b><small>${k.biome == null ? tx("aqui") : esc(biomeName(k.biome))}</small></span>`;
  }).join("")));
  for (const e of x.evos ?? []) rows.push(line(tx("Evolui"), `<b>${esc(e.name)}</b><span class="dim">${tx`no Nv${e.level}, ${e.left === 1 ? tx("falta 1") : tx`faltam ${e.left}`}${e.conditional ? tx(", com condição") : ""}`}</span>`, e.into ? tx`Vira ${e.into}` : ""));
  return rows.length ? `<section class="gaps"><h2>${tx("Buracos do time")}</h2>${rows.join("")}</section>` : "";
}

export type Todo = { icon: string; name: string; act: string; why: string; tip: string };

/** Um golpe sugerido já faz o item de tipo servir? Então não há o que avisar. */
export const movesFix = (sets: IdealSet[], uid: number, moveType?: number): boolean =>
  moveType !== undefined && !!sets.find((s) => s.uid === uid)?.moves?.some((m) => m.move.category !== 2 && m.move.type === moveType);

/** O que dá para resolver agora, do mais urgente ao menos: golpe para reaprender, item inútil e captura deste bioma. */
export function runTodos(assets: { icon(key: string, frame: string): string }, sets: IdealSet[], warns: { mon: MonSnap; item: string; warn: string; moveType?: number }[], catches: CatchPick[]): Todo[] {
  const swaps = sets.filter((s) => s.swaps.length).sort((a, b) => b.swaps[0].gain - a.swaps[0].gain).slice(0, 2).map((s): Todo => {
    const w = s.swaps[0];
    return { icon: assets.icon(s.iconKey, s.iconFrame), name: s.name, act: tx`Ensine ${w.in.name} a ${s.name}`, why: `${tx("no lugar de")} ${esc(w.out.name)}${w.evo ? tx`, para virar ${esc(w.evo)}` : ""}`, tip: `${s.name}\n${w.in.name}: ${w.why}\n${w.out.name}: ${w.whyOut}\n${tx("Custa um Memory Mushroom")}` };
  });
  const items = warns.filter((w) => !movesFix(sets, w.mon.uid, w.moveType)).slice(0, 2).map((w): Todo => ({ icon: assets.icon(w.mon.iconKey, w.mon.iconFrame), name: w.mon.name, act: tx`Tire ${w.item} de ${w.mon.name}`, why: esc(w.warn), tip: `${w.mon.name}: ${w.item}\n${w.warn}` }));
  const here = catches.filter((k) => k.biome == null).slice(0, 1).map((k): Todo => ({ icon: assets.icon(k.iconKey, k.iconFrame), name: k.name, act: tx`Capture ${k.name}`,
    why: k.swap ? tx`no lugar de ${esc(k.swap.out.name)}` : k.role ? tx`o time precisa: ${esc(k.role)}` : tx("aparece neste bioma"), tip: [k.name, ...(k.swap ? swapLines(k.swap) : []), tx("Aparece neste bioma")].join("\n") }));
  return [...swaps, ...items, ...here];
}

export function todoSection(list: Todo[], pending = false): string {
  if (!list.length) return pending ? `<section><h2>${tx("Para fazer")}</h2><div class="why">${tx("Calculando golpes…")}</div></section>` : "";
  return `<section><h2>${tx("Para fazer")}<span>${list.length}</span></h2><div class="todo">${list.map((t) => `<div tabindex="0" title="${esc(t.tip)}">${t.icon ? `<img src="${t.icon}" alt="${esc(t.name)}">` : ""}<span><b>${esc(t.act)}</b><small>${t.why}</small></span></div>`).join("")}</div></section>`;
}

/** Seção de consulta: começa recolhida e lembra se você abriu. */
export function shutFold(key: string, title: string, end: string, body: string, tip = ""): string {
  return body ? `<details class="sec shut" data-fold="${key}" data-shut><summary><h2${tip ? ` title="${esc(tip)}"` : ""}>${title}</h2>${end ? `<span>${end}</span>` : ""}</summary>${body}</details>` : "";
}

/** Natureza, habilidade, passiva e golpes iniciais para cada starter escolhido. Detalhes nos tooltips. */
export function buildSection(list: BuildAdvice[], assets: Assets): string {
  if (!list.length) return "";
  const SLOT = { 1: "1", 2: "2", 4: "H" } as Record<number, string>;
  const rows = list.map((b) => {
    const icon = assets.icon(b.iconKey, b.iconFrame);
    let nat = "";
    if (b.nature) {
      const e = natureEffect(b.nature.id);
      const tip = [e ? `+${STAT_LABELS[e.up]} −${STAT_LABELS[e.down]}` : tx("Neutra"), b.nature.pct != null ? tx`${b.nature.pct}% na Smogon` : tx("Pelos atributos"),
        b.nature.best ? tx`Melhor: ${b.nature.best} (bloqueada)` : ""].filter(Boolean).join(". ");
      nat = `<span class="bd-nat${b.nature.best ? " alt" : ""}" title="${esc(tip)}">${esc(NATURE_NAMES[b.nature.id] ?? "?")}${e ? `<i>+${STAT_LABELS[e.up]}</i>` : ""}</span>`;
    }
    const ab = b.ability ? `<span class="bd-ab${b.ability.best ? " alt" : ""}" title="${esc([tx`Habilidade ${SLOT[b.ability.slot] ?? "?"}`, b.ability.pct != null ? tx`${b.ability.pct}% na Smogon` : "", b.ability.best ? tx`Melhor: ${b.ability.best} (bloqueada)` : ""].filter(Boolean).join(". "))}">`
      + `${esc(abilityName(b.ability.id))}<i>${SLOT[b.ability.slot] ?? ""}</i></span>` : "";
    const p = b.passive;
    const ps = p.state === "on" ? ["on", "P ✓", tx`Passiva ${p.name} ligada`]
      : p.state === "enable" ? ["go", tx("Ligar P"), tx`Ligue a passiva ${p.name}`]
      : p.state === "bad" ? ["bad", "P ✕", tx`Deixe a passiva ${p.name} desligada: atrapalha`]
      : ["lock", `P ${Math.min(p.candy, p.need)}/${p.need}`, tx`Passiva ${p.name} bloqueada: ${p.candy} de ${p.need} doces`];
    const m = b.moves, moves = m ? `<div class="bd-mv" title="${tx("Melhor conjunto inicial com os golpes de ovo que você liberou, medido em lutas simuladas nos níveis 8, 16 e 30")}"><span>${m.names.map(esc).join(" · ")}</span>`
      + (m.set ? `<i title="${tx("Já escolhido no jogo")}">✓</i>` : `<button type="button" data-st-moves="${b.rootId}" title="${tx`Usar estes golpes em ${esc(b.name)} nesta run`}">${tx("Usar")}</button>`) + `</div>` : "";
    return `<div class="bd-row" title="${esc(b.finalName && b.finalName !== b.name ? tx`Para ${b.finalName}` : b.name)}">${icon ? `<img class="bd-ic" src="${icon}" alt="">` : `<b>${esc(b.name)}</b>`}`
      + `${nat}${ab}<span class="bd-p ${ps[0]}" title="${esc(ps[2])}">${ps[1]}</span></div>${moves}`;
  }).join("");
  return `<details class="sec" data-fold="builds" open><summary><h2>${tx("Ajustes do time")}</h2></summary><div class="card bd">${rows}</div></details>`;
}

const PIN = "📌";

export function starterSection(t: TeamSuggestion | null | undefined, assets: Assets, ui: { max: number; type: number | null; pins?: number[]; eternatus?: boolean; hunt?: boolean; cheap?: boolean; canHunt?: boolean; pkrs?: boolean; canPkrs?: boolean; style?: string | null; canAdd?: boolean; addMsg?: string; adding?: boolean } = { max: 6, type: null }, tiers: TierRow[] | null = null): string {
  if (t === undefined) return "";
  const chip = (x: number) => typeTag(assets, x);
  const ic = (k: string, f: string) => { const src = k ? assets.icon(k, f) : ""; return src ? `<img class="ic" src="${src}" alt="">` : '<span class="ic"></span>'; };
  const pins = ui.pins ?? [];
  const points = (n: number) => (n === 1 ? tx("1 ponto") : tx`${n} pontos`);
  const lab = (sign: string, word: string, words: boolean) => (words ? `<span aria-hidden="true">${sign}</span> ${word}` : sign);
  /** Com words, o botão leva o nome da ação; nas listas curtas fica só o símbolo. */
  const acts = (id: number, name: string, add = false, words = false) => `<div class="st-act${words ? " words" : ""}">${add ? `<button type="button" data-st-add="${id}" data-name="${esc(name)}"${ui.adding ? " disabled" : ""} title="${tx`Adicionar ${esc(name)} ao time no jogo, com a natureza, a habilidade e os golpes sugeridos`}" aria-label="${tx`Adicionar ${esc(name)} ao time`}">${lab("＋", tx("Adicionar"), words)}</button>` : ""}<button type="button" data-st-pin="${id}" aria-pressed="${pins.includes(id)}" title="${pins.includes(id) ? tx`Soltar ${esc(name)}` : tx`Sempre incluir ${esc(name)}`}">${lab(PIN, pins.includes(id) ? tx("Fixado") : tx("Fixar"), words)}</button>`
    + `<button type="button" data-st-ban="${id}" title="${tx`Nunca sugerir ${esc(name)}`}">${lab("✕", tx("Excluir"), words)}</button></div>`;
  const next = t && t.variants > 1 ? `<button type="button" class="st-next" data-st-next title="${tx`Outra sugestão (${t.variant + 1}/${t.variants})`}">↻ ${tx("Outra")}${t.variant ? `<small>${t.variant + 1}</small>` : ""}</button>` : "";
  const controls = `<div class="st-ctl"><span class="st-max">${tx("Até")}</span><div class="seg" role="group" aria-label="${tx("Máximo de Pokémon")}">${[1, 2, 3, 4, 5, 6].map((n) => `<button type="button" data-st-max="${n}" aria-pressed="${n === ui.max}" title="${tx`Até ${n} Pokémon`}">${n}</button>`).join("")}</div>`
    + `<select class="st-type" aria-label="${tx("Tier list por tipo")}"><option value="">${tx("Por tipo")}</option>${TYPE_LABELS.slice(0, 18).map((l, i) => `<option value="${i}"${ui.type === i ? " selected" : ""}>${l}</option>`).join("")}</select></div>`;
  const tog = (k: string, on: boolean | undefined, label: string, tip: string) => `<button type="button" class="chipbtn sm" data-st-tog="${k}" aria-pressed="${!!on}" title="${tip}">${label}</button>`;
  const toggles = `<div class="st-togs">${next}${tog("eternatus", ui.eternatus, "vs Eternatus", tx("Prioriza quem bate super efetivo ou resiste a Dragão e Veneno, o chefe final do Clássico"))}`
    + (ui.canHunt ? tog("hunt", ui.hunt, tx("★ Caça"), tx("Prioriza os Pokémon da sua lista de caça")) : "")
    + (ui.canPkrs ? tog("pkrs", ui.pkrs, tx("Pokérus"), tx("Inclui o melhor starter com Pokérus hoje: ganha mais experiência na run")) : "")
    + tog("cheap", ui.cheap, tx("Baratos"), tx("Lista dos melhores de 1 a 2 pontos fora do time"))
    + [["offense", tx("Ofensivo"), tx("Mais atacantes e rápidos")], ["bulk", tx("Robusto"), tx("Tanques e menos fraquezas em comum")], ["star", tx("Estrela"), tx("Um starter forte carrega, o resto completa")]]
      .map(([k, l, tip]) => `<button type="button" class="chipbtn sm" data-st-style="${k}" aria-pressed="${ui.style === k}" title="${tip}">${l}</button>`).join("") + `</div>`;
  const head = (pts: string) => `<h2 class="h-env">${tx`Sugestão de time${pts ? `<span class="st-pts">${pts}</span>` : ""}`}</h2>${controls}${toggles}`;
  /** Papéis e os dois motivos principais, por extenso; o resto fica na dica. */
  const about = (p: StarterPick) => [p.roles.map((r) => tx(r)).join(", "), ...p.reasons.slice(0, 2).map((r) => r.tag)].filter(Boolean).map(esc).join(" · ");
  const aboutTip = (p: StarterPick) => [...p.roles.map((r) => `${tx(r)}: ${ROLE_TIPS[r] ?? ""}`), ...p.reasons.map((r) => `${r.tag}: ${r.tip}`)].join("\n");
  const tierList = tiers && ui.type !== null
    ? `<h2 class="h-env st-th">Tier ${esc(TYPE_LABELS[ui.type] ?? "?")}</h2><div class="frame starters">${tiers.length ? tiers.map((r) => `<div class="st-row st-tl${r.fits ? "" : " nofit"}" title="${esc([r.final !== r.name ? `${r.name} → ${r.final}` : r.name, ...r.reasons.map((x) => x.tip), r.fits ? "" : tx("Não cabe nos pontos que sobram")].filter(Boolean).join(". "))}">`
      + `<small class="mtier t${r.tier}">${r.tier}</small>${ic(r.iconKey, r.iconFrame)}<div class="st-main"><div class="st-name"><b>${esc(r.name)}</b></div></div>`
      + `<div class="st-side st-inline"><span class="st-num"><b>${points(r.cost)}</b><small>${tx`nota ${r.score}`}</small></span>${acts(r.id, r.name)}</div></div>`).join("") : `<div class="why">${tx("Nenhum seu desse tipo.")}</div>`}</div>` : "";
  if (!t || !t.picks.length) return `<section>${head("")}<div class="card"><div class="why">${tx`Nenhum starter cabe nos pontos${t?.filter ? ` (${esc(t.filter)})` : ""}.`}</div></div>${tierList}</section>`;
  const rows = t.picks.map((p) => `<div class="st-row${p.locked ? " lock" : ""}">${ic(p.iconKey, p.iconFrame)}<div class="st-main">`
    + `<div class="st-name">${p.locked ? `<span class="st-ok" title="${tx("Já no seu time")}">✓</span>` : p.pinned ? `<span class="st-ok" title="${tx("Fixado")}">${PIN}</span>` : ""}<b>${esc(p.name)}</b>${p.final !== p.name ? `<small>→ ${esc(p.final)}</small>` : ""}</div>`
    + `<div class="st-types">${p.types.map(chip).join("")}${p.pokerus ? '<span class="pkrs">Pokérus</span>' : ""}</div>`
    + `</div><div class="st-side st-num"><b>${points(p.cost)}</b><small title="${tx("Nota do starter")}">${tx`nota ${p.score}`}</small></div>`
    + (p.reasons.length || p.roles.length ? `<div class="st-why" title="${esc(aboutTip(p))}">${about(p)}</div>` : "")
    + (p.alt ? `<div class="st-alt" title="${esc(p.alts.map((a) => tx`${a.p.name}${a.p.final !== a.p.name ? ` (${a.p.final})` : ""}: ${a.p.cost} pt, nota ${a.p.score}, time ${a.delta >= 0 ? "+" : ""}${a.delta}`).join("\n"))}">${tx`ou ${esc(p.alt.name)}`}</div>` : "")
    + `${p.locked ? "" : acts(p.id, p.name, ui.canAdd, true)}</div>`).join("");
  const shared = t.shared.length
    ? `<div class="st-foot" title="${tx("Fraquezas em comum no time")}">${tx("Fraqueza em comum:")} ${t.shared.slice(0, 3).map((s) => `<span class="st-w">${chip(s.type)} ×${s.count}</span>`).join(" ")}</div>` : "";
  const missing = t.missing.length ? `<div class="st-foot st-miss" title="${tx("Nenhum membro cobre esse papel")}">${tx`Falta: ${t.missing.map((r) => esc(tx(r))).join(", ")}`}</div>` : "";
  const cheap = ui.cheap
    ? `<h2 class="h-env st-th">${tx("Baratos")}</h2><div class="frame starters">${t.cheap.length ? t.cheap.map((r) => `<div class="st-row st-tl" title="${esc([r.final !== r.name ? `${r.name} → ${r.final}` : r.name, ...r.reasons.map((x) => x.tip)].join(". "))}">`
      + `${ic(r.iconKey, r.iconFrame)}<div class="st-main"><div class="st-name"><b>${esc(r.name)}</b></div></div>`
      + `<div class="st-side st-inline"><span class="st-num"><b>${points(r.cost)}</b><small>${tx`nota ${r.score}`}</small></span>${acts(r.id, r.name)}</div></div>`).join("") : `<div class="why">${tx("Nenhum de 1 a 2 pontos.")}</div>`}</div>` : "";
  const banned = t.banned.length
    ? `<button type="button" class="st-foot st-unban" data-st-unban title="${tx`Excluídos: ${esc(t.banned.map((b) => b.name).join(", "))}. Clique para liberar todos`}">${t.banned.length === 1 ? tx("Liberar 1 excluído") : tx`Liberar ${t.banned.length} excluídos`}</button>` : "";
  const addAll = ui.canAdd && t.picks.some((p) => !p.locked)
    ? `<div class="bk"><button type="button" class="btn" data-st-add-all${ui.adding ? " disabled" : ""} title="${tx("Põe no time do jogo os sugeridos que faltam, com a natureza, a habilidade e os golpes sugeridos. A run só começa quando você apertar Start.")}">${ui.adding ? tx("Adicionando...") : tx("Adicionar time")}</button></div>` : "";
  const addMsg = ui.addMsg ? `<div class="st-foot" role="status">${esc(ui.addMsg)}</div>` : "";
  return `<section>${head(`${tx`${t.spent}/${t.budget} pontos`}${t.filter ? ` · ${esc(t.filter)}` : ""}`)}`
    + `<div class="frame starters" title="${tx("Nota: força no PokeRogue do estágio final com os golpes de ovo e a passiva que você liberou, tiers da DexBattler, IVs e Pokérus. ✓ = já no seu time; o resto completa.")}">${rows}`
    + `<div class="st-foot" title="${tx("Tipos que o time acerta super efetivo")}">${tx`Cobre ${t.covers.length}/18 tipos`}</div>${shared}${missing}${banned}</div>${addAll}${addMsg}${tierList}${cheap}</section>`;
}

function swapLine(a: LearnAdvice): string {
  const inn = a.rows.find((r) => r.isNew);
  return `${esc(a.replace ?? "")} <span class="sw-arrow" aria-label="${tx("por")}">→</span> ${esc(inn?.name ?? "")}`;
}

/** Quanto o conjunto perde sem o golpe, em palavras: a nota geral (tier) é outra medida e fica no tooltip. */
const worth = (v: number): [string, string] => (v >= 40 ? ["hi", tx("Essencial")] : v >= 10 ? ["mid", tx("Ajuda")] : ["lo", tx("Quase não ajuda")]);

export function learnSection(a: LearnAdvice | null | undefined): string {
  if (!a) return "";
  const rows = [...a.rows].sort((x, y) => Number(x.name === a.replace && !x.isNew) - Number(y.name === a.replace && !y.isNew) || y.value - x.value).map((r) => {
    const out = r.name === a.replace && !r.isNew, [cls, text] = out ? ["lo", tx("Sai")] : r.evo ? ["evol", tx("Para evoluir")] : worth(r.value);
    const tip = `${tx`Sem ele, o conjunto perde ${num((r.value / 10).toFixed(1))} de 100 pontos.`}\n${tx`Nota geral do golpe: ${r.tier}. ${r.tierTip}`}`;
    return `<div class="lm${r.isNew ? " new" : ""}${out ? " out" : ""}" title="${esc(tip)}"><b>${r.isNew ? "＋ " : ""}${esc(r.name)}</b><span class="lm-v ${cls}">${text}</span></div>`;
  }).join("");
  return `<section><h2>${tx`Golpe novo para ${esc(a.mon)}`}</h2><div class="frame learn"><div class="move" style="font-size:20px">${a.replace ? swapLine(a) : tx("Não vale aprender")}</div>`
    + `${a.replace ? "" : `<div class="why">${esc(a.reason)}</div>`}${a.evo ? `<div class="why evo">🧬 ${esc(a.evo)}</div>` : ""}${rows}</div></section>`;
}

/** Quem leva os itens do time. A lista inteira, com o dono de cada item, fica na dica. */
function prepLine(p: NonNullable<FightPlan["prep"]>): string {
  const sums = new Map<string, number>();
  for (const g of p.give) sums.set(g.name, (sums.get(g.name) ?? 0) + g.count);
  const items = [...sums].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${esc(n)}${c > 1 ? ` ×${c}` : ""}`);
  const all = p.give.map((g) => tx`${g.name} ×${g.count}, de ${g.from}`).join("\n");
  return line(tx("Itens"), items.length ? `<span title="${esc(all)}">${tx`Passe para <b>${esc(p.name)}</b>:`} ${items.slice(0, 4).join(", ")}${items.length > 4 ? ` ${tx`e mais ${items.length - 4}`}` : ""}</span>`
    : `<span>${tx`<b>${esc(p.name)}</b> já está com os itens certos`}</span>`, tx("Um Pokémon com os itens de todos vence mais que itens espalhados"));
}

/** Próximas lutas fixas: o que ameaça, que golpe falta e quem segura. Nomes e motivos nos tooltips. */
export function fightsSection(fights: FightPlan[], assets: Assets): string {
  if (!fights.length) return "";
  const chip = (x: number) => typeTag(assets, x);
  const list = (xs: string[], n = 6) => xs.slice(0, n).join(", ") + (xs.length > n ? ` ${tx`e mais ${xs.length - n}`}` : "");
  const rows = fights.map((f) => {
    const name = f.known && f.who.length === 1 ? f.who[0] : f.title;
    const pct = Math.round(f.covered * 100);
    const tip = [f.until > f.wave ? tx`Ondas ${f.wave} a ${f.until}` : tx`Onda ${f.wave}`, f.who.length ? `${f.known ? "" : `${tx("Possíveis:")} `}${list(f.who, 10)}` : "",
      f.kind === "final" ? tx`O time somado tira cerca de ${pct}% do HP da segunda forma` : tx`O time tem quem vença ${pct}% dos ${f.known ? "" : `${tx("possíveis")} `}inimigos com HP sobrando`, f.trouble.length ? tx`Ninguém vence bem: ${list(f.trouble)}` : ""].filter(Boolean).join("\n");
    const state = pct >= 80 ? ["good", tx("Tranquila")] : pct >= 50 ? ["meh", tx("Equilibrada")] : ["bad", tx("Difícil")];
    const parts = [
      f.danger.length ? line(tx("Bate com"), f.danger.map((d) => `<span title="${esc(tx`Golpes de ${TYPE_LABELS[d.type] ?? "?"} batem forte em ${d.weak.join(", ")}`)}">${chip(d.type)}</span>`).join("")) : "",
      f.need.length ? line(tx("Falta golpe"), f.need.map((d) => `<span title="${esc(tx`Golpe de ${TYPE_LABELS[d.type] ?? "?"} acerta forte ${list(d.hits)}`)}">${chip(d.type)}</span>`).join("")) : "",
      f.sure.length ? line(tx("Cuidado com"), `<b>${esc(f.sure.join(", "))}</b>`) : "",
      f.prep ? prepLine(f.prep) : "",
      f.lead.length && !f.prep ? line(tx("Comece com"), `<span>${f.lead.map((x) => `<b title="${esc(f.kind === "final" ? tx`Tira cerca de ${Math.round(x.share * 100)}% do HP antes de cair` : tx`Vence ${Math.round(x.share * 100)}% dos inimigos com HP sobrando`)}">${esc(x.name)}</b>`).join(", ")}</span>`) : "",
      f.tera ? line(tx("Guarde"), `<b title="${tx`Só dá para terastalizar uma vez entre as ondas ${f.wave - 9} e ${f.wave}`}">Tera</b>`) : "",
    ].join("");
    const when = f.left === 1 ? tx("próxima onda") : tx`em ${f.left} ondas`;
    const head = `<b class="fp-n">${esc(name)}</b><span class="fp-s ${state[0]}">${state[1]}</span><span class="fp-w">${when}</span>`;
    return `<div class="fp-row"><div class="fp-h" title="${esc(tip)}">${head}</div>${parts}</div>`;
  });
  const from = fights.some((f) => f.wave > 181 && f.wave <= 190) ? tx("Sem cura automática entre as ondas 181 e 190") : fights.some((f) => f.wave > 190) ? tx("Sem cura automática entre as ondas 191 e 200") : "";
  return `<section><h2 title="${tx("Lutas fixas do Clássico. A lista estreita conforme você encontra o rival, a equipe vilã e a Elite Four.")}">${tx("Próxima luta grande")}</h2><div class="card">${rows[0]}${from ? `<div class="why">${from}</div>` : ""}</div>`
    + (rows.length > 1 ? shutFold("fights", rows.length === 2 ? tx("Mais 1 luta") : tx`Mais ${rows.length - 1} lutas`, "", `<div class="card">${rows.slice(1).join("")}</div>`) : "") + `</section>`;
}

const WEATHER_NAMES: Record<string, string> = lazy({ 1: "Sol", 2: "Chuva", 3: "Areia", 4: "Granizo", 5: "Neve", 6: "Neblina", 7: "Chuva forte", 8: "Sol forte", 9: "Ventos fortes" });
const TERRAIN_NAMES: Record<string, string> = lazy({ 1: "Terreno Misty", 2: "Terreno Electric", 3: "Terreno Grassy", 4: "Terreno Psychic" });
function biasName(key: string): string {
  const v = key.slice(2), item = v.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
  return ({ m: v, a: tx`${v} atacando`, d: tx`${v} defendendo`, i: tx`${item} no atacante`, j: tx`${item} no alvo`, w: WEATHER_NAMES[v] ?? tx("Clima"), t: TERRAIN_NAMES[v] ?? tx("Terreno") } as Record<string, string>)[key[0]] ?? v;
}

const VERDICT = lazy({ ok: ["certo", "good", "As porcentagens batem com o que aconteceu"], high: ["promete demais", "bad", "Aconteceu menos do que o painel promete, e o acaso não explica"], low: ["promete de menos", "bad", "Aconteceu mais do que o painel promete, e o acaso não explica"], few: ["poucos casos", "", "Poucos casos para dizer se a porcentagem está certa"] } as const);
/** Acerto das previsões em todas as runs guardadas, e onde a conta erra sempre para o mesmo lado. */
export function accuracySection(a: Accuracy, throws: Throw[] = []): string {
  const n = a.mine[0] + a.theirs[0], rep = checkAll(a, throws, BALL_NAMES);
  if (!n && !throws.length) return "";
  const dec = (x: number) => num(Math.round(x * 10) / 10);
  const pct = (t: [number, number, number]) => Math.round((t[1] / t[0]) * 100);
  const cls = (p: number) => (p >= 85 ? "good" : p >= 65 ? "" : "bad");
  const rows: string[] = [];
  const row = (label: string, value: string, sub: string, mark: string, tip: string, c = "") =>
    rows.push(`<div class="ac-row ac-two" title="${esc(tip)}"><span>${label}</span><b class="${c}">${value}</b><small>${sub}</small><small class="${c}">${mark}</small></div>`);
  const hits = (t: [number, number, number]) => tx`${t[1]} de ${t[0]} golpes como previsto`;
  if (a.mine[0]) row(tx("Seu dano"), `${pct(a.mine)}%`, hits(a.mine), "", tx`${a.mine[1]} de ${a.mine[0]} golpes seus dentro da faixa prevista`, cls(pct(a.mine)));
  if (a.theirs[0]) row(tx("Dano do inimigo"), `${pct(a.theirs)}%`, hits(a.theirs), "", tx`${a.theirs[1]} de ${a.theirs[0]} golpes do inimigo dentro da faixa prevista`, cls(pct(a.theirs)));
  const odds = (label: string, c: Check | null, what: string) => {
    if (!c) return;
    const [mark, cl, why] = VERDICT[c.verdict];
    row(label, `${Math.round(c.gotPct)}%`, tx`o painel previa ${Math.round(c.expectedPct)}%`, mark, `${what}: ${tx`${c.got} de ${c.n}`}\n${tx`Esperado pela soma das chances: ${dec(c.expected)}`}\n${why}`, cl);
  };
  odds(tx("Nocautes"), rep.ko, tx("Nocautes no turno, seguindo a jogada sugerida"));
  odds(tx("Lutas vencidas"), rep.win, tx("Um contra um vencidos, seguindo a jogada sugerida"));
  odds(tx("Golpe do inimigo"), rep.foe, tx("Vezes em que o inimigo usou o golpe mais provável"));
  odds(tx("Bolas"), rep.ball, tx("Bolas que pegaram, sem contar captura garantida"));
  const bad = biases(a);
  const list = bad.length ? `<h3 class="tm-h ac-h" title="${tx("Golpe, habilidade, item ou clima com desvio médio de 12% ou mais em pelo menos 3 golpes")}">${tx("Onde a conta erra")}</h3><div>${bad.map((b) => `<div class="ac-row" title="${esc(tx`Em ${b.n} golpes, tirou em média ${Math.abs(b.pct)}% ${b.pct > 0 ? tx("a mais") : tx("a menos")} que o previsto`)}"><span>${esc(biasName(b.key))}</span><b>${b.pct > 0 ? "+" : "−"}${Math.abs(b.pct)}%</b></div>`).join("")}</div>` : "";
  return shutFold("accuracy", tx("Acerto das previsões"), n ? `${Math.round(((a.mine[1] + a.theirs[1]) / n) * 100)}%` : "", `<div class="card">${n && n < 20 ? `<div class="why">${tx`Poucos dados ainda: ${n} ${n === 1 ? tx("golpe") : tx("golpes")}`}</div>` : ""}${rows.join("")}${list}</div>`
    + `<button type="button" class="btn ac-x" data-act="export-accuracy">${tx("Exportar previsões")}</button>`, tx("Compara o que o painel previu com o que aconteceu, em todas as runs guardadas."));
}

/** O motivo que explica a troca: o defeito do golpe que sai ou, se ele só é mais fraco, a vantagem do que entra. */
const swapWhy = (w: IdealSet["swaps"][number]) => (w.whyOut && w.whyOut !== tx("ajuda menos que um golpe melhor") ? `${w.out.name}: ${w.whyOut}` : `${w.in.name}: ${w.why}`);

/** Set ideal: por Pokémon, o que trocar com Memory Mushroom, na ordem do maior ganho. O motivo fica no tooltip. */
export function setsSection(sets: { list: IdealSet[]; pending: number }, assets: Assets): string {
  const rows = sets.list.filter((s) => s.swaps.length).sort((a, b) => b.swaps[0].gain - a.swaps[0].gain);
  if (!rows.length && !sets.pending) return "";
  const wait = sets.pending ? `<div class="why">${tx("Calculando golpes…")}</div>` : "";
  const src = { egg: "🥚", tm: "💿", level: "" } as const;
  const body = rows.map((s) => {
    const ic = assets.icon(s.iconKey, s.iconFrame);
    const all = s.moves.map((m) => `${m.isNew ? "＋ " : ""}${m.move.name}: ${m.why}`).join("\n");
    return `<div class="is-row"><span class="is-ic" title="${esc(`${s.name}\n${all}`)}">${ic ? `<img class="ic sm" src="${ic}" alt="${esc(s.name)}">` : `<b>${esc(s.name)}</b>`}</span><div class="is-sw">`
      + s.swaps.map((w) => `<div title="${esc(`${w.in.name}: ${w.why}\n${w.out.name}: ${w.whyOut}`)}"><s>${esc(w.out.name)}</s> <span class="sw-arrow" aria-label="${tx("por")}">→</span> <b>${esc(w.in.name)}</b>${src[w.in.source ?? "level"]}<small>${esc(swapWhy(w))}</small></div>`).join("")
      + `</div></div>`;
  }).join("");
  return shutFold("sets", tx("Golpes a reaprender"), rows.length ? String(rows.reduce((n, s) => n + s.swaps.length, 0)) : "", `<div class="card is">${body}${wait}</div>`, tx("Melhores 4 golpes entre os atuais e os que dá para reaprender. Cada troca custa um Memory Mushroom."));
}

/** Encontro misterioso: nome e a opção sugerida; o motivo fica no tooltip. */
export function encounterSection(a: EncounterAdvice | null): string {
  if (!a) return "";
  const n = a.pick !== null ? `<i class="me-n">${a.pick + 1}</i>` : "";
  return `<section><h2>${tx("Evento")}</h2><div class="card me${a.warn ? " warn" : ""}" title="${esc(a.tip)}"><span class="me-t">${esc(a.name)}</span><span class="me-p">${n}<b>${esc(a.label)}</b></span></div>${a.picks?.length
    ? `<div class="card me-l">${a.picks.map((p, i) => `<div${i ? "" : ' class="top"'}><b>${esc(p.name)}</b><span><s>${esc(p.from)}</s> <span class="sw-arrow" aria-label="${tx("por")}">→</span> <b>${esc(p.to)}</b> <small>${esc(p.note)}</small></span></div>`).join("")}</div>` : ""}</section>`;
}

/** Por que trocar: uma linha por motivo, só o que muda. */
export function swapLines(u: Upgrade): string[] {
  const w = u.why;
  return [
    tx`No lugar de ${u.out.name}`,
    w.late ? w.late === 190 ? tx("Vai melhor contra o Campeão") : tx("Vai melhor contra o time final do rival") : "",
    w.bst[0] !== w.bst[1] ? `Total ${w.bst[0]} vs ${w.bst[1]}` : "",
    w.iv && Math.abs(w.iv[0] - w.iv[1]) >= 10 ? `IVs ${w.iv[0]} vs ${w.iv[1]}` : "",
    w.covers.length ? tx`Cobre ${typeNames(w.covers)}` : "", w.loses.length ? tx`Perde cobertura de ${typeNames(w.loses)}` : "",
    w.fixes.length ? tx`Tira fraqueza a ${typeNames(w.fixes)}` : "", w.adds.length ? tx`Cria fraqueza a ${typeNames(w.adds)}` : "",
    w.outNoStab ? tx`${u.out.name} não tem golpe STAB forte` : w.outFewMoves ? tx`${u.out.name} tem menos de 2 golpes de dano` : "",
  ].filter(Boolean);
}

/** GTS: a melhor troca por extenso, as outras boas em uma linha cada e a grade completa recolhida. */
export function gtsSection(rows: GtsRow[] | null, assets: Assets): string {
  if (!rows || !rows.length) return "";
  const ic = (m: MonSnap, cls: string) => { const u = assets.icon(m.iconKey, m.iconFrame); return u ? `<img class="${cls}" src="${u}" alt="">` : ""; };
  const num = (d: number) => `<em class="${d > 0 ? "good" : d < 0 ? "bad" : ""}" title="${tx("Total de atributos base na forma final, contra o seu")}">${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d)}</em>`;
  const ivSum = (m: MonSnap) => (m.ivs ? sum(m.ivs) : null);
  const reasons = (r: GtsRow, o: GtsRow["offers"][number]): string[] => {
    const d = o.finalBst - r.mineBst, mine = ivSum(r.mine), e = o.mon.nature != null ? natureEffect(o.mon.nature) : null;
    return [
      o.mon.shiny ? "✦ Shiny" : "",
      d ? `<b class="${d > 0 ? "good" : "bad"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</b> ${tx`de atributos base${o.finalName !== o.mon.name ? ` ${tx`como ${esc(o.finalName)}`}` : ""}`}` : "",
      o.ivSum !== null && mine !== null && Math.abs(o.ivSum - mine) >= 10 ? tx`IVs ${o.ivSum > mine ? tx("melhores") : tx("piores")}: ${o.ivSum} contra ${mine}` : "",
      o.fit ? tx`O time ganha: ${esc(o.fit)}` : "",
      o.natureVerdict === "boa" || o.natureVerdict === "ruim" ? tx`Natureza ${tx(o.natureVerdict)}: ${esc(NATURE_NAMES[o.mon.nature ?? -1] ?? "?")}${e ? ` (+${STAT_LABELS[e.up]} −${STAT_LABELS[e.down]})` : ""}` : "",
      o.reasons.length ? tx`Para a Dex: ${esc(o.reasons.join(", "))}` : "",
      r.carry ? tx`⚠ ${esc(r.mine.name)} é quem mais bate no time` : "",
    ].filter(Boolean);
  };
  const top = rows.flatMap((r) => r.offers.filter((o) => o.best).map((o) => ({ r, o })))[0];
  const others = rows.filter((r) => r !== top?.r && !r.keep).map((r) => ({ r, o: r.offers[0] })).filter((x) => x.o && x.o.score > 0).sort((a, b) => b.o.score - a.o.score);
  const keep = rows.filter((r) => r.keep);
  const best = top ? `<section><h2>${tx("Melhor troca")}</h2><div class="frame gt"><div class="gt-p"><div>${ic(top.r.mine, "ic")}<b>${esc(top.r.mine.name)}</b></div><i aria-label="${tx("por")}">→</i><div>${ic(top.o.mon, "ic")}<b>${esc(top.o.mon.name)}</b></div></div>`
    + `<ul>${reasons(top.r, top.o).map((x) => `<li>${x}</li>`).join("")}</ul></div></section>` : "";
  const good = others.length ? `<section><h2>${tx("Outras trocas boas")}</h2><div class="card">${others.map(({ r, o }) => {
    const why = reasons(r, o);
    return `<div class="gl" tabindex="0" title="${esc(why.map((x) => x.replace(/<[^>]+>/g, "")).join("\n"))}">${ic(o.mon, "ic sm")}<span><b>${esc(r.mine.name)} → ${esc(o.mon.name)}</b><small>${why.find((x) => !x.includes(tx("atributos base"))) ?? ""}</small></span>${num(o.finalBst - r.mineBst)}</div>`;
  }).join("")}</div></section>` : "";
  const stay = keep.length ? `<section><h2>${top ? tx("Fique com") : tx("Não troque ninguém")}</h2><div class="card gk" title="${tx("Toda oferta é pior")}">${keep.map((r) => `<span>${ic(r.mine, "ic sm")}<b>${esc(r.mine.name)}</b></span>`).join("")}</div></section>` : "";
  return best + good + stay + shutFold("gts-all", tx("Todas as ofertas"), String(rows.reduce((n, r) => n + r.offers.length, 0)), gtsGrid(rows, assets));
}

/** Grade completa: uma linha por membro com 3 ofertas; o número é o total da forma final contra o seu, o resto vai no tooltip. */
function gtsGrid(rows: GtsRow[], assets: Assets): string {
  const ic = (m: MonSnap) => { const u = assets.icon(m.iconKey, m.iconFrame); return u ? `<img src="${u}" alt="">` : ""; };
  const body = rows.map((r) => `<div class="gx-row${r.keep ? " keep" : ""}"><span class="gx-me" title="${esc(tx`${r.mine.name} Nv${r.mine.level}${r.carry ? `
${tx("É quem mais bate no time")}` : ""}${r.keep ? `
${tx("Nenhuma oferta compensa")}` : ""}`)}">${ic(r.mine)}${r.keep ? `<b>${tx("manter")}</b>` : ""}</span><span class="gx-arr" aria-hidden="true">→</span><div class="gx-offers">`
    + r.offers.map((o, i) => {
      const e = o.mon.nature != null ? natureEffect(o.mon.nature) : null;
      const delta = o.finalBst - r.mineBst;
      // Uma informação por linha, na ordem em que se decide: o que vira, quanto ganha, IVs e natureza, e por que vale.
      const nat = o.mon.nature != null ? `${NATURE_NAMES[o.mon.nature]}${e ? ` ▲${STAT_LABELS[e.up]} ▼${STAT_LABELS[e.down]}` : ""}${o.natureVerdict ? `, ${o.natureVerdict}` : ""}` : "";
      const tip = [
        tx`${o.best ? "★ " : ""}${o.mon.name} Nv${o.mon.level}${o.finalName !== o.mon.name ? ` → ${o.finalName}` : ""}`,
        `Total ${delta >= 0 ? "+" : ""}${delta}${o.ivSum !== null ? ` · IVs ${o.ivSum}` : ""}`,
        nat,
        o.reasons.length ? `🔵 ${o.reasons.join(", ")}` : "",
        o.fit ? `🟢 ${o.fit}` : "",
      ].filter(Boolean).join("\n");
      const marks = (o.reasons.length ? `<i class="m-dex"></i>` : "") + (o.strongFit ? `<i class="m-fit"></i>` : "");
      return `<span class="gx-o${o.best ? " best" : i === 0 && o.score > 0 ? " top" : ""}" tabindex="0" title="${esc(tip)}">${ic(o.mon)}`
        + `${o.mon.shiny ? `<i class="gx-sh">✦</i>` : ""}${marks ? `<span class="gx-m">${marks}</span>` : ""}`
        + `<span class="gx-n"><b class="${delta > 0 ? "pos" : ""}">${delta > 0 ? "+" : ""}${delta}</b>${o.ivSum !== null ? `<small>${o.ivSum}</small>` : ""}</span></span>`;
    }).join("") + `</div></div>`).join("");
  return `<div class="card gts">${body}</div>`;
}

export function nextBiomeSection(list: NextBiome[] | null | undefined): string {
  if (!list || !list.length) return "";
  const pct = (p: number) => `${p >= 0.1 ? Math.round(p * 100) : num((p * 100).toFixed(1))}%`;
  return `<details class="sec" data-fold="next" open><summary><h2>${tx("Próximo bioma")}</h2></summary><div class="grid">${list.map((n) => {
    const tip = [n.catches.length ? tx`Bons pro time: ${n.catches.join(", ")}` : tx("Nenhuma captura que tape buraco do time"), tx`Treinadores em ~${Math.round(n.trainer * 100)}% das ondas comuns`, n.threats.length ? tx`Mais difíceis para o time: ${n.threats.join(", ")}` : ""].filter(Boolean).join(". ");
    return `<div class="card nb${n.huntNames.length ? " hunt" : ""}${n.best ? " best" : ""}" title="${esc(tip)}"><div class="name">${n.best ? "★ " : ""}${esc(biomeName(n.biome))}<span class="lv">${tx`${pct(n.chanceNoMap)} sem Mapa`}</span></div>`
    + (n.huntNames.length ? `<ul class="reasons"><li>${tx`Caça: ${n.huntNames.map(esc).join(", ")}`}</li></ul>` : "")
    + (n.catches.length ? `<div class="meta nb-c">${tx`Capture ${esc(n.catches.slice(0, 2).join(", "))}`}</div>` : "")
    + `<div class="meta">${n.danger >= 0.4 ? tx`Perigo alto: ${esc(n.threats.slice(0, 2).join(", "))}` : n.danger >= 0.2 ? tx("Perigo médio") : tx("Perigo baixo")}</div>`
    + `<div class="meta">${tx`${n.uncaught} ${n.uncaught === 1 ? tx("espécie que falta") : tx("espécies que faltam")} na sua Dex`}</div></div>`;
  }).join("")}</div>`
    + `<p class="meta">${tx("Com Mapa você escolhe entre os que aparecerem.")}</p></details>`;
}
