import { TestBed } from '@angular/core/testing';
import { SPRINT_EXPORT_JSON } from '../../testing/fixtures/sprint-export.fixture';
import { findFieldCandidates, ImportError, parseJiraExport } from '../import';
import { JiraParser, PARSER_WORKER, WORKER_THRESHOLD_CHARS } from './jira-parser';
import { fakeWorkerFactory } from './parser-worker.fake';

/** The sample export padded with trailing whitespace (still valid JSON) to exactly `length` chars. */
const exportOfLength = (length: number) => ({
  fileName: 'e.json',
  content: SPRINT_EXPORT_JSON.padEnd(length, ' '),
});
const small = { fileName: 'e.json', content: SPRINT_EXPORT_JSON };
const big = exportOfLength(WORKER_THRESHOLD_CHARS + 1);

function setUp(factory: (() => Worker) | null): JiraParser {
  TestBed.configureTestingModule({ providers: [{ provide: PARSER_WORKER, useValue: factory }] });
  return TestBed.inject(JiraParser);
}

describe('JiraParser', () => {
  it('parses a small file on the main thread', async () => {
    const workers = fakeWorkerFactory();
    const parser = setUp(workers.factory);

    expect(await parser.parse(small)).toEqual(parseJiraExport(small));
    expect(workers.started).toHaveLength(0);
  });

  it('keeps a file of exactly 2 MB on the main thread', async () => {
    const workers = fakeWorkerFactory();
    const parser = setUp(workers.factory);
    const file = exportOfLength(2 * 1024 * 1024);

    expect((await parser.parse(file)).issues).toHaveLength(31);
    expect(workers.started).toHaveLength(0);
  });

  it('parses a file over 2 MB in a worker and stops the worker afterwards', async () => {
    const workers = fakeWorkerFactory();
    const parser = setUp(workers.factory);
    const mapping = { sprint: ['customfield_10020'] };

    expect(await parser.parse(big, mapping)).toEqual(parseJiraExport(big, mapping));
    expect(workers.started).toHaveLength(1);
    expect(workers.started[0].requests).toEqual([{ kind: 'parse', file: big, mapping }]);
    expect(workers.started[0].terminated).toBe(true);
  });

  it('rejects with the same ImportError as a main-thread parse when the worker cannot parse', async () => {
    const workers = fakeWorkerFactory();
    const parser = setUp(workers.factory);
    const broken = { fileName: 'e.json', content: '{ not json'.padEnd(big.content.length, ' ') };

    const failure = parser.parse(broken);

    await expect(failure).rejects.toBeInstanceOf(ImportError);
    await expect(failure).rejects.toThrow('The file is not valid JSON.');
    expect(workers.started[0].terminated).toBe(true);
  });

  it('finds field candidates of a big file in a worker', async () => {
    const workers = fakeWorkerFactory();
    const parser = setUp(workers.factory);

    expect(await parser.fieldCandidates(big)).toEqual(findFieldCandidates(big));
    expect(workers.started[0].requests[0].kind).toBe('field-candidates');
  });

  it('falls back to the main thread when the worker crashes', async () => {
    const workers = fakeWorkerFactory('crash');
    const parser = setUp(workers.factory);

    expect(await parser.parse(big)).toEqual(parseJiraExport(big));
    expect(workers.started[0].terminated).toBe(true);
  });

  it('falls back to the main thread when a worker cannot be started', async () => {
    const parser = setUp(() => {
      throw new Error('blocked by CSP');
    });

    expect(await parser.parse(big)).toEqual(parseJiraExport(big));
  });

  it('parses every file on the main thread when workers are unavailable', async () => {
    const parser = setUp(null);

    expect(await parser.parse(big)).toEqual(parseJiraExport(big));
    await expect(parser.parse({ fileName: 'notes.txt', content: 'hello' })).rejects.toThrow(
      'Unrecognised file: expected a Jira JSON or CSV export.',
    );
  });

  it('has no worker factory where the platform has no Worker', () => {
    expect(typeof Worker).toBe('undefined');
    expect(TestBed.inject(PARSER_WORKER)).toBeNull();
  });
});
