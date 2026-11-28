// Finds and resolves module specifiers in TypeScript and JavaScript sources, and writes them back in the canonical
// form. Shared by move.mjs and feature-map.mjs. Uses the TypeScript compiler API (the `typescript` package in
// node_modules is the JS API build; the native TypeScript 7 only provides the `tsc` binary).
import { createRequire } from 'node:module';
import path from 'node:path';

const ts = createRequire(import.meta.url)('typescript');

const EXTENSIONS = ['.ts', '.tsx', '.mjs', '.js', '.css', '.json'];
const STRIPPED = new Set(['.ts', '.tsx']);
const MOCK_CALLS = new Set(['mock', 'doMock', 'importActual', 'importMock', 'unmock']);

/** Every module specifier literal in a source text: `{ start, end, spec, kind }` (start/end cover the literal text without quotes). */
export function scanSpecifiers(file, text) {
  const kind = file.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : file.endsWith('.mjs') || file.endsWith('.js')
      ? ts.ScriptKind.JS
      : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const add = (node, how) => {
    if (!node || !(ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return;
    found.push({
      start: node.getStart(sf) + 1,
      end: node.getEnd() - 1,
      spec: node.text,
      kind: how,
    });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      add(node.moduleSpecifier, 'import');
    else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    )
      add(node.moduleReference.expression, 'import');
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      add(node.argument.literal, 'import');
    else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const first = node.arguments[0];
      if (callee.kind === ts.SyntaxKind.ImportKeyword) add(first, 'import');
      else if (ts.isIdentifier(callee) && callee.text === 'require') add(first, 'import');
      else if (
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        ['vi', 'jest'].includes(callee.expression.text) &&
        MOCK_CALLS.has(callee.name.text)
      )
        add(first, 'import');
    } else if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'URL' &&
      node.arguments?.length === 2
    ) {
      const base = node.arguments[1];
      if (ts.isPropertyAccessExpression(base) && base.getText(sf) === 'import.meta.url')
        add(node.arguments[0], 'url');
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** The repo path a specifier of `importer` points to, searched in `files` (a Set of repo paths), or null. */
export function resolveSpecifier(importer, spec, files, kind = 'import') {
  let base;
  if (spec.startsWith('@/')) base = `src/${spec.slice(2)}`;
  else if (spec.startsWith('@test/')) base = `test/${spec.slice(6)}`;
  else if (spec.startsWith('.'))
    base = path.posix.normalize(path.posix.join(path.posix.dirname(importer), spec));
  else return null;
  if (files.has(base)) return base;
  for (const ext of EXTENSIONS) if (files.has(base + ext)) return base + ext;
  for (const ext of EXTENSIONS) if (files.has(`${base}/index${ext}`)) return `${base}/index${ext}`;
  return null;
}

/** Canonical specifier for `target` seen from `importer`: `./x` inside the same folder tree, else the `@/` or `@test/` alias. */
export function canonicalSpecifier(importer, target, kind = 'import') {
  const ext = path.posix.extname(target);
  let noExt = STRIPPED.has(ext) ? target.slice(0, -ext.length) : target;
  if (STRIPPED.has(ext) && noExt.endsWith('/index')) noExt = noExt.slice(0, -'/index'.length);
  const fromDir = path.posix.dirname(importer);
  if (kind === 'url') {
    const rel = path.posix.relative(fromDir, target);
    return rel.startsWith('.') ? rel : `./${rel}`;
  }
  const rel = path.posix.relative(fromDir, noExt);
  if (!rel.startsWith('..') && !path.posix.isAbsolute(rel))
    return rel.startsWith('.') ? rel : `./${rel}`;
  if (noExt.startsWith('src/')) return `@/${noExt.slice(4)}`;
  if (noExt.startsWith('test/')) return `@test/${noExt.slice(5)}`;
  return rel;
}

/** Applies `[{start,end,text}]` replacements to a text (non overlapping). */
export function applyEdits(text, edits) {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.start - a.start))
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/** CSS `@import "./x.css"` specifiers (relative only). */
export function scanCssImports(text) {
  const found = [];
  for (const m of text.matchAll(/@import\s+(?:url\(\s*)?(['"])(\.[^'"]+)\1/g)) {
    const start = m.index + m[0].indexOf(m[2]);
    found.push({ start, end: start + m[2].length, spec: m[2], kind: 'url' });
  }
  return found;
}
