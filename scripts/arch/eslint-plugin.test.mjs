// Tests of the arch/no-di-in-render rule: resolving from the container is fine at module scope, in actions, effects and handlers, wrong in a render or a frame.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import tsParser from '@typescript-eslint/parser';
import arch from './eslint-plugin.mjs';

const linter = new Linter({ configType: 'flat' });
const lint = (code) =>
  linter
    .verify(
      code,
      [
        {
          files: ['**/*.tsx'],
          languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
          plugins: { arch },
          rules: { 'arch/no-di-in-render': 'error' },
        },
      ],
      'src/features/x/presentation/x.tsx',
    )
    .map((m) => m.message);

test('a component or a hook that resolves in its body is reported', () => {
  assert.match(
    lint('function Card() { const s = getInjection(T.S); return null; }')[0],
    /inside "Card" runs on every render/,
  );
  assert.match(lint('export const useThing = () => getInjection(T.S);')[0], /inside "useThing"/);
  assert.match(
    lint('const Card = memo(() => { getInjection(T.S); return null; });')[0],
    /inside "Card"/,
  );
});

test('module scope, actions, effects, handlers and async functions are fine', () => {
  assert.deepEqual(lint('const s = getInjection(T.S);'), []);
  assert.deepEqual(
    lint(
      'const create = () => getInjection(T.S); export const useStore = createStore(() => getInjection(T.S));',
    ),
    [],
  );
  assert.deepEqual(
    lint(
      'function Card() { useEffect(() => { getInjection(T.S); }, []); const h = () => getInjection(T.S); return null; }',
    ),
    [],
  );
  assert.deepEqual(lint('export async function useTexture() { return getInjection(T.S); }'), []);
  assert.deepEqual(lint('export function GET() { return getInjection(T.S); }'), []);
});

test('a useFrame callback and a store selector are reported', () => {
  assert.match(
    lint('function Scene() { useFrame(() => { getInjection(T.S); }); return null; }')[0],
    /useFrame callback runs every frame/,
  );
  assert.match(
    lint('const x = useItemStore((s) => getInjection(T.S) && s.a);')[0],
    /store selector/,
  );
});
