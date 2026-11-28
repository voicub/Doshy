/** The media panel as other features need it: open it, and know whether it is open. */
export interface IMediaUiService {
  /** Opens the panel; `focus` is the player the user tapped (shown even when idle). */
  show(focus?: string): void;
  /** React hook: whether the panel is open. */
  useOpen(): boolean;
}
