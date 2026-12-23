import { hash } from './rng.ts';

export type Trait = 'prudent' | 'impulsive' | 'generous' | 'selfish' | 'bossy' | 'joker' | 'fearful' | 'curious' | 'stubborn' | 'calm' | 'proud' | 'caring';
export const TRAITS: readonly Trait[] = ['prudent', 'impulsive', 'generous', 'selfish', 'bossy', 'joker', 'fearful', 'curious', 'stubborn', 'calm', 'proud', 'caring'];
/** Lo que se hereda del aspecto. `skin` va de 0 (clara) a 1 (oscura); lo demás son índices de listas del visor. */
export interface Genes { skin: number; hair: number; cut: number; top: number }
/** Lo que se sabe de alguien al crearlo. `mark` es un número propio del que salen su secreto y su voz. */
export interface Self { id: string; woman: boolean; traits: Trait[]; mark: number }
export interface Nature { traits: Trait[]; words: string; secret: string; voice: string }

const WORD: Record<Trait, [string, string]> = {
  prudent: ['prudente', 'prudente'], impulsive: ['impulsivo', 'impulsiva'], generous: ['generoso', 'generosa'], selfish: ['algo egoísta', 'algo egoísta'], bossy: ['mandón', 'mandona'], joker: ['bromista', 'bromista'],
  fearful: ['miedoso', 'miedosa'], curious: ['curioso', 'curiosa'], stubborn: ['terco', 'terca'], calm: ['tranquilo', 'tranquila'], proud: ['orgulloso', 'orgullosa'], caring: ['cuidador', 'cuidadora'],
};
const VOICE: Record<Trait, string> = {
  prudent: 'Piensa antes de hablar y avisa de lo que puede salir mal.', impulsive: 'Habla deprisa y con exclamaciones.', generous: 'Ofrece ayuda antes de que se la pidan.', selfish: 'Pregunta siempre qué gana.', bossy: 'Da órdenes cortas.', joker: 'Hace un chiste de todo.',
  fearful: 'Duda y pregunta si es seguro.', curious: 'Hace muchas preguntas.', stubborn: 'Repite lo suyo hasta que le dan la razón.', calm: 'Pocas palabras y sin prisa.', proud: 'Presume un poco de todo lo que hace.', caring: 'Pregunta a los demás cómo están.',
};
/** Secretos de quienes llegan después. Se leen tras «cuenta que». */
const SECRETS = [
  'huye de unas deudas', 'no sabe leer', 'tuvo un barco y lo perdió jugando', 'dejó a su hermano en el puerto', 'viajaba con un nombre falso', 'fue cocinero de un ministro y lo echaron', 'tiene miedo a la oscuridad', 'robó el abrigo que lleva',
  'escribía cartas a alguien que nunca contestó', 'se subió al barco equivocado', 'ganó un premio y no se lo dijo a nadie', 'prometió volver y no quiere', 'cantaba en un teatro', 'no ha visto nunca la nieve', 'sabe dónde se hundió otro barco', 'se escapó de su propia boda',
];
const CHILD_SECRETS = ['tiene un cangrejo escondido', 'sabe subir al faro por fuera', 'habla con las gaviotas', 'guarda una botella con un mapa', 'quiere ver qué hay detrás del mar', 'enterró un tesoro y no se acuerda de dónde'];

