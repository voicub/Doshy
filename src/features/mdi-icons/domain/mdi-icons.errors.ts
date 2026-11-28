/** A failure with the HTTP status and the plain sentence to show. Nothing from upstream (text, URLs, headers) is ever put in the message. */
export class MdiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
