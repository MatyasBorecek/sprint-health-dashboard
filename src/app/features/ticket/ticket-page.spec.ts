import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../../../testing/axe';
import { anIssue } from '../../../testing/issue.builder';
import { SnapshotReport, SnapshotStore } from '../../data-access/snapshot.store';
import {
  buildHealthReport,
  DEFAULT_HEALTH_CONFIG,
  HealthConfig,
  ImportSnapshot,
  Issue,
} from '../../domain';
import { TicketPage } from './ticket-page';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: 'sprint',
})
class SprintStub {}

function snapshotOf(issues: Issue[]): ImportSnapshot {
  return {
    id: 'snap-1',
    importedAt: '2026-12-02T10:00:00.000Z',
    fileName: 'export.json',
    format: 'jira-json',
    sprintName: 'Sprint 42',
    issues,
    warnings: [],
  };
}

const reportOf = (issues: Issue[], config = DEFAULT_HEALTH_CONFIG): SnapshotReport => {
  const snapshot = snapshotOf(issues);
  return { snapshot, report: buildHealthReport(snapshot, config) };
};

/** `issues` = the stored import; a function = a custom loader (errors, unknown import, changes). */
async function render(issues: Issue[] | (() => Promise<SnapshotReport | undefined>), url: string) {
  const store = {
    version: signal(0),
    loadReport: vi.fn(typeof issues === 'function' ? issues : async () => reportOf(issues)),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'sprints/:snapshotId', component: SprintStub },
          { path: 'sprints/:snapshotId/:key', component: TicketPage },
        ],
        withComponentInputBinding(),
      ),
      { provide: SnapshotStore, useValue: store },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, TicketPage);
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
  return { harness, store, el: harness.routeNativeElement as HTMLElement };
}

const family = [
  anIssue({ key: 'SHD-710' }),
  anIssue({ key: 'SHD-711', type: 'subtask', parentKey: 'SHD-710' }),
];

const href = (el: HTMLElement, selector: string) =>
  el.querySelector(selector)?.getAttribute('href') ?? null;

