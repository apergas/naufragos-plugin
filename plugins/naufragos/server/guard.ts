import { step } from '../engine/step.ts';
import type { Site } from '../engine/site.ts';
import type { World } from '../engine/world.ts';

/** Fallos del motor en una hora a partir de los que es mejor parar que seguir intentándolo. */
export const TOO_MANY = 5;

/** Un paso que aguanta un error: vuelve a la última copia, cambia el azar para no caer en lo mismo y sigue. */
export const makeStep = (world: World, site: Site, saved: () => World | null, report: (text: string) => void, move: (w: World, s: Site) => void = step, clock: () => number = Date.now): (() => void) => {
  let faults: number[] = [];
  return () => {
    try { move(world, site); } catch (e) {
      report(e instanceof Error ? (e.stack ?? e.message).split('\n').slice(0, 3).join(' ').slice(0, 400) : String(e));
      faults = [...faults.filter(t => t > clock() - 3_600_000), clock()];
      if (faults.length > TOO_MANY) throw new Error('Demasiados fallos seguidos: la isla se para. Lo guardado está bien.');
      const old = saved();
      // El mundo es siempre el mismo objeto: lo usan el envío y las consultas.
      if (old) { for (const k of Object.keys(world)) delete (world as unknown as Record<string, unknown>)[k]; Object.assign(world, old); }
      world.rng += 1000 * faults.length; world.dilemma = null; world.story.next = world.minute + 60;
    }
  };
};
