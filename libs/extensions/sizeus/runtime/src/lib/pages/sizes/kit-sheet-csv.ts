import { IKitSheetCell, IKitSheetRow } from '@sneat/extension-sizeus-contract';
import { ISpaceSizesMatrix, ISpaceSizesMatrixColumn } from './contact-sizes-view';

// AC kit-sheet-csv-export — client-side matrix -> CSV kit-sheet export. Pure
// functions only: no network call, nothing persisted server-side as part of
// exporting (the matrix passed in is already loaded for the page itself).

function selectedColumnsOf(
  matrix: ISpaceSizesMatrix,
  selectedSizeTypeIDs: readonly string[],
): readonly ISpaceSizesMatrixColumn[] {
  const selected = new Set(selectedSizeTypeIDs);
  return matrix.columns.filter((column) => selected.has(column.sizeTypeID));
}

// Builds the kit-sheet export rows for a subset of the space Sizes matrix's
// columns: one row per member (matrix row order preserved), cells keyed by
// sizeTypeID and present only for a SELECTED column where that member has a
// current value. Reuses IKitSheetRow/IKitSheetCell from @sneat/extension-sizeus-contract
// (designed for this export) rather than declaring a local row shape.
export function buildKitSheetRows(
  matrix: ISpaceSizesMatrix,
  selectedSizeTypeIDs: readonly string[],
): readonly IKitSheetRow[] {
  const selected = new Set(selectedSizeTypeIDs);
  return matrix.rows.map((row) => {
    const cells: Record<string, IKitSheetCell> = {};
    matrix.columns.forEach((column, i) => {
      if (!selected.has(column.sizeTypeID)) {
        return;
      }
      const cell = row.cells[i];
      if (cell) {
        cells[column.sizeTypeID] = {
          value: cell.record.value,
          system: cell.record.system,
        };
      }
    });
    return {
      contactID: row.contactID,
      // The interim open-by-contact-ID entry point (no member directory
      // wired in yet, see space-sizes-page.component.ts) has no display
      // name to offer, so the contact ID doubles as the title here too.
      contactTitle: row.contactID,
      cells,
    };
  });
}

// Escapes one CSV field per RFC 4180: wrap in double quotes (doubling any
// embedded quote) whenever the field contains a comma, quote, or newline —
// covers contact IDs/notes with commas, quotes, or embedded line breaks.
function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function csvLine(fields: readonly string[]): string {
  return fields.map(csvField).join(',');
}

// Pure matrix -> CSV serialization. Header row is "Member" plus one column
// per selected size type (catalog title, matrix column order); one row per
// member; a populated cell carries "<system> <value>" — the exact format the
// matrix cell itself renders (see the sizes-matrix-value cell in
// space-sizes-page.component.html) — an unrecorded cell stays empty.
export function buildKitSheetCsv(
  matrix: ISpaceSizesMatrix,
  selectedSizeTypeIDs: readonly string[],
): string {
  const columns = selectedColumnsOf(matrix, selectedSizeTypeIDs);
  const rows = buildKitSheetRows(matrix, selectedSizeTypeIDs);

  const lines = [
    csvLine(['Member', ...columns.map((column) => column.title)]),
    ...rows.map((row) =>
      csvLine([
        row.contactID,
        ...columns.map((column) => {
          const cell = row.cells[column.sizeTypeID];
          return cell ? `${cell.system} ${cell.value}` : '';
        }),
      ]),
    ),
  ];

  return lines.join('\r\n');
}

// House-style export filename: sizes-<spaceID>.csv.
export function kitSheetCsvFilename(spaceID: string): string {
  return `sizes-${spaceID}.csv`;
}
