import { DAY } from './clock.ts';
import type { Season } from './clock.ts';
import { cover } from './camp.ts';
import { isWet } from './nature.ts';
import type { Weather } from './weather.ts';
import { housed } from './works.ts';
import { ageOf, built, improved, roll, tell } from './world.ts';
import type { Need, Person, World } from './world.ts';

/** Lo que baja o sube por minuto. */
export const RATE = { hunger: 100 / (30 * 60), thirst: 100 / (20 * 60), awake: 100 / (30 * 60), bed: 100 / (8 * 60), ground: 100 / (10 * 60) };
export const MEAL = { cold: 40, hot: 52 }, DRINK = 35;
/** Por debajo de `ill` se cae enfermo, y hasta `well` no se levanta. */
export const HEALTH = { ill: 25, well: 60 };
const HEAL = 8 / DAY, STARVE = 100 / (3 * DAY), COLD = 18 / DAY;

const add = (p: Person, need: Need, by: number): void => { p.needs[need] = Math.min(100, Math.max(0, p.needs[need] + by)); };

/** Un minuto de vida de una persona. `index` dice qué cama le toca. */
export const live = (w: World, p: Person, index: number, season: Season, weather: Weather): void => {
  const asleep = p.act === 'sleep', covered = index < cover(w), wet = isWet(weather);
  const age = ageOf(w, p);
  // El primer año no se separa de su cama, y lo cuidan entre todos.
  if (age < 1) { Object.assign(p.needs, { hunger: 80, thirst: 80, sleep: 20, health: 90, spirit: 80 }); return; }
  add(p, 'hunger', -RATE.hunger * (age < 14 ? 0.6 : 1) * (asleep ? 0.6 : 1) * (season === 'winter' ? 1.35 : 1)); add(p, 'thirst', -RATE.thirst * (asleep ? 0.6 : 1));
  add(p, 'sleep', asleep ? (covered ? RATE.bed * (improved(w, 'shelter') ? 1.15 : 1) : RATE.ground) : -RATE.awake);

  const { hunger, thirst } = p.needs;
  if (hunger <= 0) add(p, 'health', -STARVE);
  if (thirst <= 0) add(p, 'health', -STARVE);
  if (asleep && !covered && (wet || season === 'winter')) add(p, 'health', -COLD);
  if (season === 'winter' && !w.burning) add(p, 'health', -COLD / 2);
  if (hunger > 15 && thirst > 15) add(p, 'health', HEAL * (built(w, 'infirmary') ? 2 : 1) * (p.cared > w.minute ? 2 : 1));

  // El ánimo va despacio hacia donde lo empujan las cosas.
  const goal = 58 + (w.burning ? 8 : -6) + (covered ? 6 : -10) - (wet && !asleep ? 8 : 0) - (hunger < 25 ? 22 : 0) - (thirst < 25 ? 15 : 0) - (p.needs.sleep < 20 ? 12 : 0) - (p.sick ? 15 : 0)
    + (built(w, 'torch') ? 3 : 0) + (built(w, 'totem') ? 2 : 0) + (improved(w, 'shelter') ? 2 : 0) + (housed(w, p) ? 5 : 0) + (built(w, 'signal') ? 3 : 0) + (built(w, 'lighthouse') ? 5 : 0) + (season === 'summer' ? 4 : season === 'winter' ? -6 : 0);
  add(p, 'spirit', (goal - p.needs.spirit) / (10 * 60));

  // Una vez al día, a la hora de cada uno, se tira a ver si enferma.
  if (!p.sick && w.minute % DAY === 9 * 60 + index * 7 && w.minute > 3 * DAY && roll(w) < 0.012 * (improved(w, 'well') ? 0.8 : 1) * (season === 'winter' ? 2.5 : 1) * (p.needs.spirit < 40 ? 1.5 : 1)) p.needs.health = Math.min(p.needs.health, 20);
  if (!p.sick && p.needs.health < HEALTH.ill) { p.sick = true; p.task = null; p.path = []; p.carrying = null; tell(w, p.needs.hunger <= 0 ? `${p.name} no puede más de hambre y guarda cama.` : `${p.name} tiene fiebre y guarda cama.`); }
  else if (p.sick && p.needs.health >= HEALTH.well) { p.sick = false; p.task = null; p.path = []; tell(w, `${p.name} ya está bien.`); }
};
