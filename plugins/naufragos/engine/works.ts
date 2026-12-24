import { SEASON_DAYS, YEAR_DAYS, momentAt } from './clock.ts';
import type { Site } from './site.ts';
import { ageOf, built, inWork, roll, tell, usable } from './world.ts';
import type { Building, BuildingKind, Entry, Person, Stock, World } from './world.ts';

export type Cost = Partial<Record<Stock, number>>;
/** Una obra: levantar algo o mejorar lo que ya está. `hours` son las horas de trabajo de una persona. */
export interface Work {
  id: string; kind: BuildingKind; /** Nivel que tendrá al terminar. */ level: number; cost: Cost; hours: number; name: string;
  /** Palabras con las que se puede pedir por escrito. */ words: RegExp;
}
const work = (id: string, kind: BuildingKind, level: number, name: string, hours: number, cost: Cost, words: RegExp): Work => ({ id, kind, level, name, hours, cost, words });

/** Las seis primeras, siempre en este orden: sin ellas no se sobrevive. */
export const BASE: readonly BuildingKind[] = ['fire', 'shelter', 'store', 'well', 'garden', 'cabin'];
export const WORKS: readonly Work[] = [
  work('fire', 'fire', 1, 'la hoguera', 4, { wood: 6, stone: 6 }, /hoguera/),
  work('shelter', 'shelter', 1, 'el refugio de hojas', 20, { wood: 16, fibre: 16 }, /refugio/),
  work('store', 'store', 1, 'el almacén', 60, { wood: 45, stone: 12 }, /almacen/),
  work('well', 'well', 1, 'el pozo', 70, { wood: 12, stone: 50 }, /pozo/),
  work('garden', 'garden', 1, 'el huerto', 45, { wood: 24, fibre: 10 }, /huerto/),
  work('cabin', 'cabin', 1, 'la cabaña', 170, { wood: 80, stone: 30, fibre: 20 }, /cabana/),
  work('rack', 'rack', 1, 'el secadero', 25, { wood: 20, fibre: 12 }, /secadero|secar/),
  work('torch', 'torch', 1, 'las antorchas', 8, { wood: 8, fibre: 6 }, /antorcha/),
  work('workshop', 'workshop', 1, 'el taller', 210, { wood: 100, stone: 60 }, /taller/),
  work('infirmary', 'infirmary', 1, 'la enfermería', 200, { wood: 80, stone: 30, fibre: 30 }, /enfermeria|hospital/),
  work('boat', 'boat', 1, 'la barca', 200, { wood: 90, fibre: 30 }, /barca|bote/),
  work('signal', 'signal', 1, 'la señal de socorro', 30, { stone: 40 }, /senal|socorro/),
  work('lighthouse', 'lighthouse', 1, 'el faro', 420, { wood: 80, stone: 140 }, /faro/),
  work('pier', 'pier', 1, 'el muelle', 200, { wood: 70, fibre: 10 }, /muelle|embarcadero/),
  work('pen', 'pen', 1, 'el corral', 240, { wood: 60, fibre: 25 }, /corral|gallin/),
  work('school', 'school', 1, 'la escuela', 300, { wood: 80, stone: 20, fibre: 20 }, /escuela|colegio/),
  work('house', 'house', 1, 'una casa', 270, { wood: 60, stone: 20, fibre: 15 }, /\bcasas?\b/),
  work('shelter2', 'shelter', 2, 'la casa larga', 260, { wood: 60, fibre: 40 }, /casa larga|refugio/),
  work('store2', 'store', 2, 'el granero', 270, { wood: 70, stone: 50 }, /granero|almacen/),
  work('well2', 'well', 2, 'el lavadero', 200, { wood: 20, stone: 60 }, /lavadero|pozo/),
  work('garden2', 'garden', 2, 'la acequia del huerto', 190, { wood: 30, stone: 40 }, /acequia|huerto/),
  work('cabin2', 'cabin', 2, 'la cabaña de piedra', 400, { wood: 50, stone: 110 }, /cabana/),
  work('workshop2', 'workshop', 2, 'la herrería', 370, { wood: 60, stone: 90 }, /herreria|taller/),
  work('infirmary2', 'infirmary', 2, 'la botica', 300, { wood: 50, stone: 30, fibre: 30 }, /botica|enfermeria|farmacia/),
  work('totem', 'totem', 1, 'el tótem', 90, { wood: 14 }, /totem|figura/),
];
const BY_ID = new Map(WORKS.map(o => [o.id, o]));
export const workOf = (id: string): Work | undefined => BY_ID.get(id);
/** Casas que se levantan como mucho. */
export const HOUSES = 2;
/** Lo que se construye en un solar. */
export const ON_LOT: readonly BuildingKind[] = ['pen', 'school', 'house'];
/** Figuras que se ven en el tótem. */
export const FIGURES = 8;
/** Lo que merece una figura, de más a menos. */
const CARVED: readonly Entry['kind'][] = ['gift', 'birth', 'death', 'couple', 'chief', 'arrival'];

