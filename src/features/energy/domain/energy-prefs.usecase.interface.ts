import type { EnergyGuess } from './energy-prefs.utils';

export interface IEnergyPrefsUseCase {
  /**
   * The sensors named in the Energy dashboard setup of the home of a request, or null when Home Assistant cannot be asked (logged, so the
   * caller falls back to name guesses). An HttpError (an unknown home) is not "cannot be asked": it is thrown with its status.
   */
  guess(req: Request): Promise<EnergyGuess | null>;
}
