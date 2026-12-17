import {
  SPRINT_EXPORT_CSV,
  SPRINT_EXPORT_JSON,
} from '../../testing/fixtures/sprint-export.fixture';
import { detectFormat } from './detect-format';

describe('detectFormat', () => {
  it('recognises JSON by content', () => {
    expect(detectFormat('export.txt', SPRINT_EXPORT_JSON)).toBe('jira-json');
    expect(detectFormat('x', '  [ {"key":"A-1"} ]')).toBe('jira-json');
  });

  it('recognises CSV by extension and by header', () => {
    expect(detectFormat('export.CSV', SPRINT_EXPORT_CSV)).toBe('jira-csv');
    expect(detectFormat('export.txt', SPRINT_EXPORT_CSV)).toBe('jira-csv');
  });

  it('survives a BOM', () => {
    expect(detectFormat('a.json', '﻿{"issues":[]}')).toBe('jira-json');
  });

  it('falls back to the extension and returns null for the unknown', () => {
    expect(detectFormat('broken.json', 'oops')).toBe('jira-json');
    expect(detectFormat('notes.txt', 'hello world')).toBeNull();
    expect(detectFormat('empty', '')).toBeNull();
  });
});
