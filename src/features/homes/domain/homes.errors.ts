/** The server's plain sentence (it answers `{ error }` for a refusal), else one of ours. `status` 0 = the server could not be reached. */
export class HomesError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
