import { hash } from './rng.ts';
import { DAY, SEASON_DAYS } from './clock.ts';
import { FIRST, firstOf, startBonds } from './cast.ts';
import type { Genes, Trait } from './cast.ts';
import type { Point } from './island.ts';
import type { Site } from './site.ts';

export type Act = 'walk' | 'idle' | 'chop' | 'fish' | 'dig' | 'build' | 'cook' | 'gather' | 'heal' | 'look' | 'eat' | 'talk' | 'argue' | 'sit' | 'sleep' | 'carry' | 'think';
export const ACTS: readonly Act[] = ['walk', 'idle', 'chop', 'fish', 'dig', 'build', 'cook', 'gather', 'heal', 'look', 'eat', 'talk', 'argue', 'sit', 'sleep', 'carry', 'think'];
export type Mood = 'heart' | 'angry' | 'idea' | 'food' | 'sleep' | 'music' | 'fish' | 'wood' | 'talk' | 'sad';
export type Stock = 'food' | 'water' | 'wood' | 'stone' | 'fibre' | 'medicine';
export const STOCKS: readonly Stock[] = ['food', 'water', 'wood', 'stone', 'fibre', 'medicine'];
/** De 0 (mal) a 100 (bien). */
export type Need = 'hunger' | 'thirst' | 'sleep' | 'health' | 'spirit';
export const NEEDS: readonly Need[] = ['hunger', 'thirst', 'sleep', 'health', 'spirit'];
export type Skill = 'chop' | 'fish' | 'gather' | 'mine' | 'build' | 'cook' | 'heal' | 'farm';
export const SKILLS: readonly Skill[] = ['chop', 'fish', 'gather', 'mine', 'build', 'cook', 'heal', 'farm'];
export type BuildingKind = 'fire' | 'shelter' | 'store' | 'well' | 'garden' | 'cabin' | 'rack' | 'torch' | 'workshop' | 'infirmary' | 'boat' | 'signal' | 'lighthouse' | 'pier' | 'pen' | 'school' | 'house' | 'totem';
export type Job = 'chop' | 'fish' | 'berries' | 'mine' | 'fibre' | 'herbs' | 'farm' | 'water' | 'cook' | 'haul' | 'build' | 'nurse' | 'look' | 'mend' | 'explore' | 'chat'
  | 'council' | 'bring' | 'deliver' | 'eat' | 'drink' | 'sleep' | 'rest' | 'guard' | 'shelter';

