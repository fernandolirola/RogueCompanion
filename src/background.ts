// Arte de carta do TCG (opcional, ligada nas opções). A carta de cada espécie vem de data/cardart.json; aqui só
// baixa a imagem pelo service worker, que não sofre o CSP do jogo, e devolve como data URL.
import { isNewer, latestRelease, type Release } from "./updater";

declare const chrome: {
  runtime: { reload(): void; getManifest(): { version: string }; onMessage: { addListener(cb: (msg: unknown, sender: unknown, send: (r: unknown) => void) => boolean | void): void } };
  storage: { local: { get(k: string): Promise<Record<string, unknown>>; set(v: Record<string, unknown>): Promise<void>; remove(k: string[]): Promise<void> } };
};

const IMG_CACHE = "rc-card-art-v5";

/** Apaga os caches de arte (todas as versões) e os endereços guardados por versões antigas. keepCurrent: só as antigas. */
async function clearArtCache(keepCurrent: boolean): Promise<number> {
  const names = (await caches.keys()).filter((n) => n.startsWith("rc-card-art-") && (!keepCurrent || n !== IMG_CACHE));
  await Promise.all(names.map((n) => caches.delete(n)));
  await chrome.storage.local.remove(["cardArt", "cardArtUrls", "cardArtPicks"]);
  inflight.clear();
  return names.length;
}

/** Só baixa dos CDNs de imagens de carta conhecidos. */
const HOSTS = ["images.pokemontcg.io", "images.scrydex.com", "raw.githubusercontent.com"];
type Crop = "full" | "window" | "none";
const inflight = new Map<string, Promise<string>>();
void clearArtCache(true);

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** fetch com tempo limite, novas tentativas com espera exponencial e jitter, e respeito ao Retry-After. */
async function robustFetch(url: string, init: RequestInit = {}, tries = 5): Promise<Response> {
  let last = "";
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
      if (r.ok) return r;
      last = `HTTP ${r.status}`;
      if (r.status !== 429 && r.status < 500) break;
      const after = Number(r.headers.get("Retry-After"));
      if (i < tries - 1) await sleep(after > 0 ? Math.min(after, 10) * 1000 : 250 * 2 ** i + Math.random() * 250);
    } catch (e) {
      last = e instanceof Error ? e.name : String(e);
      if (i < tries - 1) await sleep(250 * 2 ** i + Math.random() * 250);
    }
  }
  throw new Error(last || "falhou");
}

/**
 * Recorta só a ilustração e regrava em WebP: de ~160 KB em PNG para ~10 KB, o que pesa pouco no HTML do painel.
 * full: carta full art (pega o topo); window: janela da arte das cartas comuns; none: a imagem inteira.
 */
async function cropArt(png: Blob, crop: Crop, width: number): Promise<Blob> {
  const bmp = await createImageBitmap(png);
  const { width: w, height: h } = bmp;
  const [x, y, cw, ch] = crop === "full" ? [0, h * 0.1, w, h * 0.42] : crop === "window" ? [w * 0.08, h * 0.1, w * 0.84, h * 0.37] : [0, 0, w, h];
  // width: largura final (0 = a do recorte); nunca amplia além do original.
  const scale = width > 0 ? Math.min(1, width / cw) : 1;
  const cv = new OffscreenCanvas(Math.round(cw * scale), Math.round(ch * scale));
  const g = cv.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, x, y, cw, ch, 0, 0, cv.width, cv.height);
  bmp.close();
  return cv.convertToBlob({ type: "image/webp", quality: width > 0 ? 0.85 : 0.78 });
}

/** Arte recortada pelo Cache API do service worker: baixa e recorta uma vez, fica guardada entre sessões. */
async function imageDataUrl(url: string, crop: Crop, width: number): Promise<string> {
  const cache = await caches.open(IMG_CACHE);
  const key = `${url}#${crop}${width}`;
  let r = await cache.match(key);
  if (!r) {
    const src = await robustFetch(url, { headers: { Accept: "image/avif,image/webp,image/png,image/*" }, cache: "force-cache" }, 3);
    const webp = await cropArt(await src.blob(), crop, width);
    r = new Response(webp, { headers: { "Content-Type": "image/webp" } });
    await cache.put(key, r.clone());
  }
  const b = await r.blob();
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${b.type || "image/webp"};base64,${btoa(bin)}`;
}

function cardImage(url: string, crop: Crop, width: number): Promise<string> {
  let host = "";
  try { host = new URL(url).hostname; } catch { /* inválida */ }
  if (!HOSTS.includes(host)) return Promise.reject(new Error("host"));
  const k = `${url}|${crop}|${width}`;
  let p = inflight.get(k);
  if (!p) {
    p = imageDataUrl(url, crop, width).finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}

const UPDATE_EVERY = 60 * 60 * 1000;

/** Versão mais nova no GitHub, ou null se esta já é a última. Consulta no máximo uma vez por hora, salvo force. */
async function checkUpdate(force: boolean): Promise<{ current: string; latest: Release | null }> {
  const current = chrome.runtime.getManifest().version;
  let seen = (await chrome.storage.local.get("updateSeen")).updateSeen as { at: number; release: Release | null } | undefined;
  if (force || !seen || Date.now() - seen.at > UPDATE_EVERY) {
    seen = { at: Date.now(), release: await latestRelease() };
    await chrome.storage.local.set({ updateSeen: seen });
  }
  return { current, latest: seen.release && isNewer(seen.release.version, current) ? seen.release : null };
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  const m = msg as { op?: string; url?: string; crop?: string; width?: number; force?: boolean };
  if (m?.op === "clearArt") {
    clearArtCache(false).then((n) => send({ value: n }), (e) => send({ error: String(e) }));
    return true;
  }
  if (m?.op === "checkUpdate") {
    checkUpdate(!!m.force).then((v) => send({ value: v }), (e) => send({ error: String(e) }));
    return true;
  }
  // Lê de novo os arquivos da pasta, depois que o usuário extraiu o zip por cima.
  if (m?.op === "reloadExtension") { send({ value: true }); setTimeout(() => chrome.runtime.reload(), 200); return; }
  if (m?.op !== "cardImage" || typeof m.url !== "string") return;
  const crop: Crop = m.crop === "full" || m.crop === "window" ? m.crop : "none";
  cardImage(m.url, crop, Math.max(0, Math.min(1200, Number(m.width) || 0))).then((d) => send({ value: d }), (e) => send({ error: String(e) }));
  return true;
});
