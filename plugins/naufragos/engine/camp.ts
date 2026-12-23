import { DAY, momentAt } from './clock.ts';
import type { Site } from './site.ts';
import { weatherAt } from './weather.ts';
import { GROWN, ageOf, roll, tell, write } from './world.ts';
import type { Building, BuildingKind, Stock, World } from './world.ts';

/** `hours` son las horas de trabajo de una persona. */
export interface Plan { kind: BuildingKind; cost: Partial<Record<Stock, number>>; hours: number; name: string }
/** En orden: cada una se empieza cuando la anterior tiene ya su material. */
export const PLANS: readonly Plan[] = [
  { kind: 'fire', cost: { wood: 6, stone: 6 }, hours: 4, name: 'la hoguera' },
  { kind: 'shelter', cost: { wood: 16, fibre: 16 }, hours: 20, name: 'el refugio de hojas' },
  { kind: 'store', cost: { wood: 45, stone: 12 }, hours: 60, name: 'el almacén' },
  { kind: 'well', cost: { wood: 12, stone: 50 }, hours: 70, name: 'el pozo' },
  { kind: 'garden', cost: { wood: 24, fibre: 10 }, hours: 45, name: 'el huerto' },
  { kind: 'cabin', cost: { wood: 80, stone: 30, fibre: 20 }, hours: 170, name: 'la cabaña' },
  { kind: 'rack', cost: { wood: 20, fibre: 12 }, hours: 25, name: 'el secadero' },
  { kind: 'torch', cost: { wood: 8, fibre: 6 }, hours: 8, name: 'una antorcha' },
  { kind: 'torch', cost: { wood: 8, fibre: 6 }, hours: 8, name: 'otra antorcha' },
  { kind: 'torch', cost: { wood: 8, fibre: 6 }, hours: 8, name: 'la última antorcha' },
  { kind: 'workshop', cost: { wood: 100, stone: 60 }, hours: 210, name: 'el taller' },
  { kind: 'infirmary', cost: { wood: 80, stone: 30, fibre: 30 }, hours: 200, name: 'la enfermería' },
  { kind: 'boat', cost: { wood: 90, fibre: 30 }, hours: 200, name: 'la barca' },
  { kind: 'signal', cost: { stone: 40 }, hours: 30, name: 'la señal de socorro' },
  { kind: 'lighthouse', cost: { wood: 80, stone: 140 }, hours: 420, name: 'el faro' },
];

/** Cada hueco del campamento con su plan: el orden de `PLANS`, sin repetir hueco. */
export const slotOf = (site: Site, order: number): number => {
  const { kind } = PLANS[order]!, nth = PLANS.slice(0, order).filter(p => p.kind === kind).length;
  return site.slots.flatMap((s, i) => s.kind === kind ? [i] : [])[nth] ?? -1;
};
export const planOf = (w: World, b: Building): Plan => PLANS[Math.max(0, w.buildings.indexOf(b))] ?? PLANS[0]!;
export const nextPlan = (w: World): Plan | null => PLANS[w.buildings.length] ?? null;
export const missing = (b: Building): number => Object.values(b.needs).reduce((a, n) => a + n, 0);
/** Hasta dónde se puede construir con el material que ya está en la obra. */
export const reachable = (w: World, b: Building): number => {
  const total = Object.values(planOf(w, b).cost).reduce((a, n) => a + n, 0) * (b.damaged ? 0.25 : 1), from = b.damaged ? WORN : 0;
  return from + (1 - from) * (1 - missing(b) / Math.max(1, total));
};
/** A cuánto baja una construcción dañada. */
export const WORN = 0.75;

/** Empieza la obra que toca. Nunca hay más de dos a la vez, y la segunda espera a que la primera tenga su material. */
export const plan = (w: World, site: Site): void => {
  const open = w.buildings.filter(b => b.done < 1), next = nextPlan(w);
  if (!next || open.length > 1 || open.some(b => missing(b) > 0)) return;
  w.buildings.push({ kind: next.kind, slot: slotOf(site, w.buildings.length), done: 0, needs: { ...next.cost }, damaged: false });
};

export const finish = (w: World, b: Building): void => {
  const { name } = planOf(w, b);
  tell(w, b.damaged ? `Ya han arreglado ${name}.` : `Han terminado ${name}.`);
  if (!b.damaged && b.kind !== 'torch') write(w, 'built', `Terminan ${name}.`);
  b.done = 1; b.damaged = false; b.needs = {};
  for (const p of w.people) p.needs.spirit = Math.min(100, p.needs.spirit + 8);
};

/** Una tormenta fuerte rompe algo de vez en cuando; y con los días, todo pide un arreglo. */
export const decay = (w: World): void => {
  if (w.minute % 180) return;
  const storm = weatherAt(w.seed, w.minute) === 'storm', chance = storm ? 0.16 : 0.03;
  if (roll(w) >= chance) return;
  const whole = w.buildings.filter(b => b.done >= 1 && b.kind !== 'signal' && b.kind !== 'fire' && b.kind !== 'torch');
  const b = whole[Math.floor(roll(w) * whole.length)];
  if (!b || w.buildings.some(o => o.damaged)) return;
  const p = planOf(w, b);
  b.done = WORN; b.damaged = true;
  b.needs = Object.fromEntries(Object.entries(p.cost).map(([k, n]) => [k, Math.max(1, Math.round(n / 4))]));
  tell(w, storm ? `La tormenta ha dañado ${p.name}.` : `Se ha roto algo en ${p.name}.`);
};

export const dayOf = (minute: number): number => momentAt(minute).day;
/** Personas que duermen a cubierto. */
export const cover = (w: World): number => w.buildings.reduce((n, b) => n + (b.done >= WORN && b.kind === 'shelter' ? 4 : b.done >= WORN && b.kind === 'cabin' ? 8 : 0), 0);
/** Las obras en las que se trabaja: las primeras de la lista. Así unas ruinas se levantan de una en una. */
export const active = (w: World): Building[] => w.buildings.filter(b => b.done < 1).slice(0, 3);
export const NIGHT = { from: 22, to: 6 };
/** Quién vigila: uno distinto cada noche, si está sano. La noche cuenta como del día en que empieza. */
export const guardOf = (w: World): number => {
  const night = Math.floor((w.minute - DAY / 2) / DAY), n = w.people.length;
  for (let k = 0; k < n; k++) { const i = (((night + k) % n) + n) % n; if (!w.people[i]!.sick && ageOf(w, w.people[i]!) >= GROWN) return i; }
  return -1;
};
