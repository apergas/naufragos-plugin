import { strongest, remember, bond } from './bonds.ts';
import { FIRST, NAMES, TRAITS, firstBond, pairKey } from './cast.ts';
import type { Trait } from './cast.ts';
import { DAY, momentAt } from './clock.ts';
import { collapse } from './camp.ts';
import type { Site } from './site.ts';
import { GROWN, LIFE_YEAR, SKILLS, STOCKS, ageOf, built, grown, roll, tell, write } from './world.ts';
import type { Person, World } from './world.ts';

/** Lo más que cabe en la isla, y desde cuántos ya no nacen niños. */
export const MOST = 12, FULL = 10;
/** Días que la isla se queda sola antes de que llegue otro grupo. En invierno no llega nadie: sin despensa no durarían. */
export const ALONE = 5;
/** Lo que aprende cada día un niño en la escuela, del oficio que le toca. */
export const LESSON = 0.25;
export const COUPLE = 45, GRAVES = 12;
const pick = <T>(w: World, list: readonly T[]): T => list[Math.floor(roll(w) * list.length)]!;
const list = (names: string[]): string => names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')}${/^I[^aeou]/.test(names.at(-1)!) ? ' e ' : ' y '}${names.at(-1)!}`;
const byId = (w: World, id: string | null): Person | undefined => w.people.find(p => p.id === id);
/** Padres, hijos y hermanos. */
export const kin = (a: Person, b: Person): boolean => a.parents.includes(b.id) || b.parents.includes(a.id) || a.parents.some(id => b.parents.includes(id));

const nameFor = (w: World, woman: boolean): string => {
  const used = new Set([...w.people.map(p => p.name), ...w.graves.map(g => g.name), ...FIRST.map(f => f.name)]), all = NAMES[woman ? 'woman' : 'man'], free = all.filter(n => !used.has(n));
  return pick(w, free.length ? free : all);
};
const traitsFor = (w: World, some: Trait[] = []): Trait[] => { const out = [...new Set(some)]; while (out.length < 3) { const t = pick(w, TRAITS); if (!out.includes(t)) out.push(t); } return out; };

/** Añade a alguien a la isla, con su relación con cada uno. */
const add = (w: World, p: Pick<Person, 'x' | 'y' | 'born' | 'woman' | 'traits' | 'genes' | 'parents'>): Person => {
  const wise = Math.floor(roll(w) * SKILLS.length), young = ageOf(w, p as Person) < GROWN;
  const person: Person = {
    ...p, id: `p${++w.born}`, name: nameFor(w, p.woman), mark: Math.floor(roll(w) * 1000), partner: null, known: false, face: Math.PI / 4, act: 'idle', path: [], task: null, last: null, today: {},
    needs: { hunger: 65, thirst: 65, sleep: 70, health: 90, spirit: 60 }, skill: Object.fromEntries(SKILLS.map((k, i) => [k, young ? 2 : i === wise ? 45 : 8])) as Person['skill'],
    carrying: null, sick: false, cared: 0, mood: null, say: null, memories: [], plan: null,
  };
  for (const q of w.people) w.bonds[pairKey(q.id, person.id)] = kin(q, person) ? 60 : firstBond(pairKey(q.id, person.id)) / 2;
  w.people.push(person);
  return person;
};
const stranger = (w: World, site: Site, age: number, parents: string[] = []): Person => {
  const at = site.landing[w.people.length % site.landing.length]!;
  return add(w, { x: at.x, y: at.y, born: w.minute - Math.floor((age + roll(w)) * LIFE_YEAR), woman: roll(w) < 0.5, traits: traitsFor(w), genes: { skin: roll(w), hair: Math.floor(roll(w) * 6), cut: Math.floor(roll(w) * 6), top: Math.floor(roll(w) * 12) }, parents });
};

/** Quita a alguien y todo lo que apuntaba a él. */
const remove = (w: World, p: Person): void => {
  for (const k of SKILLS) w.era.wise[k] = Math.max(w.era.wise[k] ?? 0, p.skill[k]);
  w.people.splice(w.people.indexOf(p), 1);
  for (const k of Object.keys(w.bonds)) if (k.split('|').includes(p.id)) delete w.bonds[k];
  // Quien cuidaba a alguien lo tenía por su puesto en la lista, que ha cambiado.
  for (const q of w.people) { if (q.partner === p.id) q.partner = null; if (q.task?.job === 'nurse') { q.task = null; q.path = []; } }
  if (w.dilemma?.people.includes(p.id)) { w.dilemma = null; for (const q of w.people) if (q.task?.job === 'council') { q.task = null; q.path = []; } }
  if (w.story.reply?.who === p.id) w.story.reply = null;
  if (w.village.chief?.id === p.id) { w.village.chief = null; w.village.order = null; if (w.people.length) tell(w, 'La aldea se queda sin nadie al mando.'); }
  if (!w.people.length) ruin(w);
};

