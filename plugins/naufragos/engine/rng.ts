/** Azar con semilla. Nada del motor usa Math.random. */
export type Rng = () => number;

const mix = (h: number): number => {
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 13), 0x3335b369);
  return (h ^ (h >>> 16)) >>> 0;
};

/** Número en [0, 1) que solo depende de la semilla y de los enteros que recibe. */
export const hash = (seed: number, ...n: number[]): number => {
  let h = mix(seed + 0x9e3779b9);
  for (const k of n) h = mix(h ^ (k | 0) + 0x9e3779b9);
  return h / 4294967296;
};

export const rng = (seed: number): Rng => {
  let i = 0;
  return () => hash(seed, i++);
};

const fade = (t: number): number => t * t * (3 - 2 * t);

/** Ruido suave en [0, 1]. */
export const noise = (seed: number, x: number, y: number): number => {
  const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j);
  const a = hash(seed, i, j), b = hash(seed, i + 1, j), c = hash(seed, i, j + 1), d = hash(seed, i + 1, j + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
};

/** Suma de ruidos cada vez más finos, en [0, 1]. */
export const fbm = (seed: number, x: number, y: number, octaves = 4): number => {
  let sum = 0, size = 0.5, total = 0;
  for (let k = 0; k < octaves; k++) {
    sum += noise(seed + k * 101, x, y) * size;
    total += size;
    size /= 2; x *= 2; y *= 2;
  }
  return sum / total;
};
