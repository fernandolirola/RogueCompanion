import { locale, num, tx } from "../i18n";
import { DEX_FEMALE_BIT, DEX_FORM_FIRST_BIT, DEX_MALE_BIT, DEX_SHINY_BIT, DEX_VARIANT1_BIT, DEX_VARIANT2_BIT, DEX_VARIANT3_BIT, PASSIVE_UNLOCKED_BIT, biomeName, passiveCandyCost } from "../constants";
import type { BiomeChance, Route } from "../biomes";
import { TOD_NAMES } from "../biomes";
import type { ChecklistItem } from "../completion";
import { completionPct, has, missingNatures, popcount } from "../completion";
import type { CardArt } from "../bridge-client";
import { EGG, baseCost } from "../candy";
import { RARE_MOVE, candyShiny, candyShinyLeft, candyVariantLeft, eggTier } from "../eggs";
import { hitShare, missingTiers, tierDone, wildOdds, type ShinyTarget } from "../shiny-hunt";
import type { EvoStage, SpeciesDetail } from "../types";
import type { Assets } from "./assets";
import { RARITY_LABELS, STAT_LABELS, artVars, esc } from "./text";

export type SheetRoutes = { biome: number; withMap: Route | null; withoutMap: Route | null; reachWithoutMap: number };

function fmtPct(p: number): string {
  const v = p * 100;
  if (v > 0 && v < 0.1) return "<0,1%";
  return `${v >= 10 ? Math.round(v) : num(v.toFixed(1))}%`;
}


function routeRow(kind: string, tip: string, r: Route | null, extra = ""): string {
  if (!r) return `<div class="rt"><span class="rt-k" title="${esc(tip)}">${kind}</span><span class="meta">${tx("sem caminho")}</span></div>`;
  const chips = r.steps.map((st) => `<span class="rt-b${st.chance < 0.999 ? " maybe" : ""}"${st.chance < 0.999 ? ` title="${tx`Ligação aparece ${fmtPct(st.chance)} das vezes`}"` : ""}>${esc(biomeName(st.biome))}${st.chance < 0.999 ? `<small>${fmtPct(st.chance)}</small>` : ""}</span>`);
  return `<div class="rt"><div class="rt-k" title="${esc(tip)}">${kind}</div>`
    + `<div class="rt-p">${chips.join('<i aria-hidden="true">›</i>')}<span class="rt-w" title="${tx`Chega na onda ${r.arriveWave}${extra}`}">${tx`onda ${r.arriveWave}`}</span></div></div>`;
}


/** Caminho até o bioma, dentro do cartão dele. */
function routeFold(r: SheetRoutes | undefined, open: boolean): string {
  if (!r) return "";
  return `<details class="bm-route"${open ? " open" : ""}><summary title="${tx("Rotas do modo Clássico saindo de Town. O número no fim é a onda em que você chega. Ligações tracejadas só aparecem às vezes.")}"><span>${tx("Como chegar")}</span><span class="rt-reach" title="${tx`Chance de passar por ${esc(biomeName(r.biome))} numa run sem Mapa`}">${tx`em ${fmtPct(r.reachWithoutMap)} das runs`}</span></summary>`
    + routeRow(tx("Com Mapa"), tx("Com Mapa: você escolhe o próximo bioma entre os que aparecerem"), r.withMap, r.withMap && r.withMap.chance < 0.999 ? tx`. Ligações aparecem ${fmtPct(r.withMap.chance)} das vezes` : "")
    + routeRow(tx("Sem Mapa"), tx("Sem Mapa: caminho mais provável"), r.withoutMap, r.withoutMap ? tx`. Este caminho sai ${fmtPct(r.withoutMap.chance)} das vezes` : "") + `</details>`;
}

/** Bloco do "O que falta": rótulo, contagem e o visual. */
function tile(label: string, done: number, total: number, body: string, tip = "", wide = false): string {
  return `<div class="pg${wide ? " wide" : ""}${done >= total ? " full" : ""}"${tip ? ` title="${esc(tip)}"` : ""}><div class="pg-h"><span>${label}</span><b>${done}/${total}</b></div>${body}</div>`;
}
/** Lista com o nome de cada item: ✓ no que você tem. A dica diz o que é e se falta. */
const names = (l: [boolean, string, string][]) => `<ul class="pg-n">${l.map(([on, name, what]) => `<li class="${on ? "on" : ""}" title="${esc(`${name ? `${name}\n` : ""}${what}${on ? "" : ` ${tx("(falta)")}`}`)}"><i>${on ? "✓" : ""}</i><span>${esc(name || what)}</span></li>`).join("")}</ul>`;
const dot = (on: boolean, cls = "", tip = "", text = "") => `<i class="pg-d${on ? " on" : ""}${cls ? ` ${cls}` : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${text}</i>`;

