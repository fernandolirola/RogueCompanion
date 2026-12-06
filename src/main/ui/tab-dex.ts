import { DEX_SHINY_BIT, PASSIVE_CANDY_COST, PASSIVE_UNLOCKED_BIT } from "../constants";
import type { DexEntry, EggInfo } from "../types";
import type { Assets } from "./assets";
import { STAT_LABELS, esc, plural } from "./text";

export type DexRow = { speciesId: number; name: string; cost: number | null; iconKey?: string; iconFrame?: string; hunted?: boolean } & DexEntry;
export type DexFilter = "all" | "hunt" | "uncaught" | "noShiny" | "passiveLocked" | "nearPassive" | "canBuy";
export type DexSort = "dex" | "ivs" | "candy";

const DEX_FILTERS: Array<{ id: DexFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "hunt", label: "Caçando" },
  { id: "uncaught", label: "Não capturados" },
  { id: "noShiny", label: "Sem shiny" },
  { id: "passiveLocked", label: "Passiva bloqueada" },
  { id: "nearPassive", label: "Quase passiva" },
  { id: "canBuy", label: "Doces suficientes" },
];

const SORTS: Array<{ id: DexSort; label: string }> = [
  { id: "dex", label: "Nº" },
  { id: "ivs", label: "IVs" },
  { id: "candy", label: "Perto da passiva" },
];

const PAGE = 50;

