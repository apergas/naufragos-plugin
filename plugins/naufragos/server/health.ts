import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Minutos reales entre una nota y la siguiente, y notas que se guardan: más de una semana. */
export const EVERY = 10, NOTES = 2000;
export interface Note {
  at: string; kind: 'start' | 'sample' | 'stop' | 'fault'; /** Minutos que lleva en marcha. */ up: number; /** Memoria, en MB. */ rss: number; /** Minuto de la isla. */ minute: number; people: number; era: number;
  /** Bytes del mundo y de toda la carpeta. */ world: number; disk: number; /** Consultas del día. */ asked: number; /** Lo más que se ha retrasado un paso desde la nota anterior, en milisegundos. */ late: number; text?: string;
}
export const sizeOf = (dir: string): number => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? sizeOf(join(dir, f.name)) : statSync(join(dir, f.name), { throwIfNoEntry: false })?.size ?? 0), 0) : 0;

/** Añade líneas a un fichero sin dejar que crezca: al pasar un quinto del tope, se queda con las últimas. */
export const makeLog = (dir: string, name: string, limit: number): ((line: object) => void) => {
  const file = join(dir, name);
  let count = -1;
  return line => {
    mkdirSync(dir, { recursive: true });
    if (count < 0) count = existsSync(file) ? readFileSync(file, 'utf8').split('\n').length - 1 : 0;
    appendFileSync(file, `${JSON.stringify(line)}\n`);
    if (++count > limit * 1.2) { const last = readFileSync(file, 'utf8').trimEnd().split('\n').slice(-limit); writeFileSync(file, `${last.join('\n')}\n`); count = last.length; }
  };
};
/** Lee un registro. Una línea cortada por un apagón se salta. */
export const readLog = <T>(dir: string, name: string): T[] => existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as T] : []; } catch { return []; } }) : [];

export interface Check { what: string; ok: boolean; value: string }
const middle = (list: number[]): number => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
/** Horas en marcha y veces abierta que hacen falta para darla por buena. */
export const HOURS = 24, OPENS = 20;
/** Responde a cada criterio de aguante. `now` cuenta si la isla ha dejado de apuntar. */
export const review = (notes: Note[], now: number = Date.now()): Check[] => {
  if (!notes.length) return [{ what: 'Hay notas de salud', ok: false, value: 'ninguna' }];
  const time = (n: Note): number => new Date(n.at).getTime(), last = notes.at(-1)!, starts = notes.filter(n => n.kind === 'start').length, total = notes.reduce((a, n, i) => a + (!notes[i + 1] || notes[i + 1]!.kind === 'start' ? n.up : 0), 0) / 60;
  let crashes = 0, asleep = 0;
  notes.forEach((n, i) => {
    const before = notes[i - 1], gap = before ? (time(n) - time(before)) / 60_000 : 0;
    if (n.kind === 'start' && before) { if (before.kind !== 'stop') crashes++; } else if (gap > EVERY * 2.5) asleep += gap - EVERY;
  });
  // Se compara dentro de cada arranque, pasada la primera hora, y se da el peor.
  const runs = notes.reduce<Note[][]>((all, n) => { if (n.kind === 'start' || !all.length) all.push([]); all.at(-1)!.push(n); return all; }, []).map(r => r.filter(n => n.kind === 'sample' && n.up >= 60)).filter(r => r.length >= 12);
  const growth = runs.map(r => middle(r.slice(-6).map(n => n.rss)) - middle(r.slice(0, 6).map(n => n.rss))), worst = growth.length ? Math.max(...growth) : null;
  const most = (f: (n: Note) => number): number => Math.max(...notes.map(f)), faults = notes.filter(n => n.kind === 'fault'), quiet = (now - time(last)) / 60_000, hours = (m: number): string => `${Math.round(m / 6) / 10} horas`;
  return [
    { what: `${HOURS} horas en marcha`, ok: total >= HOURS, value: `${Math.round(total * 10) / 10} horas` },
    { what: `Abierta ${OPENS} veces`, ok: starts >= OPENS, value: `${starts}` },
    { what: 'En marcha o bien cerrada', ok: last.kind === 'stop' || quiet < EVERY * 2.5, value: `última nota hace ${Math.round(quiet)} minutos` },
    { what: 'Sin caídas', ok: crashes === 0, value: `${crashes} (con el Mac dormido, ${hours(asleep)})` },
    { what: 'Sin fallos', ok: !faults.length, value: faults.length ? `${faults.length}; el último: ${faults.at(-1)!.text ?? ''}` : 'ninguno' },
    { what: 'La memoria no crece', ok: worst !== null && worst < 40, value: worst === null ? 'aún no hay bastantes notas' : `${worst > 0 ? '+' : ''}${Math.round(worst)} MB; máximo ${Math.round(most(n => n.rss))} MB` },
    { what: 'Menos de 200 MB en disco', ok: most(n => n.disk) < 200e6, value: `${Math.round(most(n => n.disk) / 1e4) / 100} MB; el mundo, ${Math.round(most(n => n.world) / 1000)} KB` },
    { what: 'Menos de 250 consultas al día', ok: most(n => n.asked) <= 250, value: `${most(n => n.asked)} el día que más` },
  ];
};
