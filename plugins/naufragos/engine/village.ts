import { bond, remember, warm } from './bonds.ts';
import type { Trait } from './cast.ts';
import { DAY, reading } from './clock.ts';
import type { Moment } from './clock.ts';
import type { Site } from './site.ts';
import { choose, chooseByCode } from './works.ts';
import { FOCUSES, ageOf, grown, inWork, roll, tell, write } from './world.ts';
import type { Focus, Line, Order, Person, Role, Rule, Skill, Voice, World } from './world.ts';

/** Lo más larga que puede ser una frase. */
export const PHRASE = 90;
export const fit = (text: string): boolean => text.trim().length > 0 && text.length <= PHRASE && !/[\n\r]/.test(text);
/** Horas a las que se abre y se cierra el plan del día. De noche el tiempo va al doble: son 30 segundos reales para contestar. */
export const PLAN = { open: 2 * 60, close: 6 * 60 };
/** Días entre votaciones, entre consejos y entre órdenes, y normas que caben en el cuaderno. */
export const TERM = 30, COUNCIL = 6, ORDER = 2, RULES = 8;
/** Con este apoyo medio, o menos, se vota antes de tiempo. */
export const REVOLT = -8;
/** Manos que puede pedir un consejero. */
export const HANDS = 5;
/** Veces que el jefe intenta leer un mensaje de día. Después, solo al preparar las órdenes de siempre. */
const TRIES = 4;
export const ROLES: readonly Role[] = ['food', 'build', 'care'];
const CRAFT: Record<Role, readonly Skill[]> = { food: ['fish', 'gather', 'farm', 'cook'], build: ['build', 'chop'], care: ['heal', 'cook'] };
const byId = (w: World, id: string | undefined): Person | null => w.people.find(p => p.id === id) ?? null;
const has = (p: Person, list: readonly Trait[]): number => list.filter(t => p.traits.includes(t)).length;
const pick = <T>(w: World, list: readonly T[]): T => list[Math.floor(roll(w) * list.length)]!;
/** Una frase que no se haya dicho hace poco. */
const phrase = (w: World, list: readonly string[]): string => { const fresh = list.filter(l => w.said[l] === undefined && !w.people.some(p => p.plan?.line === l)); return pick(w, fresh.length ? fresh : list); };

export const chiefOf = (w: World): Person | null => byId(w, w.village.chief?.id);
export const speak = (w: World, l: Line): void => { const p = byId(w, l.who); if (p) { p.say = { text: l.text, until: w.minute + reading(l.text) }; w.said[l.text] = w.minute; } };
/** Lo que escribe el código no se repite en unos días: antes que eso, silencio. */
const once = (w: World, l: Line): void => { if (w.said[l.text] === undefined) speak(w, l); };
/** Cuánto quieren al jefe los demás adultos, de −100 a 100. */
export const support = (w: World): number => { const c = chiefOf(w), rest = grown(w).filter(p => p !== c); return c && rest.length ? rest.reduce((a, p) => a + bond(w, c, p), 0) / rest.length : 0; };

// ---- La votación ----
/** Raciones por persona a partir de las que se vive sin apuros. */
const plenty = (w: World): number => (w.stock.food + w.pot) / Math.max(1, w.people.length);
export const elect = (w: World): void => {
  const voters = grown(w), able = voters.filter(p => ageOf(w, p) >= 20), old = chiefOf(w), v = w.village;
  if (voters.length < 3 || able.length < 2) { v.chief = null; v.order = null; return; }
  const votes = new Map<Person, number>();
  for (const p of voters) {
    let best = able[0]!, top = -Infinity;
    for (const c of able) {
      const s = (c === p ? (has(p, ['bossy', 'proud']) ? 45 : -60) : bond(w, p, c)) + Math.min(40, ageOf(w, c)) / 2 + has(c, ['bossy', 'calm', 'caring', 'generous', 'prudent']) * 6 - has(c, ['selfish', 'fearful']) * 10 - (c.sick ? 25 : 0) + (c === old ? (plenty(w) > 4 ? 16 : -16) : 0) + roll(w) * 25;
      if (s > top) { top = s; best = c; }
    }
    votes.set(best, (votes.get(best) ?? 0) + 1);
  }
  const [won, n] = [...votes].sort((a, b) => b[1] - a[1])[0]!, chief = won.woman ? 'jefa' : 'jefe', count = `${n} ${n === 1 ? 'voto' : 'votos'} de ${voters.length}`;
  v.term = w.minute + TERM * DAY; v.next = 0;
  if (won === old) { v.chief!.votes = n; v.chief!.of = voters.length; tell(w, `Han votado: ${won.name} sigue de ${chief}, con ${count}.`); return; }
  v.chief = { id: won.id, since: w.minute, votes: n, of: voters.length }; v.chiefs++; v.order = null;
  // Quien acaba de llegar al mando también lo lee.
  if (v.advice) Object.assign(v.advice, { reply: null, tries: 0, until: 0 });
  tell(w, `Han votado: ${won.name} es ${won.woman ? 'la jefa' : 'el jefe'} de la aldea, con ${count}.`);
  write(w, 'chief', old ? `${won.name} releva a ${old.name} como ${chief} de la aldea.` : `${won.name} es ${won.woman ? 'la jefa' : 'el jefe'} de la aldea.`);
  remember(w, won, 'Me votaron para mandar.', 7);
  if (old) { remember(w, old, `Votaron a ${won.name} y dejé de mandar.`, 7, won); warm(w, old, won, old.traits.includes('calm') ? -3 : -10); }
};

