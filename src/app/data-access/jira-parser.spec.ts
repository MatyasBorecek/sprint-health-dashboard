import { TestBed } from '@angular/core/testing';
import { SPRINT_EXPORT_JSON } from '../../testing/fixtures/sprint-export.fixture';
import { fakeWorkerFactory } from '../../testing/parser-worker.fake';
import { findFieldCandidates, ImportError, parseJiraExport } from '../import';
import {
  JiraParser,
  PARSER_TIMEOUT_MS,
  PARSER_WORKER,
  WORKER_CRASHED_MESSAGE,
  WORKER_THRESHOLD_CHARS,
} from './jira-parser';

/** The sample export padded with trailing whitespace (still valid JSON) to exactly `length` chars. */
const exportOfLength = (length: number) => ({
  fileName: 'e.json',
  content: SPRINT_EXPORT_JSON.padEnd(length, ' '),
});
const small = { fileName: 'e.json', content: SPRINT_EXPORT_JSON };
const big = exportOfLength(WORKER_THRESHOLD_CHARS + 1);
const bigUnusable = { fileName: 'e.json', content: '{ not json'.padEnd(big.content.length, ' ') };

function setUp(factory: (() => Worker) | null, timeoutMs = 60_000): JiraParser {
  TestBed.configureTestingModule({
    providers: [
      { provide: PARSER_WORKER, useValue: factory },
      { provide: PARSER_TIMEOUT_MS, useValue: timeoutMs },
    ],
  });
  return TestBed.inject(JiraParser);
}

