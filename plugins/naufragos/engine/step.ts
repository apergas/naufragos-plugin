import { DAY, momentAt } from './clock.ts';
import type { Moment } from './clock.ts';
import { NIGHT, decay, guardOf, plan } from './camp.ts';
import { decide } from './decide.ts';
import { findPath, terrainAt } from './island.ts';
import type { Point } from './island.ts';
import { WORK, complete, work } from './jobs.ts';
import { life } from './life.ts';
import { live } from './needs.ts';
import { nature } from './nature.ts';
import type { Site } from './site.ts';
import { story } from './story.ts';
import { village } from './village.ts';
import { bond, contact } from './bonds.ts';
import { talk } from './talk.ts';
import { weatherAt } from './weather.ts';
import { ageOf, roll } from './world.ts';
import type { Person, World } from './world.ts';

/** Casillas por minuto de la isla. */
export const SPEED = 0.575;

const goTo = (w: World, site: Site, p: Person, at: Point): void => {
  const cell = (q: Point): Point => ({ x: Math.floor(q.x), y: Math.floor(q.y) }), from = cell(p), goal = cell(at);
  if (Math.hypot(at.x - p.x, at.y - p.y) < 0.05) { p.path = []; return; }
  const cells = from.x === goal.x && from.y === goal.y ? [from] : findPath(site.island, from, goal, site.blocked);
  // Si no hay camino, descansa un rato donde está en vez de intentarlo cada minuto.
  if (!cells.length) { p.task = { job: 'shelter', going: true, left: 15, target: null, face: null }; p.path = []; return; }
  p.path = [...cells.slice(1, -1).map(q => ({ x: q.x + 0.5, y: q.y + 0.5 })), { x: at.x, y: at.y }];
};

const walk = (w: World, site: Site, p: Person): void => {
  let left = SPEED * (terrainAt(site.island, p.x, p.y) === 'stream' ? 0.5 : 1) * (p.carrying ? 0.8 : 1) * (p.sick ? 0.6 : 1) * (ageOf(w, p) > 60 || ageOf(w, p) < 8 ? 0.8 : 1);
  p.act = p.carrying ? 'carry' : 'walk'; p.mood = null;
  while (left > 0 && p.path.length) {
    const q = p.path[0]!, d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d > 0.01) p.face = Math.atan2(q.x - p.x, q.y - p.y);
    if (d <= left) { p.x = q.x; p.y = q.y; left -= d; p.path.shift(); } else { p.x += (q.x - p.x) / d * left; p.y += (q.y - p.y) / d * left; left = 0; }
  }
};

const arrive = (w: World, p: Person): void => {
  const t = p.task!, { act, mood } = WORK[t.job];
  t.going = false; p.act = act;
  if (t.face !== null) p.face = t.face;
  p.mood = p.sick && act !== 'eat' ? 'sad' : act === 'sleep' ? 'sleep' : mood && roll(w) < 0.5 ? mood : null;
};

const choose = (w: World, site: Site, p: Person, now: Moment): void => {
  // Quien recoge material sigue con el encargo de llevarlo a la obra.
  if (p.task) { const b = w.buildings[p.task.target!]!, s = site.slots[b.slot]!; return goTo(w, site, p, s.stands[Math.floor(roll(w) * s.stands.length)]!); }
  const { task, at } = decide(w, site, p, now, weatherAt(w.seed, w.minute));
  if (task.job === 'bring' && p.carrying === null) return;
  p.task = task;
  goTo(w, site, p, at);
};

/** Avanza la isla un minuto. Cambia el mundo que recibe: quien quiera conservarlo, que lo copie antes. */
export const step = (w: World, site: Site): void => {
  w.minute++;
  const now = momentAt(w.minute), weather = weatherAt(w.seed, w.minute), night = now.hour >= NIGHT.from || now.hour < NIGHT.to;
  nature(w, site, now.season); decay(w); plan(w, site);
  w.people.forEach((p, i) => live(w, p, i, now.season, weather));
  life(w, site);
  if (w.minute % DAY === 6 * 60) for (const p of w.people) p.today = {};
  const call = (p: Person, k: number): void => { p.task = { job: 'council', going: true, left: 600, target: null, face: null }; const seat = site.seats[k % site.seats.length]!; p.task.face = Math.atan2(site.fire.x - seat.x, site.fire.y - seat.y); goTo(w, site, p, seat); };
  story(w, now, weather, call); village(w, site, now, call);
  for (const p of w.people) {
    const t = p.task, urgent = p.needs.thirst < 12 || (p.needs.hunger < 12 && (w.pot >= 1 || w.stock.food >= 1));
    if (t) {
      const { safe } = WORK[t.job];
      // La sed, el hambre, la tormenta y la noche cortan lo que se esté haciendo.
      const stop = (urgent && !['eat', 'drink', 'bring', 'deliver'].includes(t.job)) || (weather === 'storm' && !safe) || (night && !['council', 'sleep', 'guard', 'eat', 'drink', 'bring', 'deliver'].includes(t.job))
        || (t.job === 'guard' && (!night || guardOf(w) !== w.people.indexOf(p))) || (t.job === 'sleep' && !p.sick && !night && p.needs.sleep >= 75 && w.minute % 7 === w.people.indexOf(p));
      if (stop) { p.last = t.job; p.task = null; p.path = []; }
    }
    if (p.task && p.path.length) walk(w, site, p);
    if (p.task && !p.path.length) {
      if (p.task.going) arrive(w, p);
      else if (work(w, site, p)) { complete(w, site, p); choose(w, site, p, now); }
    } else if (!p.task) { p.act = 'idle'; choose(w, site, p, now); }
  }
  contact(w);
  gather(w, night);
  talk(w, now, weather);
};

/** Alrededor del fuego se charla, se canta y a veces se discute. */
const gather = (w: World, night: boolean): void => {
  if (w.minute % 6 || night) return;
  const round = w.people.filter(p => p.task && !p.task.going && p.task.job === 'rest');
  for (const p of round) { p.act = 'sit'; p.mood = null; }
  if (round.length < 2) return;
  const a = round[Math.floor(roll(w) * round.length)]!, others = round.filter(p => p !== a), b = others[Math.floor(roll(w) * others.length)]!;
  if (roll(w) < (a.needs.spirit < 38 && b.needs.spirit < 45 ? 0.5 : bond(w, a, b) < 0 ? -bond(w, a, b) / 250 : 0)) for (const [p, q] of [[a, b], [b, a]] as const) { p.act = 'argue'; p.mood = 'angry'; p.face = Math.atan2(q.x - p.x, q.y - p.y); }
  else if (roll(w) < 0.6) { a.act = 'talk'; a.mood = 'talk'; } else a.mood = 'music';
};
export const allAsleep = (w: World): boolean => { const g = guardOf(w); return w.people.every((p, i) => i === g || p.act === 'sleep'); };
