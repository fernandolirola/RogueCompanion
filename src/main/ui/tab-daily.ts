import { lazy, tx } from "../i18n";
import { biomeName } from "../constants";
import { BOSS_BARS, BOSS_LEVEL, DAILY_WAVES, dailyCap, dailyKind, type DailyCatch, type DailyDanger, type DailyKind, type DailyPlan } from "../daily";
import type { DailyWave } from "../types";
import type { Assets } from "./assets";
import { shutFold } from "./sections";
import { esc, typeNames, typeTag } from "./text";

/** reveal: undefined enquanto o jogador não escolheu. ready falso: ainda lendo as ondas. */
export type DailyView = { wave: number; reveal: boolean | undefined; ready: boolean; plan: DailyPlan | null };

/** Um time tem 6 vagas: mais que isso vira lista de espera. */
const MAX_CATCHES = 6;
/** Ondas à vista; as outras do bioma ficam recolhidas. */
const NEAR = 4;
const KIND = lazy(["Selvagem", "Treinador", "Chefe selvagem", "Líder", "Chefe final"]);
const KINDS: DailyKind[] = ["wild", "trainer", "boss", "leader", "final"];
const kindName = (w: number) => KIND[KINDS.indexOf(dailyKind(w))];

const icon = (assets: Assets, m: { iconKey: string; iconFrame: string; name: string }) => { const src = assets.icon(m.iconKey, m.iconFrame); return src ? `<img src="${src}" alt="${esc(m.name)}">` : `<b>${esc(m.name)}</b>`; };

/** Pergunta da primeira vez. */
const ask = () => `<section class="dl-ask"><p>${tx("A Daily é a mesma run para todo mundo no dia. Como você quer o guia?")}</p><div class="dl-pick">`
  + `<button type="button" class="card" data-daily="0"><b>${tx("Só o que eu vejo")}</b><small>${tx("Calendário das lutas, limite de nível e o que falta no time.")}</small></button>`
  + `<button type="button" class="card" data-daily="1"><b>${tx("Revelar as ondas")}</b><small>${tx("Mostra as próximas lutas, as melhores capturas, a rota e o chefe final. A Daily tem ranking, e isso é uma vantagem.")}</small></button></div></section>`;

/** Quanto falta e as três datas que importam. */
function progress(wave: number): string {
  const next = Array.from({ length: DAILY_WAVES - wave }, (_, i) => wave + 1 + i).find((w) => dailyKind(w) !== "wild");
  const cap = dailyCap(wave), up = dailyCap(Math.min(DAILY_WAVES, wave + 10));
  return `<div class="dl-at"><b>${tx`Onda ${wave} de ${DAILY_WAVES}`}</b><div class="pg-bar"><i style="width:${(wave / DAILY_WAVES) * 100}%"></i></div></div><div class="dl-facts">`
    + (next ? `<div><small>${kindName(next)}</small><b>${tx`Onda ${next}`}</b></div>` : "")
    + `<div title="${tx("O limite sobe a cada 10 ondas")}"><small>${tx("Limite de nível")}</small><b>${cap}</b>${up > cap ? `<span>${tx`depois ${up}`}</span>` : ""}</div>`
    + `<div title="${tx("Lendário ou mítico sorteado pela semente do dia")}"><small>${tx("Chefe final")}</small><b>${tx`Nv ${BOSS_LEVEL}`}</b><span>${tx`${BOSS_BARS} barras de HP`}</span></div></div>`;
}

/** Sem revelar: só o calendário das lutas marcadas, igual todo dia. */
function fixed(wave: number): string {
  const ws = Array.from({ length: DAILY_WAVES - wave }, (_, i) => wave + 1 + i).filter((w) => dailyKind(w) !== "wild");
  return ws.length ? `<h2>${tx("Lutas marcadas")}</h2><ul class="dl-fix">${ws.map((w) => `<li><b>${tx`Onda ${w}`}</b><span>${kindName(w)}</span></li>`).join("")}</ul>` : "";
}

