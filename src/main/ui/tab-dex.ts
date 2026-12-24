import { lazy, tx } from "../i18n";
import { DEX_SHINY_BIT, passiveCandyCost, sum, PASSIVE_UNLOCKED_BIT } from "../constants";
import type { CandyPick } from "../candy";
import { baseCost } from "../candy";
import type { CardArt } from "../bridge-client";
import type { DexEntry, EggInfo } from "../types";
import { MAX_EGGS, PITY, dayLegend, freshLeft, missingByTier, nextMissing, pityLeft, type EggState } from "../eggs";
import type { Assets } from "./assets";
import { shutFold } from "./sections";
import { STAT_LABELS, artVars, esc, plural } from "./text";

export type DexRow = { speciesId: number; name: string; cost: number | null; iconKey?: string; iconFrame?: string; types?: number[]; hunted?: boolean; huntShiny?: boolean; pokerus?: boolean; evos?: string[]; hasHidden?: boolean; eggMoves?: number } & DexEntry;
export type DexFilter = "all" | "pokerus" | "hunt" | "uncaught" | "noShiny" | "passiveLocked" | "nearPassive" | "canBuy";
export type DexSort = "dex" | "ivs" | "candy";
export type DexView = "mons" | "eggs";

const DEX_FILTERS: Array<{ id: DexFilter; label: string }> = lazy([
  { id: "all", label: "Todos" },
  { id: "hunt", label: "Lista de caça" },
  { id: "canBuy", label: "Passiva pronta" },
  { id: "nearPassive", label: "Quase na passiva" },
  { id: "uncaught", label: "Faltando" },
  { id: "noShiny", label: "Sem shiny" },
  { id: "passiveLocked", label: "Sem passiva" },
  { id: "pokerus", label: "Com Pokérus" },
]);

const SORTS: Array<{ id: DexSort; label: string }> = lazy([
  { id: "dex", label: "Número" },
  { id: "ivs", label: "IVs" },
  { id: "candy", label: "Perto da passiva" },
]);

/** Ficam na lista mesmo vazios, senão ninguém descobre que existem. */
const ALWAYS: DexFilter[] = ["all", "hunt", "canBuy"];

const IV_MAX = 186;
/** Do vermelho ao verde entre 90 e 185; os 6 perfeitos ficam dourados. */
const ivColor = (n: number) => (n >= IV_MAX ? "var(--gold)" : `hsl(${Math.round(Math.max(0, Math.min(1, (n - 90) / 95)) * 135)} 65% 70%)`);

const PAGE = 60;