/** Lo que alguien está haciendo: ir a un sitio y, al llegar, el gesto hasta gastar `left` minutos. */
export interface Task { job: Job; going: boolean; left: number; /** Índice en `site.sources`, en `world.buildings` o en `world.people`, según el trabajo. */ target: number | null; face: number | null }
export interface Person {
  /** Minuto en que nació; negativo si fue antes de llegar. */ born: number; woman: boolean; traits: Trait[]; /** Número propio del que salen su secreto y su voz. */ mark: number; genes: Genes; parents: string[]; partner: string | null; /** Ya se sabe su secreto. */ known: boolean;
  id: string; name: string; x: number; y: number; /** Hacia dónde mira, en radianes. */ face: number; act: Act; path: Point[]; task: Task | null; last: Job | null; /** Minutos que lleva hoy en cada trabajo: de lo mismo se cansa. */ today: Partial<Record<Job, number>>;
  needs: Record<Need, number>; skill: Record<Skill, number>; carrying: { stock: Stock; amount: number } | null;
  sick: boolean; /** Hasta qué minuto le duran los cuidados. */ cared: number; mood: Mood | null; say: { text: string; until: number } | null;
  memories: Memory[]; plan: Plan | null;
}
/** `done` va de 0 a 1. Una construcción dañada baja de 1 y pide material para volver a subir. */
export interface Building {
  kind: BuildingKind; slot: number; done: number; needs: Partial<Record<Stock, number>>; damaged: boolean;
  /** 0 mientras se levanta por primera vez, 1 al terminarla, 2 mejorada. Durante una mejora sigue en el nivel de antes. */ level: number;
  /** Ruinas que esperan a que alguien las elija. */ idle: boolean; /** Se levanta sobre unas ruinas: cuesta la mitad de material. */ ruin: boolean;
}
/** Se puede usar: está terminada y sin daños. Una que se está mejorando también. */
export const usable = (b: Building | undefined): boolean => !!b && b.level >= 1 && !b.damaged;
/** Hay trabajo que hacer en ella: levantarla, mejorarla o arreglarla. */
export const inWork = (b: Building): boolean => b.done < 1 && !b.idle;
/** La obra elegida. Se queda ahí después de empezar, para enseñar quién la eligió y por qué. */
export interface Project { id: string; name: string; text: string; /** Nombre de quien eligió. Vacío si no manda nadie. */ who: string; by: 'ai' | 'code'; minute: number; /** Ya lo ha dicho en voz alta. */ told: boolean; started: boolean }
/** Quién hace crecer la aldea: ella sola o el trabajo de quien la mira. */
export type Mode = 'auto' | 'work';
/** A qué se dedica alguien hoy. */
export type Focus = 'food' | 'build' | 'gather' | 'care' | 'explore' | 'rest';
export const FOCUSES: readonly Focus[] = ['food', 'build', 'gather', 'care', 'explore', 'rest'];
/** Lo que alguien se propone hoy. `told` dice si ya lo ha dicho. */
export interface Plan { focus: Focus; line: string; told: boolean; /** Si cumple lo que le ha mandado el jefe. Nulo cuando nadie le ha mandado nada. */ obeys: boolean | null }
export type Role = 'food' | 'build' | 'care';
/** Lo que pide un consejero: manos y una frase. `by` es nulo hasta que contesta. */
export interface Voice { role: Role; who: string; hands: number; text: string; by: 'ai' | 'code' | null }
export interface Council { day: number; open: boolean; since: number; until: number; /** Los que ya han hablado. */ turn: number; voices: Voice[] }
export interface Order { day: number; by: 'ai' | 'code'; text: string; told: boolean; tasks: { who: string; focus: Focus; text: string; told: boolean }[] }
/** Una norma del cuaderno. Guarda el nombre, no el id: sobrevive a quien la escribió. */
export interface Rule { minute: number; by: string; text: string }
/** Lo que quien mira la isla le ha escrito al jefe. Sigue en pie hasta que se cambia o se quita. */
export interface Advice { text: string; minute: number; /** Lo que ha contestado el jefe, y quién era. Nulo mientras no lo lee. */ reply: string | null; by: string; /** Veces que lo ha mirado, y hasta cuándo se espera. */ tries: number; until: number }
export interface Village {
  project: Project | null;
  advice: Advice | null;
  chief: { id: string; since: number; votes: number; of: number } | null; /** Jefes que ha habido. */ chiefs: number; /** Minuto de la próxima votación. */ term: number; /** Día de las próximas órdenes y del próximo consejo. */ next: number; meet: number;
  /** El consejo abierto o el último. */ council: Council | null; order: Order | null; rules: Rule[]; /** Cómo estaba todo al dar las órdenes, para ver qué han traído. */ before: { minute: number; food: number; wood: number; built: number; sick: number; refused: string[] } | null;
}
/** Algo que alguien no olvida. `weight` va de 1 a 10. */
export interface Memory { minute: number; text: string; weight: number; who: string | null }
/** Pregunta abierta: la contesta alguien de fuera o, si vence el plazo, el carácter de quien decide. */
export interface Open { id: number; kind: string; /** Ids; el primero decide. */ people: string[]; /** Lo que va en `{s}`: un sitio, un secreto o un nombre. */ extra: string; text: string; options: { id: string; text: string }[]; since: number; until: number; /** Lo que se ha contestado; se cumple cuando están todos. */ answer: Answer | null }
export interface Line { who: string; text: string }
export interface Answer { option: string; by: 'ai' | 'code'; lines: Line[] }
export interface Story { /** Minuto en que puede salir el siguiente dilema. */ next: number; count: number; done: { kind: string; minute: number; option: string }[]; /** Lo último decidido, para enseñarlo un rato. */ last: { id: number; option: string; minute: number; by: 'ai' | 'code'; news: string } | null; /** Lo que contesta el otro, un poco después. */ reply: (Line & { at: number }) | null; /** Dilemas que ya no pueden repetirse nunca. */ once: string[]; /** Día del que el jefe está preparando las órdenes. */ planning: number | null; /** Quienes se van en barco, y cuándo. */ leaving: { ids: string[]; at: number } | null }
/** Lo que queda en un sitio de recursos y el minuto en que vuelve (0 si no está agotado). El sitio está en `site.sources`. */
export interface Source { left: number; back: number }
export type Kind = 'era' | 'birth' | 'death' | 'couple' | 'arrival' | 'leave' | 'built' | 'secret' | 'place' | 'chief' | 'gift';
/** El diario: solo lo que importa al cabo de los años. */
export interface Entry { minute: number; kind: Kind; text: string }
export type Spot = 'beach' | 'lookout' | 'stream' | 'cove' | 'wood' | 'wreck';
export const SPOTS: readonly Spot[] = ['beach', 'lookout', 'stream', 'cove', 'wood', 'wreck'];
/** Un grupo, desde que llega hasta que no queda nadie. `wise` es lo mejor que llegó a saber en cada oficio. */
export interface Era { number: number; since: number; /** Última llegada por mar. */ landed: number; /** Desde cuándo no hay nadie. */ empty: number | null; wise: Partial<Record<Skill, number>> }
/** Lo que ya se ha contado del trabajo de quien mira. Va con el mundo para que se guarden a la vez: así nada se pierde ni se cobra dos veces. El motor no lo usa. */
export interface Post { /** Hasta dónde se ha leído cada fichero del buzón. */ read: Record<string, number>; /** Por día real: tokens escritos, cajas ya dadas por ellos, commits y versiones. */ days: Record<string, { tokens: number; paid: number; commits: number; tags: number }>; /** Huellas de los commits contados. */ seen: string[]; /** Cuándo llegó la última cesta por pasar las pruebas. */ tests: number }
export interface World {
  version: 6; mode: Mode; /** Material que ha traído el mar y sigue en cajas: vale por madera, piedra o fibra. Solo en la isla del trabajo. */ cargo: number; post: Post | null; /** Las figuras del tótem; `seen` es cuándo se talló. */ totem: { minute: number; seen: number; kind: Kind; text: string }[]; village: Village; /** Personas creadas, para dar ids. */ born: number; chronicle: Entry[]; graves: { name: string; age: number; minute: number }[]; places: { spot: Spot; name: string }[]; era: Era; seed: number; rng: number; minute: number; people: Person[]; stock: Record<Stock, number>;
  /** Raciones calientes en la olla. */ pot: number; burning: boolean; buildings: Building[]; sources: Source[];
  news: { minute: number; text: string }[]; /** Cuándo se dijo cada frase, para no repetirla. */ said: Record<string, number>;
  /** Cómo se lleva cada pareja, de −100 a 100. La clave son sus dos ids en orden. */ bonds: Record<string, number>; dilemma: Open | null; story: Story;
}

