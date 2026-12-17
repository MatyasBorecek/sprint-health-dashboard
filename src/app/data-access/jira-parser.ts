import { inject, Injectable, InjectionToken } from '@angular/core';
import {
  FieldCandidates,
  FieldMapping,
  findFieldCandidates,
  parseJiraExport,
  ParseResult,
} from '../import';
import { ParserFile, ParserRequest, ParserResponse, toError } from './jira-parser.protocol';

/**
 * Exports longer than this (in characters, ~bytes for Jira's mostly-ASCII exports) are parsed in a Web
 * Worker so the page stays responsive. Smaller ones parse faster on the main thread than a worker starts.
 */
export const WORKER_THRESHOLD_CHARS = 2 * 1024 * 1024;

/**
 * Starts a parser worker, or null where the platform has no `Worker` (jsdom, old runtimes): then every
 * file is parsed on the main thread. Tests provide a fake.
 */
export const PARSER_WORKER = new InjectionToken<(() => Worker) | null>('PARSER_WORKER', {
  providedIn: 'root',
  factory: () =>
    typeof Worker === 'undefined'
      ? null
      : () => new Worker(new URL('./jira-parser.worker', import.meta.url), { type: 'module' }),
});

/**
 * Async front for the pure `import/` parser: big files go to a Web Worker, small files (and every file
 * when workers are unavailable or fail to start) are parsed on the main thread. Either way the result,
 * and the `ImportError` for an unusable file, are the same.
 */
@Injectable({ providedIn: 'root' })
export class JiraParser {
  private readonly createWorker = inject(PARSER_WORKER);

  /** `parseJiraExport`; rejects with `ImportError` on an unusable file. */
  parse(file: ParserFile, mapping?: Partial<FieldMapping>): Promise<ParseResult> {
    return this.run({ kind: 'parse', file, mapping }, () => parseJiraExport(file, mapping));
  }

  /** `findFieldCandidates`; never rejects for a bad file (it simply has no candidates). */
  fieldCandidates(file: ParserFile): Promise<FieldCandidates> {
    return this.run({ kind: 'field-candidates', file }, () => findFieldCandidates(file));
  }

  private async run<T>(request: ParserRequest, parseHere: () => T): Promise<T> {
    if (this.createWorker === null || request.file.content.length <= WORKER_THRESHOLD_CHARS) {
      return parseHere();
    }
    const response = await inWorker<T>(this.createWorker, request);
    if (response === null) {
      // The worker itself failed (could not start, crashed): the main thread still gives an answer.
      return parseHere();
    }
    if (!response.ok) {
      throw toError(response.error);
    }
    return response.value;
  }
}

/** One request in a fresh worker, terminated afterwards. null = the worker failed, not the parse. */
function inWorker<T>(
  createWorker: () => Worker,
  request: ParserRequest,
): Promise<ParserResponse<T> | null> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = createWorker();
    } catch {
      resolve(null);
      return;
    }
    const finish = (response: ParserResponse<T> | null): void => {
      worker.terminate();
      resolve(response);
    };
    worker.onmessage = (event: MessageEvent<ParserResponse<T>>) => finish(event.data);
    worker.onmessageerror = () => finish(null);
    worker.onerror = (event: Event) => {
      event.preventDefault();
      finish(null);
    };
    try {
      worker.postMessage(request);
    } catch {
      finish(null);
    }
  });
}
