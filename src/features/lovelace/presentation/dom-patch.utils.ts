// Updates a live DOM subtree to match an HTML string, touching only what changed: attributes and text are synced, matching elements are kept (so CSS transitions run, focus and
// a drag in progress survive), non matching ones are replaced. An element with `data-keep` keeps its children (a card manages them itself); `data-key` pins identity in lists.

const KEEP = 'data-keep';

const same = (a: Node, b: Node): boolean => {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  if (a.nodeType !== Node.ELEMENT_NODE) return true;
  return (a as Element).getAttribute('data-key') === (b as Element).getAttribute('data-key');
};

function syncAttributes(live: Element, next: Element): void {
  for (const a of Array.from(live.attributes)) if (!next.hasAttribute(a.name)) live.removeAttribute(a.name);
  for (const a of Array.from(next.attributes)) if (live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
  if (live instanceof HTMLInputElement || live instanceof HTMLTextAreaElement || live instanceof HTMLSelectElement) {
    const value = (next as HTMLInputElement).value;
    if (live.ownerDocument.activeElement !== live && live.value !== value) live.value = value;
  }
}

function patchChildren(live: Node, next: Node): void {
  const want = Array.from(next.childNodes);
  const have = Array.from(live.childNodes);
  for (let i = 0; i < want.length; i++) {
    const w = want[i];
    const h = have[i];
    if (!h) {
      live.appendChild(live.ownerDocument!.importNode(w, true));
    } else if (same(h, w)) {
      if (w.nodeType === Node.TEXT_NODE) {
        if (h.nodeValue !== w.nodeValue) h.nodeValue = w.nodeValue;
      } else if (w.nodeType === Node.ELEMENT_NODE) {
        syncAttributes(h as Element, w as Element);
        if (!(h as Element).hasAttribute(KEEP)) patchChildren(h, w);
      }
    } else {
      live.replaceChild(live.ownerDocument!.importNode(w, true), h);
    }
  }
  for (let i = have.length - 1; i >= want.length; i--) live.removeChild(have[i]);
}

/** Make the children of `root` match `html`. */
export function patchHtml(root: Element, html: string): void {
  const t = root.ownerDocument.createElement('template');
  t.innerHTML = html;
  patchChildren(root, t.content);
}
