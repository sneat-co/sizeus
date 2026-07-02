import { test, expect, Page } from '@playwright/test';

// Verifies: sizeus#ac:space-matrix-shows-current-values
//
// Scenario: Team kit view for the whole Space — a Space with several member
// contacts having recorded sizes; the space-level Sizes screen shows a
// matrix of member contacts (rows) by size types in use (columns), each
// cell that member's CURRENT value, and an empty cell (not an error) where
// a member has no record for a type.
//
// Runs against the in-memory SizeusApiService (single instance per browser
// tab/page). A `page.goto()` is a real browser navigation that would tear
// down and recreate the Angular app — and its in-memory space with it — so
// after the initial goto this test only ever navigates client-side (the
// space overview's "open a contact" affordance and the contact page's back
// button), keeping both members' records in the SAME in-memory space.

const SPACE_SIZES_URL = '/space/family/e2e-team/sizes';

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
  // Ionic keeps the previous page's DOM alive in the router outlet, so a bare
  // `ion-back-button` locator matches both stacked pages — scope it to the
  // contact page we are actually on.
  await page.locator('sizeus-contact-sizes-page ion-back-button').click();
  await page.waitForURL(/\/sizes$/);
}

test('space Sizes matrix shows each member current values, with empty cells where a member lacks a record', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await page.goto(SPACE_SIZES_URL);

  // Fresh in-memory space: no records yet, so no matrix — just the empty
  // state (never an error).
  await expect(page.getByTestId('sizes-matrix')).toHaveCount(0);
  await expect(page.getByText('No sizes recorded yet.')).toBeVisible();

  // Seed emma: footwear-kids EU 33 (category defaults to Footwear).
  await openContactByID(page, 'emma');
  await pickIonSelectOption(page, 'size-type-select', 'Footwear (kids)');
  await page.getByTestId('size-value-input').locator('input').fill('33');
  await page.getByTestId('record-size-submit').click();
  await expect(page.getByTestId('current-size')).toContainText('EU 33');

  await backToSpaceSizesOverview(page);

  // Seed adam: Height 150cm — a DIFFERENT size type than emma's, so the
  // matrix ends up with a genuine empty cell for each member on the other's
  // column.
  await openContactByID(page, 'adam');
  await pickIonSelectOption(page, 'size-category-select', 'Body measurements');
  await pickIonSelectOption(page, 'size-type-select', 'Height');
  await page.getByTestId('size-value-input').locator('input').fill('150');
  await page.getByTestId('record-size-submit').click();
  await expect(page.getByTestId('current-size')).toContainText('150');

  await backToSpaceSizesOverview(page);

  // The matrix: 2 member rows (adam, emma) x 2 size-type columns
  // (footwear-kids, height).
  const matrix = page.getByTestId('sizes-matrix');
  await expect(matrix).toBeVisible();
  const rows = page.getByTestId('sizes-matrix-row');
  await expect(rows).toHaveCount(2);

  const adamRow = rows.filter({ hasText: 'adam' });
  const emmaRow = rows.filter({ hasText: 'emma' });

  // adam has his current height value in his row...
  await expect(adamRow.getByTestId('sizes-matrix-value')).toHaveText(/150/);
  // ...and an empty cell (not an error) for footwear-kids, which he never
  // recorded.
  await expect(adamRow.getByTestId('sizes-matrix-empty-cell')).toHaveCount(1);

  // emma has her current footwear-kids value in her row...
  await expect(emmaRow.getByTestId('sizes-matrix-value')).toHaveText(/EU 33/);
  // ...and an empty cell for height, which she never recorded.
  await expect(emmaRow.getByTestId('sizes-matrix-empty-cell')).toHaveCount(1);

  // Existing navigation is preserved: tapping a row opens that member's
  // Sizes view.
  await emmaRow.getByTestId('sizes-matrix-row-link').click();
  await page.waitForURL(/\/contact\/emma\/sizes$/);
  await expect(page.getByTestId('current-size')).toContainText('EU 33');

  expect(pageErrors, `uncaught page errors:\n${pageErrors.join('\n')}`).toEqual(
    [],
  );
});
