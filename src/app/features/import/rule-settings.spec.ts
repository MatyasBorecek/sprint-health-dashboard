import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '../../../testing/axe';
import { SnapshotStore } from '../../data-access';
import {
  buildHealthReport,
  DEFAULT_HEALTH_CONFIG,
  HealthConfig,
  ImportSnapshot,
} from '../../domain';
import { anIssue } from '../../../testing/issue.builder';
import {
  aSnapshotMeta,
  aSnapshotStoreStub,
  SnapshotStoreStub,
} from '../../../testing/snapshot-store.stub';
import { RuleSettings } from './rule-settings';

const SNAPSHOT: ImportSnapshot = {
  id: 's1',
  importedAt: '2026-01-01T10:00:00.000Z',
  fileName: 'a.json',
  format: 'jira-json',
  sprintName: 'Sprint 41',
  warnings: [],
  issues: [anIssue({ status: 'Draft', sprints: ['Sprint 41'] })],
};

async function setup(store: SnapshotStoreStub = aSnapshotStoreStub()) {
  TestBed.configureTestingModule({ providers: [{ provide: SnapshotStore, useValue: store }] });
  const fixture = TestBed.createComponent(RuleSettings);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const type = async (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    input(id).dispatchEvent(new Event('blur'));
    await fixture.whenStable();
  };
  const click = async (text: string) => {
    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === text)!
      .click();
    await fixture.whenStable();
  };
  const status = () => el.querySelector('[role="status"]')?.textContent?.trim();
  return { store, fixture, el, input, type, click, status };
}

/** A store whose latest import is reported with whatever config is currently stored. */
function storeWithLatestImport(): SnapshotStoreStub {
  const store = aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] });
  store.loadReport.mockImplementation(async () => ({
    snapshot: SNAPSHOT,
    report: buildHealthReport(SNAPSHOT, store.config.value() ?? DEFAULT_HEALTH_CONFIG),
  }));
  return store;
}

