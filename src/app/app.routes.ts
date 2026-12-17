import { Routes } from '@angular/router';
import { latestSnapshotRedirect } from './core/routing/latest-snapshot.guard';

const APP = 'Sprint Health';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [latestSnapshotRedirect], children: [] },
  {
    path: 'import',
    title: `Import · ${APP}`,
    loadComponent: () => import('./features/import/import-page').then((m) => m.ImportPage),
  },
  {
    path: 'sprints/:snapshotId',
    title: `Sprint · ${APP}`,
    loadComponent: () => import('./features/sprint/sprint-page').then((m) => m.SprintPage),
  },
  {
    path: 'sprints/:snapshotId/:key',
    title: `Ticket · ${APP}`,
    loadComponent: () => import('./features/ticket/ticket-page').then((m) => m.TicketPage),
  },
  {
    path: 'trends',
    title: `Trends · ${APP}`,
    loadComponent: () => import('./features/trends/trends-page').then((m) => m.TrendsPage),
  },
  { path: '**', redirectTo: '' },
];