const caught = (r: DexRow) => r.caughtAttr !== 0n;
const shiny = (r: DexRow) => (r.caughtAttr & DEX_SHINY_BIT) !== 0n;
const passiveUnlocked = (r: DexRow) => (r.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
export const passiveCost = (r: DexRow): number | null => (r.cost === null ? null : passiveCandyCost(baseCost(r.cost, r.valueReduction ?? 0)));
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

/** O que falta no starter; vai na dica, porque repetido em cada linha virava ruído. */
function missing(r: DexRow): string {
  const eggs = 4 - [1, 2, 4, 8].filter((b) => (r.eggMoves ?? 15) & b).length;
  return [shiny(r) ? "" : tx("shiny"), r.hasHidden && !(r.abilityAttr & 4) ? tx("habilidade oculta") : "", passiveUnlocked(r) ? "" : tx("passiva"),
    eggs ? tx`${eggs} ${plural(eggs, tx("golpe de ovo"), tx("golpes de ovo"))}` : ""].filter(Boolean).join(", ");
}

/** Uma linha curta por Pokémon: caça, não capturado ou a passiva. */
function status(r: DexRow): [string, string] {
  if (r.hunted) return ["good", r.huntShiny ? tx("★ Caçando só shiny") : tx("★ Na sua lista de caça")];
  if (!caught(r)) return ["", tx("Não capturado")];
  if (!passiveUnlocked(r)) {
    const cost = passiveCost(r);
    return cost !== null && r.candyCount >= cost ? ["gold", tx("Passiva pronta para liberar")] : ["", tx`Passiva: ${r.candyCount}/${cost ?? "?"} doces`];
  }
  return missing(r) ? ["", tx("Passiva liberada")] : ["good", tx("Você já tem o principal")];
}

/** Evolução que casa com a busca quando o nome do starter não casa. */
const evoMatch = (r: DexRow, q: string): string | undefined => (!q || fold(r.name).includes(q) ? undefined : r.evos?.find((n) => fold(n).includes(q)));

function card(r: DexRow, assets?: Assets, arts?: Map<number, CardArt | null> | null, evo?: string): string {
  const art = arts?.get(r.speciesId);
  const icon = assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "";
  const cost = passiveCost(r);
  const no = String(r.speciesId % 2000).padStart(4, "0");
  const got = caught(r);
  const iv = ivTotal(r);
  const nat = countNatures(r.natureAttr);
  const tip = got
    ? [`${r.name} #${no}`, `IVs ${r.ivs.map((v, i) => `${STAT_LABELS[i]} ${v}`).join(" ")}`, tx`${nat} ${plural(nat, tx("natureza"), tx("naturezas"))} · Hab. ${abilities(r.abilityAttr)}`,
      passiveUnlocked(r) ? tx("Passiva liberada") : tx`Passiva: ${r.candyCount}/${cost ?? "?"} doces`, missing(r) ? tx`Falta: ${missing(r)}` : ""].filter(Boolean).join("\n")
    : `${r.name} #${no}\n${tx("Não capturado")}`;

  const [cls, text] = status(r);
  const via = evo ? `<p class="dx-evo">${tx`evolui para ${esc(evo)}`}</p>` : "";
  const side = got ? `<span class="dx-side${iv === IV_MAX ? " max" : ""}" style="color:${ivColor(iv)}">${iv} IV</span>` : "";
  const marks = (got && shiny(r) ? `<i class="dx-sh">Shiny</i>` : "") + (r.pokerus ? `<i class="dx-pk">${tx("Pokérus")}</i>` : "");
  const pic = art ? `<span class="dx-pic ${art.kind}" style="--art:url('${art.src}');${artVars(r.types)}"></span>` : "";
  return `<li class="dx${got ? "" : " dx-un"}${art ? " art" : ""}" data-root="${r.speciesId}" role="button" tabindex="0" title="${esc(tip)}" aria-label="${tx`Abrir ficha de ${esc(r.name)}`}">${pic}`
    + `${icon ? `<img class="ic" src="${icon}" alt="">` : '<span class="ic"></span>'}<div class="dx-main"><div class="dx-name"><strong>${esc(r.name)}</strong>${marks}</div>${via}<p class="${cls}">${text}</p></div>${side}</li>`;
}

const PKRS_TIP = "Pokérus hoje: começar a run com ele rende mais doces e experiência";

const monBtn = (id: number, name: string, ic: string, end = "", cls = "") => `<button type="button" class="pkrs-mon${cls}" data-root="${id}" aria-label="${tx`Abrir ficha de ${esc(name)}`}">${ic ? `<img src="${ic}" alt="">` : ""}${esc(name)}${end}</button>`;

/** Doces prontos (ou quase) para passiva ou redução de custo, dos starters mais fortes. */
function candyStrip(list: CandyPick[], assets?: Assets): string {
  const rows = list.map((c) => {
    const left = c.need - c.have, what = c.kind === "passive" ? tx("liberar passiva") : tx("baixar o custo em 1");
    return `<li>${monBtn(c.id, c.name, assets && c.iconKey ? assets.icon(c.iconKey, c.iconFrame) : "")}<span>${what}<small class="${left > 0 ? "" : "gold"}">${left > 0 ? tx`faltam ${left} doces` : tx("pronto")}</small></span></li>`;
  }).join("");
  return shutFold("candy", tx("Onde gastar doces"), String(list.length), rows ? `<ul class="cdl">${rows}</ul>` : "", tx("Dos starters mais fortes, o que já dá ou quase dá para comprar"));
}

function pokerusStrip(rows: DexRow[], assets?: Assets): string {
  const list = rows.filter((r) => r.pokerus);
  if (!list.length) return "";
  return `<div class="pkrs-strip" title="${tx(PKRS_TIP)}"><span class="pkrs-cap">${tx("Pokérus hoje")}</span>`
    + list.map((r) => monBtn(r.speciesId, r.name, assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "", "", caught(r) ? "" : " un")).join("") + `</div>`;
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
    return `<li class="t${t}"><div class="eg-h"><b>${TIER_KEYS[t]}</b><span>${missing[t] ? tx`faltam ${missing[t]} espécies` : tx("você tem todas")}</span></div>`
      + (t ? `<div class="pg-bar"><i style="width:${Math.min(100, (st.pity[t] / PITY[t]) * 100)}%"></i></div><p title="${esc(tip)}">${left === 1 ? tx("Garantido no próximo ovo") : tx`Garantido em até ${left} ovos`}</p>` : "")
      + (missing[t] ? `<p title="${esc(newTip)}">${fresh === 1 ? tx("Espécie nova no próximo deste nível") : tx`Espécie nova em até ${fresh} deste nível`}</p>` : "") + `</li>`;
  }).join("");
  const mon = (id: number) => { const r = byId.get(id); return monBtn(id, r?.name ?? "?", r && assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "", "", r && caught(r) ? "" : " un"); };
  const today = dayLegend(now), has = !!byId.get(today) && caught(byId.get(today)!), next = has ? nextMissing(now, (id) => !!byId.get(id) && !caught(byId.get(id)!)) : null;
  const legend = `<h2>${tx("Lendário de hoje")}</h2><div class="eg-leg" title="${tx("Máquina Legendary UP!. Metade dos ovos lendários dela traz o destaque do dia, que troca à meia-noite UTC")}">${mon(today)}<span>${has ? tx("você já tem") : tx("você ainda não tem")}</span></div>`
    + (next ? `<div class="eg-leg">${mon(next.id)}<span>${next.days === 1 ? tx("Próximo que falta, amanhã") : tx`Próximo que falta, em ${next.days} dias`}</span></div>` : "");
  const vs = VOUCHERS.map((name, i) => (st.vouchers[i] ? `<li class="on"><span>${name}</span><b>${st.vouchers[i]}</b></li>` : "")).join("");
  const vouchers = `<h2>${tx("Seus vales")}</h2>${vs ? `<ul class="eg-vs">${vs}</ul>` : `<p class="meta">${tx("Nenhum vale agora.")}</p>`}`;
  const machines = `<h2>${tx("O que cada máquina melhora")}</h2><ul class="eg-m"><li><b>Move UP!</b> ${tx("golpe de ovo raro: 1 em 12 nos comuns, contra 1 em 36")}</li><li><b>Legendary UP!</b> ${tx("lendário: 1 em 128, contra 1 em 256")}</li><li><b>Shiny UP!</b> ${tx("shiny: 1 em 64, contra 1 em 128")}</li></ul>`;
  return `<h2>${tx("Próximos ovos")}</h2><ul class="eg-t">${line}</ul>${legend}${vouchers}${machines}`;
}