function bossCard(plan: DailyPlan, assets: Assets): string {
  const b = plan.boss;
  if (!b) return "";
  const m = b.wave.mons[0].mon, chips = (l: number[]) => l.map((t) => typeTag(assets, t)).join("");
  return `<h2>${tx("Chefe final")}</h2><div class="card dl-boss"><div class="dl-mon">${icon(assets, m)}<div class="grow"><div class="nm">${esc(m.name)}</div><div>${chips(m.types)}</div></div></div>`
    + `<div class="ln" title="${tx("Tipos que acertam super efetivo")}"><i>${tx("Fraco a")}</i><div>${chips(b.weak)}</div></div>`
    + `<div class="ln"><i>${tx("Ataca com")}</i><div>${b.attacks.length ? chips(b.attacks) : "-"}</div></div>`
    + `<div class="ln"><i>${tx("Habilidade")}</i><div>${esc(m.abilityName)}</div></div>`
    + `<div class="dl-v ${b.ready.length ? "good" : "bad"}">${b.ready.length ? tx`Acerta forte: ${esc(b.ready.join(", "))}` : tx`Ninguém acerta forte. Consiga um golpe de ${typeNames(b.weak.slice(0, 3))}`}</div>`
    + (b.exposed.length ? `<div class="dl-v bad">${tx`Fraco contra ele: ${esc(b.exposed.join(", "))}`}</div>` : "") + `</div>`;
}

function catchRow(c: DailyCatch, assets: Assets): string {
  const why = [c.hitsBoss ? tx("acerta o chefe final") : "", c.resistsBoss ? tx("aguenta o chefe final") : "", c.fit?.covers.length ? tx`cobre ${typeNames(c.fit.covers.slice(0, 2))}` : "", c.fit?.resists.length ? tx`resiste a ${typeNames(c.fit.resists.slice(0, 2))}` : ""].filter(Boolean);
  return `<li><span class="dl-w">${c.wave}</span>${icon(assets, c.mon)}<span class="grow"><b>${esc(c.mon.name)}</b>${c.variant ? ` <i class="dl-new">✦ shiny</i>` : ""}${c.caught ? "" : ` <i class="dl-new" title="${tx("Falta na Dex")}">${tx("novo")}</i>`}${c.fit && c.fit.stage !== c.mon.name ? ` <small>› ${esc(c.fit.stage)}</small>` : ""}<small class="why">${esc(why.join(", ")) || tx("mais forte que o seu time de hoje")}</small></span><span class="dl-ty">${c.mon.types.map((t) => typeTag(assets, t)).join("")}</span></li>`;
}

function waveRow(w: DailyWave, best: Set<string>, danger: Map<number, DailyDanger>, assets: Assets): string {
  const k = dailyKind(w.wave), star = w.mons.some((x) => best.has(`${w.wave}:${x.mon.rootSpeciesId}`));
  const bad = danger.get(w.wave);
  const mons = w.mons.map((x) => `<span class="dl-i${x.variant ? " sh" : ""}" tabindex="0" title="${esc(`${x.mon.name} ${tx`Nv ${x.mon.level}`}\n${typeNames(x.mon.types)}\n${x.mon.abilityName}\n${x.mon.moves.map((m) => m.name).join(", ")}${x.variant ? "\nShiny" : ""}${x.caught ? "" : `\n${tx("Falta na Dex")}`}`)}">${icon(assets, x.mon)}${w.mons.length === 1 ? `<b>${esc(x.mon.name)}</b>` : ""}<small>${tx`Nv ${x.mon.level}`}</small></span>`).join("");
  return `<li class="${k}${star ? " star" : ""}"><span class="dl-w">${w.wave}</span><span class="grow">${w.trainer !== null ? `<b>${esc(w.trainer)}</b>` : w.double ? `<b>${tx("Dupla")}</b>` : ""}<span class="dl-is">${mons}</span></span>${star ? `<em>★ ${tx("Capture")}</em>` : ""}${bad ? `<span class="dl-ty al" title="${esc(`${tx("Seu time é fraco a estes tipos")}\n${bad.hurt.join(", ")}`)}">${tx("Cuidado")} ${bad.types.slice(0, 2).map((t) => typeTag(assets, t)).join("")}</span>` : ""}</li>`;
}

