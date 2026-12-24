import { mountainAt, streamDistance, terrainAt, walkable } from './island.ts';
import type { Island, Point } from './island.ts';
import { hash } from './rng.ts';
import type { BuildingKind } from './world.ts';

export type PlantKind = 'palm' | 'tree' | 'fig' | 'bush' | 'fern' | 'boulder' | 'log' | 'reeds';
export interface Plant { kind: PlantKind; x: number; y: number; variant: number; phase: number; /** Índice del recurso que da, o null si solo adorna. */ source: number | null }
export type SourceKind = 'tree' | 'berries' | 'rock' | 'fish' | 'herbs' | 'fibre' | 'stream';
/** Un sitio de recursos: dónde está, dónde se pone quien trabaja y cuánto da cuando está lleno. */
export interface SourceSite { kind: SourceKind; x: number; y: number; stand: Point; full: number }
export interface Slot { /** Un solar vale para cualquiera de las que van en solar. */ kind: BuildingKind | 'lot'; x: number; y: number; /** Casilla que ocupa. */ tile: number; /** Dónde se ponen los que trabajan en ella. */ stands: Point[] }
/** Todo lo que se deduce de la isla y no cambia: no se guarda. */
export interface Site {
  island: Island; slots: Slot[]; plants: Plant[]; sources: SourceSite[]; blocked: Set<number>; fire: Point;
  /** Donde se deja y se coge lo común. */ drop: Point; beds: Point[]; /** Tumbas, en la pradera. */ graves: Point[]; /** Junto a cada cama, para quien cuida. */ bedside: Point[]; seats: Point[]; watch: Point; lookout: Point; lookFace: number; landing: Point[]; wreck: Point;
  wear(x: number, y: number): number;
}

export const FULL: Record<SourceKind, number> = { tree: 8, berries: 4, rock: 30, fish: 12, herbs: 3, fibre: 5, stream: 1 };
/** Dónde va cada construcción, en casillas respecto a la hoguera. Las tres primeras de la lista son las más usadas. */
const CAMP: [BuildingKind, number, number][] = [
  ['store', -1, -3], ['cabin', -3, -1], ['workshop', -3, -4], ['infirmary', 2, -4], ['shelter', -3, 2], ['well', 3, -1],
  ['garden', 1, 4], ['rack', 3, 2], ['torch', -1, 2], ['torch', 2, 0], ['torch', 0, -2],
];
/** Solares que se usan como mucho. */
export const LOTS = 4;
/** Casillas entre un solar y lo que tiene al lado: lo que se busca y lo mínimo. */
const ROOMY = [3, 2] as const;
/** Todos los solares, y con aire alrededor. */
export const spacious = (site: Site): boolean => {
  const lots = site.slots.filter(s => s.kind === 'lot');
  return lots.length === LOTS && lots.every(a => site.slots.every(b => a === b || (b.kind !== 'lot' && !HOUSES.includes(b.kind)) || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= ROOMY[0]));
};
const HOUSES: readonly BuildingKind[] = ['store', 'cabin', 'workshop', 'infirmary', 'shelter', 'garden'];
const GIVES: Partial<Record<PlantKind, SourceKind>> = { tree: 'tree', fig: 'tree', bush: 'berries', boulder: 'rock', palm: 'fibre', reeds: 'fibre', fern: 'herbs' };