export const die = (w: World, p: Person, how: string): void => {
  const age = ageOf(w, p), text = `${p.name} ha muerto ${how}. Tenía ${age} ${age === 1 ? 'año' : 'años'}.`, near = w.people.filter(q => q !== p && ageOf(w, q) >= 5).map(q => ({ q, v: q.partner === p.id ? 100 : bond(w, p, q) })).sort((a, b) => b.v - a.v);
  tell(w, text); write(w, 'death', text);
  w.graves.push({ name: p.name, age, minute: w.minute }); if (w.graves.length > GRAVES) w.graves.shift();
  for (const { q, v } of near) { const love = Math.max(0, v); q.needs.spirit = Math.max(0, q.needs.spirit - 8 - love * 0.25); if (v > 5) remember(w, q, `Echo de menos a ${p.name}.`, 4 + love / 20); }
  // Lo que más le importaba lo sigue contando quien más le quería.
  const tale = strongest(p, w.minute, 12).find(m => !/contaba|Echo de menos|diario viejo/.test(m.text));
  if (near[0] && tale) remember(w, near[0].q, `${p.name} contaba: «${tale.text}»`, 6);
  remove(w, p);
};
/** Se van en un barco. */
export const depart = (w: World, ids: string[]): void => {
  const gone = ids.flatMap(id => byId(w, id) ?? []);
  if (!gone.length) return;
  const text = gone.length === w.people.length ? `Todos se han ido en un barco: ${list(gone.map(p => p.name))}.` : `${list(gone.map(p => p.name))} ${gone.length > 1 ? 'se han ido' : 'se ha ido'} en un barco.`;
  tell(w, text); write(w, 'leave', text);
  for (const p of gone) { for (const q of w.people) if (!ids.includes(q.id) && bond(w, p, q) > 10) remember(w, q, `${p.name} se fue en un barco.`, 6); remove(w, p); }
};

/** No queda nadie: el campamento se arruina y la selva vuelve. */
const ruin = (w: World): void => {
  w.era.empty = w.minute; w.burning = false; w.pot = 0; w.dilemma = null; w.story.planning = null; w.story.reply = null; w.story.leaving = null; w.bonds = {};
  // El cuaderno del jefe se queda en las ruinas.
  Object.assign(w.village, { chief: null, order: null, council: null, before: null, next: 0, meet: 0 });
  for (const k of STOCKS) w.stock[k] = k === 'food' || k === 'water' ? 0 : Math.floor(w.stock[k] * 0.3);
  collapse(w);
  tell(w, 'No queda nadie. La selva vuelve a cubrir el campamento.'); write(w, 'era', 'No queda nadie en la isla.');
};
const restart = (w: World, site: Site): void => {
  const { wise } = w.era, old = w.chronicle.filter(e => ['death', 'birth', 'couple', 'leave', 'secret'].includes(e.kind)).slice(-12);
  w.era = { number: w.era.number + 1, since: w.minute, landed: w.minute, empty: null, wise: {} };
  w.sources.forEach((s, i) => { s.left = site.sources[i]!.full; s.back = 0; });
  w.stock.food = Math.max(w.stock.food, 24); w.stock.water = Math.max(w.stock.water, 40); w.stock.medicine = Math.max(w.stock.medicine, 3);
  for (const age of [22, 27, 31, 36, 44, 57]) {
    const p = stranger(w, site, age);
    p.woman = w.people.length % 2 === 0; p.name = nameFor(w, p.woman);
    for (const k of SKILLS) p.skill[k] = Math.max(p.skill[k], (wise[k] ?? 0) * 0.35);
    if (old.length) remember(w, p, `En un diario viejo pone: «${pick(w, old).text}»`, 6);
  }
  const text = `Naufraga otro barco. ${list(w.people.map(p => p.name))} encuentran unas ruinas${w.village.rules.length ? ', un diario y el cuaderno de los jefes' : ' y un diario'}.`;
  tell(w, text); write(w, 'era', text);
  w.story.next = w.minute + 6 * 60; w.story.once = [];
};

