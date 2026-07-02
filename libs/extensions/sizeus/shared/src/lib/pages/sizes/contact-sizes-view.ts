import { ISizeRecordItem } from '@sneat/extension-sizeus-contract';
import {
  currentSizeRecord,
  ISizeTypeCatalog,
  ISizeTypeEntry,
  MVP_SIZE_TYPE_CATALOG,
  SizeTypeCategory,
} from '@sneat/sizeus-contract';

// Display titles for the catalog's top-level categories (used by the record
// form's grouped size-type picker and by group headers).
export const SIZE_TYPE_CATEGORY_TITLES: Readonly<
  Record<SizeTypeCategory, string>
> = {
  footwear: 'Footwear',
  'body-measurement': 'Body measurements',
  tops: 'Tops',
  bottoms: 'Bottoms',
  accessories: 'Accessories',
  'sport-kit': 'Sport kits',
};

// One at-a-glance row of the contact Sizes view: a size type that has records,
// its CURRENT record (per the shared currentSizeRecord() rule; undefined only
// when every record of the type is future-dated) and the full dated history,
// most recent first.
export interface IContactSizeTypeGroup {
  readonly sizeTypeID: string;
  // Catalog title; falls back to the raw sizeTypeID for types recorded with a
  // catalog the UI build doesn't know yet (open catalog by design).
  readonly title: string;
  readonly current?: ISizeRecordItem;
  readonly history: readonly ISizeRecordItem[];
}

// One row of the space-level Sizes overview: a contact that has recorded
// sizes, with how many size types / records they have.
export interface IContactSizesSummary {
  readonly contactID: string;
  readonly sizeTypeCount: number;
  readonly recordCount: number;
}

// Summarizes a space's size records per contact for the space-level Sizes
// overview, ordered by contact ID for a stable view.
export function summarizeSpaceSizesByContact(
  items: readonly ISizeRecordItem[],
): IContactSizesSummary[] {
  const byContact = new Map<string, ISizeRecordItem[]>();
  for (const item of items) {
    const ofContact = byContact.get(item.record.contactID);
    if (ofContact) {
      ofContact.push(item);
    } else {
      byContact.set(item.record.contactID, [item]);
    }
  }
  return [...byContact.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([contactID, ofContact]) => ({
      contactID,
      sizeTypeCount: new Set(ofContact.map((item) => item.record.sizeTypeID))
        .size,
      recordCount: ofContact.length,
    }));
}

export function todayISO(date: Date = new Date()): string {
  // Local date, not UTC: "today" for the person recording the size.
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sizeTypeEntry(
  sizeTypeID: string,
  catalog: ISizeTypeCatalog = MVP_SIZE_TYPE_CATALOG,
): ISizeTypeEntry | undefined {
  return catalog.sizeTypes.find((entry) => entry.id === sizeTypeID);
}

// Compare records by effectiveDate (then createdAt for same-date ties),
// most recent first — the order the expandable history shows.
function byMostRecent(a: ISizeRecordItem, b: ISizeRecordItem): number {
  if (a.record.effectiveDate !== b.record.effectiveDate) {
    return a.record.effectiveDate < b.record.effectiveDate ? 1 : -1;
  }
  if (a.record.createdAt !== b.record.createdAt) {
    return a.record.createdAt < b.record.createdAt ? 1 : -1;
  }
  return 0;
}

// Groups a contact's size records into the at-a-glance rows of the Sizes view:
// one group per size type that has records, with the current value resolved
// via the shared currentSizeRecord() helper and history sorted most recent
// first. Groups are ordered by catalog position (unknown types last, in
// alphabetical order) so the view is stable across refreshes.
export function groupContactSizes(
  items: readonly ISizeRecordItem[],
  today: string,
  catalog: ISizeTypeCatalog = MVP_SIZE_TYPE_CATALOG,
): IContactSizeTypeGroup[] {
  const byType = new Map<string, ISizeRecordItem[]>();
  for (const item of items) {
    const ofType = byType.get(item.record.sizeTypeID);
    if (ofType) {
      ofType.push(item);
    } else {
      byType.set(item.record.sizeTypeID, [item]);
    }
  }

  const catalogIndex = (sizeTypeID: string): number => {
    const i = catalog.sizeTypes.findIndex((entry) => entry.id === sizeTypeID);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };

  return [...byType.entries()]
    .sort(([aID], [bID]) => {
      const byCatalog = catalogIndex(aID) - catalogIndex(bID);
      return byCatalog || (aID < bID ? -1 : aID > bID ? 1 : 0);
    })
    .map(([sizeTypeID, ofType]) => {
      const current = currentSizeRecord(
        ofType.map((item) => item.record),
        today,
      );
      return {
        sizeTypeID,
        title: sizeTypeEntry(sizeTypeID, catalog)?.title || sizeTypeID,
        current: ofType.find((item) => item.record === current),
        history: [...ofType].sort(byMostRecent),
      };
    });
}
