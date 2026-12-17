import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FileDrop } from './file-drop';
import { FileReadResult } from './read-file';
import { expectNoAxeViolations } from '../../../testing/axe';

interface FakeFile {
  name: string;
  text: () => Promise<string>;
}
const aFile = (name: string, content: string): FakeFile => ({ name, text: async () => content });

async function setup() {
  const fixture = TestBed.createComponent(FileDrop);
  const results: FileReadResult[] = [];
  fixture.componentInstance.fileRead.subscribe((r) => results.push(r));
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, host, results };
}

/** jsdom has no DragEvent; a plain event with the fields the component reads is enough. */
function dragEvent(type: string, extra: Record<string, unknown> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries(extra)) {
    Object.defineProperty(event, key, { value });
  }
  return event;
}

describe('FileDrop', () => {
  it('has a labelled, described file input for keyboard users', async () => {
    const { host } = await setup();
    const input = host.querySelector<HTMLInputElement>('#export-file')!;

    expect(input.type).toBe('file');
    expect(host.querySelector('label[for="export-file"]')).not.toBeNull();
    expect(input.getAttribute('aria-describedby')).toBe('export-file-hint');
  });

  it('emits the text of a chosen file', async () => {
    const f = await setup();
    const input = f.host.querySelector<HTMLInputElement>('#export-file')!;
    Object.defineProperty(input, 'files', { value: [aFile('a.json', '{"issues":[]}')] });

    input.dispatchEvent(new Event('change'));
    await f.fixture.whenStable();

    expect(f.results).toEqual([
      { kind: 'ok', file: { fileName: 'a.json', content: '{"issues":[]}' } },
    ]);
  });

  it('drops a slow read once a newer file is chosen', async () => {
    const f = await setup();
    const input = f.host.querySelector<HTMLInputElement>('#export-file')!;
    let finishOld!: (text: string) => void;
    const choose = (file: FakeFile) => {
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
    };

    choose({ name: 'old.json', text: () => new Promise((r) => (finishOld = r)) });
    choose(aFile('new.json', 'new'));
    await f.fixture.whenStable();
    finishOld('old');
    await f.fixture.whenStable();

    expect(f.results).toEqual([{ kind: 'ok', file: { fileName: 'new.json', content: 'new' } }]);
  });

  it('emits nothing when the file dialog is cancelled', async () => {
    const f = await setup();
    const input = f.host.querySelector<HTMLInputElement>('#export-file')!;
    Object.defineProperty(input, 'files', { value: [] });

    input.dispatchEvent(new Event('change'));
    await f.fixture.whenStable();

    expect(f.results).toEqual([]);
  });

  it('reads the first dropped file and ends the drag state', async () => {
    const f = await setup();
    f.host.dispatchEvent(dragEvent('dragover'));
    await f.fixture.whenStable();
    expect(f.host.classList).toContain('is-dragging');

    const drop = dragEvent('drop', {
      dataTransfer: { files: [aFile('b.csv', 'Key\nSHD-1'), aFile('c.csv', 'x')] },
    });
    f.host.dispatchEvent(drop);
    await f.fixture.whenStable();

    expect(drop.defaultPrevented).toBe(true);
    expect(f.host.classList).not.toContain('is-dragging');
    expect(f.results).toEqual([{ kind: 'ok', file: { fileName: 'b.csv', content: 'Key\nSHD-1' } }]);
  });

  it('ends the drag state but emits nothing when the drop carries no file', async () => {
    const f = await setup();
    f.host.dispatchEvent(dragEvent('dragover'));
    await f.fixture.whenStable();

    f.host.dispatchEvent(dragEvent('drop', { dataTransfer: { files: [] } }));
    f.host.dispatchEvent(dragEvent('drop'));
    await f.fixture.whenStable();

    expect(f.host.classList).not.toContain('is-dragging');
    expect(f.results).toEqual([]);
  });

  it('keeps the drag state while moving over its own children', async () => {
    const f = await setup();
    f.host.dispatchEvent(dragEvent('dragover'));
    f.host.dispatchEvent(dragEvent('dragleave', { relatedTarget: f.host.querySelector('label') }));
    await f.fixture.whenStable();
    expect(f.host.classList).toContain('is-dragging');

    f.host.dispatchEvent(dragEvent('dragleave', { relatedTarget: document.body }));
    await f.fixture.whenStable();
    expect(f.host.classList).not.toContain('is-dragging');
  });

  it('reports an empty dropped file as an error', async () => {
    const f = await setup();

    f.host.dispatchEvent(dragEvent('drop', { dataTransfer: { files: [aFile('e.json', '')] } }));
    await f.fixture.whenStable();

    expect(f.results).toEqual([{ kind: 'error', message: 'e.json is empty.' }]);
  });

  it('has no axe violations, also while dragging', async () => {
    const { fixture, host } = await setup();
    await expectNoAxeViolations(host);
    host.dispatchEvent(dragEvent('dragover'));
    await fixture.whenStable();
    expect(host.classList).toContain('is-dragging');
    await expectNoAxeViolations(host);
  });
});
