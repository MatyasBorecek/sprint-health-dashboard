// Test double for the parser worker; imported by data-access specs only.
import { handleParserRequest, ParserRequest } from './jira-parser.protocol';

/** How a fake worker behaves after it gets a request. */
export type FakeWorkerMode = 'answer' | 'crash';

/**
 * In-process stand-in for the parser worker: answers asynchronously with the same protocol handler
 * the real worker runs, or fires `error` like a worker whose script crashed.
 */
export class FakeParserWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly requests: ParserRequest[] = [];
  terminated = false;

  constructor(private readonly mode: FakeWorkerMode) {}

  postMessage(request: ParserRequest): void {
    this.requests.push(request);
    setTimeout(() => {
      if (this.mode === 'crash') {
        this.onerror?.(new Event('error', { cancelable: true }));
      } else {
        // Like structured clone: the main thread gets a copy, never the worker's objects.
        const data = structuredClone(handleParserRequest(request));
        this.onmessage?.(new MessageEvent('message', { data }));
      }
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

/** A `PARSER_WORKER` factory that records every fake worker it starts. */
export function fakeWorkerFactory(mode: FakeWorkerMode = 'answer'): {
  readonly factory: () => Worker;
  readonly started: FakeParserWorker[];
} {
  const started: FakeParserWorker[] = [];
  return {
    started,
    factory: () => {
      const worker = new FakeParserWorker(mode);
      started.push(worker);
      return worker as unknown as Worker;
    },
  };
}
