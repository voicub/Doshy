/** A failure with a sentence fit to show and the HTTP status the route answers with. Anything else that goes wrong is a plain 500. */
export class SiteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