describe('JiraParser', () => {
  describe('choosing where to parse', () => {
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

    it('parses a file over 2 MB in a worker with the same result as the main thread', async () => {
      const workers = fakeWorkerFactory();
      const parser = setUp(workers.factory);
      const mapping = { sprint: ['customfield_10020'] };

      expect(await parser.parse(big, mapping)).toEqual(parseJiraExport(big, mapping));
      expect(workers.started[0].requests).toEqual([{ kind: 'parse', file: big, mapping }]);
    });

    it('stops the worker once it has answered', async () => {
      const workers = fakeWorkerFactory();
      const parser = setUp(workers.factory);

      await parser.parse(big);

      expect(workers.started).toHaveLength(1);
      expect(workers.started[0].terminated).toBe(true);
    });

    it('parses a big file on the main thread when the platform has no workers', async () => {
      const parser = setUp(null);

      expect(await parser.parse(big)).toEqual(parseJiraExport(big));
    });

    it('rejects an unusable file with the import message when the platform has no workers', async () => {
      const parser = setUp(null);

      await expect(parser.parse({ fileName: 'notes.txt', content: 'hello' })).rejects.toThrow(
        'Unrecognised file: expected a Jira JSON or CSV export.',
      );
    });
  });

  describe('errors from the parser in the worker', () => {
    it('rejects with the same ImportError as a main-thread parse', async () => {
      const parser = setUp(fakeWorkerFactory().factory);

      const failure = parser.parse(bigUnusable);

      await expect(failure).rejects.toBeInstanceOf(ImportError);
      await expect(failure).rejects.toThrow('The file is not valid JSON.');
    });

    it('stops the worker after a parse error', async () => {
      const workers = fakeWorkerFactory();
      const parser = setUp(workers.factory);

      await parser.parse(bigUnusable).catch(() => undefined);

      expect(workers.started[0].terminated).toBe(true);
    });

    it('rejects any other parser error as a plain Error with the same message', async () => {
      const reply = {
        ok: false,
        error: { importError: false, message: 'Maximum call stack' },
      } as const;
      const parser = setUp(fakeWorkerFactory({ reply }).factory);

      const failure = parser.parse(big);

      await expect(failure).rejects.toThrow('Maximum call stack');
      await expect(failure).rejects.not.toBeInstanceOf(ImportError);
    });
  });

  describe('a worker that fails', () => {
    it('falls back to the main thread when a worker cannot be created', async () => {
      const parser = setUp(() => {
        throw new Error('blocked by CSP');
      });

      expect(await parser.parse(big)).toEqual(parseJiraExport(big));
    });

    it('falls back to the main thread when the request cannot be posted', async () => {
      const workers = fakeWorkerFactory('refuse-message');
      const parser = setUp(workers.factory);

      expect(await parser.parse(big)).toEqual(parseJiraExport(big));
    });

    it('stops a worker that could not take the request', async () => {
      const workers = fakeWorkerFactory('refuse-message');
      const parser = setUp(workers.factory);

      await parser.parse(big);

      expect(workers.started[0].terminated).toBe(true);
    });

    it('rejects with a readable error when the worker crashes', async () => {
      const parser = setUp(fakeWorkerFactory('crash').factory);

      await expect(parser.parse(big)).rejects.toThrow(WORKER_CRASHED_MESSAGE);
    });

    it('handles the crash so the browser does not report it as uncaught', async () => {
      const workers = fakeWorkerFactory('crash');
      const parser = setUp(workers.factory);

      await parser.parse(big).catch(() => undefined);

      expect(workers.started[0].errorEvent?.defaultPrevented).toBe(true);
      expect(workers.started[0].terminated).toBe(true);
    });

    it('rejects with a readable error when the answer cannot be received', async () => {
      const workers = fakeWorkerFactory('message-error');
      const parser = setUp(workers.factory);

      await expect(parser.parse(big)).rejects.toThrow(WORKER_CRASHED_MESSAGE);
      expect(workers.started[0].terminated).toBe(true);
    });

    it('stops a worker that runs past the timeout and rejects with a readable error', async () => {
      const workers = fakeWorkerFactory('silent');
      const parser = setUp(workers.factory, 1000);
      vi.useFakeTimers();
      try {
        const failure = parser.parse(big);
        const assertion = expect(failure).rejects.toThrow(
          'Reading this file took longer than 1 s and was stopped. Try a smaller export.',
        );
        await vi.advanceTimersByTimeAsync(1000);
        await assertion;
      } finally {
        vi.useRealTimers();
      }
      expect(workers.started[0].terminated).toBe(true);
    });

    it('waits 60 s for a worker by default', () => {
      expect(TestBed.inject(PARSER_TIMEOUT_MS)).toBe(60_000);
    });
  });

  describe('aborting', () => {
    it('stops the worker and rejects with an AbortError when aborted mid-parse', async () => {
      const workers = fakeWorkerFactory('silent');
      const parser = setUp(workers.factory);
      const controller = new AbortController();

      const failure = parser.parse(big, undefined, { signal: controller.signal });
      controller.abort();

      await expect(failure).rejects.toMatchObject({ name: 'AbortError' });
      expect(workers.started[0].terminated).toBe(true);
    });

    it('rejects an already aborted parse without starting a worker', async () => {
      const workers = fakeWorkerFactory();
      const parser = setUp(workers.factory);

      await expect(
        parser.parse(big, undefined, { signal: AbortSignal.abort() }),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(workers.started).toHaveLength(0);
    });

    it('rejects an already aborted small-file parse too', async () => {
      const parser = setUp(fakeWorkerFactory().factory);

      await expect(
        parser.fieldCandidates(small, { signal: AbortSignal.abort() }),
      ).rejects.toMatchObject({ name: 'AbortError' });
    });
  });

  describe('field candidates', () => {
    it('finds the field candidates of a big file in a worker', async () => {
      const workers = fakeWorkerFactory();
      const parser = setUp(workers.factory);

      expect(await parser.fieldCandidates(big)).toEqual(findFieldCandidates(big));
      expect(workers.started[0].requests[0].kind).toBe('field-candidates');
    });

    it('resolves a big unusable file to no candidates', async () => {
      const parser = setUp(fakeWorkerFactory().factory);

      expect(await parser.fieldCandidates(bigUnusable)).toEqual({ storyPoints: [], sprint: [] });
    });

    it('rejects with a readable error when the worker crashes', async () => {
      const parser = setUp(fakeWorkerFactory('crash').factory);

      await expect(parser.fieldCandidates(big)).rejects.toThrow(WORKER_CRASHED_MESSAGE);
    });
  });

  describe('the default worker factory', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('is null where the platform has no Worker', () => {
      expect(typeof Worker).toBe('undefined');
      expect(TestBed.inject(PARSER_WORKER)).toBeNull();
    });

    it('starts a module worker where the platform has Worker', () => {
      const created: { url: unknown; options: unknown }[] = [];
      vi.stubGlobal(
        'Worker',
        class {
          constructor(url: unknown, options: unknown) {
            created.push({ url, options });
          }
        },
      );

      TestBed.inject(PARSER_WORKER)?.();

      expect(created).toHaveLength(1);
      expect(created[0].url).toBeInstanceOf(URL);
      expect(created[0].options).toEqual({ type: 'module' });
    });
  });
});
