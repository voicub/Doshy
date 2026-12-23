// A reader for the YAML subset yaml-emit.mjs writes (and that Home Assistant dashboards use): block maps and lists, flow lists and maps, plain, single and double
// quoted scalars, literal block scalars (| and |-), full line comments. Anchors, tags, multi documents and folded scalars are not supported and throw.

const fail = (n, msg) => {
  throw new Error(`yaml-parse: line ${n}: ${msg}`);
};

function plain(text, n) {
  const t = text.trim();
  if (t === '') return null;
  if (t[0] === "'") {
    if (!t.endsWith("'") || t.length < 2) fail(n, `unterminated quote: ${t}`);
    return t.slice(1, -1).replaceAll("''", "'");
  }
  if (t[0] === '"') return JSON.parse(t);
  if (/^[&*!%@`]/.test(t)) fail(n, `unsupported YAML feature: ${t}`);
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t === 'null' || t === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

/** A flow value starting at `s[i]`: returns [value, next index]. */
function flowValue(s, i, n) {
  while (s[i] === ' ') i++;
  if (s[i] === '[') {
    const out = [];
    i++;
    for (;;) {
      while (s[i] === ' ') i++;
      if (s[i] === ']') return [out, i + 1];
      const [v, j] = flowValue(s, i, n);
      out.push(v);
      i = j;
      while (s[i] === ' ') i++;
      if (s[i] === ',') i++;
      else if (s[i] !== ']') fail(n, `bad flow list: ${s}`);
    }
  }
  if (s[i] === '{') {
    const out = {};
    i++;
    for (;;) {
      while (s[i] === ' ') i++;
      if (s[i] === '}') return [out, i + 1];
      let k;
      if (s[i] === "'") {
        let j = i + 1;
        while (j < s.length && !(s[j] === "'" && s[j + 1] !== "'")) j += s[j] === "'" ? 2 : 1;
        k = plain(s.slice(i, j + 1), n);
        i = j + 1;
      } else {
        const j = s.indexOf(':', i);
        if (j < 0) fail(n, `bad flow map: ${s}`);
        k = s.slice(i, j).trim();
        i = j;
      }
      if (s[i] !== ':') fail(n, `bad flow map: ${s}`);
      const [v, j2] = flowValue(s, i + 1, n);
      out[k] = v;
      i = j2;
      while (s[i] === ' ') i++;
      if (s[i] === ',') i++;
      else if (s[i] !== '}') fail(n, `bad flow map: ${s}`);
    }
  }
  if (s[i] === "'") {
    let j = i + 1;
    while (j < s.length && !(s[j] === "'" && s[j + 1] !== "'")) j += s[j] === "'" ? 2 : 1;
    return [plain(s.slice(i, j + 1), n), j + 1];
  }
  let j = i;
  while (j < s.length && !',]}'.includes(s[j])) j++;
  return [plain(s.slice(i, j), n), j];
}

/** `key: rest` split at the first colon outside quotes; null when the text is not a map entry. */
function entry(text) {
  if (text[0] === "'") {
    let j = 1;
    while (j < text.length && !(text[j] === "'" && text[j + 1] !== "'"))
      j += text[j] === "'" ? 2 : 1;
    if (text[j + 1] !== ':' || (text[j + 2] !== undefined && text[j + 2] !== ' ')) return null;
    return [text.slice(1, j).replaceAll("''", "'"), text.slice(j + 2).trim()];
  }
  const m = /^([^'"[{#\s][^:]*?):(?: (.*))?$/.exec(text);
  return m ? [m[1], (m[2] ?? '').trim()] : null;
}

export function parse(source) {
  const raw = source.split('\n');
  const rows = []; // { indent, text, n, line } for content lines; block scalars read raw lines by index
  raw.forEach((line, i) => rows.push({ n: i + 1, line }));
  let at = 0;
  const skip = () => {
    while (
      at < rows.length &&
      (rows[at].line.trim() === '' || rows[at].line.trimStart().startsWith('#'))
    )
      at++;
  };
  const indentOf = (line) => line.length - line.trimStart().length;

  function blockScalar(head, parentIndent, n) {
    const keep = head === '|';
    const body = [];
    let indent = -1;
    while (at < rows.length) {
      const { line } = rows[at];
      if (line.trim() === '') {
        body.push('');
        at++;
        continue;
      }
      const ind = indentOf(line);
      if (ind <= parentIndent) break;
      if (indent < 0) indent = ind;
      body.push(line.slice(indent));
      at++;
    }
    while (body.length && body.at(-1) === '') body.pop();
    return body.join('\n') + (keep ? '\n' : '');
  }

  function value(rest, indent, n) {
    if (rest === '|' || rest === '|-') return blockScalar(rest, indent, n);
    if (rest.startsWith('[') || rest.startsWith('{')) return flowValue(rest, 0, n)[0];
    return plain(rest, n);
  }

  function parseBlock(indent) {
    skip();
    if (at >= rows.length) return null;
    const first = rows[at].line.trimStart();
    return first.startsWith('- ') || first === '-' ? parseList(indent) : parseMap(indent);
  }

  function parseMap(indent, firstText) {
    const out = {};
    let pending = firstText;
    for (;;) {
      let text;
      let n;
      if (pending !== undefined) {
        text = pending;
        n = rows[at - 1]?.n ?? 0;
        pending = undefined;
      } else {
        skip();
        if (at >= rows.length || indentOf(rows[at].line) !== indent) break;
        text = rows[at].line.trim();
        n = rows[at].n;
        if (text.startsWith('- ')) break;
        at++;
      }
      const e = entry(text);
      if (!e) fail(n, `expected "key: value", got: ${text}`);
      const [k, rest] = e;
      if (rest === '') {
        skip();
        const nextIndent = at < rows.length ? indentOf(rows[at].line) : -1;
        const nextText = at < rows.length ? rows[at].line.trimStart() : '';
        if (nextIndent > indent) out[k] = parseBlock(nextIndent);
        else if (nextIndent === indent && nextText.startsWith('- ')) out[k] = parseList(indent);
        else out[k] = null;
      } else out[k] = value(rest, indent, n);
    }
    return out;
  }

  function parseList(indent) {
    const out = [];
    for (;;) {
      skip();
      if (at >= rows.length || indentOf(rows[at].line) !== indent) break;
      const text = rows[at].line.trim();
      if (!text.startsWith('- ')) break;
      const n = rows[at].n;
      at++;
      const rest = text.slice(2).trim();
      if (
        rest === '|' ||
        rest === '|-' ||
        rest.startsWith('[') ||
        rest.startsWith('{') ||
        !entry(rest)
      ) {
        out.push(value(rest, indent, n));
      } else out.push(parseMap(indent + 2, rest));
    }
    return out;
  }

  skip();
  const top = at < rows.length ? parseBlock(indentOf(rows[at].line)) : null;
  skip();
  if (at < rows.length) fail(rows[at].n, `unexpected content: ${rows[at].line.trim()}`);
  return top;
}
