import type { Settings, Tab } from "../redact";
import { CSS } from "./styles";
import { HIDDEN_STATE_TEXT, esc } from "./text";
import { applyLayout } from "./layout";

const CHEAT_TITLE = "Mostrar informação escondida?";
const CHEAT_TEXT = "Isso mostra IVs, natureza e golpes do inimigo que o jogo esconde. É uma vantagem que o jogo normal não dá e equivale a trapaça. Continua bloqueado no Daily Run.";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "battle", label: "Batalha" },
  { id: "run", label: "Run" },
  { id: "dex", label: "Dex" },
  { id: "rewards", label: "Recompensas" },
];

export type PanelOpts = {
  settings: Settings;
  save: (p: Partial<Settings>) => void;
  onSettings?: (s: Settings) => void;
  onTab?: (tab: Tab) => void;
  app?: HTMLElement | null;
  game?: unknown;
  theme?: { windowImage: string; colors: { edge: string; inner: string; center: string } };
};


const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Aceita só chaves conhecidas com o tipo certo; o resto do arquivo é ignorado. */
export function parseBackup(raw: unknown): Partial<Settings> | null {
  const s = (raw as { roguecompanion?: unknown; settings?: Record<string, unknown> } | null);
  if (!s || s.roguecompanion !== 1 || typeof s.settings !== "object" || !s.settings) return null;
  const v = s.settings, out: Partial<Settings> = {};
  if (v.mode === "side" || v.mode === "float") out.mode = v.mode;
  if (TABS.some((t) => t.id === v.tab)) out.tab = v.tab as Tab;
  if (typeof v.shinySound === "boolean") out.shinySound = v.shinySound;
  if (v.sideWidth === null || isNum(v.sideWidth)) out.sideWidth = v.sideWidth as number | null;
  const r = v.floatRect as Record<string, unknown> | null | undefined;
  if (r === null) out.floatRect = null;
  else if (r && isNum(r.x) && isNum(r.y) && isNum(r.w) && isNum(r.h)) out.floatRect = { x: r.x, y: r.y, w: r.w, h: r.h };
  if (Array.isArray(v.hunt) && v.hunt.every((x) => Number.isInteger(x) && x > 0)) out.hunt = [...new Set(v.hunt as number[])];
  return Object.keys(out).length ? out : null;
}

