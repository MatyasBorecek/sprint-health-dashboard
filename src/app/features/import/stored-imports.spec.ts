import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { expectNoAxeViolations } from '../../../testing/axe';
import { SnapshotStore } from '../../data-access';
import {
  aSnapshotMeta,
  aSnapshotStoreStub,
  SnapshotStoreStub,
} from '../../../testing/snapshot-store.stub';
import { StoredImports } from './stored-imports';

async function setup(store: SnapshotStoreStub = aSnapshotStoreStub()) {
  TestBed.configureTestingModule({
    providers: [{ provide: SnapshotStore, useValue: store }, provideRouter([])],
  });
  const fixture = TestBed.createComponent(StoredImports);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text);
  const click = async (text: string) => {
    button(text)!.click();
    await fixture.whenStable();
  };
  return { store, fixture, el, button, click };
}

describe('StoredImports', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('says there are no imports when the list is empty', async () => {
    const { el } = await setup();

    expect(el.textContent).toContain('No imports yet.');
  });

  it('announces that the stored imports are loading', async () => {
    const store = aSnapshotStoreStub();
    store.snapshots.list.set(undefined);
    const { el } = await setup(store);

    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe('Loading imports…');
    expect(el.textContent).not.toContain('No imports yet.');
  });

  it('says in an alert when the stored imports cannot be loaded', async () => {
    const store = aSnapshotStoreStub();
    store.snapshots.error.set(new Error('blocked'));
    const { el } = await setup(store);

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Stored imports could not be loaded.',
    );
    expect(el.textContent).not.toContain('No imports yet.');
  });

  it('lists imports with a link to the sprint and a labelled delete button', async () => {
    const { el } = await setup(aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] }));

    expect(el.querySelector('.stored a')?.getAttribute('href')).toBe('/sprints/s1');
    expect(el.querySelector('.stored button')?.getAttribute('aria-label')).toBe(
      'Delete import Sprint 41',
    );
  });

  it('labels an import without a sprint by its file name', async () => {
    const meta = aSnapshotMeta({ sprintName: null, fileName: 'x.csv' });
    const { el } = await setup(aSnapshotStoreStub({ snapshots: [meta] }));

    expect(el.querySelector('.stored a')?.textContent?.trim()).toBe('x.csv');
  });

  it('deletes the last import, announces it and moves focus to the heading', async () => {
    const f = await setup(aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] }));

    f.el.querySelector<HTMLButtonElement>('.stored button')!.click();
    await f.fixture.whenStable();

    expect(f.store.delete).toHaveBeenCalledWith('s1');
    expect(f.el.textContent).toContain('No imports yet.');
    expect(f.el.querySelector('.status[role="status"]')?.textContent).toContain(
      'Deleted import Sprint 41.',
    );
    expect(document.activeElement).toBe(f.el.querySelector('h2'));
  });

  it('reports a failed delete and keeps the import', async () => {
    const store = aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] });
    store.delete.mockRejectedValueOnce(new Error('quota'));
    const f = await setup(store);

    f.el.querySelector<HTMLButtonElement>('.stored button')!.click();
    await f.fixture.whenStable();

    expect(f.el.querySelector('.status[role="status"]')?.textContent).toContain(
      'could not be deleted',
    );
    expect(f.el.querySelectorAll('.stored li')).toHaveLength(1);
  });

  it('asks before clearing all data and focuses Cancel', async () => {
    const f = await setup(aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] }));

    await f.click('Clear all data…');

    expect(f.el.textContent).toContain('This cannot be undone.');
    expect(f.store.clearAll).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(f.button('Cancel'));
  });

  it('keeps everything when the confirmation is cancelled', async () => {
    const f = await setup(aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] }));

    await f.click('Clear all data…');
    await f.click('Cancel');

    expect(f.store.clearAll).not.toHaveBeenCalled();
    expect(f.el.querySelectorAll('.stored li')).toHaveLength(1);
    expect(f.button('Yes, delete everything')).toBeUndefined();
    expect(document.activeElement).toBe(f.button('Clear all data…'));
  });

  it('does not report a clear when the confirmation is cancelled', async () => {
    const f = await setup(aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] }));
    const cleared = vi.fn();
    f.fixture.componentInstance.cleared.subscribe(cleared);

    await f.click('Clear all data…');
    await f.click('Cancel');

    expect(cleared).not.toHaveBeenCalled();
  });

  it('ignores a second confirm click while clearing and reports the clear once', async () => {
    const store = aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] });
    let finish: () => void = () => undefined;
    store.clearAll.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    const f = await setup(store);
    const cleared = vi.fn();
    f.fixture.componentInstance.cleared.subscribe(cleared);
    await f.click('Clear all data…');

    f.button('Yes, delete everything')!.click();
    f.button('Yes, delete everything')!.click();
    finish();
    await f.fixture.whenStable();

    expect(store.clearAll).toHaveBeenCalledTimes(1);
    expect(cleared).toHaveBeenCalledTimes(1);
  });

  it('clears all data after confirming', async () => {
    const f = await setup(
      aSnapshotStoreStub({ snapshots: [aSnapshotMeta(), aSnapshotMeta({ id: 's2' })] }),
    );

    const cleared = vi.fn();
    f.fixture.componentInstance.cleared.subscribe(cleared);
    await f.click('Clear all data…');
    await f.click('Yes, delete everything');

    expect(f.store.clearAll).toHaveBeenCalledTimes(1);
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(f.el.textContent).toContain('No imports yet.');
    expect(f.el.querySelector('.status[role="status"]')?.textContent).toContain(
      'All imports and rule settings were deleted.',
    );
    expect(document.activeElement).toBe(f.button('Clear all data…'));
  });

  it('keeps the confirmation open when clearing fails', async () => {
    const store = aSnapshotStoreStub({ snapshots: [aSnapshotMeta()] });
    store.clearAll.mockRejectedValueOnce(new Error('blocked'));
    const f = await setup(store);
    const cleared = vi.fn();
    f.fixture.componentInstance.cleared.subscribe(cleared);

    await f.click('Clear all data…');
    await f.click('Yes, delete everything');

    expect(cleared).not.toHaveBeenCalled();
    expect(f.el.querySelector('.status[role="status"]')?.textContent).toContain(
      'could not be deleted',
    );
    expect(f.button('Yes, delete everything')).toBeDefined();
  });

  it('has no axe violations with imports listed and the confirmation open', async () => {
    const f = await setup(
      aSnapshotStoreStub({ snapshots: [aSnapshotMeta(), aSnapshotMeta({ id: 's2' })] }),
    );
    await f.click('Clear all data…');
    await expectNoAxeViolations(f.el);
  });
});