export const NEWS = 40;
/** Azar de la isla: su estado va en `world.rng`, así que se guarda con ella. */
export const roll = (w: World): number => hash(w.seed + 501, w.rng = (w.rng + 1) % 2147483647);
export const tell = (w: World, text: string): void => { w.news.push({ minute: w.minute, text }); if (w.news.length > NEWS) w.news.shift(); };
export const CHRONICLE = 120;
/** Apunta algo en el diario. Si no cabe, se olvida lo menos importante y más viejo. */
export const write = (w: World, kind: Kind, text: string): void => {
  w.chronicle.push({ minute: w.minute, kind, text });
  if (w.chronicle.length <= CHRONICLE) return;
  const least = [['built', 'place', 'chief'], ['secret', 'couple', 'arrival']].map(kinds => w.chronicle.findIndex(e => kinds.includes(e.kind))).find(i => i >= 0) ?? 0;
  w.chronicle.splice(least, 1);
};
export const ageOf = (w: World, p: Person): number => Math.floor((w.minute - p.born) / LIFE_YEAR);
/** Desde esta edad se decide y se trabaja en todo. */
export const GROWN = 14;
export const grown = (w: World): Person[] => w.people.filter(p => ageOf(w, p) >= GROWN);
export const isBirthday = (w: World, p: Person): boolean => ageOf(w, p) > 0 && (w.minute - p.born) % LIFE_YEAR < DAY;
export const built = (w: World, kind: BuildingKind): boolean => w.buildings.some(b => b.kind === kind && usable(b));
/** Está mejorada, y se puede usar. */
export const improved = (w: World, kind: BuildingKind): boolean => w.buildings.some(b => b.kind === kind && b.level > 1 && !b.damaged);
/** Lo que cabe de cada cosa. */
export const room = (w: World): number => { const level = w.buildings.find(b => b.kind === 'store')?.level ?? 0; return level > 1 ? 380 : level ? 280 : 40; };

const SKILLED: Record<string, Partial<Record<Skill, number>>> = { marta: { build: 35, chop: 20 }, leo: { cook: 45, gather: 15 }, iris: { heal: 50, gather: 25 }, bruno: { fish: 50, mine: 15 }, noa: { gather: 30, farm: 20 }, teo: { chop: 40, build: 30 } };
/** Lo que dura un año de vida: una estación. */
export const LIFE_YEAR = SEASON_DAYS * DAY;
/** Minuto en que nació cada uno de los seis: sus cumpleaños quedan repartidos por la estación. */
const bornAt = (minute: number, age: number, i: number): number => minute - age * LIFE_YEAR - (i * 2 + 2) * DAY;

