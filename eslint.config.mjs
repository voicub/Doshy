import tseslint from 'typescript-eslint';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import arch from './scripts/arch/eslint-plugin.mjs';

// The architecture rules (docs/architecture.md) are errors in src/features, src/core and test. The folders that still
// hold unmigrated code (LEGACY) get them as warnings: `npm run lint` hides warnings, `npm run lint:all` shows them.
const LEGACY = [
  'src/lib/**',
  'src/components/**',
  'src/app/**',
  'test/lib/**',
  'test/components/**',
  'test/app/**',
];
const STRICT_LOGIC = ['src/features/**', 'src/core/**'];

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
      'arch/legacy-imports': 'warn',
    },
  },
  {
    // files about <= 300 lines: a warning, split by topic when you are in the file anyway
    files: STRICT_LOGIC,
    rules: { 'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }] },
  },
  {
    files: LEGACY,
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'warn',
      'no-restricted-syntax': [
        'warn',
        {
          selector:
            "TSTypeReference[typeName.name='ReturnType'] > TSTypeParameterInstantiation > TSTypeQuery",
          message: 'Name the type instead of ReturnType<typeof fn>.',
        },
      ],
      'arch/imports': 'warn',
      'arch/filename': 'warn',
      // pre-existing findings of the old code; they are fixed when the feature moves
      'react-hooks/rules-of-hooks': 'warn',
      '@next/next/no-html-link-for-pages': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // the logger implementation legitimately uses console as its transport
    files: ['src/core/services/logger/**'],
    rules: { 'no-console': 'off' },
  },
);
