import { DAY } from './clock.ts';
import type { Season } from './clock.ts';
import type { Site, SourceKind } from './site.ts';
import type { Weather } from './weather.ts';
import { built, room } from './world.ts';
import type { Stock, World } from './world.ts';

/** Qué da cada recurso y cuántos días tarda en volver cuando se agota. */
export const YIELD: Record<SourceKind, { stock: Stock; days: number }> = {
  tree: { stock: 'wood', days: 12 }, berries: { stock: 'food', days: 7 }, rock: { stock: 'stone', days: 25 },
  fish: { stock: 'food', days: 0 }, herbs: { stock: 'medicine', days: 8 }, fibre: { stock: 'fibre', days: 6 }, stream: { stock: 'water', days: 0 },
};
/** Peces que llegan a cada banco al día. */
export const fishADay = (season: Season): number => season === 'winter' ? 1 : 4;
/** Leña que gasta la hoguera al día. */
export const fuel = (season: Season): number => season === 'winter' ? 16 : season === 'autumn' ? 12 : 9;
/** Parte de la comida guardada que se estropea al día. */
export const SPOIL = { bare: 0.05, rack: 0.01 };

/** Lo que da el corral al día. */
export const EGGS = 3;

/** Saca de un recurso lo que se pueda. Al agotarse, apunta cuándo vuelve. */
export const take = (w: World, site: Site, index: number, amount: number): number => {
  const s = w.sources[index]!, kind = site.sources[index]!.kind;
  if (kind === 'stream') return amount;
  const got = Math.min(amount, Math.floor(s.left));
  s.left -= got;
  if (s.left < 1 && kind !== 'fish') { s.left = 0; s.back = w.minute + YIELD[kind].days * DAY; }
  return got;
};

export const isWet = (weather: Weather): boolean => weather === 'rain' || weather === 'storm';

/** Lo que vuelve a crecer y lo que se gasta solo. Se llama cada minuto y trabaja una vez por hora. */
export const nature = (w: World, site: Site, season: Season): void => {
  if (w.minute % 60) return;
  w.sources.forEach((s, i) => {
    const { kind, full } = site.sources[i]!;
    if (kind === 'fish') s.left = Math.min(full, s.left + fishADay(season) / 24);
    // En invierno no hay bayas: las que quedan se caen y las que tocaban esperan a la primavera.
    else if (kind === 'berries' && season === 'winter' && s.left > 0) { s.left = 0; s.back = w.minute; }
    else if (s.back && s.back <= w.minute && !(kind === 'berries' && season === 'winter')) { s.left = full; s.back = 0; }
  });
  if (w.burning) { w.stock.wood = Math.max(0, w.stock.wood - fuel(season) / 24); if (w.stock.wood <= 0) w.burning = false; }
  else if (w.stock.wood > 2 && w.buildings.some(b => b.kind === 'fire' && b.level >= 1)) w.burning = true;
  const dry = built(w, 'rack');
  // Las gallinas ponen todo el año.
  if (built(w, 'pen')) w.stock.food += EGGS / 24;
  w.stock.food = Math.max(0, w.stock.food * (1 - (dry ? SPOIL.rack : SPOIL.bare) / 24));
  for (const k of ['food', 'water', 'wood', 'stone', 'fibre', 'medicine'] as const) w.stock[k] = Math.min(w.stock[k], room(w));
};
