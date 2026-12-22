import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MOUNTS } from '../src/app';
import { OPERATIONS } from '../src/openapi/document';
import { app } from './helpers';

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}
const stackOf = (router: unknown) => (router as { stack: Layer[] }).stack;

/** Every route Express serves, as "method path". */
function servedRoutes(): string[] {
  const routes = (prefix: string, stack: Layer[]) =>
    stack.flatMap(({ route }) =>
      route
        ? Object.keys(route.methods)
            .filter((method) => method !== '_all')
            .map((method) => `${method} ${prefix}${route.path === '/' ? '' : route.path}`)
        : [],
    );
  const top = routes('', stackOf((app as unknown as { router: unknown }).router)).filter(
    // The document and the development page describe the API, they are not part of it.
    (route) => !route.includes('/openapi.json') && !route.includes('/docs'),
  );
  return [...top, ...MOUNTS.flatMap(({ path, router }) => routes(path, stackOf(router)))];
}

describe('OpenAPI document', () => {
  it('describes exactly the routes the API serves', () => {
    const documented = OPERATIONS.map((o) => `${o.method} ${o.path}`);
    expect(new Set(documented).size).toBe(documented.length);
    expect(documented.sort()).toEqual(servedRoutes().sort());
  });

  it('is valid OpenAPI and states who may call each operation', async () => {
    const res = await request(app).get('/api/v1/openapi.json').expect(200);
    await SwaggerParser.validate(
      structuredClone(res.body as Exclude<Parameters<typeof SwaggerParser.validate>[0], string>),
    );
    const doc = res.body as { paths: Record<string, Record<string, { security: object[] }>> };
    const admin = Object.entries(doc.paths).filter(([path]) => path.startsWith('/api/v1/admin'));
    for (const [, methods] of admin) {
      for (const [method, operation] of Object.entries(methods)) {
        const needs = method === 'get' ? ['accessCookie'] : ['accessCookie', 'csrfHeader'];
        expect(Object.keys(operation.security[0] ?? {})).toEqual(needs);
      }
    }
  });

  it('serves the development page with its own files only', async () => {
    const page = await request(app).get('/api/v1/docs').expect(200);
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.text).not.toMatch(/https?:\/\//);
    await request(app).get('/api/v1/docs/swagger-ui-bundle.js').expect(200);
  });
});
