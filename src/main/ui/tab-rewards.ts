import { locale, tx } from "../i18n";
import { worthReroll, type ScoredReward, type Transfer } from "../rewards";
import type { Assets } from "./assets";
import { TIER_LABELS, emptyState, esc } from "./text";

const BUY_SCORE = 60;

function card(s: ScoredReward, badge: string | null, assets?: Assets): string {
  const u = s.icon && assets ? assets.item(s.icon) : "";
  const tier = s.tier !== undefined && TIER_LABELS[s.tier] ? `<span class="tier t${s.tier}">${TIER_LABELS[s.tier]}</span>` : "";
  return `<div class="card rw${badge ? " best" : ""}">${u ? `<img class="rw-ic" src="${u}" alt="">` : ""}<div class="grow">`
    + `<div class="rw-h"><span class="nm">${esc(s.name)}</span>${s.source === "shop" ? `<span class="price">₽${s.cost.toLocaleString(locale())}</span>` : tier}`
    + (badge ? `<span class="verdict yes" title="${tx`Nota ${s.score} de 100`}">${badge}</span>` : `<span class="score">${tx`nota ${s.score}`}</span>`) + `</div>`
    + `<p title="${esc(s.reason.replace(/\. /g, "\n"))}">${esc(short(s.reason))}</p></div></div>`;
}

function short(r: string): string {
  const i = r.indexOf(". ");
  return i > 0 ? r.slice(0, i + 1) : r;
}

export const RECOMMEND_SCORE = 45;

export type RerollInfo = { cost: number; money: number; /** Onda, só na Daily. */ daily?: number; /** Preço com as raridades travadas, quando há item raro na tela e a Lock Capsule. */ locked?: number };

function rerollAdvice(best: number, r: RerollInfo | null | undefined, reserve: number): string {
  if (!r || !(r.cost > 0)) return "";
  const cost = `₽${r.cost.toLocaleString(locale())}`;
  const line = (cls: string, text: string, tip: string) => `<div class="reroll${cls}"><b>${text}.</b> ${tip} ${tx`Custa ${cost}, você tem ₽${r.money.toLocaleString(locale())}`}.</div>`;
  if (r.cost > r.money) return line("", tx("Reroll: sem dinheiro"), tx("Você não tem o bastante para rerolar."));
  if (r.daily !== undefined) return worthReroll(best, r.cost, r.money, { wave: r.daily }) ? line(" yes", tx("Vale rerolar"), tx("A Daily não tem loja: o dinheiro só serve para isso, e dá para sair algo melhor."))
    : line(" no", tx("Não rerolar"), tx("Já tem uma boa opção."));
  if (best >= 60) return line(" no", tx("Não rerolar"), tx("Já tem uma boa opção."));
  if (reserve && best < 45 && r.money - r.cost < reserve) return line(" no", tx("Não rerolar"), tx("Guarde o dinheiro para o que vale comprar na loja."));
  if (r.locked && worthReroll(best, r.locked, r.money, null, reserve)) return line(" yes", tx("Vale rerolar com as raridades travadas"), tx`Há um item raro aqui: travar mantém as raridades e custa ₽${r.locked.toLocaleString(locale())}.`);
  if (worthReroll(best, r.cost, r.money, null, reserve)) return line(" yes", tx("Vale rerolar"), tx("Nenhuma opção ajuda muito e o custo é baixo."));
  return line("", tx("Reroll: tanto faz"), tx("As opções são medianas; decida pelo seu dinheiro."));
}

export function renderRewards(scored: ScoredReward[] | null, assets?: Assets, reroll?: RerollInfo | null, moves: Transfer[] = []): string {
  if (scored && scored.length) {
    const picks = scored.filter((s) => s.source === "reward");
    const shop = scored.filter((s) => s.source === "shop");
    // Só recomenda quando a melhor é boa de verdade; opções fracas ficam com o conselho de reroll.
    const clear = picks.length > 0 && picks[0].score >= RECOMMEND_SCORE && (picks.length === 1 || picks[0].score > picks[1].score);
    let h = `<section><h2>${tx("Opções desta recompensa")}</h2><div class="rw-list">`
      + picks.map((s, i) => card(s, i === 0 && clear ? tx("Pegue este") : null, assets)).join("") + `</div>${rerollAdvice(picks.length ? Math.max(...picks.map((p) => p.score)) : 0, reroll, shop.filter((s) => s.score >= BUY_SCORE).reduce((a, s) => a + s.cost, 0))}</section>`;
    if (moves.length) h += `<section><h2>${tx("Itens para mudar de mão")}</h2><div class="rw-list">${moves.map((x) => `<div class="card rw"><div class="grow"><div class="rw-h"><span class="nm">${esc(x.item)}</span></div><p>${esc(tx`De ${x.from} para ${x.to}: ${x.why}.`)}</p></div></div>`).join("")}</div></section>`;
    if (shop.length) {
      h += `<section><h2>${tx("Loja")}</h2><div class="rw-list">`
        + shop.map((s) => card(s, s.score >= BUY_SCORE ? tx("Vale comprar") : null, assets)).join("") + `</div></section>`;
    }
    return h;
  }
  return emptyState(assets, "leftovers", tx("Lendo as recompensas…"));
}
