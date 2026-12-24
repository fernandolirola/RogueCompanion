import { lazy, num, tx } from "../i18n";
import { NATURE_NAMES, natureEffect } from "../constants";
import { BALL_FRAMES, BALL_MULTIPLIERS, BALL_NAMES, catchChance, expectedResult, type CaptureLog } from "../catch";
import type { DexCompare } from "../dex-compare";
import type { AllyHit, CatchCtx, CatchOff, Cover, LookNote, MovePick, Plan, Risk, Stay, SwitchPlay, Threat } from "../recommend";
import { CATCH_TURNS, fallsBefore, pickBall, speedOf } from "../recommend";
import { abilityWarning } from "../ability-warn";
import type { Entry, Flee } from "../lookahead";
import type { BattleSnap, MonSnap } from "../types";
import type { Assets } from "./assets";
import { nextBiomeSection, type NextBiome } from "./sections";
import { RARITY_LABELS, STAGE_LABELS, STAT_LABELS, TERRAIN, TYPE_COLORS, TYPE_LABELS, WEATHER, chanceText, esc, multLabel, pips, plural, turnsText, typeTag } from "./text";

export type RenderMemory = { picks: Record<number, string>; seen: number[]; hp: Record<number, number>; open: number[] };
export const emptyMemory = (): RenderMemory => ({ picks: {}, seen: [], hp: {}, open: [] });

export type BattleInput = {
  battle: BattleSnap;
  picks: MovePick[];
  /** Hora de escolher quem entra: reservas, da melhor para a pior. */
  send?: Entry[];
  risks: Risk[];
  dex: Map<number, DexCompare>;
  dexIvs: Map<number, number[]>;
  hidden: "on" | "off" | "daily";
  assets: Assets;
  effectiveness: (def: MonSnap, type: number, atk: MonSnap) => number;
  prev: RenderMemory;
  catchCtx?: CatchCtx;
  /** Última bola jogada nesta onda: rolagens contra o necessário. */
  capture?: CaptureLog | null;
  /** Inimigos da lista de caça (uids), já sem os comuns de quem se caça só shiny. */
  hunted?: Set<number>;
  nextBiome?: NextBiome[] | null;
  /** Inimigos fortes que tapam buracos do time: uid -> motivo curto. */
  teamFit?: Map<number, string>;
  threats?: Threat[];
  /** Dupla: inimigos que não podem cair (o que fica para a bola). */
  keep?: Set<number>;
  /** Fugir salva mais do time do que ficar. */
  flee?: Flee | null;
  /** Na pergunta de troca antes da luta: true se vale trocar, false se é melhor ficar. */
  opening?: boolean;
  /** Captura que o painel desistiu de sugerir, porque o risco de perder alguém é maior. */
  catchOff?: CatchOff | null;
};

const DRAWBACK = lazy({ charge: ["⏳", "Carrega um turno antes"], delay: ["⏳", "Acerta dois turnos depois"], recharge: ["💤", "Precisa recarregar depois"], selfKo: ["💀", "Você desmaia ao usar"], selfDrop: ["▼", "Baixa seus atributos"], recoil: ["↩", "Você leva dano de volta"] } as const);
function planLine(p: Plan | undefined): string {
  return p ? `<div class="plan" title="${esc(p.tip)}">${p.kind === "heal" ? "✚" : p.kind === "boost" ? "▲" : "◎"} <b>${esc(p.moveName)}</b> ${esc(p.text)}</div>` : "";
}
/** A simulação à frente trocou a jogada: o que ela substituiu e como cada uma termina. */
const lookLine = (l: LookNote | undefined): string => (l ? `<div class="alt" title="${esc(`${tx`Joguei esta luta ${l.games} vezes a partir daqui com cada opção`}\n${tx`Derruba o inimigo: ${Math.round(l.ko * 100)}%, contra ${Math.round(l.nowKo * 100)}% com ${l.aim ? tx`${l.instead} em ${l.aim}` : l.instead}`}\n${tx`HP do time que sobra: ${Math.round(l.team * 100)}%, contra ${Math.round(l.nowTeam * 100)}%`}`)}">${l.aim ? tx`Melhor aqui do que em <b>${esc(l.aim)}</b>, na simulação` : tx`Termina melhor que <b>${esc(l.instead)}</b> na simulação`}</div>` : "");
/** Vai cair antes de atacar e trocar não compensa. */
const stayLine = (s: Stay | undefined): string => (s ? `<div class="alt" title="${esc(tx`Joguei esta luta com cada troca possível e nenhuma termina melhor: quem entra agora leva o golpe, e depois da queda entra sem apanhar`)}">${tx`Trocar agora custa mais HP. Depois mande <b>${esc(s.send)}</b>`}</div>` : "");
/** Segundo golpe no mesmo alvo, em dupla. */
const coverLine = (c: Cover | undefined): string => (c ? `<div class="alt" title="${esc(tx`${c.by} age antes. Se o alvo cair, o jogo passa este golpe para ${c.into}`)}">${tx`Se ${esc(c.by)} já derrubar, acerta <b>${esc(c.into)}</b> (até ${c.pct}%)`}</div>` : "");
/** Golpe em área que também pega o parceiro. */
const allyText = (a: AllyHit): string => tx`⚠ Também acerta ${a.name}: ${a.ko >= 0.05 ? tx`${Math.round(a.ko * 100)}% de derrubar` : tx`até ${a.pct}%`}`;
const allyLine = (a: AllyHit | undefined): string => (a ? `<div class="alt ally" title="${esc(tx`O golpe acerta todos em volta, inclusive ${a.name}`)}">${esc(allyText(a))}</div>` : "");
const FIELD_TAGS: Record<string, [string, string]> = {
  TRICK_ROOM: ["🔀", "Trick Room"], REFLECT: ["🛡", "Reflect"], LIGHT_SCREEN: ["✨", "Light Screen"], AURORA_VEIL: ["❄", "Aurora Veil"],
  TAILWIND: ["🌬", "Tailwind"], SAFEGUARD: ["✚", "Safeguard"], MIST: ["🌫", "Mist"], GRAVITY: ["⬇", "Gravity"],
};
const STATUS = lazy(["", "Envenenado", "Tóxico", "Paralisado", "Dormindo", "Congelado", "Queimado"]);

/** Raridade no bioma: pontos acesos de 1 a 5 (chefes usam a cor de alerta). */
function rarity(t: number | null | undefined, pct: number | null | undefined): string {
  if (t == null || !RARITY_LABELS[t]) return "";
  const lit = (t % 5) + 1 + (t >= 5 ? 1 : 0);
  const p = pct == null ? "" : pct >= 10 ? `${Math.round(pct)}%` : `${num(pct.toFixed(1))}%`;
  const title = p ? `\n${tx`${p} por encontro neste bioma`}` : "";
  return `<span class="rar r${t}" title="${RARITY_LABELS[t]}${title}">${pips(lit)}${p ? `<b>${p}</b>` : ""}</span>`;
}

