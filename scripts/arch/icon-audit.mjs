#!/usr/bin/env node
// Icon-only audit: every native button, link or role=button (and DockButton) in src/**/*.tsx whose only content is an icon (or a glyph such as a cross), by how it is named:
// aria-label (or aria-labelledby), title (a tooltip fallback only), a wrapper's required `label` (DockButton), a props spread (unknown), or nothing. A hover tip written as data-tip is NOT a name.
//   node scripts/arch/icon-audit.mjs            prints the markdown report
//   node scripts/arch/icon-audit.mjs --write    writes docs/ux-icon-audit.md
//   node scripts/arch/icon-audit.mjs --count    prints just the number of unnamed controls
// Static (the TypeScript parser), so it is repeatable and needs no browser; a label built at run time (aria-label={x}) counts as a name. docs/design-system.md (icon rules) says what the fix is.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { listFiles } from './lib/repo.mjs';

const NATIVE = new Set(['button', 'a', 'summary']);
const GLYPH =
  /^[\s\u00d7\u2715\u2716+\-\u2212<>\u2039\u203a\u2190-\u2193\u2026\u2022\u25b2\u25bc\u25c0\u25b6xX]*$/;
const WRAPPERS = new Set(['DockButton']);
const ALLOWED =
  /^(X|XCircle|Caret\w*|Arrow(Left|Right|Up|Down|UUpLeft|UUpRight|Clockwise|CounterClockwise)|Plus\w*|Minus\w*|Trash|Pencil\w*|Check\w*|DotsThree\w*|Play|Pause|Skip\w*|Copy|svg)$/;
const ROLES = /^(button|tab|switch|menuitem|checkbox|radio)$/;

/** What each common Phosphor icon means as a control name (the rest: the icon name in words, marked "check"). */
export const LABELS = {
  X: 'Close',
  XCircle: 'Close',
  CaretLeft: 'Back',
  CaretRight: 'Next',
  CaretUp: 'Collapse',
  CaretDown: 'Expand',
  ArrowLeft: 'Back',
  ArrowRight: 'Next',
  ArrowUp: 'Move up',
  ArrowDown: 'Move down',
  ArrowClockwise: 'Refresh',
  ArrowCounterClockwise: 'Undo',
  ArrowUUpLeft: 'Undo',
  ArrowUUpRight: 'Redo',
  Plus: 'Add',
  PlusCircle: 'Add',
  Minus: 'Remove one',
  Trash: 'Delete',
  PencilSimple: 'Edit',
  Pencil: 'Edit',
  Copy: 'Duplicate',
  Check: 'Confirm',
  CheckCircle: 'Done',
  Gear: 'Settings',
  GearSix: 'Settings',
  DotsThree: 'More actions',
  DotsThreeVertical: 'More actions',
  MagnifyingGlass: 'Search',
  Star: 'Favourite',
  Play: 'Play',
  Pause: 'Pause',
  SkipBack: 'Previous',
  SkipForward: 'Next',
  SpeakerHigh: 'Volume',
  SpeakerSlash: 'Mute',
  Eye: 'Show',
  EyeSlash: 'Hide',
  Lock: 'Lock',
  LockOpen: 'Unlock',
  Bell: 'Notifications',
  House: 'Home',
  Info: 'More information',
  Export: 'Export',
  DownloadSimple: 'Download',
  UploadSimple: 'Upload',
  FloppyDisk: 'Save',
  ArrowsOut: 'Full screen',
  Power: 'Power',
};

const words = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
const iconOf = (tag) => (tag.endsWith('Icon') ? tag.slice(0, -4) : null);
const tagOf = (el) => (ts.isJsxElement(el) ? el.openingElement : el).tagName.getText();

