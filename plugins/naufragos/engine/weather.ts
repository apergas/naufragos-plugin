import { hash } from './rng.ts';
import { momentAt } from './clock.ts';
import type { Season } from './clock.ts';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';
export const WEATHERS: readonly Weather[] = ['clear', 'cloudy', 'rain', 'storm', 'fog'];
/** Cada tramo de clima dura seis horas de la isla. */
export const SPELL = 6 * 60;

const ODDS: Record<Season, readonly number[]> = {
  spring: [50, 22, 19, 4, 5],
  summer: [66, 17, 8, 7, 2],
  autumn: [36, 25, 22, 9, 8],
  winter: [40, 26, 18, 7, 9],
};

export const weatherAt = (seed: number, minutes: number): Weather => {
  let r = hash(seed + 77, Math.floor(minutes / SPELL)) * 100;
  const odds = ODDS[momentAt(minutes).season];
  for (let i = 0; i < odds.length; i++) if ((r -= odds[i]!) < 0) return WEATHERS[i]!;
  return 'clear';
};
