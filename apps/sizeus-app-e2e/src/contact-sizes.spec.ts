import { test, expect, Page } from '@playwright/test';

// Verifies: sizeus#ac:record-and-lookup-current-size
//
// Scenario: a parent records footwear EU 33 for family member contact Emma
// and finds it at a glance on the same screen — the contact Sizes view shows
// footwear EU 33 as the current value.
//
// The app runs against the in-memory SizeusApiService (the Go backend exists
// but is not deployed), so the flow needs no server or signed-in session.

const CONTACT_SIZES_URL = '/space/family/e2e-family/contact/emma/sizes';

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

test('parent records footwear EU 33 for Emma and sees it as the current value', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await page.goto(CONTACT_SIZES_URL);

  // Fresh in-memory space: nothing recorded for Emma yet.
  await expect(page.getByTestId('no-sizes-yet')).toBeVisible();

  // Record a size in place. Category defaults to Footwear; pick the size
  // type from the catalog.
  await pickIonSelectOption(page, 'size-type-select', 'Footwear (kids)');

  // Picking the type defaults the system to the first applicable one (EU).
  await expect(page.getByTestId('size-system-select')).toContainText('EU');

  await page.getByTestId('size-value-input').locator('input').fill('33');

  // Effective date defaults to today.
  const todayISO = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, local
  await expect(
    page.getByTestId('size-effective-date-input').locator('input'),
  ).toHaveValue(todayISO);

  await page
    .getByTestId('size-note-input')
    .locator('textarea')
    .fill('runs small');

  await page.getByTestId('record-size-submit').click();

  // Look up at a glance, on the same screen: one row for the size type with
  // the CURRENT value EU 33, effective today.
  const row = page.getByTestId('size-type-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Footwear (kids)');
  await expect(page.getByTestId('current-size')).toContainText('EU 33');
  await expect(row).toContainText(`as of ${todayISO}`);

  // The dated history expands in place and carries the note.
  await row.click();
  const history = page.getByTestId('history-row');
  await expect(history).toHaveCount(1);
  await expect(history).toContainText('EU 33');
  await expect(history).toContainText(todayISO);
  await expect(history).toContainText('runs small');

  expect(pageErrors, `uncaught page errors:\n${pageErrors.join('\n')}`).toEqual(
    [],
  );
});

test('space Sizes overview opens a contact Sizes view by contact ID', async ({
  page,
}) => {
  await page.goto('/space/family/e2e-family/sizes');

  await expect(page.getByText('Contacts with recorded sizes')).toBeVisible();

  await page.getByTestId('open-contact-id-input').locator('input').fill('emma');
  await page.getByTestId('open-contact-sizes').click();

  await page.waitForURL(/\/contact\/emma\/sizes$/);
  await expect(page.getByTestId('size-type-select')).toBeVisible();
});