function eggView(eggs: EggInfo[], rows: DexRow[], st: EggState | null, assets?: Assets): string {
  const byId = new Map(rows.map((r) => [r.speciesId, r]));
  const list = [...eggs].sort((a, b) => a.hatchWaves - b.hatchWaves).map((e) => {
    const r = e.speciesId !== null ? byId.get(e.speciesId) : undefined, ic = r?.iconKey && assets ? assets.icon(r.iconKey, r.iconFrame ?? "") : "";
    return `<li class="t${e.tier}">${ic ? `<img src="${ic}" alt="">` : '<span class="egi"></span>'}<div><strong>${r ? esc(r.name) : tx("Ovo")}</strong><b>${tx`Ovo ${EGG_TIERS[e.tier] ?? ""}`}</b></div><span>${e.hatchWaves === 1 ? tx("choca em 1 onda") : tx`choca em ${e.hatchWaves} ondas`}</span></li>`;
  });
  const first = list.slice(0, 5), rest = list.slice(5);
  return `<section class="eg"><h2>${tx("Ovos chocando")}<span>${eggs.length}/${MAX_EGGS}</span></h2>${list.length ? `<ul class="egl">${first.join("")}</ul>${shutFold("eggs-more", rest.length === 1 ? tx("Mais 1 ovo") : tx`Mais ${rest.length} ovos`, "", rest.length ? `<ul class="egl">${rest.join("")}</ul>` : "")}` : `<p class="meta">${tx("Nenhum ovo agora.")}</p>`}`
    + (st && rows.length ? eggOdds(st, rows, assets) : "") + `</section>`;
}

