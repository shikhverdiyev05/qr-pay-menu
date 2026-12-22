import { defineConfig } from 'tsup';

export default defineConfig({
  // db-indexes runs as a deploy step, from the same image.
  entry: ['src/server.ts', 'src/db-indexes.ts'],
  format: 'esm',
  target: 'node24',
  clean: true,
  sourcemap: true,
  // The shared package ships TypeScript sources, so it is bundled.
  noExternal: ['@qrpay/shared'],
});
