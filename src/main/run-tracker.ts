import { PHASE } from "./constants";
import { noteFoes } from "./fights";
import type { CaptureLog } from "./catch";
import type { BattleSnap, FaintEvent, RunRecord, WaveRecord } from "./types";
import { MODE_NAMES } from "./ui/text";

/** Fases fora de uma run: o campo ainda pode ter o inimigo da última batalha, então não abrem run nova. */
export const OUTSIDE_RUN = new Set(["TitlePhase", "LoginPhase", "SelectGenderPhase", "SelectStarterPhase", "UnavailablePhase", "EndCardPhase", "PostGameOverPhase"]);

export function createTracker() {
  let run: RunRecord | null = null;
  let pendingCapture: string[] | null = null;
  let lastEnemy: { name: string; move: string | null } | null = null;
  let teamAlive = true;
  let afterGameOver = false;
  let saved: RunRecord[] = [], leftGame = false;
  const parked: RunRecord[] = [];
  const faintsSeen = new Set<string>();
  const throwsSeen = new WeakSet<CaptureLog>();

  const wave = (n: number): WaveRecord => {
    let w = run!.waves.find((x) => x.wave === n);
    if (!w) {
      w = { wave: n, enemies: [], captured: [], reward: null, teamHpPct: [] };
      run!.waves.push(w);
    }
    return w;
  };
  const lastWave = () => (run && run.waves.length ? run.waves[run.waves.length - 1] : null);

  return {
    observe(phase: string | null, battle: BattleSnap | null, reward: string | null, faint: FaintEvent | null = null): RunRecord | null {
      // Durante o GameOverPhase os inimigos ainda estão em campo: não abrir outra run.
      // Depois da derrota, só volta a observar quando o jogo passa pela tela de título ou de escolha de starters.
      const outside = phase !== null && OUTSIDE_RUN.has(phase);
      if (afterGameOver) {
        if (!outside) return null;
        afterGameOver = false;
      }
      if (outside) leftGame = true;
      if (outside && !run) return null;
      // Saiu para o título e abriu outra run: guarda a de antes em vez de misturar as duas.
      if (battle && !outside && run && (run.modeId !== battle.modeId || (leftGame && battle.wave < run.reachedWave))) {
        parked.push(run);
        run = null; pendingCapture = null; lastEnemy = null; teamAlive = true;
      }
      const resumable = battle && !run ? [...saved, ...parked].reverse().find((r) => r.endedAt === null && r.modeId === battle.modeId && battle.wave >= r.reachedWave) : null;
      if (battle && !outside) leftGame = false;
      if (battle && !run && resumable) {
        run = { ...resumable, waves: resumable.waves.map((w) => ({ ...w })), seen: resumable.seen ? { trainers: { ...resumable.seen.trainers }, rival: [...resumable.seen.rival] } : undefined, acc: resumable.acc ? structuredClone(resumable.acc) : undefined };
      }
      if (battle && !run) {
        run = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, startedAt: new Date().toISOString(), modeId: battle.modeId, waves: [], endedAt: null, reachedWave: 0, defeat: null };
      }
      if (!run) return null;

      if (pendingCapture && phase !== PHASE.capture) {
        const still = new Set(battle?.enemy.map((e) => e.name) ?? []);
        const w = lastWave();
        if (w) for (const name of pendingCapture) if (!still.has(name) && !w.captured.includes(name)) w.captured.push(name);
        pendingCapture = null;
      }

      if (battle) {
        const w = wave(battle.wave);
        run.reachedWave = Math.max(run.reachedWave, battle.wave);
        for (const e of battle.enemy) if (!w.enemies.includes(e.name)) w.enemies.push(e.name);
        w.teamHpPct = [...battle.player, ...battle.bench].map((m) => Math.round(m.hpFraction * 100));
        if (battle.modeId === 0) {
          const seen = run.seen ?? { trainers: {}, rival: [] };
          if (noteFoes(seen, battle.wave, battle.trainerType, battle.enemy.map((e) => e.speciesId))) run.seen = seen;
        }
        teamAlive = battle.player.length + battle.bench.length > 0;
        const foe = battle.enemy[0];
        if (foe) {
          const lastId = foe.revealedMoveIds[foe.revealedMoveIds.length - 1];
          lastEnemy = { name: foe.name, move: foe.moves.find((m) => m.id === lastId)?.name ?? null };
        }
        if (phase === PHASE.capture) pendingCapture = battle.enemy.map((e) => e.name);
      }

      // shortcut: o tick de 500 ms pode perder um FaintPhase muito curto; a contagem é aproximada.
      if (faint && !faintsSeen.has(faint.key)) {
        faintsSeen.add(faint.key);
        const bump = (k: "kos" | "faints", name: string) => { run![k] = { ...run![k], [name]: (run![k]?.[name] ?? 0) + 1 }; };
        if (faint.enemy && faint.by) bump("kos", faint.by);
        if (!faint.enemy) bump("faints", faint.name);
      }

      if (reward) {
        const w = lastWave();
        if (w) w.reward = reward;
      }

      if (phase === PHASE.gameOver) {
        const done: RunRecord = { ...run, endedAt: new Date().toISOString(), defeat: !teamAlive && lastEnemy ? { enemy: lastEnemy.name, move: lastEnemy.move } : null };
        run = null;
        pendingCapture = null;
        lastEnemy = null;
        teamAlive = true;
        afterGameOver = true;
        return done;
      }
      return null;
    },
    /** Anota a bola quando o resultado sai; devolve true se mudou a run. */
    noteCapture(log: CaptureLog | null): boolean {
      if (!run || !log || log.result === null || throwsSeen.has(log)) return false;
      throwsSeen.add(log);
      run.throws = [...(run.throws ?? []), { chance: log.chance, caught: log.result === "caught", ball: log.ball }];
      return true;
    },
    current(): RunRecord | null {
      return run;
    },
    /** Runs guardadas: uma aberta continua se a batalha encaixar no modo e na onda. A lista é lida ao vivo. */
    resumeFrom(runs: RunRecord[]): void { saved = runs; },
    /** Runs deixadas abertas desde a última chamada. */
    takeParked(): RunRecord[] { return parked.splice(0); },
  };
}

const CSV_HEADER = "run_id,started_at,mode,wave,enemies,captured,reward,team_hp_pct,defeat_enemy,defeat_move";

function cell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(runs: RunRecord[]): string {
  const rows = [CSV_HEADER];
  for (const r of runs) {
    const mode = MODE_NAMES[r.modeId ?? -1] ?? "";
    for (const w of r.waves) {
      rows.push([r.id, r.startedAt, mode, w.wave, w.enemies.join(", "), w.captured.join(", "), w.reward, w.teamHpPct.join(" "), r.defeat?.enemy, r.defeat?.move].map(cell).join(","));
    }
  }
  return rows.join("\n") + "\n";
}
