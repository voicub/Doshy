/** The one way the advisor reaches third party sites: capped, timed out, cached 30 minutes per URL and switched off by DOSHY_EXTERNAL_DATA=0. */
export interface IAdvisorExternalFetch {
  /** Whether external data is switched on for this server. */
  enabled(): boolean;
  /** The body of `url` as text. Throws "External data disabled", "Source unavailable" or "Source response too large". */
  text(url: URL): Promise<string>;
}