/** Última bola: cada rolagem do jogo contra o que precisava. Rolagem e limite em % para ler rápido; números exatos na dica. */
export function captureSection(l: CaptureLog | null, assets: Assets): string {
  if (!l) return "";
  const p = (v: number, of: number) => Math.round((v / of) * 100);
  const ball = assets.item(BALL_FRAMES[l.ball] ?? "pb");
  const head = `${ball ? `<img src="${ball}" alt="${BALL_NAMES[l.ball] ?? ""}">` : `${BALL_NAMES[l.ball] ?? "?"} `}<b>${esc(l.name)}</b> <span class="cap-p" title="${tx("Chance calculada na hora do lançamento")}">${chanceText(l.math.sure ? 1 : l.chance)}</span>`;
  const crit = l.critRoll !== null && l.critRoll < l.math.critNeed;
  const chips: string[] = [];
  if (!l.math.sure && l.critRoll !== null) {
    chips.push(`<span class="roll${crit ? " ok" : ""}" tabindex="0" title="${tx`Captura crítica: tirou ${l.critRoll} de 256, precisava menos de ${l.math.critNeed} (${p(l.math.critNeed, 256)}%). Crítica pede só 1 balanço`}">${tx`Crít ${crit ? "✓" : "✕"}`}</span>`);
  }
  l.shakes.forEach((r, i) => {
    const ok = r < l.math.shakeNeed;
    chips.push(`<span class="roll${ok ? " ok" : " no"}" tabindex="0" title="${tx`Balanço ${i + 1}: tirou ${r} de 65536, precisava menos de ${l.math.shakeNeed}`}">${tx`${i + 1}º`} ${p(r, 65536)}${ok ? "<" : "≥"}${p(l.math.shakeNeed, 65536)}</span>`);
  });
  const exp = expectedResult(l);
  const res = l.result ?? exp;
  const failAt = l.shakes.findIndex((r) => r >= l.math.shakeNeed);
  const verdict = res === "caught" ? `<b class="cap-ok">${tx("Capturou")}</b>` : res === "failed" ? `<b class="cap-no">${failAt >= 0 ? tx`Escapou no ${failAt + 1}º` : tx("Escapou")}</b>` : `<b>…</b>`;
  const mismatch = l.result && exp && l.result !== exp
    ? `<span class="roll no" tabindex="0" title="${tx`As rolagens apontam ${exp === "caught" ? tx("captura") : tx("fuga")}, mas o jogo deu ${l.result === "caught" ? tx("captura") : tx("fuga")}: a conta do jogo mudou${l.shiny ? ` ${tx("(shiny tem bônus de evento que o painel não lê)")}` : ""}`}">⚠</span>` : "";
  const need = l.math.sure ? "" : `<small class="meta" title="${tx`Precisa de ${crit ? tx("1 balanço") : tx("3 balanços")} abaixo de ${p(l.math.shakeNeed, 65536)}%`}">${crit ? "1" : "3"}× &lt;${p(l.math.shakeNeed, 65536)}%</small>`;
  return `<section><div class="card capl"><div class="cap-h">${head}${verdict}${mismatch}</div><div class="rolls">${chips.join("")}${need}</div></div></section>`;
}

