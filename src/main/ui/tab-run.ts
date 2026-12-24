import { locale, num, tx } from "../i18n";
import { exportAccuracy, sumAccuracy } from "../accuracy";
import { BALL_NAMES } from "../catch";
import { toCsv } from "../run-tracker";
import type { HeldItem, MonSnap, RunRecord } from "../types";
import type { Assets } from "./assets";
import { earnedLine } from "./goals";
import { shutFold } from "./sections";
import { MODE_NAMES, emptyState, download, esc, plural } from "./text";

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" });
};

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

function timeline(r: RunRecord): string {
  const waves = r.waves.slice(-40);
  if (!waves.length) return "";
  return `<div class="tl" role="img" aria-label="${tx("HP médio do time por onda")}">${waves.map((w) => {
    const hp = avg(w.teamHpPct);
    const cls = hp > 50 ? "ok" : hp > 20 ? "meh" : "bad";
    return `<span class="${cls}${w.captured.length ? " cap" : ""}" style="height:${Math.max(6, hp)}%" title="${tx`Onda ${w.wave}: ${hp}% de HP${w.captured.length ? tx`, capturou ${esc(w.captured.join(", "))}` : ""}`}"></span>`;
  }).join("")}</div>`;
}

/** Uma peça por onda (últimas 40): cor pelo HP do time, bola se capturou, losango se pegou item, borda dourada na onda de chefe. */
function strip(r: RunRecord, assets?: Assets): string {
  const waves = r.waves.slice(-40);
  if (!waves.length) return "";
  const ball = assets?.item("pb") ?? "";
  return `<div class="wstrip" aria-label="${tx("Ondas da run")}" title="${tx("Cor: HP do time no fim da onda")}\n${tx("Bola: captura · ◆: item")}\n${tx("Borda dourada: chefe")}">${waves.map((w) => {
    const hp = avg(w.teamHpPct);
    const cls = hp > 50 ? "ok" : hp > 20 ? "meh" : "bad";
    const tip = [tx`Onda ${w.wave}`, w.enemies.join(", "), w.captured.length ? tx`capturou ${w.captured.join(", ")}` : "", w.reward ? tx`pegou ${w.reward}` : "", tx`${hp}% de HP no fim`].filter(Boolean).join("\n");
    return `<span class="wt ${cls}${w.wave % 10 === 0 ? " boss" : ""}" title="${esc(tip)}"><b>${w.wave}</b>`
      + (w.captured.length ? (ball ? `<img src="${ball}" alt="${tx("captura")}">` : `<i class="cap">●</i>`) : "")
      + (w.reward ? `<i class="gift">◆</i>` : "") + `</span>`;
  }).join("")}</div>`;
}

/** Onda alcançada nas últimas 20 runs; a melhor fica dourada e a atual, se houver, entra no fim. */
function history(past: RunRecord[], current: RunRecord | null): string {
  const runs = [...past.slice(-20), ...(current ? [current] : [])];
  if (runs.length < 2) return "";
  const top = Math.max(...runs.map((r) => r.reachedWave), 1);
  const best = Math.max(...past.map((r) => r.reachedWave), 0);
  return `<div class="rh" role="img" aria-label="${tx("Onda alcançada nas últimas runs")}" title="${tx`Dourado: recorde.${current ? ` ${tx("Azul: run atual.")}` : ""}`}">${runs.map((r) => {
    const cls = r === current ? "cur" : r.reachedWave === best ? "best" : "";
    return `<span class="${cls}" style="height:${Math.max(4, Math.round((r.reachedWave / top) * 100))}%" title="${tx`${esc(fmtDate(r.startedAt))}: onda ${r.reachedWave}${r === current ? ` ${tx("(atual)")}` : ""}`}"></span>`;
  }).join("")}</div>`;
}

function record(r: RunRecord, past: RunRecord[]): string {
  const best = Math.max(0, ...past.filter((p) => p.modeId === r.modeId).map((p) => p.reachedWave));
  if (!best) return "";
  const diff = r.reachedWave - best;
  return `<span class="${diff > 0 ? "up" : ""}">${diff > 0 ? tx`${diff} ${plural(diff, tx("onda"), tx("ondas"))} além do seu recorde` : diff === 0 ? tx("igual ao seu recorde") : tx`recorde: onda ${best}`}</span>`;
}

/** Sorte nas bolas: capturas esperadas pela chance mostrada contra as que saíram. */
export function luck(r: RunRecord): string {
  const t = r.throws ?? [];
  if (t.length < 3) return "";
  const exp = t.reduce((a, x) => a + x.chance, 0), got = t.filter((x) => x.caught).length;
  const diff = got - exp, cls = diff >= 1 ? "good" : diff <= -1 ? "bad" : "";
  return `<p class="luck ${cls}">${tx`Sorte nas bolas: ${got} capturas em ${t.length} bolas, o normal seria ${num(exp.toFixed(1))}`}</p>`;
}

const captures = (r: RunRecord) => r.waves.flatMap((w) => w.captured);

/** Cabeçalho da run: onda, modo e recorde. */
function summary(r: RunRecord, title: string, past: RunRecord[]): string {
  const caps = captures(r).length;
  return `<div class="r-head"><div class="big" title="${tx`Onda ${r.reachedWave}`}">${r.reachedWave}</div><div class="grow"><div class="name">${title}</div><div class="r-sub">${[record(r, past), `<span>${caps} ${plural(caps, tx("captura"), tx("capturas"))}</span>`].filter(Boolean).join("")}</div>`
    + (r.defeat ? `<div class="meta bad">${tx`Derrota para ${esc(r.defeat.enemy)}${r.defeat.move ? `, ${esc(r.defeat.move)}` : ""}`}</div>` : "") + `</div></div>`;
}

