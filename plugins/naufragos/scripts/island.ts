/** Abre, para o cuenta cómo va la isla: node scripts/island.ts [abrir | parar | estado | ayuda] [--auto] [--model haiku|sonnet|opus] [--sin-trabajo | --con-trabajo] [--sin-abrir]. Sin --auto, abre la isla que crece con el trabajo. Es lo que usa /naufragos. */
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { momentAt } from '../engine/clock.ts';
import { daysOfFood } from '../engine/talk.ts';
import { chiefOf } from '../engine/village.ts';
import type { World } from '../engine/world.ts';
import { MODELS, isModel } from '../server/haiku.ts';
import type { Model } from '../server/haiku.ts';
import { homeOf, load } from '../server/store.ts';
import type { Mode } from '../engine/world.ts';

/** Minutos sin nadie mirando hasta que se para sola. */
export const IDLE = 30;
interface Life { app: string; pid: number; version: string; model?: Model; mode?: Mode; news?: string; watching: number }
const root = dirname(import.meta.dirname), { version, packed = false } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string; /** Es la copia que se instala como plugin (scripts/plugin.ts). */ packed?: boolean };
// La carpeta del plugin cambia en cada actualización: allí la isla se guarda fuera. Con otro puerto, no choca con la del proyecto.
const dir = process.env.NAUFRAGOS_STATE ?? (packed ? join(homedir(), '.naufragos') : join(root, 'state')), port = Number(process.env.NAUFRAGOS_PORT ?? (packed ? 4410 : 4400)), url = `http://127.0.0.1:${port}/`;
const wait = (ms: number): Promise<void> => new Promise(ok => setTimeout(ok, ms));

/** Quién contesta en el puerto. Nulo si nadie, o si no es la isla. */
const alive = async (): Promise<Life | null> => { try { const l = await (await fetch(`${url}vida`, { signal: AbortSignal.timeout(2000) })).json() as Partial<Life>; return l.app === 'naufragos' && Number.isInteger(l.pid) ? l as Life : null; } catch { return null; } };
const seen = async (): Promise<World | null> => { try { return ((await (await fetch(`${url}mundo`, { signal: AbortSignal.timeout(2000) })).json()) as { world: World }).world; } catch { return null; } };

export const summary = (w: World): string => {
  const now = momentAt(w.minute), chief = chiefOf(w), n = w.people.length, h = Math.floor(now.hour);
  return [`Día ${now.day}, ${String(h).padStart(2, '0')}:${String(Math.floor((now.hour - h) * 60)).padStart(2, '0')}.`, n ? `${n === 1 ? '1 persona' : `${n} personas`}: ${w.people.map(p => p.name).join(', ')}.` : 'No queda nadie; llegará otro grupo.', chief ? `Manda ${chief.name}.` : '', n ? `Comida para ${daysOfFood(w)}.` : '', w.mode === 'work' ? `Cajas en la playa: ${Math.floor(w.cargo)}.` : '', w.news.length ? `Lo último:\n${w.news.slice(-3).map(x => `- Día ${momentAt(x.minute).day}. ${x.text}`).join('\n')}` : ''].filter(Boolean).join('\n');
};

const halt = async (pid: number): Promise<boolean> => { process.kill(pid, 'SIGTERM'); for (let k = 0; k < 50; k++) { await wait(100); if (!await alive()) return true; } return false; };
/** El modelo elegido dura hasta que se elige otro. */
const choice = join(dir, 'modelo'), chosen = (): Model => { const m = existsSync(choice) ? readFileSync(choice, 'utf8').trim() : ''; return isModel(m) ? m : 'haiku'; };
const NAME: Record<Mode, string> = { work: 'La isla de tu trabajo', auto: 'La isla que va sola' }, ORDER: Record<Mode, string> = { work: '/naufragos', auto: '/naufragos --auto' };
/** Con este fichero, los avisos de Claude Code no apuntan nada. */
const muted = join(dir, 'sin-trabajo');
const notices = (): string => existsSync(muted) ? 'apagados; se encienden con /naufragos --con-trabajo' : existsSync(join(dir, 'buzon')) && readdirSync(join(dir, 'buzon')).length ? 'encendidos' : packed ? 'encendidos, pero todavía no ha llegado ninguno; si acabas de instalar, abre una sesión nueva de Claude Code' : 'todavía no ha llegado ninguno; en la copia del proyecto hay que ponerlos (ver el README)';
const start = async (mode: Mode): Promise<boolean> => {
  // El plugin trae la página hecha.
  const built = packed ? null : spawnSync(process.execPath, ['scripts/build.ts'], { cwd: root, encoding: 'utf8' });
  if (built && built.status !== 0) { console.log(`No se puede preparar la página:\n${built.stderr.trim().slice(-600)}`); return false; }
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'servidor.log'), log = openSync(file, 'w'), { HOME, USER, TMPDIR, PATH, LANG, CLAUDE_CONFIG_DIR } = process.env;
  // Va suelta, para que siga al cerrar la terminal, y sin las claves que haya en ella.
  const env = Object.fromEntries(Object.entries({ HOME, USER, TMPDIR, LANG, NAUFRAGOS_STATE: dir, NAUFRAGOS_PORT: String(port), ...(packed ? { NAUFRAGOS_ACCOUNT: 'own', CLAUDE_CONFIG_DIR } : {}), PATH: [PATH, join(homedir(), '.local/bin')].filter(Boolean).join(delimiter) }).filter(([, v]) => v !== undefined));
  const child = spawn(process.execPath, ['server/main.ts', `--apagar=${IDLE}`, `--modelo=${chosen()}`, ...(mode === 'work' ? ['--trabajo'] : []), ...(process.argv.includes('--sin-ia') ? [] : ['--ia'])], { cwd: root, env, detached: true, stdio: ['ignore', log, log] });
  let over = false; child.on('exit', () => { over = true; }); child.on('error', () => { over = true; }); child.unref(); closeSync(log);
  for (let k = 0; k < 150 && !over; k++) { await wait(100); if (await alive()) return true; }
  console.log(`La isla no arranca:\n${readFileSync(file, 'utf8').trim().slice(-600)}`);
  return false;
};

