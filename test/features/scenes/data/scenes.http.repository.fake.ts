import { FakeBase } from '@test/support/fake-base';
import type { ActionResult, IScenesClient } from '@/features/scenes/domain/scenes.http.repository.interface';
import type { SceneAction } from '@/features/scenes/domain/scenes.utils';

/** Records every scene sent. `answer` gives the results (all fine by default); queue `failNext('postScene', new Error('...'))` for a refused batch. */
export class FakeScenesClient extends FakeBase<keyof IScenesClient> implements IScenesClient {
  answer: (actions: readonly SceneAction[]) => ActionResult[] = (actions) => actions.map(() => ({ ok: true }));

  async postScene(actions: readonly SceneAction[]): Promise<ActionResult[]> {
    await this.enter('postScene', [actions]);
    return this.answer(actions);
  }
}
