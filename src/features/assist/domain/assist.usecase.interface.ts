/**
 * What the two Assist routes do for a request; answers with the reply to send (plain sentences, the token and the sentence never in them).
 * Both refuse everything but the dashboard's own page, and answer 403 when `DOSHY_GUEST_ONLY=1`.
 */
export interface IAssistUseCase {
  /** POST /api/ha/assist: `confirm: true` required, body at most 4096 bytes, 20 requests per bucket (429). The caller forgets the cached states after a 2xx. */
  ask(req: Request): Promise<Response>;
  /** GET /api/ha/assist/agents: `{ agents, language? }`, never cached; every failure is one generic sentence. */
  listAgents(req: Request): Promise<Response>;
}
