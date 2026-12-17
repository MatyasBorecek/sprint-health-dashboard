import {
  SPRINT_EXPORT_CSV,
  SPRINT_EXPORT_JSON,
} from '../../testing/fixtures/sprint-export.fixture';
import { findFieldCandidates } from './field-candidates';

const ids = (options: readonly { id: string }[]) => options.map((o) => o.id);

const json = (body: unknown) => ({ fileName: 'a.json', content: JSON.stringify(body) });
const csv = (...lines: string[]) => ({ fileName: 'a.csv', content: lines.join('\n') });

describe('findFieldCandidates: JSON', () => {
  it('finds the story points and sprint fields of the fixture', () => {
    const result = findFieldCandidates({ fileName: 'e.json', content: SPRINT_EXPORT_JSON });
    expect(ids(result.storyPoints)).toEqual(['customfield_10016']);
    expect(ids(result.sprint)).toEqual(['customfield_10020']);
  });

  it('offers numeric custom fields and sprint-shaped custom fields, defaults first', () => {
    const result = findFieldCandidates(
      json({
        issues: [
          {
            key: 'SHD-1',
            fields: {
              customfield_20000: 8,
              customfield_10016: null,
              timeestimate: 3600,
              customfield_30000: 'free text',
              customfield_40000: [{ name: 'Alpha', state: 'active' }],
              customfield_50000: ['com.atlassian.greenhopper.service.sprint.Sprint@1[id=1,name=B]'],
            },
          },
          { key: 'SHD-2', fields: { customfield_10016: '5', customfield_20000: 3 } },
        ],
      }),
    );
    expect(ids(result.storyPoints)).toEqual(['customfield_10016', 'customfield_20000']);
    expect(ids(result.sprint)).toEqual(['customfield_40000', 'customfield_50000']);
  });

  it('labels a field with its display name from the "names" map', () => {
    const result = findFieldCandidates(
      json({
        names: { customfield_777: 'Story Points', customfield_888: 'Sprint' },
        issues: [
          {
            key: 'SHD-1',
            fields: { customfield_777: 2, customfield_888: [{ name: 'S1', state: 'closed' }] },
          },
        ],
      }),
    );
    expect(result.storyPoints).toEqual([
      { id: 'customfield_777', label: 'Story Points (customfield_777)' },
    ]);
    expect(result.sprint).toEqual([{ id: 'customfield_888', label: 'Sprint (customfield_888)' }]);
  });

  it('skips a custom field that mixes numbers and text', () => {
    const result = findFieldCandidates(
      json([
        { key: 'SHD-1', fields: { customfield_1: 3 } },
        { key: 'SHD-2', fields: { customfield_1: 'three' } },
      ]),
    );
    expect(result.storyPoints).toEqual([]);
  });

  it('returns no candidates for malformed or issue-less JSON', () => {
    expect(findFieldCandidates({ fileName: 'a.json', content: '{ nope' })).toEqual({
      storyPoints: [],
      sprint: [],
    });
    expect(findFieldCandidates(json({ foo: 1 }))).toEqual({ storyPoints: [], sprint: [] });
    expect(findFieldCandidates(json({ issues: ['garbage', { key: 'SHD-1' }] }))).toEqual({
      storyPoints: [],
      sprint: [],
    });
  });
});

describe('findFieldCandidates: CSV', () => {
  it('finds the story points and sprint columns of the fixture', () => {
    const result = findFieldCandidates({ fileName: 'e.csv', content: SPRINT_EXPORT_CSV });
    expect(ids(result.storyPoints)).toEqual(['Custom field (Story point estimate)']);
    expect(ids(result.sprint)).toEqual(['Sprint']);
  });

  it('lists matching columns once each, default names first, case-insensitive', () => {
    const result = findFieldCandidates(
      csv(
        'Issue key,custom field (story points),Story Points,Sprint,Custom field (Team sprint),Sprint',
        'SHD-1,1,2,S1,T1,S2',
      ),
    );
    expect(ids(result.storyPoints)).toEqual(['Story Points', 'custom field (story points)']);
    expect(ids(result.sprint)).toEqual(['Sprint', 'Custom field (Team sprint)']);
    expect(result.sprint[0]).toEqual({ id: 'Sprint', label: 'Sprint' });
  });

  it('returns no candidates for an empty or unrecognised file', () => {
    expect(findFieldCandidates({ fileName: 'a.csv', content: '' })).toEqual({
      storyPoints: [],
      sprint: [],
    });
    expect(findFieldCandidates({ fileName: 'notes.txt', content: 'hello' })).toEqual({
      storyPoints: [],
      sprint: [],
    });
  });
});
