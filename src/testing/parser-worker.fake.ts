// Test double for the parser worker; imported by specs only.
import {
  handleParserRequest,
  ParserRequest,
  ParserResponse,
} from '../app/data-access/jira-parser.protocol';

/**
 * How a fake worker behaves:
 * - `answer`: replies with the same protocol handler the real worker runs;
 * - `crash`: fires `error`, like a worker whose script died (e.g. out of memory);
 * - `message-error`: fires `messageerror`, like a reply that cannot be deserialised;
 * - `silent`: never replies (a parse that hangs);
 * - `refuse-message`: `postMessage` throws, like a request that cannot be cloned;
 * - `{ reply }`: replies with exactly this response.
 */
export type FakeWorkerBehaviour =
  | 'answer'
  | 'crash'
  | 'message-error'
  | 'silent'
  | 'refuse-message'
  | { readonly reply: ParserResponse };

/** In-process stand-in for the parser worker: answers asynchronously, like a real one. */
export class FakeParserWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly requests: ParserRequest[] = [];
  /** The `error` event fired in `crash` mode, to check the parser handled it. */
  errorEvent: Event | null = null;
  terminated = false;

  constructor(private readonly behaviour: FakeWorkerBehaviour) {}

  postMessage(request: ParserRequest): void {
    const behaviour = this.behaviour;
    if (behaviour === 'refuse-message') {
      throw new DOMException('could not be cloned', 'DataCloneError');
    }
    this.requests.push(request);
    setTimeout(() => {
      if (this.terminated) return;
      if (behaviour === 'silent') return;
      if (behaviour === 'crash') {
        this.errorEvent = new Event('error', { cancelable: true });
        this.onerror?.(this.errorEvent);
      } else if (behaviour === 'message-error') {
        this.onmessageerror?.(new MessageEvent('messageerror'));
      } else {
        const response = behaviour === 'answer' ? handleParserRequest(request) : behaviour.reply;
        // Like structured clone: the main thread gets a copy, never the worker's objects.
        this.onmessage?.(new MessageEvent('message', { data: structuredClone(response) }));
      }
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

/** A `PARSER_WORKER` factory that records every fake worker it starts. */
export function fakeWorkerFactory(behaviour: FakeWorkerBehaviour = 'answer'): {
  readonly factory: () => Worker;
  readonly started: FakeParserWorker[];
} {
  const started: FakeParserWorker[] = [];
  return {
    started,
    factory: () => {
      const worker = new FakeParserWorker(behaviour);
      started.push(worker);
      return worker as unknown as Worker;
    },
  };
}
