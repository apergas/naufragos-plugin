import { DAY, reading } from './clock.ts';
import type { Moment, Season } from './clock.ts';
import { missing, planOf } from './camp.ts';
import { bySea } from './works.ts';
import { isWet } from './nature.ts';
import type { Weather } from './weather.ts';
import { GROWN, ageOf, built, roll } from './world.ts';
import { firstOf } from './cast.ts';
import type { Trait } from './cast.ts';
import type { Building, BuildingKind, Job, Person, World } from './world.ts';

/** Lo que alguien sabe al hablar. */
export interface Scene { w: World; p: Person; job: Job | null; /** Ya está en el sitio, no de camino. */ there: boolean; now: Moment; weather: Weather; /** Alguien despierto a menos de tres casillas. */ mate: Person | null; sick: Person | null; /** La obra en la que trabaja. */ works: BuildingKind | null }
/** Un grupo de frases con su condición. Cuanto más concreta, más pesa. `*` la dice cualquiera. */
export interface Group { when(s: Scene): boolean; weight: number; lines: [string, string][] }

const at = (job: Job) => (s: Scene): boolean => s.job === job && s.there;
const site = (kind: BuildingKind) => (s: Scene): boolean => s.job === 'build' && s.there && s.works === kind;
const out = (s: Scene): boolean => !['sleep', 'rest', 'eat', 'shelter', 'guard'].includes(s.job ?? 'sleep');
const season = (k: Season) => (s: Scene): boolean => s.now.season === k && out(s) && s.weather === 'clear';
const evening = (s: Scene): boolean => (s.job === 'rest' || s.job === 'eat') && s.there && s.now.hour >= 19 && s.w.burning;
const fine = (s: Scene): boolean => s.p.needs.spirit > 65 && !s.p.sick && s.p.needs.hunger > 40;

