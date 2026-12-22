// Measures pages of the production build with Lighthouse (mobile, throttled) and prints a
// Markdown table. CI adds it to the job summary. Run `pnpm e2e:build` first.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { API_URL, BASE_URL, WEB_PORT, apiEnv, webEnv } from '../settings.ts';

const e2eDir = fileURLToPath(new URL('../', import.meta.url));
const reports = `${e2eDir}lighthouse/`;
const require = createRequire(import.meta.url);
// Node runs both programs directly: no shell to mangle arguments, and kill() stops them.
const lighthouse = require.resolve('lighthouse/cli/index.js');
const webDir = fileURLToPath(new URL('../../web/', import.meta.url));
const next = createRequire(webDir + 'package.json').resolve('next/dist/bin/next');
const servers = [
  spawn(process.execPath, ['scripts/start-api.mjs'], {
    cwd: e2eDir,
    env: { ...process.env, ...apiEnv },
    stdio: 'ignore',
  }),
  spawn(process.execPath, [next, 'start', '-p', String(WEB_PORT)], {
    cwd: webDir,
    env: { ...process.env, ...webEnv },
    stdio: 'ignore',
  }),
];

async function waitFor(url) {
  for (let i = 0; i < 120; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await sleep(1000);
  }
  throw new Error(`${url} did not start`);
}

try {
  await waitFor(`${API_URL}/readyz`);
  await waitFor(`${BASE_URL}/legal/about`);
  // The menu needs a table session, as after a scan.
  const tables = JSON.parse(readFileSync(`${e2eDir}.e2e/tables.json`, 'utf8'));
  const scan = await fetch(`${BASE_URL}/api/v1/public/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: tables['Masa 2'] }),
  });
  const cookie = /qp_table=[^;]+/.exec(scan.headers.get('set-cookie') ?? '')?.[0] ?? '';
  mkdirSync(reports, { recursive: true });

  console.log('| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const page of ['menu', 'cart', 'legal/about', 'admin/login']) {
    const file = reports + page.replace('/', '-');
    const run = spawnSync(
      process.execPath,
      [
        lighthouse,
        `${BASE_URL}/${page}`,
        '--quiet',
        '--chrome-flags=--headless=new --no-sandbox',
        '--only-categories=performance,accessibility,best-practices,seo',
        `--extra-headers=${JSON.stringify({ Cookie: cookie })}`,
        '--output=json',
        '--output=html',
        `--output-path=${file}`,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' },
    );
    if (run.status !== 0)
      throw new Error(`Lighthouse failed on /${page}: ${run.stderr.slice(-500)}`);
    const result = JSON.parse(readFileSync(`${file}.report.json`, 'utf8'));
    const score = (id) => Math.round((result.categories[id]?.score ?? 0) * 100);
    const value = (id) => result.audits[id]?.displayValue ?? 'n/a';
    console.log(
      `| /${page} | ${score('performance')} | ${score('accessibility')} | ${score('best-practices')} | ${score('seo')} | ${value('largest-contentful-paint')} | ${value('total-blocking-time')} | ${value('cumulative-layout-shift')} |`,
    );
  }
} finally {
  for (const server of servers) server.kill();
}
