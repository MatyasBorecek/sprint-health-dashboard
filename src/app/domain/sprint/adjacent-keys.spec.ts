import { adjacentKeys } from './adjacent-keys';

describe('adjacentKeys', () => {
  const keys = ['SHD-1', 'SHD-2', 'SHD-3'];

  it('returns the neighbours and 1-based position of a key in the middle', () => {
    expect(adjacentKeys(keys, 'SHD-2')).toEqual({
      previous: 'SHD-1',
      next: 'SHD-3',
      position: 2,
      total: 3,
    });
  });

  it('has no previous key for the first issue', () => {
    expect(adjacentKeys(keys, 'SHD-1')).toMatchObject({ previous: null, next: 'SHD-2' });
  });

  it('has no next key for the last issue', () => {
    expect(adjacentKeys(keys, 'SHD-3')).toMatchObject({ previous: 'SHD-2', next: null });
  });

  it('has neither neighbour when the list has one issue', () => {
    expect(adjacentKeys(['SHD-1'], 'SHD-1')).toEqual({
      previous: null,
      next: null,
      position: 1,
      total: 1,
    });
  });

  it('has no position when the key is not in the list', () => {
    expect(adjacentKeys(keys, 'SHD-9')).toEqual({
      previous: null,
      next: null,
      position: null,
      total: 3,
    });
  });

  it('handles an empty list', () => {
    expect(adjacentKeys([], 'SHD-1')).toEqual({
      previous: null,
      next: null,
      position: null,
      total: 0,
    });
  });
});
