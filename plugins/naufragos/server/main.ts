/**
 * La isla en marcha: node server/main.ts [--nueva] [--semilla=N] [--dias=N] [--ritmo=N] [--ia] [--modelo=M] [--apagar=N]
 * `--dias` adelanta una isla nueva y `--ritmo` acelera el tiempo; sirven para probar.
 * Con `--ia`, un modelo de Claude decide los planes y los dilemas con la cuenta personal; sin ella, decide el código. Es Haiku, si `--modelo` no dice otro.
 * Con `--apagar`, se guarda y se para sola tras esos minutos sin ninguna página abierta.
 */
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { DAY, MINUTES_PER_SECOND } from '../engine/clock.ts';
import { allAsleep, step } from '../engine/step.ts';
import { makeStep } from './guard.ts';
import { EVERY, NOTES, makeLog, sizeOf } from './health.ts';
import type { Note } from './health.ts';
import { LETTER, advise } from '../engine/village.ts';
import type { World } from '../engine/world.ts';
import { MODELS, isModel, launcher, subscribed } from './haiku.ts';
import { makeMind } from './mind.ts';
import { archive, begin, load, save } from './store.ts';

const args = process.argv.slice(2), option = (name: string): number | null => { const v = args.find(a => a.startsWith(`--${name}=`))?.split('=')[1]; return v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null; };
const dir = process.env.NAUFRAGOS_STATE ?? new URL('../state', import.meta.url).pathname, port = Number(process.env.NAUFRAGOS_PORT ?? 4400);

const model = args.find(a => a.startsWith('--modelo='))?.split('=')[1] ?? 'haiku';
if (!isModel(model)) { console.error(`--modelo debe ser ${MODELS.join(', ')}.`); process.exit(1); }

const open = (): ReturnType<typeof begin> => {
  if (!args.includes('--nueva')) { const old = load(dir); if (old) return old; }
  const kept = archive(dir), fresh = begin(option('semilla') ?? Math.floor(Math.random() * 1e6));
  for (let k = 0; k < (option('dias') ?? 0) * DAY; k++) step(fresh.world, fresh.site);
  save(dir, fresh.world);
  return kept ? { ...fresh, note: `${fresh.note} La anterior está en ${kept}.` } : fresh;
};
const { world, site, note } = open();

// Con el tiempo acelerado no se pregunta: se gastarían las consultas del día en un momento.
const mind = args.includes('--ia') && !option('ritmo') ? makeMind(world, dir, launcher(model), () => subscribed()) : null;

const born = performance.now(), write = makeLog(dir, 'salud.jsonl', NOTES);
let late = 0, noted = performance.now();
const health = (kind: Note['kind'], text?: string): void => {
  const line: Note = { at: new Date().toISOString(), kind, up: Math.round((performance.now() - born) / 60_000), rss: Math.round(process.memoryUsage().rss / 1e5) / 10, minute: world.minute, people: world.people.length, era: world.era.number, world: JSON.stringify(world).length, disk: sizeOf(dir), asked: mind?.asked() ?? 0, late: Math.round(late), ...(text ? { text } : {}) };
  // Con el disco lleno tampoco se puede apuntar: se dice y se sigue.
  try { write(line); } catch (e) { console.error('Salud:', e instanceof Error ? e.message : e); }
  late = 0; noted = performance.now();
};
const fault = (text: string): void => { console.error(text); health('fault', text); };
const keep = (): void => { try { save(dir, world); } catch (e) { fault(`No se puede guardar: ${e instanceof Error ? e.message : e}`); } };
const advance = makeStep(world, site, () => load(dir)?.world ?? null, fault);
/** Lo que puede quedar por leer en una pestaña dormida antes de cortarla. El navegador vuelve a conectar solo. */
const BEHIND = 4e6;

const listeners = new Set<ServerResponse>();
/** Lo último que se ha enviado de cada parte del mundo: solo viaja lo que cambia. */
const sent: Partial<Record<keyof World, string>> = {};
const HIDDEN: readonly string[] = ['said', 'rng'];
const parts = (): [keyof World, string][] => (Object.keys(world) as (keyof World)[]).filter(k => !HIDDEN.includes(k)).map(k => [k, JSON.stringify(world[k])]);
const join = (list: [string, string][], every: number): string => `{"every":${every},"mind":"${mind?.state() ?? 'code'}","world":{${list.map(([k, v]) => `"${k}":${v}`).join(',')}}}`;

