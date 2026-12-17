/** Thrown only when the whole file is unreadable. Bad single rows become warnings instead. */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}
