// A shared request (cached, or in flight for several callers) must not be cancelled by one caller: that caller only stops waiting.

/** `value`, or a rejection with an AbortError as soon as `signal` aborts. The request behind `value` is left running for the others. */
export function abortable<T>(value: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return value;
  let stop = () => {};
  const gone = new Promise<never>((_, reject) => {
    stop = () => reject(new DOMException('aborted', 'AbortError'));
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
  // a signal that outlives the request must not keep one listener per answered request
  return Promise.race([value, gone]).finally(() => signal.removeEventListener('abort', stop));
}
