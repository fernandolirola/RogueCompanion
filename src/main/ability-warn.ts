// Habilidades do inimigo que mudam a conta da jogada. O jogo mostra a habilidade, então vale sem informação escondida.
import { lazy } from "./i18n";
import type { MonSnap } from "./types";

const WARN: Record<string, string> = lazy({
  Sturdy: "Com HP cheio, fica com 1 HP em vez de cair",
  Multiscale: "Com HP cheio, leva metade do dano",
  "Shadow Shield": "Com HP cheio, leva metade do dano",
  Disguise: "O primeiro golpe só quebra o disfarce",
  "Ice Face": "O primeiro golpe físico só quebra o gelo",
  "Wonder Guard": "Só leva dano de golpe super efetivo",
  Unaware: "Ignora os seus aumentos de atributo",
  "Magic Bounce": "Devolve golpes de status",
  "Rough Skin": "Golpe de contato machuca quem bate",
  "Iron Barbs": "Golpe de contato machuca quem bate",
  Moxie: "Fica mais forte a cada nocaute",
  "Beast Boost": "Fica mais forte a cada nocaute",
  "Speed Boost": "Fica mais rápido a cada turno",
  Regenerator: "Recupera HP ao sair de campo",
});

export const abilityWarning = (m: MonSnap | undefined): string | null => (m ? WARN[m.abilityName] ?? null : null);

/** O primeiro golpe não nocauteia: Sturdy com HP cheio, ou disfarce ainda inteiro. */
export function blocksFirstKo(m: MonSnap): boolean {
  const full = m.hpFraction >= 0.999;
  if (m.abilityName === "Sturdy") return full;
  if (m.abilityName === "Disguise") return !/busted/i.test(m.formName ?? "");
  return false;
}
