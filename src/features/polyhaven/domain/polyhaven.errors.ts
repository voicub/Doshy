/** A server side failure with the HTTP status and the plain sentence to show. Nothing from upstream (text, URLs, headers) is ever put in the message. */
export class PhError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A refusal seen by the browser, with the server's plain sentence (or one of ours when the server could not be reached). `offline` is true when Poly Haven or the network is down. */
export class PhRequestError extends Error {
  offline: boolean;
  constructor(message: string, offline: boolean) {
    super(message);
    this.offline = offline;
  }
}
