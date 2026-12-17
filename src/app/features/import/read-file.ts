import { catchError, defer, from, map, Observable, of } from 'rxjs';
import { ImportFile } from '../../data-access';

/** Outcome of reading a chosen or dropped file; read problems are data, shown to the user. */
export type FileReadResult =
  | { readonly kind: 'ok'; readonly file: ImportFile }
  | { readonly kind: 'error'; readonly message: string };

/** Reads a file as text. Emits once and completes; never errors. */
export function readAsText(file: Pick<File, 'name' | 'text'>): Observable<FileReadResult> {
  return defer(() => from(file.text())).pipe(
    map((content): FileReadResult =>
      content.trim() === ''
        ? { kind: 'error', message: `${file.name} is empty.` }
        : { kind: 'ok', file: { fileName: file.name, content } },
    ),
    catchError(() =>
      of<FileReadResult>({ kind: 'error', message: `${file.name} could not be read.` }),
    ),
  );
}
