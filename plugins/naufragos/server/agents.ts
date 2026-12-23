import { FOE, FRIEND, bond } from '../engine/bonds.ts';
import { natureOf } from '../engine/cast.ts';
import { missing, planOf } from '../engine/camp.ts';
import { DAY, momentAt } from '../engine/clock.ts';
import { daysOfFood } from '../engine/talk.ts';
import { HANDS, PHRASE, chiefOf, fit } from '../engine/village.ts';
import type { Given } from '../engine/village.ts';
import { FOCUSES, ageOf, grown } from '../engine/world.ts';
import type { Focus, Person, Role, Skill, World } from '../engine/world.ts';

/** Lo que se manda a un agente: quién es, y lo que sabe. */
export interface Question { system: string; prompt: string }
const SEASON = { spring: 'primavera', summer: 'verano', autumn: 'otoño', winter: 'invierno' };
const SKILL: Record<Skill, string> = { chop: 'talar', fish: 'pescar', gather: 'recoger', mine: 'picar', build: 'construir', cook: 'cocinar', heal: 'curar', farm: 'el huerto' };
export const ROLE: Record<Role, string> = { food: 'la comida', build: 'las obras', care: 'los cuidados' };
/** De qué se ocupa cada uno, para que no hable de lo de los demás. */
const DUTY: Record<Role, string> = { food: 'pescar, recoger frutos, llevar el huerto y llenar la despensa. De las obras y de los enfermos se ocupan otros', build: 'levantar edificios, arreglarlos y llevar el material. De la comida y de los enfermos se ocupan otros', care: 'cuidar enfermos, hacer medicinas y animar a quien está triste. De la comida y de las obras se ocupan otros' };
const JSON_ONLY = 'Hablas en español de España, con frases cortas y naturales, como dichas en voz alta. Respondes solo con el JSON que se te pide, sin nada más.';

export const read = (text: string): Record<string, unknown> | null => { const from = text.indexOf('{'), to = text.lastIndexOf('}'); try { const o: unknown = JSON.parse(text.slice(from, to + 1)); return typeof o === 'object' && o !== null && !Array.isArray(o) ? o as Record<string, unknown> : null; } catch { return null; } };
/** Una frase limpia. Si se pasa de larga, se queda con las oraciones enteras que quepan. */
export const phrase = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  let t = v.trim().replace(/^[«"“]+|[»"”]+$/g, '').trim();
  while (t.length > PHRASE) { const cut = Math.max(...['. ', '! ', '? ', '… '].map(e => t.lastIndexOf(e, t.length - 2))); if (cut < 0) return null; t = t.slice(0, cut + 1); }
  return fit(t) ? t : null;
};

const day = (w: World): string => { const now = momentAt(w.minute); return `Día ${now.day}, ${SEASON[now.season]}${now.season === 'autumn' ? '; en invierno casi no hay comida' : ''}. Sois ${w.people.length}, ${grown(w).length} de ellos adultos.`; };
const book = (w: World): string => w.village.rules.length ? `Cuaderno de los jefes:\n${w.village.rules.map(r => `- ${r.text} (${r.by}, día ${momentAt(r.minute).day})`).join('\n')}` : '';
const works = (w: World): string => { const list = w.buildings.filter(b => b.done < 1).map(b => `${planOf(w, b).name}, al ${Math.round(b.done * 100)} %${b.damaged ? ', por un destrozo' : ''}${missing(b) > 0 ? ', falta material' : ''}`); return list.length ? `En obras: ${list.join('; ')}.` : 'No hay obras.'; };
const ill = (w: World): string => { const list = w.people.filter(p => p.sick).map(p => p.name); return list.length ? `Con fiebre: ${list.join(', ')}.` : 'No hay enfermos.'; };
const best = (p: Person): string => (Object.entries(p.skill) as [Skill, number][]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => SKILL[k]).join(' y ');
const tie = (v: number): string => v >= FRIEND ? 'sois amigos' : v <= FOE ? 'no os habláis' : v > 22 ? 'os lleváis bien' : v < -10 ? 'os lleváis mal' : '';

/** Un consejero solo sabe lo de su oficio. */
export const askVoice = (w: World, role: Role): Question => {
  const v = w.village.council!.voices.find(x => x.role === role)!, me = w.people.find(p => p.id === v.who)!, chief = chiefOf(w)!, { words, voice } = natureOf(me), s = w.stock, low = w.people.filter(p => p.needs.spirit < 45).map(p => p.name);
  const facts: Record<Role, string> = {
    food: `Comida para ${daysOfFood(w)}, y ${Math.floor(w.pot)} raciones calientes. ${w.people.length} bocas. Hoy han ido a por comida ${w.people.filter(p => p.plan?.focus === 'food').length}.`,
    build: `${works(w)} Hay ${Math.floor(s.wood)} de madera, ${Math.floor(s.stone)} de piedra y ${Math.floor(s.fibre)} de fibra. Hoy han ido a la obra ${w.people.filter(p => p.plan?.focus === 'build').length}.`,
    care: `${ill(w)} ${low.length ? `Con el ánimo bajo: ${low.join(', ')}.` : 'El ánimo es bueno.'} Medicinas: ${Math.floor(s.medicine)}.`,
  };
  return {
    system: `Eres ${me.name}, de ${ageOf(w, me)} años, y vives en una aldea de náufragos. Llevas ${ROLE[role]}: ${DUTY[role]}. Eres así: ${words}. ${voice} ${JSON_ONLY}`,
    prompt: [day(w), facts[role], book(w), '', `Consejo junto al fuego. Manda ${chief.name}${tie(bond(w, me, chief)) ? `, y ${tie(bond(w, me, chief))}` : ''}. Di cuántas personas quieres para lo tuyo estos días, de 0 a ${HANDS}, y defiéndelo con una sola frase de 12 palabras como mucho, que encaje con ese número y con los datos de arriba. Si no hace falta nadie, pide 0 y dilo.`, '{"manos":0,"frase":"…"}'].filter(Boolean).join('\n'),
  };
};
export const readVoice = (text: string): { hands: number; text: string } | null => {
  const o = read(text), say = phrase(o?.frase), hands = o?.manos;
  return say && typeof hands === 'number' && Number.isInteger(hands) && hands >= 0 && hands <= HANDS ? { hands, text: say } : null;
};

