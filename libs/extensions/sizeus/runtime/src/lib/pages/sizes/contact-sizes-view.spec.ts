import { ISizeRecordItem } from '@sneat/extension-sizeus-contract';
import {
  buildSpaceSizesMatrix,
  conversionHints,
  groupContactSizes,
  sizeTypeEntry,
  summarizeSpaceSizesByContact,
  todayISO,
} from './contact-sizes-view';

const item = (
  id: string,
  sizeTypeID: string,
  value: string,
  effectiveDate: string,
  createdAt = '2026-01-01T00:00:00Z',
  system = 'EU',
  contactID = 'emma',
): ISizeRecordItem => ({
  id,
  record: {
    contactID,
    sizeTypeID,
    value,
    system,
    effectiveDate,
    createdAt,
  },
});

describe('todayISO', () => {
  it('formats a local date as YYYY-MM-DD', () => {
    expect(todayISO(new Date(2026, 6, 2))).toBe('2026-07-02');
    expect(todayISO(new Date(2026, 0, 9))).toBe('2026-01-09');
  });
});

describe('sizeTypeEntry', () => {
  it('resolves a catalog entry by id', () => {
    expect(sizeTypeEntry('footwear-kids')?.title).toBe('Footwear (kids)');
  });
  it('returns undefined for a type unknown to this build of the catalog', () => {
    expect(sizeTypeEntry('ski-boots')).toBeUndefined();
  });
});

describe('conversionHints', () => {
  it('returns a hint for every reliable pair applicable to the size type', () => {
    // Verifies: sizeus#ac:conversion-hint-labelled-approximate
    // Adult footwear EU->UK and EU->US are both reliable; JP/Mondopoint are
    // applicable systems on the catalog entry but have no conversion table,
    // so they never appear here — `conversionHint()` returns null for them.
    expect(conversionHints('footwear-adult', 'EU', '42')).toEqual([
      { system: 'UK', value: '8' },
      { system: 'US', value: '9' },
    ]);
  });

  it('omits a target system when the pair is flagged unreliable, even though a row value exists', () => {
    // Kids EU->UK is reliable; kids EU->US is deliberately unreliable, so only
    // the UK hint is returned even though the catalog lists US as applicable.
    expect(conversionHints('footwear-kids', 'EU', '28')).toEqual([
      { system: 'UK', value: '10' },
    ]);
  });

  it('returns no hints for a value out of the conversion table range', () => {
    expect(conversionHints('footwear-adult', 'EU', '33')).toEqual([]);
  });

  it('returns no hints for a size type with no conversion table at all', () => {
    expect(conversionHints('height', 'cm', '134')).toEqual([]);
  });

  it('returns no hints for a size type unknown to this build of the catalog', () => {
    expect(conversionHints('ski-boots', 'EU', '42')).toEqual([]);
  });

  it('does not mutate the input value', () => {
    const value = '42';
    const copy = value.slice();
    conversionHints('footwear-adult', 'EU', value);
    expect(value).toBe(copy);
  });
});