const caught = (r: DexRow) => r.caughtAttr !== 0n;
const shiny = (r: DexRow) => (r.caughtAttr & DEX_SHINY_BIT) !== 0n;
const passiveUnlocked = (r: DexRow) => (r.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
export const passiveCost = (r: DexRow): number | null => {
  if (r.cost === null) return null;
  const idx = Math.min(PASSIVE_CANDY_COST.length, Math.max(1, Math.ceil(r.cost))) - 1;
  return PASSIVE_CANDY_COST[idx];
};
const ivTotal = (r: DexRow) => r.ivs.reduce((a, b) => a + b, 0);
const passiveProgress = (r: DexRow) => {
  if (passiveUnlocked(r) || !caught(r)) return -1;
  const c = passiveCost(r);
  return c ? r.candyCount / c : -1;
};

function filterDex(rows: DexRow[], f: DexFilter): DexRow[] {
  switch (f) {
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
  const out = [attr & 1 ? "1" : "", attr & 2 ? "2" : "", attr & 4 ? "oculta" : ""].filter(Boolean);
  return out.length ? out.join(", ") : "nenhuma";
}

const ivClass = (v: number) => (v === 31 ? "max" : v >= 25 ? "hi" : v <= 10 ? "lo" : "");

function card(r: DexRow, assets?: Assets): string {
  const icon = assets && r.iconKey ? assets.icon(r.iconKey, r.iconFrame ?? "") : "";
  const candy = assets ? assets.item("candy") : "";
  const cost = passiveCost(r);
  const nat = countNatures(r.natureAttr);
  const no = String(r.speciesId).padStart(4, "0");

  let side: string;
  if (!caught(r)) {
    side = `<div class="dx-side muted">não capturado</div>`;
  } else if (passiveUnlocked(r)) {
    side = `<div class="dx-side"><span class="dx-done">Passiva liberada</span><span class="dx-candy">${candy ? `<img src="${candy}" alt="">` : ""}${r.candyCount}</span></div>`;
  } else {
    const pct = cost ? Math.min(100, Math.round((r.candyCount / cost) * 100)) : 0;
    const ready = cost !== null && r.candyCount >= cost;
    side = `<div class="dx-side"><span class="dx-candy">${candy ? `<img src="${candy}" alt="">` : ""}${r.candyCount}${cost !== null ? `<small>/${cost}</small>` : ""}</span>`
      + `<div class="dx-prog${ready ? " ready" : ""}" role="img" aria-label="${r.candyCount} de ${cost ?? "?"} ${plural(r.candyCount, "doce", "doces")} para a passiva"><i style="width:${pct}%"></i></div>`
      + `<span class="dx-cap">${ready ? "Pode liberar a passiva" : "para a passiva"}</span></div>`;
  }

  const ivs = caught(r)
    ? `<div class="dx-ivs">${r.ivs.map((v, i) => `<span class="${ivClass(v)}" title="${STAT_LABELS[i]} ${v}"><b>${v}</b><small>${STAT_LABELS[i]}</small></span>`).join("")}</div>`
    : "";
  const tags = caught(r)
    ? `<div class="dx-tags"><span>${nat} ${plural(nat, "natureza", "naturezas")}</span><span>Hab. ${abilities(r.abilityAttr)}</span>${shiny(r) ? '<span class="sh">✦ shiny</span>' : ""}</div>`
    : "";

  return `<li class="dx${caught(r) ? "" : " dx-un"}" data-root="${r.speciesId}" role="button" tabindex="0" aria-label="Abrir ficha de ${esc(r.name)}">${icon ? `<img class="ic" src="${icon}" alt="">` : '<span class="ic"></span>'}`
    + `<div class="dx-main"><div class="dx-name">${r.hunted ? '<span class="hunt-star" title="Na lista de caça">★</span>' : ""}<strong>${esc(r.name)}</strong><span class="dx-no">#${no}</span></div>${ivs}${tags}</div>${side}</li>`;
}

const EGG_TIERS = ["Comum", "Raro", "Épico", "Lendário", "Manaphy"];

function eggSection(eggs: EggInfo[], rows: DexRow[], open: boolean): string {
  if (!eggs.length) return "";
  const names = new Map(rows.map((r) => [r.speciesId, r.name]));
  const list = [...eggs].sort((a, b) => a.hatchWaves - b.hatchWaves).map((e) => {
    const name = e.speciesId !== null ? names.get(e.speciesId) : undefined;
    return `<span class="egg t${e.tier}" title="Ovo ${EGG_TIERS[e.tier] ?? ""}">🥚 ${name ? `${esc(name)}, ` : ""}<b>${e.hatchWaves}</b> ${e.hatchWaves === 1 ? "onda" : "ondas"}</span>`;
  }).join("");
  return `<details class="more fold eggs" data-eggs${open ? " open" : ""}><summary>Ovos (${eggs.length})</summary><div class="egglist">${list}</div></details>`;
}

export function renderDex(rows: DexRow[], filter: DexFilter, query: string, page = 0, sort: DexSort = "dex", assets?: Assets, eggs: EggInfo[] = [], eggsOpen = false): string {
  const head = `<div class="dx-bar">`
    + `<div class="dx-row2"><select class="dex-filter" aria-label="Filtro da Dex">${DEX_FILTERS.map((f) => `<option value="${f.id}"${f.id === filter ? " selected" : ""}>${f.label}</option>`).join("")}</select>`
    + `<input type="search" class="dex-search" placeholder="Buscar por nome" aria-label="Buscar por nome" value="${esc(query)}">`
    + `<div class="dx-sort" role="group" aria-label="Ordenar">${SORTS.map((s) => `<button type="button" class="chipbtn sm" data-sort="${s.id}" aria-pressed="${s.id === sort}">${s.label}</button>`).join("")}</div></div></div>`
    + eggSection(eggs, rows, eggsOpen);
  if (!rows.length) {
    return head + `<div class="empty">Não encontrei a lista de Pokémon do jogo. Abra a tela de seleção de Pokémon uma vez e volte aqui.</div>`;
  }
  const q = fold(query.trim());
  const list = sortDex(filterDex(rows, filter).filter((r) => !q || fold(r.name).includes(q)), sort);
  if (!list.length) return head + `<div class="empty">Nenhum Pokémon com esse filtro.</div>`;
  const pages = Math.ceil(list.length / PAGE);
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = list.slice(p * PAGE, p * PAGE + PAGE);
  const pager = pages > 1
    ? `<div class="dx-pager"><button type="button" class="chipbtn sm" data-page="${p - 1}" aria-label="Página anterior" ${p === 0 ? "disabled" : ""}>‹</button>`
      + `<span>${p * PAGE + 1}–${p * PAGE + slice.length} de ${list.length}</span>`
      + `<button type="button" class="chipbtn sm" data-page="${p + 1}" aria-label="Próxima página" ${p >= pages - 1 ? "disabled" : ""}>›</button></div>`
    : `<div class="dx-pager"><span>${list.length} Pokémon</span></div>`;
  return head + pager + `<ul class="dx-list">${slice.map((r) => card(r, assets)).join("")}</ul>` + (pages > 1 ? pager : "");
}