const rush = Math.max(1, option('ritmo') ?? 1), pace = (): number => 1000 / MINUTES_PER_SECOND / rush / (!world.people.length ? 4 : allAsleep(world) ? 2 : 1);
const idle = (option('apagar') ?? Infinity) * 60_000, version = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
let watched = performance.now();
let every = pace(), last = performance.now(), timer: NodeJS.Timeout;
const beat = (): void => {
  try { advance(); } catch (e) { fault(e instanceof Error ? e.message : String(e)); process.exit(1); }
  try { mind?.look(); } catch (e) { fault(`IA: ${e instanceof Error ? e.message : e}`); }
  if (world.minute % 60 === 0) keep();
  every = pace();
  const changed = parts().filter(([k, v]) => sent[k] !== v);
  for (const [k, v] of changed) sent[k] = v;
  const message = `data: ${join(changed, every)}\n\n`;
  for (const l of listeners) if (l.writableLength > BEHIND) { listeners.delete(l); l.destroy(); } else l.write(message);
  // Se cuenta desde el paso anterior para no ir perdiendo tiempo. Tras dormirse el Mac no se recupera lo perdido.
  const now = performance.now();
  if (listeners.size) watched = now; else if (now - watched > idle) { console.log('Nadie mira la isla: guardada y parada.'); stop(); return; }
  late = Math.max(late, now - last - every);
  if (now - noted > EVERY * 60_000) health('sample');
  last = now - last > every * 3 ? now : last + every;
  timer = setTimeout(beat, Math.max(0, last + every - now));
};

/** Guarda lo que se le escribe al jefe. Solo vale desde esta página: otra web abierta en el navegador no puede mandarlo. */
const receive = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
  const end = (code: number, body: object): void => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body)); }, home = [`127.0.0.1:${port}`, `localhost:${port}`], { host = '', origin } = req.headers;
  if (!home.includes(host) || (origin !== undefined && !home.some(h => origin === `http://${h}`)) || !req.headers['content-type']?.startsWith('application/json')) return end(403, {});
  let body = '';
  req.setEncoding('utf8');
  for await (const part of req) if ((body += part).length > LETTER * 10) return end(413, {});
  let text: unknown;
  try { text = (JSON.parse(body) as { text?: unknown } | null)?.text; } catch { /* no vale */ }
  if (typeof text !== 'string') return end(400, {});
  advise(world, text); keep(); end(200, { mind: mind?.state() ?? 'code' });
};

const FILES: Record<string, string> = { '/index.html': 'text/html', '/main.js': 'text/javascript', '/style.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/^\/$/, '/index.html');
  if (path === '/mundo') { res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(join(parts(), every)); return; }
  if (path === '/vida') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ app: 'naufragos', pid: process.pid, version, model, watching: listeners.size })); return; }
  if (path === '/pasos') {
    // El primer mensaje lleva el mundo entero: al reconectar no hace falta nada más.
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' }).write(`retry: 1000\ndata: ${join(parts(), every)}\n\n`);
    listeners.add(res); req.on('close', () => listeners.delete(res)); return;
  }
  if (path === '/mensaje' && req.method === 'POST') { await receive(req, res).catch(() => res.destroy()); return; }
  const type = FILES[path];
  if (!type) { res.writeHead(404).end(); return; }
  try { res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(await readFile(new URL(`../dist${path}`, import.meta.url))); } catch { res.writeHead(404).end(); }
});
server.on('error', e => { console.error((e as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `El puerto ${port} está ocupado: ¿hay otra isla en marcha?` : e.message); process.exit(1); });
server.listen(port, '127.0.0.1', () => { console.log(`Náufragos en http://127.0.0.1:${port}\n${note}`); health('start', note); timer = setTimeout(beat, every); });

const stop = (): void => { clearTimeout(timer); keep(); health('stop'); for (const l of listeners) l.end(); server.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
