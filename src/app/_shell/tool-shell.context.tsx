'use client';
import { createContext, useContext } from 'react';
import type { ToolShell } from '@/features/tools/application/tool.model';

/** What the Tools sheet and the mode bar need from the dashboard: how to open the panels it owns, and whether the plan has a TV (the TV tool needs one). */
export type ToolHost = { shell: ToolShell; hasTv: boolean };

const NONE: ToolHost = {
  shell: { isOpen: () => false, open: () => undefined, toggle: () => undefined },
  hasTv: false,
};

export const ToolHostContext = createContext<ToolHost>(NONE);
export const useToolHost = (): ToolHost => useContext(ToolHostContext);
