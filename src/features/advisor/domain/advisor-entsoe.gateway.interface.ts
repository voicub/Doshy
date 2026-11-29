/** ENTSO-E day ahead prices. The token is only ever put in the request to ENTSO-E. */
export interface IAdvisorEntsoeGateway {
  /** The XML of the A44 document for a bidding zone between two instants (epoch ms). */
  dayAhead(token: string, zone: string, startMs: number, endMs: number): Promise<string>;
}