function progressHtml(d: SpeciesDetail, candyEgg = true): string {
  const c = d.caughtAttr;
  const got = c !== 0n;
  // Captura: capturado, shiny 1-3 nas cores do jogo e gêneros (bits de DexAttr).
  const cap: [boolean, string, string, string][] = [[got, "cap", tx("Capturado"), "●"], [has(c, DEX_SHINY_BIT) && has(c, DEX_VARIANT1_BIT), "s1", d.variants[1] || d.variants[2] ? tx("Shiny variante 1") : "Shiny", "✦"]];
  if (d.variants[1]) cap.push([has(c, DEX_VARIANT2_BIT), "s2", tx("Shiny variante 2"), "✦"]);
  if (d.variants[2]) cap.push([has(c, DEX_VARIANT3_BIT), "s3", tx("Shiny variante 3"), "✦"]);
  if (d.malePercent !== null && d.malePercent > 0) cap.push([has(c, DEX_MALE_BIT), "g", tx("Macho"), "♂"]);
  if (d.malePercent !== null && d.malePercent < 100) cap.push([has(c, DEX_FEMALE_BIT), "g", tx("Fêmea"), "♀"]);
  let h = tile(tx("Captura"), cap.filter((x) => x[0]).length, cap.length, `<div class="pg-row">${cap.map(([on, cls, tip, t]) => dot(on, `big ${cls}`, `${tip}${on ? "" : ` ${tx("(falta)")}`}`, t)).join("")}</div>`);

  const missing = missingNatures(d.natureAttr);
  const nat = 25 - missing.length;
  h += tile(tx("Naturezas"), nat, 25, `<div class="pg-bar"><i style="width:${(nat / 25) * 100}%"></i></div>${!missing.length || missing.length === 25 ? "" : missing.length <= 4 ? `<small class="meta">${tx`Faltam: ${missing.join(", ")}`}</small>` : `<details class="pg-more"><summary>${tx`Ver as ${missing.length} que faltam`}</summary><small class="meta">${missing.join(", ")}</small></details>`}`);

  const ab: [boolean, string, string][] = [[(d.abilityAttr & 1) !== 0, d.abilityNames?.[0] ?? "", tx("Habilidade 1")]];
  if (d.hasAbility2) ab.push([(d.abilityAttr & 2) !== 0, d.abilityNames?.[1] ?? "", tx("Habilidade 2")]);
  if (d.hasHidden) ab.push([(d.abilityAttr & 4) !== 0, d.abilityNames?.[2] ?? "", tx("Habilidade oculta")]);
  h += tile(tx("Habilidades"), ab.filter((x) => x[0]).length, ab.length, names(ab));

  const passive = (d.passiveAttr & PASSIVE_UNLOCKED_BIT) !== 0;
  const cost = d.cost ? passiveCandyCost(baseCost(d.cost, d.valueReduction)) : null;
  const candyPct = passive ? 100 : cost ? Math.min(100, (d.candyCount / cost) * 100) : 0;
  h += tile(tx("Passiva"), passive ? 1 : 0, 1, passive ? `<div class="pg-ok">${tx("✓ Liberada")}</div>` : `<div class="pg-candy"><b>${d.candyCount}</b><small>/${cost ?? "?"}</small></div><div class="pg-bar"><i style="width:${candyPct}%"></i></div>`,
    passive ? "" : tx`${d.candyCount} de ${cost ?? "?"} doces para a passiva`);

  const max = d.ivs.filter((v) => v === 31).length;
  h += tile("IVs", got ? max : 0, 6, `<div class="pg-ivs">${d.ivs.map((v, i) => `<span title="${STAT_LABELS[i]} ${v}"><i class="${v === 31 ? "max" : v >= 25 ? "hi" : ""}" style="height:${got ? Math.max(8, (v / 31) * 100) : 0}%"></i><b>${got ? v : "-"}</b><small>${STAT_LABELS[i]}</small></span>`).join("")}</div>`, "", true);

  const eggs = popcount(d.eggMoves & 15);
  const red = Math.min(2, d.valueReduction);
  h += tile(tx("Golpes de ovo"), eggs, 4, names([0, 1, 2, 3].map((k) => [(d.eggMoves & (1 << k)) !== 0, d.eggNames?.[k] ?? "", k === 3 ? tx("Golpe de ovo raro") : tx`Golpe de ovo ${k + 1}`])));
  h += tile(tx("Custo"), red, 2, `<div class="pg-t">${d.cost !== null ? tx`Custa ${d.cost} pontos` : ""}</div><small class="meta">${red === 2 ? tx("Não dá para baixar mais") : red ? tx("Dá para baixar mais 1 vez") : tx("Dá para baixar 2 vezes")}</small>`);

  if (d.candyEggs && candyEgg) {
    const e = d.candyEggs, price = EGG[baseCost(d.cost, d.valueReduction) - 1], chance = candyShiny(e.shiny);
    const tip = [tx`Ovo desta espécie, comprado com doces. Habilidade oculta: 1 em 8. Golpe de ovo raro: 1 em ${RARE_MOVE.boosted[eggTier(d.rootId)]}`,
      tx`${e.shiny} ovos de doce desde o último shiny. Shiny garantido em até ${candyShinyLeft(e.shiny)}`,
      e.missing ? tx`${e.variant} shinies de doce sem variante nova. Uma que falta é garantida em até ${candyVariantLeft(e.variant)}` : ""].filter(Boolean).join("\n");
    h += `<div class="pg wide${d.candyCount >= price ? " full" : ""}" title="${esc(tip)}"><div class="pg-h"><span>${tx("Ovo de doce")}</span><b>${d.candyCount}/${price}</b></div>`
      + `<div class="eg-c"><span>${tx`Shiny no próximo: ${fmtPct(chance)}`}</span><span>${candyShinyLeft(e.shiny) === 1 ? tx("garantido agora") : tx`garantido em até ${candyShinyLeft(e.shiny)}`}</span></div>`
      + `<div class="pg-bar"><i style="width:${Math.min(100, (e.shiny / 20) * 100)}%"></i></div>`
      + (e.missing ? `<div class="eg-c"><span>${tx("Variante que falta")}</span><span>${candyVariantLeft(e.variant) === 1 ? tx("no próximo shiny") : tx`em até ${candyVariantLeft(e.variant)} shinies`}</span></div>` : "") + `</div>`;
  }

  if (d.forms.length > 1) {
    const f = d.forms.map((name, i) => [has(c, DEX_FORM_FIRST_BIT << BigInt(i)), name] as const);
    h += tile(tx("Formas"), f.filter((x) => x[0]).length, f.length, `<div class="pg-row wrap">${f.map(([on, n]) => `<span class="pg-f${on ? " on" : ""}">${esc(n)}</span>`).join("")}</div>`, "", true);
  }
  return `<div class="pg-grid">${h}</div>`;
}

