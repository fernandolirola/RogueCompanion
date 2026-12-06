// Aba Recompensas: opções da tela de itens com nota, ou os itens que o time já tem.
import type { ScoredReward } from "../rewards";
import { esc } from "./text";

export function renderRewards(scored: ScoredReward[] | null, heldItems: string[]): string {
  if (scored && scored.length) {
    return `<section><h2>Opções desta recompensa</h2><div class="grid">`
      + scored.map((s, i) => `<div class="${i === 0 ? "frame" : "card"}"><div class="name">${esc(s.name)}<span class="lv">${s.score}</span></div><div class="why">${esc(s.reason)}</div></div>`).join("")
      + `</div></section>`;
  }
  if (!heldItems.length) {
    return `<div class="empty">Nenhuma tela de recompensa aberta. O time ainda não tem itens.</div>`;
  }
  return `<section><h2>Itens do time</h2><div class="card"><ul>${heldItems.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>`
    + `<div class="meta">As opções aparecem aqui na próxima tela de recompensa.</div></section>`;
}
