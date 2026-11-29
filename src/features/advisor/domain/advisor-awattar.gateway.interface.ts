/** aWATTar market prices. */
export interface IAdvisorAwattarGateway {
  /** The parsed JSON of /v1/marketdata for the Austrian or German market. */
  market(market: 'at' | 'de'): Promise<unknown>;
}