/** Árvore evolutiva: cada estágio abaixo de quem evolui para ele, com o nível ou a condição e se já está na Dex. */
export function evolutionHtml(line: EvoStage[], assets?: Assets): string {
  const root = line[0];
  const kids = (id: number) => line.filter((x) => x !== root && x.from === id);
  if (!root || !kids(root.id).length) return "";
  const node = (x: EvoStage): string => {
    const icon = assets && x.iconKey ? assets.icon(x.iconKey, x.iconFrame ?? "") : "";
    const how = x === root ? "" : (x.level ?? 0) > 1 ? tx`Nv ${x.level}` : x.how || tx("Item ou condição");
    const next = kids(x.id);
    return `<li><div class="evo${x.caught ? "" : " un"}" title="${esc([x.name, x.how ?? "", x.caught ? tx("Registrado na Dex") : tx("Falta na Dex")].filter(Boolean).join("\n"))}">${icon ? `<img class="ic" src="${icon}" alt="">` : ""}`
      + `<span class="evo-t"><strong>${esc(x.name)}</strong>${how ? `<small>${esc(how)}</small>` : ""}</span><i class="evo-c" aria-label="${x.caught ? tx("Registrado na Dex") : tx("Falta na Dex")}">${x.caught ? "✓" : tx("falta")}</i></div>`
      + (next.length ? `<ul>${next.map(node).join("")}</ul>` : "") + `</li>`;
  };
  return `<section><h2>${tx("Evoluções")}</h2><ul class="evo-tree">${node(root)}</ul></section>`;
}

