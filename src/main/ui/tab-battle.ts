// Aba Batalha (design, "Interface" e "Recomendação").
import { NATURE_NAMES } from "../constants";
import type { DexCompare } from "../dex-compare";
import type { MovePick, Risk } from "../recommend";
import type { BattleSnap, MonSnap } from "../types";
import type { Assets } from "./assets";
import { HIDDEN_STATE_TEXT, MODE_NAMES, STAT_LABELS, TYPE_COLORS, TYPE_LABELS, esc, multLabel, plural } from "./text";

export type RenderMemory = { picks: Record<number, string>; seen: number[]; hp: Record<number, number> };
export const emptyMemory = (): RenderMemory => ({ picks: {}, seen: [], hp: {} });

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

const SPEED_LABEL = (first: boolean) => (first ? "ataca primeiro" : "ataca depois");

export function renderBattle(input: BattleInput): { html: string; memory: RenderMemory } {
  const { battle: b, assets, prev } = input;
  const memory: RenderMemory = { picks: {}, seen: [...prev.seen], hp: { ...prev.hp } };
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

  // Jogada sugerida
  h += `<section><h2>Jogada sugerida</h2><div class="grid">`;
  for (const p of input.picks) {
    const me = byUid.get(p.attackerUid);
    if ("none" in p) {
      h += `<div class="card"><div class="who">${esc(me?.name ?? "?")}</div><div class="why">Sem golpe de dano disponível.</div></div>`;
      continue;
    }
    const key = `${p.moveName}:${p.targetUid}`;
    const changed = prev.picks[p.attackerUid] !== key;
    memory.picks[p.attackerUid] = key;
    const m = multLabel(p.effectiveness);
    h += `<div class="frame${changed ? " flash" : ""}"><div class="row">${icon(me, "ic bob")}<div><div class="who">${esc(me?.name ?? "?")}</div>`
      + `<div class="move">${esc(p.moveName)}</div><div>em ${esc(p.targetName)}</div></div></div>`
      + `<div class="why"><b>${m.text}</b>, ${Math.round(p.damagePct)}% do HP${p.kos ? ", nocauteia" : ""}, ${SPEED_LABEL(p.actsFirst)}</div></div>`;
  }
  h += `</div></section>`;

  // Inimigos
  h += `<section><h2>Inimigos</h2><div class="grid">`;
  for (const f of b.enemy) {
    const isNew = !prev.seen.includes(f.uid);
    if (isNew) memory.seen.push(f.uid);
    const cmp = input.dex.get(f.uid);
    const yours = input.dexIvs.get(f.uid) ?? [0, 0, 0, 0, 0, 0];
    h += `<div class="card${isNew ? " enter" : ""}"><div class="row">${icon(f)}<div><div class="name">${esc(f.name)}<span class="lv">Nv${f.level}</span></div>`
      + `<div class="types">${f.types.map(typeChip).join("")}</div></div></div>`;
    const meta = [
      showHidden && f.nature !== null ? NATURE_NAMES[f.nature] : null,
      esc(f.abilityName),
      f.teraType !== null ? `Tera ${TYPE_LABELS[f.teraType] ?? "?"}` : null,
    ].filter(Boolean).join(", ");
    h += `<div class="meta">${meta}${showHidden && Number.isFinite(f.hp) ? `, ${f.hp}/${f.maxHp} HP` : ""}</div>${hpBar(f)}`;
    if (showHidden && f.ivs) {
      h += `<div class="ivs">${f.ivs.map((v, i) => `<div class="iv"><div class="bar"><i class="${v >= 28 ? "hi" : v <= 6 ? "lo" : ""}" style="height:${Math.round((v / 31) * 100)}%"></i>`
        + `<em style="bottom:${Math.round(((yours[i] ?? 0) / 31) * 100)}%"></em></div><b class="${v > (yours[i] ?? 0) ? "up" : ""}">${v}</b><span>${STAT_LABELS[i]}</span></div>`).join("")}</div>`;
    }
    if (f.moves.length) h += `<div class="moves">${showHidden ? "Golpes" : "Golpes vistos"}: ${f.moves.map((m) => esc(m.name)).join(", ")}</div>`;
    if (cmp) h += dexBlock(cmp, showHidden);
    h += `</div>`;
  }
  h += `</div></section>`;

  // Efetividade
  const mine = b.player.filter((m) => m.moves.some((mv) => mv.category !== 2 && mv.power > 0));
  if (mine.length) {
    h += `<section><h2>Efetividade dos seus golpes</h2><table><thead><tr><th></th>${b.enemy.map((f) => `<th>${icon(f, "ic sm")}${esc(f.name)}</th>`).join("")}</tr></thead><tbody>`;
    for (const me of mine) {
      me.moves.filter((mv) => mv.category !== 2 && mv.power > 0).forEach((mv, k) => {
        h += `<tr><td>${esc(mv.name)}${k === 0 ? `<span class="u">${esc(me.name)}</span>` : ""}</td>`
          + b.enemy.map((f) => { const m = multLabel(input.effectiveness(f, mv.type, me)); return `<td class="m ${m.cls}">${m.text}</td>`; }).join("") + `</tr>`;
      });
    }
    h += `</tbody></table></section>`;
  }

  // Dano que o time pode levar
  h += `<section><h2>Dano que seu time pode levar</h2><div class="grid">`;
  for (const r of input.risks) {
    const p = byUid.get(r.uid);
    if (!p) continue;
    const typeTxt = r.byType && r.byType.mult >= 2 ? `${TYPE_LABELS[r.byType.type] ?? "?"} ${multLabel(r.byType.mult).text}` : "nenhum acerta ×2";
    const moveTxt = r.byMove ? `${esc(r.byMove.name)} ${multLabel(r.byMove.mult).text}, ${r.byMove.pct}% do HP` : "nenhum golpe visto";
    h += `<div class="card"><div class="row">${icon(p, "ic sm")}<div style="flex:1"><strong>${esc(p.name)}</strong> <span class="meta">${p.hp}/${p.maxHp} HP</span>${hpBar(p)}</div></div>`
      + `<dl class="kv"><dt>Tipos do inimigo</dt><dd class="${r.byType && r.byType.mult >= 2 ? "bad" : ""}">${typeTxt}</dd>`
      + `<dt>Pior golpe</dt><dd class="${r.byMove && r.byMove.pct >= 50 ? "bad" : ""}">${moveTxt}</dd></dl></div>`;
  }
  h += `</div><div class="swap">${input.swap
    ? `Troca possível: ${icon(byUid.get(input.swap.uid), "ic sm")}${esc(input.swap.name)} leva no máximo ${input.swap.worstPct}% do HP.`
    : "Nenhum Pokémon do banco resiste melhor. Fique com o time atual."}</div></section>`;

  return { html: h, memory };
}

