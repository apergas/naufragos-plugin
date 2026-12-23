// Lo que lanza la skill. Es JavaScript antiguo a propósito: con un Node viejo, el juego ni siquiera se puede leer.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number), args = process.argv.slice(2);
if (major < 22 || (major === 22 && minor < 18)) {
  console.log(`Náufragos necesita Node.js 22.18 o posterior y aquí está el ${process.versions.node}. Se instala desde https://nodejs.org`);
  process.exitCode = 1;
} else process.exitCode = spawnSync(process.execPath, [fileURLToPath(new URL('./island.ts', import.meta.url)), ...args], { stdio: 'inherit' }).status ?? 1;
