// Lo lanza Claude Code en segundo plano cuando pasa algo en una sesión. Apunta una línea en el buzón de la isla y termina.
// Solo guarda la hora, qué ha pasado y una cantidad; las sesiones y los commits, como huellas. No usa la red.
// Si algo falla, calla: nunca puede estorbar al trabajo. Es JavaScript antiguo para que valga cualquier Node.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

const mark = text => createHash('sha256').update('naufragos ' + text).digest('hex').slice(0, 16);
// «idle_prompt» no cuenta: solo dice que ya había terminado y nadie le ha escrito.
const WAITS = ['permission_prompt', 'agent_needs_input', 'elicitation_dialog'];
const TEST = /\b(npm (run )?(test|check)|npm t\b|(npx |pnpm |yarn |bun |deno )?(jest|vitest|playwright test|mocha)|(pnpm|yarn|bun|deno) (run )?test|node --test|pytest|go test|cargo (test|nextest)|swift test|xcodebuild\b.*\btest|gradlew?\b.*\b(test|check|build)|mvnw?\b.*\b(test|verify|package|install)|rspec|phpunit|dotnet test|make (test|check))/;
const FAILED = /\b[1-9]\d* (failed|failing|failures?|errors?)\b|\bfail(ed|ures?)?:? [1-9]|✖|BUILD FAILED|TEST FAILED/i;
const TAG = /\bgit( -C \S+)? tag(?![^|;&]* (-l|-d|-n\d*|-v|--list|--delete|--contains|--points-at|--merged)\b) (-\S+ +)*v?\d+\.\d+/;

const sizeOf = file => { try { return statSync(file).size; } catch { return -1; } };
/** Cuándo se apuntó algo por última vez. Si aún no hay nada, ahora. */
const lastOf = file => { try { return statSync(file).mtimeMs; } catch { return Date.now(); } };
/** Los tokens que Claude ha escrito desde la última vez. Cada respuesta ocupa varias líneas con la misma cuenta. */
const count = (file, state) => {
  const size = sizeOf(file);
  if (size < 0) return null;
  if (size <= state.offset) { state.offset = size; return 0; }
  const buffer = Buffer.alloc(size - state.offset), fd = openSync(file, 'r');
  try { readSync(fd, buffer, 0, buffer.length, state.offset); } finally { closeSync(fd); }
  const end = buffer.lastIndexOf(10) + 1, said = new Map([[state.id, state.n]]);
  let answers = 0, known = 0, last = state.id;
  for (const line of buffer.subarray(0, end).toString('utf8').split('\n')) {
    if (!line.includes('"assistant"')) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type !== 'assistant' || e.isSidechain) continue;
    answers++;
    const n = e.message && e.message.usage && e.message.usage.output_tokens;
    if (typeof n !== 'number' || !e.message.id) continue;
    known++; last = mark(e.message.id); said.set(last, Math.max(said.get(last) || 0, n));
  }
  let sum = 0; for (const n of said.values()) sum += n;
  sum -= state.n; state.offset += end; state.id = last; state.n = said.get(last) || 0;
  return answers && !known ? null : sum;
};
/** El último commit, si se acaba de hacer. Sirve cuando git no ha dicho nada. */
const latest = (command, cwd) => {
  const to = /(?:^|[;&|]\s*)cd +("[^"]+"|'[^']+'|\S+)/.exec(command) || /\bgit -C +("[^"]+"|'[^']+'|\S+)/.exec(command);
  let dir = to ? to[1].replace(/^["']|["']$/g, '').replace(/^~(?=\/|$)/, homedir()) : cwd;
  if (!isAbsolute(dir)) dir = join(cwd, dir);
  const [id, at] = (spawnSync('git', ['-C', dir, 'log', '-1', '--format=%H %ct'], { encoding: 'utf8', timeout: 2000 }).stdout || '').trim().split(' ');
  return id && Date.now() / 1000 - Number(at) < 120 ? id : null;
};

const main = () => {
  // Las preguntas que la isla le hace a la IA también son sesiones: si contaran, se alimentaría a sí misma.
  if (process.env.NAUFRAGOS_CHIEF) return;
  const home = process.argv[2] || process.env.NAUFRAGOS_STATE || join(homedir(), '.naufragos');
  if (existsSync(join(home, 'sin-trabajo'))) return;
  const e = JSON.parse(readFileSync(0, 'utf8')), what = e.hook_event_name, dir = join(home, 'buzon');
  if (!e.session_id) return;
  const base = join(dir, mark(e.session_id)), flag = base + '.espera', reading = base + '.json', lock = base + '.lock';
  const add = (k, more) => appendFileSync(base + '.jsonl', JSON.stringify({ t: Date.now(), k, ...more }) + '\n');
  const wait = on => { if (on) writeFileSync(flag, ''); else rmSync(flag, { force: true }); };
  mkdirSync(dir, { recursive: true });
  // La primera vez que se ve una sesión se cuenta desde ahora, no todo su pasado.
  try { writeFileSync(reading, JSON.stringify({ offset: Math.max(0, sizeOf(e.transcript_path)), id: '', n: 0 }), { flag: 'wx' }); } catch { /* ya se conocía */ }
  const tokens = () => {
    try { mkdirSync(lock); } catch { if (Date.now() - statSync(lock).mtimeMs < 10000) return 0; }
    try { const state = JSON.parse(readFileSync(reading, 'utf8')), n = count(e.transcript_path, state); writeFileSync(reading + '.nuevo', JSON.stringify(state)); renameSync(reading + '.nuevo', reading); return n; } finally { rmSync(lock, { recursive: true, force: true }); }
  };

  if (what === 'UserPromptSubmit') { wait(false); add('start'); }
  else if (what === 'Notification') { if (WAITS.includes(e.notification_type)) { wait(true); add('wait'); } }
  else if (what === 'Stop') { wait(true); add('stop', { n: tokens() }); }
  else if (what === 'SessionEnd') { wait(false); add('end', { n: tokens() }); }
  else if (what === 'PostToolUse') {
    // Si estaba esperando, es que ya le han contestado.
    if (existsSync(flag)) { wait(false); add('go'); }
    // Y si no, una señal por minuto como mucho, para que la isla sepa que sigue trabajando.
    else if (Date.now() - lastOf(base + '.jsonl') > 60000) add('go');
    const r = e.tool_response || {}, command = e.tool_name === 'Bash' && e.tool_input && !e.tool_input.run_in_background && !r.interrupted ? String(e.tool_input.command || '') : '';
    if (!command) return;
    // Lo que va entre comillas son mensajes, no órdenes.
    const bare = command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '_').replace(/\s+/g, ' '), out = String(r.stdout || '') + '\n' + String(r.stderr || '');
    if (/\bgit\b[^|;&]*\bcommit\b/.test(bare) && !/--dry-run/.test(bare)) { const m = /^\[[^\]\n]* ([0-9a-f]{7,40})\]/m.exec(out), id = m ? m[1] : latest(command, e.cwd || '.'); if (id) add('commit', { id: mark(id.slice(0, 7)) }); }
    if (TAG.test(bare)) add('tag');
    if (TEST.test(bare) && !FAILED.test(out)) add('tests');
  }
};
try { main(); } catch { /* callar */ }
