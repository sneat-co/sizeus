import { ISizeRecordItem } from '@sneat/extension-sizeus-contract';
import {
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
): ISizeRecordItem => ({
  id,
  record: {
    contactID: 'emma',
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
