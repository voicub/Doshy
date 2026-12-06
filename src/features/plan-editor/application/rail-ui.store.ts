import { create } from 'zustand';

/** The tool a group button stood for last (`<mode>:<group>` to registry id), so the button shows and starts what was used. In memory: a reload starts from the first tool of each group. */
type RailUi = {
  last: Record<string, string>;
  remember: (key: string, toolId: string) => void;
};

export const useRailUi = create<RailUi>()((set) => ({
  last: {},
  remember: (key, toolId) =>
    set((s) => (s.last[key] === toolId ? s : { last: { ...s.last, [key]: toolId } })),
}));
