import cardArtTable from "./data/cardart.json";
import { DEFAULT_SETTINGS, tabOf, type Settings } from "./redact";
import type { RunRecord } from "./types";

export const SOURCE = "roguecompanion";
export type BridgeOp = "getSettings" | "mergeSettings" | "getRuns" | "upsertRun" | "cardArt" | "clearArt" | "checkUpdate" | "reloadExtension";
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
  const saved = r.value as Partial<Settings>;
  return { ...DEFAULT_SETTINGS, ...saved, tab: tabOf(saved.tab) ?? DEFAULT_SETTINGS.tab };
}

/** Carta mais rara de cada espécie (tools/make_cardart.py): [url da imagem, 1 se a arte cobre a carta inteira]. */
const CARD_ART = cardArtTable as unknown as Record<string, [string, number]>;
/** kind "card": ilustração recortada de uma carta full art; "official": arte oficial (fundo transparente) da PokéAPI. */
export type CardArt = { src: string; kind: "card" | "official" };
const OFFICIAL = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/";

/** Formas regionais e especiais (id do PokeRogue) na numeração da PokéAPI. */
const REGIONAL_ART: Record<number, number> = { 2019: 10091, 2027: 10101, 2037: 10103, 2050: 10105, 2052: 10107, 2074: 10109, 2088: 10112, 2658: 10116, 2670: 10061, 4052: 10161, 4077: 10162, 4079: 10164, 4083: 10166, 4144: 10169, 4145: 10170, 4146: 10171, 4222: 10173, 4263: 10174, 4554: 10176, 4562: 10179, 4618: 10180, 6058: 10229, 6100: 10231, 6211: 10234, 6215: 10235, 6550: 10247, 6570: 10238, 8128: 10250, 8194: 10253, 8901: 10272 };

/**
 * Arte da espécie: a carta quando ela é full art (a ilustração cobre a carta e fica nítida no recorte),
 * senão a arte oficial. null quando a imagem falhou.
 */
export async function loadCardArt(id: number, big = false): Promise<CardArt | null> {
  const e = CARD_ART[String(id)];
  if (e && e[1] === 1) {
    // Versão grande da mesma carta (pokemontcg: _hires.png; scrydex: /large).
    const url = big ? e[0].replace(/\.png$/, "_hires.png").replace(/\/small$/, "/large") : e[0];
    const r = await request("cardArt", { url, crop: "full", width: big ? 640 : 0 }, 45000);
    if (r && !r.error && typeof r.value === "string") return { src: r.value, kind: "card" };
  }

  const r = await request("cardArt", { url: `${OFFICIAL}${REGIONAL_ART[id] ?? id % 2000}.png`, crop: "none", width: big ? 475 : 240 }, 45000);
  return !r || r.error || typeof r.value !== "string" ? null : { src: r.value, kind: "official" };
}

/** Apaga o cache de artes do service worker. */
export async function clearArtCache(): Promise<boolean> {
  const r = await request("clearArt", undefined, 10000);
  return !!r && !r.error;
}

export type UpdateInfo = { current: string; latest: { version: string; url: string } | null };
/** Versão instalada e a mais nova no GitHub (latest null: já é a última). null quando não deu para consultar. */
export async function checkUpdate(force = false): Promise<UpdateInfo | null> {
  const r = await request("checkUpdate", force, 15000);
  return r && !r.error && r.value ? (r.value as UpdateInfo) : null;
}

export async function reloadExtension(): Promise<boolean> {
  const r = await request("reloadExtension", undefined, 5000);
  return !!r && !r.error;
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
