import { MEAL, DRINK } from './needs.ts';
import { take, YIELD } from './nature.ts';
import { finish, planOf, reachable } from './camp.ts';
import { bySea, fromCrates } from './works.ts';
import type { Site, SourceKind } from './site.ts';
import { STOCKS, ageOf, built, improved, roll, room, tell } from './world.ts';
import type { Act, Job, Mood, Person, Skill, Stock, World } from './world.ts';

interface Work { act: Act; minutes: number; skill: Skill | null; source?: SourceKind; amount?: number; /** Se puede hacer con tormenta. */ safe?: boolean; mood?: Mood }
export const WORK: Record<Job, Work> = {
  chop: { act: 'chop', minutes: 80, skill: 'chop', source: 'tree', amount: 4, mood: 'wood' },
  fish: { act: 'fish', minutes: 80, skill: 'fish', source: 'fish', amount: 2, mood: 'fish' },
  berries: { act: 'gather', minutes: 60, skill: 'gather', source: 'berries', amount: 2 },
  mine: { act: 'dig', minutes: 80, skill: 'mine', source: 'rock', amount: 3 },
  fibre: { act: 'gather', minutes: 40, skill: 'gather', source: 'fibre', amount: 3 },
  herbs: { act: 'gather', minutes: 40, skill: 'gather', source: 'herbs', amount: 3 },
  farm: { act: 'dig', minutes: 80, skill: 'farm', amount: 2 },
  water: { act: 'gather', minutes: 20, skill: null, source: 'stream', amount: 12, safe: true },
  cook: { act: 'cook', minutes: 40, skill: 'cook', safe: true, mood: 'food' },
  haul: { act: 'think', minutes: 2, skill: null, safe: true },
  build: { act: 'build', minutes: 60, skill: 'build', safe: true },
  nurse: { act: 'heal', minutes: 60, skill: 'heal', safe: true, mood: 'heart' },
  council: { act: 'think', minutes: 600, skill: null, safe: true, mood: 'talk' },
  look: { act: 'look', minutes: 45, skill: null },
  mend: { act: 'build', minutes: 40, skill: 'build', safe: true },
  explore: { act: 'look', minutes: 25, skill: null }, chat: { act: 'talk', minutes: 20, skill: null, safe: true, mood: 'talk' },
  bring: { act: 'think', minutes: 1, skill: null, safe: true }, deliver: { act: 'think', minutes: 1, skill: null, safe: true },
  eat: { act: 'eat', minutes: 20, skill: null, safe: true, mood: 'food' }, drink: { act: 'think', minutes: 4, skill: null, safe: true },
  sleep: { act: 'sleep', minutes: 30, skill: null, safe: true, mood: 'sleep' }, rest: { act: 'sit', minutes: 14, skill: null, safe: true },
  guard: { act: 'sit', minutes: 30, skill: null, safe: true }, shelter: { act: 'sit', minutes: 25, skill: null, safe: true },
};
/** Lo que se puede llevar en un viaje a una obra. */
export const LOAD = 10;
/** Gente que cabe en una obra. */
export const CREW = 2;

/** Trabajo por minuto: cuenta la maña, el ánimo y el taller. */
export const pace = (w: World, p: Person, skill: Skill | null): number =>
  !skill ? 1 : (1 + p.skill[skill] * 0.004) * (0.7 + p.needs.spirit * 0.0045) * (improved(w, 'workshop') ? 1.25 : built(w, 'workshop') ? 1.15 : 1) * (ageOf(w, p) < 14 ? 0.6 : ageOf(w, p) > 62 ? 0.8 : 1);

/** Cuánto da un trabajo de recoger, si queda. */
export const amountOf = (w: World, job: Job): number => job === 'fish' && built(w, 'boat') ? built(w, 'pier') ? 5 : 4 : job === 'farm' && improved(w, 'garden') ? 3 : job === 'water' && built(w, 'well') ? 20 : WORK[job].amount ?? 0;

const pocket = (w: World, stock: Stock, amount: number): void => { w.stock[stock] = Math.min(room(w), w.stock[stock] + amount); };
const learn = (p: Person, skill: Skill | null, minutes: number): void => { if (skill) p.skill[skill] = Math.min(100, p.skill[skill] + minutes * 0.004 * (1 - p.skill[skill] / 110)); };