// ---- El consejo ----
/** Quién lleva cada oficio: el adulto que mejor lo hace, sin contar al jefe. Nadie lleva dos. */
export const officers = (w: World): { role: Role; who: Person }[] => {
  const c = chiefOf(w), free = grown(w).filter(p => p !== c && !p.sick);
  return ROLES.flatMap(role => {
    const best = free.toSorted((a, b) => Math.max(...CRAFT[role].map(k => b.skill[k])) - Math.max(...CRAFT[role].map(k => a.skill[k])))[0];
    if (!best) return [];
    free.splice(free.indexOf(best), 1);
    return [{ role, who: best }];
  });
};
/** Las manos que hacen falta en cada oficio, según el código. */
const wanted = (w: World): Record<Role, number> => {
  const n = grown(w).filter(p => !p.sick).length, full = plenty(w), works = w.buildings.filter(inWork).length, ill = w.people.filter(p => p.sick).length;
  return { food: Math.ceil(n * (full < 3 ? 0.6 : full < 7 ? 0.45 : full < 14 ? 0.3 : 0.15)), build: works ? Math.ceil(n * (full < 3 ? 0.2 : 0.35)) : 0, care: ill ? Math.min(2, ill) : 0 };
};
const ASK: Record<Role, { few: string[]; some: string[] }> = {
  food: { few: ['La despensa aguanta. Con poca gente me apaño.', 'De comer vamos bien. No pido mucho.', 'Hay comida. Mandad gente a otra cosa.'], some: ['Necesito más manos o pasaremos hambre.', 'La despensa baja. Quiero gente pescando.', 'Sin comida no hay obra que valga.', 'Dadme gente y no faltará de comer.'] },
  build: { few: ['Las obras pueden esperar unos días.', 'No hay nada urgente que levantar.', 'Con lo que hay construido, tiramos.'], some: ['La obra no se levanta sola. Quiero gente.', 'Si no acabamos el tejado, lo pagaremos.', 'Con dos martillos más terminamos pronto.', 'Lo que se deja a medias se pudre.'] },
  care: { few: ['Estamos todos sanos. Que siga así.', 'Nadie en cama. No necesito a nadie.', 'De salud, bien. Solo pido descanso.'], some: ['Hay gente en cama. Alguien tiene que cuidarla.', 'Primero, los enfermos.', 'Quiero a alguien con hierbas y caldo.', 'La salud no espera a la obra.'] },
};
const END = ['Os he oído. Mañana lo reparto.', 'Mañana os digo cómo quedamos.', 'Lo pienso esta noche.', 'Tomo nota de todo.', 'Ya está claro. A dormir.'];

/** Lo que pide un consejero. Devuelve falso, sin tocar nada, si llega tarde o no cuadra. */
export const voiced = (w: World, day: number, role: Role, say: { hands: number; text: string }, by: 'ai' | 'code' = 'ai'): boolean => {
  const c = w.village.council, v = c?.voices.find(x => x.role === role);
  if (!c?.open || c.day !== day || !v || v.by || !Number.isInteger(say.hands) || say.hands < 0 || say.hands > HANDS || !fit(say.text)) return false;
  Object.assign(v, { hands: say.hands, text: say.text, by });
  return true;
};
const closeCouncil = (w: World): void => { const c = w.village.council; if (c) c.open = false; for (const p of w.people) if (p.task?.job === 'council' && !w.dilemma) p.task.left = 25; };

