import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { bigSprintExport } from '../../testing/big-export';
import { parseJiraExport } from '../import';
import { JiraParser, PARSER_WORKER, WORKER_THRESHOLD_CHARS } from './jira-parser';
import { ParserResponse } from './jira-parser.protocol';

/**
 * The real `jira-parser.worker.ts`, bundled and started by the browser, on an export past the worker
 * threshold. The jsdom specs only ever see a fake worker (jsdom has no `Worker`).
 */
describe('JiraParser in a real browser', () => {
  const big = { fileName: 'sprint-big.json', content: bigSprintExport(200) };

  /** The production `PARSER_WORKER` factory: the one the app uses, with the bundled worker URL. */
  function realWorkerFactory(): () => Worker {
    TestBed.resetTestingModule();
    const factory = TestBed.inject(PARSER_WORKER);
    TestBed.resetTestingModule();
    expect(factory).not.toBeNull();
    return factory!;
  }

  it('uses an export big enough to go to the worker', () => {
    expect(big.content.length).toBeGreaterThan(WORKER_THRESHOLD_CHARS);
  });

  it('starts the bundled worker and gets the same parse result as the main thread', async () => {
    const worker = realWorkerFactory()();
    const reply = new Promise<ParserResponse>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<ParserResponse>) => resolve(event.data);
      worker.onerror = (event) => reject(new Error(`worker failed: ${event.message}`));
    });

    worker.postMessage({ kind: 'parse', file: big });

    try {
      expect(await reply).toEqual({ ok: true, value: parseJiraExport(big) });
    } finally {
      worker.terminate();
    }
  });

  it('parses a big export through the worker and returns every issue', async () => {
    const realFactory = realWorkerFactory();
    let started = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: PARSER_WORKER, useValue: () => (started++, realFactory()) }],
    });

    const result = await TestBed.inject(JiraParser).parse(big);

    expect(started).toBe(1);
    expect(result.issues).toHaveLength(200 * 31);
    expect(result.issues.map((issue) => issue.key)).toContain('SHD-199101');
  });
});
