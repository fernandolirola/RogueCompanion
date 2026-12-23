// Textos do painel: o português fica no código e serve de chave; o inglês vem do dicionário.
import { EN } from "./en";

export type Lang = "en" | "pt";
// Os testes conferem os textos em português; o build deles define __PT__.
declare const __PT__: boolean | undefined;
let lang: Lang = typeof __PT__ !== "undefined" && __PT__ ? "pt" : "en";
/** Textos pedidos em inglês que não estão no dicionário (usado pelos testes). */
export const missing = new Set<string>();

export const getLang = (): Lang => lang;
export const setLang = (l: Lang): void => { lang = l; };

const lookup = (key: string): string => {
  if (lang === "pt") return key;
  const en = EN[key];
  if (en === undefined) missing.add(key);
  return en ?? key;
};

/** tx("texto") ou tx`texto ${valor}`; a chave do segundo é "texto {0}". */
export function tx(s: string | TemplateStringsArray, ...v: unknown[]): string {
  if (typeof s === "string") return lookup(s);
  const key = s.raw.reduce((a, x, i) => a + (i ? `{${i - 1}}` : "") + x, "");
  return lookup(key).replace(/\{(\d+)\}/g, (_, i) => String(v[Number(i)]));
}

/** Constante de módulo com textos: traduz na leitura, para a troca de idioma valer sem recarregar. */
export function lazy<T extends object>(o: T): T {
  const cache = new Map<PropertyKey, unknown>();
  return new Proxy(o, {
    get(t, k, r) {
      const v = Reflect.get(t, k, r) as unknown;
      if (typeof v === "string") return EN[v] === undefined ? v : lookup(v);
      if (v === null || typeof v !== "object") return v;
      if (!cache.has(k)) cache.set(k, lazy(v));
      return cache.get(k);
    },
  });
}

/** Número com a vírgula ou o ponto do idioma. */
export const num = (s: string | number): string => (lang === "pt" ? String(s).replace(".", ",") : String(s));
export const locale = (): string => (lang === "pt" ? "pt-BR" : "en-US");
