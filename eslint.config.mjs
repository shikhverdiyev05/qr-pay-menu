import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist',
      '**/.next',
      '**/.next-e2e',
      '**/playwright-report',
      '**/test-results',
      '**/lighthouse',
      '**/node_modules',
      '**/next-env.d.ts',
      '**/coverage',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.mjs', 'apps/web/*.mjs', 'apps/e2e/scripts/*.mjs'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      // Express 5 handles rejected promises from handlers.
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: false }],
      'no-console': 'error',
    },
  },
  // supertest types response bodies as any; the assertions check the values.
  {
    files: ['**/test/**'],
    rules: { '@typescript-eslint/no-unsafe-member-access': 'off' },
  },
  // Command line tools: printing is their output.
  {
    files: [
      '**/seed.ts',
      '**/qr.ts',
      '**/import-menu.ts',
      '**/menu-descriptions.ts',
      'apps/e2e/scripts/lighthouse.mjs',
    ],
    rules: { 'no-console': 'off' },
  },
  { files: ['**/*.mjs'], extends: [tseslint.configs.disableTypeChecked] },
  {
    files: ['apps/e2e/scripts/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', URL: 'readonly', fetch: 'readonly', console: 'readonly' },
    },
  },
);
