import { lazy, tx } from "../i18n";
import { DEX_SHINY_BIT, passiveCandyCost, sum, PASSIVE_UNLOCKED_BIT } from "../constants";
import type { CandyPick } from "../candy";
import type { CardArt } from "../bridge-client";
import type { DexEntry, EggInfo } from "../types";
import { MAX_EGGS, PITY, dayLegend, freshLeft, missingByTier, nextMissing, pityLeft, type EggState } from "../eggs";
import type { Assets } from "./assets";
import { STAT_LABELS, artVars, esc, plural } from "./text";

export type DexRow = { speciesId: number; name: string; cost: number | null; iconKey?: string; iconFrame?: string; types?: number[]; hunted?: boolean; huntShiny?: boolean; pokerus?: boolean; evos?: string[] } & DexEntry;
export type DexFilter = "all" | "pokerus" | "hunt" | "uncaught" | "noShiny" | "passiveLocked" | "nearPassive" | "canBuy";
export type DexSort = "dex" | "ivs" | "candy";

const DEX_FILTERS: Array<{ id: DexFilter; label: string; tip: string }> = lazy([
  { id: "all", label: "Todos", tip: "Todos" },
  { id: "pokerus", label: "PKRS", tip: "Pokérus hoje" },
  { id: "hunt", label: "★", tip: "Na lista de caça" },
  { id: "uncaught", label: "Faltam", tip: "Não capturados" },
  { id: "noShiny", label: "Sem ✦", tip: "Capturados sem shiny" },
  { id: "passiveLocked", label: "Passiva", tip: "Passiva bloqueada" },
  { id: "nearPassive", label: "Quase", tip: "80% ou mais dos doces da passiva" },
  { id: "canBuy", label: "Liberar", tip: "Já tem doces para liberar a passiva" },
]);

const SORTS: Array<{ id: DexSort; label: string; tip: string }> = lazy([
  { id: "dex", label: "Nº", tip: "Número da Dex" },
  { id: "ivs", label: "IV", tip: "Soma dos IVs" },
  { id: "candy", label: "Doce", tip: "Mais perto da passiva" },
]);

const PAGE = 60;

