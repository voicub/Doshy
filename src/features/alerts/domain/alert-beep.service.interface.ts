/** The optional alarm beep. Never throws: the banner is the alert, the beep is a bonus. */
export interface IAlertBeepService {
  /** Start listening for the first real gesture (browsers keep sound locked until then). Returns the function that stops. */
  watchForGesture(): () => void;
  /** Two short tones, or nothing before the first gesture. */
  play(): void;
}