function revealed(v: DailyView, assets: Assets): string {
  if (!v.plan) return `<p class="meta" role="status">${v.ready ? tx("Não consegui ler as ondas desta run.") : tx("Lendo as próximas ondas…")}</p>`;
  const { legs } = v.plan, danger = new Map(legs.flatMap((l) => l.dangers).map((d) => [d.wave, d]));
  // As melhores da rota toda, sem repetir espécie, na ordem em que aparecem.
  const catches: DailyCatch[] = [];
  for (const c of legs.flatMap((l) => l.catches).sort((a, b) => b.score - a.score)) if (catches.length < MAX_CATCHES && !catches.some((x) => x.mon.rootSpeciesId === c.mon.rootSpeciesId)) catches.push(c);
  catches.sort((a, b) => a.wave - b.wave);
  const best = new Set(catches.map((c) => `${c.wave}:${c.mon.rootSpeciesId}`));
  const route = `<ol class="dl-route">${legs.map((l, i) => { const alt = legs[i - 1]?.options.filter((o) => !o.best) ?? []; return `<li title="${esc([l.path.to === l.path.from ? tx`Onda ${l.path.to}` : tx`Ondas ${l.path.from} a ${l.path.to}`, alt.length ? tx`Outras opções: ${alt.map((o) => biomeName(o.biome)).join(", ")}` : ""].filter(Boolean).join("\n"))}">${esc(biomeName(l.path.biome))}</li>`; }).join("")}</ol>`;
  const cur = legs.find((l) => l.path.waves.some((w) => w.wave > v.wave)), rest = legs.filter((l) => l !== cur && l.path.waves.length && l.path.to !== DAILY_WAVES);
  const list = (ws: DailyWave[]) => `<ul class="dl-ws">${ws.map((w) => waveRow(w, best, danger, assets)).join("")}</ul>`;
  const ahead = cur ? cur.path.waves.filter((w) => w.wave > v.wave) : [], soon = ahead.slice(0, NEAR), then = ahead.slice(NEAR);
  const span = (a: number, b: number) => (a === b ? tx`Onda ${a}` : tx`Ondas ${a} a ${b}`);
  return (cur && soon.length ? `<h2>${tx("Próximas ondas")}<span>${esc(biomeName(cur.path.biome))}</span></h2>${list(soon)}` : "")
    + (then.length ? shutFold("dl-then", span(then[0].wave, then[then.length - 1].wave), "", list(then)) : "")
    + bossCard(v.plan, assets)
    + `<h2 title="${tx("Você começa a Daily com um Mapa, então escolhe o bioma a cada 10 ondas")}">${tx("Rota")}</h2>${route}`
    + (catches.length ? shutFold("dl-catch", tx("Melhores capturas da rota"), String(catches.length), `<ul class="dl-c">${catches.map((c) => catchRow(c, assets)).join("")}</ul>`) : "")
    + rest.map((l) => shutFold(`dl-${l.path.from}`, span(l.path.from, l.path.to), esc(biomeName(l.path.biome)), list(l.path.waves))).join("");
}

export function dailySection(v: DailyView, assets: Assets): string {
  if (v.reveal === undefined) return ask();
  return `<section class="dl">${progress(v.wave)}${v.reveal ? revealed(v, assets) : fixed(v.wave)}<button type="button" class="btn" data-daily="${v.reveal ? 0 : 1}" title="${v.reveal ? tx("Volta ao guia só com o que dá para ver") : tx("A Daily tem ranking, e revelar é uma vantagem")}">${v.reveal ? tx("Esconder ondas") : tx("Revelar ondas")}</button></section>`;
}
