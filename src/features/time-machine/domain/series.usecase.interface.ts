/** Server only: GET /api/ha/series. */
export interface ISeriesUseCase {
  series(req: Request): Promise<Response>;
}
