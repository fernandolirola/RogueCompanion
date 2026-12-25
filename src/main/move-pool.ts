// Golpes prováveis de um inimigo: a lista por nível da espécie com os pesos que o jogo usa para sortear (ai-moveset-gen). Nada aqui vem do conjunto real dele.
import type { MonSnap, MoveSnap } from "./types";

export type PoolMove = { m: MoveSnap; w: number };
/** Expoente dos pesos do jogo; chefes repetem mais os golpes fortes. */
const POW = 1.6, POW_BOSS = 2;

/** Peso de cada golpe da lista [nível, golpe], sem os que o jogo nunca escolhe. */
export function weighPool(list: [number, MoveSnap][], base: number[], level: number, trainer: boolean, boss: boolean): PoolMove[] {
  const w = new Map<number, PoolMove>();
  for (const [lv, m] of list) {
    if (lv > level || w.has(m.id)) continue;
    const x = lv === 0 ? 60 : lv === 1 && m.power >= 70 ? 50 : lv === -1 ? (trainer && level >= 40 ? 50 : 0) : lv + 20;
    if (x > 0 && !(boss && m.drawback === "selfKo")) w.set(m.id, { m, w: x });
  }
  const power = (m: MoveSnap) => m.power * (m.hits ?? 1), out = [...w.values()];
  const top = Math.min(120, Math.max(40, ...out.filter((x) => x.m.category !== 2).map((x) => power(x.m))));
  const atk = base[1] ?? 1, spa = base[3] ?? 1, off = Math.min(1, (Math.min(atk, spa) / Math.max(atk, spa, 1)) ** 3 * 2), best = atk >= spa ? 0 : 1;
  for (const x of out) {
    if (x.m.category !== 2) x.w *= Math.max(0.25, Math.min(1, power(x.m) / top)) * (x.m.category === best ? 1 : off);
    if (trainer && (x.m.drawback === "charge" || x.m.drawback === "recharge")) x.w *= 0.7;
    x.w = Math.ceil(x.w ** (boss ? POW_BOSS : POW) * 100);
  }
  return out;
}

/** Sorteia os golpes que ainda não apareceram, na ordem do jogo: um do próprio tipo, depois o resto até quatro. Devolve só os de dano. */
export function drawMoves(me: MonSnap, pool: PoolMove[], trainer: boolean, R: () => number): MoveSnap[] {
  const seen = new Set(me.moves.map((m) => m.id)), left = pool.filter((x) => !seen.has(x.m.id)), have = me.moves.filter((m) => m.category !== 2), out: MoveSnap[] = [];
  const own = me.ownTypes ?? me.types;
  let n = me.moves.length;
  const pick = (ok: (m: MoveSnap) => boolean, weight: (x: PoolMove) => number): boolean => {
    let sum = 0; for (const x of left) if (ok(x.m)) sum += weight(x);
    if (!sum) return false;
    let r = R() * sum;
    for (let i = 0; i < left.length; i++) {
      const x = left[i]; if (!ok(x.m)) continue;
      r -= weight(x); if (r > 0) continue;
      left.splice(i, 1); n++; if (x.m.category !== 2) { have.push(x.m); out.push(x.m); }
      return true;
    }
    return false;
  };
  if (n < 4 && !have.some((m) => own.includes(m.type))) pick((m) => m.category !== 2 && own.includes(m.type) && (me.level <= 45 || m.priority <= 0), (x) => x.w);
  while (n < 4) {
    const types = new Set(have.map((m) => m.type)), hits = have.length, cut = Math.max(0.5, 4 ** hits / 8), any = left.some((x) => x.m.category !== 2);
    // Treinador evita repetir tipo e prefere o próprio.
    const weight = (x: PoolMove) => (!trainer || x.m.category === 2 ? x.w : types.has(x.m.type) ? Math.sqrt(x.w) : (x.w / cut) * (own.includes(x.m.type) && x.m.priority <= 0 ? 20 : 1));
    if (!pick((m) => (any && hits < 2 ? m.category !== 2 : true), weight)) break;
  }
  return out;
}
