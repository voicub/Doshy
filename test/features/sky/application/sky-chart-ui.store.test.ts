import { describe, expect, it } from 'vitest';
import { useSkyChartUi } from '@/features/sky/application/sky-chart-ui.store';

describe('useSkyChartUi', () => {
  it('opens and closes the chart', () => {
    expect(useSkyChartUi.getState().open).toBe(false);
    useSkyChartUi.getState().show();
    expect(useSkyChartUi.getState().open).toBe(true);
    useSkyChartUi.getState().close();
    expect(useSkyChartUi.getState().open).toBe(false);
  });
});
