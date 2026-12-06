// Nota simples das opções da tela de recompensa para o time atual.
import type { MonSnap, RewardOption } from "./types";

export type ScoredReward = { name: string; score: number; reason: string };

const NEUTRAL = 50;

export function scoreRewards(options: RewardOption[], party: MonSnap[]): ScoredReward[] {
  const hurt = [...party].sort((a, b) => a.hpFraction - b.hpFraction)[0];
  const scored = options.map((o): ScoredReward => {
    switch (o.kind) {
      case "heal": {
        if (!hurt || hurt.hpFraction >= 1) return { name: o.name, score: 10, reason: "o time está com HP cheio" };
        const pct = Math.round(hurt.hpFraction * 100);
        return { name: o.name, score: 100 - pct, reason: `cura o ${hurt.name}, que está com ${pct}% de HP` };
      }
      case "held":
        return { name: o.name, score: NEUTRAL, reason: "item para um Pokémon segurar" };
      case "ball":
        return { name: o.name, score: NEUTRAL - 10, reason: "mais Poké Bolas para capturar" };
      default:
        return { name: o.name, score: NEUTRAL, reason: o.description || "efeito descrito no jogo" };
    }
  });
  return scored.sort((a, b) => b.score - a.score);
}