export const makeSite = (island: Island): Site => {
  const n = island.size, c = island.camp, id = (x: number, y: number): number => y * n + x, fire = { x: c.x + 0.5, y: c.y + 0.5 };
  const at = (x: number, y: number) => terrainAt(island, x, y);
  const tiles = island.tiles.map((t, i) => ({ t, x: i % n, y: Math.floor(i / n) }));
  const blocked = new Set([id(c.x, c.y)]);
  const open = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < n && y < n && walkable(at(x, y)) && !blocked.has(id(x, y));
  /** Casillas a las que se llega desde la hoguera. */
  const flood = (): Set<number> => {
    const seen = new Set<number>(), todo: Point[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(c.x + dx, c.y + dy) && !todo.length) { todo.push({ x: c.x + dx, y: c.y + dy }); seen.add(id(c.x + dx, c.y + dy)); }
    while (todo.length) {
      const p = todo.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (open(p.x + dx, p.y + dy) && !seen.has(id(p.x + dx, p.y + dy))) { seen.add(id(p.x + dx, p.y + dy)); todo.push({ x: p.x + dx, y: p.y + dy }); }
    }
    return seen;
  };
  let reach = flood();
  const can = (x: number, y: number): boolean => reach.has(id(Math.floor(x), Math.floor(y)));
  const near = (t: string, x: number, y: number): Point | undefined => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => ({ x: x + a!, y: y + b! })).find(p => at(p.x, p.y) === t);
  const away = (p: Point): number => Math.hypot(p.x - c.x, p.y - c.y);

  const placed: { kind: BuildingKind; x: number; y: number; tile: Point }[] = [{ kind: 'fire', ...fire, tile: c }];
  const place = (kind: BuildingKind, tile: Point, x = tile.x + 0.5, y = tile.y + 0.5): void => { placed.push({ kind, x, y, tile }); if (kind !== 'torch' && kind !== 'signal') blocked.add(id(tile.x, tile.y)); };
  for (const [kind, dx, dy] of CAMP) {
    const want = { x: c.x + dx, y: c.y + dy }, fits = (x: number, y: number): boolean => open(x, y) && at(x, y) !== 'stream';
    if (fits(want.x, want.y)) { place(kind, want); continue; }
    const big = HOUSES.includes(kind) ? 2 : 1;
    const spot = tiles.filter(p => fits(p.x, p.y) && can(p.x, p.y) && away(p) >= (big === 2 ? 2.5 : 1.5) && placed.every(b => Math.max(Math.abs(b.tile.x - p.x), Math.abs(b.tile.y - p.y)) >= big))
      .sort((a, b) => Math.hypot(a.x - want.x, a.y - want.y) - Math.hypot(b.x - want.x, b.y - want.y))[0];
    if (spot) place(kind, spot);
  }
  reach = flood();
  const shore = tiles.filter(p => p.t === 'sand' && near('shallow', p.x, p.y) && can(p.x, p.y));
  // El faro va en la punta de la derecha; la barca, la señal y los restos del barco, en la playa de delante.
  const cape = shore.toSorted((a, b) => (b.x - b.y) - (a.x - a.y))[0] ?? c;
  place('lighthouse', cape, cape.x + 0.3, cape.y + 0.5);
  const front = shore.filter(p => at(p.x, p.y + 1) === 'shallow' && open(p.x, p.y)), slipTo = (p: Point): number => Math.hypot(p.x - c.x + 2, p.y - c.y - 6);
  const slip = front.toSorted((a, b) => slipTo(a) - slipTo(b))[0] ?? shore.find(p => open(p.x, p.y)) ?? c;
  place('boat', slip, slip.x + 0.5, slip.y + 0.6);
  reach = flood();
  const sands = tiles.filter(p => p.t === 'sand' && can(p.x, p.y) && at(p.x + 1, p.y) === 'sand' && away(p) < 12).sort((a, b) => (b.x + b.y) - (a.x + a.y) || a.x - b.x);
  const sign = sands.find(p => Math.hypot(p.x - slip.x, p.y - slip.y) > 3) ?? sands[0] ?? slip;
  place('signal', sign, sign.x + 0.9, sign.y + 0.5);
  const landings = shore.filter(p => can(p.x, p.y) && Math.hypot(p.x - sign.x, p.y - sign.y) > 2 && Math.hypot(p.x - slip.x, p.y - slip.y) > 2).sort((a, b) => Math.abs(away(a) - 7) - Math.abs(away(b) - 7) || (b.x + b.y) - (a.x + a.y));
  const beach = landings[0] ?? sign, wet = near('shallow', beach.x, beach.y) ?? beach;
  const landing = tiles.filter(p => can(p.x, p.y) && p.t !== 'stream').sort((a, b) => Math.hypot(a.x - beach.x, a.y - beach.y) - Math.hypot(b.x - beach.x, b.y - beach.y)).slice(0, 6).map(p => ({ x: p.x + 0.5, y: p.y + 0.5 }));

  const slots: Slot[] = placed.map(({ kind, x, y, tile }) => ({
    kind, x, y, tile: id(tile.x, tile.y), stands: ([[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const).map(([dx, dy]) => ({ x: tile.x + dx + 0.5, y: tile.y + dy + 0.5 })).filter(p => can(p.x, p.y) && at(p.x, p.y) !== 'stream').slice(0, 3),
  }));
  const store = slots.find(s => s.kind === 'store')!, drop = store.stands[0]!;

  const spread = <T extends Point>(list: T[], count: number, gap: number): T[] => {
    const out: T[] = [];
    for (const p of list) if (out.length < count && out.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= gap)) out.push(p);
    return out;
  };
  const sources: SourceSite[] = [];
  const mid = (p: Point): Point => ({ x: p.x + 0.5, y: p.y + 0.5 });
  const close = (a: Point, b: Point): number => away(a) - away(b);
  const banks = shore.filter(p => can(p.x, p.y)).sort(close);
  for (const p of spread(banks, 6, 3)) sources.push({ kind: 'fish', ...mid(near('shallow', p.x, p.y)!), stand: mid(p), full: FULL.fish });
  for (const p of spread(tiles.filter(p => p.t !== 'stream' && can(p.x, p.y) && near('stream', p.x, p.y)).sort(close), 3, 2)) sources.push({ kind: 'stream', ...mid(near('stream', p.x, p.y)!), stand: mid(p), full: FULL.stream });

  // Sendas gastadas: de la hoguera a las construcciones, la orilla, el arroyo y la entrada de la selva.
  const edge = spread(tiles.filter(p => p.t === 'grass' && near('jungle', p.x, p.y) && can(p.x, p.y)).sort(close), 8, 2).map(mid);
  const ends = [...slots.filter(s => s.kind !== 'torch' && s.stands[0]).map(s => s.stands[0]!), ...sources.slice(0, 8).map(s => s.stand), ...edge];
  const wear = lanes(island, reach, fire, ends);

  const plants: Plant[] = [], built = slots.map(s => ({ x: s.x, y: s.y }));
  /** Quien trabaja se pone a un paso, del lado del campamento. */
  const standBy = (x: number, y: number): Point | null => {
    const toward = Math.atan2(fire.y - y, fire.x - x);
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, Math.PI]) { const p = { x: x + Math.cos(toward + turn) * 0.62, y: y + Math.sin(toward + turn) * 0.62 }; if (can(p.x, p.y) && at(p.x, p.y) !== 'stream') return p; }
    return null;
  };
  const put = (kind: PlantKind, x: number, y: number, k: number): void => {
    const gives = GIVES[kind], stand = gives ? standBy(x, y) : null;
    plants.push({ kind, x, y, variant: Math.floor(hash(island.seed + 60, k) * 4), phase: hash(island.seed + 61, k) * 6, source: gives && stand ? sources.length : null });
    if (gives && stand) sources.push({ kind: gives, x, y, stand, full: FULL[gives] });
  };
  const taken = (x: number, y: number, space: number): boolean => built.some(b => Math.hypot(b.x - x, b.y - y) < space) || ends.some(s => Math.hypot(s.x - x, s.y - y) < 0.55) || wear(x, y) > 0.45;
  for (const { t, x, y } of tiles) for (let k = 0; k < 4; k++) {
    const key = id(x, y) * 4 + k, h = hash(island.seed + 40, key), px = x + 0.1 + hash(island.seed + 41, key) * 0.8, py = y + 0.1 + hash(island.seed + 42, key) * 0.8;
    const water = streamDistance(island, px, py), far = Math.hypot(px - c.x, py - c.y), rock = mountainAt(island, px, py);
    if (t === 'stream' || t === 'sea' || t === 'shallow') continue;
    if (water < 0.75) { if (water > 0.45 && rock < 0.05 && h < 0.2) put('reeds', px, py, key); continue; }
    if (taken(px, py, t === 'jungle' ? 1.9 : 1.3)) continue;
    // Delante del campamento no hay árboles altos que lo tapen.
    const covers = px + py > c.x + c.y + 1 && Math.abs((px - py) - (c.x - c.y)) < 8 && far < 9;
    if (t === 'jungle' && rock < 0.12) {
      if (k < 2) { if (h < 0.78 && !covers) put(h < 0.17 ? 'fig' : h < 0.33 ? 'palm' : 'tree', px, py, key); }
      else if (h < 0.5) put(h < 0.3 ? 'fern' : 'bush', px, py, key);
    } else if (t === 'grass') {
      if (k === 0 && h < 0.1 && far > 5.5 && !covers) put(h < 0.04 ? 'palm' : 'tree', px, py, key);
      else if (k === 1 && h < 0.16) put(h < 0.06 ? 'fern' : 'bush', px, py, key);
      else if (k === 2 && h < 0.03) put('boulder', px, py, key);
    } else if (t === 'sand') {
      const inner = near('grass', x, y) ?? near('jungle', x, y);
      if (k === 0 && inner && h < 0.42 && !covers) put('palm', px, py, key);
      else if (k === 1 && h < 0.05) put('log', px, py, key);
      else if (k === 2 && h < 0.06) put('boulder', px, py, key);
      else if (k === 3 && inner && h < 0.12) put('bush', px, py, key);
    } else if (t === 'rock') {
      // Al pie de la montaña, junto a donde se puede pisar, hay rocas que picar.
      const foot = [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, b]) => can(x + a!, y + b!));
      if (k === 0 && foot) { const q = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([a, b]) => can(x + a!, y + b!))!; put('boulder', x + 0.5 + q[0]! * 0.42, y + 0.5 + q[1]! * 0.42, key); }
      else if (rock < 0.5 && h < 0.13) put(rock < 0.3 && h < 0.05 ? 'bush' : 'boulder', px, py, key);
    }
  }
  const around = (r: number, a: number): Point => ({ x: fire.x + Math.cos(a) * r, y: fire.y + Math.sin(a) * r });
  const tower = slots.find(s => s.kind === 'lighthouse')!, seaward = near('shallow', cape.x, cape.y) ?? cape, lookout = tower.stands[0] ?? mid(beach);
  // Las camas quedan delante del refugio y de la hoguera, a la vista; si ahí no se puede, en el hueco libre más cercano.
  const beds: Point[] = [], dry = (p: Point): boolean => can(p.x, p.y) && at(p.x, p.y) !== 'stream';
  for (const [dx, dy] of [[-1.6, 0.9], [-1.75, 2.3], [-0.75, 3.3], [-0.3, 1.9], [1.25, 2.4], [2.9, 0.75], [-3.1, 0.6], [2.2, 3.1], [-2.2, -1.4], [1.9, -1.6], [-2.6, 3.7], [0.6, 3.6]] as const) {
    const want = { x: fire.x + dx, y: fire.y + dy }, free = (p: Point): boolean => dry(p) && beds.every(b => Math.hypot(b.x - p.x, b.y - p.y) > 1.2);
    beds.push(free(want) ? want : tiles.map(mid).filter(p => free(p) && Math.hypot(p.x - fire.x, p.y - fire.y) > 1.5).sort((a, b) => Math.hypot(a.x - want.x, a.y - want.y) - Math.hypot(b.x - want.x, b.y - want.y))[0] ?? want);
  }
  const yard = tiles.filter(p => p.t === 'grass' && can(p.x, p.y)).map(mid).filter(p => Math.hypot(p.x - fire.x, p.y - fire.y) > 4 && wear(p.x, p.y) < 0.3 && plants.every(q => Math.hypot(q.x - p.x, q.y - p.y) > 0.6) && slots.every(q => Math.hypot(q.x - p.x, q.y - p.y) > 1.4)).sort((a, b) => Math.hypot(a.x - fire.x, a.y - fire.y) - Math.hypot(b.x - fire.x, b.y - fire.y));
  // Todas juntas: la más cercana a la hoguera que tenga sitio alrededor, y las siguientes a su lado.
  const heart = yard.find(p => yard.filter(q => Math.hypot(q.x - p.x, q.y - p.y) < 2.6).length >= 9) ?? yard[0] ?? fire, graves = yard.toSorted((a, b) => Math.hypot(a.x - heart.x, a.y - heart.y) - Math.hypot(b.x - heart.x, b.y - heart.y)).slice(0, 12);
  const bedside = beds.map(b => ([[0.55, 0.25], [-0.55, 0.25], [0, 0.6], [0, -0.6]] as const).map(([x, y]) => ({ x: b.x + x, y: b.y + y })).find(dry) ?? b);
  // Lo nuevo va al final: si se pusiera antes, cambiarían los recursos y las islas guardadas no se podrían abrir.
  const off = (list: readonly Point[], x: number, y: number, r: number): boolean => list.every(q => Math.hypot(q.x - x, q.y - y) >= r);
  const add = (kind: Slot['kind'], p: Point, x = p.x + 0.5, y = p.y + 0.5): void => { slots.push({ kind, x, y, tile: id(p.x, p.y), stands: ([[0, 1], [1, 0], [-1, 0], [0, -1]] as const).map(([a, b]) => ({ x: p.x + a + 0.5, y: p.y + b + 0.5 })).filter(q => can(q.x, q.y) && at(q.x, q.y) !== 'stream') }); };
  const wade = shore.filter(p => at(p.x, p.y + 1) === 'shallow' && can(p.x, p.y) && off(slots, p.x + 0.5, p.y + 0.5, 2) && off(landing, p.x + 0.5, p.y + 0.5, 1)).sort((a, b) => slipTo(a) - slipTo(b))[0];
  if (wade) add('pier', wade, wade.x + 0.5, wade.y + 0.9);
  const trunks = plants.filter(p => p.source !== null || ['palm', 'tree', 'fig', 'boulder'].includes(p.kind));
  const mark = tiles.filter(p => p.t === 'grass' && can(p.x, p.y) && away(p) >= 2 && away(p) < 9 && [[0.5, 0.5, 1.2], [0.5, 0.5, 0.8]].some(([x, y, r]) => off(slots, p.x + x!, p.y + y!, r!)) && off(beds, p.x + 0.5, p.y + 0.5, 0.8) && off(graves, p.x + 0.5, p.y + 0.5, 0.9) && off(trunks, p.x + 0.5, p.y + 0.5, 0.7)).sort((a, b) => wear(a.x + 0.5, a.y + 0.5) - wear(b.x + 0.5, b.y + 0.5) > 0.4 ? 1 : wear(b.x + 0.5, b.y + 0.5) - wear(a.x + 0.5, a.y + 0.5) > 0.4 ? -1 : close(a, b))[0];
  if (mark) add('totem', mark);
  // Solares: con las ocho casillas de alrededor libres, así ninguno deja un sitio sin camino.
  const yards = tiles.filter(p => (p.t === 'grass' || p.t === 'sand') && can(p.x, p.y) && away(p) >= 2.5 && away(p) <= 12
    && [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].every(([a, b]) => can(p.x + a!, p.y + b!) && at(p.x + a!, p.y + b!) !== 'stream')
    && off(slots, p.x + 0.5, p.y + 0.5, 1.9) && off([...beds, ...landing], p.x + 0.5, p.y + 0.5, 1.1) && off(graves, p.x + 0.5, p.y + 0.5, 1.2) && off(sources.map(s => s.stand), p.x + 0.5, p.y + 0.5, 0.9) && off(trunks, p.x + 0.5, p.y + 0.5, 0.95)).sort(close);
  // Primero, los que quedan con aire entre ellos y con las casas; si no bastan, los más justos.
  let lots = 0;
  for (const gap of ROOMY) for (const p of yards) if (lots < LOTS && slots.every(s => (s.kind !== 'lot' && !HOUSES.includes(s.kind as BuildingKind)) || Math.max(Math.abs(s.x - 0.5 - p.x), Math.abs(s.y - 0.5 - p.y)) >= gap)) { add('lot', p); lots++; }
  return {
    beds, bedside, graves, island, slots, plants, sources, blocked, wear, fire, drop, landing, wreck: { x: (beach.x + wet.x) / 2 + 0.5, y: (beach.y + wet.y) / 2 + 0.5 },
    seats: [...Array.from({ length: 8 }, (_, i) => around(1.12, i / 8 * Math.PI * 2 + 0.2)), ...Array.from({ length: 16 }, (_, i) => around(1.75, i / 16 * Math.PI * 2 + 0.6)).filter(dry)].slice(0, 12),
    watch: around(1.25, -0.5), lookout, lookFace: Math.atan2(seaward.x + 0.5 - lookout.x, seaward.y + 0.5 - lookout.y),
  };
};

