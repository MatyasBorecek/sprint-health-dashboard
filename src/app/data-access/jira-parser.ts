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

/** How long a worker may parse before it is stopped. Injectable so tests need not wait. */
export const PARSER_TIMEOUT_MS = new InjectionToken<number>('PARSER_TIMEOUT_MS', {
  providedIn: 'root',
  factory: () => 60_000,
});

/** Shown when the worker died while parsing: almost always the browser running out of memory. */
export const WORKER_CRASHED_MESSAGE =
  'The browser could not finish reading this file (it may be too big for the available memory). Try a smaller export.';

/** Options for one parse. */
export interface ParseOptions {
  /** Aborting stops the worker and rejects with an `AbortError` `DOMException`. */
  readonly signal?: AbortSignal;
}

/**
 * Async front for the pure `import/` parser: big files go to a Web Worker, small files are parsed on
 * the main thread, and so is every file when a worker cannot be started at all. Either way the result,
 * and the `ImportError` for an unusable file, are the same. A worker that starts and then dies, or
 * runs past `PARSER_TIMEOUT_MS`, rejects with a readable `Error` instead: parsing the same file on
 * the main thread would most likely freeze or crash the page.
 */
@Injectable({ providedIn: 'root' })
export class JiraParser {
  private readonly createWorker = inject(PARSER_WORKER);
  private readonly timeoutMs = inject(PARSER_TIMEOUT_MS);

  /** `parseJiraExport`; rejects with `ImportError` on an unusable file. */
  parse(
    file: ParserFile,
    mapping?: Partial<FieldMapping>,
    options: ParseOptions = {},
  ): Promise<ParseResult> {
    return this.run({ kind: 'parse', file, mapping }, options, () =>
      parseJiraExport(file, mapping),
    );
  }

  /** `findFieldCandidates`; never rejects for a bad file (it simply has no candidates). */
  fieldCandidates(file: ParserFile, options: ParseOptions = {}): Promise<FieldCandidates> {
    return this.run({ kind: 'field-candidates', file }, options, () => findFieldCandidates(file));
  }

  private async run<T>(
    request: ParserRequest,
    options: ParseOptions,
    parseHere: () => T,
  ): Promise<T> {
    if (options.signal?.aborted) {
      throw abortError();
    }
    if (this.createWorker === null || request.file.content.length <= WORKER_THRESHOLD_CHARS) {
      return parseHere();
    }
    const response = await inWorker<T>(this.createWorker, request, this.timeoutMs, options.signal);
    if (response === null) {
      // No worker could be started: the main thread still gives an answer.
      return parseHere();
    }
    if (!response.ok) {
      throw toError(response.error);
    }
    return response.value;
  }
}

function abortError(): DOMException {
  return new DOMException('The file parse was aborted.', 'AbortError');
}

/**
 * One request in a fresh worker, always terminated afterwards. Resolves null when the worker could not
 * be started or sent the request (so the caller parses on the main thread); rejects when it crashed,
 * could not send its answer, ran out of time or was aborted.
 */
function inWorker<T>(
  createWorker: () => Worker,
  request: ParserRequest,
  timeoutMs: number,
  signal: AbortSignal | undefined,
): Promise<ParserResponse<T> | null> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = createWorker();
    } catch {
      resolve(null);
      return;
    }
    const onAbort = (): void => settle(() => reject(abortError()));
    const settle = (outcome: () => void): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      outcome();
    };
    worker.onmessage = (event: MessageEvent<ParserResponse<T>>) =>
      settle(() => resolve(event.data));
    worker.onmessageerror = () => settle(() => reject(new Error(WORKER_CRASHED_MESSAGE)));
    worker.onerror = (event: Event) => {
      // Handled here: keep the browser from also reporting it as an uncaught error.
      event.preventDefault();
      settle(() => reject(new Error(WORKER_CRASHED_MESSAGE)));
    };
    try {
      worker.postMessage(request);
    } catch {
      worker.terminate();
      resolve(null);
      return;
    }
    // Declared after postMessage: `settle` only runs from worker events and the signal, which fire later.
    const timer = setTimeout(
      () =>
        settle(() =>
          reject(
            new Error(
              `Reading this file took longer than ${Math.round(timeoutMs / 1000)} s and was stopped. Try a smaller export.`,
            ),
          ),
        ),
      timeoutMs,
    );
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
