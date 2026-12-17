import { Injector, resource, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { settledView } from './settled-view';

/** A resource keyed on `{ id, version }` whose loads finish only when the test says so. */
function setup() {
  const id = signal('a');
  const version = signal(0);
  const pending: { resolve: (v: string | undefined) => void; reject: (e: unknown) => void }[] = [];
  const res = resource({
    params: () => ({ id: id(), version: version() }),
    loader: () =>
      new Promise<string | undefined>((resolve, reject) => pending.push({ resolve, reject })),
    injector: TestBed.inject(Injector),
  });
  const view = settledView(res, id);
  const settle = async (value: string | undefined) => {
    pending.shift()!.resolve(value);
    await TestBed.tick();
    await new Promise((r) => setTimeout(r));
  };
  const fail = async () => {
    pending.shift()!.reject(new Error('blocked'));
    await TestBed.tick();
    await new Promise((r) => setTimeout(r));
  };
  return { id, version, view, settle, fail };
}

describe('settledView', () => {
  it('is loading until the first load settles', async () => {
    const s = setup();
    TestBed.tick();
    expect(s.view()).toEqual({ status: 'loading', value: undefined });

    await s.settle('report a');
    expect(s.view()).toEqual({ status: 'ready', value: 'report a' });
  });

  it('keeps the shown value while the same key reloads, then shows the new one', async () => {
    const s = setup();
    TestBed.tick();
    await s.settle('report a');
    expect(s.view()).toEqual({ status: 'ready', value: 'report a' });

    s.version.set(1);
    TestBed.tick();
    expect(s.view()).toEqual({ status: 'ready', value: 'report a' });

    await s.settle('report a v2');
    expect(s.view()).toEqual({ status: 'ready', value: 'report a v2' });
  });

  it('shows loading again for a new key', async () => {
    const s = setup();
    TestBed.tick();
    await s.settle('report a');
    expect(s.view().status).toBe('ready');

    s.id.set('b');
    TestBed.tick();
    expect(s.view().status).toBe('loading');
  });

  it('reports an error, and keeps it shown while the same key reloads', async () => {
    const s = setup();
    TestBed.tick();
    await s.fail();
    expect(s.view()).toEqual({ status: 'error', value: undefined });

    s.version.set(1);
    TestBed.tick();
    expect(s.view().status).toBe('error');
  });

  it('treats a settled undefined (not found) as ready', async () => {
    const s = setup();
    TestBed.tick();
    await s.settle(undefined);
    expect(s.view()).toEqual({ status: 'ready', value: undefined });
  });
});
