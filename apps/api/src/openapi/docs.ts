import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import express, { Router } from 'express';

// Served at /api/v1/docs, so ./docs/file is the file at the root of this router.
const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>QR Pay Menu API</title>
    <link rel="stylesheet" href="./docs/swagger-ui.css" />
  </head>
  <body>
    <div id="ui"></div>
    <script src="./docs/swagger-ui-bundle.js"></script>
    <script src="./docs/start.js"></script>
  </body>
</html>`;

const START = `SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#ui', withCredentials: true });`;

/** Swagger UI from the swagger-ui-dist development dependency, without any outside host. */
export function docsPage(): Router {
  const files = dirname(createRequire(import.meta.url).resolve('swagger-ui-dist/package.json'));
  const router = Router();
  router.use((_req, res, next) => {
    // The page needs scripts and styles, which the JSON-only default policy forbids.
    res.set(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
    );
    next();
  });
  router.get('/', (_req, res) => res.type('html').send(PAGE));
  router.get('/start.js', (_req, res) => res.type('js').send(START));
  router.use(express.static(files, { index: false }));
  return router;
}
