import { closeSync, existsSync, openSync, readSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Haul } from '../engine/cargo.ts';
import type { Post } from '../engine/world.ts';

/** Lo que apunta `plugin/aviso.mjs`: cuándo, qué ha pasado y una cantidad o una huella. Cada sesión escribe en su fichero. */
export interface Note { t: number; k: Kind; /** Tokens escritos. Nulo si no se ha podido leer el registro. */ n?: number | null; /** Huella del commit. */ id?: string }
const KINDS = ['start', 'go', 'wait', 'stop', 'end', 'commit', 'tag', 'tests'] as const;
type Kind = typeof KINDS[number];

/** Tokens que valen una caja, cajas al día a precio entero, y lo que vale una respuesta que no se sabe medir. */
export const TOKENS = 5000, DAILY = 150, BLIND = 2 * TOKENS;
export const PER_COMMIT = 2, COMMITS = 10, SHIP = 40, SHIPS = 1, BASKET = 5, TESTS = 30 * 60_000;
/** Días que se guarda lo leído. */
const KEEP = 30;
/** Se espera un poco antes de tocar la campana, por si quien trabaja ya está ahí. Y pasado un rato deja de sonar: se ha ido. */
export const RING = 10_000, /** Lo que dura el aviso de que ha terminado: no hay nada que contestar. */ BRIEF = 20_000, GONE = 30 * 60_000, /** Sin señales este rato, ya no trabaja: al interrumpir a Claude no llega ningún aviso. */ QUIET = 10 * 60_000, LONG = 2 * 60 * 60_000;

export const freshPost = (): Post => ({ read: {}, days: {}, seen: [], tests: 0 });
const files = (dir: string): string[] => existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.jsonl')).sort() : [];
const parse = (line: string, now: number): Note[] => {
  try {
    const e = JSON.parse(line) as Partial<Note> | null;
    if (!e || typeof e.t !== 'number' || !Number.isFinite(e.t) || e.t > now + 60_000 || !KINDS.includes(e.k as Kind)) return [];
    return [{ t: e.t, k: e.k as Kind, ...(e.n === null ? { n: null } : typeof e.n === 'number' && e.n >= 0 && Number.isFinite(e.n) ? { n: e.n } : {}), ...(typeof e.id === 'string' ? { id: e.id.slice(0, 64) } : {}) }];
  } catch { return []; }
};
/** Lo nuevo de un fichero desde `from`. Una línea a medio escribir se deja para la próxima vez. */
const tail = (file: string, from: number, now: number): { notes: Note[]; to: number } => {
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  if (size <= from) return { notes: [], to: Math.min(from, size) };
  const buffer = Buffer.alloc(size - from), fd = openSync(file, 'r');
  try { readSync(fd, buffer, 0, buffer.length, from); } finally { closeSync(fd); }
  const end = buffer.lastIndexOf(10) + 1;
  return { notes: buffer.subarray(0, end).toString('utf8').split('\n').flatMap(l => l ? parse(l, now) : []), to: from + end };
};
/** Todo lo que hay sin leer, por orden. Mueve la marca de lectura. */
export const unread = (dir: string, post: Post, now = Date.now()): Note[] => files(dir).flatMap(f => { const { notes, to } = tail(join(dir, f), post.read[f] ?? 0, now); post.read[f] = to; return notes; }).sort((a, b) => a.t - b.t);
/** Da por leído todo lo que haya: para una isla que empieza cuando otra ya se ha llevado lo anterior. */
export const skip = (dir: string, post: Post): void => { unread(dir, post); };