export function renderBattle(input: BattleInput): { html: string; memory: RenderMemory; mini: string } {
  const { battle: b, assets, prev } = input;
  const memory: RenderMemory = { picks: {}, seen: [...prev.seen], hp: { ...prev.hp }, open: [...prev.open] };
  const showHidden = input.hidden === "on";
  const byUid = new Map([...b.player, ...b.enemy, ...b.bench].map((m) => [m.uid, m]));

  const icon = (m: MonSnap | undefined, cls = "ic") => {
    const u = m ? assets.icon(m.iconKey, m.iconFrame) : "";
    return u ? `<img class="${cls}" src="${u}" alt="">` : "";
  };
  const typeChip = (t: number) => typeTag(assets, t, "tbadge");
  const hpBar = (m: MonSnap, boss?: MonSnap["boss"], pv?: [number, number]) => {
    const to = Math.round(m.hpFraction * 100);
    const from = prev.hp[m.uid] ?? to;
    memory.hp[m.uid] = to;
    // Jogada sugerida na barra do alvo: vermelho = dano garantido, listrado = o que depende da rolagem.
    const lo = pv ? Math.min(to, pv[0]) : 0, hi = pv ? Math.min(to, pv[1]) : 0;
    const tip = pv ? tx`A jogada sugerida tira ${pv[0] === pv[1] ? pv[1] : tx`${pv[0]} a ${pv[1]}`}%` : "";
    const ghost = hi > 0 ? `<i class="pv sure" style="left:${to - lo}%;width:${lo}%" title="${tip}"></i><i class="pv" style="left:${to - hi}%;width:${hi - lo}%" title="${tip}"></i>` : "";
    const color = to > 50 ? "var(--good)" : to > 20 ? "var(--meh)" : "var(--bad)";
    const ticks = boss && boss.segments > 1 ? Array.from({ length: boss.segments - 1 }, (_, k) => `<b class="tick" style="left:${Math.round(((k + 1) / boss.segments) * 100)}%"></b>`).join("") : "";
    return `<div class="hp" role="img" aria-label="${tx`${to}% de HP`}"><i data-to="${to}" style="width:${from}%;background:${color}"></i>${ghost}${ticks}</div>`;
  };

  const shinies = b.enemy.filter((f) => f.shiny);
  const hunted = b.enemy.filter((f) => input.hunted?.has(f.uid));
  let banners = shinies.length ? `<div class="alert shiny" role="alert">✦ Shiny: ${shinies.map((f) => esc(f.name)).join(", ")}</div>` : "";
  if (hunted.length) banners += `<div class="alert hunt" role="alert">${tx`Da sua lista de caça: ${hunted.map((f) => esc(f.name)).join(", ")}`}</div>`;
  let h = banners + captureSection(input.capture ?? null, assets) + nextBiomeSection(input.nextBiome);
  // Seções de consulta ficam recolhidas; o estado aberto sobrevive ao redesenho (uids negativos).
  const fold = (id: number, title: string, body: string) => body
    ? `<details class="more fold" data-uid="${id}"${prev.open.includes(id) ? " open" : ""}><summary>${title}</summary>${body}</details>` : "";

  const wx = WEATHER[b.weather ?? 0], tr = TERRAIN[b.terrain ?? 0];
  const ft = b.fieldTurns;
  const left = (n: number | undefined) => (n && n > 0 ? ` ${n}t` : "");
  const env = [[wx, ft?.weather], [tr, ft?.terrain]].filter(([x]) => x).map(([x, n]) => {
    const [ic, name] = x as [string, string];
    return `<span class="env" title="${name}${n ? `: ${n} ${plural(n as number, tx("turno"), tx("turnos"))}` : ""}">${ic} ${name}${left(n as number)}</span>`;
  }).join("") + (ft?.tags ?? []).filter((t) => FIELD_TAGS[t.tag]).map((t) => {
    const [ic, name] = FIELD_TAGS[t.tag];
    const who = t.side === 1 ? tx("seu lado") : t.side === 2 ? tx("lado inimigo") : tx("campo todo");
    return `<span class="env${t.side === 2 ? " foe" : ""}" title="${name}, ${who}${t.turns ? `: ${t.turns} ${plural(t.turns, tx("turno"), tx("turnos"))}` : ""}">${ic}${left(t.turns)}</span>`;
  }).join("");
  const tl = b.trainerLeft;
  const trainerBalls = tl && tl.total > 1 ? `<span class="tballs" title="${tx`Pokémon do treinador: ${tl.alive} de ${tl.total} de pé`}">${pips(tl.alive, tl.total)}</span>` : "";
  if (env || trainerBalls) h += `<div class="envbar">${env}${trainerBalls}</div>`;
  // Cada jogada vai para a janela do inimigo que ela mira; sem alvo, fica acima das janelas.
  const answers = new Map<number, string[]>();
  const loose: string[] = [];
  const put = (target: number | null, html: string) => { if (target == null || !b.enemy.some((f) => f.uid === target)) loose.push(html); else answers.set(target, [...(answers.get(target) ?? []), html]); };
  // Plano só onde a luta importa: chefe, treinador ou inimigo que vale capturar.
  const worthUids = new Set(b.enemy.filter((f) => input.hunted?.has(f.uid) || input.teamFit?.has(f.uid) || (input.dex.get(f.uid)?.reasons.length ?? 0) > 0).map((f) => f.uid));
  const fightMatters = !!b.trainerLeft || b.enemy.some((f) => f.boss) || worthUids.size > 0;
  const span = (r: [number, number]) => (r[0] === r[1] ? `${r[1]}` : tx`${r[0]} a ${r[1]}`);
  const pctTxt = (r: [number, number]) => `${span(r)}%`;
  // Modo compacto: uma linha por jogada.
  const minis: string[] = [];
  const mini = (mon: MonSnap | undefined, who: string, move: string, kind: string, end: string, tip: string) =>
    minis.push(`<div class="mini-p ${kind}" title="${esc(tip)}">${icon(mon)}<div class="mini-t"><small>${esc(who)}</small><span class="move">${esc(move)}</span></div><b class="mini-e">${end}</b></div>`);
  const hitTxt = (h: number) => (h < 0.995 ? ` · <span class="acc" title="${tx("Chance de acertar")}">${Math.round(h * 100)}% 🎯</span>` : "");

  /** Cartão de troca (vence a corrida ou segura o golpe); o ataque vira a linha de alternativa. */
  const switchCard = (me: MonSnap, sw: SwitchPlay, alt: string, flash: boolean, look?: LookNote): string => {
    const to = byUid.get(sw.uid);
    const hpTo = Math.round((to?.hpFraction ?? 1) * 100);
    const turns = Math.max(1, Math.round(sw.turns));
    const why = sw.kind === "sim" && look
      ? `<b class="lead">${tx`Sobra ${Math.round(look.team * 100)}% do HP do time`}</b>${tx`, contra ${Math.round(look.nowTeam * 100)}% com ${esc(look.instead)}`}<small>${tx`Entra levando até ${sw.takes}%`}</small>`
      : sw.kind === "race"
      ? `<b class="lead">${tx`${Math.round(sw.win * 100)}% de vencer`}</b>${tx`, contra ${Math.round(sw.nowWin * 100)}% ficando`}<small>${tx`${esc(sw.moveName ?? "?")} derruba em ${turnsText(turns)}`}</small>`
      : `<b class="lead">${tx`Leva até ${sw.takes}%`}</b><small>${tx`${esc(me.name)} levaria ${sw.mineTakes}%`}</small>`;
    const tip = sw.kind === "sim" && look
      ? `${tx`Joguei esta luta ${look.games} vezes a partir daqui com cada opção`}\n${tx`Derruba o inimigo: ${Math.round(look.ko * 100)}%, contra ${Math.round(look.nowKo * 100)}% com ${look.instead}`}`
      : sw.kind === "race"
      ? `${tx`${me.name} perde a corrida (${Math.round(sw.nowWin * 100)}%)`}\n${tx`${sw.name} entra levando até ${sw.takes}%`}\n${tx`${sw.moveName}: ${turnsText(sw.turns)}, ${Math.round(sw.win * 100)}% de vencer`}`
      : `${tx`${me.name} pode cair neste turno`}\n${tx`${sw.name} leva até ${sw.takes}% (${me.name}: ${sw.mineTakes}%)`}`;
    mini(to, tx`${me.name} sai, entra`, sw.name, "sw", sw.kind === "race" ? `${Math.round(sw.win * 100)}%` : `−${sw.takes}%`, tip);
    return `<div class="ans pick swapc${flash ? " flash" : ""}" title="${esc(tip)}" tabindex="0"><div class="pk">${icon(to, "ic bob")}<div class="who">${tx`${esc(me.name)} sai, entra`}</div>`
      + `<div class="move">${esc(sw.name)}</div><span class="mult swp" aria-hidden="true">⇄</span></div>`
      + `<div class="hp2" role="img" aria-label="${tx`${esc(sw.name)} leva até ${sw.takes}%`}"><i class="keep" style="width:${Math.max(0, hpTo - sw.takes)}%"></i><i class="hit" style="width:${Math.min(sw.takes, hpTo)}%"></i></div>`
      + `<div class="say">${why}</div>${alt ? `<div class="alt">${alt}</div>` : ""}</div>`;
  };

  /** Golpe de status que rende bem mais que atacar: vira a jogada, e o ataque fica como alternativa. */
  const planCard = (me: MonSnap, p: Plan, foe: string, alt: string, flash: boolean, look?: LookNote): string => {
    const odds = p.win !== undefined && p.nowWin !== undefined && Math.round(p.win * 100) > Math.round(p.nowWin * 100) ? tx`: ${Math.round(p.win * 100)}% de vencer, contra ${Math.round(p.nowWin * 100)}%` : "";
    mini(me, foe ? `${me.name} → ${foe}` : me.name, p.moveName, "", esc(p.effect ?? p.text), p.tip);
    return `<div class="ans pick planc${flash ? " flash" : ""}" title="${esc(p.tip)}" tabindex="0"><div class="pk">${icon(me, "ic bob")}<div class="who">${esc(me.name)}${foe ? ` → ${esc(foe)}` : ""}</div>`
      + `<div class="move">${esc(p.moveName)}</div><span class="mult cap" aria-hidden="true">${p.kind === "heal" ? "✚" : p.kind === "boost" ? "▲" : "◎"}</span></div>`
      + `<div class="say"><b class="lead">${esc(p.effect ?? p.text)}</b>${p.next ? `<small>${tx`Depois, ${esc(p.next)}${odds}`}</small>` : ""}</div>${lookLine(look)}${look ? "" : alt ? `<div class="alt">${alt}</div>` : ""}</div>`;
  };

  /** Quem mandar quando alguém cai ou sai com U-turn. */
  const sendCard = (list: Entry[]): string => {
    const [top, ...rest] = list, to = byUid.get(top.uid);
    if (!to) return "";
    const odds = (e: Entry) => tx`${Math.round(e.ko * 100)}% de derrubar o inimigo`, tip = list.map((e) => `${byUid.get(e.uid)?.name}: ${odds(e)}`).join("\n");
    const who = input.opening === undefined ? tx("Mande") : input.opening ? tx("Troque antes da luta") : tx("Fique com");
    mini(to, who, to.name, "sw", `${Math.round(top.ko * 100)}%`, tip);
    return `<div class="ans pick swapc" title="${esc(tip)}" tabindex="0"><div class="pk">${icon(to, "ic bob")}<div class="who">${who}</div><div class="move">${esc(to.name)}</div>${input.opening === false ? "" : `<span class="mult swp" aria-hidden="true">⇄</span>`}</div>`
      + `<div class="say"><b class="lead">${odds(top)}</b><small>${input.opening ? `${tx("De graça: não gasta turno")}. ` : ""}${tx`Sobra ${Math.round(top.team * 100)}% do HP do time`}</small></div>`
      + (rest[0] ? `<div class="alt">${tx("Ou")} <b>${esc(byUid.get(rest[0].uid)?.name ?? "?")}</b> ${Math.round(rest[0].ko * 100)}%</div>` : "") + `</div>`;
  };

  // Prévia na barra de HP do inimigo: o que a jogada sugerida tira dele (faixa da rolagem).
  const preview = new Map<number, [number, number]>();
  /** Inimigos que caem antes de agir neste turno: não há golpe deles para aguentar. */
  const fallsFirst = new Set<number>();
  const fleeCard = (f: Flee): string => {
    const me = b.player[0], tip = `${tx`Sobra ${Math.round(f.team * 100)}% do HP do time fugindo e ${Math.round(f.nowTeam * 100)}% lutando.`}\n${tx`Cada tentativa que falha soma ${b.enemy.some((x) => x.boss) ? 2 : 10} pontos à chance da próxima. Fugir não dá experiência nem recompensa.`}`;
    mini(me, tx("Melhor"), tx("Fugir"), "sw", `${f.chance}%`, tip);
    return `<div class="ans pick swapc" title="${esc(tip)}" tabindex="0"><div class="pk">${icon(me, "ic bob")}<div class="who">${tx("Melhor")}</div><div class="move">${tx("Fugir")}</div><span class="mult swp">${f.chance}%</span></div>`
      + `<div class="say"><b class="lead">${tx`${f.chance}% de conseguir agora`}</b><small>${tx`Ficando, você vence ${Math.round(f.ko * 100)}% das vezes. Se falhar, tente de novo`}</small></div></div>`;
  };
  const card = input.send?.length ? sendCard(input.send) : input.flee ? fleeCard(input.flee) : "";
  if (card) put(null, card);
  for (const p of card ? [] : input.picks) {
    const me = byUid.get(p.attackerUid);
    if ("catchStep" in p) {
      const c = p.catchStep;
      const ballName = c.ball != null ? `${BALL_NAMES[c.ball] ?? "?"} Ball` : tx("Bola");
      const label = c.step === "ball" ? ballName : c.step === "hold" ? tx("Espere") : c.step === "switch" ? `⇄ ${c.switchTo?.name ?? "?"}` : c.moveName ?? "?";
      const ballImg = c.ball != null ? assets.item(BALL_FRAMES[c.ball] ?? "pb") : "";
      const planTxt = c.planPct != null ? chanceText(c.planPct) : c.ballPct != null ? chanceText(c.ballPct) : "";
      const leave = c.leave ? tx`sobra ${pctTxt(c.leave)}` : "";
      // Uma frase com o que a jogada faz e, embaixo, o que vem depois.
      const say = c.step === "hold" ? `<b>${tx("Espere")}</b> ${tx("ou use um golpe sem dano")}`
        : c.step === "ball" ? (c.ballPct != null ? `<b class="lead">${tx`🎯 ${chanceText(c.ballPct)} por bola`}</b>` : "")
        : `<b class="lead">${tx("Prepara a captura")}</b>${leave ? `: ${leave}` : ""}`;
      const next = [
        c.step === "ball" && c.planPct != null && c.ballPct != null && Math.round(c.planPct * 100) > Math.round(c.ballPct * 100) ? tx`${planTxt} de pegar em até ${c.throws ?? CATCH_TURNS} bolas` : "",
        c.step === "switch" && c.moveName ? tx`Depois, ${c.moveName}` : "",
        c.step !== "ball" && c.step !== "hold" && planTxt ? tx`🎯 ${c.ball != null ? `${BALL_NAMES[c.ball] ?? "?"} Ball` : tx("Bola")}: ${planTxt} no plano` : "",
        c.koChance > 0 ? tx`⚠ ${Math.round(c.koChance * 100)}% de nocautear` : "",
        c.ally ? allyText(c.ally) : "",
        c.risk && c.risk >= 0.1 ? tx`⚠ ${Math.round(c.risk * 100)}% de ${c.switchTo?.name ?? me?.name ?? tx("você")} cair antes` : c.danger ? tx("⚠ Você pode cair neste turno") : "",
      ].filter(Boolean).join(" · ");
      if (c.step === "weaken" && c.leave) { const cur = Math.round((byUid.get(c.targetUid)?.hpFraction ?? 1) * 100); preview.set(c.targetUid, [Math.max(0, cur - c.leave[1]), Math.max(0, cur - c.leave[0])]); }
      const who = c.step === "switch" ? byUid.get(c.switchTo?.uid ?? -1) ?? me : me;
      const badge = c.step === "ball" && ballImg ? `<img class="ballc" src="${ballImg}" alt="">` : c.step === "ball" ? "●" : c.step === "status" ? "Zz" : c.step === "hold" ? "…" : c.step === "switch" ? "⇄" : "";
      const whoTxt = c.step === "switch" ? tx`${me?.name ?? "?"} sai, entra` : `${who?.name ?? "?"} → ${c.targetName}`;
      const big = c.step === "switch" ? c.switchTo?.name ?? "?" : label;
      if (c.step !== "hold") mini(who, whoTxt, big, "cat", planTxt ? `🎯 ${planTxt}` : "", c.tip);
      put(c.targetUid, `<div class="ans pick catchc" title="${esc(c.tip + (c.danger ? tx(". Cuidado: você pode cair neste turno") : ""))}" tabindex="0"><div class="pk">${icon(who, "ic bob")}<div class="who">${esc(whoTxt)}</div>`
        + `<div class="move">${esc(big)}</div>${badge ? `<span class="mult cap" aria-hidden="true">${badge}</span>` : ""}</div>`
        + `<div class="say">${say}${next ? `<small${c.koChance > 0 || c.danger || (c.risk ?? 0) >= 0.1 || c.ally ? ' class="warn"' : ""}>${esc(next)}</small>` : ""}</div>` + `</div>`);
      continue;
    }
    const sw = p.switch;
    if ("none" in p) {
      if (sw && me && sw.kind !== "faster") { put(null, switchCard(me, sw, "", false, p.look)); continue; }
      if (p.plan?.main && me) { put(null, planCard(me, p.plan, "", "", false, p.look)); continue; }
      put(null, `<div class="ans"><div class="who">${esc(me?.name ?? "?")}</div><div class="why">${tx("Sem golpe de dano.")}</div>${fightMatters ? planLine(p.plan) : ""}</div>`);
      continue;
    }
    const target = byUid.get(p.targetUid);
    const v = p.verdict;
    const key = `${p.moveName}:${p.targetUid}:${sw && sw.kind !== "faster" ? sw.uid : ""}${p.plan?.main ? `:${p.plan.moveName}` : ""}`;
    const changed = prev.picks[p.attackerUid] !== key;
    memory.picks[p.attackerUid] = key;
    const m = multLabel(p.effectiveness);
    const koTip = v.koNow === "maybe" ? tx`${Math.round(v.koRoll * 100)}% de nocautear pela rolagem` : "";
    const verdict = v.koNow === "always" ? `<b class="ko">KO</b>` : v.koNow === "maybe" ? `<b class="ko maybe" title="${koTip}">${Math.round(v.koRoll * 100)}% KO</b>` : "";
    const dmgTxt = v.koNow === "always" ? "" : pctTxt(v.range);
    // Entre trocar e preparar, vale quem vence mais.
    const planFirst = !!p.plan?.main && !(sw && sw.kind === "sim") && !(sw && sw.kind !== "faster" && sw.win > (p.plan.win ?? v.win));
    if (target && !planFirst && !p.spent) preview.set(target.uid, v.range);
    if (planFirst && me) {
      put(p.targetUid, planCard(me, p.plan!, p.plan!.kind === "status" ? p.targetName : "", v.range[1] > 0 ? `${tx("Ou")} <b>${esc(p.moveName)}</b> ${dmgTxt}${verdict ? ` ${verdict}` : ""}` : "", changed, p.look));
      continue;
    }
    if (p.spent) {
      // O parceiro derruba o alvo antes: o jogo manda este golpe para o outro inimigo, ou para ninguém.
      const why = tx`${p.spent.by} deve derrubar ${p.targetName} antes`;
      mini(me, me?.name ?? "?", tx("Golpe livre"), "", esc(why), why);
      put(null, `<div class="ans pick${changed ? " flash" : ""}"><div class="pk">${icon(me, "ic bob")}<div class="who">${esc(me?.name ?? "?")}</div><div class="move">${tx("Golpe livre")}</div></div>`
        + `<div class="say">${esc(why)}${p.spent.into ? `<small class="warn">${tx`⚠ ${esc(p.moveName)} iria para ${esc(p.spent.into)} e poderia derrubá-lo`}</small>` : ""}</div></div>`);
      continue;
    }
    if (sw && me && sw.kind !== "faster") {
      put(p.targetUid, switchCard(me, sw, v.range[1] > 0 ? `${tx("Ou")} <b>${esc(p.moveName)}</b> ${dmgTxt}${verdict ? ` ${verdict}` : ""}` : "", changed, p.look));
      continue;
    }
    if (p.actsFirst && v.koNow === "always" && v.hit >= 0.995 && !v.lost && !v.para) fallsFirst.add(p.targetUid);
    const mine = v.mine ? span(v.mine) : null;
    const one = (n: string) => (n === "1" ? tx("agora") : tx`em ${n}`);
    const inTurns = (n: string) => (n === "1" ? tx("agora") : tx`em ${n} turnos`);
    const est = v.theirsEstimated ? "~" : "";
    const estTip = v.theirsEstimated ? tx("Nem todos os golpes dele foram vistos: conta também um STAB de 80 de poder") : tx("Pior golpe visto");
    // "turnos" aparece uma vez na frase: aqui só quando a parte dele não disse.
    const said = !v.koNow && mine !== null && mine !== "1";
    const theirs = v.theirs === null ? "" : tx`você em ${est}${v.theirs}${said ? "" : ` ${plural(v.theirs, tx("turno"), tx("turnos"))}`}`;
    const raceTip = [v.race ? tx`${Math.round(v.win * 100)}% de derrubar antes de cair` : "", mine ? tx`Seus golpes até o nocaute: ${mine}` : "", v.theirs === null ? "" : tx`Golpes dele até você cair: ${est}${v.theirs}. ${estTip}`].filter(Boolean).join("\n");
    const falls = v.koNow === "always" ? `<b class="ko" title="${tx("Nocaute garantido se acertar")}">KO</b> ${tx("neste turno")}` : v.koNow === "maybe" ? `<b class="ko maybe" title="${koTip}">${tx`${Math.round(v.koRoll * 100)}% de KO`}</b> ${tx("agora")}` : mine ? tx`ele cai ${inTurns(mine)}` : tx("sem nocaute");
    const RACE = { win: ["✓", tx("Você vence")], lose: ["✕", tx("Você perde")], close: ["≈", tx("Disputado")] } as const;
    const early = fallsBefore(p);
    const say = v.shieldAt !== null
      ? `<b>🛡 ${mine === "1" ? tx("Quebra o escudo agora") : tx`Quebra o escudo ${mine ? inTurns(mine) : tx("em ? turnos")}`}</b>${theirs ? `, ${theirs}` : ""}`
      : v.race ? `<b class="race ${v.race}">${RACE[v.race][0]} ${RACE[v.race][1]}:</b> ${early ? tx("cai antes de atacar") : `${falls}${theirs && v.koNow !== "always" ? `, ${theirs}` : ""}`}`
      : `${v.koNow ? falls : falls[0].toUpperCase() + falls.slice(1)}${theirs && v.koNow !== "always" ? `, ${theirs}` : ""}`;
    // Uma linha extra no máximo: plano, troca mais rápida ou PP; o resto vai na dica do cartão.
    const lostN = Math.max(1, Math.round(v.lost));
    const extras: string[] = [];
    if (p.tera) extras.push(`<div class="plan tera" title="${esc(tx`Terastalizar em ${TYPE_LABELS[p.tera.type] ?? "?"} e usar ${p.tera.moveName} em ${p.tera.targetName}: ${Math.round(p.tera.win * 100)}% de vencer, contra ${Math.round(p.tera.nowWin * 100)}% sem. Uma Tera por bioma`)}">✦ <b>Tera ${esc(TYPE_LABELS[p.tera.type] ?? "?")}</b> ${Math.round(p.tera.nowWin * 100)}% → ${Math.round(p.tera.win * 100)}%</div>`);
    if (fightMatters && p.plan) extras.push(planLine(p.plan));
    if (sw && sw.kind === "faster") extras.push(`<div class="alt power" title="${esc(`${tx`Trocar para ${sw.name}`}\n${tx`${sw.moveName}: ${turnsText(sw.turns)} contando a troca, contra ${Number.isFinite(sw.now) ? turnsText(sw.now) : tx("sem nocaute")} agora`}\n${tx`Custa ${sw.lost}% do HP de ${sw.name}, contra ${sw.nowLost}% de ${me?.name ?? tx("quem está em campo")}`}`)}">⇄ <b>${esc(sw.name)}</b> ${Math.max(1, Math.round(sw.turns))}t vs ${Number.isFinite(sw.now) ? `${Math.max(1, Math.round(sw.now))}t` : "∞"}${sw.lost < sw.nowLost ? ` · −${sw.lost}% vs −${sw.nowLost}%` : ""}</div>`);
    if (p.ppLeft !== undefined && p.ppLeft <= 3) extras.push(`<div class="alt"><span class="pp" title="${tx`PP restantes${p.alt ? tx`. Depois: ${esc(p.alt.moveName)} ${p.alt.damagePct}%` : ""}`}">⚠ PP ${p.ppLeft}</span></div>`);
    const spdTip = `${p.actsFirst ? tx("Você ataca primeiro") : tx("Você ataca depois")}${me && target ? ` ${tx`· Vel. ${speedOf(me, b)} vs ~${speedOf(target, b)}${b.trickRoom ? " (Trick Room)" : ""}`}` : ""}${p.variable && !showHidden ? `
${tx("Poder variável, estimado")}` : ""}`;
    mini(me, `${me?.name ?? "?"} → ${p.targetName}`, p.moveName, v.race ?? "", early ? `✕ ${tx("cai antes")}` : v.koNow === "always" ? "KO" : v.koNow === "maybe" ? `${Math.round(v.koRoll * 100)}% KO` : `${v.race ? `${RACE[v.race][0]} ` : ""}${mine ? one(mine) : ""}`, raceTip);
    put(p.targetUid, `<div class="ans pick${changed ? " flash" : ""}"><div class="pk">${icon(me, "ic bob")}<div class="who">${esc(me?.name ?? "?")} → ${esc(p.targetName)}${abilityWarning(target) ? ` <span class="abw" tabindex="0" title="${esc(`${target!.abilityName}: ${abilityWarning(target)}`)}">⚠</span>` : ""}</div>`
      + `<div class="move">${esc(p.moveName)}${p.hits ? `<small class="mk" title="${tx`${num(Math.round(p.hits * 10) / 10)} acertos em média, já somados no dano`}">${tx`${Number.isInteger(p.hits) ? "" : "~"}${Math.round(p.hits)} golpes`}</small>` : ""}${p.drawback ? `<small class="mk" title="${DRAWBACK[p.drawback][1]}">${DRAWBACK[p.drawback][0]}</small>` : ""}</div>${p.effectiveness === 1 ? "" : `<span class="mult ${m.cls}">${m.text}</span>`}</div>`
      + `<div class="say"><span tabindex="0" title="${esc(raceTip)}">${say}</span>${v.shieldAt !== null && v.allHits ? ` <span title="${tx("Golpes até o nocaute, escudo por escudo")}">${tx`(KO em ~${v.allHits})`}</span>` : ""}<small><span class="spd" tabindex="0" title="${esc(spdTip)}" aria-label="${p.actsFirst ? tx("ataca primeiro") : tx("ataca depois")}">${p.actsFirst ? tx("⚡ Age antes") : tx("🐢 Age depois")}</span>${v.range[1] > 0 && dmgTxt ? ` ${tx`· tira ${dmgTxt}`}` : ""}${hitTxt(v.hit)}${p.variable && !showHidden ? " ~" : ""}${v.lost ? ` <b class="slp" tabindex="0" title="${esc(tx`${me?.name ?? "?"} ${me?.statusEffect === 5 ? tx("está congelado") : tx("está dormindo")}: perde ~${turnsText(lostN)} antes de agir${showHidden ? "" : ` ${tx("(média; o contador do jogo é escondido)")}`}. A corrida já conta isso`)}">${me?.statusEffect === 5 ? "❄" : "💤"} ${lostN}t</b>` : ""}${v.para ? ` <b class="slp" tabindex="0" title="${tx("Paralisado: perde 1 turno em 4. A corrida já conta isso")}">⚡¼</b>` : ""}</small></div>`
      + allyLine(p.ally) + coverLine(p.cover) + (lookLine(p.look) || stayLine(p.stay) || (extras[0] ?? "")) + `</div>`);
  }

  const later = b.enemy.some((f) => f.catchLater);
  h += `<section class="dossier">${loose.length ? `<div class="loose">${loose.join("")}</div>` : ""}`
    + (later ? `<p class="foes-note">${tx("Bola só quando sobrar um inimigo.")}</p>` : "")
    + `<div class="foes">`;
  for (const f of b.enemy) {
    const isNew = !prev.seen.includes(f.uid);
    if (isNew) memory.seen.push(f.uid);
    const cmp = input.dex.get(f.uid);
    const yours = input.dexIvs.get(f.uid) ?? [0, 0, 0, 0, 0, 0];
    const canCatch = f.catchable !== false || !!f.catchLater || !!f.shieldUp;
    const fit = input.teamFit?.get(f.uid);
    const reasons = [...(input.hunted?.has(f.uid) ? [tx("Na sua lista de caça")] : []), ...(fit ? [fit] : []), ...(cmp?.reasons ?? [])];
    const worth = reasons.length > 0;
    // Selo curto ao lado do nome: o motivo aparece logo abaixo, no bloco de captura.
    // Os dois valem captura, mas só um fica para a bola: o outro é o que se derruba.
    const kept = input.keep?.size ? [...input.keep].map((u) => byUid.get(u)).find(Boolean) : undefined;
    const dropped = !!kept && kept.uid !== f.uid && !input.keep!.has(f.uid);
    const off = input.catchOff && b.enemy.length === 1 ? input.catchOff : null;
    const verdictText = off ? tx("Captura arriscada") : dropped ? tx("Derrubar") : f.shieldUp ? tx("Quebre o escudo") : f.catchLater ? tx("Capturar depois") : tx("Vale capturar");
    const why = reasons.map((r) => r.split(" | ").join(": ")).join(". ");
    const verdictTip = off ? tx`${chanceText(off.p)} de pegar, ${chanceText(off.risk)} de perder quem captura. Melhor vencer a luta.` : dropped ? tx`Só um pode ser capturado: fica ${kept!.name}${why ? `\n${tx`Este também valia: ${why}`}` : ""}` : reasons.map((r) => r.split(" | ").join(r.includes("\n") ? "\n" : ": ")).join("\n");
    const verdict = canCatch && worth ? `<span class="verdict ${dropped || off ? "drop" : "yes"}${!dropped && (f.catchLater || f.shieldUp) ? " later" : ""}" tabindex="0" title="${esc(verdictTip)}">${verdictText}</span>` : "";
    const hpText = showHidden && Number.isFinite(f.hp) ? `${f.hp}/${f.maxHp}` : `${Math.round(f.hpFraction * 100)}%`;
    const info = [
      showHidden && f.nature !== null ? `<b>${NATURE_NAMES[f.nature] ?? "?"}</b>` : "",
      f.abilityName && f.abilityName !== "?" ? esc(f.abilityName) : "",
      f.teraType !== null ? `Tera ${TYPE_LABELS[f.teraType] ?? "?"}` : "",
    ].filter(Boolean).join(", ");
    const chips = statusBadge(f) + stages(f);
    h += `<article class="frame foe${isNew ? " enter" : ""}">${(answers.get(f.uid) ?? []).join("")}<div class="foe-b"><div class="row">${icon(f)}<div class="grow">`
      + `<div class="foe-top"><span class="nm">${esc(f.name)}</span><span class="lv">${tx`Nv${f.level}`}</span>${verdict}</div>`
      + `<div class="types">${f.types.map(typeChip).join("")}${rarity(f.rarity, f.rarityPct)}</div></div></div>`
      + `<div class="hprow">${hpBar(f, f.boss, preview.get(f.uid))}${lastHit(f)}<span class="hpn">${f.boss && f.boss.index > 0 ? `<span class="shield" title="${tx("Escudos restantes")}">🛡${f.boss.index}</span> ` : ""}${hpText}</span></div>`
      + (chips ? `<div class="chips">${chips}</div>` : "")
      + threatLine(f);
    if (worth && canCatch && !dropped) {
      const body = (f.shieldUp ? `<p class="foes-note" title="${tx("O jogo só aceita Poké Ball em chefe sem escudo")}">${tx`🛡 Bola depois de quebrar ${f.boss && f.boss.index > 1 ? tx`os ${f.boss.index} escudos` : tx("o escudo")}.`}</p>` : "")
        + (input.catchCtx && !f.shieldUp && (f.catchRate ?? 0) > 0 ? ballRow(f, input.catchCtx, planBall(f.uid)) : "");
      // Motivo curto à vista (até os dois-pontos); o texto inteiro fica na dica.
      const chips = reasons.map((r) => { const [t, tip] = r.split(" | "); const i = t.indexOf(":"); const short = i > 0 ? t.slice(0, i) : t;
        return `<li tabindex="0" title="${esc(tip ? `${t}\n${tip}` : t)}">${esc(short)}</li>`; }).join("");
      h += `<div class="catch"><ul class="reasons">${chips}</ul>${body}</div>`;
    }
    const ivs = showHidden && f.ivs
      ? `<div class="ivs">${f.ivs.map((v, i) => `<div class="iv"><div class="bar"><i class="${v >= 28 ? "hi" : v <= 6 ? "lo" : ""}" style="height:${Math.round((v / 31) * 100)}%"></i>`
        + `<em style="bottom:${Math.round(((yours[i] ?? 0) / 31) * 100)}%"></em></div><b class="${v === 31 && (yours[i] ?? 0) < 31 ? "perf" : v > (yours[i] ?? 0) ? "up" : ""}"${v === 31 && (yours[i] ?? 0) < 31 ? ` title="${tx("31 que você não tem")}"` : ""}>${v}</b><span>${STAT_LABELS[i]}</span></div>`).join("")}</div>`
      : "";
    const mvs = f.moves.length ? `<div class="mvs">${f.moves.map((mv) => moveChip(f, mv)).join("")}</div>` : "";
    if (ivs || cmp || mvs || info) {
      const what = [mvs ? tx("Golpes") : "", ivs ? "IVs" : "", cmp ? "Dex" : ""].filter(Boolean);
      h += `<details class="more" data-uid="${f.uid}"${prev.open.includes(f.uid) ? " open" : ""}><summary>${!what.length ? tx("Detalhes") : what.length > 1 ? tx`${what.slice(0, -1).join(", ")} e ${what[what.length - 1]}` : what[0]}</summary>${info ? `<div class="foe-info">${info}</div>` : ""}${mvs}${ivs}${cmp ? dexBlock(cmp, showHidden) : ""}</details>`;
    }
    h += `</div></article>`;
  }
  h += `</div></section>`;

  const moveCards = b.player.map((me) => {
    const notable = me.moves.filter((x) => x.category !== 2 && b.enemy.some((f) => { const e = input.effectiveness(f, x.type, me); return e >= 2 || e === 0; }));
    return notable.length ? `<div class="card"><div class="who">${esc(me.name)}</div><ul class="mvlist">${notable.map((mv) => `<li><span class="mvname">${esc(mv.name)}</span><span class="effs">${b.enemy.map((f) => {
      const e = multLabel(input.effectiveness(f, mv.type, me));
      return `<span class="eff ${e.cls}" title="${esc(f.name)}">${b.enemy.length > 1 ? icon(f, "ic xs") : ""}${e.text}</span>`;
    }).join("")}</span></li>`).join("")}</ul></div>` : "";
  }).join("");
  const movesHtml = moveCards ? `<div class="grid">${moveCards}</div>` : "";

  const sorted = [...input.risks].sort((x, y) => (y.byMove?.pct ?? y.byType?.mult ?? 0) - (x.byMove?.pct ?? x.byType?.mult ?? 0));
  let risksHtml = `<div class="risks">`;
  for (const r of sorted) {
    const p = byUid.get(r.uid);
    if (!p) continue;
    const pct = r.total ?? r.byMove?.pct ?? null;
    // Barra de HP com o pior golpe visto em vermelho no fim; o nome do golpe fica na dica.
    const hpNow = Math.round(p.hpFraction * 100);
    const hit = pct === null ? 0 : Math.min(hpNow, pct);
    const ko = pct !== null && pct >= hpNow;
    const tip = pct === null ? tx("Nenhum golpe dele visto ainda") : r.byMove!.estimated
      ? tx`Estimado (ainda faltam golpes dele): STAB ${TYPE_LABELS[r.byMove!.type] ?? "?"} de 80 de poder, ${multLabel(r.byMove!.mult).text}, até ${pct}% do HP`
      : tx`Pior golpe visto: ${r.byMove!.name} ${multLabel(r.byMove!.mult).text}, até ${r.byMove!.pct}% do HP`;
    const tipAll = r.total !== null && pct !== null ? tx`${tip}. Os dois inimigos juntos: até ${r.total}%` : tip;
    const weak = r.byType && r.byType.mult >= 2 ? `<span class="weak" title="${tx`Fraco a ${TYPE_LABELS[r.byType.type] ?? "?"}`}">${typeChip(r.byType.type)}${multLabel(r.byType.mult).text}</span>` : "";
    risksHtml += `<div class="risk" tabindex="0" title="${esc(tipAll)}"><div class="row">${icon(p, "ic sm")}<div class="grow"><div class="rname"><strong>${esc(p.name)}</strong>${statusBadge(p)}${stages(p)}${weak}<span class="dmgn${ko ? " ko" : ""}${r.byMove?.estimated ? " est" : ""}">${pct === null ? "?" : ko ? "KO" : `${r.byMove?.estimated ? "~" : ""}−${pct}%`}</span></div>`
      + `<div class="hp2" role="img" aria-label="${tx`${hpNow}% de HP, pode perder até ${pct ?? 0}%`}"><i class="keep" style="width:${hpNow - hit}%"></i><i class="hit" style="width:${hit}%"></i></div>`
      + `</div></div></div>`;
  }
  // Troca só aparece na jogada; a linha ⚔ de cada inimigo já mostra quem do banco aguenta.
  h += fold(-2, tx("Dano que seu time pode levar"), risksHtml + `</div>`);
  h += fold(-1, tx("Golpes super efetivos ou sem efeito"), movesHtml);
  return { html: h, memory, mini: minis.join("") };

  /** Quanto o inimigo perdeu desde o último desenho (o turno anterior). */
  function lastHit(f: MonSnap): string {
    const before = prev.hp[f.uid];
    const now = Math.round(f.hpFraction * 100);
    return before !== undefined && before - now >= 1 ? `<span class="dlt" title="${tx("Último turno")}">−${before - now}%</span>` : "";
  }

  /** Golpe mais perigoso dele contra o seu ativo e quem do banco aguenta melhor. */
  function threatLine(f: MonSnap): string {
    const t = input.threats?.find((x) => x.foeUid === f.uid);
    if (!t || t.pct <= 0) return "";
    const who = byUid.get(t.targetUid), tank = fallsFirst.has(f.uid) ? null : t.tank;
    const name = t.estimated ? tx`STAB ${TYPE_LABELS[t.type] ?? "?"}` : t.moveName;
    const tip = `${tx`${name}: até ${t.pct}% em ${who?.name ?? "?"}`}\n${t.estimated ? tx("Nenhum golpe visto, estimado") : tx`${Math.round((t.chance ?? 1) * 100)}% de chance de usar`}${tank ? `\n${tx`⇄ ${tank.name} leva ${tank.pct}%`}` : ""}`;
    return `<div class="threat${t.estimated ? " est" : ""}" title="${esc(tip)}">⚔ <b>${esc(name)}</b> ${t.estimated ? "~" : ""}${who ? tx`${t.pct}% em ${esc(who.name)}` : `${t.pct}%`}${tank ? `<span class="tank">${tx`⇄ ${esc(tank.name)} leva ${tank.pct}%`}</span>` : ""}</div>`;
  }

  /** Plano de captura deste alvo: a bola, para o chip bater com o texto, e se é para jogar já. */
  function planBall(uid: number): { ball: number | null; now: boolean } {
    const steps = input.picks.flatMap((p) => ("catchStep" in p && p.catchStep.targetUid === uid ? [p.catchStep] : []));
    return { ball: steps.find((c) => c.ball != null)?.ball ?? null, now: steps.some((c) => c.step === "ball") };
  }

  function ballRow(f: MonSnap, c: NonNullable<BattleInput["catchCtx"]>, plan: { ball: number | null; now: boolean }): string {
    const owned = BALL_MULTIPLIERS.map((mult, i) => ({ i, p: catchChance(f, mult, c.dexCount, c.charm, c.daily, c.fresh) })).filter((x) => c.balls[x.i] > 0);
    if (c.balls[4] > 0) owned.push({ i: 4, p: 1 });
    if (!owned.length) return `<div class="balls"><span class="meta">${tx("Sem bolas no inventário.")}</span></div>`;
    // Mesma escolha do cartão de captura: raridade da bola contra o valor do alvo.
    const pick = pickBall(f, c);
    const best = owned.find((x) => x.i === (plan.ball ?? pick?.i)) ?? owned[0];
    // Só a bola sugerida cabe; as outras ficam na dica.
    const pct = chanceText;
    const rest = owned.filter((x) => x !== best).map(({ i, p }) => `${BALL_NAMES[i]} ${pct(p)}`).join(", ");
    const u = assets.item(BALL_FRAMES[best.i]), txt = pct(best.p);
    const cells = `<span class="ball${plan.now ? " best" : ""}" title="${tx`${plan.now ? `${tx("★ Jogue agora:")} ` : ""}${BALL_NAMES[best.i]} Ball ${txt} · você tem ${c.balls[best.i]}${rest ? `\n${tx`Outras: ${rest}`}` : ""}`}">${u ? `<img src="${u}" alt="${BALL_NAMES[best.i]}">` : `${BALL_NAMES[best.i]} `}${txt}<small>×${c.balls[best.i]}</small></span>`;
    return `<div class="balls" aria-label="${tx("Chance de captura por bola")}">${cells}</div>`;
  }

  function statusBadge(m: MonSnap): string {
    const st = STATUS[m.statusEffect ?? 0];
    return st ? `<span class="st st${m.statusEffect}" title="${st}">${st}</span>` : "";
  }

  function stages(m: MonSnap): string {
    return (m.statStages ?? []).map((v, i) => v ? `<span class="stg ${v > 0 ? "sup" : "sdn"}" title="${STAGE_LABELS[i]} ${v > 0 ? "+" : ""}${v}">${v > 0 ? "+" : ""}${v} ${STAGE_LABELS[i]}</span>` : "").join("");
  }

  function moveChip(f: MonSnap, mv: MonSnap["moves"][number]): string {
    const hits = mv.category !== 2 ? b.player.filter((p) => input.effectiveness(p, mv.type, f) >= 2) : [];
    const title = [showHidden ? "" : tx("Golpe que ele já usou"), TYPE_LABELS[mv.type] ?? "", hits.length ? tx`super efetivo em ${hits.map((p) => p.name).join(", ")}` : ""].filter(Boolean).join(". ");
    return `<span class="mv${hits.length ? " danger" : ""}" title="${esc(title)}" style="--tc:${TYPE_COLORS[mv.type] ?? "#888"}">${hits.length ? "⚠ " : ""}${esc(mv.name)}</span>`;
  }
}

