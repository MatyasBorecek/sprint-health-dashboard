import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router, withComponentInputBinding } from '@angular/router';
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
import { SprintPage } from './sprint-page';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: 'ticket',
})
class TicketStub {}

function snapshotOf(issues: Issue[] = [anIssue()]): ImportSnapshot {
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

const reportOf = (snapshot: ImportSnapshot, config = DEFAULT_HEALTH_CONFIG): SnapshotReport => ({
  snapshot,
  report: buildHealthReport(snapshot, config),
});

/** `snapshot` = what the store returns; a function = a custom loader (errors, changing data). */
async function render(
  snapshot: ImportSnapshot | undefined | (() => Promise<SnapshotReport | undefined>),
  url = '/sprints/snap-1',
) {
  const store = {
    version: signal(0),
    loadReport: vi.fn(
      typeof snapshot === 'function' ? snapshot : async () => snapshot && reportOf(snapshot),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'sprints/:snapshotId', component: SprintPage },
          { path: 'sprints/:snapshotId/:key', component: TicketStub },
        ],
        withComponentInputBinding(),
      ),
      { provide: SnapshotStore, useValue: store },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, SprintPage);
  await settle(harness);
  return { harness, store, el: harness.routeNativeElement as HTMLElement };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lets the filter debounce, the URL write and the re-render finish. */
async function settle(harness: RouterTestingHarness) {
  await sleep(250);
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
}

const texts = (el: HTMLElement, selector: string) =>
  [...el.querySelectorAll(selector)].map((node) => node.textContent?.trim());
const keys = (el: HTMLElement) => texts(el, '.issues tbody th[scope=row]');
const url = () => TestBed.inject(Router).url;

function setField(el: HTMLElement, selector: string, value: string) {
  const field = el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
}

const story = anIssue({ key: 'SHD-1', summary: 'Login form', labels: ['frontend'] });
const unlabelledBug = anIssue({ key: 'SHD-2', type: 'bug', rawType: 'Bug', summary: 'Crash' });
const labelledBug = anIssue({
  key: 'SHD-3',
  type: 'bug',
  rawType: 'Bug',
  summary: 'Typo',
  labels: ['root-cause:spec'],
});
const sprint = () => snapshotOf([story, unlabelledBug, labelledBug]);
const causesCard = (el: HTMLElement) =>
  [...el.querySelectorAll('article')].find((node) =>
    node.textContent?.includes('Bug root causes'),
  )!;

