import { AUTOMATIC_MAPPING, toFieldMapping } from './field-mapping.model';

describe('toFieldMapping', () => {
  it('leaves automatic fields to the parser defaults', () => {
    expect(toFieldMapping(AUTOMATIC_MAPPING)).toEqual({});
  });

  it('maps each picked field to a single candidate', () => {
    expect(toFieldMapping({ storyPoints: 'customfield_777', sprint: 'Sprint' })).toEqual({
      storyPoints: ['customfield_777'],
      sprint: ['Sprint'],
    });
  });

  it('keeps one picked field and leaves the other automatic', () => {
    expect(toFieldMapping({ storyPoints: '', sprint: 'customfield_1' })).toEqual({
      sprint: ['customfield_1'],
    });
  });
});
