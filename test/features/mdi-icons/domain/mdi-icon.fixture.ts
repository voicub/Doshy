import type { MdiIcon } from '@/features/mdi-icons/domain/mdi.utils';

/** A clean icon drawing (it passes `cleanMdiIcon`). */
export const makeMdiIcon = (over: Partial<MdiIcon> = {}): MdiIcon => ({
  body: '<path d="M0 0h24v24H0z"/>',
  width: 24,
  height: 24,
  ...over,
});
