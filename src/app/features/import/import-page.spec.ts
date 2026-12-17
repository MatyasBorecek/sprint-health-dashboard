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

const SAMPLE = { fileName: 'sprint-export.json', content: '{"issues":[]}' };

async function setup(preview: () => ImportPreview = () => PREVIEW) {
  const store = aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] });
  store.preview.mockImplementation(preview);
  store.fieldCandidates.mockReturnValue(CANDIDATES);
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
  Object.defineProperty(input, 'files', { value: [file] });
  input.dispatchEvent(new Event('change'));
  await f.fixture.whenStable();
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

    expect(f.store.preview).toHaveBeenCalledWith({ fileName: 'x.csv', content: 'a,b' }, {});
    expect(f.el.querySelector('.preview')).not.toBeNull();
  });

  it('says in an alert when the chosen file is empty', async () => {
    const f = await setup();
    await chooseFile(f, { name: 'empty.json', text: async () => '  ' });

    expect(f.el.querySelector('[role="alert"]')?.textContent).toContain('empty.json is empty.');
    expect(f.store.preview).not.toHaveBeenCalled();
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

    expect(f.store.preview).toHaveBeenLastCalledWith(SAMPLE, {
      storyPoints: ['customfield_10016'],
      sprint: ['customfield_10020'],
    });
    expect(f.store.fieldCandidates).toHaveBeenCalledTimes(1);
  });

  it('resets the field mapping when another file is loaded', async () => {
    stubSample();
    const f = await setup();
    await clickSample(f);
    await pick(f, '#map-story-points', 'customfield_10016');

    await clickSample(f);

    expect(f.el.querySelector<HTMLSelectElement>('#map-story-points')!.value).toBe('');
    expect(f.store.preview).toHaveBeenLastCalledWith(SAMPLE, {});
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

    expect(f.store.preview).toHaveBeenLastCalledWith({ fileName: 'mine.csv', content: 'a,b' }, {});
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