// ---- Las órdenes ----
/** Lo que alguien querría hacer hoy si nadie se lo dijera. */
const WISH: Record<Trait, Focus> = { prudent: 'food', impulsive: 'explore', generous: 'food', selfish: 'rest', bossy: 'build', joker: 'food', fearful: 'gather', curious: 'explore', stubborn: 'build', calm: 'gather', proud: 'build', caring: 'care' };
const SAY: Record<Focus, string[]> = {
  food: ['Hoy me encargo de la comida.', 'Hoy no se pasa hambre.', 'Voy a llenar la despensa.', 'Primero, algo de comer.'], build: ['Hoy avanzamos la obra.', 'Hoy toca martillo.', 'Quiero ver ese tejado puesto.', 'A construir.'],
  gather: ['Hace falta madera. Voy.', 'Hoy traigo material.', 'Voy a cargar lo que haga falta.', 'A por piedra y leña.'], care: ['Hoy cuido de todos.', 'Quiero ver cómo estáis.', 'Hoy, hierbas y mimos.', 'Que nadie se me ponga malo.'],
  explore: ['Hoy quiero ver qué hay más allá.', 'Me voy a explorar.', 'Hoy descubro algo. Seguro.', 'Voy a dar una vuelta larga.'], rest: ['Hoy me lo tomo con calma.', 'Hoy, poquito a poco.', 'Hoy no me esperéis para cargar.', 'Me he ganado un día tranquilo.'],
};
const YES = ['Voy.', 'Hecho.', 'Cuenta conmigo.', 'Eso está hecho.', 'Ahora mismo.', 'Me parece bien.', 'Sin problema.', 'Marchando.', 'A la orden.', 'Vale, me pongo.', 'Déjalo en mis manos.', 'Justo lo que quería.', 'Allá voy.', 'Bien pensado.', 'Con gusto.', 'Dalo por hecho.', 'Ya estaba en ello.', 'Entendido.', 'Me gusta la idea.', 'Claro que sí.', 'Vamos allá.', 'Lo tendrás esta tarde.', 'Tú mandas.', 'Oído.', 'Como digas.', 'Venga, me toca.'];
const NO = ['Que vaya otro. Yo tengo planes.', 'Hoy no. Hoy hago lo mío.', 'A mí no me mandes tanto.', 'Ya, ya… Luego.', 'Ni hablar. Hoy no.', 'Lo haré cuando me apetezca.', 'Eso lo dices tú.', 'Tengo una idea mejor.', 'Siempre me toca a mí. Pues no.', 'Hoy mando yo en mí.', '¿Y por qué no vas tú?', 'Me niego.', 'Eso ya lo hice ayer.', 'No me convence.', 'Tengo cosas mejores que hacer.', 'Pídeselo a otro.', 'Mañana, quizá.', 'No me da la gana.'];
const TELL: Record<Focus, string[]> = {
  food: ['Tú, a por comida.', 'Encárgate de la despensa.', 'Hoy, pesca o frutos. Lo que veas.'], build: ['Tú, a la obra.', 'Coge el martillo.', 'Quiero verte en la obra.'], gather: ['Trae madera y piedra.', 'Falta material. Ve tú.', 'Tú, a cargar.'],
  care: ['Mira cómo están todos.', 'Cuida de quien lo necesite.', 'Tú, a las hierbas.'], explore: ['Ve a ver qué encuentras.', 'Da una vuelta y cuéntanos.', 'Hoy exploras tú.'], rest: ['Hoy descansas.', 'Tómate el día.', 'Tú, a recuperarte.'],
};
const HEAD: Record<Focus, string[]> = {
  food: ['Lo primero, la comida.', 'Estos dos días, a llenar la despensa.', 'Que no falte de comer.'], build: ['Vamos a por la obra.', 'Quiero ver subir esas paredes.', 'Estos días se construye.'], gather: ['Nos falta material. A por él.', 'Hoy se carga.', 'A llenar el almacén.'],
  care: ['Primero, la gente.', 'Nadie se queda sin cuidados.', 'Vamos a cuidarnos.'], explore: ['Hay tiempo para mirar más allá.', 'A ver qué nos da la isla.', 'Vamos bien. Toca curiosear.'], rest: ['Nos hemos ganado un respiro.', 'Dos días tranquilos.', 'Hoy, sin prisas.'],
};
const wishOf = (w: World, p: Person): Focus => {
  const poor = w.stock.food < w.people.length * 3, ill = w.people.some(q => q.sick), works = w.buildings.some(inWork), wish = WISH[p.traits[Math.floor(roll(w) * 3)]!];
  return p.sick ? 'rest' : poor && roll(w) < 0.6 ? 'food' : wish === 'care' && !ill && roll(w) < 0.6 ? 'food' : wish === 'build' && !works ? 'gather' : wish === 'food' && w.stock.food > 100 ? 'gather' : wish;
};

