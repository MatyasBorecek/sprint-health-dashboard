import { ErrorHandler, inject } from '@angular/core';
import { RedirectFunction, Router } from '@angular/router';
import { SnapshotRepository } from '../../data-access';

/**
 * `/` → the newest import's report, or `/import` when nothing is stored yet. If the store can't be
 * read (e.g. IndexedDB blocked), `/import` too, with the error reported, rather than a blank page.
 */
export const latestSnapshotRedirect: RedirectFunction = async () => {
  const router = inject(Router);
  const errors = inject(ErrorHandler);
  const repository = inject(SnapshotRepository);
  try {
    const [latest] = await repository.list();
    if (latest) return router.createUrlTree(['/sprints', latest.id]);
  } catch (error) {
    errors.handleError(error);
  }
  return router.createUrlTree(['/import']);
};
