// A tiny YAML writer for dashboards: block style, short scalar lists and maps in flow style, readable strings. No dependency.
// Comments: a map key that starts with "# " writes a comment line (its value is the text, or ignored when empty); `header` adds comment lines at the top.
// Only plain data goes in (maps, lists, strings, finite numbers, booleans). yaml-parse.mjs reads back exactly what this writes.

const FLOW_WIDTH = 78;
const PLAIN = /^[A-Za-z_][A-Za-z0-9 _./:+()%-]*$/;
const RESERVED = /^(true|false|null|yes|no|on|off|y|n|~)$/i;

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isComment = (k) => k.startsWith('# ');
const isScalar = (v) => !isMap(v) && !Array.isArray(v);

/** One scalar as YAML text. Multi line strings are handled by the caller (block scalars). */
export function scalar(v) {
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`yaml-emit: not a finite number: ${v}`);
    return String(v);
  }
  if (typeof v !== 'string') throw new Error(`yaml-emit: unsupported value ${typeof v}`);
  if (
    v !== '' &&
    v === v.trim() &&
    PLAIN.test(v) &&
    !RESERVED.test(v) &&
    !v.endsWith(':') &&
    !v.includes(': ') &&
    !v.includes(' #')
  )
    return v;
  return `'${v.replaceAll("'", "''")}'`;
}

const key = (k) =>
  PLAIN.test(k) && !RESERVED.test(k) && !k.includes(':') ? k : `'${k.replaceAll("'", "''")}'`;

/** A short list or map of scalars on one line, or null when it is not one or does not fit. */
function flow(v, room) {
  let text;
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    if (!v.every((x) => isScalar(x) && !(typeof x === 'string' && x.includes('\n')))) return null;
    text = `[${v.map(scalar).join(', ')}]`;
  } else {
    const entries = Object.entries(v).filter(([k]) => !isComment(k));
    if (!entries.length) return '{}';
    if (entries.length !== Object.keys(v).length) return null;
    if (!entries.every(([, x]) => isScalar(x) && !(typeof x === 'string' && x.includes('\n'))))
      return null;
    text = `{ ${entries.map(([k, x]) => `${key(k)}: ${scalar(x)}`).join(', ')} }`;
  }
  return text.length <= room ? text : null;
}

function block(text, indent) {
  const pad = ' '.repeat(indent);
  const keep = text.endsWith('\n') ? '' : '-';
  return [
    `|${keep}`,
    ...text
      .replace(/\n$/, '')
      .split('\n')
      .map((l) => (l ? pad + l : '')),
  ];
}

function lines(v, indent) {
  const pad = ' '.repeat(indent);
  const out = [];
  if (Array.isArray(v)) {
    for (const item of v) {
      if (isScalar(item) && !(typeof item === 'string' && item.includes('\n')))
        out.push(`${pad}- ${scalar(item)}`);
      else if (typeof item === 'string') {
        const [head, ...rest] = block(item, indent + 2);
        out.push(`${pad}- ${head}`, ...rest);
      } else {
        const f = flow(item, FLOW_WIDTH - indent - 2);
        if (f) out.push(`${pad}- ${f}`);
        else {
          const inner = lines(item, indent + 2);
          out.push(`${pad}- ${inner[0].slice(indent + 2)}`, ...inner.slice(1));
        }
      }
    }
    return out;
  }
  for (const [k, x] of Object.entries(v)) {
    if (isComment(k)) {
      out.push(`${pad}${k.trimEnd()}${x ? ` ${x}` : ''}`);
      continue;
    }
    if (x === undefined) continue;
    const head = `${pad}${key(k)}:`;
    if (typeof x === 'string' && x.includes('\n')) {
      const [first, ...rest] = block(x, indent + 2);
      out.push(`${head} ${first}`, ...rest);
    } else if (isScalar(x)) out.push(`${head} ${scalar(x)}`);
    else {
      const f = flow(x, FLOW_WIDTH - head.length - 1);
      if (f) out.push(`${head} ${f}`);
      else out.push(head, ...lines(x, Array.isArray(x) ? indent : indent + 2));
    }
  }
  return out;
}

/** The YAML text of `value` (a map or a list), ending with a newline. `header` is a list of comment lines (without the leading "# "). */
export function emit(value, header = []) {
  const top = header.map((h) => (h ? `# ${h}` : '#'));
  return `${[...top, ...lines(value, 0)].join('\n')}\n`;
}
