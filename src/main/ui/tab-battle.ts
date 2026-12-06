// Aba Batalha (design, "Interface" e "Recomendação").
import { NATURE_NAMES } from "../constants";
import type { DexCompare } from "../dex-compare";
import type { MovePick, Risk } from "../recommend";
import type { BattleSnap, MonSnap } from "../types";
import type { Assets } from "./assets";
import { HIDDEN_STATE_TEXT, MODE_NAMES, RARITY_LABELS, STAT_LABELS, TYPE_COLORS, TYPE_LABELS, esc, multLabel, plural } from "./text";

export type RenderMemory = { picks: Record<number, string>; seen: number[]; hp: Record<number, number>; open: number[] };
export const emptyMemory = (): RenderMemory => ({ picks: {}, seen: [], hp: {}, open: [] });

export type BattleInput = {
  battle: BattleSnap;
  picks: MovePick[];
  risks: Risk[];
  swap: { uid: number; name: string; worstPct: number } | null;
  dex: Map<number, DexCompare>;
  dexIvs: Map<number, number[]>;
  hidden: "on" | "off" | "daily";
  assets: Assets;
  effectiveness: (def: MonSnap, type: number, atk: MonSnap) => number;
  prev: RenderMemory;
};

/** Fração mínima da rolagem de dano do jogo (85% a 100%). */
const MIN_ROLL = 0.85;

/** Raridade no bioma: pontos acesos de 1 a 5 (chefes usam a cor de alerta). */
function rarity(t: number | null | undefined, pct: number | null | undefined): string {
  if (t == null || !RARITY_LABELS[t]) return "";
  const lit = (t % 5) + 1 + (t >= 5 ? 1 : 0);
  const pips = Array.from({ length: 5 }, (_, i) => `<i${i < Math.min(5, lit) ? ' class="on"' : ""}></i>`).join("");
  const p = pct == null ? "" : pct >= 10 ? `${Math.round(pct)}%` : `${pct.toFixed(1).replace(".", ",")}%`;
  const title = p ? `Chance de aparecer num encontro deste bioma agora: ${p}, sem contar a sorte` : "Raridade no bioma atual";
  return `<span class="rar r${t}" title="${title}">${pips}${RARITY_LABELS[t]}${p ? `<b>${p}</b>` : ""}</span>`;
}

