// Metas de doces e o que cada run rendeu, na aba Equipe e na ficha da Dex.
import { tx } from "../i18n";
import { FRIEND_PER_BATTLE, baseCost, friendCap } from "../candy";
import { popcount } from "../completion";
import { earnedTotal } from "../earned";
import type { Earned, Goal } from "../types";
import { shutFold } from "./sections";
import { biomeName } from "../constants";
import { esc, plural } from "./text";

export type Face = { name: string; icon: string };
export type GoalRow = Face & { goal: Goal; have: number; need: number; done: boolean; run: number; inTeam: boolean; classic: boolean; cost: number | null; red: number; here: boolean; best: number | null };

const candies = (n: number) => `${n} ${plural(n, tx("doce"), tx("doces"))}`;
export const goalName = (k: Goal["kind"]): string => (k === "passive" ? tx("Liberar a passiva") : k === "cost" ? tx("Baixar o custo em 1") : tx("Comprar um ovo"));

/** Como conseguir os doces que faltam, do jeito mais direto agora. */
function how(g: GoalRow): string {
  if (g.done) return tx("Meta cumprida.");
  if (g.have >= g.need) return tx("Pronto: compre na tela de iniciais.");
  const each = Math.ceil(friendCap(baseCost(g.cost, g.red)) / (g.classic ? FRIEND_PER_BATTLE : FRIEND_PER_BATTLE / 3));
  if (g.inTeam) return tx`No seu time: 1 doce a cada ~${each} batalhas.${g.here ? ` ${tx("Também aparece neste bioma.")}` : ""}`;
  if (g.here) return tx("Aparece neste bioma: cada captura dá 1 doce.");
  if (g.best !== null) return tx`Leve no time ou capture em ${esc(biomeName(g.best))}.`;
  return tx("Leve no time: não aparece na natureza.");
}

export function goalsSection(rows: GoalRow[]): string {
  if (!rows.length) return "";
  const order = (g: GoalRow) => (g.done ? 3 : g.have >= g.need ? 0 : g.inTeam ? 1 : 2);
  return `<section class="goals"><h2>${tx("Metas de doces")}<span>${rows.length}</span></h2><ul class="gls">${[...rows].sort((a, b) => order(a) - order(b) || b.have / b.need - a.have / a.need).map((g) => {
    const ready = g.done || g.have >= g.need;
    return `<li>${g.icon ? `<img src="${g.icon}" alt="">` : ""}<div class="grow"><div class="gl-h"><button type="button" class="gl-n" data-goal-open="${g.goal.id}" title="${tx`Abrir ficha de ${esc(g.name)}`}">${esc(g.name)}</button><span class="${ready ? "good" : ""}">${g.done ? tx("cumprida") : `${g.have}/${g.need}`}</span></div>`
      + `<p>${goalName(g.goal.kind)}${g.run ? `. <span class="gold">${tx`Mais ${g.run} nesta run`}</span>` : ""}</p>`
      + `<div class="pg-bar"><i style="width:${g.done ? 100 : Math.min(100, (g.have / g.need) * 100)}%"></i></div><p>${how(g)}</p></div>`
      + `<button type="button" class="gl-x" data-goal-drop="${g.goal.id}" title="${tx("Tirar esta meta")}" aria-label="${tx`Tirar a meta de ${esc(g.name)}`}">✕</button></li>`;
  }).join("")}</ul></section>`;
}

/** Resumo de uma linha para a lista de runs. */
export function earnedLine(e: Earned | undefined): string {
  const t = earnedTotal(e);
  return [t.candy ? candies(t.candy) : "", t.fresh ? `${t.fresh} ${plural(t.fresh, tx("espécie nova"), tx("espécies novas"))}` : "", t.shiny ? `${t.shiny} ${plural(t.shiny, tx("shiny novo"), tx("shinies novos"))}` : "",
    t.hidden ? `${t.hidden} ${plural(t.hidden, tx("habilidade oculta"), tx("habilidades ocultas"))}` : "", t.eggs ? `${t.eggs} ${plural(t.eggs, tx("golpe de ovo"), tx("golpes de ovo"))}` : "",
    t.wins ? `${t.wins} ${plural(t.wins, tx("primeira vitória"), tx("primeiras vitórias"))}` : ""].filter(Boolean).join(", ");
}

const MAX_FACES = 6;
export function earnedSection(e: Earned | undefined, title: string, face: (id: number) => Face): string {
  const line = earnedLine(e);
  if (!line) return "";
  const list = Object.entries(e!).map(([id, m]) => ({ ...face(Number(id)), m }));
  const one = (f: Face, end = "") => `<span class="ct">${f.icon ? `<img src="${f.icon}" alt="">` : ""}<b>${esc(f.name)}</b>${end ? `<small>${end}</small>` : ""}</span>`;
  const row = (label: string, items: string[]) => {
    if (!items.length) return "";
    const rest = items.slice(MAX_FACES);
    return `<div class="er"><small>${label}</small><div>${items.slice(0, MAX_FACES).join("")}</div>${rest.length ? `<details class="more" data-uid="er-${esc(label)}"><summary>${tx`e mais ${rest.length}`}</summary><div>${rest.join("")}</div></details>` : ""}</div>`;
  };
  const by = [...list].sort((a, b) => (b.m.candy ?? 0) - (a.m.candy ?? 0));
  const t = earnedTotal(e);
  return `<section class="earned"><h2>${title}</h2><div class="card">`
    + row(tx("Shinies novos"), list.filter((x) => x.m.shiny).map((x) => one(x, popcount(x.m.shiny!) > 1 ? tx`${popcount(x.m.shiny!)} níveis` : "")))
    + row(tx("Espécies novas"), list.filter((x) => x.m.fresh).map((x) => one(x)))
    + row(tx("Primeira vitória no Clássico"), list.filter((x) => x.m.win).map((x) => one(x)))
    + row(tx("Habilidades ocultas"), list.filter((x) => x.m.hidden).map((x) => one(x)))
    + row(tx("Golpes de ovo"), list.filter((x) => x.m.eggs).map((x) => one(x, String(popcount(x.m.eggs!)))))
    + row(tx`Doces: ${t.candy}`, by.filter((x) => x.m.candy).map((x) => one(x, `+${x.m.candy}`))) + `</div></section>`;
}

/** Escolha da meta na ficha da Dex. */
export function goalPicker(goal: Goal | null, kinds: Goal["kind"][], state: { have: number; need: number } | null): string {
  const short = { passive: tx("Passiva"), cost: tx("Custo"), egg: tx("Ovo") };
  const b = (id: string, on: boolean, label: string, tip: string) => `<button type="button" data-goal="${id}" aria-pressed="${on}" title="${tip}">${label}</button>`;
  return `<section class="goal-box"><h2>${tx("Meta de doces")}${state ? `<span>${state.have}/${state.need}</span>` : ""}</h2><div class="seg hunt-seg" role="group" aria-label="${tx("Meta de doces")}">${b("none", !goal, tx("Nenhuma"), tx("Sem meta para este Pokémon"))}${kinds.map((k) => b(k, goal?.kind === k, short[k], goalName(k))).join("")}</div>`
    + (goal ? `<p class="meta">${tx("O progresso aparece na aba Equipe.")}</p>` : "") + `</section>`;
}

/** Aviso para quem ainda não tem metas. */
export const goalsHint = (): string => shutFold("goals-hint", tx("Metas de doces"), tx("nenhuma"), `<p class="meta">${tx("Abra um Pokémon na Dex e escolha uma meta: liberar a passiva, baixar o custo ou comprar um ovo. O progresso aparece aqui.")}</p>`);
