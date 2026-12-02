// A shared request (cached, or in flight for several callers) must not be cancelled by one caller: that caller only stops waiting.

/** `value`, or a rejection with an AbortError as soon as `signal` aborts. The request behind `value` is left running for the others. */
export function abortable<T>(value: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return value;
  return Promise.race([
    value,
    new Promise<never>((_, reject) => {
      const stop = () => reject(new DOMException('aborted', 'AbortError'));
      if (signal.aborted) stop();
      else signal.addEventListener('abort', stop, { once: true });
    }),
  ]);
}
