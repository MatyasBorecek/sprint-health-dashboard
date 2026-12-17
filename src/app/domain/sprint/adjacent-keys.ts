/** Where an issue sits in an ordered list of issue keys. */
export interface AdjacentKeys {
  readonly previous: string | null;
  readonly next: string | null;
  /** 1-based; null when the key is not in the list. */
  readonly position: number | null;
  readonly total: number;
}

/** Previous/next key around `key` in `keys` (no wrap-around at either end). */
export function adjacentKeys(keys: readonly string[], key: string): AdjacentKeys {
  const index = keys.indexOf(key);
  if (index < 0) {
    return { previous: null, next: null, position: null, total: keys.length };
  }
  return {
    previous: index > 0 ? keys[index - 1] : null,
    next: index < keys.length - 1 ? keys[index + 1] : null,
    position: index + 1,
    total: keys.length,
  };
}
