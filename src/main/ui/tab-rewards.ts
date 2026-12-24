import { locale, tx } from "../i18n";
import { worthReroll, type ScoredReward } from "../rewards";
import type { Assets } from "./assets";
import { TIER_BALLS, TIER_LABELS, emptyState, esc, pips } from "./text";

const BUY_SCORE = 60;

function card(s: ScoredReward, badge: string | null, assets?: Assets): string {
  const u = s.icon && assets ? assets.item(s.icon) : "";
  const cost = s.source === "shop" ? `<span class="lv">₽${s.cost}</span>` : "";
  return `<div class="${badge ? "frame rw best" : "card rw"}"><div class="row">${u ? `<img class="rw-ic" src="${u}" alt="">` : ""}<div class="grow">`
    + `<div class="name">${esc(s.name)}${cost}${badge ? `<span class="verdict yes">${badge}</span>` : ""}</div>`
    + (s.tier !== undefined && TIER_LABELS[s.tier] ? `<div class="tier t${s.tier}">${assets && assets.item(TIER_BALLS[s.tier]) ? `<img src="${assets.item(TIER_BALLS[s.tier])}" alt="">` : ""}${TIER_LABELS[s.tier]}</div>` : "")
    + `<div class="rseg" role="img" aria-label="${tx`nota ${s.score} de 100`}" title="${tx`Nota ${s.score} de 100`}">${pips(Math.round(s.score / 20))}</div>`
    + `<div class="why" title="${esc(s.reason.replace(/\. /g, "\n"))}">${esc(short(s.reason))}</div></div></div></div>`;
}

function short(r: string): string {
  const i = r.indexOf(". ");
  return i > 0 ? r.slice(0, i + 1) : r;
}

export const RECOMMEND_SCORE = 45;

export type RerollInfo = { cost: number; money: number; /** Onda, só na Daily. */ daily?: number };

function rerollAdvice(best: number, r: RerollInfo | null | undefined): string {
  if (!r || !(r.cost > 0)) return "";
  const cost = `₽${r.cost.toLocaleString(locale())}`;
  const line = (cls: string, text: string, tip: string) => `<div class="reroll${cls}" title="${esc(`${tip}\n${tx`Custa ${cost}, você tem ₽${r.money.toLocaleString(locale())}`}`)}"><strong>${text}</strong><span class="lv">${cost}</span></div>`;
  if (r.cost > r.money) return line("", tx("Reroll: sem dinheiro"), tx("Você não tem o bastante para rerolar."));
  if (r.daily !== undefined) return worthReroll(best, r.cost, r.money, { wave: r.daily }) ? line(" yes", tx("Vale rerolar"), tx("A Daily não tem loja: o dinheiro só serve para isso, e dá para sair algo melhor."))
    : line(" no", tx("Não rerolar"), tx("Já tem uma boa opção."));
  if (best >= 60) return line(" no", tx("Não rerolar"), tx("Já tem uma boa opção."));
  if (best < 45 && r.cost <= r.money * 0.3) return line(" yes", tx("Vale rerolar"), tx("Nenhuma opção ajuda muito e o custo é baixo."));
  return line("", tx("Reroll: tanto faz"), tx("As opções são medianas; decida pelo seu dinheiro."));
}

export function renderRewards(scored: ScoredReward[] | null, heldItems: string[], assets?: Assets, reroll?: RerollInfo | null): string {
  if (scored && scored.length) {
    const picks = scored.filter((s) => s.source === "reward");
    const shop = scored.filter((s) => s.source === "shop");
    // Só recomenda quando a melhor é boa de verdade; opções fracas ficam com o conselho de reroll.
    const clear = picks.length > 0 && picks[0].score >= RECOMMEND_SCORE && (picks.length === 1 || picks[0].score > picks[1].score);
    let h = `<section><h2>${tx("Opções desta recompensa")}</h2><div class="rw-list">`
      + picks.map((s, i) => card(s, i === 0 && clear ? tx("Recomendado") : null, assets)).join("") + `</div>${rerollAdvice(picks.length ? Math.max(...picks.map((p) => p.score)) : 0, reroll)}</section>`;
    if (shop.length) {
      h += `<section><h2>${tx("Loja")}</h2><div class="rw-list">`
        + shop.map((s) => card(s, s.score >= BUY_SCORE ? tx("Vale comprar") : null, assets)).join("") + `</div></section>`;
    }
    return h;
  }
  if (!heldItems.length) {
    return emptyState(assets, "leftovers", tx("Nenhuma tela de recompensa aberta. O time ainda não tem itens."));
  }
  return `<section><h2>${tx("Itens do time")}</h2><div class="card"><ul class="held">${heldItems.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>`
    + `<div class="meta">${tx("As opções aparecem aqui na próxima tela de recompensa.")}</div></section>`;
}
