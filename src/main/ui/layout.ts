// Modo Lateral: jogo encostado à esquerda, painel na faixa da direita, nunca por cima do jogo.

const MIN_SIDE_WIDTH = 340;
const MIN_GAME_WIDTH = 320;
/** Altura da faixa do modo compacto (o CSS também usa). */
export const STRIP_HEIGHT = 64;

export function sideWidth(innerWidth: number, innerHeight: number): number {
  return Math.max(MIN_SIDE_WIDTH, innerWidth - Math.round((innerHeight * 16) / 9));
}

type GameLike = { scale?: { refresh?: () => void } } | null | undefined;

let frame = 0, timers: number[] = [];

export function applyLayout(mode: "side" | "float" | "strip", app: HTMLElement, panel: HTMLElement, game: unknown, chosenWidth: number | null = null): void {
  if (mode === "strip") {
    // Faixa embaixo do jogo: tira pouca altura e devolve a largura toda.
    Object.assign(app.style, { alignSelf: "flex-start", margin: "0", justifyContent: "", flex: "none", width: "100%", height: `${innerHeight - STRIP_HEIGHT}px` });
    panel.style.width = "";
  } else if (mode === "side") {
    const w = Math.max(MIN_SIDE_WIDTH, Math.min(innerWidth - MIN_GAME_WIDTH, chosenWidth ?? sideWidth(innerWidth, innerHeight)));
    Object.assign(app.style, { alignSelf: "flex-start", margin: "0", justifyContent: "flex-start", flex: "none", width: `${innerWidth - w}px`, height: "100%" });
    panel.style.width = `${w}px`;
  } else {
    Object.assign(app.style, { alignSelf: "", margin: "", justifyContent: "", flex: "", width: "", height: "100%" });
    panel.style.width = "";
  }
  // Uma chamada só pode chegar antes do jogo terminar de se ajustar; repetir até 1 s.
  const refresh = () => {
    try { (game as GameLike)?.scale?.refresh?.(); } catch { /* jogo sem scale */ }
  };
  // Arrastar a borda chama isto a cada movimento: só a última leva de ajustes fica na fila.
  cancelAnimationFrame(frame);
  timers.forEach(clearTimeout);
  frame = requestAnimationFrame(refresh);
  timers = [300, 1000].map((ms) => window.setTimeout(refresh, ms));
}
