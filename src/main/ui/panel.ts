import { parseGoals } from "../earned";
import { getLang, setLang, tx } from "../i18n";
import { checkUpdate, clearArtCache, reloadExtension } from "../bridge-client";
import { tabOf, type Settings, type Tab } from "../redact";
import { CSS } from "./styles";
import { HIDDEN_STATE_TEXT, esc, download } from "./text";
import { miniMessage } from "./mini";
import { applyLayout } from "./layout";

const CHEAT_TITLE = "Mostrar informação escondida?";
const CHEAT_TEXT = "Isso mostra IVs, natureza e golpes do inimigo que o jogo esconde. É uma vantagem que o jogo normal não dá e equivale a trapaça. Continua bloqueado no Daily Run.";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "battle", label: "Agora" },
  { id: "run", label: "Equipe" },
  { id: "daily", label: "Daily" },
  { id: "dex", label: "Dex" },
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
  const tab = tabOf(v.tab);
  if (tab) out.tab = tab;
  if (v.lang === "en" || v.lang === "pt") out.lang = v.lang;
  if (typeof v.shinySound === "boolean") out.shinySound = v.shinySound;
  if (typeof v.catchSound === "boolean") out.catchSound = v.catchSound;
  if (typeof v.compact === "boolean") out.compact = v.compact;
  if (typeof v.dailyReveal === "boolean") out.dailyReveal = v.dailyReveal;
  if (typeof v.cardArt === "boolean") out.cardArt = v.cardArt;
  if (v.sideWidth === null || isNum(v.sideWidth)) out.sideWidth = v.sideWidth as number | null;
  const r = v.floatRect as Record<string, unknown> | null | undefined;
  if (r === null) out.floatRect = null;
  else if (r && isNum(r.x) && isNum(r.y) && isNum(r.w) && isNum(r.h)) out.floatRect = { x: r.x, y: r.y, w: r.w, h: r.h };
  const ids = (x: unknown): x is number[] => Array.isArray(x) && x.every((n) => Number.isInteger(n) && n > 0);
  if (ids(v.hunt)) out.hunt = [...new Set(v.hunt)];
  if (v.huntShiny && typeof v.huntShiny === "object") {
    const ok = Object.entries(v.huntShiny as Record<string, unknown>).filter(([k, t]) => /^[1-9]\d*$/.test(k) && [0, 1, 2, 3].includes(t as number));
    out.huntShiny = Object.fromEntries(ok) as Settings["huntShiny"];
  }
  const goals = parseGoals(v.goals);
  if (goals) out.goals = goals;
  if (ids(v.starterPins)) out.starterPins = [...new Set(v.starterPins)];
  if (ids(v.starterBans)) out.starterBans = [...new Set(v.starterBans)];
  if (Array.isArray(v.folded) && v.folded.every((x) => typeof x === "string")) out.folded = v.folded as string[];
  return Object.keys(out).length ? out : null;
}

/** Textos da casca iguais nos dois idiomas. */
const SAME = new Set(["RogueCompanion", "Rogue", "Companion", "Daily", "Dex"]);

/** Dicas que só existem no title viram alcançáveis pelo teclado: o selo ganha foco e a dica aparece num balão. */
const TIP_SEL = "li[title],span[title],b[title],small[title],em[title],i[title],div.pick[title],div.risk[title],div.threat[title],div.plan[title]";
function focusableTips(scope: HTMLElement): void {
  scope.querySelectorAll<HTMLElement>(TIP_SEL).forEach((el) => { if (!el.hasAttribute("tabindex")) el.tabIndex = 0; });
}

