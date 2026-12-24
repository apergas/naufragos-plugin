import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOE, FRIEND, bond, strongest } from '../engine/bonds.ts';
import { natureOf } from '../engine/cast.ts';
import { missing, planOf } from '../engine/camp.ts';
import { DAY, momentAt } from '../engine/clock.ts';
import { answer } from '../engine/story.ts';
import { chiefOf, ordered, voiced } from '../engine/village.ts';
import { askOrder, askVoice, phrase, read, readOrder, readVoice } from './agents.ts';
import type { Question } from './agents.ts';
import { daysOfFood } from '../engine/talk.ts';
import { weatherAt } from '../engine/weather.ts';
import type { Site } from '../engine/site.ts';
import { ageOf, inWork } from '../engine/world.ts';
import type { Line, Person, World } from '../engine/world.ts';
import type { Launch, Reply } from './haiku.ts';
import { makeLog } from './health.ts';

/** Consultas al día real, espera tras un fallo y líneas que se guardan de lo consultado. */
export const LIMIT = 250, REST = 30 * 60_000, LOG = 2000;
const SEASON = { spring: 'primavera', summer: 'verano', autumn: 'otoño', winter: 'invierno' }, SKY = { clear: 'despejado', cloudy: 'nublado', rain: 'lluvia', storm: 'tormenta', fog: 'niebla' };

const mood = (p: Person): string => [p.sick ? 'con fiebre' : '', p.needs.hunger < 35 ? 'con hambre' : '', p.needs.sleep < 35 ? 'con sueño' : '', p.needs.spirit < 45 ? 'con el ánimo bajo' : p.needs.spirit > 80 ? 'de buen humor' : ''].filter(Boolean).join(', ') || 'bien';
const about = (w: World, p: Person, full: boolean): string => {
  const { words, voice, secret } = natureOf(p), age = ageOf(w, p), named = (ids: string[]): string => w.people.filter(q => ids.includes(q.id)).map(q => q.name).join(' y '), kids = named(w.people.filter(q => q.parents.includes(p.id)).map(q => q.id));
  const kin = [p.partner ? `pareja de ${named([p.partner])}` : '', named(p.parents) ? `${p.woman ? 'hija' : 'hijo'} de ${named(p.parents)}` : '', kids ? `con hijos: ${kids}` : ''].filter(Boolean).join(', '), who = `- ${p.id} (${p.name}, ${age} ${age === 1 ? 'año' : 'años'}${kin ? `, ${kin}` : ''})`, many = w.people.length > 8;
  if (!full) return `${who}: ${words}. Está ${mood(p)}.`;
  const ties = w.people.filter(q => q !== p).map(q => ({ q, v: Math.round(bond(w, p, q)) })).filter(({ v }) => v > 22 || v < -10).map(({ q, v }) => `${q.name} (${v >= FRIEND ? 'son amigos' : v <= FOE ? 'no se hablan' : v > 0 ? 'se caen bien' : 'se caen mal'})`);
  return [`${who}: ${words}. ${voice} Está ${mood(p)}.`, `  Secreto, que solo cuenta si el dilema va de eso: ${secret}`, ties.length ? `  Con ${ties.join(', ')}.` : '', p.memories.length ? `  Recuerda: ${strongest(p, w.minute, many ? 2 : 3).map(m => m.text).join(' ')}` : ''].filter(Boolean).join('\n');
};
const scene = (w: World): string => {
  const now = momentAt(w.minute), works = w.buildings.filter(inWork).map(b => `${planOf(b).name}${missing(b) > 0 ? ' (falta material)' : ''}`);
  return `Día ${now.day} en la isla, ${SEASON[now.season]}, ${SKY[weatherAt(w.seed, w.minute)]}. Comida para ${daysOfFood(w)}, ${Math.floor(w.stock.water)} de agua, ${Math.floor(w.stock.wood)} de madera, ${Math.floor(w.stock.medicine)} medicinas. ${works.length ? `En obras: ${works.join(', ')}.` : 'No hay obras.'}${w.graves.length && w.graves.at(-1)!.minute > w.minute - 6 * DAY ? ` Hace poco murió ${w.graves.at(-1)!.name}.` : ''}`;
};
const recent = (w: World): string => { const list = Object.entries(w.said).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => `«${t}»`); return list.length ? `Frases ya dichas, no las repitas: ${list.join(' ')}` : ''; };

export const askDilemma = (w: World): string => {
  const d = w.dilemma!, cast = d.people.map(id => w.people.find(p => p.id === id)!), [a, b] = cast;
  // Haiku tiende a elegir la primera: el orden cambia en cada dilema.
  const turn = d.id % d.options.length, options = [...d.options.slice(turn), ...d.options.slice(0, turn)];
  const advice = w.village.advice && a === chiefOf(w) ? `${a!.name} manda en la aldea y ha recibido este mensaje de quien cuida de la isla: «${w.village.advice.text}». Si viene al caso, le hace caso.` : '';
  return [scene(w), advice, 'Personas de la escena:', ...cast.map(p => about(w, p, true)), '', `Últimas noticias: ${w.news.slice(-3).map(n => n.text).join(' ')}`, recent(w), '',
    `Dilema: ${d.text}`, ...options.map(o => `${o.id}) ${o.text}`), '', `Decide ${a!.name}, que también puede equivocarse o ser injusto. Elige la opción que pega con su carácter y con cómo se lleva con ${b!.name}, y escribe lo que dice al hacerlo, y lo que le contesta ${b!.name}. Cada frase, de 60 caracteres como mucho.`,
    `{"opcion":"${options.map(o => o.id).join(' | ')}","frase":"lo que dice ${a!.name}","replica":"lo que contesta ${b!.name}"}`].join('\n');
};
/** Lee la respuesta a un dilema. Si algo no cuadra, no vale nada de ella. */
export const readDilemma = (w: World, text: string): { option: string; lines: Line[] } | null => {
  const o = read(text), d = w.dilemma, say = phrase(o?.frase), back = phrase(o?.replica);
  return o && d && typeof o.opcion === 'string' && d.options.some(x => x.id === o.opcion) && say && back ? { option: o.opcion, lines: [{ who: d.people[0]!, text: say }, { who: d.people[1]!, text: back }] } : null;
};
interface Count { day: string; used: number; until: number }
export interface Mind { /** Pregunta si hace falta. No espera: la isla nunca se para. */ look(): void; /** Quién decide ahora mismo. */ state(): 'ai' | 'code'; /** Consultas de hoy. */ asked(): number }

