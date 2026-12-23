import { bond, remember, warm } from './bonds.ts';
import type { Trait } from './cast.ts';
import { DAY, reading } from './clock.ts';
import type { Moment } from './clock.ts';
import { WORN, planOf } from './camp.ts';
import { fit, speak } from './village.ts';
import { DILEMMAS, PLACES, spotOf } from './dilemmas.ts';
import type { Dilemma, Effects, Option, View } from './dilemmas.ts';
import type { Weather } from './weather.ts';
import { GROWN, NEEDS, SKILLS, STOCKS, ageOf, grown, roll, room, tell, write } from './world.ts';
import type { Answer, Line, Need, Person, Stock, World } from './world.ts';

/** Minutos de la isla para contestar un dilema, y los que pasan como poco antes de verlo resuelto. */
export const ANSWER = 90, SCENE = 50;
/** Días hasta que un dilema puede repetirse, y resueltos que se recuerdan. */
export const AGAIN = 20, KEPT = 100;

const person = (w: World, id: string | undefined): Person | null => w.people.find(p => p.id === id) ?? null;
/** Pone los nombres, las terminaciones y lo que cambia cada vez: `{a}`, `{b|o|a}` y `{s}`. */
export const fill = (text: string, cast: Person[], extra = ''): string => text.replaceAll('{s}', extra).replace(/\{([abc])(?:\|([^|}]*)\|([^|}]*))?\}/g, (_, k: string, he?: string, she?: string) => {
  const p = cast['abc'.indexOf(k)];
  return !p ? '' : he === undefined ? p.name : (p.woman ? she : he) ?? '';
}).replace(/ y (?=I[^aeou])/g, ' e ');
export const dilemmaOf = (kind: string): Dilemma | undefined => DILEMMAS.find(d => d.kind === kind);
const castOf = (w: World, ids: string[]): Person[] => ids.map(id => person(w, id)).filter(p => p !== null);

const viewOf = (w: World, now: Moment, weather: Weather): View => {
  const about = w.people.filter(p => !p.sick && p.act !== 'sleep' && p.task?.job !== 'guard' && p.needs.thirst > 15 && p.needs.hunger > 10), free = about.filter(p => ageOf(w, p) >= GROWN), kids = about.filter(p => ageOf(w, p) >= 4 && ageOf(w, p) < GROWN);
  return { w, now, weather, free, kids, pick: list => list[Math.floor(roll(w) * list.length)] ?? null, by: id => free.find(p => p.id === id) ?? null };
};
/** De 0 (todo va bien) a 1 (muy mal). */
const trouble = (w: World): number => Math.min(1, (w.people.filter(p => p.sick).length + (w.stock.food < w.people.length ? 2 : 0) + w.people.filter(p => p.needs.spirit < 45).length) / w.people.length * 1.5);

/** Escoge un dilema que venga a cuento. Si la isla va mal, es más fácil que toque uno amable. */
export const choose = (w: World, now: Moment, weather: Weather): { dilemma: Dilemma; cast: Person[]; extra: string } | null => {
  const { done, once } = w.story, last = done.at(-1), hard = !!last && !!dilemmaOf(last.kind)?.grave, view = viewOf(w, now, weather), harsh = done.slice(-2).filter(d => dilemmaOf(d.kind)?.tone === 'bad').length;
  const able = DILEMMAS.flatMap(d => {
    if ((d.grave && hard) || once.includes(d.kind) || done.some(x => x.kind === d.kind && x.minute > w.minute - (d.again ?? AGAIN) * DAY)) return [];
    const cast = d.cast(view)?.filter(p => p !== null) ?? [];
    if (cast.length < 2 || !d.text || (d.text.includes('{c}') && cast.length < 3)) return [];
    // Los que nunca han salido, y los que casi nunca pueden salir, van antes.
    const weight = (d.tone === 'good' ? 0.6 + trouble(w) + harsh * 0.35 : 1.1 - trouble(w) * 0.6) * (done.some(x => x.kind === d.kind) ? 0.5 : 1) * (d.grave ? 1.6 : 1) * (d.once ? 1.3 : 1) * (d.kind === 'birthday' ? 3 : d.kind === 'rescue' ? 0.4 : d.kind === 'newcomer' ? 4 : 1);
    return [{ dilemma: d, cast, weight, extra: d.extra?.(view, cast) ?? '' }];
  });
  let r = roll(w) * able.reduce((a, x) => a + x.weight, 0);
  return able.find(x => (r -= x.weight) < 0) ?? null;
};