/** Una vez al día, y a su hora, se mira cada cosa. */
export const life = (w: World, site: Site): void => {
  for (const p of w.people.filter(q => q.needs.health <= 0)) die(w, p, p.needs.hunger <= 0 ? 'de hambre' : p.needs.thirst <= 0 ? 'de sed' : 'de fiebre');
  if (w.story.leaving && w.minute >= w.story.leaving.at) { const { ids } = w.story.leaving; w.story.leaving = null; depart(w, ids); }
  const clock = w.minute % DAY;
  if (w.era.empty !== null) { if (clock === 8 * 60 && w.minute - w.era.empty > (ALONE - 1) * DAY && momentAt(w.minute).season !== 'winter') restart(w, site); return; }
  if (clock === 4 * 60) for (const p of [...w.people]) {
    const age = ageOf(w, p), old = age >= 65 ? 0.04 * 1.15 ** (age - 65) / 15 : 0, fever = p.sick ? 0.005 * (age >= 60 ? 3 : 1) * (p.cared > w.minute - DAY / 2 ? 0.4 : 1) : 0;
    const r = roll(w);
    if (r < old) die(w, p, 'mientras dormía'); else if (r < old + fever) die(w, p, 'de fiebre');
  }
  if (clock === 9 * 60) for (const p of w.people) if (ageOf(w, p) === GROWN && (w.minute - p.born) % LIFE_YEAR < DAY) { const text = `${p.name} ya no es ${p.woman ? 'una niña' : 'un niño'}.`; tell(w, text); }
  if (clock === 9 * 60 && built(w, 'school')) for (const p of w.people) if (ageOf(w, p) >= 6 && ageOf(w, p) < GROWN) { const k = SKILLS[p.mark % SKILLS.length]!; p.skill[k] = Math.min(40, p.skill[k] + LESSON); }
  if (clock === 10 * 60) {
    const free = w.people.filter(p => !p.partner && ageOf(w, p) >= 20 && ageOf(w, p) <= 60);
    for (const a of free) for (const b of free) if (a.id < b.id && !a.partner && !b.partner && !kin(a, b) && Math.abs(ageOf(w, a) - ageOf(w, b)) < 18 && bond(w, a, b) >= COUPLE) {
      a.partner = b.id; b.partner = a.id;
      const text = `${list([a.name, b.name])} son pareja.`;
      tell(w, text); write(w, 'couple', text); remember(w, a, `Empecé una vida con ${b.name}.`, 9, b); remember(w, b, `Empecé una vida con ${a.name}.`, 9, a);
    }
  }
  if (clock === 11 * 60 && w.people.length < FULL && w.stock.food > w.people.length * 4) for (const m of [...w.people]) {
    const f = byId(w, m.partner), age = ageOf(w, m);
    if (!m.woman || !f || f.woman || age < 20 || age > 42 || m.sick || w.people.some(c => c.parents.includes(m.id) && ageOf(w, c) < 2) || roll(w) >= 1 / 30) continue;
    const genes = { skin: Math.min(1, Math.max(0, (m.genes.skin + f.genes.skin) / 2 + (roll(w) - 0.5) * 0.15)), hair: roll(w) < 0.5 ? m.genes.hair : f.genes.hair, cut: Math.floor(roll(w) * 6), top: Math.floor(roll(w) * 12) };
    const c = add(w, { x: m.x, y: m.y, born: w.minute, woman: roll(w) < 0.5, traits: traitsFor(w, [pick(w, m.traits), pick(w, f.traits)]), genes, parents: [m.id, f.id] });
    const text = `Ha nacido ${c.name}, ${c.woman ? 'hija' : 'hijo'} de ${list([m.name, f.name])}.`;
    tell(w, text); write(w, 'birth', text); for (const p of [m, f]) remember(w, p, `El día que nació ${c.name}.`, 10, c);
    for (const p of w.people) p.needs.spirit = Math.min(100, p.needs.spirit + 10);
    break;
  }
  if (clock === 8 * 60) {
    const n = grown(w).length;
    if (w.people.length < MOST - 1 && roll(w) < (n < 4 ? 1 / 8 : n < 7 ? 1 / 40 : 0)) {
      const a = stranger(w, site, 17 + Math.floor(roll(w) * 34)), two = roll(w) < 0.6, b = two ? roll(w) < 0.35 && ageOf(w, a) > 26 ? stranger(w, site, 6 + Math.floor(roll(w) * 6), [a.id]) : stranger(w, site, 17 + Math.floor(roll(w) * 34)) : null;
      if (b?.parents.length) w.bonds[pairKey(a.id, b.id)] = 70;
      const text = `Una balsa llega a la playa. ${b ? `Vienen ${list([a.name, b.name])}` : `Viene ${a.name}`}.`;
      w.era.landed = w.minute; tell(w, text); write(w, 'arrival', text);
    }
  }
};