/** Lleva las consultas de una isla: una a la vez, con tope diario que sobrevive a reiniciar y descanso tras un fallo. */
export const makeMind = (w: World, site: Site, dir: string, launch: Launch, allowed: () => Promise<boolean>, clock: () => number = Date.now, limit = LIMIT): Mind => {
  const file = join(dir, 'ia.json'), note = makeLog(dir, 'ia.jsonl', LOG), today = (): string => { const d = new Date(clock()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  mkdirSync(dir, { recursive: true });
  let count: Count = { day: today(), used: 0, until: 0 }, busy = false, last = '', right: boolean | null = null;
  // Si el fichero no se puede leer, hoy no se pregunta: es mejor quedarse corto que pasarse.
  if (existsSync(file)) try { const c = JSON.parse(readFileSync(file, 'utf8')) as Partial<Count>; if (typeof c.day !== 'string' || !Number.isFinite(c.used) || !Number.isFinite(c.until)) throw new Error('mal'); count = c as Count; } catch { count = { day: today(), used: limit, until: 0 }; }
  const keep = (): void => writeFileSync(file, JSON.stringify(count));
  const open = (): boolean => { if (count.day !== today()) { count = { day: today(), used: 0, until: count.until }; keep(); } return count.used < limit && clock() >= count.until; };
  /** Sin suscripción no se pregunta. Puede ser un corte de red: se vuelve a mirar tras el descanso. */
  const may = async (): Promise<boolean> => {
    right ??= await allowed().catch(() => false);
    if (right) return true;
    right = null; count.until = clock() + REST; keep(); return false;
  };
  const ask = async (kind: 'orden' | 'consejo' | 'dilema', { prompt, system }: Partial<Question> & { prompt: string }, use: (text: string) => { choice: string; say: string[] } | null): Promise<void> => {
    count.used++; keep();
    const r: Reply = await launch(prompt, system).catch(() => ({ ok: false, text: '', cost: 0, seconds: 0 })), done = r.ok ? use(r.text) : null;
    if (!r.ok) { count.until = clock() + REST; keep(); }
    note({ at: new Date(clock()).toISOString(), day: momentAt(w.minute).day, kind, ...(r.model ? { model: r.model } : {}), ok: r.ok, used: done !== null, choice: done?.choice ?? r.text.slice(0, 200), say: done?.say ?? [], seconds: Math.round(r.seconds * 10) / 10, cost: r.cost });
  };
  return {
    asked: () => count.day === today() ? count.used : 0,
    state: () => open() ? 'ai' : 'code',
    look: () => {
      if (busy) return;
      const d = w.dilemma, day = w.story.planning, c = w.village.council, asks = c?.open ? c.voices.filter(v => !v.by) : [];
      const letter = w.village.advice, pending = letter?.reply === null ? `${letter.tries} ${letter.text}` : null;
      const key = d ? d.answer ? '' : `d${d.id}` : asks.length ? `c${c!.day}` : day !== null ? `p${day} ${pending ?? ''}` : '';
      if (!key || key === last || !open()) return;
      last = key;
      // Un consejo son tres consultas a la vez, una por consejero: o caben todas o decide el código.
      if (!d && asks.length && count.used + asks.length > limit) return;
      busy = true;
      const talk = async (): Promise<void> => {
        if (!await may()) return;
        if (d) await ask('dilema', { prompt: askDilemma(w) }, text => { const r = w.dilemma?.id === d.id ? readDilemma(w, text) : null; return r && answer(w, d.id, { ...r, by: 'ai' }) ? { choice: `${d.kind} ${r.option}`, say: r.lines.map(l => l.text) } : null; });
        else if (asks.length) await Promise.all(asks.map(v => ask('consejo', askVoice(w, v.role, site), text => { const r = readVoice(text); return r && voiced(w, c!.day, v.role, r) ? { choice: `${v.role} ${r.hands}`, say: [r.text] } : null; })));
        else await ask('orden', askOrder(w, site), text => { const r = w.village.advice === letter ? readOrder(w, text) : null; return r && ordered(w, day!, r, 'ai', site) ? { choice: r.tasks.map(x => `${x.who} ${x.focus}`).join(', '), say: [...(r.work ? [`Obra: ${r.work.id}. ${r.work.text}`] : []), ...(r.reply ? [`Respuesta: ${r.reply}`] : []), r.text, ...r.tasks.map(x => x.text), ...(r.rule ? [`Norma: ${r.rule}`] : [])] } : null; });
      };
      const job = talk();
      job.catch(e => console.error('IA:', e instanceof Error ? e.message : e)).finally(() => { busy = false; });
    },
  };
};
