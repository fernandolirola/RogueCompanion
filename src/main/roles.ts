// Papel de cada Pokémon pelos atributos e pelo conjunto de golpes: base para natureza, itens, Tera e encontros.
import { tx } from "./i18n";
import { abilitiesOf } from "./damage";
import { natureEffect } from "./constants";
import type { MonSnap } from "./types";

const st = (m: Pick<MonSnap, "stats" | "baseStats">) => m.stats ?? m.baseStats;

/**
 * Quanto o Pokémon usa cada atributo (HP, Atk, Def, SpA, SpD, Spe). O lado físico/especial vem sobretudo dos atributos reais
 * (ou base), e só em parte dos golpes atuais, para um atacante especial com golpes físicos não ser empurrado para mais golpes físicos.
 */
export function statWeights(m: Pick<MonSnap, "stats" | "baseStats" | "moves" | "types" | "abilityName" | "abilities">): number[] {
  let phys = 0, spec = 0, body = 0;
  for (const mv of m.moves) {
    if (mv.power <= 0 || mv.category === 2 || mv.atkFrom === "foe") continue;
    const v = mv.power * (m.types.includes(mv.type) ? 1.5 : 1);
    if (mv.atkFrom === "def") body += v; else if (mv.category === 0) phys += v; else spec += v;
  }
  const s = st(m);
  const atk = (s[1] ?? 1) * (abilitiesOf(m).some((a) => a === "Huge Power" || a === "Pure Power") ? 2 : 1), spa = s[3] ?? 1;
  const byStats = Math.max(0, Math.min(1, 0.5 + ((atk - spa) / Math.max(1, atk + spa)) * 2.5));
  const p = phys + spec > 0 ? 0.65 * byStats + 0.35 * (phys / (phys + spec)) : byStats;
  // Tanque ou suporte: ataques fracos perto das defesas. A natureza dele deve subir defesa.
  const bulky = Math.max(0, Math.min(1, (((s[2] ?? 1) + (s[4] ?? 1)) / 2 / Math.max(1, atk, spa) - 1.1) * 2.5));
  const off = 1 - 0.55 * bulky, def = 0.3 + 0.35 * bulky;
  const bodyShare = body / Math.max(1, body + phys + spec);
  const speed = (s[5] ?? 1) / Math.max(1, atk, spa);
  return [0.3, p * off * (1 - bodyShare), Math.max(def, bodyShare), (1 - p) * off * (1 - bodyShare), def, speed >= 0.6 ? 0.6 : 0.25];
}

export const natureValue = (n: number, w: number[]) => {
  const e = natureEffect(n);
  return e ? 0.1 * w[e.up] - 0.1 * w[e.down] : 0;
};

export const role = (m: MonSnap) => {
  const w = statWeights(m);
  if (Math.max(w[1], w[3]) <= Math.max(w[2], w[4])) return tx("tanque");
  return w[1] >= 0.6 ? tx("atacante físico") : w[3] >= 0.6 ? tx("atacante especial") : tx("atacante misto");
};

/** Força do melhor golpe de dano: poder com STAB vezes o ataque usado. */
export const offense = (m: MonSnap) => Math.max(0, ...m.moves.filter((x) => x.power > 0 && x.category !== 2 && !x.cond && x.drawback !== "selfKo")
  .map((x) => x.power * (m.types.includes(x.type) ? 1.5 : 1) * (st(m)[x.atkFrom === "def" ? 2 : x.category === 0 ? 1 : 3] ?? 1)));
export const bulk = (m: MonSnap) => (st(m)[0] ?? 1) * ((st(m)[2] ?? 1) + (st(m)[4] ?? 1));
