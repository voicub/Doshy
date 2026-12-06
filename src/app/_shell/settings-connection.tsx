'use client';
import { useStore } from '@/features/plans/application/plans.store';
import { plainError } from '@/core/utils/plain-error.utils';
import { anyState } from '@/features/devices/domain/states-merge.utils';
import { AssistSettings } from '@/features/assist/presentation/assist-settings';
import IconSettings from '@/features/mdi-icons/presentation/icon-settings';
import PeopleSwitch from '@/features/presence/presentation/people-switch';
import SettingsBlock from './settings-block';

/** The Home Assistant section: whether Doshy can reach it now, the way to the homes (address and access token), device icons, people and Assist. */
export function ConnectionSettings({
  onClose,
  onHomes,
}: {
  onClose: () => void;
  onHomes: () => void;
}) {
  const haError = useStore((s) => s.haError);
  const connected = useStore(anyState) && !haError;
  return (
    <>
      <SettingsBlock title="Connection">
        <p className={`set-status ${connected ? 'ok' : 'bad'}`} role="status">
          <span className="set-dot" aria-hidden />
          {haError
            ? plainError(haError)
            : connected
              ? 'Connected to Home Assistant.'
              : 'Not connected to Home Assistant yet.'}
        </p>
        <p className="hint">
          The address and the access token of each Home Assistant are kept in Homes. Every plan can
          use its own.
        </p>
        <button type="button" className="btn" onClick={onHomes}>
          Manage homes
        </button>
        {haError && (
          <button
            type="button"
            className="btn"
            onClick={() => void useStore.getState().refreshStates()}
          >
            Try again
          </button>
        )}
      </SettingsBlock>
      <IconSettings />
      <SettingsBlock title="People in the home">
        <PeopleSwitch onOpen={onClose} />
      </SettingsBlock>
      <AssistSettings />
    </>
  );
}