/** Lo que elige el código: el carácter de quien decide, cómo se lleva con el otro y algo de azar. */
export const byNature = (w: World, dilemma: Dilemma, cast: Person[]): number => {
  const [a, b] = cast, { traits } = a!, has = (list: Trait[]): number => list.filter(t => traits.includes(t)).length;
  let best = 0, top = -Infinity;
  dilemma.options.forEach((o, i) => { const s = has(o.likes) * 2 - has(o.hates) * 2 + o.kind * bond(w, a!, b!) / 30 + roll(w) * 2.4; if (s > top) { top = s; best = i; } });
  return best;
};
const ID = 'abc';

const open = (w: World, now: Moment, weather: Weather, call: (p: Person, k: number) => void): void => {
  const found = choose(w, now, weather);
  if (!found) { w.story.next = w.minute + 60; return; }
  const { dilemma: d, cast, extra } = found;
  w.dilemma = { id: ++w.story.count, kind: d.kind, people: cast.map(p => p.id), extra, text: fill(d.text, cast, extra), options: d.options.map((o, i) => ({ id: ID[i]!, text: fill(o.text, cast, extra) })), since: w.minute, until: w.minute + ANSWER, answer: null };
  w.story.last = null;
  cast.forEach((p, k) => { if (!p.sick) { p.say = null; call(p, k); } });
};

/** Contesta el dilema abierto. Devuelve falso, sin tocar nada, si llega tarde, ya estaba contestado o no cuadra. */
export const answer = (w: World, id: number, reply: Answer): boolean => {
  const d = w.dilemma;
  if (!d || d.id !== id || d.answer || !d.options.some(o => o.id === reply.option)) return false;
  if (reply.lines.length > 2 || !reply.lines.every(l => d.people.includes(l.who) && fit(l.text))) return false;
  d.answer = reply;
  return true;
};

const nudge = (p: Person | undefined, by: Partial<Record<Need, number>> | undefined): void => { if (p && by) for (const k of NEEDS) if (by[k]) p.needs[k] = Math.min(100, Math.max(k === 'health' ? 8 : 0, p.needs[k] + by[k]!)); };
/** Quien se va con `b`: su pareja y sus hijos pequeños. */
const family = (w: World, b: Person): string[] => [b.id, ...w.people.filter(p => p.id === b.partner || (ageOf(w, p) < GROWN && p.parents.includes(b.id))).map(p => p.id)];
const apply = (w: World, fx: Effects, cast: Person[], extra: string): void => {
  const [a, b, c] = cast;
  for (const k of STOCKS) if (fx.stock?.[k]) w.stock[k as Stock] = Math.min(room(w), Math.max(0, w.stock[k] + fx.stock[k]!));
  for (const p of w.people) nudge(p, fx.all);
  nudge(a, fx.a); nudge(b, fx.b); nudge(c, fx.c);
  if (a && b && fx.ab) warm(w, a, b, fx.ab);
  if (a && c && fx.ac) warm(w, a, c, fx.ac);
  if (b && c && fx.bc) warm(w, b, c, fx.bc);
  for (const p of w.people) { if (fx.withA && a) warm(w, a, p, fx.withA); if (fx.withB && b && p !== a) warm(w, b, p, fx.withB); }
  const keep = (p: Person | undefined, m: [string, number] | undefined, who: Person | undefined): void => { if (p && m) remember(w, p, fill(m[0], cast, extra), m[1], who ?? null); };
  keep(a, fx.ma, b); keep(b, fx.mb, a); keep(c, fx.mc, a);
  if (fx.mall) for (const p of w.people) if (ageOf(w, p) >= 4 && !(p === a && fx.mall[0].includes('{a}')) && !(p === b && fx.mall[0].includes('{b}'))) keep(p, fx.mall, undefined);
  if (fx.harm) {
    const able = w.buildings.filter(x => x.done >= 1 && x.kind !== 'fire' && x.kind !== 'well'), hit = able[Math.floor(roll(w) * able.length)];
    if (hit) { hit.done = WORN; hit.damaged = true; for (const [k, n] of Object.entries(planOf(w, hit).cost)) hit.needs[k as Stock] = Math.ceil(n * 0.25); }
  }
  if (fx.known && b) b.known = true;
  if (fx.leave && b) w.story.leaving = { ids: fx.leave === 'all' ? w.people.map(p => p.id) : family(w, b), at: w.minute + 3 * 60 };
  if (fx.teach && a && b) { const k = SKILLS.reduce((x, y) => a.skill[y] > a.skill[x] ? y : x); b.skill[k] = Math.max(b.skill[k], Math.min(100, b.skill[k] + (a.skill[k] - b.skill[k]) * 0.35)); }
  // La votación sale al mediodía siguiente.
  if (fx.vote) w.village.term = w.minute;
  const spot = fx.place && spotOf(w);
  if (spot && a && b) {
    const [what, noun, luck] = PLACES[spot], name = fx.place === 'luck' ? luck : `${noun} de ${(fx.place === 'a' ? a : b).name}`;
    w.places.push({ spot, name }); write(w, 'place', `Desde hoy, ${what} se llama ${name}.`);
  }
  if (fx.mend) for (const x of w.buildings) if (x.damaged) { x.needs = {}; x.done = Math.min(0.97, x.done + 0.12); }
};

