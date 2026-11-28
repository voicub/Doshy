/**
 * Base class of the in-memory fakes of repositories and use cases (`*.fake.ts` next to the interface they implement).
 * It gives every fake the same three tools, so tests never hand-roll `vi.fn()` stubs:
 *
 *   repo.failNext('create', new Error('rls'))   // the next call of `create` rejects with this error (default: a generic one)
 *   const release = repo.holdNext('list')       // the next call of `list` waits until `release()`, to observe loading states
 *   repo.callsTo('update')                      // [{ method: 'update', args: [3, { title: 'x' }] }], in call order
 *
 * A fake extends `FakeBase<keyof ITheInterface>` so the method names are checked, calls `await this.enter(method, args)`
 * first thing in every async method and `this.record(method, args)` in sync ones.
 */
export type FakeCall<M extends string = string> = { method: M; args: unknown[] };

export abstract class FakeBase<M extends string> {
  readonly calls: FakeCall<M>[] = [];
  private readonly failures = new Map<M, unknown[]>();
  private readonly gates = new Map<M, Promise<void>[]>();

  /**
   * Makes the next call of `method` fail. Queue several to fail several calls in a row. Pass what the real thing
   * rejects with: an Error, or a plain string where the real repository throws the friendly text of the error.
   */
  failNext(method: M, error: unknown = new Error(`${method} failed`)): this {
    this.failures.set(method, [...(this.failures.get(method) ?? []), error]);
    return this;
  }

  /** Makes the next call of `method` wait; returns the function that lets it continue. */
  holdNext(method: M): () => void {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.gates.set(method, [...(this.gates.get(method) ?? []), gate]);
    return release;
  }

  callsTo(method: M): FakeCall<M>[] {
    return this.calls.filter((call) => call.method === method);
  }

  /** Records a call of a sync method. */
  protected record(method: M, args: unknown[]): void {
    this.calls.push({ method, args });
  }

  /**
   * Records a call of an async method, waits for a hold and throws a queued failure. The hold and the failure belong
   * to the call they were queued for even when another call overtakes it while it waits.
   */
  protected async enter(method: M, args: unknown[]): Promise<void> {
    this.record(method, args);
    const queuedGates = this.gates.get(method) ?? [];
    const [gate, ...restGates] = queuedGates;
    if (queuedGates.length) this.gates.set(method, restGates);
    const queued = this.failures.get(method) ?? [];
    const [failure, ...restFailures] = queued;
    if (queued.length) this.failures.set(method, restFailures);
    if (queuedGates.length) await gate;
    if (queued.length) throw failure;
  }
}
