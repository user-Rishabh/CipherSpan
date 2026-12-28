import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'dist-e2e', 'playwright-report', 'test-results']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.strict, reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // The engine must stay runnable in a Web Worker, so it cannot depend on the UI.
    files: ['src/{core,adapters,storage,types,workers}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['react', 'react-dom', 'react-router'],
          patterns: ['@/components/*', '@/hooks/*'],
        },
      ],
    },
  },
  {
    // Similar files are never the same file, so nothing here may reach what removes files.
    files: [
      'src/core/similarity/**/*.ts',
      'src/components/similar/**/*.tsx',
      'src/lib/similar-*.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@/core/staging/*',
            '@/core/cleanup/*',
            '@/core/drive-cleanup/*',
            '@/hooks/use-staging',
            '@/hooks/use-cleanup',
            '@/hooks/use-drive-cleanup',
            '@/hooks/use-review-plans',
            '@/components/staging/*',
            '@/components/cleanup/*',
            '@/components/drive-cleanup/*',
          ],
        },
      ],
    },
  },
  {
    files: ['src/core/similarity/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['react', 'react-dom', 'react-router'],
          patterns: [
            '@/components/*',
            '@/hooks/*',
            '@/core/staging/*',
            '@/core/cleanup/*',
            '@/core/drive-cleanup/*',
          ],
        },
      ],
    },
  },
  {
    // And what removes files may not know about similar ones.
    files: ['src/core/{staging,cleanup,drive-cleanup,deduplication,hashing}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['react', 'react-dom', 'react-router'],
          patterns: ['@/components/*', '@/hooks/*', '@/core/similarity/*', '@/lib/similar-list'],
        },
      ],
    },
  },
  {
    files: ['src/components/{staging,cleanup,drive-cleanup,review}/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@/core/similarity/*', '@/hooks/use-similar-images', '@/lib/similar-list'] },
      ],
    },
  },
])