function dexBlock(c: DexCompare, showHidden: boolean): string {
  const q = (label: string, value: string, isNew: boolean) => `<div class="q ${isNew ? "new" : "same"}"><small>${label}</small><span>${value}</span></div>`;
  const cells: string[] = [];
  if (showHidden && c.betterIvs) {
    cells.push(q("IVs", c.betterIvs.length ? c.betterIvs.map((x) => `${STAT_LABELS[x.stat]} ${x.theirs}`).join(", ") : "nenhum melhor", c.betterIvs.length > 0));
  }
  if (showHidden && c.nature) {
    const n = NATURE_NAMES[c.nature.id] ?? "?";
    cells.push(q("Natureza", c.nature.isNew ? `${n}, nova` : `${n}, já tem`, c.nature.isNew));
  }
  cells.push(q("Habilidade", c.ability.isNew ? `${esc(c.ability.name)}, nova` : `${esc(c.ability.name)}, já tem`, c.ability.isNew));
  cells.push(q("Passiva", c.passive.unlocked ? "liberada" : `bloqueada, ${c.passive.candies} ${plural(c.passive.candies, "doce", "doces")}`, false));
  const extra = [c.newSpecies ? "espécie nova" : "", c.newShiny ? "shiny novo" : ""].filter(Boolean).join(", ");
  return `<div class="dexcmp"><div class="head"><span>Comparado com a sua Dex${extra ? `: ${extra}` : ""}</span>`
    + `<span class="verdict ${c.worth ? "yes" : "no"}">${c.worth ? "Vale capturar" : "Nada novo"}</span></div><div class="quad">${cells.join("")}</div></div>`;
}
