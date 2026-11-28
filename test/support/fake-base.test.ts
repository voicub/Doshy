import { describe, expect, it } from 'vitest';
import { FakeBase } from '@test/support/fake-base';

class FakeThing extends FakeBase<'load' | 'save'> {
  async load(id: number): Promise<number> {
    await this.enter('load', [id]);
    return id * 2;
  }
}

describe('FakeBase', () => {
  it('records the calls of a method in order', async () => {
    const fake = new FakeThing();
    await fake.load(1);
    await fake.load(2);
    expect(fake.callsTo('load').map((call) => call.args)).toEqual([[1], [2]]);
    expect(fake.callsTo('save')).toEqual([]);
  });

  it('fails only the next call, with the error given', async () => {
    const fake = new FakeThing().failNext('load', new Error('rls'));
    await expect(fake.load(1)).rejects.toThrow('rls');
    await expect(fake.load(2)).resolves.toBe(4);
  });

  it('holds the next call until released, so a loading state can be observed', async () => {
    const fake = new FakeThing();
    const release = fake.holdNext('load');
    let done = false;
    const pending = fake.load(3).then((v) => {
      done = true;
      return v;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    release();
    await expect(pending).resolves.toBe(6);
  });
});
