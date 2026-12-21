// Monta páginas de prévia do painel com os estados falsos e tira capturas com Playwright.
// Uso: node tools/preview/shoot.mjs [saída]  (padrão .impeccable/review)
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const out = resolve(process.argv[2] ?? ".impeccable/review");
mkdirSync(out, { recursive: true });
const bundle = resolve(out, "_fixtures.mjs");
await build({ entryPoints: ["tools/preview/fixtures.ts"], bundle: true, platform: "node", format: "esm", outfile: bundle, logLevel: "error" }).catch(() => process.exit(1));
const { scenes, CSS } = await import(pathToFileURL(bundle).href);

const SKIN = "https://pokerogue.net/images/ui/windows/window_1.png";
const page = (body) => `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap" rel="stylesheet">
<style>@font-face{font-family:"emerald";src:url(https://pokerogue.net/fonts/pokemon-emerald-pro.ttf)}html,body{margin:0;background:#000}</style></head><body>
<div id="h" style="--win-img:url(${SKIN});--win-e:#C73625;--win-i:#7A3033;--win-c:#362D3E"></div>
<script>const r=document.getElementById("h").attachShadow({mode:"open"});r.innerHTML=${JSON.stringify(`<style>${CSS}</style><aside class="rc${/class="MINI/.test(body) ? ` mini${/class="MINI float/.test(body) ? " float" : ""}` : ""}"><div class="top"><header><div class="logo">Rogue<span>Companion</span></div><span class="dot on"></span><div class="tools"><button class="gear">⚙</button></div></header><nav role="tablist"><button role="tab" aria-selected="true">Batalha</button><button role="tab">Run</button><button role="tab">Dex</button><button role="tab">Recompensas</button></nav></div>${/class="MINI/.test(body) ? `<div class="mini-bar"><div class="mini-list">${body.replace(/^.*?class="MINI[^>]*>|<\/div>$/g, "")}</div><button class="gear">▣</button></div>` : `<div role="tabpanel" id="rc-body-battle">${body}</div>`}</aside>`)};</script></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || "C:/Users/USUARIO/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe" });
const ctx = await browser.newContext({ viewport: { width: 340, height: 1000 }, deviceScaleFactor: 2 });
for (const [name, html] of Object.entries(scenes())) {
  const file = resolve(out, `${name}.html`);
  writeFileSync(file, page(html));
  const p = await ctx.newPage();
  if (name === "mini") await p.setViewportSize({ width: 1100, height: 120 });
  if (name === "minifloat") await p.setViewportSize({ width: 400, height: 160 });
  // O site do jogo não manda cabeçalho CORS; sem isto a fonte cai no system-ui sem aviso.
  await p.route("https://pokerogue.net/fonts/**", async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, headers: { ...res.headers(), "access-control-allow-origin": "*" } }); });
  await p.goto(pathToFileURL(file).href, { waitUntil: "networkidle" });
  const ok = await p.evaluate(async () => { await document.fonts.ready; await document.fonts.load('24px "emerald"'); return document.fonts.check('24px "emerald"'); });
  if (!ok) { console.error("Fonte emerald não carregou"); process.exit(1); }
  await p.screenshot({ path: resolve(out, `${name}.png`), fullPage: false });
  console.log(`${name}.png`);
}
await browser.close();
