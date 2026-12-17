import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { anIssue } from '../../../testing/issue.builder';
import { SnapshotStore } from '../../data-access/snapshot.store';
import { buildHealthReport, DEFAULT_HEALTH_CONFIG, ImportSnapshot } from '../../domain';
import { SprintPage } from './sprint-page';

function snapshotOf(issues = [anIssue()]): ImportSnapshot {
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

async function render(snapshot: ImportSnapshot | undefined) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: SnapshotStore,
        useValue: {
          loadReport: async () =>
            snapshot && { snapshot, report: buildHealthReport(snapshot, DEFAULT_HEALTH_CONFIG) },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(SprintPage);
  fixture.componentRef.setInput('snapshotId', 'snap-1');
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const text = (el: HTMLElement, selector: string) =>
  [...el.querySelectorAll(selector)].map((node) => node.textContent?.trim());

describe('SprintPage', () => {
  it('shows the sprint name and one card per health check', async () => {
    const fixture = await render(snapshotOf());
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toContain('Sprint 42');
    const titles = text(el, 'article h3');
    expect(titles).toContain('Unestimated stories');
    expect(titles).toHaveLength(5);
  });

  it('lists the sprint issues with a link to each ticket', async () => {
    const issue = anIssue({ key: 'SHD-900', summary: 'Alpha' });
    const fixture = await render(snapshotOf([issue]));
    const link = (fixture.nativeElement as HTMLElement).querySelector('tbody a');
    expect(link?.getAttribute('href')).toBe('/sprints/snap-1/SHD-900');
  });

  it('narrows the table when searching by summary', async () => {
    const fixture = await render(
      snapshotOf([anIssue({ summary: 'Login form' }), anIssue({ summary: 'Billing export' })]),
    );
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);

    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = 'billing';
    input.dispatchEvent(new Event('input'));
    await sleep(300);
    fixture.detectChanges();

    expect(text(el, 'tbody tr td:nth-child(2)')).toEqual(['Billing export']);
  });

  it('shows only flagged issues when the checkbox is ticked', async () => {
    const flagged = anIssue({ summary: 'No estimate', storyPoints: null });
    const fine = anIssue({ summary: 'Estimated', storyPoints: 5 });
    const fixture = await render(snapshotOf([flagged, fine]));
    const el: HTMLElement = fixture.nativeElement;

    const box = el.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    box.click();
    fixture.detectChanges();

    expect(text(el, 'tbody tr td:nth-child(2)')).toEqual(['No estimate']);
  });

  it('shows a not-found state when the import does not exist', async () => {
    const fixture = await render(undefined);
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
      'not found',
    );
  });
});
