import { ISizeRecordItem } from '@sneat/extension-sizeus-contract';
import {
  conversionHint,
  currentSizeRecord,
  ISizeTypeCatalog,
  ISizeTypeEntry,
  MVP_SIZE_TYPE_CATALOG,
  SizeSystem,
  SizeTypeCategory,
} from '@sneat/extension-sizeus-contract';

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

// One indicative cross-system equivalent for a recorded value, rendered
// beside it — never persisted. Per AC conversion-hint-labelled-approximate
// this is ALWAYS shown labelled approximate by the caller; `conversionHints`
// below only ever returns pairs `conversionHint()` deemed reliable.
export interface IConversionHint {
  readonly system: SizeSystem;
  readonly value: string;
}

// Render-time-only indicative equivalents of (sizeTypeID, system, value) in
// every OTHER system the catalog lists as applicable for that size type.
// Delegates entirely to `conversionHint()` from @sneat/extension-sizeus-contract (Task
// 3's conversion tables) — no local conversion logic or tables here. A
// target system is included only when `conversionHint` returns non-null
// (reliable pair, value in range); unknown types, same-system, unlisted or
// unreliable pairs, and out-of-range values are silently skipped, per "where
// no reliable mapping exists for a pair, no hint is shown".
export function conversionHints(
  sizeTypeID: string,
  system: SizeSystem,
  value: string,
  catalog: ISizeTypeCatalog = MVP_SIZE_TYPE_CATALOG,
): readonly IConversionHint[] {
  const entry = sizeTypeEntry(sizeTypeID, catalog);
  if (!entry) {
    return [];
  }
  const hints: IConversionHint[] = [];
  for (const targetSystem of entry.applicableSystems) {
    if (targetSystem === system) {
      continue;
    }
    const hint = conversionHint(sizeTypeID, system, value, targetSystem);
    if (hint) {
      hints.push({ system: targetSystem, value: hint });
    }
  }
  return hints;
}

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
  // Indicative equivalents of `current`'s value in other applicable systems —
  // render-time only, empty when no reliable mapping exists. Empty (not
  // absent) when `current` is undefined.
  readonly currentHints: readonly IConversionHint[];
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

// One column of the space-level Sizes matrix: a size type with at least one
// record from any member of the space.
export interface ISpaceSizesMatrixColumn {
  readonly sizeTypeID: string;
  // Catalog title; falls back to the raw sizeTypeID, same rule as
  // IContactSizeTypeGroup.title above.
  readonly title: string;
}

// One row of the space-level Sizes matrix: a member contact, with one cell
// per `matrix.columns` entry (same order, same index) — that member's
// CURRENT record for the column's size type, or undefined when they have no
// record of that type ("empty cell, not an error" per
// AC space-matrix-shows-current-values).
export interface ISpaceSizesMatrixRow {
  readonly contactID: string;
  readonly cells: readonly (ISizeRecordItem | undefined)[];
}

export interface ISpaceSizesMatrix {
  readonly columns: readonly ISpaceSizesMatrixColumn[];
  readonly rows: readonly ISpaceSizesMatrixRow[];
}

function catalogPositionOf(
  sizeTypeID: string,
  catalog: ISizeTypeCatalog,
): number {
  const i = catalog.sizeTypes.findIndex((entry) => entry.id === sizeTypeID);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
}

// Builds the space-level Sizes matrix: member contacts (rows, from the
// space's recorded items — same source `summarizeSpaceSizesByContact` reads,
// per AC space-matrix-shows-current-values) by size types in use across the
// space (columns), each cell the CURRENT value for that member/type (per the
// shared currentSizeRecord() rule), or undefined when the member has no
// record of that type. Rows are ordered by contact ID, columns by catalog
// position (unknown types last, alphabetical), both for a stable view.
export function buildSpaceSizesMatrix(
  items: readonly ISizeRecordItem[],
  today: string,
  catalog: ISizeTypeCatalog = MVP_SIZE_TYPE_CATALOG,
): ISpaceSizesMatrix {
  const sizeTypeIDs = [
    ...new Set(items.map((item) => item.record.sizeTypeID)),
  ].sort((a, b) => {
    const byCatalog =
      catalogPositionOf(a, catalog) - catalogPositionOf(b, catalog);
    return byCatalog || (a < b ? -1 : a > b ? 1 : 0);
  });
  const columns: ISpaceSizesMatrixColumn[] = sizeTypeIDs.map((sizeTypeID) => ({
    sizeTypeID,
    title: sizeTypeEntry(sizeTypeID, catalog)?.title || sizeTypeID,
  }));

  const contactIDs = [
    ...new Set(items.map((item) => item.record.contactID)),
  ].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const rows: ISpaceSizesMatrixRow[] = contactIDs.map((contactID) => {
    const ofContact = items.filter(
      (item) => item.record.contactID === contactID,
    );
    const cells = columns.map((column) => {
      const ofType = ofContact.filter(
        (item) => item.record.sizeTypeID === column.sizeTypeID,
      );
      if (!ofType.length) {
        return undefined;
      }
      const current = currentSizeRecord(
        ofType.map((item) => item.record),
        today,
      );
      return ofType.find((item) => item.record === current);
    });
    return { contactID, cells };
  });

  return { columns, rows };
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
        currentHints: current
          ? conversionHints(sizeTypeID, current.system, current.value, catalog)
          : [],
        history: [...ofType].sort(byMostRecent),
      };
    });
}
