import { firstValueFrom } from 'rxjs';
import { readAsText } from './read-file';

describe('readAsText', () => {
  it('emits the file name and content', async () => {
    const result = await firstValueFrom(readAsText({ name: 'a.json', text: async () => '{}' }));

    expect(result).toEqual({ kind: 'ok', file: { fileName: 'a.json', content: '{}' } });
  });

  it('reports an empty file', async () => {
    const result = await firstValueFrom(readAsText({ name: 'a.csv', text: async () => ' \n' }));

    expect(result).toEqual({ kind: 'error', message: 'a.csv is empty.' });
  });

  it('reports a file the browser cannot read', async () => {
    const failing = { name: 'b.json', text: () => Promise.reject(new Error('NotReadableError')) };

    const result = await firstValueFrom(readAsText(failing));

    expect(result).toEqual({ kind: 'error', message: 'b.json could not be read.' });
  });

  it('reports a file whose read throws synchronously', async () => {
    const throwing = {
      name: 'c.json',
      text: (): Promise<string> => {
        throw new Error('gone');
      },
    };

    const result = await firstValueFrom(readAsText(throwing));

    expect(result.kind).toBe('error');
  });
});
