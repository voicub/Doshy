/** The server answered a calendar request with a no: the message is its plain sentence (or the generic one), safe to show. */
export class CalendarRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalendarRefusal';
  }
}
