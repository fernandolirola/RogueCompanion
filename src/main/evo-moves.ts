// Evolução que exige um golpe (Clobbopus com Taunt) ou um golpe de um tipo: o jogo confere os 4 golpes ao subir de nível.
import { tx } from "./i18n";
import type { MonSnap, MoveSnap } from "./types";

/** Pontos que o golpe da evolução soma na troca: acima do que qualquer golpe comum costuma render. */
export const EVO_GAIN = 8;
/** Só vale gastar um Memory Mushroom quando a evolução está a no máximo tantos níveis. */
export const EVO_NEAR = 10;

const fits = (m: MoveSnap, n: { move?: number; type?: number }) => (n.move !== undefined ? m.id === n.move : m.type === n.type && !m.converted);

/** A evolução que este golpe libera, ou undefined. */
export const evoOf = (mon: MonSnap, m: MoveSnap) => mon.evoNeeds?.find((n) => fits(m, n));

/** O conjunto permite evoluir? Sempre true quando a evolução não depende de golpe. */
export const canEvolveWith = (mon: MonSnap, set: MoveSnap[]) => !mon.evoNeeds?.length || set.some((m) => evoOf(mon, m));

/** "Grapploct no Nv35", ou "ao subir de nível" quando o nível já chegou. */
export function evoWhen(mon: MonSnap, m: MoveSnap): string {
  const n = evoOf(mon, m);
  return n ? `${n.into} ${n.level > mon.level ? tx`no Nv${n.level}` : tx("ao subir de nível")}` : "";
}
