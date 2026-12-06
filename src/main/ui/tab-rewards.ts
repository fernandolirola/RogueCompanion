// Aba Recompensas: opções da tela de itens e da loja com nota e motivo, ou os itens que o time já tem.
import type { ScoredReward } from "../rewards";
import type { Assets } from "./assets";
import { TIER_BALLS, TIER_LABELS, emptyState, esc } from "./text";

/** Nota mínima para a loja marcar "Vale comprar". */
const BUY_SCORE = 60;

function card(s: ScoredReward, badge: string | null, assets?: Assets): string {
  const u = s.icon && assets ? assets.item(s.icon) : "";
  const cost = s.source === "shop" ? `<span class="lv">₽${s.cost}</span>` : "";
  return `<div class="${badge ? "frame rw best" : "card rw"}"><div class="row">${u ? `<img class="rw-ic" src="${u}" alt="">` : ""}<div class="grow">`
    + `<div class="name">${esc(s.name)}${cost}${badge ? `<span class="verdict yes">${badge}</span>` : ""}</div>`
    + (s.tier !== undefined && TIER_LABELS[s.tier] ? `<div class="tier t${s.tier}">${assets && assets.item(TIER_BALLS[s.tier]) ? `<img src="${assets.item(TIER_BALLS[s.tier])}" alt="">` : ""}${TIER_LABELS[s.tier]}</div>` : "")
    + `<div class="score" role="img" aria-label="nota ${s.score} de 100"><i style="width:${Math.max(4, Math.min(100, s.score))}%"></i></div>`
    + `<div class="why">${esc(s.reason)}</div></div></div></div>`;
}

export function renderRewards(scored: ScoredReward[] | null, heldItems: string[], assets?: Assets): string {
  if (scored && scored.length) {
    const picks = scored.filter((s) => s.source === "reward");
    const shop = scored.filter((s) => s.source === "shop");
    // Só recomenda quando uma opção se destaca; empate não tem vencedor.
    const clear = picks.length > 1 && picks[0].score > picks[1].score;
    let h = `<section><h2>Opções desta recompensa</h2><div class="rw-list">`
      + picks.map((s, i) => card(s, i === 0 && clear ? "Recomendado" : null, assets)).join("") + `</div></section>`;
    if (shop.length) {
      h += `<section><h2>Loja</h2><div class="rw-list">`
        + shop.map((s) => card(s, s.score >= BUY_SCORE ? "Vale comprar" : null, assets)).join("") + `</div></section>`;
    }
    return h;
  }
  if (!heldItems.length) {
    return emptyState(assets, "leftovers", "Nenhuma tela de recompensa aberta. O time ainda não tem itens.");
  }
  return `<section><h2>Itens do time</h2><div class="card"><ul class="held">${heldItems.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>`
    + `<div class="meta">As opções aparecem aqui na próxima tela de recompensa.</div></section>`;
}
