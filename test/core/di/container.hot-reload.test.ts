import { ContainerModule } from 'inversify';
import { describe, expect, it } from 'vitest';
import { getInjection, registerModule } from '@/core/di/container';

const SERVICE = Symbol('HotReloadProbe');

/** The same class evaluated again after an edit: a new class object with the same name, like a hot reload makes. */
const probeClass = (version: string) =>
  class Probe {
    readonly name = version;
  };

/** What a feature's `*.module.ts` file does when it is evaluated: bind a symbol to its class and register the module. */
const evaluateModuleFile = (version: string) => {
  const impl = probeClass(version);
  registerModule(
    new ContainerModule((o) => {
      o.bind(SERVICE).to(impl);
    }),
  );
};

describe('registerModule when a module file is evaluated again (hot reload)', () => {
  it('replaces the bindings of the earlier evaluation, before and after it was loaded', () => {
    evaluateModuleFile('one');
    expect(getInjection<{ name: string }>(SERVICE).name).toBe('one');
    evaluateModuleFile('two'); // the file changed: a new module object for the same binding
    expect(getInjection<{ name: string }>(SERVICE).name).toBe('two');
    evaluateModuleFile('three'); // twice in a row without a resolve in between
    evaluateModuleFile('four');
    expect(getInjection<{ name: string }>(SERVICE).name).toBe('four');
  });

  it('keeps two different classes bound to one symbol (several contributors of one kind)', () => {
    const MANY = Symbol('Contributors');
    class A {}
    class B {}
    registerModule(
      new ContainerModule((o) => {
        o.bind(MANY).to(A);
      }),
      new ContainerModule((o) => {
        o.bind(MANY).to(B);
      }),
    );
    expect(() => getInjection(MANY)).toThrow(/Ambiguous/); // both are still there: nothing was replaced
  });
});