/** 'icon' | 'text' | 'none' for one JSX child; dynamic expressions count as text (a name may come out of them). */
function classify(node, icons) {
  if (ts.isJsxText(node))
    return !node.text.trim() ? 'none' : GLYPH.test(node.text) ? 'icon' : 'text';
  if (ts.isJsxExpression(node)) {
    const e = node.expression;
    if (!e) return 'none';
    if (ts.isConditionalExpression(e))
      return merge([classifyExpr(e.whenTrue, icons), classifyExpr(e.whenFalse, icons)]);
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
      return classifyExpr(e.right, icons);
    return classifyExpr(e, icons);
  }
  if (ts.isJsxSelfClosingElement(node) || ts.isJsxElement(node)) {
    const tag = tagOf(node);
    const icon = iconOf(tag);
    if (icon) return (icons.push(icon), 'icon');
    if (tag === 'svg') return (icons.push('svg'), 'icon');
    if (ts.isJsxSelfClosingElement(node)) return tag === 'i' ? 'icon' : 'text';
    return merge(node.children.map((c) => classify(c, icons)));
  }
  if (ts.isJsxFragment(node)) return merge(node.children.map((c) => classify(c, icons)));
  return 'text';
}
function classifyExpr(e, icons) {
  while (ts.isParenthesizedExpression(e)) e = e.expression;
  if (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e) || ts.isJsxFragment(e))
    return classify(e, icons);
  if (e.kind === ts.SyntaxKind.NullKeyword || e.kind === ts.SyntaxKind.FalseKeyword) return 'none';
  return 'text';
}
function merge(kinds) {
  if (kinds.includes('text')) return 'text';
  return kinds.includes('icon') ? 'icon' : 'none';
}

const attr = (opening, name) =>
  opening.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name);

