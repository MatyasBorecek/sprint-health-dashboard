import {
  FieldCandidates,
  FieldMapping,
  findFieldCandidates,
  ImportError,
  parseJiraExport,
  ParseResult,
} from '../import';

/** The file to parse: what `ImportFile` holds, repeated here so the worker needs no Angular code. */
export interface ParserFile {
  readonly fileName: string;
  readonly content: string;
}

/** Messages the main thread posts to the parser worker. */
export type ParserRequest =
  | {
      readonly kind: 'parse';
      readonly file: ParserFile;
      readonly mapping?: Partial<FieldMapping>;
    }
  | { readonly kind: 'field-candidates'; readonly file: ParserFile };

/** An error thrown inside the worker, reduced to what survives `postMessage`. */
export interface ParserFailure {
  /** True for `ImportError` (an unusable file), false for anything else. */
  readonly importError: boolean;
  readonly message: string;
}

/** The worker's reply: the parse result, or the error the parser threw. */
export type ParserResponse<T = ParseResult | FieldCandidates> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: ParserFailure };

/**
 * Runs one request with the pure import code. Never throws: an error becomes a failure response,
 * so the worker always answers and the caller can rethrow it with the original message.
 */
export function handleParserRequest(request: ParserRequest): ParserResponse {
  try {
    const value =
      request.kind === 'parse'
        ? parseJiraExport(request.file, request.mapping)
        : findFieldCandidates(request.file);
    return { ok: true, value };
  } catch (e) {
    return {
      ok: false,
      error: {
        importError: e instanceof ImportError,
        message: e instanceof Error ? e.message : String(e),
      },
    };
  }
}

/**
 * Rebuilds the error the worker caught with its message. `ImportError` keeps its type, so callers see
 * the same error as a sync parse; every other type collapses to a plain `Error` (only the message
 * survives `postMessage`).
 */
export function toError(failure: ParserFailure): Error {
  return failure.importError ? new ImportError(failure.message) : new Error(failure.message);
}
