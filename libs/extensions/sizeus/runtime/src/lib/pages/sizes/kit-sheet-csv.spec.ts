import { ISizeRecordItem } from '@sneat/extension-sizeus-contract';
import { buildSpaceSizesMatrix } from './contact-sizes-view';
import {
  buildKitSheetCsv,
  buildKitSheetRows,
  kitSheetCsvFilename,
} from './kit-sheet-csv';

// Verifies: sizeus#ac:kit-sheet-csv-export

const item = (
  id: string,
  contactID: string,
  sizeTypeID: string,
  value: string,
  system: string,
  effectiveDate = '2026-06-01',
): ISizeRecordItem => ({
  id,
  record: {
    contactID,
    sizeTypeID,
    value,
    system,
    effectiveDate,
    createdAt: `${effectiveDate}T10:00:00Z`,
  },
});

describe('buildKitSheetCsv', () => {
  // A team with jersey/shorts/boots recorded for two members, and a third
  // member with only a jersey recorded — exercises both populated and empty
  // cells across the exported columns.
  const teamItems: readonly ISizeRecordItem[] = [
    item('1', 'adam', 'football-jersey', 'M', 'alpha'),
    item('2', 'adam', 'football-shorts', 'M', 'alpha'),
    item('3', 'adam', 'football-boots', '9', 'US'),
    item('4', 'emma', 'football-jersey', 'S', 'alpha'),
    item('5', 'emma', 'football-shorts', 'S', 'alpha'),
    item('6', 'emma', 'football-boots', '4', 'UK'),
    item('7', 'noah', 'football-jersey', 'L', 'alpha'),
    // noah has no shorts/boots recorded — expect empty cells for him.
  ];

  it.each<{
    name: string;
    items: readonly ISizeRecordItem[];
    selected: readonly string[];
    expectedCsv: string;
  }>([
    {
      name: 'jersey, shorts and boots selected: one column per type, value with system, empty cell for a missing record',
      items: teamItems,
      selected: ['football-jersey', 'football-shorts', 'football-boots'],
      expectedCsv: [
        'Member,Football jersey,Football shorts,Football boots',
        'adam,alpha M,alpha M,US 9',
        'emma,alpha S,alpha S,UK 4',
        'noah,alpha L,,',
      ].join('\r\n'),
    },
    {
      name: 'only jersey selected: shorts and boots columns are excluded entirely, not just emptied',
      items: teamItems,
      selected: ['football-jersey'],
      expectedCsv: [
        'Member,Football jersey',
        'adam,alpha M',
        'emma,alpha S',
        'noah,alpha L',
      ].join('\r\n'),
    },
    {
      name: 'no size types selected: header is Member-only, rows carry just the member',
      items: teamItems,
      selected: [],
      expectedCsv: ['Member', 'adam', 'emma', 'noah'].join('\r\n'),
    },
    {
      name: 'no records at all: matrix has no columns to select from, so the CSV is Member-only with no rows',
      items: [],
      selected: ['football-jersey'],
      expectedCsv: 'Member',
    },
  ])('$name', ({ items, selected, expectedCsv }) => {
    const matrix = buildSpaceSizesMatrix(items, '2026-07-02');
    expect(buildKitSheetCsv(matrix, selected)).toBe(expectedCsv);
  });

  it('escapes a contact ID containing a comma, a quote and an embedded newline', () => {
    const items: readonly ISizeRecordItem[] = [
      item('1', 'Smith, "Jr"\nteam-b', 'football-jersey', 'M', 'alpha'),
    ];
    const matrix = buildSpaceSizesMatrix(items, '2026-07-02');
    const csv = buildKitSheetCsv(matrix, ['football-jersey']);
    expect(csv).toBe(
      [
        'Member,Football jersey',
        '"Smith, ""Jr""\nteam-b",alpha M',
      ].join('\r\n'),
    );
  });

  it('does not include a deselected column even when every member has a value for it', () => {
    const matrix = buildSpaceSizesMatrix(teamItems, '2026-07-02');
    const csv = buildKitSheetCsv(matrix, ['football-shorts']);
    expect(csv.split('\r\n')[0]).toBe('Member,Football shorts');
    expect(csv).not.toContain('jersey');
    expect(csv).not.toContain('boots');
  });
});

describe('buildKitSheetRows', () => {
  it('keys cells by sizeTypeID and carries value + system, mirroring IKitSheetRow/IKitSheetCell', () => {
    const items: readonly ISizeRecordItem[] = [
      item('1', 'adam', 'football-boots', '9', 'US'),
    ];
    const matrix = buildSpaceSizesMatrix(items, '2026-07-02');
    const rows = buildKitSheetRows(matrix, ['football-boots']);
    expect(rows).toEqual([
      {
        contactID: 'adam',
        contactTitle: 'adam',
        cells: { 'football-boots': { value: '9', system: 'US' } },
      },
    ]);
  });

  it('omits a size type from cells entirely when it is not selected, even if recorded', () => {
    const items: readonly ISizeRecordItem[] = [
      item('1', 'adam', 'football-boots', '9', 'US'),
      item('2', 'adam', 'football-jersey', 'M', 'alpha'),
    ];
    const matrix = buildSpaceSizesMatrix(items, '2026-07-02');
    const rows = buildKitSheetRows(matrix, ['football-jersey']);
    expect(rows).toEqual([
      {
        contactID: 'adam',
        contactTitle: 'adam',
        cells: { 'football-jersey': { value: 'M', system: 'alpha' } },
      },
    ]);
  });
});

describe('kitSheetCsvFilename', () => {
  it('builds the house-style filename from the space ID', () => {
    expect(kitSheetCsvFilename('e2e-team')).toBe('sizes-e2e-team.csv');
  });
});