/** Cuánto se ha gastado el suelo en cada punto, de 0 a algo más de 1. */
const lanes = (island: Island, reach: Set<number>, fire: Point, ends: Point[]): Site['wear'] => {
  const n = island.size, fine = 4, m = n * fine, worn = new Float32Array(m * m), steps = new Map<number, number>();
  // Un solo recorrido en anchura desde la hoguera da el camino a todas partes.
  const start = Math.floor(fire.y) * n + Math.floor(fire.x), queue = [start];
  steps.set(start, start);
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i]!, x = k % n, y = Math.floor(k / n);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const q = (y + dy) * n + x + dx;
      if (steps.has(q) || !reach.has(q) || (dx && dy && (!reach.has(y * n + x + dx) || !reach.has((y + dy) * n + x)))) continue;
      steps.set(q, k); queue.push(q);
    }
  }
  for (const end of ends) {
    let k = Math.floor(end.y) * n + Math.floor(end.x);
    while (steps.has(k) && steps.get(k) !== k) {
      const b = steps.get(k)!, ax = k % n, ay = Math.floor(k / n), bx = b % n, by = Math.floor(b / n);
      for (let j = 0; j <= 6; j++) {
        const x = (ax + (bx - ax) * j / 6 + 0.5) * fine, y = (ay + (by - ay) * j / 6 + 0.5) * fine;
        for (let v = Math.floor(y - 2); v <= y + 2; v++) for (let u = Math.floor(x - 2); u <= x + 2; u++) {
          if (u < 0 || v < 0 || u >= m || v >= m) continue;
          const d = 1.15 - Math.hypot(u + 0.5 - x, v + 0.5 - y) / 1.9;
          if (d > worn[v * m + u]!) worn[v * m + u] = d;
        }
      }
      k = b;
    }
  }
  return (x, y) => {
    const u = Math.min(m - 1.01, Math.max(0, x * fine - 0.5)), v = Math.min(m - 1.01, Math.max(0, y * fine - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * m + i;
    const lane = (worn[k]! * (1 - a) + worn[k + 1]! * a) * (1 - b) + (worn[k + m]! * (1 - a) + (worn[k + m + 1] ?? 0) * a) * b;
    return Math.max(lane, 1.5 - Math.hypot(x - fire.x, y - fire.y) / 1.9);
  };
};