const settle = (w: World): void => {
  const d = w.dilemma!, dilemma = dilemmaOf(d.kind), cast = castOf(w, d.people), st = w.story;
  w.dilemma = null;
  // Se quedan un rato más, hasta que los dos han hablado.
  for (const p of cast) if (p.task?.job === 'council') p.task.left = 90;
  st.next = (Math.floor(w.minute / DAY) + 1) * DAY + 9 * 60 + Math.floor(roll(w) * 9.5 * 60);
  if (!dilemma || cast.length < d.people.length) return;
  const code = byNature(w, dilemma, cast), reply: Answer = d.answer ?? { option: ID[code]!, by: 'code', lines: [] }, o: Option = dilemma.options[ID.indexOf(reply.option)]!;
  const news = fill(o.news, cast, d.extra);
  apply(w, o.fx, cast, d.extra);
  if (d.kind.startsWith('secret')) { write(w, 'secret', news); if (cast[1]) cast[1].known = true; }
  tell(w, news);
  const lines: Line[] = reply.lines.length ? reply.lines : [{ who: cast[0]!.id, text: fill(o.line, cast, d.extra) }, ...(o.reply ? [{ who: cast[1]!.id, text: fill(o.reply, cast, d.extra) }] : [])];
  for (const p of w.people) p.say = null;
  speak(w, lines[0]!);
  // El otro contesta cuando acaba el primero, para que no se tapen los bocadillos.
  st.reply = lines[1] ? { ...lines[1], at: w.minute + reading(lines[0]!.text) } : null;
  st.last = { id: d.id, option: reply.option, minute: w.minute, by: reply.by, news };
  st.done.push({ kind: d.kind, minute: w.minute, option: reply.option });
  if (st.done.length > KEPT) st.done.shift();
  if (dilemma.once) st.once.push(d.kind);
};

/** Un minuto de la historia: abre y resuelve dilemas. `call` manda a alguien junto al fuego. */
export const story = (w: World, now: Moment, weather: Weather, call: (p: Person, k: number) => void): void => {
  const st = w.story, d = w.dilemma;
  if (!grown(w).length) return;
  if (st.reply && w.minute >= st.reply.at) { for (const p of w.people) p.say = null; speak(w, st.reply); st.reply = null; }
  if (d) {
    // Quien ha tenido que irse a beber, o ha caído enfermo, vuelve si puede.
    if (w.minute < d.until) castOf(w, d.people).forEach((p, k) => { if (!p.sick && !p.task && w.minute % 5 === 0) call(p, k); });
    const here = castOf(w, d.people).every(p => p.sick || p.task?.job !== 'council' || !p.task.going);
    if (w.minute >= d.until || (d.answer && here && w.minute >= d.since + SCENE)) settle(w);
    return;
  }
  if (!w.village.council?.open && w.minute >= st.next && now.hour >= 9 && now.hour < 20) open(w, now, weather, call);
};
