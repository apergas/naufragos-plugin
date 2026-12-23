import { fbm, hash } from './rng.ts';

export type Terrain = 'sea' | 'shallow' | 'sand' | 'grass' | 'jungle' | 'rock' | 'stream';
export interface Point { x: number; y: number }
export interface Island { size: number; seed: number; tiles: Terrain[]; camp: Point; peak: Point; stream: Point[] }

export const SIZE = 32;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Shape = Pick<Island, 'size' | 'seed' | 'peak' | 'stream'>;

/** Cuánto se adentra un punto en la isla: negativo en el mar, 0 en la orilla. */
const inland = (s: Shape, x: number, y: number): number => {
  const a = (x / s.size - 0.5) * 2, b = (y / s.size - 0.5) * 2;
  const coast = 0.76 + (fbm(s.seed, a * 1.9 + 9, b * 1.9 + 9) - 0.5) * 0.75;
  return Math.min(coast - Math.hypot(a, b), (0.92 - Math.max(Math.abs(a), Math.abs(b))) * 2);
};

/** Cuánta montaña hay en un punto, de 0 a 1. */
export const mountainAt = (s: Shape, x: number, y: number): number => {
  const d = Math.hypot(x - s.peak.x, y - s.peak.y) / s.size;
  const rough = (fbm(s.seed + 7, x * 0.45, y * 0.45, 3) - 0.5) * 0.1;
  return Math.max(0, 1 - (d + rough) / 0.2);
};

/** Distancia en casillas al arroyo. */
export const streamDistance = (s: Shape, x: number, y: number): number => {
  let best = Infinity;
  for (let i = 1; i < s.stream.length; i++) {
    const a = s.stream[i - 1]!, b = s.stream[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
};

/** Altura en píxeles del dibujo: negativa bajo el agua, 0 en la orilla. */
export const heightAt = (s: Shape, x: number, y: number): number => {
  const land = inland(s, x, y);
  // Lejos de la isla el fondo cae en círculo, para que no se vea el borde del mapa.
  if (land <= 0) return land * 100 * (1 + 5 * smooth(0.62, 1, Math.hypot(x / s.size - 0.5, y / s.size - 0.5) * 2));
  const m = mountainAt(s, x, y);
  const hills = fbm(s.seed + 3, x * 0.16, y * 0.16, 2) * 14 * smooth(0.12, 0.5, land);
  const peak = Math.pow(m, 1.35) * 190 * (0.72 + 0.56 * fbm(s.seed + 5, x * 0.6, y * 0.6, 3)) * smooth(0, 0.2, land);
  return 0.6 + 9 * smooth(0.02, 0.3, land) + hills + peak;
};

const classify = (s: Shape, x: number, y: number): Terrain => {
  const land = inland(s, x, y);
  if (land < -0.14) return 'sea';
  if (land < 0) return 'shallow';
  if (mountainAt(s, x, y) > 0.16) return 'rock';
  if (streamDistance(s, x, y) < 0.5) return 'stream';
  if (land < 0.11) return 'sand';
  return fbm(s.seed + 11, x * 0.17, y * 0.17, 3) > 0.5 ? 'jungle' : 'grass';
};

export const terrainAt = (i: Island, x: number, y: number): Terrain =>
  x < 0 || y < 0 || x >= i.size || y >= i.size ? 'sea' : i.tiles[Math.floor(y) * i.size + Math.floor(x)]!;

const COST: Partial<Record<Terrain, number>> = { sand: 1, grass: 1, jungle: 1.4, stream: 3 };
export const walkable = (t: Terrain): boolean => COST[t] !== undefined;

export const makeIsland = (seed: number, size = SIZE): Island => {
  // La montaña queda al fondo y el campamento delante, para que nada lo tape.
  const peak = { x: size * (0.33 + hash(seed, 1) * 0.08), y: size * (0.33 + hash(seed, 2) * 0.08) };
  const shape: Shape = { size, seed, peak, stream: [] };
  // El arroyo baja hacia uno de los dos lados, serpenteando, hasta salir al mar.
  const side = hash(seed, 3) < 0.5 ? 1 : -1;
  const angle = Math.PI / 4 + side * (0.75 + hash(seed, 4) * 0.3);
  const stream: Point[] = [];
  for (let d = size * 0.09; d < size; d += 0.8) {
    const bend = Math.sin(d * 0.55 + hash(seed, 5) * 6) * 1.1;
    const p = { x: peak.x + Math.cos(angle) * d - Math.sin(angle) * bend, y: peak.y + Math.sin(angle) * d + Math.cos(angle) * bend };
    stream.push(p);
    if (inland(shape, p.x, p.y) < -0.03) break;
  }
  shape.stream = stream;
  const tiles = Array.from({ length: size * size }, (_, i) => classify(shape, i % size + 0.5, Math.floor(i / size) + 0.5));
  const island: Island = { ...shape, tiles, camp: { x: 0, y: 0 } };
  let best = -Infinity;
  for (let y = 3; y < size - 3; y++) for (let x = 3; x < size - 3; x++) {
    let room = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const t = terrainAt(island, x + dx, y + dy);
      room += t === 'grass' ? 1 : t === 'sand' ? 0.9 : t === 'jungle' ? 0.8 : -2;
    }
    const score = room - Math.hypot(x - size * 0.6, y - size * 0.6) * 1.2;
    if (score > best) { best = score; island.camp = { x, y }; }
  }
  // El claro del campamento: sin selva a menos de cuatro casillas.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    if (tiles[y * size + x] === 'jungle' && Math.hypot(x - island.camp.x, y - island.camp.y) < 4.3) tiles[y * size + x] = 'grass';
  return island;
};

/** Camino más corto entre dos casillas, con las dos incluidas. Vacío si no se llega. */
export const findPath = (island: Island, from: Point, to: Point, blocked: ReadonlySet<number> = new Set()): Point[] => {
  const n = island.size, id = (p: Point): number => p.y * n + p.x;
  const open = (x: number, y: number): boolean => walkable(terrainAt(island, x, y)) && !blocked.has(y * n + x);
  if (!open(to.x, to.y) || !walkable(terrainAt(island, from.x, from.y))) return [];
  const cost = new Map([[id(from), 0]]), came = new Map<number, number>();
  const queue: { k: number; f: number }[] = [{ k: id(from), f: 0 }];
  while (queue.length) {
    let i = 0;
    for (let j = 1; j < queue.length; j++) if (queue[j]!.f < queue[i]!.f) i = j;
    const { k } = queue.splice(i, 1)[0]!;
    if (k === id(to)) {
      const path = [k];
      while (came.has(path[0]!)) path.unshift(came.get(path[0]!)!);
      return path.map(p => ({ x: p % n, y: Math.floor(p / n) }));
    }
    const x = k % n, y = Math.floor(k / n);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || !open(x + dx, y + dy)) continue;
      if (dx && dy && (!open(x + dx, y) || !open(x, y + dy))) continue;
      const next = (y + dy) * n + x + dx;
      const c = cost.get(k)! + COST[terrainAt(island, x + dx, y + dy)]! * Math.hypot(dx, dy);
      if (c >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, c); came.set(next, k);
      queue.push({ k: next, f: c + Math.hypot(x + dx - to.x, y + dy - to.y) });
    }
  }
  return [];
};
