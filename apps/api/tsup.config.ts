import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: 'esm',
  target: 'node24',
  clean: true,
  sourcemap: true,
  // The shared package ships TypeScript sources, so it is bundled.
  noExternal: ['@qrpay/shared'],
});