describe('RuleSettings', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('fills the form from the stored config', async () => {
    const config: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      approval: { mode: 'label', unapprovedStatuses: ['Draft'], approvedLabels: ['ok', 'go'] },
    };
    const f = await setup(aSnapshotStoreStub({ config }));

    expect(f.input('rule-statuses').value).toBe('Draft');
    expect(f.input('rule-approved-labels').value).toBe('ok, go');
    expect(f.el.querySelector<HTMLInputElement>('input[value="label"]')!.checked).toBe(true);
    expect(f.input('rule-pattern').value).toBe(DEFAULT_HEALTH_CONFIG.testDebt.testSubtaskPattern);
  });

  it('saves the edited rules as a config', async () => {
    const f = await setup();
    await f.type('rule-statuses', ' Draft, , draft, Backlog ');
    await f.type('rule-prefix', ' cause: ');

    await f.click('Save rules');

    expect(f.store.saveConfig).toHaveBeenCalledWith({
      ...DEFAULT_HEALTH_CONFIG,
      approval: { ...DEFAULT_HEALTH_CONFIG.approval, unapprovedStatuses: ['Draft', 'Backlog'] },
      rootCause: { ...DEFAULT_HEALTH_CONFIG.rootCause, labelPrefix: 'cause:' },
    });
    expect(f.status()).toBe('Rules saved. Reports now use them.');
  });

  it('flags an invalid regular expression as soon as it is typed', async () => {
    const f = await setup();

    await f.type('rule-pattern', '(tests');

    expect(f.el.querySelector('#rule-pattern-error')?.textContent).toContain(
      'This is not a valid regular expression.',
    );
    expect(f.input('rule-pattern').getAttribute('aria-invalid')).toBe('true');
  });

  it('refuses to save an invalid pattern and focuses the field', async () => {
    const f = await setup();
    await f.type('rule-pattern', '[unclosed');

    await f.click('Save rules');

    expect(f.store.saveConfig).not.toHaveBeenCalled();
    expect(f.status()).toBe('Fix the highlighted fields, then save again.');
    expect(document.activeElement).toBe(f.input('rule-pattern'));
  });

  it('requires a root-cause prefix', async () => {
    const f = await setup();
    await f.type('rule-prefix', '   ');

    await f.click('Save rules');

    expect(f.store.saveConfig).not.toHaveBeenCalled();
    expect(f.el.querySelector('#rule-prefix-error')?.textContent).toContain('Enter a prefix.');
    expect(document.activeElement).toBe(f.input('rule-prefix'));
  });

  it('resets the rules and the form to the defaults', async () => {
    const config: HealthConfig = {
      ...DEFAULT_HEALTH_CONFIG,
      rootCause: { labelPrefix: 'rc:', knownCauses: [] },
    };
    const f = await setup(aSnapshotStoreStub({ config }));
    expect(f.input('rule-prefix').value).toBe('rc:');

    await f.click('Reset to defaults');

    expect(f.store.resetConfig).toHaveBeenCalledTimes(1);
    expect(f.input('rule-prefix').value).toBe(DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix);
    expect(f.status()).toBe('Rules reset to defaults.');
  });

  it('drops unsaved edits on reset when the stored rules already are the defaults', async () => {
    const f = await setup();
    await f.type('rule-prefix', 'unsaved:');

    await f.click('Reset to defaults');

    expect(f.input('rule-prefix').value).toBe(DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix);
  });

  it('shows the defaults and drops unsaved edits when told the data was cleared', async () => {
    const f = await setup();
    await f.type('rule-prefix', 'unsaved:');
    await f.click('Save rules');
    await f.type('rule-prefix', 'still-unsaved:');

    f.fixture.componentInstance.showDefaults();
    await f.fixture.whenStable();

    expect(f.input('rule-prefix').value).toBe(DEFAULT_HEALTH_CONFIG.rootCause.labelPrefix);
    expect(f.status()).toBe('');
  });

  it('clears an earlier error status when told the data was cleared', async () => {
    const store = aSnapshotStoreStub();
    store.saveConfig.mockRejectedValueOnce(new Error('quota'));
    const f = await setup(store);
    await f.click('Save rules');
    expect(f.el.querySelector('.status.is-error')).not.toBeNull();

    f.fixture.componentInstance.showDefaults();
    await f.fixture.whenStable();

    expect(f.status()).toBe('');
    expect(f.el.querySelector('.status.is-error')).toBeNull();
  });

  it('tells the user when saving fails', async () => {
    const store = aSnapshotStoreStub();
    store.saveConfig.mockRejectedValueOnce(new Error('quota'));
    const f = await setup(store);

    await f.click('Save rules');

    expect(f.status()).toBe('The rules could not be saved. Try again.');
  });

  describe('while a save is still running', () => {
    async function setupBusy() {
      const store = aSnapshotStoreStub();
      let finishSave!: () => void;
      store.saveConfig.mockImplementationOnce(
        () => new Promise<void>((resolve) => (finishSave = resolve)),
      );
      const f = await setup(store);
      await f.click('Save rules');
      return { ...f, finishSave };
    }

    it('marks both buttons as disabled for assistive tech', async () => {
      const f = await setupBusy();

      const disabled = Array.from(f.el.querySelectorAll('button')).map((b) =>
        b.getAttribute('aria-disabled'),
      );
      expect(disabled).toEqual(['true', 'true']);
    });

    it('ignores a second save click', async () => {
      const f = await setupBusy();

      await f.click('Save rules');

      expect(f.store.saveConfig).toHaveBeenCalledTimes(1);
    });

    it('ignores a reset click', async () => {
      const f = await setupBusy();

      await f.click('Reset to defaults');

      expect(f.store.resetConfig).not.toHaveBeenCalled();
    });

    it('accepts clicks again once the save has finished', async () => {
      const f = await setupBusy();
      f.finishSave();
      // The save settles a few microtasks later; only then is a re-render scheduled.
      await new Promise((resolve) => setTimeout(resolve));
      await f.fixture.whenStable();
      expect(f.status()).toBe('Rules saved. Reports now use them.');

      await f.click('Reset to defaults');

      expect(f.store.resetConfig).toHaveBeenCalledTimes(1);
      expect(f.el.querySelector('button[aria-disabled]')).toBeNull();
    });
  });

  it('tells the user when resetting fails and keeps the form usable', async () => {
    const store = aSnapshotStoreStub();
    store.resetConfig.mockRejectedValueOnce(new Error('blocked'));
    const f = await setup(store);

    await f.click('Reset to defaults');

    expect(f.status()).toBe('The rules could not be saved. Try again.');
    expect(f.el.querySelector('button[aria-disabled]')).toBeNull();
  });

  it('shows no report preview when nothing is imported', async () => {
    const f = await setup();

    expect(f.el.querySelector('.effect')).toBeNull();
  });

  it('recomputes the latest report with the saved rules', async () => {
    const f = await setup(storeWithLatestImport());
    expect(f.el.querySelector('.effect h3')?.textContent).toContain('With these rules: Sprint 41');
    const unapproved = () =>
      Array.from(f.el.querySelectorAll('.effect li')).find((li) =>
        li.textContent?.includes('napproved'),
      )?.textContent;
    expect(unapproved()).toContain('1 of 1 stories are not approved');

    await f.type('rule-statuses', '');
    await f.click('Save rules');

    expect(f.store.loadReport).toHaveBeenCalledTimes(2);
    expect(unapproved()).toContain('0 of 1 stories are not approved');
  });

  it('has no axe violations with the report preview and an invalid field', async () => {
    const f = await setup(storeWithLatestImport());
    await f.type('rule-pattern', '(');
    await f.click('Save rules');
    await expectNoAxeViolations(f.el);
  });
});