/** Lo más largo que se le puede escribir al jefe. */
export const LETTER = 300;
/** Le deja un mensaje al jefe, o lo quita si está vacío. Lo lee de día, en cuanto puede. */
export const advise = (w: World, text: string): void => {
  const clean = text.replace(/[\s\p{C}]+/gu, ' ').trim().slice(0, LETTER);
  // Lo que se estuviera preparando fuera de la madrugada era por el mensaje anterior.
  if (w.minute % DAY > PLAN.close) w.story.planning = null;
  w.village.advice = clean ? { text: clean, minute: w.minute, reply: null, by: '', tries: 0, until: 0 } : null;
};
/** De día, el jefe lee lo que le han escrito y vuelve a repartir. Si no hay respuesta lo intenta más tarde. */
const letter = (w: World, day: number, clock: number, ready: boolean): void => {
  const a = w.village.advice, st = w.story;
  if (!a || a.reply !== null || clock <= PLAN.close) return;
  if (st.planning !== null) { if (w.minute >= a.until) { st.planning = null; a.until = w.minute + 180; } }
  else if (ready && clock >= 7 * 60 && clock < 20 * 60 && a.tries < TRIES && w.minute >= a.until) { st.planning = day; a.tries++; a.until = w.minute + 150; }
};

export interface Given { /** Lo que contesta al mensaje. */ reply?: string; text: string; tasks: { who: string; focus: Focus; text: string }[]; rule?: string; /** La próxima obra, y por qué. */ work?: { id: string; text: string } }
/** Obras terminadas, contando las mejoras y las figuras. */
export const finished = (w: World): number => w.buildings.reduce((n, b) => n + b.level, 0);
/** Fija las órdenes. Devuelve falso, sin tocar nada, si no se están preparando ese día o algo no cuadra. */
export const ordered = (w: World, day: number, o: Given, by: 'ai' | 'code' = 'ai', site?: Site): boolean => {
  const v = w.village, chief = chiefOf(w), seen = new Set(o.tasks.map(t => t.who));
  if (!chief || w.story.planning !== day || !o.tasks.length || seen.size !== o.tasks.length || !fit(o.text) || (o.rule && !fit(o.rule)) || !o.tasks.every(t => byId(w, t.who) && FOCUSES.includes(t.focus) && fit(t.text))) return false;
  if (o.rule && !v.rules.some(r => r.text === o.rule)) { v.rules.push({ minute: w.minute, by: chief.name, text: o.rule }); if (v.rules.length > RULES) v.rules.shift(); }
  v.order = { day, by, text: o.text, told: false, tasks: o.tasks.map(t => ({ ...t, told: false })) };
  v.before = { minute: w.minute, food: Math.floor(w.stock.food), wood: Math.floor(w.stock.wood), built: finished(w), sick: w.people.filter(p => p.sick).length, refused: [] };
  v.next = day + ORDER; w.story.planning = null;
  // Una obra que no vale no estropea lo demás: al amanecer la elige el código.
  if (o.work && site && fit(o.work.text)) choose(w, site, o.work.id, o.work.text, chief.name, by);
  const a = v.advice, late = w.minute % DAY > PLAN.close;
  // Fuera de la madrugada las órdenes valen desde ya.
  if (late) morning(w);
  if (a && a.reply === null && by === 'ai') {
    a.reply = o.reply && fit(o.reply) ? o.reply : o.text; a.by = chief.name;
    if (a.reply === o.text) v.order.told = true;
    if (late && chief.act !== 'sleep') { for (const p of w.people) p.say = null; w.story.reply = null; speak(w, { who: chief.id, text: a.reply }); }
  }
  return true;
};
const orderByCode = (w: World, day: number): void => {
  const chief = chiefOf(w)!, all = grown(w), free = all.filter(p => !p.sick), need = wanted(w), voices = w.village.council, tasks: Given['tasks'] = [];
  // Lo que pidió el consejo cuenta tanto como lo que ve el jefe.
  if (voices && day - voices.day <= ORDER) for (const v of voices.voices) if (v.by) need[v.role] = Math.round((need[v.role] + v.hands) / 2);
  const slots: Focus[] = [];
  for (let k = 0; k < HANDS; k++) for (const r of ROLES) if (k < need[r]) slots.push(r);
  const rest: Focus[] = ['gather', wishOf(w, chief), 'explore', 'gather', 'food'];
  while (slots.length < free.length) slots.push(rest[(slots.length + day) % rest.length]!);
  for (const focus of slots) {
    if (!free.length) break;
    const craft: readonly Skill[] = focus === 'gather' ? ['chop', 'mine'] : CRAFT[focus as Role] ?? [], best = free.reduce((a, b) => (craft.length ? Math.max(...craft.map(k => b.skill[k])) > Math.max(...craft.map(k => a.skill[k])) : roll(w) < 0.4) ? b : a);
    free.splice(free.indexOf(best), 1); tasks.push({ who: best.id, focus, text: phrase(w, TELL[focus]) });
  }
  for (const p of all) if (p.sick) tasks.push({ who: p.id, focus: 'rest', text: phrase(w, TELL.rest) });
  ordered(w, day, { text: phrase(w, HEAD[slots[0] ?? 'rest']), tasks }, 'code');
};