function sightingHtml(c: BiomeChance): string {
  const forms = c.forms.map((f) => {
    const label = RARITY_LABELS[f.tier] ?? "?";
    const all = f.tods.length === 4;
    const tods = all ? "" : `<span class="bm-tod" title="${esc(f.tods.slice().sort().map((t) => TOD_NAMES[t]).join(", "))}">${[0, 1, 2, 3].map((t) => `<i class="t${t}${f.tods.includes(t) ? " on" : ""}"></i>`).join("")}</span>`;
    return `<div class="bm-form r${f.tier}"><i class="bm-dot"></i><b>${esc(f.name)}</b><em>${label}</em>${tods}</div>`;
  }).join("");
  const stat = (v: number | null, k: string, tip: string) => `<div${v === null ? ' class="none"' : ""} title="${tip}"><b>${v === null ? "-" : fmtPct(v)}</b><small>${k}</small></div>`;
  return `<div class="bm-name">${esc(biomeName(c.biome))}</div><div class="bm-forms">${forms}</div><div class="bm-stats">`
    + stat(c.pWild, tx("batalha"), tx("Chance em cada batalha comum"))
    + stat(c.pBoss > 0 ? c.pBoss : null, tx("chefe"), c.pBoss > 0 ? tx("Chance na onda de chefe do bioma") : tx("Não aparece na onda de chefe"))
    + stat(c.pPass, tx("passagem"), tx("Chance de ver ao menos uma vez passando pelo bioma")) + `</div>`;
}

/** Falta algum shiny do nível caçado. */
const shinyLeft = (d: SpeciesDetail, target: ShinyTarget): boolean => { const m = missingTiers(d.caughtAttr, d.variants); return target ? m.includes(target) : m.length > 0; };

/** Escolha da caça e, para shiny, o que cada caminho rende. */
function huntHtml(d: SpeciesDetail, hunting: boolean, target: ShinyTarget | null, rate: number | null, chances: BiomeChance[] | null): string {
  const opt = (id: string, on: boolean, label: string, tip: string, done = false) => `<button type="button" data-hunt-goal="${id}" aria-pressed="${on}" title="${esc(tip)}"${done ? ' class="done"' : ""}>${label}</button>`;
  const n = (x: number) => x.toLocaleString(locale());
  let h = `<section class="hunt-box"><div class="hunt-top"><h2>${tx("Caça")}</h2><button type="button" class="btn hunt-btn" data-act="hunt-toggle" aria-pressed="${hunting}">${hunting ? tx("★ Caçando") : tx("☆ Caçar")}</button></div>`;
  if (!hunting) return h + `<p class="meta">${tx("Avisa quando ele aparecer na run.")}</p></section>`;
  h += `<p class="hunt-q">${tx("Avisar quando aparecer:")}</p><div class="seg hunt-seg" role="group" aria-label="${tx("O que você caça")}">${opt("any", target === null, tx("Qualquer um"), tx("Avisa sempre que ele aparecer"))}`
    + `${opt("0", target !== null, tx("✦ Só shiny"), tx("Avisa só quando ele aparecer shiny"))}</div>`;
  if (target === null) return h + `</section>`;
  if (d.variants[1] || d.variants[2]) {
    h += `<div class="seg hunt-seg tiers" role="group" aria-label="${tx("Nível do shiny")}">${opt("0", target === 0, tx("Faltam"), tx("Qualquer nível de shiny que você ainda não tem"))}`
      + ([1, 2, 3] as const).filter((t) => d.variants[t - 1]).map((t) => opt(String(t), target === t, `<i class="s${t}">✦</i>${t}${tierDone(d.caughtAttr, t) ? " ✓" : ""}`, tierDone(d.caughtAttr, t) ? tx`Você já tem o shiny ${t}` : tx`Só o shiny ${t}`, tierDone(d.caughtAttr, t))).join("") + `</div>`;
  }
  if (!shinyLeft(d, target)) return h + `<p class="hunt-ok">${target ? tx`✓ Você já tem o shiny ${target}.` : tx("✓ Você já tem todos os shinies dele.")}</p></section>`;
  const wild = rate === null ? null : wildOdds(rate, hitShare(target, d.caughtAttr, d.variants), chances), e = d.candyEggs;
  const row = (icon: string, name: string, main: string, sub: string, tip: string, best = false) => `<div class="hunt-way${best ? " best" : ""}" title="${esc(tip)}"><span class="hw-i" aria-hidden="true">${icon}</span><div><b>${name}</b><small>${sub}</small></div><strong>${main}</strong></div>`;
  const inWild = !!chances?.some((c) => c.pWild > 0);
  if (e) {
    const price = EGG[baseCost(d.cost, d.valueReduction) - 1], left = candyShinyLeft(e.shiny);
    h += row("🥚", tx("Ovo de doce"), tx`1 em ${n(Math.max(1, Math.round(1 / candyShiny(e.shiny))))}`, `${tx`Shiny garantido em até ${left} ovos (${n(left * price)} doces)`}. ${tx`Você tem ${n(d.candyCount)}`}${e.missing ? `<br>${candyVariantLeft(e.variant) === 1 ? tx("Variante que falta: no próximo shiny") : tx`Variante que falta: em até ${candyVariantLeft(e.variant)} shinies`}` : ""}`,
      tx("Chance de shiny por ovo desta espécie, comprado com os doces dela") + (e.missing ? `\n${tx`Um nível que falta é garantido em até ${candyVariantLeft(e.variant)} shinies de doce`}` : ""), true);
  }
  if (wild && inWild) h += row("🌿", tx("Na natureza"), tx`1 em ${n(wild.perMeet)}`, `${tx`Em ${biomeName(wild.biome!)}: 1 a cada ${n(wild.perBattle!)} batalhas`}${d.seenCount ? `. ${tx`Você já viu ${n(d.seenCount)}`}` : ""}`,
    tx("Por encontro com ele, já com os Shiny Charms da run e o evento do momento. Conta só o shiny que serve para a sua escolha."));
  else if (chances && !inWild) h += `<p class="meta">${tx("Não aparece em batalhas comuns: ovos são o caminho.")}</p>`;
  else if (rate === null) h += `<p class="meta">${tx("As chances na natureza aparecem quando você entrar numa run.")}</p>`;
  return h + `</section>`;
}

