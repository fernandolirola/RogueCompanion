// Procura a versão mais nova no GitHub. O painel só oferece o zip: gravar os arquivos daqui faz o antivírus acusar a extensão.
const REPO = "fernandolirola/RogueCompanion";

export type Release = { version: string; url: string };

/** a é mais nova que b? Só números separados por ponto, como no manifest. */
export function isNewer(a: string, b: string): boolean {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

/** Lê a resposta de /releases/latest. null quando não há versão válida ou zip nela. */
export function parseRelease(json: unknown): Release | null {
  const r = json as { tag_name?: unknown; assets?: { name?: unknown; browser_download_url?: unknown }[] } | null;
  const version = /^v?(\d+(?:\.\d+){1,3})$/.exec(String(r?.tag_name ?? ""))?.[1];
  const a = Array.isArray(r?.assets) ? r.assets.find((x) => /^RogueCompanion.*\.zip$/.test(String(x?.name))) : undefined;
  const url = String(a?.browser_download_url ?? "");
  if (!version || !url.startsWith(`https://github.com/${REPO}/releases/download/`)) return null;
  return { version, url };
}

export async function latestRelease(): Promise<Release | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return parseRelease(await r.json());
}