export function renderBattle(input: BattleInput): { html: string; memory: RenderMemory } {
  const { battle: b, assets, prev } = input;
  const memory: RenderMemory = { picks: {}, seen: [...prev.seen], hp: { ...prev.hp }, open: [...prev.open] };
  const showHidden = input.hidden === "on";
  const byUid = new Map([...b.player, ...b.enemy, ...b.bench].map((m) => [m.uid, m]));

  const icon = (m: MonSnap | undefined, cls = "ic") => {
    const u = m ? assets.icon(m.iconKey, m.iconFrame) : "";
    return u ? `<img class="${cls}" src="${u}" alt="">` : "";
  };
  const typeChip = (t: number) => {
    const u = assets.typeBadge(t);
    const label = TYPE_LABELS[t] ?? "?";
    return u ? `<img class="tbadge" src="${u}" alt="${label}">` : `<span class="type" style="background:${TYPE_COLORS[t] ?? "#888"}">${label}</span>`;
  };
  const hpBar = (m: MonSnap) => {
    const to = Math.round(m.hpFraction * 100);
    const from = prev.hp[m.uid] ?? to;
    memory.hp[m.uid] = to;
    const color = to > 50 ? "var(--good)" : to > 20 ? "var(--meh)" : "var(--bad)";
    return `<div class="hp" role="img" aria-label="${to}% de HP"><i data-to="${to}" style="width:${from}%;background:${color}"></i></div>`;
  };

  let h = `<div class="status"><span class="chip">Onda ${b.wave}</span><span class="chip">${esc(MODE_NAMES[b.modeId ?? -1] ?? "Outro modo")}</span><span class="chip ${input.hidden}">${HIDDEN_STATE_TEXT[input.hidden]}</span></div>`;

  // Jogada sugerida, com a faixa de dano sobre o HP atual do alvo
  h += `<section><h2>Jogada sugerida</h2><div class="grid">`;
  for (const p of input.picks) {
    const me = byUid.get(p.attackerUid);
    if ("none" in p) {
      h += `<div class="card"><div class="who">${esc(me?.name ?? "?")}</div><div class="why">Sem golpe de dano disponível.</div></div>`;
      continue;
    }
    const target = byUid.get(p.targetUid);
    const key = `${p.moveName}:${p.targetUid}`;
    const changed = prev.picks[p.attackerUid] !== key;
    memory.picks[p.attackerUid] = key;
    const m = multLabel(p.effectiveness);
    const cur = Math.round((target?.hpFraction ?? 1) * 100);
    const hi = Math.round(p.damagePct);
    const lo = Math.round(p.damagePct * MIN_ROLL);
    const koAlways = lo >= cur;
    const koMaybe = !koAlways && hi >= cur;
    const left = Math.max(0, cur - hi);
    const range = Math.max(0, Math.min(cur, hi) - Math.min(cur, lo));
    const sure = Math.min(cur, lo);
    const verdict = koAlways ? `<b class="ko">nocauteia</b>` : koMaybe ? `<b class="ko maybe">pode nocautear</b>` : "";
    h += `<div class="frame pick${changed ? " flash" : ""}"><div class="row">${icon(me, "ic bob")}<div class="grow"><div class="who">${esc(me?.name ?? "?")} em ${esc(p.targetName)}</div>`
      + `<div class="move">${esc(p.moveName)}</div></div><span class="mult ${m.cls}">${m.text}</span></div>`
      + `<div class="dmg" role="img" aria-label="Tira de ${lo} a ${hi}% do HP; o alvo tem ${cur}%"><i class="left" style="width:${left}%"></i><i class="range" style="width:${range}%"></i><i class="sure" style="width:${sure}%"></i></div>`
      + `<div class="why">${lo === hi ? `${hi}%` : `${lo}–${hi}%`} do HP${verdict ? `, ${verdict}` : ""}, ${p.actsFirst ? "ataca primeiro" : "ataca depois"}${p.variable && !showHidden ? ". Poder variável, valor estimado" : ""}</div></div>`;
  }
  h += `</div></section>`;

  // Inimigos (IVs e comparação com a Dex recolhíveis)
  h += `<section><h2>Inimigos</h2><div class="grid">`;
  for (const f of b.enemy) {
    const isNew = !prev.seen.includes(f.uid);
    if (isNew) memory.seen.push(f.uid);
    const cmp = input.dex.get(f.uid);
    const yours = input.dexIvs.get(f.uid) ?? [0, 0, 0, 0, 0, 0];
    const facts = [
      showHidden && f.nature !== null ? NATURE_NAMES[f.nature] : null,
      f.abilityName && f.abilityName !== "?" ? esc(f.abilityName) : null,
      f.teraType !== null ? `Tera ${TYPE_LABELS[f.teraType] ?? "?"}` : null,
    ].filter(Boolean) as string[];
    const verdict = cmp && f.catchable !== false ? `<span class="verdict ${cmp.worth ? "yes" : "no"}">${cmp.worth ? "Vale capturar" : "Nada novo"}</span>` : "";
    const hpText = showHidden && Number.isFinite(f.hp) ? `${f.hp}/${f.maxHp}` : `${Math.round(f.hpFraction * 100)}%`;
    h += `<div class="card foe${isNew ? " enter" : ""}"><div class="row">${icon(f)}<div class="grow">`
      + `<div class="foe-top"><span class="nm">${esc(f.name)}</span><span class="lv">Nv${f.level}</span>${verdict}</div>`
      + `<div class="types">${f.types.map(typeChip).join("")}${rarity(f.rarity, f.rarityPct)}</div></div></div>`
      + (cmp && cmp.worth && f.catchable !== false ? `<ul class="reasons">${cmp.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : "")
      + (facts.length ? `<div class="facts">${facts.map((x) => `<span>${x}</span>`).join("")}</div>` : "")
      + `<div class="hprow">${hpBar(f)}<span class="hpn">${hpText}</span></div>`;
    if (f.moves.length) h += `<div class="mvchips"${showHidden ? "" : ' title="Golpes que ele já usou"'}>${f.moves.map((mv) => `<span>${esc(mv.name)}</span>`).join("")}</div>`;
    const ivs = showHidden && f.ivs
      ? `<div class="ivs">${f.ivs.map((v, i) => `<div class="iv"><div class="bar"><i class="${v >= 28 ? "hi" : v <= 6 ? "lo" : ""}" style="height:${Math.round((v / 31) * 100)}%"></i>`
        + `<em style="bottom:${Math.round(((yours[i] ?? 0) / 31) * 100)}%"></em></div><b class="${v > (yours[i] ?? 0) ? "up" : ""}">${v}</b><span>${STAT_LABELS[i]}</span></div>`).join("")}</div>`
      : "";
    if (ivs || cmp) {
      h += `<details class="more" data-uid="${f.uid}"${prev.open.includes(f.uid) ? " open" : ""}><summary>${showHidden ? "IVs e comparação com a sua Dex" : "Comparação com a sua Dex"}</summary>${ivs}${cmp ? dexBlock(cmp, showHidden) : ""}</details>`;
    }
    h += `</div>`;
  }
  h += `</div></section>`;

  // Seus golpes: etiquetas de efetividade por inimigo
  const mine = b.player.filter((m) => m.moves.some((mv) => mv.category !== 2));
  if (mine.length) {
    h += `<section><h2>Seus golpes</h2><div class="grid">`;
    for (const me of mine) {
      h += `<div class="card"><div class="who">${esc(me.name)}</div><ul class="mvlist">`;
      for (const mv of me.moves.filter((x) => x.category !== 2)) {
        h += `<li><span class="mvname">${esc(mv.name)}</span><span class="effs">${b.enemy.map((f) => {
          const e = multLabel(input.effectiveness(f, mv.type, me));
          return `<span class="eff ${e.cls}" title="${esc(f.name)}">${b.enemy.length > 1 ? icon(f, "ic xs") : ""}${e.text}</span>`;
        }).join("")}</span></li>`;
      }
      h += `</ul></div>`;
    }
    h += `</div></section>`;
  }

  // Dano que o time pode levar, do mais ameaçado ao menos
  const sorted = [...input.risks].sort((x, y) => (y.byMove?.pct ?? y.byType?.mult ?? 0) - (x.byMove?.pct ?? x.byType?.mult ?? 0));
  h += `<section><h2>Dano que seu time pode levar</h2><div class="risks">`;
  for (const r of sorted) {
    const p = byUid.get(r.uid);
    if (!p) continue;
    const pct = r.byMove?.pct ?? null;
    const typeTxt = r.byType && r.byType.mult >= 2 ? `fraco a ${TYPE_LABELS[r.byType.type] ?? "?"} ${multLabel(r.byType.mult).text}` : "nenhum tipo acerta ×2";
    const lvl = pct === null ? "" : pct >= 75 ? "bad" : pct >= 40 ? "meh" : "ok";
    h += `<div class="risk"><div class="row">${icon(p, "ic sm")}<div class="grow"><div class="rname"><strong>${esc(p.name)}</strong><span class="meta">${p.hp}/${p.maxHp} HP</span></div>`
      + (pct !== null
        ? `<div class="take ${lvl}" role="img" aria-label="pode levar ${pct}% do HP"><i style="width:${pct}%"></i></div><div class="meta">leva até ${pct}% com ${esc(r.byMove!.name)} ${multLabel(r.byMove!.mult).text}</div>`
        : `<div class="meta">nenhum golpe visto</div>`)
      + `<div class="meta${r.byType && r.byType.mult >= 2 ? " bad" : ""}">${typeTxt}</div></div></div></div>`;
  }
  h += `</div><div class="swap">${input.swap
    ? `Troca possível: ${icon(byUid.get(input.swap.uid), "ic sm")}${esc(input.swap.name)} leva no máximo ${input.swap.worstPct}% do HP.`
    : "Nenhum Pokémon do banco resiste melhor. Fique com o time atual."}</div></section>`;

  return { html: h, memory };
}

function dexBlock(c: DexCompare, showHidden: boolean): string {
  const q = (label: string, value: string, isNew: boolean | "info") => `<div class="q ${isNew === "info" ? "info" : isNew ? "new" : "same"}"><small>${label}</small><span>${value}</span></div>`;
  const cells: string[] = [];
  if (showHidden && c.betterIvs) {
    cells.push(q("IVs perfeitos", c.perfectIvs.length ? c.perfectIvs.map((s) => STAT_LABELS[s]).join(", ") : c.betterIvs.length ? `nenhum 31 novo (melhores: ${c.betterIvs.map((x) => `${STAT_LABELS[x.stat]} ${x.theirs}`).join(", ")})` : "nenhum melhor", c.perfectIvs.length > 0));
  }
  if (showHidden && c.nature) {
    const n = NATURE_NAMES[c.nature.id] ?? "?";
    const r = c.nature.rank;
    cells.push(q("Natureza", `${n}, ${c.nature.isNew ? "nova" : "já tem"}. ${r.verdict === "boa" ? "Boa" : r.verdict === "neutra" ? "Neutra" : "Ruim"} para ele, posição ${r.rank} de 25`, c.nature.isNew && r.verdict === "boa"));
  }
  cells.push(q("Habilidade", c.ability.isNew ? `${esc(c.ability.name)}, nova` : `${esc(c.ability.name)}, já tem`, c.ability.isNew));
  cells.push(q("Passiva", c.passive.unlocked ? "liberada" : `bloqueada, ${c.passive.candies} ${plural(c.passive.candies, "doce", "doces")}`, "info"));
  const extra = [c.newSpecies ? "espécie nova" : "", c.newShiny ? "shiny novo" : ""].filter(Boolean).join(", ");
  return `<div class="dexcmp">${extra ? `<div class="head"><span>Comparado com a sua Dex: ${extra}</span></div>` : ""}<div class="quad">${cells.join("")}</div></div>`;
}
