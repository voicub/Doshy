/** Groups many small changes into one undo step. The document owner (the plan store) implements it; core controls such as the number field only use it. */
export interface IEditHistory {
  /** Opens one undo step unless one is already open. True when this call opened it: the caller then calls `end`. */
  begin(): boolean;
  /** Closes the undo step this caller opened. */
  end(): void;
}
