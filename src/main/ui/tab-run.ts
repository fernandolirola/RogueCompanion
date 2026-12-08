import { toCsv } from "../run-tracker";
import type { HeldItem, MonSnap, RunRecord } from "../types";
import type { Assets } from "./assets";
import { MODE_NAMES, emptyState, esc, plural } from "./text";

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
};

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

function timeline(r: RunRecord): string {
  const waves = r.waves.slice(-30);
  if (!waves.length) return "";
  return `<div class="tl" role="img" aria-label="HP médio do time por onda">${waves.map((w) => {
    const hp = avg(w.teamHpPct);
    const cls = hp > 50 ? "ok" : hp > 20 ? "meh" : "bad";
    return `<span class="${cls}${w.captured.length ? " cap" : ""}" style="height:${Math.max(6, hp)}%" title="Onda ${w.wave}: ${hp}% de HP${w.captured.length ? `, capturou ${esc(w.captured.join(", "))}` : ""}"></span>`;
  }).join("")}</div><div class="tl-axis"><span>Onda ${waves[0].wave}</span><span>Onda ${waves[waves.length - 1].wave}</span></div>`;
}

/** Uma peça por onda (últimas 40): cor pelo HP do time, bola se capturou, losango se pegou item, borda dourada na onda de chefe. */
function strip(r: RunRecord, assets?: Assets): string {
  const waves = r.waves.slice(-40);
  if (!waves.length) return "";
  const ball = assets?.item("pb") ?? "";
  return `<div class="wstrip" aria-label="Ondas da run" title="Cor: HP do time no fim da onda. Bola: captura. ◆: item. Borda dourada: chefe.">${waves.map((w) => {
    const hp = avg(w.teamHpPct);
    const cls = hp > 50 ? "ok" : hp > 20 ? "meh" : "bad";
    const tip = [`Onda ${w.wave}`, w.enemies.join(", "), w.captured.length ? `capturou ${w.captured.join(", ")}` : "", w.reward ? `pegou ${w.reward}` : "", `${hp}% de HP no fim`].filter(Boolean).join(". ");
    return `<span class="wt ${cls}${w.wave % 10 === 0 ? " boss" : ""}" title="${esc(tip)}"><b>${w.wave}</b>`
      + (w.captured.length ? (ball ? `<img src="${ball}" alt="captura">` : `<i class="cap">●</i>`) : "")
      + (w.reward ? `<i class="gift">◆</i>` : "") + `</span>`;
  }).join("")}</div>`;
}

/** Onda alcançada nas últimas 20 runs; a melhor fica dourada e a atual, se houver, entra no fim. */
function history(past: RunRecord[], current: RunRecord | null): string {
  const runs = [...past.slice(-20), ...(current ? [current] : [])];
  if (runs.length < 2) return "";
  const top = Math.max(...runs.map((r) => r.reachedWave), 1);
  const best = Math.max(...past.map((r) => r.reachedWave), 0);
  return `<div class="rh" role="img" aria-label="Onda alcançada nas últimas runs" title="Dourado: recorde.${current ? " Azul: run atual." : ""}">${runs.map((r) => {
    const cls = r === current ? "cur" : r.reachedWave === best ? "best" : "";
    return `<span class="${cls}" style="height:${Math.max(4, Math.round((r.reachedWave / top) * 100))}%" title="${esc(fmtDate(r.startedAt))}: onda ${r.reachedWave}${r === current ? " (atual)" : ""}"></span>`;
  }).join("")}</div>`;
}

function record(r: RunRecord, past: RunRecord[]): string {
  const best = Math.max(0, ...past.filter((p) => p.modeId === r.modeId).map((p) => p.reachedWave));
  if (!best) return "";
  const diff = r.reachedWave - best;
  const full = diff > 0 ? `Novo recorde: ${diff} ${plural(diff, "onda", "ondas")} além da onda ${best}` : diff === 0 ? `Empatado com o recorde, onda ${best}` : `Recorde neste modo: onda ${best}, faltam ${-diff}`;
  return `<div class="meta rec${diff > 0 ? " up" : ""}" tabindex="0" title="${full}">${diff > 0 ? `Recorde +${diff}` : diff === 0 ? `= Recorde ${best}` : `Recorde ${best}`}</div>`;
}

/** Nocautes por Pokémon, do que mais derrubou; o primeiro ganha ★. Desmaios ficam na dica. */
function carry(r: RunRecord): string {
  const kos = Object.entries(r.kos ?? {}).sort((a, b) => b[1] - a[1]);
  if (!kos.length) return "";
  return `<div class="carry">${kos.map(([n, k], i) => {
    const f = r.faints?.[n] ?? 0;
    return `<span title="${esc(n)}: ${k} ${plural(k, "nocaute", "nocautes")}, desmaiou ${f} ${plural(f, "vez", "vezes")}">${i === 0 ? "★ " : ""}${esc(n)} <b>${k}</b></span>`;
  }).join("")}</div>`;
}

