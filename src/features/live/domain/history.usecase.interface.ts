/** What GET /api/ha/history does: read-only, answers with the reply to send (400 for a bad query, the plain Home Assistant failure otherwise). */
export interface IHistoryUseCase {
  history(req: Request): Promise<Response>;
}
