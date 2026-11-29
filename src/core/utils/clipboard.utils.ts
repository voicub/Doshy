/** Put text on the clipboard. Plain http (a wall display on the local network) has no `navigator.clipboard`, so fall back to the old way. False when neither worked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(box);
    box.select();
    try {
      return document.execCommand('copy');
    } finally {
      box.remove();
    }
  }
}
