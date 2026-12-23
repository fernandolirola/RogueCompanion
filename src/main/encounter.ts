// Encontros misteriosos: opção sugerida pelo estado do time e do dinheiro (regras de src/data/mystery-encounters/encounters).
import { tx } from "./i18n";
import { NATURE_NAMES, natureEffect } from "./constants";
import movesets from "./data/movesets.json";
import { STAT_LABELS } from "./ui/text";
import { natureValue, offense, statWeights } from "./roles";
import type { EncounterSnap, MonSnap } from "./types";

export const ME = { CHALLENGERS: 0, CHEST: 1, SNORLAX: 4, LOST_AT_SEA: 10, FIERY_FALLOUT: 11, STRONG_STUFF: 12, AVARICE: 16, TRAINERS_TEST: 17, TRASH: 18, CLOWNING: 20,
  DANCING: 22, WEIRD_DREAM: 23, WINSTRATE: 24, HIJINKS: 25, BUG_SUPERFAN: 26, UNCOMMON_BREED: 28, DARK_DEAL: 2, FIGHT_OR_FLIGHT: 3, TRAINING_SESSION: 5, DEPARTMENT_STORE_SALE: 6, SHADY_VITAMIN_DEALER: 7, FIELD_TRIP: 8, BERRIES_ABOUND: 19, GTS: 29 } as const;

const NAMES: Record<number, string> = {
  [ME.DARK_DEAL]: "Dark Deal", [ME.FIGHT_OR_FLIGHT]: "Fight or Flight", [ME.TRAINING_SESSION]: "Training Session",
  [ME.DEPARTMENT_STORE_SALE]: "Department Store Sale", [ME.SHADY_VITAMIN_DEALER]: "Shady Vitamin Dealer",
  [ME.FIELD_TRIP]: "Field Trip", [ME.BERRIES_ABOUND]: "Berries Abound",
  [ME.CHALLENGERS]: "Mysterious Challengers", [ME.CHEST]: "Mysterious Chest", [ME.SNORLAX]: "Slumbering Snorlax", [ME.LOST_AT_SEA]: "Lost at Sea",
  [ME.FIERY_FALLOUT]: "Fiery Fallout", [ME.STRONG_STUFF]: "The Strong Stuff", [ME.AVARICE]: "Absolute Avarice", [ME.TRAINERS_TEST]: "A Trainer's Test",
  [ME.TRASH]: "Trash to Treasure", [ME.CLOWNING]: "Clowning Around", [ME.DANCING]: "Dancing Lessons", [ME.WEIRD_DREAM]: "Weird Dream",
  [ME.WINSTRATE]: "The Winstrate Challenge", [ME.HIJINKS]: "Teleporting Hijinks", [ME.BUG_SUPERFAN]: "Bug-Type Superfan", [ME.UNCOMMON_BREED]: "Uncommon Breed",
};

/** pick: índice da opção (0 = primeira); null quando só vale o aviso. */
export type EncounterAdvice = { name: string; pick: number | null; label: string; tip: string; warn?: boolean;
  /** Training Session: o que escolher em cada Pokémon, do que mais ganha para o que menos ganha. */
  picks?: EncounterPick[] };
export type EncounterPick = { name: string; from: string; to: string; note: string };

const alive = (p: MonSnap[]) => p.filter((m) => m.hp > 0);
const avgHp = (p: MonSnap[]) => { const a = alive(p); return a.length ? a.reduce((s, m) => s + m.hpFraction, 0) / a.length : 0; };
const st = (m: MonSnap) => m.stats ?? m.baseStats;
const worstNature = (p: MonSnap[]) => {
  let best: { m: MonSnap; v: number } | null = null;
  for (const m of alive(p)) {
    if (m.nature === null) continue;
    const v = natureValue(m.nature, statWeights(m));
    if (v < -0.001 && (!best || v < best.v)) best = { m, v };
  }
  return best?.m ?? null;
};
/** A natureza que mais ajuda o Pokémon e quanto ela rende a mais que a atual. */
const betterNature = (m: MonSnap): { to: number; gain: number } => {
  if (m.nature === null) return { to: 0, gain: 0 };
  const w = statWeights(m), v = (n: number) => natureValue(n, w);
  const to = NATURE_NAMES.reduce((b, _, n) => (v(n) > v(b) ? n : b), 0);
  return { to, gain: v(to) - v(m.nature) };
};
const abilities = movesets as unknown as { a: Record<string, [number, number][]>; an: string[] };
/** Habilidade bem mais usada que a atual (0 a 1 de diferença). Só vale para espécies com dados. */
const betterAbility = (m: MonSnap): { to: string; pct: number; gain: number } | null => {
  const use = abilities.a[String(m.speciesId)] ?? [], best = [...use].sort((x, y) => y[1] - x[1])[0], cur = abilities.an.indexOf(m.abilityName);
  if (!best || cur < 0 || best[0] === cur) return null;
  const gain = (best[1] - (use.find(([id]) => id === cur)?.[1] ?? 0)) / 100;
  return gain >= 0.3 ? { to: abilities.an[best[0]], pct: best[1], gain } : null;
};
const ok = (e: EncounterSnap, i: number) => e.options[i]?.ok !== false;

