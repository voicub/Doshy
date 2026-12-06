// Pure: the first run checklist. Which steps the twin still lacks, from facts the shell reads; nothing here knows about React or the stores.

export type FirstRunStepId = 'connect' | 'devices' | 'room' | 'theme';

export type FirstRunFacts = {
  /** The first states poll has answered (or failed): before that nothing can be said about the connection. */
  loaded: boolean;
  /** Home Assistant answers and has entities. */
  connected: boolean;
  /** At least one piece of furniture is linked to a Home Assistant entity. */
  devicesLinked: boolean;
  /** At least one room is matched to a Home Assistant area. */
  roomsMapped: boolean;
  /** This device's theme was changed, or Settings was opened on Appearance from the checklist. */
  themeChosen: boolean;
  /** The person closed the checklist. */
  dismissed: boolean;
};

export type FirstRunStep = { id: FirstRunStepId; title: string; hint: string; done: boolean };

export type FirstRun = {
  steps: readonly FirstRunStep[];
  done: number;
  /** The first step still open, or null. */
  next: FirstRunStep | null;
  /** Draw the checklist: the poll has answered, it was not closed, and the twin still lacks a connection, a linked device or a mapped room. The theme alone never keeps it up. */
  show: boolean;
};

/** The four steps in the order a person takes them, each with the one sentence that says what it does. `connectHint` replaces the first sentence while Home Assistant is refusing. */
export function firstRun(f: FirstRunFacts, connectHint?: string): FirstRun {
  const steps: FirstRunStep[] = [
    {
      id: 'connect',
      title: 'Connect Home Assistant',
      hint: connectHint ?? 'Add its address and an access token in Plans, Homes.',
      done: f.connected,
    },
    {
      id: 'devices',
      title: 'Link your devices',
      hint: 'Match lights and sensors to the furniture they belong to.',
      done: f.devicesLinked,
    },
    {
      id: 'room',
      title: 'Link a room',
      hint: 'Match a room of the plan to its Home Assistant area.',
      done: f.roomsMapped,
    },
    {
      id: 'theme',
      title: 'Pick a theme',
      hint: 'Dark, light, high contrast: it is saved on this screen.',
      done: f.themeChosen,
    },
  ];
  const done = steps.filter((s) => s.done).length;
  return {
    steps,
    done,
    next: steps.find((s) => !s.done) ?? null,
    show: f.loaded && !f.dismissed && !(f.connected && f.devicesLinked && f.roomsMapped),
  };
}