export function mountPanel(opts: PanelOpts) {
  const settings: Settings = { ...opts.settings };
  const host = document.createElement("div");
  host.id = "roguecompanion-host";
  document.body.appendChild(host);
  const root = host.attachShadow({ mode: "open" });
  if (opts.theme) {
    host.style.cssText = `--win-img:url(${opts.theme.windowImage});--win-e:${opts.theme.colors.edge};--win-i:${opts.theme.colors.inner};--win-c:${opts.theme.colors.center}`;
  }

  root.innerHTML = `<style>${CSS}</style>
<aside class="rc" aria-label="RogueCompanion">
  <div class="grip" aria-hidden="true"></div>
  <div class="top">
    <header>
      <div class="logo">Rogue<span>Companion</span></div>
      <span class="dot off" aria-hidden="true"></span>
      <div class="tools">
        <div class="seg" role="group" aria-label="Posição do painel">
          <button type="button" data-mode="side" title="Lateral" aria-label="Lateral">▮</button><button type="button" data-mode="float" title="Flutuante" aria-label="Flutuante">❐</button>
        </div>
        <button type="button" class="gear" aria-label="Opções" aria-expanded="false" aria-controls="rc-opts">⚙</button>
      </div>
    </header>
    <div class="opts" id="rc-opts" hidden>
      <label class="switch"><input type="checkbox" role="switch" id="rc-hidden"> Mostrar informação escondida</label>
      <label class="switch"><input type="checkbox" role="switch" id="rc-sound"> Som quando aparecer shiny</label>
      <span class="chip hidden-state off">${HIDDEN_STATE_TEXT.off}</span>
      <div class="bk"><button type="button" class="btn" data-act="export-settings">Exportar configurações</button><button type="button" class="btn" data-act="import-settings">Importar</button><input type="file" accept="application/json,.json" id="rc-import" hidden></div>
      <span class="meta bk-msg" role="status"></span>
      <span class="meta">Alt+R mostra ou esconde o painel.</span>
    </div>
    <nav role="tablist">${TABS.map((t) => `<button type="button" role="tab" data-tab="${t.id}" id="rc-tab-${t.id}" aria-controls="rc-body-${t.id}">${t.label}<span class="badge" hidden></span></button>`).join("")}</nav>
  </div>
  ${TABS.map((t) => `<div role="tabpanel" id="rc-body-${t.id}" aria-labelledby="rc-tab-${t.id}" hidden></div>`).join("")}
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="rc-dlg-title" hidden tabindex="-1">
    <div class="box">
      <h3 id="rc-dlg-title">${CHEAT_TITLE}</h3>
      <p>${CHEAT_TEXT}</p>
      <div class="acts"><button type="button" data-act="cancel">Cancelar</button><button type="button" data-act="accept">Mostrar mesmo assim</button></div>
    </div>
  </div>
</aside>`;

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const rc = $<HTMLElement>(".rc");
  const sw = $<HTMLInputElement>("#rc-hidden");
  const dlg = $<HTMLElement>("[role=dialog]");
  const chip = $<HTMLElement>(".hidden-state");
  const dot = $<HTMLElement>(".dot");
  const gear = $<HTMLElement>(".gear");
  const optsBox = $<HTMLElement>("#rc-opts");
  gear.addEventListener("click", () => {
    optsBox.hidden = !optsBox.hidden;
    gear.setAttribute("aria-expanded", String(!optsBox.hidden));
  });
  let current: Tab = settings.tab;

  const update = (p: Partial<Settings>) => {
    Object.assign(settings, p);
    opts.save(p);
    opts.onSettings?.({ ...settings });
  };
  const sound = $<HTMLInputElement>("#rc-sound");
  sound.checked = settings.shinySound !== false;
  sound.addEventListener("change", () => update({ shinySound: sound.checked }));

  let hiddenPanel = false;
  const relayout = () => {
    if (!opts.app) return;
    // Escondido, o jogo volta ao layout do modo flutuante, que não reserva espaço.
    applyLayout(hiddenPanel ? "float" : settings.mode, opts.app, rc, opts.game, settings.sideWidth);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.key.toLowerCase() !== "r") return;
    const t = e.composedPath()[0] as HTMLElement | undefined;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    e.preventDefault();
    hiddenPanel = !hiddenPanel;
    rc.hidden = hiddenPanel;
    relayout();
  };
  addEventListener("keydown", onKey, true);

  // Backup: tudo menos a info escondida, que sempre passa pelo aviso.
  const bkMsg = $<HTMLElement>(".bk-msg");
  const fileIn = $<HTMLInputElement>("#rc-import");
  $<HTMLElement>("[data-act=export-settings]").addEventListener("click", () => {
    const { showHidden: _s, cheatWarningAccepted: _c, ...rest } = settings;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ roguecompanion: 1, settings: rest }, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "roguecompanion-configuracoes.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    bkMsg.textContent = "Configurações exportadas.";
  });
  $<HTMLElement>("[data-act=import-settings]").addEventListener("click", () => fileIn.click());
  fileIn.addEventListener("change", async () => {
    const f = fileIn.files?.[0];
    fileIn.value = "";
    if (!f) return;
    try {
      const p = parseBackup(JSON.parse(await f.text()));
      if (!p) { bkMsg.textContent = "Arquivo não é um backup do RogueCompanion."; return; }
      update(p);
      sound.checked = settings.shinySound !== false;
      setMode(settings.mode);
      setTab(settings.tab);
      opts.onTab?.(settings.tab);
      relayout();
      bkMsg.textContent = `Importado. Lista de caça: ${settings.hunt.length} Pokémon.`;
    } catch {
      bkMsg.textContent = "Não consegui ler o arquivo.";
    }
  });

  const setMode = (mode: "side" | "float") => {
    rc.classList.toggle("float", mode === "float");
    root.querySelectorAll<HTMLElement>("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    if (mode === "float" && settings.floatRect) {
      const r = settings.floatRect;
      Object.assign(rc.style, { left: `${r.x}px`, top: `${r.y}px`, right: "auto", width: `${r.w}px`, height: `${r.h}px` });
    } else {
      Object.assign(rc.style, { left: "", top: "", right: "", height: "" });
    }
  };

  const setTab = (tab: Tab) => {
    current = tab;
    for (const t of TABS) {
      $<HTMLElement>(`[data-tab=${t.id}]`).setAttribute("aria-selected", String(t.id === tab));
      $<HTMLElement>(`#rc-body-${t.id}`).hidden = t.id !== tab;
    }
  };

  const closeDialog = () => {
    dlg.hidden = true;
    sw.focus();
  };

  root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      const tab = b.dataset.tab as Tab;
      setTab(tab);
      update({ tab });
      opts.onTab?.(tab);
    }),
  );

  root.querySelectorAll<HTMLElement>("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      const mode = b.dataset.mode as "side" | "float";
      if (mode === settings.mode) return;
      update({ mode });
      setMode(mode);
      relayout();
    }),
  );

  sw.addEventListener("click", (e) => {
    if (sw.checked && !settings.cheatWarningAccepted) {
      e.preventDefault();
      sw.checked = false;
      dlg.hidden = false;
      $<HTMLElement>("[data-act=cancel]").focus();
      return;
    }
    update({ showHidden: sw.checked });
  });
  $<HTMLElement>("[data-act=accept]").addEventListener("click", () => {
    sw.checked = true;
    update({ showHidden: true, cheatWarningAccepted: true });
    closeDialog();
  });
  $<HTMLElement>("[data-act=cancel]").addEventListener("click", closeDialog);
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeDialog(); }
  });

  let drag: { dx: number; dy: number } | null = null;
  let grip: { x: number; w: number } | null = null;
  $<HTMLElement>("header").addEventListener("pointerdown", (e) => {
    if (settings.mode !== "float" || (e.target as HTMLElement).closest("button")) return;
    const r = rc.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
  });
  $<HTMLElement>(".grip").addEventListener("pointerdown", (e) => {
    if (settings.mode !== "side") return;
    grip = { x: e.clientX, w: rc.getBoundingClientRect().width };
  });
  const onMove = (e: PointerEvent) => {
    if (drag) Object.assign(rc.style, { left: `${e.clientX - drag.dx}px`, top: `${e.clientY - drag.dy}px`, right: "auto" });
    if (grip) {
      settings.sideWidth = Math.round(grip.w + grip.x - e.clientX);
      relayout();
    }
  };
  const saveFloatRect = () => {
    const r = rc.getBoundingClientRect();
    if (settings.mode === "float" && r.width > 0) {
      update({ floatRect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } });
    }
  };
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const ro = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(saveFloatRect, 400); })
    : null;
  ro?.observe(rc);
  const onUp = () => {
    if (drag) saveFloatRect();
    if (grip) update({ sideWidth: settings.sideWidth });
    drag = null;
    grip = null;
  };
  addEventListener("pointermove", onMove);
  addEventListener("pointerup", onUp);
  addEventListener("resize", relayout);

  sw.checked = settings.showHidden;
  setMode(settings.mode);
  setTab(current);
  relayout();

  return {
    root,
    host,
    setTab,
    currentTab: () => current,
    setBody(tab: Tab, html: string) { $<HTMLElement>(`#rc-body-${tab}`).innerHTML = html; },
    body(tab: Tab): HTMLElement { return $<HTMLElement>(`#rc-body-${tab}`); },
    setHiddenState(state: "on" | "off" | "daily") {
      chip.className = `chip hidden-state ${state}`;
      chip.textContent = HIDDEN_STATE_TEXT[state];
      dot.className = `dot ${state}`;
      dot.title = HIDDEN_STATE_TEXT[state];
    },
    setBadge(tab: Tab, text: string | null) {
      const b = $<HTMLElement>(`[data-tab=${tab}] .badge`);
      b.hidden = !text;
      b.textContent = text ?? "";
    },
    setContext(ctx: { game: unknown; theme?: PanelOpts["theme"] }) {
      opts.game = ctx.game;
      if (ctx.theme) host.style.cssText = `--win-img:url(${ctx.theme.windowImage});--win-e:${ctx.theme.colors.edge};--win-i:${ctx.theme.colors.inner};--win-c:${ctx.theme.colors.center}`;
      relayout();
    },
    showMessage(text: string) { $<HTMLElement>(`#rc-body-${current}`).innerHTML = `<div class="msg" role="status">${esc(text)}</div>`; },
    settings: () => ({ ...settings }),
    updateSettings: (p: Partial<Settings>) => update(p),
    destroy() {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("resize", relayout);
      removeEventListener("keydown", onKey, true);
      ro?.disconnect();
      clearTimeout(resizeTimer);
      host.remove();
    },
  };
}