/** Painel compacto, estilo tela de status: rótulo, valor e selo NOVO ou ✓. */
function dexBlock(c: DexCompare, showHidden: boolean): string {
  const tag = (isNew: boolean) => isNew ? `<span class="tag new">${tx("NOVO")}</span>` : `<span class="tag have" title="${tx("Você já tem")}">✓</span>`;
  const row = (label: string, value: string, end = "") => `<div class="dr"><small>${label}</small><span class="dv">${value}</span>${end}</div>`;
  const rows: string[] = [];
  if (showHidden && c.nature) {
    const n = c.nature.id, r = c.nature.rank;
    const e = natureEffect(n);
    const mods = e ? `<i class="nup">▲${STAT_LABELS[e.up]}</i><i class="ndn">▼${STAT_LABELS[e.down]}</i>` : "";
    const lit = r.rank <= 3 ? 5 : r.rank <= 8 ? 4 : r.rank <= 15 ? 3 : r.rank <= 20 ? 2 : 1;
    const grade = `<span class="grade ${r.verdict === "boa" ? "g" : r.verdict === "ruim" ? "b" : ""}" title="${tx`Posição ${r.rank} de 25 para esta espécie`}">${pips(lit)}</span>`;
    rows.push(row(tx("Natureza"), `${NATURE_NAMES[n] ?? "?"}${mods}`, grade + tag(c.nature.isNew)));
  }
  rows.push(row(tx("Habilidade"), esc(c.ability.name), tag(c.ability.isNew)));
  rows.push(row(tx("Passiva"), c.passive.unlocked ? tx("Liberada") : `<span title="${tx("Doces do starter")}">🔒 ${c.passive.candies} ${plural(c.passive.candies, tx("doce"), tx("doces"))}</span>`));
  const extra = [c.newSpecies ? tx("ESPÉCIE NOVA") : "", c.missingStage !== undefined ? tx("FALTA NA DEX") : "", c.newShiny ? tx("SHINY NOVO") : ""].filter(Boolean).map((x) => `<span class="tag new">${x}</span>`).join("");
  return `<div class="dexcmp">${extra ? `<div class="head">${extra}</div>` : ""}${rows.join("")}</div>`;
}
