import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeIsland } from '../engine/island.ts';
import { makeSite, spacious } from '../engine/site.ts';
import type { Site } from '../engine/site.ts';
import { checkWorld, newWorld } from '../engine/world.ts';
import type { Mode, World } from '../engine/world.ts';

export interface Game { world: World; site: Site; /** Qué ha pasado al abrirla, para contarlo. */ note: string }
const FILE = 'isla.json', COPY = 'isla.anterior.json';

/** La isla de siempre está en la carpeta principal; la del trabajo, dentro de ella. */
export const homeOf = (base: string, mode: Mode): string => mode === 'work' ? join(base, 'trabajo') : base;

/** Guarda en un fichero aparte y lo renombra, así un corte nunca deja el bueno a medias. Conserva el anterior. */
export const save = (dir: string, world: World): void => {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, FILE), fresh = `${file}.nuevo`;
  writeFileSync(fresh, JSON.stringify(world));
  if (existsSync(file)) copyFileSync(file, join(dir, COPY));
  renameSync(fresh, file);
};

const read = (file: string): Omit<Game, 'note'> => {
  const world = checkWorld(JSON.parse(readFileSync(file, 'utf8'))), site = makeSite(makeIsland(world.seed));
  return { world: checkWorld(world, site), site };
};

/** Abre la isla guardada, o la copia si la última no vale. Si ninguna vale, lanza un error: nunca empieza otra por su cuenta. */
export const load = (dir: string): Game | null => {
  const file = join(dir, FILE), copy = join(dir, COPY);
  if (!existsSync(file) && !existsSync(copy)) return null;
  let why = 'falta el fichero';
  if (existsSync(file)) try { return { ...read(file), note: 'Sigue la isla guardada.' }; } catch (e) { why = e instanceof Error ? e.message : String(e); }
  if (existsSync(copy)) try { return { ...read(copy), note: `La última copia no vale (${why}). Sigue la anterior.` }; } catch { /* se explica abajo */ }
  throw new Error(`No se puede abrir la isla de ${dir}: ${why}. No se ha tocado nada; con --nueva se archiva y empieza otra.`);
};

/** Guarda lo que hubiera en una carpeta aparte, sin borrar nada. */
export const archive = (dir: string): string | null => {
  const old = [FILE, COPY].filter(f => existsSync(join(dir, f)));
  if (!old.length) return null;
  const root = join(dir, 'archivo');
  mkdirSync(root, { recursive: true });
  const to = join(root, `isla-${readdirSync(root).length + 1}`);
  mkdirSync(to);
  for (const f of old) renameSync(join(dir, f), join(to, f));
  return to;
};

/** Una isla nueva con bosque suficiente para vivir de él y sitio para que crezca la aldea. */
export const begin = (seed: number, mode: Mode = 'auto'): Game => {
  for (let s = seed; ; s++) {
    const site = makeSite(makeIsland(s));
    if (site.sources.filter(q => q.kind === 'tree').length >= 60 && spacious(site) && ['pier', 'totem'].every(k => site.slots.some(q => q.kind === k))) return { world: newWorld(s, site, mode), site, note: `Empieza una isla nueva, con la semilla ${s}.` };
  }
};