/** Un minuto de trabajo en el sitio. Devuelve verdadero cuando ha terminado. */
export const work = (w: World, site: Site, p: Person): boolean => {
  const task = p.task!, { skill, act } = WORK[task.job], speed = pace(w, p, skill);
  p.act = task.job === 'council' ? (Math.floor(w.minute / 5) + w.people.indexOf(p)) % 2 ? 'talk' : 'think' : act === 'sit' && p.act !== 'walk' && ['talk', 'argue', 'sit'].includes(p.act) ? p.act : act;
  if (task.job === 'build') {
    const b = w.buildings[task.target!];
    if (!b || b.done >= 1) return true;
    const top = reachable(b), step = speed / (planOf(b).hours * 60);
    if (b.done >= top - 1e-9) return true;
    b.done = Math.min(top, b.done + step);
    if (b.done >= 1 - 1e-6) { finish(w, b); p.mood = 'idea'; }
  }
  if (task.job === 'nurse') { const sick = w.people[task.target!]; if (!sick?.sick) return true; sick.cared = w.minute + 8 * 60; }
  if (task.job === 'council') {
    // Se miran entre ellos, no al fuego.
    const mate = w.people.filter(q => q !== p && q.task?.job === 'council').sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (mate) p.face = Math.atan2(mate.x - p.x, mate.y - p.y);
  }
  learn(p, skill, 1);
  if (skill) p.today[task.job] = (p.today[task.job] ?? 0) + 1;
  return (task.left -= speed) <= 0;
};

/** Lo que pasa al terminar. Puede dejar a la persona cargada, y entonces lo siguiente es llevarlo. */
export const complete = (w: World, site: Site, p: Person): void => {
  const { job, target } = p.task!, { source } = WORK[job];
  p.last = job; p.task = null;
  if (source || job === 'water') {
    // Con pozo, el agua sale del pozo y `target` queda vacío.
    const amount = target === null ? amountOf(w, job) : take(w, site, target, amountOf(w, job));
    if (amount > 0) p.carrying = { stock: source ? YIELD[source].stock : 'water', amount };
    if ((job === 'chop' || job === 'mine') && w.minute > 3 * 1440 && roll(w) < 0.004) { p.needs.health = Math.max(5, p.needs.health - 40); tell(w, `${p.name} se ha hecho daño ${job === 'chop' ? 'talando' : 'picando piedra'}.`); }
  } else if (job === 'farm') p.carrying = { stock: 'food', amount: amountOf(w, job) };
  else if (job === 'bring') { if (p.carrying) pocket(w, p.carrying.stock, p.carrying.amount); p.carrying = null; }
  else if (job === 'haul') {
    const b = w.buildings[target!];
    if (!b) return;
    const beach = site.landing[0]!, crates = fromCrates(w, b) && Math.hypot(p.x - beach.x, p.y - beach.y) < 1;
    const stock = STOCKS.find(k => (b.needs[k] ?? 0) > 0 && (crates || (!bySea(w, b) && w.stock[k] >= 1)));
    if (!stock) return;
    const amount = Math.min(LOAD, b.needs[stock]!, Math.floor(crates ? w.cargo : w.stock[stock]));
    if (crates) w.cargo -= amount; else w.stock[stock] -= amount;
    p.carrying = { stock, amount };
    p.task = { job: 'deliver', going: true, left: 1, target, face: null };
  } else if (job === 'deliver') {
    const b = w.buildings[target!], load = p.carrying;
    p.carrying = null;
    if (!load) return;
    const used = Math.min(load.amount, b?.needs[load.stock] ?? 0);
    if (b && used > 0) { b.needs[load.stock] = b.needs[load.stock]! - used; if (b.needs[load.stock]! <= 0) delete b.needs[load.stock]; }
    // Lo que sobra de las cajas vuelve a ellas: es trabajo de quien mira y no se pierde.
    if (b && bySea(w, b)) w.cargo += load.amount - used; else pocket(w, load.stock, load.amount - used);
  } else if (job === 'cook') { const n = Math.min(w.people.length, Math.floor(w.stock.food)); w.stock.food -= n; w.pot += n; }
  else if (job === 'drink') { if (target !== null) p.needs.thirst = 100; else if (w.stock.water >= 1) { const cups = Math.min(3, Math.floor(w.stock.water), Math.ceil((100 - p.needs.thirst) / DRINK)); w.stock.water -= cups; p.needs.thirst = Math.min(100, p.needs.thirst + DRINK * cups); } }
  else if (job === 'eat') {
    const hot = w.pot >= 1;
    if (hot) w.pot--; else if (w.stock.food >= 1) w.stock.food--; else return;
    p.needs.hunger = Math.min(100, p.needs.hunger + (hot ? MEAL.hot : MEAL.cold)); p.needs.spirit = Math.min(100, p.needs.spirit + (hot ? 4 : 1));
  } else if (job === 'nurse') { const sick = w.people[target!]; if (sick && w.stock.medicine >= 1) { w.stock.medicine -= improved(w, 'infirmary') ? 0.5 : 1; sick.needs.health = Math.min(100, sick.needs.health + 6); } }
};
