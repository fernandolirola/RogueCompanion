// Aba Dex: lista de starters com filtros, busca e paginação.
import { DEX_SHINY_BIT, PASSIVE_CANDY_COST, PASSIVE_UNLOCKED_BIT, STAT_LABELS_SHORT } from "../constants";
import type { DexEntry } from "../types";
import { esc, plural } from "./text";

export type DexRow = { speciesId: number; name: string; cost: number | null } & DexEntry;
export type DexFilter = "all" | "uncaught" | "noShiny" | "passiveLocked" | "canBuy";

export const DEX_FILTERS: Array<{ id: DexFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "uncaught", label: "Não capturados" },
  { id: "noShiny", label: "Sem shiny" },
  { id: "passiveLocked", label: "Passiva bloqueada" },
  { id: "canBuy", label: "Doces suficientes" },
];

const PAGE = 50;

const caught = (r: DexRow) => r.caughtAttr !== 0n;
const passiveUnlocked = (r: DexRow) => (r.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
export const passiveCost = (r: DexRow): number | null => {
  if (r.cost === null) return null;
  const idx = Math.min(PASSIVE_CANDY_COST.length, Math.max(1, Math.ceil(r.cost))) - 1;
  return PASSIVE_CANDY_COST[idx];
};

export function filterDex(rows: DexRow[], f: DexFilter): DexRow[] {
  switch (f) {
    case "uncaught": return rows.filter((r) => !caught(r));
    case "noShiny": return rows.filter((r) => caught(r) && (r.caughtAttr & DEX_SHINY_BIT) === 0n);
    case "passiveLocked": return rows.filter((r) => caught(r) && !passiveUnlocked(r));
    case "canBuy": return rows.filter((r) => { const c = passiveCost(r); return caught(r) && !passiveUnlocked(r) && c !== null && r.candyCount >= c; });
    default: return rows;
  }
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function countNatures(attr: bigint): number {
  let n = 0;
  for (let i = 1; i <= 25; i++) if ((attr >> BigInt(i)) & 1n) n++;
  return n;
}

function abilities(attr: number): string {
  const out = [attr & 1 ? "1" : "", attr & 2 ? "2" : "", attr & 4 ? "oculta" : ""].filter(Boolean);
  return out.length ? out.join(", ") : "nenhuma";
}

export function renderDex(rows: DexRow[], filter: DexFilter, query: string, page = 0): string {
  const controls = `<div class="status" role="group" aria-label="Filtro da Dex">${DEX_FILTERS.map((f) => `<button type="button" class="btn" data-filter="${f.id}" aria-pressed="${f.id === filter}">${f.label}</button>`).join("")}</div>`
    + `<section><input type="search" class="dex-search" placeholder="Buscar por nome" aria-label="Buscar por nome" value="${esc(query)}"></section>`;
  if (!rows.length) {
    return controls + `<div class="empty">Não encontrei a lista de Pokémon do jogo. Abra a tela de seleção de Pokémon uma vez e volte aqui.</div>`;
  }
  const q = fold(query.trim());
  const list = filterDex(rows, filter).filter((r) => !q || fold(r.name).includes(q));
  if (!list.length) return controls + `<div class="empty">Nenhum Pokémon com esse filtro.</div>`;
  const pages = Math.ceil(list.length / PAGE);
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = list.slice(p * PAGE, p * PAGE + PAGE);
  const body = slice.map((r) => {
    const cost = passiveCost(r);
    const passive = passiveUnlocked(r) ? "passiva liberada" : `passiva bloqueada${cost !== null ? `, custa ${cost}` : ""}`;
    const nat = countNatures(r.natureAttr);
    return `<tr><td><strong>${esc(r.name)}</strong>${caught(r) ? "" : ' <span class="meta">não capturado</span>'}${(r.caughtAttr & DEX_SHINY_BIT) !== 0n ? " ✦" : ""}`
      + `<span class="u">IVs ${r.ivs.join("/")} (${STAT_LABELS_SHORT})</span></td>`
      + `<td class="meta">${nat} ${plural(nat, "natureza", "naturezas")}<br>habilidades ${abilities(r.abilityAttr)}</td>`
      + `<td class="meta">${r.candyCount} ${plural(r.candyCount, "doce", "doces")}<br>${passive}</td></tr>`;
  }).join("");
  const nav = pages > 1
    ? `<div class="opts"><button type="button" class="btn" data-page="${p - 1}" ${p === 0 ? "disabled" : ""}>Anterior</button>`
      + `<span>${p * PAGE + 1}–${p * PAGE + slice.length} de ${list.length}</span>`
      + `<button type="button" class="btn" data-page="${p + 1}" ${p >= pages - 1 ? "disabled" : ""}>Próxima</button></div>`
    : `<div class="opts"><span>${list.length} ${plural(list.length, "Pokémon", "Pokémon")}</span></div>`;
  return controls + nav + `<section><table><tbody>${body}</tbody></table></section>`;
}
