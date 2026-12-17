import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportPreview, SnapshotStore } from '../../data-access';
import { DEFAULT_HEALTH_CONFIG } from '../../domain';
import { anIssue } from '../../../testing/issue.builder';
import {
  aSnapshotMeta,
  aSnapshotStoreStub,
  anImportPreview,
} from '../../../testing/snapshot-store.stub';
import { expectNoAxeViolations } from '../../../testing/axe';
import { ImportPage } from './import-page';

const PREVIEW = anImportPreview({
  issues: [
    anIssue({ storyPoints: 3, sprints: ['Sprint 42'] }),
    anIssue({ storyPoints: null, sprints: ['Sprint 42'] }),
    anIssue({ storyPoints: null, sprints: [] }),
  ],
  warnings: ['Row 3 skipped'],
});

const CANDIDATES = {
  storyPoints: [{ id: 'customfield_10016', label: 'Story Points (customfield_10016)' }],
  sprint: [{ id: 'customfield_10020', label: 'Sprint (customfield_10020)' }],
};

const WITH_SIGNAL = { signal: expect.any(AbortSignal) };

const SAMPLE = { fileName: 'sprint-export.json', content: '{"issues":[]}' };

async function setup(preview: () => ImportPreview = () => PREVIEW) {
  const store = aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] });
  store.loadPreview.mockImplementation(async () => preview());
  store.loadFieldCandidates.mockResolvedValue(CANDIDATES);
  TestBed.configureTestingModule({
    providers: [{ provide: SnapshotStore, useValue: store }, provideRouter([])],
  });
  const fixture = TestBed.createComponent(ImportPage);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)!;
  return { store, fixture, el, button };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function stubSample(ok = true) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok, status: ok ? 200 : 404, text: async () => SAMPLE.content })),
  );
}

async function clickSample(f: Setup) {
  f.button('Load sample data').click();
  await f.fixture.whenStable();
}

async function chooseFile(f: Setup, file: { name: string; text: () => Promise<string> }) {
  const input = f.el.querySelector<HTMLInputElement>('#export-file')!;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
  await f.fixture.whenStable();
}

/** Renders until `check` passes; for states where a resource is still loading, so `whenStable` would hang. */
async function renderUntil(f: Setup, check: () => void) {
  await vi.waitFor(() => {
    f.fixture.detectChanges();
    check();
  });
}

/** Makes the next `loadPreview` wait until the test settles it. */
function holdNextPreview(f: Setup) {
  const held: { resolve: (p: ImportPreview) => void; reject: (e: Error) => void } = {
    resolve: () => undefined,
    reject: () => undefined,
  };
  f.store.loadPreview.mockImplementationOnce(
    () =>
      new Promise<ImportPreview>((resolve, reject) => {
        held.resolve = resolve;
        held.reject = reject;
      }),
  );
  return held;
}

function change(f: Setup, selector: string, value: string) {
  const select = f.el.querySelector<HTMLSelectElement>(selector)!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  return select;
}

async function pick(f: Setup, selector: string, value: string) {
  const select = f.el.querySelector<HTMLSelectElement>(selector)!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  await f.fixture.whenStable();
}

