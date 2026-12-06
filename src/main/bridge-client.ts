// Mundo MAIN: conversa com o mundo isolado (chrome.storage) por postMessage.
import { DEFAULT_SETTINGS, type Settings } from "./redact";
import type { RunRecord } from "./types";

export const SOURCE = "roguecompanion";
export type BridgeOp = "getSettings" | "mergeSettings" | "getRuns" | "upsertRun";
export type BridgeRequest = { source: typeof SOURCE; dir: "req"; id: string; op: BridgeOp; value?: unknown };
export type BridgeResponse = { source: typeof SOURCE; dir: "res"; id: string; value?: unknown; error?: string };

let counter = 0;
const target = () => (location.origin && location.origin !== "null" ? location.origin : "*");

function request(op: BridgeOp, value?: unknown, timeoutMs = 1000): Promise<BridgeResponse | null> {
  const id = `${Date.now()}-${++counter}`;
  return new Promise((resolve) => {
    const onMsg = (ev: MessageEvent) => {
      const d = ev.data as BridgeResponse;
      if (ev.origin !== location.origin || !d || d.source !== SOURCE || d.dir !== "res" || d.id !== id) return;
      cleanup();
      resolve(d);
    };
    const cleanup = () => { window.removeEventListener("message", onMsg); clearTimeout(timer); };
    const timer = setTimeout(() => { cleanup(); resolve(null); }, timeoutMs);
    window.addEventListener("message", onMsg);
    const msg: BridgeRequest = { source: SOURCE, dir: "req", id, op, value };
    window.postMessage(msg, target());
  });
}

export async function loadSettings(timeoutMs = 1000): Promise<Settings> {
  const r = await request("getSettings", undefined, timeoutMs);
  if (!r || r.error || !r.value || typeof r.value !== "object") return { ...DEFAULT_SETTINGS };
  return { ...DEFAULT_SETTINGS, ...(r.value as Partial<Settings>) };
}

export function saveSettings(p: Partial<Settings>): void {
  void request("mergeSettings", p);
}

export async function loadRuns(timeoutMs = 1000): Promise<RunRecord[]> {
  const r = await request("getRuns", undefined, timeoutMs);
  return r && !r.error && Array.isArray(r.value) ? (r.value as RunRecord[]) : [];
}

export function saveRun(run: RunRecord): void {
  void request("upsertRun", run);
}