export function mountPanel(opts: PanelOpts) {
  const settings: Settings = { ...opts.settings };
  const host = document.createElement("div");
  host.id = "roguecompanion-host";
  document.body.appendChild(host);
  const root = host.attachShadow({ mode: "open" });
  // O teclado do jogo (Phaser) escuta na window: teclas digitadas num campo do painel não podem chegar lá.
  for (const type of ["keydown", "keyup", "keypress"]) {
    root.addEventListener(type, (e) => {
      const t = e.composedPath()[0] as HTMLElement | undefined;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) e.stopPropagation();
    });
  }
  root.innerHTML = `<style>${CSS}</style>
<aside class="rc" aria-label="RogueCompanion">
  <div class="grip" aria-hidden="true"></div>
  <div class="top">
    <header>
      <div class="logo">Rogue<span>Companion</span></div>
      <span class="dot off" aria-hidden="true"></span><span class="health" tabindex="0" hidden>⚠</span>
      <div class="tools">
        <div class="seg" role="group" aria-label="Posição do painel">
          <button type="button" data-mode="side" title="Lateral" aria-label="Lateral">▮</button><button type="button" data-mode="float" title="Flutuante" aria-label="Flutuante">❐</button>
        </div>
        <button type="button" class="gear cmp" data-act="compact" title="Modo compacto: só a jogada (Alt+C)" aria-label="Modo compacto">▁</button>
        <button type="button" class="gear" data-act="opts" aria-label="Opções" aria-expanded="false" aria-controls="rc-opts">⚙</button>
      </div>
    </header>
    <div class="opts" id="rc-opts" hidden>
      <div class="og"><h3>Geral</h3>
        <div class="or lang"><span>Idioma</span><div class="seg" role="group" aria-label="Idioma"><button type="button" data-lang="en" lang="en">English</button><button type="button" data-lang="pt" lang="pt-BR">Português</button></div></div>
        <label class="or switch"><span>Mostrar informação escondida<small class="hidden-state off">Info escondida desligada</small></span><input type="checkbox" role="switch" id="rc-hidden"></label>
        <label class="or switch" title="Baixa da pokemontcg.io a arte de uma carta de cada Pokémon que aparece na Dex"><span>Artes de cartas na Dex</span><input type="checkbox" role="switch" id="rc-cards"></label></div>
      <div class="og"><h3>Sons</h3>
        <label class="or switch"><span>Som quando aparecer shiny</span><input type="checkbox" role="switch" id="rc-sound"></label>
        <label class="or switch"><span>Som para captura boa</span><input type="checkbox" role="switch" id="rc-csound"></label></div>
      <div class="og"><h3>Dados</h3>
        <div class="ob"><button type="button" class="btn" data-act="export-settings">Exportar configurações</button><button type="button" class="btn" data-act="import-settings">Importar</button><button type="button" class="btn" data-act="clear-art" title="Apaga as artes guardadas; elas são baixadas de novo quando aparecerem">Limpar artes</button><input type="file" accept="application/json,.json" id="rc-import" hidden></div>
        <span class="meta bk-msg" role="status"></span></div>
      <div class="og"><h3>Versão</h3>
        <div class="or"><span class="meta upd-msg" role="status"></span><a class="btn upd" data-act="update" target="_blank" rel="noreferrer" hidden></a><button type="button" class="btn" data-act="check-update">Procurar atualização</button></div>
        <div class="upd-steps" hidden><ol><li>Extraia o zip e copie a pasta RogueCompanion por cima da sua, substituindo os arquivos.</li><li><button type="button" class="btn" data-act="reload-ext">Recarregar extensão</button></li><li>Recarregue a página do jogo, de preferência entre batalhas.</li></ol></div></div>
      <div class="ok"><span><kbd>Alt+R</kbd> <span>mostra o painel</span></span><span><kbd>Alt+1…4</kbd> <span>troca a aba</span></span><span><kbd>Alt+C</kbd> <span>modo compacto</span></span></div>
    </div>
    <p class="health-note" role="status" hidden></p>
    <nav role="tablist">${TABS.map((t) => `<button type="button" role="tab" data-tab="${t.id}" id="rc-tab-${t.id}" aria-controls="rc-body-${t.id}"${t.id === "daily" ? " hidden" : ""}>${t.label}<span class="badge" hidden></span></button>`).join("")}</nav>
  </div>
  ${TABS.map((t) => `<div role="tabpanel" id="rc-body-${t.id}" aria-labelledby="rc-tab-${t.id}" hidden></div>`).join("")}
  <div class="mini-bar" hidden><div class="mini-list" role="status"></div><span class="health" tabindex="0" hidden>⚠</span><button type="button" class="gear" data-act="expand" title="Abrir o painel (Alt+C)" aria-label="Abrir o painel">▣</button></div>
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="rc-dlg-title" hidden tabindex="-1">
    <div class="box">
      <h3 id="rc-dlg-title">${CHEAT_TITLE}</h3>
      <p>${CHEAT_TEXT}</p>
      <div class="acts"><button type="button" data-act="cancel">Cancelar</button><button type="button" data-act="accept">Mostrar mesmo assim</button></div>
    </div>
  </div>
</aside>`;
  // A casca é escrita em português; guarda cada texto para traduzir na abertura e a cada troca de idioma.
  const shell: Array<{ key: string; put: (s: string) => void }> = [];
  for (const el of root.querySelectorAll<HTMLElement>("aside, aside *")) {
    if (el.closest("[data-lang]")) continue;
    for (const a of ["title", "aria-label"]) { const key = el.getAttribute(a); if (key) shell.push({ key, put: (x) => el.setAttribute(a, x) }); }
    for (const n of el.childNodes) {
      const text = n.nodeType === 3 ? n.nodeValue ?? "" : "", key = text.trim();
      if (/[a-zà-ú]{2}/i.test(key)) shell.push({ key, put: (x) => { n.nodeValue = text.replace(key, () => x); } });
    }
  }
  const relabel = () => {
    for (const { key, put } of shell) if (SAME.has(key) === false) put(tx(key));
    root.querySelectorAll<HTMLElement>("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === getLang())));
  };
  relabel();
  const tipBox = document.createElement("div");
  tipBox.className = "ftip";
  tipBox.setAttribute("role", "tooltip");
  tipBox.hidden = true;
  root.appendChild(tipBox);
  root.addEventListener("focusin", (e) => {
    const el = (e.target as HTMLElement).closest?.<HTMLElement>("[title]");
    if (!el || !el.title || el.matches("button,input,select")) { tipBox.hidden = true; return; }
    tipBox.textContent = el.title;
    tipBox.hidden = false;
    const r = el.getBoundingClientRect();
    tipBox.style.left = `${Math.max(4, Math.min(window.innerWidth - 284, r.left))}px`;
    tipBox.style.top = `${r.bottom + 4}px`;
  });
  root.addEventListener("focusout", () => { tipBox.hidden = true; });

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const rc = $<HTMLElement>(".rc");
  const sw = $<HTMLInputElement>("#rc-hidden");
  const dlg = $<HTMLElement>("[role=dialog]");
  const chip = $<HTMLElement>(".hidden-state");
  const dot = $<HTMLElement>(".dot");
  const gear = $<HTMLElement>("[data-act=opts]");
  const optsBox = $<HTMLElement>("#rc-opts");
  gear.addEventListener("click", () => {
    optsBox.hidden = !optsBox.hidden;
    gear.setAttribute("aria-expanded", String(!optsBox.hidden));
  });
  // A aba da Daily só existe durante uma Daily Run.
  let dailyOn = false;
  const tabs = () => TABS.filter((t) => t.id !== "daily" || dailyOn);
  const shownTab = (t: Tab): Tab => (t === "daily" && !dailyOn ? "run" : t);
  let current: Tab = shownTab(settings.tab);
  const shown = new Map<string, unknown>();

  const update = (p: Partial<Settings>) => {
    Object.assign(settings, p);
    opts.save(p);
    if (p.lang && p.lang !== getLang()) {
      setLang(p.lang);
      relabel();
      shown.clear();
      bkMsg.textContent = "";
      void lookForUpdate(false);
    }
    opts.onSettings?.({ ...settings });
  };
  root.querySelectorAll<HTMLElement>("[data-lang]").forEach((b) => b.addEventListener("click", () => update({ lang: b.dataset.lang as Settings["lang"] })));
  const sound = $<HTMLInputElement>("#rc-sound");
  sound.addEventListener("change", () => update({ shinySound: sound.checked }));
  const csound = $<HTMLInputElement>("#rc-csound");
  csound.addEventListener("change", () => update({ catchSound: csound.checked }));
  const cards = $<HTMLInputElement>("#rc-cards");
  cards.addEventListener("change", () => update({ cardArt: cards.checked }));

  const syncSwitches = () => {
    sound.checked = settings.shinySound !== false;
    csound.checked = settings.catchSound !== false;
    cards.checked = !!settings.cardArt;
  };
  syncSwitches();

  let hiddenPanel = false;
  const relayout = () => {
    if (!opts.app) return;
    // Escondido, o jogo volta ao layout do modo flutuante, que não reserva espaço.
    applyLayout(hiddenPanel ? "float" : settings.compact && settings.mode === "side" ? "strip" : settings.mode, opts.app, rc, opts.game, settings.sideWidth);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.composedPath()[0] as HTMLElement | undefined;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    // e.code: Alt+número muda de tecla em alguns layouts.
    const n = /^Digit([1-9])$/.exec(e.code);
    const nth = n && tabs()[Number(n[1]) - 1];
    if (nth) {
      e.preventDefault();
      const tab = nth.id;
      if (hiddenPanel) { hiddenPanel = false; rc.hidden = false; relayout(); }
      if (settings.compact) setCompact(false);
      pickTab(tab);
      return;
    }
    if (e.code === "KeyC" && !hiddenPanel) { e.preventDefault(); setCompact(!settings.compact); return; }
    if (e.key.toLowerCase() !== "r") return;
    e.preventDefault();
    hiddenPanel = !hiddenPanel;
    rc.hidden = hiddenPanel;
    relayout();
  };
  addEventListener("keydown", onKey, true);
  // "toggle" não sobe na árvore: escuta na captura para lembrar as seções recolhidas.
  rc.addEventListener("toggle", (e) => {
    const d = e.target as HTMLDetailsElement;
    const key = d?.dataset?.fold;
    if (!key) return;
    // Aberta por padrão: guarda a chave ao fechar. Recolhida por padrão (data-shut): guarda "+chave" ao abrir.
    const shut = d.dataset.shut !== undefined, mark = shut ? `+${key}` : key;
    const set = new Set(settings.folded ?? []);
    if (set.has(mark) === (d.open === shut)) return;
    if (d.open === shut) set.add(mark); else set.delete(mark);
    update({ folded: [...set] });
  }, true);

  // Backup: tudo menos a info escondida, que sempre passa pelo aviso.
  const bkMsg = $<HTMLElement>(".bk-msg");
  const fileIn = $<HTMLInputElement>("#rc-import");
  $<HTMLElement>("[data-act=clear-art]").addEventListener("click", async () => {
    bkMsg.textContent = (await clearArtCache()) ? tx("Artes apagadas.") : tx("Não consegui apagar as artes.");
  });
  $<HTMLElement>("[data-act=export-settings]").addEventListener("click", () => {
    const { showHidden: _s, cheatWarningAccepted: _c, ...rest } = settings;
    download("roguecompanion-settings.json", JSON.stringify({ roguecompanion: 1, settings: rest }, null, 2), "application/json");
    bkMsg.textContent = tx("Configurações exportadas.");
  });
  $<HTMLElement>("[data-act=import-settings]").addEventListener("click", () => fileIn.click());
  fileIn.addEventListener("change", async () => {
    const f = fileIn.files?.[0];
    fileIn.value = "";
    if (!f) return;
    try {
      const p = parseBackup(JSON.parse(await f.text()));
      if (!p) { bkMsg.textContent = tx("Arquivo não é um backup do RogueCompanion."); return; }
      update(p);
      syncSwitches();
      applyMode();
      setTab(settings.tab);
      opts.onTab?.(current);
      bkMsg.textContent = tx`Importado. Lista de caça: ${settings.hunt.length} Pokémon.`;
    } catch {
      bkMsg.textContent = tx("Não consegui ler o arquivo.");
    }
  });

  const updLink = $<HTMLAnchorElement>("[data-act=update]"), updMsg = $<HTMLElement>(".upd-msg"), updSteps = $<HTMLElement>(".upd-steps");
  const lookForUpdate = async (force: boolean) => {
    if (force) updMsg.textContent = tx("Procurando...");
    const u = await checkUpdate(force), v = u?.latest?.version;
    updLink.hidden = !v;
    if (u?.latest) { updLink.textContent = tx`Baixar a ${v}`; updLink.href = u.latest.url; }
    // Só um ponto na engrenagem: o botão fica dentro das opções.
    gear.classList.toggle("new", !!v);
    gear.title = v ? tx`Opções (versão ${v} disponível)` : "";
    updMsg.textContent = u ? (v ? tx`Você está na ${u.current}.` : tx`Versão ${u.current}, a mais nova.`) : force ? tx("Não consegui falar com o GitHub.") : "";
  };
  $<HTMLElement>("[data-act=check-update]").addEventListener("click", () => void lookForUpdate(true));
  updLink.addEventListener("click", () => { updSteps.hidden = false; });
  $<HTMLElement>("[data-act=reload-ext]").addEventListener("click", async () => {
    updMsg.textContent = (await reloadExtension()) ? tx("Extensão recarregada. Agora recarregue a página do jogo.") : tx("Não consegui. Recarregue pela página chrome://extensions.");
  });
  void lookForUpdate(false);

  const miniBar = $<HTMLElement>(".mini-bar");
  /** Aplica modo e modo compacto das configurações: classes, posição da janela e espaço do jogo. */
  const applyMode = () => {
    const { mode } = settings, compact = !!settings.compact;
    rc.classList.toggle("float", mode === "float");
    rc.classList.toggle("mini", compact);
    miniBar.hidden = !compact;
    root.querySelectorAll<HTMLElement>("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    if (mode === "float" && settings.floatRect) {
      const r = settings.floatRect;
      Object.assign(rc.style, { left: `${r.x}px`, top: `${r.y}px`, right: "auto", width: `${r.w}px`, height: compact ? "" : `${r.h}px` });
    } else {
      Object.assign(rc.style, { left: "", top: "", right: "", height: "" });
    }
    relayout();
  };

  const setCompact = (on: boolean) => {
    // Antes de encolher, para o tamanho da janela flutuante não se perder.
    if (on) saveFloatRect();
    update({ compact: on });
    applyMode();
    $<HTMLElement>(on ? "[data-act=expand]" : "[data-act=compact]").focus({ preventScroll: true });
    opts.onTab?.(current);
  };
  $<HTMLElement>("[data-act=compact]").addEventListener("click", () => setCompact(true));
  $<HTMLElement>("[data-act=expand]").addEventListener("click", () => setCompact(false));

  const setTab = (want: Tab) => {
    const tab = shownTab(want);
    current = tab;
    for (const t of TABS) {
      $<HTMLElement>(`[data-tab=${t.id}]`).setAttribute("aria-selected", String(t.id === tab));
      $<HTMLElement>(`#rc-body-${t.id}`).hidden = t.id !== tab;
    }
  };

  /** Troca feita pelo usuário: vale para a próxima visita e avisa o laço. */
  const pickTab = (tab: Tab) => {
    setTab(tab);
    update({ tab });
    opts.onTab?.(tab);
  };

  const closeDialog = () => {
    dlg.hidden = true;
    sw.focus();
  };

  root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      const tab = b.dataset.tab as Tab;
      pickTab(tab);
    }),
  );

  root.querySelectorAll<HTMLElement>("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      const mode = b.dataset.mode as "side" | "float";
      if (mode === settings.mode) return;
      update({ mode });
      applyMode();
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
  for (const bar of [$<HTMLElement>("header"), miniBar]) bar.addEventListener("pointerdown", (e) => {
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
    const r = rc.getBoundingClientRect(), old = settings.floatRect;
    if (settings.mode === "float" && settings.compact) {
      // Compacto só muda a posição; o tamanho do painel aberto fica guardado.
      if (drag && r.width > 0) update({ floatRect: { x: Math.round(r.left), y: Math.round(r.top), w: old?.w ?? 380, h: old?.h ?? 560 } });
    } else if (settings.mode === "float" && r.width > 0) {
      update({ floatRect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } });
    }
  };
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(saveFloatRect, 400); }).observe(rc);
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
  applyMode();
  setTab(current);

  // O laço chama estes a cada tick: só mexe na página quando o valor muda.
  const changed = (key: string, value: unknown) => shown.get(key) !== value && !!shown.set(key, value);
  const setMini = (html: string) => { if (changed("mini", html)) $<HTMLElement>(".mini-list").innerHTML = html; };

  return {
    root,
    setTab,
    currentTab: () => current,
    setDaily(on: boolean) {
      if (!changed("daily", on)) return;
      dailyOn = on;
      $<HTMLElement>("[data-tab=daily]").hidden = !on;
      if (!on && current === "daily") setTab("run");
    },
    setBody(tab: Tab, html: string) {
      const el = $<HTMLElement>(`#rc-body-${tab}`);
      el.innerHTML = html;
      for (const d of el.querySelectorAll<HTMLDetailsElement>("details[data-fold]")) {
        const f = settings.folded ?? [];
        d.open = d.dataset.shut !== undefined ? f.includes(`+${d.dataset.fold}`) : !f.includes(d.dataset.fold!);
      }
      focusableTips(el);
    },
    body(tab: Tab): HTMLElement { return $<HTMLElement>(`#rc-body-${tab}`); },
    setHiddenState(state: "on" | "off" | "daily") {
      if (!changed("hidden", state)) return;
      chip.className = `hidden-state ${state}`;
      chip.textContent = HIDDEN_STATE_TEXT[state];
      dot.className = `dot ${state}`;
      dot.title = HIDDEN_STATE_TEXT[state];
    },
    /** Aviso quando leituras do jogo falham seguidas (o jogo pode ter mudado). */
    setHealth(problem: string | null) {
      if (!changed("health", problem)) return;
      root.querySelectorAll<HTMLElement>(".health").forEach((h) => { h.hidden = !problem; h.title = problem ?? ""; });
      const note = $<HTMLElement>(".health-note");
      note.hidden = !problem;
      note.textContent = problem ? `⚠ ${problem}` : "";
    },
    setBadge(tab: Tab, text: string | null) {
      if (!changed(`badge-${tab}`, text)) return;
      const b = $<HTMLElement>(`[data-tab=${tab}] .badge`);
      b.hidden = !text;
      b.textContent = text ?? "";
    },
    setContext(ctx: { game: unknown; theme?: PanelOpts["theme"] }) {
      opts.game = ctx.game;
      if (ctx.theme) host.style.cssText = `--win-img:url(${ctx.theme.windowImage});--win-e:${ctx.theme.colors.edge};--win-i:${ctx.theme.colors.inner};--win-c:${ctx.theme.colors.center}`;
      relayout();
    },
    setMini,
    showMessage(text: string) {
      setMini(miniMessage(text));
      $<HTMLElement>(`#rc-body-${current}`).innerHTML = `<div class="msg" role="status">${esc(text)}</div>`;
    },
    settings: () => ({ ...settings }),
    updateSettings: (p: Partial<Settings>) => update(p),
  };
}
