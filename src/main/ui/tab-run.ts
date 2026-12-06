// Aba Run: run atual, runs passadas e exportação em CSV.
import { toCsv } from "../run-tracker";
import type { RunRecord } from "../types";
import { MODE_NAMES, esc, plural } from "./text";

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
};

export function renderRun(current: RunRecord | null, past: RunRecord[]): string {
  if (!current && !past.length) {
    return `<div class="empty">Nenhuma run registrada ainda. Ela aparece aqui quando você começar uma.</div>`;
  }
  let h = "";
  if (current) {
    const captured = current.waves.flatMap((w) => w.captured);
    h += `<section><h2>Run atual</h2><div class="card"><div class="name">Onda ${current.reachedWave}<span class="meta">${esc(MODE_NAMES[current.modeId ?? -1] ?? "")}</span></div>`
      + `<div class="meta">${captured.length} ${plural(captured.length, "captura", "capturas")}${captured.length ? `: ${captured.map(esc).join(", ")}` : ""}</div>`
      + `<table><thead><tr><th>Onda</th><th>Inimigos</th><th>Recompensa</th></tr></thead><tbody>`
      + current.waves.slice(-10).reverse().map((w) => `<tr><td>${w.wave}</td><td>${w.enemies.map(esc).join(", ")}</td><td>${esc(w.reward ?? "")}</td></tr>`).join("")
      + `</tbody></table><button type="button" class="btn" data-act="export-current">Exportar esta run</button></div></section>`;
  }
  if (past.length) {
    h += `<section><h2>Runs anteriores</h2><table><thead><tr><th>Início</th><th>Modo</th><th>Onda</th><th>Derrota</th></tr></thead><tbody>`
      + [...past].reverse().map((r) => `<tr><td>${esc(fmtDate(r.startedAt))}</td><td>${esc(MODE_NAMES[r.modeId ?? -1] ?? "")}</td><td>${r.reachedWave}</td>`
        + `<td>${r.defeat ? `${esc(r.defeat.enemy)}${r.defeat.move ? `, ${esc(r.defeat.move)}` : ""}` : ""}</td></tr>`).join("")
      + `</tbody></table><button type="button" class="btn" data-act="export-all">Exportar todas</button></section>`;
  }
  return h;
}

export function downloadCsv(filename: string, runs: RunRecord[]): void {
  const url = URL.createObjectURL(new Blob([toCsv(runs)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Liga os botões de exportar dentro do corpo da aba. */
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