describe('groupContactSizes', () => {
  const today = '2026-07-02';

  it('returns one group per size type with the current value resolved', () => {
    const groups = groupContactSizes(
      [
        item('a', 'footwear-kids', '32', '2026-01-10'),
        item('b', 'footwear-kids', '33', '2026-06-01'),
        item('c', 'height', '134', '2026-05-01', '2026-05-01T00:00:00Z', 'cm'),
      ],
      today,
    );
    expect(groups).toHaveLength(2);
    const footwear = groups.find((g) => g.sizeTypeID === 'footwear-kids');
    expect(footwear?.title).toBe('Footwear (kids)');
    expect(footwear?.current?.record.value).toBe('33');
    expect(groups.find((g) => g.sizeTypeID === 'height')?.title).toBe('Height');
  });

  it('ignores future-dated records for the current value but keeps them in history', () => {
    const groups = groupContactSizes(
      [
        item('a', 'footwear-kids', '33', '2026-06-01'),
        item('b', 'footwear-kids', '34', '2199-01-01'),
      ],
      today,
    );
    expect(groups[0].current?.record.value).toBe('33');
    expect(groups[0].history.map((h) => h.record.value)).toEqual(['34', '33']);
  });

  it('sorts history most recent first, breaking same-date ties by createdAt', () => {
    const groups = groupContactSizes(
      [
        item('a', 'footwear-kids', '31', '2026-06-01', '2026-06-01T08:00:00Z'),
        item('b', 'footwear-kids', '32', '2026-06-01', '2026-06-01T09:00:00Z'),
        item('c', 'footwear-kids', '30', '2026-01-01'),
      ],
      today,
    );
    expect(groups[0].history.map((h) => h.id)).toEqual(['b', 'a', 'c']);
    expect(groups[0].current?.id).toBe('b');
  });

  it('orders groups by catalog position and falls back to the raw id as title', () => {
    const groups = groupContactSizes(
      [
        item('a', 'ski-boots', '27', '2026-06-01'),
        item('b', 'height', '134', '2026-06-01'),
        item('c', 'footwear-kids', '33', '2026-06-01'),
      ],
      today,
    );
    expect(groups.map((g) => g.sizeTypeID)).toEqual([
      'footwear-kids',
      'height',
      'ski-boots',
    ]);
    expect(groups[2].title).toBe('ski-boots');
  });

  it('returns an empty list for no records', () => {
    expect(groupContactSizes([], today)).toEqual([]);
  });

  it('resolves currentHints for the current record via conversionHint', () => {
    // Verifies: sizeus#ac:conversion-hint-labelled-approximate
    const groups = groupContactSizes(
      [item('a', 'footwear-adult', '42', '2026-06-01')],
      today,
    );
    expect(groups[0].current?.record.value).toBe('42');
    expect(groups[0].currentHints).toEqual([
      { system: 'UK', value: '8' },
      { system: 'US', value: '9' },
    ]);
    // The record itself is untouched — hints are render-time only, never
    // written back onto the stored record.
    expect(Object.keys(groups[0].current?.record ?? {})).not.toContain('hints');
  });

  it('leaves currentHints empty when no reliable mapping exists for the recorded value', () => {
    const groups = groupContactSizes(
      [item('a', 'footwear-kids', '33', '2026-06-01')],
      today,
    );
    expect(groups[0].current?.record.value).toBe('33');
    expect(groups[0].currentHints).toEqual([]);
  });

  it('leaves currentHints empty when the size type has no current record yet', () => {
    const groups = groupContactSizes(
      [item('a', 'footwear-adult', '42', '2199-01-01')],
      today,
    );
    expect(groups[0].current).toBeUndefined();
    expect(groups[0].currentHints).toEqual([]);
  });
});

describe('summarizeSpaceSizesByContact', () => {
  it('summarizes records per contact, ordered by contact ID', () => {
    const items = [
      item('a', 'footwear-kids', '33', '2026-06-01'),
      item('b', 'height', '134', '2026-06-01'),
      item('c', 'footwear-kids', '32', '2026-01-01'),
      {
        ...item('d', 'tops', 'M', '2026-06-01'),
        record: {
          ...item('d', 'tops', 'M', '2026-06-01').record,
          contactID: 'adam',
        },
      },
    ];
    expect(summarizeSpaceSizesByContact(items)).toEqual([
      { contactID: 'adam', sizeTypeCount: 1, recordCount: 1 },
      { contactID: 'emma', sizeTypeCount: 2, recordCount: 3 },
    ]);
  });

  it('returns an empty list for a space with no records', () => {
    expect(summarizeSpaceSizesByContact([])).toEqual([]);
  });
});

