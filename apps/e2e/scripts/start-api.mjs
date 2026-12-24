// Prepares the database as a deploy would (indexes, then the demo data) and starts the built API.
// Writes the QR tokens of the demo tables for the tests, because nothing in the API lists them
// without signing in.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const apiDir = fileURLToPath(new URL('../../api/', import.meta.url));
const stateDir = fileURLToPath(new URL('../.e2e/', import.meta.url));

function run(args, extraEnv = {}) {
  const { status } = spawnSync(process.execPath, args, {
    cwd: apiDir,
    env: { ...process.env, ...extraEnv },
    stdio: 'inherit',
  });
  if (status !== 0) process.exit(status ?? 1);
}

run(['dist/db-indexes.js']);
// The seed refuses to run in production, where it would create demo accounts.
run(['--import', 'tsx', 'src/seed.ts', '--reset', '--no-images'], { NODE_ENV: 'development' });

const mongoose = createRequire(apiDir + 'package.json')('mongoose');
await mongoose.connect(process.env.MONGODB_URI);
const tables = await mongoose.connection.db
  .collection('tables')
  .find({}, { projection: { name: 1, qrToken: 1, number: 1, code: 1 } })
  .toArray();
await mongoose.disconnect();
mkdirSync(stateDir, { recursive: true });
// The seed made new accounts, so the authenticators of the last run are void.
rmSync(stateDir + 'totp.json', { force: true });
writeFileSync(
  stateDir + 'tables.json',
  JSON.stringify(
    Object.fromEntries(
      tables.map((t) => [t.name, { token: t.qrToken, path: `/masa/${t.number}/${t.code}` }]),
    ),
  ),
);

const server = spawn(process.execPath, ['--enable-source-maps', 'dist/server.js'], {
  cwd: apiDir,
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', (code) => process.exit(code ?? 0));
