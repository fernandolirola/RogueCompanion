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
        case "cardArt": {
          if (!chrome?.runtime?.sendMessage) return reply(req.id, undefined, "sem runtime");
          const r = (await chrome.runtime.sendMessage({ op: "cardImage", ...(req.value as object) })) as { value?: string; error?: string } | undefined;
          return reply(req.id, r?.value, r?.error);
        }
        case "clearArt": {
          if (!chrome?.runtime?.sendMessage) return reply(req.id, undefined, "sem runtime");
          const r = (await chrome.runtime.sendMessage({ op: "clearArt" })) as { value?: number; error?: string } | undefined;
          return reply(req.id, r?.value, r?.error);
        }
        case "checkUpdate":
        case "reloadExtension": {
          if (!chrome?.runtime?.sendMessage) return reply(req.id, undefined, "sem runtime");
          const r = (await chrome.runtime.sendMessage({ op: req.op, force: req.value === true })) as { value?: unknown; error?: string } | undefined;
          return reply(req.id, r?.value, r?.error);
        }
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