const literal = (opening, name) => {
  const init = attr(opening, name)?.initializer;
  if (!init) return null;
  const m = /^\{?\s*(["'`])([^"'`]*)\1\s*\}?$/.exec(init.getText());
  return m && !m[2].includes('${') ? m[2] : '(computed)';
};

/** How a control is named: label (a wrapper that requires one), aria-label, title (tooltip fallback only), spread (props may carry it), none. */
function nameOf(opening) {
  const tag = opening.tagName.getText();
  if (WRAPPERS.has(tag)) return ['label', literal(opening, 'label') ?? ''];
  for (const n of ['aria-label', 'aria-labelledby'])
    if (attr(opening, n)) return ['aria-label', literal(opening, n) ?? ''];
  if (attr(opening, 'title')) return ['title', literal(opening, 'title') ?? ''];
  if (opening.attributes.properties.some((p) => ts.isJsxSpreadAttribute(p))) return ['spread', ''];
  return ['none', ''];
}

/** Every icon-only control of one file: [{ line, tag, icons, how, name, tip, className }]. */
export function auditFile(path, text) {
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  (function walk(node) {
    if (ts.isJsxElement(node)) {
      const opening = node.openingElement;
      const tag = opening.tagName.getText();
      const role = literal(opening, 'role');
      if (NATIVE.has(tag) || WRAPPERS.has(tag) || (role && ROLES.test(role))) {
        const icons = [];
        if (merge(node.children.map((c) => classify(c, icons))) === 'icon') {
          const [how, name] = nameOf(opening);
          out.push({
            line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1,
            tag,
            icons: [...new Set(icons)],
            how,
            name,
            tip: literal(opening, 'data-tip') ?? '',
            className: literal(opening, 'className') ?? '',
          });
        }
      }
    }
    ts.forEachChild(node, walk);
  })(sf);
  return out;
}

const proposed = (r) => {
  if (r.name && r.name !== '(computed)') return r.name;
  if (r.tip && r.tip !== '(computed)') return r.tip;
  const hits = r.icons.map((i) => LABELS[i]).filter(Boolean);
  if (hits.length) return hits[0];
  return r.icons.length ? `${words(r.icons[0])} (check)` : 'name it';
};
const allowed = (r) => r.icons.length > 0 && r.icons.every((i) => ALLOWED.test(i));
const where = (r) => `${r.path}:${r.line}`;
const el = (r) =>
  `${r.tag}${r.className && r.className !== '(computed)' ? ` .${r.className.split(' ')[0]}` : ''}`;
const folder = (r) => r.path.split('/').slice(0, 3).join('/');

function table(rows, cols, cell) {
  if (!rows.length) return ['None.', ''];
  return [
    `| ${cols.join(' | ')} |`,
    `|${cols.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${cell(r).join(' | ')} |`),
    '',
  ];
}

export function report(rows) {
  const by = (f) => rows.filter(f);
  const none = by((r) => r.how === 'none');
  const spread = by((r) => r.how === 'spread');
  const title = by((r) => r.how === 'title');
  const dock = by((r) => r.how === 'label');
  const aria = by((r) => r.how === 'aria-label');
  const iconOk = aria.filter(allowed);
  const review = aria.filter((r) => !allowed(r));
  const counts = new Map();
  for (const r of rows) counts.set(folder(r), (counts.get(folder(r)) ?? 0) + 1);
  return [
    '# Icon-only controls',
    '',
    `Every button, link or role=button under src that shows only an icon (or a glyph such as a cross), found with a static scan (the TypeScript parser) of every .tsx: **${rows.length} controls**. Phase 0 of [ux-redesign-plan.md](ux-redesign-plan.md) asks for it; the rules it checks against are "Icon rules" in [design-system.md](design-system.md): an icon-only control needs an accessible name (\`aria-label\`) and a pointer tooltip, and navigation icons need a visible label too. A \`data-tip\` (our hover label) is not an accessible name; a name built at run time counts as named. Regenerate with \`node scripts/arch/icon-audit.mjs --write\`. Paths are plain text on purpose: a later file move does not break the doc path check. This is a snapshot, re-run it after each phase.`,
    '',
    '| Status | Count | What to do |',
    '|---|---|---|',
    `| No accessible name | ${none.length} | add \`aria-label\` (listed below, none expected) |`,
    `| Props spread, name unknown | ${spread.length} | check that the spread carries an \`aria-label\` |`,
    `| Tooltip only (\`title\`, no \`aria-label\`) | ${title.length} | add \`aria-label\` with the same text |`,
    `| Dock buttons (\`DockButton\`, named by its required \`label\`) | ${dock.length} | the icon wall of phase 2: each becomes a labelled tile in the Tools sheet |`,
    `| \`aria-label\`, icon is a standard action (close, back, step, add, delete, edit) | ${iconOk.length} | fine as icon-only; keep the pointer tooltip |`,
    `| \`aria-label\`, icon is not a standard action | ${review.length} | review: a visible label, or a place in the Tools sheet or a labelled group |`,
    '',
    'By folder (all statuses):',
    '',
    ...table(
      [...counts].sort((a, b) => b[1] - a[1]),
      ['Folder', 'Icon-only controls'],
      ([d, n]) => [d, n],
    ),
    '## No accessible name',
    '',
    ...(none.length || spread.length
      ? table(
          [...none, ...spread],
          ['Where', 'Element', 'Icon', 'Status', 'Proposed label'],
          (r) => [where(r), el(r), r.icons.join(', '), r.how, proposed(r)],
        )
      : [
          'None. Every native icon-only control carries an `aria-label`, a `title`, or a wrapper that requires a label.',
          '',
        ]),
    '## Tooltip only: add aria-label',
    '',
    ...table(title, ['Where', 'Element', 'Icon', 'Proposed aria-label'], (r) => [
      where(r),
      el(r),
      r.icons.join(', '),
      proposed(r),
    ]),
    '## Review: icon-only with an aria-label, icon is not a standard action',
    '',
    'Proposed label is the current accessible name; the question is whether the icon alone is enough on the screen.',
    '',
    ...table(review, ['Where', 'Element', 'Icon', 'Name today'], (r) => [
      where(r),
      el(r),
      r.icons.join(', '),
      proposed(r),
    ]),
    '## Dock buttons (the icon wall)',
    '',
    ...table(dock, ['Where', 'Icon', 'Label'], (r) => [
      where(r),
      r.icons.join(', '),
      r.name || '(computed)',
    ]),
  ].join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const rows = [];
  for (const path of listFiles().filter((f) => /^src\/.*\.tsx$/.test(f)))
    for (const r of auditFile(path, readFileSync(path, 'utf8'))) rows.push({ path, ...r });
  const unnamed = rows.filter((r) => r.how === 'none' || r.how === 'spread').length;
  if (argv.includes('--count')) return console.log(unnamed);
  const md = report(rows);
  if (argv.includes('--write')) {
    writeFileSync('docs/ux-icon-audit.md', `${md}\n`);
    console.log(
      `docs/ux-icon-audit.md: ${rows.length} icon-only controls, ${unnamed} without a name`,
    );
  } else console.log(md);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
