/** Server only: GET /api/ha/logbook. */
export interface IEventsUseCase {
  logbook(req: Request): Promise<Response>;
}