/** `{otro}` es quien está al lado, `{enfermo}` quien guarda cama, `{obra}` lo que se construye y `{dia}` el día de la isla. */
export const GROUPS: Group[] = [
  { when: s => s.p.sick && s.job === 'sleep', weight: 5, lines: [['*', 'Me duele todo.'], ['*', 'Agua, por favor.'], ['*', 'Solo necesito dormir un poco.'], ['leo', 'Si me muero, el mango es mío.'], ['marta', 'Mañana me levanto. Os lo prometo.'], ['bruno', 'De peores he salido.'], ['iris', 'Sé lo que tengo. Se me pasará.'], ['noa', 'Tengo frío y calor a la vez.'], ['teo', 'No es nada. Bueno, algo es.']] },
  { when: s => at('nurse')(s) && !!s.sick, weight: 6, lines: [['*', 'Descansa, {enfermo}. Yo me ocupo.'], ['*', 'Bebe despacio, {enfermo}.'], ['iris', 'La fiebre está bajando, {enfermo}.'], ['iris', 'Esta hierba amarga, pero cura.'], ['leo', 'Te he hecho caldo, {enfermo}. Sin pescado.'], ['marta', 'Te necesito en pie, {enfermo}.'], ['noa', '¿Te cuento un cuento, {enfermo}?'], ['bruno', 'Aguanta, marinero.'], ['teo', 'Aquí estoy, {enfermo}.']] },
  { when: s => !!s.sick && s.sick !== s.p && out(s), weight: 1.5, lines: [['*', '¿Cómo sigue {enfermo}?'], ['iris', 'Que nadie moleste a {enfermo}.'], ['marta', 'Sin {enfermo} vamos más justos.'], ['noa', 'Le llevaré flores a {enfermo}.']] },
  { when: s => s.p.needs.thirst < 32, weight: 4, lines: [['*', 'Tengo la boca seca.'], ['*', 'Necesito agua ya.'], ['bruno', 'Rodeados de agua y muertos de sed.'], ['leo', 'Hasta un charco me vale.'], ['noa', 'Sueño con una limonada.']] },
  { when: s => s.p.needs.hunger < 32, weight: 4, lines: [['*', 'Me suenan las tripas.'], ['*', '¿Queda algo de comer?'], ['leo', 'Con hambre no hay quien piense.'], ['noa', 'Me comería un caballo. Pequeño.'], ['marta', 'Primero acabo esto. Luego como.'], ['teo', 'Hambre.']] },
  { when: s => s.w.stock.food < 8 && s.w.minute > DAY && out(s), weight: 2.5, lines: [['*', 'Queda poca comida.'], ['marta', 'Hoy, comida. Lo demás espera.'], ['leo', 'La despensa da eco.'], ['bruno', 'Voy a tener que hablar con los peces.'], ['iris', 'Raciones cortas hasta mañana.']] },
  { when: s => s.w.stock.wood < 4 && built(s.w, 'fire') && out(s), weight: 2.5, lines: [['marta', 'Quiero leña para tres días.'], ['*', 'Sin leña no hay fuego.'], ['teo', 'Hace falta madera. Voy yo.'], ['iris', 'Si se apaga el fuego, enfermaremos.']] },
  { when: s => s.w.minute < 1.2 * DAY && out(s), weight: 3, lines: [['marta', 'Primero, fuego. Luego, techo.'], ['leo', 'Yo no me subo a un barco nunca más.'], ['iris', '¿Estáis todos bien? ¿Todos?'], ['bruno', 'He visto islas peores. Pocas.'], ['noa', '¡Una isla entera para nosotros!'], ['teo', 'Buenos árboles. Saldremos de esta.'], ['*', 'Alguien nos estará buscando.']] },
  { when: s => s.weather === 'storm' && s.job !== 'sleep', weight: 3.5, lines: [['*', '¡Todos a cubierto!'], ['noa', '¡Ese ha caído cerca!'], ['bruno', 'El mar está de mal humor.'], ['marta', 'Que nadie se aleje.'], ['leo', 'Odio los truenos. Los odio.'], ['iris', 'Contad si estamos todos.'], ['teo', 'Los nudos aguantarán.']] },
  { when: s => s.weather === 'rain' && s.now.season !== 'winter' && out(s), weight: 1.8, lines: [['bruno', 'Con lluvia pican más.'], ['leo', 'Se me aguan los rizos.'], ['noa', '¡Me encanta saltar charcos!'], ['marta', 'Llueve. ¿Y qué? A trabajar.'], ['iris', 'Secaos bien luego.'], ['teo', 'La madera mojada pesa más.'], ['*', 'Otra vez calados.']] },
  { when: s => isWet(s.weather) && s.now.season === 'winter' && out(s), weight: 2.5, lines: [['noa', '¡Nieva! ¡Está nevando!'], ['leo', 'No siento los pies.'], ['bruno', 'Nieve en una isla. Lo que hay que ver.'], ['iris', 'Abrigaos, por favor.'], ['teo', 'Hay que quitar la nieve del tejado.'], ['marta', 'Nadie sale sin abrigo.']] },
  { when: s => s.weather === 'fog' && out(s), weight: 2, lines: [['*', 'No se ve ni el mar.'], ['noa', '¿Y si hay un barco y no lo vemos?'], ['bruno', 'Con niebla, oído fino.'], ['leo', '¿Quién anda ahí? Ah, eres tú.'], ['marta', 'No os separéis mucho.']] },
  { when: at('chop'), weight: 2, lines: [['*', '¡Árbol va!'], ['teo', 'Buena madera.'], ['teo', 'Este ya estaba enfermo. Mejor así.'], ['marta', 'Un tronco más y descanso.'], ['leo', 'Tengo ampollas en las ampollas.'], ['noa', 'Perdona, arbolito.'], ['iris', 'Cuidado con los dedos.'], ['bruno', 'Con esto se haría un buen mástil.']] },
  { when: at('fish'), weight: 2, lines: [['bruno', 'Shhh. Los asustas.'], ['bruno', 'Mañana cambia el viento.'], ['*', '¡Ha picado!'], ['leo', 'Yo al mar no entro. Desde aquí.'], ['noa', 'Ese pez me está mirando.'], ['marta', 'Uno grande. Solo pido uno grande.'], ['teo', 'Paciencia.'], ['iris', 'El pescado fresco cura casi todo.']] },
  { when: at('berries'), weight: 2, lines: [['noa', 'Una para la cesta, una para mí.'], ['leo', 'Con esto hago una salsa.'], ['iris', 'Las blancas no. Las blancas nunca.'], ['*', 'Estas ya están maduras.'], ['bruno', 'Comida de pájaros. Bueno.'], ['marta', 'Deja alguna para que vuelvan a salir.']] },
  { when: at('mine'), weight: 2, lines: [['*', 'Esta piedra no quiere salir.'], ['bruno', 'Mis riñones ya no están para esto.'], ['teo', 'Buena veta.'], ['marta', 'Piedra a piedra se hace una casa.'], ['noa', '¡He encontrado una que brilla!'], ['leo', 'Cocinar era más fácil.']] },
  { when: at('fibre'), weight: 1.6, lines: [['*', 'Con esto salen buenas cuerdas.'], ['noa', '¿Hacemos una hamaca?'], ['bruno', 'Yo os enseño los nudos.'], ['iris', 'También sirve para vendas.']] },
  { when: at('herbs'), weight: 3, lines: [['iris', 'Esta hierba baja la fiebre.'], ['iris', 'Huele a menta. Es menta.'], ['*', 'Esto, para la enfermería.'], ['noa', '¿Esta se come o mata?']] },
  { when: at('farm'), weight: 2, lines: [['noa', '¡Ya asoma un tomate!'], ['*', 'La tierra es buena.'], ['leo', 'Creced, que tengo una receta.'], ['teo', 'Hay que arreglar esa valla.'], ['iris', 'Menos agua, que se pudren.'], ['marta', 'Esto es el futuro. No lo piséis.'], ['bruno', 'Quién me ha visto. De capitán a hortelano.']] },
  { when: s => at('water')(s), weight: 1.5, lines: [['*', 'Agua fresca.'], ['iris', 'Hay que hervirla antes.'], ['leo', '¿Quién bebe tanto?'], ['noa', '¡Hay un renacuajo!']] },
  { when: at('cook'), weight: 2.5, lines: [['leo', 'Hoy hay sopa de… algo.'], ['leo', '¡Cinco minutos y a comer!'], ['leo', 'Le falta sal. Con tanto mar.'], ['*', 'No prometo que esté bueno.'], ['marta', 'Que alguien ponga orden en esta cocina.'], ['bruno', 'En mi barco se comía peor.'], ['iris', 'Bien cocido, por favor.'], ['noa', '¡He puesto flores en la sopa!'], ['teo', 'Está caliente. Basta.']] },
  { when: s => at('eat')(s) && s.w.stock.food > 0, weight: 1.6, lines: [['leo', '¿A que está bueno?'], ['*', 'Me sabe a gloria.'], ['noa', '¿Puedo repetir?'], ['bruno', 'Esto sí es comer.'], ['marta', 'Comed bien. Queda día.'], ['iris', 'Mastica, que no se escapa.'], ['teo', 'Rico.'], ['leo', '¿Quién se ha comido mi mango?']] },
  { when: s => s.job === 'build' && s.there, weight: 1.6, lines: [['marta', 'Hoy avanzamos {obra}.'], ['teo', 'Eso aguanta.'], ['teo', 'Mide dos veces. Corta una.'], ['*', '¡Pásame ese tablón!'], ['leo', '¿Esto va hacia arriba o hacia abajo?'], ['noa', '¡Está quedando precioso!'], ['bruno', 'Ese nudo lo hago yo.'], ['iris', 'Nadie se suba sin mirar.'], ['*', 'Cada día parece más un pueblo.']] },
  { when: site('fire'), weight: 5, lines: [['*', 'Esta noche tendremos fuego.'], ['leo', 'Y encima, una olla.']] },
  { when: site('shelter'), weight: 4, lines: [['*', 'Hoy dormimos bajo techo.'], ['noa', '¡Una casa de hojas!']] },
  { when: site('well'), weight: 3, lines: [['*', '¡Sale agua! ¡Sale agua!'], ['bruno', 'Hondo. Más hondo.'], ['teo', 'Las paredes, bien firmes.']] },
  { when: site('cabin'), weight: 3, lines: [['marta', 'Una cama de verdad. Imaginaos.'], ['leo', 'Me pido la ventana.'], ['noa', 'La pintaré de amarillo.']] },
  { when: site('boat'), weight: 3, lines: [['bruno', 'Volver al mar. Quién lo diría.'], ['leo', 'Yo la construyo. Subirme, ya veremos.'], ['noa', 'La llamaremos Esperanza.']] },
  { when: site('lighthouse'), weight: 3, lines: [['noa', 'Desde arriba se verá todo.'], ['bruno', 'Con esta luz nos verán.'], ['marta', 'Piedra a piedra hasta el cielo.'], ['leo', '¿Hay que subir tantas escaleras?']] },
  { when: site('infirmary'), weight: 3, lines: [['iris', '¡Por fin un sitio limpio!'], ['iris', 'Aquí las camas, aquí las hierbas.']] },
  { when: site('workshop'), weight: 3, lines: [['teo', 'Un taller. Mi taller.'], ['marta', 'Con esto iremos el doble de rápido.']] },
  { when: s => s.job === 'build' && s.there && s.w.buildings.some(b => b.damaged), weight: 2.5, lines: [['teo', 'Se rompe, se arregla.'], ['marta', 'Mejor hoy que con goteras.'], ['*', 'Queda como nuevo.']] },
  { when: at('look'), weight: 2, lines: [['noa', '¡He visto un barco! Creo.'], ['*', 'Nada. Solo mar.'], ['bruno', 'El horizonte no miente.'], ['marta', 'Vendrán. Hay que estar listos.'], ['leo', '¿Eso es una isla o una nube?'], ['teo', 'Mucho mar.'], ['iris', 'Qué bonito, y qué lejos de todo.']] },
  { when: at('explore'), weight: 1.8, lines: [['noa', '¿Y si hay un tesoro?'], ['*', 'Por aquí no había pasado nunca.'], ['noa', '¡Huellas! Ah, son mías.'], ['bruno', 'Una isla se aprende andando.'], ['iris', 'Aquí crecen plantas que no conozco.'], ['teo', 'Buen sitio para otra casa.'], ['leo', 'He oído algo. Vámonos.'], ['marta', 'Hay que dibujar un mapa.']] },
  { when: s => at('mend')(s), weight: 1.5, lines: [['teo', 'El hacha, como una navaja.'], ['*', 'Esta herramienta pide descanso.'], ['marta', 'Quien cuida la herramienta, cuida la mano.'], ['bruno', 'Remendar redes. Como de niño.']] },
  { when: s => at('chat')(s) && !!s.mate, weight: 3, lines: [['*', '¿Qué echas más de menos, {otro}?'], ['leo', '{otro}, ¿dulce o salado?'], ['noa', '¿Jugamos a algo, {otro}?'], ['bruno', '¿Te he contado lo de la ballena, {otro}?'], ['marta', 'Buen trabajo hoy, {otro}.'], ['iris', 'Tienes mejor cara, {otro}.'], ['teo', '{otro}. Hola.'], ['noa', '{otro}, tú eres mi persona favorita. Hoy.'], ['bruno', 'Esa cicatriz no me la hizo un tiburón, {otro}.'], ['leo', 'Si volvemos, {otro}, te invito a cenar.'], ['iris', '¿Has dormido bien, {otro}?'], ['marta', '¿Tú crees que vamos bien, {otro}?']] },
  { when: s => s.there && s.p.act === 'argue' && !!s.mate, weight: 9, lines: [['*', '¡Siempre igual, {otro}!'], ['*', '¡Pues hazlo tú!'], ['*', 'No me hables así.'], ['marta', '¡Aquí trabajamos todos, {otro}!'], ['leo', '¡Yo no he tocado tu comida!'], ['bruno', 'En mi barco te quedabas sin postre.']] },
  { when: evening, weight: 2.5, lines: [['bruno', 'Una vez vi una ola como esa montaña.'], ['bruno', 'Esta canción es de mi puerto.'], ['noa', '¿Cuántas estrellas hay? Llevo doscientas.'], ['leo', 'Mañana, tortilla. Si aparece una gallina.'], ['iris', 'Mi madre estaría orgullosa de este fuego.'], ['marta', 'Mañana, a las siete, en pie.'], ['teo', 'Se está bien aquí.'], ['*', 'Qué bien huele el humo.'], ['noa', '¡Una estrella fugaz! Pedid algo.'], ['iris', 'Hoy no se ha hecho daño nadie. Milagro.'], ['leo', 'Cantad más bajo, que asustáis la cena.'], ['marta', 'Hoy ha sido un buen día.'], ['bruno', 'Bah. Ya he visto noches peores.'], ['teo', 'Mi abuelo hacía sillas. Buenas sillas.'], ['*', 'Día {dia}. Y aquí seguimos.']] },
  { when: s => at('guard')(s), weight: 2, lines: [['*', 'Todo tranquilo.'], ['*', 'Solo se oye el mar.'], ['noa', '¿Qué ha sido eso? Un cangrejo.'], ['leo', 'No tengo miedo. No tengo miedo.'], ['bruno', 'La guardia de noche es la mejor.'], ['marta', 'Dormid. Yo vigilo.'], ['iris', 'Respiran todos. Bien.'], ['teo', 'Otro tronco al fuego.']] },
  { when: s => at('shelter')(s) && s.weather === 'storm', weight: 2, lines: [['*', 'Ya pasará.'], ['leo', '¿Y si jugamos a las cartas? No hay cartas.']] },
  { when: season('spring'), weight: 0.7, lines: [['noa', '¡Mirad cuántas flores!'], ['iris', 'La primavera trae buenas hierbas.'], ['leo', 'Huele a verde.']] },
  { when: season('summer'), weight: 0.7, lines: [['*', 'Qué calor.'], ['iris', 'Bebed agua, por favor.'], ['leo', 'Hoy se fríe un huevo en una piedra.'], ['noa', '¡Al agua! ¿Nadie? ¿Ni un poco?']] },
  { when: season('autumn'), weight: 0.9, lines: [['marta', 'Hay que llenar la despensa.'], ['bruno', 'Los días se acortan.'], ['noa', 'Las hojas parecen de fuego.'], ['teo', 'Más leña. Viene el frío.']] },
  { when: season('winter'), weight: 0.9, lines: [['*', 'Hace un frío que pela.'], ['iris', 'Todos cerca del fuego esta noche.'], ['marta', 'Aguantar hasta la primavera. Eso es todo.'], ['leo', 'Sopa. Sopa para siempre.']] },
  { when: s => s.p.needs.spirit < 38 && s.job !== 'sleep', weight: 2.5, lines: [['*', 'No puedo más.'], ['*', 'Quiero volver a casa.'], ['noa', 'Echo de menos a mi hermana.'], ['bruno', 'El mar me debe un barco.'], ['leo', 'Hoy no me apetece ni cocinar.'], ['marta', 'Si yo me rindo, nos rendimos todos.'], ['iris', 'A mí también me cuida alguien, ¿no?'], ['teo', 'Mmm.']] },
  { when: s => fine(s) && out(s), weight: 0.6, lines: [['*', 'Qué buen día hace.'], ['noa', 'La la la.'], ['leo', 'Podría acostumbrarme a esto.'], ['bruno', 'No está mal esta isla.'], ['teo', 'Bien.'], ['marta', 'Vamos bien. Muy bien.'], ['iris', 'Hoy todos tienen buena cara.']] },
  // Quienes llegan después hablan según su carácter; los niños, a su manera.
  { when: s => out(s) && !s.p.sick, weight: 1.2, lines: [
    ['prudent', 'Mejor hacerlo dos veces que mal.'], ['prudent', 'Guardad algo. Siempre.'], ['prudent', 'No me gusta ese cielo.'], ['impulsive', '¡Venga, que se hace tarde!'], ['impulsive', '¡Ya voy yo!'], ['impulsive', 'Pensar es de lentos.'],
    ['generous', 'Coge de lo mío, {otro}.'], ['generous', '¿Alguien necesita algo?'], ['generous', 'Hay para todos.'], ['selfish', '¿Y a mí quién me ayuda?'], ['selfish', 'Eso era mío.'], ['selfish', 'Yo ya he hecho mi parte.'],
    ['bossy', 'Tú aquí. Tú allí.'], ['bossy', 'Así no. Trae.'], ['bossy', '{otro}, menos hablar.'], ['joker', 'Me pagan poco para esto.'], ['joker', '¿Sabéis qué le dijo una ola a otra?'], ['joker', 'Hoy ceno fuera. Como siempre.'],
    ['fearful', '¿Habéis oído eso?'], ['fearful', 'Seguro que no es nada. ¿No?'], ['fearful', 'No me dejéis aquí.'], ['curious', '¿Y esto para qué sirve?'], ['curious', '¿Quién vivía aquí antes?'], ['curious', 'Mirad qué bicho más raro.'],
    ['stubborn', 'Lo haré a mi manera.'], ['stubborn', 'Ya dije yo que no.'], ['stubborn', 'No pienso cambiar de idea.'], ['calm', 'Todo llega.'], ['calm', 'Sin prisa.'], ['calm', 'Escuchad. Nada. Qué bien.'],
    ['proud', 'Nadie lo hace como yo.'], ['proud', 'Mirad y aprended.'], ['proud', 'Lo he hecho sin ayuda.'], ['caring', '¿Has comido, {otro}?'], ['caring', 'Abrígate, que refresca.'], ['caring', 'Ven, que te miro esa mano.'],
    ['kid', '¡Mira lo que he encontrado!'], ['kid', '¿Por qué el mar no se acaba?'], ['kid', '¡A que no me pillas!'], ['kid', 'De mayor seré pirata.'], ['kid', '¿Cuánto falta para comer?'], ['kid', 'Este cangrejo se llama Pepe.'], ['kid', '¡Otra vez! ¡Otra vez!'], ['kid', 'He contado veinte gaviotas.'], ['kid', '¿Tú también fuiste {pequeno}?'], ['kid', 'No tengo sueño.']] },
  { when: s => out(s) && (s.w.graves.at(-1)?.minute ?? -Infinity) > Math.max(s.w.era.since, s.w.minute - 4 * DAY), weight: 2, lines: [['*', 'Sigo guardándole un sitio a {ausente}.'], ['*', '{ausente} sabría qué hacer.'], ['*', 'Hoy he soñado con {ausente}.']] },
  { when: s => s.w.era.number > 1 && s.w.minute < s.w.era.since + 12 * DAY && out(s), weight: 2, lines: [['*', 'Aquí vivió alguien.'], ['*', '¿Qué les pasaría?'], ['*', 'Estas ruinas aún sirven.'], ['*', 'El diario habla de esta playa.']] },
  { when: s => s.w.people.some(p => ageOf(s.w, p) < 1) && out(s), weight: 1.2, lines: [['*', 'Shhh, que se ha dormido.'], ['*', 'Esta noche no ha dormido nadie.'], ['*', 'Tiene tus orejas, {otro}.']] },
];
export const LINES = GROUPS.reduce((n, g) => n + g.lines.length, 0);
/** Días de la isla que tarda en poder repetirse una frase. */
export const QUIET = 3;

