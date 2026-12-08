import { BIOME_NAMES, NATURE_NAMES, PASSIVE_CANDY_COST, PASSIVE_UNLOCKED_BIT, natureBit } from "../constants";
import type { BiomeChance, Route } from "../biomes";
import { TOD_NAMES } from "../biomes";
import type { ChecklistItem } from "../completion";
import { completionPct } from "../completion";
import type { CardArt } from "../bridge-client";
import type { SpeciesDetail } from "../types";
import type { Assets } from "./assets";
import { RARITY_LABELS, STAT_LABELS, artVars, esc } from "./text";

export type SheetRoutes = { biome: number; withMap: Route | null; withoutMap: Route | null; reachWithoutMap: number };

function fmtPct(p: number): string {
  const v = p * 100;
  if (v > 0 && v < 0.1) return "<0,1%";
  return `${v >= 10 ? Math.round(v) : v.toFixed(1).replace(".", ",")}%`;
}

const biomeName = (id: number) => BIOME_NAMES[id] ?? `Bioma ${id}`;

function routeRow(kind: string, tip: string, r: Route | null, extra = ""): string {
  if (!r) return `<div class="rt"><span class="rt-k" title="${esc(tip)}">${kind}</span><span class="meta">sem caminho</span></div>`;
  const chips = r.steps.map((st) => `<span class="rt-b${st.chance < 0.999 ? " maybe" : ""}"${st.chance < 0.999 ? ` title="Ligação aparece ${fmtPct(st.chance)} das vezes"` : ""}>${esc(biomeName(st.biome))}${st.chance < 0.999 ? `<small>${fmtPct(st.chance)}</small>` : ""}</span>`);
  return `<div class="rt"><div class="rt-k" title="${esc(tip)}">${kind}<span class="rt-w" title="Chega na onda ${r.arriveWave}${extra}">${r.arriveWave}</span></div>`
    + `<div class="rt-p">${chips.join('<i aria-hidden="true">›</i>')}</div></div>`;
}

const bit = (attr: bigint, b: bigint) => (attr & b) !== 0n;
const popcount = (n: number) => { let c = 0; for (let v = n; v; v &= v - 1) c++; return c; };

/** Bloco do "O que falta": rótulo, contagem e o visual. */
function tile(label: string, done: number, total: number, body: string, tip = "", wide = false): string {
  return `<div class="pg${wide ? " wide" : ""}${done >= total ? " full" : ""}"${tip ? ` title="${esc(tip)}"` : ""}><div class="pg-h"><span>${label}</span><b>${done}/${total}</b></div>${body}</div>`;
}
const dot = (on: boolean, cls = "", tip = "", text = "") => `<i class="pg-d${on ? " on" : ""}${cls ? ` ${cls}` : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${text}</i>`;