describe('buildSpaceSizesMatrix', () => {
  // Verifies: sizeus#ac:space-matrix-shows-current-values
  const today = '2026-07-02';

  it('builds one row per member and one column per size type in use across the space', () => {
    const matrix = buildSpaceSizesMatrix(
      [
        item('a', 'footwear-kids', '33', '2026-06-01', undefined, 'EU', 'emma'),
        item('b', 'height', '134', '2026-05-01', undefined, 'cm', 'emma'),
        item(
          'c',
          'footwear-adult',
          '42',
          '2026-06-01',
          undefined,
          'EU',
          'adam',
        ),
      ],
      today,
    );
    // Columns follow catalog order: footwear-adult precedes footwear-kids
    // in MVP_SIZE_TYPE_CATALOG.
    expect(matrix.columns.map((c) => c.sizeTypeID)).toEqual([
      'footwear-adult',
      'footwear-kids',
      'height',
    ]);
    expect(matrix.rows.map((r) => r.contactID)).toEqual(['adam', 'emma']);
    // Every row has one cell per column, aligned by index.
    for (const row of matrix.rows) {
      expect(row.cells).toHaveLength(matrix.columns.length);
    }
  });

  it('resolves each cell to that member CURRENT value, not the latest-created record', () => {
    // Two records for the same type/member: the one with createdAt later but
    // an earlier effectiveDate must NOT win — current() picks by
    // effectiveDate (most recent that isn't future-dated), per
    // currentSizeRecord()'s rule, same as groupContactSizes above.
    const matrix = buildSpaceSizesMatrix(
      [
        item(
          'a',
          'footwear-kids',
          '32',
          '2026-01-10',
          '2026-06-15T00:00:00Z', // created LAST but effective EARLIEST
          'EU',
          'emma',
        ),
        item(
          'b',
          'footwear-kids',
          '33',
          '2026-06-01',
          '2026-01-01T00:00:00Z', // created FIRST but effective LATEST
          'EU',
          'emma',
        ),
      ],
      today,
    );
    const column = matrix.columns.findIndex(
      (c) => c.sizeTypeID === 'footwear-kids',
    );
    const emmaRow = matrix.rows.find((r) => r.contactID === 'emma');
    expect(emmaRow?.cells[column]?.record.value).toBe('33');
  });

  it('leaves a cell empty (undefined), not an error, when a member has no record for a column', () => {
    const matrix = buildSpaceSizesMatrix(
      [
        item('a', 'footwear-kids', '33', '2026-06-01', undefined, 'EU', 'emma'),
        item('b', 'height', '134', '2026-06-01', undefined, 'cm', 'adam'),
      ],
      today,
    );
    const heightColumn = matrix.columns.findIndex(
      (c) => c.sizeTypeID === 'height',
    );
    const emmaRow = matrix.rows.find((r) => r.contactID === 'emma');
    expect(emmaRow?.cells[heightColumn]).toBeUndefined();

    const footwearColumn = matrix.columns.findIndex(
      (c) => c.sizeTypeID === 'footwear-kids',
    );
    const adamRow = matrix.rows.find((r) => r.contactID === 'adam');
    expect(adamRow?.cells[footwearColumn]).toBeUndefined();
  });

  it('ignores future-dated records for the cell value', () => {
    const matrix = buildSpaceSizesMatrix(
      [
        item('a', 'footwear-kids', '33', '2026-06-01', undefined, 'EU', 'emma'),
        item('b', 'footwear-kids', '34', '2199-01-01', undefined, 'EU', 'emma'),
      ],
      today,
    );
    const column = matrix.columns.findIndex(
      (c) => c.sizeTypeID === 'footwear-kids',
    );
    const emmaRow = matrix.rows.find((r) => r.contactID === 'emma');
    expect(emmaRow?.cells[column]?.record.value).toBe('33');
  });

  it('returns an empty matrix for a space with no records', () => {
    expect(buildSpaceSizesMatrix([], today)).toEqual({
      columns: [],
      rows: [],
    });
  });
});
