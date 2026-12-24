import { DAY, momentAt } from './clock.ts';
import type { Site } from './site.ts';
import { weatherAt } from './weather.ts';
import { BASE, FIGURES, slotFor, workIn, workOf, worthy } from './works.ts';
import type { Cost, Work } from './works.ts';
import { GROWN, ageOf, inWork, roll, tell, write } from './world.ts';
import type { Building, BuildingKind, World } from './world.ts';

export const planOf = workIn;
export const missing = (b: Building): number => Object.values(b.needs).reduce((a, n) => a + n, 0);
/** Hasta dónde se puede construir con el material que ya está en la obra. */
export const reachable = (b: Building): number => {
  const total = Object.values(b.damaged ? repair(b) : costOf(b)).reduce((a, n) => a + n, 0), from = b.damaged ? WORN : 0;
  return from + (1 - from) * (1 - missing(b) / Math.max(1, total));
};
/** A cuánto baja una construcción dañada, y qué parte del material se salva de unas ruinas. */
export const WORN = 0.75;
const costOf = (b: Building): Cost => b.ruin ? half(planOf(b).cost) : planOf(b).cost;
const half = (cost: Cost): Cost => Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, Math.ceil(n / 2)]));
const repair = (b: Building): Cost => Object.fromEntries(Object.entries(planOf(b).cost).map(([k, n]) => [k, Math.max(1, Math.round(n / 4))]));
/** Estropea un edificio entero: pide un cuarto de su material. */
export const damage = (b: Building): void => { b.done = WORN; b.damaged = true; b.needs = repair(b); };

/** Quien está en el solar, o lo va a cruzar, tiene que salir antes de que se cierre. */
const clear = (w: World, tile: number, size: number): boolean => !w.people.some(p => [p, ...p.path].some(q => Math.floor(q.y) * size + Math.floor(q.x) === tile));
/** Empieza una obra: en unas ruinas, en lo que ya está o en su hueco. Devuelve falso si todavía no se puede. */
const begin = (w: World, site: Site, o: Work): boolean => {
  const old = w.buildings.find(b => b.kind === o.kind && (b.idle || ((o.level > 1 || o.kind === 'totem') && b.done >= 1)));
  if (old) {
    old.idle = false;
    if (old.done >= 1) old.done = 0;
    old.needs = { ...costOf(old) }; return true;
  }
  const slot = slotFor(w, site, o.kind), at = slot === null ? undefined : site.slots[slot];
  if (slot === null || !at || (at.kind === 'lot' && !clear(w, at.tile, site.island.size))) return false;
  w.buildings.push({ kind: o.kind, slot, done: 0, level: 0, needs: { ...o.cost }, damaged: false, idle: false, ruin: false });
  return true;
};
/** Las seis primeras que faltan por empezar, en orden. */
const nextBase = (w: World): Work | undefined => { const k = BASE.find(x => !w.buildings.some(b => b.kind === x && !b.idle)); return k && workOf(k); };
/** Lo que pedirá la próxima obra, para ir juntándolo. En la isla del trabajo, las elegidas no se juntan: lo trae el mar. */
export const nextCost = (w: World): Cost => { const o = nextBase(w) ?? (w.mode === 'auto' && w.village.project && !w.village.project.started ? workOf(w.village.project.id) : undefined); return o?.cost ?? {}; };

/** Empieza la obra que toca. Nunca hay más de dos a la vez, y la segunda espera a que la primera tenga su material. */
export const plan = (w: World, site: Site): void => {
  // Los solares en obras o construidos cortan el paso.
  for (const b of w.buildings) { const s = site.slots[b.slot]!; if (s.kind === 'lot') site.blocked.add(s.tile); }
  const open = w.buildings.filter(inWork), base = nextBase(w), p = w.village.project;
  if (open.length > 1 || open.some(b => missing(b) > 0)) return;
  if (base) { begin(w, site, base); return; }
  const o = p && !p.started ? workOf(p.id) : undefined;
  if (!p || !o || !begin(w, site, o)) return;
  p.started = true;
  // Las antorchas van todas seguidas.
  if (o.kind === 'torch') while (w.buildings.some(b => b.kind === 'torch' && b.idle) || slotFor(w, site, 'torch') !== null) if (!begin(w, site, o)) break;
};