/** La obra que se está haciendo en un edificio; si está dañado o entero, la que lo dejó como está. */
export const workIn = (b: Building): Work => {
  const level = b.kind === 'totem' ? 1 : b.done < 1 && !b.damaged ? b.level + 1 : Math.max(1, b.level);
  return WORKS.find(o => o.kind === b.kind && o.level === level) ?? WORKS.find(o => o.kind === b.kind)!;
};
/** Solo se levanta con lo que trae el mar: en la isla del trabajo, todo menos las seis primeras y los arreglos. */
export const bySea = (w: World, b: Building): boolean => w.mode === 'work' && !b.damaged && !(BASE.includes(b.kind) && b.level === 0);
/** Se puede coger de las cajas de la playa. */
export const fromCrates = (w: World, b: Building): boolean => w.mode === 'work' && !b.damaged && w.cargo >= 1;
const has = (w: World, kind: BuildingKind): boolean => w.buildings.some(b => b.kind === kind && !b.idle);
/** Ya están empezadas las seis primeras. */
export const settled = (w: World): boolean => BASE.every(k => has(w, k));
export const couples = (w: World): [Person, Person][] => w.people.flatMap(p => { const q = p.partner ? w.people.find(x => x.id === p.partner) : undefined; return q && p.id < q.id ? [[p, q] as [Person, Person]] : []; });
/** Quienes viven en una casa: las primeras parejas, tantas como casas. */
export const housed = (w: World, p: Person): boolean => {
  if (!p.partner) return false;
  const n = w.buildings.filter(b => b.kind === 'house' && usable(b)).length;
  return n > 0 && couples(w).slice(0, n).some(c => c.includes(p));
};
/** Lo más notable que ha pasado desde la última figura. */
export const worthy = (w: World): Entry | null => {
  const since = w.totem.at(-1)?.seen ?? -1, news = w.chronicle.filter(e => e.minute > since && CARVED.includes(e.kind));
  return news.sort((a, b) => CARVED.indexOf(a.kind) - CARVED.indexOf(b.kind) || b.minute - a.minute)[0] ?? null;
};
/** El hueco en el que iría una obra. Nulo si no cabe. */
export const slotFor = (w: World, site: Site, kind: BuildingKind): number | null => {
  const used = new Set(w.buildings.map(b => b.slot)), want = ON_LOT.includes(kind) ? 'lot' : kind, i = site.slots.findIndex((s, k) => s.kind === want && !used.has(k));
  return i < 0 ? null : i;
};

/** Obras que se pueden empezar ahora. */
export const possible = (w: World, site: Site): Work[] => WORKS.filter(o => {
  if (BASE.includes(o.kind) && o.level === 1) return false;
  const mine = w.buildings.filter(b => b.kind === o.kind);
  if (o.kind === 'totem') return usable(w.buildings.find(b => b.kind === 'cabin')) && worthy(w) !== null && !mine.some(inWork) && (mine.length > 0 || slotFor(w, site, 'totem') !== null);
  if (o.level > 1) return mine.some(b => b.level === o.level - 1 && b.done >= 1);
  const ruin = mine.some(b => b.idle);
  if (o.kind === 'house') { const n = mine.filter(b => !b.idle).length; return n < Math.min(HOUSES, couples(w).length) && (ruin || slotFor(w, site, 'house') !== null); }
  if (!ruin && (mine.length > 0 || slotFor(w, site, o.kind) === null)) return false;
  return o.kind === 'pier' ? built(w, 'boat') : o.kind === 'school' ? w.people.some(p => ageOf(w, p) < 13) : true;
});