const caught = (r: DexRow) => r.caughtAttr !== 0n;
const shiny = (r: DexRow) => (r.caughtAttr & DEX_SHINY_BIT) !== 0n;
const passiveUnlocked = (r: DexRow) => (r.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
export const passiveCost = (r: DexRow): number | null => (r.cost === null ? null : passiveCandyCost(r.cost));
const ivTotal = (r: DexRow) => sum(r.ivs);
const passiveProgress = (r: DexRow) => {
  if (passiveUnlocked(r) || !caught(r)) return -1;
  const c = passiveCost(r);
  return c ? r.candyCount / c : -1;
};

function filterDex(rows: DexRow[], f: DexFilter): DexRow[] {
  switch (f) {
    case "pokerus": return rows.filter((r) => r.pokerus);
    case "hunt": return rows.filter((r) => r.hunted);
    case "uncaught": return rows.filter((r) => !caught(r));
    case "noShiny": return rows.filter((r) => caught(r) && !shiny(r));
    case "passiveLocked": return rows.filter((r) => caught(r) && !passiveUnlocked(r));
    case "nearPassive": return rows.filter((r) => { const p = passiveProgress(r); return p >= 0.8 && p < 1; });
    case "canBuy": return rows.filter((r) => { const c = passiveCost(r); return caught(r) && !passiveUnlocked(r) && c !== null && r.candyCount >= c; });
    default: return rows;
  }
}

function sortDex(rows: DexRow[], s: DexSort): DexRow[] {
  if (s === "ivs") return [...rows].sort((a, b) => ivTotal(b) - ivTotal(a));
  if (s === "candy") return [...rows].sort((a, b) => passiveProgress(b) - passiveProgress(a));
  return rows;
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function countNatures(attr: bigint): number {
  let n = 0;
  for (let i = 1; i <= 25; i++) if ((attr >> BigInt(i)) & 1n) n++;
  return n;
}

function abilities(attr: number): string {
  const out = [attr & 1 ? "1" : "", attr & 2 ? "2" : "", attr & 4 ? tx("oculta") : ""].filter(Boolean);
  return out.length ? out.join(", ") : tx("nenhuma");
}

/** Evolução que casa com a busca quando o nome do starter não casa. */
const evoMatch = (r: DexRow, q: string): string | undefined => (!q || fold(r.name).includes(q) ? undefined : r.evos?.find((n) => fold(n).includes(q)));

function card(r: DexRow, assets?: Assets, arts?: Map<number, CardArt | null> | null, evo?: string): string {
  const art = arts?.get(r.speciesId);
  const icon = assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "";
  const candy = assets ? assets.item("candy") : "";
  const cost = passiveCost(r);
  const no = String(r.speciesId).padStart(4, "0");
  const got = caught(r);
  const iv = ivTotal(r);
  const nat = countNatures(r.natureAttr);
  const tip = got
    ? [`${r.name} #${no}`, `IVs ${r.ivs.map((v, i) => `${STAT_LABELS[i]} ${v}`).join(" ")}`, tx`${nat} ${plural(nat, tx("natureza"), tx("naturezas"))} · Hab. ${abilities(r.abilityAttr)}`,
      passiveUnlocked(r) ? tx("Passiva liberada") : tx`Passiva: ${r.candyCount}/${cost ?? "?"} doces`].join("\n")
    : `${r.name} #${no}\n${tx("Não capturado")}`;

  let foot = "";
  if (got) {
    const done = passiveUnlocked(r);
    const pct = done ? 100 : cost ? Math.min(100, Math.round((r.candyCount / cost) * 100)) : 0;
    const ready = done || (cost !== null && r.candyCount >= cost);
    foot = `<div class="dx-foot"><span class="dx-iv ${iv >= 170 ? "max" : iv >= 140 ? "hi" : iv <= 90 ? "lo" : ""}">${iv}<small>IV</small></span>`
      + `<span class="dx-candy">${candy ? `<img src="${candy}" alt="">` : ""}${r.candyCount}${!done && cost !== null ? `<small>/${cost}</small>` : ""}</span></div>`
      + `<div class="dx-prog${ready ? " ready" : ""}"><i style="width:${pct}%"></i></div>`;
  }
  const marks = [r.hunted ? `<span class="hunt-star"${r.huntShiny ? ` title="${tx("Caçando só shiny")}"` : ""}>★${r.huntShiny ? "✦" : ""}</span>` : "", r.pokerus ? '<span class="pkrs">PKRS</span>' : "",
    got && shiny(r) ? '<span class="dx-sh">✦</span>' : "", got && passiveUnlocked(r) ? '<span class="dx-pa">P</span>' : ""].join("");

  const ic = icon ? `<img class="ic" src="${icon}" alt="">` : '<span class="ic"></span>';
  const cls = `dx${got ? "" : " dx-un"}${got && shiny(r) ? " dx-shiny" : ""}${art ? " art" : ""}`;
  const via = evo ? `<div class="dx-evo" title="${esc(tx`${r.name} evolui para ${evo}`)}">→ ${esc(evo)}</div>` : "";
  const open = `<li class="${cls}" data-root="${r.speciesId}" role="button" tabindex="0" title="${esc(tip)}" aria-label="${tx`Abrir ficha de ${esc(r.name)}`}">`;
  // Com arte: a ilustração ganha o topo do card, número e selos nos cantos, sprite sobre a borda.
  if (art) {
    return open + `<div class="dx-pic ${art.kind}" style="--art:url('${art.src}');${artVars(r.types)}"><span class="dx-no">#${no}</span>${marks ? `<span class="dx-marks">${marks}</span>` : ""}${ic}</div>`
      + `<div class="dx-body"><div class="dx-name"><strong>${esc(r.name)}</strong></div>${via}${foot}</div></li>`;
  }
  return open + `<div class="dx-top">${ic}<div class="dx-main"><div class="dx-name"><strong>${esc(r.name)}</strong></div>`
    + `<div class="dx-sub"><span class="dx-no">#${no}</span>${marks}</div>${via}</div></div>${foot}</li>`;
}

const PKRS_TIP = "Pokérus hoje: começar a run com ele rende mais doces e experiência";

/** Doces prontos (ou quase) para passiva ou redução de custo, dos starters mais fortes. */
function candyStrip(list: CandyPick[], assets?: Assets): string {
  if (!list.length) return "";
  return `<div class="pkrs-strip candy-strip"><span class="pkrs-cap" title="${tx("Doces prontos ou quase para passiva (P) ou custo menor (−1), dos starters mais fortes")}">🍬</span>`
    + list.map((c) => {
      const ic = assets && c.iconKey ? assets.icon(c.iconKey, c.iconFrame) : "";
      const ready = c.have >= c.need;
      const what = c.kind === "passive" ? "P" : "−1";
      const tip = tx`${c.name}: ${c.kind === "passive" ? tx("liberar passiva") : tx("baixar o custo em 1")}, ${c.have}/${c.need} doces${ready ? "" : tx`, faltam ${c.need - c.have}`}`;
      return `<button type="button" class="pkrs-mon cdy${ready ? " ready" : ""}" data-root="${c.id}" title="${esc(tip)}">${ic ? `<img src="${ic}" alt="">` : esc(c.name)}<b>${what}</b></button>`;
    }).join("") + `</div>`;
}

function pokerusStrip(rows: DexRow[], assets?: Assets): string {
  const list = rows.filter((r) => r.pokerus);
  if (!list.length) return "";
  return `<div class="pkrs-strip" title="${tx(PKRS_TIP)}"><span class="pkrs">PKRS</span><span class="pkrs-cap">${tx("Hoje")}</span>`
    + list.map((r) => { const ic = assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "";
      return `<button type="button" class="pkrs-mon${caught(r) ? "" : " un"}" data-root="${r.speciesId}" aria-label="${tx`Abrir ficha de ${esc(r.name)}`}">${ic ? `<img src="${ic}" alt="">` : ""}${esc(r.name)}</button>`; }).join("")
    + `</div>`;
}

const EGG_TIERS = lazy(["Comum", "Raro", "Épico", "Lendário", "Manaphy"]);

const TIER_KEYS = lazy(["Comuns", "Raros", "Épicos", "Lendários"]);
const VOUCHERS = lazy(["Vale de 1 ovo", "Vale Plus, 5 ovos", "Vale Premium, 10 ovos", "Vale Gold, 25 ovos"]);
const inEggs = (n: number) => (n === 1 ? tx("no próximo") : tx`em até ${n}`);

/** Garantias por nível, lendário do dia, vales e máquinas. */
function eggOdds(st: EggState, rows: DexRow[], assets?: Assets): string {
  const now = Date.now(), byId = new Map(rows.map((r) => [r.speciesId, r])), missing = missingByTier(rows);
  const line = [3, 2, 1, 0].map((t) => {
    const left = t ? pityLeft(t, st.pity[t]) : 0, fresh = freshLeft(st.fresh[t]);
    const tip = !t ? "" : tx`${st.pity[t]} de ${PITY[t]} ovos sem um deste nível. A garantia troca o próximo ovo que sairia comum` + (t === 3 ? `. ${tx`Na máquina Legendary UP! cada ovo conta em dobro aqui: em até ${pityLeft(3, st.pity[3], true)}`}` : "");
    const newTip = missing[t] ? tx`${Math.min(9, st.fresh[t])} de 9 ovos deste nível sem espécie nova. Depois disso o próximo traz uma que falta` : tx("Você já tem todos deste nível");
    return `<div class="eg-r t${t}"><b>${TIER_KEYS[t]}</b><span title="${esc(tip)}">${t ? `<i class="pg-bar"><i style="width:${Math.min(100, (st.pity[t] / PITY[t]) * 100)}%"></i></i>${inEggs(left)}` : "-"}</span>`
      + `<span title="${esc(newTip)}">${missing[t] ? inEggs(fresh) : "✓"}</span><span>${missing[t]}</span></div>`;
  }).join("");
  const mon = (id: number) => { const r = byId.get(id), ic = r && assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "";
    return `<button type="button" class="pkrs-mon${r && caught(r) ? "" : " un"}" data-root="${id}" aria-label="${tx`Abrir ficha de ${esc(r?.name ?? "?")}`}">${ic ? `<img src="${ic}" alt="">` : ""}${esc(r?.name ?? "?")}</button>`; };
  const today = dayLegend(now), has = !!byId.get(today) && caught(byId.get(today)!), next = has ? nextMissing(now, (id) => !!byId.get(id) && !caught(byId.get(id)!)) : null;
  const legend = `<div class="eg-leg" title="${tx("Máquina Legendary UP!. Metade dos ovos lendários dela traz o destaque do dia, que troca à meia-noite UTC")}"><span class="pkrs-cap">${tx("Lendário de hoje")}</span>${mon(today)}${has ? `<small>${tx("você já tem")}</small>` : ""}`
    + (next ? `<span class="pkrs-cap">${next.days === 1 ? tx("Próximo que falta, amanhã") : tx`Próximo que falta, em ${next.days} dias`}</span>${mon(next.id)}` : "") + `</div>`;
  const vouchers = `<div class="eg-leg"><span class="pkrs-cap">${tx("Vales")}</span>${[1, 5, 10, 25].map((n, i) => `<span class="eg-v${st.vouchers[i] ? " on" : ""}" title="${esc(VOUCHERS[i])}"><b>${st.vouchers[i]}</b> × ${n}🥚</span>`).join("")}</div>`;
  const machines = `<ul class="eg-m"><li><b>Move UP!</b> ${tx("golpe de ovo raro: 1 em 12 nos comuns, contra 1 em 36")}</li><li><b>Legendary UP!</b> ${tx("lendário: 1 em 128, contra 1 em 256")}</li><li><b>Shiny UP!</b> ${tx("shiny: 1 em 64, contra 1 em 128")}</li></ul>`;
  return `<div class="eg-t"><div class="eg-r eg-h"><span></span><span>${tx("Garantido")}</span><span>${tx("Espécie nova")}</span><span title="${tx("Starters deste nível que ainda faltam e saem nas máquinas")}">${tx("Faltam")}</span></div>${line}</div>${legend}${vouchers}${machines}`;
}

function eggSection(eggs: EggInfo[], rows: DexRow[], open: boolean, st: EggState | null, assets?: Assets): string {
  if (!eggs.length && !(st && rows.length)) return "";
  const names = new Map(rows.map((r) => [r.speciesId, r.name]));
  const list = [...eggs].sort((a, b) => a.hatchWaves - b.hatchWaves).map((e) => {
    const name = e.speciesId !== null ? names.get(e.speciesId) : undefined;
    return `<span class="egg t${e.tier}" title="${tx`Ovo ${EGG_TIERS[e.tier] ?? ""}`}">🥚 ${name ? `${esc(name)}, ` : ""}<b>${e.hatchWaves}</b> ${e.hatchWaves === 1 ? tx("onda") : tx("ondas")}</span>`;
  }).join("");
  return `<details class="more fold eggs" data-eggs${open ? " open" : ""}><summary>${tx`Ovos (${eggs.length}/${MAX_EGGS})`}</summary>${list ? `<div class="egglist">${list}</div>` : ""}${st && rows.length ? eggOdds(st, rows, assets) : ""}</details>`;
}

export function renderDex(rows: DexRow[], filter: DexFilter, query: string, page = 0, sort: DexSort = "dex", assets?: Assets, eggs: EggInfo[] = [], eggsOpen = false, arts: Map<number, CardArt | null> | null = null, candy: CandyPick[] = [], eggState: EggState | null = null): string {
  const head = `<div class="dx-bar">`
    + `<div class="dx-filters" role="group" aria-label="${tx("Filtro da Dex")}">${DEX_FILTERS.map((f) => ({ f, n: filterDex(rows, f.id).length }))
      .filter(({ f, n }) => n > 0 || f.id === "all" || f.id === filter)
      .map(({ f, n }) => `<button type="button" class="chipbtn sm" data-filter="${f.id}" aria-pressed="${f.id === filter}" title="${esc(f.tip)}">${f.label}<small>${n}</small></button>`).join("")}</div>`
    + `<div class="dx-row2"><input type="search" class="dex-search" placeholder="${tx("Buscar")}" title="${tx("Nome do starter ou de uma evolução")}" aria-label="${tx("Buscar por nome do starter ou da evolução")}" value="${esc(query)}">`
    + `<div class="seg dx-sort" role="group" aria-label="${tx("Ordenar")}">${SORTS.map((s) => `<button type="button" data-sort="${s.id}" aria-pressed="${s.id === sort}" title="${esc(s.tip)}">${s.label}</button>`).join("")}</div></div></div>`
    + pokerusStrip(rows, assets) + candyStrip(candy, assets) + eggSection(eggs, rows, eggsOpen, eggState, assets);
  if (!rows.length) {
    return head + `<div class="empty">${tx("Não encontrei a lista de Pokémon do jogo. Abra a tela de seleção de Pokémon uma vez e volte aqui.")}</div>`;
  }
  const q = fold(query.trim());
  const list = sortDex(filterDex(rows, filter).filter((r) => !q || fold(r.name).includes(q) || evoMatch(r, q) !== undefined), sort);
  if (!list.length) return head + `<div class="empty">${tx("Nenhum Pokémon com esse filtro.")}</div>`;
  const pages = Math.ceil(list.length / PAGE);
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = list.slice(p * PAGE, p * PAGE + PAGE);
  const pager = pages > 1
    ? `<div class="dx-pager"><button type="button" class="chipbtn sm" data-page="${p - 1}" aria-label="${tx("Página anterior")}" ${p === 0 ? "disabled" : ""}>‹</button>`
      + `<span>${p * PAGE + 1}-${p * PAGE + slice.length} / ${list.length}</span>`
      + `<button type="button" class="chipbtn sm" data-page="${p + 1}" aria-label="${tx("Próxima página")}" ${p >= pages - 1 ? "disabled" : ""}>›</button></div>`
    : "";
  return head + pager + `<ul class="dx-list">${slice.map((r) => card(r, assets, arts, evoMatch(r, q))).join("")}</ul>` + (pages > 1 ? pager : "");
}
