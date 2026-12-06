// Captura a cena do Phaser: Systems.step chama sceneUpdate.call(scene) a cada quadro.
// Function.prototype.call é substituída só até achar a cena ou até o timeout.

export function isBattleScene(o: unknown): boolean {
  if (o === null || typeof o !== "object") return false;
  const s = o as Record<string, unknown>;
  return typeof s.getEnemyField === "function" && typeof s.getPlayerParty === "function";
}

export function captureScene(isScene: (o: unknown) => boolean, timeoutMs = 3000): Promise<unknown | null> {
  return new Promise((resolve) => {
    const orig = Function.prototype.call;
    let done = false;
    const finish = (value: unknown | null) => {
      if (done) return;
      done = true;
      Function.prototype.call = orig;
      clearTimeout(timer);
      resolve(value);
    };
    Function.prototype.call = function (this: Function, thisArg: unknown, ...args: unknown[]) {
      if (!done) {
        let hit = false;
        try { hit = isScene(thisArg); } catch { /* ignora objetos estranhos */ }
        if (hit) finish(thisArg);
      }
      return Reflect.apply(this, thisArg, args);
    } as typeof orig;
    const timer = setTimeout(() => finish(null), timeoutMs);
  });
}
