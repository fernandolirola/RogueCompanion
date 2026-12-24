// Recursos visuais lidos da página em tempo de execução (nunca empacotados): ícones, selos de tipo e moldura.
import { TYPE_NAMES } from "../constants";

type Any = any;

export type Assets = ReturnType<typeof createAssets>;

export function createAssets(textures: unknown, windowType: number) {
  const T = textures as Any;
  const cache = new Map<string, string>();
  const wt = windowType || 1;

  const toUrl = (draw: (c: HTMLCanvasElement) => boolean): string => {
    try {
      const c = document.createElement("canvas");
      return draw(c) ? c.toDataURL() : "";
    } catch {
      return "";
    }
  };

  const frame = (key: string, name: string): string => {
    const k = `${key}/${name}`;
    if (cache.has(k)) return cache.get(k)!;
    const url = toUrl((c) => {
      const fr = T?.get(key)?.get(name);
      if (!fr || String(fr.name) !== String(name)) return false;
      c.width = fr.cutWidth; c.height = fr.cutHeight;
      c.getContext("2d")!.drawImage(fr.source.image, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
      return true;
    });
    cache.set(k, url);
    return url;
  };

  const whole = (key: string): string => {
    const k = `W/${key}`;
    if (cache.has(k)) return cache.get(k)!;
    const url = toUrl((c) => {
      const img = T?.get(key)?.getSourceImage();
      if (!img) return false;
      c.width = img.width; c.height = img.height;
      c.getContext("2d")!.drawImage(img, 0, 0);
      return true;
    });
    cache.set(k, url);
    return url;
  };

  let colors: { edge: string; inner: string; center: string } | null = null;

  return {
    icon(key: string, frameName: string): string { return key ? frame(key, frameName) : ""; },
    item(name: string): string { return frame("items", name); },
    typeBadge(type: number): string { // Com o jogo em outro idioma o atlas é outro: "types_pt-BR" no lugar de "types".
      const key = Object.keys(T?.list ?? {}).find((k) => k.startsWith("types_")) ?? "types"; return TYPE_NAMES[type] ? frame(key, TYPE_NAMES[type]) : ""; },
    windowImage(): string { return whole(`window_${wt}`); },
    windowColors(): { edge: string; inner: string; center: string } {
      if (colors) return colors;
      colors = { edge: "#C73625", inner: "#7A3033", center: "#362D3E" };
      try {
        const img = T?.get(`window_${wt}`)?.getSourceImage();
        if (img) {
          const c = document.createElement("canvas");
          c.width = img.width; c.height = img.height;
          const g = c.getContext("2d", { willReadFrequently: true })!;
          g.drawImage(img, 0, 0);
          // Uma leitura só: várias chamadas a getImageData geram aviso do Chrome.
          const data = g.getImageData(0, 0, img.width, img.height).data;
          const px = (x: number, y: number) => { const i = (y * img.width + x) * 4; return `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`; };
          colors = { edge: px(12, 1), inner: px(12, 3), center: px(12, 12) };
        }
      } catch { /* mantém as cores padrão */ }
      return colors;
    },
  };
}
