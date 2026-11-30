import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { apiCounts, pageSession, shownCounts, traceLoaded } from './helpers';

// FAX-9, flow B: an 856, a fax with one corrected field and a CSV join the session; the map shows
// the new records and the possession re-runs over the merged graph with higher affected counts.

test('FAX-R2.1, FAX-R3, EDI: 856 + corrected fax + CSV → new marks on the map and higher counts', async ({ page }) => {
  await page.goto('/seance');
  await traceLoaded(page);
  const before = await shownCounts(page);
  // GC-8: before the fax, the plant's receipt of TLC-ROM-0412 has no matching ship record
  const gaps = page.getByRole('region', { name: 'Data gaps' });
  const missingShip = gaps.getByRole('listitem').filter({ hasText: 'TLC-ROM-0412' }).filter({ hasText: /no ship record/ });
  await expect(gaps.getByRole('heading', { name: /In this trace/ })).toBeVisible({ timeout: 30_000 });
  await expect(missingShip).toHaveCount(1);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Upload records' }).click();
  await expect(page.getByRole('heading', { name: /Upload records/ })).toBeVisible();

  // X12 856
  await page.getByRole('button', { name: 'X12 856 advance ship notice' }).click();
  const x12 = page.getByRole('region', { name: /X12 file/ });
  await x12.getByRole('button', { name: /^Add \d+ events? to the trace$/ }).click({ timeout: 30_000 });
  await expect(x12.getByRole('status')).toContainText('Added to this browser');
  // ACK-R2.4: the draft 997 for the sample is accepted and downloads as a .edi file; nothing is sent. Keyboard only.
  await expect(x12.getByTestId('ack997-status')).toHaveText('997 acknowledgement: accepted');
  const ackButton = x12.getByRole('button', { name: 'Download 997 acknowledgement · draft, not sent' });
  await ackButton.focus();
  const [ackDownload] = await Promise.all([page.waitForEvent('download'), ackButton.press('Enter')]);
  expect(ackDownload.suggestedFilename()).toBe('ack_997_000000412.edi');
  const ack = readFileSync(await ackDownload.path(), 'utf8');
  expect(ack.startsWith('ISA')).toBe(true);
  expect(ack).toContain('AK2*856');

  // fax: correct the low-confidence field, then confirm
  await page.getByRole('button', { name: 'Faxed cooling record' }).click();
  const fax = page.getByRole('region', { name: /Fax or scan/ });
  await expect(fax.getByRole('button', { name: 'Confirm fields and add' })).toBeVisible({ timeout: 30_000 });
  await expect(fax.getByTestId('fax-provider')).not.toBeEmpty();
  const flagged = fax.getByRole('textbox', { description: /Check this field/ });
  await expect(flagged).toHaveCount(1);
  const original = await flagged.inputValue();
  // the "Check this field" description goes away once the field is edited, so hold the input by its id
  const field = page.locator(`[id="${await flagged.getAttribute('id')}"]`);
  // retype the value as read off the image, as a person checking the field would
  await field.clear();
  await field.pressSequentially(original.trim());
  await expect(fax.getByText('edited · 1.00')).toBeVisible();
  await expect(fax.getByRole('textbox', { description: /Check this field/ })).toHaveCount(0);
  await fax.getByRole('button', { name: 'Confirm fields and add' }).click();
  await expect(fax.getByRole('status')).toContainText('Added to this browser');

  // CSV with the proposed mapping
  await page.getByRole('button', { name: 'CSV store receiving log' }).click();
  const csv = page.getByRole('region', { name: /CSV file/ });
  const confirm = csv.getByRole('button', { name: /Confirm mapping/ });
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  await confirm.click();
  await expect(csv.getByRole('status')).toContainText('Added to this browser');

  // the fax confidence rule: an edited field counts 1.0, so the fax events carry the lowest untouched confidence
  const session = (await pageSession(page)) as { events: { sourceFormat: string; confidence: number }[] };
  const faxEvents = session.events.filter((e) => e.sourceFormat === 'fax');
  expect(faxEvents.length).toBeGreaterThan(0);
  for (const e of faxEvents) expect(e.confidence).toBeGreaterThanOrEqual(0.8);

  // BFD-R7 / UI-R6.1: the link opens the lot just added (the first lot of the CSV rows), not the default lot
  await csv.getByRole('link', { name: 'See it on the map' }).click();
  await expect(page).toHaveURL(/\/seance\?tlc=TLC-[A-Z]+-\d+$/);
  const opened = new URL(page.url()).searchParams.get('tlc') ?? '';
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/);
  expect(await shownCounts(page)).toEqual(await apiCounts(page.request, opened, session));
  for (const f of ['X12', 'FAX', 'CSV']) await expect(page.getByText(`New · ${f}`).first()).toBeVisible();

  // the scenario lot, now over the merged records (the assertions this test always made)
  await page.goto('/seance');
  await traceLoaded(page);
  await expect(page.getByTestId('count-pounds')).toHaveText(/lb$/);
  const after = await shownCounts(page);
  expect(after).toEqual(await apiCounts(page.request, undefined, session));
  expect(Number(after.locations)).toBeGreaterThan(Number(before.locations));
  expect(Number(after.stores)).toBeGreaterThan(Number(before.stores));

  // the confirmed fax supplies the cooler's ship record, so that gap is gone
  await expect(gaps.getByRole('heading', { name: /In this trace/ })).toBeVisible({ timeout: 30_000 });
  await expect(missingShip).toHaveCount(0);
});
