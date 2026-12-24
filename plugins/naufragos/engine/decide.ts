import type { Moment } from './clock.ts';
import { CREW, LOAD, WORK, amountOf } from './jobs.ts';
import { NIGHT, active, guardOf, missing, nextCost, reachable } from './camp.ts';
import { YIELD, fuel } from './nature.ts';
import type { Site } from './site.ts';
import type { Point } from './island.ts';
import type { Weather } from './weather.ts';
import { STOCKS, ageOf, built, roll, room, usable } from './world.ts';
import { bond } from './bonds.ts';
import { bySea, fromCrates } from './works.ts';
import type { Focus, Job, Person, Stock, Task, World } from './world.ts';

/** Días de comida que se quieren guardar. En otoño se llena la despensa para el invierno. */
const LARDER = { spring: 3, summer: 4, autumn: 8, winter: 5 };
/** En la isla del trabajo pueden pasar años sin barca, secadero ni corral. Como hay menos obras, sobra tiempo para guardar más. */
const DEEP = { spring: 5, summer: 8, autumn: 16, winter: 12 };

/** Cuánto se quiere tener de cada cosa. */
export const goals = (w: World, now: Moment): Record<Stock, number> => {
  const n = w.people.length, cap = room(w), next = nextCost(w), need = (k: Stock): number => active(w).reduce((a, b) => a + (bySea(w, b) ? 0 : b.needs[k] ?? 0), 0) + (next[k] ?? 0);
  const fire = built(w, 'fire') ? fuel(now.season) * 2.5 : 4;
  return {
    food: Math.min(cap, n * 2 * (w.mode === 'work' ? DEEP : LARDER)[now.season]), water: Math.min(cap, n * 7), wood: Math.min(cap, fire + need('wood')),
    stone: Math.min(cap, 6 + need('stone')), fibre: Math.min(cap, 6 + need('fibre')), medicine: Math.min(cap, 8),
  };
};
const WEIGHT: Record<Stock, number> = { food: 9, water: 10, wood: 6, stone: 5, fibre: 5, medicine: 3 };
/** Trabajos de cada propósito del día. */
const FOCUS: Record<Focus, readonly Job[]> = { food: ['fish', 'berries', 'farm', 'cook'], build: ['build', 'haul', 'mend'], gather: ['chop', 'mine', 'fibre', 'water'], care: ['nurse', 'herbs', 'cook', 'water'], explore: ['explore', 'look', 'herbs'], rest: ['chat', 'look'] };
/** Lo que hacen los niños: jugar hasta los 6 y ayudar hasta los 14. */
const PLAY: readonly Job[] = ['chat', 'explore', 'look'], HELP: readonly Job[] = [...PLAY, 'berries', 'water', 'fibre', 'herbs', 'farm'];
const SOURCES: readonly Job[] = ['chop', 'fish', 'berries', 'mine', 'fibre', 'herbs'];

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export interface Choice { task: Task; at: Point }