export function renderDex(rows: DexRow[], filter: DexFilter, query: string, page = 0, sort: DexSort = "dex", assets?: Assets, eggs: EggInfo[] = [], view: DexView = "mons", arts: Map<number, CardArt | null> | null = null, candy: CandyPick[] = [], eggState: EggState | null = null): string {
  const sub = `<div class="dx-views" role="group" aria-label="${tx("Parte da Dex")}"><button type="button" data-view="mons" aria-pressed="${view === "mons"}">Pokémon</button><button type="button" data-view="eggs" aria-pressed="${view === "eggs"}">${tx("Ovos")}<small>${eggs.length}</small></button></div>`;
  if (view === "eggs") return `<div class="dx-bar">${sub}</div>${eggView(eggs, rows, eggState, assets)}`;
  const pick = (kind: string, label: string, opts: { id: string; label: string }[], on: string) => `<label class="dx-pick"><span>${label}</span><select data-dex="${kind}">${opts.map((o) => `<option value="${o.id}"${o.id === on ? " selected" : ""}>${o.label}</option>`).join("")}</select></label>`;
  const filters = DEX_FILTERS.map((f) => ({ f, n: filterDex(rows, f.id).length })).filter(({ f, n }) => n > 0 || ALWAYS.includes(f.id) || f.id === filter).map(({ f, n }) => ({ id: f.id, label: `${f.label} (${n})` }));
  const head = `<div class="dx-bar">${sub}`
    + `<input type="search" class="dex-search" placeholder="${tx("Buscar Pokémon ou evolução")}" aria-label="${tx("Buscar por nome do starter ou da evolução")}" value="${esc(query)}">`
    + `<div class="dx-row2">${pick("filter", tx("Mostrar"), filters, filter)}${pick("sort", tx("Ordenar"), SORTS.map((x) => x), sort)}</div></div>`
    + pokerusStrip(rows, assets) + candyStrip(candy, assets);
  if (!rows.length) {
    return head + `<div class="empty">${tx("Não encontrei a lista de Pokémon do jogo. Abra a tela de seleção de Pokémon uma vez e volte aqui.")}</div>`;
  }
  const q = fold(query.trim());
  const list = sortDex(filterDex(rows, filter).filter((r) => !q || fold(r.name).includes(q) || evoMatch(r, q) !== undefined), sort);
  if (!list.length) return head + `<div class="empty">${q ? tx("Nenhum Pokémon com esse filtro.") : filter === "hunt" ? tx("Sua lista de caça está vazia. Abra um Pokémon e toque em ☆ Caçar.") : filter === "canBuy" ? tx("Nenhuma passiva pronta ainda. Ordene por Perto da passiva para ver as próximas.") : tx("Nenhum Pokémon com esse filtro.")}</div>`;
  const pages = Math.ceil(list.length / PAGE);
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = list.slice(p * PAGE, p * PAGE + PAGE);
  const pager = pages > 1
    ? `<div class="dx-pager"><button type="button" class="chipbtn sm" data-page="${p - 1}" aria-label="${tx("Página anterior")}" ${p === 0 ? "disabled" : ""}>‹</button>`
      + `<span>${p * PAGE + 1}-${p * PAGE + slice.length} / ${list.length}</span>`
      + `<button type="button" class="chipbtn sm" data-page="${p + 1}" aria-label="${tx("Próxima página")}" ${p >= pages - 1 ? "disabled" : ""}>›</button></div>`
    : "";
  return head + pager + `<ul class="dx-list${arts ? " arts" : ""}">${slice.map((r) => card(r, assets, arts, evoMatch(r, q))).join("")}</ul>` + (pages > 1 ? pager : "");
}