describe('ImportPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows a preview with format, count, warnings and the suggested sprint', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);

    expect(f.el.querySelector('h1')?.textContent).toBe('Import');
    expect(f.el.querySelector('.preview')?.textContent).toContain('jira-json');
    expect(f.el.querySelector('.warnings')?.textContent).toContain('Row 3 skipped');
    expect(f.el.querySelector<HTMLSelectElement>('#sprint-select')!.value).toBe('Sprint 42');
    expect(f.el.querySelector('.loaded')?.textContent).toContain('Loaded sprint-export.json.');
  });

  it('previews a chosen file with automatic field mapping', async () => {
    const f = await setup();
    await chooseFile(f, { name: 'x.csv', text: async () => 'a,b' });

    expect(f.store.loadPreview).toHaveBeenCalledWith(
      { fileName: 'x.csv', content: 'a,b' },
      {},
      WITH_SIGNAL,
    );
    expect(f.el.querySelector('.preview')).not.toBeNull();
  });

  it('says in an alert when the chosen file is empty', async () => {
    const f = await setup();
    await chooseFile(f, { name: 'empty.json', text: async () => '  ' });

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain('empty.json is empty.');
    expect(f.store.loadPreview).not.toHaveBeenCalled();
    expect(f.el.querySelector('.preview')).toBeNull();
  });

  it('shows the parse error in an alert when the file is unusable', async () => {
    stubSample();
    const f = await setup(() => {
      throw new Error('Unrecognised file: expected a Jira JSON or CSV export.');
    });
    await clickSample(f);

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain('Unrecognised file');
    expect(f.el.querySelector('.preview')).toBeNull();
    expect(f.el.querySelector('.loaded')?.textContent?.trim()).toBe('');
  });

  it('reports when the sample data cannot be fetched', async () => {
    stubSample(false);
    const f = await setup();
    await clickSample(f);

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain(
      'Sample data could not be loaded (HTTP 404).',
    );
  });

  it('offers field candidates and counts the issues the mapping finds values on', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);

    const options = Array.from(
      f.el.querySelectorAll<HTMLOptionElement>('#map-story-points option'),
    ).map((o) => o.textContent?.trim());
    expect(options).toEqual(['Automatic', 'Story Points (customfield_10016)']);
    expect(f.el.querySelector('#map-points-found')?.textContent).toContain(
      'Story points found on 1 of 3 issues.',
    );
    expect(f.el.querySelector('#map-sprint-found')?.textContent).toContain(
      'Sprint found on 2 of 3 issues.',
    );
  });

  it('re-parses the file with the picked fields', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);

    await pick(f, '#map-story-points', 'customfield_10016');
    await pick(f, '#map-sprint', 'customfield_10020');

    expect(f.store.loadPreview).toHaveBeenLastCalledWith(
      SAMPLE,
      {
        storyPoints: ['customfield_10016'],
        sprint: ['customfield_10020'],
      },
      WITH_SIGNAL,
    );
    expect(f.store.loadFieldCandidates).toHaveBeenCalledTimes(1);
  });

  it('says the file is being read until its preview arrives', async () => {
    stubSample();
    const f = await setup();
    const held = holdNextPreview(f);

    f.button('Load sample data').click();
    await renderUntil(f, () =>
      expect(f.el.querySelector('.loaded')?.textContent).toContain('Reading sprint-export.json…'),
    );
    expect(f.el.querySelector('.preview')).toBeNull();

    held.resolve(PREVIEW);
    await f.fixture.whenStable();
    expect(f.el.querySelector('.loaded')?.textContent).toContain('Loaded sprint-export.json.');
  });

  it('loads the field candidates only after the first preview', async () => {
    stubSample();
    const f = await setup();
    const held = holdNextPreview(f);

    f.button('Load sample data').click();
    await renderUntil(f, () => expect(f.store.loadPreview).toHaveBeenCalled());
    expect(f.store.loadFieldCandidates).not.toHaveBeenCalled();

    held.resolve(PREVIEW);
    await f.fixture.whenStable();
    expect(f.store.loadFieldCandidates).toHaveBeenCalledTimes(1);
  });

  it('keeps the preview and the focused field while a new mapping is parsed, then shows the new one', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);
    const held = holdNextPreview(f);
    f.el.querySelector<HTMLSelectElement>('#map-story-points')!.focus();

    change(f, '#map-story-points', 'customfield_10016');
    await renderUntil(f, () =>
      expect(f.el.querySelector('.loaded')?.textContent).toContain('Updating the preview…'),
    );

    expect(f.el.querySelector('.preview')?.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(f.el.querySelector('#map-story-points'));
    held.resolve(anImportPreview({ issues: [anIssue({ storyPoints: 5 })] }));
    await f.fixture.whenStable();
    expect(f.el.querySelector('#map-points-found')?.textContent).toContain(
      'Story points found on 1 of 1 issues.',
    );
    expect(f.el.querySelector('.preview')?.hasAttribute('aria-busy')).toBe(false);
    expect(document.activeElement).toBe(f.el.querySelector('#map-story-points'));
  });

  it('cancels the parse of a mapping that was changed again', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);
    holdNextPreview(f);

    change(f, '#map-story-points', 'customfield_10016');
    await renderUntil(f, () => expect(f.store.loadPreview).toHaveBeenCalledTimes(2));
    change(f, '#map-story-points', '');
    await f.fixture.whenStable();

    const stale = (f.store.loadPreview.mock.calls[1] as unknown[])[2] as { signal: AbortSignal };
    expect(stale.signal.aborted).toBe(true);
    expect(f.store.loadPreview).toHaveBeenCalledTimes(3);
  });

  it('does not save while a new mapping is still being parsed', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);
    holdNextPreview(f);

    change(f, '#map-story-points', 'customfield_10016');
    await renderUntil(f, () =>
      expect(f.button('Save import').getAttribute('aria-disabled')).toBe('true'),
    );
    f.button('Save import').click();
    await renderUntil(f, () => expect(f.el.querySelector('.preview')).not.toBeNull());

    expect(f.store.importFile).not.toHaveBeenCalled();
  });

  it('keeps the mapping controls when the parse of a new mapping fails', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);
    f.store.loadPreview.mockRejectedValueOnce(new Error('Worker crashed'));

    await pick(f, '#map-story-points', 'customfield_10016');

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain('Worker crashed');
    expect(f.el.querySelector('#map-story-points')).not.toBeNull();
    expect(f.button('Save import').getAttribute('aria-disabled')).toBe('true');

    await pick(f, '#map-story-points', '');

    expect(f.el.querySelector('[role="alert"]')).toBeNull();
    expect(f.button('Save import').hasAttribute('aria-disabled')).toBe(false);
  });

  it('shows the preview of the newest file when an older one finishes later', async () => {
    const f = await setup();
    const first = holdNextPreview(f);
    await renderUntil(f, () => undefined);
    const input = f.el.querySelector<HTMLInputElement>('#export-file')!;
    Object.defineProperty(input, 'files', {
      value: [{ name: 'old.csv', text: async () => 'a,b' }],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await renderUntil(f, () => expect(f.store.loadPreview).toHaveBeenCalledTimes(1));

    await chooseFile(f, { name: 'new.csv', text: async () => 'c,d' });
    first.resolve(anImportPreview({ format: 'jira-csv' }));
    await f.fixture.whenStable();

    expect(f.el.querySelector('.loaded')?.textContent).toContain('Loaded new.csv.');
    expect(f.el.querySelector('.preview')?.textContent).toContain('jira-json');
  });

  it('says when the field candidates cannot be read', async () => {
    stubSample();
    const f = await setup();
    f.store.loadFieldCandidates.mockRejectedValueOnce(new Error('Worker crashed'));

    await clickSample(f);

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain(
      'Field candidates could not be read: Worker crashed',
    );
    expect(f.el.querySelector('.preview')).not.toBeNull();
  });

  it('resets the field mapping when another file is loaded', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);
    await pick(f, '#map-story-points', 'customfield_10016');

    await clickSample(f);

    expect(f.el.querySelector<HTMLSelectElement>('#map-story-points')!.value).toBe('');
    expect(f.store.loadPreview).toHaveBeenLastCalledWith(SAMPLE, {}, WITH_SIGNAL);
  });

  it('saves the import with the picked sprint and mapping, then opens the sprint', async () => {
    stubSample();
    const f = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await clickSample(f);
    await pick(f, '#map-story-points', 'customfield_10016');

    f.button('Save import').click();
    await f.fixture.whenStable();

    expect(f.store.importFile).toHaveBeenCalledWith(SAMPLE, 'Sprint 42', {
      storyPoints: ['customfield_10016'],
    });
    expect(navigate).toHaveBeenCalledWith(['/sprints', 'new-id']);
  });

  it('saves the whole export when no sprint is picked', async () => {
    stubSample();
    const f = await setup();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await clickSample(f);
    await pick(f, '#sprint-select', '');

    f.button('Save import').click();
    await f.fixture.whenStable();

    expect(f.store.importFile).toHaveBeenCalledWith(SAMPLE, null, {});
  });

  it('shows a failed save in an alert and stays on the page', async () => {
    stubSample();
    const f = await setup();
    f.store.importFile.mockRejectedValueOnce(new Error('Quota exceeded'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await clickSample(f);

    f.button('Save import').click();
    await f.fixture.whenStable();

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain('Quota exceeded');
    expect(navigate).not.toHaveBeenCalled();
    expect(f.button('Save import').disabled).toBe(false);
  });

  it('shows a generic message when the save fails without an error message', async () => {
    stubSample();
    const f = await setup();
    f.store.importFile.mockRejectedValueOnce('quota');
    await clickSample(f);

    f.button('Save import').click();
    await f.fixture.whenStable();

    expect(f.el.querySelector('[role="alert"]')?.textContent?.trim()).toBe('The import failed.');
  });

  it('clears a failed save once the field mapping changes', async () => {
    stubSample();
    const f = await setup();
    f.store.importFile.mockRejectedValueOnce(new Error('Quota exceeded'));
    await clickSample(f);
    f.button('Save import').click();
    await f.fixture.whenStable();

    await pick(f, '#map-story-points', 'customfield_10016');

    expect(f.el.querySelector('[role="alert"]')).toBeNull();
  });

  it('ignores a second save while the first is still running', async () => {
    stubSample();
    const f = await setup();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    let finish!: (s: { id: string }) => void;
    f.store.importFile.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    await clickSample(f);

    f.button('Save import').click();
    await f.fixture.whenStable();
    expect(f.button('Save import').getAttribute('aria-disabled')).toBe('true');
    f.button('Save import').click();
    finish({ id: 'new-id' });
    await f.fixture.whenStable();

    expect(f.store.importFile).toHaveBeenCalledTimes(1);
  });

  it('keeps a file chosen while the sample data was still loading', async () => {
    let respond!: () => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((r) => {
            respond = () => r({ ok: true, status: 200, text: async () => SAMPLE.content });
          }),
      ),
    );
    const f = await setup();
    f.button('Load sample data').click();

    await chooseFile(f, { name: 'mine.csv', text: async () => 'a,b' });
    respond();
    await f.fixture.whenStable();

    expect(f.store.loadPreview).toHaveBeenLastCalledWith(
      { fileName: 'mine.csv', content: 'a,b' },
      {},
      WITH_SIGNAL,
    );
    expect(f.el.querySelector('.loaded')?.textContent).toContain('Loaded mine.csv.');
  });

  it('includes the stored imports and the rule settings', async () => {
    const f = await setup();

    expect(f.el.querySelector('app-stored-imports h2')?.textContent).toContain('Stored imports');
    expect(f.el.querySelector('app-rule-settings')).not.toBeNull();
  });

  it('shows the default rules again after clearing all data, dropping unsaved edits', async () => {
    const f = await setup();
    const prefix = f.el.querySelector<HTMLInputElement>('#rule-prefix')!;
    prefix.value = 'unsaved:';
    prefix.dispatchEvent(new Event('input'));
    await f.fixture.whenStable();

    f.button('Clear all data…').click();
    await f.fixture.whenStable();
    f.button('Yes, delete everything').click();
    await f.fixture.whenStable();

    expect(f.store.clearAll).toHaveBeenCalledTimes(1);
    expect(prefix.value).toBe(DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix);
  });

  describe('accessibility', () => {
    it('has no axe violations before a file is loaded', async () => {
      const f = await setup();
      await expectNoAxeViolations(f.el);
    });

    it('has no axe violations with a preview and the field mapping', async () => {
      stubSample();
      const f = await setup();
      await clickSample(f);
      await expectNoAxeViolations(f.el);
    });

    it('has no axe violations with a parse error', async () => {
      stubSample();
      const f = await setup(() => {
        throw new Error('Unrecognised file: expected a Jira JSON or CSV export.');
      });
      await clickSample(f);
      await expectNoAxeViolations(f.el);
    });
  });
});