/** Tras un consejo, el jefe puede apuntar una norma. */
const fresh = (w: World): boolean => { const c = w.village.council; return !!c && !c.open && momentAt(w.minute).day - c.day <= 2; };
const report = (w: World): string => {
  const b = w.village.before;
  if (!b) return '';
  const days = Math.max(1, Math.round((w.minute - b.minute) / DAY)), change = (now: number, was: number): string => `${now >= was ? '+' : ''}${Math.floor(now) - was}`, done = w.buildings.filter(x => x.done >= 1).length - b.built, sent = (w.village.order?.tasks ?? []).reduce<Partial<Record<Focus, number>>>((a, t) => { a[t.focus] = (a[t.focus] ?? 0) + 1; return a; }, {});
  return `Hace ${days === 1 ? 'un día' : `${days} días`} mandaste así: ${Object.entries(sent).map(([k, n]) => `${k} ${n}`).join(', ')}. Desde entonces: comida ${change(w.stock.food, b.food)}, madera ${change(w.stock.wood, b.wood)}, obras acabadas ${Math.max(0, done)}, enfermos ${b.sick} antes y ${w.people.filter(p => p.sick).length} ahora. ${b.refused.length ? `No te hicieron caso: ${b.refused.join(', ')}.` : 'Todos te hicieron caso.'}`;
};
export const askOrder = (w: World): Question => {
  const me = chiefOf(w)!, { words, voice } = natureOf(me), c = w.village.council, s = w.stock, say = fresh(w);
  const a = w.village.advice, asked = a && a.reply === null;
  const line = (p: Person): string => { const t = p === me ? '' : tie(bond(w, p, me)); return `- ${p.id} (${p.name}, ${ageOf(w, p)} años${p === me ? ', tú' : ''}): ${natureOf(p).words}. Se le da bien ${best(p)}.${p.sick ? ' Con fiebre.' : ''}${t ? ` Contigo: ${t}.` : ''}`; };
  return {
    system: `Eres ${me.name}, de ${ageOf(w, me)} años, y mandas en una aldea de náufragos porque te han votado. Eres así: ${words}. ${voice} Mandas a tu manera, y puedes equivocarte. Quien no te aprecia puede no hacerte caso. ${JSON_ONLY}`,
    prompt: [day(w), `Comida para ${daysOfFood(w)}, ${Math.floor(s.water)} de agua, ${Math.floor(s.wood)} de madera, ${Math.floor(s.stone)} de piedra, ${Math.floor(s.medicine)} medicinas. ${works(w)} ${ill(w)}`, report(w), book(w),
      say ? `En el consejo te han pedido:\n${c!.voices.map(v => `- ${w.people.find(p => p.id === v.who)?.name ?? 'Alguien'}, por ${ROLE[v.role]}, quiere ${v.hands}: «${v.text}»`).join('\n')}` : '',
      a ? `Te ha llegado este mensaje en una botella, de quien cuida de la isla: «${a.text}»\nHazle caso en todo lo que se pueda al repartir el trabajo, aunque no sea lo que harías tú. Lo que no se pueda, dilo.${asked ? '' : ` Ya contestaste: «${a.reply}»`}` : '',
      '', 'Adultos:', ...grown(w).map(line), '',
      'Reparte el trabajo de los próximos dos días. Focos: food (comida), build (obras), gather (madera, piedra y agua), care (enfermos y cocina), explore (explorar), rest (descansar).',
      `En "orden", lo que dices a todos. En cada "frase", lo que le dices a esa persona, sin su nombre.${asked ? ' En "respuesta", lo que contestas en voz alta al mensaje, a tu manera.' : ''} Cada una es una sola frase de 10 palabras como mucho.${say ? ' En "norma", una regla útil para los jefes que vengan, sacada de lo que ha pasado, de 14 palabras como mucho. Si no has aprendido nada que no esté en el cuaderno, déjala vacía.' : ''}`,
      `{${asked ? '"respuesta":"…",' : ''}"orden":"…","reparto":{${grown(w).map(p => `"${p.id}":{"foco":"un foco","frase":"…"}`).join(',')}}${say ? ',"norma":""' : ''}}`].filter((x, i, all) => x || all[i - 1]).join('\n'),
  };
};
/** Si falta alguien, sobra alguien o un propósito no existe, no vale nada. Una norma mala solo se pierde ella. */
export const readOrder = (w: World, text: string): Given | null => {
  const o = read(text), say = phrase(o?.orden), all = o?.reparto as Record<string, unknown> | undefined, team = grown(w);
  if (!say || typeof all !== 'object' || all === null || Object.keys(all).length !== team.length) return null;
  const tasks = team.map(p => { const v = all[p.id] as Record<string, unknown> | null | undefined, line = phrase(v?.frase); return line && FOCUSES.includes(v?.foco as Focus) ? { who: p.id, focus: v!.foco as Focus, text: line } : null; }), rule = fresh(w) ? phrase(o?.norma) : null, reply = w.village.advice?.reply === null ? phrase(o?.respuesta) : null;
  return tasks.every(t => t !== null) ? { text: say, tasks, ...(rule ? { rule } : {}), ...(reply ? { reply } : {}) } : null;
};
