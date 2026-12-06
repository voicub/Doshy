// Esc belongs to the topmost thing: a panel, a menu or a dialog that is open closes before the editor ends its tool or its selection. The dashboard's panel stack
// (src/app/_shell/use-panel-stack.ts) registers one question here, "will somebody else take this Esc?"; the editors' window-level key handlers ask it first.
// Listener order on `window` cannot be relied on (the stack re-registers on every render), so the editors do not wait for `defaultPrevented`: they ask.

type Claim = () => boolean;

let claim: Claim = () => false;

/** The panel stack's answer to "is a panel or dialog open that this Esc closes?". Returns the function that unregisters it. */
export function registerEscapeClaim(fn: Claim): () => void {
  claim = fn;
  return () => {
    if (claim === fn) claim = () => false;
  };
}

/** Whether an editor leaves this Esc alone: a field or menu already used it, or a panel or dialog is open and takes it. Always false for other keys. */
export function escapeTaken(e: KeyboardEvent): boolean {
  return e.key === 'Escape' && (e.defaultPrevented || claim());
}
