import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { anIssue } from '../../../testing/issue.builder';
import { SnapshotStore } from '../../data-access/snapshot.store';
import { buildHealthReport, DEFAULT_HEALTH_CONFIG, ImportSnapshot, Issue } from '../../domain';
import { TicketPage } from './ticket-page';

async function render(issues: Issue[], key: string) {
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
      provideRouter([]),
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
  const fixture = TestBed.createComponent(TicketPage);
  fixture.componentRef.setInput('snapshotId', 'snap-1');
  fixture.componentRef.setInput('key', key);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('TicketPage', () => {
  it('shows key, summary and fields', async () => {
    const el = await render(
      [anIssue({ key: 'SHD-700', summary: 'Pay flow', assignee: 'Ada', labels: ['x'] })],
      'SHD-700',
    );
    expect(el.querySelector('h1')?.textContent).toContain('SHD-700 Pay flow');
    expect(el.querySelector('dl')?.textContent).toContain('Ada');
  });

  it('lists the findings of this ticket with the check title', async () => {
    const el = await render(
      [anIssue({ key: 'SHD-701', storyPoints: null }), anIssue({ key: 'SHD-702' })],
      'SHD-701',
    );
    const findings = el.querySelector('.findings')?.textContent ?? '';
    expect(findings).toContain('Unestimated stories');
    expect(findings).toContain('SHD-701 has no story points');
  });

  it('says there are no findings for a healthy ticket', async () => {
    const el = await render([anIssue({ key: 'SHD-703', storyPoints: 3 })], 'SHD-703');
    expect(el.querySelector('#findings-h + p')?.textContent).toContain('No findings');
  });

  it('links the parent and lists sub-tasks', async () => {
    const parent = anIssue({ key: 'SHD-710' });
    const child = anIssue({ key: 'SHD-711', type: 'subtask', parentKey: 'SHD-710' });
    const parentEl = await render([parent, child], 'SHD-710');
    expect(parentEl.querySelector('#sub-h + ul a')?.getAttribute('href')).toBe(
      '/sprints/snap-1/SHD-711',
    );
  });

  it('shows a not-found state for an unknown key', async () => {
    const el = await render([anIssue()], 'SHD-999');
    expect(el.querySelector('h1')?.textContent).toContain('not found');
  });
});
