/** Pesos das decisões do painel em batalha. Ajustados por simulação; mexer só com medição antes e depois. */
export const T = {
  /** Nota de uma luta: vitória, HP perdido, chance de cair e turnos. */
  win: 3, lost: 1.2, faint: 1.5, turn: 0.12,
  /** Ganho mínimo de nota para sugerir troca. */
  switchMargin: 0.4,
  /** Golpe de status: ganho para aparecer, para virar a jogada, e quanto vale um boost contra os próximos do treinador. */
  planMargin: 0.12, planMain: 0.5, boostLeft: 0.1,
  /** Chance de vencer abaixo da qual preparar não vale. */
  hopeless: 0.1,
  /** Cura: HP abaixo do qual entra, e chance de vencer abaixo da qual vira a jogada. */
  healAt: 0.5, healMain: 0.6,
  /** Inclinação do ritmo em luta longa. */
  pace: 4,
  /** Golpe do inimigo com chance menor que esta não conta para quem entra. */
  entryMin: 0.15,
  /** Dupla: corrida de cada um, dano que sobra e cair neste turno. */
  pairWin: 0.25, pairFrac: 0.3, pairDown: 0.5,
};
