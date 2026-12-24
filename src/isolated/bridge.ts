import type { BridgeRequest, BridgeResponse } from "../main/bridge-client";
import type { RunRecord } from "../main/types";

const SOURCE = "roguecompanion";
const MAX_RUNS = 200;

export type StorageLike = {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

function installBridge(storage: StorageLike, win: Window = window, allowedOrigin = "https://pokerogue.net"): () => void {
  const reply = (id: string, value?: unknown, error?: string) => {
    const msg: BridgeResponse = { source: SOURCE, dir: "res", id, value, error };
    win.postMessage(msg, allowedOrigin);
  };

  /** Repassa o pedido ao service worker. */
  const ask = async (id: string, msg: object) => {
    if (!chrome?.runtime?.sendMessage) return reply(id, undefined, "sem runtime");
    const r = (await chrome.runtime.sendMessage(msg)) as { value?: unknown; error?: string } | undefined;
    reply(id, r?.value, r?.error);
  };

  const handle = async (req: BridgeRequest) => {
    try {
      switch (req.op) {
        case "getSettings":
          return reply(req.id, (await storage.get("settings")).settings ?? null);
        case "mergeSettings": {
          const cur = ((await storage.get("settings")).settings ?? {}) as Record<string, unknown>;
          await storage.set({ settings: { ...cur, ...(req.value as object) } });
          return reply(req.id, true);
        }
        case "cardArt":
          return await ask(req.id, { op: "cardImage", ...(req.value as object) });
        case "clearArt":
          return await ask(req.id, { op: "clearArt" });
        case "checkUpdate":
        case "reloadExtension":
          return await ask(req.id, { op: req.op, force: req.value === true });
        case "getRuns":
          return reply(req.id, (await storage.get("runs")).runs ?? []);
        case "upsertRun": {
          const run = req.value as RunRecord;
          const runs = (((await storage.get("runs")).runs ?? []) as RunRecord[]).filter((r) => r.id !== run.id);
          runs.push(run);
          await storage.set({ runs: runs.slice(-MAX_RUNS) });
          return reply(req.id, true);
        }
      }
    } catch (e) {
      reply(req.id, undefined, String(e));
    }
  };

  const onMsg = (ev: MessageEvent) => {
    const d = ev.data as BridgeRequest;
    if (ev.origin !== allowedOrigin) return;
    if (!d || d.source !== SOURCE || d.dir !== "req" || typeof d.id !== "string") return;
    void handle(d);
  };
  win.addEventListener("message", onMsg);
  return () => win.removeEventListener("message", onMsg);
}

declare const chrome: { storage?: { local?: StorageLike }; runtime?: { sendMessage?(m: unknown): Promise<unknown> } } | undefined;
if (typeof chrome !== "undefined" && chrome?.storage?.local) {
  installBridge(chrome.storage.local);
}
