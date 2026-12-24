// Treinador que vai terastalizar neste turno: o jogo troca o tipo antes de qualquer golpe sair, então risco e chance de vencer já contam com ela.
import { damageFor } from "./damage";
import type { DmgFn, EffFn } from "./recommend";
import { typeEff } from "./type-chart";
import type { BattleSnap, MonSnap, MoveSnap } from "./types";

const STELLAR = 19;

/** A batalha, o dano e a efetividade como ficam depois da Tera do inimigo. Sem Tera a caminho, devolve os mesmos. */
export function withFoeTera(b: BattleSnap, dmg: DmgFn, eff: EffFn): { b: BattleSnap; dmg: DmgFn; eff: EffFn } {
  const was = new Map(b.enemy.filter((f) => f.teraNext && !f.terastallized && f.teraType !== null).map((f) => [f.uid, f]));
  if (!was.size) return { b, dmg, eff };
  const after = (f: MonSnap): MonSnap => (was.has(f.uid) ? { ...f, ownTypes: f.ownTypes ?? f.types, types: f.teraType === STELLAR ? f.types : [f.teraType!], terastallized: true } : f);
  const nb = { ...b, enemy: b.enemy.map(after) };
  const effT: EffFn = (d, type, a) => {
    const old = was.get(d.uid); if (!old || old.teraType === STELLAR) return eff(d, type, a);
    const x = eff(old, type, a), t0 = typeEff(type, old.types), t1 = typeEff(type, [old.teraType!]);
    // Habilidade que anula (Levitate, Flash Fire) continua anulando; imunidade só de tipo some com a Tera.
    return t0 > 0 ? (x / t0) * t1 : t1;
  };
  const off = (f: MonSnap, m: MoveSnap) => {
    const own = (f.ownTypes ?? f.types).includes(m.type);
    return f.teraType === STELLAR ? (own ? 2 / 1.5 : 1.2) : m.type !== f.teraType ? 1 : own ? 2 / 1.5 : 1.5;
  };
  const dmgT: DmgFn = (a, t, m) => {
    const foe = was.get(a.uid); if (foe) return dmg(foe, t, m) * off(foe, m);
    const old = was.get(t.uid); if (!old) return dmg(a, t, m);
    const before = eff(old, m.type, a);
    // Antes não acertava: a conta do jogo dá zero, então vale a estimativa.
    return before > 0 ? (dmg(a, old, m) * effT(old, m.type, a)) / before
      : damageFor({ adapter: { simulateDamage: () => null }, allowHidden: false, effectiveness: effT, weather: b.weather, battle: nb }, a, after(old), m);
  };
  return { b: nb, dmg: dmgT, eff: effT };
}