export function adviseEncounter(e: EncounterSnap, party: MonSnap[], money: number, balls: number): EncounterAdvice | null {
  const name = NAMES[e.type];
  if (!name) return null;
  const healthy = avgHp(party) >= 0.6;
  const up = alive(party);
  /** Aguenta uma luta forte: HP bom e pelo menos 4 de pé (ou todos, se o time é menor). */
  const solid = healthy && up.length >= Math.min(4, party.length) && up.length >= 2;
  const dry = up.length > 0 && up.reduce<MonSnap>((b, m) => (offense(m) > offense(b) ? m : b), up[0]).moves.filter((m) => m.category !== 2).every((m) => (m.ppLeft ?? 99) <= 3);
  const weak = up.reduce((x, m) => x + m.baseStats.reduce((y, v) => y + v, 0), 0) / Math.max(1, up.length) < 430;
  const a = (pick: number | null, label: string, tip: string, warn = false): EncounterAdvice => ({ name, pick, label, tip, warn });
  switch (e.type) {
    case ME.DEPARTMENT_STORE_SALE:
      return balls < 5 ? a(3, "Poké Balls", tx`Você tem ${balls} ${balls === 1 ? tx("bola") : tx("bolas")}. Leva 4 bolas.`)
        : a(1, tx("Vitaminas"), tx("Vitaminas são permanentes. TMs e itens X valem menos no geral."));
    case ME.FIGHT_OR_FLIGHT: {
      const item = e.itemName ? ` (${e.itemName})` : "";
      if (ok(e, 1)) return a(1, tx("Roubar"), tx`Alguém do time tem golpe de roubo: leva o item${item} sem lutar.`);
      return healthy ? a(0, tx("Lutar"), tx`Chefe com atributos aumentados. O time está com HP bom e o prêmio é o item${item}.`)
        : a(2, tx("Sair"), tx`Chefe forte e o time está com pouco HP. O item${item} não compensa o risco.`, true);
    }
    case ME.SHADY_VITAMIN_DEALER: {
      const bad = worstNature(party);
      const cheap = e.options[0]?.cost, pricey = e.options[1]?.cost;
      if (bad && ok(e, 0)) return a(0, tx("Barato"), tx`Use em ${bad.name}: a natureza ${NATURE_NAMES[bad.nature!]} atrapalha, e o barato troca a natureza por uma aleatória. Custa metade do HP${cheap ? ` e ₽${cheap}` : ""}.`);
      if (ok(e, 1) && pricey != null && money - pricey >= pricey * 0.5) return a(1, tx("Caro"), tx`2 vitaminas sem efeito ruim por ₽${pricey}. Sobra ₽${money - pricey}.`);
      return a(2, tx("Sair"), tx`O barato tira metade do HP e sorteia a natureza${pricey != null ? tx`, e o caro (₽${pricey}) deixa pouco dinheiro` : ""}.`);
    }
    case ME.FIELD_TRIP: {
      const top = alive(party).reduce<MonSnap | null>((b, m) => (!b || offense(m) > offense(b) ? m : b), null);
      const phys = top ? statWeights(top)[1] >= 0.5 : true;
      return a(phys ? 0 : 1, phys ? tx("Físico") : tx("Especial"), tx`Escolha um golpe ${phys ? tx("físico") : tx("especial")}${top ? ` ${tx`de ${top.name}`}` : ""}: ganha itens X de ${phys ? tx("Atk, Def e Vel") : tx("SpA, SpD e Vel")} e experiência.`);
    }
    case ME.TRAINING_SESSION: {
      if (!healthy) return a(3, tx("Sair"), tx("A luta é contra uma cópia do seu Pokémon e o time está com pouco HP."), true);
      const top = Math.max(1, ...up.map(offense)), share = (m: MonSnap) => 0.5 + 0.5 * offense(m) / top;
      const nat = up.map((m) => ({ m, ...betterNature(m) })).map((x) => ({ ...x, value: x.gain * share(x.m) })).filter((x) => x.gain >= 0.02).sort((x, y) => y.value - x.value);
      const abil = up.flatMap((m) => { const b = betterAbility(m); return b ? [{ m, ...b, value: 0.08 * b.gain * share(m) }] : []; }).sort((x, y) => y.value - x.value);
      if (solid && !dry && avgHp(party) >= 0.8 && abil[0] && abil[0].value > (nat[0]?.value ?? 0) && ok(e, 2)) return { ...a(2, tx("Pesado"), tx`Troque a habilidade de ${abil[0].m.name} por ${abil[0].to}. É a luta mais difícil das três.`),
        picks: abil.slice(0, 6).map((x) => ({ name: x.m.name, from: x.m.abilityName, to: x.to, note: tx`${Math.round(x.pct)}% na Smogon` })) };
      if (nat[0] && ok(e, 1)) return { ...a(1, tx("Médio"), tx`Escolha ${nat[0].m.name} e a natureza ${NATURE_NAMES[nat[0].to]}.`),
        picks: nat.slice(0, 6).map((x) => { const s = natureEffect(x.to)!; return { name: x.m.name, from: NATURE_NAMES[x.m.nature!], to: NATURE_NAMES[x.to], note: `+${STAT_LABELS[s.up]} −${STAT_LABELS[s.down]}` }; }) };
      const lowIv = alive(party).filter((m) => m.ivs).sort((x, y) => x.ivs!.reduce((s, v) => s + v, 0) - y.ivs!.reduce((s, v) => s + v, 0))[0];
      return a(0, tx("Leve"), tx`Luta mais fácil: sobe IVs${lowIv ? tx`. Menor soma de IVs: ${lowIv.name}` : ""}.`);
    }
    case ME.BERRIES_ABOUND: {
      const fast = alive(party).reduce<MonSnap | null>((b, m) => (!b || (st(m)[5] ?? 0) > (st(b)[5] ?? 0) ? m : b), null);
      if (fast && e.enemySpeed) {
        const diff = (st(fast)[5] ?? 0) / (e.enemySpeed * 1.1);
        if (diff >= 1) {
          const n = Math.max(Math.min(Math.round((diff - 1) / 0.08), e.numBerries ?? 99), 2);
          return a(1, tx("Correr"), tx`${fast.name} é mais rápido que o chefe: pega ${n} ${n === 1 ? tx("fruta") : tx("frutas")} sem lutar.`);
        }
      }
      return healthy ? a(0, tx("Lutar"), tx("Ninguém do time é mais rápido que o chefe. Lutando você leva todas as frutas."))
        : a(2, tx("Sair"), tx("Ninguém é mais rápido que o chefe e o time está com pouco HP."), true);
    }
    // Daqui para baixo: conselhos dos guias da DexBattler, com os prêmios conferidos no código do jogo.
    case ME.CHALLENGERS:
      return solid && avgHp(party) >= 0.85 ? a(1, tx("Difícil"), tx("O time está inteiro: o segundo treinador é mais forte e paga melhor. O terceiro é um chefe com 6 Pokémon."))
        : a(0, "Normal", tx("O treinador mais fácil, e a vitória ainda dá um Memory Mushroom."), !healthy);
    case ME.CHEST:
      return up.length >= 4 && healthy ? a(0, tx("Abrir"), tx("65% de chance de itens. Nos outros 35%, o seu Pokémon de maior nível desmaia e começa uma luta."))
        : a(1, tx("Sair"), tx("35% de chance de derrubar o seu Pokémon de maior nível e começar uma luta. O time não aguenta isso agora."), true);
    case ME.SNORLAX:
      if (ok(e, 2)) return a(2, tx("Roubar"), tx("Alguém do time tem golpe de roubo: leva o Leftovers sem lutar."));
      return healthy ? a(0, tx("Lutar"), tx("O time está com HP bom e a vitória dá o Leftovers do Snorlax.")) : a(1, tx("Esperar"), tx("Cura o time todo."));
    case ME.LOST_AT_SEA:
      return ok(e, 0) ? a(0, "Surf", tx("Alguém do time guia o barco: ninguém perde HP e ele ganha experiência."))
        : ok(e, 1) ? a(1, "Fly", tx("Alguém do time guia o barco: ninguém perde HP e ele ganha experiência.")) : a(2, tx("Vagar"), tx("Ninguém do time pode guiar: o time perde parte do HP."), true);
    case ME.FIERY_FALLOUT:
      if (ok(e, 2)) return a(2, tx("Ajudar"), tx("Quem resiste a Fogo acalma os Volcarona: item de graça, sem lutar."));
      return solid ? a(0, tx("Lutar"), tx("Dois Volcarona no sol. O time está com HP bom, e a outra saída queima alguém e troca a habilidade dele."))
        : a(1, tx("Fugir"), tx("Queima um Pokémon e troca a habilidade dele, mas evita dois Volcarona."), true);
    case ME.STRONG_STUFF:
      return solid ? a(1, tx("Lutar"), tx("Shuckle chefe, lento e resistente. Vencendo, você leva um Soul Dew.")) : a(0, tx("Beber"), tx("Sem luta, mas os 2 mais fortes do time perdem atributos. Os outros ganham."), true);
    case ME.AVARICE:
      return solid ? a(0, tx("Lutar"), tx("Vencendo o Greedent, cada um do time ganha um Reviver Seed.")) : a(1, tx("Conversar"), tx("Você recupera 2 de cada 5 frutas sem lutar."));
    case ME.TRAINERS_TEST:
      return solid && !dry ? a(0, tx("Aceitar"), tx("Luta forte, mas vale um ovo épico, Relic Gold e dois itens Rogue.")) : a(1, tx("Recusar"), tx("Cura o time todo e ainda dá um ovo raro."));
    case ME.TRASH:
      return solid ? a(0, tx("Lutar"), tx("Garbodor chefe que começa com Toxic: vale Leftovers e mais itens.")) : a(1, tx("Vasculhar"), tx("Dá Leftovers e Shell Bell sem luta, mas a loja passa a custar 2,5 vezes mais."), true);
    case ME.CLOWNING:
      return solid ? a(0, tx("Lutar"), tx("Vencendo, você pode passar a habilidade do Blacephalon para alguém do time.")) : a(1, tx("Trocar itens"), tx("Embaralha os itens de quem tem mais itens. A outra saída muda o segundo tipo do time todo."), true);
    case ME.DANCING:
      if (ok(e, 2)) return a(2, tx("Mostrar dança"), tx("Alguém do time dança: o Oricorio entra para o time sem luta."));
      return a(1, tx("Aprender"), tx("Um do time aprende Revelation Dance, que usa o tipo dele. Bom para quem não tem golpe forte do próprio tipo."));
    case ME.WEIRD_DREAM:
      return weak ? a(0, tx("Aceitar"), tx("O time ainda é fraco e cada um vira uma espécie com mais atributos, sorteada."))
        : a(2, tx("Sair"), tx("O time perde 10% dos níveis, mas fica como está. Aceitar troca todas as espécies por outras sorteadas."), true);
    case ME.WINSTRATE:
      return solid && avgHp(party) >= 0.85 && up.length >= 5 && !dry ? a(0, tx("Aceitar"), tx("Cinco treinadores seguidos, sem cura no meio, por um Macho Brace."))
        : a(1, tx("Recusar"), tx("Cura o time todo e dá um Rarer Candy. O desafio são cinco treinadores seguidos."));
    case ME.HIJINKS:
      if (!healthy) return a(null, tx("Cuidado"), tx("As três opções têm luta e o time está com pouco HP. Cure antes, se puder."), true);
      return ok(e, 1) ? a(1, tx("Usar elétrico ou aço"), tx("Muda de bioma sem pagar, com uma luta na chegada."))
        : a(2, tx("Examinar"), tx("Luta contra um chefe por itens, sem mudar de bioma nem pagar."));
    case ME.BUG_SUPERFAN:
      if (ok(e, 1)) return a(1, tx("Mostrar insetos"), tx("Prêmio sem luta, melhor quanto mais Pokémon Inseto você tiver."));
      return healthy ? a(0, tx("Lutar"), tx("Treinador de Inseto. No fim, alguém pode aprender um golpe de Inseto.")) : a(null, tx("Cuidado"), tx("O time está com pouco HP para a luta."), true);
    case ME.UNCOMMON_BREED:
      if (ok(e, 2)) return a(2, tx("Encantar"), tx("Alguém do time tem golpe de charme: ele entra com 2 golpes de ovo e IVs melhores."));
      if (ok(e, 1)) return a(1, tx("Dar frutas"), tx("4 frutas: ele entra para o time com 2 golpes de ovo."));
      return healthy ? a(0, tx("Lutar"), tx("Enfraqueça e capture: ele tem um golpe de ovo.")) : a(null, tx("Cuidado"), tx("O time está com pouco HP para a luta."), true);
    case ME.DARK_DEAL:
      return a(1, tx("Recusar"), tx("Aceitar tira um Pokémon aleatório do time (com os itens) em troca de 5 Rogue Balls e uma luta contra um lendário."), true);
  }
  return null;
}
