import type { Cmd, PaletteContext, PaletteMode } from './command.model';

/** A run of rows a feature adds at a fixed place of the palette (`COMMAND_SLOT`); the palette lists the blocks of all providers by slot. */
export type CommandBlock = { slot: number; rows: Cmd[] };

/** How a feature puts its own rows in the command palette. The shell lists the providers; the palette never imports a feature. */
export interface ICommandProvider {
  /** The palette modes this provider contributes to; `all` when omitted. `ask` is never listed: the command box takes the palette's body. */
  readonly modes?: readonly PaletteMode[];
  blocks(ctx: PaletteContext): CommandBlock[];
  /** For rows that read data a provider loads itself (the mobile dashboards): calls `notify` when that data changes. Returns the cleanup. */
  watch?(notify: () => void): () => void;
}
