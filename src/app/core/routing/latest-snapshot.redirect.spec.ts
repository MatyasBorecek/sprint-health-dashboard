import { ChangeDetectionStrategy, Component, ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it, vi } from 'vitest';
import { aSnapshotMeta } from '../../../testing/snapshot-store.stub';
import { SnapshotRepository } from '../../data-access';
import { SnapshotMeta } from '../../domain';
import { latestSnapshotRedirect } from './latest-snapshot.redirect';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
class Page {}

async function navigateFromRoot(
  stored: SnapshotMeta[] | Error,
  url = '/',
  errorHandler: Partial<ErrorHandler> = { handleError: vi.fn() },
): Promise<string> {
  const list = async () => {
    if (stored instanceof Error) throw stored;
    return stored;
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: '', pathMatch: 'full', redirectTo: latestSnapshotRedirect },
        { path: 'import', component: Page },
        { path: 'sprints/:snapshotId', component: Page },
        { path: '**', redirectTo: '/' },
      ]),
      { provide: SnapshotRepository, useValue: { list } },
      { provide: ErrorHandler, useValue: errorHandler },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return TestBed.inject(Router).url;
}

describe('latestSnapshotRedirect', () => {
  it('sends / to the import screen when nothing is stored', async () => {
    expect(await navigateFromRoot([])).toBe('/import');
  });

  it('sends / to the newest import, the first one the repository lists', async () => {
    const stored = [aSnapshotMeta({ id: 'newest' }), aSnapshotMeta({ id: 'older' })];
    expect(await navigateFromRoot(stored)).toBe('/sprints/newest');
  });

  it('sends / to the import screen and reports the error when the store cannot be read', async () => {
    const failure = new Error('IndexedDB blocked');
    const errorHandler = { handleError: vi.fn() };

    expect(await navigateFromRoot(failure, '/', errorHandler)).toBe('/import');
    expect(errorHandler.handleError).toHaveBeenCalledWith(failure);
  });

  it('sends an unknown URL through / to the newest import', async () => {
    expect(await navigateFromRoot([aSnapshotMeta({ id: 'snap-7' })], '/no/such/page')).toBe(
      '/sprints/snap-7',
    );
  });
});