/** agora: o que pede ação e o estado do time. consulta: seções recolhidas do fim. */
export type RunParts = { now?: string; more?: string; earned?: string };

export function renderRun(current: RunRecord | null, past: RunRecord[], assets?: Assets, parts: RunParts = {}): string {
  const now = parts.now ?? "";
  if (!current && !past.length) return now || emptyState(assets, "pb", tx("Nenhuma run registrada ainda. Ela aparece aqui quando você começar uma."));
  const shown = current ?? past[past.length - 1];
  const mode = esc(MODE_NAMES[shown.modeId ?? -1] ?? "Run");
  const caps = captures(shown);
  const list = past.length ? `${history(past, current)}<ul class="runl">`
    + [...past].reverse().map((r) => { const n = captures(r).length;
      return `<li title="${esc([fmtDate(r.startedAt), MODE_NAMES[r.modeId ?? -1] ?? "", `${n} ${plural(n, tx("captura"), tx("capturas"))}`, r.defeat ? tx`Derrota para ${r.defeat.enemy}${r.defeat.move ? `, ${r.defeat.move}` : ""}` : ""].filter(Boolean).join("\n"))}">`
        + `<b>${r.reachedWave}</b><span>${esc(MODE_NAMES[r.modeId ?? -1] ?? "")}</span><small>${esc(fmtDate(r.startedAt).split(" ")[0].replace(",", ""))}</small>${r.defeat ? `<em>✕ ${esc(r.defeat.enemy)}</em>` : ""}${r.earned && earnedLine(r.earned) ? `<p>${earnedLine(r.earned)}</p>` : ""}</li>`; }).join("") + `</ul>` : "";
  const btn = (act: string, label: string) => `<button type="button" class="btn" data-act="${act}">${label}</button>`;
  return `<section class="r-top">${summary(shown, current ? mode : tx`Última run, ${mode}, ${esc(fmtDate(shown.startedAt))}`, current ? past : past.slice(0, -1))}</section>${current ? "" : parts.earned ?? ""}${now}${current ? parts.earned ?? "" : ""}`
    + `<div class="folds">${parts.more ?? ""}`
    + shutFold("runs", tx("Histórico e exportar"), "",
      `<h3>${current ? tx("Esta run, onda por onda") : tx("Última run, onda por onda")}</h3>${timeline(shown)}${strip(shown, assets)}<p class="meta">${tx("A cor mostra o HP do time no fim da onda. Bola: captura. Losango: item. Borda dourada: chefe.")}</p>${luck(shown)}`
      + (caps.length ? `<h3>${tx("Capturas")}</h3><div class="caps">${caps.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "")
      + (list ? `<h3>${tx("Runs anteriores")}</h3>${list}` : "")
      + `<h3>${tx("Exportar")}</h3><div class="bk">${current ? btn("export-current", tx("Esta run")) : ""}${past.length ? btn("export-all", tx("Todas as runs")) : ""}</div>`) + `</div>`;
}

const downloadCsv = (filename: string, runs: RunRecord[]) => download(filename, toCsv(runs), "text/csv;charset=utf-8");

export function bindRunActions(container: HTMLElement, getCurrent: () => RunRecord | null, getPast: () => RunRecord[]): void {
  container.addEventListener("click", (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "export-current") {
      const r = getCurrent();
      if (r) downloadCsv(`roguecompanion-run-${r.id}.csv`, [r]);
    } else if (act === "export-all") {
      downloadCsv("roguecompanion-runs.csv", getPast());
    } else if (act === "export-accuracy") {
      const now = getCurrent(), runs = now ? [...getPast().filter((r) => r.id !== now.id), now] : getPast();
      download("roguecompanion-previsoes.json", JSON.stringify(exportAccuracy(sumAccuracy(runs.map((r) => r.acc)), runs.flatMap((r) => r.throws ?? []), BALL_NAMES), null, 1), "application/json");
    }
  });
}

/** Itens de cada Pokémon do time; item que não serve fica com borda de alerta e o motivo na dica. */
export function heldSection(rows: { mon: MonSnap; items: (HeldItem & { warn: string | null })[] }[], assets: Assets): string {
  const withItems = rows.filter((r) => r.items.length);
  if (!withItems.length) return "";
  const n = withItems.reduce((a, r) => a + r.items.length, 0);
  return shutFold("held", tx("Itens do time"), String(n), `<div class="card held">${withItems.map((r) => {
    const ic = assets.icon(r.mon.iconKey, r.mon.iconFrame);
    return `<div class="held-row">${ic ? `<img class="ic sm" src="${ic}" alt="${esc(r.mon.name)}" title="${esc(r.mon.name)}">` : `<b>${esc(r.mon.name)}</b>`}${r.items.map((it) => {
      const u = it.icon ? assets.item(it.icon) : "";
      const tip = `${it.name}${it.count > 1 ? ` ×${it.count}` : ""}${it.warn ? `. ${it.warn}` : ""}`;
      return `<span class="hi${it.warn ? " warn" : ""}" title="${esc(tip)}">${u ? `<img src="${u}" alt="${esc(it.name)}">` : esc(it.name)}${it.count > 1 ? `<small>${it.count}</small>` : ""}</span>`;
    }).join("")}</div>`;
  }).join("")}</div>`);
}