/** El primer día a las 8: seis náufragos en la playa, con lo que han salvado del barco. */
export const newWorld = (seed: number, site: Site, mode: Mode = 'auto'): World => ({
  version: 6, mode, cargo: 0, post: null, totem: [], village: freshVillage(), seed, rng: 0, born: 0, chronicle: [{ minute: 8 * 60, kind: 'era', text: 'El barco se hunde. Marta, Leo, Iris, Bruno, Noa y Teo llegan a la playa.' }], graves: [], places: [], era: { number: 1, since: 8 * 60, landed: 8 * 60, empty: null, wise: {} }, bonds: startBonds(FIRST.map(f => f.id)), dilemma: null, story: freshStory(8 * 60), minute: 8 * 60, pot: 0, burning: false, buildings: [], said: {},
  people: FIRST.map(({ id, name, woman, traits, genes, age }, i) => ({
    id, name, woman, traits: [...traits], genes: { ...genes }, mark: 0, born: bornAt(8 * 60, age, i), parents: [], partner: null, known: false, x: site.landing[i % site.landing.length]!.x, y: site.landing[i % site.landing.length]!.y, face: Math.PI / 4, act: 'idle', path: [], task: null, last: null, today: {},
    needs: { hunger: 70 + i * 3, thirst: 60 + i * 4, sleep: 85, health: 90, spirit: 55 },
    skill: Object.fromEntries(SKILLS.map(k => [k, SKILLED[id]?.[k] ?? 5])) as Record<Skill, number>,
    carrying: null, sick: false, cared: 0, mood: null, say: null, memories: [], plan: null,
  })),
  stock: { food: 24, water: 40, wood: 6, stone: 0, fibre: 6, medicine: 3 },
  sources: site.sources.map(s => ({ left: s.full, back: 0 })),
  news: [{ minute: 8 * 60, text: 'El barco se ha hundido. Seis personas llegan a la playa.' }],
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const freshVillage = (): Village => ({ project: null, advice: null, chief: null, chiefs: 0, term: 0, next: 0, meet: 0, council: null, order: null, rules: [], before: null });
const freshStory = (minute: number): Story => ({ next: minute + 5 * 60, count: 0, done: [], last: null, reply: null, once: [], planning: null, leaving: null });
/** La versión 1 no tenía relaciones, recuerdos ni dilemas; la 2, ni edades ni diario. */
const upgrade = (d: Record<string, unknown>): void => {
  if (d.version !== 1 || !Array.isArray(d.people)) return;
  for (const p of d.people) if (isRecord(p)) { p.memories = []; p.plan = null; }
  d.bonds = startBonds(d.people.map(p => String((p as Person).id))); d.dilemma = null; d.story = freshStory(Number(d.minute)); d.version = 2;
};
const upgrade2 = (d: Record<string, unknown>): void => {
  if (d.version !== 2 || !Array.isArray(d.people) || !isRecord(d.story)) return;
  const minute = Number(d.minute);
  d.people.forEach((p, i) => { const f = isRecord(p) ? firstOf(String(p.id)) : undefined; if (f) Object.assign(p as Person, { woman: f.woman, traits: [...f.traits], genes: { ...f.genes }, mark: 0, born: bornAt(minute, f.age, i), parents: [], partner: null, known: false }); });
  if (isRecord(d.dilemma)) d.dilemma.extra = '';
  d.story.leaving = null; d.born = 0; d.graves = []; d.places = []; d.version = 3;
  d.chronicle = [{ minute: 8 * 60, kind: 'era', text: 'El barco se hunde. Marta, Leo, Iris, Bruno, Noa y Teo llegan a la playa.' }]; d.era = { number: 1, since: 8 * 60, landed: 8 * 60, empty: null, wise: {} };
};
/** La versión 3 no tenía jefe: se vota al mediodía siguiente. */
const upgrade3 = (d: Record<string, unknown>): void => {
  if (d.version !== 3 || !Array.isArray(d.people) || !isRecord(d.story)) return;
  for (const p of d.people) if (isRecord(p) && isRecord(p.plan)) p.plan.obeys = null;
  d.story.planning = null; d.village = freshVillage(); d.version = 4;
};
/** En la versión 4 no se le podía escribir al jefe. */
const upgrade4 = (d: Record<string, unknown>): void => { if (d.version === 4 && isRecord(d.village)) { d.village.advice = null; d.version = 5; } };
/** En la versión 5 las obras iban en una lista fija y nada se mejoraba. */
const upgrade5 = (d: Record<string, unknown>): void => {
  if (d.version !== 5 || !Array.isArray(d.buildings) || !isRecord(d.village)) return;
  for (const b of d.buildings) if (isRecord(b)) Object.assign(b, { level: Number(b.done) >= 1 || b.damaged === true ? 1 : 0, idle: false, ruin: false });
  Object.assign(d, { mode: 'auto', cargo: 0, post: null, totem: [], version: 6 }); d.village.project = null;
};
/** Comprueba un mundo leído de disco y, si es de una versión anterior, lo pone al día. Lanza un error que dice qué falla. */
export const checkWorld = (data: unknown, site?: Site): World => {
  const bad = (what: string): never => { throw new Error(`La isla guardada no vale: ${what}`); };
  const num = (v: unknown, what: string): void => { if (typeof v !== 'number' || !Number.isFinite(v)) bad(what); };
  const all = (v: unknown, keys: readonly string[], what: string): void => { if (!isRecord(v)) return bad(what); for (const k of keys) num(v[k], `${what}.${k}`); };
  if (!isRecord(data)) return bad('no es un objeto');
  upgrade(data); upgrade2(data); upgrade3(data); upgrade4(data); upgrade5(data);
  if (data.version !== 6) bad(`versión ${String(data.version)}`);
  for (const k of ['seed', 'rng', 'minute', 'pot', 'cargo']) num(data[k], k);
  if (typeof data.burning !== 'boolean') bad('burning');
  all(data.stock, STOCKS, 'stock');
  for (const k of ['people', 'buildings', 'sources', 'news', 'chronicle', 'graves', 'places', 'totem']) if (!Array.isArray(data[k])) bad(k);
  if (data.mode !== 'auto' && data.mode !== 'work') bad('mode');
  if (data.post !== null && !(isRecord(data.post) && isRecord(data.post.read) && isRecord(data.post.days) && Array.isArray(data.post.seen))) bad('post');
  if (!isRecord(data.said)) bad('said');
  if (!isRecord(data.bonds) || !Object.values(data.bonds).every(v => typeof v === 'number' && Number.isFinite(v))) bad('bonds');
  if (!isRecord(data.story) || !Array.isArray(data.story.done)) bad('story'); else num(data.story.next, 'story.next');
  if (!isRecord(data.era)) bad('era'); else for (const k of ['number', 'since', 'landed']) num(data.era[k], `era.${k}`);
  if (!isRecord(data.village) || !Array.isArray(data.village.rules)) bad('village'); else { all(data.village, ['chiefs', 'term', 'next', 'meet'], 'village'); const a = data.village.advice; if (a !== null) { all(a, ['minute', 'tries', 'until'], 'village.advice'); if (!isRecord(a) || typeof a.text !== 'string') bad('village.advice'); } if (data.village.order !== null && !(isRecord(data.village.order) && Array.isArray(data.village.order.tasks))) bad('village.order'); if (data.village.council !== null && !(isRecord(data.village.council) && Array.isArray(data.village.council.voices))) bad('village.council'); }
  if (data.dilemma !== null && !(isRecord(data.dilemma) && Array.isArray(data.dilemma.people) && Array.isArray(data.dilemma.options))) bad('dilemma');
  for (const p of data.people as unknown[]) {
    if (!isRecord(p) || typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.path) || !isRecord(p.today) || !Array.isArray(p.memories) || !Array.isArray(p.traits) || !Array.isArray(p.parents) || !ACTS.includes(p.act as Act)) return bad('people');
    all(p, ['x', 'y', 'face', 'cared', 'born', 'mark'], 'people'); all(p.genes, ['skin', 'hair', 'cut', 'top'], 'genes'); all(p.needs, NEEDS, 'needs'); all(p.skill, SKILLS, 'skill');
  }
  for (const b of data.buildings as unknown[]) { all(b, ['slot', 'done', 'level'], 'buildings'); if (!isRecord(b) || typeof b.kind !== 'string' || !isRecord(b.needs) || (site && !site.slots[Number(b.slot)])) bad('buildings'); }
  for (const s of data.sources as unknown[]) all(s, ['left', 'back'], 'sources');
  if (site && (data.sources as unknown[]).length !== site.sources.length) bad('los recursos no son los de esta isla');
  return data as unknown as World;
};
