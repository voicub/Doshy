import { vi } from 'vitest';

/** The slice of the browser's FileReader that three's GLTFExporter uses for a binary file, on top of Blob (Vitest runs in Node, which has no FileReader). */
export function stubFileReader(): void {
  class NodeFileReader {
    result: ArrayBuffer | null = null;
    onloadend: (() => void) | null = null;
    readAsArrayBuffer(blob: Blob): void {
      void blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
      });
    }
  }
  vi.stubGlobal('FileReader', NodeFileReader);
}
