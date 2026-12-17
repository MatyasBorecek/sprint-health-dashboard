import { TestBed } from '@angular/core/testing';
import { CLOCK, ID_GENERATOR } from './clock';

describe('CLOCK', () => {
  it('reads the current time by default', () => {
    const before = Date.now();

    const now = TestBed.inject(CLOCK)();

    expect(now).toBeInstanceOf(Date);
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('gives a fresh time on every call', async () => {
    const clock = TestBed.inject(CLOCK);
    const first = clock();
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(clock().getTime()).toBeGreaterThan(first.getTime());
  });

  it('can be replaced by a fixed clock', () => {
    const fixed = new Date('2026-12-17T10:00:00.000Z');
    TestBed.configureTestingModule({ providers: [{ provide: CLOCK, useValue: () => fixed }] });

    expect(TestBed.inject(CLOCK)()).toBe(fixed);
  });
});

describe('ID_GENERATOR', () => {
  it('generates UUIDs by default', () => {
    expect(TestBed.inject(ID_GENERATOR)()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('never repeats an id', () => {
    const next = TestBed.inject(ID_GENERATOR);
    const ids = new Set(Array.from({ length: 100 }, () => next()));

    expect(ids.size).toBe(100);
  });
});
