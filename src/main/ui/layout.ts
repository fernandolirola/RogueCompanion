// Modo Lateral: jogo encostado à esquerda, painel na faixa da direita, nunca por cima do jogo.

export const MIN_SIDE_WIDTH = 340;
export const MIN_GAME_WIDTH = 320;

export function sideWidth(innerWidth: number, innerHeight: number): number {
  return Math.max(MIN_SIDE_WIDTH, innerWidth - Math.round((innerHeight * 16) / 9));
}

type GameLike = { scale?: { refresh?: () => void } } | null | undefined;

export function applyLayout(mode: "side" | "float", app: HTMLElement, panel: HTMLElement, game: unknown, chosenWidth: number | null = null): void {
  if (mode === "side") {
    const w = Math.max(MIN_SIDE_WIDTH, Math.min(innerWidth - MIN_GAME_WIDTH, chosenWidth ?? sideWidth(innerWidth, innerHeight)));
    Object.assign(app.style, { alignSelf: "flex-start", margin: "0", justifyContent: "flex-start", flex: "none", width: `${innerWidth - w}px` });
    panel.style.width = `${w}px`;
  } else {
    Object.assign(app.style, { alignSelf: "", margin: "", justifyContent: "", flex: "", width: "" });
    panel.style.width = "";
  }
  // Uma chamada só pode chegar antes do jogo terminar de se ajustar; repetir até 1 s.
  const refresh = () => {
    try { (game as GameLike)?.scale?.refresh?.(); } catch { /* jogo sem scale */ }
  };
  requestAnimationFrame(refresh);
  setTimeout(refresh, 300);
  setTimeout(refresh, 1000);
}
