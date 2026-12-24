import { finish, missing, plan, planOf, reachable } from './camp.ts';
import type { Site } from './site.ts';
import { chiefOf } from './village.ts';
import { chooseByCode } from './works.ts';
import { STOCKS, inWork, room, tell, write } from './world.ts';
import type { World } from './world.ts';

/** Lo que el trabajo de quien mira ha traído a la playa. */
export interface Haul { /** Cajas: cada una vale por una unidad de madera, piedra o fibra. */ crates: number; /** Raciones. */ food: number; /** Barcos: uno por versión sacada. */ ships: number }
/** Horas de obra que adelanta cada caja al abrir la isla, y obras que se terminan como mucho en cada apertura. */
export const HOURS_PER_CRATE = 1.5, WORKS_PER_VISIT = 2;

const count = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
/** Deja en la playa lo que ha llegado. */
export const wash = (w: World, h: Haul): void => {
  w.cargo += h.crates; w.stock.food = Math.min(room(w), w.stock.food + h.food);
  if (h.ships) { tell(w, 'Un barco ha dejado un montón de cajas en la playa.'); write(w, 'gift', 'Un barco deja un montón de cajas en la playa y se va saludando.'); }
  else if (h.crates || h.food) tell(w, `El mar ha traído ${[h.crates ? count(h.crates, 'caja', 'cajas') : '', h.food ? 'una cesta de comida' : ''].filter(Boolean).join(' y ')}.`);
};
/** Adelanta las obras sin que pase el tiempo: se usa al abrir, con las cajas llegadas mientras estaba cerrada. Devuelve lo que se ha terminado. */
export const hasten = (w: World, site: Site, crates: number): string[] => {
  const done: string[] = [];
  let hours = crates * HOURS_PER_CRATE;
  while (hours > 1e-6 && done.length < WORKS_PER_VISIT) {
    let b = w.buildings.find(x => inWork(x) && !x.damaged);
    if (!b) { chooseByCode(w, site, chiefOf(w)?.name ?? ''); plan(w, site); b = w.buildings.find(x => inWork(x) && !x.damaged); }
    if (!b) break;
    for (const k of STOCKS) { const n = Math.min(b.needs[k] ?? 0, Math.floor(w.cargo)); if (n > 0) { w.cargo -= n; b.needs[k] = b.needs[k]! - n; } if ((b.needs[k] ?? 1) <= 0) delete b.needs[k]; }
    const o = planOf(b), more = Math.min(reachable(b) - b.done, hours / o.hours);
    if (more <= 1e-9) break;
    b.done += more; hours -= more * o.hours;
    if (missing(b) === 0 && b.done >= 1 - 1e-6) { finish(w, b); done.push(o.name); }
  }
  plan(w, site);
  return done;
};