describe('SprintPage', () => {
  describe('overview', () => {
    it('shows the sprint name, the overall severity and one card per health check', async () => {
      const { el } = await render(snapshotOf());
      expect(el.querySelector('h1')?.textContent).toContain('Sprint 42');
      expect(el.querySelector('.overall')?.textContent).toContain('Overall health');
      expect(el.querySelector('.overall app-severity-badge')?.textContent).toBe('OK');
      expect(texts(el, 'article h3')).toHaveLength(5);
      expect(texts(el, 'article h3')).toContain('Unestimated stories');
    });

    it('lists the metric numbers on each card', async () => {
      const { el } = await render(sprint());
      const card = [...el.querySelectorAll('article')].find((node) =>
        node.textContent?.includes('Bug root causes'),
      )!;
      const metrics = Object.fromEntries(
        [...card.querySelectorAll('.metrics div')].map((pair) => [
          pair.querySelector('dt')?.textContent?.trim(),
          pair.querySelector('dd')?.textContent?.trim(),
        ]),
      );
      expect(metrics).toMatchObject({ bugs: '2', spec: '1', missing: '1' });
    });

    it('counts a single finding on a card as "1 finding"', async () => {
      const { el } = await render(snapshotOf([unlabelledBug]));
      expect(causesCard(el).querySelector('summary')?.textContent?.trim()).toBe('1 finding');
    });

    it('counts several findings on a card as "n findings"', async () => {
      const secondBug = anIssue({ key: 'SHD-4', type: 'bug', rawType: 'Bug', summary: 'Hang' });
      const { el } = await render(snapshotOf([unlabelledBug, secondBug]));
      expect(causesCard(el).querySelector('summary')?.textContent?.trim()).toBe('2 findings');
    });

    it('names the page after the file when the import has no sprint', async () => {
      const { el } = await render({ ...snapshotOf(), sprintName: null });
      expect(el.querySelector('h1')?.textContent?.trim()).toBe('export.json');
    });

    it('shows a not-found state when the import does not exist', async () => {
      const { el } = await render(undefined);
      expect(el.querySelector('h1')?.textContent).toContain('not found');
      expect(el.querySelector('table')).toBeNull();
    });

    it('shows an alert when the import cannot be loaded', async () => {
      const { el } = await render(async () => {
        throw new Error('IndexedDB is unavailable');
      });
      expect(el.querySelector('[role=alert]')?.textContent).toContain('Could not load');
      expect(el.querySelector('h1')).toBeNull();
    });

    it('reloads the report when the stored data changes, e.g. after a rule change', async () => {
      const issues = [anIssue({ key: 'SHD-1', status: 'Draft' })];
      const draftApproved = {
        ...DEFAULT_HEALTH_CONFIG,
        approval: { ...DEFAULT_HEALTH_CONFIG.approval, unapprovedStatuses: [] },
      };
      let config: HealthConfig = DEFAULT_HEALTH_CONFIG;
      const { harness, store, el } = await render(async () => reportOf(snapshotOf(issues), config));
      const badge = () => el.querySelector('.overall app-severity-badge')?.textContent;
      const before = badge();

      config = draftApproved;
      store.version.update((v) => v + 1);
      await settle(harness);

      expect(store.loadReport).toHaveBeenCalledTimes(2);
      expect(before).not.toBe('OK');
      expect(badge()).toBe('OK');
    });

    it('keeps the report, the filters and the focused heading on screen while it reloads', async () => {
      let calls = 0;
      const { harness, store, el } = await render(
        // The first load settles; the reload never does, so the test sees the reloading state.
        () =>
          ++calls === 1
            ? Promise.resolve(reportOf(sprint()))
            : new Promise<SnapshotReport>(() => undefined),
        '/sprints/snap-1?q=typo',
      );
      const heading = el.querySelector<HTMLElement>('h1')!;
      heading.focus();

      store.version.update((v) => v + 1);
      await sleep(250);
      harness.fixture.detectChanges();

      expect(store.loadReport).toHaveBeenCalledTimes(2);
      expect(el.querySelector('h1')).toBe(heading);
      expect(document.activeElement).toBe(heading);
      expect(el.querySelector<HTMLInputElement>('input[type=search]')?.value).toBe('typo');
      expect(keys(el)).toEqual(['SHD-3']);
      expect(el.querySelector('[role=status]')?.textContent?.trim()).toBe('');
    });

    it('keeps the filters and the focused heading after the reload settles', async () => {
      const { harness, store, el } = await render(sprint(), '/sprints/snap-1?q=typo');
      const heading = el.querySelector<HTMLElement>('h1')!;
      heading.focus();

      store.version.update((v) => v + 1);
      await settle(harness);

      expect(store.loadReport).toHaveBeenCalledTimes(2);
      expect(el.querySelector('h1')).toBe(heading);
      expect(document.activeElement).toBe(heading);
      expect(url()).toBe('/sprints/snap-1?q=typo');
      expect(keys(el)).toEqual(['SHD-3']);
    });
  });

  describe('accessibility', () => {
    it('has no axe violations on the overview with findings and a filter applied', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?type=bug');
      await expectNoAxeViolations(el);
    });

    it('has no axe violations on the not-found state', async () => {
      const { el } = await render(undefined);
      await expectNoAxeViolations(el);
    });

    it('has no axe violations on the error state', async () => {
      const { el } = await render(async () => {
        throw new Error('boom');
      });
      await expectNoAxeViolations(el);
    });
  });

  describe('root-cause chart', () => {
    it('draws a bar per known cause plus unknown and missing labels', async () => {
      const { el } = await render(sprint());
      const labels = texts(el, 'app-bar-chart svg text.label');
      expect(labels).toEqual([
        ...DEFAULT_HEALTH_CONFIG.rootCause.knownCauses,
        'unknown label',
        'no label',
      ]);
      expect(el.querySelector('app-bar-chart desc')?.textContent).toContain('spec: 1');
      expect(el.querySelector('app-bar-chart desc')?.textContent).toContain('no label: 1');
    });

    it('says there are no bugs instead of drawing an empty chart', async () => {
      const { el } = await render(snapshotOf([story]));
      expect(el.querySelector('app-bar-chart svg')).toBeNull();
      expect(el.querySelector('app-bar-chart .empty')?.textContent).toContain('No bugs');
    });
  });

  describe('issue table', () => {
    it('shows key, type, status, labels, points and findings for each sprint issue', async () => {
      const { el } = await render(sprint());
      expect(keys(el)).toEqual(['SHD-1', 'SHD-2', 'SHD-3']);
      const cells = texts(el, '.issues tbody tr:first-child td');
      expect(cells).toEqual(['Login form', 'story', 'In Progress', 'frontend', '3', '0']);
      const bugFindings = el.querySelector('.issues tbody tr:nth-child(2) td.findings');
      expect(bugFindings?.textContent).toContain('1');
      expect(bugFindings?.querySelector('app-severity-badge')?.textContent).toBe('Warning');
    });

    it('links each ticket with the current filter in the query string', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?type=bug');
      const link = el.querySelector('.issues tbody a');
      expect(link?.getAttribute('href')).toBe('/sprints/snap-1/SHD-2?type=bug');
    });

    it('links each ticket without a query string when nothing is filtered', async () => {
      const { el } = await render(sprint());
      expect(el.querySelector('.issues tbody a')?.getAttribute('href')).toBe(
        '/sprints/snap-1/SHD-1',
      );
    });
  });

  describe('filters', () => {
    it('narrows the table by text and writes it to the URL after the debounce', async () => {
      const { harness, el } = await render(sprint());
      setField(el, 'input[type=search]', 'TYPO');
      await settle(harness);
      expect(keys(el)).toEqual(['SHD-3']);
      expect(url()).toBe('/sprints/snap-1?q=TYPO');
      expect(el.querySelector<HTMLInputElement>('input[type=search]')?.value).toBe('TYPO');
    });

    it('adds one history entry per settled filter, not one per keystroke', async () => {
      const { harness, el } = await render(sprint());
      const router = TestBed.inject(Router);
      const urls: string[] = [];
      router.events.subscribe((event) => {
        if (event instanceof NavigationEnd) urls.push(event.urlAfterRedirects);
      });
      setField(el, 'input[type=search]', 'c');
      setField(el, 'input[type=search]', 'cr');
      setField(el, 'input[type=search]', 'crash');
      await settle(harness);
      expect(urls).toEqual(['/sprints/snap-1?q=crash']);
    });

    it('matches the text against labels too', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?q=frontend');
      expect(keys(el)).toEqual(['SHD-1']);
    });

    it('filters by type from the form', async () => {
      const { harness, el } = await render(sprint());
      setField(el, 'select[formControlName=type]', 'bug');
      await settle(harness);
      expect(keys(el)).toEqual(['SHD-2', 'SHD-3']);
      expect(url()).toBe('/sprints/snap-1?type=bug');
    });

    it('filters by the worst finding severity', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?severity=warning');
      expect(keys(el)).toEqual(['SHD-2']);
    });

    it('treats the ok severity filter as issues without findings', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?severity=ok');
      expect(keys(el)).toEqual(['SHD-1', 'SHD-3']);
    });

    it('filters by health check', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?check=bug-root-causes');
      expect(keys(el)).toEqual(['SHD-2']);
    });

    it('fills the form from a shared URL', async () => {
      const { el } = await render(
        sprint(),
        '/sprints/snap-1?q=crash&type=bug&check=bug-root-causes',
      );
      expect(el.querySelector<HTMLInputElement>('input[type=search]')?.value).toBe('crash');
      expect(el.querySelector<HTMLSelectElement>('select[formControlName=type]')?.value).toBe(
        'bug',
      );
      expect(el.querySelector<HTMLSelectElement>('select[formControlName=check]')?.value).toBe(
        'bug-root-causes',
      );
      expect(keys(el)).toEqual(['SHD-2']);
    });

    it('ignores unknown or malformed filter params', async () => {
      const { el } = await render(
        sprint(),
        '/sprints/snap-1?type=feature&severity=bad&check=nope&q=a&q=b',
      );
      expect(keys(el)).toEqual(['SHD-1', 'SHD-2', 'SHD-3']);
      expect(el.querySelector<HTMLSelectElement>('select[formControlName=type]')?.value).toBe('');
    });

    it('says so when nothing matches', async () => {
      const { el } = await render(sprint(), '/sprints/snap-1?q=nothing-like-this');
      expect(keys(el)).toEqual([]);
      expect(el.querySelector('.issues tbody')?.textContent).toContain(
        'No issues match the filters.',
      );
      expect(el.querySelector('.muted[role=status]')?.textContent).toContain(
        'Showing 0 of 3 issues',
      );
    });

    it('restores the form when the URL changes, e.g. on the back button', async () => {
      const { harness, el } = await render(sprint(), '/sprints/snap-1?type=bug');
      await harness.navigateByUrl('/sprints/snap-1');
      await settle(harness);
      expect(el.querySelector<HTMLSelectElement>('select[formControlName=type]')?.value).toBe('');
      expect(keys(el)).toHaveLength(3);
      expect(url()).toBe('/sprints/snap-1');
    });

    it('keeps the later URL when back and forward come within the debounce', async () => {
      const { harness, el } = await render(sprint(), '/sprints/snap-1?type=bug');
      await harness.navigateByUrl('/sprints/snap-1');
      await harness.navigateByUrl('/sprints/snap-1?type=bug');
      await settle(harness);
      expect(url()).toBe('/sprints/snap-1?type=bug');
      expect(el.querySelector<HTMLSelectElement>('select[formControlName=type]')?.value).toBe(
        'bug',
      );
      expect(keys(el)).toEqual(['SHD-2', 'SHD-3']);
    });

    it('shows the issues of one check from its card', async () => {
      const { harness, el } = await render(sprint());
      const card = [...el.querySelectorAll('article')].find((node) =>
        node.textContent?.includes('Bug root causes'),
      )!;
      card.querySelector<HTMLButtonElement>('button')!.click();
      await settle(harness);
      expect(url()).toBe('/sprints/snap-1?check=bug-root-causes');
      expect(keys(el)).toEqual(['SHD-2']);
    });

    it('clears every filter', async () => {
      const { harness, el } = await render(sprint(), '/sprints/snap-1?type=bug&q=crash');
      const clear = [...el.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Clear'),
      );
      clear!.click();
      await settle(harness);
      expect(url()).toBe('/sprints/snap-1');
      expect(keys(el)).toHaveLength(3);
      expect([...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Clear'))).toBe(
        false,
      );
      expect(document.activeElement).toBe(el.querySelector('input[type=search]'));
    });
  });
});
