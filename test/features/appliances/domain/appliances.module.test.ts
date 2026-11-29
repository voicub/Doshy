import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/appliances/domain/appliances.module';
import { CurtainAutomationHttpRepository } from '@/features/appliances/data/curtain-automation.http.repository';
import { APPLIANCES_TYPES } from '@/features/appliances/domain/appliances.types';

describe('browser container, appliances', () => {
  it('resolves the curtain automation client to its class, always the same instance', () => {
    const first = getInjection(APPLIANCES_TYPES.CurtainAutomationClient);
    expect(first).toBeInstanceOf(CurtainAutomationHttpRepository);
    expect(getInjection(APPLIANCES_TYPES.CurtainAutomationClient)).toBe(first);
  });
});
