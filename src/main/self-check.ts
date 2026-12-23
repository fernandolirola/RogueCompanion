import { tx } from "./i18n";
/** Leitura do jogo a conferir. ok: true funciona, false falhou, null não dá para saber agora. */
export type Check = { label: string; ok: () => boolean | null };

/** Falhas seguidas até avisar: telas que ainda estão abrindo falham uma ou duas vezes. */
export const CHECK_FAILS = 8;

/**
 * Confere as leituras do jogo e devolve as que pararam de funcionar. O que já funcionou uma vez não é lido de novo:
 * o código do jogo não muda com a página aberta.
 */
export function createSelfCheck(): (checks: Check[]) => string[] {
  const fails = new Map<string, number>();
  const good = new Set<string>();
  return (checks) => {
    for (const c of checks) {
      if (good.has(c.label)) continue;
      let ok: boolean | null;
      try { ok = c.ok(); } catch { ok = false; }
      if (ok === null) continue;
      if (ok) { good.add(c.label); fails.delete(c.label); } else fails.set(c.label, (fails.get(c.label) ?? 0) + 1);
    }
    return [...fails].filter(([, n]) => n >= CHECK_FAILS).map(([label]) => label);
  };
}

export const brokenText = (labels: string[]) =>
  labels.length ? tx`O jogo foi atualizado e isto parou de funcionar: ${labels.join(", ")}. O resto continua normal. Veja em ⚙ se há versão nova.` : null;
