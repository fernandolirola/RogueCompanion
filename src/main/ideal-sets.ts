// Set ideal do time em segundo plano: a busca roda em fatias curtas entre os quadros, com cache por Pokémon.
import { getLang } from "./i18n";
import { EVO_NEAR } from "./evo-moves";
import { idealSetSteps, type IdealSet, type RunCtx } from "./moveset";
import type { MonSnap, MoveSnap } from "./types";

const SLICE_MS = 5;
const GAP_MS = 25;

type Job = { uid: number; key: string; steps: Generator<void, IdealSet | null> };

export function createIdealSets(schedule: (f: () => void, ms: number) => void = (f, ms) => { setTimeout(f, ms); }, now: () => number = () => performance.now()) {
  const done = new Map<number, { key: string; set: IdealSet | null }>();
  let queue: Job[] = [];
  let running = false;

  const work = (): void => {
    const end = now() + SLICE_MS;
    while (queue.length && now() < end) {
      const job = queue[0];
      try {
        const r = job.steps.next();
        if (!r.done) continue;
        done.set(job.uid, { key: job.key, set: r.value });
      } catch {
        done.set(job.uid, { key: job.key, set: null });
      }
      queue.shift();
    }
    if (queue.length) schedule(work, GAP_MS); else running = false;
  };

  return {
    /** Resultados prontos e quantos faltam. Recalcula só quem mudou de golpes, nível, espécie, itens ou faixa de onda. */
    request(party: MonSnap[], relearn: (uid: number) => MoveSnap[], ctx: RunCtx = {}): { list: IdealSet[]; pending: number } {
      const band = ctx.wave ? (ctx.wave >= 170 ? 2 : ctx.wave >= 100 ? 1 : 0) : 0;
      const list: IdealSet[] = [];
      let pending = 0;
      for (const m of party) {
        const others = party.filter((p) => p !== m);
        const key = JSON.stringify([getLang(), m.speciesId, m.moves.map((x) => x.id), Math.floor(m.level / 5), m.evoNeeds?.map((n) => [n.move, n.type, n.level - m.level <= EVO_NEAR, n.level <= m.level]), m.nature, m.abilities, m.items, band, ctx.modeId, others.map((o) => o.moves.map((x) => x.type))]);
        const old = done.get(m.uid);
        // Enquanto recalcula, mostra o resultado antigo só se os golpes ainda são os mesmos.
        const same = old?.set && m.moves.length && old.set.moves.filter((x) => !x.isNew).every((x) => m.moves.some((y) => y.id === x.move.id)) && old.set.swaps.every((w) => m.moves.some((y) => y.id === w.out.id));
        if (old?.key === key) { if (old.set) list.push(old.set); continue; }
        if (same) list.push(old!.set!); else pending++;
        if (queue.some((j) => j.uid === m.uid && j.key === key)) continue;
        queue = queue.filter((j) => j.uid !== m.uid);
        queue.push({ uid: m.uid, key, steps: idealSetSteps(m, relearn(m.uid), others, ctx) });
      }
      const uids = new Set(party.map((m) => m.uid));
      queue = queue.filter((j) => uids.has(j.uid));
      for (const uid of done.keys()) if (!uids.has(uid)) done.delete(uid);
      if (queue.length && !running) { running = true; schedule(work, GAP_MS); }
      return { list, pending };
    },
  };
}
