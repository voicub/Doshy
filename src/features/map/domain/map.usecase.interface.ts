export type MapAction = 'list' | 'create' | 'update' | 'delete';

/**
 * What the two Map routes do for a request: the same-origin check, the rate limit for a change, the bounded JSON body, the home of the request and
 * the gateway call; answers with the reply to send (plain sentences, the token never in them).
 */
export interface IMapUseCase {
  zones(req: Request, action: MapAction): Promise<Response>;
  persons(req: Request, action: MapAction): Promise<Response>;
}
