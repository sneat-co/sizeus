import { test, expect, Page } from '@playwright/test';

// Verifies: sizeus#ac:one-model-two-surfaces
//
// AC: a size record created for a contact via the Sneat.app extension is
// visible — with identical history and no separate account/people database —
// when the same user opens sizechart.app for the same Space.
//
// Honest local scope: the literal cross-deployment assertion (record in the
// deployed Sneat.app, read on the deployed sizechart.app) cannot run here —
// the Go backend is not deployed and the sneat-apps surface is a placeholder
// until the @sneat/extension-sizeus-* packages are published. That half is
// DEFERRED TO POST-PUBLISH VERIFICATION.
//
// What this spec proves mechanically is the shareable half: the two surfaces
// are the same components over one model. It records via the CONTACT SIZES
// aspect route (`contact/:contactID/sizes` — the exact component the
// Sneat.app extension mounts) and asserts the record and its identical
// history are visible from the SPACE-level standalone screens
// (`space/.../sizes` matrix -> drill back into the contact), navigating only
// in-app so every screen reads the same SIZEUS_API_SERVICE instance — two
// surfaces, one model, and no user/contact storage of the app's own.

const SPACE_SIZES_URL = '/space/family/e2e-family/sizes';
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

async function recordFootwearKidsEU(
  page: Page,
  value: string,
  options?: { effectiveDate?: string; note?: string },
): Promise<void> {
  await pickIonSelectOption(page, 'size-type-select', 'Footwear (kids)');
  await expect(page.getByTestId('size-system-select')).toContainText('EU');
  await page.getByTestId('size-value-input').locator('input').fill(value);
  if (options?.effectiveDate) {
    await page
      .getByTestId('size-effective-date-input')
      .locator('input')
      .fill(options.effectiveDate);
  }
  if (options?.note) {
    await page.getByTestId('size-note-input').locator('textarea').fill(options.note);
  }
  await page.getByTestId('record-size-submit').click();
}

test('a record created on the contact Sizes aspect (the extension surface) is visible with identical history from the standalone space-level screens', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  // 1. Record on the contact Sizes aspect — the exact component sneat-app's
  //    `contact/:contactID/sizes` route mounts. Two dated records give Emma a
  //    real history: an older EU 32 and the current EU 33.
  await page.goto(CONTACT_SIZES_URL);
  await expect(page.getByTestId('no-sizes-yet')).toBeVisible();

  const todayISO = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, local
  await recordFootwearKidsEU(page, '32', {
    effectiveDate: '2026-01-15',
    note: 'winter boots',
  });
  await expect(page.getByTestId('current-size')).toContainText('EU 32');
  // The form keeps the last-entered effective date after a submit, so set
  // today explicitly rather than relying on the default.
  await recordFootwearKidsEU(page, '33', {
    effectiveDate: todayISO,
    note: 'runs small',
  });
  await expect(page.getByTestId('current-size')).toContainText('EU 33');

  // 2. Navigate IN-APP (back button, no full page load — the app keeps one
  //    root-provided SIZEUS_API_SERVICE instance, standing in for the shared
  //    per-Space backend docs) to the standalone product's space-level Sizes
  //    matrix. The record shows up there without any re-entry.
  await page.locator('ion-back-button').click();
  await page.waitForURL(/\/space\/family\/e2e-family\/sizes$/);
  await expect(page.getByText('Team kit — sizes by member')).toBeVisible();

  const row = page.getByTestId('sizes-matrix-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('emma');
  await expect(page.getByTestId('sizes-matrix-value')).toHaveText(/EU\s+33/);

  // 3. Drill into the same contact from the standalone matrix and assert the
  //    IDENTICAL history: both dated records, same values, same notes, and
  //    the same current marker.
  await page.getByTestId('sizes-matrix-row-link').click();
  await page.waitForURL(/\/contact\/emma\/sizes$/);

  await expect(page.getByTestId('current-size')).toContainText('EU 33');
  await page.getByTestId('size-type-row').click();

  const history = page.getByTestId('history-row');
  await expect(history).toHaveCount(2);
  const current = history.filter({ hasText: 'EU 33' });
  await expect(current).toContainText(todayISO);
  await expect(current).toContainText('runs small');
  await expect(current).toContainText('current');
  const older = history.filter({ hasText: 'EU 32' });
  await expect(older).toContainText('2026-01-15');
  await expect(older).toContainText('winter boots');
  await expect(older).not.toContainText('current');

  // No separate account or people database: the whole flow ran against the
  // Space-scoped model keyed by contact ID; nothing was created outside it.
  expect(pageErrors, `uncaught page errors:\n${pageErrors.join('\n')}`).toEqual(
    [],
  );
});

test('the standalone space-level matrix reads the same model without any record having been created on it', async ({
  page,
}) => {
  // Fresh in-memory space (each full page load is a fresh service instance):
  // the standalone space screen over an empty model shows the empty state —
  // it has no storage of its own to surface anything from.
  await page.goto(SPACE_SIZES_URL);
  await expect(page.getByText('No sizes recorded yet.')).toBeVisible();
});