export const finish = (w: World, b: Building): void => {
  // Se mira como si faltara algo: ya entero, `planOf` daría la obra anterior.
  const { name } = planOf(b.damaged ? b : { ...b, done: 0 }), p = w.village.project, first = !b.damaged;
  if (first && b.kind === 'totem') carve(w);
  else {
    tell(w, first ? `Han terminado ${name}.` : `Ya han arreglado ${name}.`);
    if (first && b.kind !== 'torch') write(w, 'built', p && workOf(p.id)?.kind === b.kind && p.who ? `Terminan ${name}, que eligió ${p.who}.` : `Terminan ${name}.`);
  }
  if (first) b.level++;
  b.done = 1; b.damaged = false; b.ruin = false; b.needs = {};
  for (const q of w.people) q.needs.spirit = Math.min(100, q.needs.spirit + 8);
};
/** Cada figura del tótem recuerda algo que ha pasado de verdad. */
const carve = (w: World): void => {
  const e = worthy(w);
  if (!e) return;
  w.totem.push({ minute: e.minute, seen: w.minute, kind: e.kind, text: e.text }); if (w.totem.length > FIGURES) w.totem.shift();
  tell(w, `Tallan una figura en el tótem, para recordar esto: ${e.text}`);
};

const SOLID: readonly BuildingKind[] = ['signal', 'fire', 'torch', 'totem'];
/** Una tormenta fuerte rompe algo de vez en cuando; y con los días, todo pide un arreglo. */
export const decay = (w: World): void => {
  if (w.minute % 180) return;
  const storm = weatherAt(w.seed, w.minute) === 'storm', chance = storm ? 0.16 : 0.03;
  if (roll(w) >= chance) return;
  const whole = w.buildings.filter(b => b.done >= 1 && !SOLID.includes(b.kind) && !(b.kind === 'cabin' && b.level > 1));
  const b = whole[Math.floor(roll(w) * whole.length)];
  if (!b || w.buildings.some(o => o.damaged)) return;
  damage(b);
  tell(w, storm ? `La tormenta ha dañado ${planOf(b).name}.` : `Se ha roto algo en ${planOf(b).name}.`);
};
/** Sin nadie que lo cuide, todo se cae. Las seis primeras se levantan otra vez en orden; las demás esperan a que alguien las elija. */
export const collapse = (w: World): void => {
  for (const b of w.buildings) Object.assign(b, { damaged: false, level: 0, idle: true, ruin: true, needs: {}, done: Math.min(b.done, 0.2 + roll(w) * 0.25) });
  w.village.project = null;
};

export const dayOf = (minute: number): number => momentAt(minute).day;
/** Personas que duermen a cubierto. */
export const cover = (w: World): number => w.buildings.reduce((n, b) => n + (b.level < 1 ? 0 : b.kind === 'shelter' ? 4 : b.kind === 'cabin' ? 8 : 0), 0);
/** Las obras en las que se trabaja. */
export const active = (w: World): Building[] => w.buildings.filter(inWork).slice(0, 3);
export const NIGHT = { from: 22, to: 6 };
/** Quién vigila: uno distinto cada noche, si está sano. La noche cuenta como del día en que empieza. */
export const guardOf = (w: World): number => {
  const night = Math.floor((w.minute - DAY / 2) / DAY), n = w.people.length;
  for (let k = 0; k < n; k++) { const i = (((night + k) % n) + n) % n; if (!w.people[i]!.sick && ageOf(w, w.people[i]!) >= GROWN) return i; }
  return -1;
};
