// Encontros misteriosos: opção sugerida pelo estado do time e do dinheiro (regras de src/data/mystery-encounters/encounters).
import { NATURE_NAMES } from "./constants";
import { natureValue, statWeights } from "./rewards";
import type { EncounterSnap, MonSnap } from "./types";

export const ME = { DARK_DEAL: 2, FIGHT_OR_FLIGHT: 3, TRAINING_SESSION: 5, DEPARTMENT_STORE_SALE: 6, SHADY_VITAMIN_DEALER: 7, FIELD_TRIP: 8, BERRIES_ABOUND: 19, GTS: 29 } as const;

const NAMES: Record<number, string> = {
  [ME.DARK_DEAL]: "Dark Deal", [ME.FIGHT_OR_FLIGHT]: "Fight or Flight", [ME.TRAINING_SESSION]: "Training Session",
  [ME.DEPARTMENT_STORE_SALE]: "Department Store Sale", [ME.SHADY_VITAMIN_DEALER]: "Shady Vitamin Dealer",
  [ME.FIELD_TRIP]: "Field Trip", [ME.BERRIES_ABOUND]: "Berries Abound",
};

/** pick: índice da opção (0 = primeira); null quando só vale o aviso. */
export type EncounterAdvice = { name: string; pick: number | null; label: string; tip: string; warn?: boolean };

const alive = (p: MonSnap[]) => p.filter((m) => m.hp > 0);
const avgHp = (p: MonSnap[]) => { const a = alive(p); return a.length ? a.reduce((s, m) => s + m.hpFraction, 0) / a.length : 0; };
const st = (m: MonSnap) => m.stats ?? m.baseStats;
const offense = (m: MonSnap) => Math.max(0, ...m.moves.filter((x) => x.power > 0 && x.category !== 2).map((x) => x.power * (m.types.includes(x.type) ? 1.5 : 1) * (st(m)[x.category === 0 ? 1 : 3] ?? 1)));
const worstNature = (p: MonSnap[]) => {
  let best: { m: MonSnap; v: number } | null = null;
  for (const m of alive(p)) {
    if (m.nature === null) continue;
    const v = natureValue(m.nature, statWeights(m));
    if (v < -0.001 && (!best || v < best.v)) best = { m, v };
  }
  return best?.m ?? null;
};
const ok = (e: EncounterSnap, i: number) => e.options[i]?.ok !== false;

export function adviseEncounter(e: EncounterSnap, party: MonSnap[], money: number, balls: number): EncounterAdvice | null {
  const name = NAMES[e.type];
  if (!name) return null;
  const healthy = avgHp(party) >= 0.6;
  const a = (pick: number | null, label: string, tip: string, warn = false): EncounterAdvice => ({ name, pick, label, tip, warn });
  switch (e.type) {
    case ME.DEPARTMENT_STORE_SALE:
      return balls < 5 ? a(3, "Poké Balls", `Você tem ${balls} ${balls === 1 ? "bola" : "bolas"}. Leva 4 bolas.`)
        : a(1, "Vitaminas", "Vitaminas são permanentes. TMs e itens X valem menos no geral.");
    case ME.FIGHT_OR_FLIGHT: {
      const item = e.itemName ? ` (${e.itemName})` : "";
      if (ok(e, 1)) return a(1, "Roubar", `Alguém do time tem golpe de roubo: leva o item${item} sem lutar.`);
      return healthy ? a(0, "Lutar", `Chefe com atributos aumentados. O time está com HP bom e o prêmio é o item${item}.`)
        : a(2, "Sair", `Chefe forte e o time está com pouco HP. O item${item} não compensa o risco.`, true);
    }
    case ME.SHADY_VITAMIN_DEALER: {
      const bad = worstNature(party);
      const cheap = e.options[0]?.cost, pricey = e.options[1]?.cost;
      if (bad && ok(e, 0)) return a(0, "Barato", `Use em ${bad.name}: a natureza ${NATURE_NAMES[bad.nature!]} atrapalha, e o barato troca a natureza por uma aleatória. Custa metade do HP${cheap ? ` e ₽${cheap}` : ""}.`);
      if (ok(e, 1) && pricey != null && money - pricey >= pricey * 0.5) return a(1, "Caro", `2 vitaminas sem efeito ruim por ₽${pricey}. Sobra ₽${money - pricey}.`);
      return a(2, "Sair", `O barato tira metade do HP e sorteia a natureza${pricey != null ? `, e o caro (₽${pricey}) deixa pouco dinheiro` : ""}.`);
    }
    case ME.FIELD_TRIP: {
      const top = alive(party).reduce<MonSnap | null>((b, m) => (!b || offense(m) > offense(b) ? m : b), null);
      const phys = top ? statWeights(top)[1] >= 0.5 : true;
      return a(phys ? 0 : 1, phys ? "Físico" : "Especial", `Escolha um golpe ${phys ? "físico" : "especial"}${top ? ` de ${top.name}` : ""}: ganha itens X de ${phys ? "Atk, Def e Vel" : "SpA, SpD e Vel"} e experiência.`);
    }
    case ME.TRAINING_SESSION: {
      const bad = worstNature(party);
      if (!healthy) return a(3, "Sair", "A luta é contra uma cópia do seu Pokémon e o time está com pouco HP.", true);
      if (bad && ok(e, 1)) return a(1, "Médio", `Escolha ${bad.name} e troque a natureza ${NATURE_NAMES[bad.nature!]}.`);
      const lowIv = alive(party).filter((m) => m.ivs).sort((x, y) => x.ivs!.reduce((s, v) => s + v, 0) - y.ivs!.reduce((s, v) => s + v, 0))[0];
      return a(0, "Leve", `Luta mais fácil: sobe IVs${lowIv ? `. Menor soma de IVs: ${lowIv.name}` : ""}.`);
    }
    case ME.BERRIES_ABOUND: {
      const fast = alive(party).reduce<MonSnap | null>((b, m) => (!b || (st(m)[5] ?? 0) > (st(b)[5] ?? 0) ? m : b), null);
      if (fast && e.enemySpeed) {
        const diff = (st(fast)[5] ?? 0) / (e.enemySpeed * 1.1);
        if (diff >= 1) {
          const n = Math.max(Math.min(Math.round((diff - 1) / 0.08), e.numBerries ?? 99), 2);
          return a(1, "Correr", `${fast.name} é mais rápido que o chefe: pega ${n} ${n === 1 ? "fruta" : "frutas"} sem lutar.`);
        }
      }
      return healthy ? a(0, "Lutar", "Ninguém do time é mais rápido que o chefe. Lutando você leva todas as frutas.")
        : a(2, "Sair", "Ninguém é mais rápido que o chefe e o time está com pouco HP.", true);
    }
    case ME.DARK_DEAL:
      return a(1, "Recusar", "Aceitar tira um Pokémon aleatório do time (com os itens) em troca de 5 Rogue Balls e uma luta contra um lendário.", true);
  }
  return null;
}
