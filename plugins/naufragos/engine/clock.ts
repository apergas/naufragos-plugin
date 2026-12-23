export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export interface Moment { day: number; hour: number; season: Season; year: number; light: number }

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const DAY = 24 * 60;
export const SEASON_DAYS = 15;
export const YEAR_DAYS = SEASON_DAYS * 4;
/** Minutos de la isla que pasan en un segundo real: un día son 6 minutos reales. */
export const MINUTES_PER_SECOND = 4;
/** Minutos de la isla que hacen falta para leer una frase. Dependen del ritmo: si cambia, cambian. */
export const reading = (text: string): number => 20 + Math.floor(text.length / 3);

const ramp = (a: number, b: number, x: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));

/** Luz del cielo, de 0 (noche cerrada) a 1 (pleno día). */
export const lightAt = (hour: number): number => Math.min(ramp(5, 7.5, hour), 1 - ramp(18.5, 21, hour));

/** El momento de la isla, contando minutos desde el principio. El primer día es el 1. */
export const momentAt = (minutes: number): Moment => {
  const index = Math.floor(minutes / DAY), hour = (minutes - index * DAY) / 60;
  return {
    day: index + 1, hour, light: lightAt(hour),
    season: SEASONS[Math.floor(index / SEASON_DAYS) % 4]!,
    year: Math.floor(index / YEAR_DAYS) + 1,
  };
};