function progressHtml(d: SpeciesDetail): string {
  const c = d.caughtAttr;
  const got = c !== 0n;
  // Captura: capturado, shiny 1-3 nas cores do jogo e gêneros (bits de DexAttr).
  const cap: [boolean, string, string, string][] = [[got, "cap", "Capturado", "●"], [bit(c, 2n), "s1", "Shiny", "✦"]];
  if (d.variants[1]) cap.push([bit(c, 32n), "s2", "Shiny variante 2", "✦"]);
  if (d.variants[2]) cap.push([bit(c, 64n), "s3", "Shiny variante 3", "✦"]);
  if (d.malePercent !== null && d.malePercent > 0) cap.push([bit(c, 4n), "g", "Macho", "♂"]);
  if (d.malePercent !== null && d.malePercent < 100) cap.push([bit(c, 8n), "g", "Fêmea", "♀"]);
  let h = tile("Captura", cap.filter((x) => x[0]).length, cap.length, `<div class="pg-row">${cap.map(([on, cls, tip, t]) => dot(on, `big ${cls}`, `${tip}${on ? "" : " (falta)"}`, t)).join("")}</div>`);

  const missing = NATURE_NAMES.filter((_, n) => !bit(d.natureAttr, natureBit(n)));
  const nat = 25 - missing.length;
  h += tile("Naturezas", nat, 25, `<div class="pg-bar"><i style="width:${(nat / 25) * 100}%"></i></div>`, missing.length && missing.length < 25 ? `Faltam: ${missing.join(", ")}` : "");

  const ab: [boolean, string, string][] = [[(d.abilityAttr & 1) !== 0, "1", "Habilidade 1"]];
  if (d.hasAbility2) ab.push([(d.abilityAttr & 2) !== 0, "2", "Habilidade 2"]);
  if (d.hasHidden) ab.push([(d.abilityAttr & 4) !== 0, "H", "Habilidade oculta"]);
  h += tile("Habilidades", ab.filter((x) => x[0]).length, ab.length, `<div class="pg-row">${ab.map(([on, t, tip]) => dot(on, "slot", tip, t)).join("")}</div>`);

  const passive = (d.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
  const cost = d.cost ? PASSIVE_CANDY_COST[Math.min(10, Math.max(1, d.cost)) - 1] : null;
  const candyPct = passive ? 100 : cost ? Math.min(100, (d.candyCount / cost) * 100) : 0;
  h += tile("Passiva", passive ? 1 : 0, 1, passive ? `<div class="pg-ok">✓ Liberada</div>` : `<div class="pg-candy"><b>${d.candyCount}</b><small>/${cost ?? "?"}</small></div><div class="pg-bar"><i style="width:${candyPct}%"></i></div>`,
    passive ? "" : `${d.candyCount} de ${cost ?? "?"} doces para a passiva`);

  const max = d.ivs.filter((v) => v === 31).length;
  h += tile("IVs", got ? max : 0, 6, `<div class="pg-ivs">${d.ivs.map((v, i) => `<span title="${STAT_LABELS[i]} ${v}"><i class="${v === 31 ? "max" : v >= 25 ? "hi" : ""}" style="height:${got ? Math.max(8, (v / 31) * 100) : 0}%"></i><b>${got ? v : "-"}</b><small>${STAT_LABELS[i]}</small></span>`).join("")}</div>`, "", true);

  const eggs = popcount(d.eggMoves & 15);
  const red = Math.min(2, d.valueReduction);
  h += tile("Golpes de ovo", eggs, 4, `<div class="pg-row">${[0, 1, 2, 3].map((k) => dot((d.eggMoves & (1 << k)) !== 0, "pg-egg", `Golpe de ovo ${k + 1}`, "<b></b>")).join("")}</div>`);
  h += tile("Custo", red, 2, `<div class="pg-row">${[0, 1].map((k) => dot(k < red, "slot", `Redução de custo ${k + 1}`, "−1")).join("")}</div>`, d.cost !== null ? `Custo atual ${d.cost}` : "");

  if (d.forms.length > 1) {
    const f = d.forms.map((name, i) => [bit(c, 128n << BigInt(i)), name] as const);
    h += tile("Formas", f.filter((x) => x[0]).length, f.length, `<div class="pg-row wrap">${f.map(([on, n]) => `<span class="pg-f${on ? " on" : ""}">${esc(n)}</span>`).join("")}</div>`, "", true);
  }
  return `<div class="pg-grid">${h}</div>`;
}

function sightingHtml(c: BiomeChance): string {
  const forms = c.forms.map((f) => {
    const label = RARITY_LABELS[f.tier] ?? "?";
    const all = f.tods.length === 4;
    const tods = all ? "" : `<span class="bm-tod" title="${esc(f.tods.slice().sort().map((t) => TOD_NAMES[t]).join(", "))}">${[0, 1, 2, 3].map((t) => `<i class="t${t}${f.tods.includes(t) ? " on" : ""}"></i>`).join("")}</span>`;
    return `<div class="bm-form r${f.tier}"><i class="bm-dot"></i><b>${esc(f.name)}</b><em>${label}</em>${tods}</div>`;
  }).join("");
  const stat = (v: number | null, k: string, tip: string) => `<div${v === null ? ' class="none"' : ""} title="${tip}"><b>${v === null ? "-" : fmtPct(v)}</b><small>${k}</small></div>`;
  return `<div class="bm-name">${esc(biomeName(c.biome))}</div><div class="bm-forms">${forms}</div><div class="bm-stats">`
    + stat(c.pWild, "batalha", "Chance em cada batalha comum")
    + stat(c.pBoss > 0 ? c.pBoss : null, "chefe", c.pBoss > 0 ? "Chance na onda de chefe do bioma" : "Não aparece na onda de chefe")
    + stat(c.pPass, "passagem", "Chance de ver ao menos uma vez passando pelo bioma") + `</div>`;
}

export function renderSheet(
  d: SpeciesDetail, items: ChecklistItem[], chances: BiomeChance[] | null, routes: SheetRoutes[], assets?: Assets, hunting = false,
  arts: Map<number, CardArt | null> | null = null,
): string {
  const art = arts?.get(-d.rootId);
  const icon = assets ? assets.icon(d.iconKey, d.iconFrame) : "";
  const caught = d.caughtAttr !== 0n;
  const pct = completionPct(items);
  let h = `<div class="sheet"><div class="sh-bar"><button type="button" class="btn back" data-act="dex-back">‹ Voltar</button>`
    + `<button type="button" class="btn hunt-btn" data-act="hunt-toggle" aria-pressed="${hunting}">${hunting ? "★ Caçando" : "☆ Caçar"}</button></div>`
    + (art ? `<div class="sh-art ${art.kind}" style="--art:url('${art.src}');${artVars(d.types)}" aria-label="Arte de ${esc(d.name)}">` : "")
    + `<div class="sh-head"${arts ? ` data-art="${-d.rootId}"` : ""}>${icon ? `<img class="ic" src="${icon}" alt="">` : ""}<div class="grow"><div class="name">${esc(d.name)}<span class="dx-no">#${String(d.rootId).padStart(4, "0")}</span></div>`
    + `<div class="sh-pct"><div class="dx-prog${pct === 100 ? " ready" : ""}" role="img" aria-label="${pct}% completo"><i style="width:${pct}%"></i></div><span>${pct}% completo</span></div></div></div>${art ? "</div>" : ""}`;

  const where = chances === null
    ? `<p class="meta">Os biomas aparecem quando o jogo carregar um bioma (na tela de título ou numa run).</p>`
    : !chances.length
      ? `<p class="meta">Não aparece na natureza em nenhum bioma. Pode vir de ovos, eventos ou outras fontes.</p>`
      : `<ul class="bm-list">${chances.slice(0, 6).map((c) => `<li class="card bm">${sightingHtml(c)}</li>`).join("")}</ul>`;

  const routeHtml = routes.length
    ? `<section><h2 title="Rotas do modo Clássico saindo de Town. O número no fim é a onda em que você chega. Ligações tracejadas só aparecem às vezes.">Rotas</h2>${routes.map((r) => `<details class="card bm-route"${r === routes[0] ? " open" : ""}>`
      + `<summary><span class="bm-name">${esc(biomeName(r.biome))}</span><span class="rt-reach" title="Chance de passar por ${esc(biomeName(r.biome))} numa run sem Mapa">${fmtPct(r.reachWithoutMap)}</span></summary>`
      + routeRow("Mapa", "Com Mapa: você escolhe o próximo bioma entre os que aparecerem", r.withMap, r.withMap && r.withMap.chance < 0.999 ? `. Ligações aparecem ${fmtPct(r.withMap.chance)} das vezes` : "")
      + routeRow("Sorte", "Sem Mapa: caminho mais provável", r.withoutMap, r.withoutMap ? `. Este caminho sai ${fmtPct(r.withoutMap.chance)} das vezes` : "")
      + `</details>`).join("")}</section>`
    : "";

  const whereSec = `<section><h2 title="Chances sem contar a sorte (Luck). Em ondas altas ele pode vir já evoluído.">Onde encontrar</h2>${where}</section>`;
  const todoSec = `<section><h2>O que falta</h2>${progressHtml(d)}</section>`;
  h += caught ? todoSec + whereSec + routeHtml : whereSec + routeHtml + todoSec;
  return h + `</div>`;
}
