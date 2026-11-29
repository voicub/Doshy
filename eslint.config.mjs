import tseslint from 'typescript-eslint';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import arch from './scripts/arch/eslint-plugin.mjs';

// The architecture rules (docs/architecture.md) are errors everywhere (src and test). Only the size of a file and the
// hook dependency list are warnings: `npm run lint` hides warnings, `npm run lint:all` shows them.

export default tseslint.config(
  {
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'offline-cache/**',
      'coverage/**',
      'next-env.d.ts',
      'public/**',
      'scripts/**',
      'custom_components/**',
      'doshy/**',
      'dist/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      '@next/next': nextPlugin,
      'react-hooks': reactHooks,
      '@typescript-eslint': tseslint.plugin,
      arch,
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "TSTypeReference[typeName.name='ReturnType'] > TSTypeParameterInstantiation > TSTypeQuery",
          message: 'Name the type instead of ReturnType<typeof fn>.',
        },
      ],
      'arch/imports': 'error',
      'arch/filename': 'error',
      'arch/no-di-in-render': 'error',
    },
  },
  {
    // files of about 300 lines or less: a warning, split by topic when you are in the file anyway
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }] },
  },
  {
    // the logger implementation legitimately uses console as its transport
    files: ['src/core/services/logger/**'],
    rules: { 'no-console': 'off' },
  },
);
