const sameItems = (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>) =>
  a.length === b.length && a.every((each, at) => each === b[at]);

/** What was worked out last, given again as long as it comes from the same things. */
export class Last<T> {
  private _from: ReadonlyArray<unknown> | undefined;
  private _value: T | undefined;

  of(from: ReadonlyArray<unknown>, make: () => T): T {
    if (!this._from || !sameItems(this._from, from)) {
      this._value = make();
      this._from = from;
    }
    return this._value!;
  }

  get last(): T | undefined {
    return this._value;
  }

  forget(): void {
    this._from = this._value = undefined;
  }
}
