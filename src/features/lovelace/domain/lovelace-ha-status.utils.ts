// The status colours the cards draw by default (a door open is amber, a good change green, heating orange, cooling blue) are literal hex values spread over the card sheets and
// their markup. In the `ha` look they are Home Assistant's: every literal of the list below becomes `var(--dc-<kind>, <the literal>)`, and the look defines `--dc-ok`,
// `--dc-warn`, `--dc-bad`, `--dc-cool` and `--dc-heat` from `--success-color`, `--warning-color`, `--error-color`, `--state-climate-cool-color` and `--state-climate-heat-color`.
// Where the variable is not defined (any other look) the fallback is the literal itself, so the other looks draw exactly what they always did. Pure.

const KIND: Record<string, string> = {
  '#3ddc84': 'ok',
  '#3ecf8e': 'ok',
  '#34d399': 'ok',
  '#3ddc97': 'ok',
  '#46c28a': 'ok',
  '#35c26a': 'ok',
  '#ffb020': 'warn',
  '#fbbf24': 'warn',
  '#e3a23c': 'warn',
  '#ff5d5d': 'bad',
  '#ff5a5f': 'bad',
  '#f0617a': 'bad',
  '#2fbf84': 'ok',
  '#f87171': 'bad',
  '#4aa8ff': 'cool',
  '#ff8a3d': 'heat',
};
const LITERAL = new RegExp(`(${Object.keys(KIND).join('|')})(?![0-9a-fA-F])`, 'gi');

/** `text` with every status literal routed through its Home Assistant variable. */
export const withStatusVars = (text: string): string =>
  text.replace(LITERAL, (hex) => `var(--dc-${KIND[hex.toLowerCase()]}, ${hex})`);