/** Las frases de cada edificio hablan de levantarlo, no de mejorarlo. */
const firstTime = (b: Building | undefined): BuildingKind | null => b && b.level === 0 ? b.kind : null;
export const sceneOf = (w: World, p: Person, now: Moment, weather: Weather): Scene => ({
  w, p, now, weather, job: p.task?.job ?? null, there: p.task ? !p.task.going : false,
  mate: w.people.filter(q => q !== p && q.act !== 'sleep' && Math.hypot(q.x - p.x, q.y - p.y) < 3).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null,
  sick: p.task?.job === 'nurse' && p.task.target !== null ? w.people[p.task.target] ?? null : w.people.find(q => q.sick && q !== p) ?? null,
  works: p.task?.job === 'build' && p.task.target !== null ? firstTime(w.buildings[p.task.target]) : null,
});
const fill = (text: string, s: Scene): string | null => {
  let ok = true;
  const get = (v: string | undefined): string => { if (v === undefined) ok = false; return v ?? ''; }, b = s.job === 'build' ? s.w.buildings[s.p.task?.target ?? -1] : undefined;
  const done = text.replace(/\{(\w+)\}/g, (_, k: string) => get(k === 'otro' ? s.mate?.name : k === 'enfermo' ? s.sick?.name : k === 'obra' ? b && planOf(b).name : k === 'ausente' ? s.w.graves.at(-1)?.name : k === 'pequeno' ? s.mate && ageOf(s.w, s.mate) > 13 ? (s.mate.woman ? 'pequeña' : 'pequeño') : undefined : k === 'dia' ? String(s.now.day) : undefined));
  return ok ? done : null;
};
/** Los seis primeros tienen sus frases; los demás, las de su carácter. Los menores de 8 años, solo las de niño. */
const speaks = ({ w, p }: Scene, who: string): boolean => { const age = ageOf(w, p); return who === p.id || (who === 'kid' ? age < 12 : age >= 8 && (who === '*' || (age >= GROWN && !firstOf(p.id) && p.traits.includes(who as Trait)))); };
/** Todo lo que esa persona podría decir ahora, con lo que pesa cada frase. */
export const options = (s: Scene): { text: string; weight: number }[] => GROUPS.filter(g => g.when(s)).flatMap(g => g.lines.filter(([who]) => speaks(s, who)).flatMap(([who, line]) => { const text = fill(line, s); return text === null ? [] : [{ text, weight: g.weight * (who === '*' ? 0.7 : 1) }]; }));