/** La ayuda es un trozo del README del plugin, para que no haya dos textos distintos. */
const help = (): string => { const text = readFileSync(join(root, packed ? 'README.md' : 'plugin/README.md'), 'utf8'), from = text.indexOf('## Cómo se usa'), body = text.slice(from, text.indexOf('## Actualizar')).replace(/^!\[.*\n?/gm, '').trim(); return packed ? body : body.replaceAll('~/.naufragos', dir).replaceAll('4410', String(port)); };

const main = async (what: string, mode: Mode, model?: string): Promise<number> => {
  if (what === 'ayuda') { console.log(help()); return 0; }
  if (what === 'sin-trabajo' || what === 'con-trabajo') {
    mkdirSync(dir, { recursive: true }); if (what === 'sin-trabajo') writeFileSync(muted, ''); else rmSync(muted, { force: true });
    console.log(what === 'sin-trabajo' ? 'Avisos apagados: ya no se cuenta nada de tu trabajo. La isla sigue, pero no le llegan cajas.' : 'Avisos encendidos: lo que trabajes llega en cajas a la isla.'); return 0;
  }
  const now = await alive();
  if (what === 'parar') {
    if (!now) { console.log('La isla ya estaba parada.'); return 0; }
    const done = await halt(now.pid); console.log(done ? `Isla guardada y parada. Con ${ORDER[now.mode ?? 'auto']} sigue donde estaba.` : 'La isla no se ha parado.'); return done ? 0 : 1;
  }
  if (what === 'estado') {
    let fine = true;
    for (const m of ['work', 'auto'] as const) {
      const live = now !== null && (now.mode ?? 'auto') === m;
      let text: string;
      try { const w = live ? await seen() : load(homeOf(dir, m))?.world ?? null; text = w ? summary(w) : `Todavía no la has abierto. Se abre con ${ORDER[m]}.`; } catch (e) { text = e instanceof Error ? e.message : String(e); fine = false; }
      console.log(`${NAME[m]}: ${live ? `en marcha en ${url}` : 'parada'}.\n${text}\n`);
    }
    console.log(`Avisos de tu trabajo: ${notices()}.\nModelo: ${now?.model ?? chosen()}.`); return fine ? 0 : 1;
  }
  if (what !== 'abrir') { console.log('Uso: abrir, parar, estado o ayuda.'); return 1; }
  if (model !== undefined) {
    if (!isModel(model)) { console.log(`Ese modelo no se puede usar. Elige ${MODELS.join(', ')}.`); return 1; }
    mkdirSync(dir, { recursive: true }); writeFileSync(choice, `${model}\n`);
  }
  // Tras actualizar el juego o cambiar de modelo, la que quedara en marcha se cambia por otra. La página vuelve a conectar sola.
  const stale = now !== null && (now.version !== version || (now.mode ?? 'auto') !== mode || (model !== undefined && now.model !== model));
  if (stale && !await halt(now.pid)) { console.log('La isla que estaba en marcha no se ha parado.'); return 1; }
  const first = mode === 'work' && !existsSync(join(homeOf(dir, 'work'), 'isla.json')) && existsSync(join(dir, 'isla.json'));
  if ((!now || stale) && !await start(mode)) return 1;
  if (!process.argv.includes('--sin-abrir')) spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
  const w = await seen(), life = await alive(); console.log(`${NAME[mode]}, abierta en ${url}\nModelo: ${chosen()}.`);
  if (first) console.log('Esta isla es nueva y crece con tu trabajo. La de antes sigue en /naufragos --auto');
  if (life?.news && (!now || stale)) console.log(life.news); if (w) console.log(summary(w));
  if (mode === 'work') console.log(`Avisos de tu trabajo: ${notices()}.`);
  return 0;
};
if (process.argv[1] === import.meta.filename) {
  // Vale `--model opus` y `--model=opus`.
  const args = process.argv.slice(2), at = args.findIndex(a => /^--modelo?(=|$)/.test(a)), [flag] = at < 0 ? [] : args.splice(at, args[at]!.includes('=') ? 1 : 2).map((a, k, all) => all.length > 1 ? all[1]! : a.split('=')[1] ?? '');
  process.exitCode = await main(args.some(a => /^(--?h(elp)?|help|--?ayuda)$/i.test(a)) ? 'ayuda' : args.find(a => /^--(sin|con)-trabajo$/.test(a))?.slice(2) ?? args.find(a => !a.startsWith('--') && a !== 'auto') ?? 'abrir', args.some(a => /^(--)?auto$/.test(a)) ? 'auto' : 'work', flag?.toLowerCase());
}
