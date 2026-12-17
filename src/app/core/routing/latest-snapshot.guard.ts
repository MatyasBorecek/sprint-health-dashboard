import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SnapshotRepository } from '../../data-access';

/** `/` → the newest import's report, or `/import` when nothing is stored yet. */
export const latestSnapshotRedirect: CanActivateFn = async () => {
  const router = inject(Router);
  const [latest] = await inject(SnapshotRepository).list();
  return latest ? router.createUrlTree(['/sprints', latest.id]) : router.createUrlTree(['/import']);
};