const dayOf = (t: number): string => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const worth = (tokens: number): number => { const n = tokens / TOKENS; return Math.floor(n <= DAILY ? n : DAILY + (n - DAILY) / 2); };
export interface Earned extends Haul { commits: number; baskets: number }
/** Lo que valen unas notas, con los límites de cada día. Apunta en `post` lo que ya se ha dado. */
export const value = (post: Post, notes: Note[]): Earned => {
  const out: Earned = { crates: 0, food: 0, ships: 0, commits: 0, baskets: 0 };
  for (const e of notes) {
    const day = post.days[dayOf(e.t)] ??= { tokens: 0, paid: 0, commits: 0, tags: 0 };
    if (e.k === 'stop' || e.k === 'end') { day.tokens += e.n === null ? BLIND : e.n ?? 0; const now = worth(day.tokens); out.crates += now - day.paid; day.paid = now; }
    if (e.k === 'commit' && e.id && !post.seen.includes(e.id)) { post.seen.push(e.id); out.commits++; if (day.commits++ < COMMITS) out.crates += PER_COMMIT; }
    if (e.k === 'tag' && day.tags < SHIPS) { day.tags++; out.ships++; out.crates += SHIP; }
    if (e.k === 'tests' && e.t - post.tests >= TESTS) { post.tests = e.t; out.baskets++; out.food += BASKET; }
  }
  const days = Object.keys(post.days).sort(); for (const d of days.slice(0, -KEEP - 10)) delete post.days[d];
  post.seen.splice(0, Math.max(0, post.seen.length - 500));
  return out;
};
/** Borra lo que ya se ha leído y tiene más de un mes. */
export const tidy = (dir: string, post: Post, now = Date.now()): void => {
  for (const f of files(dir)) {
    const s = statSync(join(dir, f), { throwIfNoEntry: false });
    if (s && now - s.mtimeMs > KEEP * 86_400_000 && (post.read[f] ?? 0) >= s.size) for (const g of [f, f.replace(/jsonl$/, 'json'), f.replace(/jsonl$/, 'espera')]) rmSync(join(dir, g), { force: true });
  }
  const left = new Set(files(dir)); for (const f of Object.keys(post.read)) if (!left.has(f)) delete post.read[f];
};

/** Cómo van las sesiones de Claude Code: cuántas trabajan, cuántas esperan una respuesta y cuántas acaban de terminar. */
export interface Desk { busy: number; waiting: number; finished: number }
export const makeDesk = (dir: string): ((now?: number) => Desk) => {
  const at: Record<string, number> = {}, last = new Map<string, Note>();
  return (now = Date.now()) => {
    for (const f of files(dir)) {
      if (at[f] === undefined && now - (statSync(join(dir, f), { throwIfNoEntry: false })?.mtimeMs ?? 0) > LONG) continue;
      const { notes, to } = tail(join(dir, f), at[f] ?? 0, now); at[f] = to;
      for (const e of notes) {
        const was = last.get(f);
        if (['start', 'go', 'wait', 'stop', 'end'].includes(e.k)) last.set(f, e);
        // Un commit o unas pruebas también son señal de que sigue.
        else if (was && (was.k === 'start' || was.k === 'go')) last.set(f, { ...was, t: e.t });
      }
    }
    const list = [...last.values()], since = (k: Note['k'], most: number): number => list.filter(e => e.k === k && now - e.t >= RING && now - e.t < most).length;
    return { busy: list.filter(e => (e.k === 'start' || e.k === 'go') && now - e.t < QUIET).length, waiting: since('wait', GONE), finished: since('stop', RING + BRIEF) };
  };
};

const some = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
const and = (list: string[]): string => list.join(', ').replace(/, ([^,]*)$/, ' y $1');
/** Lo que ha pasado mientras estaba cerrada. Vacío si no ha llegado nada. */
export const digest = (e: Earned, finished: string[], begun: string | null): string => {
  const came = [e.crates ? some(e.crates, 'caja', 'cajas') : '', e.commits ? some(e.commits, 'commit', 'commits') : '', e.baskets ? some(e.baskets, 'cesta de comida', 'cestas de comida') : '', e.ships ? some(e.ships, 'barco', 'barcos') : ''].filter(Boolean);
  if (!came.length) return '';
  return [`Mientras trabajabas: ${and(came)}.`, finished.length ? `Han terminado ${and(finished)}.` : '', begun ? `Ahora están con ${begun}.` : ''].filter(Boolean).join(' ');
};