/** Qué hace quien está libre. */
export const decide = (w: World, site: Site, p: Person, now: Moment, weather: Weather): Choice => {
  const me = w.people.indexOf(p), storm = weather === 'storm', hour = now.hour, night = hour >= NIGHT.from || hour < NIGHT.to;
  const make = (job: Job, at: Point, target: number | null = null, look: Point | null = null, left = WORK[job].minutes): Choice =>
    ({ at, task: { job, going: true, left, target, face: look ? Math.atan2(look.x - at.x, look.y - at.y) : null } });
  const seat = site.seats[me % site.seats.length]!, bed = site.beds[me % site.beds.length]!;
  const sleep = (): Choice => ({ at: bed, task: { job: 'sleep', going: true, left: 30, target: null, face: 0.3 + me * 0.25 } });
  const age = ageOf(w, p), can = age < 6 ? PLAY : age < 14 ? HELP : null;
  if (age < 1) return sleep();
  const { hunger, thirst, sleep: rest } = p.needs, edible = w.pot >= 1 || w.stock.food >= 1;
  const doing = (job: Job, target: number | null = null): number => w.people.filter(q => q !== p && q.task?.job === job && (target === null || q.task.target === target)).length;

  // Lo que se lleva en las manos se deja antes que nada.
  if (p.carrying) return make('bring', site.drop);
  const drink = (): Choice => {
    if (w.stock.water >= 1) return make('drink', site.drop);
    const i = nearest(w, site, p, 'stream');
    return make('drink', site.sources[i]!.stand, i, site.sources[i]!);
  };
  if (thirst < 30) return drink();
  if (hunger < 30 && edible) return make('eat', seat, null, site.fire);
  if (p.sick) return thirst < 60 ? drink() : hunger < 60 && edible ? make('eat', seat, null, site.fire) : sleep();
  if (night) {
    if (guardOf(w) === me) return make('guard', site.watch, null, site.fire);
    return sleep();
  }
  // Quien ha velado, o no ha dormido bastante, sigue en la cama.
  if (rest < 22 || (p.last === 'sleep' && rest < 75 && hour < 13)) return sleep();
  if (thirst < 60) return drink();
  const meal = (hour >= 7 && hour < 9) || (hour >= 13 && hour < 15) || hour >= 19;
  if (meal && hunger < 62 && edible) return make('eat', seat, null, site.fire);
  if (hour >= 19 || hour < 6.5) return make('rest', seat, null, site.fire);

  // De día, se puntúan los trabajos y se coge el mejor.
  const want = goals(w, now), n = w.people.length;
  let best: Choice | null = null, top = 0;
  const offer = (job: Job, value: number, choice: () => Choice): void => {
    if (value <= 0 || (can && !can.includes(job)) || (storm && !WORK[job].safe)) return;
    const { skill } = WORK[job];
    const mates = p.task === null && (job === 'build' || job === 'chat') ? w.people.filter(q => q !== p && q.task?.job === job) : [];
    const score = value * (p.plan && FOCUS[p.plan.focus].includes(job) ? 1.6 : 1) * (mates.length ? 1 + bond(w, p, mates[0]!) / 250 : 1) * (skill ? 0.85 + p.skill[skill] * 0.005 : 1) * (p.last === job ? 0.8 : 1) / (1 + ((p.today[job] ?? 0) / 260) ** 2) * (0.82 + roll(w) * 0.36);
    if (score <= top) return;
    const c = choice();
    if (score / (1 + far(p, c.at) * 0.035) <= top) return;
    top = score / (1 + far(p, c.at) * 0.035); best = c;
  };
  /** De 0 (hay de sobra) a 1 (no hay nada), contando lo que ya están trayendo. */
  const lack = (stock: Stock): number => {
    let have = w.stock[stock];
    for (const q of w.people) { if (q === p) continue; if (q.carrying?.stock === stock && q.task?.job !== 'deliver') have += q.carrying.amount; else if (q.task && gives(q.task.job) === stock) have += amountOf(w, q.task.job); }
    return Math.max(0, (want[stock] - have) / Math.max(1, want[stock]));
  };
  const hungry = w.stock.food < n * 2 ? 2 : 1;
  for (const job of SOURCES) {
    const kind = WORK[job].source!, { stock } = YIELD[kind], short = lack(stock);
    if (short <= 0) continue;
    const i = nearest(w, site, p, kind);
    if (i < 0) continue;
    const s = site.sources[i]!;
    // Lo que rinde cada forma de buscar comida: por eso con barca se pesca más.
    const worth = stock === 'food' ? hungry * (0.6 + amountOf(w, job) / WORK[job].minutes * 6) : 1;
    offer(job, WEIGHT[stock] * (0.35 + short) * worth, () => make(job, s.stand, i, s));
  }
  const garden = w.buildings.findIndex(b => b.kind === 'garden' && usable(b));
  if (garden >= 0 && now.season !== 'winter' && doing('farm') < 2 && lack('food') > 0) offer('farm', WEIGHT.food * (0.35 + lack('food')) * hungry * 0.95, () => { const s = site.slots[w.buildings[garden]!.slot]!; return make('farm', pick(w, s.stands, doing('farm')), garden, s); });
  if (lack('water') > 0) offer('water', WEIGHT.water * (0.2 + lack('water')), () => {
    const well = site.slots.find(s => s.kind === 'well')!;
    if (built(w, 'well')) return make('water', well.stands[0]!, null, well);
    const i = nearest(w, site, p, 'stream');
    return make('water', site.sources[i]!.stand, i, site.sources[i]!);
  });
  const pot = w.pot < n && w.burning && w.stock.food >= n && doing('cook') === 0;
  if (pot) offer('cook', (hour >= 11 && hour < 14) || hour >= 17 ? 14 : 0, () => make('cook', site.seats[1]!, null, site.fire));
  w.people.forEach((q, i) => { if (q.sick && q !== p && q.act === 'sleep' && q.cared <= w.minute && !doing('nurse', i)) offer('nurse', 13, () => { const k = i % site.beds.length; return make('nurse', site.bedside[k]!, i, site.beds[k]!); }); });
  const works = active(w);
  w.buildings.forEach((b, i) => {
    if (!works.includes(b)) return;
    const s = site.slots[b.slot]!, urgent = b.kind === 'fire' || b.kind === 'shelter' ? 1.5 : 1, coming = doing('haul', i) + doing('deliver', i);
    const crates = fromCrates(w, b);
    if (missing(b) > coming * LOAD && (crates || (!bySea(w, b) && STOCKS.some(k => (b.needs[k] ?? 0) > 0 && w.stock[k] >= Math.min(b.needs[k]!, 3) && (k !== 'wood' || w.stock.wood > (w.burning ? 5 : 0)))))) offer('haul', 9 * urgent, () => make('haul', crates ? site.landing[0]! : site.drop, i));
    const top = reachable(b);
    // Con el material a medias se espera a que haya para un buen rato de trabajo.
    if (b.done < top - (top < 1 ? 0.02 : 0) && doing('build', i) < CREW) offer('build', 7.5 * urgent, () => make('build', pick(w, s.stands, doing('build', i)), i, s));
  });
  // Si no hace falta nada: mirar el mar o arreglar herramientas.
  offer('look', doing('look') ? 0.4 : 1.1, () => { const c = make('look', site.lookout); c.task.face = site.lookFace; return c; });
  offer('explore', 1.2, () => { const s = site.sources[Math.floor(roll(w) * site.sources.length)]!; return make('explore', s.stand, null, s); });
  const mate = w.people.filter(q => q !== p && q.task?.job === 'chat' && !q.sick).sort((a, b) => bond(w, p, b) - bond(w, p, a))[0];
  offer('chat', mate && doing('chat') < 2 ? 2 : 1, () => make('chat', seat, null, mate ?? site.fire));
  offer('mend', storm ? 3 : 1.1, () => make('mend', pick(w, site.slots.find(s => s.kind === 'workshop')!.stands, doing('mend')), null, site.slots.find(s => s.kind === 'workshop')!));
  return best ?? make('shelter', bed);
};

/** Qué trae un trabajo. */
export const gives = (job: Job): Stock | null => { const { source } = WORK[job]; return job === 'farm' ? 'food' : job === 'water' ? 'water' : source ? YIELD[source].stock : null; };
const pick = (w: World, stands: Point[], used: number): Point => {
  const free = stands.filter(s => !w.people.some(p => p.task && far(p.path.at(-1) ?? p, s) < 0.3));
  return free[0] ?? stands[used % stands.length]!;
};

/** El sitio más cómodo de un recurso: cerca de la persona y del almacén, con algo que coger y sin nadie. */
const nearest = (w: World, site: Site, p: Person, kind: string): number => {
  const busy = new Set(w.people.filter(q => q !== p && q.task && WORK[q.task.job].source).map(q => q.task!.target));
  let best = -1, low = Infinity;
  site.sources.forEach((s, i) => {
    if (s.kind !== kind || (kind !== 'stream' && (busy.has(i) || w.sources[i]!.left < 2))) return;
    const d = far(p, s.stand) + far(s.stand, site.drop) * 1.2;
    if (d < low) { low = d; best = i; }
  });
  return best;
};