/** De 0 a 1, lo fácil que es que alguien haga caso al jefe. */
export const will = (w: World, p: Person, chief: Person): number => Math.min(0.97, Math.max(0.12, 0.56 + bond(w, p, chief) / 170 + has(p, ['calm', 'fearful', 'generous', 'prudent', 'caring']) * 0.05 - has(p, ['stubborn', 'proud', 'selfish', 'impulsive', 'bossy']) * 0.08));
/** Al amanecer cada adulto decide a qué se dedica: a lo ordenado o a lo suyo. */
const morning = (w: World): void => {
  const v = w.village, chief = chiefOf(w), refused: Person[] = [];
  for (const p of grown(w)) {
    const wish = wishOf(w, p), task = chief && !p.sick ? v.order?.tasks.find(t => t.who === p.id) : undefined;
    if (!task || !chief) { p.plan = { focus: wish, line: phrase(w, SAY[wish]), told: false, obeys: null }; continue; }
    if (p === chief) { p.plan = { focus: task.focus, line: phrase(w, SAY[task.focus]), told: false, obeys: null }; continue; }
    // Si le mandan lo que ya quería hacer, no hay nada que discutir.
    const obeys = task.focus === wish || roll(w) < will(w, p, chief);
    p.plan = { focus: obeys ? task.focus : wish, line: phrase(w, obeys ? YES : NO), told: false, obeys };
    warm(w, p, chief, obeys ? 0.5 : -2.2);
    if (!obeys) { refused.push(p); if (v.before && !v.before.refused.includes(p.name)) v.before.refused.push(p.name); }
  }
  if (chief && refused[0]) { const p = pick(w, refused); tell(w, `${p.name} no hace caso a ${chief.name} y va a lo suyo.`); if (roll(w) < 0.25) remember(w, chief, `${p.name} no me hizo caso.`, 4, p); }
};

