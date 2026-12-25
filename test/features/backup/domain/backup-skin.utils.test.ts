import { describe, expect, it } from 'vitest';
import { readBundle } from '@/features/backup/domain/backup-bundle.utils';
import { SKIN_IMAGE } from '@/features/models/domain/model-skin.utils';
import { bundlePlan, bundleZip, dash, memorySource, plan, resource } from './backup-zip.harness';

describe('a picture an item skin wears', () => {
  it('travels in the bundle as a picture and the plan keeps the skin that names it', async () => {
    const id = `skin-${'a'.repeat(24)}`;
    const skin = { materials: { Wood: { tex: `img:${id}`, rep: [2, 2] } } };
    const pic = resource(id, 'image', 'Oak', Buffer.from('RIFF....WEBPskin'), 'image/webp', {
      meta: { ...SKIN_IMAGE.meta },
    });
    const withSkin = { ...plan('x', ['my_p']), items: [{ id: 'i0', kind: 'my_p', skin }] };

    const zip = await bundleZip({
      dashboards: [dash(1, 'Home')],
      plans: [bundlePlan(1, { plan: withSkin })],
      resources: [pic],
    });
    const { bundle, files } = readBundle(memorySource(zip));

    expect(bundle.resources).toHaveLength(1);
    expect(bundle.resources[0]).toMatchObject({ id, kind: 'image', meta: { use: 'skin' } });
    expect(files.has(pic.info.hash)).toBe(true);
    expect((bundle.plans[0].plan as typeof withSkin).items[0].skin).toEqual(skin);
  });
});