/** Los seis primeros, tal como llegan. */
export interface First extends Self { name: string; age: number; genes: Genes; words: string; secret: string; voice: string }
const first = (id: string, name: string, woman: boolean, age: number, traits: Trait[], genes: Genes, words: string, secret: string, voice: string): First => ({ id, name, woman, age, traits, genes, words, secret, voice, mark: 0 });
export const FIRST: readonly First[] = [
  first('marta', 'Marta', true, 41, ['bossy', 'prudent', 'proud'], { skin: 0.2, hair: 2, cut: 3, top: 0 }, 'mandona, prudente y orgullosa', 'Decidió zarpar aunque avisaban de tormenta.', 'Da órdenes cortas. Casi nunca dice gracias.'),
  first('leo', 'Leo', false, 29, ['joker', 'fearful', 'selfish'], { skin: 0.35, hair: 1, cut: 2, top: 1 }, 'bromista, miedoso y algo egoísta', 'Esconde una lata de melocotones.', 'Bromea cuando tiene miedo. Habla de comida.'),
  first('iris', 'Iris', true, 34, ['caring', 'calm', 'stubborn'], { skin: 0.65, hair: 0, cut: 1, top: 2 }, 'cuidadora, tranquila y terca', 'No terminó la carrera de medicina.', 'Amable y precisa. Pregunta por la salud.'),
  first('bruno', 'Bruno', false, 63, ['proud', 'stubborn', 'generous'], { skin: 0.25, hair: 1, cut: 4, top: 3 }, 'orgulloso, terco y generoso', 'Ve cada vez peor y no lo cuenta.', 'Viejo marino, seco. Compara todo con el mar.'),
  first('noa', 'Noa', true, 19, ['curious', 'impulsive', 'generous'], { skin: 0.1, hair: 3, cut: 0, top: 4 }, 'curiosa, impulsiva y generosa', 'Subió al barco escapando de su casa.', 'Joven, entusiasta, con preguntas y exclamaciones.'),
  first('teo', 'Teo', false, 38, ['calm', 'caring', 'prudent'], { skin: 0.8, hair: 0, cut: 5, top: 5 }, 'tranquilo, cuidador y prudente', 'Sabe hacer un barco y no quiere irse.', 'Muy pocas palabras. A veces solo una.'),
];
export const firstOf = (id: string): First | undefined => FIRST.find(f => f.id === id);
export const natureOf = (p: Self & { parents?: string[] }): Nature => {
  const known = firstOf(p.id);
  if (known) return known;
  const [a, b, c] = p.traits.map(t => WORD[t][p.woman ? 1 : 0]), list = p.parents?.length ? CHILD_SECRETS : SECRETS;
  return { traits: p.traits, words: c ? `${a}, ${b} y ${c}` : `${a} y ${b}`, secret: `${list[p.mark % list.length]!.replace(/^./, x => x.toUpperCase())}.`, voice: VOICE[p.traits[0]!] };
};

export const NAMES: { woman: readonly string[]; man: readonly string[] } = {
  woman: ['Alma', 'Berta', 'Carla', 'Dora', 'Elsa', 'Flora', 'Greta', 'Jana', 'Lara', 'Mina', 'Nadia', 'Olga', 'Paula', 'Rita', 'Sara', 'Tina', 'Vera', 'Yara', 'Zoe', 'Luna', 'Maya', 'Nora', 'Ada', 'Eva', 'Cora', 'Julia', 'Lola', 'Sol'],
  man: ['Adán', 'Blas', 'Ciro', 'Dani', 'Elio', 'Fran', 'Gael', 'Hugo', 'Jon', 'Kai', 'Luca', 'Mateo', 'Nico', 'Omar', 'Pablo', 'Raúl', 'Saúl', 'Tomás', 'Unai', 'Víctor', 'Yago', 'Zeno', 'Aldo', 'Bento', 'Marco', 'Rafa', 'Simón', 'Tito'],
};

export const pairKey = (a: string, b: string): string => a < b ? `${a}|${b}` : `${b}|${a}`;
/** Cómo se cayeron los seis primeros. */
const START: Record<string, number> = { 'leo|marta': -28, 'bruno|marta': -18, 'iris|leo': 10, 'bruno|noa': 22, 'iris|teo': 18, 'marta|teo': 15, 'leo|noa': 15, 'bruno|leo': -22, 'iris|noa': 6, 'noa|teo': 0, 'bruno|teo': 8, 'marta|noa': -6, 'bruno|iris': 2, 'leo|teo': -4, 'iris|marta': 8 };
/** Simpatía natural de una pareja cualquiera: de −18 a 36, siempre la misma para los mismos dos. */
export const firstBond = (key: string): number => START[key] ?? Math.round(hash([...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 65521, 7), 3) * 54 - 18);
export const startBonds = (ids: string[]): Record<string, number> => Object.fromEntries(ids.flatMap((a, i) => ids.slice(i + 1).map(b => { const k = pairKey(a, b); return [k, firstBond(k)]; })));
