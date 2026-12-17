import { SPRINT_EXPORT_JSON } from '../../testing/fixtures/sprint-export.fixture';
import { findFieldCandidates, ImportError, parseJiraExport } from '../import';
import { handleParserRequest, toError } from './jira-parser.protocol';

const exportFile = { fileName: 'e.json', content: SPRINT_EXPORT_JSON };

describe('handleParserRequest', () => {
  it('answers a parse request with the parse result', () => {
    const mapping = { storyPoints: ['customfield_99'] };

    expect(handleParserRequest({ kind: 'parse', file: exportFile, mapping })).toEqual({
      ok: true,
      value: parseJiraExport(exportFile, mapping),
    });
  });

  it('answers a field-candidates request with the candidates', () => {
    expect(handleParserRequest({ kind: 'field-candidates', file: exportFile })).toEqual({
      ok: true,
      value: findFieldCandidates(exportFile),
    });
  });

  it('turns an unusable file into an import failure with the parser message', () => {
    const file = { fileName: 'notes.txt', content: 'hello' };

    expect(handleParserRequest({ kind: 'parse', file })).toEqual({
      ok: false,
      error: {
        importError: true,
        message: 'Unrecognised file: expected a Jira JSON or CSV export.',
      },
    });
  });

  it('reports an unexpected error as a failure that is not an import error', () => {
    const file = {
      fileName: 'e.json',
      get content(): string {
        throw new RangeError('Invalid string length');
      },
    };

    expect(handleParserRequest({ kind: 'parse', file })).toEqual({
      ok: false,
      error: { importError: false, message: 'Invalid string length' },
    });
  });

  it('reports a thrown non-Error value by its text instead of throwing', () => {
    const file = {
      fileName: 'e.json',
      get content(): string {
        throw 'worker ran out of memory';
      },
    };

    expect(handleParserRequest({ kind: 'field-candidates', file })).toEqual({
      ok: false,
      error: { importError: false, message: 'worker ran out of memory' },
    });
  });
});

describe('toError', () => {
  it('rebuilds an ImportError with the original message', () => {
    const error = toError({ importError: true, message: 'No usable issues found in the file.' });

    expect(error).toBeInstanceOf(ImportError);
    expect(error.message).toBe('No usable issues found in the file.');
  });

  it('rebuilds any other failure as a plain Error', () => {
    const error = toError({ importError: false, message: 'out of memory' });

    expect(error).not.toBeInstanceOf(ImportError);
    expect(error.message).toBe('out of memory');
  });
});
