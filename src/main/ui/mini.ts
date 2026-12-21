// Linhas do modo compacto que não vêm da batalha (as de batalha saem de renderBattle).
import { esc } from "./text";

export const miniMessage = (text: string): string => `<span class="mini-m">${esc(text)}</span>`;

export const miniNote = (big: string, small: string, kind = ""): string =>
  `<div class="mini-p ${kind}"><div class="mini-t"><small>${esc(small)}</small><span class="move">${esc(big)}</span></div></div>`;
