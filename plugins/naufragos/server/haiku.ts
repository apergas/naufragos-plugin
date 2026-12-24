import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Los modelos que se pueden elegir. Haiku gasta entre 15 y 30 veces menos que los otros. */
export const MODELS = ['haiku', 'sonnet', 'opus'] as const;
export type Model = typeof MODELS[number];
export const isModel = (m: unknown): m is Model => MODELS.some(x => x === m);

export interface Reply { model?: Model; ok: boolean; text: string; /** Lo que costaría fuera de la suscripción, en dólares. Solo sirve para comparar. */ cost: number; seconds: number }
/** `system` dice quién contesta. Sin él, el guionista de los dilemas. */
export type Launch = (prompt: string, system?: string) => Promise<Reply>;

const KEEP = ['HOME', 'PATH', 'USER', 'TMPDIR', 'LANG', 'SHELL'];
/**
 * Solo pasan estas variables: así una clave de pago que haya en la terminal nunca llega.
 * `NAUFRAGOS_CHIEF` marca estas sesiones para que `plugin/aviso.mjs` no las cuente como trabajo.
 * En el proyecto se usa siempre la cuenta de `~/.claude-ciudad`; con `NAUFRAGOS_ACCOUNT=own` (el plugin), la de Claude Code de cada persona.
 */
export const cleanEnv = (env: NodeJS.ProcessEnv): Record<string, string> =>
  ({ ...Object.fromEntries(KEEP.flatMap(k => env[k] === undefined ? [] : [[k, env[k]!]])), NAUFRAGOS_CHIEF: '1', ...(env.NAUFRAGOS_ACCOUNT !== 'own' ? { CLAUDE_CONFIG_DIR: join(env.HOME ?? '', '.claude-ciudad') } : env.CLAUDE_CONFIG_DIR ? { CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR } : {}) });

export const SYSTEM = 'Eres el guionista de una serie tranquila y divertida sobre los náufragos de una isla. Decides como lo haría cada persona con su carácter, no lo más sensato. Las frases son cortas, naturales y en español de España, como dichas en voz alta. Respondes solo con el JSON que se te pide, sin nada más.';

const run = (command: string, args: string[], input: string, timeout: number): Promise<{ code: number | null; out: string }> => new Promise(resolve => {
  const dir = mkdtempSync(join(tmpdir(), 'isla-'));
  let out = '', over = false;
  const end = (code: number | null): void => { if (over) return; over = true; clearTimeout(timer); rmSync(dir, { recursive: true, force: true }); resolve({ code, out }); };
  writeFileSync(join(dir, 'mcp.json'), '{"mcpServers":{}}');
  const child = spawn(command, args.map(a => a === '{mcp}' ? join(dir, 'mcp.json') : a), { cwd: dir, env: cleanEnv(process.env), stdio: ['pipe', 'pipe', 'ignore'] });
  const timer = setTimeout(() => { child.kill('SIGKILL'); end(null); }, timeout);
  child.stdout.setEncoding('utf8').on('data', (d: string) => { out += d; });
  child.stdin.on('error', () => {}); child.stdin.end(input);
  child.on('error', () => end(null)); child.on('close', end);
});

const record = (text: string): Record<string, unknown> => { try { const o: unknown = JSON.parse(text); return typeof o === 'object' && o !== null ? o as Record<string, unknown> : {}; } catch { return {}; } };

/** Pregunta al modelo en una sesión sin herramientas, sin ajustes y en una carpeta vacía. */
export const launcher = (model: Model = 'haiku', command = 'claude', timeout = 40_000): Launch => async (prompt, system = SYSTEM) => {
  const from = performance.now();
  const { code, out } = await run(command, ['-p', '--model', model, '--effort', 'low', '--tools', '', '--strict-mcp-config', '--mcp-config', '{mcp}', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--system-prompt', system, '--output-format', 'json', '--max-budget-usd', model === 'haiku' ? '0.05' : '0.25'], prompt, timeout);
  const r = record(out);
  return { model, ok: code === 0 && r.is_error !== true && typeof r.result === 'string', text: typeof r.result === 'string' ? r.result : '', cost: typeof r.total_cost_usd === 'number' ? r.total_cost_usd : 0, seconds: (performance.now() - from) / 1000 };
};

/** Solo vale una cuenta con suscripción: con cualquier otra cosa, decide el código. */
export const subscribed = async (command = 'claude'): Promise<boolean> => {
  const r = record((await run(command, ['auth', 'status'], '', 15_000)).out);
  return r.loggedIn === true && r.authMethod === 'claude.ai' && r.apiProvider === 'firstParty' && typeof r.subscriptionType === 'string';
};