const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
/** Lo útil que es ahora, de 0 a 10, y el motivo con datos. */
const judge = (w: World, o: Work): [number, string] => {
  const now = momentAt(w.minute), n = Math.max(1, w.people.length), ill = w.people.filter(p => p.sick).length, meals = Math.floor((w.stock.food + w.pot) / n / 2), poor = meals < 3 ? 3 : meals < 6 ? 1.5 : 0;
  const winter = ((3 * SEASON_DAYS - (now.day - 1) % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS, soon = now.season === 'winter' || winter <= 20 ? 2.5 : 0, cold = now.season === 'winter' ? 'es invierno' : `faltan ${many(winter, 'día', 'días')} para el invierno`;
  const kids = w.people.filter(p => ageOf(w, p) < 13).length, low = w.people.filter(p => p.needs.spirit < 55).length, food = `queda comida para ${many(meals, 'día', 'días')}`, sick = ill ? `hay ${many(ill, 'enfermo', 'enfermos')}` : 'así, quien enferme se curará antes';
  switch (o.id) {
    case 'rack': return [6 + soon, `la comida se estropea menos y ${cold}`];
    case 'torch': return [3.5, 'de noche el campamento está a oscuras'];
    case 'workshop': return [5.5, 'con buenas herramientas todo va más rápido'];
    case 'infirmary': return [4 + ill * 1.5, sick];
    case 'boat': return [5 + poor, `con barca se pesca el doble; ${food}`];
    case 'signal': return [3, 'si pasa un barco, que nos vea'];
    case 'lighthouse': return [3.5, 'su luz se ve desde muy lejos en el mar'];
    case 'pier': return [3.5 + poor, `se pescará más; ${food}`];
    case 'pen': return [4 + poor + soon / 2, `da huevos también en invierno, y ${cold}`];
    case 'school': return [3 + kids, `hay ${many(kids, 'niño que puede', 'niños que pueden')} aprender un oficio`];
    case 'house': return [4.5, `hay ${many(couples(w).length, 'pareja', 'parejas')} y no tienen casa propia`];
    case 'shelter2': return [3.5, 'se dormirá mejor que entre hojas'];
    case 'store2': return [3 + (w.stock.food > 200 ? 2 : 0) + soon / 2, `cabrá más comida, y ${cold}`];
    case 'well2': return [3 + ill, `con ropa limpia se enferma menos; ${ill ? sick : 'ahora no hay enfermos'}`];
    case 'garden2': return [4 + poor, `el huerto dará más; ${food}`];
    case 'cabin2': return [3, 'las tormentas no podrán con ella'];
    case 'workshop2': return [3.5, 'con hierro se trabaja mejor'];
    case 'infirmary2': return [3 + (w.stock.medicine < 4 ? 1.5 : 0), `quedan ${many(Math.floor(w.stock.medicine), 'medicina', 'medicinas')} y cundirán más`];
    case 'totem': return [2.5 + (low > n / 2 ? 1.5 : 0), `recordaría esto: ${worthy(w)?.text ?? 'lo vivido'}`];
    default: return [1, 'hace falta'];
  }
};
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export interface Option { id: string; name: string; why: string }
/** Lo que pide el mensaje sin contestar de quien mira la isla y se puede empezar, salvo lo que ya está elegido. */
const wished = (w: World, site: Site): Work[] => {
  const a = w.village.advice, p = w.village.project;
  if (!a || a.reply !== null || !settled(w)) return [];
  const asked = plain(a.text);
  return possible(w, site).filter(o => o.words.test(asked) && !(p && !p.started && p.id === o.id)).slice(0, 2);
};
/** Hay que elegir: porque toca, o porque el mensaje pide otra cosa y la elegida aún no se ha empezado. */
export const choosing = (w: World, site: Site): boolean => undecided(w) || wished(w, site).length > 0;
/** Deja para otro día las obras que solo están marcadas en el suelo, sin material ni nadie de camino. */
const setAside = (w: World, site: Site): void => {
  for (let i = w.buildings.length - 1; i >= 0; i--) {
    const b = w.buildings[i]!, o = workIn(b), left = Object.values(b.needs).reduce((a, n) => a + n, 0), whole = Object.values(o.cost).reduce((a, n) => a + n, 0);
    if (!inWork(b) || b.damaged || b.ruin || b.done > 0 || left < whole || (BASE.includes(b.kind) && b.level === 0)) continue;
    if (w.people.some(p => p.task?.target === i && (p.task.job === 'haul' || p.task.job === 'deliver' || p.task.job === 'build'))) continue;
    if (b.level > 0) { b.done = 1; b.needs = {}; }
    // Las tareas apuntan a los edificios por su orden: solo se quita el último.
    else if (i === w.buildings.length - 1) { const s = site.slots[b.slot]!; if (s.kind === 'lot') site.blocked.delete(s.tile); w.buildings.pop(); }
  }
};
/** Hasta tres obras para elegir, la más útil primero. Si el mensaje de quien mira la isla nombra una posible, siempre está. */
export const optionsFor = (w: World, site: Site): Option[] => {
  const list = possible(w, site).map(o => { const [value, why] = judge(w, o); return { o, value, why }; }).sort((a, b) => b.value - a.value || WORKS.indexOf(a.o) - WORKS.indexOf(b.o));
  const asked = w.village.advice ? plain(w.village.advice.text) : '', wish = asked ? list.filter(x => x.o.words.test(asked)).slice(0, 2) : [];
  // Si ya había una elegida, solo se puede cambiar por lo que se ha pedido.
  const p = undecided(w) ? null : w.village.project, ids = wished(w, site).map(o => o.id);
  if (p && ids.length) return [...list.filter(x => ids.includes(x.o.id)), ...list.filter(x => x.o.id === p.id)].map(({ o, why }) => ({ id: o.id, name: nameOf(w, o), why: o.id === p.id ? `es la que estaba elegida; ${why}` : why }));
  return [...wish, ...list.filter(x => !wish.includes(x))].slice(0, 3).map(({ o, why }) => ({ id: o.id, name: nameOf(w, o), why }));
};
const nameOf = (w: World, o: Work): string => o.id === 'totem' && w.buildings.some(b => b.kind === 'totem') ? 'otra figura del tótem' : o.id === 'house' && has(w, 'house') ? 'otra casa' : o.name;

/** Toca elegir: están las seis primeras y no hay nada elegido por empezar. */
export const undecided = (w: World): boolean => settled(w) && (!w.village.project || w.village.project.started);
/** Fija la próxima obra. Devuelve falso, sin tocar nada, si no toca o no se puede. */
export const choose = (w: World, site: Site, id: string, text: string, who: string, by: 'ai' | 'code'): boolean => {
  const o = workOf(id), asked = !!o && wished(w, site).includes(o);
  if (!o || !(undecided(w) || asked) || !possible(w, site).includes(o)) return false;
  if (asked) setAside(w, site);
  w.village.project = { id, name: nameOf(w, o), text, who, by, minute: w.minute, told: false, started: false };
  tell(w, who ? `${who} decide la próxima obra: ${w.village.project.name}.` : `La próxima obra será ${w.village.project.name}.`);
  return true;
};
const REASON = ['Es lo que más falta nos hace.', 'Ya veréis cómo se nota.', 'Entre todos lo levantamos pronto.', 'Llevo días pensándolo.', 'No lo dejemos para luego.'];
/** Elige el código: la más útil. Las simulaciones pueden poner otra manera. */
export const picker: { pick: (list: Option[], w: World) => Option | undefined } = { pick: list => list[0] };
export const chooseByCode = (w: World, site: Site, who: string): void => {
  const o = choosing(w, site) ? picker.pick(optionsFor(w, site), w) : undefined;
  if (o) choose(w, site, o.id, REASON[Math.floor(roll(w) * REASON.length)]!, who, 'code');
};