/** Sorte nas bolas: capturas esperadas pela chance mostrada contra as que saíram. */
export function luck(r: RunRecord): string {
  const t = r.throws ?? [];
  if (t.length < 3) return "";
  const exp = t.reduce((a, x) => a + x.chance, 0), got = t.filter((x) => x.caught).length;
  const diff = got - exp, cls = diff >= 1 ? "good" : diff <= -1 ? "bad" : "";
  return `<div class="meta luck ${cls}" tabindex="0" title="${t.length} bolas. Pela chance mostrada, o esperado era ${exp.toFixed(1).replace(".", ",")} capturas; saíram ${got}.">🎲 ${got}/${exp.toFixed(1).replace(".", ",")}</div>`;
}

function summary(r: RunRecord, title: string, past: RunRecord[] = [], chart = true): string {
  const captured = r.waves.flatMap((w) => w.captured);
  return `<div class="frame run-sum"><div class="row"><div class="big">${r.reachedWave}</div><div class="grow"><div class="name">${title}</div>${record(r, past)}`
    + `<div class="meta">${esc(MODE_NAMES[r.modeId ?? -1] ?? "")}, ${captured.length} ${plural(captured.length, "captura", "capturas")}</div>`
    + luck(r)
    + (r.defeat ? `<div class="meta bad">Derrota para ${esc(r.defeat.enemy)}${r.defeat.move ? `, ${esc(r.defeat.move)}` : ""}</div>` : "")
    + `</div></div>${carry(r)}${chart ? timeline(r) : ""}${captured.length ? `<div class="caps">${captured.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}</div>`;
}

export function renderRun(current: RunRecord | null, past: RunRecord[], assets?: Assets, team = "", tableOpen = false): string {
  if (!current && !past.length) {
    return team || emptyState(assets, "pb", "Nenhuma run registrada ainda. Ela aparece aqui quando você começar uma.");
  }
  let h = "";
  if (current) {
    h += `<section><h2>Run atual</h2>${summary(current, "Onda atual", past, false)}`
      + strip(current, assets) + `<button type="button" class="btn" data-act="export-current">Exportar esta run</button></section>`;
  }
  h += team;
  if (past.length) {
    const last = past[past.length - 1];
    if (!current) h += `<section><h2>Última run</h2>${summary(last, `Onda alcançada, ${esc(fmtDate(last.startedAt))}`, past.slice(0, -1))}</section>`;
    h += `<section><h2>Runs anteriores</h2>${history(past, current)}<details class="more fold" data-runs${tableOpen ? " open" : ""}><summary>Runs (${past.length})</summary><ul class="runl">`
      + [...past].reverse().map((r) => { const caps = r.waves.reduce((n, w) => n + w.captured.length, 0);
        return `<li title="${esc([fmtDate(r.startedAt), MODE_NAMES[r.modeId ?? -1] ?? "", `${caps} ${plural(caps, "captura", "capturas")}`, r.defeat ? `Derrota para ${r.defeat.enemy}${r.defeat.move ? `, ${r.defeat.move}` : ""}` : ""].filter(Boolean).join(". "))}">`
          + `<b>${r.reachedWave}</b><span>${esc(MODE_NAMES[r.modeId ?? -1] ?? "")}</span><small>${esc(fmtDate(r.startedAt).split(" ")[0].replace(",", ""))}</small>${r.defeat ? `<em>✕ ${esc(r.defeat.enemy)}</em>` : ""}</li>`; }).join("")
      + `</ul></details><button type="button" class="btn" data-act="export-all">Exportar todas</button></section>`;
  }
  return h;
}

function downloadCsv(filename: string, runs: RunRecord[]): void {
  const url = URL.createObjectURL(new Blob([toCsv(runs)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bindRunActions(container: HTMLElement, getCurrent: () => RunRecord | null, getPast: () => RunRecord[]): void {
  container.addEventListener("click", (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "export-current") {
      const r = getCurrent();
      if (r) downloadCsv(`roguecompanion-run-${r.id}.csv`, [r]);
    } else if (act === "export-all") {
      downloadCsv("roguecompanion-runs.csv", getPast());
    }
  });
}

/** Itens de cada Pokémon do time; item que não serve fica com borda de alerta e o motivo na dica. */
export function heldSection(rows: { mon: MonSnap; items: (HeldItem & { warn: string | null })[] }[], assets: Assets): string {
  const withItems = rows.filter((r) => r.items.length);
  if (!withItems.length) return "";
  return `<section><h2>Itens do time</h2><div class="card held">${withItems.map((r) => {
    const ic = assets.icon(r.mon.iconKey, r.mon.iconFrame);
    return `<div class="held-row">${ic ? `<img class="ic sm" src="${ic}" alt="${esc(r.mon.name)}" title="${esc(r.mon.name)}">` : `<b>${esc(r.mon.name)}</b>`}${r.items.map((it) => {
      const u = it.icon ? assets.item(it.icon) : "";
      const tip = `${it.name}${it.count > 1 ? ` ×${it.count}` : ""}${it.warn ? `. ${it.warn}` : ""}`;
      return `<span class="hi${it.warn ? " warn" : ""}" title="${esc(tip)}">${u ? `<img src="${u}" alt="${esc(it.name)}">` : esc(it.name)}${it.count > 1 ? `<small>${it.count}</small>` : ""}</span>`;
    }).join("")}</div>`;
  }).join("")}</div></section>`;
}
