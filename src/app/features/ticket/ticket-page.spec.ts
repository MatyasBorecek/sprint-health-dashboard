import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { anIssue } from '../../../testing/issue.builder';
import { SnapshotStore } from '../../data-access/snapshot.store';
import { buildHealthReport, DEFAULT_HEALTH_CONFIG, ImportSnapshot, Issue } from '../../domain';
import { TicketPage } from './ticket-page';

@Component({ template: 'sprint' })
class SprintStub {}

async function render(issues: Issue[], url: string) {
  const snapshot: ImportSnapshot = {
    id: 'snap-1',
    importedAt: '2026-12-02T10:00:00.000Z',
    fileName: 'export.json',
    format: 'jira-json',
    sprintName: 'Sprint 42',
    issues,
    warnings: [],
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
      {
        provide: SnapshotStore,
        useValue: {
          loadReport: async () => ({
            snapshot,
            report: buildHealthReport(snapshot, DEFAULT_HEALTH_CONFIG),
          }),
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, TicketPage);
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
  return { harness, el: harness.routeNativeElement as HTMLElement };
}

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

    it('links the parent and the sub-tasks, keeping the filter', async () => {
      const parent = anIssue({ key: 'SHD-710' });
      const child = anIssue({ key: 'SHD-711', type: 'subtask', parentKey: 'SHD-710' });
      const { el } = await render([parent, child], '/sprints/snap-1/SHD-710?q=SHD');
      expect(href(el, '#sub-h + ul a')).toBe('/sprints/snap-1/SHD-711?q=SHD');
      TestBed.resetTestingModule();
      const childPage = await render([parent, child], '/sprints/snap-1/SHD-711?q=SHD');
      expect(href(childPage.el, '.fields a')).toBe('/sprints/snap-1/SHD-710?q=SHD');
    });

    it('shows a not-found state for an unknown key with a link back to the filtered sprint', async () => {
      const { el } = await render([anIssue()], '/sprints/snap-1/SHD-999?type=bug');
      expect(el.querySelector('h1')?.textContent).toContain('not found');
      expect(href(el, 'a')).toBe('/sprints/snap-1?type=bug');
      expect(el.querySelector('a[rel=next], a[rel=prev]')).toBeNull();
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
