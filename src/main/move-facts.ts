// Golpes cuja condição é uma função no código do jogo (src/data/moves/move.ts) e não dá para ler pelos atributos.
import type { MoveSnap } from "./types";

const ids = (cond: NonNullable<MoveSnap["cond"]>, list: number[]) => list.map((id) => [id, cond] as const);

export const MOVE_COND: Record<number, MoveSnap["cond"]> = Object.fromEntries([
  // Fake Out, First Impression, Mat Block.
  ...ids("first", [252, 660, 561]),
  // Dream Eater, Nightmare.
  ...ids("foeAsleep", [138, 171]),
  // Snore, Sleep Talk.
  ...ids("selfAsleep", [173, 214]),
  // Sucker Punch, Thunderclap.
  ...ids("foeAttacks", [389, 909]),
  // No Retreat; Burn Up e Double Shock (gastam o tipo); Gigaton Hammer e Blood Moon (não repetem); Spit Up e Swallow (pedem Stockpile).
  ...ids("once", [748]), ...ids("ownType", [682, 892]), ...ids("alternate", [893, 901]), ...ids("stock", [255, 256]),
  // Last Resort, Upper Hand, Belch, Counter, Mirror Coat, Metal Burst, Comeuppance, Synchronoise, Steel Roller.
  ...ids("rare", [387, 918, 562, 68, 243, 368, 894, 485, 798]),
]);

/** Golpes que usam o status de alguém: Facade (o seu), Hex e Infernal Parade (o do alvo). */
export const FACADE = 263;
export const HEX_LIKE = [506, 844];
/** Rest: cura tudo e dorme 2 turnos. */
export const REST = 156;
/** Future Sight e Doom Desire acertam dois turnos depois. */
export const DELAYED = [248, 353];
/** Golpes que nunca derrubam: False Swipe e Hold Back. */
export const NEVER_KO = [206, 610];
/** Reflect, Light Screen, Aurora Veil. */
export const SCREENS: Record<number, "phys" | "spec" | "both"> = { 115: "phys", 113: "spec", 694: "both" };
/** Aqua Ring e Ingrain curam 1/16 por turno. */
export const REGEN = [392, 275];
/** Golpes que nocauteiam ou sacrificam quem usa sem causar dano: Memento, Healing Wish, Lunar Dance. */
export const SELF_FAINT = [262, 361, 461];
