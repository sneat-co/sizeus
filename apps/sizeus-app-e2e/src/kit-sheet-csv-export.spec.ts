import { test, expect, Download, Page } from '@playwright/test';

// Verifies: sizeus#ac:kit-sheet-csv-export
//
// Scenario: Coach exports the team kit sheet — given a Space Sizes matrix
// with recorded values, when the user exports selecting the jersey, shorts
// and boots size types, a CSV downloads with one row per member and one
// column per selected type, populated cells carry the value with its
// system, and nothing is stored server-side as part of the export (the
// export is client-side only — no extra network request is made for it).
//
// Runs against the in-memory SizeusApiService, same navigation discipline as
// space-sizes-matrix.spec.ts: after the initial goto, only client-side
// navigation is used so both members' records stay in the same in-memory
// space.

const SPACE_SIZES_URL = '/space/family/e2e-kit-sheet/sizes';

async function pickIonSelectOption(
  page: Page,
  selectTestId: string,
  optionText: string,
): Promise<void> {
  await page.getByTestId(selectTestId).click();
  // interface="popover": options render as ion-radio rows in an ion-popover.
  const option = page
    .locator('ion-popover ion-radio')
    .filter({ hasText: optionText });
  await option.click();
  await expect(page.locator('ion-popover')).toHaveCount(0);
}

async function openContactByID(page: Page, contactID: string): Promise<void> {
  await page
    .getByTestId('open-contact-id-input')
    .locator('input')
    .fill(contactID);
  await page.getByTestId('open-contact-sizes').click();
  await page.waitForURL(new RegExp(`/contact/${contactID}/sizes$`));
}

async function backToSpaceSizesOverview(page: Page): Promise<void> {
  await page.locator('sizeus-contact-sizes-page ion-back-button').click();
  await page.waitForURL(/\/sizes$/);
}

async function recordSize(
  page: Page,
  category: string,
  sizeType: string,
  value: string,
): Promise<void> {
  await pickIonSelectOption(page, 'size-category-select', category);
  await pickIonSelectOption(page, 'size-type-select', sizeType);
  await page.getByTestId('size-value-input').locator('input').fill(value);
  await page.getByTestId('record-size-submit').click();
  // Scoped to this size type's row: the contact accumulates one
  // "current-size" badge per size type recorded so far this test, so an
  // unscoped lookup hits Playwright's strict-mode ambiguity from the second
  // recording onward.
  const row = page.getByTestId('size-type-row').filter({ hasText: sizeType });
  await expect(row.getByTestId('current-size')).toContainText(value);
}

async function readDownloadAsText(download: Download): Promise<string> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

test('coach exports jersey, shorts and boots as a CSV kit sheet, one row per member', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await page.goto(SPACE_SIZES_URL);
  await expect(page.getByTestId('sizes-matrix')).toHaveCount(0);

  // Seed adam: full football kit plus a non-kit measurement (Height), so the
  // export can prove a DEselected column (Height) is excluded.
  await openContactByID(page, 'adam');
  await recordSize(page, 'Sport kits', 'Football jersey', 'M');
  await recordSize(page, 'Sport kits', 'Football shorts', 'M');
  await recordSize(page, 'Sport kits', 'Football boots', '42');
  await recordSize(page, 'Body measurements', 'Height', '150');
  await backToSpaceSizesOverview(page);

  // Seed emma: jersey only — her shorts/boots cells stay empty in the
  // export, not an error.
  await openContactByID(page, 'emma');
  await recordSize(page, 'Sport kits', 'Football jersey', 'S');
  await backToSpaceSizesOverview(page);

  // The matrix now has 4 columns (catalog order): Height, Football jersey,
  // Football shorts, Football boots. All are selected by default.
  await expect(page.getByTestId('sizes-matrix')).toBeVisible();
  await expect(page.getByTestId('kit-sheet-export-button')).toBeEnabled();

  // Select just jersey, shorts and boots for the export — deselect Height.
  await page.getByTestId('kit-sheet-type-checkbox-height').click();

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('kit-sheet-export-button').click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('sizes-e2e-kit-sheet.csv');

  const csv = (await readDownloadAsText(download)).trim();
  const lines = csv.split(/\r\n|\n/);

  // Header: Member + one column per SELECTED size type, catalog titles,
  // Height excluded.
  expect(lines[0]).toBe(
    'Member,Football jersey,Football shorts,Football boots',
  );
  // One row per member (matrix order: adam, then emma), populated cells
  // carrying "<system> <value>", empty cells for emma's un-recorded
  // shorts/boots.
  expect(lines).toContain('adam,alpha M,alpha M,EU 42');
  expect(lines).toContain('emma,alpha S,,');
  expect(lines).toHaveLength(3);

  expect(pageErrors, `uncaught page errors:\n${pageErrors.join('\n')}`).toEqual(
    [],
  );
});
