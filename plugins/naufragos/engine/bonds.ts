import { DAY } from './clock.ts';
import { firstBond, pairKey } from './cast.ts';
import type { Memory, Person, World } from './world.ts';

export const MEMORIES = 12;
/** Desde aquí son amigos; por debajo de `foe`, se evitan. */
export const FRIEND = 50, FOE = -30;
export const bond = (w: World, a: Person, b: Person): number => a === b ? 0 : w.bonds[pairKey(a.id, b.id)] ?? 0;

/** Cambia una relación. Cuanto más lejos del centro, más cuesta seguir. */
export const warm = (w: World, a: Person, b: Person, by: number): void => {
  if (a === b) return;
  const k = pairKey(a.id, b.id), old = w.bonds[k] ?? 0, next = Math.max(-100, Math.min(100, old + by * (Math.sign(by) === Math.sign(old) ? 1 - Math.abs(old) / 130 : 1)));
  w.bonds[k] = next;
  if (old < FRIEND && next >= FRIEND) mutual(w, a, b, 'Ahora somos amigos', 6);
  else if (old > FOE && next <= FOE) mutual(w, a, b, 'Ya no nos hablamos', 6);
};
const mutual = (w: World, a: Person, b: Person, text: string, weight: number): void => { remember(w, a, `${text}, ${b.name} y yo.`, weight, b); remember(w, b, `${text}, ${a.name} y yo.`, weight, a); };

/** Lo que pesa hoy un recuerdo: cada diez días pierde un punto. */
export const worth = (m: Memory, minute: number): number => m.weight - (minute - m.minute) / DAY / 10;
export const remember = (w: World, p: Person, text: string, weight: number, who: Person | null = null): void => {
  const same = p.memories.find(m => m.text === text);
  if (same) { same.minute = w.minute; return; }
  p.memories.push({ minute: w.minute, text, weight, who: who?.id ?? null });
  if (p.memories.length <= MEMORIES) return;
  const least = p.memories.reduce((a, b) => worth(b, w.minute) < worth(a, w.minute) ? b : a);
  p.memories.splice(p.memories.indexOf(least), 1);
};
export const strongest = (p: Person, minute: number, n = 3): Memory[] => p.memories.toSorted((a, b) => worth(b, minute) - worth(a, minute)).slice(0, n);

/** Lo que el roce hace por hora: trabajar, charlar y comer juntos acerca; discutir separa. El tiempo lo devuelve despacio a su sitio. */
export const contact = (w: World): void => {
  if (w.minute % 10) return;
  w.people.forEach((a, i) => w.people.slice(i + 1).forEach(b => {
    const s = a.task, t = b.task;
    if (a.act === 'argue' && b.act === 'argue') return warm(w, a, b, -1.6);
    if (!s || !t || s.going || t.going || Math.hypot(a.x - b.x, a.y - b.y) > 3.2) return;
    if (s.job === 'build' && t.job === 'build' && s.target === t.target) warm(w, a, b, 0.04);
    else if (s.job === 'chat' && t.job === 'chat') warm(w, a, b, 0.2);
    else if ((s.job === 'eat' || s.job === 'rest') && (t.job === 'eat' || t.job === 'rest')) warm(w, a, b, 0.02);
    else if ((s.job === 'nurse' && w.people[s.target!] === b) || (t.job === 'nurse' && w.people[t.target!] === a)) { warm(w, a, b, 0.8); const [ill, nurse] = s.job === 'nurse' ? [b, a] : [a, b]; remember(w, ill, `${nurse.name} me cuidó cuando estaba en cama.`, 6, nurse); }
  }));
  if (w.minute % 60 === 0) w.people.forEach((a, i) => w.people.slice(i + 1).forEach(b => {
    // La familia vuelve sola a quererse.
    const k = pairKey(a.id, b.id), home = a.partner === b.id ? 75 : a.parents.includes(b.id) || b.parents.includes(a.id) ? 65 : a.parents.some(id => b.parents.includes(id)) ? 35 : firstBond(k);
    w.bonds[k] = (w.bonds[k] ?? home) + (home - (w.bonds[k] ?? home)) * 0.0009;
  }));
};