/** Un minuto de la aldea: votos, consejo, órdenes y lo que se dice por la mañana. */
export const village = (w: World, site: Site, now: Moment, call: (p: Person, k: number) => void): void => {
  const v = w.village, st = w.story, clock = w.minute % DAY, up = (p: Person | null): p is Person => !!p && !p.sick && p.act !== 'sleep';
  if (!grown(w).length) { st.planning = null; v.council = null; return; }
  if (v.chief && !chiefOf(w)) { v.chief = null; v.order = null; }
  const chief = chiefOf(w);
  if (clock === 12 * 60 && w.minute >= w.era.since + DAY && (!chief || w.minute >= v.term || (w.minute > v.chief!.since + 8 * DAY && support(w) <= REVOLT))) {
    if (chief && w.minute < v.term) tell(w, `Muchos ya no quieren que mande ${chief.name}.`);
    elect(w); return;
  }
  if (clock === PLAN.open && chief && now.day >= v.next) st.planning = now.day;
  if (st.planning !== null && (!chief || st.planning !== now.day)) st.planning = null;
  if (clock === PLAN.close) { if (st.planning !== null) orderByCode(w, now.day); st.planning = null; if (!v.chief || v.order?.day === now.day) chooseByCode(w, site, chiefOf(w)?.name ?? ''); morning(w); }
  letter(w, now.day, clock, up(chief) && !w.dilemma && !v.council?.open);

  const c = v.council;
  if (c?.open) {
    const cast = c.voices.map(x => byId(w, x.who));
    if (!chief || cast.some(p => !p)) { closeCouncil(w); return; }
    const all = [chief, ...cast as Person[]];
    if (c.turn === 0 && w.minute < c.until) all.forEach((p, k) => { if (!p.sick && !p.task && w.minute % 5 === 0) call(p, k); });
    const here = all.every(p => p.sick || p.task?.job !== 'council' || !p.task.going);
    if (w.minute >= c.until || (c.turn === 0 && here && w.minute >= c.since + 40 && c.voices.every(x => x.by))) {
      const need = wanted(w), x = c.voices[c.turn];
      for (const q of c.voices) if (!q.by) { const hands = Math.min(HANDS, Math.max(0, need[q.role] + (roll(w) < 0.4 ? 1 : 0))); voiced(w, c.day, q.role, { hands, text: phrase(w, hands > 1 || (q.role === 'care' && hands) ? ASK[q.role].some : ASK[q.role].few) }, 'code'); }
      for (const p of w.people) p.say = null;
      if (x) { speak(w, { who: x.who, text: x.text }); c.turn++; c.until = w.minute + reading(x.text) + 4; }
      else { once(w, { who: chief.id, text: phrase(w, END) }); closeCouncil(w); }
    }
    return;
  }
  if (up(chief) && !w.dilemma && now.day >= v.meet && clock >= 17.5 * 60 && clock < 19 * 60) {
    const team = officers(w);
    v.meet = (Math.floor(now.day / COUNCIL) + 1) * COUNCIL;
    if (team.length === ROLES.length) {
      v.council = { day: now.day, open: true, since: w.minute, until: w.minute + 90, turn: 0, voices: team.map(({ role, who }): Voice => ({ role, who: who.id, hands: 0, text: '', by: null })) };
      tell(w, 'Se reúne el consejo junto al fuego.');
      [chief, ...team.map(t => t.who)].forEach((p, k) => { p.say = null; call(p, k); });
      return;
    }
  }
  if (!w.dilemma && !st.reply && w.minute % 7 === 0 && clock >= 7 * 60 && clock < (v.advice?.reply && v.order?.day === now.day ? 20 : 15) * 60 && !w.people.some(p => p.say)) {
    const o = v.order;
    if (o && !o.told && up(chief) && now.day < o.day + ORDER) { o.told = true; once(w, { who: chief.id, text: o.text }); return; }
    if (v.project && !v.project.told && up(chief)) { v.project.told = true; once(w, { who: chief.id, text: v.project.text }); return; }
    const p = w.people.find(q => q.plan && !q.plan.told && q.act !== 'sleep' && !q.sick && q.task && !['eat', 'drink'].includes(q.task.job));
    if (!p) return;
    const task = o?.tasks.find(t => t.who === p.id && !t.told);
    p.plan!.told = true;
    // El primer día el jefe se lo dice a cada uno, y le contestan.
    if (task && p.plan!.obeys !== null && up(chief)) { task.told = true; once(w, { who: chief.id, text: `${p.name}: ${task.text}`.slice(0, PHRASE) }); if (w.said[p.plan!.line] === undefined) { w.said[p.plan!.line] = w.minute; st.reply = { who: p.id, text: p.plan!.line, at: w.minute + reading(task.text) }; } }
    else once(w, { who: p.id, text: p.plan!.line });
  }
};
export type { Order, Role, Rule, Voice };