/** De vez en cuando alguien dice algo que viene a cuento. */
export const talk = (w: World, now: Moment, weather: Weather): void => {
  for (const p of w.people) if (p.say && p.say.until <= w.minute) p.say = null;
  if (w.minute % 60 === 0) for (const [k, m] of Object.entries(w.said)) if (m < w.minute - QUIET * DAY) delete w.said[k];
  if (w.minute % 10 || roll(w) > 0.3 || w.people.some(p => p.say)) return;
  const able = w.people.filter(p => ageOf(w, p) >= 3 && !w.dilemma?.people.includes(p.id) && (p.act !== 'sleep' || (p.sick && now.hour > 8 && now.hour < 21))), p = able[Math.floor(roll(w) * able.length)];
  if (!p) return;
  const all = options(sceneOf(w, p, now, weather)).filter(o => w.said[o.text] === undefined);
  let r = roll(w) * all.reduce((a, o) => a + o.weight, 0);
  const pick = all.find(o => (r -= o.weight) < 0);
  if (!pick) return;
  w.said[pick.text] = w.minute; p.say = { text: pick.text, until: w.minute + reading(pick.text) - 4 };
};

const DOING: Record<Job, string> = {
  chop: 'Tala un árbol', fish: 'Pesca', berries: 'Coge bayas', mine: 'Pica piedra', fibre: 'Corta fibra', herbs: 'Busca hierbas', farm: 'Cuida el huerto', water: 'Trae agua', cook: 'Cocina', haul: 'Va a por material', build: 'Construye', nurse: 'Cuida', look: 'Vigila el mar', mend: 'Arregla herramientas',
  explore: 'Explora la isla', chat: 'Charla un rato', council: 'Tiene algo que decidir', bring: 'Lleva lo recogido', deliver: 'Lleva material', eat: 'Come', drink: 'Bebe', sleep: 'Duerme', rest: 'Descansa junto al fuego', guard: 'Hace la guardia', shelter: 'Se resguarda',
};
/** Qué hace una persona y por qué, para su ficha. */
export const explain = (w: World, p: Person): { doing: string; why: string } => {
  const t = p.task;
  if (!t) return { doing: 'Piensa qué hacer', why: '' };
  const b = t.job === 'build' || t.job === 'haul' || t.job === 'deliver' ? w.buildings[t.target ?? -1] : undefined, name = b ? planOf(b).name : '';
  const doing = p.sick && t.job === 'sleep' ? 'Guarda cama' : b ? (t.job === 'build' ? `${b.damaged ? 'Arregla' : 'Construye'} ${name}` : `${DOING[t.job]} para ${name}`) : t.job === 'nurse' ? `Cuida a ${w.people[t.target ?? -1]?.name ?? 'alguien'}` : DOING[t.job];
  const food = `queda comida para ${daysOfFood(w)}`, WHY: Partial<Record<Job, string>> = {
    chop: `quedan ${Math.floor(w.stock.wood)} de madera`, fish: food, berries: food, farm: food, mine: `quedan ${Math.floor(w.stock.stone)} de piedra`, fibre: `quedan ${Math.floor(w.stock.fibre)} de fibra`, herbs: `quedan ${Math.floor(w.stock.medicine)} medicinas`, water: `quedan ${Math.floor(w.stock.water)} de agua`,
    cook: 'la comida caliente cunde más', eat: 'tiene hambre', drink: 'tiene sed', sleep: p.sick ? 'se está recuperando' : 'necesita descansar', guard: 'esta noche le toca', nurse: 'está en cama', look: 'por si pasa un barco', mend: 'no hay nada más urgente', explore: 'no hay nada más urgente', chat: 'no hay nada más urgente', council: 'no puede esperar', rest: 'ha acabado el día', shelter: 'espera a que mejore el tiempo',
  };
  return { doing, why: b && missing(b) > 0 && t.job !== 'build' ? bySea(w, b) && w.cargo < 1 ? 'faltan cajas para la obra' : 'falta material en la obra' : b ? (b.damaged ? 'está roto' : 'es lo que más falta hace') : WHY[t.job] ?? '' };
};
export const daysOfFood = (w: World): string => { const d = Math.floor((w.stock.food + w.pot) / Math.max(1, w.people.length) / 2); return d === 0 ? 'menos de un día' : d === 1 ? '1 día' : `${d} días`; };
