import { BIOME_NAMES } from "../constants";
import type { BiomeChance, Route } from "../biomes";
import { TOD_NAMES } from "../biomes";
import type { ChecklistItem } from "../completion";
import { completionPct } from "../completion";
import type { SpeciesDetail } from "../types";
import type { Assets } from "./assets";
import { RARITY_LABELS, esc } from "./text";

export type SheetRoutes = { biome: number; withMap: Route | null; withoutMap: Route | null; reachWithoutMap: number };

function fmtPct(p: number): string {
  const v = p * 100;
  if (v > 0 && v < 0.1) return "<0,1%";
  return `${v >= 10 ? Math.round(v) : v.toFixed(1).replace(".", ",")}%`;
}

const biomeName = (id: number) => BIOME_NAMES[id] ?? `Bioma ${id}`;

function routeLine(r: Route): string {
  const parts = [`<span>Town</span>`, ...r.steps.map((s) => `<span${s.chance < 0.999 ? ' class="risk"' : ""}>${esc(biomeName(s.biome))}${s.chance < 0.999 ? ` <small>${fmtPct(s.chance)}</small>` : ""}</span>`)];
  return `<div class="route">${parts.join('<i aria-hidden="true">›</i>')}</div>`;
}

function checklistHtml(items: ChecklistItem[]): string {
  const groups = [...new Set(items.map((i) => i.group))];
  return groups.map((g) => `<div class="ck-group"><h3>${esc(g)}</h3><ul class="ck">`
    + items.filter((i) => i.group === g).map((i) => `<li class="${i.done ? "ok" : "no"}"><span class="mark" aria-hidden="true">${i.done ? "✓" : "○"}</span>`
      + `<div><span class="sr">${i.done ? "Feito" : "Falta"}: </span>${esc(i.label)}${i.detail ? `<small>${esc(i.detail)}</small>` : ""}</div></li>`).join("")
    + `</ul></div>`).join("");
}

function sightingHtml(c: BiomeChance): string {
  const forms = c.forms.map((f) => {
    const tods = f.tods.length === 4 ? "" : `, ${f.tods.sort().map((t) => TOD_NAMES[t]).join(", ")}`;
    return `<span class="rar r${f.tier}">${esc(f.name)}: ${RARITY_LABELS[f.tier] ?? "?"}${tods}</span>`;
  }).join("");
  return `<div class="bm-forms">${forms}</div>`
    + `<div class="bm-odds"><span><b>${fmtPct(c.pWild)}</b> por batalha</span>${c.pBoss > 0 ? `<span><b>${fmtPct(c.pBoss)}</b> na onda de chefe</span>` : ""}<span><b>${fmtPct(c.pPass)}</b> de ver em uma passagem</span></div>`;
}

export function renderSheet(
  d: SpeciesDetail, items: ChecklistItem[], chances: BiomeChance[] | null, routes: SheetRoutes[], assets?: Assets, hunting = false,
): string {
  const icon = assets ? assets.icon(d.iconKey, d.iconFrame) : "";
  const caught = d.caughtAttr !== 0n;
  const pct = completionPct(items);
  let h = `<div class="sheet"><div class="sh-bar"><button type="button" class="btn back" data-act="dex-back">‹ Voltar</button>`
    + `<button type="button" class="btn hunt-btn" data-act="hunt-toggle" aria-pressed="${hunting}">${hunting ? "★ Caçando" : "☆ Caçar"}</button></div>`
    + `<div class="sh-head">${icon ? `<img class="ic" src="${icon}" alt="">` : ""}<div class="grow"><div class="name">${esc(d.name)}<span class="dx-no">#${String(d.rootId).padStart(4, "0")}</span></div>`
    + `<div class="sh-pct"><div class="dx-prog${pct === 100 ? " ready" : ""}" role="img" aria-label="${pct}% completo"><i style="width:${pct}%"></i></div><span>${pct}% completo</span></div></div></div>`;

  const where = chances === null
    ? `<p class="meta">Os biomas aparecem quando o jogo carregar um bioma (na tela de título ou numa run).</p>`
    : !chances.length
      ? `<p class="meta">Não aparece na natureza em nenhum bioma. Pode vir de ovos, eventos ou outras fontes.</p>`
      : `<ul class="bm-list">${chances.slice(0, 6).map((c) => `<li class="card"><div class="name">${esc(biomeName(c.biome))}</div>${sightingHtml(c)}</li>`).join("")}</ul>`
        + `<p class="meta">Chances sem contar a sorte (Luck). Em ondas altas ele pode vir já evoluído.</p>`;

  const routeHtml = routes.length
    ? `<section><h2>Rotas a partir de Town</h2>${routes.map((r) => `<details class="card bm-route"${r === routes[0] ? " open" : ""}><summary>${esc(biomeName(r.biome))}</summary>`
      + `<h3>Com Mapa</h3>${r.withMap ? `${routeLine(r.withMap)}<div class="meta">Chega na onda ${r.withMap.arriveWave}${r.withMap.chance < 0.999 ? `. Chance de as ligações aparecerem: ${fmtPct(r.withMap.chance)}` : ""}.</div>` : `<div class="meta">Sem caminho antes da onda 190.</div>`}`
      + `<h3>Sem Mapa</h3>${r.withoutMap ? `${routeLine(r.withoutMap)}<div class="meta">Caminho mais provável: ${fmtPct(r.withoutMap.chance)}, chega na onda ${r.withoutMap.arriveWave}. Chance de passar por ${esc(biomeName(r.biome))} na run: ${fmtPct(r.reachWithoutMap)}.</div>` : `<div class="meta">Sem caminho antes da onda 190.</div>`}`
      + `</details>`).join("")}<p class="meta">Rotas do modo Clássico. Com Mapa você escolhe o próximo bioma entre os que aparecerem; ligações marcadas com % só aparecem às vezes.</p></section>`
    : "";

  const whereSec = `<section><h2>Onde encontrar</h2>${where}</section>`;
  const todoSec = `<section><h2>O que falta</h2>${checklistHtml(items)}</section>`;
  h += caught ? todoSec + whereSec + routeHtml : whereSec + routeHtml + todoSec;
  return h + `</div>`;
}
