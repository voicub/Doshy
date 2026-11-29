/** What GET /api/ha/history/replay does: read-only, answers with the reply to send (400 for a bad query, the plain Home Assistant failure otherwise). */
export interface IReplayHistoryUseCase {
  replay(req: Request): Promise<Response>;
}
