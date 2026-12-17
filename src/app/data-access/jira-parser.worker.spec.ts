import { SPRINT_EXPORT_JSON } from '../../testing/fixtures/sprint-export.fixture';
import { handleParserRequest, ParserRequest } from './jira-parser.protocol';

/**
 * Runs the worker entry in jsdom: its global `addEventListener` / `postMessage` are the window's here,
 * so a dispatched `message` event stands in for the main thread posting a request.
 */
describe('jira-parser worker entry', () => {
  const replies: unknown[] = [];

  beforeAll(async () => {
    vi.stubGlobal('postMessage', (reply: unknown) => replies.push(reply));
    await import('./jira-parser.worker');
  });

  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => (replies.length = 0));

  function post(request: ParserRequest): void {
    dispatchEvent(new MessageEvent('message', { data: request }));
  }

  it('answers a parse request with the protocol response', () => {
    const request: ParserRequest = {
      kind: 'parse',
      file: { fileName: 'e.json', content: SPRINT_EXPORT_JSON },
    };

    post(request);

    expect(replies).toEqual([handleParserRequest(request)]);
  });

  it('answers an unusable file with a failure instead of throwing', () => {
    post({ kind: 'parse', file: { fileName: 'notes.txt', content: 'hello' } });

    expect(replies).toEqual([
      {
        ok: false,
        error: {
          importError: true,
          message: 'Unrecognised file: expected a Jira JSON or CSV export.',
        },
      },
    ]);
  });

  it('answers every request it receives, one reply each', () => {
    const file = { fileName: 'e.json', content: SPRINT_EXPORT_JSON };

    post({ kind: 'field-candidates', file });
    post({ kind: 'parse', file });

    expect(replies).toHaveLength(2);
    expect(replies[0]).toEqual(handleParserRequest({ kind: 'field-candidates', file }));
  });
});