describe('TicketPage', () => {
  describe('details', () => {
    it('shows key, summary and fields', async () => {
      const { el } = await render(
        [anIssue({ key: 'SHD-700', summary: 'Pay flow', assignee: 'Ada', labels: ['x'] })],
        '/sprints/snap-1/SHD-700',
      );
      expect(el.querySelector('h1')?.textContent).toContain('SHD-700 Pay flow');
      expect(el.querySelector('dl')?.textContent).toContain('Ada');
    });

    it('lists the findings of this ticket with the check title', async () => {
      const { el } = await render(
        [anIssue({ key: 'SHD-701', storyPoints: null }), anIssue({ key: 'SHD-702' })],
        '/sprints/snap-1/SHD-701',
      );
      const findings = el.querySelector('.findings')?.textContent ?? '';
      expect(findings).toContain('Unestimated stories');
      expect(findings).toContain('SHD-701 has no story points');
    });

    it('says there are no findings for a healthy ticket', async () => {
      const { el } = await render([anIssue({ key: 'SHD-703' })], '/sprints/snap-1/SHD-703');
      expect(el.querySelector('#findings-h + p')?.textContent).toContain('No findings');
    });

    it('links the sub-tasks, keeping the filter', async () => {
      const { el } = await render(family, '/sprints/snap-1/SHD-710?q=SHD');
      expect(href(el, '#sub-h + ul a')).toBe('/sprints/snap-1/SHD-711?q=SHD');
    });

    it('links the parent, keeping the filter', async () => {
      const { el } = await render(family, '/sprints/snap-1/SHD-711?q=SHD');
      expect(href(el, '.fields a')).toBe('/sprints/snap-1/SHD-710?q=SHD');
    });

    it('shows a not-found state for an unknown key with a link back to the filtered sprint', async () => {
      const { el } = await render([anIssue()], '/sprints/snap-1/SHD-999?type=bug');
      expect(el.querySelector('h1')?.textContent).toContain('not found');
      expect(href(el, 'a')).toBe('/sprints/snap-1?type=bug');
      expect(el.querySelector('a[rel=next], a[rel=prev]')).toBeNull();
    });

    it('says the import is missing, not the ticket, when the import does not exist', async () => {
      const { el } = await render(async () => undefined, '/sprints/gone/SHD-1');
      expect(el.querySelector('h1')?.textContent).toBe('Import not found');
      expect(href(el, 'a')).toBe('/import');
    });

    it('shows an alert when the import cannot be loaded', async () => {
      const { el } = await render(async () => {
        throw new Error('IndexedDB is unavailable');
      }, '/sprints/snap-1/SHD-1');
      expect(el.querySelector('[role=alert]')?.textContent).toContain('Could not load');
      expect(el.querySelector('h1')).toBeNull();
    });

    it('reloads the findings when the stored data changes, e.g. after a rule change', async () => {
      const issues = [anIssue({ key: 'SHD-720', status: 'Draft' })];
      let config: HealthConfig = DEFAULT_HEALTH_CONFIG;
      const { harness, store, el } = await render(
        async () => reportOf(issues, config),
        '/sprints/snap-1/SHD-720',
      );
      const before = el.querySelector('.findings')?.textContent;

      config = {
        ...DEFAULT_HEALTH_CONFIG,
        approval: { ...DEFAULT_HEALTH_CONFIG.approval, unapprovedStatuses: [] },
      };
      store.version.update((v) => v + 1);
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();

      expect(store.loadReport).toHaveBeenCalledTimes(2);
      expect(before).toContain('Unapproved');
      expect(el.querySelector('.findings')).toBeNull();
      expect(el.querySelector('#findings-h + p')?.textContent).toContain('No findings');
    });

    it('keeps the ticket and the focused heading on screen while it reloads', async () => {
      let calls = 0;
      const { harness, store, el } = await render(
        // The first load settles; the reload never does, so the test sees the reloading state.
        () =>
          ++calls === 1
            ? Promise.resolve(reportOf([anIssue({ key: 'SHD-721', summary: 'Pay flow' })]))
            : new Promise<SnapshotReport>(() => undefined),
        '/sprints/snap-1/SHD-721',
      );
      const heading = el.querySelector<HTMLElement>('h1')!;
      heading.focus();

      store.version.update((v) => v + 1);
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.fixture.detectChanges();

      expect(store.loadReport).toHaveBeenCalledTimes(2);
      expect(el.querySelector('h1')).toBe(heading);
      expect(document.activeElement).toBe(heading);
      expect(heading.textContent).toContain('SHD-721 Pay flow');
      expect(el.querySelector('[role=status]')?.textContent?.trim()).toBe('');
    });
  });

  describe('accessibility', () => {
    it('has no axe violations on a ticket with findings, parent and pager', async () => {
      const parent = anIssue({ key: 'SHD-730', status: 'Draft' });
      const child = anIssue({ key: 'SHD-731', type: 'subtask', parentKey: 'SHD-730' });
      const { el } = await render(
        [anIssue({ key: 'SHD-729' }), parent, child],
        '/sprints/snap-1/SHD-730',
      );
      await expectNoAxeViolations(el);
    });

    it('has no axe violations on the ticket-not-found state', async () => {
      const { el } = await render([anIssue()], '/sprints/snap-1/SHD-999');
      await expectNoAxeViolations(el);
    });

    it('has no axe violations on the import-not-found state', async () => {
      const { el } = await render(async () => undefined, '/sprints/gone/SHD-1');
      await expectNoAxeViolations(el);
    });

    it('has no axe violations on the error state', async () => {
      const { el } = await render(async () => {
        throw new Error('IndexedDB is unavailable');
      }, '/sprints/snap-1/SHD-1');
      await expectNoAxeViolations(el);
    });
  });

  describe('prev/next navigation', () => {
    const story = () => anIssue({ key: 'SHD-1' });
    const bugA = () => anIssue({ key: 'SHD-2', type: 'bug', rawType: 'Bug' });
    const task = () => anIssue({ key: 'SHD-3', type: 'task', rawType: 'Task' });
    const bugB = () => anIssue({ key: 'SHD-4', type: 'bug', rawType: 'Bug' });
    const sprint = () => [story(), bugA(), task(), bugB()];

    it('links the neighbours in the unfiltered sprint list', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1/SHD-2');
      expect(href(el, 'a[rel=prev]')).toBe('/sprints/snap-1/SHD-1');
      expect(href(el, 'a[rel=next]')).toBe('/sprints/snap-1/SHD-3');
      expect(el.querySelector('.position')?.textContent).toContain('2 of 4 issues');
    });

    it('steps only through the filtered list and keeps the filter on every link', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1/SHD-2?type=bug');
      expect(el.querySelector('a[rel=prev]')).toBeNull();
      expect(el.querySelector('.pager')?.textContent).toContain('No previous');
      expect(href(el, 'a[rel=next]')).toBe('/sprints/snap-1/SHD-4?type=bug');
      expect(el.querySelector('.position')?.textContent).toContain('1 of 2 filtered issues');
      expect(href(el, '.pager > a')).toBe('/sprints/snap-1?type=bug');
    });

    it('has no next link on the last issue', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1/SHD-4?type=bug');
      expect(href(el, 'a[rel=prev]')).toBe('/sprints/snap-1/SHD-2?type=bug');
      expect(el.querySelector('a[rel=next]')).toBeNull();
      expect(el.querySelector('.pager')?.textContent).toContain('No next');
    });

    it('has neither link when the filter leaves a single issue', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1/SHD-3?type=task');
      expect(el.querySelector('a[rel=prev], a[rel=next]')).toBeNull();
      expect(el.querySelector('.position')?.textContent).toContain('1 of 1');
    });

    it('says so when the ticket is not in the filtered list', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1/SHD-1?type=bug');
      expect(el.querySelector('a[rel=prev], a[rel=next]')).toBeNull();
      expect(el.querySelector('.pager')?.textContent).toContain('not in the filtered issue list');
    });

    it('says so when the ticket is outside the sprint even without a filter', async () => {
      const elsewhere = anIssue({ key: 'SHD-9', sprints: ['Sprint 41'] });
      const { el } = await render([...sprint(), elsewhere], '/sprints/snap-1/SHD-9');
      expect(el.querySelector('h1')?.textContent).toContain('SHD-9');
      expect(el.querySelector('a[rel=prev], a[rel=next]')).toBeNull();
      expect(el.querySelector('.pager')?.textContent).toContain(
        'This ticket is not in the sprint issue list.',
      );
      expect(href(el, '.pager > a')).toBe('/sprints/snap-1');
    });

    it('treats invalid filter params as no filter', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1/SHD-2?type=feature&check=nope');
      expect(href(el, 'a[rel=prev]')).toBe('/sprints/snap-1/SHD-1');
      expect(el.querySelector('.position')?.textContent).toContain('2 of 4 issues');
    });

    it('moves to the next ticket when the link is followed', async () => {
      const { harness, el } = await render(sprint(), '/sprints/snap-1/SHD-2?type=bug');
      el.querySelector<HTMLAnchorElement>('a[rel=next]')!.click();
      await harness.fixture.whenStable();
      harness.fixture.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/sprints/snap-1/SHD-4?type=bug');
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('SHD-4');
    });
  });
});
