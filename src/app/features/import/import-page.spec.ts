import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SnapshotStore } from '../../data-access';
import { SnapshotMeta } from '../../domain';
import { ImportPage } from './import-page';

const PREVIEW = {
  format: 'jira-json' as const,
  issues: [{}, {}, {}],
  sprintNames: ['Sprint 41', 'Sprint 42'],
  warnings: ['Row 3 skipped'],
  suggestedSprint: 'Sprint 42',
};

const META: SnapshotMeta = {
  id: 's1',
  importedAt: '2026-01-01T10:00:00.000Z',
  fileName: 'a.json',
  format: 'jira-json',
  sprintName: 'Sprint 41',
  warnings: [],
  issueCount: 5,
};

function setup(overrides: Partial<Record<'preview' | 'importFile', unknown>> = {}) {
  const store = {
    preview: vi.fn(() => PREVIEW),
    importFile: vi.fn(async () => ({ id: 'new-id' })),
    delete: vi.fn(async () => undefined),
    snapshots: { value: signal([META]), isLoading: signal(false) },
    ...overrides,
  };
  TestBed.configureTestingModule({
    providers: [{ provide: SnapshotStore, useValue: store }, provideRouter([])],
  });
  const fixture = TestBed.createComponent(ImportPage);
  return { store, fixture, el: fixture.nativeElement as HTMLElement };
}

function stubSample(ok = true) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok, status: ok ? 200 : 404, text: async () => '{"issues":[]}' })),
  );
}

async function clickSample(f: ReturnType<typeof setup>) {
  f.fixture.detectChanges();
  const button = Array.from(f.el.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === 'Load sample data',
  )!;
  button.click();
  await f.fixture.whenStable();
  f.fixture.detectChanges();
}

describe('ImportPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows a preview with format, count, warnings and the suggested sprint', async () => {
    stubSample();
    const f = setup();
    await clickSample(f);

    expect(f.el.querySelector('h1')?.textContent).toBe('Import');
    expect(f.el.querySelector('.preview')?.textContent).toContain('jira-json');
    expect(f.el.querySelector('.warnings')?.textContent).toContain('Row 3 skipped');
    const select = f.el.querySelector<HTMLSelectElement>('#sprint-select')!;
    expect(select.value).toBe('Sprint 42');
  });

  it('previews a chosen file', async () => {
    const f = setup();
    f.fixture.detectChanges();
    const input = f.el.querySelector<HTMLInputElement>('#export-file')!;
    const file = { name: 'x.csv', text: async () => 'a,b' };
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await f.fixture.whenStable();
    f.fixture.detectChanges();

    expect(f.store.preview).toHaveBeenCalledWith({ fileName: 'x.csv', content: 'a,b' });
    expect(f.el.querySelector('.preview')).not.toBeNull();
  });

  it('shows the error in an alert when the file is unusable', async () => {
    stubSample();
    const f = setup({
      preview: vi.fn(() => {
        throw new Error('Unrecognised file: expected a Jira JSON or CSV export.');
      }),
    });
    await clickSample(f);

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain('Unrecognised file');
    expect(f.el.querySelector('.preview')).toBeNull();
  });

  it('saves the import and navigates to the new sprint page', async () => {
    stubSample();
    const f = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await clickSample(f);

    const submit = Array.from(f.el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Save import',
    )!;
    submit.click();
    await f.fixture.whenStable();

    expect(f.store.importFile).toHaveBeenCalledWith(
      { fileName: 'sprint-export.json', content: '{"issues":[]}' },
      'Sprint 42',
    );
    expect(navigate).toHaveBeenCalledWith(['/sprints', 'new-id']);
  });

  it('lists stored imports with a link and a labelled delete button', async () => {
    const f = setup();
    f.fixture.detectChanges();

    const link = f.el.querySelector<HTMLAnchorElement>('.stored a')!;
    expect(link.getAttribute('href')).toBe('/sprints/s1');
    const del = f.el.querySelector<HTMLButtonElement>('.stored button')!;
    expect(del.getAttribute('aria-label')).toBe('Delete import Sprint 41');
    del.click();
    expect(f.store.delete).toHaveBeenCalledWith('s1');
  });
});