export function renderSheet(
  d: SpeciesDetail, items: ChecklistItem[], chances: BiomeChance[] | null, routes: SheetRoutes[], assets?: Assets, hunting = false,
  arts: Map<number, CardArt | null> | null = null, target: ShinyTarget | null = null, rate: number | null = null, goal = "",
): string {
  const art = arts?.get(-d.rootId);
  const icon = assets ? assets.icon(d.iconKey, d.iconFrame) : "";
  const caught = d.caughtAttr !== 0n;
  const pct = completionPct(items);
  let h = `<div class="sheet"><div class="sh-bar"><button type="button" class="btn back" data-act="dex-back">${tx("‹ Voltar")}</button>`
    + `</div>`
    + (art ? `<div class="sh-art ${art.kind}" style="--art:url('${art.src}');${artVars(d.types)}" aria-label="${tx`Arte de ${esc(d.name)}`}">` : "")
    + `<div class="sh-head"${arts ? ` data-art="${-d.rootId}"` : ""}>${icon ? `<img class="ic" src="${icon}" alt="">` : ""}<div class="grow"><div class="name">${esc(d.name)}<span class="dx-no">#${String(d.rootId % 2000).padStart(4, "0")}</span></div>`
    + `<div class="sh-pct"><div class="dx-prog${pct === 100 ? " ready" : ""}" role="img" aria-label="${tx`${pct}% completo`}"><i style="width:${pct}%"></i></div><span>${tx`${pct}% completo`}</span></div></div></div>${art ? "</div>" : ""}`;

  const where = chances === null
    ? `<p class="meta">${tx("Os biomas aparecem quando o jogo carregar um bioma (na tela de título ou numa run).")}</p>`
    : !chances.length
      ? `<p class="meta">${tx("Não aparece na natureza em nenhum bioma. Pode vir de ovos, eventos ou outras fontes.")}</p>`
      : `<ul class="bm-list">${chances.slice(0, 6).map((c, i) => `<li class="card bm">${sightingHtml(c)}${routeFold(routes.find((r) => r.biome === c.biome), i === 0)}</li>`).join("")}</ul>`;

  const whereSec = `<section><h2 title="${tx("Chances sem contar a sorte (Luck)")}\n${tx("Em ondas altas pode vir já evoluído")}">${tx("Onde encontrar")}</h2>${where}</section>`;
  const todoSec = `<section><h2>${tx("O que falta")}</h2>${progressHtml(d, !(hunting && target !== null && shinyLeft(d, target)))}</section>`;
  h += huntHtml(d, hunting, target, rate, chances);
  h += goal + (caught ? todoSec + evolutionHtml(d.line, assets) + whereSec : whereSec + todoSec + evolutionHtml(d.line, assets));
  return h + `</div>`;
}
